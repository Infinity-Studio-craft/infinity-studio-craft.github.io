const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_accent;
uniform float u_dark;
uniform vec2 u_pointer;
uniform float u_pointer_strength;
uniform float u_pointer_radius;
uniform sampler2D u_waves;
uniform vec2 u_waveTexel;
uniform float u_hasWaves;
uniform float u_waveDepth;
uniform float u_flash;
out vec4 outColor;

float glow(vec2 p, vec2 center, float radius) {
  float d = length((p - center) * vec2(u_resolution.x / u_resolution.y, 1.0));
  return exp(-d * d / radius);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x / u_resolution.x, 1.0 - gl_FragCoord.y / u_resolution.y);
  float t = u_time * 0.035;
  vec3 base = mix(vec3(0.937, 0.945, 1.0), vec3(0.035, 0.039, 0.059), u_dark);
  vec3 tint = mix(u_accent, vec3(0.54, 0.72, 1.0), u_dark * 0.35);
  float a = glow(p, vec2(0.12 + sin(t) * 0.045, 0.05 + cos(t * 0.8) * 0.035), 0.16);
  float b = glow(p, vec2(0.9 + cos(t * 0.7) * 0.04, 0.12 + sin(t) * 0.04), 0.13);
  float c = glow(p, vec2(0.52 + sin(t * 0.6) * 0.07, 0.98), 0.2);
  vec3 color = base + tint * (a * 0.18 + b * 0.13) + vec3(0.25, 0.72, 0.66) * c * mix(0.09, 0.05, u_dark);
  vec2 grid = abs(fract(p * u_resolution / 44.0) - 0.5);
  float line = 1.0 - smoothstep(0.0, 0.035, min(grid.x, grid.y));
  color += line * mix(0.012, 0.018, u_dark);
  color += tint * glow(p, u_pointer, u_pointer_radius) * u_pointer_strength;

  if (u_hasWaves > 0.5) {
    vec2 uv = vec2(p.x, 1.0 - p.y);
    float h = texture(u_waves, uv).r;
    float hx = texture(u_waves, uv + vec2(u_waveTexel.x, 0.0)).r - texture(u_waves, uv - vec2(u_waveTexel.x, 0.0)).r;
    float hy = texture(u_waves, uv + vec2(0.0, u_waveTexel.y)).r - texture(u_waves, uv - vec2(0.0, u_waveTexel.y)).r;
    vec3 normal = normalize(vec3(-hx * 42.0 * u_waveDepth, hy * 42.0 * u_waveDepth, 1.0));
    float diffuse = dot(normal, normalize(vec3(-0.45, 0.55, 1.0)));
    color *= 0.84 + diffuse * 0.28;
    color += tint * smoothstep(0.008, 0.12, abs(h)) * 0.34 * u_waveDepth;
  }

  if (u_flash > 0.001) {
    float d = length((p - vec2(0.5, 0.42)) * vec2(u_resolution.x / u_resolution.y, 1.0));
    float ring = smoothstep(0.62, 0.02, d) * (1.0 - smoothstep(0.0, 0.55, d));
    color += mix(tint, vec3(0.72, 0.9, 1.0), 0.35) * ring * u_flash * 0.22;
    color *= 1.0 + u_flash * 0.05;
  }

  float vignette = smoothstep(0.35, 0.95, length(p - 0.5));
  color *= 1.0 - vignette * 0.035;
  outColor = vec4(color, 1.0);
}`;

const WAVE_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_state;
uniform vec2 u_texel;
uniform float u_speed;
uniform float u_damping;
uniform float u_strength;
uniform float u_radius;
uniform float u_aspect;
uniform int u_count;
uniform vec2 u_drops[8];
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy * u_texel;
  vec2 state = texture(u_state, uv).rg;
  float left = texture(u_state, uv - vec2(u_texel.x, 0.0)).r;
  float right = texture(u_state, uv + vec2(u_texel.x, 0.0)).r;
  float up = texture(u_state, uv + vec2(0.0, u_texel.y)).r;
  float down = texture(u_state, uv - vec2(0.0, u_texel.y)).r;
  float laplacian = left + right + up + down - 4.0 * state.x;
  float velocity = (state.y + laplacian * u_speed) * u_damping;
  float height = (state.x + velocity) * 0.998;
  for (int i = 0; i < 8; i++) {
    if (i >= u_count) break;
    vec2 delta = (uv - u_drops[i]) * vec2(u_aspect, 1.0);
    height += exp(-dot(delta, delta) / u_radius) * u_strength;
  }
  if (abs(height) < 0.0018) height = 0.0;
  if (abs(velocity) < 0.0018) velocity = 0.0;
  outColor = vec4(clamp(height, -1.0, 1.0), clamp(velocity, -1.0, 1.0), 0.0, 1.0);
}`;

const WATER_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_waves;
uniform vec2 u_resolution;
uniform vec2 u_texel;
uniform float u_depth;
out vec4 outColor;

float heightAt(vec2 uv) {
  return (texture(u_waves, uv).r - 0.5) * 2.0;
}

void main() {
  vec2 p = gl_FragCoord.xy / u_resolution;
  float h = heightAt(p);
  float hx = heightAt(p + vec2(u_texel.x, 0.0)) - heightAt(p - vec2(u_texel.x, 0.0));
  float hy = heightAt(p + vec2(0.0, u_texel.y)) - heightAt(p - vec2(0.0, u_texel.y));
  float slope = length(vec2(hx, hy));
  float shadow = smoothstep(0.012, 0.16, -h);
  float highlight = smoothstep(0.012, 0.16, h);
  vec3 color = mix(vec3(0.08, 0.12, 0.22), vec3(1.0), highlight);
  float alpha = clamp((max(shadow, highlight) * 0.2 + slope * 0.55) * u_depth, 0.0, 0.3);
  outColor = vec4(color, alpha);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message || 'GPU 着色器编译失败');
  }
  return shader;
}

function link(gl, vertexSource, fragmentSource) {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

function hexToRgb(value) {
  const text = String(value || '#4f46e5').replace('#', '');
  const full = text.length === 3 ? text.split('').map((char) => char + char).join('') : text;
  return [0, 2, 4].map((index) => parseInt(full.slice(index, index + 2), 16) / 255);
}

export function createGPURenderer() {
  const canvas = document.createElement('canvas');
  canvas.id = 'gpu-surface';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    desynchronized: true,
    preserveDrawingBuffer: false,
  });
  if (!gl) {
    window.__INFINITY_GPU__ = { state: 'unavailable', renderer: 'WebGL 2 不可用', waveSimulation: false };
    return null;
  }

  let program;
  try {
    program = link(gl, VERTEX_SHADER, FRAGMENT_SHADER);
  } catch (error) {
    window.__INFINITY_GPU__ = { state: 'error', renderer: error.message, waveSimulation: false };
    return null;
  }

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  function bindTriangle(shaderProgram) {
    gl.useProgram(shaderProgram);
    const position = gl.getAttribLocation(shaderProgram, 'a_position');
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  }

  bindTriangle(program);
  const uniforms = Object.fromEntries(['u_resolution', 'u_time', 'u_accent', 'u_dark', 'u_pointer', 'u_pointer_strength', 'u_pointer_radius', 'u_waves', 'u_waveTexel', 'u_hasWaves', 'u_waveDepth', 'u_flash'].map((name) => [name, gl.getUniformLocation(program, name)]));
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const vendor = debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
  canvas.dataset.renderer = renderer;
  window.__INFINITY_GPU__ = { state: 'ready', renderer, vendor, frames: 0, waveSimulation: false, waterLayer: false, waveDrops: 0, waveFrames: 0 };

  const waterCanvas = document.createElement('canvas');
  waterCanvas.id = 'water-surface';
  waterCanvas.setAttribute('aria-hidden', 'true');
  const waterGl = waterCanvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  let waterProgram = null;
  let waterUniforms = null;
  let waterTexture = null;
  if (waterGl) {
    try {
      waterProgram = link(waterGl, VERTEX_SHADER, WATER_SHADER);
      waterGl.useProgram(waterProgram);
      const waterBuffer = waterGl.createBuffer();
      waterGl.bindBuffer(waterGl.ARRAY_BUFFER, waterBuffer);
      waterGl.bufferData(waterGl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), waterGl.STATIC_DRAW);
      const waterPosition = waterGl.getAttribLocation(waterProgram, 'a_position');
      waterGl.enableVertexAttribArray(waterPosition);
      waterGl.vertexAttribPointer(waterPosition, 2, waterGl.FLOAT, false, 0, 0);
      waterUniforms = Object.fromEntries(['u_waves', 'u_resolution', 'u_texel', 'u_depth'].map((name) => [name, waterGl.getUniformLocation(waterProgram, name)]));
      waterTexture = waterGl.createTexture();
      waterGl.bindTexture(waterGl.TEXTURE_2D, waterTexture);
      waterGl.texParameteri(waterGl.TEXTURE_2D, waterGl.TEXTURE_MIN_FILTER, waterGl.LINEAR);
      waterGl.texParameteri(waterGl.TEXTURE_2D, waterGl.TEXTURE_MAG_FILTER, waterGl.LINEAR);
      waterGl.texParameteri(waterGl.TEXTURE_2D, waterGl.TEXTURE_WRAP_S, waterGl.CLAMP_TO_EDGE);
      waterGl.texParameteri(waterGl.TEXTURE_2D, waterGl.TEXTURE_WRAP_T, waterGl.CLAMP_TO_EDGE);
      waterGl.uniform1i(waterUniforms.u_waves, 0);
      waterGl.enable(waterGl.BLEND);
      waterGl.blendFunc(waterGl.SRC_ALPHA, waterGl.ONE_MINUS_SRC_ALPHA);
      waterGl.clearColor(0, 0, 0, 0);
      document.body.appendChild(waterCanvas);
      window.__INFINITY_GPU__.waterLayer = true;
    } catch {
      waterProgram = null;
    }
  }

  const waveExtension = gl.getExtension('EXT_color_buffer_float');
  let waveProgram = null;
  let waveUniforms = null;
  let waveTargets = [];
  let waveRead = 0;
  let waveWidth = 0;
  let waveHeight = 0;
  if (waveExtension) {
    try {
      waveProgram = link(gl, VERTEX_SHADER, WAVE_SHADER);
      waveUniforms = Object.fromEntries(['u_state', 'u_texel', 'u_speed', 'u_damping', 'u_strength', 'u_radius', 'u_aspect', 'u_count', 'u_drops[0]'].map((name) => [name, gl.getUniformLocation(waveProgram, name)]));
      window.__INFINITY_GPU__.waveSimulation = true;
    } catch {
      waveProgram = null;
    }
  }

  let accent = '#4f46e5';
  let dark = false;
  let motion = true;
  let pointerX = 0.5;
  let pointerY = 0.5;
  let pointerStrengthBase = 0.06;
  let pointerStrength = 0;
  let pointerRadius = 0.08;
  let rippleTrail = false;
  let trailStrength = 45;
  let trailSpeed = 50;
  let trailDepth = 55;
  let lastDropAt = 0;
  let lastDropX = -100;
  let lastDropY = -100;
  let quietFrames = 0;
  let wavePeak = 0;
  let waveIdleFrames = 0;
  let flashAmount = 0;
  let lastFlashAt = 0;
  let simulationAccumulator = 0;
  let lastSimulationTime = 0;
  const simulationStep = 1 / 120;
  const WAVE_QUIET = 0.0025;
  const drops = [];
  const waveReadback = new Float32Array(480 * 270 * 4);
  const waveBytes = new Uint8Array(480 * 270 * 4);
  let readbackFrame = 0;
  let frame = 0;
  let lastDraw = 0;
  let frames = 0;
  let contextLost = false;

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(window.innerWidth * ratio));
    const height = Math.max(1, Math.round(window.innerHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
  }

  function clearTarget(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, waveWidth, waveHeight);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function ensureWaveTargets() {
    if (!waveProgram) return;
    const width = Math.max(64, Math.min(480, Math.round(canvas.width / 4)));
    const height = Math.max(36, Math.min(270, Math.round(canvas.height / 4)));
    if (width === waveWidth && height === waveHeight && waveTargets.length === 2) return;
    waveTargets.forEach((target) => {
      gl.deleteFramebuffer(target.framebuffer);
      gl.deleteTexture(target.texture);
    });
    waveWidth = width;
    waveHeight = height;
    waveTargets = [0, 1].map(() => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      const framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('GPU 波纹缓冲区不可用');
      return { texture, framebuffer };
    });
    waveTargets.forEach(clearTarget);
    waveRead = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function simulateWaves(now) {
    if (!waveProgram || (!rippleTrail && !drops.length && quietFrames > 180)) {
      simulationAccumulator = 0;
      lastSimulationTime = 0;
      return false;
    }
    if (!drops.length && wavePeak < WAVE_QUIET) {
      waveIdleFrames += 1;
      if (waveIdleFrames > 90) {
        simulationAccumulator = 0;
        lastSimulationTime = 0;
        return false;
      }
    } else {
      waveIdleFrames = 0;
    }
    ensureWaveTargets();
    if (!lastSimulationTime) lastSimulationTime = now;
    simulationAccumulator += Math.min(0.05, (now - lastSimulationTime) / 1000);
    lastSimulationTime = now;
    let steps = 0;
    while (simulationAccumulator >= simulationStep && steps < 6) {
      const write = 1 - waveRead;
      gl.bindFramebuffer(gl.FRAMEBUFFER, waveTargets[write].framebuffer);
      gl.viewport(0, 0, waveWidth, waveHeight);
      bindTriangle(waveProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, waveTargets[waveRead].texture);
      gl.uniform1i(waveUniforms.u_state, 0);
      gl.uniform2f(waveUniforms.u_texel, 1 / waveWidth, 1 / waveHeight);
      gl.uniform1f(waveUniforms.u_speed, 0.12 + trailSpeed / 100 * 0.34);
      const settle = now - lastDropAt > 900 ? 0.99 : 1;
      gl.uniform1f(waveUniforms.u_damping, (0.993 - trailSpeed / 100 * 0.006) * settle);
      gl.uniform1f(waveUniforms.u_strength, 0.04 + trailStrength / 100 * 0.34);
      gl.uniform1f(waveUniforms.u_radius, 0.000018 + trailDepth / 100 * 0.00024);
      gl.uniform1f(waveUniforms.u_aspect, waveWidth / waveHeight);
      const batch = drops.splice(0, 8);
      gl.uniform1i(waveUniforms.u_count, batch.length);
      if (batch.length) gl.uniform2fv(waveUniforms['u_drops[0]'], batch.flat());
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      waveRead = write;
      window.__INFINITY_GPU__.waveFrames += 1;
      simulationAccumulator -= simulationStep;
      steps += 1;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (rippleTrail) quietFrames = 0;
    else quietFrames += 1;
    return true;
  }

  const FLOAT_SELECTOR = '.card, .product-tile, .btn, h1, h2, h3, .lede, .repo-row, .mail-item, .chat-item, .stat';

  function markFloatTargets() {
    document.querySelectorAll(FLOAT_SELECTOR).forEach((node, index) => {
      if (node.classList.contains('wave-float') || node.parentElement?.closest('.wave-float')) return;
      if (node.closest('a, button, input, select, textarea, label, .switch, .segmented')) return;
      if (node.querySelector('a, button, input, select, textarea')) return;
      node.classList.add('wave-float');
      node.style.setProperty('--bob-delay', `${((index % 7) * -1.4).toFixed(1)}s`);
      node.style.setProperty('--bob-range', `${(1.1 + (index % 5) * 0.22).toFixed(2)}px`);
    });
  }

  function readWaveState() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, waveTargets[waveRead].framebuffer);
    gl.readPixels(0, 0, waveWidth, waveHeight, gl.RGBA, gl.FLOAT, waveReadback);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let peak = 0;
    for (let index = 0; index < waveReadback.length; index += 4) {
      const raw = waveReadback[index];
      const magnitude = raw < 0 ? -raw : raw;
      if (magnitude > peak) peak = magnitude;
      const value = Math.round(128 + Math.max(-1, Math.min(1, raw)) * 127);
      waveBytes[index] = value;
      waveBytes[index + 1] = value;
      waveBytes[index + 2] = value;
      waveBytes[index + 3] = 255;
    }
    wavePeak = peak;
    if (window.__INFINITY_GPU__) window.__INFINITY_GPU__.wavePeak = peak;
  }

  function renderWaterOverlay(upload = false) {
    if (!waterGl || !waterProgram || !waterTexture) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.round(window.innerWidth * ratio));
    const height = Math.max(1, Math.round(window.innerHeight * ratio));
    if (waterCanvas.width !== width || waterCanvas.height !== height) {
      waterCanvas.width = width;
      waterCanvas.height = height;
    }
    waterGl.viewport(0, 0, width, height);
    waterGl.clear(waterGl.COLOR_BUFFER_BIT);
    waterGl.useProgram(waterProgram);
    waterGl.activeTexture(waterGl.TEXTURE0);
    waterGl.bindTexture(waterGl.TEXTURE_2D, waterTexture);
    if (upload) waterGl.texImage2D(waterGl.TEXTURE_2D, 0, waterGl.RGBA8, waveWidth, waveHeight, 0, waterGl.RGBA, waterGl.UNSIGNED_BYTE, waveBytes);
    waterGl.uniform2f(waterUniforms.u_resolution, width, height);
    waterGl.uniform2f(waterUniforms.u_texel, 1 / waveWidth, 1 / waveHeight);
    waterGl.uniform1f(waterUniforms.u_depth, 0.35 + trailDepth / 100 * 1.3);
    waterGl.drawArrays(waterGl.TRIANGLES, 0, 3);
  }

  function clearWaterOverlay() {
    if (!waterGl || !waterProgram) return;
    waterGl.clear(waterGl.COLOR_BUFFER_BIT);
  }

  function draw(now) {
    frame = 0;
    if (contextLost || document.hidden) return;
    if (now - lastDraw < 15.5) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastDraw = now;
    resize();
    const hasWaves = simulateWaves(now);
    if (hasWaves) {
      readbackFrame += 1;
      const updated = readbackFrame % 3 === 0;
      if (updated) readWaveState();
      if (wavePeak < WAVE_QUIET && !drops.length) clearWaterOverlay();
      else renderWaterOverlay(updated);
    } else {
      clearWaterOverlay();
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    bindTriangle(program);
    gl.uniform2f(uniforms.u_resolution, canvas.width, canvas.height);
    gl.uniform1f(uniforms.u_time, motion ? now / 1000 : 0);
    gl.uniform3fv(uniforms.u_accent, hexToRgb(accent));
    gl.uniform1f(uniforms.u_dark, dark ? 1 : 0);
    gl.uniform2f(uniforms.u_pointer, pointerX, pointerY);
    gl.uniform1f(uniforms.u_pointer_strength, pointerStrength);
    gl.uniform1f(uniforms.u_pointer_radius, pointerRadius);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, hasWaves && waveTargets[waveRead] ? waveTargets[waveRead].texture : null);
    gl.uniform1i(uniforms.u_waves, 0);
    gl.uniform2f(uniforms.u_waveTexel, 1 / Math.max(1, waveWidth), 1 / Math.max(1, waveHeight));
    gl.uniform1f(uniforms.u_hasWaves, hasWaves ? 1 : 0);
    if (flashAmount > 0) {
      const elapsed = now - lastFlashAt;
      flashAmount = Math.max(0, 1 - elapsed / 520);
    }
    gl.uniform1f(uniforms.u_flash, flashAmount);
    gl.uniform1f(uniforms.u_waveDepth, 0.35 + trailDepth / 100 * 1.3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    frames += 1;
    window.__INFINITY_GPU__.frames = frames;
    if (motion || hasWaves) frame = requestAnimationFrame(draw);
  }

  function schedule() {
    if (!frame && !contextLost && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function update(options = {}) {
    accent = options.accent || accent;
    dark = Boolean(options.dark);
    motion = options.motion !== false;
    const wasTrail = rippleTrail;
    rippleTrail = Boolean(options.rippleTrail);
    trailStrength = Math.min(100, Math.max(0, Number(options.rippleTrailStrength) || 0));
    trailSpeed = Math.min(100, Math.max(0, Number(options.rippleTrailSpeed) || 0));
    trailDepth = Math.min(100, Math.max(0, Number(options.rippleTrailDepth) || 0));
    if (!rippleTrail) drops.length = 0;
    if (rippleTrail && !wasTrail) quietFrames = 0;
    const depth = Math.min(100, Math.max(0, Number(options.pointerDepthValue) || 0)) / 100;
    const light = Math.min(10, Math.max(1, Number(options.lightScale) || 1));
    pointerStrengthBase = options.light === false ? 0 : (options.pointerDepth ? 0.1 + depth * 0.34 : 0.06) * light;
    pointerStrength = pointerStrengthBase;
    pointerRadius = options.pointerDepth ? 0.035 + depth * 0.12 : 0.1;
    if (window.__INFINITY_GPU__) {
      window.__INFINITY_GPU__.pointerStrength = pointerStrength;
      window.__INFINITY_GPU__.pointerRadius = pointerRadius;
      window.__INFINITY_GPU__.rippleTrail = rippleTrail;
      window.__INFINITY_GPU__.trailStrength = trailStrength;
      window.__INFINITY_GPU__.trailSpeed = trailSpeed;
      window.__INFINITY_GPU__.trailDepth = trailDepth;
    }
    schedule();
  }

  function pointer(x, y) {
    // 着色器里的 p.y 是从上往下（1 - gl_FragCoord.y），指针坐标必须同向，否则光晕上下镜像。
    pointerX = Math.min(1, Math.max(0, x / Math.max(1, window.innerWidth)));
    pointerY = Math.min(1, Math.max(0, y / Math.max(1, window.innerHeight)));
    if (rippleTrail && waveProgram) {
      const now = performance.now();
      // 水波纹理的 uv.y 从屏幕底部起算，所以滴落点要取 1 - y。
      const dropY = 1 - pointerY;
      if (!lastDropAt) {
        lastDropAt = now;
        lastDropX = x;
        lastDropY = y;
        drops.push([pointerX, dropY]);
        window.__INFINITY_GPU__.waveDrops += 1;
        schedule();
        return;
      }
      const distance = Math.hypot(x - lastDropX, y - lastDropY);
      if (distance < 2.5 || (now - lastDropAt < 8 && distance < 10)) return;
      const count = Math.min(24, Math.max(1, Math.ceil(distance / 3)));
      for (let index = 1; index <= count; index += 1) {
        const ratio = index / count;
        drops.push([
          (lastDropX + (x - lastDropX) * ratio) / Math.max(1, window.innerWidth),
          1 - (lastDropY + (y - lastDropY) * ratio) / Math.max(1, window.innerHeight),
        ]);
      }
      if (drops.length > 64) drops.splice(0, drops.length - 64);
      waveIdleFrames = 0;
      lastDropAt = now;
      lastDropX = x;
      lastDropY = y;
      window.__INFINITY_GPU__.waveDrops += count;
    }
    if (window.__INFINITY_GPU__) {
      window.__INFINITY_GPU__.pointerX = pointerX;
      window.__INFINITY_GPU__.pointerY = pointerY;
    }
    restorePointer();
  }

  function flash(strength = 1) {
    flashAmount = Math.min(1, Math.max(0, strength));
    lastFlashAt = performance.now();
    schedule();
  }

  function burst(x, y, radiusPx = 10, count = 16) {
    if (!waveProgram) return;
    const cx = Math.min(1, Math.max(0, x / Math.max(1, window.innerWidth)));
    const cy = 1 - Math.min(1, Math.max(0, y / Math.max(1, window.innerHeight)));
    const rx = radiusPx / Math.max(1, window.innerWidth);
    const ry = radiusPx / Math.max(1, window.innerHeight);
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      drops.push([cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry]);
    }
    if (drops.length > 64) drops.splice(0, drops.length - 64);
    waveIdleFrames = 0;
    quietFrames = 0;
    lastDropAt = performance.now();
    schedule();
  }

  function resetPointer() {
    pointerStrength = 0;
    schedule();
  }

  // 指针回到页面时要把发光强度恢复，否则光晕会永久消失。
  function restorePointer() {
    if (pointerStrength < pointerStrengthBase) pointerStrength = pointerStrengthBase;
    schedule();
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    window.__INFINITY_GPU__ = { state: 'lost', renderer, waveSimulation: false };
  });
  canvas.addEventListener('webglcontextrestored', () => window.location.reload());
  window.addEventListener('resize', () => schedule(), { passive: true });
  window.setInterval(() => {
    markFloatTargets();
    if (rippleTrail) schedule();
  }, 1200);
  document.addEventListener('visibilitychange', schedule);
  document.documentElement.addEventListener('pointerleave', resetPointer, { passive: true });
  window.addEventListener('blur', resetPointer);
  document.body.prepend(canvas);
  markFloatTargets();
  update();
  return { update, pointer, burst, flash, resetPointer, canvas, waveSimulation: Boolean(waveProgram) };
}
