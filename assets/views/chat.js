// InfinityAI 对话页：/ai/chat。对话保存在云端，前端不接触令牌。

import { api, esc, fmtDate, toast, modal, state as sessionState } from '../core.js';
import * as cloud from '../github-cloud.js';
import { renderMarkdown } from '../markdown.js';
import { MODELS } from '../catalog-data.js';
import { shareUrl, shareMarkdown, readShareFromLocation } from '../share.js';

const state = {
  items: [],
  cache: new Map(),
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

function paintSharedView(root, shared) {
  const messages = shared.messages || [];
  const stamp = new Date(shared.at || Date.now());
  root.innerHTML = `
    <div class="shared-shell">
      <header class="shared-head">
        <div>
          <h1>${esc(shared.title || '分享的对话')}</h1>
          <p class="small faint">${esc(stamp.toLocaleString('zh-CN'))}${shared.model ? ` · ${esc(shared.model)}` : ''} · ${messages.length} 条消息 · 只读</p>
        </div>
        <div class="row">
          <button class="btn sm" id="shared-copy">复制全文</button>
          <button class="btn sm" id="shared-md">下载 Markdown</button>
          <a class="btn sm primary" href="/ai/chat">开始我自己的对话</a>
        </div>
      </header>
      <div class="shared-thread">
        ${messages.map((message) => `
          <article class="msg ${message.role === 'assistant' ? 'assistant' : 'user'}">
            ${message.thinking ? `<details class="think"><summary>思考</summary><div>${esc(message.thinking)}</div></details>` : ''}
            <div class="body">${message.role === 'assistant' ? renderMarkdown(message.content) : esc(message.content)}</div>
          </article>`).join('')}
      </div>
      <footer class="shared-foot">
        <span class="small faint">这份内容由分享链接自带，不依赖任何服务器存档。</span>
      </footer>
    </div>`;
  document.title = `${shared.title || '分享的对话'} · InfinityAI`;
  const plain = messages.map((message) => `${message.role === 'assistant' ? 'InfinityAI' : '我'}：${message.content}`).join('\n\n');
  const copy = root.querySelector('#shared-copy');
  if (copy) copy.addEventListener('click', () => {
    navigator.clipboard.writeText(plain).then(() => toast('已复制全文', 'ok')).catch(() => toast('复制失败', 'bad'));
  });
  const download = root.querySelector('#shared-md');
  if (download) download.addEventListener('click', () => {
    const blob = new Blob([shareMarkdown(messages, shared)], { type: 'text/markdown;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${(shared.title || 'infinity-chat').replace(/[\\/:*?"<>|]/g, '-')}.md`;
    link.click();
    toast('已下载 Markdown', 'ok');
  });
}




function readParams() {
  const stored = (() => {
    try { return JSON.parse(localStorage.getItem('infinity.chat.params') || '{}'); } catch { return {}; }
  })();
  const payload = { thinking: stored.thinking || 'default' };
  if (Number.isFinite(Number(stored.temperature)) && stored.temperature !== '' && stored.temperature !== null) payload.temperature = Number(stored.temperature);
  if (Number(stored.max_tokens) > 0) payload.max_tokens = Number(stored.max_tokens);
  if (stored.expose_thinking) payload.expose_thinking = true;
  return payload;
}

function writeParams(patch) {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem('infinity.chat.params') || '{}'); } catch { stored = {}; }
  Object.assign(stored, patch);
  try { localStorage.setItem('infinity.chat.params', JSON.stringify(stored)); } catch { /* 忽略 */ }
}

function scrollPrefs() {
  try {
    const raw = localStorage.getItem('infinity.chat.scroll');
    if (raw === 'manual') return 'manual';
  } catch { /* 忽略 */ }
  return 'follow';
}

function setScrollPrefs(value) {
  try { localStorage.setItem('infinity.chat.scroll', value); } catch { /* 忽略 */ }
}

function languageOf(code) {
  const match = String(code.className || '').match(/language-([\w-]+)/);
  return match ? match[1].toLowerCase() : '';
}

function runnableKind(language) {
  if (language === 'html' || language === 'htm') return 'html';
  if (language === 'js' || language === 'javascript' || language === 'mjs') return 'js';
  if (language === 'css') return 'css';
  return '';
}

function runnerDocument(source, kind) {
  const nl = String.fromCharCode(10);
  if (kind === 'html') return source;
  if (kind === 'css') {
    return ['<!doctype html><meta charset="utf-8"><style>', source, '</style>',
      '<body style="font:15px system-ui;padding:16px"><h1>样式预览</h1><p>这段 CSS 应用在示例结构上的效果。</p><button>按钮</button><input placeholder="输入框">'].join(nl);
  }
  return [
    '<!doctype html><meta charset="utf-8">',
    '<body style="font:13px ui-monospace;margin:0;padding:12px">',
    '<pre id="out" style="white-space:pre-wrap;margin:0"></pre>',
    '<script>',
    'const out = document.getElementById("out");',
    'const write = (value) => { out.textContent += value + String.fromCharCode(10); };',
    'const log = (...args) => write(args.map((item) => { try { return typeof item === "object" ? JSON.stringify(item) : String(item); } catch { return String(item); } }).join(" "));',
    'const native = console.log.bind(console); console.log = log; console.error = log; console.warn = log;',
    'try { const result = eval(' + JSON.stringify(source) + '); if (result !== undefined) log(result); } catch (error) { write("错误: " + (error && error.message ? error.message : error)); }',
    '</scr' + 'ipt>',
  ].join(nl);
}

function runInSandbox(source, language) {
  const kind = runnableKind(language);
  if (!kind) return false;
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.style.cssText = 'position:fixed;inset:10% 6% auto 6%;height:66vh;width:88%;z-index:9999;border:1px solid var(--line,#dbe3f5);border-radius:12px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.35)';
  const close = document.createElement('button');
  close.textContent = '关闭运行窗口';
  close.className = 'btn sm';
  close.style.cssText = 'position:fixed;right:7%;top:calc(10% - 40px);z-index:10000';
  const dispose = () => { frame.remove(); close.remove(); };
  close.addEventListener('click', dispose);
  frame.srcdoc = runnerDocument(source, kind);
  document.body.appendChild(frame);
  document.body.appendChild(close);
  return true;
}

function decorateCodeBlocks(scope) {
  scope.querySelectorAll('pre').forEach((pre) => {
    if (pre.dataset.toolbar === '1') return;
    pre.dataset.toolbar = '1';
    const code = pre.querySelector('code') || pre;
    const language = languageOf(code);
    const source = code.innerText;
    const bar = document.createElement('div');
    bar.className = 'code-bar';
    bar.innerHTML = '<span class="code-lang">' + esc(language || 'code') + '</span><span class="spacer"></span>';

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'code-btn';
    copy.textContent = '复制';
    copy.addEventListener('click', () => {
      navigator.clipboard.writeText(source)
        .then(() => { copy.textContent = '已复制'; setTimeout(() => { copy.textContent = '复制'; }, 1200); })
        .catch(() => toast('复制失败', 'bad'));
    });
    bar.appendChild(copy);

    const extMap = { python: 'py', javascript: 'js', js: 'js', typescript: 'ts', html: 'html', css: 'css', json: 'json', bash: 'sh', sh: 'sh', shell: 'sh' };
    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'code-btn';
    download.textContent = '下载';
    download.addEventListener('click', () => {
      const blob = new Blob([source], { type: 'text/plain;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'infinity-snippet.' + (extMap[language] || 'txt');
      link.click();
      toast('已下载', 'ok');
    });
    bar.appendChild(download);

    if (runnableKind(language)) {
      const run = document.createElement('button');
      run.type = 'button';
      run.className = 'code-btn primary';
      run.textContent = '运行';
      run.addEventListener('click', () => {
        if (!runInSandbox(source, language)) toast('这段代码不能直接运行', 'bad');
      });
      bar.appendChild(run);
    }

    const wrap = document.createElement('div');
    wrap.className = 'code-block';
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(bar);
    wrap.appendChild(pre);
  });
}

export function chatView(root, context) {
  const shared = readShareFromLocation();
  if (shared) {
    paintSharedView(root, shared);
    return;
  }
  root.innerHTML = `
  <div class="chat-shell">
    <aside class="chat-side">
      <button class="btn primary block" id="new-chat">新对话</button>
      <div id="chat-list" class="chat-list"></div>
    </aside>
    <section class="chat-main">
      <div class="chat-thread" id="thread"></div>
      <div class="chat-dock" id="dock">
        <div class="dock-actions">
          <button type="button" data-act="copy" title="复制">复制</button>
          <button type="button" data-act="regen" title="重新生成">重生成</button>
          <button type="button" data-act="share" title="分享">分享</button>
          <button type="button" data-act="usage" title="本轮消耗">额度</button>
        </div>
        <div class="dock-usage" id="dock-usage" hidden></div>
      </div>
      <div class="composer">
        <div class="composer-box">
          <textarea id="prompt" rows="1" placeholder="输入消息，Enter 发送，Shift+Enter 换行"></textarea>
          <div class="composer-bar">
            <div class="composer-left">
              <label class="composer-chip" title="模型"><span class="chip-dot"></span><select id="model"></select></label>
              <label class="composer-chip" title="思考强度"><select id="thinking"></select></label>
              <button type="button" class="composer-btn" id="params-toggle" title="参数">参数</button>
              <button type="button" class="composer-btn" id="follow-toggle" title="自动跟随输出">跟随</button>
            </div>
            <div class="composer-right">
              <span class="small faint" id="upstream-hint"></span>
              <button class="composer-send" id="send" title="发送" aria-label="发送">↑</button>
              <button class="composer-btn" id="stop" hidden>停止</button>
            </div>
          </div>
        </div>
        <div class="composer-params" id="params-panel" hidden>
          <label class="param"><span>温度</span><input id="param-temperature" type="number" min="0" max="2" step="0.1" value="0.7"></label>
          <label class="param"><span>最大输出</span><input id="param-maxtokens" type="number" min="0" step="256" placeholder="不限"></label>
          <label class="param"><span>思考内容</span><select id="param-expose"><option value="0">不显示</option><option value="1">返回</option></select></label>
          <span class="small faint">留空表示使用服务端默认值</span>
        </div>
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


  const stage = root.querySelector('#thread');
  let follow = scrollPrefs() === 'follow';
  const jump = document.createElement('button');
  jump.type = 'button';
  jump.className = 'chat-jump';
  jump.title = '回到底部';
  jump.textContent = '↓';
  jump.hidden = true;
  root.querySelector('.chat-main').appendChild(jump);

  const nearBottom = () => stage.scrollHeight - stage.scrollTop - stage.clientHeight < 80;

  const applyScroll = () => {
    if (!follow) {
      jump.hidden = nearBottom();
      return;
    }
    stage.scrollTop = stage.scrollHeight;
    jump.hidden = true;
  };

  stage.addEventListener('scroll', () => {
    jump.hidden = nearBottom();
    if (!nearBottom() && follow) {
      follow = false;
      setScrollPrefs('manual');
      const toggle = root.querySelector('#follow-toggle');
      if (toggle) toggle.classList.remove('on');
    }
  }, { passive: true });

  const followToggle = root.querySelector('#follow-toggle');
  if (followToggle) {
    if (follow) followToggle.classList.add('on');
    followToggle.addEventListener('click', () => {
      follow = !follow;
      setScrollPrefs(follow ? 'follow' : 'manual');
      followToggle.classList.toggle('on', follow);
      if (follow) applyScroll();
    });
  }

  jump.addEventListener('click', () => {
    follow = true;
    setScrollPrefs('follow');
    const toggle = root.querySelector('#follow-toggle');
    if (toggle) toggle.classList.add('on');
    stage.scrollTop = stage.scrollHeight;
    jump.hidden = true;
  });


  const paramsToggle = root.querySelector('#params-toggle');
  const paramsPanel = root.querySelector('#params-panel');
  if (paramsToggle && paramsPanel) {
    const stored = (() => {
      try { return JSON.parse(localStorage.getItem('infinity.chat.params') || '{}'); } catch { return {}; }
    })();
    const tempInput = root.querySelector('#param-temperature');
    const maxInput = root.querySelector('#param-maxtokens');
    const exposeInput = root.querySelector('#param-expose');
    if (stored.temperature !== undefined && tempInput) tempInput.value = stored.temperature;
    if (stored.max_tokens) maxInput.value = stored.max_tokens;
    if (stored.expose_thinking && exposeInput) exposeInput.value = '1';
    paramsToggle.addEventListener('click', () => {
      paramsPanel.hidden = !paramsPanel.hidden;
      paramsToggle.classList.toggle('on', !paramsPanel.hidden);
    });
    const sync = () => {
      writeParams({
        temperature: tempInput && tempInput.value !== '' ? Number(tempInput.value) : '',
        max_tokens: maxInput && maxInput.value !== '' ? Number(maxInput.value) : '',
        expose_thinking: exposeInput && exposeInput.value === '1',
      });
    };
    [tempInput, maxInput, exposeInput].forEach((node) => node && node.addEventListener('change', sync));
  }
  const thinkingSelect = root.querySelector('#thinking');
  if (thinkingSelect) {
    const applyThinking = () => writeParams({ thinking: thinkingSelect.value });
    thinkingSelect.addEventListener('change', applyThinking);
    applyThinking();
  }

  const paintMessages = () => {
    const dock = root.querySelector('#dock');
    if (dock) dock.hidden = state.messages.length === 0;
    if (!state.messages.length) {
      thread.innerHTML = '<div class="chat-empty">输入消息开始</div>';
      return;
    }
    thread.innerHTML = state.messages.map((message, index) => {
      const think = message.thinking && showThinking()
        ? `<details class="think"><summary>${message.thinkingMs ? `已思考（用时 ${Math.max(1, Math.round(message.thinkingMs / 1000))} 秒）` : '思考'}</summary><div>${escText(message.thinking)}</div></details>`
        : '';
      if (message.role === 'user') {
        return `<div class="msg user" data-index="${index}"><div class="body">${escText(message.content)}</div></div>`;
      }
      return `<div class="msg assistant" data-index="${index}">${think}
        <div class="body">${renderMarkdown(message.content)}</div>
        <div class="msg-actions">
          <button type="button" data-act="copy" title="复制" aria-label="复制">⧉</button>
          <button type="button" data-act="regen" title="重新生成" aria-label="重新生成">↻</button>
          <button type="button" data-act="good" title="有帮助" aria-label="有帮助">👍</button>
          <button type="button" data-act="bad" title="没帮助" aria-label="没帮助">👎</button>
          <button type="button" data-act="speak" title="朗读" aria-label="朗读">🔊</button>
          <button type="button" data-act="share" title="分享" aria-label="分享">↗</button>
          <button type="button" data-act="more" title="更多" aria-label="更多">⋯</button>
        </div>
      </div>`;
    }).join('');
    decorateCodeBlocks(thread);
    applyScroll();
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
    if (state.currentId !== null) state.cache.set(String(state.currentId), state.messages);
    const cached = state.cache.get(String(id));
    let messages = cached;
    if (!messages) {
      const loaded = await cloud.loadConversation(item.id, item.asset ? item.asset.id : 0).catch(() => ({ ok: false }));
      messages = loaded.ok && loaded.conversation ? loaded.conversation.messages || [] : [];
      state.cache.set(String(id), messages);
    }
    state.currentId = id;
    state.messages = messages;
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

  const collapseLong = () => {
    thread.querySelectorAll('.msg .body').forEach((body) => {
      if (body.dataset.collapsible) return;
      if (body.offsetHeight > 320) {
        body.dataset.collapsible = '1';
        body.classList.add('collapsed');
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'btn sm ghost collapse-toggle';
        toggle.textContent = '展开全部';
        toggle.addEventListener('click', () => {
          const collapsed = body.classList.toggle('collapsed');
          toggle.textContent = collapsed ? '展开全部' : '收起';
        });
        body.after(toggle);
      }
    });
  };

  thread.addEventListener('click', (event) => {
    const button = event.target.closest('.msg-actions [data-act]');
    if (!button) return;
    const node = button.closest('.msg');
    const index = Number(node.dataset.index);
    const message = state.messages[index];
    if (!message) return;
    const act = button.dataset.act;
    if (act === 'copy') {
      navigator.clipboard.writeText(message.content).then(() => toast('已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
    } else if (act === 'regen') {
      const lastUser = [...state.messages].reverse().find((item) => item.role === 'user');
      if (lastUser) run(lastUser.content, true);
    } else if (act === 'good' || act === 'bad') {
      message.vote = act;
      toast(act === 'good' ? '已记录：有帮助' : '已记录：没帮助', 'ok');
    } else if (act === 'speak') {
      try {
        const utterance = new SpeechSynthesisUtterance(message.content.slice(0, 800));
        utterance.lang = 'zh-CN';
        window.speechSynthesis.speak(utterance);
      } catch { toast('朗读不可用', 'bad'); }
    } else if (act === 'share') {
      if (!state.messages.some((item) => item.content)) {
        toast('先聊几句再分享', 'bad');
        return;
      }
      const title = (state.items.find((item) => item.id === state.currentId) || {}).title
        || (state.messages.find((item) => item.role === 'user') || {}).content
        || 'InfinityAI 对话';
      const link = shareUrl(state.messages, {
        title: String(title).slice(0, 60),
        model: root.querySelector('#model') ? root.querySelector('#model').value : '',
      });
      navigator.clipboard.writeText(link)
        .then(() => toast('分享链接已复制（含完整对话，任何设备可打开）', 'ok'))
        .catch(() => {
          const blob = new Blob([shareMarkdown(state.messages, { title })], { type: 'text/markdown;charset=utf-8' });
          const anchor = document.createElement('a');
          anchor.href = URL.createObjectURL(blob);
          anchor.download = 'infinity-chat.md';
          anchor.click();
          toast('浏览器不允许写剪贴板，已导出 Markdown', 'ok');
        });
    } else if (act === 'more') {
      modal({
        title: '更多操作',
        body: '<p class="small muted" style="margin:0">可复制、重新生成，或用底部工具栏管理这一轮。</p>',
        actions: [{ label: '关闭', kind: 'ghost' }],
      });
    }
  });

  const run = async (text, regenerate = false) => {
    if (!text.trim() || state.streaming) return;
    if (regenerate) {
      while (state.messages.length && state.messages[state.messages.length - 1].role === 'assistant') state.messages.pop();
    } else {
      state.messages.push({ role: 'user', content: text });
    }
    await stream();
  };

  const stream = async () => {
    const bubble = { role: 'assistant', content: '', thinking: '', startedAt: Date.now() };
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

    state.streaming = true;
    state.controller = new AbortController();
    root.querySelector('#stop').hidden = false;
    root.querySelector('#send').disabled = true;

    const apply = (event) => {
      if (!event) return;
      if (event.type === 'thinking' && event.delta) {
        bubble.thinking += event.delta;
        if (thinkWrap) {
          thinkWrap.hidden = false;
          thinkWrap.open = true;
          thinkWrap.querySelector('summary').textContent = '思考中…';
          thinkWrap.querySelector('div').textContent = bubble.thinking;
        }
        return;
      }
      const choice = event.choices && event.choices[0];
      const delta = (choice && choice.delta) || (event.type === 'delta' ? { content: event.delta } : null);
      if (delta) {
        if (delta.reasoning_content) {
          bubble.thinking += delta.reasoning_content;
          if (thinkWrap) {
            thinkWrap.hidden = false;
            thinkWrap.open = true;
            thinkWrap.querySelector('summary').textContent = '思考中…';
            thinkWrap.querySelector('div').textContent = bubble.thinking;
          }
        }
        if (delta.content) {
          bubble.content += delta.content;
          bodyBox.innerHTML = renderMarkdown(bubble.content);
          thread.scrollTop = thread.scrollHeight;
        }
      }
      if (event.type === 'done' && event.usage) {
        state.usage = event.usage;
        paintUsage();
      }
    };

    const consume = async (response) => {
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
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          let event = null;
          try { event = JSON.parse(payload); } catch { continue; }
          if (event.error && event.error.message) throw new Error(event.error.message);
          apply(event);
        }
      }
      return Boolean(bubble.content);
    };

    const model = String(root.querySelector('#model').value || '').trim() || 'Think-1';
    const params = readParams();
    const history = state.messages
      .filter((item) => item !== bubble && item.content)
      .map((item) => ({ role: item.role, content: item.content }));

    try {
      let answered = false;
      try {
        const relayed = await fetch('https://infinity-relay.pages.dev/api/ai/relay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: state.controller.signal,
          body: JSON.stringify(Object.assign({ model, messages: history, stream: true }, params)),
        });
        answered = await consume(relayed);
      } catch (error) {
        if (error.name === 'AbortError') throw error;
      }
      if (!answered) {
        bubble.content = '';
        bodyBox.innerHTML = '';
        const local = await fetch('/api/ai/chat?product=ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: state.controller.signal,
          body: JSON.stringify({ product: 'ai', model, thinking: root.querySelector('#thinking').value, messages: history }),
        });
        const consumed = await consume(local);
        if (!consumed) {
          const detail = await local.json().catch(() => null);
          throw new Error(`${(detail && detail.message) || '暂时没有拿到回答，请重试'} [relay ${relayed ? relayed.status : 'n/a'} · local ${local.status}]`);
        }
      }
    } catch (error) {
      if (error.name !== 'AbortError') bodyBox.innerHTML = `<span class="bad">${esc(error.message)}</span>`;
    } finally {
      bubble.thinkingMs = Date.now() - bubble.startedAt;
      if (thinkWrap && bubble.thinking) {
        thinkWrap.open = false;
        thinkWrap.querySelector('summary').textContent = `已思考（用时 ${Math.max(1, Math.round(bubble.thinkingMs / 1000))} 秒）`;
      }
      state.streaming = false;
      state.controller = null;
      root.querySelector('#stop').hidden = true;
      root.querySelector('#send').disabled = false;
      const ownerId = state.currentId;
      const convKey = ownerId == null ? 'new' : String(ownerId);
      if (!state.cache.has(convKey)) state.cache.set(convKey, state.messages);
      if (state.currentId === ownerId) paintMessages();
      api('/api/ai/record', {
        method: 'POST',
        body: {
          model: (root.querySelector('#model') || {}).value || 'Think-1',
          tokens: bubble.usageTokens || Math.max(1, Math.round(String(bubble.content || '').length / 2.5)),
          source: 'chat',
          status: 200,
          chars: String(bubble.content || ''),
        },
      }).catch(() => null);
      await persist();
    }
  };

  const newChat = () => {
    if (state.currentId !== null) state.cache.set(String(state.currentId), state.messages);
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
      if (!state.messages.some((message) => message.content)) {
        toast('先聊几句再分享', 'bad');
        return;
      }
      const link = shareUrl(state.messages, {
        title: String((state.items.find((item) => item.id === state.currentId) || {}).title || 'InfinityAI 对话').slice(0, 60),
        model: root.querySelector('#model') ? root.querySelector('#model').value : '',
      });
      await navigator.clipboard.writeText(link)
        .then(() => toast('分享链接已复制（含完整对话）', 'ok'))
        .catch(() => toast('复制失败，可右键气泡导出 Markdown', 'bad'));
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
    {
      const payload = (models && models.ok && models.data) || {};
      const localAll = MODELS.map((model) => ({ id: model.id, thinking: model.thinking, context: model.context }));
      state.all = Array.isArray(payload.all) && payload.all.length ? payload.all : localAll;
      state.models = Array.isArray(payload.models) && payload.models.length ? payload.models : localAll;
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
      const order = ['off', 'low', 'default', 'high', 'xhigh', 'max', 'full'];
      const supported = (model && model.thinking) || ['off', 'default'];
      const levels = order.filter((level) => level === 'default' || supported.includes(level));
      if (!levels.length) levels.push('default');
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
