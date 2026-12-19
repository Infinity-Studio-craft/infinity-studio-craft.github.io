// 对话分享：把整段对话编码进链接，任何设备打开都可只读查看，无需服务端存储。

const SHARE_KEY = 's';

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new TextDecoder().decode(bytes);
}

export function encodeShare(messages, meta = {}) {
  const payload = {
    v: 1,
    title: meta.title || '',
    at: Date.now(),
    model: meta.model || '',
    messages: messages
      .filter((message) => message && message.content)
      .map((message) => ({
        role: message.role === 'assistant' ? 'assistant' : 'user',
        content: String(message.content).slice(0, 20000),
        thinking: message.thinking ? String(message.thinking).slice(0, 4000) : undefined,
      })),
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeShare(token) {
  try {
    const payload = JSON.parse(fromBase64Url(token));
    if (!payload || !Array.isArray(payload.messages)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function readShareFromLocation() {
  const hash = location.hash || '';
  const query = location.search || '';
  const fromHash = hash.startsWith('#') ? new URLSearchParams(hash.slice(1)) : new URLSearchParams('');
  const fromQuery = new URLSearchParams(query);
  const token = fromHash.get(SHARE_KEY) || fromQuery.get(SHARE_KEY);
  if (!token) return null;
  return decodeShare(token);
}

export function shareUrl(messages, meta = {}) {
  const token = encodeShare(messages, meta);
  return `${location.origin}/ai/chat#${SHARE_KEY}=${token}`;
}

export function shareMarkdown(messages, meta = {}) {
  const title = meta.title || 'InfinityAI 对话';
  const stamp = new Date(meta.at || Date.now()).toISOString().slice(0, 16).replace('T', ' ');
  const head = [`# ${title}`, '', `导出时间：${stamp}${meta.model ? ` · 模型：${meta.model}` : ''}`, ''];
  const body = messages
    .filter((message) => message && message.content)
    .map((message) => {
      const who = message.role === 'assistant' ? 'InfinityAI' : '我';
      const think = message.thinking ? [`> 思考：${String(message.thinking).replace(/\n/g, '\n> ')}`, ''] : [];
      return [`## ${who}`, '', ...think, message.content, ''];
    });
  return [...head, ...body].join('\n');
}
