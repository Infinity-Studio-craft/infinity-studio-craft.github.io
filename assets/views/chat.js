// InfinityAI 对话页：/ai/chat。对话只保存到云端（GitHub 私有仓库的 Release）。

import { api, esc, fmtDate, toast, modal, state as sessionState } from '../core.js';
import * as cloud from '../github-cloud.js';
import { renderMarkdown } from '../markdown.js';

const state = {
  token: '',
  login: '',
  repo: '',
  items: [],
  currentId: null,
  currentRelease: null,
  messages: [],
  models: [],
  all: [],
  streaming: false,
  controller: null,
};

function chatSettings() {
  const session = sessionState.session;
  return (session && session.authenticated && session.user && session.user.settings) || {};
}

const showThinking = () => chatSettings().show_thinking !== 'off';
const preferredThinking = () => chatSettings().thinking || 'high';

function escText(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function chatView(root) {
  root.innerHTML = `
  <div class="chat-shell">
    <aside class="chat-side">
      <button class="btn primary block" id="new-chat">新对话</button>
      <div id="cloud-slot" class="chat-cloud"></div>
      <div id="chat-list" class="chat-list"></div>
    </aside>
    <section class="chat-main">
      <div class="chat-toolbar">
        <select id="model"></select>
        <select id="thinking"></select>
        <span class="spacer"></span>
      </div>
      <div class="chat-thread" id="thread"></div>
      <div class="chat-composer">
        <textarea id="prompt" rows="1" placeholder="Enter 发送，Shift+Enter 换行"></textarea>
        <button class="btn primary" id="send">发送</button>
        <button class="btn" id="stop" hidden>停止</button>
      </div>
    </section>
  </div>`;

  document.title = '对话 · InfinityAI';

  const thread = root.querySelector('#thread');
  const listHost = root.querySelector('#chat-list');
  const cloudHost = root.querySelector('#cloud-slot');
  const prompt = root.querySelector('#prompt');

  const paintCloud = () => {
    if (state.repo) {
      cloudHost.innerHTML = `<div class="chat-cloud-row"><span class="dot-ok"></span><span class="mono">${esc(state.login)}</span><button class="btn sm ghost" id="disconnect">断开</button></div>`;
      cloudHost.querySelector('#disconnect').addEventListener('click', () => {
        state.token = '';
        state.login = '';
        state.repo = '';
        state.items = [];
        cloud.rememberToken('');
        paintCloud();
        paintList();
        paintMessages();
      });
      return;
    }
    cloudHost.innerHTML = `<div class="chat-connect">
      <input id="gh-token" placeholder="GitHub 令牌" autocomplete="off">
      <button class="btn sm primary" id="gh-connect">连接</button>
    </div>`;
    cloudHost.querySelector('#gh-connect').addEventListener('click', async (event) => {
      const token = cloudHost.querySelector('#gh-token').value.trim();
      if (!token) { toast('填入令牌', 'bad'); return; }
      event.currentTarget.disabled = true;
      await connect(token);
      event.currentTarget.disabled = false;
    });
  };

  const paintList = () => {
    if (!state.items.length) {
      listHost.innerHTML = '<div class="chat-empty">暂无对话</div>';
      return;
    }
    listHost.innerHTML = state.items.map((item) => `<div class="chat-item ${item.id === state.currentId ? 'active' : ''}" data-id="${esc(String(item.id))}">
      <span class="title">${esc(item.title || '对话')}</span>
      <span class="meta">${esc(fmtDate(item.updated_at || item.created_at))}</span>
    </div>`).join('');
    listHost.querySelectorAll('.chat-item').forEach((node) => {
      node.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        askDelete(Number(node.dataset.id));
      });
      node.addEventListener('click', () => openConversation(Number(node.dataset.id)));
    });
  };

  const paintMessages = () => {
    if (!state.repo) {
      thread.innerHTML = '<div class="chat-empty">连接 GitHub 后开始对话，记录保存在私有仓库的 Release 里。</div>';
      return;
    }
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

  const connect = async (token) => {
    const me = await cloud.whoami(token).catch(() => ({ ok: false }));
    if (!me.ok) { toast('令牌无效', 'bad'); return; }
    const repo = await cloud.ensureRepo(token, me.login).catch(() => ({ ok: false }));
    if (!repo.ok) { toast('需要 repo 权限', 'bad'); return; }
    state.token = token;
    state.login = me.login;
    state.repo = repo.repo;
    cloud.rememberToken(token);
    paintCloud();
    await refreshList();
    paintMessages();
    toast(repo.created ? '已创建私有仓库' : '已连接', 'ok');
  };

  const refreshList = async () => {
    if (!state.repo) { state.items = []; paintList(); return; }
    const result = await cloud.listConversations(state.token, state.repo).catch(() => ({ ok: false }));
    state.items = result.ok ? result.items : [];
    paintList();
  };

  const openConversation = async (id) => {
    const item = state.items.find((entry) => entry.id === id);
    if (!item) return;
    const loaded = await cloud.loadConversation(state.token, state.repo, item.id, item.asset ? item.asset.id : null).catch(() => ({ ok: false }));
    state.currentId = id;
    state.currentRelease = item;
    state.messages = loaded.ok && loaded.conversation ? loaded.conversation.messages || [] : [];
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
            await cloud.deleteConversation(state.token, state.repo, id).catch(() => null);
            if (state.currentId === id) {
              state.currentId = null;
              state.currentRelease = null;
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
    if (!state.repo) return;
    const title = (state.messages.find((message) => message.role === 'user') || {}).content || '对话';
    let releaseId = state.currentRelease ? state.currentRelease.id : null;
    if (!releaseId) {
      const created = await cloud.createConversation(state.token, state.repo, title.slice(0, 60)).catch(() => ({ ok: false }));
      if (!created.ok) { toast('保存失败', 'bad'); return; }
      releaseId = created.release.id;
      state.currentId = releaseId;
      state.currentRelease = { id: releaseId, title: created.release.title };
    }
    const uploaded = await cloud.uploadConversation(state.token, state.repo, releaseId, {
      title: title.slice(0, 60),
      updated_at: new Date().toISOString(),
      messages: state.messages,
    }).catch(() => ({ ok: false }));
    if (!uploaded.ok) { toast('保存失败', 'bad'); return; }
    await refreshList();
  };

  const ask = async (text) => {
    if (!text.trim() || state.streaming || !state.repo) return;
    state.messages.push({ role: 'user', content: text });
    const bubble = { role: 'assistant', content: '', thinking: '' };
    state.messages.push(bubble);
    paintMessages();

    const node = thread.lastElementChild;
    const bodyBox = node.querySelector('.body');
    let thinkWrap = node.querySelector('.think');
    if (!thinkWrap && showThinking()) {
      thinkWrap = document.createElement('details');
      thinkWrap.className = 'think';
      thinkWrap.innerHTML = '<summary>思考</summary><div></div>';
      node.insertBefore(thinkWrap, bodyBox);
    }
    const thinkBody = thinkWrap ? thinkWrap.querySelector('div') : null;

    state.streaming = true;
    state.controller = new AbortController();
    root.querySelector('#stop').hidden = false;
    root.querySelector('#send').disabled = true;

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: state.controller.signal,
        body: JSON.stringify({
          product: 'ai',
          model: root.querySelector('#model').value,
          thinking: root.querySelector('#thinking').value,
          messages: state.messages.filter((message) => message.content),
        }),
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split('\n\n');
        buffer = blocks.pop() || '';
        for (const block of blocks) {
          const line = block.trim();
          if (!line.startsWith('data:')) continue;
          let event;
          try { event = JSON.parse(line.slice(5).trim()); } catch { continue; }
          if (event.type === 'thinking') {
            bubble.thinking += event.delta;
            if (thinkWrap && showThinking()) {
              thinkWrap.hidden = false;
              thinkBody.textContent = bubble.thinking;
            }
          } else if (event.type === 'delta') {
            bubble.content += event.delta;
            bodyBox.innerHTML = renderMarkdown(bubble.content);
            thread.scrollTop = thread.scrollHeight;
          }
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
    state.currentRelease = null;
    paintMessages();
    paintList();
    prompt.focus();
  };

  root.querySelector('#new-chat').addEventListener('click', newChat);
  root.querySelector('#stop').addEventListener('click', () => { if (state.controller) state.controller.abort(); });
  root.querySelector('#send').addEventListener('click', () => {
    const text = prompt.value;
    prompt.value = '';
    ask(text);
  });
  prompt.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const text = prompt.value;
      prompt.value = '';
      ask(text);
    }
  });

  (async () => {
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

    const token = cloud.recallToken();
    if (token) {
      const me = await cloud.whoami(token).catch(() => ({ ok: false }));
      if (me.ok) {
        const repo = await cloud.ensureRepo(token, me.login).catch(() => ({ ok: false }));
        if (repo.ok) {
          state.token = token;
          state.login = me.login;
          state.repo = repo.repo;
        }
      }
    }
    paintCloud();
    paintMessages();
    await refreshList();
  })();
}
