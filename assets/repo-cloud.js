// 项目仓库：Node 部署走站点代理；静态部署直接用账号里保存的 GitHub 令牌读写仓库。

const API_BASE = '';
const CLOUD_KEY = 'infinity.cloud.v1';

const MAX_BYTES = 10 * 1024 * 1024;
const MESSAGES = {
  offline: '仓库服务不可达',
  no_token: '仓库服务未配置令牌',
  repo_unavailable: '数据仓库不可用',
  missing_project: '缺少项目',
  invalid_file: '路径或文件无效',
  invalid_content: '文件内容无效',
  invalid_commit: '提交参数无效',
  file_too_large: '单次提交不能超过 10 MB',
  release_failed: '创建提交失败',
  asset_failed: '上传文件失败',
  download_failed: '下载失败',
  file_not_found: '文件不存在',
  commit_not_found: '提交不存在',
};

async function request(path, init = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  }).catch(() => null);
  if (!response) throw Object.assign(new Error(MESSAGES.offline), { code: 'offline' });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || !data.ok) {
    const code = (data && data.error) || `http_${response.status}`;
    throw Object.assign(new Error(MESSAGES[code] || code), { code, status: response.status });
  }
  return data;
}

function readDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsDataURL(file);
  });
}

function decodeBase64(base64) {
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
}


function gitConfig() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLOUD_KEY) || 'null');
    return { token: (parsed && parsed.token) || '', repo: (parsed && parsed.repo) || '' };
  } catch {
    return { token: '', repo: '' };
  }
}

const isStatic = () => Boolean(typeof window !== 'undefined' && window.__INFINITY_STATIC__);

async function github(path, init = {}) {
  const { token, repo } = gitConfig();
  if (!token) throw Object.assign(new Error(MESSAGES.no_token), { code: 'no_token' });
  if (!repo) throw Object.assign(new Error(MESSAGES.repo_unavailable), { code: 'repo_unavailable' });
  const response = await fetch(`https://api.github.com/repos/${repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'infinity-portal',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  }).catch(() => null);
  if (!response) throw Object.assign(new Error(MESSAGES.offline), { code: 'offline' });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message = (data && data.message) || `http_${response.status}`;
    throw Object.assign(new Error(MESSAGES[message] || message), { code: message, status: response.status });
  }
  return data;
}

async function branchHead() {
  const { token, repo } = gitConfig();
  if (!token) throw Object.assign(new Error(MESSAGES.no_token), { code: 'no_token' });
  const response = await fetch(`https://api.github.com/repos/${repo}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'infinity-portal' },
  }).catch(() => null);
  const info = response && response.ok ? await response.json() : null;
  return { branch: (info && info.default_branch) || 'main' };
}

const projectPrefix = (project) => `repos/${String(project || '').trim()}/`;

async function commitTree(entries, message, author) {
  const { branch } = await branchHead();
  let baseTree = null;
  let parents = [];
  try {
    const ref = await github(`/git/ref/heads/${encodeURIComponent(branch)}`);
    const parentCommit = await github(`/git/commits/${ref.object.sha}`);
    baseTree = parentCommit.tree.sha;
    parents = [ref.object.sha];
  } catch {
    baseTree = null;
  }
  const tree = [];
  for (const entry of entries) {
    if (entry.content === null) {
      tree.push({ path: entry.path, mode: '100644', type: 'blob', sha: null });
      continue;
    }
    const blob = await github('/git/blobs', { method: 'POST', body: JSON.stringify({ content: entry.content, encoding: 'base64' }) });
    tree.push({ path: entry.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const newTree = await github('/git/trees', { method: 'POST', body: JSON.stringify(baseTree ? { base_tree: baseTree, tree } : { tree }) });
  const commit = await github('/git/commits', {
    method: 'POST',
    body: JSON.stringify({
      message: String(message || 'update').slice(0, 200),
      tree: newTree.sha,
      parents,
      ...(author ? { author: { name: author.name || 'Infinity', email: author.email || 'noreply@infinity.inc' } } : {}),
    }),
  });
  if (parents.length) {
    await github(`/git/refs/heads/${encodeURIComponent(branch)}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) });
  } else {
    await github('/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: commit.sha }) });
  }
  return commit;
}

export async function listFiles(project) {
  if (isStatic()) {
    const { branch } = await branchHead();
    const tree = await github(`/git/trees/${encodeURIComponent(branch)}?recursive=1`).catch(() => null);
    const prefix = projectPrefix(project);
    return ((tree && tree.tree) || [])
      .filter((item) => item.type === 'blob' && item.path.startsWith(prefix))
      .map((item) => ({ path: item.path.slice(prefix.length), size: item.size, sha: item.sha }));
  }
  const data = await request(`/repo/files?project=${encodeURIComponent(project)}`);
  return data.files || [];
}

export async function listCommits(project, limit = 30) {
  if (isStatic()) {
    const commits = await github(`/commits?path=${encodeURIComponent(projectPrefix(project))}&per_page=${limit}`).catch(() => []);
    return (commits || []).map((item) => ({ id: item.sha, message: item.commit.message, author: item.commit.author && item.commit.author.name, at: item.commit.author && item.commit.author.date }));
  }
  const data = await request(`/repo/commits?project=${encodeURIComponent(project)}&limit=${limit}`);
  return data.commits || [];
}

export async function getCommit(project, id) {
  if (isStatic()) {
    const commit = await github(`/commits/${encodeURIComponent(id)}`);
    return {
      id: commit.sha,
      message: commit.commit.message,
      author: commit.commit.author && commit.commit.author.name,
      at: commit.commit.author && commit.commit.author.date,
      files: (commit.files || []).map((item) => ({
        path: item.filename.replace(projectPrefix(project), ''),
        status: item.status,
        additions: item.additions,
        deletions: item.deletions,
      })),
    };
  }
  const data = await request(`/repo/commit?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`);
  return data.commit;
}

export async function uploadCommit(project, entries, message, author) {
  if (isStatic()) {
    const prefix = projectPrefix(project);
    const prepared = [];
    for (const entry of entries) {
      const content = typeof entry.content === 'string' ? entry.content : '';
      if (content.length > MAX_BYTES * 1.4) throw Object.assign(new Error(MESSAGES.file_too_large), { code: 'file_too_large' });
      prepared.push({ path: `${prefix}${String(entry.path || '').replace(/^\/+/, '')}`, content });
    }
    const commit = await commitTree(prepared, message, author);
    return { id: commit.sha, message: commit.message };
  }
  if (!Array.isArray(entries) || !entries.length) throw new Error('没有选择文件');
  let total = 0;
  const files = [];
  for (const entry of entries) {
    const file = entry.file;
    if (!file) throw new Error('没有选择文件');
    if (file.size > MAX_BYTES) throw new Error(`${entry.path || file.name} 超过 10 MB`);
    total += file.size;
    if (total > MAX_BYTES) throw new Error('单次提交不能超过 10 MB');
    files.push({ path: entry.path || file.name, content: await readDataUrl(file) });
  }
  const data = await request('/repo/upload', {
    method: 'POST',
    body: JSON.stringify({ project, files, message, author }),
  });
  return data.commit;
}

export async function uploadFile(project, file, filePath, message, author) {
  if (isStatic()) {
    const dataUrl = await readDataUrl(file);
    const base64 = String(dataUrl).split(',')[1] || '';
    const commit = await commitTree([{ path: `${projectPrefix(project)}${String(filePath || '').replace(/^\/+/, '')}`, content: base64 }], message, author);
    return { message: commit.message, commit_id: commit.sha, path: filePath };
  }
  const commit = await uploadCommit(project, [{ file, path: filePath }], message, author);
  return { ...(commit.files && commit.files[0]), message: commit.message, updated_at: commit.created_at, release_id: commit.id, commit_id: commit.id };
}

export async function readFile(project, filePath) {
  if (isStatic()) {
    const path = `${projectPrefix(project)}${filePath}`;
    const data = await github(`/contents/${path.split('/').map(encodeURIComponent).join('/')}`);
    const content = String((data && data.content) || '').replace(/\s+/g, '');
    return { path: filePath, content, text: decodeBase64(content), sha: data && data.sha, size: data && data.size };
  }
  const data = await request(`/repo/download?project=${encodeURIComponent(project)}&path=${encodeURIComponent(filePath)}`);
  return { ...data.file, text: decodeBase64(data.file.content) };
}

export async function downloadFile(project, filePath) {
  let file;
  if (isStatic()) {
    const path = `${projectPrefix(project)}${filePath}`;
    const data = await github(`/contents/${path.split('/').map(encodeURIComponent).join('/')}`);
    file = { path: filePath, content: String((data && data.content) || '').replace(/\s+/g, '') };
  } else {
    const data = await request(`/repo/download?project=${encodeURIComponent(project)}&path=${encodeURIComponent(filePath)}`);
    file = data.file;
  }
  const binary = atob(file.content);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const blob = new Blob([bytes]);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filePath.split('/').pop() || 'download';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  return file;
}

export async function deleteFile(project, filePath) {
  if (isStatic()) {
    const commit = await commitTree([{ path: `${projectPrefix(project)}${filePath}`, content: null }], `删除 ${filePath}`);
    return { ok: true, id: commit.sha };
  }
  return request('/repo/delete', {
    method: 'POST',
    body: JSON.stringify({ project, path: filePath }),
  });
}

export function archiveUrl(project) {
  if (isStatic()) {
    const { repo } = gitConfig();
    return `https://api.github.com/repos/${repo}/zipball`;
  }
  return `${API_BASE}/repo/archive?project=${encodeURIComponent(project)}`;
}
