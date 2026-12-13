// 首屏 WebGL 3D 载入动画：双环 ∞ 点云 + 加性发光，随真实启动进度淡出。
(function () {
  if (window.__infinityBoot3D) return;
  window.__infinityBoot3D = true;

  var motionOff = false;
  try {
    var appearance = JSON.parse(localStorage.getItem('infinity.appearance.v1') || '{}') || {};
    motionOff = appearance.motion === false || localStorage.getItem('infinity.local.motion') === 'off';
  } catch (e) { motionOff = false; }

  var style = document.createElement('style');
  style.textContent = [
    '#boot3d{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;',
    'background:radial-gradient(1200px 800px at 50% 40%,rgba(120,92,255,.18),transparent 62%),#0b0b12;',
    'transition:opacity .55s cubic-bezier(.16,.84,.24,1),visibility .55s;color:#eceafb;font:500 13px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}',
    'html[data-theme="default"] #boot3d{background:radial-gradient(1200px 800px at 50% 40%,rgba(96,74,240,.16),transparent 62%),#f6f5ff;color:#221f38}',
    '#boot3d.done{opacity:0;visibility:hidden;pointer-events:none}',
    '#boot3d canvas{width:min(70vmin,420px);height:min(70vmin,420px);display:block;filter:saturate(1.15)}',
    '#boot3d .b3d-label{letter-spacing:.16em;text-transform:uppercase;font-size:11px;opacity:.72}',
    '#boot3d .b3d-bar{width:min(46vmin,240px);height:2px;border-radius:2px;background:currentColor;opacity:.16;overflow:hidden}',
    '#boot3d .b3d-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#7c5cff,#38d9ff);transition:width .4s ease}',
    '#boot3d .b3d-fallback{width:min(70vmin,420px);height:min(70vmin,420px);display:grid;place-items:center;font-size:44px;opacity:.5}',
  ].join('');
  document.head.appendChild(style);

  var overlay = document.createElement('div');
  overlay.id = 'boot3d';
  overlay.innerHTML = '<canvas width="512" height="512"></canvas><div class="b3d-bar"><i></i></div><div class="b3d-label">Infinity.Inc</div>';
  (document.body || document.documentElement).appendChild(overlay);

  var bar = overlay.querySelector('.b3d-bar i');
  var label = overlay.querySelector('.b3d-label');
  var progress = 8;
  function setProgress(value, text) {
    progress = Math.max(progress, Math.min(96, value));
    bar.style.width = progress + '%';
    if (text) label.textContent = text;
  }
  setProgress(18, 'Infinity.Inc');
  setTimeout(function () { setProgress(46, '载入样式'); }, 220);
  setTimeout(function () { setProgress(72, '载入模块'); }, 620);

  var canvas = overlay.querySelector('canvas');
  var gl = null;
  try {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: false })
      || canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false });
  } catch (e) { gl = null; }

  var finish = function () {
    setProgress(100, '就绪');
    overlay.classList.add('done');
    setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 720);
  };
  window.__infinityBootDone = finish;
  window.__infinityBootProgress = setProgress;
  setTimeout(function () { if (!overlay.classList.contains('done')) finish(); }, 9000);

  if (!gl) {
    canvas.replaceWith(Object.assign(document.createElement('div'), { className: 'b3d-fallback', textContent: '∞' }));
    return;
  }

  var vertexSource = [
    'attribute vec3 aPos;',
    'attribute float aSeed;',
    'uniform mat4 uMVP;',
    'uniform float uTime;',
    'uniform float uSize;',
    'varying float vGlow;',
    'void main(){',
    '  float pulse = 0.72 + 0.28 * sin(uTime * 2.2 + aSeed * 6.2831);',
    '  gl_Position = uMVP * vec4(aPos, 1.0);',
    '  gl_PointSize = uSize * pulse;',
    '  vGlow = pulse;',
    '}',
  ].join('\n');

  var fragmentSource = [
    'precision mediump float;',
    'varying float vGlow;',
    'uniform vec3 uColorA;',
    'uniform vec3 uColorB;',
    'void main(){',
    '  vec2 d = gl_PointCoord - vec2(0.5);',
    '  float r = length(d) * 2.0;',
    '  float alpha = smoothstep(1.0, 0.0, r);',
    '  alpha = pow(alpha, 2.4);',
    '  vec3 col = mix(uColorA, uColorB, clamp(gl_PointCoord.x + gl_PointCoord.y, 0.0, 1.0));',
    '  gl_FragColor = vec4(col * vGlow, alpha);',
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

  // 双环 ∞ 点云：两条互相垂直的环形带 + 中心尘埃
  var points = [];
  var seeds = [];
  var RING_A = 1800;
  var RING_B = 1400;
  var DUST = 420;
  var i;
  for (i = 0; i < RING_A; i += 1) {
    var t = (i / RING_A) * Math.PI * 2;
    var rr = 0.62 + (Math.random() - 0.5) * 0.045;
    points.push(Math.cos(t) * rr, Math.sin(t) * rr * 0.16, Math.sin(t * 2) * 0.06 + (Math.random() - 0.5) * 0.03);
    seeds.push(Math.random());
  }
  for (i = 0; i < RING_B; i += 1) {
    var u = (i / RING_B) * Math.PI * 2;
    var rr2 = 0.62 + (Math.random() - 0.5) * 0.045;
    points.push(Math.cos(u) * rr2 * 0.16, Math.sin(u) * rr2, Math.cos(u * 2) * 0.06 + (Math.random() - 0.5) * 0.03);
    seeds.push(Math.random());
  }
  for (i = 0; i < DUST; i += 1) {
    var radius = 0.78 + Math.random() * 0.5;
    var theta = Math.random() * Math.PI * 2;
    var phi = Math.acos(2 * Math.random() - 1);
    points.push(radius * Math.sin(phi) * Math.cos(theta), radius * Math.sin(phi) * Math.sin(theta) * 0.55, radius * Math.cos(phi) * 0.55);
    seeds.push(Math.random());
  }

  var total = points.length / 3;
  var positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  var posLoc = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

  var seedBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, seedBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seeds), gl.STATIC_DRAW);
  var seedLoc = gl.getAttribLocation(program, 'aSeed');
  gl.enableVertexAttribArray(seedLoc);
  gl.vertexAttribPointer(seedLoc, 1, gl.FLOAT, false, 0, 0);

  var uMVP = gl.getUniformLocation(program, 'uMVP');
  var uTime = gl.getUniformLocation(program, 'uTime');
  var uSize = gl.getUniformLocation(program, 'uSize');
  var uColorA = gl.getUniformLocation(program, 'uColorA');
  var uColorB = gl.getUniformLocation(program, 'uColorB');
  gl.uniform3f(uColorA, 0.49, 0.36, 1.0);
  gl.uniform3f(uColorB, 0.22, 0.85, 1.0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.disable(gl.DEPTH_TEST);
  gl.viewport(0, 0, canvas.width, canvas.height);
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  gl.uniform1f(uSize, 3.2 * dpr);

  function multiply(a, b) {
    var out = new Float32Array(16);
    for (var row = 0; row < 4; row += 1) {
      for (var col = 0; col < 4; col += 1) {
        var sum = 0;
        for (var k = 0; k < 4; k += 1) sum += a[k * 4 + row] * b[col * 4 + k];
        out[col * 4 + row] = sum;
      }
    }
    return out;
  }

  function perspective(fov, aspect, near, far) {
    var f = 1 / Math.tan(fov / 2);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) / (near - far), -1,
      0, 0, (2 * far * near) / (near - far), 0,
    ]);
  }

  function rotateY(angle) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  }

  function rotateX(angle) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  }

  var startedAt = performance.now();
  var raf = 0;

  function frame(now) {
    if (!overlay.isConnected) return;
    var elapsed = (now - startedAt) / 1000;
    var spin = motionOff ? 0.6 : elapsed;
    var mvp = multiply(perspective(0.9, 1, 0.1, 10), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -2.05, 1]));
    mvp = multiply(mvp, multiply(rotateX(0.42 + Math.sin(spin * 0.6) * 0.14), rotateY(spin * 0.72)));
    gl.uniformMatrix4fv(uMVP, false, mvp);
    gl.uniform1f(uTime, motionOff ? 0.6 : elapsed);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, total);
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
