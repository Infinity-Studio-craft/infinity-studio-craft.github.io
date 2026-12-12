// 项目仓库：文件保存在 GitHub Releases，经由站点服务端代理。

const API_BASE = location.hostname.endsWith('traesite.cn') ? '' : 'https://37p7lt87mdv4yo5s604.traesite.cn';
const MAX_BYTES = 10 * 1024 * 1024;
const MESSAGES = {
  offline: '仓库服务不可达',
  no_token: '仓库服务未配置令牌',
  repo_unavailable: '数据仓库不可用',
  missing_project: '缺少项目',
  invalid_file: '路径或文件无效',
  invalid_content: '文件内容无效',
  file_too_large: '单个文件不能超过 10 MB',
  release_failed: '创建发布失败',
  asset_failed: '上传资产失败',
  download_failed: '下载失败',
  file_not_found: '文件不存在',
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

export async function listFiles(project) {
  const data = await request(`/repo/files?project=${encodeURIComponent(project)}`);
  return data.files || [];
}

export async function uploadFile(project, file, filePath, message) {
  if (!file) throw new Error('没有选择文件');
  if (file.size > MAX_BYTES) throw new Error('单个文件不能超过 10 MB');
  const content = await readDataUrl(file);
  const data = await request('/repo/upload', {
    method: 'POST',
    body: JSON.stringify({ project, path: filePath, content, message }),
  });
  return data.file;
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
