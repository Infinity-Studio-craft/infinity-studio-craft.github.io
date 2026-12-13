// 命令面板：Ctrl/Cmd + K 直接跳页面或执行动作。

import { navigate, saveAppearance, getAppearance } from './core.js';

const ITEMS = [
  { label: '首页', hint: 'Home', run: () => navigate('/') },
  { label: 'Infinity Mail', hint: '邮件', run: () => navigate('/mail') },
  { label: 'Infinity Studio', hint: '工作台', run: () => navigate('/studio/app') },
  { label: 'InfinityAI', hint: '对话', run: () => navigate('/ai') },
  { label: 'InfinityAI 对话', hint: 'chat', run: () => navigate('/ai/chat') },
  { label: 'InfinityAI 控制台', hint: 'console', run: () => navigate('/ai/platform/console') },
  { label: 'OAuth 应用', hint: 'oauth', run: () => navigate('/ai/platform/console/oauth') },
  { label: 'Arc Cloud', hint: 'cloud', run: () => navigate('/arc') },
  { label: 'Arc Cloud 控制台', hint: 'console', run: () => navigate('/arc/console') },
  { label: '我的账号', hint: 'account', run: () => navigate('/account') },
  { label: '个人信息', hint: 'profile', run: () => navigate('/account/mydata') },
  { label: '账号与安全', hint: 'security', run: () => navigate('/account/settings') },
  { label: '页面设置', hint: 'appearance', run: () => navigate('/account/settings/page') },
  { label: '个人空间', hint: 'workspace', run: () => navigate('/account/myspace') },
  { label: '项目列表', hint: 'projects', run: () => navigate('/account/myspace/project') },
  { label: '发信设置', hint: 'mail settings', run: () => navigate('/mail/settings') },
  { label: '接口文档', hint: 'api docs', run: () => navigate('/ai/platform/docs') },
  { label: '切换明暗', hint: 'theme', run: () => {
    const current = document.documentElement.dataset.theme;
    const dark = ['black', 'deepblack', 'darkgray', 'storm', 'dimgray', 'midnight', 'dark'].includes(current);
    saveAppearance({ theme: dark ? 'default' : 'black' });
  } },
  { label: '切换语言', hint: 'language', run: () => saveAppearance({ language: getAppearance().language === 'en' ? 'zh' : 'en' }) },
  { label: '刷新页面', hint: 'reload', run: () => location.reload() },
];

let host = null;
let input = null;
let list = null;
let active = 0;
let filtered = ITEMS.slice();

function paint() {
  list.innerHTML = filtered.length
    ? filtered.map((item, index) => `<button type="button" class="${index === active ? 'on' : ''}" data-index="${index}"><span>${item.label}</span><span class="cmd-hint">${item.hint}</span></button>`).join('')
    : '<div class="cmd-empty">没有匹配项</div>';
  list.querySelectorAll('[data-index]').forEach((button) => {
    button.addEventListener('pointerenter', () => { active = Number(button.dataset.index); paint(); });
    button.addEventListener('click', () => execute(Number(button.dataset.index)));
  });
}

function filter(keyword) {
  const value = keyword.trim().toLowerCase();
  filtered = !value ? ITEMS.slice() : ITEMS.filter((item) => item.label.toLowerCase().includes(value) || item.hint.toLowerCase().includes(value));
  active = 0;
  paint();
}

function execute(index) {
  const item = filtered[index];
  close();
  if (item) item.run();
}

function close() {
  if (host) host.hidden = true;
}

function open() {
  if (!host) {
    host = document.createElement('div');
    host.className = 'cmd-mask';
    host.hidden = true;
    host.innerHTML = '<div class="cmd-panel" role="dialog" aria-modal="true"><input class="cmd-input" placeholder="跳转页面或执行操作…"><div class="cmd-list"></div><div class="cmd-foot"><span>↑↓ 选择</span><span>Enter 执行</span><span>Esc 关闭</span></div></div>';
    document.body.appendChild(host);
    input = host.querySelector('.cmd-input');
    list = host.querySelector('.cmd-list');
    input.addEventListener('input', () => filter(input.value));
    host.addEventListener('pointerdown', (event) => {
      if (event.target === host) close();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        active = Math.min(filtered.length - 1, active + 1);
        paint();
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        active = Math.max(0, active - 1);
        paint();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        execute(active);
      }
    });
  }
  host.hidden = false;
  input.value = '';
  filter('');
  input.focus();
}

export function installCommandPalette() {
  if (window.__infinityCommandPalette) return;
  window.__infinityCommandPalette = true;
  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === 'k') {
      event.preventDefault();
      if (host && !host.hidden) close();
      else open();
      return;
    }
    if (event.key === 'Escape' && host && !host.hidden) close();
  });
}
