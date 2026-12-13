// 首屏载入动画：一颗用真实光照渲染的 3D ∞ 环，随启动进度淡出。
(function () {
  if (window.__infinityBoot3D) return;
  window.__infinityBoot3D = true;

  var appearance = {};
  try { appearance = JSON.parse(localStorage.getItem('infinity.appearance.v1') || '{}') || {}; } catch (e) { appearance = {}; }
  var motionOff = appearance.motion === false || (function () {
    try { return localStorage.getItem('infinity.local.motion') === 'off'; } catch (e) { return false; }
  })();

  // 明暗、主色与壁纸跟页面设置保持一致：载入画面就是页面本身的第一帧。
  var themeName = document.documentElement.dataset.theme || 'default';
  var isDark = ['black', 'deepblack', 'darkgray', 'storm', 'dimgray', 'midnight'].indexOf(themeName) >= 0
    || themeName === 'dark';
  var accent = appearance.accent || (isDark ? '#8b7bff' : '#4f46e5');

  function hexToRgb(hex) {
    var value = String(hex || '').replace('#', '');
    if (value.length === 3) value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    var num = parseInt(value, 16);
    if (!isFinite(num)) return [0.31, 0.27, 0.9];
    return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
  }
  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  var accentRgb = hexToRgb(accent);
  var accentGlow = 'rgba(' + Math.round(accentRgb[0] * 255) + ',' + Math.round(accentRgb[1] * 255) + ',' + Math.round(accentRgb[2] * 255) + ',';

  var wallpaper = appearance.wallpaper || 'none';
  var wallpaperImage = 'none';
  if (typeof wallpaper === 'string' && wallpaper.indexOf('data:image/') === 0) wallpaperImage = 'url("' + wallpaper + '")';

  var wallpaperBackground = wallpaperImage === 'none' ? '' : 'linear-gradient(' + (isDark ? 'rgba(6,6,12,.72)' : 'rgba(250,250,255,.78)') + ',' + (isDark ? 'rgba(6,6,12,.86)' : 'rgba(250,250,255,.9)') + '),' + wallpaperImage + ',';
  var style = document.createElement('style');
  style.textContent = [
    '#boot3d{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;',
    'background:' + wallpaperBackground + 'radial-gradient(900px 620px at 50% 42%,' + accentGlow + (isDark ? '.26)' : '.20)') + ',transparent 66%),radial-gradient(640px 480px at 64% 70%,rgba(56,217,255,' + (isDark ? '.12)' : '.16)') + ',transparent 68%),' + (isDark ? '#08080f' : '#f7f6ff') + ';',
    'transition:opacity .6s cubic-bezier(.16,.84,.24,1),visibility .6s;color:' + (isDark ? '#eae8fb' : '#241f3a') + ';font:500 12px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}',
    '#boot3d.done{opacity:0;visibility:hidden;pointer-events:none}',
    '#boot3d canvas{width:min(58vmin,340px);height:min(58vmin,340px);display:block}',
    '#boot3d .b3d-track{position:relative;width:min(30vmin,168px);height:2px;border-radius:2px;background:currentColor;opacity:.14;overflow:hidden}',
    '#boot3d .b3d-track i{position:absolute;inset:0 auto 0 0;width:0;background:linear-gradient(90deg,#7c5cff,#38d9ff);transition:width .45s ease}',
    '#boot3d .b3d-word{letter-spacing:.34em;text-transform:uppercase;font-size:10.5px;opacity:.55;padding-left:.34em}',
    '#boot3d .b3d-grid{position:absolute;inset:0;pointer-events:none;background-image:linear-gradient(to right,rgba(127,127,160,.10) 1px,transparent 1px),linear-gradient(to bottom,rgba(127,127,160,.10) 1px,transparent 1px);background-size:44px 44px;mask-image:radial-gradient(closest-side at 50% 46%,#000,transparent 78%);-webkit-mask-image:radial-gradient(closest-side at 50% 46%,#000,transparent 78%)}',
    '#boot3d .b3d-rings{position:absolute;inset:0;pointer-events:none;overflow:hidden}',
    '#boot3d .b3d-ring{position:absolute;border-radius:50%;border:1px solid ' + accentGlow + '.55);opacity:0;transform:translate(-50%,-50%) scale(.2);animation:b3dRing 760ms cubic-bezier(.15,.65,.2,1) forwards}',
    '@keyframes b3dRing{0%{opacity:.55;transform:translate(-50%,-50%) scale(.2)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}}',
  ].join('');
  document.head.appendChild(style);

  var overlay = document.createElement('div');
  overlay.id = 'boot3d';
  overlay.innerHTML = '<div class="b3d-grid"></div><div class="b3d-rings"></div><canvas width="512" height="512"></canvas><div class="b3d-track"><i></i></div><div class="b3d-word">Infinity</div>';
  (document.body || document.documentElement).appendChild(overlay);

  var track = overlay.querySelector('.b3d-track i');
  var progress = 6;
  function setProgress(value) {
    progress = Math.max(progress, Math.min(96, value));
    track.style.width = progress + '%';
  }
  setProgress(30);
  setTimeout(function () { setProgress(62); }, 260);
  setTimeout(function () { setProgress(84); }, 620);

  // 与页面同一个点击水波：加载画面里点一下也会有同心圆。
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

  var canvas = overlay.querySelector('canvas');
  var gl = null;
  try {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
      || canvas.getContext('webgl', { alpha: true, antialias: true });
  } catch (e) { gl = null; }

  function finish() {
    setProgress(100);
    overlay.classList.add('done');
    setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 760);
  }
  window.__infinityBootDone = finish;
  window.__infinityBootProgress = setProgress;
  setTimeout(function () { if (!overlay.classList.contains('done')) finish(); }, 8000);

  if (!gl) return;

  var vertexSource = [
    'attribute vec3 aPos;',
    'attribute vec3 aNormal;',
    'attribute vec3 aTone;',
    'uniform mat4 uMVP;',
    'uniform mat3 uRot;',
    'varying vec3 vNormal;',
    'varying vec3 vTone;',
    'varying vec3 vPos;',
    'void main(){',
    '  vNormal = uRot * aNormal;',
    '  vTone = aTone;',
    '  vPos = aPos;',
    '  gl_Position = uMVP * vec4(aPos, 1.0);',
    '}',
  ].join('\n');

  var fragmentSource = [
    'precision mediump float;',
    'varying vec3 vNormal;',
    'varying vec3 vTone;',
    'varying vec3 vPos;',
    'void main(){',
    '  vec3 n = normalize(vNormal);',
    '  vec3 viewDir = normalize(vec3(0.0, 0.0, 1.6) - vPos);',
    '  vec3 key = normalize(vec3(-0.35, 0.55, 0.78));',
    '  vec3 fill = normalize(vec3(0.65, -0.35, 0.5));',
    '  float diffuse = max(dot(n, key), 0.0);',
    '  float fillLight = max(dot(n, fill), 0.0) * 0.35;',
    '  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.2);',
    '  float spec = pow(max(dot(reflect(-key, n), viewDir), 0.0), 42.0);',
    '  vec3 col = vTone * (0.34 + diffuse * 0.86 + fillLight) + vec3(0.85, 0.94, 1.0) * spec * 0.85;',
    '  col += vTone * rim * 0.55;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}',
  ].join('\n');

  function compile(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    return shader;
  }
  var vs = compile(gl.VERTEX_SHADER, vertexSource);
  var fs = compile(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vs || !fs) return;
  var program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  // ∞ 曲线：伯努利双纽线加一点纵向扰动，沿曲线挤出圆管。
  function curveAt(t) {
    var s = Math.sin(t);
    var denom = 1 + s * s;
    return [
      0.86 * Math.cos(t) / denom,
      0.86 * s * Math.cos(t) / denom,
      0.17 * Math.sin(2 * t),
    ];
  }

  var SEGMENTS = 260;
  var SIDES = 14;
  var RADIUS = 0.075;
  var positions = [];
  var normals = [];
  var tones = [];
  var deepTone = mixRgb(accentRgb, [0.12, 0.10, 0.34], isDark ? 0.30 : 0.18);
  var midTone = mixRgb(accentRgb, [0.55, 0.72, 1.0], 0.42);
  var brightTone = mixRgb(accentRgb, [0.72, 0.94, 1.0], 0.66);
  var colors = [deepTone, midTone, brightTone];

  function toneAt(t) {
    var u = (t / (Math.PI * 2)) % 1;
    var index = Math.min(colors.length - 1, Math.floor(u * colors.length));
    var next = Math.min(colors.length - 1, index + 1);
    var mix = u * colors.length - index;
    var a = colors[index];
    var b = colors[next];
    return [a[0] + (b[0] - a[0]) * mix, a[1] + (b[1] - a[1]) * mix, a[2] + (b[2] - a[2]) * mix];
  }

  for (var i = 0; i <= SEGMENTS; i += 1) {
    var t = (i / SEGMENTS) * Math.PI * 2;
    var p = curveAt(t);
    var pNext = curveAt(t + 0.01);
    var tangent = [pNext[0] - p[0], pNext[1] - p[1], pNext[2] - p[2]];
    var tLen = Math.hypot(tangent[0], tangent[1], tangent[2]) || 1;
    tangent = [tangent[0] / tLen, tangent[1] / tLen, tangent[2] / tLen];
    var up = Math.abs(tangent[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
    var side = [
      tangent[1] * up[2] - tangent[2] * up[1],
      tangent[2] * up[0] - tangent[0] * up[2],
      tangent[0] * up[1] - tangent[1] * up[0],
    ];
    var sLen = Math.hypot(side[0], side[1], side[2]) || 1;
    side = [side[0] / sLen, side[1] / sLen, side[2] / sLen];
    var binormal = [
      tangent[1] * side[2] - tangent[2] * side[1],
      tangent[2] * side[0] - tangent[0] * side[2],
      tangent[0] * side[1] - tangent[1] * side[0],
    ];
    var tone = toneAt(t);
    for (var j = 0; j <= SIDES; j += 1) {
      var angle = (j / SIDES) * Math.PI * 2;
      var cosA = Math.cos(angle);
      var sinA = Math.sin(angle);
      var nx = side[0] * cosA + binormal[0] * sinA;
      var ny = side[1] * cosA + binormal[1] * sinA;
      var nz = side[2] * cosA + binormal[2] * sinA;
      positions.push(p[0] + nx * RADIUS, p[1] + ny * RADIUS, p[2] + nz * RADIUS);
      normals.push(nx, ny, nz);
      tones.push(tone[0], tone[1], tone[2]);
    }
  }

  var indices = [];
  var ringSize = SIDES + 1;
  for (var seg = 0; seg < SEGMENTS; seg += 1) {
    for (var side2 = 0; side2 < SIDES; side2 += 1) {
      var a0 = seg * ringSize + side2;
      var a1 = a0 + 1;
      var b0 = (seg + 1) * ringSize + side2;
      var b1 = b0 + 1;
      indices.push(a0, b0, a1, a1, b0, b1);
    }
  }

  function buffer(data, size, name) {
    var id = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, id);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return id;
  }
  buffer(positions, 3, 'aPos');
  buffer(normals, 3, 'aNormal');
  buffer(tones, 3, 'aTone');

  var indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  var uMVP = gl.getUniformLocation(program, 'uMVP');
  var uRot = gl.getUniformLocation(program, 'uRot');
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.viewport(0, 0, canvas.width, canvas.height);

  function multiply(a, b) {
    var out = new Float32Array(16);
    for (var col = 0; col < 4; col += 1) {
      for (var row = 0; row < 4; row += 1) {
        var sum = 0;
        for (var k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[col * 4 + k];
        out[col * 4 + row] = sum;
      }
    }
    return out;
  }
  function perspective(fov, aspect, near, far) {
    var f = 1 / Math.tan(fov / 2);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
  }
  function rotation(ax, ay, az) {
    var cx = Math.cos(ax), sx = Math.sin(ax);
    var cy = Math.cos(ay), sy = Math.sin(ay);
    var cz = Math.cos(az), sz = Math.sin(az);
    var rx = [1, 0, 0, 0, cx, sx, 0, -sx, cx];
    var ry = [cy, 0, -sy, 0, 1, 0, sy, 0, cy];
    var rz = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
    var m3 = function (a, b) {
      var out = [];
      for (var c = 0; c < 3; c += 1) {
        for (var r = 0; r < 3; r += 1) {
          out[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
        }
      }
      return out;
    };
    return m3(rz, m3(ry, rx));
  }

  var startedAt = performance.now();
  var raf = 0;
  var spin = 0;

  function frame(now) {
    if (!overlay.isConnected) { raf = 0; return; }
    var elapsed = (now - startedAt) / 1000;
    spin = motionOff ? 0.7 : elapsed * 0.5;
    var rot3 = rotation(-0.34 + Math.sin(spin * 0.7) * 0.12, spin, 0.08);
    var rot4 = new Float32Array([
      rot3[0], rot3[1], rot3[2], 0,
      rot3[3], rot3[4], rot3[5], 0,
      rot3[6], rot3[7], rot3[8], 0,
      0, 0, 0, 1,
    ]);
    var mvp = multiply(perspective(0.72, 1, 0.1, 12), multiply(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -2.55, 1]), rot4));
    gl.uniformMatrix4fv(uMVP, false, mvp);
    gl.uniformMatrix3fv(uRot, false, new Float32Array(rot3));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  var originalFinish = finish;
  window.__infinityBootDone = function () {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    originalFinish();
  };
})();
