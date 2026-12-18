// 站内右键菜单：默认接管右键，Shift 保留浏览器菜单，Alt/Ctrl 直接翻到第二/第三页。

import { getAppearance, saveAppearance, toast, navigate } from './core.js';

const PAGES = [
  [
    { label: '返回上一页', act: () => history.back() },
    { label: '前进', act: () => history.forward() },
    { label: '刷新页面', act: () => location.reload() },
    { label: '回到首页', act: () => navigate('/') },
    { label: '复制当前地址', act: () => copy(location.href) },
    { label: '全屏切换', act: toggleFullscreen },
  ],
  [
    { label: '浅色主题', act: () => setTheme('default') },
    { label: '深色主题', act: () => setTheme('black') },
    { label: '跟随系统', act: () => setTheme('system') },
    { label: '切换语言', act: toggleLanguage },
    { label: '放大字号', act: () => bumpFont(1) },
    { label: '缩小字号', act: () => bumpFont(-1) },
  ],
  [
    { label: '页面设置', act: () => navigate('/account/settings/page') },
    { label: '我的账号', act: () => navigate('/account') },
    { label: 'InfinityAI 控制台', act: () => navigate('/ai/platform/console') },
    { label: 'OAuth 应用', act: () => navigate('/ai/platform/console/oauth') },
    { label: '语言与快捷键', act: () => navigate('/account/settings') },
  ],
];


/* 每个页面自己的第一页菜单 */
const PAGE_MENUS = {
  chat: [
    { label: '新建对话', act: () => document.querySelector('#new-chat')?.click() },
    { label: '复制最后一条回答', act: () => copy([...document.querySelectorAll('.msg.assistant .body')].pop()?.innerText || '') },
    { label: '重新生成', act: () => document.querySelector('.msg-actions [data-act="regen"]')?.click() },
    { label: '清空输入框', act: () => { const box = document.querySelector('#prompt'); if (box) box.value = ''; } },
    { label: '换一个模型', act: () => document.querySelector('#model')?.focus() },
  ],
  mail: [
    { label: '写新邮件', act: () => document.querySelector('#compose, [data-act="compose"]')?.click() },
    { label: '复制正文', act: () => copy(document.querySelector('.mail-frame')?.contentDocument?.body?.innerText || document.querySelector('.body')?.innerText || '') },
    { label: '回复', act: () => document.querySelector('#reply')?.click() },
    { label: '转发', act: () => document.querySelector('#forward')?.click() },
    { label: '标记已读', act: () => document.querySelector('#unread')?.click() },
  ],
  console: [
    { label: '生成兑换码', act: () => navigate('/ai/platform/console/redeem') },
    { label: '新建密钥', act: () => navigate('/ai/platform/console/keys') },
    { label: '查看用量', act: () => navigate('/ai/platform/console/usage') },
    { label: '批量请求', act: () => navigate('/ai/platform/console/batch') },
  ],
  account: [
    { label: '外观设置', act: () => navigate('/account/appearance') },
    { label: '账号设置', act: () => navigate('/account/settings') },
    { label: '订阅规格', act: () => navigate('/account/billing') },
  ],
};


/* 右键落在哪，就给哪一份菜单。 */
function regionMenu(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return null;
  const selection = String(window.getSelection ? window.getSelection().toString() : '').trim();

  const field = target.closest('input, textarea, [contenteditable="true"]');
  if (field) {
    return [
      { label: '剪切', act: () => document.execCommand('cut') },
      { label: '复制', act: () => document.execCommand('copy') },
      { label: '粘贴', act: () => document.execCommand('paste') },
      { label: '全选', act: () => { field.select ? field.select() : document.execCommand('selectAll'); } },
      { label: '清空', act: () => { field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true })); } },
    ];
  }

  if (selection) {
    return [
      { label: `复制「${selection.slice(0, 12)}${selection.length > 12 ? '…' : ''}」`, act: () => copy(selection) },
      { label: '选中内容搜索', act: () => window.open(`https://www.bing.com/search?q=${encodeURIComponent(selection.slice(0, 200))}`, '_blank', 'noopener') },
      { label: '朗读选中内容', act: () => { try { const u = new SpeechSynthesisUtterance(selection.slice(0, 600)); u.lang = 'zh-CN'; window.speechSynthesis.speak(u); } catch { toast('朗读不可用', 'bad'); } } },
      { label: '翻译选中内容', act: () => window.open(`https://www.bing.com/translator?text=${encodeURIComponent(selection.slice(0, 400))}`, '_blank', 'noopener') },
    ];
  }

  const link = target.closest('a[href]');
  if (link) {
    const href = link.href;
    return [
      { label: '在新标签打开', act: () => window.open(href, '_blank', 'noopener') },
      { label: '复制链接地址', act: () => copy(href) },
      { label: '复制链接文字', act: () => copy(link.innerText.trim()) },
    ];
  }

  const image = target.closest('img');
  if (image) {
    return [
      { label: '复制图片地址', act: () => copy(image.src) },
      { label: '在新标签打开图片', act: () => window.open(image.src, '_blank', 'noopener') },
      { label: '下载图片', act: () => { const a = document.createElement('a'); a.href = image.src; a.download = ''; a.click(); } },
    ];
  }

  const message = target.closest('.msg');
  if (message) {
    const body = message.querySelector('.body');
    const isAssistant = message.classList.contains('assistant');
    return [
      body ? { label: '复制这条内容', act: () => copy(body.innerText.trim()) } : null,
      isAssistant ? { label: '重新生成这一条', act: () => message.querySelector('[data-act="regen"]')?.click() } : null,
      isAssistant ? { label: '朗读这条回答', act: () => message.querySelector('[data-act="speak"]')?.click() } : null,
      { label: '分享这条', act: () => copy(`${location.origin}${location.pathname}`) },
      { label: '选中整条', act: () => { const range = document.createRange(); range.selectNodeContents(message); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); } },
    ].filter(Boolean);
  }

  const chatItem = target.closest('.chat-item');
  if (chatItem) {
    return [
      { label: '打开对话', act: () => chatItem.click() },
      { label: '复制标题', act: () => copy(chatItem.querySelector('.title')?.innerText.trim() || '') },
      { label: '删除对话', act: () => chatItem.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 })) },
    ];
  }

  const mailItem = target.closest('.mail-item');
  if (mailItem) {
    return [
      { label: '打开邮件', act: () => mailItem.click() },
      { label: '复制主题', act: () => copy(mailItem.querySelector('.subject, .mail-subject')?.innerText.trim() || mailItem.innerText.trim().slice(0, 80)) },
      { label: '标为未读', act: () => document.querySelector('#unread')?.click() },
    ];
  }

  const row = target.closest('tbody tr');
  if (row) {
    const cells = [...row.children].map((cell) => cell.innerText.trim());
    return [
      { label: '复制整行', act: () => copy(cells.join('\t')) },
      { label: '复制首列', act: () => copy(cells[0] || '') },
    ];
  }

  const card = target.closest('.card, .stat-card');
  if (card) {
    return [
      { label: '复制卡片文字', act: () => copy(card.innerText.replace(/\s+/g, ' ').trim()) },
      { label: '刷新本页数据', act: () => location.reload() },
      { label: '页面设置', act: () => navigate('/account/settings/page') },
    ];
  }

  return null;
}

let host = null;
let pageIndex = 0;
let anchor = { x: 0, y: 0 };

function copy(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => toast('已复制', 'ok')).catch(() => toast('浏览器不允许复制', 'bad'));
    return;
  }
  toast('浏览器不允许复制', 'bad');
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => null);
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => null);
}

function setTheme(theme) {
  saveAppearance({ theme });
  toast('主题已切换', 'ok');
}

function toggleLanguage() {
  const next = document.documentElement.dataset.language === 'en' ? 'zh' : 'en';
  saveAppearance({ language: next });
  toast(next === 'en' ? 'Language: English' : '语言：中文', 'ok');
}

function bumpFont(delta) {
  const current = Number(getAppearance().fontSize) || 14;
  saveAppearance({ fontSize: Math.min(24, Math.max(11, current + delta)) });
}

function unusedOpenSource() {
  const path = location.pathname.replace(/^\//, '').replace(/\/$/, '');
  const target = path ? `https://github.com/Infinity-Studio-craft/infinity-studio-craft.github.io/tree/main/${path}/index.html` : 'https://github.com/Infinity-Studio-craft/infinity-studio-craft.github.io';
  window.open(target, '_blank', 'noopener');
}

function ensureHost() {
  if (host && host.parentNode) return host;
  host = document.createElement('div');
  host.className = 'site-menu';
  host.setAttribute('role', 'menu');
  host.hidden = true;
  document.body.appendChild(host);
  host.addEventListener('pointerdown', (event) => event.stopPropagation());
  return host;
}

let regionItems = null;

function paint() {
  const node = ensureHost();
  const items = PAGES[pageIndex] || [];
  node.innerHTML = `
    <div class="site-menu-head"><span>Infinity</span><span class="site-menu-page">${pageIndex + 1}/${PAGES.length}</span></div>
    ${items.map((item, index) => `<button type="button" role="menuitem" data-index="${index}">${item.label}</button>`).join('')}
    <div class="site-menu-foot">
      <button type="button" data-page="${(pageIndex + PAGES.length - 1) % PAGES.length}">上一页</button>
      <div class="site-menu-dots">${PAGES.map((_, index) => `<i class="${index === pageIndex ? 'on' : ''}"></i>`).join('')}</div>
      <button type="button" data-page="${(pageIndex + 1) % PAGES.length}">下一页</button>
    </div>`;

  node.querySelectorAll('[data-index]').forEach((button) => {
    button.addEventListener('click', () => {
      const item = items[Number(button.dataset.index)];
      close();
      if (item) item.act();
    });
  });
  node.querySelectorAll('[data-page]').forEach((button) => {
    button.addEventListener('click', () => {
      pageIndex = Number(button.dataset.page);
      paint();
      place(anchor.x, anchor.y);
    });
  });
}

function place(x, y) {
  if (!host) return;
  host.hidden = false;
  const rect = host.getBoundingClientRect();
  const left = Math.min(window.innerWidth - rect.width - 8, Math.max(8, x));
  const top = Math.min(window.innerHeight - rect.height - 8, Math.max(8, y));
  host.style.left = `${left}px`;
  host.style.top = `${top}px`;
}

function close() {
  if (host) host.hidden = true;
}

export function installContextMenu() {
  if (window.__infinitySiteMenu) return;
  window.__infinitySiteMenu = true;

  document.addEventListener('contextmenu', (event) => {
    if (event.shiftKey) return;
    const page = document.body.dataset.page || '';
    const pageMenu = PAGE_MENUS[page] || null;
    if (event.target && event.target.closest('input, textarea, [contenteditable="true"]') && !event.ctrlKey && !event.altKey) return;
    event.preventDefault();
    pageIndex = event.ctrlKey ? 2 : event.altKey ? 1 : 0;
    anchor = { x: event.clientX, y: event.clientY };
    regionItems = event.ctrlKey || event.altKey ? null : regionMenu(event);
    paint();
    place(anchor.x, anchor.y);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!host || host.hidden) return;
    if (host.contains(event.target)) return;
    close();
  }, true);

  document.addEventListener('keydown', (event) => {
    if (!host || host.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === 'ArrowRight') {
      pageIndex = (pageIndex + 1) % PAGES.length;
      paint();
      place(anchor.x, anchor.y);
    }
    if (event.key === 'ArrowLeft') {
      pageIndex = (pageIndex + PAGES.length - 1) % PAGES.length;
      paint();
      place(anchor.x, anchor.y);
    }
  });

  window.addEventListener('resize', close);
  window.addEventListener('blur', close);
  document.addEventListener('scroll', close, true);
}
