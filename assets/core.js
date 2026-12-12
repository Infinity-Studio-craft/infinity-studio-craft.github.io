// 门户核心：状态、请求、路由、布局与通用组件。

export const state = {
  session: null,
  catalog: null,
  booted: false,
  product: 'infinity',
};

export function productOf(path) {
  if (path === '/mail' || path.startsWith('/mail/')) return 'mail';
  if (path === '/studio' || path.startsWith('/studio/')) return 'studio';
  if (path === '/ai' || path.startsWith('/ai/')) return 'ai';
  return 'infinity';
}

export function loginPathOf(product) {
  return { mail: '/mail/login', studio: '/studio/login', ai: '/ai/login' }[product] || '/login';
}

export function applyUserSettings(session) {
  const user = session && session.authenticated ? session.user : null;
  if (!user || !user.settings) return;
  const theme = user.settings.theme;
  if (theme === 'light' || theme === 'dark') {
    if (document.documentElement.dataset.theme !== theme) document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('infinity.theme', theme); } catch { /* 忽略 */ }
  }
  if (user.settings.motion === 'on' || user.settings.motion === 'off') {
    document.documentElement.dataset.motion = user.settings.motion;
    try { localStorage.setItem('infinity.local.motion', user.settings.motion); } catch { /* 忽略 */ }
  }
}

export function signupPathOf(product) {
  return { mail: '/mail/signup', studio: '/studio/signup', ai: '/ai/signup' }[product] || '/signup';
}

export function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const now = Date.now();
  const diff = now - date.getTime();
  if (diff >= 0 && diff < 6 * 3600 * 1000) {
    const minutes = Math.max(1, Math.round(diff / 60000));
    if (minutes < 60) return `${minutes} 分钟前`;
    return `${Math.round(minutes / 60)} 小时前`;
  }
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

export function fmtDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  return date.toLocaleString('zh-CN', { hour12: false });
}

export function initials(name) {
  const text = String(name || '?').trim();
  return text.slice(0, 1).toUpperCase();
}

export async function api(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const product = state.product || 'infinity';
  let target = path;
  let payload = options.body;

  if (method === 'GET' || method === 'DELETE') {
    target = `${path}${path.includes('?') ? '&' : '?'}product=${encodeURIComponent(product)}`;
  } else if (payload && typeof payload === 'object') {
    payload = { product, ...payload };
  }

  const init = {
    method,
    headers: { ...(options.headers || {}) },
    credentials: 'same-origin',
  };
  if (payload !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(payload);
  }
  const response = await fetch(target, init);
  let data = null;
  const type = response.headers.get('content-type') || '';
  if (type.includes('application/json')) data = await response.json().catch(() => null);
  if (!response.ok && !(data && data.error_code)) {
    throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status, data });
  }
  return { status: response.status, ok: response.ok, data };
}

export function el(html) {
  const template = document.createElement('template');
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

/* ------------------------------------------------------------ 全局消息 */

const MESSAGE_KEY = 'infinity.messages.v1';
let messageItems = [];
try {
  const stored = JSON.parse(localStorage.getItem(MESSAGE_KEY) || '[]');
  if (Array.isArray(stored)) messageItems = stored.slice(0, 80);
} catch { messageItems = []; }

function persistMessages() {
  try { localStorage.setItem(MESSAGE_KEY, JSON.stringify(messageItems.slice(0, 80))); } catch { /* 忽略 */ }
}

function messageTime(at) {
  const diff = Date.now() - at;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.max(1, Math.round(diff / 60000))} 分钟前`;
  if (diff < 86400000) return `${Math.round(diff / 3600000)} 小时前`;
  return new Date(at).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

export function pushMessage(text, kind = '') {
  messageItems.unshift({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text: String(text == null ? '' : text),
    kind: kind || '',
    at: Date.now(),
    read: false,
  });
  if (messageItems.length > 80) messageItems.length = 80;
  persistMessages();
  refreshMessageUI();
}

export function markMessagesRead() {
  messageItems.forEach((item) => { item.read = true; });
  persistMessages();
  refreshMessageUI();
}

export function clearMessages() {
  messageItems = [];
  persistMessages();
  refreshMessageUI();
}

function paintMessageList() {
  const list = document.getElementById('msg-panel-list');
  if (!list) return;
  if (!messageItems.length) {
    list.innerHTML = '<div class="msg-empty">没有消息</div>';
    return;
  }
  list.innerHTML = messageItems.map((item) => `<div class="msg-item ${item.read ? '' : 'unread'} ${item.kind}">
    <span class="msg-text">${esc(item.text)}</span>
    <span class="msg-time">${esc(messageTime(item.at))}</span>
  </div>`).join('');
}

function refreshMessageUI() {
  const count = messageItems.filter((item) => !item.read).length;
  document.querySelectorAll('.msg-count').forEach((node) => {
    node.hidden = count === 0;
    node.textContent = count > 9 ? '9+' : String(count);
  });
  const panel = document.getElementById('msg-panel');
  if (panel && !panel.hidden) paintMessageList();
}

let messageOutside = null;

function bindMessages(button, panel) {
  if (messageOutside) document.removeEventListener('click', messageOutside);
  messageOutside = (event) => {
    if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) panel.hidden = true;
  };
  setTimeout(() => document.addEventListener('click', messageOutside), 0);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    panel.hidden = !panel.hidden;
    if (!panel.hidden) {
      paintMessageList();
      markMessagesRead();
    }
  });
  panel.querySelectorAll('[data-msg]').forEach((action) => {
    action.addEventListener('click', (event) => {
      event.stopPropagation();
      if (action.dataset.msg === 'read') markMessagesRead();
      if (action.dataset.msg === 'clear') clearMessages();
      paintMessageList();
    });
  });
  refreshMessageUI();
}

export function toast(message, kind = '') {
  pushMessage(message, kind);
  const host = document.getElementById('toast-host');
  if (!host) return;
  const node = el(`<div class="toast ${kind}">${esc(message)}</div>`);
  host.appendChild(node);
  setTimeout(() => {
    node.style.opacity = '0';
    node.style.transform = 'translateY(6px)';
    node.style.transition = '0.2s';
    setTimeout(() => node.remove(), 220);
  }, 3200);
}

export function modal({ title, body, actions = [], dismissible = true }) {
  const host = document.getElementById('modal-host');
  host.innerHTML = '';
  const mask = el(`<div class="modal-mask"><div class="modal" role="dialog" aria-modal="true">
    <h3>${esc(title)}</h3>
    <div class="modal-body">${body}</div>
    <div class="row" style="justify-content:flex-end"></div>
  </div></div>`);
  const footer = mask.querySelector('.row');
  const close = () => { host.innerHTML = ''; document.removeEventListener('keydown', onKey); };
  const onKey = (event) => { if (event.key === 'Escape' && dismissible) close(); };
  document.addEventListener('keydown', onKey);
  actions.forEach((action) => {
    const button = el(`<button class="btn ${action.kind || ''}">${esc(action.label)}</button>`);
    button.addEventListener('click', async () => {
      if (action.onClick) {
        const keep = await action.onClick({ close, mask });
        if (keep === false) return;
      }
      close();
    });
    footer.appendChild(button);
  });
  if (dismissible) {
    mask.addEventListener('click', (event) => { if (event.target === mask) close(); });
  }
  host.appendChild(mask);
  return { close, mask };
}

export async function busy(button, task) {
  const original = button ? button.innerHTML : '';
  if (button) {
    button.disabled = true;
    button.innerHTML = '<span class="tiny">处理中…</span>';
  }
  try {
    return await task();
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = original;
    }
  }
}

export function qs(selector, root = document) { return root.querySelector(selector); }
export function qsa(selector, root = document) { return Array.from(root.querySelectorAll(selector)); }

/* ------------------------------------------------------------ 分块加载 */

export function skeletonBlock(lines = 3) {
  const rows = [];
  for (let index = 0; index < lines; index += 1) rows.push('<span></span>');
  return `<div class="chunk-skeleton" aria-hidden="true">${rows.join('')}</div>`;
}

// 先把所有小块挂上去，再各自加载；任何一块慢或失败都不影响其他块和页面操作。
export function mountChunks(host, chunks) {
  if (!host) return;
  host.innerHTML = chunks.map((chunk, index) => `<section class="chunk" data-chunk="${index}">${chunk.placeholder || skeletonBlock(chunk.lines || 3)}</section>`).join('');
  chunks.forEach((chunk, index) => {
    const node = host.querySelector(`[data-chunk="${index}"]`);
    if (!node) return;
    if (chunk.span) node.style.gridColumn = '1 / -1';
    const run = async () => {
      try {
        const html = chunk.load ? await chunk.load(node) : chunk.html;
        if (!node.isConnected) return;
        if (typeof html === 'string') node.innerHTML = html;
        if (chunk.after) chunk.after(node);
      } catch (error) {
        if (node.isConnected) node.innerHTML = `<div class="chunk-error">${esc(chunk.error || '这一块加载失败')}</div>`;
      }
    };
    run();
  });
}

/* ------------------------------------------------------------------ 路由 */

const routes = [];

export function route(pattern, handler) {
  const keys = [];
  const source = pattern
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        keys.push(segment.slice(1));
        return '([^/]+)';
      }
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  routes.push({ re: new RegExp(`^${source}/?$`), keys, handler });
}

export function navigate(path, { replace = false } = {}) {
  if (replace) history.replaceState({}, '', path);
  else history.pushState({}, '', path);
  render();
}

export function currentPath() {
  return location.pathname + location.search;
}

let renderToken = 0;

export async function render() {
  const token = ++renderToken;
  const url = new URL(location.href);
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : '/';
  const app = document.getElementById('app');
  const product = productOf(path);
  state.product = product;
  document.body.dataset.page = path === '/ai/chat' ? 'chat'
    : path === '/mail' ? 'mail'
      : path.startsWith('/studio/app') ? 'studio'
        : path.startsWith('/ai/platform/console') ? 'console'
          : 'app';

  try {
    const current = await api(`/api/session?product=${product}`);
    state.session = current.data;
    applyUserSettings(current.data);
  } catch {
    state.session = { authenticated: false };
  }
  if (token !== renderToken) return;

  if (!state.session || !state.session.authenticated) {
    try {
      const theme = localStorage.getItem('infinity.theme');
      if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
      const motion = localStorage.getItem('infinity.local.motion');
      document.documentElement.dataset.motion = motion === 'off' ? 'off' : 'on';
    } catch { /* 忽略 */ }
  }

  let matched = null;
  let params = {};
  for (const item of routes) {
    const hit = item.re.exec(path);
    if (hit) {
      matched = item;
      item.keys.forEach((key, index) => { params[key] = decodeURIComponent(hit[index + 1]); });
      break;
    }
  }

  paintHeader(path);

  if (!matched) {
    app.innerHTML = notFoundView(path);
    document.title = '页面不存在 · Infinity.Inc';
    return;
  }

  app.innerHTML = '<div class="empty" style="border:none">载入中…</div>';
  try {
    const context = {
      path,
      params,
      query: url.searchParams,
      user: state.session && state.session.authenticated ? state.session.user : null,
      access: (state.session && state.session.access) || {},
    };
    const result = matched.handler(app, context);
    if (result && typeof result.then === 'function') await result;
    if (token !== renderToken) return;
    paintFooter();
  } catch (error) {
    if (token !== renderToken) return;
    app.innerHTML = `<div class="narrow stack">
      <div class="eyebrow">ERROR</div>
      <h1>页面渲染失败</h1>
      <div class="notice bad">${esc(error && error.message ? error.message : '未知错误')}</div>
      <a class="btn" href="/">返回主页</a>
    </div>`;
  }
}

function paintHeader(path) {
  const header = document.getElementById('site-header');
  if (!header) return;
  const user = state.session && state.session.authenticated ? state.session.user : null;
  const links = [
    ['/mail', 'Mail', '/mail'],
    ['/studio', 'Studio', '/studio'],
    ['/infinityos', 'InfinityOS', '/infinityos'],
    ['/ai', 'InfinityAI', '/ai'],
  ];
  const active = (base) => (path === base || path.startsWith(`${base}/`) ? 'active' : '');
  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  header.innerHTML = `<div class="nav">
    <a class="brand" href="/"><span class="brand-mark">∞</span><span>Infinity<span class="faint">.Inc</span></span></a>
    <nav class="nav-links">
      ${links.map(([href, label, base]) => `<a href="${href}" class="${active(base)}">${label}</a>`).join('')}
    </nav>
    <div class="nav-right">
      <button class="icon-btn" id="theme-toggle" title="切换主题" aria-label="切换主题">${theme === 'light' ? '☾' : '☀'}</button>
      <button class="icon-btn msg-btn" id="msg-btn" title="消息" aria-label="消息">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M8 2a4 4 0 0 0-4 4v2.6L2.8 10.8a.55.55 0 0 0 .46.87h9.48a.55.55 0 0 0 .46-.87L12 8.6V6a4 4 0 0 0-4-4Z"/>
          <path d="M6.4 13.2a1.6 1.6 0 0 0 3.2 0"/>
        </svg>
        <span class="msg-count" hidden>0</span>
      </button>
      ${user
        ? `<a class="row" href="${state.product === 'infinity' ? '/account' : state.product === 'mail' ? '/mail' : state.product === 'studio' ? '/studio' : '/ai'}" style="gap:8px"><span class="avatar">${esc(initials(user.display_name || user.username))}</span><span class="small muted">${esc(user.username)}</span></a>`
        : `<a class="btn sm" href="${loginPathOf(state.product)}">登录</a><a class="btn sm primary" href="${signupPathOf(state.product)}">注册</a>`}
      <div class="msg-panel" id="msg-panel" hidden>
        <div class="msg-panel-head">
          <strong>消息</strong><span class="spacer"></span>
          <button type="button" class="msg-action" data-msg="read">全部已读</button>
          <button type="button" class="msg-action" data-msg="clear">清空</button>
        </div>
        <div class="msg-panel-list" id="msg-panel-list"></div>
      </div>
    </div>
  </div>`;
  const toggle = document.getElementById('theme-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('infinity.theme', next); } catch { /* 忽略 */ }
      if (state.session && state.session.authenticated) {
        api('/api/account', { method: 'PATCH', body: { settings: { theme: next } } }).catch(() => null);
      }
      paintHeader(path);
    });
  }
  const messageButton = document.getElementById('msg-btn');
  const messagePanel = document.getElementById('msg-panel');
  if (messageButton && messagePanel) bindMessages(messageButton, messagePanel);
}

function paintFooter() {
  const footer = document.getElementById('site-footer');
  if (!footer || footer.dataset.painted === '1') return;
  footer.dataset.painted = '1';
  footer.innerHTML = `<div class="footer-inner">
    <div>
      <div class="brand" style="margin-bottom:10px"><span class="brand-mark">∞</span><span>Infinity<span class="faint">.Inc</span></span></div>
      <div class="small">账号、邮件、Studio、InfinityOS 与 InfinityAI。</div>
    </div>
    <div class="footer-cols">
      <div><h4>产品</h4>
        <a href="/mail">Infinity Mail</a>
        <a href="/studio">Infinity Studio</a>
        <a href="/infinityos">InfinityOS</a>
        <a href="/ai">InfinityAI</a>
      </div>
      <div><h4>账户</h4>
        <a href="/account">账户主页</a>
        <a href="/account/myspace">个人空间</a>
        <a href="/account/settings">设置</a>
        <a href="/signout">退出登录</a>
      </div>
      <div><h4>开发</h4>
        <a href="/ai/platform/docs">API 文档</a>
        <a href="/studio/docs">Studio 文档</a>
        <a href="/infinityos/docs">InfinityOS 文档</a>
        <a href="/ai/platform">API 平台</a>
      </div>
    </div>
  </div>`;
}

export function notFoundView(path) {
  return `<div class="narrow stack" style="text-align:center;padding:70px 0">
    <div class="mono" style="font-size:64px;font-weight:700;color:var(--faint)">404</div>
    <h1 style="font-size:26px">这个页面不存在</h1>
    <p class="muted">${esc(path || '')} 没有对应的页面。令牌失效或地址写错时也会落到这里。</p>
    <div class="row" style="justify-content:center"><a class="btn primary" href="/">回到主页</a><a class="btn" href="/login">重新登录</a></div>
  </div>`;
}

export function requireUser(context) {
  if (context.user) return context.user;
  const path = context.path;
  const base = path.startsWith('/mail') ? '/mail/login'
    : path.startsWith('/studio') ? '/studio/login'
    : path.startsWith('/infinityos') ? '/infinityos/login'
    : path.startsWith('/ai/platform') ? '/ai/platform/login'
    : path.startsWith('/ai') ? '/ai/login'
    : '/login';
  const back = encodeURIComponent(path + (context.query.toString() ? `?${context.query}` : ''));
  navigate(`${base}?redirect=${back}`, { replace: true });
  return null;
}

export function sectionHead(title, description, action = '') {
  return `<div class="section-head"><div><h2>${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ''}</div>${action}</div>`;
}

export async function boot() {
  try {
    const stored = localStorage.getItem('infinity.theme');
    if (stored === 'light' || stored === 'dark') document.documentElement.dataset.theme = stored;
    const motion = localStorage.getItem('infinity.local.motion');
    document.documentElement.dataset.motion = motion === 'off' ? 'off' : 'on';
  } catch { /* 忽略 */ }

  const [session, catalog] = await Promise.all([
    api('/api/session').catch(() => ({ data: { authenticated: false } })),
    api('/api/catalog').catch(() => ({ data: { products: [], plans: [], models: [] } })),
  ]);
  state.session = session.data;
  state.catalog = catalog.data;
  state.booted = true;
}

export async function refreshSession() {
  const result = await api(`/api/session?product=${state.product || 'infinity'}`);
  state.session = result.data;
  return state.session;
}

export function bootRouteTable(registrar) {
  registrar(route);
}

window.addEventListener('popstate', () => { render(); });

document.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[href]');
  if (!anchor) return;
  const href = anchor.getAttribute('href');
  if (!href || href.startsWith('http') || href.startsWith('#') || href.startsWith('mailto:') || anchor.target === '_blank') return;
  if (/\.html?($|[?#])/.test(href)) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (href !== currentPath()) navigate(href);
});
