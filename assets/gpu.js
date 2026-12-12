const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform vec2 u_resolution;
uniform float u_time;
uniform vec3 u_accent;
uniform float u_dark;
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
  float vignette = smoothstep(0.35, 0.95, length(p - 0.5));
  color *= 1.0 - vignette * 0.035;
  outColor = vec4(color, 1.0);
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
    window.__INFINITY_GPU__ = { state: 'unavailable', renderer: 'WebGL 2 不可用' };
    return null;
  }

  let vertex;
  let fragment;
  let program;
  try {
    vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  } catch (error) {
    window.__INFINITY_GPU__ = { state: 'error', renderer: error.message };
    return null;
  }

  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniforms = Object.fromEntries(['u_resolution', 'u_time', 'u_accent', 'u_dark'].map((name) => [name, gl.getUniformLocation(program, name)]));
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const vendor = debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
  canvas.dataset.renderer = renderer;
  window.__INFINITY_GPU__ = { state: 'ready', renderer, vendor, frames: 0 };

  let accent = '#4f46e5';
  let dark = false;
  let motion = true;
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

  function draw(now) {
    frame = 0;
    if (contextLost || document.hidden) return;
    if (motion && now - lastDraw < 15.5) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastDraw = now;
    resize();
    gl.useProgram(program);
    gl.uniform2f(uniforms.u_resolution, canvas.width, canvas.height);
    gl.uniform1f(uniforms.u_time, motion ? now / 1000 : 0);
    gl.uniform3fv(uniforms.u_accent, hexToRgb(accent));
    gl.uniform1f(uniforms.u_dark, dark ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    frames += 1;
    window.__INFINITY_GPU__.frames = frames;
    if (motion) frame = requestAnimationFrame(draw);
  }

  function schedule() {
    if (!frame && !contextLost && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function update(options = {}) {
    accent = options.accent || accent;
    dark = Boolean(options.dark);
    motion = options.motion !== false;
    schedule();
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    cancelAnimationFrame(frame);
    frame = 0;
    window.__INFINITY_GPU__ = { state: 'lost', renderer };
  });
  canvas.addEventListener('webglcontextrestored', () => window.location.reload());
  window.addEventListener('resize', schedule, { passive: true });
  document.addEventListener('visibilitychange', schedule);
  document.body.prepend(canvas);
  update();
  return { update, canvas };
}
