// 对话云：由服务端持有 GitHub 令牌，把对话写进私有仓库的 Release。前端不接触令牌。

const LOCAL = location.hostname.endsWith('traesite.cn');
const BASE = LOCAL ? '/chat' : 'https://37p7lt87mdv4yo5s604.traesite.cn/chat';

async function call(path, init = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const data = await response.json().catch(() => ({ ok: false }));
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
