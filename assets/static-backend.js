// 静态站点后端：四个产品各自独立的账号与会话。

import { MODEL_CATALOG, modelsForPlan, modelById, publicModel, PLAN_IDS, PLAN_NAMES, PLAN_HIGHLIGHTS } from './lib/catalog.mjs';
import { buildReply, splitChunks, sseEvent } from './lib/ai.mjs';

const STORE_KEY = 'infinity.state.v4';
const UTC8 = 8 * 3600e3;
const TTL = { login: 600, signup: 900 };

const NAMESPACES = ['infinity', 'mail', 'studio', 'ai'];
const DEV_PASSWORDS = {
  infinity: '%key-infinity-dev%',
  mail: '%key-mail-dev%',
  studio: '%key-infinity-dev%',
  ai: '%key-ai-dev%',
};
const NAMESPACE_OF = {
  infinity: 'infinity', server: 'infinity', infinityos: 'infinity',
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
  return { infinity: value, mail: value, studio: value, server: value, infinityos: value, ai: value };
}

function blankUsage() {
  return { ai: { dayKey: '', day: 0, coins: 0 }, mail: { translate: 0, suggestion: 0, sent: 0 }, studio: { completion: 0, credits: 0 } };
}

function devUser(ns) {
  return {
    username: 'zssx',
    display_name: 'zssx',
    email: 'zssx@infinity.inc',
    bio: '',
    role: 'developer',
    unlimited: true,
    created_at: Date.now() - 400 * 86400000,
    password: null,
    plans: blankPlans('max'),
    usage: blankUsage(),
    settings: { theme: 'dark', notifications: true, two_factor: true, language: 'zh' },
    projects: ns === 'infinity' ? ['prj_portal', 'prj_router'] : [],
  };
}

function seed() {
  const now = Date.now();
  return {
    seq: 3,
    sessions: { infinity: null, mail: null, studio: null, ai: null },
    users: {
      infinity: { zssx: devUser('infinity') },
      mail: { zssx: devUser('mail') },
      studio: { zssx: devUser('studio') },
      ai: { zssx: devUser('ai') },
    },
    projects: {
      prj_portal: {
        id: 'prj_portal',
        owner: 'zssx',
        name: 'Infinity Portal',
        description: '门户与账号系统的前端实现。',
        visibility: 'public',
        created_at: now - 30 * 86400000,
        issues: [{ id: 'iss_1', title: '移动端导航换行', body: '', kind: 'bug', status: 'open', created_at: now - 3 * 86400000 }],
        feedback: [],
      },
      prj_router: {
        id: 'prj_router',
        owner: 'zssx',
        name: 'Genius Router',
        description: '模型路由与配额结算。',
        visibility: 'private',
        created_at: now - 18 * 86400000,
        issues: [],
        feedback: [],
      },
    },
    releases: {
      rel_1: { id: 'rel_1', product: 'studio', version: '1.0.0-pre8', channel: 'stable', body: '标签页外壳、项目侧栏与游玩区配色；补全缓存命中率提升。', author: 'zssx', published_at: now - 6 * 86400000 },
      rel_2: { id: 'rel_2', product: 'studio', version: '1.0.0-pre7', channel: 'stable', body: '随包外壳落盘。', author: 'zssx', published_at: now - 34 * 86400000 },
      rel_3: { id: 'rel_3', product: 'server', version: '1.0.0-pre8', channel: 'stable', body: '调度器支持多卡排队与请求优先级。', author: 'zssx', published_at: now - 8 * 86400000 },
      rel_4: { id: 'rel_4', product: 'infinityos', version: '0.9.4', channel: 'beta', body: '镜像裁剪到 2.1 GiB。', author: 'zssx', published_at: now - 3 * 86400000 },
      rel_5: { id: 'rel_5', product: 'ai', version: '2026.12', channel: 'stable', body: 'Genius1.2 与 Arc 系列接入。', author: 'zssx', published_at: now - 86400000 },
    },
    mail: {},
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.users && parsed.users.infinity) return parsed;
    }
  } catch {
    /* 忽略 */
  }
  return seed();
}

function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch { /* 忽略 */ }
}

function seedMail(username) {
  const now = Date.now();
  const items = [
    {
      folder: 'inbox', from: { name: 'Infinity Studio', email: 'studio@infinity.inc' },
      subject: 'Infinity Studio 1.0.0-pre8 已发布',
      body: '你好：\n\n1.0.0-pre8 已发布。这一版把外壳随安装包落盘，安装后不再依赖系统浏览器内核；对话侧的缓存命中率提升。\n\nInfinity Studio',
      labels: ['产品'], unread: true, attachments: [{ name: 'release-notes.md', size: 18432 }],
    },
    {
      folder: 'inbox', from: { name: 'Genius Router', email: 'router@infinity.inc' },
      subject: '本周用量',
      body: '本周对话集中在 Genius1.2 与 Think-1，补全请求主要走 Genius1-Flash，没有触发限流。',
      labels: ['用量'], unread: true, attachments: [],
    },
    {
      folder: 'inbox', from: { name: 'Infinity Account', email: 'account@infinity.inc' },
      subject: '新设备登录',
      body: '检测到一次新的登录：Windows 桌面端。如果不是你本人，请在设置里修改密码。',
      labels: ['安全'], unread: false, attachments: [],
    },
    {
      folder: 'inbox', from: { name: 'Infinity Server', email: 'server@infinity.inc' },
      subject: '许可证续期',
      body: '你的私有部署许可证将在 30 天后到期，续期不会中断现有服务。',
      labels: ['账单'], unread: false, attachments: [],
    },
    {
      folder: 'sent', from: { name: '我', email: `${username}@infinity.inc` },
      subject: 'Re: Infinity Studio 1.0.0-pre8 已发布',
      body: '收到，自动更新已经开启。',
      labels: [], unread: false, attachments: [],
    },
  ];
  return items.map((item, index) => ({
    ...item,
    id: `msg_${hash(username + index)}`,
    to: [{ name: username, email: `${username}@infinity.inc` }],
    preview: item.body.replace(/\s+/g, ' ').slice(0, 96),
    date: now - (index + 1) * 5400000,
  }));
}

function boxOf(user) {
  const key = `${user.namespace}:${user.username}`;
  if (!db.mail[key]) db.mail[key] = seedMail(user.username);
  return db.mail[key];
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

function publicUser(user) {
  if (!user) return null;
  return {
    username: user.username,
    display_name: user.display_name,
    email: user.email,
    bio: user.bio,
    role: user.role,
    unlimited: Boolean(user.unlimited),
    namespace: user.namespace,
    created_at: user.created_at,
    plans: { ...user.plans },
    usage: JSON.parse(JSON.stringify(user.usage)),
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
      { id: 'server', name: 'Infinity Server', short: 'Server', tagline: '私有部署。', entry: '/server' },
      { id: 'infinityos', name: 'InfinityOS', short: 'OS', tagline: '系统镜像。', entry: '/infinityos' },
      { id: 'ai', name: 'InfinityAI', short: 'AI', tagline: '对话与接口。', entry: '/ai' }],
    plans: PLAN_IDS.map((id) => ({ id, name: PLAN_NAMES[id], highlights: PLAN_HIGHLIGHTS })),
    models: MODEL_CATALOG.map(publicModel),
  };
}

async function streamChat(user, body) {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) return bad(422, 'EMPTY_MESSAGES', '缺少 messages');
  const plan = user ? (user.plans.ai || 'free') : 'free';
  const models = modelsForPlan(plan);
  const requested = body.model;
  const allowed = models.find((model) => model.id === requested);
  const fallback = models.find((model) => model.id === 'Think-1') || models[0];
  const model = modelById(allowed ? allowed.id : fallback.id);
  const reply = buildReply({ model, thinking: body.thinking || 'high', messages, user });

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
      if (user && !user.unlimited) {
        user.usage.ai.day = (user.usage.ai.day || 0) + 1;
        save();
      }
      send(sseEvent('done', { usage: reply.usage }));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function mailList(user) {
  const items = boxOf(user);
  const counts = {
    inbox: items.filter((m) => m.folder === 'inbox').length,
    unread: items.filter((m) => m.folder === 'inbox' && m.unread).length,
    sent: items.filter((m) => m.folder === 'sent').length,
    archive: items.filter((m) => m.folder === 'archive').length,
    trash: items.filter((m) => m.folder === 'trash').length,
    drafts: 0,
  };
  return { items: items.slice().sort((a, b) => b.date - a.date), counts };
}

function translateMail(item) {
  const map = [[/\brelease\b/gi, '发布'], [/\bupdate\b/gi, '更新'], [/\bsettings?\b/gi, '设置'], [/\baccount\b/gi, '账户'], [/\bsecurity\b/gi, '安全'], [/\bpassword\b/gi, '密码'], [/\bmodel\b/gi, '模型'], [/\bteam\b/gi, '团队']];
  let text = item.body;
  for (const [pattern, word] of map) text = text.replace(pattern, word);
  return text;
}

async function handle(method, pathname, search, body) {
  const queryProduct = search.get('product') || body.product || 'infinity';
  const ns = namespaceOf(queryProduct);
  const user = currentUser(ns);
  const route = pathname;

  if (route === '/api/health') return ok({ uptime: 0 });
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
    const target = findUser(ns, body.username);
    const passwordOk = target && (target.role === 'developer'
      ? DEV_PASSWORDS[ns] === body.password
      : target.password && hash(`${target.password.salt}:${body.password}`) === target.password.hash);
    if (!passwordOk) return bad(513, 'account_data_wrong', '用户名或密码不正确');
    db.sessions[ns] = target.username;
    save();
    return ok(sessionPayload(target));
  }
  if (route === '/api/auth/signup' && method === 'POST') {
    if (!verify(body.token, 'signup').valid) return bad(404, 'TOKEN_INVALID', '链接已失效');
    if (body.provider === 'microsoft') return json(239, { ok: false, error_code: 'Microsoft Auth', message: '需要额外验证' });
    const name = String(body.username || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(name)) return bad(422, 'invalid_username', '用户名不符合要求');
    if (findUser(ns, name)) return bad(409, 'username_taken', '用户名已被占用');
    if (String(body.password || '').length < 8) return bad(422, 'weak_password', '密码至少 8 位');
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
    db.sessions[ns] = null;
    save();
    return ok({});
  }
  if (route === '/api/account' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok(sessionPayload(user));
  }
  if (route === '/api/account' && method === 'PATCH') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (body.display_name) user.display_name = String(body.display_name).slice(0, 40);
    if (typeof body.bio === 'string') user.bio = body.bio.slice(0, 280);
    if (body.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email)) user.email = body.email;
    if (body.settings) for (const key of ['theme', 'notifications', 'two_factor', 'language']) if (key in body.settings) user.settings[key] = body.settings[key];
    save();
    return ok({ user: publicUser(user) });
  }
  if (route === '/api/account/close' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (String(body.confirm || '').toLowerCase() !== user.username) return bad(400, 'CONFIRM_MISMATCH', '需要输入完整用户名');
    db.sessions[ns] = null;
    save();
    return ok({ closed: true });
  }
  if (route === '/api/billing/subscribe' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!['mail', 'studio', 'ai'].includes(body.product) || !PLAN_IDS.includes(body.plan)) return bad(400, 'INVALID_PLAN', '订阅参数无效');
    user.plans[body.product] = body.plan;
    save();
    return ok({ subscription: { product: body.product, plan: body.plan }, user: publicUser(user) });
  }

  if (route === '/api/mail' && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    return ok(mailList(user));
  }
  const mailOne = /^\/api\/mail\/([A-Za-z0-9_-]+)$/.exec(route);
  if (mailOne && method === 'GET') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const item = boxOf(user).find((m) => m.id === mailOne[1]);
    if (!item) return bad(404, 'MAIL_NOT_FOUND', '邮件不存在');
    item.unread = false;
    save();
    return ok({ item });
  }
  const mailAct = /^\/api\/mail\/([A-Za-z0-9_-]+)\/(action|translate|suggest)$/.exec(route);
  if (mailAct && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    const item = boxOf(user).find((m) => m.id === mailAct[1]);
    if (!item) return bad(404, 'MAIL_NOT_FOUND', '邮件不存在');
    if (mailAct[2] === 'action') {
      if (body.action === 'archive') item.folder = 'archive';
      if (body.action === 'trash') item.folder = 'trash';
      if (body.action === 'restore') item.folder = 'inbox';
      save();
      return ok({ item });
    }
    if (mailAct[2] === 'translate') {
      user.usage.mail.translate = (user.usage.mail.translate || 0) + 1;
      save();
      return ok({ source_language: /[\u4e00-\u9fa5]/.test(item.body) ? 'zh' : 'en', target_language: /[\u4e00-\u9fa5]/.test(item.body) ? 'en' : 'zh', text: translateMail(item), model: 'Genius1-Flash' });
    }
    user.usage.mail.suggestion = (user.usage.mail.suggestion || 0) + 1;
    save();
    return ok({
      model: 'Genius1-Flash',
      options: [
        `收到，关于「${item.subject}」我这周内答复。`,
        `谢谢同步，我确认细节后回复「${item.subject}」。`,
        `这部分我来处理，已经记进待办。`,
      ],
    });
  }
  if (route === '/api/mail/send' && method === 'POST') {
    if (!user) return bad(401, 'NOT_AUTHENTICATED', '需要登录');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(body.to || ''))) return bad(422, 'invalid_recipient', '收件人无效');
    if (!String(body.subject || '').trim()) return bad(422, 'missing_subject', '缺少主题');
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
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
    };
    boxOf(user).unshift(item);
    user.usage.mail.sent = (user.usage.mail.sent || 0) + 1;
    save();
    return ok({ item });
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

  if (route === '/api/ai/models') {
    const plan = user ? (user.plans.ai || 'free') : 'free';
    return ok({ plan, models: modelsForPlan(plan), all: MODEL_CATALOG.map(publicModel) });
  }
  if (route === '/api/ai/chat' && method === 'POST') return streamChat(user, body);

  if (route === '/v1/models') {
    const plan = user ? (user.plans.ai || 'free') : 'free';
    return json(200, { object: 'list', data: modelsForPlan(plan).map((model) => ({ id: model.id, object: 'model', owned_by: 'infinity' })) });
  }
  if (route === '/v1/chat/completions' && method === 'POST') {
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return bad(422, 'EMPTY_MESSAGES', '缺少 messages');
    const plan = user ? (user.plans.ai || 'free') : 'free';
    const models = modelsForPlan(plan);
    const allowed = models.find((model) => model.id === body.model);
    const fallback = models.find((model) => model.id === 'Think-1') || models[0];
    const model = modelById(allowed ? allowed.id : fallback.id);
    const reply = buildReply({ model, thinking: body.thinking || 'high', messages, user });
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
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (!messages.length) return bad(422, 'EMPTY_MESSAGES', '缺少 messages');
    const plan = user ? (user.plans.ai || 'free') : 'free';
    const models = modelsForPlan(plan);
    const allowed = models.find((model) => model.id === body.model);
    const fallback = models.find((model) => model.id === 'Think-1') || models[0];
    const model = modelById(allowed ? allowed.id : fallback.id);
    const reply = buildReply({ model, thinking: body.thinking || 'high', messages, user });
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

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const raw = typeof input === 'string' ? input : input.url;
    const url = new URL(raw, location.origin);
    const isApi = url.pathname.startsWith('/api/')
      || url.pathname === '/v1/models'
      || url.pathname === '/v1/chat/completions'
      || url.pathname === '/anthropic/v1/messages';
    if (!isApi) return nativeFetch(input, init);

    let body = {};
    if (init.body) {
      try { body = JSON.parse(init.body); } catch { body = {}; }
    }
    const method = (init.method || 'GET').toUpperCase();
    try {
      return await handle(method, url.pathname, url.searchParams, body);
    } catch (error) {
      return json(500, { ok: false, error_code: 'INTERNAL_ERROR', message: String(error && error.message ? error.message : error) });
    }
  };
}
