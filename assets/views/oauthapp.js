// Infinity OAuth：开发者应用管理 + 授权同意页。

import { api, esc, navigate, toast, busy, requireUser } from '../core.js';

const AUTHORIZE_BASE = '/api/oauth/authorize';
const SCOPE_LABEL = { profile: '用户名与显示名称', email: '邮箱地址' };

function copyText(value) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(value).then(() => toast('已复制', 'good')).catch(() => toast('复制失败', 'bad'));
    return;
  }
  toast('浏览器不允许复制', 'bad');
}

function secretNotice(payload) {
  return `<div class="notice warn stack" style="gap:6px">
    <strong>client_secret 只显示这一次</strong>
    <code class="mono small" style="word-break:break-all">${esc(payload.client_secret)}</code>
    <span class="tiny faint">client_id：<span class="mono">${esc(payload.app.client_id)}</span></span>
    <button class="btn sm" type="button" data-copy="${esc(payload.client_secret)}">复制密钥</button>
  </div>`;
}

export function paintOAuthApps(host) {
  host.innerHTML = `
    <div class="stack">
      <div class="card stack">
        <div class="row space-between">
          <div>
            <div class="eyebrow">Infinity OAuth</div>
            <h2 style="margin:4px 0 0;font-size:18px">OAuth 应用</h2>
          </div>
          <span class="small faint">授权码有效期 10 分钟 · 访问令牌 1 小时</span>
        </div>
        <form class="stack" id="app-form">
          <label class="field"><span class="required">应用名称</span><input name="name" required maxlength="48" placeholder="例如 我的笔记"></label>
          <label class="field"><span class="required">回调地址</span><textarea name="redirect_uris" rows="2" placeholder="https://example.com/callback，多个用换行或空格分隔"></textarea></label>
          <button class="btn primary" type="submit">创建应用</button>
          <div id="app-result"></div>
        </form>
      </div>
      <div class="card" style="padding:0;overflow:auto" id="app-list"></div>
      <div class="card stack">
        <div class="eyebrow">接口</div>
        <table><thead><tr><th>方法</th><th>路径</th><th>用途</th></tr></thead><tbody>
          <tr><td class="mono">GET</td><td class="mono">/api/oauth/authorize</td><td>授权页：client_id、redirect_uri、state、scope</td></tr>
          <tr><td class="mono">POST</td><td class="mono">/api/oauth/authorize/decision</td><td>用户同意后签发授权码</td></tr>
          <tr><td class="mono">POST</td><td class="mono">/api/oauth/token</td><td>用授权码换 access_token</td></tr>
          <tr><td class="mono">GET</td><td class="mono">/api/oauth/userinfo</td><td>Bearer 令牌取账号资料</td></tr>
        </tbody></table>
        <p class="small faint" style="margin:0">回调地址必须与白名单完全一致；授权码一次性使用，过期或重复使用都会失败。</p>
      </div>
    </div>`;

  const result = host.querySelector('#app-result');
  const list = host.querySelector('#app-list');

  const paint = async () => {
    const response = await api('/api/oauth/apps').catch(() => null);
    const apps = (response && response.data && response.data.apps) || [];
    if (!apps.length) {
      list.innerHTML = '<div class="empty" style="border:none">还没有 OAuth 应用</div>';
      return;
    }
    list.innerHTML = `<table><thead><tr><th>名称</th><th>client_id</th><th>回调地址</th><th>密钥尾号</th><th></th></tr></thead><tbody>
      ${apps.map((app) => `<tr>
        <td>${esc(app.name)}</td>
        <td class="mono small">${esc(app.client_id)}</td>
        <td class="small">${app.redirect_uris.map((uri) => `<div class="mono tiny">${esc(uri)}</div>`).join('')}</td>
        <td class="mono small">…${esc(app.secret_hint)}</td>
        <td class="row" style="gap:6px;flex-wrap:wrap">
          <button class="btn sm" data-rotate="${esc(app.client_id)}">重置密钥</button>
          <button class="btn sm" data-try="${esc(app.client_id)}">试授权</button>
          <button class="btn sm danger" data-delete="${esc(app.client_id)}">删除</button>
        </td>
      </tr>`).join('')}
    </tbody></table>`;

    list.querySelectorAll('[data-rotate]').forEach((button) => {
      button.addEventListener('click', () => busy(button, async () => {
        const response2 = await api('/api/oauth/apps/rotate', { method: 'POST', body: { client_id: button.dataset.rotate } }).catch((error) => error);
        if (!response2 || !response2.ok) { toast('重置失败', 'bad'); return; }
        result.innerHTML = secretNotice(response2.data);
        paint();
      }));
    });
    list.querySelectorAll('[data-delete]').forEach((button) => {
      button.addEventListener('click', () => busy(button, async () => {
        await api('/api/oauth/apps/delete', { method: 'POST', body: { client_id: button.dataset.delete } }).catch(() => null);
        toast('已删除', 'good');
        paint();
      }));
    });
    list.querySelectorAll('[data-try]').forEach((button) => {
      button.addEventListener('click', () => {
        const app = apps.find((item) => item.client_id === button.dataset.try);
        const redirect = app && app.redirect_uris[0] ? app.redirect_uris[0] : `${location.origin}/oauth/demo`;
        const url = new URL(AUTHORIZE_BASE, location.origin);
        url.searchParams.set('client_id', app.client_id);
        url.searchParams.set('redirect_uri', redirect);
        url.searchParams.set('state', 'demo');
        url.searchParams.set('scope', 'profile email');
        location.href = `/oauth/authorize${url.search}`;
      });
    });
  };

  host.querySelector('#app-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    await busy(event.target.querySelector('button[type=submit]'), async () => {
      const response = await api('/api/oauth/apps', {
        method: 'POST',
        body: { name: data.get('name'), redirect_uris: data.get('redirect_uris') },
      }).catch((error) => error);
      if (!response || !response.ok) {
        result.innerHTML = `<div class="notice bad">${esc((response && response.data && response.data.message) || '创建失败')}</div>`;
        return;
      }
      result.innerHTML = secretNotice(response.data);
      event.target.reset();
      paint();
    });
  });

  result.addEventListener('click', (event) => {
    const button = event.target.closest('[data-copy]');
    if (button) copyText(button.dataset.copy);
  });

  paint();
}

export function oauthConsent(root, context) {
  const clientId = context.query.get('client_id') || '';
  const redirectUri = context.query.get('redirect_uri') || '';
  const stateParam = context.query.get('state') || '';
  const scope = context.query.get('scope') || 'profile email';

  const fail = (text) => {
    root.innerHTML = `<div class="auth-card card stack center">
      <h1 style="font-size:20px">无法授权</h1>
      <p class="muted small">${esc(text)}</p>
      <a class="btn primary" href="/ai/platform/console/oauth">去管理 OAuth 应用</a>
    </div>`;
  };

  root.innerHTML = '<div class="auth-card card center" style="padding:40px"><span class="muted small">载入中…</span></div>';

  api(`${AUTHORIZE_BASE}?${new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, scope, state: stateParam }).toString()}`)
    .then((response) => {
      if (!response.ok) return fail((response.data && response.data.message) || '授权请求无效');
      const data = response.data;
      const scopes = (data.scope || []).map((item) => `<li>${esc(SCOPE_LABEL[item] || item)}</li>`).join('');
      const back = `/oauth/authorize?${context.query.toString()}`;
      root.innerHTML = `<div class="auth-card card stack">
        <div class="eyebrow">Infinity OAuth</div>
        <h1 style="font-size:22px">${esc(data.app.name)} 请求访问你的 Infinity 账号</h1>
        ${data.authenticated
          ? `<p class="muted small" style="margin:0">当前账号 <span class="mono">${esc(data.user.username)}</span>${data.consented ? '（此前已授权）' : ''}</p>`
          : `<div class="notice warn">请先登录 Infinity 账号，然后回到这里继续授权。<a href="/login/step1?redirect=${encodeURIComponent(back)}">去登录</a></div>`}
        <dl class="kv">
          <dt>应用</dt><dd class="mono small">${esc(data.app.client_id)}</dd>
          <dt>回调</dt><dd class="mono small">${esc(data.redirect_uri)}</dd>
          <dt>权限</dt><dd><ul style="margin:0;padding-left:18px">${scopes || '<li>基本资料</li>'}</ul></dd>
        </dl>
        <div class="row">
          <button class="btn primary" id="approve" ${data.authenticated ? '' : 'disabled'}>允许</button>
          <button class="btn ghost" id="deny">拒绝</button>
        </div>
        <div id="consent-result"></div>
      </div>`;

      const decide = async (decision) => {
        const holder = root.querySelector('#consent-result');
        const response2 = await api('/api/oauth/authorize/decision', {
          method: 'POST',
          body: {
            client_id: clientId,
            redirect_uri: redirectUri,
            state: stateParam,
            scope,
            decision,
          },
        }).catch((error) => error);
        if (!response2 || !response2.ok) {
          holder.innerHTML = `<div class="notice bad">${esc((response2 && response2.data && response2.data.message) || '授权失败')}</div>`;
          return;
        }
        const target = response2.data.redirect;
        if (response2.data.code) {
          holder.innerHTML = `<div class="notice good stack" style="gap:6px">
            <strong>已签发授权码</strong>
            <code class="mono small" style="word-break:break-all">${esc(response2.data.code)}</code>
            <span class="tiny faint">应用可用它调用 /api/oauth/token 换取 access_token。即将跳回回调地址。</span>
          </div>`;
        }
        setTimeout(() => { location.href = target; }, response2.data.code ? 1200 : 0);
      };

      const approve = root.querySelector('#approve');
      const deny = root.querySelector('#deny');
      if (approve) approve.addEventListener('click', () => busy(approve, () => decide('approve')));
      if (deny) deny.addEventListener('click', () => busy(deny, () => decide('deny')));
      document.title = '授权 · Infinity OAuth';
    })
    .catch(() => fail('网络异常，请稍后重试'));
}

export function oauthDemo(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const code = context.query.get('code') || '';
  const stateParam = context.query.get('state') || '';
  root.innerHTML = `<div class="auth-card card stack">
    <div class="eyebrow">Infinity OAuth</div>
    <h1 style="font-size:22px">${code ? '收到授权码' : '授权回调'}</h1>
    ${code
      ? `<dl class="kv"><dt>code</dt><dd class="mono small" style="word-break:break-all">${esc(code)}</dd><dt>state</dt><dd class="mono small">${esc(stateParam || '—')}</dd></dl>
         <p class="small faint" style="margin:0">这是示例回调页。真实应用在这里用 code + client_secret 调用 /api/oauth/token。</p>
         <button class="btn" type="button" id="copy-code">复制 code</button>`
      : '<p class="muted small">没有收到授权码，可能被拒绝或链接已过期。</p>'}
    <a class="btn ghost" href="/ai/platform/console/oauth">回到 OAuth 应用</a>
  </div>`;
  const button = root.querySelector('#copy-code');
  if (button) button.addEventListener('click', () => copyText(code));
}
