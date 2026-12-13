// 对话：有服务端时走 /chat；静态部署时存在本机。

const BASE = '/chat';
const LOCAL_KEY = 'infinity.chat.local.v1';

function localRead() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function localWrite(list) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch { /* 忽略 */ }
}

function localCall(path, init = {}) {
  const list = localRead();
  const url = new URL(path, 'https://local.invalid');
  if (url.pathname === '/list') {
    return { ok: true, conversations: list.map((item) => ({ id: item.id, title: item.title, updated_at: item.updated_at, count: (item.messages || []).length })) };
  }
  if (url.pathname === '/item') {
    const found = list.find((item) => String(item.id) === String(url.searchParams.get('id')));
    return found ? { ok: true, conversation: found } : { ok: false };
  }
  if (url.pathname === '/save') {
    const body = JSON.parse(init.body || '{}');
    const id = body.id || Date.now();
    const record = { id, title: body.title || '对话', messages: body.messages || [], updated_at: Date.now() };
    const index = list.findIndex((item) => String(item.id) === String(id));
    if (index >= 0) list[index] = record;
    else list.unshift(record);
    localWrite(list.slice(0, 200));
    return { ok: true, id };
  }
  if (url.pathname === '/delete') {
    const id = url.searchParams.get('id');
    localWrite(list.filter((item) => String(item.id) !== String(id)));
    return { ok: true };
  }
  return { ok: false };
}

async function call(path, init = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  }).catch(() => null);
  if (!response || !response.ok) return localCall(path, init);
  const data = await response.json().catch(() => null);
  if (!data || data.ok === false) return localCall(path, init);
  return data;
}

export async function listConversations() {
  return call('/list');
}

export async function loadConversation(id, assetId) {
  return call(`/item?id=${id}${assetId ? `&asset=${assetId}` : ''}`);
}

export async function saveConversation({ id, title, messages }) {
  return call('/save', { method: 'POST', body: JSON.stringify({ id, title, messages }) });
}

export async function deleteConversation(id) {
  return call(`/delete?id=${id}`, { method: 'DELETE' });
}
