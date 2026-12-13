// 首屏载入：2D 品牌标（∞ 描边 + Infinity, inc® 字标），明暗与主色跟随页面设置。
(function () {
  if (window.__infinityBoot3D) return;
  window.__infinityBoot3D = true;

  var appearance = {};
  try { appearance = JSON.parse(localStorage.getItem('infinity.appearance.v1') || '{}') || {}; } catch (e) { appearance = {}; }
  var motionOff = appearance.motion === false || (function () {
    try { return localStorage.getItem('infinity.local.motion') === 'off'; } catch (e) { return false; }
  })();

  var themeName = document.documentElement.dataset.theme || 'default';
  var isDark = ['black', 'deepblack', 'darkgray', 'storm', 'dimgray', 'midnight', 'dark'].indexOf(themeName) >= 0;
  var accent = appearance.accent || (isDark ? '#8b7bff' : '#4f46e5');

  function hexToRgb(hex) {
    var value = String(hex || '').replace('#', '');
    if (value.length === 3) value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    var num = parseInt(value, 16);
    if (!isFinite(num)) return [79, 70, 229];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }
  function rgba(hex, alpha) {
    var rgb = hexToRgb(hex);
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
  }
  function mix(hex, target, ratio) {
    var a = hexToRgb(hex);
    var b = hexToRgb(target);
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * ratio) + ',' + Math.round(a[1] + (b[1] - a[1]) * ratio) + ',' + Math.round(a[2] + (b[2] - a[2]) * ratio) + ')';
  }

  var accent2 = mix(accent, isDark ? '#7ce7ff' : '#22b6ff', 0.55);
  var ink = isDark ? '#f2f1ff' : '#1b1830';
  var paper = isDark ? '#08080f' : '#f8f7ff';
  var wallpaper = appearance.wallpaper || 'none';
  var wallpaperImage = typeof wallpaper === 'string' && wallpaper.indexOf('data:image/') === 0 ? 'url("' + wallpaper + '")' : 'none';

  // ∞ 曲线采样成路径，加载时按描边顺序画出来
  function lemniscatePath(scale, cx, cy) {
    var points = [];
    for (var i = 0; i <= 240; i += 1) {
      var t = (i / 240) * Math.PI * 2;
      var denom = 1 + Math.sin(t) * Math.sin(t);
      var x = cx + (Math.cos(t) / denom) * scale;
      var y = cy + (Math.sin(t) * Math.cos(t) / denom) * scale;
      points.push((i === 0 ? 'M' : 'L') + x.toFixed(2) + ' ' + y.toFixed(2));
    }
    return points.join(' ');
  }

  var infinityPath = lemniscatePath(74, 110, 62);

  var style = document.createElement('style');
  style.textContent = [
    '#boot3d{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;',
    'background:' + (wallpaperImage === 'none' ? '' : 'linear-gradient(' + (isDark ? 'rgba(6,6,12,.74),rgba(6,6,12,.9)' : 'rgba(250,250,255,.8),rgba(250,250,255,.92)') + '),' + wallpaperImage + ',') +
      'radial-gradient(760px 520px at 50% 44%,' + rgba(accent, isDark ? 0.22 : 0.16) + ',transparent 66%),' + paper + ';',
    'transition:opacity .55s cubic-bezier(.16,.84,.24,1),visibility .55s;color:' + ink + ';font:500 13px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}',
    '#boot3d.done{opacity:0;visibility:hidden;pointer-events:none}',
    '#boot3d .b3d-mark{width:min(46vmin,240px);height:auto;overflow:visible}',
    '#boot3d .b3d-stroke{fill:none;stroke:url(#b3dGrad);stroke-width:13;stroke-linecap:round;stroke-dasharray:var(--len);stroke-dashoffset:var(--len);',
      'animation:b3dDraw 1.15s cubic-bezier(.35,.05,.2,1) forwards}',
    '#boot3d .b3d-halo{fill:none;stroke:' + rgba(accent, 0.24) + ';stroke-width:22;stroke-linecap:round;stroke-dasharray:var(--len);stroke-dashoffset:var(--len);',
      'animation:b3dDraw 1.15s cubic-bezier(.35,.05,.2,1) forwards;filter:blur(9px)}',
    '#boot3d .b3d-word{display:flex;align-items:flex-start;gap:2px;opacity:0;animation:b3dWord .7s ease .55s forwards}',
    '#boot3d .b3d-name{font-size:15px;letter-spacing:.34em;text-transform:uppercase;font-weight:600;padding-left:.34em}',
    '#boot3d .b3d-reg{font-size:9px;line-height:1;margin-top:2px;opacity:.7}',
    '#boot3d .b3d-track{position:relative;width:min(30vmin,170px);height:2px;border-radius:2px;background:currentColor;opacity:.12;overflow:hidden}',
    '#boot3d .b3d-track i{position:absolute;inset:0 auto 0 0;width:2%;background:linear-gradient(90deg,' + accent + ',' + accent2 + ');transition:width .45s ease}',
    '@keyframes b3dDraw{to{stroke-dashoffset:0}}',
    '@keyframes b3dWord{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    '#boot3d .b3d-rings{position:absolute;inset:0;pointer-events:none;overflow:hidden}',
    '#boot3d .b3d-ring{position:absolute;border-radius:50%;border:1px solid ' + rgba(accent, 0.5) + ';opacity:0;transform:translate(-50%,-50%) scale(.2);animation:b3dRing 760ms cubic-bezier(.15,.65,.2,1) forwards}',
    '@keyframes b3dRing{0%{opacity:.55;transform:translate(-50%,-50%) scale(.2)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}}',
    '@media (prefers-reduced-motion: reduce){#boot3d .b3d-stroke,#boot3d .b3d-halo{animation-duration:.01s}#boot3d .b3d-word{animation-duration:.01s}}',
  ].join('');
  document.head.appendChild(style);

  document.documentElement.dataset.booting = 'on';
  var overlay = document.createElement('div');
  overlay.id = 'boot3d';
  overlay.innerHTML = [
    '<div class="b3d-rings"></div>',
    '<svg class="b3d-mark" viewBox="0 0 220 124" role="img" aria-label="Infinity, inc">',
    '  <defs><linearGradient id="b3dGrad" x1="0" y1="0" x2="1" y2="1">',
    '    <stop offset="0%" stop-color="' + accent + '"/><stop offset="55%" stop-color="' + accent2 + '"/><stop offset="100%" stop-color="' + accent + '"/>',
    '  </linearGradient></defs>',
    '  <path class="b3d-halo" d="' + infinityPath + '"/>',
    '  <path class="b3d-stroke" d="' + infinityPath + '"/>',
    '</svg>',
    '<div class="b3d-word"><span class="b3d-name">Infinity, inc</span><span class="b3d-reg">®</span></div>',
    '<div class="b3d-track"><i></i></div>',
  ].join('');
  (document.body || document.documentElement).appendChild(overlay);

  var paths = overlay.querySelectorAll('.b3d-stroke, .b3d-halo');
  paths.forEach(function (path) {
    var length = path.getTotalLength ? path.getTotalLength() : 600;
    path.style.setProperty('--len', String(Math.ceil(length)));
    if (motionOff) path.style.animation = 'none', path.style.strokeDashoffset = '0';
  });

  var fill = overlay.querySelector('.b3d-track i');
  var progress = 4;
  var shown = 4;
  var lastStepAt = performance.now();
  var tickCount = 0;
  function setProgress(value) {
    var next = Math.max(progress, Math.min(100, value));
    if (next > progress) lastStepAt = performance.now();
    progress = next;
  }
  // 进度条跟着真实加载走：样式表、模块脚本、启动会话、首屏渲染各占一段。
  var marks = { css: false, modules: 0, totalModules: 0, booted: false, rendered: false };
  function recompute() {
    var ratio = marks.totalModules ? Math.min(1, marks.modules / marks.totalModules) : 0;
    var value = 4;
    if (marks.css) value = 18;
    value += ratio * 34;
    if (marks.booted) value = Math.max(value, 72);
    if (marks.rendered) value = Math.max(value, 94);
    setProgress(value);
  }
  function trackResources() {
    try {
      var links = document.querySelectorAll('link[rel="modulepreload"]');
      marks.totalModules = links.length || 6;
      var seen = {};
      var count = function (name) {
        if (!name || seen[name]) return;
        if (name.indexOf('/assets/') === -1 || name.indexOf('.js') === -1) return;
        seen[name] = true;
        marks.modules += 1;
        recompute();
      };
      if (typeof performance !== 'undefined' && performance.getEntriesByType) {
        performance.getEntriesByType('resource').forEach(function (entry) { count(entry.name); });
      }
      if (typeof PerformanceObserver === 'function') {
        var observer = new PerformanceObserver(function (list) {
          list.getEntries().forEach(function (entry) { count(entry.name); });
        });
        observer.observe({ entryTypes: ['resource'] });
      }
    } catch (e) { marks.totalModules = 0; }
    var css = document.querySelector('link[rel="stylesheet"]');
    if (css) {
      if (css.sheet) { marks.css = true; recompute(); }
      else {
        css.addEventListener('load', function () { marks.css = true; recompute(); });
        css.addEventListener('error', function () { marks.css = true; recompute(); });
      }
    } else {
      marks.css = true;
    }
  }
  trackResources();
  recompute();
  setInterval(function () {
    tickCount += 1;
    if (!overlay.isConnected) return;
    if (document.readyState !== 'loading' && !marks.css) { marks.css = true; recompute(); }
    var target = progress;
    if (target - shown > 0.4) {
      shown += Math.max(0.4, (target - shown) * 0.18);
    } else if (performance.now() - lastStepAt > 650) {
      // 真实阶段还没到，进度条也缓慢往前挪，但不会越过下一个里程碑。
      var creepCap = Math.min(progress + 7, 92);
      if (shown < creepCap) shown = Math.min(creepCap, shown + 0.22);
    }
    if (shown > target) shown = target;
    fill.style.width = shown.toFixed(1) + '%';
  }, 90);

  window.__infinityBootDebug = function () {
    return { progress: progress, shown: shown, ticks: tickCount, idle: Math.round(performance.now() - lastStepAt), marks: JSON.parse(JSON.stringify(marks)), width: fill.style.width };
  };

  window.__infinityBootStage = function (stage) {
    if (stage === 'booted') marks.booted = true;
    if (stage === 'rendered') marks.rendered = true;
    recompute();
  };

  var rings = overlay.querySelector('.b3d-rings');
  overlay.addEventListener('pointerdown', function (event) {
    [1, 0.62].forEach(function (factor, index) {
      var size = 220 * factor;
      var ring = document.createElement('span');
      ring.className = 'b3d-ring';
      ring.style.left = event.clientX + 'px';
      ring.style.top = event.clientY + 'px';
      ring.style.width = size + 'px';
      ring.style.height = size + 'px';
      ring.style.animationDelay = (index * 110) + 'ms';
      rings.appendChild(ring);
      setTimeout(function () { if (ring.parentNode) ring.parentNode.removeChild(ring); }, 1000);
    });
  });

  function finish() {
    marks.rendered = true;
    setProgress(100);
    shown = 100;
    fill.style.width = '100%';
    overlay.classList.add('done');
    delete document.documentElement.dataset.booting;
    setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 720);
  }
  window.__infinityBootDone = finish;
  window.__infinityBootProgress = setProgress;
  // 兜底：网络很慢时先别收起载入页，等首屏真有内容或到 15 秒再退场。
  var guard = 0;
  var guardTimer = setInterval(function () {
    guard += 1;
    var host = document.getElementById('app');
    var hasContent = host && host.querySelector(':scope > *:not(.boot)');
    if (hasContent || guard >= 30) {
      clearInterval(guardTimer);
      if (!overlay.classList.contains('done')) finish();
    }
  }, 500);
})();
