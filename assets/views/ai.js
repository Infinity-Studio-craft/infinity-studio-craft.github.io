// InfinityAI：产品主页、模型目录、平台、控制台与接口文档。

import { MODELS } from '../catalog-data.js';
import { api, esc, fmtDate, fmtDateTime, navigate, toast, busy, modal, state, sectionHead, requireUser, mountChunks } from '../core.js';
import { paintOAuthApps } from './oauthapp.js';
import { paintPricing } from './pricing.js';
import { renderDocs } from './docs-ui.js';

const FAMILY_ORDER = ['Genius1', 'Genius1.2', 'Arc-1', 'Think'];

function familyOf(id) {
  if (id.startsWith('Genius1.2')) return 'Genius1.2';
  if (id.startsWith('Genius1')) return 'Genius1';
  if (id.startsWith('Arc')) return 'Arc';
  return 'Think';
}

export function aiHome(root, context) {
  const models = (state.catalog && state.catalog.models) || [];
  const grouped = FAMILY_ORDER.map((family) => [family, models.filter((model) => familyOf(model.id) === family)]).filter(([, list]) => list.length);
  const user = context.user;
  root.innerHTML = `
  <section class="hero" style="padding-bottom:24px">
    <div class="eyebrow">InfinityAI</div>
    <h1>对话、<span class="gradient-text">平台</span>，两种接口格式。</h1>
    <p class="lede">同一份模型目录，对话与接口共用。</p>
    <div class="hero-actions">
      <a class="btn primary" href="/ai/chat">打开对话</a>
      <a class="btn" href="/ai/models">模型目录</a>
      <a class="btn" href="/ai/platform">API 平台</a>
      <a class="btn ghost" href="/ai/subscribe">订阅规格</a>
    </div>
    ${user ? `<div class="small muted" style="margin-top:12px">当前账号：${esc(user.username)} · AI 规格 <span class="plan-chip">${esc((user.plans.ai || 'free').toUpperCase())}</span> · 今日对话 ${(user.usage.ai || {}).day || 0} 次</div>` : ''}
  </section>

  <section class="section">
    ${sectionHead('模型目录', '按规格开放；思考档位决定是否展示推理过程。', '<a class="btn sm" href="/ai/models">全部模型</a>')}
    <div class="stack">
      ${grouped.map(([family, list]) => `<div class="card" style="padding:0;overflow:hidden">
        <div class="row" style="padding:14px 18px;border-bottom:1px solid var(--line)"><strong>${esc(family)}</strong><span class="spacer"></span><span class="small faint">${list.length} 个模型</span></div>
        <table><thead><tr><th>模型</th><th>上下文</th><th>思考档位</th><th>开源</th><th>过程</th></tr></thead><tbody>
          ${list.map((model) => `<tr>
            <td class="mono">${esc(model.id)}</td>
            <td>${Math.round(model.ctx / 1024)}K</td>
            <td class="small muted">${model.thinking.join(' / ')}</td>
            <td>${model.open ? '<span class="badge ok">是</span>' : '<span class="badge">否</span>'}</td>
            <td>${model.process ? '<span class="badge">可见</span>' : '<span class="badge">不展示</span>'}</td>
          </tr>`).join('')}
        </tbody></table>
      </div>`).join('')}
    </div>
  </section>

  <section class="section">
    ${sectionHead('接入方式', '两种格式，同一份模型清单。')}
    <div class="grid cols-2">
      <div class="card">
        <h3>OpenAI 格式</h3>
        <p class="muted small">兼容 /v1/chat/completions 与 /v1/models，流式与非流式都可用。</p>
        <div class="code">curl http://${esc(location.host)}/v1/chat/completions \\
  -H 'Content-Type: application/json' \\
  -d '{"model":"Genius1.2","messages":[{"role":"user","content":"你好"}]}'</div>
        <a class="btn sm" style="margin-top:12px" href="/ai/v1">接口说明</a>
      </div>
      <div class="card">
        <h3>Anthropic 格式</h3>
        <p class="muted small">/anthropic/v1/messages，思考块随响应一起返回。</p>
        <div class="code">curl http://${esc(location.host)}/anthropic/v1/messages \\
  -H 'Content-Type: application/json' \\
  -d '{"model":"Arc-1.5","max_tokens":1024,"messages":[{"role":"user","content":"你好"}]}'</div>
        <a class="btn sm" style="margin-top:12px" href="/ai/anthropic">接口说明</a>
      </div>
    </div>
  </section>`;

  document.title = 'InfinityAI · Infinity.Inc';
}

/* ------------------------------------------------------------------ 模型 */

export function aiModels(root, context) {
  const models = (state.catalog && state.catalog.models) || [];
  const access = new Set((context.access && context.access.ai) || []);
  const plan = context.user ? context.user.plans.ai || 'free' : 'free';
  const grouped = FAMILY_ORDER.map((family) => [family, models.filter((model) => familyOf(model.id) === family)]).filter(([, list]) => list.length);
  root.innerHTML = `
    <div class="stack">
      <div class="row wrap">
        <div>
          <div class="eyebrow">模型目录</div>
          <h1 style="margin:0">模型</h1>
        </div>
        <span class="spacer"></span>
        <span class="badge accent">规格 ${esc(String(plan).toUpperCase())}</span>
        <a class="btn sm" href="/ai/subscribe">调整规格</a>
        <a class="btn sm primary" href="/ai/chat">打开对话</a>
      </div>
      ${grouped.map(([family, list]) => `<div class="card" style="padding:0;overflow:hidden">
        <div class="row" style="padding:12px 16px;border-bottom:1px solid var(--line)">
          <strong>${esc(family)}</strong><span class="spacer"></span><span class="small faint">${list.length} 个</span>
        </div>
        <div style="overflow:auto"><table><thead><tr>
          <th>模型</th><th>上下文</th><th class="num">输入</th><th class="num">输出</th><th class="num">缓存读</th><th class="num">缓存写</th><th class="num">缓存存</th><th class="num">批量输入</th><th class="num">批量输出</th><th class="num">批量缓存读</th><th class="num">批量缓存写</th><th>思考档位</th><th>开源</th><th></th>
        </tr></thead><tbody>
          ${list.map((model) => {
            const allowed = access.size === 0 || access.has(model.id);
            const price = model.price || {};
            const num = (value) => (value === undefined || value === null ? '—' : String(value));
            return `<tr>
              <td><span class="mono">${esc(model.id)}</span> ${allowed ? '<span class="badge ok">可用</span>' : '<span class="badge">需要更高规格</span>'}</td>
              <td class="num">${Math.round(model.ctx / 1024)}K</td>
              <td class="num">${num(price.in)}</td>
              <td class="num">${num(price.out)}</td>
              <td class="num">${num(price.cacheRead)}</td>
              <td class="num">${num(price.cacheWrite)}</td>
              <td class="num">${num(price.cacheStore)}</td>
              <td class="num">${num(price.batchIn)}</td>
              <td class="num">${num(price.batchOut)}</td>
              <td class="num">${num(price.batchCacheRead)}</td>
              <td class="num">${num(price.batchCacheWrite)}</td>
              <td class="small muted">${model.thinking.join('/')}</td>
              <td>${model.open ? '是' : '否'}</td>
              <td class="num">${allowed ? `<a class="btn sm" href="/ai/chat?model=${encodeURIComponent(model.id)}">对话</a>` : '<a class="btn sm ghost" href="/ai/subscribe">升级</a>'}</td>
            </tr>`;
          }).join('')}
        </tbody></table></div>
      </div>`).join('')}
      <div class="small faint">价格单位：元 / 百万 token（缓存存为元 / Mtok·小时）。</div>
    </div>`;
  document.title = '模型 · InfinityAI';
}

export function aiPlatform(root, context) {
  const user = context.user;
  root.innerHTML = `
  <section class="hero" style="padding-bottom:20px">
    <div class="eyebrow">InfinityAI Platform</div>
    <h1>API 平台</h1>
    <p class="lede">控制台、模型目录与文档。</p>
    <div class="hero-actions">
      <a class="btn primary" href="/ai/platform/console">打开控制台</a>
      <a class="btn" href="/ai/models">模型目录</a>
      <a class="btn" href="/ai/platform/docs">接口文档</a>
      ${user ? '' : '<a class="btn ghost" href="/ai/platform/login">登录平台</a>'}
    </div>
  </section>
  <div class="grid cols-3">
    <div class="card"><h3>兼容层</h3><p class="muted small">OpenAI 与 Anthropic 两种格式，模型名与站内一致。</p></div>
    <div class="card"><h3>用量</h3><p class="muted small">按天统计，超限先降档再拒绝。</p></div>
    <div class="card"><h3>批量</h3><p class="muted small">一次提交多条提示，结果导出 JSONL。</p></div>
  </div>`;
  document.title = 'API 平台 · Infinity.Inc';
}

/* ---------------------------------------------------------------- 控制台 */

const CONSOLE_TABS = [
  ['overview', '概览'],
  ['keys', '密钥'],
  ['usage', '用量'],
  ['pricing', '模型与定价'],
  ['batch', '批量'],
  ['playground', '试运行'],
  ['oauth', 'OAuth 应用'],
  ['redeem', '兑换码'],
];

function sessionModels() {
  const session = state.session;
  return (session && session.access && session.access.ai) || [];
}


function paintModelTable(host) {
  const rows = MODELS.map((model) => `<tr>
    <td class="mono small">${esc(model.id)}</td>
    <td>${model.input}</td>
    <td>${model.output}</td>
    <td>${model.cacheRead}</td>
    <td>${model.cacheWrite}</td>
    <td>${model.cacheStore}</td>
    <td>${model.batchIn} / ${model.batchOut}</td>
    <td>${model.context}</td>
    <td class="small">${model.thinking.join(' / ')}</td>
    <td class="small">${model.open ? '是' : '否'}</td>
    <td>${model.multiplier}x</td>
  </tr>`).join('');
  const card = document.createElement('div');
  card.className = 'card stack';
  card.style.marginTop = '14px';
  card.innerHTML = `<div class="row"><h3 style="margin:0">模型与价格</h3><span class="spacer"></span><span class="small faint">单位：元 / Mtok</span></div>
    <div style="overflow:auto">
      <table><thead><tr><th>模型</th><th>输入</th><th>输出</th><th>缓存读</th><th>缓存写</th><th>缓存存/h</th><th>批量 入/出</th><th>上下文</th><th>思考档位</th><th>开源</th><th>倍率</th></tr></thead>
      <tbody>${rows}</tbody></table>
    </div>`;
  host.appendChild(card);
}

function paintUpstream(host) {
  const card = document.createElement('div');
  card.className = 'card stack';
  card.style.marginTop = '14px';
  card.innerHTML = `<div class="row"><h3 style="margin:0">托管模型</h3><span class="spacer"></span><span class="badge" id="hosted-state">检测中</span></div>
    <div class="small muted" id="hosted-text">模型由 Infinity 服务端托管，无需填写任何密钥。</div>
    <div id="hosted-models" class="row wrap" style="gap:6px"></div>
  </div>`;
  host.appendChild(card);

  const stateBadge = card.querySelector('#hosted-state');
  const text = card.querySelector('#hosted-text');
  const list = card.querySelector('#hosted-models');
  const paint = async (force) => {
    if (force) api('/api/ai/upstream', { method: 'GET' });
    const response = await api('/api/ai/upstream').catch(() => null);
    const data = (response && response.ok && response.data) || { configured: false, reach: 'fail' };
    if (data.reach === 'ok' && data.configured) {
      stateBadge.className = 'badge ok';
      stateBadge.textContent = '已连接';
      text.textContent = `上游 ${data.provider || 'vibex'}${data.model ? ` · ${data.model}` : ''}${data.baseUrl ? ` · ${data.baseUrl}` : ''}`;
    } else if (data.reach === 'ok') {
      stateBadge.className = 'badge';
      stateBadge.textContent = '未启用';
      text.textContent = '中转已连通，但服务端还没有配置上游令牌，对话由本地引擎生成。';
    } else {
      stateBadge.className = 'badge bad';
      stateBadge.textContent = '中转不可达';
      text.textContent = `无法连接 ${data.relay || '中转服务'}${data.note ? `（${data.note}）` : ''}，对话由本地引擎生成。`;
    }
    const models = data.models || [];
    list.innerHTML = models.length ? models.map((name) => `<span class="badge">${esc(name)}</span>`).join('') : '';
  };

  paint(false);
}

function paintRedeemCodes(host) {
  host.innerHTML = `
    <div class="stack">
      <div class="card stack">
        <div class="row"><h3 style="margin:0">订阅兑换码</h3><span class="spacer"></span><span class="small faint" id="rc-total"></span></div>
        <div class="grid cols-3">
          <label class="field"><span>产品</span><select id="rc-product"><option value="mail">Mail</option><option value="studio">Studio</option><option value="ai">InfinityAI</option></select></label>
          <label class="field"><span>规格</span><select id="rc-plan">${['go', 'pro', 'proplus', 'ultra', 'max'].map((id) => `<option value="${id}">${id.toUpperCase()}</option>`).join('')}</select></label>
          <label class="field"><span>数量</span><input id="rc-count" type="number" min="1" step="1" value="1" placeholder="不限"></label>
        </div>
        <div class="row"><button class="btn primary" id="rc-create">生成</button><span class="small faint" id="rc-state"></span></div>
        <div id="rc-result"></div>
      </div>
      <div class="card stack">
        <div class="row wrap">
          <h3 style="margin:0">全部兑换码</h3>
          <span class="spacer"></span>
          <select id="rc-filter" style="width:auto">
            <option value="">全部状态</option>
            <option value="active">可用</option>
            <option value="disabled">已停用</option>
            <option value="used">已兑换</option>
          </select>
        </div>
        <div id="rc-list" style="overflow:auto"></div>
      </div>
    </div>`;

  const result = host.querySelector('#rc-result');
  const list = host.querySelector('#rc-list');
  const filter = host.querySelector('#rc-filter');
  let codes = [];

  const statusBadge = (item) => (item.status === 'used'
    ? `<span class="badge ok">已兑换</span>`
    : item.status === 'disabled'
      ? '<span class="badge">已停用</span>'
      : '<span class="badge accent">可用</span>');

  const paint = async () => {
    const response = await api('/api/dev/redeem-codes').catch(() => null);
    codes = (response && response.data && response.data.codes) || [];
    host.querySelector('#rc-total').textContent = `共 ${codes.length} 个`;
    const keyword = filter.value;
    const shown = keyword ? codes.filter((item) => item.status === keyword) : codes;
    if (!shown.length) {
      list.innerHTML = '<div class="empty" style="border:none">还没有兑换码</div>';
      return;
    }
    list.innerHTML = `<table><thead><tr><th>码</th><th>产品</th><th>规格</th><th>状态</th><th>兑换人</th><th>创建</th><th></th></tr></thead><tbody>
      ${shown.map((item) => `<tr>
        <td class="mono small">${esc(item.code)}</td>
        <td>${esc(item.product)}</td>
        <td>${esc(item.plan)}</td>
        <td>${statusBadge(item)}</td>
        <td class="small">${item.used_by ? esc(item.used_by) : '—'}</td>
        <td class="small faint">${fmtDateTime(item.created_at)}</td>
        <td class="row" style="gap:6px">
          ${item.status === 'used' ? '' : `<button class="btn sm" data-toggle="${esc(item.code)}" data-next="${item.status === 'disabled' ? 'enable' : 'disable'}">${item.status === 'disabled' ? '启用' : '停用'}</button>`}
          <button class="btn sm danger" data-delete="${esc(item.code)}">删除</button>
        </td>
      </tr>`).join('')}
    </tbody></table>`;

    list.querySelectorAll('[data-toggle]').forEach((button) => {
      button.addEventListener('click', () => busy(button, async () => {
        const response2 = await api('/api/dev/redeem-codes/update', { method: 'POST', body: { code: button.dataset.toggle, action: button.dataset.next } }).catch((error) => error);
        if (!response2 || !response2.ok) { toast((response2 && response2.data && response2.data.message) || '操作失败', 'bad'); return; }
        toast(button.dataset.next === 'disable' ? '已停用' : '已启用', 'ok');
        paint();
      }));
    });
    list.querySelectorAll('[data-delete]').forEach((button) => {
      button.addEventListener('click', () => busy(button, async () => {
        const response2 = await api('/api/dev/redeem-codes/update', { method: 'POST', body: { code: button.dataset.delete, action: 'delete' } }).catch((error) => error);
        if (!response2 || !response2.ok) { toast('删除失败', 'bad'); return; }
        toast('已删除', 'ok');
        paint();
      }));
    });
  };

  host.querySelector('#rc-create').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/dev/redeem-codes', {
        method: 'POST',
        body: {
          product: host.querySelector('#rc-product').value,
          plan: host.querySelector('#rc-plan').value,
          count: Number(host.querySelector('#rc-count').value) || 1,
        },
      }).catch((error) => error);
      if (!response || !response.ok) {
        result.innerHTML = `<div class="notice bad">${esc((response && response.data && response.data.message) || '生成失败')}</div>`;
        return;
      }
      result.innerHTML = `<div class="notice good stack" style="gap:6px"><strong>生成 ${response.data.codes.length} 个</strong>${response.data.codes.map((code) => `<code class="mono small">${esc(code)}</code>`).join(' ')}</div>`;
      paint();
    });
  });

  filter.addEventListener('change', paint);
  paint();
}

export function aiConsole(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const tab = CONSOLE_TABS.some(([key]) => key === context.params.tab) ? context.params.tab : 'overview';
  root.innerHTML = `
    <div class="console-shell">
      <aside class="console-nav">
        <div class="console-title">∞ AI</div>
        ${CONSOLE_TABS.map(([key, label]) => `<button data-tab="${key}" class="${tab === key ? 'active' : ''}">${label}</button>`).join('')}
        <div class="spacer"></div>
        <a class="rail-link" href="/ai/platform">平台</a>
        <a class="rail-link" href="/ai/platform/docs">文档</a>
      </aside>
      <section class="console-main"><div class="console-tab" id="console-tab"></div></section>
    </div>`;
  root.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/ai/platform/console/${button.dataset.tab}`));
  });
  document.title = '控制台 · InfinityAI';
  const host = root.querySelector('#console-tab');
  if (tab === 'overview') {
    paintOverview(host, user.plans.ai || 'free');
    paintUpstream(host);
    return;
  }
  if (tab === 'keys') return paintKeys(host);
  if (tab === 'usage') return paintUsage(host);
  if (tab === 'pricing') return paintPricing(host);
  if (tab === 'batch') return paintBatch(host);
  if (tab === 'playground') return paintPlayground(host);
  if (tab === 'oauth') return paintOAuthApps(host);
  if (tab === 'redeem') return paintRedeemCodes(host);
  return paintOverview(host, user.plans.ai || 'free');
}

function paintOverview(host, plan) {
  const user = state.session && state.session.user;
  const usage = (user && user.usage && user.usage.ai) || {};
  const known = sessionModels();
  host.innerHTML = `
    <div class="console-head"><div><h2>概览</h2><p>规格、额度与模型范围。</p></div><span class="plan-chip">${esc(String(plan).toUpperCase())}</span></div>
    <div class="stat-cards">
      <div class="stat-card"><div class="k">今日对话</div><div class="v">${usage.day || 0}</div><div class="small faint">每日自动重置</div></div>
      <div class="stat-card"><div class="k">累计 credits</div><div class="v">${Number(usage.coins || 0).toFixed(2)}</div><div class="small faint">按模型倍率估算</div></div>
      <div class="stat-card"><div class="k">可用模型</div><div class="v" id="ov-model-count">${known.length || '—'}</div><div class="small faint">规格内</div></div>
      <div class="stat-card"><div class="k">接口格式</div><div class="v">2</div><div class="small faint">/v1 · /anthropic</div></div>
    </div>
    <div class="chunk-grid wide" id="overview-chunks"></div>`;
  mountChunks(host.querySelector('#overview-chunks'), [
    {
      lines: 4,
      error: '模型清单加载失败',
      load: async () => {
        const response = await api('/api/ai/models');
        if (!response.ok) throw new Error('models');
        const list = response.data.models || [];
        const counter = host.querySelector('#ov-model-count');
        if (counter) counter.textContent = list.length;
        return `<div class="card stack"><div class="chunk-head"><h3>可用模型</h3><span class="spacer"></span><span class="small faint">${list.length} 个</span></div>
          <div class="row wrap chunk-pane" style="gap:6px">${list.map((model) => `<span class="badge mono">${esc(model.id)}</span>`).join('')}</div>
          <div class="row"><a class="btn sm" href="/ai/models">模型目录</a><a class="btn sm" href="/ai/chat">打开对话</a></div></div>`;
      },
    },
    {
      lines: 5,
      error: '用量加载失败',
      load: async () => {
        const response = await api('/api/ai/usage');
        if (!response.ok) throw new Error('usage');
        const data = response.data;
        const max = Math.max(1, ...data.series.map((item) => item.count));
        return `<div class="card stack"><div class="chunk-head"><h3>最近 7 天</h3><span class="spacer"></span><a class="small" href="/ai/platform/console/usage">用量</a></div>
          <div class="usage-chart">${data.series.map((item) => `<div class="usage-day" title="${esc(item.day)} · ${item.count} 次"><div class="usage-bar"><span style="height:${Math.max(4, Math.round((item.count / max) * 100))}%"></span></div><div class="usage-count">${item.count}</div><div class="usage-label">${esc(item.day.slice(5))}</div></div>`).join('')}</div></div>`;
      },
    },
    {
      lines: 2,
      html: `<div class="card stack"><div class="chunk-head"><h3>快捷操作</h3></div><div class="row wrap"><a class="btn sm" href="/ai/platform/console/keys">管理密钥</a><a class="btn sm" href="/ai/platform/console/usage">查看用量</a><a class="btn sm" href="/ai/platform/console/batch">批量请求</a></div></div>`,
    },
  ]);
}

function paintKeys(host) {
  host.innerHTML = `
    <div class="console-head"><div><h2>密钥</h2><p>放在 Authorization: Bearer 里调用 /v1 与 /anthropic。</p></div><button class="btn primary sm" id="new-key">创建密钥</button></div>
    <div class="card stack" style="margin-bottom:14px">
      <div class="row"><strong>接入信息</strong><span class="spacer"></span><button class="btn sm" id="copy-base">复制地址</button></div>
      <div class="small">基础地址 <span class="mono">${esc(location.origin)}/v1</span> · Anthropic 兼容 <span class="mono">${esc(location.origin)}/anthropic</span></div>
      <pre class="code small" style="white-space:pre-wrap;margin:0">curl ${esc(location.origin)}/v1/chat/completions -H "Authorization: Bearer 你的密钥" -H "Content-Type: application/json" -d '{"model":"Genius1-Flash","messages":[{"role":"user","content":"你好"}]}'</pre>
    </div>
    <div class="chunk-grid" id="keys-chunks"></div>`;

  host.querySelector('#copy-base').addEventListener('click', () => {
    navigator.clipboard.writeText(`${location.origin}/v1`).then(() => toast('已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
  });
  const chunks = host.querySelector('#keys-chunks');
  const refresh = () => mountChunks(chunks, [{
    lines: 4,
    error: '密钥列表加载失败',
    load: async () => {
      const response = await api('/api/ai/keys');
      if (!response.ok) throw new Error('keys');
      const keys = response.data.keys || [];
      if (!keys.length) return '<div class="card"><div class="small faint">还没有密钥</div></div>';
      return `<div class="card" style="padding:0;overflow:auto"><table><thead><tr><th>标签</th><th>密钥</th><th>额度</th><th>到期</th><th>创建</th><th>最近使用</th><th></th></tr></thead><tbody>
        ${keys.map((item) => `<tr><td>${esc(item.label)}</td><td class="mono small">${esc(item.masked)}</td><td>${item.quota && item.quota > 0 ? `${item.quota} credits` : '不限'}</td><td class="small">${item.expires_at ? esc(fmtDate(item.expires_at)) : '长期'}</td><td class="muted small">${esc(fmtDate(item.created_at))}</td><td class="muted small">${item.last_used ? esc(fmtDate(item.last_used)) : '—'}</td><td class="num"><button class="btn sm danger" data-revoke="${esc(item.key)}">撤销</button></td></tr>`).join('')}
      </tbody></table></div>`;
    },
    after: (node) => {
      node.querySelectorAll('[data-revoke]').forEach((button) => {
        button.addEventListener('click', async () => {
          const result = await api(`/api/ai/keys/${button.dataset.revoke}`, { method: 'DELETE' });
          if (!result.ok) { toast('撤销失败', 'bad'); return; }
          toast('已撤销', 'ok');
          refresh();
        });
      });
    },
  }]);

  host.querySelector('#new-key').addEventListener('click', (event) => {
    const form = document.createElement('div');
    form.className = 'stack';
    form.style.gap = '10px';
    form.innerHTML = `<label class="field"><span>名称</span><input name="label" value="控制台密钥" maxlength="32"></label>
      <div class="grid cols-2">
        <label class="field"><span>额度（credits，留空不限）</span><input name="quota" type="number" min="1" placeholder="不限"></label>
        <label class="field"><span>有效期（天，留空长期）</span><input name="expiresDays" type="number" min="1" placeholder="长期"></label>
      </div>`;
    modal({
      title: '创建密钥',
      body: form.outerHTML.replace('class="stack"', 'class="stack modal-form"'),
      actions: [
        {
          label: '创建',
          kind: 'primary',
          onClick: async (node) => {
            const host2 = node.closest('.modal-mask') || document;
            const fields = {
              label: (host2.querySelector('[name=label]') || {}).value || '控制台密钥',
              quota: Number((host2.querySelector('[name=quota]') || {}).value) || -1,
              expiresDays: Number((host2.querySelector('[name=expiresDays]') || {}).value) || 0,
            };
            const response = await api('/api/ai/keys', { method: 'POST', body: fields });
            if (!response.ok) { toast('创建失败', 'bad'); return false; }
            showNewKey(response.data.key);
            refresh();
            return true;
          },
        },
        { label: '取消', kind: 'ghost' },
      ],
    });
  });

  const showNewKey = (key) => {
    modal({
      title: '新密钥',
      body: `<div class="stack" style="gap:10px">
        <div class="code" style="word-break:break-all;white-space:pre-wrap">${esc(key)}</div>
        <div class="small faint">关闭后不再完整显示，请先复制。</div>
        <div class="small faint">接入地址：${esc(location.origin)}/v1 · 模型列表：/v1/models</div>
      </div>`,
      actions: [
        {
          label: '复制',
          kind: 'primary',
          onClick: async () => {
            try { await navigator.clipboard.writeText(key); toast('已复制', 'ok'); } catch { toast('复制失败', 'bad'); }
            return false;
          },
        },
        { label: '关闭', kind: 'ghost' },
      ],
    });
  };

  refresh();
}

function paintUsage(host) {
  host.innerHTML = `
    <div class="console-head"><div><h2>用量</h2><p>按真实请求记录统计。</p></div></div>
    <div class="chunk-grid wide" id="usage-chunks"></div>`;
  const request = api('/api/ai/usage');
  const value = async () => {
    const response = await request;
    if (!response.ok) throw new Error('usage');
    return response.data;
  };
  mountChunks(host.querySelector('#usage-chunks'), [
    {
      lines: 3,
      span: true,
      error: '统计加载失败',
      load: async () => {
        const data = await value();
        return `<div class="stat-cards" style="margin:0">
          <div class="stat-card"><div class="k">今日</div><div class="v">${data.today}<span class="unit">/ ${data.quota.day}</span></div></div>
          <div class="stat-card"><div class="k">近 7 天</div><div class="v">${data.week}<span class="unit">/ ${data.quota.week}</span></div></div>
          <div class="stat-card"><div class="k">近 30 天</div><div class="v">${data.month}<span class="unit">/ ${data.quota.month}</span></div></div>
          <div class="stat-card"><div class="k">累计 token</div><div class="v">${data.tokens.toLocaleString('zh-CN')}</div></div>
        </div>`;
      },
    },
    {
      lines: 4,
      error: '图表加载失败',
      load: async () => {
        const data = await value();
        const max = Math.max(1, ...data.series.map((item) => item.count));
        return `<div class="card"><div class="chunk-head"><h3>最近 7 天</h3></div>
          <div class="usage-chart">${data.series.map((item) => `<div class="usage-day" title="${esc(item.day)} · ${item.count} 次"><div class="usage-bar"><span style="height:${Math.max(4, Math.round((item.count / max) * 100))}%"></span></div><div class="usage-count">${item.count}</div><div class="usage-label">${esc(item.day.slice(5))}</div></div>`).join('')}</div></div>`;
      },
    },
    {
      lines: 6,
      error: '日志加载失败',
      load: async () => {
        const data = await value();
        return `<div class="card" style="padding:0;overflow:hidden"><div class="chunk-head" style="padding:8px 10px;margin:0"><h3>请求记录</h3></div>
          <div class="chunk-pane tall" style="overflow:auto">
          ${data.log.length ? `<table><thead><tr><th>时间</th><th>模型</th><th>来源</th><th class="num">token</th><th class="num">credits</th><th>状态</th></tr></thead><tbody>
            ${data.log.map((entry) => `<tr><td class="muted small nowrap">${esc(fmtDateTime(entry.at))}</td><td class="mono small">${esc(entry.model)}</td><td><span class="badge">${esc(entry.source)}</span></td><td class="num">${entry.tokens}</td><td class="num">${Number(entry.credits || 0).toFixed(3)}</td><td class="${entry.status >= 400 ? 'bad' : 'ok'}">${entry.status}</td></tr>`).join('')}
          </tbody></table>` : '<div class="empty" style="border:none">还没有请求记录</div>'}
          </div></div>`;
      },
    },
  ]);
}

function paintBatch(host) {
  const models = sessionModels();
  host.innerHTML = `
    <div class="console-head"><div><h2>批量</h2><p>一次最多 20 条，按顺序调用 /v1/chat/completions。</p></div></div>
    <div class="chunk-grid wide">
      <div class="card stack">
        <label class="field"><span>模型</span><select id="batch-model">${models.length ? models.map((id) => `<option value="${esc(id)}">${esc(id)}</option>`).join('') : '<option value="">载入中…</option>'}</select></label>
        <label class="field"><span>思考档位</span><select id="batch-thinking">${['off', 'low', 'high', 'xhigh', 'max', 'full'].map((level) => `<option value="${level}"${level === 'high' ? ' selected' : ''}>${level}</option>`).join('')}</select></label>
        <label class="field"><span>提示（一行一条）</span><textarea id="batch-prompts" style="min-height:200px" placeholder="用三句话解释缓存&#10;写一个防抖函数&#10;把这段话改得更短"></textarea></label>
        <div class="row"><button class="btn primary" id="batch-run">运行</button><span class="small faint" id="batch-count">0 条</span><span class="spacer"></span><button class="btn sm" id="batch-export" disabled>导出 JSONL</button></div>
      </div>
      <div class="card stack">
        <div class="chunk-head"><h3>结果</h3></div>
        <div id="batch-results" class="chunk-pane tall small faint">还没有运行。</div>
      </div>
    </div>`;

  const textarea = host.querySelector('#batch-prompts');
  const count = host.querySelector('#batch-count');
  const results = host.querySelector('#batch-results');
  const exportButton = host.querySelector('#batch-export');
  let lastRun = null;

  api('/api/ai/models').then((response) => {
    if (!response.ok) return;
    const list = response.data.models || [];
    const select = host.querySelector('#batch-model');
    const current = select.value;
    select.innerHTML = list.map((model) => `<option value="${esc(model.id)}">${esc(model.id)}</option>`).join('') || '<option value="">没有可用模型</option>';
    if (current && list.some((model) => model.id === current)) select.value = current;
  }).catch(() => null);

  const prompts = () => textarea.value.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 20);
  textarea.addEventListener('input', () => { count.textContent = `${prompts().length} 条`; });

  host.querySelector('#batch-run').addEventListener('click', async (event) => {
    const items = prompts();
    if (!items.length) { toast('先写提示', 'bad'); return; }
    await busy(event.currentTarget, async () => {
      const response = await api('/api/ai/batch', {
        method: 'POST',
        body: { model: host.querySelector('#batch-model').value, thinking: host.querySelector('#batch-thinking').value, prompts: items },
      }).catch(() => null);
      if (!response || !response.ok) { toast(response && response.data && response.data.message ? response.data.message : '运行失败', 'bad'); return; }
      lastRun = response.data;
      results.innerHTML = response.data.results.map((item, index) => `<div class="batch-item">
        <div class="small faint">#${index + 1} · ${esc(item.model)} · ${item.usage.completion_tokens} token</div>
        <div class="small" style="font-weight:600">${esc(item.prompt)}</div>
        <div class="small muted" style="white-space:pre-wrap">${esc(item.content)}</div>
      </div>`).join('');
      exportButton.disabled = false;
      toast(`完成 ${response.data.results.length} 条`, 'ok');
    });
  });

  exportButton.addEventListener('click', () => {
    if (!lastRun) return;
    const lines = lastRun.results.map((item) => JSON.stringify({ prompt: item.prompt, model: item.model, content: item.content, usage: item.usage }));
    const blob = new Blob([lines.join('\n')], { type: 'application/x-ndjson' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `infinity-batch-${Date.now()}.jsonl`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  });
}

function paintPlayground(host) {
  const models = sessionModels();
  host.innerHTML = `
    <div class="console-head"><div><h2>试运行</h2><p>直接请求 /v1/chat/completions。</p></div></div>
    <div class="chunk-grid wide">
      <div class="card stack">
        <label class="field"><span>模型</span><select id="try-model">${models.length ? models.map((id) => `<option value="${esc(id)}">${esc(id)}</option>`).join('') : '<option value="">载入中…</option>'}</select></label>
        <label class="field"><span>提示</span><textarea id="try-prompt" style="min-height:120px">用三句话说明缓存为什么能省钱</textarea></label>
        <div class="row"><button class="btn primary" id="try-run">发送请求</button><span class="small faint">走 /v1/chat/completions</span></div>
      </div>
      <div class="card stack">
        <div class="chunk-head"><h3>响应</h3></div>
        <pre class="code" id="try-out" style="max-height:360px;overflow:auto;white-space:pre-wrap">等待请求…</pre>
      </div>
    </div>`;

  api('/api/ai/models').then((response) => {
    if (!response.ok) return;
    const list = response.data.models || [];
    const select = host.querySelector('#try-model');
    const current = select.value;
    select.innerHTML = list.map((model) => `<option value="${esc(model.id)}">${esc(model.id)}</option>`).join('') || '<option value="">没有可用模型</option>';
    if (current && list.some((model) => model.id === current)) select.value = current;
  }).catch(() => null);

  host.querySelector('#try-run').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const model = host.querySelector('#try-model').value;
      const prompt = host.querySelector('#try-prompt').value;
      const started = performance.now();
      const response = await fetch('/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: 'ai', model, messages: [{ role: 'user', content: prompt }] }),
      });
      const data = await response.json().catch(() => ({}));
      const message = data.choices && data.choices[0] ? data.choices[0].message.content : JSON.stringify(data);
      const elapsed = Math.round(performance.now() - started);
      host.querySelector('#try-out').textContent = `${JSON.stringify({ model: data.model, usage: data.usage, infinity: data.infinity }, null, 2)}\n\n${message}\n\n${elapsed} ms`;
    });
  });
}
/* -------------------------------------------------------------------- 文档 */

export function aiDocs(root) {
  renderDocs(root, {
    eyebrow: '接口文档',
    title: 'InfinityAI 接口文档',
    lead: '两个入口：<span class="mono">/v1</span> 与 <span class="mono">/anthropic</span>。鉴权用当前浏览器会话，或控制台里签发的 Bearer 密钥。',
    back: { href: '/ai/platform', label: 'API 平台' },
    railTitle: '其他文档',
    rail: [
      { href: '/ai/v1', label: 'OpenAI 格式' },
      { href: '/ai/anthropic', label: 'Anthropic 格式' },
      { href: '/ai/platform/console/pricing', label: '模型与定价' },
      { href: '/ai/models', label: '模型目录' },
    ],
    footer: '模型名区分大小写，例如 <span class="mono">Arc-1.5 Max</span> 中间有空格。缺少的模型会回落到同规格最接近的模型。',
    sections: [
      {
        title: '接入前准备',
        html: `<p class="docs-text">在控制台的「密钥」页创建一把密钥，名称只用于你自己辨认。密钥只在创建时完整显示一次；之后列表里只保留前后几位。密钥按账号的规格计费，删除后立即失效。</p>
          <table><thead><tr><th>项目</th><th>取值</th></tr></thead><tbody>
            <tr><td>Base URL</td><td class="mono">https://infinity-studio-craft.github.io</td></tr>
            <tr><td>鉴权头</td><td class="mono">Authorization: Bearer &lt;KEY&gt;</td></tr>
            <tr><td>内容类型</td><td class="mono">application/json</td></tr>
          </tbody></table>`,
      },
      {
        title: 'GET /v1/models',
        html: `<p class="docs-text">返回当前账号可用的模型。未登录时返回 Free 规格的清单。每个条目带 id、上下文长度与是否支持思考档位。</p>
          <pre>{
  "object": "list",
  "data": [
    { "id": "Think-1", "object": "model", "owned_by": "infinity", "context": "262K" },
    { "id": "Genius1.2", "object": "model", "owned_by": "infinity", "context": "1M" }
  ]
}</pre>`,
      },
      {
        title: 'POST /v1/chat/completions',
        html: `<p class="docs-text">请求字段：model、messages、stream、thinking。思考过程放在 <span class="mono">reasoning_content</span> 里，与正文分开返回。</p>
          <pre>{
  "model": "Genius1.2",
  "messages": [{ "role": "user", "content": "解释缓存" }],
  "stream": false,
  "thinking": "high"
}</pre>
          <p class="docs-text">响应附带 infinity 字段，说明实际使用的规格与估算 credits。</p>
          <pre>{
  "choices": [{ "message": { "role": "assistant", "content": "…", "reasoning_content": "…" } }],
  "usage": { "prompt_tokens": 42, "completion_tokens": 180, "total_tokens": 222 },
  "infinity": { "plan": "pro", "downgraded": false, "credits": 0.7 }
}</pre>`,
      },
      {
        title: '流式响应',
        html: `<p class="docs-text">把 <span class="mono">stream</span> 设为 true，服务端按 <span class="mono">text/event-stream</span> 逐块返回，正文与思考分别占一个 delta 字段。</p>
          <pre>data: {"choices":[{"delta":{"content":"缓"}}]}
data: {"choices":[{"delta":{"reasoning_content":"先算命中率…"}}]}
data: {"choices":[{"delta":{"content":"存命中率是"}}]}
data: [DONE]</pre>
          <p class="docs-text">客户端按空行切分事件，忽略 <span class="mono">[DONE]</span> 之后的内容；连接中断时保留已收到的正文，再重试一次请求。</p>`,
      },
      {
        title: 'POST /anthropic/v1/messages',
        html: `<p class="docs-text">兼容 Anthropic 的消息格式。请求字段：model、messages、max_tokens、stream。响应 content 里同时给出 thinking 与 text 两个块。</p>
          <pre>{
  "id": "msg_…",
  "type": "message",
  "role": "assistant",
  "model": "Arc-1.5",
  "content": [
    { "type": "thinking", "thinking": "…" },
    { "type": "text", "text": "…" }
  ],
  "stop_reason": "end_turn",
  "usage": { "input_tokens": 16, "output_tokens": 240 }
}</pre>`,
      },
      {
        title: '示例：curl',
        html: `<p class="docs-text">最小可跑通的请求，把密钥换成你自己的。</p>
          <pre>curl https://infinity-studio-craft.github.io/v1/chat/completions \\
  -H "Authorization: Bearer $INFINITY_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"Think-1","messages":[{"role":"user","content":"你好"}]}'</pre>`,
      },
      {
        title: '示例：JavaScript',
        html: `<p class="docs-text">浏览器或 Node 都能用，流式读取用 ReadableStream。</p>
          <pre>const response = await fetch('https://infinity-studio-craft.github.io/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: \`Bearer \${process.env.INFINITY_KEY}\`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ model: 'Genius1.2', messages: [{ role: 'user', content: '解释缓存' }] })
});
const data = await response.json();
console.log(data.choices[0].message.content);</pre>`,
      },
      {
        title: '示例：Python',
        html: `<p class="docs-text">用标准库即可，不依赖第三方 SDK。</p>
          <pre>import json, os, urllib.request

request = urllib.request.Request(
    "https://infinity-studio-craft.github.io/v1/chat/completions",
    data=json.dumps({"model": "Think-1", "messages": [{"role": "user", "content": "你好"}]}).encode(),
    headers={"Authorization": f"Bearer {os.environ['INFINITY_KEY']}", "Content-Type": "application/json"},
)
print(json.load(urllib.request.urlopen(request))["choices"][0]["message"]["content"])</pre>`,
      },
      {
        title: '错误码',
        html: `<table><thead><tr><th>状态</th><th>代码</th><th>含义</th></tr></thead><tbody>
          <tr><td class="mono">401</td><td class="mono">NOT_AUTHENTICATED</td><td>需要登录或密钥无效</td></tr>
          <tr><td class="mono">422</td><td class="mono">EMPTY_MESSAGES</td><td>缺少 messages</td></tr>
          <tr><td class="mono">429</td><td class="mono">QUOTA_EXCEEDED</td><td>当日额度用完</td></tr>
          <tr><td class="mono">503</td><td class="mono">UPSTREAM_UNAVAILABLE</td><td>上游暂时不可用，稍后重试</td></tr>
          <tr><td class="mono">513</td><td class="mono">account_data_wrong</td><td>账号数据校验失败</td></tr>
        </tbody></table>
        <p class="docs-text">错误响应统一是 <span class="mono">{ "error": { "code": …, "message": … } }</span>，message 可直接展示给使用者。</p>`,
      },
      {
        title: '配额与计费',
        html: `<p class="docs-text">请求成功才计入用量，失败与中断不计。用量按输入、输出 token 分别计算后再乘以模型倍率，缓存命中部分按缓存读价格结算。逐模型的完整价格在「模型与定价」页，可导出 CSV。</p>
          <p class="docs-text">控制台的「用量」页给出今日、7 天、30 天的真实请求记录，包含模型、来源、token 与状态码，可直接用来核对账单。</p>`,
      },
    ],
  });
}

export function v1Docs(root) {
  root.innerHTML = `
  <div class="mid stack">
    <div class="row"><a class="btn sm ghost" href="/ai/platform">← API 平台</a><span class="spacer"></span><a class="btn sm" href="/ai/anthropic">Anthropic 格式</a></div>
    <div class="eyebrow">OpenAI 格式</div>
    <h1>/v1</h1>
    <p class="lede">两个端点：模型清单与对话补全。请求体与 OpenAI 一致，额外接受 thinking 字段。</p>
    <div class="card">
      <h3>端点</h3>
      <dl class="kv"><dt>模型清单</dt><dd class="mono">GET /v1/models</dd><dt>对话</dt><dd class="mono">POST /v1/chat/completions</dd><dt>流式</dt><dd>请求体里 <span class="mono">"stream": true</span>，返回 <span class="mono">data:</span> 行</dd></dl>
    </div>
    <div class="card">
      <h3>流式片段</h3>
      <div class="code">data: {"choices":[{"delta":{"content":"缓"}}]}
data: {"choices":[{"delta":{"reasoning_content":"先算命中率…"}}]}
data: [DONE]</div>
    </div>
    <div class="notice">模型名区分大小写，例如 <span class="mono">Arc-1.5 Max</span> 中间有空格。</div>
  </div>`;
  document.title = '/v1 · InfinityAI';
}

export function anthropicDocs(root) {
  root.innerHTML = `
  <div class="mid stack">
    <div class="row"><a class="btn sm ghost" href="/ai/platform">← API 平台</a><span class="spacer"></span><a class="btn sm" href="/ai/v1">OpenAI 格式</a></div>
    <div class="eyebrow">Anthropic 格式</div>
    <h1>/anthropic</h1>
    <p class="lede">端点 <span class="mono">POST /anthropic/v1/messages</span>，响应里 thinking 与 text 分成两个块。</p>
    <div class="card">
      <h3>请求</h3>
      <div class="code">{"model":"Think-1 Max","max_tokens":1024,"stream":false,
 "messages":[{"role":"user","content":"总结这周的工作"}]}</div>
    </div>
    <div class="card">
      <h3>流式事件</h3>
      <div class="code">event: message_start
event: content_block_delta
event: message_stop</div>
    </div>
    <div class="notice">不展示思考过程的模型只会返回 text 块，thinking 字段为空。</div>
  </div>`;
  document.title = '/anthropic · InfinityAI';
}
