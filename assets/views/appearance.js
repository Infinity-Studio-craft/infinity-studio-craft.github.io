// 页面外观设置：主题、材质、壁纸、交互与渲染选项。

import {
  esc,
  toast,
  requireUser,
  sectionHead,
  navigate,
  api,
  getAppearance,
  saveAppearance,
  previewAppearance,
  reloadAppearance,
  THEME_PRESETS,
  MATERIAL_PRESETS,
  WALLPAPER_PRESETS,
  ACCENT_PRESETS,
  DEFAULT_APPEARANCE,
} from '../core.js';
import { accountLayout } from './account.js';
import { PAGE_VERSIONS } from '../versions.js';

function toggleRow(id, label, checked) {
  return `<label class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><span class="track"></span><span>${esc(label)}</span></label>`;
}

function rangeRow(id, label, value, disabled, min = 0, max = 100) {
  return `<div class="range-row">
    <span class="small muted">${esc(label)}</span>
    <input type="range" id="${id}" min="${min}" max="${max}" value="${Number(value) || 0}" ${disabled ? 'disabled' : ''}>
    <span class="mono small" id="${id}-value">${Number(value) || 0}</span>
  </div>`;
}

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      let scale = Math.min(1, 1920 / Math.max(image.width, image.height));
      let quality = 0.86;
      let data = '';
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        data = canvas.toDataURL('image/jpeg', quality);
        if (data.length <= 1_300_000) break;
        scale *= 0.85;
        quality = Math.max(0.5, quality - 0.08);
      }
      URL.revokeObjectURL(url);
      resolve(data);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image_decode'));
    };
    image.src = url;
  });
}

let pendingAppearance = null;

export function pageSettings(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const appearance = pendingAppearance || getAppearance();

  root.innerHTML = accountLayout('page', `
    ${sectionHead('页面', '')}
    <div class="card stack">
      <div class="row"><h3 style="margin:0">页面版本</h3><span class="spacer"></span><span class="badge accent">v${esc(appearance.pageVersion)}</span></div>
      <div class="row wrap">
        <select id="set-page-version" style="max-width:220px">
          ${PAGE_VERSIONS.slice().reverse().map((item) => `<option value="${item.id}" ${appearance.pageVersion === item.id ? 'selected' : ''}>v${esc(item.id)}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="card stack">
      <div class="row"><h3 style="margin:0">页面同步</h3><span class="spacer"></span>${toggleRow('set-sync', '页面同步', appearance.sync)}</div>
    </div>

    <div class="card stack">
      <h3>显示</h3>
      ${rangeRow('set-font-size', '字号', appearance.fontSize, false, 1, 64)}
      ${rangeRow('set-ui-size', 'UI大小', appearance.uiSize, false, 1, 64)}
      ${rangeRow('set-contrast', '对比度', appearance.contrast, false, 0, 100)}
    </div>

    <div class="card stack">
      <h3>主题</h3>
      <div class="row"><span class="small muted" style="width:88px">主题配色</span>
        <select id="set-theme" style="max-width:180px">
          ${THEME_PRESETS.map(([id, label]) => `<option value="${id}" ${appearance.theme === id ? 'selected' : ''}>${esc(label)}</option>`).join('')}
        </select>
      </div>
      <div class="row wrap"><span class="small muted" style="width:88px">主题色调</span>
        <div class="swatches">
          <button type="button" class="swatch reset ${appearance.accent ? '' : 'active'}" data-accent="">默认</button>
          ${ACCENT_PRESETS.map((color) => `<button type="button" class="swatch ${appearance.accent === color ? 'active' : ''}" style="--sw:${color}" data-accent="${color}" title="${color}"></button>`).join('')}
          <input type="color" id="accent-color" value="${appearance.accent || '#4f46e5'}" title="自定义颜色">
        </div>
      </div>
      <div class="row wrap" style="align-items:flex-start"><span class="small muted" style="width:88px">壁纸</span>
        <div class="row wrap" id="wallpapers">
          ${WALLPAPER_PRESETS.map(([id, label]) => `<button type="button" class="wallpaper-chip ${appearance.wallpaper === id ? 'active' : ''}" data-wallpaper="${id}">${esc(label)}</button>`).join('')}
          <label class="btn sm">添加照片<input type="file" id="wallpaper-file" accept="image/*" hidden></label>
          <button type="button" class="btn sm ghost" id="wallpaper-clear">清除</button>
        </div>
      </div>
    </div>

    <div class="card stack">
      <h3>语言</h3>
      <div class="row wrap" style="gap:8px">
        <button type="button" class="btn sm ${appearance.language === 'zh' ? 'primary' : ''}" data-language="zh">中文</button>
        <button type="button" class="btn sm ${appearance.language === 'en' ? 'primary' : ''}" data-language="en">English</button>
      </div>
      <div class="small faint">导航、设置与按钮立即改写，产品文案保持原文。</div>
    </div>

    <div class="card stack">
      <h3>页面材质</h3>
      <div class="segmented" id="materials">
        ${MATERIAL_PRESETS.map(([id, label]) => `<button type="button" class="${appearance.material === id ? 'active' : ''}" data-material="${id}">${esc(label)}</button>`).join('')}
      </div>
    </div>

    <div class="card stack">
      <h3>交互设置</h3>
      <div class="settings-group">
        <div class="group-title">鼠标</div>
        ${toggleRow('set-ripple', '点击水波效果', appearance.ripple)}
        ${toggleRow('set-ripple-trail', '鼠标滑动水波', appearance.rippleTrail)}
        <div class="small faint">GPU 波纹会相互干涉、逐渐消散，并带动 UI 与文字浮动；性能开销极大。</div>
        ${rangeRow('set-trail-strength', '波纹强度', appearance.rippleTrailStrength, !appearance.rippleTrail)}
        ${rangeRow('set-trail-speed', '波纹速度', appearance.rippleTrailSpeed, !appearance.rippleTrail)}
        ${rangeRow('set-trail-depth', '波纹深度', appearance.rippleTrailDepth, !appearance.rippleTrail)}
        ${toggleRow('set-lift', '按钮浮动效果', appearance.buttonLift)}
        ${toggleRow('set-pointer', '深度突出鼠标', appearance.pointerDepth)}
        ${rangeRow('set-pointer-depth', '深度', appearance.pointerDepthValue, !appearance.pointerDepth)}
      </div>
      <div class="settings-group">
        <div class="group-title">页面</div>
        ${toggleRow('set-immersive', '沉浸式页面', appearance.immersive)}
        ${toggleRow('set-ui3d', '3D界面UI', appearance.ui3d)}
        ${rangeRow('set-ui3d-depth', '深度', appearance.ui3dDepth, !appearance.ui3d)}
        ${toggleRow('set-floating', '悬浮的UI', appearance.floating)}
        ${rangeRow('set-float-height', '高度', appearance.floatingHeight, !appearance.floating)}
        ${toggleRow('set-round', '圆角', appearance.round)}
        ${rangeRow('set-round-size', '大小', appearance.roundSize, !appearance.round, 1, 99)}
        ${toggleRow('set-motion', '动效', appearance.motion)}
        ${rangeRow('set-motion-scale', '大小', appearance.motionScale, !appearance.motion, 1, 10)}
        ${toggleRow('set-light', '光照高亮', appearance.light)}
        ${rangeRow('set-light-scale', '大小', appearance.lightScale, !appearance.light, 1, 10)}
      </div>
    </div>

    <div class="card stack">
      <h3>性能</h3>
      <div class="row wrap"><h3 style="margin:0">GPU 硬件加速</h3><span class="badge ok" id="gpu-state">WebGL 2</span></div>
      <label class="switch"><input type="checkbox" id="set-webgl" checked disabled><span class="track"></span><span>WebGL 2 着色器渲染（真实 GPU 绘图）</span></label>
      <div class="small faint" id="gpu-info">正在检测图形设备…</div>
      <label class="switch"><input type="checkbox" id="set-sync-render" ${appearance.renderMode === 'sync' ? 'checked' : ''}><span class="track"></span><span>等待页面完全渲染后再进行加载</span></label>
      <label class="switch"><input type="checkbox" id="set-async-render" ${appearance.renderMode === 'async' ? 'checked' : ''}><span class="track"></span><span>异步渲染</span></label>
    </div>

    <div class="row"><button class="btn" type="button" id="reset-appearance">恢复默认</button></div>
    <div class="settings-actions">
      <button class="btn primary" type="button" id="appearance-save">保存</button>
      <button class="btn" type="button" id="appearance-apply">应用</button>
      <button class="btn ghost" type="button" id="appearance-cancel">取消</button>
      <span class="small faint" id="appearance-hint">改动即时生效，对所有页面一致。</span>
    </div>
  `);
  document.title = '页面 · Infinity.Inc';

  // 改动先进草稿并即时预览，保存后才写入存储、对其他页面生效。
  const update = (patch) => {
    pendingAppearance = { ...(pendingAppearance || getAppearance()), ...patch };
    previewAppearance(patch);
    const hint = root.querySelector('#appearance-hint');
    if (hint) hint.textContent = '有未保存的改动。';
  };

  root.querySelector('#set-page-version').addEventListener('change', (event) => {
    const value = event.currentTarget.value;
    pendingAppearance = null;
    saveAppearance({ pageVersion: value });
    toast(`已切换到 v${value}`, 'ok');
    navigate('/account/settings/page');
  });

  root.querySelector('#set-sync').addEventListener('change', (event) => {
    update({ sync: event.currentTarget.checked });
  });

  root.querySelector('#set-theme').addEventListener('change', (event) => update({ theme: event.currentTarget.value }));

  root.querySelectorAll('[data-accent]').forEach((button) => {
    button.addEventListener('click', () => {
      update({ accent: button.dataset.accent || '' });
      root.querySelectorAll('[data-accent]').forEach((node) => node.classList.toggle('active', node === button));
    });
  });
  root.querySelector('#accent-color').addEventListener('input', (event) => {
    update({ accent: event.currentTarget.value });
    root.querySelectorAll('[data-accent]').forEach((node) => node.classList.remove('active'));
  });

  root.querySelectorAll('[data-wallpaper]').forEach((button) => {
    button.addEventListener('click', () => {
      update({ wallpaper: button.dataset.wallpaper });
      root.querySelectorAll('[data-wallpaper]').forEach((node) => node.classList.toggle('active', node === button));
    });
  });
  root.querySelector('#wallpaper-file').addEventListener('change', async (event) => {
    const file = event.currentTarget.files && event.currentTarget.files[0];
    if (!file) return;
    try {
      const data = await compressImage(file);
      let wallpaper = data;
      try {
        const uploaded = await api('/api/uploads', { method: 'POST', body: { filename: file.name, content: data } });
        if (uploaded.ok && uploaded.data && uploaded.data.wallpaper) wallpaper = uploaded.data.wallpaper;
      } catch { /* 静态部署保留本地图片回退 */ }
      update({ wallpaper });
      toast('壁纸已更新', 'ok');
    } catch {
      toast('无法读取这张图片', 'bad');
    }
  });
  root.querySelector('#wallpaper-clear').addEventListener('click', () => {
    update({ wallpaper: 'none' });
    root.querySelectorAll('[data-wallpaper]').forEach((node) => node.classList.toggle('active', node.dataset.wallpaper === 'none'));
  });

  root.querySelectorAll('[data-material]').forEach((button) => {
    button.addEventListener('click', () => {
      update({ material: button.dataset.material });
      root.querySelectorAll('[data-material]').forEach((node) => node.classList.toggle('active', node === button));
    });
  });

  root.querySelectorAll('[data-language]').forEach((button) => {
    button.addEventListener('click', () => {
      saveAppearance({ language: button.dataset.language });
      root.querySelectorAll('[data-language]').forEach((node) => {
        node.classList.toggle('primary', node === button);
      });
      location.reload();
    });
  });

  const bindSwitch = (id, key) => {
    const input = root.querySelector(`#${id}`);
    if (!input) return;
    input.addEventListener('change', () => update({ [key]: input.checked }));
  };
  bindSwitch('set-ripple', 'ripple');
  bindSwitch('set-ripple-trail', 'rippleTrail');
  bindSwitch('set-lift', 'buttonLift');
  bindSwitch('set-pointer', 'pointerDepth');
  bindSwitch('set-immersive', 'immersive');
  bindSwitch('set-ui3d', 'ui3d');
  bindSwitch('set-floating', 'floating');
  bindSwitch('set-round', 'round');
  bindSwitch('set-motion', 'motion');
  bindSwitch('set-light', 'light');

  const bindRange = (id, key, toggleId) => {
    const input = root.querySelector(`#${id}`);
    if (!input) return;
    const label = root.querySelector(`#${id}-value`);
    const syncState = () => {
      const toggle = toggleId ? root.querySelector(`#${toggleId}`) : null;
      input.disabled = toggle ? !toggle.checked : false;
      label.textContent = input.value;
    };
    input.addEventListener('input', () => {
      label.textContent = input.value;
      update({ [key]: Number(input.value) });
    });
    const toggle = toggleId ? root.querySelector(`#${toggleId}`) : null;
    if (toggle) toggle.addEventListener('change', syncState);
    syncState();
  };
  bindRange('set-font-size', 'fontSize');
  bindRange('set-ui-size', 'uiSize');
  bindRange('set-contrast', 'contrast');
  bindRange('set-trail-strength', 'rippleTrailStrength', 'set-ripple-trail');
  bindRange('set-trail-speed', 'rippleTrailSpeed', 'set-ripple-trail');
  bindRange('set-trail-depth', 'rippleTrailDepth', 'set-ripple-trail');
  bindRange('set-pointer-depth', 'pointerDepthValue', 'set-pointer');
  bindRange('set-ui3d-depth', 'ui3dDepth', 'set-ui3d');
  bindRange('set-float-height', 'floatingHeight', 'set-floating');
  bindRange('set-round-size', 'roundSize', 'set-round');
  bindRange('set-motion-scale', 'motionScale', 'set-motion');
  bindRange('set-light-scale', 'lightScale', 'set-light');

  const info = window.__INFINITY_GPU__;
  const gpuInfo = root.querySelector('#gpu-info');
  const gpuState = root.querySelector('#gpu-state');
  if (gpuInfo && info) {
    gpuInfo.textContent = `${info.renderer || '未知图形设备'}${info.vendor ? ` · ${info.vendor}` : ''}`;
    if (gpuState) {
      gpuState.textContent = info.state === 'ready' ? 'GPU 已启用' : 'GPU 不可用';
      gpuState.className = `badge ${info.state === 'ready' ? 'ok' : 'bad'}`;
    }
  }

  const modes = [
    ['set-sync-render', 'sync'],
    ['set-async-render', 'async'],
  ];
  modes.forEach(([id, value]) => {
    const node = root.querySelector(`#${id}`);
    if (!node) return;
    node.addEventListener('change', (event) => {
      if (!event.currentTarget.checked) {
        event.currentTarget.checked = true;
        return;
      }
      modes.forEach(([otherId, otherValue]) => {
        root.querySelector(`#${otherId}`).checked = otherValue === value;
      });
      update({ renderMode: value });
    });
  });

  root.querySelector('#reset-appearance').addEventListener('click', () => {
    pendingAppearance = { ...DEFAULT_APPEARANCE, pageVersion: appearance.pageVersion };
    pageSettings(root, context);
  });

  root.querySelector('#appearance-save').addEventListener('click', () => {
    saveAppearance(pendingAppearance || {});
    pendingAppearance = null;
    toast('页面设置已保存', 'ok');
    navigate('/account/settings');
  });
  root.querySelector('#appearance-apply').addEventListener('click', () => {
    saveAppearance(pendingAppearance || {});
    pendingAppearance = null;
    toast('页面设置已应用', 'ok');
    navigate('/account/settings/page');
  });
  root.querySelector('#appearance-cancel').addEventListener('click', () => {
    pendingAppearance = null;
    reloadAppearance();
    navigate('/account/settings');
  });
}
