// Infinity Server 控制台：/server/console。节点、模型、配额、日志、密钥与接入配置。

import { api, esc, fmtDate, fmtDateTime, navigate, toast, busy, modal, requireUser } from '../core.js';

const TABS = [
  ['overview', '概览'],
  ['nodes', '节点'],
  ['models', '模型'],
  ['quota', '配额'],
  ['logs', '日志'],
  ['keys', '密钥'],
  ['access', '接入'],
];

const KIND_LABEL = { probe: '检测', request: '请求', node: '节点' };

function num(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return number.toLocaleString('zh-CN');
}

function limitText(limit) {
  return limit > 0 ? num(limit) : '不限';
}

function bar(used, limit) {
  if (limit <= 0) return '<div class="quota-bar"><span style="width:6%"></span></div>';
  const percent = Math.min(100, Math.round((used / limit) * 100));
  const level = percent >= 90 ? 'bad' : percent >= 70 ? 'warn' : '';
  return `<div class="quota-bar ${level}"><span style="width:${percent}%"></span></div>`;
}

export async function serverConsole(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const tab = TABS.some(([key]) => key === context.params.tab) ? context.params.tab : 'overview';
  document.title = 'Server 控制台 · Infinity.Inc';

  root.innerHTML = `
    <div class="console-shell">
      <aside class="console-nav">
        <div class="console-title">∞ Server</div>
        ${TABS.map(([key, label]) => `<button data-tab="${key}" class="${tab === key ? 'active' : ''}">${label}</button>`).join('')}
        <div class="spacer"></div>
        <a class="rail-link" href="/server">产品页</a>
        <a class="rail-link" href="/server/docs">文档</a>
      </aside>
      <section class="console-main" id="console-main"><div class="empty" style="border:none">载入中…</div></section>
    </div>`;

  root.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/server/console/${button.dataset.tab}`));
  });

  const main = root.querySelector('#console-main');
  const summary = await api('/api/server/summary').catch(() => null);
  if (!summary || !summary.ok) {
    main.innerHTML = '<div class="empty">控制台数据读取失败</div>';
    return;
  }
  state.summary = summary.data;

  if (tab === 'nodes') return paintNodes(main, root);
  if (tab === 'models') return paintModels(main, root);
  if (tab === 'quota') return paintQuota(main);
  if (tab === 'logs') return paintLogs(main);
  if (tab === 'keys') return paintKeys(main, root);
  if (tab === 'access') return paintAccess(main, root);
  return paintOverview(main, root);
}

const state = { summary: null };

function paintOverview(main, root) {
  const data = state.summary;
  const quota = data.quota;
  const usage = data.usage;
  main.innerHTML = `
    <div class="console-head">
      <div><h2>概览</h2><p>私有网关的许可、节点与今日用量。</p></div>
      <span class="plan-chip">${esc(String(data.plan).toUpperCase())}</span>
    </div>
    <div class="stat-cards">
      <div class="stat-card"><div class="k">节点</div><div class="v">${data.nodes.length}<span class="unit">/ ${limitText(quota.nodes)}</span></div>${bar(data.nodes.length, quota.nodes)}</div>
      <div class="stat-card"><div class="k">今日请求</div><div class="v">${num(usage.requests)}<span class="unit">/ ${limitText(quota.requests)}</span></div>${bar(usage.requests, quota.requests)}</div>
      <div class="stat-card"><div class="k">今日 token</div><div class="v">${num(usage.tokens)}<span class="unit">/ ${limitText(quota.tokens)}</span></div>${bar(usage.tokens, quota.tokens)}</div>
      <div class="stat-card"><div class="k">接入密钥</div><div class="v">${data.keys.length}</div><div class="small faint">可用模型 ${data.enabled.length} 个</div></div>
    </div>
    <div class="console-grid">
      <div class="card">
        <div class="row"><h3 style="margin:0">最近记录</h3><span class="spacer"></span><button class="btn sm ghost" data-go="logs">全部</button></div>
        ${data.logs.length ? `<table style="margin-top:8px"><thead><tr><th>时间</th><th>类型</th><th>节点</th><th>状态</th><th class="num">延迟</th></tr></thead><tbody>
          ${data.logs.slice(0, 8).map((log) => `<tr>
            <td class="muted small">${esc(fmtDateTime(log.at))}</td>
            <td><span class="badge">${esc(KIND_LABEL[log.kind] || log.kind)}</span></td>
            <td>${esc(log.node || '—')}</td>
            <td class="${log.status >= 400 || log.status === 0 ? 'bad' : 'ok'}">${log.status || '—'}</td>
            <td class="num">${log.latency ? `${log.latency} ms` : '—'}</td>
          </tr>`).join('')}
        </tbody></table>` : '<div class="empty" style="margin-top:8px">还没有记录。添加节点并检测后会出现在这里。</div>'}
      </div>
      <div class="card stack">
        <h3>下一步</h3>
        <button class="btn block" data-go="nodes">添加节点</button>
        <button class="btn block" data-go="keys">创建接入密钥</button>
        <button class="btn block" data-go="access">查看接入配置</button>
        <div class="small faint">节点地址只保存在当前账号的数据里。</div>
      </div>
    </div>
    <div class="card" style="margin-top:10px">
      <h3>当前模型</h3>
      <div class="row wrap" style="gap:6px;margin-top:8px">${data.enabled.map((id) => `<span class="badge mono">${esc(id)}</span>`).join('')}</div>
    </div>`;
  main.querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/server/console/${button.dataset.go}`));
  });
}

function nodeCard(node) {
  const last = node.last_probe;
  const status = last ? (last.ok ? `<span class="badge ok">可用 · ${last.latency} ms</span>` : `<span class="badge bad">不可用</span>`) : '<span class="badge">未检测</span>';
  return `<div class="node-card" data-node="${esc(node.id)}">
    <div class="row"><strong>${esc(node.name)}</strong>${status}<span class="spacer"></span>
      <button class="btn sm" data-probe="${esc(node.id)}">检测</button>
      <button class="btn sm danger" data-remove="${esc(node.id)}">删除</button>
    </div>
    <div class="mono small faint" style="margin-top:4px;word-break:break-all">${esc(node.url)}</div>
    <div class="row small faint" style="margin-top:6px;gap:12px">
      <span>${node.token ? '已配置令牌' : '无令牌'}</span>
      <span>创建于 ${esc(fmtDate(node.created_at))}</span>
      ${last ? `<span>${last.ok ? `${last.models || 0} 个模型` : esc(last.error || '检测失败')}</span>` : ''}
    </div>
  </div>`;
}

function paintNodes(main, root) {
  const data = state.summary;
  main.innerHTML = `
    <div class="console-head">
      <div><h2>节点</h2><p>兼容 OpenAI 格式的推理服务，地址与令牌只保存在这里。</p></div>
      <button class="btn primary sm" id="add-node">添加节点</button>
    </div>
    <div class="stack" id="node-list">
      ${data.nodes.length ? data.nodes.map(nodeCard).join('') : '<div class="empty">还没有节点。添加一台服务后可以检测连通性与模型数量。</div>'}
    </div>
    <div class="notice" style="margin-top:10px">检测会从浏览器直接请求节点的 <span class="mono">/v1/models</span>；节点需要允许跨域，否则会显示跨域失败。</div>`;

  main.querySelector('#add-node').addEventListener('click', () => {
    modal({
      title: '添加节点',
      body: `<div class="stack" style="gap:10px">
        <label class="field"><span>名称</span><input id="node-name" maxlength="40" placeholder="例如 机房 A"></label>
        <label class="field"><span class="required">地址</span><input id="node-url" placeholder="https://inference.example.com" autocomplete="off"></label>
        <label class="field"><span>令牌</span><input id="node-token" type="password" placeholder="可选，Bearer 令牌" autocomplete="off"></label>
      </div>`,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '添加',
          kind: 'primary',
          onClick: async ({ mask }) => {
            const url = mask.querySelector('#node-url').value.trim();
            if (!url) { toast('地址不能为空', 'bad'); return false; }
            const response = await api('/api/server/nodes', {
              method: 'POST',
              body: {
                name: mask.querySelector('#node-name').value.trim(),
                url,
                token: mask.querySelector('#node-token').value,
              },
            });
            if (!response.ok) { toast(response.data && response.data.message ? response.data.message : '添加失败', 'bad'); return false; }
            toast('节点已添加', 'ok');
            navigate('/server/console/nodes');
            return true;
          },
        },
      ],
    });
  });

  main.querySelectorAll('[data-probe]').forEach((button) => {
    button.addEventListener('click', async () => {
      const node = data.nodes.find((item) => item.id === button.dataset.probe);
      if (!node) return;
      await busy(button, async () => {
        const started = performance.now();
        let ok = false;
        let models = 0;
        let error = '';
        try {
          const response = await fetch(`${node.url.replace(/\/$/, '')}/v1/models`, {
            headers: node.token ? { Authorization: `Bearer ${node.token}` } : {},
          });
          const payload = await response.json().catch(() => null);
          ok = response.ok;
          models = payload && Array.isArray(payload.data) ? payload.data.length : 0;
          if (!response.ok) error = `HTTP ${response.status}`;
        } catch (failure) {
          error = '跨域或地址不可达';
        }
        const latency = Math.round(performance.now() - started);
        await api(`/api/server/nodes/${node.id}`, {
          method: 'PATCH',
          body: { last_probe: { ok, latency, models, error, at: Date.now() } },
        }).catch(() => null);
        await api('/api/server/logs', {
          method: 'POST',
          body: { kind: 'probe', node: node.name, status: ok ? 200 : 0, latency, note: ok ? `${models} 个模型` : error },
        }).catch(() => null);
        if (ok) toast(`连接正常 · ${latency} ms · ${models} 个模型`, 'ok');
        else toast(`检测失败：${error}`, 'bad');
        const refreshed = await api('/api/server/summary').catch(() => null);
        if (refreshed && refreshed.ok) state.summary = refreshed.data;
        navigate('/server/console/nodes');
      });
    });
  });

  main.querySelectorAll('[data-remove]').forEach((button) => {
    button.addEventListener('click', async () => {
      const node = data.nodes.find((item) => item.id === button.dataset.remove);
      if (!node) return;
      const response = await api(`/api/server/nodes/${node.id}`, { method: 'DELETE' });
      if (!response.ok) { toast('删除失败', 'bad'); return; }
      toast('节点已删除', 'ok');
      navigate('/server/console/nodes');
    });
  });
}

function paintModels(main, root) {
  const data = state.summary;
  const selected = new Set(data.enabled);
  main.innerHTML = `
    <div class="console-head">
      <div><h2>模型</h2><p>按许可选择网关对外提供的模型。</p></div>
      <button class="btn primary sm" id="save-models">保存</button>
    </div>
    <div class="model-checks">
      ${data.models.map((id) => `<label class="model-check">
        <input type="checkbox" value="${esc(id)}" ${selected.has(id) ? 'checked' : ''}>
        <span class="mono">${esc(id)}</span>
      </label>`).join('')}
    </div>
    <div class="notice" style="margin-top:10px">可用模型由 Server 规格决定，共 ${data.models.length} 个。</div>`;

  main.querySelector('#save-models').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const models = Array.from(main.querySelectorAll('.model-check input:checked')).map((input) => input.value);
      if (!models.length) { toast('至少选择一个模型', 'bad'); return; }
      const response = await api('/api/server/models', { method: 'POST', body: { models } });
      if (!response.ok) { toast('保存失败', 'bad'); return; }
      toast('已保存', 'ok');
      navigate('/server/console/models');
    });
  });
}

function paintQuota(main) {
  const data = state.summary;
  const quota = data.quota;
  const usage = data.usage;
  const rows = [
    ['节点', data.nodes.length, quota.nodes],
    ['今日请求', usage.requests, quota.requests],
    ['今日 token', usage.tokens, quota.tokens],
  ];
  main.innerHTML = `
    <div class="console-head"><div><h2>配额</h2><p>按 Server 规格限制，记录来自控制台的检测与测试请求。</p></div><span class="plan-chip">${esc(String(data.plan).toUpperCase())}</span></div>
    <div class="card stack">
      ${rows.map(([label, used, limit]) => `<div class="quota-row">
        <div class="row"><span>${esc(label)}</span><span class="spacer"></span><span class="mono small">${num(used)} / ${limitText(limit)}</span></div>
        ${bar(used, limit)}
      </div>`).join('')}
    </div>
    <div class="card" style="margin-top:10px">
      <h3>说明</h3>
      <div class="small muted">超出限制后网关返回 429。规格调整在账户设置里完成。</div>
      <a class="btn sm" style="margin-top:8px" href="/account/settings">账户设置</a>
    </div>`;
}

function paintLogs(main) {
  const data = state.summary;
  main.innerHTML = `
    <div class="console-head">
      <div><h2>日志</h2><p>节点检测与测试请求的记录。</p></div>
      <button class="btn sm" id="refresh-logs">刷新</button>
    </div>
    <div class="card" style="padding:0;overflow:auto">
      ${data.logs.length ? `<table><thead><tr><th>时间</th><th>类型</th><th>节点</th><th>模型</th><th>状态</th><th class="num">延迟</th><th class="num">token</th><th>备注</th></tr></thead><tbody>
        ${data.logs.map((log) => `<tr>
          <td class="muted small nowrap">${esc(fmtDateTime(log.at))}</td>
          <td><span class="badge">${esc(KIND_LABEL[log.kind] || log.kind)}</span></td>
          <td>${esc(log.node || '—')}</td>
          <td class="mono small">${esc(log.model || '—')}</td>
          <td class="${log.status >= 400 || log.status === 0 ? 'bad' : 'ok'}">${log.status || '—'}</td>
          <td class="num">${log.latency ? `${log.latency} ms` : '—'}</td>
          <td class="num">${log.tokens ? num(log.tokens) : '—'}</td>
          <td class="muted small">${esc(log.note || '')}</td>
        </tr>`).join('')}
      </tbody></table>` : '<div class="empty" style="border:none">还没有日志</div>'}
    </div>`;
  main.querySelector('#refresh-logs').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/server/summary').catch(() => null);
      if (response && response.ok) state.summary = response.data;
      paintLogs(main);
    });
  });
}

function paintKeys(main, root) {
  const data = state.summary;
  main.innerHTML = `
    <div class="console-head">
      <div><h2>密钥</h2><p>接入网关时替代登录态，吊销后立即失效。</p></div>
      <button class="btn primary sm" id="new-server-key">创建密钥</button>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      ${data.keys.length ? `<table><thead><tr><th>标签</th><th>密钥</th><th>创建时间</th><th></th></tr></thead><tbody>
        ${data.keys.map((item) => `<tr>
          <td>${esc(item.label)}</td>
          <td class="mono small">${esc(item.masked)}</td>
          <td class="muted small">${esc(fmtDate(item.created_at))}</td>
          <td class="num"><button class="btn sm danger" data-revoke="${esc(item.id)}">吊销</button></td>
        </tr>`).join('')}
      </tbody></table>` : '<div class="empty" style="border:none">还没有接入密钥</div>'}
    </div>`;

  main.querySelector('#new-server-key').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/server/keys', { method: 'POST', body: { label: '接入密钥' } });
      if (!response.ok) { toast('创建失败', 'bad'); return; }
      modal({
        title: '接入密钥',
        body: `<div class="stack" style="gap:10px">
          <div class="code" style="word-break:break-all;white-space:pre-wrap">${esc(response.data.key.key)}</div>
          <div class="small faint">关闭后不再完整显示。</div>
        </div>`,
        actions: [
          {
            label: '复制',
            kind: 'primary',
            onClick: async () => {
              await navigator.clipboard.writeText(response.data.key.key).then(() => toast('已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
              return false;
            },
          },
          { label: '关闭', kind: 'ghost' },
        ],
      });
      navigate('/server/console/keys');
    });
  });

  main.querySelectorAll('[data-revoke]').forEach((button) => {
    button.addEventListener('click', async () => {
      const response = await api(`/api/server/keys/${button.dataset.revoke}`, { method: 'DELETE' });
      if (!response.ok) { toast('吊销失败', 'bad'); return; }
      toast('已吊销', 'ok');
      navigate('/server/console/keys');
    });
  });
}

async function paintAccess(main, root) {
  const data = state.summary;
  main.innerHTML = '<div class="empty" style="border:none">生成配置…</div>';
  const config = await api('/api/server/config').catch(() => null);
  if (!config || !config.ok) { main.innerHTML = '<div class="empty">配置生成失败</div>'; return; }
  const info = config.data;
  main.innerHTML = `
    <div class="console-head">
      <div><h2>接入</h2><p>把网关地址与密钥填进客户端。</p></div>
      <button class="btn sm" id="download-config">下载 config.json</button>
    </div>
    <div class="console-grid">
      <div class="card stack">
        <h3>连接信息</h3>
        <dl class="kv">
          <dt>Base URL</dt><dd class="mono small" style="word-break:break-all">${esc(info.base_url)}</dd>
          <dt>Anthropic</dt><dd class="mono small" style="word-break:break-all">${esc(info.anthropic_url)}</dd>
          <dt>密钥</dt><dd class="mono small" style="word-break:break-all">${esc(info.api_key || '还没有密钥')}</dd>
          <dt>模型</dt><dd class="small">${esc(info.models.join(', '))}</dd>
        </dl>
        <div class="row wrap">
          <button class="btn sm" data-copy="${esc(info.base_url)}">复制地址</button>
          <button class="btn sm" data-copy="${esc(info.api_key)}">复制密钥</button>
          <button class="btn sm primary" id="test-request">发送测试请求</button>
        </div>
        <div id="test-result"></div>
      </div>
      <div class="card stack">
        <h3>curl</h3>
        <div class="code" style="white-space:pre-wrap;word-break:break-all">${esc(info.curl)}</div>
        <div class="notice">测试请求会真实调用 <span class="mono">/v1/chat/completions</span>，并计入用量与日志。</div>
      </div>
    </div>
    <div class="card" style="margin-top:10px">
      <h3>config.json</h3>
      <div class="code" style="white-space:pre-wrap;max-height:280px;overflow:auto">${esc(info.config)}</div>
    </div>`;

  main.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!button.dataset.copy) { toast('还没有密钥', 'bad'); return; }
      await navigator.clipboard.writeText(button.dataset.copy).then(() => toast('已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
    });
  });

  main.querySelector('#download-config').addEventListener('click', () => {
    const blob = new Blob([info.config], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'infinity-server.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  });

  main.querySelector('#test-request').addEventListener('click', async (event) => {
    const result = main.querySelector('#test-result');
    if (!info.api_key) { toast('先创建接入密钥', 'bad'); return; }
    await busy(event.currentTarget, async () => {
      const model = info.models[0] || 'Think-1';
      const started = performance.now();
      const response = await fetch('/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${info.api_key}` },
        body: JSON.stringify({ product: 'infinity', model, messages: [{ role: 'user', content: '用一句话说明网关已经连通' }] }),
      }).catch(() => null);
      const latency = Math.round(performance.now() - started);
      if (!response) { result.innerHTML = '<div class="notice bad">请求失败</div>'; return; }
      const payload = await response.json().catch(() => null);
      const usage = payload && payload.usage ? payload.usage : null;
      const tokens = usage ? usage.total_tokens : 0;
      await api('/api/server/logs', {
        method: 'POST',
        body: { kind: 'request', node: 'gateway', model, status: response.status, latency, tokens, note: '控制台测试请求' },
      }).catch(() => null);
      result.innerHTML = response.ok && payload
        ? `<div class="notice ok">${esc((payload.choices && payload.choices[0].message.content) || '已连通')}</div>
           <div class="small faint" style="margin-top:6px">${latency} ms · ${tokens} token</div>`
        : '<div class="notice bad">网关返回错误</div>';
      const refreshed = await api('/api/server/summary').catch(() => null);
      if (refreshed && refreshed.ok) state.summary = refreshed.data;
    });
  });
}
