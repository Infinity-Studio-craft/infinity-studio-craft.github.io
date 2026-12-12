// InfinityAI 对话页：/ai/chat。历史存进 GitHub 私有仓库的 Release。

import { api, esc, fmtDate, toast, modal, state as sessionState } from '../core.js';
import * as cloud from '../github-cloud.js';
import { renderMarkdown } from '../markdown.js';

const LOCAL_KEY = 'infinity.chat.local';

function chatSettings() {
  const session = sessionState.session;
  return (session && session.authenticated && session.user && session.user.settings) || {};
}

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
  plan: 'free',
  streaming: false,
  controller: null,
};

function escText(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function showThinkingEnabled() { return chatSettings().show_thinking !== 'off'; }

function preferredThinking() { return chatSettings().thinking || 'high'; }

function localStore() {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function localSave(list) {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(list)); } catch { /* 忽略 */ }
}

export function chatView(root) {
  root.innerHTML = `
  <div class="chat-shell">
    <aside class="chat-side">
      <button class="btn primary block" id="new-chat">新建对话</button>
      <div id="cloud-state" class="chat-cloud"></div>
      <div id="chat-list" class="chat-list"></div>
    </aside>
    <section class="chat-main">
      <div class="chat-toolbar">
        <select id="model" title="模型"></select>
        <select id="thinking" title="思考档位"></select>
        <span class="spacer"></span>
        <span class="small faint" id="chat-status"></span>
      </div>
      <div class="chat-thread" id="thread"></div>
      <div class="chat-composer">
        <textarea id="prompt" rows="2" placeholder="输入消息，Enter 发送，Shift+Enter 换行"></textarea>
        <div class="stack" style="gap:6px;align-content:end">
          <button class="btn primary" id="send">发送</button>
          <button class="btn sm" id="stop" hidden>停止</button>
        </div>
      </div>
    </section>
  </div>`;

  document.title = 'InfinityAI 对话';

  const thread = root.querySelector('#thread');
  const listHost = root.querySelector('#chat-list');
  const cloudHost = root.querySelector('#cloud-state');
  const status = root.querySelector('#chat-status');

  const paintCloud = () => {
    if (state.repo) {
      cloudHost.innerHTML = `<div class="small">已连接 <span class="mono">${esc(state.repo)}</span></div>
        <button class="btn sm ghost" id="disconnect">断开</button>`;
      cloudHost.querySelector('#disconnect').addEventListener('click', () => {
        state.token = '';
        state.login = '';
        state.repo = '';
        cloud.rememberToken('');
        paintCloud();
        paintList();
        toast('已断开，之后只保存在本机', 'ok');
      });
      return;
    }
    cloudHost.innerHTML = `<details class="cloud-connect">
      <summary class="small">连接 GitHub 保存历史</summary>
      <div class="stack" style="gap:6px;margin-top:8px">
        <input id="gh-token" placeholder="GitHub 令牌（repo 权限）" autocomplete="off">
        <button class="btn sm" id="gh-connect">连接</button>
        <div class="tiny faint">对话写入 ${esc('infinity-chat-data')} 私有仓库的 Release；未连接时只存在本机。</div>
      </div>
    </details>`;
    cloudHost.querySelector('#gh-connect').addEventListener('click', async (event) => {
      const token = cloudHost.querySelector('#gh-token').value.trim();
      if (!token) { toast('请先填入令牌', 'bad'); return; }
      event.currentTarget.disabled = true;
      await connect(token);
      event.currentTarget.disabled = false;
    });
  };

  const paintList = () => {
    if (!state.items.length) {
      listHost.innerHTML = '<div class="empty" style="padding:18px;font-size:12px">暂无对话</div>';
      return;
    }
    listHost.innerHTML = state.items.map((item) => `<div class="chat-item ${item.id === state.currentId ? 'active' : ''}" data-id="${esc(String(item.id))}">
      <div class="title">${esc(item.title || '对话')}</div>
      <div class="meta">${esc(fmtDate(item.updated_at || item.created_at))}</div>
      <button class="btn sm ghost" data-del="${esc(String(item.id))}" title="删除">✕</button>
    </div>`).join('');
    listHost.querySelectorAll('.chat-item').forEach((node) => {
      node.addEventListener('click', (event) => {
        if (event.target.closest('[data-del]')) return;
        openConversation(Number(node.dataset.id));
      });
    });
    listHost.querySelectorAll('[data-del]').forEach((button) => {
      button.addEventListener('click', async (event) => {
        event.stopPropagation();
        await removeConversation(Number(button.dataset.del));
      });
    });
  };

  const paintMessages = () => {
    if (!state.messages.length) {
      thread.innerHTML = `<div class="empty" style="border:none;padding:40px 16px">输入消息开始对话</div>`;
      return;
    }
    thread.innerHTML = state.messages.map((message) => `<div class="msg ${message.role}">
      <div class="who">${message.role === 'user' ? '你' : 'InfinityAI'}</div>
      ${message.thinking && showThinkingEnabled() ? `<details class="think"><summary>思考过程</summary><div>${escText(message.thinking)}</div></details>` : ''}
      <div class="body">${message.role === 'user' ? escText(message.content) : renderMarkdown(message.content)}</div>
    </div>`).join('');
    thread.scrollTop = thread.scrollHeight;
  };

  const connect = async (token) => {
    const me = await cloud.whoami(token).catch(() => ({ ok: false }));
    if (!me.ok) { toast('令牌无效', 'bad'); return; }
    const repo = await cloud.ensureRepo(token, me.login).catch(() => ({ ok: false }));
    if (!repo.ok) { toast('无法访问仓库（需要 repo 权限）', 'bad'); return; }
    state.token = token;
    state.login = me.login;
    state.repo = repo.repo;
    cloud.rememberToken(token);
    paintCloud();

    const local = localStore();
    if (local.length) {
      let moved = 0;
      for (const item of local) {
        const created = await cloud.createConversation(token, state.repo, item.title || '对话').catch(() => ({ ok: false }));
        if (!created.ok) continue;
        const uploaded = await cloud.uploadConversation(token, state.repo, created.release.id, {
          title: item.title || '对话',
          updated_at: new Date(item.updated_at || Date.now()).toISOString(),
          messages: item.messages || [],
        }).catch(() => ({ ok: false }));
        if (uploaded.ok) moved += 1;
      }
      if (moved) {
        localSave([]);
        toast(`已同步 ${moved} 个本地对话`, 'ok');
      }
    }

    await refreshList();
    toast(repo.created ? '已创建私有仓库并连接' : '已连接', 'ok');
  };

  const refreshList = async () => {
    if (state.repo) {
      const result = await cloud.listConversations(state.token, state.repo).catch(() => ({ ok: false }));
      state.items = result.ok ? result.items.map((item) => ({ ...item, source: 'cloud' })) : [];
    } else {
      state.items = localStore().map((item) => ({ ...item, source: 'local' }));
    }
    paintList();
  };

  const openConversation = async (id) => {
    if (state.repo) {
      const item = state.items.find((entry) => entry.id === id);
      if (!item) return;
      const loaded = await cloud.loadConversation(state.token, state.repo, item.id, item.asset ? item.asset.id : null).catch(() => ({ ok: false }));
      state.currentId = id;
      state.currentRelease = item;
      state.messages = loaded.ok && loaded.conversation ? loaded.conversation.messages || [] : [];
    } else {
      const item = localStore().find((entry) => entry.id === id);
      if (!item) return;
      state.currentId = id;
      state.currentRelease = null;
      state.messages = item.messages || [];
    }
    paintList();
    paintMessages();
    status.textContent = state.repo ? '' : '仅保存在本机';
  };

  const removeConversation = async (id) => {
    modal({
      title: '删除对话',
      body: '<p class="small muted" style="margin:0">删除后无法恢复。</p>',
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '删除',
          kind: 'danger',
          onClick: async () => {
            if (state.repo) await cloud.deleteConversation(state.token, state.repo, id).catch(() => null);
            else localSave(localStore().filter((item) => item.id !== id));
            if (state.currentId === id) {
              state.currentId = null;
              state.currentRelease = null;
              state.messages = [];
              paintMessages();
            }
            await refreshList();
            toast('已删除', 'ok');
          },
        },
      ],
    });
  };

  const persist = async () => {
    const title = (state.messages.find((message) => message.role === 'user') || {}).content || '新对话';
    if (!state.repo) {
      const list = localStore();
      const id = state.currentId || Date.now();
      const entry = { id, title: title.slice(0, 60), messages: state.messages, updated_at: Date.now() };
      const index = list.findIndex((item) => item.id === id);
      if (index >= 0) list[index] = entry; else list.unshift(entry);
      localSave(list);
      state.currentId = id;
      await refreshList();
      status.textContent = '仅保存在本机';
      return;
    }
    let releaseId = state.currentRelease ? state.currentRelease.id : null;
    if (!releaseId) {
      const created = await cloud.createConversation(state.token, state.repo, title.slice(0, 60)).catch(() => ({ ok: false }));
      if (!created.ok) { toast('保存到 GitHub 失败', 'bad'); return; }
      releaseId = created.release.id;
      state.currentRelease = { id: releaseId, title: created.release.title };
      state.currentId = releaseId;
    }
    const uploaded = await cloud.uploadConversation(state.token, state.repo, releaseId, {
      title: title.slice(0, 60),
      updated_at: new Date().toISOString(),
      messages: state.messages,
    }).catch(() => ({ ok: false }));
    if (!uploaded.ok) { toast('保存到 GitHub 失败', 'bad'); return; }
    await refreshList();
    status.textContent = '已保存到 GitHub';
  };

  const ask = async (text) => {
    if (!text.trim() || state.streaming) return;
    state.messages.push({ role: 'user', content: text });
    paintMessages();

    const bubble = { role: 'assistant', content: '', thinking: '' };
    state.messages.push(bubble);
    paintMessages();
    const node = thread.lastElementChild;
    const bodyBox = node.querySelector('.body');
    const thinkWrap = document.createElement('details');
    thinkWrap.className = 'think';
    thinkWrap.hidden = true;
    thinkWrap.innerHTML = '<summary>思考过程</summary><div></div>';
    node.insertBefore(thinkWrap, bodyBox);
    const thinkBody = thinkWrap.querySelector('div');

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
            if (showThinkingEnabled()) {
              thinkWrap.hidden = false;
              thinkBody.textContent = bubble.thinking;
            }
          } else if (event.type === 'delta') {
            bubble.content += event.delta;
            bodyBox.innerHTML = renderMarkdown(bubble.content);
            thread.scrollTop = thread.scrollHeight;
          } else if (event.type === 'notice') {
            status.textContent = event.text;
          }
        }
      }
    } catch (error) {
      if (error.name === 'AbortError') status.textContent = '已停止';
      else bodyBox.innerHTML = `<span class="bad">${esc(error.message)}</span>`;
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
    root.querySelector('#prompt').focus();
  };

  root.querySelector('#new-chat').addEventListener('click', newChat);
  root.querySelector('#stop').addEventListener('click', () => { if (state.controller) state.controller.abort(); });
  root.querySelector('#send').addEventListener('click', () => {
    const box = root.querySelector('#prompt');
    const text = box.value;
    box.value = '';
    ask(text);
  });
  root.querySelector('#prompt').addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const box = event.currentTarget;
      const text = box.value;
      box.value = '';
      ask(text);
    }
  });

  (async () => {
    const models = await api('/api/ai/models').catch(() => null);
    if (models && models.ok) {
      state.all = models.data.all || [];
      state.models = models.data.models || [];
      state.plan = models.data.plan || 'free';
      const available = new Set(state.models.map((model) => model.id));
      const groups = new Map();
      state.all.forEach((model) => {
        const key = model.id.startsWith('Arc') ? 'Arc' : model.id.startsWith('Think') ? 'Think' : model.id.startsWith('Genius1.2') ? 'Genius1.2' : 'Genius1';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(model);
      });
      root.querySelector('#model').innerHTML = Array.from(groups.entries()).map(([group, list]) => `<optgroup label="${esc(group)}">${list
        .map((model) => `<option value="${esc(model.id)}" ${available.has(model.id) ? '' : 'disabled'}>${esc(model.id)}${available.has(model.id) ? '' : ' · 规格不含'}</option>`)
        .join('')}</optgroup>`).join('');
      if (state.models.length) root.querySelector('#model').value = state.models[state.models.length - 1].id;
    }
    const syncThinking = () => {
      const model = state.all.find((item) => item.id === root.querySelector('#model').value);
      const levels = (model && model.thinking) || ['off'];
      root.querySelector('#thinking').innerHTML = levels.map((level) => `<option value="${level}">思考 ${level}</option>`).join('');
      const wanted = preferredThinking();
      root.querySelector('#thinking').value = levels.includes(wanted) ? wanted : (levels.includes('high') ? 'high' : levels[0]);
    };
    root.querySelector('#model').addEventListener('change', syncThinking);
    syncThinking();

    paintCloud();
    paintMessages();
    const token = cloud.recallToken();
    if (token) {
      state.token = token;
      const me = await cloud.whoami(token).catch(() => ({ ok: false }));
      if (me.ok) {
        const repo = await cloud.ensureRepo(token, me.login).catch(() => ({ ok: false }));
        if (repo.ok) {
          state.login = me.login;
          state.repo = repo.repo;
          paintCloud();
        }
      }
    }
    await refreshList();
    status.textContent = state.repo ? '' : '仅保存在本机';
  })();
}
