// InfinityAI 对话页：/ai/chat。对话保存在云端，前端不接触令牌。

import { api, esc, fmtDate, toast, modal, state as sessionState } from '../core.js';
import * as cloud from '../github-cloud.js';
import { renderMarkdown } from '../markdown.js';

const state = {
  items: [],
  currentId: null,
  messages: [],
  all: [],
  models: [],
  streaming: false,
  controller: null,
  usage: null,
};

function chatSettings() {
  const session = sessionState.session;
  return (session && session.authenticated && session.user && session.user.settings) || {};
}

function isDeveloper() {
  const session = sessionState.session;
  return Boolean(session && session.authenticated && session.user && session.user.role === 'developer');
}

const showThinking = () => isDeveloper() || chatSettings().show_thinking !== 'off';
const preferredThinking = () => chatSettings().thinking || 'high';

async function paintUpstreamHint(root) {
  const hint = root.querySelector('#upstream-hint');
  if (!hint) return;
  const upstream = await api('/api/ai/upstream').catch(() => null);
  if (upstream && upstream.ok && upstream.data && upstream.data.configured) {
    hint.textContent = upstream.data.managed === 'server' ? '已接服务端模型' : '已接上游模型';
    return;
  }
  hint.innerHTML = '演示引擎 <a href="/ai/platform/console">接上游模型</a>';
}

function escText(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function chatView(root, context) {
  root.innerHTML = `
  <div class="chat-shell">
    <aside class="chat-side">
      <button class="btn primary block" id="new-chat">新对话</button>
      <div id="chat-list" class="chat-list"></div>
    </aside>
    <section class="chat-main">
      <div class="chat-toolbar">
        <select id="model"></select>
        <select id="thinking"></select>
        <span class="spacer"></span>
        <span class="small faint" id="upstream-hint"></span>
      </div>
      <div class="chat-thread" id="thread"></div>
      <div class="chat-composer">
        <textarea id="prompt" rows="1" placeholder="Enter 发送，Shift+Enter 换行"></textarea>
        <button class="btn primary" id="send">发送</button>
        <button class="btn" id="stop" hidden>停止</button>
      </div>
      <div class="chat-dock" id="dock">
        <div class="dock-actions">
          <button type="button" data-act="copy" title="复制">复制</button>
          <button type="button" data-act="regen" title="重新生成">重生成</button>
          <button type="button" data-act="share" title="分享">分享</button>
          <button type="button" data-act="usage" title="本轮消耗">额度</button>
        </div>
        <div class="dock-usage" id="dock-usage" hidden></div>
      </div>
    </section>
  </div>`;

  document.title = '对话 · InfinityAI';

  const thread = root.querySelector('#thread');
  const listHost = root.querySelector('#chat-list');
  const prompt = root.querySelector('#prompt');
  const dockUsage = root.querySelector('#dock-usage');

  const paintList = () => {
    listHost.innerHTML = state.items.length
      ? state.items.map((item) => `<div class="chat-item ${item.id === state.currentId ? 'active' : ''}" data-id="${esc(String(item.id))}">
          <span class="title">${esc(item.title || '对话')}</span>
          <span class="meta">${esc(fmtDate(item.updated_at || item.created_at))}</span>
        </div>`).join('')
      : '<div class="chat-empty">暂无对话</div>';
    listHost.querySelectorAll('.chat-item').forEach((node) => {
      node.addEventListener('contextmenu', (event) => { event.preventDefault(); askDelete(Number(node.dataset.id)); });
      node.addEventListener('click', () => openConversation(Number(node.dataset.id)));
    });
  };

  const paintMessages = () => {
    const dock = root.querySelector('#dock');
    if (dock) dock.hidden = state.messages.length === 0;
    if (!state.messages.length) {
      thread.innerHTML = '<div class="chat-empty">输入消息开始</div>';
      return;
    }
    thread.innerHTML = state.messages.map((message) => `<div class="msg ${message.role}">
      ${message.thinking && showThinking() ? `<details class="think"><summary>思考</summary><div>${escText(message.thinking)}</div></details>` : ''}
      <div class="body">${message.role === 'user' ? escText(message.content) : renderMarkdown(message.content)}</div>
    </div>`).join('');
    thread.scrollTop = thread.scrollHeight;
  };

  const paintUsage = () => {
    const usage = state.usage;
    if (!usage) { dockUsage.innerHTML = '<div class="small faint">本轮暂无数据</div>'; return; }
    const rows = [
      ['credits', usage.credits],
      ['模型', usage.model],
      ['推理强度', usage.thinking],
      ['输入 token', usage.prompt_tokens],
      ['输出 token', usage.completion_tokens],
      ['缓存命中 token', usage.cached_tokens],
      ['缓存存储 token', usage.cache_write_tokens],
      ['输出速度', `${usage.speed || 0} tok/s`],
    ];
    dockUsage.innerHTML = `<dl class="dock-kv">${rows.map(([label, value]) => `<dt>${esc(label)}</dt><dd>${esc(String(value == null ? '—' : value))}</dd>`).join('')}</dl>`;
  };

  const refreshList = async () => {
    const result = await cloud.listConversations().catch(() => ({ ok: false }));
    state.items = result.ok ? result.items : [];
    paintList();
  };

  const openConversation = async (id) => {
    const item = state.items.find((entry) => entry.id === id);
    if (!item) return;
    const loaded = await cloud.loadConversation(item.id, item.asset ? item.asset.id : 0).catch(() => ({ ok: false }));
    state.currentId = id;
    state.messages = loaded.ok && loaded.conversation ? loaded.conversation.messages || [] : [];
    state.usage = null;
    dockUsage.hidden = true;
    paintList();
    paintMessages();
  };

  const askDelete = (id) => {
    modal({
      title: '删除对话',
      body: '<p class="small muted" style="margin:0">无法恢复。</p>',
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '删除',
          kind: 'danger',
          onClick: async () => {
            await cloud.deleteConversation(id).catch(() => null);
            if (state.currentId === id) {
              state.currentId = null;
              state.messages = [];
              paintMessages();
            }
            await refreshList();
          },
        },
      ],
    });
  };

  const persist = async () => {
    if (!state.messages.length) return;
    const title = (state.messages.find((message) => message.role === 'user') || {}).content || '对话';
    const result = await cloud.saveConversation({ id: state.currentId || 0, title: title.slice(0, 60), messages: state.messages }).catch(() => ({ ok: false }));
    if (!result.ok) { toast('保存失败', 'bad'); return; }
    state.currentId = result.id;
    await refreshList();
  };

  const run = async (text) => {
    if (!text.trim() || state.streaming) return;
    state.messages.push({ role: 'user', content: text });
    await stream();
  };

  const stream = async () => {
    const bubble = { role: 'assistant', content: '', thinking: '' };
    state.messages.push(bubble);
    paintMessages();

    const node = thread.lastElementChild;
    const bodyBox = node.querySelector('.body');
    let thinkWrap = null;
    if (showThinking()) {
      thinkWrap = document.createElement('details');
      thinkWrap.className = 'think';
      thinkWrap.innerHTML = '<summary>思考</summary><div></div>';
      node.insertBefore(thinkWrap, bodyBox);
    }

    state.streaming = true;
    state.controller = new AbortController();
    root.querySelector('#stop').hidden = false;
    root.querySelector('#send').disabled = true;

    const readStream = async (response) => {
      if (!response || !response.ok || !response.body) return false;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(String.fromCharCode(10, 10));
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          const line = block.trim();
          if (!line.startsWith('data:')) continue;
          let event;
          try { event = JSON.parse(line.slice(5).trim()); } catch { continue; }
          if (event.type === 'thinking') {
            bubble.thinking += event.delta;
            if (thinkWrap) { thinkWrap.hidden = false; thinkWrap.querySelector('div').textContent = bubble.thinking; }
          } else if (event.type === 'delta') {
            bubble.content += event.delta;
            bodyBox.innerHTML = renderMarkdown(bubble.content);
            thread.scrollTop = thread.scrollHeight;
          } else if (event.type === 'done') {
            state.usage = event.usage || null;
            paintUsage();
          }
        }
      }
      return Boolean(bubble.content);
    };

    const model = root.querySelector('#model').value;
    const history = state.messages.filter((item) => item.content).map((item) => ({ role: item.role, content: item.content }));
    try {
      // 先走服务端模型（VibeX Qwen3.8-Max，失败自动切真实兜底模型），空答复再退回本地引擎。
      let answered = false;
      try {
        const relayed = await fetch('/api/ai/relay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: state.controller.signal,
          body: JSON.stringify({ model, messages: history, stream: true }),
        });
        answered = await readStream(relayed);
      } catch (error) {
        if (error.name === 'AbortError') throw error;
      }
      if (!answered) {
        bubble.content = '';
        bodyBox.innerHTML = '';
        const local = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: state.controller.signal,
          body: JSON.stringify({ product: 'ai', model, thinking: root.querySelector('#thinking').value, messages: state.messages.filter((message) => message.content) }),
        });
        const ok = await readStream(local);
        if (!ok) {
          const detail = await local.json().catch(() => null);
          throw new Error((detail && detail.message) || '暂时没有拿到回答，请重试');
        }
      }
    } catch (error) {
      if (error.name !== 'AbortError') bodyBox.innerHTML = `<span class="bad">${esc(error.message)}</span>`;
    } finally {
      state.streaming = false;
      state.controller = null;
      root.querySelector('#stop').hidden = true;
      root.querySelector('#send').disabled = false;
      await persist();
    }
  };

  const newChat = () => {
    state.messages = [];
    state.currentId = null;
    state.usage = null;
    dockUsage.hidden = true;
    paintMessages();
    paintList();
    prompt.focus();
  };

  root.querySelector('#new-chat').addEventListener('click', newChat);
  root.querySelector('#stop').addEventListener('click', () => { if (state.controller) state.controller.abort(); });
  root.querySelector('#send').addEventListener('click', () => {
    const text = prompt.value;
    prompt.value = '';
    run(text);
  });
  prompt.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const text = prompt.value;
      prompt.value = '';
      run(text);
    }
  });

  root.querySelector('#dock').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-act]');
    if (!button) return;
    const action = button.dataset.act;
    const last = [...state.messages].reverse().find((message) => message.role === 'assistant');
    if (action === 'copy') {
      if (!last) { toast('没有可复制的内容', 'bad'); return; }
      await navigator.clipboard.writeText(last.content).then(() => toast('已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
      return;
    }
    if (action === 'share') {
      const text = state.messages.map((message) => `${message.role === 'user' ? '我' : 'InfinityAI'}：${message.content}`).join('\n\n');
      await navigator.clipboard.writeText(text).then(() => toast('对话已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
      return;
    }
    if (action === 'regen') {
      const lastUser = [...state.messages].reverse().find((message) => message.role === 'user');
      if (!lastUser || state.streaming) return;
      const index = state.messages.lastIndexOf(lastUser);
      state.messages = state.messages.slice(0, index);
      paintMessages();
      await stream();
      return;
    }
    if (action === 'usage') {
      paintUsage();
      dockUsage.hidden = !dockUsage.hidden;
    }
  });

  (async () => {
    paintUpstreamHint(root);
    const models = await api('/api/ai/models').catch(() => null);
    if (models && models.ok) {
      state.all = models.data.all || [];
      state.models = models.data.models || [];
      const available = new Set(state.models.map((model) => model.id));
      const groups = new Map();
      state.all.forEach((model) => {
        const key = model.id.startsWith('Arc') ? 'Arc' : model.id.startsWith('Think') ? 'Think' : model.id.startsWith('Genius1.2') ? 'Genius1.2' : 'Genius1';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(model);
      });
      root.querySelector('#model').innerHTML = Array.from(groups.entries()).map(([group, list]) => `<optgroup label="${esc(group)}">${list
        .map((model) => `<option value="${esc(model.id)}" ${available.has(model.id) ? '' : 'disabled'}>${esc(model.id)}${available.has(model.id) ? '' : ' · 不可用'}</option>`)
        .join('')}</optgroup>`).join('');
      if (state.models.length) root.querySelector('#model').value = state.models[state.models.length - 1].id;
      const wanted = context && context.query ? context.query.get('model') : '';
      if (wanted && state.available.has(wanted)) root.querySelector('#model').value = wanted;
    }
    const syncThinking = () => {
      const model = state.all.find((item) => item.id === root.querySelector('#model').value);
      const levels = (model && model.thinking) || ['off'];
      root.querySelector('#thinking').innerHTML = levels.map((level) => `<option value="${level}">${level}</option>`).join('');
      const wanted = preferredThinking();
      root.querySelector('#thinking').value = levels.includes(wanted) ? wanted : (levels.includes('high') ? 'high' : levels[0]);
    };
    root.querySelector('#model').addEventListener('change', syncThinking);
    syncThinking();

    paintMessages();
    await refreshList();
  })();
}
