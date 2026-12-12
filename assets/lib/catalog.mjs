// 站点数据：产品、订阅规格、模型目录。价格与配额保存在服务端，不进入浏览器载荷。

export const PRODUCTS = [
  {
    id: 'infinity',
    slug: 'infinity',
    name: 'Infinity Account',
    short: 'Account',
    tagline: '一个账号，贯穿整套产品。',
    entry: '/account',
  },
  {
    id: 'mail',
    slug: 'mail',
    name: 'Infinity Mail',
    short: 'Mail',
    tagline: '带模型的邮箱：翻译、建议、安全链接。',
    entry: '/mail',
  },
  {
    id: 'studio',
    slug: 'studio',
    name: 'Infinity Studio',
    short: 'Studio',
    tagline: '代码补全、对话与素材处理的桌面工作台。',
    entry: '/studio',
  },
  {
    id: 'server',
    slug: 'server',
    name: 'Infinity Server',
    short: 'Server',
    tagline: '把同一套模型能力放进你自己的机房。',
    entry: '/server',
  },
  {
    id: 'infinityos',
    slug: 'infinityos',
    name: 'InfinityOS',
    short: 'OS',
    tagline: '为本地推理整理的桌面系统镜像。',
    entry: '/infinityos',
  },
  {
    id: 'ai',
    slug: 'ai',
    name: 'InfinityAI',
    short: 'AI',
    tagline: '对话、平台与兼容 OpenAI / Anthropic 的接口。',
    entry: '/ai',
  },
];

export const PLAN_IDS = ['free', 'go', 'pro', 'proplus', 'ultra', 'max'];
export const PLAN_NAMES = {
  free: 'Free',
  go: 'Go',
  pro: 'Pro',
  proplus: 'Pro+',
  ultra: 'Ultra',
  max: 'Max',
};
export const PLAN_RANK = { free: 0, go: 1, pro: 2, proplus: 3, ultra: 4, max: 5 };

// 价格与配额：内部记账使用，页面不展示。
export const PRICING = {
  studio: {
    monthly: { free: 0, go: 29, pro: 99, proplus: 299, ultra: 599, max: 1299 },
    yearly: { free: 0, go: 299, pro: 1099, proplus: 3399, ultra: 6999, max: 15299 },
  },
  mail: {
    monthly: { free: 0, go: 29, pro: 59, proplus: 199, ultra: 299, max: 599 },
    yearly: { free: 0, go: 299, pro: 599, proplus: 1199, ultra: 3399, max: 6999 },
  },
  ai: {
    monthly: { free: 0, go: 99, pro: 299, proplus: 999, ultra: 1599, max: 3599 },
    yearly: { free: 0, go: 1099, pro: 3399, proplus: 11599, ultra: 18599, max: 41999 },
  },
};

export const QUOTAS = {
  studio: {
    free: { completion: 1000, credits: 100, suggestion: 1000, video: 250, image: 500, search: 1000 },
    go: { completion: 2500, credits: 500, suggestion: 5000, video: 1000, image: 1000, search: 5000 },
    pro: { completion: 5000, credits: 1000, suggestion: 5000, video: 2500, image: 5000, search: 5000 },
    proplus: { completion: -1, credits: 2500, suggestion: -1, video: 5000, image: 10000, search: -1 },
    ultra: { completion: -1, credits: 5000, suggestion: -1, video: 10000, image: 25000, search: -1 },
    max: { completion: -1, credits: 10000, suggestion: -1, video: 25000, image: -1, search: -1 },
  },
  mail: {
    free: { storage: 250, cache: 100, attachmentMb: 500, attachmentCount: 10, translate: 2500, safelink: 50, suggestion: 500 },
    go: { storage: 500, cache: 250, attachmentMb: 1024, attachmentCount: 25, translate: 5000, safelink: 250, suggestion: 2500 },
    pro: { storage: 1500, cache: 500, attachmentMb: 2048, attachmentCount: 50, translate: -1, safelink: 500, suggestion: 5000 },
    proplus: { storage: 2500, cache: 1000, attachmentMb: 2048, attachmentCount: 50, translate: -1, safelink: 1000, suggestion: 15000 },
    ultra: { storage: 5000, cache: 1500, attachmentMb: 5120, attachmentCount: 50, translate: -1, safelink: 2500, suggestion: 50000 },
    max: { storage: 10000, cache: 2500, attachmentMb: 5120, attachmentCount: 50, translate: -1, safelink: -1, suggestion: 100000 },
  },
  ai: {
    free: { day: 10, week: 25, month: 50 },
    go: { day: 60, week: 125, month: 250 },
    pro: { day: 500, week: 1000, month: 1500 },
    proplus: { day: 1750, week: 3000, month: 5000 },
    ultra: { day: 4000, week: 7500, month: 10000 },
    max: { day: 15000, week: 20000, month: 25000 },
  },
  server: {
    free: { nodes: 1, requests: 500, tokens: 200000 },
    go: { nodes: 3, requests: 5000, tokens: 2000000 },
    pro: { nodes: 8, requests: 20000, tokens: 8000000 },
    proplus: { nodes: 15, requests: 60000, tokens: 25000000 },
    ultra: { nodes: 30, requests: 150000, tokens: 60000000 },
    max: { nodes: 50, requests: -1, tokens: -1 },
  },
};

// 订阅页可以展示的能力分组（不含任何数字与金额）。
export const PLAN_HIGHLIGHTS = {
  studio: [
    { key: 'completion', label: '代码补全' },
    { key: 'chat', label: '对话' },
    { key: 'suggestion', label: '建议' },
    { key: 'video', label: '视频粗剪' },
    { key: 'image', label: '图片粗修' },
    { key: 'search', label: '资料查阅' },
  ],
  mail: [
    { key: 'storage', label: '邮箱容量' },
    { key: 'attachment', label: '附件' },
    { key: 'translate', label: '邮件翻译' },
    { key: 'safelink', label: '安全链接' },
    { key: 'suggestion', label: '邮件建议' },
  ],
  ai: [
    { key: 'credits', label: '对话额度' },
    { key: 'models', label: '模型范围' },
    { key: 'api', label: 'API 平台' },
  ],
};

export const MODEL_CATALOG = [
  { id: 'Genius1-Flash', family: 'Genius', tier: 'basic', ctx: 524288, open: true, thinking: ['off', 'low', 'high', 'max'], price: { in: 0.5, out: 1.5, cacheRead: 0.01, cacheWrite: 0.05, cacheStore: 1, batchIn: 0.25, batchOut: 0.75, batchCacheRead: 0.005, batchCacheWrite: 0.025 }, factor: 0.25 },
  { id: 'Genius1', family: 'Genius', tier: 'basic', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], price: { in: 1, out: 4, cacheRead: 0.05, cacheWrite: 0.05, cacheStore: 2, batchIn: 0.5, batchOut: 2, batchCacheRead: 0.025 }, factor: 0.5 },
  { id: 'Genius1-Pro', family: 'Genius', tier: 'pro', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], price: { in: 5, out: 15, cacheRead: 0.5, cacheWrite: 0.1, cacheStore: 5, batchIn: 2.5, batchOut: 7.5, batchCacheRead: 0.25 }, factor: 1 },
  { id: 'Genius1-Max', family: 'Genius', tier: 'pro', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], price: { in: 15, out: 50, cacheRead: 2, cacheWrite: 0.2, cacheStore: 7.5, batchIn: 7.5, batchOut: 25, batchCacheRead: 1 }, factor: 1.8 },
  { id: 'Genius1.2-Flash', family: 'Genius', tier: 'basic', ctx: 524288, open: true, thinking: ['off', 'low', 'high', 'max'], price: { in: 1, out: 5, cacheRead: 0.1, cacheWrite: 0.1, cacheStore: 1, batchIn: 0.5, batchOut: 2.5, batchCacheRead: 0.05 }, factor: 0.45 },
  { id: 'Genius1.2', family: 'Genius', tier: 'pro', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], price: { in: 2, out: 5, cacheRead: 0.25, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 1, batchOut: 2.5, batchCacheRead: 0.125 }, factor: 0.95 },
  { id: 'Genius1.2-Pro', family: 'Genius', tier: 'pro', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max'], price: { in: 5, out: 15, cacheRead: 0.5, cacheWrite: 0.25, cacheStore: 2.5, batchIn: 2.5, batchOut: 7.5, batchCacheRead: 0.25 }, factor: 1.33 },
  { id: 'Genius1.2-Max', family: 'Genius', tier: 'pro', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], price: { in: 15, out: 35, cacheRead: 1.5, cacheWrite: 0.5, cacheStore: 5, batchIn: 7.5, batchOut: 17.5, batchCacheRead: 0.75 }, factor: 1.67 },
  { id: 'Arc-1', family: 'Arc', tier: 'proplus', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], price: { in: 5, out: 10, cacheRead: 0.5, cacheWrite: 0.05, cacheStore: 1, batchIn: 2.5, batchOut: 5, batchCacheRead: 0.25 }, factor: 2.67 },
  { id: 'Arc-1 Max', family: 'Arc', tier: 'proplus', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], price: { in: 10, out: 25, cacheRead: 1, cacheWrite: 0.25, cacheStore: 2.5, batchIn: 5, batchOut: 12.5, batchCacheRead: 0.5 }, factor: 3.33 },
  { id: 'Arc-1.5 Preview', family: 'Arc', tier: 'proplus', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], price: { in: 2.5, out: 7.5, cacheRead: 0.5, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 1.25, batchOut: 3.75, batchCacheRead: 0.25 }, factor: 4.5 },
  { id: 'Arc-1.5', family: 'Arc', tier: 'ultra', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], price: { in: 5, out: 10, cacheRead: 1, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 2.5, batchOut: 5, batchCacheRead: 0.5 }, factor: 5.25 },
  { id: 'Arc-1.5 Max', family: 'Arc', tier: 'max', ctx: 1048576, open: false, thinking: ['off', 'low', 'high', 'xhigh', 'max', 'full'], price: { in: 10, out: 30, cacheRead: 2.5, cacheWrite: 0.25, cacheStore: 2.5, batchIn: 5, batchOut: 15, batchCacheRead: 1.25 }, factor: 6.67 },
  { id: 'Think-1', family: 'Think', tier: 'free', ctx: 262144, open: true, thinking: ['off', 'low', 'high', 'max'], price: { in: 1.5, out: 5, cacheRead: 0.05, cacheWrite: 0.05, cacheStore: 1, batchIn: 0.75, batchOut: 2.5, batchCacheRead: 0.025 }, factor: 0.05 },
  { id: 'Think-1 Max', family: 'Think', tier: 'free', ctx: 524288, open: true, thinking: ['off', 'low', 'high', 'max'], price: { in: 3.5, out: 7, cacheRead: 0.25, cacheWrite: 0.1, cacheStore: 2.5, batchIn: 1.75, batchOut: 3.5, batchCacheRead: 0.125 }, factor: 0.25 },
];

const ACCESS = {
  free: ['Think-1', 'Think-1 Max'],
  go: ['Think-1', 'Think-1 Max', 'Genius1-Flash', 'Genius1', 'Genius1.2-Flash'],
  pro: ['Think-1', 'Think-1 Max', 'Genius1-Flash', 'Genius1', 'Genius1.2-Flash', 'Genius1-Pro', 'Genius1-Max', 'Genius1.2', 'Genius1.2-Pro', 'Genius1.2-Max'],
  proplus: ['Think-1', 'Think-1 Max', 'Genius1-Flash', 'Genius1', 'Genius1.2-Flash', 'Genius1-Pro', 'Genius1-Max', 'Genius1.2', 'Genius1.2-Pro', 'Genius1.2-Max', 'Arc-1', 'Arc-1 Max', 'Arc-1.5 Preview'],
  ultra: ['Think-1', 'Think-1 Max', 'Genius1-Flash', 'Genius1', 'Genius1.2-Flash', 'Genius1-Pro', 'Genius1-Max', 'Genius1.2', 'Genius1.2-Pro', 'Genius1.2-Max', 'Arc-1', 'Arc-1 Max', 'Arc-1.5 Preview', 'Arc-1.5'],
  max: MODEL_CATALOG.map((m) => m.id),
};

export function modelsForPlan(plan) {
  const allowed = new Set(ACCESS[plan] || ACCESS.free);
  return MODEL_CATALOG.filter((m) => allowed.has(m.id)).map(publicModel);
}

export function publicModel(m) {
  return {
    id: m.id,
    family: m.family,
    tier: m.tier,
    ctx: m.ctx,
    open: m.open,
    thinking: m.thinking,
    process: !m.thinking.includes('full') || m.id === 'Think-1' || m.id === 'Think-1 Max',
  };
}

export function modelById(id) {
  return MODEL_CATALOG.find((m) => m.id === id) || null;
}

export function planOf(user, product) {
  if (!user) return 'free';
  return (user.plans && user.plans[product]) || 'free';
}

export function quotaOf(product, plan) {
  return QUOTAS[product][plan] || QUOTAS[product].free;
}
