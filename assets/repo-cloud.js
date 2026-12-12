// 项目仓库：以提交为单位写入 GitHub Releases，经站点服务端代理。

const API_BASE = location.hostname.endsWith('traesite.cn') ? '' : 'https://37p7lt87mdv4yo5s604.traesite.cn';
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

export async function listFiles(project) {
  const data = await request(`/repo/files?project=${encodeURIComponent(project)}`);
  return data.files || [];
}

export async function listCommits(project, limit = 30) {
  const data = await request(`/repo/commits?project=${encodeURIComponent(project)}&limit=${limit}`);
  return data.commits || [];
}

export async function getCommit(project, id) {
  const data = await request(`/repo/commit?project=${encodeURIComponent(project)}&id=${encodeURIComponent(id)}`);
  return data.commit;
}

export async function uploadCommit(project, entries, message, author) {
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
  const commit = await uploadCommit(project, [{ file, path: filePath }], message, author);
  return { ...(commit.files && commit.files[0]), message: commit.message, updated_at: commit.created_at, release_id: commit.id, commit_id: commit.id };
}

export async function readFile(project, filePath) {
  const data = await request(`/repo/download?project=${encodeURIComponent(project)}&path=${encodeURIComponent(filePath)}`);
  return { ...data.file, text: decodeBase64(data.file.content) };
}

export async function downloadFile(project, filePath) {
  const data = await request(`/repo/download?project=${encodeURIComponent(project)}&path=${encodeURIComponent(filePath)}`);
  const file = data.file;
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
  return request('/repo/delete', {
    method: 'POST',
    body: JSON.stringify({ project, path: filePath }),
  });
}

export function archiveUrl(project) {
  return `${API_BASE}/repo/archive?project=${encodeURIComponent(project)}`;
}
