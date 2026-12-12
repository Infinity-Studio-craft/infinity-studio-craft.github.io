// 登录 / 注册 / 在线验证 / 在线登录。

import { api, esc, navigate, toast, busy, refreshSession } from '../core.js';

const FLOWS = {
  infinity: { login: '/login', signup: '/signup', entry: '/account', label: 'Infinity' },
  mail: { login: '/mail/login', signup: '/mail/signup', entry: '/mail', label: 'Infinity Mail' },
  studio: { login: '/studio/login', signup: '/studio/signup', entry: '/studio', label: 'Infinity Studio' },
  server: { login: '/server/login', signup: '/server/signup', entry: '/server', label: 'Infinity Server' },
  infinityos: { login: '/infinityos/login', signup: '/infinityos/signup', entry: '/infinityos', label: 'InfinityOS' },
  ai: { login: '/ai/login', signup: '/ai/signup', entry: '/ai', label: 'InfinityAI' },
  platform: { login: '/ai/platform/login', signup: '/ai/platform/signup', entry: '/ai/platform/console', label: 'InfinityAI Platform' },
};

function resolveFlow(path) {
  for (const [key, config] of Object.entries(FLOWS)) {
    for (const mode of ['login', 'signup']) {
      const base = config[mode];
      if (path === base) return { key, config, mode, segments: [] };
      if (path.startsWith(`${base}/`)) {
        return { key, config, mode, segments: path.slice(base.length + 1).split('/').filter(Boolean) };
      }
    }
  }
  return null;
}

async function issueToken(kind) {
  const result = await api('/api/auth/token', { method: 'POST', body: { kind } });
  return result.data;
}

async function verifyToken(token, kind) {
  const result = await api(`/api/auth/verify?kind=${kind}&token=${encodeURIComponent(token)}`);
  return { status: result.status, ...result.data };
}

function beginTimer(path, seconds) {
  const key = `infinity.flow:${path}`;
  try {
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, String(Date.now()));
    return Number(sessionStorage.getItem(key));
  } catch {
    return Date.now();
  }
}

function clearTimer(path) {
  try { sessionStorage.removeItem(`infinity.flow:${path}`); } catch { /* 忽略 */ }
}

export async function authEntry(root, context) {
  const flow = resolveFlow(context.path);
  if (!flow) {
    root.innerHTML = '<div class="empty">页面不存在</div>';
    return;
  }
  const base = flow.config[flow.mode];
  const kind = flow.mode === 'login' ? 'login' : 'signup';
  const segments = flow.segments;
  const sub = segments[0] || '';
  const leaf = segments[1] || '';

  if (sub === 'oauth' || sub === 'ologin') return renderDelegate(root, context, flow, sub, leaf);
  if (sub === 'timeout') return renderTimeout(root, flow);
  if (sub === 'finish') return renderFinish(root, context, flow);

  let step = 1;
  if (sub.startsWith('step')) {
    const parsed = Number(sub.replace('step', ''));
    step = Number.isFinite(parsed) && parsed >= 1 && parsed <= 4 ? parsed : 1;
  }

  if (kind === 'login' && step === 1 && context.user && context.query.get('reauth') !== '1') {
    navigate(`${base}/finish?redirect=${encodeURIComponent(flow.config.entry)}`, { replace: true });
    return;
  }

  const token = context.query.get('token') || '';
  const timeoutParam = Number(context.query.get('timeout') || 0);
  const timeout = timeoutParam > 0 ? timeoutParam : kind === 'login' ? 600 : 900;

  if (!token) {
    root.innerHTML = '<div class="auth-card card center" style="padding:40px"><span class="muted small">载入中…</span></div>';
    try {
      const data = await issueToken(kind);
      const params = new URLSearchParams(context.query);
      params.set('token', data.token);
      params.set('timeout', String(data.ttl));
      navigate(`${context.path}?${params.toString()}`, { replace: true });
    } catch {
      root.innerHTML = '<div class="notice bad">无法打开登录页，请稍后重试。</div>';
    }
    return;
  }

  const check = await verifyToken(token, kind);
  if (!check.valid) {
    const { notFoundView } = await import('../core.js');
    root.innerHTML = notFoundView(context.path);
    return;
  }

  if (step > 1) {
    const started = beginTimer(base, timeout);
    if (Date.now() - started > timeout * 1000) {
      navigate(`${base}/timeout`);
      return;
    }
  }

  if (step === 1) return renderStep1(root, context, flow, { token, timeout, base, check });
  if (kind === 'login' && step === 2) return renderGithubGate(root, context, flow, base);
  if (kind === 'login' && step === 3) return renderLoginForm(root, context, flow, { token, base });
  if (kind === 'signup' && step === 2) return renderProvider(root, context, flow, { token, base });
  if (kind === 'signup' && step === 3) return renderSignupForm(root, context, flow, { token, base });
  return renderStepDone(root, flow, base);
}

/* ------------------------------------------------------------------ 骨架 */

function shell({ flow, step, title, description, body, footer }) {
  const labels = flow.mode === 'login' ? ['验证', '授权', '账号', '完成'] : ['验证', '方式', '创建', '完成'];
  return `<div class="auth-card">
    <div class="stepper">
      ${labels.map((label, index) => {
        const n = index + 1;
        const cls = n === step ? 'active' : n < step ? 'done' : '';
        return `<div class="step-dot ${cls}"><span class="n">${n < step ? '✓' : n}</span><span>${esc(label)}</span></div>`;
      }).join('')}
    </div>
    <div class="card stack">
      <div class="auth-head">
        <div class="eyebrow">${esc(flow.config.label)} · ${flow.mode === 'login' ? '登录' : '注册'}</div>
        <h1>${esc(title)}</h1>
        ${description ? `<p class="muted small" style="margin:0">${esc(description)}</p>` : ''}
      </div>
      ${body}
      ${footer || ''}
    </div>
  </div>`;
}

function stepUrl(base, step, context) {
  const params = new URLSearchParams(context.query);
  return `${base}/step${step}?${params.toString()}`;
}

/* ------------------------------------------------------------------ 四步 */

function renderStep1(root, context, flow, { base }) {
  root.innerHTML = shell({
    flow,
    step: 1,
    title: '继续',
    body: `<a class="btn primary block" href="${stepUrl(base, 2, context)}">继续</a>`,
  });
}

function renderGithubGate(root, context, flow, base) {
  root.innerHTML = shell({
    flow,
    step: 2,
    title: '使用 GitHub 继续',
    body: `<button class="btn primary block" id="authorize">继续</button>
      <a class="btn ghost block" href="${base}/step1?${context.query.toString()}">返回</a>`,
  });
  root.querySelector('#authorize').addEventListener('click', () => {
    navigate(stepUrl(base, 3, context));
  });
}

function githubBlock(mode) {
  return `<div class="stack" id="gh-panel" style="gap:8px">
    <label class="field"><span class="required">GitHub 访问令牌</span><input name="gh_token" placeholder="ghp_… 或 github_pat_…" autocomplete="off"></label>
    <div class="row"><button class="btn primary" type="button" id="gh-verify">使用 GitHub ${mode === 'signup' ? '创建' : '登录'}</button>
      <span class="small faint">在 GitHub 设置里创建只读令牌即可</span></div>
    <div id="gh-result"></div>
  </div>`;
}

function bindGithub(root, context, flow, { gate, mode }) {
  const button = root.querySelector('#gh-verify');
  if (!button) return;
  const result = root.querySelector('#gh-result');
  button.addEventListener('click', async () => {
    const token = root.querySelector('input[name=gh_token]').value.trim();
    const code = (root.querySelector('input[name=code]') || {}).value || '';
    if (!token) { result.innerHTML = '<div class="notice warn">请先填入令牌。</div>'; return; }
    await busy(button, async () => {
      const response = await api('/api/auth/github/verify', {
        method: 'POST',
        body: { gate, gh_token: token, mode, code, product: flow.key },
      }).catch((error) => ({ status: error.status || 0, data: error.data }));
      if (response.status === 401) {
        result.innerHTML = '<div class="notice bad">令牌无效或已过期。</div>';
        return;
      }
      if (response.status === 409) {
        result.innerHTML = '<div class="notice warn">该 GitHub 账号对应的用户名已被占用。</div>';
        return;
      }
      if (response.status === 428) {
        const field = root.querySelector('#code-field');
        if (field) { field.hidden = false; field.querySelector('input').focus(); }
        result.innerHTML = '<div class="notice warn">该账号开启了两步验证，请填入验证码后再试。</div>';
        return;
      }
      if (response.status === 404) {
        const { notFoundView } = await import('../core.js');
        root.innerHTML = notFoundView(context.path);
        return;
      }
      if (!response.ok) {
        result.innerHTML = `<div class="notice warn">${esc((response.data && response.data.message) || '验证失败')}</div>`;
        return;
      }
      await refreshSession();
      clearTimer(flow.config[flow.mode]);
      navigate(`${flow.config[flow.mode]}/finish?redirect=${encodeURIComponent(flow.config.entry)}`);
    });
  });
}

function renderLoginForm(root, context, flow, { token, base }) {
  root.innerHTML = shell({
    flow,
    step: 3,
    title: '登录',
    body: `<form class="stack" id="cred-form">
      <label class="field"><span class="required">用户名</span><input name="username" autocomplete="username" required></label>
      <label class="field"><span class="required">密码</span><input name="password" type="password" autocomplete="current-password" required></label>
      <label class="field" id="code-field" hidden><span>两步验证码或恢复码</span><input name="code" autocomplete="one-time-code" placeholder="6 位数字，或恢复码"></label>
      <button class="btn primary" type="submit">登录</button>
      <div class="row"><span class="small faint">或</span></div>
      ${githubBlock('login')}
      <div id="cred-result"></div>
    </form>`,
  });

  const form = root.querySelector('#cred-form');
  const result = root.querySelector('#cred-result');
  const codeField = root.querySelector('#code-field');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    await busy(form.querySelector('button[type=submit]'), async () => {
      const response = await api('/api/auth/login', {
        method: 'POST',
        body: {
          token,
          username: data.get('username'),
          password: data.get('password'),
          code: data.get('code'),
          product: flow.key === 'infinity' ? 'infinity' : flow.key,
        },
      }).catch((error) => ({ status: error.status || 0, data: error.data }));

      if (response.status === 409 && response.data && response.data.error_code === 'PROVIDER_REQUIRED') {
        result.innerHTML = `<div class="notice">该账号使用 ${esc(response.data.provider || '第三方')} 登录，请在上方用 GitHub 继续。</div>`;
        return;
      }
      if (response.status === 428) {
        codeField.hidden = false;
        codeField.querySelector('input').focus();
        result.innerHTML = `<div class="notice warn">${esc((response.data && response.data.message) || '需要两步验证码')}</div>`;
        return;
      }
      if (response.status === 513) {
        result.innerHTML = '<div class="notice bad">用户名或密码不正确。</div>';
        return;
      }
      if (response.status === 404) {
        const { notFoundView } = await import('../core.js');
        root.innerHTML = notFoundView(context.path);
        return;
      }
      if (!response.ok) {
        result.innerHTML = `<div class="notice warn">${esc((response.data && response.data.message) || '登录失败')}</div>`;
        return;
      }
      await refreshSession();
      clearTimer(base);
      const redirect = context.query.get('redirect');
      navigate(`${base}/finish?redirect=${encodeURIComponent(redirect || flow.config.entry)}`);
    });
  });

  bindGithub(root, context, flow, { gate: token, mode: 'login' });
}

function renderStepDone(root, flow, base) {
  root.innerHTML = shell({
    flow,
    step: 4,
    title: '完成',
    body: `<a class="btn primary block" href="${base}/finish?redirect=${encodeURIComponent(flow.config.entry)}">完成</a>`,
  });
}

function renderProvider(root, context, flow, { token, base }) {
  root.innerHTML = shell({
    flow,
    step: 2,
    title: '注册方式',
    body: `<button class="btn primary block" id="github">GitHub</button>
      <button class="btn block" id="microsoft">Microsoft</button>
      <a class="btn ghost block" href="${base}/step1?${context.query.toString()}">返回</a>`,
  });
  root.querySelector('#github').addEventListener('click', () => navigate(stepUrl(base, 3, context)));
  root.querySelector('#microsoft').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/auth/signup', { method: 'POST', body: { token, provider: 'microsoft' } }).catch((error) => ({ status: error.status || 0 }));
      if (response.status === 239) {
        const { modal } = await import('../core.js');
        modal({
          title: 'Microsoft',
          body: '<p class="small muted" style="margin:0">该方式需要额外验证，请改用 GitHub 继续。</p>',
          actions: [{ label: '知道了', kind: 'primary' }],
        });
        return;
      }
      toast('暂时不可用', 'bad');
    });
  });
}

function renderSignupForm(root, context, flow, { token, base }) {
  root.innerHTML = shell({
    flow,
    step: 3,
    title: '创建账号',
    body: `${githubBlock('signup')}
      <hr>
      <form class="stack" id="signup-form">
        <label class="field"><span class="required">用户名</span><input name="username" required minlength="3" maxlength="32" placeholder="3-32 位"></label>
        <label class="field"><span class="required">邮箱</span><input name="email" type="email" required placeholder="you@example.com"></label>
        <label class="field"><span class="required">密码</span><input name="password" type="password" required minlength="8" placeholder="至少 8 位"></label>
        <label class="field"><span>显示名称</span><input name="display_name" placeholder="可选"></label>
        <button class="btn" type="submit">用用户名创建</button>
        <div id="signup-result"></div>
      </form>`,
  });

  const form = root.querySelector('#signup-form');
  const result = root.querySelector('#signup-result');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    await busy(form.querySelector('button[type=submit]'), async () => {
      const response = await api('/api/auth/signup', {
        method: 'POST',
        body: {
          token,
          provider: 'github',
          product: flow.key,
          username: data.get('username'),
          email: data.get('email'),
          password: data.get('password'),
          display_name: data.get('display_name'),
        },
      }).catch((error) => ({ status: error.status || 0, data: error.data }));

      if (response.status === 404) {
        const { notFoundView } = await import('../core.js');
        root.innerHTML = notFoundView(context.path);
        return;
      }
      if (!response.ok) {
        const message = response.status === 409 ? '这个用户名已经被占用' : response.status === 422 ? '请检查用户名、邮箱与密码' : '注册失败';
        result.innerHTML = `<div class="notice bad">${esc(message)}</div>`;
        return;
      }
      await refreshSession();
      clearTimer(base);
      navigate(`${base}/finish?redirect=${encodeURIComponent(flow.config.entry)}`);
    });
  });

  bindGithub(root, context, flow, { gate: token, mode: 'signup' });
}

/* --------------------------------------------------------------- 子流程 */

async function renderDelegate(root, context, flow, kind, leaf) {
  const base = `${flow.config.login}/${kind}`;
  const token = context.query.get('token') || '';
  const redirect = context.query.get('redirecturl') || '';
  const auther = context.query.get('auther') || 'Infinity';
  const from = context.query.get('from') || '';
  const timeout = Number(context.query.get('timeout') || 600);
  const stepMatch = /^step(\d)$/.exec(leaf || '');
  const step = stepMatch ? Number(stepMatch[1]) : 0;

  if (!token) {
    const data = await issueToken('login');
    const params = new URLSearchParams(context.query);
    params.set('token', data.token);
    params.set('timeout', String(data.ttl));
    navigate(`${base}?${params.toString()}`, { replace: true });
    return;
  }

  const check = await verifyToken(token, 'login');
  if (!check.valid) {
    const { notFoundView } = await import('../core.js');
    root.innerHTML = notFoundView(context.path);
    return;
  }

  if (leaf === 'timeout') {
    root.innerHTML = `<div class="auth-card card stack center">
      <h1 style="font-size:24px">超时</h1>
      <p class="muted small">请重新发起。</p>
      <a class="btn primary" href="${base}">重新开始</a>
    </div>`;
    return;
  }

  if (leaf === 'finish') {
    root.innerHTML = `<div class="auth-card card stack center">
      <div style="font-size:40px">✓</div>
      <h1 style="font-size:24px">完成</h1>
      ${redirect ? `<a class="btn primary" href="${esc(redirect)}">返回 ${esc(hostOf(redirect))}</a>` : '<a class="btn" href="/">回到主页</a>'}
    </div>`;
    return;
  }

  if (kind === 'ologin' && !context.user) {
    root.innerHTML = `<div class="auth-card card stack">
      <div class="eyebrow">在线登录</div>
      <h1 style="font-size:22px">${esc(auther)}</h1>
      <form id="ologin" class="stack">
        <label class="field"><span class="required">用户名</span><input name="username" required autocomplete="username"></label>
        <label class="field"><span class="required">密码</span><input name="password" type="password" required autocomplete="current-password"></label>
        <label class="field"><span>两步验证码或恢复码</span><input name="code" autocomplete="one-time-code" placeholder="6 位数字，或恢复码"></label>
        <button class="btn primary" type="submit">登录</button>
        <div id="ologin-result"></div>
      </form>
    </div>`;
    root.querySelector('#ologin').addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      await busy(event.currentTarget.querySelector('button'), async () => {
        const response = await api('/api/auth/login', {
          method: 'POST',
          body: { token, username: data.get('username'), password: data.get('password'), product: 'infinity' },
        }).catch((error) => ({ status: error.status || 0 }));
        if (response.status === 513) {
          root.querySelector('#ologin-result').innerHTML = '<div class="notice bad">用户名或密码不正确。</div>';
          return;
        }
        if (!response.ok) {
          root.querySelector('#ologin-result').innerHTML = '<div class="notice warn">登录失败</div>';
          return;
        }
        await refreshSession();
        navigate(`${base}/step2?${context.query.toString()}`);
      });
    });
    return;
  }

  if (step === 1 || step === 2) {
    root.innerHTML = `<div class="auth-card card stack">
      <div class="eyebrow">${kind === 'oauth' ? '在线验证' : '在线登录'}</div>
      <h1 style="font-size:22px">${esc(auther)}</h1>
      <dl class="kv">
        <dt>来源</dt><dd class="mono small">${esc(hostOf(from) || '—')}</dd>
        <dt>完成后</dt><dd class="mono small">${esc(hostOf(redirect) || '留在本站')}</dd>
      </dl>
      <div class="row"><button class="btn primary" id="approve">允许</button><button class="btn ghost" id="deny">拒绝</button></div>
    </div>`;
    const go = (status) => {
      if (redirect) {
        const url = new URL(redirect);
        url.searchParams.set('token', token);
        url.searchParams.set('auther', auther);
        url.searchParams.set('status', status);
        location.href = url.toString();
        return;
      }
      navigate(`${base}/finish?${context.query.toString()}`);
    };
    root.querySelector('#approve').addEventListener('click', () => go('approved'));
    root.querySelector('#deny').addEventListener('click', () => go('denied'));
    const started = beginTimer(base, timeout);
    if (Date.now() - started > timeout * 1000) navigate(`${base}/timeout`);
    return;
  }

  root.innerHTML = `<div class="auth-card card stack">
    <div class="eyebrow">${kind === 'oauth' ? '在线验证' : '在线登录'}</div>
    <h1 style="font-size:22px">${esc(auther)}</h1>
    <dl class="kv">
      <dt>来源</dt><dd class="mono small">${esc(hostOf(from) || '—')}</dd>
      <dt>完成后</dt><dd class="mono small">${esc(hostOf(redirect) || '留在本站')}</dd>
    </dl>
    <a class="btn primary" href="${base}/step2?${context.query.toString()}">继续</a>
  </div>`;
}

function hostOf(url) {
  if (!url) return '';
  try { return new URL(url, location.origin).host; } catch { return url; }
}

/* -------------------------------------------------------------- 超时 / 完成 */

function renderTimeout(root, flow) {
  const base = flow.config[flow.mode];
  root.innerHTML = `<div class="auth-card card stack center">
    <h1 style="font-size:24px">${flow.mode === 'login' ? '登录' : '注册'}超时</h1>
    <a class="btn primary" href="${base}">重新开始</a>
  </div>`;
  document.title = '超时 · Infinity';
}

function renderFinish(root, context, flow) {
  const base = flow.config[flow.mode];
  const redirect = context.query.get('redirect') || flow.config.entry;
  const safe = redirect.startsWith('/') ? redirect : flow.config.entry;
  root.innerHTML = `<div class="auth-card card stack center">
    <div style="font-size:44px">✓</div>
    <h1 style="font-size:24px">${flow.mode === 'login' ? '已登录' : '账号已创建'}</h1>
    <a class="btn primary" href="${esc(safe)}">继续</a>
  </div>`;
  clearTimer(base);
  document.title = '完成 · Infinity';
}
