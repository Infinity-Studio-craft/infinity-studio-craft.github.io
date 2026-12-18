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
    { label: '本页源码', act: openSource },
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

function openSource() {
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
