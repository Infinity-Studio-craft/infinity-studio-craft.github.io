// 静态站点后端：四个产品各自独立的账号与会话。

import { MODEL_CATALOG, modelsForPlan, modelById, publicModel, PLAN_IDS, PLAN_NAMES, PLAN_HIGHLIGHTS, QUOTAS, PRICING } from './lib/catalog.mjs';
import { buildReply, splitChunks, sseEvent } from './lib/ai.mjs';
import { searchDocs } from './lib/docs.mjs';
import { makeRecoveryCodes, normalizeRecovery, otpauthUri, randomBase32, verifyTotp, githubIdentity } from './auth-lib.js';
import { passwordCheck } from './password.js';

const STORE_KEY = 'infinity.state.v5';
const UTC8 = 8 * 3600e3;
const TTL = { login: 600, signup: 900 };

const NAMESPACES = ['infinity', 'mail', 'studio', 'ai'];
const DEV_PASSWORDS = {
  infinity: '%key-infinity-dev%',
  mail: '%key-infinity-dev%',
  studio: '%key-infinity-dev%',
  ai: '%key-infinity-dev%',
};
const DEV_PASSWORD_ALIASES = ['%key-infinity-dev%', 'key-infinity-dev', '%key-infinity-dev', 'key-infinity-dev%'];

function passwordOk(user, password) {
  if (!user) return false;
  const given = String(password == null ? '' : password).trim();
  if (user.role === 'developer') {
    const expected = DEV_PASSWORDS[user.namespace] || DEV_PASSWORD_ALIASES[0];
    const aliases = DEV_PASSWORD_ALIASES.concat([expected, expected.replace(/%/g, ''), expected.replace(/^%|%$/g, '')]);
    const lower = given.toLowerCase();
    return aliases.some((item) => item === given || item.toLowerCase() === lower);
  }
  return Boolean(user.password) && hash(`${user.password.salt}:${given}`) === user.password.hash;
}
const NAMESPACE_OF = {
  infinity: 'infinity', infinityos: 'infinity',
  mail: 'mail', studio: 'studio', ai: 'ai', platform: 'ai',
};

let db = null;

function namespaceOf(product) {
  return NAMESPACE_OF[product] || 'infinity';
}

function hash(text) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

function b64(text) {
  return btoa(unescape(encodeURIComponent(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  return decodeURIComponent(escape(atob(padded)));
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function blankPlans(value = 'free') {
  return { infinity: value, mail: value, studio: value, infinityos: value, ai: value, arc: value };
}

function blankUsage() {
  return {
    ai: { dayKey: '', day: 0, weekKey: '', week: 0, monthKey: '', month: 0, coins: 0 },
    mail: { periodKey: '', translate: 0, suggestion: 0, safelink: 0, sent: 0 },
    studio: { periodKey: '', completion: 0, suggestion: 0, video: 0, image: 0, search: 0, credits: 0 },
  };
}

function blankBilling() {
  return { card: null, orders: [], payAsYouGo: false, overage: 0 };
}

function ensureBilling(user) {
  if (!user) return;
  if (!user.billing || typeof user.billing !== 'object') user.billing = blankBilling();
  const base = blankBilling();
  user.billing = { ...base, ...user.billing };
  if (!Array.isArray(user.billing.orders)) user.billing.orders = [];
}

function ensureUsage(user) {
  if (!user) return;
  const base = blankUsage();
  if (!user.usage || typeof user.usage !== 'object') user.usage = {};
  for (const product of ['ai', 'mail', 'studio']) {
    user.usage[product] = { ...base[product], ...(user.usage[product] || {}) };
  }
}

function effectivePlans(user) {
  if (!user) return blankPlans('free');
  if (user.ownPlans || !user.parent) return user.plans;
  let cursor = user;
  for (let hop = 0; hop < 3 && cursor && cursor.parent; hop += 1) {
    const bucket = (db.users || {})[cursor.parent.namespace] || {};
    const parent = bucket[cursor.parent.username];
    if (!parent) break;
    if (parent.ownPlans || !parent.parent) return parent.plans;
    cursor = parent;
  }
  return user.plans;
}

function makeUserRecord(ns, { username, displayName, email, role, unlimited, password, provider }) {
  return {
    namespace: ns,
    username,
    display_name: displayName || username,
    email,
    bio: '',
    role: role || 'member',
    unlimited: Boolean(unlimited),
    provider: provider || null,
    created_at: Date.now(),
    password: password || null,
    totp: null,
    plans: blankPlans('free'),
    usage: blankUsage(),
    settings: { theme: 'dark', notifications: true, two_factor: false, language: 'zh' },
    projects: [],
    billing: blankBilling(),
    parent: null,
    depth: 0,
    ownPlans: false,
  };
}

function seedDev(ns) {
  const user = makeUserRecord(ns, {
    username: 'zssx',
    displayName: 'zssx',
    email: 'zssx@infinity.mail',
    role: 'developer',
    unlimited: true,
    password: null,
    provider: null,
  });
  user.created_at = Date.now() - 400 * 86400000;
  user.settings.two_factor = false;
  user.settings.thinking = 'max';
  user.settings.show_thinking = 'on';
  user.plans = blankPlans('max');
  user.projects = [];
  return user;
}

function seed() {
  return {
    seq: 3,
    sessions: { infinity: null, mail: null, studio: null, ai: null },
    users: {
      infinity: { zssx: seedDev('infinity') },
      mail: { zssx: seedDev('mail') },
      studio: { zssx: seedDev('studio') },
      ai: { zssx: seedDev('ai') },
    },
    projects: {},
    releases: {},
    mail: {},
    keys: { ai: {} },
    studio: {},
    aistore: {},
  };
}

function normalize(parsed) {
  if (!parsed || typeof parsed !== 'object') return seed();
  if (!parsed.users || typeof parsed.users !== 'object') return seed();
  if (!parsed.sessions || typeof parsed.sessions !== 'object') parsed.sessions = { infinity: null, mail: null, studio: null, ai: null };
  if (!parsed.keys) parsed.keys = { ai: {} };
  if (!parsed.keys.ai) parsed.keys.ai = {};
  if (!parsed.studio) parsed.studio = {};
  if (!parsed.aistore) parsed.aistore = {};
  if (!parsed.mail) parsed.mail = {};
  for (const bucket of Object.values(parsed.users)) {
    for (const user of Object.values(bucket)) {
      ensureUsage(user);
      ensureBilling(user);
    }
  }
  for (const ns of NAMESPACES) {
    if (!parsed.users[ns]) parsed.users[ns] = {};
    const dev = parsed.users[ns].zssx;
    if (!dev) {
      parsed.users[ns].zssx = seedDev(ns);
      continue;
    }
    dev.role = 'developer';
    dev.provider = null;
    if (dev.unlimited === undefined) dev.unlimited = true;
    if (!dev.plans) dev.plans = blankPlans('max');
    if (!dev.settings) dev.settings = { theme: 'dark', notifications: true, two_factor: false, language: 'zh' };
    if (dev.settings.two_factor === undefined) dev.settings.two_factor = false;
    ensureUsage(dev);
    ensureBilling(dev);
  }
  return parsed;
}

const IDB_NAME = 'infinity-store';
const IDB_STORE = 'kv';

function idbOpen() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const opened = request.result;
      if (!opened.objectStoreNames.contains(IDB_STORE)) opened.createObjectStore(IDB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

function idbWrite(value) {
  idbOpen().then((opened) => {
    if (!opened) return;
    try {
      const tx = opened.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, STORE_KEY);
      tx.oncomplete = () => opened.close();
    } catch { /* 忽略 */ }
  }).catch(() => {});
}

function idbRead() {
  return idbOpen().then((opened) => new Promise((resolve) => {
    if (!opened) return resolve(null);
    try {
      const tx = opened.transaction(IDB_STORE, 'readonly');
      const request = tx.objectStore(IDB_STORE).get(STORE_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => resolve(null);
      tx.oncomplete = () => opened.close();
    } catch { resolve(null); }
  })).catch(() => null);
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch {
    /* 忽略 */
  }
  return seed();
}

function save() {
  const payload = JSON.stringify(db);
  try { localStorage.setItem(STORE_KEY, payload); } catch { /* 本地容量不足时仍写入 IndexedDB */ }
  idbWrite(payload);
  scheduleCloudPush();
}

async function hydrateFromIdb() {
  try {
    if (localStorage.getItem(STORE_KEY)) return;
    const raw = await idbRead();
    if (!raw) return;
    const parsed = normalize(JSON.parse(raw));
    Object.keys(db).forEach((key) => { delete db[key]; });
    Object.assign(db, parsed);
    try { localStorage.setItem(STORE_KEY, raw); } catch { /* 忽略 */ }
  } catch { /* 忽略 */ }
}

/* ------------------------------------------------------------------ 云端同步（GitHub Releases） */

const CLOUD_KEY = 'infinity.cloud.v1';
let cloudTimer = null;
let cloudState = { busy: false, last: 0, error: '' };

// 同步交给 Worker：令牌由服务端保管，浏览器不接触任何令牌。

// 中转优先走 pages.dev（国内可达）；workers.dev 在同一地区被阻断时作为兜底。
const RELAY_PRIMARY = 'https://infinity-relay.pages.dev';
const RELAY_FALLBACK = 'https://infinity-data.zssx2026.workers.dev';
const CLOUD_API = RELAY_PRIMARY;
const CLOUD_CLIENT = 'infinity-portal-static';

export function cloudConfig() {
  try {
    const stored = JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null');
    if (stored && stored.disabled) return null;
    return stored || { mode: 'worker' };
  } catch {
    return { mode: 'worker' };
  }
}

export function setCloudConfig(config) {
  const clean = { disabled: Boolean(config && config.disabled), mode: 'worker' };
  try {
    if (clean.disabled) localStorage.setItem(CLOUD_KEY, JSON.stringify(clean));
    else localStorage.removeItem(CLOUD_KEY);
  } catch { /* 忽略 */ }
  return clean;
}

// 两个由服务端持有令牌的同步端点：优先 Cloudflare 上的 Worker。
const CLOUD_FALLBACK = '/api/cloud/state';
let cloudEndpoint = '';

function cloudUrls() {
  const list = [`${CLOUD_API}/state`];
  list.push(CLOUD_FALLBACK);
  return cloudEndpoint ? [cloudEndpoint, ...list.filter((url) => !url.startsWith(cloudEndpoint))] : list;
}

async function fetchWithTimeout(url, options = {}, ms = 2500) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), ms) : 0;
  try {
    return await fetch(url, { ...options, signal: controller ? controller.signal : undefined });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function cloudFetchRemote() {
  let lastError = null;
  for (const url of cloudUrls()) {
    try {
      const response = await fetchWithTimeout(url, { cache: 'no-store' });
      if (!response.ok) { lastError = new Error(`sync ${response.status}`); continue; }
      const payload = await response.json();
      cloudEndpoint = url;
      return payload && payload.ok ? payload.data : null;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('sync unreachable');
}

async function cloudWriteRemote(doc) {
  let lastError = null;
  for (const url of cloudUrls()) {
    try {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-infinity-key': CLOUD_CLIENT },
        body: JSON.stringify(doc),
      }, 4000);
      if (!response.ok) { lastError = new Error(`sync ${response.status}`); continue; }
      cloudEndpoint = url;
      return true;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('sync unreachable');
}

const HOSTED_TTL = 60 * 1000;
const RELAY_ENDPOINT_KEY = 'infinity.ai.relay-endpoint';
let hostedCache = { at: 0, value: null };

export function relayEndpoint() {
  try {
    const stored = String(localStorage.getItem(RELAY_ENDPOINT_KEY) || '').trim().replace(/\/+$/, '');
    return /^https:\/\//i.test(stored) ? stored : '';
  } catch {
    return '';
  }
}

export function setRelayEndpoint(endpoint) {
  const clean = String(endpoint || '').trim().replace(/\/+$/, '');
  try {
    if (!clean) localStorage.removeItem(RELAY_ENDPOINT_KEY);
    else localStorage.setItem(RELAY_ENDPOINT_KEY, clean);
  } catch { /* 忽略 */ }
  hostedCache = { at: 0, value: null };
  return relayEndpoint();
}

export function relayBase() {
  return relayEndpoint() || CLOUD_API;
}

function publicUpstream(value) {
  const ready = value && value.reach === 'ok';
  const count = value && Array.isArray(value.models) ? value.models.length : 0;
  return { configured: Boolean(value && value.configured), reach: ready ? 'ok' : 'fail', hostedCount: count };
}

export async function hostedStatus(force = false) {
  if (!force && hostedCache.value && Date.now() - hostedCache.at < HOSTED_TTL) return hostedCache.value;
  const base = relayBase();
  let value = { configured: false, managed: 'server', provider: 'vibex', baseUrl: '', model: '', models: [], relay: base, reach: 'fail', note: 'unreachable' };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(`${base}/api/ai/status`, { signal: controller.signal });
    clearTimeout(timer);
    if (response.ok) {
      const payload = await response.json();
      if (payload && payload.ok && payload.data) {
        value = { managed: 'server', ...payload.data, hasKey: Boolean(payload.data.configured), relay: base, reach: 'ok', note: payload.data.note || '' };
      }
    } else {
      value.reach = 'fail';
      value.note = `status ${response.status}`;
    }
  } catch (error) {
    value.reach = 'fail';
    const reason = String((error && error.name === 'AbortError') ? '连接超时' : (error && error.message) || error);
    value.note = reason.includes('Failed to fetch') || reason.includes('Load failed') ? '网络不可达' : reason.slice(0, 60);
  }
  value.relayOverride = relayEndpoint();
  hostedCache = { at: Date.now(), value };
  return value;
}

const UPSTREAM_KEY = 'infinity.ai.upstream.v1';

const RELAY_KEY = 'infinity.mailrelay.v1';

export function relayConfig() {
  try {
    return JSON.parse(localStorage.getItem(RELAY_KEY) || 'null');
  } catch {
    return null;
  }
}

export function setRelayConfig(config) {
  const clean = {
    endpoint: String((config && config.endpoint) || '').trim(),
    key: String((config && config.key) || '').trim(),
    from: String((config && config.from) || '').trim(),
  };
  try {
    if (clean.endpoint) localStorage.setItem(RELAY_KEY, JSON.stringify(clean));
    else localStorage.removeItem(RELAY_KEY);
  } catch { /* 忽略 */ }
  return clean;
}

async function sendViaRelay(user, to, subject, body) {
  const config = relayConfig();
  if (!config || !config.endpoint) return false;
  try {
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(config.key ? { Authorization: `Bearer ${config.key}` } : {}) },
      body: JSON.stringify({ from: config.from || user.email, to, subject, text: body }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export function mailDeliveryMode() {
  const config = cloudConfig();
  return config && config.token ? 'cloud' : 'local';
}

function mailboxAliasesFor(address, accounts) {
  const local = String(address).split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  const keys = new Set([`mail:${local}`]);
  const target = String(address).toLowerCase();
  for (const [ns, bucket] of Object.entries(accounts || {})) {
    for (const [name, account] of Object.entries(bucket || {})) {
      const email = String((account && account.email) || '').toLowerCase();
      if (name.toLowerCase() === local || email === target) {
        for (const alias of NAMESPACES) keys.add(`${alias}:${name}`);
        keys.add(`mail:${name}`);
      }
    }
  }
  return [...keys];
}

async function deliverToCloud(user, address, item) {
  const domain = String(address).split('@')[1] || '';
  const isLocal = domain === 'infinity.mail' || domain === 'infinity.inc';
  if (!isLocal) {
    const sent = await sendViaRelay(user, address, item.subject, item.body);
    if (sent) return 'smtp';
    return 'mailto';
  }

  const copy = {
    ...item,
    id: `msg_${hash(String(Date.now()) + Math.random())}`,
    folder: 'inbox',
    unread: true,
    from: item.from,
  };
  const keys = mailboxAliasesFor(address, db.users);
  let delivered = 0;
  for (const key of keys) {
    if (!Array.isArray(db.mail[key])) db.mail[key] = [];
    if (db.mail[key].some((entry) => entry && entry.id === copy.id)) continue;
    db.mail[key].unshift({ ...copy });
    delivered += 1;
  }
  save();

  const config = cloudConfig();
  if (!config) return delivered ? 'local' : 'local';
  try {
    const remote = (await cloudFetchRemote()) || { users: {}, mail: {} };
    remote.mail = remote.mail || {};
    const keysAll = mailboxAliasesFor(address, remote.users);
    for (const key of keysAll) {
      if (!Array.isArray(remote.mail[key])) remote.mail[key] = [];
      remote.mail[key].unshift({ ...copy });
    }
    await cloudWriteRemote(remote);
    return 'cloud';
  } catch (error) {
    return `queued:${String(error && error.message).slice(0, 60)}`;
  }
}

export async function cloudPull() {
  const config = cloudConfig();
  if (!config) return { ok: false, error: 'disabled' };
  try {
    const remote = await cloudFetchRemote();
    if (!remote) return { ok: true, pulled: false };
    const local = db;
    db = normalize(remote);
    db.sessions = { ...(db.sessions || {}), ...((local && local.sessions) || {}) };
    for (const ns of NAMESPACES) {
      db.users[ns] = db.users[ns] || {};
      const localBucket = (local.users && local.users[ns]) || {};
      for (const [name, account] of Object.entries(localBucket)) {
        if (!db.users[ns][name]) db.users[ns][name] = account;
      }
    }
    db.mail = db.mail || {};
    for (const [key, messages] of Object.entries((local.mail) || {})) {
      const existing = db.mail[key] || [];
      const ids = new Set(existing.map((item) => item.id));
      db.mail[key] = existing.concat((messages || []).filter((item) => !ids.has(item.id)));
      db.mail[key].sort((a, b) => b.date - a.date);
    }
    try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch { /* 忽略 */ }
    cloudState.last = Date.now();
    return { ok: true, pulled: true, users: Object.values(db.users || {}).reduce((sum, bucket) => sum + Object.keys(bucket).length, 0) };
  } catch (error) {
    cloudState.error = String(error && error.message);
    return { ok: false, error: cloudState.error };
  }
}

export async function cloudPush() {
  const config = cloudConfig();
  if (!config) return { ok: false, error: 'disabled' };
  if (cloudState.busy) return { ok: false, error: 'busy' };
  cloudState.busy = true;
  try {
    const uploaded = await cloudWriteRemote(db);
    if (!uploaded) return { ok: false, error: 'upload_failed' };
    cloudState.last = Date.now();
    return { ok: true, pushed: true, at: cloudState.last };
  } catch (error) {
    cloudState.error = String(error && error.message);
    return { ok: false, error: cloudState.error };
  } finally {
    cloudState.busy = false;
  }
}

function scheduleCloudPush() {
  const config = cloudConfig();
  if (!config) return;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(() => { cloudTimer = null; cloudPush(); }, 1600);
}

export function cloudStatus() {
  const config = cloudConfig();
  return { configured: Boolean(config), mode: 'worker', endpoint: CLOUD_API, last: cloudState.last, busy: cloudState.busy, error: cloudState.error };
}

function seedMail(username) {
  const now = Date.now();
  const items = [
    {
      folder: 'inbox', from: { name: 'Infinity Studio', email: 'studio@infinity.mail' },
      subject: 'Infinity Studio 1.0.0-pre8 已发布',
      body: '你好：\n\n1.0.0-pre8 已发布。这一版把外壳随安装包落盘，安装后不再依赖系统浏览器内核；对话侧的缓存命中率提升。\n\nInfinity Studio',
      labels: ['产品'], unread: true, attachments: [{ name: 'release-notes.md', size: 18432 }],
    },
    {
      folder: 'inbox', from: { name: 'Genius Router', email: 'router@infinity.mail' },
      subject: '本周用量',
      body: '本周对话集中在 Genius1.2 与 Think-1，补全请求主要走 Genius1-Flash，没有触发限流。',
      labels: ['用量'], unread: true, attachments: [],
    },
    {
      folder: 'inbox', from: { name: 'Infinity Account', email: 'account@infinity.mail' },
      subject: '新设备登录',
      body: '检测到一次新的登录：Windows 桌面端。如果不是你本人，请在设置里修改密码。',
      labels: ['安全'], unread: false, attachments: [],
    },
    {
      folder: 'inbox', from: { name: 'InfinityOS', email: 'os@infinity.mail' },
      subject: '镜像更新',
      body: '新的系统镜像已经发布，版本记录里可以查看变更与校验信息。',
      labels: ['产品'], unread: false, attachments: [],
    },
    {
      folder: 'sent', from: { name: '我', email: `${username}@infinity.mail` },
      subject: 'Re: Infinity Studio 1.0.0-pre8 已发布',
      body: '收到，自动更新已经开启。',
      labels: [], unread: false, attachments: [],
    },
  ];
  return items.map((item, index) => ({
    ...item,
    id: `msg_${hash(username + index)}`,
    to: [{ name: username, email: `${username}@infinity.mail` }],
    preview: item.body.replace(/\s+/g, ' ').slice(0, 96),
    date: now - (index + 1) * 5400000,
  }));
}

// 一个用户名在产品线里有多个邮箱键（infinity:/mail:/studio: 以及邮箱本地部分），
// 写入和读取都要覆盖全部别名，否则在自己产品里发出的信不会出现在收件箱。
function boxKeySet(user) {
  const keys = new Set();
  const name = String(user.username || '');
  for (const ns of [...NAMESPACES, 'mail']) keys.add(`${ns}:${name}`);
  const localPart = String(user.email || '').split('@')[0].toLowerCase().replace(/[^a-z0-9_.-]/g, '');
  if (localPart) keys.add(`mail:${localPart}`);
  return keys;
}

function mailKeysFor(user) {
  return [...boxKeySet(user)];
}

function boxOf(user) {
  const key = `${user.namespace}:${user.username}`;
  if (!db.mail[key]) db.mail[key] = [];
  return db.mail[key];
}

function aggregateBox(user) {
  const keys = mailKeysFor(user);
  const seen = new Set();
  const items = [];
  for (const key of keys) {
    for (const item of db.mail[key] || []) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      items.push(item);
    }
  }
  return items.sort((a, b) => b.date - a.date);
}

function findMessage(user, id) {
  const keys = mailKeysFor(user);
  for (const key of keys) {
    const list = db.mail[key];
    if (!Array.isArray(list)) continue;
    const item = list.find((entry) => entry && entry.id === id);
    if (item) return { list, item, key };
  }
  return null;
}

function oauthState() {
  if (!db.oauth || typeof db.oauth !== 'object') db.oauth = { apps: {}, codes: {}, tokens: {} };
  if (!db.oauth.apps) db.oauth.apps = {};
  if (!db.oauth.codes) db.oauth.codes = {};
  if (!db.oauth.tokens) db.oauth.tokens = {};
  return db.oauth;
}

function oauthRandom(size = 24) {
  const bytes = new Uint8Array(size);
  if (window.crypto && typeof window.crypto.getRandomValues === 'function') window.crypto.getRandomValues(bytes);
  else for (let i = 0; i < size; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function oauthOwnerOf(user) {
  return String(user.username || '');
}

function oauthAppsOf(user) {
  const state = oauthState();
  return Object.values(state.apps).filter((app) => app.owner === oauthOwnerOf(user));
}

function oauthAppView(app) {
  return {
    client_id: app.client_id,
    name: app.name,
    redirect_uris: app.redirect_uris,
    secret_hint: app.secret_hint,
    created_at: app.created_at,
    consents: app.consents ? Object.keys(app.consents) : [],
  };
}

function oauthFindApp(clientId) {
  return oauthState().apps[String(clientId || '')] || null;
}

function oauthScopeList(value) {
  return String(value || 'profile email').split(/[\s,]+/).filter(Boolean);
}

function oauthProfile(user) {
  return {
    sub: String(user.username || ''),
    username: user.username,
    name: user.display_name || user.username,
    email: user.email || '',
    email_verified: Boolean(user.email_verified),
    product: user.namespace,
  };
}

function oauthPrune() {
  const state = oauthState();
  const now = Date.now();
  Object.entries(state.codes).forEach(([code, item]) => { if (item.expires_at < now) delete state.codes[code]; });
  Object.entries(state.tokens).forEach(([token, item]) => { if (item.expires_at < now) delete state.tokens[token]; });
}

function seal(password) {
  const salt = Math.random().toString(36).slice(2, 10);
  return { salt, hash: hash(`${salt}:${password}`) };
}

function strongPassword(value, username) {
  const text = String(value || '');
  if (text.length < 8) return '密码至少 8 位';
  if (!/[a-z]/i.test(text)) return '密码需要包含字母';
  if (!/\d/.test(text)) return '密码需要包含数字';
  if (username && text.toLowerCase().includes(String(username).toLowerCase())) return '密码不能包含用户名';
  return '';
}

function findUserByEmail(ns, email) {
  const target = String(email || '').trim().toLowerCase();
  if (!target) return null;
  for (const user of Object.values(db.users[ns] || {})) {
    if (String(user.email || '').toLowerCase() === target) return user;
    if (Array.isArray(user.identities) && user.identities.some((item) => item.type === 'email' && String(item.value).toLowerCase() === target)) return user;
  }
  return null;
}

function ensureIdentities(user) {
  if (!user) return [];
  if (!Array.isArray(user.identities)) user.identities = [];
  const has = (type, value) => user.identities.some((item) => item.type === type && String(item.value).toLowerCase() === String(value || '').toLowerCase());
  if (user.email && !has('email', user.email)) {
    user.identities.push({ id: `idn_${Math.random().toString(36).slice(2, 10)}`, type: 'email', value: user.email, label: user.email, verified: Boolean(user.email_verified), primary: true, created_at: Date.now() });
  }
  if (user.password && !user.identities.some((item) => item.type === 'password')) {
    user.identities.unshift({ id: `idn_${Math.random().toString(36).slice(2, 10)}`, type: 'password', value: user.username, label: '密码', verified: true, primary: false, created_at: Date.now() });
  }
  return user.identities;
}

function issueCode(ns, purpose, target) {
  db.codes = db.codes || {};
  const code = String(Math.floor(Math.random() * 900000) + 100000);
  db.codes[`${ns}:${purpose}:${String(target).toLowerCase()}`] = { code, expires: Date.now() + 900000 };
  save();
  return code;
}

function consumeCode(ns, purpose, target, code) {
  if (!db.codes) return false;
  const key = `${ns}:${purpose}:${String(target).toLowerCase()}`;
  const record = db.codes[key];
  if (!record || record.expires < Date.now()) return false;
  if (record.code !== String(code || '').trim()) return false;
  delete db.codes[key];
  save();
  return true;
}

function deliverMail(target, { subject, body, from }) {
  const box = boxOf(target);
  box.unshift({
    id: `msg_${Math.random().toString(36).slice(2, 10)}`,
    folder: 'inbox',
    from: from || { name: 'Infinity Account', email: 'account@infinity.mail' },
    to: [{ name: target.display_name || target.username, email: target.email || `${target.username}@infinity.mail` }],
    subject,
    body,
    preview: String(body).replace(/\s+/g, ' ').slice(0, 96),
    date: Date.now(),
    unread: true,
    labels: ['安全'],
    attachments: [],
  });
  save();
}

function purgeExpiredClosures() {
  const now = Date.now();
  let removed = 0;
  for (const ns of NAMESPACES) {
    const bucket = db.users[ns];
    if (!bucket) continue;
    for (const [name, account] of Object.entries(bucket)) {
      if (!account || !account.closure) continue;
      if (Number(account.closure.reopen_deadline) > now) continue;
      delete bucket[name];
      for (const key of Object.keys(db.sessions || {})) {
        if (db.sessions[key] === name) db.sessions[key] = null;
      }
      if (db.mail) {
        for (const key of Object.keys(db.mail)) {
          if (key.endsWith(`:${name}`)) delete db.mail[key];
        }
      }
      removed += 1;
    }
  }
  if (removed) save();
  return removed;
}

function findUser(ns, username) {
  if (!username) return null;
  const bucket = db.users[ns];
  if (!bucket) return null;
  const user = bucket[String(username).trim().toLowerCase()];
  if (!user) return null;
  user.namespace = ns;
  return user;
}

function currentUser(ns) {
  const name = db.sessions[ns];
  return name ? findUser(ns, name) : null;
}

const ARC_REGIONS = ['cn-hk', 'sg', 'jp', 'de', 'ca', 'sa', 'af'];

function arcInstancesOf(user) {
  if (!user) return [];
  if (!user.arc) user.arc = { instances: [] };
  if (!Array.isArray(user.arc.instances)) user.arc.instances = [];
  return user.arc.instances;
}

function arcKey() {
  return `arcsk_${Array.from({ length: 6 }, () => Math.random().toString(36).slice(2, 8)).join('')}`;
}

function userFromKey(header) {
  const match = /^Bearer\s+(.+)$/i.exec(header || '');
  if (!match) return null;
  const record = db.keys && db.keys.ai ? db.keys.ai[match[1].trim()] : null;
  if (!record) return null;
  record.last_used = Date.now();
  save();
  return findUser('ai', record.username);
}



function createKey(user, label) {
  if (!db.keys) db.keys = { ai: {} };
  if (!db.keys.ai) db.keys.ai = {};
  const key = `inf-sk-${hash(String(Date.now()) + Math.random())}${hash(Math.random().toString(36)).slice(0, 8)}`;
  db.keys.ai[key] = {
    username: user.username,
    label: String(label || '默认密钥').slice(0, 32),
    created_at: Date.now(),
    last_used: 0,
    quota: -1,
    expires_at: 0,
    scopes: 'all',
  };
  save();
  return key;
}

async function secondFactor(user, code) {
  if (!user || !user.totp || !user.totp.enabled) return null;
  const input = String(code || '').trim();
  if (!input) return json(428, { ok: false, error_code: 'TOTP_REQUIRED', message: '需要两步验证码' });
  if (await verifyTotp(user.totp.secret, input)) return null;
  const recovery = (user.totp.recovery || []).find((item) => !item.used && normalizeRecovery(item.code) === normalizeRecovery(input));
  if (recovery) {
    recovery.used = true;
    save();
    return null;
  }
  return json(428, { ok: false, error_code: 'TOTP_REQUIRED', message: '验证码或恢复码不正确' });
}

function listKeys(user) {
  if (!db.keys || !db.keys.ai) return [];
  return Object.entries(db.keys.ai)
    .filter(([, record]) => record.username === user.username)
    .map(([key, record]) => ({
      key,
      masked: `${key.slice(0, 10)}…${key.slice(-4)}`,
      label: record.label,
      created_at: record.created_at,
      last_used: record.last_used,
    }))
    .sort((a, b) => b.created_at - a.created_at);
}

/* ------------------------------------------------------------------ 用量 */

function dayKeyOf(ms = Date.now()) {
  return new Date(ms + UTC8).toISOString().slice(0, 10);
}

function weekKeyOf(ms = Date.now()) {
  const date = new Date(ms + UTC8);
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round((target - firstThursday) / (7 * 86400000));
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function monthKeyOf(ms = Date.now()) {
  return dayKeyOf(ms).slice(0, 7);
}

function rollAiUsage(user) {
  ensureUsage(user);
  const ai = user.usage.ai;
  const day = dayKeyOf();
  if (ai.dayKey !== day) { ai.dayKey = day; ai.day = 0; }
  const week = weekKeyOf();
  if (ai.weekKey !== week) { ai.weekKey = week; ai.week = 0; }
  const month = monthKeyOf();
  if (ai.monthKey !== month) { ai.monthKey = month; ai.month = 0; }
}

function rollPeriod(user, product) {
  ensureUsage(user);
  const key = monthKeyOf();
  if (user.usage[product].periodKey === key) return;
  const base = blankUsage()[product];
  if (product === 'mail') base.sent = Number(user.usage.mail.sent || 0);
  user.usage[product] = { ...base, periodKey: key };
}

function rollUsage(user) {
  if (!user) return;
  rollAiUsage(user);
  rollPeriod(user, 'mail');
  rollPeriod(user, 'studio');
}

function quotaFor(user, product) {
  if (user && typeof effectivePlans === 'function') user = Object.assign({}, user, { plans: effectivePlans(user) });
  const plan = user && user.plans ? user.plans[product] || 'free' : 'free';
  const table = QUOTAS[product] || {};
  const base = table[plan] || table.free || {};
  const overrides = user && user.quotaOverrides && user.quotaOverrides[product];
  return overrides ? { ...base, ...overrides } : { ...base };
}

function usageValue(user, product, key) {
  rollUsage(user);
  if (product === 'ai') return Number((user.usage.ai || {})[key] || 0);
  return Number((user.usage[product] || {})[key] || 0);
}

function addUsage(user, product, key, cost = 1) {
  if (!user) return;
  rollUsage(user);
  if (product === 'ai') {
    user.usage.ai[key] = Number(user.usage.ai[key] || 0) + cost;
  } else {
    user.usage[product][key] = Number(user.usage[product][key] || 0) + cost;
  }
  save();
}

const QUOTA_LABELS = {
  studio: { completion: '代码补全', credits: '对话 credits', suggestion: '建议', video: '视频粗剪', image: '图片粗修', search: '资料查阅' },
  mail: { storage: '邮箱存储', translate: '邮件翻译', safelink: '安全链接', suggestion: '邮件建议', attachmentCount: '附件数量', attachmentMb: '附件总量' },
  ai: { day: '24 小时额度', week: '7 天额度', month: '30 天额度' },
};

function quotaError(product, key, used, limit) {
  const label = (QUOTA_LABELS[product] || {})[key] || key;
  return json(429, {
    ok: false,
    error_code: 'QUOTA_EXCEEDED',
    message: `${label}已用完（${used}/${limit}）`,
    quota: { product, key, used, limit },
  });
}

function overageAllowed(user, product, key) {
  if (!user) return false;
  ensureBilling(user);
  if (!user.billing.payAsYouGo || !user.billing.card) return false;
  if (product === 'ai') return ['day', 'week', 'month'].includes(key);
  if (product === 'studio' && key === 'credits') return true;
  return false;
}

function ensureQuota(user, product, key, cost = 1) {
  if (!user || user.unlimited) return null;
  const limits = quotaFor(user, product);
  const limit = limits[key];
  if (limit === undefined || limit === null || limit < 0) return null;
  const used = usageValue(user, product, key);
  if (used + cost > limit) {
    if (overageAllowed(user, product, key)) return null;
    return quotaError(product, key, used, limit);
  }
  return null;
}

function billAiOverage(user, credits) {
  if (!user || user.unlimited || !credits) return;
  ensureBilling(user);
  if (!user.billing.payAsYouGo || !user.billing.card) return;
  const limits = quotaFor(user, 'ai');
  const exceeded = (limits.day > 0 && user.usage.ai.day > limits.day)
    || (limits.week > 0 && user.usage.ai.week > limits.week)
    || (limits.month > 0 && user.usage.ai.month > limits.month);
  if (!exceeded) return;
  user.billing.overage = Number((Number(user.billing.overage || 0) + Number(credits || 1)).toFixed(4));
}

function billStudioOverage(user, credits) {
  if (!user || user.unlimited || !credits) return;
  ensureBilling(user);
  if (!user.billing.payAsYouGo || !user.billing.card) return;
  const limit = quotaFor(user, 'studio').credits;
  if (limit >= 0 && Number(user.usage.studio.credits || 0) > limit) {
    user.billing.overage = Number((Number(user.billing.overage || 0) + Number(credits || 0)).toFixed(4));
  }
}

function ensureAiQuota(user, cost = 1) {
  for (const key of ['day', 'week', 'month']) {
    const gate = ensureQuota(user, 'ai', key, cost);
    if (gate) return gate;
  }
  return null;
}

function quotaPayload(user) {
  if (!user) return null;
  rollUsage(user);
  return {
    ai: {
      limits: quotaFor(user, 'ai'),
      usage: { day: user.usage.ai.day, week: user.usage.ai.week, month: user.usage.ai.month, coins: user.usage.ai.coins },
      reset: { day: user.usage.ai.dayKey, week: user.usage.ai.weekKey, month: user.usage.ai.monthKey },
    },
    studio: { limits: quotaFor(user, 'studio'), usage: { ...user.usage.studio } },
    mail: { limits: quotaFor(user, 'mail'), usage: { ...user.usage.mail } },
    overrides: user.quotaOverrides ? JSON.parse(JSON.stringify(user.quotaOverrides)) : null,
  };
}

function aiStore(user) {
  const key = `${user.namespace}:${user.username}`;
  if (!db.aistore[key]) db.aistore[key] = { log: [] };
  return db.aistore[key];
}

function recordAi(user, entry) {
  if (!user) return;
  rollAiUsage(user);
  const cost = Math.max(1, Number(entry.count) || 1);
  user.usage.ai.day = Number(user.usage.ai.day || 0) + cost;
  user.usage.ai.week = Number(user.usage.ai.week || 0) + cost;
  user.usage.ai.month = Number(user.usage.ai.month || 0) + cost;
  user.usage.ai.coins = Number(((user.usage.ai.coins || 0) + (Number(entry.credits) || 0)).toFixed(4));
  const store = aiStore(user);
  store.log.unshift({ at: Date.now(), model: entry.model, tokens: Number(entry.tokens) || 0, credits: Number(entry.credits) || 0, source: entry.source || 'chat', status: entry.status || 200 });
  if (store.log.length > 200) store.log.length = 200;
  billAiOverage(user, entry.credits);
  save();
}

/* ---------------------------------------------------------------- 工作台 */

const TEMPLATES = {
  javascript: ['main.js', "// 新文件\n\nexport function main() {\n  \n}\n"],
  typescript: ['main.ts', "// 新文件\n\nexport function main(): void {\n  \n}\n"],
  python: ['main.py', "# 新文件\n\n\ndef main() -> None:\n    pass\n"],
  html: ['index.html', '<!doctype html>\n<html lang="zh-CN">\n<head>\n  <meta charset="utf-8">\n  <title>页面</title>\n</head>\n<body>\n  \n</body>\n</html>\n'],
  css: ['style.css', ":root {\n  --accent: #0f6cbd;\n}\n"],
  go: ['main.go', 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("ok")\n}\n'],
  rust: ['main.rs', 'fn main() {\n    println!("ok");\n}\n'],
  cpp: ['main.cpp', '#include <iostream>\n\nint main() {\n  std::cout << "ok\\n";\n  return 0;\n}\n'],
  plain: ['notes.txt', ''],
};

const KEYWORDS = {
  javascript: ['const', 'let', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'await', 'async', 'import', 'export', 'try', 'catch', 'throw', 'typeof', 'instanceof', 'new', 'this', 'null', 'undefined', 'true', 'false'],
  typescript: ['const', 'let', 'function', 'return', 'if', 'else', 'for', 'while', 'class', 'await', 'async', 'import', 'export', 'try', 'catch', 'interface', 'type', 'enum', 'readonly', 'implements', 'extends', 'public', 'private', 'as'],
  python: ['def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'import', 'from', 'try', 'except', 'finally', 'with', 'as', 'lambda', 'yield', 'None', 'True', 'False'],
  go: ['func', 'package', 'import', 'return', 'if', 'else', 'for', 'range', 'struct', 'interface', 'map', 'chan', 'defer', 'go', 'nil', 'true', 'false'],
  rust: ['fn', 'let', 'mut', 'struct', 'enum', 'impl', 'trait', 'match', 'if', 'else', 'for', 'while', 'loop', 'return', 'use', 'pub', 'mod', 'Some', 'None', 'Ok', 'Err'],
  cpp: ['int', 'void', 'return', 'if', 'else', 'for', 'while', 'class', 'struct', 'namespace', 'include', 'const', 'auto', 'new', 'delete', 'nullptr', 'true', 'false'],
  html: ['div', 'span', 'section', 'header', 'footer', 'main', 'script', 'style', 'link', 'input', 'button', 'form'],
  css: ['display', 'flex', 'grid', 'position', 'absolute', 'relative', 'margin', 'padding', 'border', 'background', 'color', 'font-size', 'transition'],
};

const SNIPPETS = {
  javascript: [
    ['fn', 'function 声明', 'function name(args) {\n  \n}'],
    ['for', 'for…of 循环', 'for (const item of list) {\n  \n}'],
    ['if', 'if 语句', 'if (condition) {\n  \n}'],
    ['log', 'console.log', 'console.log()'],
    ['try', 'try…catch', 'try {\n  \n} catch (error) {\n  \n}'],
    ['fetch', 'fetch 请求', 'const response = await fetch(url);\nconst data = await response.json();'],
    ['arrow', '箭头函数', 'const handler = (event) => {\n  \n};'],
  ],
  typescript: [
    ['fn', 'function 声明', 'function name(args: string): void {\n  \n}'],
    ['interface', 'interface 声明', 'interface Shape {\n  id: string;\n}'],
    ['type', 'type 别名', 'type Result = { ok: true; value: string } | { ok: false; reason: string };'],
    ['for', 'for…of 循环', 'for (const item of list) {\n  \n}'],
  ],
  python: [
    ['def', '函数定义', 'def name(args):\n    pass'],
    ['class', '类定义', 'class Name:\n    def __init__(self):\n        pass'],
    ['for', 'for 循环', 'for item in items:\n    pass'],
    ['try', 'try…except', 'try:\n    pass\nexcept Exception as error:\n    raise'],
    ['with', 'with 语句', 'with open(path, "r", encoding="utf-8") as handle:\n    data = handle.read()'],
  ],
  go: [
    ['func', '函数声明', 'func name(args string) error {\n\treturn nil\n}'],
    ['for', 'for 循环', 'for _, item := range items {\n\t_ = item\n}'],
    ['iferr', '错误判断', 'if err != nil {\n\treturn err\n}'],
    ['struct', '结构体', 'type Item struct {\n\tID string\n}'],
  ],
  rust: [
    ['fn', '函数声明', 'fn name(args: &str) -> Result<(), String> {\n    Ok(())\n}'],
    ['match', 'match 表达式', 'match value {\n    Some(item) => item,\n    None => return,\n}'],
    ['struct', '结构体', 'struct Item {\n    id: String,\n}'],
  ],
  cpp: [
    ['main', '主函数', 'int main() {\n  \n  return 0;\n}'],
    ['for', 'for 循环', 'for (int i = 0; i < count; ++i) {\n  \n}'],
    ['class', '类声明', 'class Item {\n public:\n  int id = 0;\n};'],
  ],
  html: [
    ['div', 'div 容器', '<div class="box">\n  \n</div>'],
    ['button', '按钮', '<button type="button">操作</button>'],
    ['form', '表单', '<form>\n  <input type="text" name="value">\n  <button type="submit">提交</button>\n</form>'],
  ],
  css: [
    ['flex', 'flex 行', 'display: flex;\nalign-items: center;\ngap: 8px;'],
    ['grid', 'grid 两列', 'display: grid;\ngrid-template-columns: repeat(2, minmax(0, 1fr));\ngap: 12px;'],
    ['center', '居中', 'display: grid;\nplace-items: center;'],
  ],
  plain: [],
};

function studioStore(user) {
  const key = `${user.namespace}:${user.username}`;
  if (!db.studio[key]) db.studio[key] = { projects: [] };
  if (!Array.isArray(db.studio[key].projects)) db.studio[key].projects = [];
  return db.studio[key];
}

function studioProject(user, id) {
  return studioStore(user).projects.find((project) => project.id === id) || null;
}

function projectView(project) {
  return {
    id: project.id,
    name: project.name,
    language: project.language,
    created_at: project.created_at,
    updated_at: project.updated_at,
    file_count: project.files.length,
    chars: project.files.reduce((sum, file) => sum + file.content.length, 0),
  };
}

function completeCode(code, cursor, language) {
  const at = Math.max(0, Math.min(Number(cursor) || 0, code.length));
  const before = code.slice(0, at);
  const word = /([A-Za-z_$][\w$]*)$/.exec(before);
  const prefix = word ? word[1] : '';
  const start = at - prefix.length;
  const found = new Map();
  const put = (label, kind, detail, insert, weight) => {
    if (!label || label === prefix) return;
    if (prefix && !label.toLowerCase().startsWith(prefix.toLowerCase())) return;
    const previous = found.get(label);
    if (previous && previous.weight >= weight) return;
    found.set(label, { label, kind, detail, insert, weight });
  };

  const identifiers = code.match(/[A-Za-z_$][\w$]*/g) || [];
  const frequency = new Map();
  for (const id of identifiers) if (id.length >= 2) frequency.set(id, (frequency.get(id) || 0) + 1);
  for (const [id, count] of frequency) {
    if (id === prefix) continue;
    put(id, '变量', `出现 ${count} 次`, id, 10 + count);
  }
  const keywords = KEYWORDS[language] || [];
  for (const keyword of keywords) put(keyword, '关键字', language, keyword, 40);
  for (const [label, detail, insert] of SNIPPETS[language] || []) put(label, '片段', detail, insert, 60);

  const items = Array.from(found.values())
    .sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label))
    .slice(0, 12)
    .map(({ weight, ...item }) => item);
  return { prefix, start, end: at, items };
}

function reviewCode(code, language) {
  const lines = String(code || '').split('\n');
  const issues = [];
  const add = (level, line, rule, message) => issues.push({ level, line, rule, message });
  lines.forEach((text, index) => {
    const line = index + 1;
    if (/\b(TODO|FIXME|XXX)\b/.test(text)) add('info', line, 'todo', '待办标记留在代码里');
    if (/\bconsole\.(log|debug)\b/.test(text)) add('warn', line, 'console', '调试输出未清理');
    if (language !== 'python' && /[^=!<>]==[^=]/.test(text)) add('warn', line, 'strict-equality', '使用 === 替代 ==');
    if (language !== 'python' && /\bvar\s+[A-Za-z_$]/.test(text)) add('warn', line, 'no-var', '使用 const 或 let');
    if (text.length > 120) add('info', line, 'line-length', `行长 ${text.length}，超过 120`);
    if (/catch\s*\(\s*\w*\s*\)\s*\{\s*\}/.test(text)) add('warn', line, 'empty-catch', 'catch 块为空，错误被吞掉');
    if (/(api[_-]?key|secret|password)\s*[:=]\s*['"][^'"]{6,}/i.test(text)) add('error', line, 'secret', '疑似硬编码密钥');
    if (/^\t+ /.test(text) || /^ +\t/.test(text)) add('info', line, 'mixed-indent', '制表符与空格混用');
    if (/\bdebugger\b/.test(text)) add('error', line, 'debugger', '残留 debugger');
  });
  if (code && !code.endsWith('\n')) add('info', lines.length, 'eof-newline', '文件末尾缺少换行');
  const score = Math.max(0, 100 - issues.reduce((sum, issue) => sum + (issue.level === 'error' ? 15 : issue.level === 'warn' ? 6 : 2), 0));
  return { issues, score, lines: lines.length };
}

function searchStudio(user, query) {
  const text = String(query || '').trim();
  if (!text) return [];
  const results = searchDocs(text);
  const lower = text.toLowerCase();
  for (const project of studioStore(user).projects) {
    for (const file of project.files) {
      const index = file.content.toLowerCase().indexOf(lower);
      if (index < 0) continue;
      const line = file.content.slice(0, index).split('\n').length;
      results.push({
        id: `${project.id}:${file.id}`,
        title: `${project.name} / ${file.name}`,
        product: 'studio',
        href: `/studio/app/code?project=${project.id}&file=${file.id}`,
        source: '项目文件',
        score: 8,
        line,
        snippet: file.content.slice(Math.max(0, index - 24), index + 72).replace(/\s+/g, ' '),
      });
    }
  }
  return results.slice(0, 30);
}

/* ------------------------------------------------------------------ 邮件 */

function mailView(item, full = false) {
  return {
    ...item,
    attachments: (item.attachments || []).map((file, index) => ({
      id: `${item.id}_${index}`,
      name: file.name,
      size: file.size,
      type: file.type || '',
      data: full ? file.data || null : undefined,
    })),
  };
}

function luhnValid(number) {
  const digits = String(number || '').replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let value = Number(digits[index]);
    if (double) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
    double = !double;
  }
  return sum % 10 === 0;
}

function cardBrand(number) {
  const digits = String(number || '').replace(/\D/g, '');
  if (/^4/.test(digits)) return 'Visa';
  if (/^5[1-5]/.test(digits)) return 'Mastercard';
  if (/^62/.test(digits)) return 'UnionPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return '银行卡';
}

function readCard(body) {
  const digits = String(body.number || '').replace(/\D/g, '');
  if (!luhnValid(digits)) return { ok: false, error: 'invalid_card', message: '卡号无效' };
  const expiry = String(body.expiry || '').trim();
  const match = /^(\d{2})\s*\/?\s*(\d{2})$/.exec(expiry);
  if (!match) return { ok: false, error: 'invalid_expiry', message: '有效期格式无效' };
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  if (month < 1 || month > 12) return { ok: false, error: 'invalid_expiry', message: '有效期格式无效' };
  const end = new Date(year, month, 1).getTime();
  if (Date.now() > end) return { ok: false, error: 'expired_card', message: '银行卡已过期' };
  if (!/^\d{3,4}$/.test(String(body.cvc || '').trim())) return { ok: false, error: 'invalid_cvc', message: '安全码无效' };
  return {
    ok: true,
    card: {
      brand: cardBrand(digits),
      last4: digits.slice(-4),
      expiry: `${String(month).padStart(2, '0')}/${String(year).slice(-2)}`,
      name: String(body.name || '').trim().slice(0, 40) || '持卡人',
      bound_at: Date.now(),
    },
  };
}

function relayText(payload) {
  if (!payload) return '';
  if (typeof payload.text === 'string' && payload.text) return payload.text;
  const choice = payload.choices && payload.choices[0];
  return (choice && choice.message && choice.message.content) || '';
}

function publicUser(user) {
  if (!user) return null;
  ensureBilling(user);
  return {
    username: user.username,
    display_name: user.display_name,
    email: user.email,
    bio: user.bio,
    role: user.role,
    unlimited: Boolean(user.unlimited),
    provider: user.provider || null,
    two_factor: Boolean(user.totp && user.totp.enabled),
    namespace: user.namespace,
    created_at: user.created_at,
    plans: { ...user.plans },
    usage: JSON.parse(JSON.stringify(user.usage)),
    quotas: quotaPayload(user),
    quota_overrides: user.quotaOverrides ? JSON.parse(JSON.stringify(user.quotaOverrides)) : null,
    billing: {
      card: user.billing.card ? { ...user.billing.card } : null,
      pay_as_you_go: Boolean(user.billing.payAsYouGo),
      overage: Number(user.billing.overage) || 0,
    },
    settings: { ...user.settings },

    project_count: (user.projects || []).length,
  };
}

function sessionPayload(user) {
  if (!user) return { authenticated: false };
  return {
    authenticated: true,
    user: publicUser(user),
    access: {
      mail: modelsForPlan(user.plans.mail || 'free').map((m) => m.id),
      studio: modelsForPlan(user.plans.studio || 'free').map((m) => m.id),
      ai: modelsForPlan(user.plans.ai || 'free').map((m) => m.id),
    },
    quotas: quotaPayload(user),
  };
}

/* ------------------------------------------------------------------ 令牌 */

function windowOf(ms) { return Math.floor((ms + UTC8) / 60000); }

function sign(kind, win, offset, ttl, nonce) {
  return hash(`ioat|${win}|${offset}|${ttl}|${nonce}|${kind}`).slice(0, 8);
}

function issue(kind) {
  const ttl = TTL[kind] || 600;
  const now = Date.now();
  const win = windowOf(now);
  const offset = Math.floor(((now + UTC8) % 60000) / 1000);
  const nonce = Math.random().toString(36).slice(2, 8);
  const token = `ioat-${ttl}-${b64(`${win}.${offset}.${ttl}.${nonce}.${sign(kind, win, offset, ttl, nonce)}`)}`;
  return { token, kind, ttl, issued_at: now, expires_at: now + ttl * 1000, window: win };
}

function verify(token, kind) {
  const match = /^ioat-(\d{1,5})-([A-Za-z0-9_-]{10,50})$/.exec(String(token || ''));
  if (!match) return { valid: false, reason: 'malformed' };
  const ttl = Number(match[1]);
  let payload;
  try { payload = unb64(match[2]).split('.'); } catch { return { valid: false, reason: 'malformed' }; }
  if (payload.length !== 5) return { valid: false, reason: 'malformed' };
  const [win, offset, ttlText, nonce, sig] = payload;
  if (Number(ttlText) !== ttl) return { valid: false, reason: 'malformed' };
  if (sign(kind, Number(win), Number(offset), ttl, nonce) !== sig) return { valid: false, reason: 'bad_signature' };
  const issued = Number(win) * 60000 - UTC8 + Number(offset) * 1000;
  const expires = issued + ttl * 1000;
  if (Date.now() > expires) return { valid: false, reason: 'expired' };
  return { valid: true, ttl, issued_at: issued, expires_at: expires, remaining: Math.round((expires - Date.now()) / 1000), window: Number(win) };
}

/* ------------------------------------------------------------------ 处理 */

function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

function ok(body) { return json(200, { ok: true, ...body }); }
function bad(status, code, message) { return json(status, { ok: false, error_code: code, message }); }

function catalog() {
  return {
    products: [{ id: 'mail', name: 'Infinity Mail', short: 'Mail', tagline: '带模型的邮箱。', entry: '/mail' },
      { id: 'studio', name: 'Infinity Studio', short: 'Studio', tagline: '桌面工作台。', entry: '/studio' },
      { id: 'infinityos', name: 'InfinityOS', short: 'OS', tagline: '系统镜像。', entry: '/infinityos' },
      { id: 'ai', name: 'InfinityAI', short: 'AI', tagline: '对话与接口。', entry: '/ai' }],
    plans: PLAN_IDS.map((id) => ({ id, name: PLAN_NAMES[id], highlights: PLAN_HIGHLIGHTS })),
    models: MODEL_CATALOG.map(publicModel),
  };
}

function processVisible(user, model) {
  if (user && user.role === 'developer') return true;
  return publicModel(model).process;
}

async function streamChat(user, body, product = 'ai') {
  const startedAt = Date.now();
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) return bad(422, 'EMPTY_MESSAGES', '缺少 messages');
  if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
  const plan = user.plans[product] || 'free';
  const gate = product === 'ai' ? ensureAiQuota(user, 1) : ensureQuota(user, 'studio', 'credits', 1);
  if (gate) return gate;
  const models = modelsForPlan(plan);
  const requested = body.model;
  const allowed = models.find((model) => model.id === requested);
  const fallback = models.find((model) => model.id === 'Think-1') || models[0];
  const model = modelById(allowed ? allowed.id : fallback.id);
  const developer = user && user.role === 'developer';
  const reply = buildReply({ model, thinking: developer ? 'max' : (body.thinking || 'high'), messages, user });
  if (!processVisible(user, model)) reply.thinking = null;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (chunk) => controller.enqueue(encoder.encode(chunk));
      send(sseEvent('start', { model: reply.model, plan, thinking: reply.thinking ? (body.thinking || 'high') : 'off', downgraded: !allowed && Boolean(requested) }));
      if (!allowed && requested) send(sseEvent('notice', { text: `当前规格不包含 ${requested}，已切换到 ${reply.model}` }));
      if (reply.thinking) {
        send(sseEvent('phase', { phase: 'thinking' }));
        for (const chunk of splitChunks(reply.thinking, 12)) { send(sseEvent('thinking', { delta: chunk })); await sleep(8); }
        send(sseEvent('phase', { phase: 'answer' }));
      }
      for (const chunk of splitChunks(reply.answer, 18)) { send(sseEvent('delta', { delta: chunk })); await sleep(12); }
      if (product === 'studio') {
        addUsage(user, 'studio', 'credits', reply.usage.credits);
        billStudioOverage(user, reply.usage.credits);
      } else {
        recordAi(user, { model: reply.model, tokens: reply.usage.prompt_tokens + reply.usage.completion_tokens, credits: reply.usage.credits, source: 'chat', status: 200 });
      }
      const seconds = Math.max(0.1, (Date.now() - startedAt) / 1000);
      send(sseEvent('done', {
        usage: { ...reply.usage, model: reply.model, speed: Math.round(reply.usage.completion_tokens / seconds) },
        quota: quotaPayload(user),
      }));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function sseResponse(producer) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendRaw = (text) => controller.enqueue(encoder.encode(text));
      const sendData = (payload) => sendRaw(`data: ${JSON.stringify(payload)}\n\n`);
      const sendEvent = (name, payload) => sendRaw(`event: ${name}\ndata: ${JSON.stringify(payload)}\n\n`);
      await producer({ sendData, sendEvent, sendRaw });
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function streamV1(reply, onDone) {
  const id = `chatcmpl_${hash(String(Date.now())).slice(0, 12)}`;
  const created = Math.floor(Date.now() / 1000);
  return sseResponse(async ({ sendData, sendRaw }) => {
    const base = { id, object: 'chat.completion.chunk', created, model: reply.model };
    sendData({ ...base, choices: [{ index: 0, delta: { role: 'assistant' }, finish_reason: null }] });
    if (reply.thinking) {
      for (const chunk of splitChunks(reply.thinking, 16)) {
        sendData({ ...base, choices: [{ index: 0, delta: { reasoning_content: chunk }, finish_reason: null }] });
        await sleep(6);
      }
    }
    for (const chunk of splitChunks(reply.answer, 20)) {
      sendData({ ...base, choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }] });
      await sleep(10);
    }
    sendData({
      ...base,
      choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
      usage: {
        prompt_tokens: reply.usage.prompt_tokens,
        completion_tokens: reply.usage.completion_tokens,
        total_tokens: reply.usage.prompt_tokens + reply.usage.completion_tokens,
      },
    });
    sendRaw('data: [DONE]\n\n');
    if (onDone) onDone();
  });
}

async function streamAnthropic(reply, onDone) {
  const id = `msg_${hash(String(Date.now())).slice(0, 10)}`;
  return sseResponse(async ({ sendEvent }) => {
    sendEvent('message_start', {
      type: 'message_start',
      message: { id, type: 'message', role: 'assistant', model: reply.model, content: [], usage: { input_tokens: reply.usage.prompt_tokens } },
    });
    let index = 0;
    if (reply.thinking) {
      sendEvent('content_block_start', { type: 'content_block_start', index, content_block: { type: 'thinking', thinking: '' } });
      for (const chunk of splitChunks(reply.thinking, 16)) {
        sendEvent('content_block_delta', { type: 'content_block_delta', index, delta: { type: 'thinking_delta', thinking: chunk } });
        await sleep(6);
      }
      sendEvent('content_block_stop', { type: 'content_block_stop', index });
      index += 1;
    }
    sendEvent('content_block_start', { type: 'content_block_start', index, content_block: { type: 'text', text: '' } });
    for (const chunk of splitChunks(reply.answer, 20)) {
      sendEvent('content_block_delta', { type: 'content_block_delta', index, delta: { type: 'text_delta', text: chunk } });
      await sleep(10);
    }
    sendEvent('content_block_stop', { type: 'content_block_stop', index });
    sendEvent('message_delta', { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: reply.usage.completion_tokens } });
    sendEvent('message_stop', { type: 'message_stop' });
    if (onDone) onDone();
  });
}

function mailList(user) {
  const items = aggregateBox(user);
  const counts = {
    inbox: items.filter((m) => m.folder === 'inbox').length,
    unread: items.filter((m) => m.folder === 'inbox' && m.unread).length,
    starred: items.filter((m) => m.starred).length,
    sent: items.filter((m) => m.folder === 'sent').length,
    archive: items.filter((m) => m.folder === 'archive').length,
    trash: items.filter((m) => m.folder === 'trash').length,
    drafts: items.filter((m) => m.folder === 'drafts').length,
  };
  const plan = user.plans.mail || 'free';
  const limits = quotaFor(user, 'mail');
  const stored = items.filter((m) => m.folder !== 'trash').length;
  return {
    items: items.slice().sort((a, b) => b.date - a.date).map((item) => mailView(item, false)),
    counts,
    plan,
    quota: limits,
    storage: { used: stored, limit: limits.storage },
    quotas: quotaPayload(user),
  };
}

const SHORTENERS = ['bit.ly', 't.co', 'tinyurl.com', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'rebrand.ly'];
const RISKY_TLDS = ['.zip', '.mov', '.xyz', '.top', '.click', '.link', '.work', '.support'];

function inspectLinks(text) {
  const urls = Array.from(new Set(String(text || '').match(/https?:\/\/[^\s<>"'）)]+/gi) || []));
  return urls.slice(0, 30).map((url) => {
    const reasons = [];
    let risk = 'ok';
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') { reasons.push('不是 HTTPS'); risk = 'warn'; }
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(parsed.hostname)) { reasons.push('直接使用 IP'); risk = 'warn'; }
      if (parsed.hostname.includes('xn--')) { reasons.push('国际化域名'); risk = 'warn'; }
      if (SHORTENERS.includes(parsed.hostname)) { reasons.push('短链接'); risk = 'warn'; }
      if (RISKY_TLDS.some((tld) => parsed.hostname.endsWith(tld))) { reasons.push('高风险后缀'); risk = 'bad'; }
      if (url.length > 160) { reasons.push('地址过长'); if (risk === 'ok') risk = 'warn'; }
    } catch {
      reasons.push('地址无效');
      risk = 'bad';
    }
    return { url, risk, reasons };
  });
}

function translateMail(item) {
  const map = [[/\brelease\b/gi, '发布'], [/\bupdate\b/gi, '更新'], [/\bsettings?\b/gi, '设置'], [/\baccount\b/gi, '账户'], [/\bsecurity\b/gi, '安全'], [/\bpassword\b/gi, '密码'], [/\bmodel\b/gi, '模型'], [/\bteam\b/gi, '团队']];
  let text = item.body;
  for (const [pattern, word] of map) text = text.replace(pattern, word);
  return text;
}

async function handle(method, pathname, search, body, headers = {}) {
  const queryProduct = search.get('product') || body.product || 'infinity';
  const ns = namespaceOf(queryProduct);
  const user = currentUser(ns);
  const keyUser = userFromKey(headers.authorization || headers.Authorization || '');
  const route = pathname;

  if (route === '/api/health') return ok({ uptime: 0 });
  if (route === '/api/cloud') {
    if (method === 'GET') return ok(cloudStatus());
    setCloudConfig(body || {});
    if (cloudConfig()) await cloudPull();
    return ok(cloudStatus());
  }
  if (route === '/api/ai/relay-endpoint') {
    if (method === 'GET') return ok({ endpoint: relayEndpoint(), base: relayBase() });
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '仅开发者可设置中转地址');
    const saved = setRelayEndpoint(body && body.endpoint);
    return ok({ endpoint: saved, base: relayBase() });
  }

  if (route === '/api/ai/upstream') {
    const status = await hostedStatus();
    return ok(publicUpstream(status));
  }

  if (route === '/api/ai/upstream/models' && method === 'POST') {
    const hosted = await hostedStatus(true);
    return ok({ count: Array.isArray(hosted.models) ? hosted.models.length : 0, managed: 'server' });
  }

  if (route === '/api/ai/relay' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    // 中转自己决定上游；这里不做状态探测，避免探测超时拖慢首字。
    const messages = Array.isArray(body.messages) ? body.messages.filter((item) => item && item.content) : [];
    if (!messages.length) return bad(422, 'EMPTY_MESSAGES', '缺少 messages');
    const model = String(body.model || 'Genius1');
    const wantStream = Boolean(body.stream);
    let response;
    try {
      response = await fetch(`${relayBase()}/api/ai/relay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: messages.map((item) => ({ role: item.role, content: item.content })), stream: wantStream }),
      });
    } catch (error) {
      return bad(502, 'upstream_unreachable', String((error && error.message) || error).slice(0, 120));
    }
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      const message = (detail && detail.message) || `上游返回 ${response.status}`;
      return bad(502, (detail && detail.error_code) || 'upstream_error', message);
    }
    if (!wantStream || !response.body) {
      const data = await response.json().catch(() => null);
      const text = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
      return ok({ text, model: (data && data.model) || model, usage: (data && data.usage) || null });
    }

    return sseResponse(async ({ sendData }) => {
      sendData({ type: 'start', model });
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      let upstreamUsage = null;
      for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index).trim();
          buffer = buffer.slice(index + 1);
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          let event = null;
          try {
            event = JSON.parse(payload);
          } catch {
            continue;
          }
          const choice = event.choices && event.choices[0];
          const delta = choice && choice.delta ? choice.delta.content : '';
          if (event.usage) upstreamUsage = event.usage;
          if (delta) {
            text += delta;
            sendData({ type: 'delta', delta });
          }
        }
      }
      const usage = upstreamUsage || {
        prompt_tokens: Math.max(1, Math.ceil(messages.reduce((sum, item) => sum + String(item.content).length, 0) / 4)),
        completion_tokens: Math.max(1, Math.ceil(text.length / 4)),
      };
      usage.total_tokens = usage.total_tokens || (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);
      recordAi(user, { model, tokens: usage.total_tokens, credits: 0, source: 'relay', status: 200 });
      sendData({ type: 'done', usage });
    });
  }

  if (route === '/api/mail/relay') {
    if (method === 'GET') return ok({ ...relayConfig(), configured: Boolean((relayConfig() || {}).endpoint) });
    setRelayConfig(body || {});
    return ok({ ...relayConfig(), configured: Boolean((relayConfig() || {}).endpoint) });
  }

  if (route === '/api/cloud/sync' && method === 'POST') {
    try {
      const result = body && body.direction === 'pull' ? await cloudPull() : await cloudPush();
      return ok({ ...cloudStatus(), result });
    } catch (error) {
      return ok({ ...cloudStatus(), result: { ok: false, error: String(error && error.message) } });
    }
  }
  if (route === '/api/catalog') return ok(catalog());
  if (route === '/api/session') return ok(sessionPayload(user));

  if (route === '/api/auth/token' && method === 'POST') {
    return ok(issue(body.kind === 'signup' ? 'signup' : 'login'));
  }
  if (route === '/api/auth/verify') {
    const kind = search.get('kind') === 'signup' ? 'signup' : 'login';
    const result = verify(search.get('token'), kind);
    return json(result.valid ? 200 : 404, { ok: result.valid, ...result });
  }
  if (route === '/api/auth/login' && method === 'POST') {
    if (!verify(body.token, 'login').valid) return bad(404, 'TOKEN_INVALID', '链接已失效');
    purgeExpiredClosures();
    const wanted = String(body.username || '').trim();
    const byEmail = wanted.indexOf('@') > 0;
    // 可以用用户名，也可以用绑定邮箱登录。
    let target = byEmail ? findUserByEmail(ns, wanted) : findUser(ns, wanted);
    if (!target || !passwordOk(target, body.password)) {
      for (const other of NAMESPACES) {
        if (other === ns) continue;
        const candidate = byEmail ? findUserByEmail(other, wanted) : findUser(other, wanted);
        if (!candidate || !passwordOk(candidate, body.password)) continue;
        const copy = JSON.parse(JSON.stringify(candidate));
        copy.namespace = ns;
        if (!db.users[ns]) db.users[ns] = {};
        db.users[ns][copy.username] = copy;
        target = copy;
        save();
        break;
      }
    }
    if (!target) return bad(513, 'account_data_wrong', '用户名或密码不正确');
    if (!target.password && target.provider) {
      return json(409, { ok: false, error_code: 'PROVIDER_REQUIRED', provider: target.provider, message: `该账号使用 ${target.provider} 登录` });
    }
    if (!passwordOk(target, body.password)) return bad(513, 'account_data_wrong', '用户名或密码不正确');
    const gate = await secondFactor(target, body.code);
    if (gate) return gate;
    for (const key of NAMESPACES) db.sessions[key] = target.username;
    save();
    return ok(sessionPayload(target));
  }

  if (route === '/api/auth/github/verify' && method === 'POST') {
    const mode = body.mode === 'signup' ? 'signup' : 'login';
    if (!verify(body.gate, mode).valid) return bad(404, 'TOKEN_INVALID', '链接已失效');
    const identity = await githubIdentity(body.gh_token);
    if (!identity.ok) return bad(401, 'GITHUB_TOKEN_INVALID', 'GitHub 身份校验失败');
    const username = String(identity.login || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '') || 'github-user';
    let target = findUser(ns, username);
    if (!target) {
      target = makeUserRecord(ns, {
        username,
        displayName: identity.name || identity.login,
        email: identity.email,
        password: null,
        provider: 'github',
      });
      db.users[ns][username] = target;
      save();
    } else if (target.provider !== 'github' && target.role !== 'developer') {
      return bad(409, 'USERNAME_TAKEN', '该用户名已被占用');
    }
    const gate = await secondFactor(target, body.code);
    if (gate) return gate;
    for (const key of NAMESPACES) db.sessions[key] = target.username;
    save();
    return ok({ ...sessionPayload(target), github: { login: identity.login, avatar: identity.avatar } });
  }

  if (route === '/api/auth/provider' && method === 'POST') {
    const mode = body.mode === 'signup' ? 'signup' : 'login';
    if (!verify(body.gate, mode).valid) return bad(404, 'TOKEN_INVALID', '链接已失效');
    const provider = ['github', 'discord', 'microsoft', 'google'].includes(body.provider) ? body.provider : null;
    if (!provider) return bad(400, 'UNSUPPORTED_PROVIDER', '不支持的登录方式');
    const profile = body.profile || {};
    const raw = String(profile.login || String(profile.email || '').split('@')[0] || '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 30);
    if (!raw) return bad(422, 'INVALID_PROFILE', '无法识别账号');
    let target = findUser(ns, raw);
    if (!target) {
      target = makeUserRecord(ns, {
        username: raw,
        displayName: profile.name || profile.login || raw,
        email: profile.email || `${provider}@infinity.mail`,
        password: null,
        provider,
      });
      db.users[ns][raw] = target;
      save();
    } else if (target.provider !== provider && target.role !== 'developer') {
      return bad(409, 'USERNAME_TAKEN', '该用户名已被占用');
    }
    const gate = await secondFactor(target, body.code);
    if (gate) return gate;
    for (const key of NAMESPACES) db.sessions[key] = target.username;
    save();
    return ok(sessionPayload(target));
  }

  if (route === '/api/auth/totp' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({ enabled: Boolean(user.totp && user.totp.enabled) });
  }

  if (route === '/api/auth/totp/setup' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const secret = randomBase32(32);
    const recovery = makeRecoveryCodes(12);
    user.pendingTotp = { secret, recovery };
    save();
    return ok({ secret, otpauth: otpauthUri(user.username, secret), recovery });
  }

  if (route === '/api/auth/totp/enable' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!user.pendingTotp) return bad(400, 'NO_SETUP', '请先生成密钥');
    if (!(await verifyTotp(user.pendingTotp.secret, body.code))) return bad(400, 'CODE_INVALID', '验证码不正确');
    user.totp = {
      enabled: true,
      secret: user.pendingTotp.secret,
      recovery: user.pendingTotp.recovery.map((code) => ({ code, used: false })),
      created_at: Date.now(),
    };
    delete user.pendingTotp;
    user.settings.two_factor = true;
    save();
    return ok({ enabled: true, recovery: user.totp.recovery.map((item) => item.code) });
  }

  if (route === '/api/auth/totp/disable' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!user.totp || !user.totp.enabled) return ok({ enabled: false });
    const code = String(body.code || '').trim();
    const codeOk = await verifyTotp(user.totp.secret, code);
    const recovery = (user.totp.recovery || []).find((item) => !item.used && normalizeRecovery(item.code) === normalizeRecovery(code));
    if (!codeOk && !recovery) return bad(400, 'CODE_INVALID', '验证码不正确');
    user.totp = null;
    user.settings.two_factor = false;
    save();
    return ok({ enabled: false });
  }

  if (route === '/api/auth/recovery/regenerate' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!user.totp || !user.totp.enabled) return bad(400, 'TOTP_DISABLED', '未开启两步验证');
    if (!(await verifyTotp(user.totp.secret, body.code))) return bad(400, 'CODE_INVALID', '验证码不正确');
    const codes = makeRecoveryCodes(12);
    user.totp.recovery = codes.map((code) => ({ code, used: false }));
    save();
    return ok({ recovery: codes });
  }
  if (route === '/api/auth/sso' && method === 'POST') {
    const targetNs = namespaceOf(body.product || queryProduct);
    if (targetNs === 'infinity') return bad(400, 'SSO_SAME_NAMESPACE', 'Infinity 账号本身就是登录源');
    const sourceName = db.sessions.infinity;
    const source = sourceName ? findUser('infinity', sourceName) : null;
    if (!source) return bad(401, 'SSO_REQUIRED', '请先用 Infinity 账号登录');
    let linked = findUser(targetNs, source.username);
    if (!linked) {
      let base = String(source.username).toLowerCase().replace(/[^a-z0-9_.-]/g, '-').replace(/^[^a-z0-9]+/, '').slice(0, 32);
      if (base.length < 3) base = `id-${base}`.slice(0, 32);
      let candidate = base;
      let n = 1;
      while (findUser(targetNs, candidate)) candidate = `${base.slice(0, 27)}-${n++}`;
      linked = makeUserRecord(targetNs, { username: candidate, displayName: source.display_name || source.username, email: source.email || `${candidate}@infinity.local`, provider: 'infinity' });
      linked.sso = { from: 'infinity', username: source.username, linked_at: Date.now() };
      ensureIdentities(linked);
      db.users[targetNs] = db.users[targetNs] || {};
      db.users[targetNs][candidate] = linked;
    }
    db.sessions[targetNs] = linked.username;
    save();
    return ok({ ...sessionPayload(linked), product: body.product || queryProduct, linked: true });
  }

  if (route === '/api/auth/signup' && method === 'POST') {
    if (!verify(body.token, 'signup').valid) return bad(404, 'TOKEN_INVALID', '链接已失效');
    if (body.provider === 'microsoft') return json(239, { ok: false, error_code: 'Microsoft Auth', message: '需要额外验证' });
    const name = String(body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(name)) return bad(422, 'invalid_username', '用户名不符合要求');
    purgeExpiredClosures();
    if (findUser(ns, name)) return bad(409, 'username_taken', '用户名已被占用');
    const policy = passwordCheck(String(body.password || ''), {
      username: name,
      displayName: body.display_name,
      birthday: body.birthday,
      locale: body.locale || 'zh-CN',
    });
    if (!policy.ok) {
      return json(422, {
        ok: false,
        error_code: 'weak_password',
        message: policy.issues.map((issue) => issue.message).join('；'),
        issues: policy.issues,
      });
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(body.email || ''))) return bad(422, 'invalid_email', '邮箱无效');
    const salt = Math.random().toString(36).slice(2, 10);
    const created = {
      username: name,
      display_name: String(body.display_name || name).slice(0, 40),
      email: String(body.email).trim(),
      bio: '',
      role: 'member',
      unlimited: false,
      created_at: Date.now(),
      password: { salt, hash: hash(`${salt}:${body.password}`) },
      plans: blankPlans('free'),
      usage: blankUsage(),
      settings: { theme: 'dark', notifications: true, two_factor: false, language: 'zh' },
      projects: [],
    };
    db.users[ns][name] = created;
    db.sessions[ns] = name;
    save();
    return ok(sessionPayload(findUser(ns, name)));
  }
  if (route === '/api/auth/signout' && method === 'POST') {
    for (const key of NAMESPACES) db.sessions[key] = null;
    save();
    return ok({});
  }
  if (route === '/api/account' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok(sessionPayload(user));
  }
  if (route === '/api/settings' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({ appearance: (user.settings && user.settings.appearance) || null, theme: user.settings.theme || 'system', motion: user.settings.motion || '', language: user.settings.language || 'zh' });
  }
  if (route === '/api/settings' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    user.settings = user.settings || {};
    if (body.appearance && typeof body.appearance === 'object') user.settings.appearance = { ...(user.settings.appearance || {}), ...body.appearance };
    if (body.theme) user.settings.theme = String(body.theme);
    if (body.motion) user.settings.motion = String(body.motion);
    if (body.language) user.settings.language = String(body.language);
    save();
    return ok({ appearance: user.settings.appearance || null, theme: user.settings.theme || 'system', motion: user.settings.motion || '', language: user.settings.language || 'zh' });
  }
  if (route === '/api/account' && method === 'PATCH') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (body.display_name) user.display_name = String(body.display_name).slice(0, 40);
    if (typeof body.bio === 'string') user.bio = body.bio.slice(0, 280);
    if (body.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)) user.email = body.email;
    if (body.settings) for (const key of ['theme', 'notifications', 'two_factor', 'language', 'motion', 'thinking', 'show_thinking', 'signature', 'appearance']) if (key in body.settings) user.settings[key] = body.settings[key];
    save();
    return ok({ user: publicUser(user) });
  }
  if (route === '/api/account/suspend' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (String(body.confirm || '').trim().toLowerCase() !== String(user.username).toLowerCase()) return bad(400, 'CONFIRM_MISMATCH', '需要输入完整用户名');
    user.suspended = { at: Date.now(), reason: String(body.reason || '').slice(0, 200) };
    for (const key of Object.keys(db.sessions || {})) db.sessions[key] = null;
    save();
    return ok({ suspended: true, suspended_at: user.suspended.at });
  }
  if (route === '/api/account/restore' && method === 'POST') {
    const wanted = String(body.username || '').trim();
    const target = wanted.indexOf('@') > 0 ? findUserByEmail(ns, wanted) : findUser(ns, wanted);
    if (!target) return bad(404, 'ACCOUNT_NOT_FOUND', '账号不存在');
    if (!target.suspended) return bad(409, 'NOT_SUSPENDED', '该账号未停用');
    if (!passwordOk(target, body.password)) return bad(401, 'BAD_PASSWORD', '密码不正确');
    if (String(body.confirm || '').trim().toLowerCase() !== String(target.username).toLowerCase()) return bad(400, 'CONFIRM_MISMATCH', '需要输入完整用户名');
    const gate = await secondFactor(target, body.code);
    if (gate) return gate;
    target.suspended = null;
    for (const key of NAMESPACES) db.sessions[key] = target.username;
    save();
    return ok(sessionPayload(target));
  }
  if (route === '/api/account/switch' && method === 'POST') {
    const wanted = String(body.username || '').trim();
    const target = findUser(ns, wanted);
    if (!target) return bad(404, 'ACCOUNT_NOT_FOUND', '账号不存在');
    if (target.suspended) return bad(423, 'ACCOUNT_SUSPENDED', '该账号已停用');
    if (target.closure) return bad(410, 'ACCOUNT_CLOSED', '该账号已注销');
    for (const key of NAMESPACES) db.sessions[key] = target.username;
    save();
    return ok(sessionPayload(target));
  }
  if (route === '/api/account/close' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (String(body.confirm || '').toLowerCase() !== user.username) return bad(400, 'CONFIRM_MISMATCH', '需要输入完整用户名');
    user.closure = {
      closed_at: Date.now(),
      reopen_deadline: Date.now() + 30 * 86400000,
    };
    user.plans = { infinity: 'free', mail: 'free', studio: 'free', infinityos: 'free', ai: 'free', arc: 'free' };
    for (const key of Object.keys(db.sessions)) db.sessions[key] = null;
    save();
    return ok({ closed: true, closure: user.closure });
  }
  ensureBilling(user);
  if (route === '/api/billing' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({
      card: user.billing.card,
      pay_as_you_go: Boolean(user.billing.payAsYouGo),
      overage: Number(user.billing.overage) || 0,
      orders: user.billing.orders.slice(0, 20),
      plans: { ...user.plans },
    });
  }
  if (route === '/api/billing/card' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const parsed = readCard(body);
    if (!parsed.ok) return bad(422, parsed.error, parsed.message);
    user.billing.card = parsed.card;
    save();
    return ok({ card: parsed.card, user: publicUser(user) });
  }
  if (route === '/api/billing/payg' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const enabled = Boolean(body.enabled);
    if (enabled && !user.billing.card) return bad(402, 'CARD_REQUIRED', '按量付费需要先绑定银行卡');
    user.billing.payAsYouGo = enabled;
    save();
    return ok({ pay_as_you_go: enabled, user: publicUser(user) });
  }
  if (route === '/api/billing/checkout' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!user.billing.card) return bad(402, 'CARD_REQUIRED', '支付前需要绑定银行卡');
    const product = ['mail', 'studio', 'ai'].includes(body.product) ? body.product : null;
    const plan = PLAN_IDS.includes(body.plan) && body.plan !== 'free' ? body.plan : null;
    const cycle = body.cycle === 'yearly' ? 'yearly' : 'monthly';
    if (!product || !plan) return bad(400, 'INVALID_PLAN', '订阅参数无效');
    const amount = Number((PRICING[product] && PRICING[product][cycle] && PRICING[product][cycle][plan]) || 0);
    const order = {
      id: `ord_${hash(String(Date.now()) + Math.random()).slice(0, 10)}`,
      product,
      plan,
      cycle,
      amount,
      status: 'pending',
      created_at: Date.now(),
    };
    user.billing.orders.unshift(order);
    if (user.billing.orders.length > 50) user.billing.orders.length = 50;
    save();
    return ok({ order });
  }
  if (route === '/api/billing/pay' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!user.billing.card) return bad(402, 'CARD_REQUIRED', '支付前需要绑定银行卡');
    const order = user.billing.orders.find((entry) => entry.id === body.order);
    if (!order) return bad(404, 'ORDER_NOT_FOUND', '订单不存在');
    if (order.status === 'paid') return ok({ order });
    order.status = 'paid';
    order.paid_at = Date.now();
    save();
    return ok({ order });
  }
  if (route === '/api/billing/redeem' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!db.redeem) db.redeem = {};
    const raw = String(body.code || '').trim().toUpperCase();
    if (!raw) return bad(422, 'CODE_REQUIRED', '请输入兑换码');
    const entry = db.redeem[raw];
    if (!entry) return bad(404, 'CODE_NOT_FOUND', '兑换码不存在');
    if (entry.disabled) return bad(409, 'CODE_DISABLED', '兑换码已停用');
    if (entry.used_by) return bad(409, 'CODE_USED', '兑换码已被使用');
    if (!PLAN_IDS.includes(entry.plan)) return bad(422, 'INVALID_PLAN', '兑换码目标规格无效');
    entry.used_by = `${user.namespace}:${user.username}`;
    entry.used_at = Date.now();
    user.plans[entry.product] = entry.plan;
    user.billing = user.billing || { card: null, orders: [], payg: false };
    user.billing.orders = user.billing.orders || [];
    user.billing.orders.push({ id: `ord_${hash(raw + Date.now()).slice(0, 8)}`, product: entry.product, plan: entry.plan, cycle: 'redeem', amount: 0, status: 'paid', created_at: Date.now(), consumed: true, redeemed_with: raw });
    save();
    return ok({ subscription: { product: entry.product, plan: entry.plan }, user: publicUser(user) });
  }

  if (route === '/api/dev/redeem-codes/update' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '没有发布权限');
    const code = String(body.code || '').trim().toUpperCase();
    const entry = (db.redeem || {})[code];
    if (!entry) return bad(404, 'CODE_NOT_FOUND', '兑换码不存在');
    const action = String(body.action || '');
    if (action === 'delete') {
      delete db.redeem[code];
      save();
      return ok({ deleted: code });
    }
    if (action === 'disable') {
      if (entry.used_by) return bad(409, 'CODE_USED', '已兑换的码不能停用');
      entry.disabled = true;
    } else if (action === 'enable') {
      entry.disabled = false;
    } else {
      return bad(422, 'UNKNOWN_ACTION', '未知操作');
    }
    save();
    return ok({ code, disabled: Boolean(entry.disabled), used_by: entry.used_by || null });
  }

  if (route === '/api/dev/redeem-codes' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '没有发布权限');
    const all = Object.values(db.redeem || {}).sort((a, b) => b.created_at - a.created_at);
    const view = (entry) => ({
      code: entry.code,
      product: entry.product,
      plan: entry.plan,
      disabled: Boolean(entry.disabled),
      used_by: entry.used_by || null,
      used_at: entry.used_at || 0,
      created_at: entry.created_at,
      status: entry.used_by ? 'used' : entry.disabled ? 'disabled' : 'active',
    });
    return ok({ codes: all.slice(0, 200).map(view), total: all.length });
  }

  if (route === '/api/dev/redeem-codes' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '没有发布权限');
    if (!db.redeem) db.redeem = {};
    const product = ['mail', 'studio', 'ai'].includes(body.product) ? body.product : null;
    const plan = PLAN_IDS.includes(body.plan) && body.plan !== 'free' ? body.plan : null;
    const requested = Math.floor(Number(body.count) || 1);
    const count = Number.isFinite(requested) && requested > 0 ? requested : 1;
    if (!product || !plan) return bad(400, 'INVALID_PLAN', '参数无效');
    const created = [];
    for (let index = 0; index < count; index += 1) {
      const code = `INF-${product.toUpperCase()}-${oauthRandom(4).toUpperCase()}-${oauthRandom(4).toUpperCase()}`;
      db.redeem[code] = { code, product, plan, created_by: user.username, created_at: Date.now(), used_by: null, used_at: 0 };
      created.push(code);
    }
    save();
    return ok({ codes: created, plan, product });
  }

  if (route === '/api/billing/subscribe' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const product = ['mail', 'studio', 'ai'].includes(body.product) ? body.product : null;
    const plan = PLAN_IDS.includes(body.plan) ? body.plan : null;
    if (!product || !plan) return bad(400, 'INVALID_PLAN', '订阅参数无效');
    if (plan !== 'free') {
      if (!user.billing.card) return bad(402, 'CARD_REQUIRED', '订阅前需要绑定银行卡');
      const cycle = body.cycle === 'yearly' ? 'yearly' : 'monthly';
      const order = user.billing.orders.find((entry) => entry.product === product
        && entry.plan === plan
        && entry.cycle === cycle
        && entry.status === 'paid'
        && !entry.consumed);
      if (!order) return bad(402, 'PAYMENT_REQUIRED', '需要先完成支付');
      order.consumed = true;
      order.consumed_at = Date.now();
    }
    user.plans[product] = plan;
    save();
    return ok({ subscription: { product, plan }, user: publicUser(user) });
  }
  if (route === '/api/dev/usage' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '没有权限');
    if (body.product && body.key) {
      const product = ['studio', 'mail', 'ai'].includes(body.product) ? body.product : null;
      const key = String(body.key);
      const value = Number(body.value);
      if (!product || !Number.isFinite(value)) return bad(422, 'INVALID_USAGE', '用量参数无效');
      rollUsage(user);
      if (!(key in user.usage[product]) && key !== 'coins') return bad(422, 'INVALID_USAGE', '未知用量项');
      user.usage[product][key] = Math.max(0, value);
      save();
      return ok({ usage: JSON.parse(JSON.stringify(user.usage)), quotas: quotaPayload(user) });
    }
    user.usage = blankUsage();
    const store = aiStore(user);
    store.log = [];
    save();
    return ok({ usage: JSON.parse(JSON.stringify(user.usage)), quotas: quotaPayload(user) });
  }
  if (route === '/api/dev/quota' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '没有权限');
    const product = ['studio', 'mail', 'ai'].includes(body.quotaProduct) ? body.quotaProduct : null;
    const key = String(body.key || '');
    const value = Number(body.value);
    if (!product || !key || !Number.isFinite(value) || value < -1) return bad(422, 'INVALID_QUOTA', '额度参数无效');
    const allowed = Object.keys(QUOTAS[product].free);
    if (!allowed.includes(key)) return bad(422, 'INVALID_QUOTA', '未知额度项');
    user.quotaOverrides = user.quotaOverrides || {};
    user.quotaOverrides[product] = { ...(user.quotaOverrides[product] || {}), [key]: value };
    save();
    return ok({ quotas: quotaPayload(user), user: publicUser(user) });
  }
  if (route === '/api/dev/account' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '没有权限');
    if (body.plans && typeof body.plans === 'object') {
      for (const product of ['infinity', 'mail', 'studio', 'infinityos', 'ai', 'arc']) {
        if (PLAN_IDS.includes(body.plans[product])) user.plans[product] = body.plans[product];
      }
    }
    if (typeof body.unlimited === 'boolean') user.unlimited = body.unlimited;
    save();
    return ok({ user: publicUser(user) });
  }

  if (route === '/api/auth/password/change' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!passwordOk(user, body.current)) return bad(403, 'PASSWORD_WRONG', '当前密码不正确');
    const issue = strongPassword(body.next, user.username);
    if (issue) return bad(422, 'weak_password', issue);
    user.password = seal(body.next);
    save();
    return ok({ changed_at: Date.now() });
  }
  if (route === '/api/auth/password/code' && method === 'POST') {
    const identity = String(body.email || body.username || '').trim();
    const target = identity.indexOf('@') > 0 ? findUserByEmail(ns, identity) : findUser(ns, identity);
    if (target) {
      const code = issueCode(ns, 'reset', target.email);
      deliverMail(target, { subject: `Infinity 验证码 ${code}`, body: `你正在重置密码，验证码 ${code}，15 分钟内有效。` });
    }
    return ok({ delivery: target ? 'local' : 'none', expires_in: 900 });
  }
  if (route === '/api/auth/password/reset' && method === 'POST') {
    const identity2 = String(body.email || body.username || '').trim();
    const target = identity2.indexOf('@') > 0 ? findUserByEmail(ns, identity2) : findUser(ns, identity2);
    if (!target) return bad(404, 'ACCOUNT_NOT_FOUND', '找不到该账号');
    if (!consumeCode(ns, 'reset', target.email, body.code)) return bad(422, 'CODE_INVALID', '验证码不可用');
    const issue = strongPassword(body.next, target.username);
    if (issue) return bad(422, 'weak_password', issue);
    target.password = seal(body.next);
    save();
    return ok({ ok: true });
  }
  if (route === '/api/auth/email/code' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const target = String(body.email || user.email || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(target)) return bad(422, 'INVALID_EMAIL', '邮箱格式不正确');
    const owner = findUserByEmail(ns, target);
    if (owner && owner.username !== user.username) return bad(409, 'EMAIL_TAKEN', '该邮箱已绑定其他账号');
    const code = issueCode(ns, 'verify', target);
    deliverMail(user, { subject: `Infinity 验证码 ${code}`, body: `你正在验证邮箱 ${target}，验证码 ${code}，10 分钟内有效。` });
    return ok({ delivery: 'local', expires_in: 600 });
  }
  if (route === '/api/auth/email/verify' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const target = String(body.email || user.email || '').trim();
    if (!consumeCode(ns, 'verify', target, body.code)) return bad(422, 'CODE_INVALID', '验证码不可用');
    user.email = target;
    user.email_verified = true;
    ensureIdentities(user);
    for (const item of user.identities) {
      if (item.type === 'email' && item.value.toLowerCase() === target.toLowerCase()) item.verified = true;
    }
    save();
    return ok(sessionPayload(user));
  }
  /* ---------------- Infinity OAuth：应用与授权 ---------------- */
  if (route === '/api/oauth/apps' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({ apps: oauthAppsOf(user).map(oauthAppView) });
  }
  if (route === '/api/oauth/apps' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const name = String(body.name || '').trim();
    if (name.length < 2) return bad(422, 'NAME_REQUIRED', '应用名称至少 2 个字');
    const uris = String(body.redirect_uris || '').split(/[\s,]+/).map((item) => item.trim()).filter(Boolean);
    if (!uris.length) return bad(422, 'REDIRECT_REQUIRED', '至少填写一个回调地址');
    for (const uri of uris) {
      let parsed = null;
      try { parsed = new URL(uri); } catch { parsed = null; }
      if (!parsed || !/^https?:$/.test(parsed.protocol)) return bad(422, 'BAD_REDIRECT', '回调地址不合法：' + uri);
    }
    if (oauthAppsOf(user).length >= 10) return bad(409, 'TOO_MANY_APPS', '每个账号最多 10 个应用');
    const state = oauthState();
    const secret = 'inf_sk_' + oauthRandom(24);
    const app = {
      client_id: 'inf_' + oauthRandom(10),
      name: name,
      redirect_uris: uris,
      owner: oauthOwnerOf(user),
      secret: seal(secret),
      secret_hint: secret.slice(-6),
      created_at: Date.now(),
      consents: {},
    };
    state.apps[app.client_id] = app;
    save();
    return ok({ app: oauthAppView(app), client_secret: secret });
  }
  if (route === '/api/oauth/apps/rotate' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const app = oauthFindApp(body.client_id);
    if (!app || app.owner !== oauthOwnerOf(user)) return bad(404, 'APP_NOT_FOUND', '应用不存在');
    const secret = 'inf_sk_' + oauthRandom(24);
    app.secret = seal(secret);
    app.secret_hint = secret.slice(-6);
    save();
    return ok({ app: oauthAppView(app), client_secret: secret });
  }
  if (route === '/api/oauth/apps/delete' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const app = oauthFindApp(body.client_id);
    if (!app || app.owner !== oauthOwnerOf(user)) return bad(404, 'APP_NOT_FOUND', '应用不存在');
    delete oauthState().apps[app.client_id];
    save();
    return ok({ deleted: app.client_id });
  }
  if (route === '/api/oauth/authorize' && method === 'GET') {
    oauthPrune();
    const app = oauthFindApp(search.get('client_id'));
    if (!app) return bad(404, 'UNKNOWN_CLIENT', '未注册的 client_id');
    const redirectUri = String(search.get('redirect_uri') || '');
    if (!app.redirect_uris.includes(redirectUri)) return bad(400, 'BAD_REDIRECT', 'redirect_uri 不在白名单里');
    return ok({
      app: { client_id: app.client_id, name: app.name },
      redirect_uri: redirectUri,
      scope: oauthScopeList(search.get('scope')),
      state: search.get('state') || '',
      authenticated: Boolean(user),
      user: user ? oauthProfile(user) : null,
      consented: Boolean(user && app.consents && app.consents[oauthOwnerOf(user)]),
    });
  }
  if (route === '/api/oauth/authorize/decision' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const app = oauthFindApp(body.client_id);
    if (!app) return bad(404, 'UNKNOWN_CLIENT', '未注册的 client_id');
    const redirectUri = String(body.redirect_uri || '');
    if (!app.redirect_uris.includes(redirectUri)) return bad(400, 'BAD_REDIRECT', 'redirect_uri 不在白名单里');
    const target = new URL(redirectUri);
    if (body.state) target.searchParams.set('state', String(body.state));
    if (String(body.decision || '') !== 'approve') {
      target.searchParams.set('error', 'access_denied');
      return ok({ redirect: target.toString() });
    }
    const code = 'inf_authorize_' + oauthRandom(20);
    oauthState().codes[code] = {
      client_id: app.client_id,
      redirect_uri: redirectUri,
      scope: oauthScopeList(body.scope),
      owner: oauthOwnerOf(user),
      expires_at: Date.now() + 600000,
    };
    app.consents[oauthOwnerOf(user)] = { at: Date.now(), scope: oauthScopeList(body.scope) };
    save();
    target.searchParams.set('code', code);
    return ok({ redirect: target.toString(), code: code });
  }
  if (route === '/api/oauth/token' && method === 'POST') {
    oauthPrune();
    const app = oauthFindApp(body.client_id);
    if (!app) return bad(401, 'UNKNOWN_CLIENT', '未注册的 client_id');
    const secret = String(body.client_secret || '');
    if (!secret || hash(app.secret.salt + ':' + secret) !== app.secret.hash) return bad(401, 'INVALID_CLIENT', 'client_secret 不正确');
    if (String(body.grant_type || 'authorization_code') !== 'authorization_code') return bad(400, 'UNSUPPORTED_GRANT', '只支持 authorization_code');
    const code = oauthState().codes[String(body.code || '')];
    if (!code) return bad(400, 'INVALID_CODE', '授权码无效或已过期');
    if (code.client_id !== app.client_id) return bad(400, 'INVALID_CODE', '授权码不属于该应用');
    if (body.redirect_uri && body.redirect_uri !== code.redirect_uri) return bad(400, 'BAD_REDIRECT', 'redirect_uri 不匹配');
    delete oauthState().codes[String(body.code)];
    const accessToken = 'inf_at_' + oauthRandom(28);
    oauthState().tokens[accessToken] = {
      owner: code.owner,
      scope: code.scope,
      client_id: app.client_id,
      expires_at: Date.now() + 3600000,
    };
    save();
    return ok({ access_token: accessToken, token_type: 'Bearer', expires_in: 3600, scope: code.scope.join(' ') });
  }
  if (route === '/api/oauth/userinfo' && method === 'GET') {
    oauthPrune();
    const header = headers.authorization || headers.Authorization || '';
    const token = header.replace(/^Bearer\s+/i, '').trim();
    const record = oauthState().tokens[token];
    if (!record) return bad(401, 'INVALID_TOKEN', '访问令牌无效或已过期');
    const owner = findUser('infinity', record.owner) || findUser('ai', record.owner) || findUser('mail', record.owner) || findUser('studio', record.owner);
    if (!owner) return bad(401, 'INVALID_TOKEN', '账号不存在');
    return ok(oauthProfile(owner));
  }

  if (route === '/api/account/identities' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({ identities: ensureIdentities(user), providers: { github: { name: 'GitHub', configured: true } }, email_verified: Boolean(user.email_verified) });
  }
  if (route === '/api/account/identities/bind' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const type = String(body.type || '');
    if (type === 'password') {
      const issue = strongPassword(body.next, user.username);
      if (issue) return bad(422, 'weak_password', issue);
      user.password = seal(body.next);
      ensureIdentities(user);
      save();
      return ok({ identities: ensureIdentities(user) });
    }
    if (type === 'email') return bad(400, 'USE_EMAIL_FLOW', '邮箱绑定请走验证码流程');
    return bad(409, 'not_configured', '静态站点没有该登录方式的客户端凭据');
  }
  if (route === '/api/account/identities/unbind' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    ensureIdentities(user);
    const target = user.identities.find((item) => item.id === body.id);
    if (!target) return bad(404, 'identity_not_found', '身份不存在');
    if (target.primary) return bad(409, 'primary_identity', '主身份不能解绑');
    const usable = user.identities.filter((item) => item.type !== 'email' || item.verified);
    if (usable.length <= 1) return bad(409, 'last_identity', '至少要保留一种登录方式');
    user.identities = user.identities.filter((item) => item.id !== body.id);
    if (target.type === 'password') user.password = null;
    save();
    return ok({ identities: ensureIdentities(user) });
  }
  if (route === '/api/account/reopen' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    user.closed = false;
    user.closed_at = null;
    save();
    return ok(sessionPayload(user));
  }
  const mailDelete = /^\/api\/mail\/([A-Za-z0-9_-]+)\/delete$/.exec(route);
  if (mailDelete && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const found = findMessage(user, mailDelete[1]);
    if (!found) return bad(404, 'MAIL_NOT_FOUND', '邮件不存在');
    const index = found.list.findIndex((m) => m.id === mailDelete[1]);
    if (index >= 0) found.list.splice(index, 1);
    for (const key of mailKeysFor(user)) {
      const list = db.mail[key];
      if (!Array.isArray(list) || list === found.list) continue;
      const dup = list.findIndex((m) => m.id === mailDelete[1]);
      if (dup >= 0) list.splice(dup, 1);
    }
    save();
    return ok({ ok: true });
  }

  if (route === '/api/mail/outlook/import' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const incoming = Array.isArray(body.items) ? body.items : [];
    const keys = mailKeysFor(user);
    let added = 0;
    for (const raw of incoming.slice(0, 80)) {
      const ext = String(raw && raw.ext ? raw.ext : '');
      if (!ext) continue;
      let exists = false;
      for (const key of keys) {
        if ((db.mail[key] || []).some((entry) => entry && entry.ext === ext)) { exists = true; break; }
      }
      if (exists) continue;
      const date = Number(raw.date) || Date.now();
      const text = String(raw.body || '');
      const item = {
        id: `msg_${hash(ext + date)}`,
        ext,
        folder: 'inbox',
        source: 'outlook',
        from: { name: String((raw.from && raw.from.name) || ''), email: String((raw.from && raw.from.email) || '') },
        to: [{ name: user.username, email: user.email || `${user.username}@infinity.mail` }],
        subject: String(raw.subject || '(无主题)').slice(0, 200),
        body: text,
        preview: String(raw.preview || text).replace(/\s+/g, ' ').slice(0, 96),
        date,
        unread: raw.unread !== false,
        labels: ['outlook'],
        attachments: [],
      };
      for (const key of keys) {
        if (!Array.isArray(db.mail[key])) db.mail[key] = [];
        db.mail[key].unshift({ ...item, attachments: [] });
      }
      added += 1;
    }
    if (added) save();
    return ok({ added, received: incoming.length });
  }
  if (route === '/api/mail/outlook/record' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const item = {
      id: `msg_${hash(String(Date.now()) + Math.random())}`,
      folder: 'sent',
      source: 'outlook',
      delivery: 'outlook',
      from: { name: user.display_name || user.username, email: user.email || `${user.username}@infinity.mail` },
      to: [{ name: String(body.to || '').split('@')[0], email: String(body.to || '') }],
      subject: String(body.subject || '(无主题)').slice(0, 200),
      body: String(body.body || ''),
      preview: String(body.body || '').replace(/\s+/g, ' ').slice(0, 96),
      date: Date.now(),
      unread: false,
      labels: ['outlook'],
      attachments: [],
    };
    boxOf(user).unshift(item);
    save();
    return ok({ item });
  }

  if (route === '/api/mail' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok(mailList(user));
  }
  const mailOne = /^\/api\/mail\/([A-Za-z0-9_-]+)$/.exec(route);
  if (mailOne && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const found = findMessage(user, mailOne[1]);
    const item = found ? found.item : null;
    if (!item) return bad(404, 'MAIL_NOT_FOUND', '邮件不存在');
    item.unread = false;
    save();
    return ok({ item: mailView(item, true) });
  }
  const mailEdit = /^\/api\/mail\/([A-Za-z0-9_-]+)\/edit$/.exec(route);
  if (mailEdit && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const foundEdit = findMessage(user, mailEdit[1]);
    const item = foundEdit ? foundEdit.item : null;
    if (!item) return bad(404, 'MAIL_NOT_FOUND', '邮件不存在');
    if (item.folder !== 'drafts') return bad(409, 'NOT_DRAFT', '只有草稿可以修改');
    if (body.subject !== undefined) item.subject = String(body.subject).slice(0, 160) || '(无主题)';
    if (body.body !== undefined) {
      item.body = String(body.body);
      item.preview = item.body.replace(/\s+/g, ' ').slice(0, 96);
    }
    if (body.to !== undefined) item.to = String(body.to).trim() ? [{ name: String(body.to).split('@')[0], email: String(body.to) }] : [];
    item.date = Date.now();
    save();
    return ok({ item: mailView(item, true) });
  }
  const mailAct = /^\/api\/mail\/([A-Za-z0-9_-]+)\/(action|translate|suggest|safelink)$/.exec(route);
  if (mailAct && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const foundAct = findMessage(user, mailAct[1]);
    const box = foundAct ? foundAct.list : [];
    const item = foundAct ? foundAct.item : null;
    if (!item) return bad(404, 'MAIL_NOT_FOUND', '邮件不存在');
    if (mailAct[2] === 'action') {
      const action = body.action;
      if (action === 'archive') item.folder = 'archive';
      if (action === 'trash') item.folder = 'trash';
      if (action === 'restore') item.folder = 'inbox';
      if (action === 'unread') item.unread = true;
      if (action === 'read') item.unread = false;
      if (action === 'star') item.starred = true;
      if (action === 'unstar') item.starred = false;
      if (action === 'move' && ['inbox', 'sent', 'drafts', 'archive', 'trash'].includes(body.folder)) item.folder = body.folder;
      if (action === 'delete') {
        const index = box.findIndex((m) => m.id === item.id);
        if (index >= 0) box.splice(index, 1);
        save();
        return ok({ deleted: true });
      }
      save();
      return ok({ item: mailView(item, false) });
    }
    if (mailAct[2] === 'safelink') {
      const gate = ensureQuota(user, 'mail', 'safelink');
      if (gate) return gate;
      addUsage(user, 'mail', 'safelink');
      const links = inspectLinks(item.body);
      return ok({
        links,
        scanned: links.length,
        dangerous: links.filter((link) => link.risk !== 'ok').length,
        usage: JSON.parse(JSON.stringify(user.usage.mail)),
        quota: quotaPayload(user),
      });
    }
    if (mailAct[2] === 'translate') {
      const gate = ensureQuota(user, 'mail', 'translate');
      if (gate) return gate;
      addUsage(user, 'mail', 'translate');
      return ok({
        source_language: /[\u4e00-\u9fa5]/.test(item.body) ? 'zh' : 'en',
        target_language: /[\u4e00-\u9fa5]/.test(item.body) ? 'en' : 'zh',
        text: translateMail(item),
        model: 'Genius1-Flash',
        quota: quotaPayload(user),
      });
    }
    const gate = ensureQuota(user, 'mail', 'suggestion');
    if (gate) return gate;
    addUsage(user, 'mail', 'suggestion');
    return ok({
      model: 'Genius1-Flash',
      options: [
        `收到，关于「${item.subject}」我这周内答复。`,
        `谢谢同步，我确认细节后回复「${item.subject}」。`,
        `这部分我来处理，已经记进待办。`,
      ],
      quota: quotaPayload(user),
    });
  }
  if (route === '/api/mail/draft' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const mailQuota = quotaFor(user, 'mail');
    const storedCount = aggregateBox(user).filter((entry) => entry.folder !== 'trash').length;
    if (!user.unlimited && mailQuota.storage > 0 && storedCount >= mailQuota.storage) {
      return bad(422, 'storage_full', `邮箱容量已满（${mailQuota.storage} 封）`);
    }
    const item = {
      id: `msg_${hash(String(Date.now()) + Math.random())}`,
      folder: 'drafts',
      from: { name: user.display_name || user.username, email: user.email },
      to: String(body.to || '').trim() ? [{ name: String(body.to).split('@')[0], email: String(body.to) }] : [],
      subject: String(body.subject || '(无主题)').slice(0, 160),
      body: String(body.body || ''),
      preview: String(body.body || '').replace(/\s+/g, ' ').slice(0, 96),
      date: Date.now(),
      unread: false,
      labels: ['草稿'],
      attachments: [],
    };
    boxOf(user).unshift(item);
    save();
    return ok({ item });
  }
  if (route === '/api/mail/send' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(body.to || ''))) return bad(422, 'invalid_recipient', '收件人无效');
    if (!String(body.subject || '').trim()) return bad(422, 'missing_subject', '缺少主题');
    const quota = quotaFor(user, 'mail');
    const storedCount = aggregateBox(user).filter((entry) => entry.folder !== 'trash').length;
    if (!user.unlimited && quota.storage > 0 && storedCount >= quota.storage) {
      return bad(422, 'storage_full', `邮箱容量已满（${quota.storage} 封）`);
    }
    const attachments = (Array.isArray(body.attachments) ? body.attachments : []).map((file) => ({
      name: String(file.name || '附件').slice(0, 120),
      size: Number(file.size) || 0,
      type: String(file.type || ''),
      data: typeof file.data === 'string' && file.data.length < 1_600_000 ? file.data : null,
    }));
    if (quota && attachments.length > quota.attachmentCount) return bad(422, 'too_many_attachments', `当前规格最多 ${quota.attachmentCount} 个附件`);
    if (quota) {
      const total = attachments.reduce((sum, item) => sum + (Number(item.size) || 0), 0);
      if (total > quota.attachmentMb * 1024 * 1024) return bad(422, 'attachment_too_large', `当前规格附件总量上限 ${quota.attachmentMb} MB`);
    }
    const stored = attachments.reduce((sum, file) => sum + (file.data ? file.data.length : 0), 0);
    if (stored > 3_200_000) return bad(422, 'attachment_storage', '本地附件缓存上限 3 MB，请减少或压缩附件');
    const item = {
      id: `msg_${hash(String(Date.now()) + Math.random())}`,
      folder: 'sent',
      from: { name: user.display_name || user.username, email: user.email },
      to: [{ name: String(body.to).split('@')[0], email: body.to }],
      subject: String(body.subject).slice(0, 160),
      body: String(body.body || ''),
      preview: String(body.body || '').replace(/\s+/g, ' ').slice(0, 96),
      date: Date.now(),
      unread: false,
      labels: [],
      attachments,
    };
    boxOf(user).unshift(item);
    user.usage.mail.sent = (user.usage.mail.sent || 0) + 1;
    save();
    const delivery = await deliverToCloud(user, body.to, item);
    item.delivery = delivery;
    save();
    return ok({ item, delivery });
  }

  /* ------------------------------------------------------------ 工作台 */

  if (route === '/api/studio/projects' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const projects = studioStore(user).projects.slice()
      .sort((a, b) => b.updated_at - a.updated_at)
      .map(projectView);
    return ok({
      projects,
      plan: user.plans.studio || 'free',
      usage: JSON.parse(JSON.stringify(user.usage.studio || {})),
      quota: quotaPayload(user),
    });
  }
  if (route === '/api/studio/projects' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const name = String(body.name || '').trim();
    if (!name) return bad(422, 'invalid_name', '项目名不能为空');
    const language = TEMPLATES[body.language] ? body.language : 'javascript';
    const [fileName, content] = TEMPLATES[language];
    const now = Date.now();
    const project = {
      id: `sp_${hash(String(now) + Math.random()).slice(0, 8)}`,
      owner: user.username,
      name: name.slice(0, 60),
      language,
      created_at: now,
      updated_at: now,
      files: [{ id: `f_${hash(String(now) + Math.random()).slice(0, 8)}`, name: fileName, content, updated_at: now }],
    };
    studioStore(user).projects.unshift(project);
    save();
    return ok({ project });
  }

  const studioProjectRoute = /^\/api\/studio\/projects\/([A-Za-z0-9_-]+)(\/files(?:\/([A-Za-z0-9_-]+))?)?$/.exec(route);
  if (studioProjectRoute) {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const project = studioProject(user, studioProjectRoute[1]);
    if (!project) return bad(404, 'PROJECT_NOT_FOUND', '项目不存在');
    const filesPath = studioProjectRoute[2];
    const fileId = studioProjectRoute[3];

    if (!filesPath) {
      if (method === 'GET') return ok({ project });
      if (method === 'PATCH') {
        if (body.name !== undefined) {
          const name = String(body.name).trim().slice(0, 60);
          if (!name) return bad(422, 'invalid_name', '项目名不能为空');
          project.name = name;
        }
        if (TEMPLATES[body.language]) project.language = body.language;
        project.updated_at = Date.now();
        save();
        return ok({ project });
      }
      if (method === 'DELETE') {
        const store = studioStore(user);
        const index = store.projects.findIndex((item) => item.id === project.id);
        if (index >= 0) store.projects.splice(index, 1);
        save();
        return ok({ deleted: true });
      }
    }

    if (filesPath && !fileId) {
      if (method === 'POST') {
        const name = String(body.name || '').trim().slice(0, 60);
        if (!name) return bad(422, 'invalid_name', '文件名不能为空');
        if (project.files.some((file) => file.name === name)) return bad(409, 'FILE_EXISTS', '同名文件已存在');
        const file = { id: `f_${hash(String(Date.now()) + Math.random()).slice(0, 8)}`, name, content: String(body.content || ''), updated_at: Date.now() };
        project.files.push(file);
        project.updated_at = Date.now();
        save();
        return ok({ file });
      }
      if (method === 'GET') return ok({ files: project.files.map(({ content, ...rest }) => ({ ...rest, size: content.length })) });
    }

    if (filesPath && fileId) {
      const file = project.files.find((item) => item.id === fileId);
      if (!file) return bad(404, 'FILE_NOT_FOUND', '文件不存在');
      if (method === 'PATCH') {
        if (body.name !== undefined) {
          const name = String(body.name).trim().slice(0, 60);
          if (name) file.name = name;
        }
        if (body.content !== undefined) file.content = String(body.content).slice(0, 400000);
        file.updated_at = Date.now();
        project.updated_at = Date.now();
        save();
        return ok({ file: { ...file } });
      }
      if (method === 'DELETE') {
        if (project.files.length <= 1) return bad(409, 'LAST_FILE', '至少保留一个文件');
        const index = project.files.findIndex((item) => item.id === file.id);
        project.files.splice(index, 1);
        project.updated_at = Date.now();
        save();
        return ok({ deleted: true });
      }
    }
  }

  if (route === '/api/studio/complete' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const gate = ensureQuota(user, 'studio', 'completion');
    if (gate) return gate;
    const result = completeCode(String(body.code || ''), body.cursor, body.language || 'javascript');
    addUsage(user, 'studio', 'completion');
    return ok({ ...result, usage: JSON.parse(JSON.stringify(user.usage.studio)), quota: quotaPayload(user) });
  }

  if (route === '/api/studio/review' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok(reviewCode(String(body.code || ''), body.language || 'javascript'));
  }

  if (route === '/api/studio/search' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const gate = ensureQuota(user, 'studio', 'search');
    if (gate) return gate;
    addUsage(user, 'studio', 'search');
    return ok({
      results: searchStudio(user, search.get('q')),
      usage: JSON.parse(JSON.stringify(user.usage.studio)),
      quota: quotaPayload(user),
    });
  }

  if (route === '/api/studio/suggest' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const suggestionGate = ensureQuota(user, 'studio', 'suggestion');
    if (suggestionGate) return suggestionGate;
    const creditGate = ensureQuota(user, 'studio', 'credits', 1);
    if (creditGate) return creditGate;
    const code = String(body.code || '').slice(0, 8000);
    const language = String(body.language || 'javascript').slice(0, 20);
    const model = modelById('Think-1');
    const messages = [{
      role: 'user',
      content: `当前文件语言是 ${language}。根据这段代码给出下一段实现建议，只给可执行的下一步，不要整段重写。\n\n${code}`,
    }];
    const reply = buildReply({ model, thinking: 'high', messages, user });
    addUsage(user, 'studio', 'suggestion');
    addUsage(user, 'studio', 'credits', reply.usage.credits);
    billStudioOverage(user, reply.usage.credits);
    return ok({
      suggestion: reply.answer,
      thinking: reply.thinking,
      model: reply.model,
      usage: reply.usage,
      studio: JSON.parse(JSON.stringify(user.usage.studio)),
      quota: quotaPayload(user),
    });
  }

  if (route === '/api/studio/usage' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const action = body.action === 'video' ? 'video' : body.action === 'image' ? 'image' : null;
    if (!action) return bad(400, 'INVALID_ACTION', '未知操作');
    const gate = ensureQuota(user, 'studio', action);
    if (gate) return gate;
    addUsage(user, 'studio', action);
    return ok({ usage: JSON.parse(JSON.stringify(user.usage.studio)), quota: quotaPayload(user) });
  }

  /* ---------------------------------------------------------------- AI */

  if (route === '/api/ai/usage' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    rollUsage(user);
    save();
    const plan = user.plans.ai || 'free';
    const quota = quotaFor(user, 'ai');
    const log = aiStore(user).log;
    const now = Date.now();
    const within = (ms) => log.filter((entry) => now - entry.at <= ms);
    const series = [];
    for (let index = 6; index >= 0; index -= 1) {
      const key = dayKeyOf(now - index * 86400000);
      series.push({ day: key, count: log.filter((entry) => dayKeyOf(entry.at) === key).length });
    }
    return ok({
      plan,
      quota,
      today: user.usage.ai.day,
      coins: user.usage.ai.coins,
      week: user.usage.ai.week,
      month: user.usage.ai.month,
      quotas: quotaPayload(user),
      tokens: log.reduce((sum, entry) => sum + (Number(entry.tokens) || 0), 0),
      series,
      log: log.slice(0, 60),
    });
  }

  if (route === '/api/ai/record' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const entry = {
      model: String(body.model || 'unknown').slice(0, 40),
      tokens: Number(body.tokens) || 0,
      credits: Number(body.credits) || 0,
      source: String(body.source || 'chat').slice(0, 20),
      status: Number(body.status) || 200,
      count: 1,
    };
    if (entry.tokens <= 0) {
      entry.tokens = Math.max(1, Math.round(String(body.chars || '').length / 3) || 1);
    }
    if (entry.credits <= 0) entry.credits = Number((entry.tokens / 1000).toFixed(4));
    recordAi(user, entry);
    return ok({ usage: user.usage.ai, entry });
  }

  if (route === '/api/ai/batch' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const prompts = (Array.isArray(body.prompts) ? body.prompts : [])
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .slice(0, 20);
    if (!prompts.length) return bad(422, 'EMPTY_BATCH', '没有提示');
    const batchGate = ensureAiQuota(user, prompts.length);
    if (batchGate) return batchGate;
    const plan = user.plans.ai || 'free';
    const models = modelsForPlan(plan);
    const fallback = models.find((model) => model.id === 'Think-1') || models[0];
    const allowed = models.find((model) => model.id === body.model);
    const model = modelById(allowed ? allowed.id : fallback.id);
    const results = [];
    for (const prompt of prompts) {
      let content = '';
      try {
        const relayed = await fetch(`${relayBase()}/api/ai/relay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: model.id, messages: [{ role: 'user', content: prompt }], stream: false }),
        });
        const payload = await relayed.json().catch(() => null);
        const relayedText = relayText(payload);
        if (relayedText) content = relayedText;
      } catch { /* 中转不可用时回退本地引擎 */ }
      if (!content) {
        const reply = buildReply({ model, thinking: body.thinking || 'high', messages: [{ role: 'user', content: prompt }], user });
        content = reply.answer;
      }
      recordAi(user, { model: model.id, tokens: Math.max(1, Math.ceil((prompt.length + content.length) / 4)), credits: 0, source: 'batch', status: 200 });
      results.push({ prompt, content, model: model.id });
    }
    return ok({ model: model.id, results });
  }

  if (route === '/api/projects' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({ projects: (user.projects || []).map((id) => db.projects[id]).filter(Boolean) });
  }
  if (route === '/api/projects' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (String(body.name || '').trim().length < 2) return bad(422, 'invalid_name', '项目名太短');
    const id = `prj_${hash(String(Date.now()) + Math.random()).slice(0, 8)}`;
    db.projects[id] = {
      id,
      owner: user.username,
      name: String(body.name).trim().slice(0, 60),
      description: String(body.description || '').slice(0, 280),
      visibility: body.visibility === 'public' ? 'public' : 'private',
      created_at: Date.now(),
      issues: [],
      feedback: [],
    };
    user.projects.push(id);
    save();
    return ok({ project: db.projects[id] });
  }
  const projectRoute = /^\/api\/projects\/([A-Za-z0-9_-]+)(?:\/(issues|feedback))?$/.exec(route);
  if (projectRoute) {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const project = db.projects[projectRoute[1]];
    if (!project || project.owner !== user.username) return bad(404, 'PROJECT_NOT_FOUND', '项目不存在');
    const sub = projectRoute[2];
    if (!sub && method === 'GET') return ok({ project });
    if (!sub && method === 'PATCH') {
      if (body.name) project.name = String(body.name).slice(0, 60);
      if (typeof body.description === 'string') project.description = body.description.slice(0, 280);
      if (body.visibility === 'public' || body.visibility === 'private') project.visibility = body.visibility;
      save();
      return ok({ project });
    }
    if (!sub && method === 'DELETE') {
      delete db.projects[project.id];
      user.projects = user.projects.filter((id) => id !== project.id);
      save();
      return ok({});
    }
    if (sub === 'issues' && method === 'POST') {
      if (!String(body.title || '').trim()) return bad(422, 'ISSUE_INVALID', '缺少标题');
      const issue = { id: `iss_${hash(String(Date.now())).slice(0, 6)}`, title: String(body.title).slice(0, 120), body: String(body.body || '').slice(0, 2000), kind: body.kind || 'question', status: 'open', created_at: Date.now() };
      project.issues.unshift(issue);
      save();
      return ok({ issue });
    }
    if (sub === 'feedback' && method === 'POST') {
      if (!String(body.body || '').trim()) return bad(422, 'FEEDBACK_INVALID', '内容为空');
      const item = { id: `fb_${hash(String(Date.now())).slice(0, 6)}`, body: String(body.body).slice(0, 1000), rating: Number(body.rating) || 0, created_at: Date.now() };
      project.feedback.unshift(item);
      save();
      return ok({ feedback: item });
    }
  }

  if (route === '/api/releases' && method === 'GET') {
    const product = search.get('product');
    const releases = Object.values(db.releases).filter((r) => !product || r.product === product).sort((a, b) => b.published_at - a.published_at);
    return ok({ releases });
  }
  if (route === '/api/releases' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (user.role !== 'developer') return bad(403, 'FORBIDDEN', '没有发布权限');
    if (!String(body.version || '').trim()) return bad(422, 'invalid_version', '版本号无效');
    const id = `rel_${hash(String(Date.now())).slice(0, 6)}`;
    db.releases[id] = { id, product: body.product, version: String(body.version).slice(0, 32), channel: body.channel === 'beta' ? 'beta' : 'stable', body: String(body.body || '').slice(0, 4000), author: user.username, published_at: Date.now() };
    save();
    return ok({ release: db.releases[id] });
  }

  if (/^\/api\/download\/[a-z0-9]+$/.test(route)) {
    return json(403, { ok: false, error_code: 'DOWNLOAD_CLOSED', message: '下载暂未开放' });
  }


  if (route === '/api/services/catalog') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const linked = (user.services && user.services.linked) || {};
    const out = {};
    Object.entries(linked).forEach(([key, value]) => {
      out[key] = { key: `${String(value.key || '').slice(0, 8)}…`, at: value.at };
    });
    return ok({ linked: out });
  }
  if (route === '/api/services/link' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const service = String(body.service || '').slice(0, 32);
    if (!service) return bad(422, 'INVALID_SERVICE', '缺少服务');
    user.services = user.services || { linked: {} };
    user.services.linked = user.services.linked || {};
    const key = `inf-${service}-${hash(String(Date.now()) + Math.random()).slice(0, 20)}`;
    user.services.linked[service] = { key, at: Date.now() };
    save();
    return ok({ service, key });
  }
  if (route === '/api/services/unlink' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const service = String(body.service || '');
    if (user.services && user.services.linked) delete user.services.linked[service];
    save();
    return ok({ removed: true });
  }

  if (route === '/api/imessage/channels') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    db.imessage = db.imessage || { channels: [] };
    if (method === 'GET') return ok({ channels: db.imessage.channels.map(({ id, name, created_at }) => ({ id, name, created_at })) });
    if (method === 'POST') {
      const name = String(body.name || '').trim().slice(0, 30);
      if (!name) return bad(422, 'INVALID_NAME', '频道名不能为空');
      const channel = { id: `ch_${hash(String(Date.now()) + name).slice(0, 10)}`, name, owner: user.username, created_at: Date.now(), messages: [] };
      db.imessage.channels.push(channel);
      save();
      return ok({ channel });
    }
  }
  const imChannel = /^\/api\/imessage\/channels\/([A-Za-z0-9_]+)$/.exec(route);
  if (imChannel) {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const channel = (db.imessage && db.imessage.channels || []).find((item) => item.id === imChannel[1]);
    if (!channel) return bad(404, 'CHANNEL_NOT_FOUND', '频道不存在');
    if (method === 'DELETE') {
      db.imessage.channels = db.imessage.channels.filter((item) => item.id !== imChannel[1]);
      save();
      return ok({ removed: true });
    }
    return ok({ channel });
  }
  const isRenameRoute = route.startsWith("/api/imessage/channels/") && route.endsWith("/rename");
  if (isRenameRoute && method === "POST") {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const renameId = route.slice("/api/imessage/channels/".length, -"/rename".length);
    const channel = (db.imessage && db.imessage.channels || []).find((item) => item.id === renameId);
    if (!channel) return bad(404, 'CHANNEL_NOT_FOUND', '频道不存在');
    const name = String(body.name || '').trim().slice(0, 30);
    if (!name) return bad(422, 'EMPTY_NAME', '频道名不能为空');
    channel.name = name;
    save();
    return ok({ channel });
  }
  const imMessages = /^\/api\/imessage\/channels\/([A-Za-z0-9_]+)\/messages$/.exec(route);
  if (imMessages && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const channel = (db.imessage && db.imessage.channels || []).find((item) => item.id === imMessages[1]);
    if (!channel) return bad(404, 'CHANNEL_NOT_FOUND', '频道不存在');
    const text = String(body.text || '').trim().slice(0, 2000);
    if (!text) return bad(422, 'EMPTY_MESSAGE', '消息不能为空');
    channel.messages.push({ id: `m_${hash(String(Date.now()) + Math.random()).slice(0, 9)}`, author: user.username, text, at: Date.now() });
    save();
    return ok({ message: channel.messages[channel.messages.length - 1] });
  }

  if (route === '/api/video/manifest' && method === 'POST') {
    const relay = relayBase();
    const payload = { videos: (db.video && db.video.items) || [] };
    const upstream = await fetch(relay + '/api/video/manifest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => null);
    if (!upstream || !upstream.ok) {
      const detail = upstream ? await upstream.text().catch(() => '') : '';
      return bad(502, 'MANIFEST_FAILED', detail.slice(0, 160) || '清单发布失败');
    }
    const result = await upstream.json().catch(() => ({}));
    return ok(result);
  }

  if (route === '/api/video/manifest' && method === 'GET') {
    const relay = relayBase();
    const upstream = await fetch(relay + '/api/video/manifest').catch(() => null);
    if (!upstream || !upstream.ok) return ok({ videos: [] });
    const payload = await upstream.json().catch(() => null);
    return ok(payload || { videos: [] });
  }

  if (route === '/api/video/list') {
    db.video = db.video || { items: [] };
    return ok({ videos: db.video.items.slice().reverse() });
  }
  if (route === '/api/video/create' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const title = String(body.title || '').trim().slice(0, 80);
    const url = String(body.url || '').trim();
    const source = String(body.source || (body.bvid ? 'bilibili' : 'url'));
    const bvid = String(body.bvid || '').trim();
    if (!title || !/^https?:\/\//i.test(url)) return bad(422, 'INVALID_VIDEO', '标题和地址必填');
    db.video = db.video || { items: [] };
    const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const genBase62 = (length) => Array.from({ length }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
    const genHex = (length) => Array.from({ length }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
    const authorId = /^[0-9a-f]{32}$/.test(String(user.videoAuthorId || '')) ? user.videoAuthorId : genHex(32);
    if (!user.videoAuthorId) { user.videoAuthorId = authorId; save(); }
    const used = new Set((db.video.items || []).map((item) => String(item.id || '')));
    let shortId = genBase62(16);
    let guard = 0;
    while (used.has(shortId + '-' + authorId) && guard < 20) { shortId = genBase62(16); guard += 1; }
    const collection = String(body.collection || '').trim().slice(0, 40);
    const pages = Array.isArray(body.pages) ? body.pages.map((page, index) => ({ title: String((page && page.title) || 'P' + (index + 1)).slice(0, 60), url: String((page && page.url) || '').trim(), bvid: String((page && page.bvid) || '').trim() })).filter((page) => page.url || page.bvid) : [];
    const video = { id: shortId + '-' + authorId, shortId, authorId, title, url, source, bvid, author: user.username, at: Date.now(), views: 0 };
    if (body.live === true || String(body.live) === 'true') video.live = true;
    if (collection) video.collection = collection;
    if (pages.length) video.pages = pages;
db.video.items.push(video);
    save();
    return ok({ video });
  }
  if (route === '/api/social/posts' && method === 'GET') {
    db.social = db.social || { posts: [] };
    return ok({ items: db.social.posts });
  }
  if (route === '/api/social/posts' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const text = String(body.text || '').trim().slice(0, 280);
    if (!text) return bad(422, 'EMPTY_POST', '内容不能为空');
    db.social = db.social || { posts: [] };
    db.social.posts.unshift({
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      by: user.display_name || user.username,
      handle: user.username,
      text,
      at: Date.now(),
      likes: [],
    });
    db.social.posts = db.social.posts.slice(0, 200);
    save();
    return ok({ items: db.social.posts });
  }
  const postLike = /^\/api\/social\/posts\/([a-z0-9]+)\/like$/.exec(route);
  if (postLike && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    db.social = db.social || { posts: [] };
    const post = (db.social.posts || []).find((item) => item.id === postLike[1]);
    if (!post) return bad(404, 'POST_NOT_FOUND', '动态不存在');
    post.likes = post.likes || [];
    const index = post.likes.indexOf(user.username);
    if (index >= 0) post.likes.splice(index, 1);
    else post.likes.push(user.username);
    save();
    return ok({ items: db.social.posts });
  }
  const videoView = /^\/api\/video\/([A-Za-z0-9_]+)\/view$/.exec(route);
  if (videoView && method === 'POST') {
    const video = (db.video && db.video.items || []).find((item) => item.id === videoView[1]);
    if (!video) return bad(404, 'VIDEO_NOT_FOUND', '视频不存在');
    video.views = (video.views || 0) + 1;
    save();
    return ok({ views: video.views });
  }
  const videoSub = /^\/api\/video\/author\/([0-9a-f]{32})\/sub$/.exec(route);
  if (videoSub && method === 'GET') {
    db.video = db.video || { items: [] };
    db.video.subs = db.video.subs || {};
    return ok({ subscribed: Boolean(user && (db.video.subs[videoSub[1]] || []).includes(user.username)), count: (db.video.subs[videoSub[1]] || []).length });
  }
  if (videoSub && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    db.video = db.video || { items: [] };
    db.video.subs = db.video.subs || {};
    const list = db.video.subs[videoSub[1]] || [];
    const index = list.indexOf(user.username);
    if (index >= 0) list.splice(index, 1);
    else list.push(user.username);
    db.video.subs[videoSub[1]] = list;
    save();
    return ok({ subscribed: index < 0, count: list.length });
  }
  const videoDanmakuReport = /^\/api\/video\/([A-Za-z0-9_]+)\/danmaku\/report$/.exec(route);
  if (videoDanmakuReport && method === 'POST') {
    db.video = db.video || { items: [] };
    db.video.danmakuReports = db.video.danmakuReports || [];
    db.video.danmakuReports.unshift({
      videoId: videoDanmakuReport[1],
      text: String(body.text || '').trim().slice(0, 250),
      reason: String(body.reason || '').slice(0, 120),
      at: Date.now(),
    });
    db.video.danmakuReports = db.video.danmakuReports.slice(0, 200);
    save();
    return ok({ reported: true });
  }
  const videoDanmaku = /^\/api\/video\/([A-Za-z0-9_]+)\/danmaku$/.exec(route);
  if (videoDanmaku && method === 'GET') {
    db.video = db.video || { items: [] };
    db.video.danmaku = db.video.danmaku || {};
    return ok({ items: db.video.danmaku[videoDanmaku[1]] || [] });
  }
  if (videoDanmaku && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const text = String(body.text || '').trim().slice(0, 250);
    if (!text) return bad(422, 'EMPTY_DANMAKU', '弹幕不能为空');
    db.video = db.video || { items: [] };
    db.video.danmaku = db.video.danmaku || {};
    const list = db.video.danmaku[videoDanmaku[1]] || [];
    const dmT = Number(body.t);
    const dmItem = { text, by: user.display_name || user.username, at: Date.now() };
    if (Number.isFinite(dmT) && dmT >= 0 && dmT < 360000) dmItem.t = Math.round(dmT);
    list.push(dmItem);
    db.video.danmaku[videoDanmaku[1]] = list.slice(-200);
    save();
    return ok({ items: db.video.danmaku[videoDanmaku[1]] });
  }
  const videoComment = /^\/api\/video\/([A-Za-z0-9_]+)\/comment$/.exec(route);
  if (videoComment && method === 'GET') {
    db.video = db.video || { items: [], comments: {} };
    db.video.comments = db.video.comments || {};
    const items = db.video.comments[videoComment[1]] || [];
    return ok({ items });
  }
  if (videoComment && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const text = String(body.text || '').trim().slice(0, 500);
    if (!text) return bad(422, 'EMPTY_COMMENT', '评论内容不能为空');
    db.video = db.video || { items: [], comments: {} };
    db.video.comments = db.video.comments || {};
    const items = db.video.comments[videoComment[1]] || [];
    const replyTo = Number(body.replyTo);
    const item = { text, by: user.display_name || user.username, at: Date.now() };
    if (Number.isFinite(replyTo) && replyTo > 0) item.replyTo = Math.round(replyTo);
    items.unshift(item);
    db.video.comments[videoComment[1]] = items.slice(0, 200);
    save();
    return ok({ items: db.video.comments[videoComment[1]] });
  }
  const videoDel = /^\/api\/video\/([A-Za-z0-9_]+)$/.exec(route);
  if (videoDel && method === 'DELETE') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (db.video) db.video.items = db.video.items.filter((item) => item.id !== videoDel[1]);
    save();
    return ok({ removed: true });
  }

  if (route === '/api/ai/models') {
    const slot = queryProduct === 'studio' ? 'studio' : 'ai';
    const plan = user ? (user.plans[slot] || 'free') : 'free';
    // 开发者账号不按规格裁剪：全部模型可用。
    const models = user && user.unlimited ? MODEL_CATALOG.map(publicModel) : modelsForPlan(plan);
    const hosted = hostedCache.value || { configured: false, models: [] };
    const hostedModels = (hosted && hosted.configured ? hosted.models || [] : []).map((id) => ({ id, label: id, hosted: true }));
    return ok({ plan, unlimited: Boolean(user && user.unlimited), models, all: MODEL_CATALOG.map(publicModel), hosted: [], hostedCount: hostedModels.length });
  }
  if (route === '/api/arc/instances' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({ instances: arcInstancesOf(user) });
  }

  if (route === '/api/arc/instances' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const instances = arcInstancesOf(user);
    const name = String(body.name || '').trim().slice(0, 40);
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/i.test(name)) return bad(422, 'INVALID_NAME', '实例名只能包含字母、数字与连字符（2-40 位）');
    if (instances.some((item) => item.name.toLowerCase() === name.toLowerCase())) return bad(409, 'NAME_TAKEN', '实例名已存在');
    if (!ARC_REGIONS.includes(body.region)) return bad(422, 'INVALID_REGION', '不支持的区域');
    const instance = { id: `arc_${hash(String(Date.now()) + name).slice(0, 16)}`, service: String(body.service || '').slice(0, 24), name, region: body.region, key: arcKey(), created_at: Date.now() };
    instances.push(instance);
    save();
    return ok({ instance });
  }

  const arcInstance = /^\/api\/arc\/instances\/([A-Za-z0-9_]+)$/.exec(route);
  if (arcInstance && method === 'DELETE') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const instances = arcInstancesOf(user);
    const index = instances.findIndex((item) => item.id === arcInstance[1]);
    if (index < 0) return bad(404, 'INSTANCE_NOT_FOUND', '实例不存在');
    instances.splice(index, 1);
    save();
    return ok({ removed: true });
  }

  const arcRotate = /^\/api\/arc\/instances\/([A-Za-z0-9_]+)\/rotate$/.exec(route);
  if (arcRotate && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const instance = arcInstancesOf(user).find((item) => item.id === arcRotate[1]);
    if (!instance) return bad(404, 'INSTANCE_NOT_FOUND', '实例不存在');
    instance.key = arcKey();
    instance.rotated_at = Date.now();
    save();
    return ok({ instance });
  }

  if (route === '/api/account/subusers') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const depth = Number(user.depth) || 0;
    if (method === 'GET') {
      const children = Object.values((db.users || {})[user.namespace] || {})
        .filter((item) => item.parent && item.parent.namespace === user.namespace && item.parent.username === user.username)
        .map((item) => ({ username: item.username, display_name: item.display_name, depth: item.depth || 0, ownPlans: Boolean(item.ownPlans), created_at: item.created_at, plans: item.ownPlans ? item.plans : effectivePlans(item) }));
      return ok({ children, canCreate: depth < 2 });
    }
    if (method === 'POST') {
      if (depth >= 2) return bad(422, 'DEPTH_LIMIT', '子用户最多嵌套三层，当前层级不能再建子账号');
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      const displayName = String(body.displayName || username).trim();
      if (!/^[a-z0-9._-]{3,24}$/.test(username)) return bad(422, 'INVALID_USERNAME', '用户名 3-24 位，仅字母数字与 . _ -');
      if (password.length < 8) return bad(422, 'WEAK_PASSWORD', '密码至少 8 位');
      const bucket = ((db.users || {})[user.namespace] = (db.users || {})[user.namespace] || {});
      const exists = Boolean(bucket[username]);
      if (exists) return bad(409, 'USERNAME_TAKEN', '用户名已被占用');
      const record = makeUserRecord(user.namespace, {
        username,
        displayName,
        email: username + '@infinity.mail',
        role: 'subuser',
        unlimited: false,
        password: null,
        provider: null,
      });
      record.password = seal(password);
      record.parent = { namespace: user.namespace, username: user.username };
      record.depth = depth + 1;
      record.ownPlans = false;
      bucket[username] = record;
      save();
      return ok({ user: { username: record.username, display_name: record.display_name, depth: record.depth } });
    }
    if (method === 'DELETE') {
      const username = String((body && body.username) || '');
      const bucketDel = (db.users || {})[user.namespace] || {};
      const targetUser = bucketDel[username];
      if (!targetUser || !targetUser.parent || targetUser.parent.username !== user.username) return bad(404, 'NOT_FOUND', '子用户不存在');
      delete bucketDel[username];
      save();
      return ok({ removed: true });
    }
  }

  if (route === '/api/ai/keys' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok({ keys: listKeys(user) });
  }
  if (route === '/api/ai/keys' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const created = createKey(user, body.label);
    const record = db.keys.ai[created];
    if (record) {
      record.quota = Number.isFinite(Number(body.quota)) ? Number(body.quota) : -1;
      const days = Number(body.expiresDays);
      record.expires_at = Number.isFinite(days) && days > 0 ? Date.now() + days * 86400000 : 0;
      record.scopes = String(body.scopes || 'all').slice(0, 40);
      save();
    }
    return ok({ key: created, record: record || null });
  }
  const keyRoute = /^\/api\/ai\/keys\/([A-Za-z0-9_-]+)$/.exec(route);
  if (keyRoute && method === 'DELETE') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const record = db.keys && db.keys.ai ? db.keys.ai[keyRoute[1]] : null;
    if (!record || record.username !== user.username) return bad(404, 'KEY_NOT_FOUND', '密钥不存在');
    delete db.keys.ai[keyRoute[1]];
    save();
    return ok({ revoked: true });
  }
  if (route === '/api/ai/chat' && method === 'POST') {
    const chatProduct = keyUser ? 'ai' : (queryProduct === 'studio' ? 'studio' : 'ai');
    // 先试真实中转；拿不到内容就如实报错，绝不返回模板文案冒充模型回答。
    const turns = Array.isArray(body.messages) ? body.messages.filter((item) => item && item.content) : [];
    for (let attempt = 0; attempt < 3 && turns.length; attempt += 1) {
      let relayed = null;
      try {
        relayed = await fetch(`${relayBase()}/api/ai/relay`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: body.model, messages: turns, stream: false }),
        });
      } catch { relayed = null; }
      if (relayed && relayed.ok) {
        const payload = await relayed.json().catch(() => null);
        if (payload && payload.ok && payload.text) {
          const text = payload.text;
          return sseResponse(async ({ sendData }) => {
            sendData({ type: 'start', model: payload.model || body.model });
            for (let index = 0; index < text.length; index += 24) {
              sendData({ type: 'delta', delta: text.slice(index, index + 24) });
            }
            sendData({ type: 'done', usage: payload.usage || { prompt_tokens: Math.ceil(text.length / 4), completion_tokens: Math.ceil(text.length / 4) } });
            recordAi(keyUser || user, { model: payload.model || body.model, tokens: Math.ceil(text.length / 3), credits: 0, source: 'chat', status: 200 });
          });
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 400 + attempt * 700));
    }
    return bad(503, 'UPSTREAM_UNAVAILABLE', '上游暂时不可用，请重试');
  }

  if (route === '/v1/models') {
    const apiUser = keyUser || user;
    const plan = apiUser ? (apiUser.plans.ai || 'free') : 'free';
    return json(200, { object: 'list', data: modelsForPlan(plan).map((model) => ({ id: model.id, object: 'model', owned_by: 'infinity' })) });
  }
  if (route === '/v1/chat/completions' && method === 'POST') {
    const apiUser = keyUser || user;
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return bad(422, 'EMPTY_MESSAGES', '缺少 messages');
    if (apiUser) {
      const gate = ensureAiQuota(apiUser, 1);
      if (gate) return gate;
    }
    const plan = apiUser ? (apiUser.plans.ai || 'free') : 'free';
    const models = modelsForPlan(plan);
    const allowed = models.find((model) => model.id === body.model);
    const fallback = models.find((model) => model.id === 'Think-1') || models[0];
    const model = modelById(allowed ? allowed.id : fallback.id);
    const reply = buildReply({ model, thinking: apiUser && apiUser.role === 'developer' ? 'max' : (body.thinking || 'high'), messages, user: apiUser });
    if (!processVisible(apiUser, model)) reply.thinking = null;
    const log = () => { if (apiUser) recordAi(apiUser, { model: reply.model, tokens: reply.usage.prompt_tokens + reply.usage.completion_tokens, credits: reply.usage.credits, source: 'v1', status: 200 }); };
    if (body.stream) return streamV1(reply, log);
    log();
    return json(200, {
      id: `chatcmpl_${hash(String(Date.now())).slice(0, 12)}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: reply.model,
      choices: [{ index: 0, message: { role: 'assistant', content: reply.answer, reasoning_content: reply.thinking || '' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: reply.usage.prompt_tokens, completion_tokens: reply.usage.completion_tokens, total_tokens: reply.usage.prompt_tokens + reply.usage.completion_tokens },
      infinity: { plan, downgraded: !allowed && Boolean(body.model), credits: reply.usage.credits },
    });
  }
  if (route === '/anthropic/v1/messages' && method === 'POST') {
    const apiUser = keyUser || user;
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return bad(422, 'EMPTY_MESSAGES', '缺少 messages');
    if (apiUser) {
      const gate = ensureAiQuota(apiUser, 1);
      if (gate) return gate;
    }
    const plan = apiUser ? (apiUser.plans.ai || 'free') : 'free';
    const models = modelsForPlan(plan);
    const allowed = models.find((model) => model.id === body.model);
    const fallback = models.find((model) => model.id === 'Think-1') || models[0];
    const model = modelById(allowed ? allowed.id : fallback.id);
    const reply = buildReply({ model, thinking: apiUser && apiUser.role === 'developer' ? 'max' : (body.thinking || 'high'), messages, user: apiUser });
    if (!processVisible(apiUser, model)) reply.thinking = null;
    const log = () => { if (apiUser) recordAi(apiUser, { model: reply.model, tokens: reply.usage.prompt_tokens + reply.usage.completion_tokens, credits: reply.usage.credits, source: 'anthropic', status: 200 }); };
    if (body.stream) return streamAnthropic(reply, log);
    log();
    return json(200, {
      id: `msg_${hash(String(Date.now())).slice(0, 10)}`,
      type: 'message',
      role: 'assistant',
      model: reply.model,
      content: [...(reply.thinking ? [{ type: 'thinking', thinking: reply.thinking }] : []), { type: 'text', text: reply.answer }],
      stop_reason: 'end_turn',
      usage: { input_tokens: reply.usage.prompt_tokens, output_tokens: reply.usage.completion_tokens },
    });
  }

  return bad(404, 'NOT_FOUND', '接口不存在');
}

/* ------------------------------------------------------------------ 安装 */

export function installStaticBackend() {
  if (window.__infinityStaticInstalled) return;
  window.__infinityStaticInstalled = true;
  db = load();
  save();
  hydrateFromIdb().then(() => save()).catch(() => null);

  const nativeFetch = window.fetch.bind(window);
  // 首屏渲染完再在后台拉一次云端状态，避免同步请求把首屏拖慢。
  setTimeout(() => { cloudPull().catch(() => null); }, 2500);

  window.fetch = async (input, init = {}) => {
    const raw = typeof input === 'string' ? input : input.url;
    const url = new URL(raw, location.origin);
    const sameOrigin = url.origin === location.origin;
    const isApi = sameOrigin && (url.pathname.startsWith('/api/')
      || url.pathname === '/v1/models'
      || url.pathname === '/v1/chat/completions'
      || url.pathname === '/anthropic/v1/messages');
    if (!isApi) return nativeFetch(input, init);

    let body = {};
    if (init.body) {
      try { body = JSON.parse(init.body); } catch { body = {}; }
    }
    const method = (init.method || 'GET').toUpperCase();
    const headerBag = {};
    new Headers(init.headers || {}).forEach((value, key) => { headerBag[key] = value; });
    try {
      return await handle(method, url.pathname, url.searchParams, body, headerBag);
    } catch (error) {
      return json(500, { ok: false, error_code: 'INTERNAL_ERROR', message: String(error && error.message ? error.message : error) });
    }
  };
}
