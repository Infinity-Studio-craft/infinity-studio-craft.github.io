// 第三方登录与两步验证工具：GitHub 身份校验、TOTP、恢复码。

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function randomBase32(length = 32) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) out += BASE32[bytes[i] % 32];
  return out;
}

export function randomBase62(length = 5) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) out += BASE62[bytes[i] % 62];
  return out;
}

function base32Decode(input) {
  const clean = String(input).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

async function hmacSha1(key, message) {
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, message);
  return new Uint8Array(signature);
}

export async function totp(secret, at = Date.now(), step = 30, digits = 6) {
  const counter = Math.floor(at / 1000 / step);
  const buffer = new Uint8Array(8);
  let value = counter;
  for (let i = 7; i >= 0; i -= 1) {
    buffer[i] = value & 0xff;
    value = Math.floor(value / 256);
  }
  const digest = await hmacSha1(base32Decode(secret), buffer);
  const offset = digest[digest.length - 1] & 0x0f;
  const code = ((digest[offset] & 0x7f) << 24)
    | ((digest[offset + 1] & 0xff) << 16)
    | ((digest[offset + 2] & 0xff) << 8)
    | (digest[offset + 3] & 0xff);
  return String(code % 10 ** digits).padStart(digits, '0');
}

export async function verifyTotp(secret, input, windowSteps = 1) {
  const code = String(input || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(code)) return false;
  const now = Date.now();
  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const candidate = await totp(secret, now + offset * 30000);
    if (candidate === code) return true;
  }
  return false;
}

export function makeRecoveryCodes(count = 12) {
  const now = new Date();
  const stamp = `${String(now.getFullYear()).slice(2)}_${String(now.getMonth() + 1).padStart(2, '0')}`;
  const codes = [];
  for (let i = 0; i < count; i += 1) {
    const groups = Array.from({ length: 5 }, () => randomBase62(5)).join('-');
    codes.push(`${groups}_${stamp}`);
  }
  return codes;
}

export function otpauthUri(username, secret) {
  return `otpauth://totp/Infinity:${encodeURIComponent(username)}?secret=${secret}&issuer=Infinity&algorithm=SHA1&digits=6&period=30`;
}

export function normalizeRecovery(code) {
  return String(code || '').trim().toUpperCase().replace(/\s+/g, '');
}

export async function githubIdentity(token) {
  const response = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${String(token || '').trim()}`, Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) return { ok: false, status: response.status };
  const profile = await response.json();
  let email = profile.email || '';
  if (!email) {
    try {
      const list = await fetch('https://api.github.com/user/emails', {
        headers: { Authorization: `Bearer ${String(token).trim()}`, Accept: 'application/vnd.github+json' },
      });
      if (list.ok) {
        const emails = await list.json();
        const primary = emails.find((item) => item.primary) || emails[0];
        if (primary) email = primary.email;
      }
    } catch {
      /* 忽略 */
    }
  }
  return {
    ok: true,
    login: profile.login,
    name: profile.name || profile.login,
    email: email || `${profile.login}@users.noreply.github.com`,
    avatar: profile.avatar_url || '',
  };
}

export function microsoftClientId() {
  return (typeof window !== 'undefined' && window.__MS_CLIENT_ID__) || '';
}

export function microsoftRedirect() {
  return `${location.origin}/login/microsoft/callback`;
}

export async function startMicrosoftLogin(returnPath, gate) {
  const clientId = microsoftClientId();
  if (!clientId) return { ok: false, reason: 'unconfigured' };
  const verifier = randomBase32(64).toLowerCase();
  sessionStorage.setItem('infinity.ms.verifier', verifier);
  sessionStorage.setItem('infinity.ms.return', returnPath);
  sessionStorage.setItem('infinity.ms.gate', gate || '');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', microsoftRedirect());
  url.searchParams.set('scope', 'openid profile email User.Read');
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', 'infinity');
  return { ok: true, url: url.toString() };
}

export async function completeMicrosoftLogin(code) {
  const clientId = microsoftClientId();
  const verifier = sessionStorage.getItem('infinity.ms.verifier') || '';
  if (!clientId || !code || !verifier) return { ok: false };
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: microsoftRedirect(),
    code_verifier: verifier,
    scope: 'openid profile email User.Read',
  });
  const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!tokenResponse.ok) return { ok: false };
  const token = await tokenResponse.json();
  const me = await fetch('https://graph.microsoft.com/v1.0/me', { headers: { Authorization: `Bearer ${token.access_token}` } });
  if (!me.ok) return { ok: false };
  const profile = await me.json();
  const email = profile.mail || profile.userPrincipalName || '';
  return {
    ok: true,
    profile: {
      login: String(email.split('@')[0] || profile.id || '').toLowerCase(),
      name: profile.displayName || '',
      email,
    },
  };
}
