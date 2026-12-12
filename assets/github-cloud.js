// 把对话历史存进 GitHub 私有仓库的 Release：一个 Release = 一次对话，附件是 conversation.json。

const API = 'https://api.github.com';
const UPLOAD = 'https://uploads.github.com';
const REPO_NAME = 'infinity-chat-data';
const ASSET = 'conversation.json';

function headers(token, extra = {}) {
  return { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', ...extra };
}

export async function whoami(token) {
  const response = await fetch(`${API}/user`, { headers: headers(token) });
  if (!response.ok) return { ok: false, status: response.status };
  const profile = await response.json();
  return { ok: true, login: profile.login, name: profile.name || profile.login };
}

export async function ensureRepo(token, login) {
  const full = `${login}/${REPO_NAME}`;
  const existing = await fetch(`${API}/repos/${full}`, { headers: headers(token) });
  if (existing.ok) return { ok: true, repo: full };
  if (existing.status !== 404) return { ok: false, status: existing.status };
  const created = await fetch(`${API}/user/repos`, {
    method: 'POST',
    headers: headers(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      name: REPO_NAME,
      description: 'InfinityAI conversation history',
      private: true,
      auto_init: true,
    }),
  });
  if (!created.ok) return { ok: false, status: created.status };
  return { ok: true, repo: full, created: true };
}

export async function listConversations(token, repo) {
  const response = await fetch(`${API}/repos/${repo}/releases?per_page=100`, { headers: headers(token) });
  if (!response.ok) return { ok: false, status: response.status };
  const list = await response.json();
  return {
    ok: true,
    items: list.map((release) => ({
      id: release.id,
      tag: release.tag_name,
      title: release.name || release.tag_name,
      created_at: release.created_at,
      updated_at: release.updated_at,
      asset: (release.assets || []).find((item) => item.name === ASSET) || null,
    })),
  };
}

async function removeAsset(token, repo, releaseId) {
  const response = await fetch(`${API}/repos/${repo}/releases/${releaseId}/assets`, { headers: headers(token) });
  if (!response.ok) return;
  const assets = await response.json();
  for (const asset of assets) {
    if (asset.name !== ASSET) continue;
    await fetch(`${API}/repos/${repo}/releases/assets/${asset.id}`, {
      method: 'DELETE',
      headers: headers(token),
    });
  }
}

export async function uploadConversation(token, repo, releaseId, conversation) {
  await removeAsset(token, repo, releaseId);
  const body = JSON.stringify(conversation);
  const response = await fetch(`${UPLOAD}/repos/${repo}/releases/${releaseId}/assets?name=${ASSET}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body,
  });
  if (!response.ok) return { ok: false, status: response.status };
  const asset = await response.json();
  return { ok: true, asset };
}

export async function createConversation(token, repo, title) {
  const tag = `chat-${Date.now()}`;
  const response = await fetch(`${API}/repos/${repo}/releases`, {
    method: 'POST',
    headers: headers(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      tag_name: tag,
      name: String(title || '新对话').slice(0, 120),
      body: 'InfinityAI',
      prerelease: true,
    }),
  });
  if (!response.ok) return { ok: false, status: response.status };
  const release = await response.json();
  return { ok: true, release: { id: release.id, tag: release.tag_name, title: release.name } };
}

export async function loadConversation(token, repo, releaseId, assetId) {
  if (!assetId) return { ok: true, conversation: null };
  const response = await fetch(`${API}/repos/${repo}/releases/assets/${assetId}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/octet-stream' },
  });
  if (!response.ok) return { ok: false, status: response.status };
  const text = await response.text();
  try {
    return { ok: true, conversation: JSON.parse(text) };
  } catch {
    return { ok: true, conversation: null };
  }
}

export async function renameConversation(token, repo, releaseId, title) {
  await fetch(`${API}/repos/${repo}/releases/${releaseId}`, {
    method: 'PATCH',
    headers: headers(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name: String(title).slice(0, 120) }),
  });
}

export async function deleteConversation(token, repo, releaseId) {
  const response = await fetch(`${API}/repos/${repo}/releases/${releaseId}`, {
    method: 'DELETE',
    headers: headers(token),
  });
  return { ok: response.ok, status: response.status };
}

export function rememberToken(token) {
  try { sessionStorage.setItem('infinity.gh.token', token); } catch { /* 忽略 */ }
}

export function recallToken() {
  try { return sessionStorage.getItem('infinity.gh.token') || ''; } catch { return ''; }
}
