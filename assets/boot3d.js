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
  var progress = 12;
  function setProgress(value) {
    progress = Math.max(progress, Math.min(96, value));
    fill.style.width = progress + '%';
  }
  setProgress(28);
  setTimeout(function () { setProgress(58); }, 320);
  setTimeout(function () { setProgress(82); }, 760);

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
    setProgress(100);
    overlay.classList.add('done');
    delete document.documentElement.dataset.booting;
    setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 720);
  }
  window.__infinityBootDone = finish;
  window.__infinityBootProgress = setProgress;
  setTimeout(function () { if (!overlay.classList.contains('done')) finish(); }, 7000);
})();
