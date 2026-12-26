// 登录 / 注册 / 在线验证 / 在线登录。

import { api, esc, navigate, toast, busy, refreshSession } from '../core.js';
import * as oauth from '../oauth.js';
import { passwordCheck, passwordRuleList } from '../password.js';

const FLOWS = {
  infinity: { login: '/login', signup: '/signup', entry: '/account', label: 'Infinity' },
  mail: { login: '/mail/login', signup: '/mail/signup', entry: '/mail', label: 'Infinity Mail' },
  studio: { login: '/studio/login', signup: '/studio/signup', entry: '/studio', label: 'Infinity Studio' },
  infinityos: { login: '/infinityos/login', signup: '/infinityos/signup', entry: '/infinityos', label: 'InfinityOS' },
  ai: { login: '/ai/login', signup: '/ai/signup', entry: '/ai', label: 'InfinityAI' },
  platform: { login: '/ai/platform/login', signup: '/ai/platform/signup', entry: '/ai/platform/console', label: 'InfinityAI Platform' },
  arc: { login: '/arc/login', signup: '/arc/signup', entry: '/arc/console', label: 'Arc Cloud' },
  arcconsole: { login: '/arc/console/login', signup: '/arc/console/signup', entry: '/arc/console', label: 'Arc Cloud 控制台' },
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

function flowKey(base, token) {
  return `infinity.flow:${base}:${token}`;
}

function beginTimer(key, startAt) {
  try {
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, String(startAt || Date.now()));
    return Number(sessionStorage.getItem(key));
  } catch {
    return startAt || Date.now();
  }
}

// 倒计时只属于当前步骤；离开页面或完成登录后必须停掉，否则到期会把已完成的页面顶成超时页。
let countdownTimer = 0;

function stopCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = 0;
  }
}

function clearFlowTimers(base) {
  try {
    Object.keys(sessionStorage).forEach((name) => {
      if (name.startsWith(`infinity.flow:${base}:`)) sessionStorage.removeItem(name);
    });
  } catch { /* 忽略 */ }
}

export async function authEntry(root, context) {
  stopCountdown();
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

  if (flow.mode === 'signup' && flow.key !== 'infinity' && !sub) {
    navigate(`/signup?redirect=${encodeURIComponent(flow.config.entry)}`, { replace: true });
    return;
  }
  if (sub === 'oauth2' && leaf === 'callback') return handleCallback(root, context);
  if (sub === 'oauth' || sub === 'ologin') return renderDelegate(root, context, flow, sub, leaf);
  if (sub === 'timeout') return renderTimeout(root, flow);
  if (sub === 'finish') return renderFinish(root, context, flow);

  let step = 1;
  if (sub.startsWith('step')) {
    const parsed = Number(sub.replace('step', ''));
    step = Number.isFinite(parsed) && parsed >= 1 && parsed <= 4 ? parsed : 1;
  }

  // 已经登录过的人不需要再走一遍 Infinity OAuth（除非明确要求重新验证或在绑定身份）。
  if (context.user && context.query.get('reauth') !== '1' && !flow.segments.includes('bind')) {
    navigate(flow.config.entry, { replace: true });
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
    if (check.reason === 'expired') {
      navigate(`${base}/timeout`, { replace: true });
      return;
    }
    const { notFoundView } = await import('../core.js');
    root.innerHTML = notFoundView(context.path);
    return;
  }

  if (step > 1) {
    const started = beginTimer(flowKey(base, token), check.issued_at);
    if (Date.now() - started > timeout * 1000) {
      navigate(`${base}/timeout`);
      return;
    }
  }

  if (step === 1) {
    beginTimer(flowKey(base, token), check.issued_at);
    return renderStep1(root, context, flow, { token, timeout, base, check });
  }
  if (kind === 'login' && step === 2) return renderGithubGate(root, context, flow, base);
  if (kind === 'login' && step === 3 && flow.key !== 'infinity') return renderGithubGate(root, context, flow, base);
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
        <div class="eyebrow">${esc(flow.config.label)} · Infinity OAuth ${flow.mode === 'login' ? '登录' : '注册'}</div>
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

function renderStep1(root, context, flow, { token, timeout, base, check }) {
  root.innerHTML = shell({
    flow,
    step: 1,
    title: 'Infinity OAuth',
    
    body: `<a class="btn primary block" href="${stepUrl(base, 2, context)}">使用 Infinity 账号继续</a>
      <div class="small faint center" id="countdown"></div>`,
  });

  const issued = Number(check && check.issued_at ? check.issued_at : Date.now());
  const tick = () => {
    const node = root.querySelector('#countdown');
    if (!node || !node.isConnected) {
      stopCountdown();
      return;
    }
    const left = Math.max(0, timeout - Math.round((Date.now() - issued) / 1000));
    node.textContent = `链接有效期 ${left} 秒`;
    if (left > 0) return;
    stopCountdown();
    // 已经登录或已经离开这个步骤时不再跳到超时页。
    if (context.user) return;
    navigate(`${base}/timeout`);
  };
  stopCountdown();
  countdownTimer = setInterval(tick, 1000);
  tick();
}

function ssoProduct(key) {
  if (key === 'platform') return 'ai';
  if (key === 'arcconsole') return 'arc';
  return key;
}

function isStaticSite() {
  return Boolean(typeof window !== 'undefined' && window.__INFINITY_STATIC__);
}

function renderGithubGate(root, context, flow, base) {
  root.innerHTML = shell({
    flow,
    step: 2,
    title: '授权 Infinity OAuth',
    description: `${flow.config.label} 使用 Infinity 账号登录。`,
    body: `<button class="btn primary block" id="authorize">授权并继续</button>
      <a class="btn ghost block" href="${base}/step1?${context.query.toString()}">返回</a>`,
  });
  const button = root.querySelector('#authorize');
  const note = document.createElement('div');
  note.className = 'notice bad';
  note.hidden = true;
  button.after(note);
  button.addEventListener('click', () => {
    if (flow.key === 'infinity') {
      navigate(stepUrl(base, 3, context));
      return;
    }
    busy(button, async () => {
      const product = ssoProduct(flow.key);
      const redirect = context.query.get('redirect') || flow.config.entry;
      if (!isStaticSite()) {
        window.location.assign(`/api/oauth/infinity/start?product=${encodeURIComponent(product)}&redirect=${encodeURIComponent(redirect)}`);
        return;
      }
      const result = await api('/api/auth/sso', { method: 'POST', body: { product } }).catch((error) => ({ status: error.status || 0, data: error.data }));
      if (result.ok) {
        await refreshSession();
        clearFlowTimers(base);
        navigate(`${base}/finish?redirect=${encodeURIComponent(redirect)}`);
        return;
      }
      if (result.status === 401) {
        navigate(`/login?redirect=${encodeURIComponent(context.path)}`);
        return;
      }
      note.hidden = false;
      note.textContent = (result.data && result.data.message) || '无法完成 Infinity 授权，请重试。';
    });
  });
}

async function handleCallback(root, context) {
  root.innerHTML = '<div class="auth-card card center" style="padding:40px"><span class="muted small">正在完成登录…</span></div>';
  const failure = (text, base) => {
    root.innerHTML = `<div class="auth-card card stack center">
      <h1 style="font-size:20px">登录未完成</h1>
      <p class="muted small">${esc(text)}</p>
      ${base ? `<a class="btn primary" href="${esc(base)}">重新开始</a>` : '<a class="btn primary" href="/login">重新开始</a>'}
    </div>`;
  };
  if (context.query.get('error')) return failure('第三方返回了错误。', null);
  const result = await oauth.complete(context.query.get('code'), context.query.get('state')).catch(() => ({ ok: false, reason: 'network' }));
  if (!result.ok) return failure(result.reason === 'state' ? '状态校验失败，请重新发起。' : '无法完成第三方校验。', null);

  const record = result.record;
  const product = record.base.startsWith('/mail') ? 'mail'
    : record.base.startsWith('/studio') ? 'studio'
      : record.base.startsWith('/ai/platform') ? 'platform'
        : record.base.startsWith('/ai') ? 'ai'
          : record.base.startsWith('/infinityos') ? 'infinityos'
            : 'infinity';

  const response = await api('/api/auth/provider', {
    method: 'POST',
    body: { provider: record.provider, profile: result.profile, gate: record.gate, mode: record.mode || 'login', product },
  }).catch((error) => ({ status: error.status || 0, data: error.data }));

  if (response.status === 428) {
    root.innerHTML = `<div class="auth-card card stack">
      <h1 style="font-size:20px">需要两步验证</h1>
      <p class="muted small">该账号开启了两步验证，请回到登录页用验证码完成。</p>
      <a class="btn primary" href="${esc(record.base)}">回到登录页</a>
    </div>`;
    return;
  }
  if (response.status === 409) return failure('该用户名已被占用。', record.base);
  if (response.status === 404) return failure('链接已失效，请重新发起。', record.base);
  if (!response.ok) return failure('登录失败。', record.base);

  await refreshSession();
  navigate(`${record.base}/finish?redirect=${encodeURIComponent(record.entry || '/')}`);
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
      <div id="cred-result"></div>
    </form>`,
  });

  const form = root.querySelector('#cred-form');
  const result = root.querySelector('#cred-result');
  const codeField = root.querySelector('#code-field');
  let ticket = '';

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    await busy(form.querySelector('button[type=submit]'), async () => {
      if (ticket) {
        const second = await api('/api/auth/login/2fa', {
          method: 'POST',
          body: { ticket, code: data.get('code'), product: flow.key === 'infinity' ? 'infinity' : flow.key },
        }).catch((error) => ({ status: error.status || 0, data: error.data }));
        if (!second.ok) {
          result.innerHTML = `<div class="notice bad">${esc((second.data && second.data.message) || '验证码不正确')}</div>`;
          return;
        }
        await refreshSession();
        clearFlowTimers(base);
        const redirect = context.query.get('redirect');
        navigate(`${base}/finish?redirect=${encodeURIComponent(redirect || flow.config.entry)}`);
        return;
      }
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

      if (response.ok && response.data && response.data.two_factor_required) {
        ticket = response.data.ticket;
        codeField.hidden = false;
        codeField.querySelector('input').focus();
        form.querySelector('input[name=password]').closest('label').hidden = true;
        form.querySelector('input[name=username]').closest('label').hidden = true;
        result.innerHTML = `<div class="notice">密码正确，请输入两步验证码或恢复码。</div>`;
        return;
      }
      if (response.status === 409 && response.data && response.data.error_code === 'PROVIDER_REQUIRED') {
        result.innerHTML = `<div class="notice">该账号还没有 Infinity 密码，请先在「我的账号 → 身份」里添加。</div>`;
        return;
      }
      if (response.status === 428) {
        codeField.hidden = false;
        codeField.querySelector('input').focus();
        result.innerHTML = `<div class="notice warn">${esc((response.data && response.data.message) || '需要两步验证码')}</div>`;
        return;
      }
      if (response.status === 423 && response.data && response.data.error_code === 'ACCOUNT_SUSPENDED') {
        const suspendedName = esc(response.data.username || '');
        result.innerHTML = `<div class="notice warn">该账号已停用。恢复登录需要：密码 + 完整用户名 + 两步验证码（如已开启）。</div>
          <div class="stack" style="gap:8px;margin-top:10px">
            <label class="field"><span>确认完整用户名</span><input id="resume-confirm" placeholder="${suspendedName}"></label>
            <label class="field"><span>两步验证码 / 恢复码</span><input id="resume-code" inputmode="numeric" autocomplete="one-time-code"></label>
            <button class="btn sm primary" type="button" id="resume-btn">验证并恢复登录</button>
          </div>`;
        result.querySelector('#resume-btn').addEventListener('click', async () => {
          const restore = await api('/api/account/restore', {
            method: 'POST',
            body: {
              username: response.data.username,
              password: data.get('password'),
              confirm: result.querySelector('#resume-confirm').value,
              code: result.querySelector('#resume-code').value,
            },
          }).catch((error) => ({ status: error.status || 0, data: error.data }));
          if (!restore.ok) {
            result.insertAdjacentHTML('beforeend', `<div class="notice bad">${esc((restore.data && restore.data.message) || '恢复失败')}</div>`);
            return;
          }
          await refreshSession();
          rememberAccountName(String(data.get('username') || '').trim().toLowerCase());
          clearFlowTimers(base);
          const redirect = context.query.get('redirect');
          navigate(`${base}/finish?redirect=${encodeURIComponent(redirect || flow.config.entry)}`);
        });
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
      rememberAccountName(String(data.get('username') || '').trim().toLowerCase());
      clearFlowTimers(base);
      const redirect = context.query.get('redirect');
      navigate(`${base}/finish?redirect=${encodeURIComponent(redirect || flow.config.entry)}`);
    });
  });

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
    title: 'Infinity OAuth 注册',
    
    body: `<button class="btn primary block" id="local">用 Infinity 通行证创建</button>
      <a class="btn ghost block" href="${base}/step1?${context.query.toString()}">返回</a>`,
  });
  root.querySelector('#local').addEventListener('click', () => navigate(stepUrl(base, 3, context)));
}

function renderSignupForm(root, context, flow, { token, base }) {
  root.innerHTML = shell({
    flow,
    step: 3,
    title: '创建账号',
    body: `<form class="stack" id="signup-form" novalidate>
        <label class="field"><span class="required">用户名</span><input name="username" required minlength="3" maxlength="32" autocomplete="username"></label>
        <label class="field"><span>显示名称</span><input name="display_name"></label>
        <label class="field"><span class="required">邮箱</span><input name="email" type="email" required autocomplete="email"></label>
        <label class="field"><span>出生日期</span><input name="birthday" type="date"><span class="tiny faint">可选，只用于密码校验，不写入公开资料</span></label>
        <label class="field"><span class="required">密码</span><input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
        <div class="pw-rules" id="pw-rules"></div>
        <button class="btn" type="submit">用用户名创建</button>
        <div id="signup-result"></div>
      </form>`,
  });

  const form = root.querySelector('#signup-form');
  const result = root.querySelector('#signup-result');
  const rulesHost = root.querySelector('#pw-rules');
  const birthday = form.elements.birthday;
  const today = new Date();
  const max = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  birthday.max = max;

  const evaluate = () => passwordCheck(form.elements.password.value, {
    username: form.elements.username.value,
    displayName: form.elements.display_name.value,
    birthday: form.elements.birthday.value,
    locale: navigator.language || 'zh-CN',
  });

  const paintRules = () => {
    const check = evaluate();
    const typed = form.elements.password.value.length > 0;
    const issueOf = (code) => check.issues.find((issue) => issue.code === code);
    const rows = passwordRuleList().map((rule) => {
      const issue = issueOf(rule.code);
      const done = typed && !issue;
      return `<div class="pw-rule ${typed ? (issue ? 'bad' : 'ok') : ''}">
        <span class="pw-mark">${done ? '✓' : '·'}</span>
        <span>${esc(rule.label)}${typed && issue ? ` — ${esc(issue.message)}` : ''}</span>
      </div>`;
    });
    rulesHost.innerHTML = rows.join('');
  };

  ['input', 'change'].forEach((name) => form.addEventListener(name, paintRules));
  paintRules();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const check = evaluate();
    if (!check.ok) {
      result.innerHTML = `<div class="notice bad">${check.issues.map((issue) => esc(issue.message)).join('；')}</div>`;
      paintRules();
      return;
    }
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
          birthday: data.get('birthday'),
          locale: navigator.language || 'zh-CN',
        },
      }).catch((error) => ({ status: error.status || 0, data: error.data }));

      if (response.status === 404) {
        const { notFoundView } = await import('../core.js');
        root.innerHTML = notFoundView(context.path);
        return;
      }
      if (!response.ok) {
        const data = response.data || {};
        const message = response.status === 409 ? '这个用户名已经被占用'
          : response.status === 422 ? (data.message || '请检查用户名、邮箱与密码')
            : '注册失败';
        result.innerHTML = `<div class="notice bad">${esc(message)}</div>`;
        return;
      }
      await refreshSession();
      rememberAccountName(String(data.get('username') || '').trim().toLowerCase());
      clearFlowTimers(base);
      navigate(`${base}/finish?redirect=${encodeURIComponent(flow.config.entry)}`);
    });
  });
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
    if (check.reason === 'expired') {
      navigate(`${base}/timeout`, { replace: true });
      return;
    }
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
          body: { token, username: data.get('username'), password: data.get('password'), code: data.get('code'), product: 'infinity' },
        }).catch((error) => ({ status: error.status || 0, data: error.data }));
        if (response.status === 513) {
          root.querySelector('#ologin-result').innerHTML = '<div class="notice bad">用户名或密码不正确。</div>';
          return;
        }
        if (response.status === 428) {
          root.querySelector('#ologin-result').innerHTML = `<div class="notice warn">${esc((response.data && response.data.message) || '需要两步验证码')}</div>`;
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
    const started = beginTimer(flowKey(base, token), check.issued_at);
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
  stopCountdown();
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
  clearFlowTimers(base);
  document.title = '完成 · Infinity';
}
