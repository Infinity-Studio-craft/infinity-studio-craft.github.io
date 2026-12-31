// 站内右键菜单：默认接管右键，Shift 保留浏览器菜单，Alt/Ctrl 直接翻到第二/第三页。

import { getAppearance, saveAppearance, toast, navigate, modal } from './core.js';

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


/* 右键落在哪，就给哪一份菜单：标题写清对象，动作只留真能用的。 */
function regionMenu(event) {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return null;

  const field = target.closest('input, textarea, [contenteditable="true"]');
  if (field) {
    const isComposer = field.id === 'prompt';
    return {
      title: isComposer ? '输入框' : '编辑框',
      items: [
        isComposer && field.value.trim() ? { label: '发送这条消息', act: () => document.querySelector('#send')?.click() } : null,
        field.value ? { label: '清空内容', act: () => { field.value = ''; field.dispatchEvent(new Event('input', { bubbles: true })); } } : null,
        { label: '粘贴剪贴板', act: async () => { try { const text = await navigator.clipboard.readText(); field.value += text; field.dispatchEvent(new Event('input', { bubbles: true })); } catch { toast('浏览器不允许读取剪贴板', 'bad'); } } },
        { label: '全选', act: () => field.select && field.select() },
      ].filter(Boolean),
    };
  }

  const message = target.closest('.msg');
  if (message) {
    const body = message.querySelector('.body');
    const text = body ? body.innerText.trim() : '';
    const isAssistant = message.classList.contains('assistant');
    return {
      title: isAssistant ? '回答' : '我的消息',
      items: [
        { label: '复制这段内容', act: () => copy(text) },
        { label: '引用到输入框', act: () => { const box = document.querySelector('#prompt'); if (box) { box.value = `${box.value}${box.value ? '\n' : ''}> ${text.slice(0, 200)}\n`; box.focus(); } } },
        isAssistant ? { label: '重新生成这条', act: () => message.querySelector('[data-act="regen"]')?.click() } : null,
        isAssistant ? { label: '朗读这条', act: () => message.querySelector('[data-act="speak"]')?.click() } : null,
        { label: '导出这段为 Markdown', act: () => { const blob = new Blob([text], { type: 'text/markdown' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'infinity-回答.md'; a.click(); } },
      ].filter(Boolean),
    };
  }

  const videoTile = target.closest('.video-tile, .video-stage, .vd-card');
  if (videoTile) {
    const anchorEl = videoTile.tagName === 'A' ? videoTile : videoTile.querySelector('a[href]');
    const link = anchorEl ? anchorEl.href : location.href;
    const bvid = (location.href.match(/BV[0-9A-Za-z]{8,12}/) || [])[0] || '';
    return {
      title: '视频',
      items: [
        { label: '复制视频链接', act: () => copy(link) },
        { label: '在新标签打开', act: () => window.open(link, '_blank', 'noopener') },
        bvid ? { label: '复制 BV 号', act: () => copy(bvid) } : null,
        { label: '复制页面地址', act: () => copy(location.href) },
      ].filter(Boolean),
    };
  }

  const mailRow = target.closest('.mail-row, .mail-item, [data-mail-id]');
  if (mailRow) {
    const subject = (mailRow.querySelector('.subject, .mail-subject') || mailRow).innerText.trim().slice(0, 80);
    return {
      title: `邮件 · ${subject || '未命名'}`,
      items: [
        { label: '标为已读', act: () => { mailRow.classList.remove('unread'); mailRow.dataset.unread = '0'; toast('已标为已读', 'ok'); } },
        { label: '标为未读', act: () => { mailRow.classList.add('unread'); mailRow.dataset.unread = '1'; toast('已标为未读', 'ok'); } },
        { label: '复制主题', act: () => copy(subject) },
        { label: '归档这封', act: () => { mailRow.dispatchEvent(new CustomEvent('infinity:mail-archive', { bubbles: true })); mailRow.remove(); toast('已归档', 'ok'); } },
        { label: '删除这封', act: () => { mailRow.dispatchEvent(new CustomEvent('infinity:mail-delete', { bubbles: true })); mailRow.remove(); toast('已删除', 'ok'); } },
      ],
    };
  }

  const tableRow = target.closest('tbody tr');
  if (tableRow) {
    const cells = [...tableRow.querySelectorAll('td')].map((cell) => cell.innerText.trim());
    return {
      title: `表格行 · ${cells[0] || '记录'}`,
      items: [
        { label: '复制整行', act: () => copy(cells.join('	')) },
        { label: '复制首列', act: () => copy(cells[0] || '') },
        { label: '复制为 CSV 行', act: () => copy(cells.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')) },
      ].filter(Boolean),
    };
  }

  const codeBlock = target.closest('pre');
  if (codeBlock) {
    const code = codeBlock.innerText;
    return {
      title: '代码块',
      items: [
        { label: '复制代码', act: () => copy(code) },
        { label: '复制为单行命令', act: () => copy(code.split(String.fromCharCode(10)).map((line) => line.trim()).filter(Boolean).join(' ')) },
        { label: '下载为文件', act: () => { const blob = new Blob([code], { type: 'text/plain' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'infinity-snippet.txt'; a.click(); } },
      ],
    };
  }

  const anchorLink = target.closest('a[href]');
  if (anchorLink) {
    const href = anchorLink.href;
    return {
      title: `链接 · ${(anchorLink.innerText || href).trim().slice(0, 40)}`,
      items: [
        { label: '复制链接地址', act: () => copy(href) },
        { label: '在新标签打开', act: () => window.open(href, '_blank', 'noopener') },
        { label: '复制为 Markdown', act: () => copy(`[${(link.innerText || href).trim()}](${href})`) },
      ],
    };
  }

  const tileCard = target.closest('article, .tileCard, .tile');
  if (tileCard) {
    const heading = (tileCard.querySelector('h1, h2, h3, h4') || tileCard).innerText.trim().split(String.fromCharCode(10))[0].slice(0, 40);
    return {
      title: `卡片 · ${heading || '内容'}`,
      items: [
        { label: '复制标题', act: () => copy(heading) },
        { label: '复制卡片文字', act: () => copy(tileCard.innerText.trim()) },
        { label: '定位到这张卡片', act: () => { tileCard.scrollIntoView({ behavior: 'smooth', block: 'center' }); tileCard.animate([{ outline: '2px solid var(--accent)' }, { outline: '2px solid transparent' }], { duration: 1200 }); } },
      ],
    };
  }

  const chatItem = target.closest('.chat-item');
  if (chatItem) {
    const id = Number(chatItem.dataset.id);
    const title = chatItem.querySelector('.title')?.innerText.trim() || '对话';
    const pinned = chatItem.dataset.pinned === '1';
    return {
      title: `对话 · ${title.slice(0, 16)}`,
      items: [
        { label: '打开这个对话', act: () => chatItem.click() },
        { label: '重命名', act: async () => {
          modal({
            title: '重命名对话',
            body: '<label class="field"><span>新的对话名称</span><input id="chat-rename-input" maxlength="60" value="' + String(title).replace(/"/g, '&quot;') + '"></label>',
            actions: [
              { label: '保存', kind: 'primary', onClick: async () => {
                const input = document.getElementById('chat-rename-input');
                const next = input ? input.value.trim() : '';
                if (!next) return false;
                chatItem.querySelector('.title').textContent = next.slice(0, 60);
                const store = JSON.parse(localStorage.getItem('infinity.chat.titles') || '{}');
                store[id] = next.slice(0, 60);
                localStorage.setItem('infinity.chat.titles', JSON.stringify(store));
                toast('已重命名', 'ok');
                return true;
              } },
              { label: '取消', kind: 'ghost' },
            ],
          });
        } },
        { label: pinned ? '取消置顶' : '置顶', act: () => { const list = JSON.parse(localStorage.getItem('infinity.chat.pins') || '[]'); const next = pinned ? list.filter((item) => item !== id) : [...list, id]; localStorage.setItem('infinity.chat.pins', JSON.stringify(next)); chatItem.dataset.pinned = pinned ? '0' : '1'; chatItem.style.order = pinned ? '' : '-1'; toast(pinned ? '已取消置顶' : '已置顶', 'ok'); } },
        { label: '复制分享链接', act: () => copy(`${location.origin}/ai/chat?id=${id}`) },
        { label: '导出对话为 Markdown', act: async () => { const result = await fetch(`/api/chat/export?id=${id}`).then((r) => r.text()).catch(() => ''); const blob = new Blob([result || '导出失败'], { type: 'text/markdown' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${title.slice(0, 20)}.md`; a.click(); } },
        { label: '删除这个对话', act: () => chatItem.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 })) },
      ],
    };
  }

  const mailItem = target.closest('.mail-item');
  if (mailItem) {
    const subject = mailItem.querySelector('.subject, .mail-subject')?.innerText.trim() || mailItem.innerText.trim().slice(0, 40);
    return {
      title: `邮件 · ${subject.slice(0, 16)}`,
      items: [
        { label: '打开这封邮件', act: () => mailItem.click() },
        { label: '复制主题', act: () => copy(subject) },
        { label: '加星标', act: () => { mailItem.click(); setTimeout(() => document.querySelector('#star')?.click(), 600); } },
        { label: '标为未读', act: () => { mailItem.click(); setTimeout(() => document.querySelector('#unread')?.click(), 600); } },
        { label: '归档', act: () => { mailItem.click(); setTimeout(() => document.querySelector('#archive')?.click(), 600); } },
        { label: '删除', act: () => { mailItem.click(); setTimeout(() => document.querySelector('#trash')?.click(), 600); } },
      ],
    };
  }

  const row = target.closest('tbody tr');
  if (row) {
    const cells = [...row.children].map((cell) => cell.innerText.trim());
    const code = cells[0] || '';
    const isRedeem = /^INF-/.test(code);
    return {
      title: isRedeem ? '兑换码' : '表格行',
      items: [
        isRedeem ? { label: '复制兑换码', act: () => copy(code) } : { label: '复制整行', act: () => copy(cells.join('\t')) },
        isRedeem ? { label: '停用这个码', act: () => row.querySelector('[data-toggle]')?.click() } : null,
        isRedeem ? { label: '删除这个码', act: () => row.querySelector('[data-delete]')?.click() } : null,
        !isRedeem ? { label: '复制首列', act: () => copy(code) } : null,
      ].filter(Boolean),
    };
  }

  const link = target.closest('a[href]');
  if (link) {
    return {
      title: '链接',
      items: [
        { label: '在新标签打开', act: () => window.open(link.href, '_blank', 'noopener') },
        { label: '复制链接地址', act: () => copy(link.href) },
      ],
    };
  }

  const card = target.closest('.card, .stat-card');
  if (card) {
    return {
      title: '内容块',
      items: [
        { label: '复制这块文字', act: () => copy(card.innerText.replace(/\s+/g, ' ').trim()) },
        { label: '刷新这块数据', act: () => location.reload() },
      ],
    };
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
const escTitle = (value) => String(value).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function paint() {
  const node = ensureHost();
  const items = PAGES[pageIndex] || [];
  node.innerHTML = `
    <div class="site-menu-head"><span>Infinity</span><span class="site-menu-page">${pageIndex + 1}/${PAGES.length}</span></div>
    ${items.map((item, index) => `<button type="button" role="menuitem" data-index="${index}">${item.label}</button>`).join('')}
    <div class="site-menu-foot">
      <button type="button" data-page="prev" ${pageIndex === 0 ? 'disabled' : ''}>上一页</button>
      <div class="site-menu-dots">${PAGES.map((_, index) => `<i class="${index === pageIndex ? 'on' : ''}"></i>`).join('')}</div>
      <button type="button" data-page="next" ${pageIndex === PAGES.length - 1 ? 'disabled' : ''}>下一页</button>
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
      const dir = button.dataset.page;
      if (dir === 'prev') pageIndex = Math.max(0, pageIndex - 1);
      else if (dir === 'next') pageIndex = Math.min(PAGES.length - 1, pageIndex + 1);
      else pageIndex = Number(dir);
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
