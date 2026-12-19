// 自有服务：Microsoft 全家桶接入、iMessage、InfinityVideo。
// 数据都走 static-backend 的同源 API，页面只负责展示与操作。

import { api, esc, fmtDate, toast, modal } from '../core.js';

const MICROSOFT_SERVICES = [
  { id: 'github', name: 'GitHub', scope: 'repo · read:user', desc: '仓库、Issue 与发布流', ready: true, note: '已可直接授权接入' },
  { id: 'microsoft', name: 'Microsoft 账户', scope: 'User.Read · offline_access', desc: '单点登录与个人资料', ready: false, note: '需要 Entra 应用注册（client id）后才能授权' },
  { id: 'entra', name: 'Entra ID', scope: 'Directory.Read · User.ReadWrite', desc: '租户、用户与组', ready: false, note: '需要 Entra 应用注册与管理员同意' },
  { id: 'azure', name: 'Azure', scope: 'Management.Read · Subscription.Read', desc: '订阅与资源组', ready: false, note: '需要 Azure 服务主体' },
  { id: 'graph', name: 'Microsoft Graph', scope: 'Mail.Read · Files.Read', desc: '邮件、文件与日历', ready: false, note: '随 Microsoft 账户一并授权' },
  { id: 'teams', name: 'Teams', scope: 'Chat.Read · ChannelMessage.Send', desc: '频道与消息', ready: false, note: '随 Microsoft 账户一并授权' },
];

export function servicesView(root, context) {
  const tab = ['microsoft', 'cloudflare', 'imessage', 'video'].includes(context.params.tab) ? context.params.tab : 'microsoft';
  root.innerHTML = `
    <div class="console-shell">
      <aside class="console-nav">
        <div class="console-title">∞ 服务</div>
        <button data-tab="microsoft" class="${tab === 'microsoft' ? 'active' : ''}">Microsoft 家族</button>
        <button data-tab="cloudflare" class="${tab === 'cloudflare' ? 'active' : ''}">Cloudflare</button>
        <button data-tab="imessage" class="${tab === 'imessage' ? 'active' : ''}">iMessage</button>
        <button data-tab="video" class="${tab === 'video' ? 'active' : ''}">InfinityVideo</button>
      </aside>
      <section class="console-main"><div class="console-tab" id="svc-tab"></div></section>
    </div>`;
  root.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => { location.hash = ''; window.history.pushState({}, '', `/services/${button.dataset.tab}`); window.dispatchEvent(new PopStateEvent('popstate')); });
  });
  const host = root.querySelector('#svc-tab');
  if (tab === 'microsoft') paintMicrosoft(host);
  if (tab === 'cloudflare') paintCloudflare(host);
  if (tab === 'imessage') paintIMessage(host);
  if (tab === 'video') paintVideo(host);
}

async function paintCloudflare(host) {
  const RELAY = 'https://infinity-relay.pages.dev';
  host.innerHTML = `
    <div class="console-head"><div><h2>Cloudflare</h2><p>推理走 Workers AI，中转部署在 Pages Functions，浏览器不接触任何令牌。</p></div>
      <div class="row"><button class="btn sm" id="cf-probe">测一次真实回答</button></div></div>
    <div class="chunk-grid wide" id="cf-grid">
      <div class="stat-card"><div class="k">中转状态</div><div class="v" id="cf-state">检测中…</div><div class="small faint" id="cf-latency">—</div></div>
      <div class="stat-card"><div class="k">域名</div><div class="v small mono">infinity-relay.pages.dev</div><div class="small faint">Pages Functions</div></div>
      <div class="stat-card"><div class="k">推理后端</div><div class="v small">Workers AI</div><div class="small faint">gpt-oss-120b · qwen3.8-27b</div></div>
      <div class="stat-card"><div class="k">上游上报模型</div><div class="v" id="cf-models">—</div><div class="small faint">/api/ai/status</div></div>
    </div>
    <div class="card stack" id="cf-result" hidden></div>`;

  const stateNode = host.querySelector('#cf-state');
  const latencyNode = host.querySelector('#cf-latency');
  const modelsNode = host.querySelector('#cf-models');

  const statusTimer = setTimeout(() => { if (stateNode && stateNode.textContent === '检测中…') { stateNode.textContent = '未响应'; stateNode.className = 'v bad'; } }, 6000);
  fetch(RELAY + '/api/ai/status')
    .then(async (response) => {
      const data = response.ok ? await response.json().catch(() => ({})) : {};
      const models = (data && (data.models || data.available)) || [];
      if (stateNode) { stateNode.textContent = response.ok ? '在线' : '异常 ' + response.status; stateNode.className = 'v ' + (response.ok ? 'ok' : 'bad'); }
      if (modelsNode) modelsNode.textContent = Array.isArray(models) ? String(models.length) : '—';
      clearTimeout(statusTimer);
    })
    .catch(() => {
      if (stateNode) { stateNode.textContent = '不可达'; stateNode.className = 'v bad'; }
      clearTimeout(statusTimer);
    });

  const probe = host.querySelector('#cf-probe');
  if (!probe) return;
  probe.addEventListener('click', async () => {
    const box = host.querySelector('#cf-result');
    box.hidden = false;
    box.innerHTML = '<div class="small faint">正在请求模型…</div>';
    const started = performance.now();
    try {
      const response = await fetch(RELAY + '/api/ai/relay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'Think-1', messages: [{ role: 'user', content: '只回答两个字：在线' }], stream: false }),
      });
      const ms = Math.round(performance.now() - started);
      if (latencyNode) latencyNode.textContent = ms + ' ms';
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.message || ('HTTP ' + response.status));
      box.innerHTML = `<div class="row"><strong>往返 ${ms} ms</strong><span class="spacer"></span><span class="badge ok">${esc(String(data.model || 'workers-ai'))}</span></div>
        <div class="small muted" style="white-space:pre-wrap">${esc(String(data.text || '').slice(0, 400))}</div>
        ${data.thinking ? `<details class="think"><summary>思考</summary><div>${esc(String(data.thinking).slice(0, 1200))}</div></details>` : ''}`;
    } catch (error) {
      box.innerHTML = '<span class="bad">' + esc(String((error && error.message) || error)) + '</span>';
    }
  });
}

async function paintMicrosoft(host) {
  host.innerHTML = `<div class="console-head"><div><h2>Microsoft 家族</h2><p>自有接入：一户一授权，凭据只存在服务端。</p></div></div>
    <div class="chunk-grid wide" id="ms-grid"></div>`;
  const response = await api('/api/services/catalog').catch(() => null);
  const linked = (response && response.data && response.data.linked) || {};
  host.querySelector('#ms-grid').innerHTML = MICROSOFT_SERVICES.map((service) => {
    const state = linked[service.id];
    return `<div class="card stack">
      <div class="row"><strong>${esc(service.name)}</strong><span class="spacer"></span><span class="badge ${state ? 'ok' : ''}">${state ? '已接入' : '未接入'}</span></div>
      <div class="small muted">${esc(service.desc)}</div>
      <div class="small faint mono">${esc(service.scope)}</div>
      ${!service.ready ? `<div class="small faint">${esc(service.note)}</div>` : ''}
      ${state ? `<div class="row wrap"><span class="small">API 密钥 ${esc(state.key || '—')}</span><span class="spacer"></span>
        <button class="btn sm" data-rotate="${service.id}">轮换密钥</button>
        <button class="btn sm danger" data-unlink="${service.id}">删除密钥</button></div>`
        : `<div class="row"><button class="btn sm ${service.ready ? 'primary' : ''}" data-link="${service.id}" ${service.ready ? '' : 'disabled'}>生成 API 密钥</button></div>`}
    </div>`;
  }).join('');

  host.querySelectorAll('[data-link]').forEach((button) => button.addEventListener('click', async () => {
    const result = await api('/api/services/link', { method: 'POST', body: { service: button.dataset.link } });
    if (!result.ok) { toast('接入失败', 'bad'); return; }
    toast(`已生成 API 密钥 ${result.data.key}`, 'ok');
    paintMicrosoft(host);
  }));
  host.querySelectorAll('[data-rotate]').forEach((button) => button.addEventListener('click', async () => {
    const result = await api('/api/services/link', { method: 'POST', body: { service: button.dataset.rotate, rotate: true } });
    if (!result.ok) { toast('轮换失败', 'bad'); return; }
    toast('密钥已轮换', 'ok');
    paintMicrosoft(host);
  }));
  host.querySelectorAll('[data-unlink]').forEach((button) => button.addEventListener('click', async () => {
    const result = await api('/api/services/unlink', { method: 'POST', body: { service: button.dataset.unlink } });
    if (!result.ok) { toast('操作失败', 'bad'); return; }
    paintMicrosoft(host);
  }));
}

async function paintIMessage(host) {
  host.innerHTML = `<div class="console-head"><div><h2>iMessage</h2><p>站内公开聊天：频道、消息与成员。</p></div><button class="btn primary sm" id="im-new">新建频道</button></div>
    <div class="grid" style="grid-template-columns:220px minmax(0,1fr);gap:14px">
      <div class="card stack" id="im-channels" style="align-self:start"></div>
      <div class="card stack"><div class="row"><strong id="im-title">选择一个频道</strong><span class="spacer"></span><span class="small faint" id="im-count"></span></div>
        <div id="im-thread" style="max-height:420px;overflow:auto;display:grid;gap:8px"></div>
        <div class="row"><input id="im-input" placeholder="发一条消息" style="flex:1"><button class="btn primary sm" id="im-send">发送</button></div>
      </div>
    </div>`;
  let current = null;
  const listHost = host.querySelector('#im-channels');
  const thread = host.querySelector('#im-thread');

  const paintChannels = async () => {
    const response = await api('/api/imessage/channels').catch(() => null);
    const channels = (response && response.data && response.data.channels) || [];
    listHost.innerHTML = channels.length
      ? channels.map((item) => `<button class="btn sm ${current === item.id ? 'primary' : ''}" data-ch="${item.id}">${esc(item.name)}</button>`).join('')
      : '<div class="small faint">还没有频道</div>';
    listHost.querySelectorAll('[data-ch]').forEach((button) => button.addEventListener('click', () => openChannel(button.dataset.ch)));
    return channels;
  };

  const openChannel = async (id) => {
    current = id;
    await paintChannels();
    const response = await api(`/api/imessage/channels/${id}`).catch(() => null);
    const channel = response && response.data && response.data.channel;
    host.querySelector('#im-title').textContent = channel ? channel.name : '频道';
    const messages = (channel && channel.messages) || [];
    host.querySelector('#im-count').textContent = `${messages.length} 条消息`;
    thread.innerHTML = messages.length
      ? messages.map((message) => `<div class="small"><strong>${esc(message.author)}</strong> <span class="faint">${esc(fmtDate(message.at))}</span><div>${esc(message.text)}</div></div>`).join('')
      : '<div class="small faint">还没有消息</div>';
    thread.scrollTop = thread.scrollHeight;
  };

  host.querySelector('#im-new').addEventListener('click', () => {
    modal({
      title: '新建频道',
      body: '<label class="field"><span>频道名</span><input name="name" maxlength="30" placeholder="例如 general"></label>',
      actions: [
        { label: '创建', kind: 'primary', onClick: async () => {
          const name = (document.querySelector('[name=name]') || {}).value || '';
          const result = await api('/api/imessage/channels', { method: 'POST', body: { name } });
          if (!result.ok) { toast('创建失败', 'bad'); return false; }
          await paintChannels();
          openChannel(result.data.channel.id);
          return true;
        } },
        { label: '取消', kind: 'ghost' },
      ],
    });
  });

  host.querySelector('#im-send').addEventListener('click', async () => {
    const input = host.querySelector('#im-input');
    if (!current || !input.value.trim()) return;
    const result = await api(`/api/imessage/channels/${current}/messages`, { method: 'POST', body: { text: input.value.trim() } });
    if (!result.ok) { toast('发送失败', 'bad'); return; }
    input.value = '';
    openChannel(current);
  });

  const channels = await paintChannels();
  if (channels.length) openChannel(channels[0].id);
}

async function paintVideo(host) {
  host.innerHTML = `<div class="console-head"><div><h2>InfinityVideo</h2><p>视频发布与观看：标题、地址、观看数。</p></div><button class="btn primary sm" id="vd-new">发布视频</button></div>
    <div class="chunk-grid wide" id="vd-grid"></div>`;
  const grid = host.querySelector('#vd-grid');
  const paint = async () => {
    const response = await api('/api/video/list').catch(() => null);
    const videos = (response && response.data && response.data.videos) || [];
    grid.innerHTML = videos.length
      ? videos.map((video) => `<div class="card stack">
          <strong>${esc(video.title)}</strong>
          <div class="small muted">${esc(video.author)} · ${esc(fmtDate(video.at))} · ${video.views || 0} 次观看</div>
          <div class="small mono">${esc(video.url)}</div>
          <div class="row"><button class="btn sm" data-play="${esc(video.id)}">播放</button><span class="spacer"></span><button class="btn sm danger" data-del="${esc(video.id)}">删除</button></div>
        </div>`).join('')
      : '<div class="card"><div class="small faint">还没有视频</div></div>';
    grid.querySelectorAll('[data-play]').forEach((button) => button.addEventListener('click', async () => {
      await api(`/api/video/${button.dataset.play}/view`, { method: 'POST' });
      const video = videos.find((item) => item.id === button.dataset.play);
      if (video) window.open(video.url, '_blank', 'noopener');
      paint();
    }));
    grid.querySelectorAll('[data-del]').forEach((button) => button.addEventListener('click', async () => {
      await api(`/api/video/${button.dataset.del}`, { method: 'DELETE' });
      paint();
    }));
  };
  host.querySelector('#vd-new').addEventListener('click', () => {
    modal({
      title: '发布视频',
      body: `<div class="stack" style="gap:10px">
        <label class="field"><span>标题</span><input name="title" maxlength="80"></label>
        <label class="field"><span>视频地址</span><input name="url" placeholder="https://"></label>
      </div>`,
      actions: [
        { label: '发布', kind: 'primary', onClick: async () => {
          const title = (document.querySelector('[name=title]') || {}).value || '';
          const url = (document.querySelector('[name=url]') || {}).value || '';
          const result = await api('/api/video/create', { method: 'POST', body: { title, url } });
          if (!result.ok) { toast('发布失败', 'bad'); return false; }
          paint();
          return true;
        } },
        { label: '取消', kind: 'ghost' },
      ],
    });
  });
  await paint();
}
