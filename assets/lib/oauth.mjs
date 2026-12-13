// 第三方登录：GitHub / Discord / Microsoft 走标准 OAuth 2.0 授权码流程。
// 凭据由部署环境注入；没有凭据时返回 not_configured，不做任何伪造登录。

import crypto from 'node:crypto';

const PROVIDERS = {
  github: {
    name: 'GitHub',
    authorize: 'https://github.com/login/oauth/authorize',
    token: 'https://github.com/login/oauth/access_token',
    scope: 'read:user user:email',
    clientId: () => process.env.GITHUB_OAUTH_CLIENT_ID || '',
    clientSecret: () => process.env.GITHUB_OAUTH_CLIENT_SECRET || '',
  },
  discord: {
    name: 'Discord',
    authorize: 'https://discord.com/api/oauth2/authorize',
    token: 'https://discord.com/api/oauth2/token',
    scope: 'identify email',
    clientId: () => process.env.DISCORD_OAUTH_CLIENT_ID || '',
    clientSecret: () => process.env.DISCORD_OAUTH_CLIENT_SECRET || '',
  },
  microsoft: {
    name: 'Microsoft',
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'openid profile email User.Read offline_access',
    clientId: () => process.env.MICROSOFT_OAUTH_CLIENT_ID || '',
    clientSecret: () => process.env.MICROSOFT_OAUTH_CLIENT_SECRET || '',
  },
};

const states = new Map();

export const PROVIDER_IDS = Object.keys(PROVIDERS);

export function providerName(id) {
  return PROVIDERS[id]?.name || id;
}

export function configured(id) {
  const provider = PROVIDERS[id];
  return Boolean(provider && provider.clientId() && provider.clientSecret());
}

export function status() {
  return Object.fromEntries(
    PROVIDER_IDS.map((id) => [id, { name: PROVIDERS[id].name, configured: configured(id) }]),
  );
}

function redirectUri(origin, id) {
  return `${origin}/api/oauth/${id}/callback`;
}

export function start(id, { origin, product = 'infinity', mode = 'login', ns = 'infinity', bind = '' }) {
  const provider = PROVIDERS[id];
  if (!provider) return { ok: false, reason: 'unsupported_provider' };
  if (!configured(id)) return { ok: false, reason: 'not_configured', provider: id };
  const state = crypto.randomBytes(18).toString('hex');
  states.set(state, { id, origin, product, mode, ns, bind, expires: Date.now() + 10 * 60 * 1000 });
  const params = new URLSearchParams({
    client_id: provider.clientId(),
    redirect_uri: redirectUri(origin, id),
    scope: provider.scope,
    state,
    response_type: 'code',
    allow_signup: 'true',
  });
  if (id === 'microsoft') params.set('response_mode', 'query');
  return { ok: true, url: `${provider.authorize}?${params.toString()}`, state };
}

export function consumeState(state) {
  const record = states.get(state);
  if (!record) return null;
  states.delete(state);
  if (record.expires < Date.now()) return null;
  return record;
}

async function json(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return Object.fromEntries(new URLSearchParams(text));
  }
}

async function exchange(id, { origin, code }) {
  const provider = PROVIDERS[id];
  const body = new URLSearchParams({
    client_id: provider.clientId(),
    client_secret: provider.clientSecret(),
    code,
    redirect_uri: redirectUri(origin, id),
    grant_type: 'authorization_code',
  });
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  if (id === 'discord') headers.Authorization = `Basic ${Buffer.from(`${provider.clientId()}:${provider.clientSecret()}`).toString('base64')}`;
  const response = await fetch(provider.token, { method: 'POST', headers, body });
  const data = await json(response);
  if (!response.ok || !data.access_token) return { ok: false, reason: data.error || 'token_exchange_failed' };
  return { ok: true, accessToken: data.access_token, idToken: data.id_token || '' };
}

function decodeJwt(token) {
  const payload = String(token || '').split('.')[1];
  if (!payload) return {};
  try {
    return JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
  } catch {
    return {};
  }
}

async function profile(id, { accessToken, idToken }) {
  if (id === 'github') {
    const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json', 'User-Agent': 'infinity-portal' };
    const user = await json(await fetch('https://api.github.com/user', { headers }));
    let email = user.email || '';
    if (!email) {
      const emails = await json(await fetch('https://api.github.com/user/emails', { headers }));
      if (Array.isArray(emails)) email = (emails.find((item) => item.primary && item.verified) || emails[0] || {}).email || '';
    }
    return { login: user.login, name: user.name || user.login, email, avatar: user.avatar_url || '' };
  }
  if (id === 'discord') {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const user = await json(await fetch('https://discord.com/api/users/@me', { headers }));
    return { login: user.username, name: user.global_name || user.username, email: user.email || '', avatar: user.avatar ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png` : '' };
  }
  const headers = { Authorization: `Bearer ${accessToken}` };
  const user = await json(await fetch('https://graph.microsoft.com/v1.0/me', { headers }));
  const claims = decodeJwt(idToken);
  const email = user.mail || user.userPrincipalName || claims.email || '';
  return { login: String(email || user.id || '').split('@')[0], name: user.displayName || user.givenName || email, email, avatar: '' };
}

export async function callback(id, { origin, code }) {
  if (!configured(id)) return { ok: false, reason: 'not_configured' };
  const token = await exchange(id, { origin, code });
  if (!token.ok) return { ok: false, reason: token.reason };
  const data = await profile(id, token);
  if (!data.login) return { ok: false, reason: 'profile_unavailable' };
  return {
    ok: true,
    provider: id,
    profile: {
      login: String(data.login).toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 32),
      name: data.name || data.login,
      email: data.email || '',
      avatar: data.avatar || '',
    },
  };
}

/* ------------------------------------------------------------------ Infinity OAuth 提供方 */

const INFINITY_CLIENTS = new Map([
  ['infinity-portal', process.env.INFINITY_OAUTH_SECRET || 'infinity-portal-local'],
  ['arc-cloud', process.env.ARC_OAUTH_SECRET || 'arc-cloud-local'],
  ['infinitygame', process.env.INFINITYGAME_OAUTH_SECRET || 'infinitygame-desktop'],
]);

export function infinityClientOk(clientId, secret) {
  const expected = INFINITY_CLIENTS.get(clientId);
  return Boolean(expected && expected === secret);
}

export function infinityKnownClient(clientId) {
  return INFINITY_CLIENTS.has(clientId);
}

const codes = new Map();
const accessTokens = new Map();

export function infinityIssueCode({ user, ns, clientId, redirectUri, scope }) {
  const code = crypto.randomBytes(16).toString('hex');
  codes.set(code, { username: user.username, ns, clientId, redirectUri, scope, expires: Date.now() + 5 * 60 * 1000 });
  return code;
}

export function infinityRedeemCode({ code, clientId, clientSecret, redirectUri }) {
  const record = codes.get(code);
  if (!record) return { ok: false, reason: 'invalid_grant' };
  codes.delete(code);
  if (record.expires < Date.now()) return { ok: false, reason: 'expired_grant' };
  if (record.clientId !== clientId || !infinityClientOk(clientId, clientSecret)) return { ok: false, reason: 'invalid_client' };
  if (redirectUri && record.redirectUri !== redirectUri) return { ok: false, reason: 'redirect_mismatch' };
  const token = `ioa_${crypto.randomBytes(24).toString('hex')}`;
  accessTokens.set(token, { username: record.username, ns: record.ns, scope: record.scope, expires: Date.now() + 60 * 60 * 1000 });
  return { ok: true, access_token: token, token_type: 'Bearer', expires_in: 3600, scope: record.scope };
}

export function infinityUserFor(token) {
  const record = accessTokens.get(token);
  if (!record) return null;
  if (record.expires < Date.now()) {
    accessTokens.delete(token);
    return null;
  }
  return record;
}
