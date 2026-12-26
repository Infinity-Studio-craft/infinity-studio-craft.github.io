// 门户核心：状态、请求、路由、布局与通用组件。

import { PAGE_VERSION, PAGE_VERSIONS, versionInfo } from './versions.js';

function ensureFreshVersion() {
  if (typeof window === "undefined") return;
  if (window.__freshChecked) return;
  window.__freshChecked = true;
  fetch('/assets/versions.js?t=' + Date.now(), { cache: 'no-store' })
    .then((response) => (response.ok ? response.text() : ''))
    .then((text) => {
      const match = text.match(/PAGE_VERSION = '([^']+)'/);
      if (!match || match[1] === PAGE_VERSION) return;
      if (sessionStorage.getItem('infinity.fresh') === match[1]) return;
      sessionStorage.setItem('infinity.fresh', match[1]);
      location.reload();
    })
    .catch(() => null);
}

ensureFreshVersion();
import { createGPURenderer } from './gpu.js';
import { applyLanguage } from './i18n.js';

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

/* ------------------------------------------------------------ 页面外观 */

const APPEARANCE_KEY = 'infinity.appearance.v1';
const hadLocalAppearance = (() => {
  try { return Boolean(localStorage.getItem(APPEARANCE_KEY)); } catch { return false; }
})();

export const THEME_PRESETS = [
  ['default', '默认'],
  ['system', '跟随系统'],
  ['white', '白色'],
  ['bright', '亮白色'],
  ['black', '黑色'],
  ['deepblack', '深黑色'],
  ['lightgray', '浅灰色'],
  ['darkgray', '深灰色'],
  ['gold', '金黄色'],
  ['magenta', '洋红色'],
  ['brick', '砖红色'],
  ['kite', '鸢红色'],
  ['lightorange', '浅橙色'],
  ['rose', '玫瑰色'],
  ['red', '红色'],
  ['blue', '蓝色'],
  ['calamus', '菖蒲色'],
  ['lightblue', '浅蓝色'],
  ['seafoam', '海泡石'],
  ['azure', '天青色'],
  ['gray', '灰色'],
  ['green', '绿色'],
  ['storm', '风暴'],
  ['bluegray', '蓝灰色'],
  ['dimgray', '暗灰色'],
  ['camo', '迷彩色'],
];

export const MATERIAL_PRESETS = [
  ['default', '默认'],
  ['acrylic', '亚克力'],
  ['thin', '薄亚克力'],
  ['frosted', '毛玻璃'],
  ['mica', '云母'],
  ['mica-alt', '云母Alt'],
  ['water', '水面'],
  ['smoke', '烟雾'],
];

export const WALLPAPER_PRESETS = [
  ['none', '无', ''],
  ['aurora', '极光', 'linear-gradient(135deg,#667eea 0%,#764ba2 50%,#f093fb 100%)'],
  ['sunset', '日落', 'linear-gradient(135deg,#ff9a9e 0%,#fad0c4 50%,#fbc2eb 100%)'],
  ['ocean', '海洋', 'linear-gradient(135deg,#2193b0 0%,#6dd5ed 100%)'],
  ['mesh', '网格', 'radial-gradient(at 18% 18%, #a7f3d0 0, transparent 48%), radial-gradient(at 82% 4%, #bfdbfe 0, transparent 50%), radial-gradient(at 62% 92%, #fbcfe8 0, transparent 52%)'],
];

export const ACCENT_PRESETS = ['#4f46e5', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6'];

export const DEFAULT_APPEARANCE = {
  sync: false,
  pageVersion: PAGE_VERSION,
  fontSize: 14,
  uiSize: 40,
  contrast: 50,
  theme: 'default',
  accent: '',
  wallpaper: 'none',
  material: 'default',
  ripple: true,
  rippleTrail: false,
  rippleTrailStrength: 45,
  rippleTrailSpeed: 50,
  rippleTrailDepth: 55,
  buttonLift: true,
  pointerDepth: false,
  pointerDepthValue: 40,
  immersive: false,
  ui3d: false,
  ui3dDepth: 55,
  floating: false,
  floatingHeight: 20,
  round: true,
  roundSize: 25,
  motion: true,
  motionScale: 1,
  light: true,
  lightScale: 1,
  renderer: 'webgl2',
  renderMode: 'async',
  language: 'zh',
};

function loadAppearance() {
  try {
    const parsed = JSON.parse(localStorage.getItem(APPEARANCE_KEY) || '{}');
    const merged = { ...DEFAULT_APPEARANCE, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    if (!PAGE_VERSIONS.some((item) => item.id === merged.pageVersion)) merged.pageVersion = PAGE_VERSION;
    if (merged.pageVersionPinned !== true) merged.pageVersion = PAGE_VERSION;
    if (!['webgl2'].includes(merged.renderer)) merged.renderer = 'webgl2';
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

let appearance = loadAppearance();

export function getAppearance() {
  return { ...appearance };
}

export function activeVersion() {
  return appearance.pageVersion || PAGE_VERSION;
}

function colorMix(hex, target, ratio) {
  const parse = (value) => {
    const text = String(value || '').replace('#', '');
    if (text.length !== 6) return [0, 0, 0];
    return [0, 2, 4].map((index) => parseInt(text.slice(index, index + 2), 16));
  };
  const from = parse(hex);
  const to = parse(target);
  const blend = from.map((value, index) => Math.round(value + (to[index] - value) * ratio));
  return `#${blend.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

function applyAccent(accent) {
  const root = document.documentElement;
  if (!accent) {
    for (const name of ['--accent', '--accent-hover', '--accent-soft', '--accent-border']) root.style.removeProperty(name);
    return;
  }
  const dark = ['black', 'deepblack', 'darkgray', 'storm', 'dimgray'].includes(root.dataset.theme);
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-hover', colorMix(accent, dark ? '#ffffff' : '#000000', 0.14));
  root.style.setProperty('--accent-soft', colorMix(accent, dark ? '#101014' : '#ffffff', 0.86));
  root.style.setProperty('--accent-border', colorMix(accent, dark ? '#101014' : '#ffffff', 0.6));
}

function resolvedTheme(theme) {
  if (theme !== 'system') return theme;
  try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'black' : 'default'; } catch { return 'default'; }
}

function applyWallpaper() {
  const value = appearance.wallpaper || 'none';
  const preset = WALLPAPER_PRESETS.find(([id]) => id === value);
  const custom = value.startsWith('data:image/');
  const release = /^release:\d+$/.test(value);
  const image = preset ? preset[2] : custom ? `url("${value}")` : release ? `url("/api/uploads/asset?id=${value.split(':')[1]}")` : 'none';
  document.documentElement.style.setProperty('--wallpaper-image', image);
  document.documentElement.dataset.wallpaper = preset ? value : custom ? 'custom' : release ? 'release' : 'none';
  const layer = document.getElementById('wallpaper');
  if (layer) layer.style.opacity = image === 'none' ? '0' : custom ? '0.62' : '0.55';
}

let appearanceBound = false;
let rippleBound = false;
let gpuRenderer = null;
let rippleCount = 0;
let trailAt = 0;
let trailX = 0;
let trailY = 0;

function rippleLayerNode() {
  if (!document.body) return null;
  let layer = document.getElementById('ripple-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.id = 'ripple-layer';
    layer.className = 'ripple-layer';
    layer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(layer);
  }
  return layer;
}

function spawnWave(x, y, diameter, kind, speed = 50, delay = 0) {
  const layer = rippleLayerNode();
  if (!layer || rippleCount > 150) return;
  rippleCount += 1;
  const node = document.createElement('span');
  node.className = `fx-wave ${kind === 'click' ? 'ring' : kind}`;
  node.style.left = `${x - diameter / 2}px`;
  node.style.top = `${y - diameter / 2}px`;
  node.style.width = `${diameter}px`;
  node.style.height = `${diameter}px`;
  layer.appendChild(node);
  const duration = kind === 'trail' ? 900 - Number(speed || 50) / 100 * 480 : kind === 'ring' ? 760 : 560;
  const from = kind === 'ring' ? 0.04 : 0.12;
  const to = kind === 'trail' ? 1.4 : kind === 'ring' ? 1.32 : 1;
  const startOpacity = kind === 'ring' ? 0.5 : kind === 'shock' ? 0.5 : 0.62;
  const animation = node.animate(
    [
      { transform: `scale(${from})`, opacity: 0 },
      { transform: `scale(${from})`, opacity: startOpacity, offset: 0.08 },
      { transform: `scale(${to})`, opacity: 0 },
    ],
    { duration, delay, easing: 'cubic-bezier(0.15, 0.65, 0.2, 1)', fill: 'backwards' },
  );
  const cleanup = () => {
    if (!node.isConnected) return;
    node.remove();
    rippleCount = Math.max(0, rippleCount - 1);
  };
  animation.addEventListener('finish', cleanup);
  setTimeout(cleanup, duration + 160);
}

function pointerTrail(event) {
  if (!appearance.rippleTrail || gpuRenderer?.waveSimulation) return;
  if (event.pointerType && event.pointerType !== 'mouse') return;
  const now = performance.now();
  const moved = Math.hypot(event.clientX - trailX, event.clientY - trailY);
  const interval = 38 - Number(appearance.rippleTrailSpeed || 50) / 100 * 24;
  if (now - trailAt < interval && moved < 18) return;
  trailAt = now;
  trailX = event.clientX;
  trailY = event.clientY;
  spawnWave(event.clientX, event.clientY, 40 + Number(appearance.rippleTrailDepth || 55) * 1.8, 'trail', appearance.rippleTrailSpeed);
}

let pointerIdleTimer = 0;

function markPointerActive() {
  const root = document.documentElement;
  if (!root.classList.contains('pointer-active')) root.classList.add('pointer-active');
  clearTimeout(pointerIdleTimer);
  pointerIdleTimer = setTimeout(() => root.classList.remove('pointer-active'), 620);
}

function onPointerMove(event) {
  const root = document.documentElement;
  markPointerActive();
  if (appearance.pointerDepth) {
    root.style.setProperty('--mx', `${event.clientX}px`);
    root.style.setProperty('--my', `${event.clientY}px`);
  }
  if (appearance.ui3d) {
    const intensity = (Number(appearance.ui3dDepth) || 30) / 100 * 10;
    root.style.setProperty('--tilt-x', `${(event.clientY / window.innerHeight - 0.5) * intensity}deg`);
    root.style.setProperty('--tilt-y', `${(event.clientX / window.innerWidth - 0.5) * intensity}deg`);
  }
  if (gpuRenderer) gpuRenderer.pointer(event.clientX, event.clientY);
  pointerTrail(event);
}

function onRipple(event) {
  if (!appearance.ripple) return;
  if (typeof event.button === 'number' && event.button !== 0) return;
  const target = event.target instanceof Element ? event.target : null;
  const rect = target ? target.getBoundingClientRect() : null;
  const size = rect ? Math.min(560, Math.max(160, Math.max(rect.width, rect.height) * 1.4)) : 240;
  [1, 0.68, 0.44].forEach((factor, index) => {
    spawnWave(event.clientX, event.clientY, size * factor, 'ring', appearance.rippleTrailSpeed, index * 120);
  });
  if (gpuRenderer?.burst) gpuRenderer.burst(event.clientX, event.clientY, Math.max(8, size / 22), 18);
}

function ensureLayers() {
  if (document.body && !gpuRenderer && !document.getElementById('gpu-surface')) {
    gpuRenderer = createGPURenderer();
    if (gpuRenderer) {
      const style = getComputedStyle(document.documentElement);
      gpuRenderer.update({
        accent: style.getPropertyValue('--accent').trim(),
        dark: ['black', 'deepblack', 'darkgray', 'storm', 'dimgray'].includes(document.documentElement.dataset.theme),
        motion: appearance.motion && versionInfo(activeVersion()).era !== 1,
        rippleTrail: appearance.rippleTrail,
        rippleTrailStrength: appearance.rippleTrailStrength,
        rippleTrailSpeed: appearance.rippleTrailSpeed,
        rippleTrailDepth: appearance.rippleTrailDepth,
        pointerDepth: appearance.pointerDepth,
        pointerDepthValue: appearance.pointerDepthValue,
        light: appearance.light,
        lightScale: appearance.lightScale,
      });
    }
  }
  if (document.body && !document.getElementById('wallpaper')) {
    const layer = document.createElement('div');
    layer.id = 'wallpaper';
    layer.className = 'wallpaper';
    document.body.prepend(layer);
  }
  if (document.body && !document.getElementById('pointer-glow')) {
    const glow = document.createElement('div');
    glow.id = 'pointer-glow';
    glow.className = 'pointer-glow';
    document.body.appendChild(glow);
  }
  if (!appearanceBound) {
    appearanceBound = true;
    window.addEventListener('pointermove', onPointerMove, { passive: true });
  }
  if (!rippleBound) {
    rippleBound = true;
    document.addEventListener('pointerdown', onRipple, true);
  }
  syncImmersiveExit();
}

function syncImmersiveExit() {
  const existing = document.getElementById('immersive-exit');
  if (appearance.immersive && !existing) {
    const button = document.createElement('button');
    button.id = 'immersive-exit';
    button.className = 'immersive-exit';
    button.type = 'button';
    button.textContent = '退出沉浸';
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      saveAppearance({ immersive: false });
      toast('已退出沉浸模式', 'ok');
    });
    document.body.appendChild(button);
  } else if (!appearance.immersive && existing) {
    existing.remove();
  }
}

export function toggleImmersive(next) {
  const value = typeof next === 'boolean' ? next : !appearance.immersive;
  saveAppearance({ immersive: value });
  return value;
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  if (!appearance.immersive) return;
  saveAppearance({ immersive: false });
  toast('已退出沉浸模式', 'ok');
});

export function applyAppearance() {
  const root = document.documentElement;
  syncImmersiveExit();
  root.dataset.theme = resolvedTheme(appearance.theme);
  root.dataset.appearance = appearance.theme;
  root.dataset.material = appearance.material || 'default';
  root.dataset.renderer = 'webgl2';
  root.dataset.renderMode = appearance.renderMode || 'async';
  root.dataset.ripple = appearance.ripple ? 'on' : 'off';
  root.dataset.rippleTrail = appearance.rippleTrail ? 'on' : 'off';
  root.dataset.buttonLift = appearance.buttonLift ? 'on' : 'off';
  root.dataset.pointerDepth = appearance.pointerDepth ? 'on' : 'off';
  root.dataset.ui3d = appearance.ui3d ? 'on' : 'off';
  root.dataset.floating = appearance.floating ? 'on' : 'off';
  root.dataset.immersive = appearance.immersive ? 'on' : 'off';
  const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || min));
  root.style.setProperty('--fs-scale', String(clamp(appearance.fontSize, 1, 64) / 14));
  root.style.setProperty('--ui-zoom', String(0.8 + clamp(appearance.uiSize, 1, 64) / 200));
  root.style.setProperty('--contrast-filter', String(0.85 + clamp(appearance.contrast, 0, 100) / 100 * 0.3));
  const era = versionInfo(activeVersion()).era || 3;
  const eraRadius = era === 1 ? 0 : era === 2 ? 0.6 : 1;
  const radius = appearance.round ? clamp(appearance.roundSize, 1, 99) / 25 * 10 * eraRadius : 0;
  root.style.setProperty('--radius', `${radius.toFixed(2)}px`);
  root.style.setProperty('--radius-sm', `${Math.max(0, radius * 0.6).toFixed(2)}px`);
  root.dataset.round = appearance.round ? 'on' : 'off';
  root.dataset.motion = appearance.motion ? 'on' : 'off';
  root.style.setProperty('--motion-scale', String(clamp(appearance.motionScale, 1, 10)));
  root.style.setProperty('--motion-duration-factor', String(1 / Math.sqrt(clamp(appearance.motionScale, 1, 10))));
  root.dataset.light = appearance.light ? 'on' : 'off';
  const lightScale = clamp(appearance.lightScale, 1, 10);
  root.style.setProperty('--light-scale', String(lightScale));
  root.style.setProperty('--glow-size', `${Math.round(120 * lightScale)}px`);
  root.style.setProperty('--pointer-depth', String(Number(appearance.pointerDepthValue) || 0));
  const depth = Number(appearance.pointerDepthValue) || 0;
  const glowOpacity = appearance.light
    ? (appearance.pointerDepth ? 0.16 + depth / 100 * 0.24 : 0.16)
    : (appearance.pointerDepth ? depth / 100 * 0.34 : 0);
  root.style.setProperty('--pointer-opacity', String(glowOpacity));
  root.style.setProperty('--ui3d-depth', String(Number(appearance.ui3dDepth) || 0));
  root.style.setProperty('--float-height', String(Number(appearance.floatingHeight) || 0));
  applyAccent(appearance.accent);
  ensureLayers();
  if (gpuRenderer) {
    const style = getComputedStyle(root);
    gpuRenderer.update({
      accent: style.getPropertyValue('--accent').trim() || '#4f46e5',
      dark: ['black', 'deepblack', 'darkgray', 'storm', 'dimgray'].includes(root.dataset.theme),
      motion: appearance.motion && versionInfo(activeVersion()).era !== 1,
      rippleTrail: appearance.rippleTrail,
      rippleTrailStrength: appearance.rippleTrailStrength,
      rippleTrailSpeed: appearance.rippleTrailSpeed,
      rippleTrailDepth: appearance.rippleTrailDepth,
      pointerDepth: appearance.pointerDepth,
      pointerDepthValue: appearance.pointerDepthValue,
      light: appearance.light,
      lightScale: appearance.lightScale,
    });
  }
  applyWallpaper();
  root.dataset.pageVersion = activeVersion();
  root.dataset.pageEra = String(versionInfo(activeVersion()).era || 3);
  root.dataset.pageDeprecated = versionInfo(activeVersion()).deprecated ? 'on' : 'off';
  const badge = document.getElementById('site-version');
  if (badge) badge.textContent = `v${activeVersion()}`;
  const footer = document.getElementById('site-footer');
  if (footer && footer.dataset.painted === '1') {
    footer.dataset.painted = '0';
    paintFooter();
  }
}

function syncAppearanceCloud() {
  const cloud = { ...appearance };
  delete cloud.pageVersion;
  delete cloud.pageVersionPinned;
  (async () => {
    try {
      const result = await api('/api/settings', { method: 'POST', body: { appearance: cloud } });
      if (!result.ok) throw new Error('settings_sync_failed');
      if (result.data && result.data.appearance) {
        const localVersion = appearance.pageVersion;
        const pinned = appearance.pageVersionPinned === true;
        appearance = { ...appearance, ...result.data.appearance, pageVersion: localVersion, pageVersionPinned: pinned };
        try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch { /* 忽略 */ }
        applyAppearance();
      }
    } catch {
      api('/api/account', { method: 'PATCH', body: { settings: { appearance: cloud } } }).catch(() => null);
    }
  })();
}

let lastLocalSaveAt = 0;
let settingsCache = { key: '', at: 0, appearance: null };

// 设置页的即时预览：只改内存里的外观，不写存储，取消或离开后回到已保存的值。
// 取消预览：丢掉内存里的草稿，回到已保存的外观。
export function reloadAppearance() {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY);
    appearance = raw ? { ...DEFAULT_APPEARANCE, ...JSON.parse(raw) } : { ...DEFAULT_APPEARANCE };
  } catch {
    appearance = { ...DEFAULT_APPEARANCE };
  }
  applyAppearance();
  return { ...appearance };
}

export function previewAppearance(patch) {
  appearance = { ...appearance, ...patch };
  applyAppearance();
  return { ...appearance };
}

export function saveAppearance(patch) {
  appearance = { ...appearance, ...patch };
  lastLocalSaveAt = Date.now();
  settingsCache.at = 0;
  if (Object.prototype.hasOwnProperty.call(patch, 'pageVersion')) appearance.pageVersionPinned = true;
  try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch { /* 忽略 */ }
  applyAppearance();
  if (state.session && state.session.authenticated) syncAppearanceCloud();
  return { ...appearance };
}

export function resetAppearance() {
  appearance = { ...DEFAULT_APPEARANCE, pageVersion: appearance.pageVersion || PAGE_VERSION };
  settingsCache.at = 0;
  try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch { /* 忽略 */ }
  applyAppearance();
  if (state.session && state.session.authenticated) syncAppearanceCloud();
  return { ...appearance };
}

export async function applyUserSettings(session) {
  const user = session && session.authenticated ? session.user : null;
  if (user && user.settings) {
    let cloud = user.settings.appearance;
    const cacheKey = `${user.namespace || ''}:${user.username || ''}`;
    const cached = settingsCache.key === cacheKey && Date.now() - settingsCache.at < 60000;
    if (cached) {
      if (settingsCache.appearance) cloud = settingsCache.appearance;
    } else {
      try {
        const remote = await api('/api/settings');
        if (remote.ok && remote.data) {
          settingsCache = { key: cacheKey, at: Date.now(), appearance: remote.data.appearance || null };
          if (remote.data.appearance) cloud = remote.data.appearance;
        }
      } catch { /* 静态部署使用账号设置回退 */ }
    }
    const recentlySaved = Date.now() - lastLocalSaveAt < 6000;
    if (cloud && typeof cloud === 'object' && cloud.sync && !recentlySaved) {
      const localVersion = appearance.pageVersion;
      // 云端只补它确实带了的键：没有主题时不能把本地明暗重置成默认。
      const patch = Object.fromEntries(Object.entries(cloud).filter(([, value]) => value !== undefined && value !== null));
      appearance = { ...DEFAULT_APPEARANCE, ...appearance, ...patch, renderer: 'webgl2', pageVersion: localVersion || PAGE_VERSION, pageVersionPinned: appearance.pageVersionPinned === true };
      try { localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance)); } catch { /* 忽略 */ }
    } else if (!hadLocalAppearance && !cloud) {
      if (user.settings.theme === 'dark') appearance.theme = 'black';
      if (user.settings.theme === 'light') appearance.theme = 'default';
    }
    if (user.settings.motion === 'on' || user.settings.motion === 'off') {
      document.documentElement.dataset.motion = user.settings.motion;
      try { localStorage.setItem('infinity.local.motion', user.settings.motion); } catch { /* 忽略 */ }
    }
  }
  applyAppearance();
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
  // 不用弹窗：把表单插到当前页面内容区顶部，就地填写、就地提交。
  const mount = document.querySelector('main .stack, main, #app-main, .app-main') || document.querySelector('main') || document.body;
  const existing = document.getElementById('inline-panel');
  if (existing) existing.remove();
  const panel = el(`<div class="card stack inline-panel" id="inline-panel">
    <div class="row"><strong>${esc(title)}</strong><span class="spacer"></span>${dismissible ? '<button class="btn sm ghost" data-close>关闭</button>' : ''}</div>
    <div class="modal-body">${body}</div>
    <div class="row wrap" style="justify-content:flex-end"></div>
  </div>`);
  const footer = panel.querySelector('.row.wrap');
  const close = () => { panel.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (event) => { if (event.key === 'Escape' && dismissible) close(); };
  document.addEventListener('keydown', onKey);
  actions.forEach((action) => {
    const button = el(`<button class="btn ${action.kind || ''}">${esc(action.label)}</button>`);
    button.addEventListener('click', async () => {
      if (action.onClick) {
        const keep = await action.onClick({ close, mask: panel });
        if (keep === false) return;
      }
      close();
    });
    footer.appendChild(button);
  });
  const closeButton = panel.querySelector('[data-close]');
  if (closeButton) closeButton.addEventListener('click', close);
  panel.scrollIntoView({ block: 'nearest' });
  mount.prepend(panel);
  return { close, mask: panel };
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
  if (getAppearance().renderMode === 'sync') {
    host.innerHTML = `<section class="chunk">${skeletonBlock(6)}</section>`;
    (async () => {
      const parts = [];
      const hooks = [];
      for (const chunk of chunks) {
        try {
          const html = chunk.load ? await chunk.load(document.createElement('section')) : chunk.html;
          parts.push(`<section class="chunk"${chunk.span ? ' style="grid-column:1 / -1"' : ''}>${typeof html === 'string' ? html : chunk.placeholder || ''}</section>`);
          hooks.push(chunk.after || null);
        } catch {
          parts.push(`<section class="chunk"><div class="chunk-error">${esc(chunk.error || '这一块加载失败')}</div></section>`);
          hooks.push(null);
        }
      }
      if (!host.isConnected) return;
      host.innerHTML = parts.join('');
      hooks.forEach((hook, index) => {
        if (hook && host.children[index]) hook(host.children[index]);
      });
    })();
    return;
  }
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

const BASE_PATH = typeof window !== 'undefined' && window.__BASE_PATH__ ? String(window.__BASE_PATH__).replace(/\/+$/, '') : '';

export function withBase(path) {
  if (!BASE_PATH) return path;
  return path.startsWith(BASE_PATH) ? path : `${BASE_PATH}${path.startsWith('/') ? '' : '/'}${path}`;
}

const clearGhosts = () => {
  document.querySelectorAll('.site-menu, .modal-mask, .msg-panel, .menu-pop, .toast-host:empty').forEach((node) => {
    if (node.classList.contains('site-menu') && node.hidden === false) node.hidden = true;
    if (node.classList.contains('modal-mask') || node.classList.contains('msg-panel')) node.remove();
  });
  document.body.style.overflow = '';
};

export function navigate(path, { replace = false } = {}) {
  const target = withBase(path);
  clearGhosts();
  if (replace) history.replaceState({}, '', target);
  else history.pushState({}, '', target);
  render();
}

if (typeof document !== 'undefined' && BASE_PATH) {
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
    const href = anchor.getAttribute('href') || '';
    if (!href.startsWith('/') || href.startsWith('//')) return;
    event.preventDefault();
    navigate(href);
  });
}

export function currentPath() {
  return location.pathname + location.search;
}

let renderToken = 0;
let lastRenderedPath = '';

export async function render() {
  const token = ++renderToken;
  const url = new URL(location.href);
  let raw = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : '/';
  if (BASE_PATH && raw.startsWith(BASE_PATH)) raw = raw.slice(BASE_PATH.length) || '/';
  const path = raw;
  const app = document.getElementById('app');
  document.documentElement.dataset.i18nApplied = '';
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
    await applyUserSettings(current.data);
  } catch {
    state.session = { authenticated: false };
  }
  if (token !== renderToken) return;

  if (!state.session || !state.session.authenticated) {
    applyAppearance();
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

  document.documentElement.dataset.pagefx = appearance.motion === false ? 'none' : '3d';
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
    document.documentElement.dataset.rendered = 'on';
    applyLanguage(appearance.language);
    const routeChanged = lastRenderedPath !== path;
    lastRenderedPath = path;
    if (routeChanged && document.documentElement.dataset.pagefx !== 'none' && gpuRenderer) {
      if (gpuRenderer.flash) gpuRenderer.flash(0.85);
    }
    paintMailBadge();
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

function paintMailBadge() {
  if (!state.session || !state.session.authenticated) return;
  api('/api/mail').then((response) => {
    if (!response.ok || !response.data || !response.data.counts) return;
    const unread = Number(response.data.counts.unread) || 0;
    const link = document.querySelector('.nav-links a[href="/mail"]');
    if (!link) return;
    let badge = link.querySelector('.nav-badge');
    if (!unread) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'nav-badge';
      link.appendChild(badge);
    }
    badge.textContent = unread > 99 ? '99+' : String(unread);
  }).catch(() => null);
}

function paintHeader(path) {
  const header = document.getElementById('site-header');
  if (!header) return;
  const user = state.session && state.session.authenticated ? state.session.user : null;
  if (user && user.role === 'developer') document.documentElement.dataset.dev = 'on';
  else delete document.documentElement.dataset.dev;
  const version = activeVersion();
  const links = [
    ['/mail', 'Mail', '/mail'],
    ['/studio', 'Studio', '/studio'],
    ['/infinityos', 'InfinityOS', '/infinityos'],
    ['/ai', 'InfinityAI', '/ai'],
    ['/arc', 'Arc Cloud', '/arc'],
    ['/infinityvideo', 'Video', '/infinityvideo'],
  ];
  const active = (base) => (path === base || path.startsWith(`${base}/`) ? 'active' : '');
  const isDark = ['black', 'deepblack', 'darkgray', 'storm', 'dimgray'].includes(document.documentElement.dataset.theme);
  header.innerHTML = `<div class="nav">
    <a class="brand" href="/"><span class="brand-mark">∞</span><span>Infinity<span class="faint">.Inc</span></span></a>
    <nav class="nav-links">
      ${links.map(([href, label, base]) => `<a href="${href}" class="${active(base)}">${label}</a>`).join('')}
    </nav>
    <div class="nav-right">
      <button class="icon-btn" id="theme-toggle" title="切换主题" aria-label="切换主题">${isDark ? '☀' : '☾'}</button>
      <button class="icon-btn msg-btn" id="msg-btn" title="消息" aria-label="消息">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M8 2a4 4 0 0 0-4 4v2.6L2.8 10.8a.55.55 0 0 0 .46.87h9.48a.55.55 0 0 0 .46-.87L12 8.6V6a4 4 0 0 0-4-4Z"/>
          <path d="M6.4 13.2a1.6 1.6 0 0 0 3.2 0"/>
        </svg>
        <span class="msg-count" hidden>0</span>
      </button>
      ${user && user.role === 'developer' ? '<a class="dev-chip" href="/ai/platform/console" title="开发者控制台">DEV</a>' : ''}
      ${user
        ? `<button class="row user-chip" id="account-chip" type="button" style="gap:8px"><span class="avatar">${esc(initials(user.display_name || user.username))}</span><span class="small muted">${esc(user.username)}</span></button>`
        : `<a class="btn sm" href="${loginPathOf(state.product)}">登录</a><a class="btn sm primary" href="${signupPathOf(state.product)}">注册</a>`}
      <div class="account-pop" id="account-pop" hidden></div>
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
      const dark = ['black', 'deepblack', 'darkgray', 'storm', 'dimgray'].includes(document.documentElement.dataset.theme);
      saveAppearance({ theme: dark ? 'default' : 'black' });
      paintHeader(path);
    });
  }
  const accountChip = document.getElementById('account-chip');
  const accountPop = document.getElementById('account-pop');
  if (accountChip && accountPop) {
    const listOf = () => {
      try {
        const raw = JSON.parse(localStorage.getItem('infinity.accounts') || '[]');
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    };
    const paintPop = () => {
      const names = listOf();
      const current = user ? user.username : '';
      accountPop.innerHTML = '<div class="account-pop-head">账号</div>'
        + (names.length ? names.map((name) => '<div class="account-pop-row"><span class="avatar small">' + esc(String(name).slice(0, 1).toUpperCase()) + '</span><span class="small">' + esc(name) + '</span>'
          + (name === current ? '<span class="badge accent">当前</span>' : '<button type="button" class="btn sm" data-account-switch="' + esc(name) + '">切换</button>') + '</div>').join('')
          : '<div class="small faint" style="padding:8px 12px">还没有其他账户</div>')
        + '<div class="account-pop-foot"><a href="' + loginPathOf(state.product) + '">添加账户</a><a href="/account/suspend">停用账户</a><a href="/signout">退出登录</a></div>';
      accountPop.querySelectorAll('[data-account-switch]').forEach((button) => {
        button.addEventListener('click', async () => {
          const target = button.dataset.accountSwitch;
          const response = await api('/api/account/switch', { method: 'POST', body: { username: target } }).catch(() => null);
          if (!response || !response.ok) { toast((response && response.data && response.data.message) || '切换失败', 'bad'); return; }
          location.reload();
        });
      });
    };
    accountChip.addEventListener('click', (event) => {
      event.stopPropagation();
      paintPop();
      accountPop.hidden = !accountPop.hidden;
    });
    document.addEventListener('click', (event) => {
      if (!accountPop.hidden && !accountPop.contains(event.target) && event.target !== accountChip) accountPop.hidden = true;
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
  const version = activeVersion();
  footer.innerHTML = `<div class="footer-inner">
    <div>
      <div class="brand" style="margin-bottom:10px"><span class="brand-mark">∞</span><span>Infinity<span class="faint">.Inc</span></span></div>
      <div class="small">账号、邮件、Studio、InfinityOS、InfinityAI、Arc Cloud 与 InfinityVideo。</div>
      <div class="small faint" style="margin-top:8px">页面版本 <span class="badge" id="site-version">v${esc(version)}</span></div>
    </div>
    <div class="footer-cols">
      <div><h4>产品</h4>
        <a href="/mail">Infinity Mail</a>
        <a href="/studio">Infinity Studio</a>
        <a href="/infinityos">InfinityOS</a>
        <a href="/ai">InfinityAI</a>
        <a href="/arc">Arc Cloud</a>
        <a href="/infinityvideo">InfinityVideo</a>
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
    const motion = localStorage.getItem('infinity.local.motion');
    document.documentElement.dataset.motion = motion === 'off' ? 'off' : 'on';
    if (!hadLocalAppearance) {
      const legacy = localStorage.getItem('infinity.theme');
      if (legacy === 'dark') appearance.theme = 'black';
      if (legacy === 'light') appearance.theme = 'default';
    }
  } catch { /* 忽略 */ }
  applyAppearance();
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (appearance.theme === 'system') applyAppearance();
    });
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

export function fromUrl(origin = location.pathname + location.search) {
  const url = new URL(origin, location.origin);
  if (!url.searchParams.has('fromurl')) url.searchParams.set('fromurl', location.pathname + location.search);
  return url.pathname + url.search + url.hash;
}

export function backTarget(fallback = '/') {
  const value = new URL(location.href).searchParams.get('fromurl');
  if (!value || !value.startsWith('/')) return fallback;
  return value;
}

document.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[href]');
  if (!anchor) return;
  const href = anchor.getAttribute('href');
  if (!href || href.startsWith('http') || href.startsWith('#') || href.startsWith('mailto:') || anchor.target === '_blank') return;
  if (/\.html?($|[?#])/.test(href)) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const target = anchor.hasAttribute('data-no-fromurl') ? href : fromUrl(href);
  if (target !== currentPath()) navigate(target);
});
