// Outlook / Microsoft 365 真收发：浏览器里走 Microsoft 身份平台 PKCE + Graph，不需要任何服务器。
// 客户端 ID 可以填在 oauth-config.json 的 microsoft.clientId，或在发信设置里直接粘贴一次。

const AUTHORIZE = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize';
const TOKEN = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const SCOPES = 'offline_access openid profile email Mail.ReadWrite Mail.Send User.Read';
const TOKEN_KEY = 'infinity.outlook.tokens.v1';
const CLIENT_KEY = 'infinity.outlook.client.v1';
const VERIFIER_KEY = 'infinity.outlook.verifier';

let cachedConfig = null;

export function redirectUri() {
  return `${location.origin}/outlook/callback`;
}

export async function clientId() {
  try {
    const manual = localStorage.getItem(CLIENT_KEY);
    if (manual) return manual;
  } catch { /* 忽略 */ }
  if (!cachedConfig) {
    try {
      const response = await fetch('/assets/oauth-config.json', { cache: 'no-store' });
      cachedConfig = response.ok ? await response.json() : {};
    } catch {
      cachedConfig = {};
    }
  }
  return (cachedConfig.microsoft && cachedConfig.microsoft.clientId) || '';
}

export function setClientId(value) {
  const clean = String(value || '').trim();
  try {
    if (clean) localStorage.setItem(CLIENT_KEY, clean);
    else localStorage.removeItem(CLIENT_KEY);
  } catch { /* 忽略 */ }
  return clean;
}

function readTokens() {
  try {
    return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
  } catch {
    return null;
  }
}

function writeTokens(tokens) {
  try {
    if (tokens) localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* 忽略 */ }
}

export function status() {
  const tokens = readTokens();
  if (!tokens || !tokens.refresh_token) return { connected: false };
  return {
    connected: true,
    account: tokens.account || '',
    expiresAt: tokens.expires_at || 0,
    scopes: tokens.scope || '',
  };
}

export function disconnect() {
  writeTokens(null);
}

function base64url(bytes) {
  let text = '';
  bytes.forEach((byte) => { text += String.fromCharCode(byte); });
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(size = 48) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
}

async function challengeOf(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

export async function connect() {
  const id = await clientId();
  if (!id) return { ok: false, reason: 'no_client_id' };
  const verifier = randomString();
  const state = randomString(16);
  try { sessionStorage.setItem(VERIFIER_KEY, JSON.stringify({ verifier, state })); } catch { /* 忽略 */ }
  const url = new URL(AUTHORIZE);
  url.searchParams.set('client_id', id);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', redirectUri());
  url.searchParams.set('response_mode', 'query');
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('state', state);
  url.searchParams.set('prompt', 'select_account');
  url.searchParams.set('code_challenge', await challengeOf(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  location.href = url.toString();
  return { ok: true };
}

async function tokenRequest(body) {
  const response = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString(),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || !payload.access_token) {
    return { ok: false, reason: (payload && (payload.error_description || payload.error)) || `http_${response.status}` };
  }
  return { ok: true, payload };
}

export async function handleRedirect(code, state) {
  const id = await clientId();
  if (!id) return { ok: false, reason: 'no_client_id' };
  let record = null;
  try { record = JSON.parse(sessionStorage.getItem(VERIFIER_KEY) || 'null'); } catch { record = null; }
  if (!record || record.state !== state) return { ok: false, reason: 'state' };
  const result = await tokenRequest({
    client_id: id,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(),
    code_verifier: record.verifier,
    scope: SCOPES,
  });
  if (!result.ok) return result;
  const payload = result.payload;
  writeTokens({
    access_token: payload.access_token,
    refresh_token: payload.refresh_token,
    expires_at: Date.now() + (Number(payload.expires_in) || 3600) * 1000 - 60000,
    account: payload.id_token ? decodeAccount(payload.id_token) : '',
    scope: payload.scope || SCOPES,
  });
  try { sessionStorage.removeItem(VERIFIER_KEY); } catch { /* 忽略 */ }
  return { ok: true, account: status().account };
}

function decodeAccount(idToken) {
  try {
    const [, body] = String(idToken).split('.');
    const json = JSON.parse(decodeURIComponent(escape(atob(body.replace(/-/g, '+').replace(/_/g, '/')))));
    return json.preferred_username || json.email || json.name || '';
  } catch {
    return '';
  }
}

export async function accessToken() {
  const tokens = readTokens();
  if (!tokens || !tokens.refresh_token) return '';
  if (tokens.access_token && tokens.expires_at > Date.now()) return tokens.access_token;
  const id = await clientId();
  if (!id) return '';
  const result = await tokenRequest({
    client_id: id,
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
    redirect_uri: redirectUri(),
    scope: SCOPES,
  });
  if (!result.ok) {
    if (String(result.reason).indexOf('invalid_grant') >= 0) writeTokens(null);
    return '';
  }
  const payload = result.payload;
  const next = {
    access_token: payload.access_token,
    refresh_token: payload.refresh_token || tokens.refresh_token,
    expires_at: Date.now() + (Number(payload.expires_in) || 3600) * 1000 - 60000,
    account: tokens.account,
    scope: payload.scope || SCOPES,
  };
  writeTokens(next);
  return next.access_token;
}

async function graph(path, options = {}) {
  const token = await accessToken();
  if (!token) return { ok: false, reason: 'no_token' };
  const response = await fetch(`${GRAPH}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  if (response.status === 204) return { ok: true, data: null };
  const payload = await response.json().catch(() => null);
  if (!response.ok) return { ok: false, reason: (payload && payload.error && payload.error.message) || `http_${response.status}`, status: response.status };
  return { ok: true, data: payload };
}

export async function profile() {
  const result = await graph('/me?$select=displayName,mail,userPrincipalName');
  if (!result.ok) return result;
  return { ok: true, data: { name: result.data.displayName, email: result.data.mail || result.data.userPrincipalName } };
}

export async function fetchInbox(top = 30) {
  const select = 'id,subject,bodyPreview,from,toRecipients,receivedDateTime,isRead,hasAttachments,body';
  const result = await graph(`/me/mailFolders/inbox/messages?$top=${top}&$select=${select}&$orderby=receivedDateTime desc`);
  if (!result.ok) return result;
  return { ok: true, data: (result.data.value || []).map((item) => ({
    ext: `outlook:${item.id}`,
    subject: item.subject || '(无主题)',
    preview: item.bodyPreview || '',
    body: item.body && item.body.content ? stripHtml(item.body.content) : (item.bodyPreview || ''),
    from: {
      name: (item.from && item.from.emailAddress && item.from.emailAddress.name) || '',
      email: (item.from && item.from.emailAddress && item.from.emailAddress.address) || '',
    },
    date: Date.parse(item.receivedDateTime) || Date.now(),
    unread: !item.isRead,
    attachments: item.hasAttachments ? 1 : 0,
  })) };
}

function stripHtml(html) {
  const doc = document.createElement('div');
  doc.innerHTML = html;
  return (doc.textContent || '').replace(/\s+\n/g, '\n').trim();
}

export async function send(to, subject, body) {
  const result = await graph('/me/sendMail', {
    method: 'POST',
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: 'Text', content: body },
        toRecipients: [{ emailAddress: { address: to } }],
      },
      saveToSentItems: true,
    }),
  });
  if (!result.ok) return result;
  return { ok: true };
}
