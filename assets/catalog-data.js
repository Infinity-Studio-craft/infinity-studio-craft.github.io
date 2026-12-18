// 模型与价格表：以产品定义为准，页面只从这里取数，不在视图里写死。

export const MODELS = [
  { id: 'Genius1-Flash', input: 0.5, output: 1.5, cacheRead: 0.01, cacheWrite: 0.05, cacheStore: 1, batchIn: 0.25, batchOut: 0.75, batchCacheRead: 0.005, batchCacheWrite: 0.025, open: true, thinking: ['off', 'low', 'high', 'max'], context: '524K', multiplier: 0.25 },
  { id: 'Genius1', input: 1, output: 4, cacheRead: 0.05, cacheWrite: 0.05, cacheStore: 2, batchIn: 0.5, batchOut: 2, batchCacheRead: 0.025, batchCacheWrite: 0.025, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], context: '1M', multiplier: 0.5 },
  { id: 'Genius1-Pro', input: 5, output: 15, cacheRead: 0.5, cacheWrite: 0.1, cacheStore: 5, batchIn: 2.5, batchOut: 7.5, batchCacheRead: 0.25, batchCacheWrite: 0.05, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], context: '1M', multiplier: 1 },
  { id: 'Genius1-Max', input: 15, output: 50, cacheRead: 2, cacheWrite: 0.2, cacheStore: 7.5, batchIn: 7.5, batchOut: 25, batchCacheRead: 1, batchCacheWrite: 0.1, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], hideThinking: true, context: '1M', multiplier: 1.8 },
  { id: 'Genius1.2-Flash', input: 1, output: 5, cacheRead: 0.1, cacheWrite: 0.1, cacheStore: 1, batchIn: 0.5, batchOut: 2.5, batchCacheRead: 0.05, batchCacheWrite: 0.05, open: true, thinking: ['off', 'low', 'high', 'max'], context: '524K', multiplier: 0.45 },
  { id: 'Genius1.2', input: 2, output: 5, cacheRead: 0.25, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 1, batchOut: 2.5, batchCacheRead: 0.125, batchCacheWrite: 0.05, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], context: '1M', multiplier: 0.95 },
  { id: 'Genius1.2-Pro', input: 5, output: 15, cacheRead: 0.5, cacheWrite: 0.25, cacheStore: 2.5, batchIn: 2.5, batchOut: 7.5, batchCacheRead: 0.25, batchCacheWrite: 0.125, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], hideThinking: true, context: '1M', multiplier: 1.33 },
  { id: 'Genius1.2-Max', input: 15, output: 35, cacheRead: 1.5, cacheWrite: 0.5, cacheStore: 5, batchIn: 7.5, batchOut: 17.5, batchCacheRead: 0.75, batchCacheWrite: 0.25, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], hideThinking: true, context: '1M', multiplier: 1.67 },
  { id: 'Arc-1', input: 5, output: 10, cacheRead: 0.5, cacheWrite: 0.05, cacheStore: 1, batchIn: 2.5, batchOut: 5, batchCacheRead: 0.25, batchCacheWrite: 0.025, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], hideThinking: true, context: '1M', multiplier: 2.67 },
  { id: 'Arc-1 Max', input: 10, output: 25, cacheRead: 1, cacheWrite: 0.25, cacheStore: 2.5, batchIn: 5, batchOut: 12.5, batchCacheRead: 0.5, batchCacheWrite: 0.125, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], hideThinking: true, context: '1M', multiplier: 3.33 },
  { id: 'Arc-1.5 Preview', input: 2.5, output: 7.5, cacheRead: 0.5, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 1.25, batchOut: 3.75, batchCacheRead: 0.25, batchCacheWrite: 0.05, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], hideThinking: true, context: '1M', multiplier: 4.5 },
  { id: 'Arc-1.5', input: 5, output: 10, cacheRead: 1, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 2.5, batchOut: 5, batchCacheRead: 0.5, batchCacheWrite: 0.05, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], hideThinking: true, context: '1M', multiplier: 5.25 },
  { id: 'Arc-1.5 Max', input: 10, output: 30, cacheRead: 2.5, cacheWrite: 0.25, cacheStore: 2.5, batchIn: 5, batchOut: 15, batchCacheRead: 1.25, batchCacheWrite: 0.125, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], hideThinking: true, context: '1M', multiplier: 6.67 },
  { id: 'Think-1', input: 1.5, output: 5, cacheRead: 0.05, cacheWrite: 0.05, cacheStore: 1, batchIn: 0.75, batchOut: 2.5, batchCacheRead: 0.025, batchCacheWrite: 0.025, open: true, thinking: ['off', 'low', 'high', 'max'], context: '262K', multiplier: 0.05 },
  { id: 'Think-1 Max', input: 3.5, output: 7, cacheRead: 0.25, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 1.75, batchOut: 3.5, batchCacheRead: 0.125, batchCacheWrite: 0.05, open: true, thinking: ['off', 'low', 'high', 'max'], context: '524K', multiplier: 0.25 },
];

export const PLAN_TIERS = ['free', 'go', 'pro', 'proplus', 'ultra', 'max'];

export const AI_PLANS = {
  label: 'InfinityAI',
  price: { free: 0, go: 99, pro: 299, proplus: 999, ultra: 1599, max: 3599 },
  yearly: { free: 0, go: 1099, pro: 3399, proplus: 11599, ultra: 18599, max: 41999 },
  quotas: {
    day: { free: 10, go: 60, pro: 500, proplus: 1750, ultra: 4000, max: 15000 },
    week: { free: 25, go: 125, pro: 1000, proplus: 3000, ultra: 7500, max: 20000 },
    month: { free: 50, go: 250, pro: 1500, proplus: 5000, ultra: 10000, max: 25000 },
  },
  access: {
    'Genius1-Flash': ['go', 'pro', 'proplus', 'ultra', 'max'],
    Genius1: ['go', 'pro', 'proplus', 'ultra', 'max'],
    'Genius1-Pro': ['pro', 'proplus', 'ultra', 'max'],
    'Genius1-Max': ['pro', 'proplus', 'ultra', 'max'],
    'Genius1.2-Flash': ['go', 'pro', 'proplus', 'ultra', 'max'],
    'Genius1.2': ['pro', 'proplus', 'ultra', 'max'],
    'Genius1.2-Pro': ['pro', 'proplus', 'ultra', 'max'],
    'Genius1.2-Max': ['pro', 'proplus', 'ultra', 'max'],
    'Arc-1': ['proplus', 'ultra', 'max'],
    'Arc-1 Max': ['proplus', 'ultra', 'max'],
    'Arc-1.5 Preview': ['proplus', 'ultra', 'max'],
    'Arc-1.5': ['ultra', 'max'],
    'Arc-1.5 Max': ['max'],
    'Think-1': ['free', 'go', 'pro', 'proplus', 'ultra', 'max'],
    'Think-1 Max': ['free', 'go', 'pro', 'proplus', 'ultra', 'max'],
  },
};

export const STUDIO_PLANS = {
  label: 'InfinityStudio',
  price: { free: 0, go: 29, pro: 99, proplus: 299, ultra: 599, max: 1299 },
  yearly: { free: 0, go: 299, pro: 1099, proplus: 3399, ultra: 6999, max: 15299 },
  quotas: {
    completion: { free: 1000, go: 2500, pro: 5000, proplus: -1, ultra: -1, max: -1 },
    chat: { free: 100, go: 500, pro: 1000, proplus: 2500, ultra: 5000, max: 10000 },
    suggest: { free: 1000, go: 5000, pro: -1, proplus: -1, ultra: -1, max: -1 },
    video: { free: 250, go: 1000, pro: 2500, proplus: 5000, ultra: 10000, max: 25000 },
    image: { free: 500, go: 1000, pro: 5000, proplus: 10000, ultra: 25000, max: -1 },
    search: { free: 1000, go: 5000, pro: -1, proplus: -1, ultra: -1, max: -1 },
  },
  payg: { completion: 0.19, chat: 0.73, suggest: 0.43, video: 1.93, image: 1.26, search: 2.42 },
  access: AI_PLANS.access,
};

export const MAIL_PLANS = {
  label: 'InfinityMail',
  price: { free: 0, go: 29, pro: 59, proplus: 199, ultra: 299, max: 599 },
  yearly: { free: 0, go: 299, pro: 599, proplus: 1199, ultra: 3399, max: 6999 },
  quotas: {
    storage: { free: 250, go: 500, pro: 1500, proplus: 2500, ultra: 5000, max: 10000 },
    cache: { free: 100, go: 250, pro: 500, proplus: 1000, ultra: 1500, max: 2500 },
    attachmentSize: { free: 500, go: 1024, pro: 2048, proplus: 2048, ultra: 5120, max: 5120 },
    attachmentCount: { free: 10, go: 25, pro: 50, proplus: 50, ultra: 50, max: 50 },
    translate: { free: 2500, go: 5000, pro: -1, proplus: -1, ultra: -1, max: -1 },
    safeLink: { free: 50, go: 250, pro: 500, proplus: 1000, ultra: 2500, max: -1 },
    suggest: { free: 500, go: 2500, pro: 5000, proplus: 15000, ultra: 50000, max: 100000 },
  },
  access: AI_PLANS.access,
};

export const ARC_SERVICES = [
  { id: 'credit', name: 'Credits', full: 'Credits', price: '2.837/元', note: '有余额时优先抵扣' },
  { id: 'kv', name: 'KV', full: 'KV Cache', price: '0.583/GB/h · 读 5.527 · 写 79.386', note: 'R 150GB/s · W 50GB/s' },
  { id: 'wkr', name: 'Worker', full: 'Worker', price: '0.736/RAMGB/msCPU/存储GB · 请求 19.397', note: '可把其他产品当工具调用' },
  { id: 'sto-1', name: 'S1', full: 'Storage1', price: '10.252/GB/天 · 269.773/TB读写', note: 'R 125GB/s · W 35GB/s' },
  { id: 'sto-2', name: 'S2', full: 'Storage2', price: '7.884/GB/天 · 143.814/TB读写', note: 'R 75GB/s · W 20GB/s' },
  { id: 'sto-3', name: 'S3', full: 'Storage3', price: '1.792/GB/天 · 43.452/TB读 · 312.521/TB写', note: 'R 15GB/s · W 5GB/s' },
  { id: 'sto-4', name: 'S4', full: 'Storage4', price: '0.018/GB/天 · 5.828/TB读 · 47.282/TB写', note: 'R 1GB/s · W 300MB/s' },
  { id: 'cdn', name: 'CDN', full: 'CDN', price: 'HTTP 1.783/条/月 · HTTPS 5.956/条/月 · 0.378/TB', note: '单条下行 50GB/s' },
  { id: 'pages', name: 'Pages', full: 'Pages', price: '根页 2.387/月 · 子页 0.926/月', note: '全球服务器加速' },
  { id: 'server', name: 'Server', full: 'Server', price: '19.227/RAMGB/Core/VRAMGB/算力/h', note: '自带内网 tunnel' },
  { id: 'captcha', name: 'CAPTCHA', full: 'CAPTCHA', price: '0.017/请求', note: '人机验证' },
  { id: 'ddos-prot', name: 'DDoS Protect', full: 'DDoS Protect', price: '139.012/TB · 0.176/TB', note: 'DDoS 防护' },
  { id: 'tnl', name: 'Tunnel', full: 'Tunnel', price: '每条免费 · 下行 0.039/GB · 上行 0.296/GB', note: '本地端口转发' },
  { id: 'redir', name: 'Redirect', full: 'Redirect', price: '0.017/请求', note: '自动/批量重定向' },
  { id: 'bsi', name: 'BSI', full: 'Browser Safety-visit Isolation', price: '下行 0.929/GB · 上行 5.243/GB', note: '云端浏览器隔离' },
  { id: 'str-forw', name: 'SF', full: 'Stream Forward', price: '12.7/TB', note: '流式转发' },
  { id: 'vid-host', name: 'VH', full: 'Video Host', price: '3.863/GB/天 · 59.637/TB读写', note: '视频对象存储' },
  { id: 'img-host', name: 'IH', full: 'Image Host', price: '3.863/GB/天 · 59.637/TB读写', note: '图片对象存储' },
  { id: 'file-host', name: 'FH', full: 'File Host', price: '3.863/GB/天 · 59.637/TB读写', note: '文件对象存储' },
  { id: 'cloud-hardware', name: 'CH', full: 'Cloud Hardware', price: 'RAM 0.937/GB/h · CPU 4.212/Core/h · GPU 19.858/TFL/h', note: '云托管硬件' },
];

export const ARC_PLANS = {
  label: 'Arc Cloud',
  credits: { free: 10, go: 100, pro: 500, proplus: 1500, ultra: 2500, max: 5000 },
  unsupported: '中国非大陆地区、南美洲、非洲、德国、加拿大',
};

export function modelById(id) {
  return MODELS.find((model) => model.id === id) || null;
}

export function modelsForTier(product, tier) {
  const plan = product === 'studio' ? STUDIO_PLANS : product === 'mail' ? MAIL_PLANS : AI_PLANS;
  return MODELS.filter((model) => (plan.access[model.id] || []).includes(tier));
}
