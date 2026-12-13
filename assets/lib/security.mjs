// 两步验证与恢复码：标准 TOTP（SHA-1，30 秒，6 位）+ 一次性恢复码。

import crypto from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(text) {
  const clean = String(text || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) continue;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateSecret(bytes = 20) {
  return base32Encode(crypto.randomBytes(bytes));
}

export function totpCode(secret, { offset = 0, step = 30, digits = 6 } = {}) {
  const key = base32Decode(secret);
  if (!key.length) return '';
  const counter = Math.floor(Date.now() / 1000 / step) + offset;
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const digest = crypto.createHmac('sha1', key).update(buffer).digest();
  const start = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[start] & 0x7f) << 24) | ((digest[start + 1] & 0xff) << 16) | ((digest[start + 2] & 0xff) << 8) | (digest[start + 3] & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
}

export function verifyTotp(secret, code, window = 1) {
  const target = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(target) || !secret) return false;
  for (let offset = -window; offset <= window; offset += 1) {
    if (totpCode(secret, { offset }) === target) return true;
  }
  return false;
}

export function otpauthUrl({ secret, account, issuer = 'Infinity' }) {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function hashRecovery(code) {
  return crypto.createHash('sha256').update(`infinity:${String(code).trim().toUpperCase()}`).digest('hex');
}

export function generateRecoveryCodes(count = 10) {
  const codes = [];
  for (let index = 0; index < count; index += 1) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
  }
  return codes;
}

export function sealRecoveryCodes(codes) {
  return codes.map((code) => hashRecovery(code));
}

export function matchRecoveryCode(sealed, code) {
  if (!Array.isArray(sealed) || !code) return -1;
  const hashed = hashRecovery(code);
  return sealed.findIndex((item) => item === hashed);
}
