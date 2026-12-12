// 第三方登录：GitHub / Discord / Microsoft / Google，以及本账号（Infinity）。
// 每个平台只在配置了 clientId 时出现；GitHub 的 code 交换由 exchangeUrl 指向的 Worker 完成。

const PROVIDERS = {
  github: {
    name: 'GitHub',
    authorize: 'https://github.com/login/oauth/authorize',
    scope: 'read:user user:email',
  },
  discord: {
    name: 'Discord',
    authorize: 'https://discord.com/oauth2/authorize',
    scope: 'identify email',
    token: 'https://discord.com/api/oauth2/token',
  },
  microsoft: {
    name: 'Microsoft',
    authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    scope: 'openid profile email User.Read',
    token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
  },
  google: {
    name: 'Google',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    scope: 'openid email profile',
    token: 'https://oauth2.googleapis.com/token',
  },
};

const EMPTY = { github: { clientId: '', exchangeUrl: '' }, discord: { clientId: '' }, microsoft: { clientId: '' }, google: { clientId: '' } };
let cache = null;

export async function loadConfig() {
  if (cache) return cache;
  try {
    const response = await fetch('/assets/oauth-config.json', { cache: 'no-store' });
    const data = response.ok ? await response.json() : {};
    cache = {
      github: { ...EMPTY.github, ...(data.github || {}) },
      discord: { ...EMPTY.discord, ...(data.discord || {}) },
      microsoft: { ...EMPTY.microsoft, ...(data.microsoft || {}) },
      google: { ...EMPTY.google, ...(data.google || {}) },
    };
  } catch {
    cache = EMPTY;
  }
  return cache;
}

export async function availableProviders() {
  const config = await loadConfig();
  return Object.keys(PROVIDERS)
    .filter((key) => config[key] && config[key].clientId)
    .map((key) => ({ id: key, name: PROVIDERS[key].name }));
}

export function providerName(id) {
  return PROVIDERS[id] ? PROVIDERS[id].name : id;
}

export function redirectUri() {
  return `${location.origin}/login/oauth2/callback`;
}

function base64url(bytes) {
  let text = '';
  bytes.forEach((byte) => { text += String.fromCharCode(byte); });
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomVerifier() {
  const bytes = new Uint8Array(48);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

async function challengeOf(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

export async function begin(provider, { base, entry, gate, mode }) {
  const config = await loadConfig();
  const item = PROVIDERS[provider];
  if (!item || !config[provider] || !config[provider].clientId) return { ok: false, reason: 'unconfigured' };

  const state = randomVerifier().slice(0, 24);
  const record = { provider, state, base, entry, gate, mode, at: Date.now() };
  if (provider !== 'github') {
    record.verifier = randomVerifier();
  }
  sessionStorage.setItem('infinity.oauth.state', JSON.stringify(record));

  const url = new URL(item.authorize);
  url.searchParams.set('client_id', config[provider].clientId);
  url.searchParams.set('redirect_uri', redirectUri());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', item.scope);
  url.searchParams.set('state', state);
  if (provider === 'google') {
    url.searchParams.set('access_type', 'online');
    url.searchParams.set('prompt', 'select_account');
  }
  if (provider === 'discord') url.searchParams.set('prompt', 'consent');
  if (provider !== 'github') {
    url.searchParams.set('code_challenge', await challengeOf(record.verifier));
    url.searchParams.set('code_challenge_method', 'S256');
  }
  return { ok: true, url: url.toString() };
}

async function exchangeToken(provider, config, code, verifier) {
  const item = PROVIDERS[provider];
  const body = new URLSearchParams({
    client_id: config[provider].clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    code_verifier: verifier,
  });
  const response = await fetch(item.token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) return null;
  const data = await response.json();
  return data.access_token || null;
}

async function profileOf(provider, token) {
  const headers = { Authorization: `Bearer ${token}` };
  if (provider === 'discord') {
    const response = await fetch('https://discord.com/api/users/@me', { headers });
    if (!response.ok) return null;
    const me = await response.json();
    return { id: me.id, login: me.username, name: me.global_name || me.username, email: me.email || '' };
  }
  if (provider === 'microsoft') {
    const response = await fetch('https://graph.microsoft.com/v1.0/me', { headers });
    if (!response.ok) return null;
    const me = await response.json();
    const email = me.mail || me.userPrincipalName || '';
    return { id: me.id, login: String(email.split('@')[0] || me.id), name: me.displayName || '', email };
  }
  if (provider === 'google') {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers });
    if (!response.ok) return null;
    const me = await response.json();
    return { id: me.sub, login: String((me.email || '').split('@')[0] || me.sub), name: me.name || '', email: me.email || '' };
  }
  return null;
}

export async function complete(code, state) {
  let record = null;
  try { record = JSON.parse(sessionStorage.getItem('infinity.oauth.state') || 'null'); } catch { record = null; }
  if (!record || !state || record.state !== state) return { ok: false, reason: 'state' };

  const config = await loadConfig();
  if (!config[record.provider] || !config[record.provider].clientId) return { ok: false, reason: 'unconfigured' };

  let profile = null;
  if (record.provider === 'github') {
    const exchangeUrl = config.github.exchangeUrl;
    if (!exchangeUrl) return { ok: false, reason: 'exchange' };
    const response = await fetch(exchangeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, redirect_uri: redirectUri() }),
    });
    if (!response.ok) return { ok: false, reason: 'exchange' };
    profile = await response.json();
  } else {
    const token = await exchangeToken(record.provider, config, code, record.verifier);
    if (!token) return { ok: false, reason: 'exchange' };
    profile = await profileOf(record.provider, token);
  }
  if (!profile) return { ok: false, reason: 'profile' };
  sessionStorage.removeItem('infinity.oauth.state');
  return { ok: true, record, profile };
}
