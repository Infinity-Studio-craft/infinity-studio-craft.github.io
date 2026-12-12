// InfinityAI：产品主页、平台、控制台与接口文档。

import { api, esc, fmtDate, navigate, toast, busy, modal, state, sectionHead, requireUser } from '../core.js';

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
    <p class="lede">同一份模型目录，既能在这里对话，也能用 OpenAI 或 Anthropic 的格式接入你自己的服务。</p>
    <div class="hero-actions">
      <a class="btn primary" href="/ai/ai.html">打开对话</a>
      <a class="btn" href="/ai/platform">API 平台</a>
      <a class="btn ghost" href="/ai/subscribe">订阅规格</a>
    </div>
    ${user ? `<div class="small muted" style="margin-top:12px">当前账号：${esc(user.username)} · AI 规格 <span class="plan-chip">${esc((user.plans.ai || 'free').toUpperCase())}</span> · 今日对话 ${(user.usage.ai || {}).day || 0} 次</div>` : ''}
  </section>

  <section class="section">
    ${sectionHead('模型目录', '按规格开放；思考档位决定是否展示推理过程。')}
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

export function chatRedirect() {
  return () => {
    location.replace('/ai/ai.html');
  };
}

export function aiPlatform(root, context) {
  const user = context.user;
  root.innerHTML = `
  <section class="hero" style="padding-bottom:20px">
    <div class="eyebrow">InfinityAI Platform</div>
    <h1>API 平台</h1>
    <p class="lede">把模型接进你自己的服务：控制台看用量与模型范围，文档给请求与错误码。</p>
    <div class="hero-actions">
      <a class="btn primary" href="/ai/platform/console">打开控制台</a>
      <a class="btn" href="/ai/platform/docs">接口文档</a>
      ${user ? '' : '<a class="btn ghost" href="/ai/platform/login">登录平台</a>'}
    </div>
  </section>
  <div class="grid cols-3">
    <div class="card"><h3>兼容层</h3><p class="muted small">OpenAI 与 Anthropic 两种格式，模型名与站内一致。</p></div>
    <div class="card"><h3>用量</h3><p class="muted small">按天与按周统计，超限先降档再拒绝。</p></div>
    <div class="card"><h3>模型范围</h3><p class="muted small">由 AI 订阅规格决定，控制台里能直接看到可用清单。</p></div>
  </div>`;
  document.title = 'API 平台 · Infinity.Inc';
}

export async function aiConsole(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const models = await api('/api/ai/models').catch(() => null);
  const plan = models ? models.data.plan : 'free';
  const list = models ? models.data.models : [];
  const usage = user.usage.ai || {};
  root.innerHTML = `
    <div class="stack">
      ${sectionHead('控制台', '当前浏览器会话直接调用接口，不需要另外申请密钥。', '<a class="btn sm" href="/ai/platform/docs">接口文档</a>')}
      <div class="grid cols-3">
        <div class="card tight"><div class="small faint">规格</div><div style="font-size:20px;font-weight:640">${esc(plan.toUpperCase())}</div></div>
        <div class="card tight"><div class="small faint">今日对话</div><div style="font-size:20px;font-weight:640">${usage.day || 0}</div></div>
        <div class="card tight"><div class="small faint">可用模型</div><div style="font-size:20px;font-weight:640">${list.length}</div></div>
      </div>

      <div class="card">
        <h3>可用模型</h3>
        <div class="row wrap" style="gap:6px;margin-top:8px">
          ${list.map((model) => `<span class="badge mono">${esc(model.id)}</span>`).join('')}
        </div>
      </div>

      <div class="card stack">
        <div class="row"><h3 style="margin:0">API 密钥</h3><span class="spacer"></span><button class="btn sm" id="new-key">创建密钥</button></div>
        <div id="key-list"><div class="small faint">读取中…</div></div>
        <div class="tiny faint">密钥可以放在 Authorization: Bearer 里直接调用 /v1 与 /anthropic。</div>
      </div>

      <div class="card">
        <h3>用量</h3>
        <table>
          <thead><tr><th>指标</th><th class="num">数值</th></tr></thead>
          <tbody>
            <tr><td>今日对话</td><td class="num">${usage.day || 0}</td></tr>
            <tr><td>累计 credits</td><td class="num">${Number(usage.coins || 0).toFixed(2)}</td></tr>
            <tr><td>可用模型</td><td class="num">${list.length}</td></tr>
            <tr><td>当前规格</td><td class="num">${esc(plan.toUpperCase())}</td></tr>
          </tbody>
        </table>
      </div>

      <div class="card stack">
        <h3>试运行</h3>
        <label class="field"><span>模型</span><select id="try-model">${list.map((model) => `<option value="${esc(model.id)}">${esc(model.id)}</option>`).join('')}</select></label>
        <label class="field"><span>提示</span><input id="try-prompt" value="用三句话说明缓存为什么能省钱"></label>
        <div class="row"><button class="btn primary" id="try-run">发送请求</button><span class="small faint">走 /v1/chat/completions</span></div>
        <pre class="code" id="try-out" style="max-height:280px;overflow:auto">等待请求…</pre>
      </div>
    </div>`;
  document.title = '控制台 · Infinity.Inc';

  root.querySelector('#try-run').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const model = root.querySelector('#try-model').value;
      const prompt = root.querySelector('#try-prompt').value;
      const response = await fetch('/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ product: 'ai', model, messages: [{ role: 'user', content: prompt }] }),
      });
      const data = await response.json().catch(() => ({}));
      const message = data.choices && data.choices[0] ? data.choices[0].message.content : JSON.stringify(data);
      root.querySelector('#try-out').textContent = `${JSON.stringify({ model: data.model, usage: data.usage, infinity: data.infinity }, null, 2)}\n\n${message}`;
    });
  });

  const keyHost = root.querySelector('#key-list');
  const paintKeys = async () => {
    const response = await api('/api/ai/keys').catch(() => null);
    const keys = response && response.ok ? response.data.keys : [];
    if (!keys.length) {
      keyHost.innerHTML = '<div class="small faint">还没有密钥</div>';
      return;
    }
    keyHost.innerHTML = `<div class="stack" style="gap:8px">${keys.map((item) => `<div class="row small wrap">
      <span class="mono">${esc(item.masked)}</span>
      <span class="muted">${esc(item.label)}</span>
      <span class="spacer"></span>
      <span class="faint">${esc(fmtDate(item.created_at))}</span>
      <button class="btn sm danger" data-revoke="${esc(item.key)}">撤销</button>
    </div>`).join('')}</div>`;
    keyHost.querySelectorAll('[data-revoke]').forEach((button) => {
      button.addEventListener('click', async () => {
        const result = await api(`/api/ai/keys/${button.dataset.revoke}`, { method: 'DELETE' });
        if (!result.ok) { toast('撤销失败', 'bad'); return; }
        toast('已撤销', 'ok');
        paintKeys();
      });
    });
  };

  root.querySelector('#new-key').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/ai/keys', { method: 'POST', body: { label: '控制台密钥' } });
      if (!response.ok) { toast('创建失败', 'bad'); return; }
      const key = response.data.key;
      modal({
        title: '新密钥',
        body: `<div class="stack" style="gap:10px">
          <div class="code" style="word-break:break-all;white-space:pre-wrap">${esc(key)}</div>
          <div class="small faint">关闭后不再完整显示，请先复制。</div>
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
      paintKeys();
    });
  });

  paintKeys();
}

export function aiDocs(root) {
  root.innerHTML = `
  <div class="mid stack">
    <div class="row"><a class="btn sm ghost" href="/ai/platform">← API 平台</a></div>
    <div class="eyebrow">文档</div>
    <h1>接口文档</h1>
    <p class="lede">两个入口：<span class="mono">/v1</span> 与 <span class="mono">/anthropic</span>。鉴权用当前浏览器会话，或正式版的 Bearer 密钥。</p>

    <div class="card">
      <h3>GET /v1/models</h3>
      <p class="muted small">返回当前账号可用的模型。未登录时返回 Free 规格的清单。</p>
      <div class="code">{"object":"list","data":[{"id":"Think-1","object":"model","owned_by":"infinity"}]}</div>
    </div>

    <div class="card">
      <h3>POST /v1/chat/completions</h3>
      <p class="muted small">请求字段：model、messages、stream、thinking。思考过程放在 reasoning_content。</p>
      <div class="code">{"model":"Genius1.2",
 "messages":[{"role":"user","content":"解释缓存"}],
 "stream":false,
 "thinking":"high"}</div>
      <p class="muted small" style="margin-top:10px">响应附带 infinity 字段，说明实际使用的规格与估算 credits。</p>
      <div class="code">{"choices":[{"message":{"role":"assistant","content":"…","reasoning_content":"…"}}],
 "usage":{"prompt_tokens":42,"completion_tokens":180,"total_tokens":222},
 "infinity":{"plan":"pro","downgraded":false,"credits":0.7}}</div>
    </div>

    <div class="card">
      <h3>POST /anthropic/v1/messages</h3>
      <p class="muted small">请求字段：model、messages、max_tokens、stream。响应 content 里同时给出 thinking 与 text 块。</p>
      <div class="code">{"id":"msg_…","type":"message","role":"assistant","model":"Arc-1.5",
 "content":[{"type":"thinking","thinking":"…"},{"type":"text","text":"…"}],
 "stop_reason":"end_turn",
 "usage":{"input_tokens":16,"output_tokens":240}}</div>
    </div>

    <div class="card">
      <h3>错误码</h3>
      <table><thead><tr><th>状态</th><th>代码</th><th>含义</th></tr></thead><tbody>
        <tr><td class="mono">401</td><td class="mono">NOT_AUTHENTICATED</td><td>需要登录</td></tr>
        <tr><td class="mono">422</td><td class="mono">EMPTY_MESSAGES</td><td>缺少 messages</td></tr>
        <tr><td class="mono">403</td><td class="mono">DOWNLOAD_CLOSED</td><td>测试阶段下载通道关闭</td></tr>
        <tr><td class="mono">513</td><td class="mono">account_data_wrong</td><td>账号数据校验失败</td></tr>
        <tr><td class="mono">239</td><td class="mono">Microsoft Auth</td><td>需要 Microsoft 验证窗口</td></tr>
      </tbody></table>
    </div>

    <div class="notice">规格不包含某个模型时，请求会回落到同规格下最接近的模型，并在响应里标注 downgraded。</div>
  </div>`;
  document.title = '接口文档 · Infinity.Inc';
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
