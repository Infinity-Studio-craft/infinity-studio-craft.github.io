// Infinity Studio 工作台：/studio/app。项目、编辑器、对话、视频粗剪、图片粗修与资料查阅。

import { api, esc, fmtDate, navigate, toast, busy, modal, requireUser, skeletonBlock } from '../core.js';
import { renderMarkdown } from '../markdown.js';

const MODULES = [
  ['code', '代码'],
  ['chat', '对话'],
  ['video', '视频'],
  ['image', '图片'],
  ['docs', '资料'],
];

const LANGUAGES = [
  ['javascript', 'JavaScript'],
  ['typescript', 'TypeScript'],
  ['python', 'Python'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['go', 'Go'],
  ['rust', 'Rust'],
  ['cpp', 'C++'],
  ['plain', '纯文本'],
];

const state = {
  projects: [],
  project: null,
  file: null,
  dirty: false,
  completion: null,
  panel: 'review',
  models: [],
  available: [],
  model: '',
  thinking: 'high',
  messages: [],
  streaming: false,
  controller: null,
};

function params(context) {
  return context.query;
}

function lineCount(text) {
  return String(text || '').split('\n').length;
}

function limitText(value) {
  if (value === undefined || value === null) return '—';
  return value < 0 ? '∞' : value;
}

function studioQuota(key) {
  const data = (state.quotas && state.quotas.studio) || {};
  return {
    used: Number((data.usage || {})[key] || 0),
    limit: (data.limits || {})[key],
  };
}

function quotaLine() {
  const completion = studioQuota('completion');
  const suggestion = studioQuota('suggestion');
  const credits = studioQuota('credits');
  return `补全 ${completion.used}/${limitText(completion.limit)} · 建议 ${suggestion.used}/${limitText(suggestion.limit)} · 对话 ${Number(credits.used).toFixed(1)}/${limitText(credits.limit)}`;
}

function outlineOf(code, language) {
  const rows = [];
  const patterns = [];
  if (language === 'python') {
    patterns.push([/^\s*def\s+([A-Za-z_]\w*)\s*\(/, '函数'], [/^\s*class\s+([A-Za-z_]\w*)/, '类']);
  } else if (language === 'go') {
    patterns.push([/^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(/, '函数'], [/^\s*type\s+([A-Za-z_]\w*)\s+struct/, '结构体']);
  } else if (language === 'rust') {
    patterns.push([/^\s*fn\s+([A-Za-z_]\w*)/, '函数'], [/^\s*(?:pub\s+)?struct\s+([A-Za-z_]\w*)/, '结构体']);
  } else if (language === 'css') {
    patterns.push([/^([.#][\w-]+)\s*\{/, '选择器']);
  } else if (language === 'html') {
    patterns.push([/<(section|header|main|footer|div)[^>]*id="([^"]+)"/, '区块']);
  } else {
    patterns.push([/^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/, '函数'],
      [/^\s*(?:export\s+)?class\s+([A-Za-z_$][\w$]*)/, '类'],
      [/^\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/, '函数']);
  }
  String(code || '').split('\n').forEach((text, index) => {
    for (const [pattern, kind] of patterns) {
      const hit = pattern.exec(text);
      if (hit) {
        rows.push({ line: index + 1, kind, name: hit[2] || hit[1] });
        break;
      }
    }
  });
  return rows;
}

async function streamChat({ model, thinking, messages, onEvent, signal }) {
  const response = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({ product: 'studio', model, thinking, messages }),
  });
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null);
    throw new Error((data && data.message) || `HTTP ${response.status}`);
  }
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
      onEvent(event);
    }
  }
}

export async function studioApp(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const moduleName = MODULES.some(([key]) => key === context.params.module) ? context.params.module : 'code';
  document.title = 'Infinity Studio · 工作台';
  root.innerHTML = `
    <div class="studio-shell">
      <nav class="studio-rail">
        <div class="rail-brand">∞ Studio</div>
        ${MODULES.map(([key, label]) => `<button data-mod="${key}" class="${moduleName === key ? 'active' : ''}">${label}</button>`).join('')}
        <div class="spacer"></div>
        <a class="rail-link" href="/studio">产品页</a>
        <a class="rail-link" href="/studio/subscribe">订阅规格</a>
      </nav>
      <section class="studio-main" id="studio-main"></section>
    </div>`;

  root.querySelectorAll('[data-mod]').forEach((button) => {
    button.addEventListener('click', () => navigate(`/studio/app/${button.dataset.mod}`));
  });

  const host = root.querySelector('#studio-main');
  host.innerHTML = `<div class="chunk-grid wide" style="padding:12px">
    <div class="chunk">${skeletonBlock(6)}</div>
    <div class="chunk">${skeletonBlock(4)}</div>
  </div>`;
  const projectsResult = await api('/api/studio/projects').catch(() => null);
  if (!projectsResult || !projectsResult.ok) {
    host.innerHTML = '<div class="empty">工作台数据读取失败</div>';
    return;
  }
  state.projects = projectsResult.data.projects || [];
  state.usage = projectsResult.data.usage || {};
  state.quotas = projectsResult.data.quota || (user && user.quotas) || null;
  state.plan = projectsResult.data.plan || 'free';

  if (moduleName === 'code') await paintCode(host, context, user);
  else if (moduleName === 'chat') await paintChat(host, context, user);
  else if (moduleName === 'video') await paintVideo(host, user);
  else if (moduleName === 'image') await paintImage(host, user);
  else await paintDocs(host, user);
}

/* ------------------------------------------------------------------ 代码 */

async function loadProject(id) {
  const result = await api(`/api/studio/projects/${id}`).catch(() => null);
  if (!result || !result.ok) return null;
  return result.data.project;
}

async function paintCode(host, context, user) {
  const query = params(context);
  let project = null;
  if (query.get('project')) project = await loadProject(query.get('project'));
  if (!project && state.projects.length) project = await loadProject(state.projects[0].id);

  if (!project) {
    host.innerHTML = `<div class="studio-blank">
      <h2>还没有项目</h2>
      <p class="muted small">新建一个项目，编辑器会带一份起始文件。</p>
      <button class="btn primary" id="first-project">新建项目</button>
    </div>`;
    host.querySelector('#first-project').addEventListener('click', () => newProject(context));
    return;
  }

  state.project = project;
  const fileId = query.get('file') || (project.files[0] && project.files[0].id);
  let file = project.files.find((item) => item.id === fileId) || project.files[0];
  state.file = file;
  state.dirty = false;

  host.innerHTML = `
    <div class="studio-code">
      <aside class="studio-files">
        <div class="files-head">
          <select id="project-select" title="切换项目">
            ${state.projects.map((item) => `<option value="${esc(item.id)}" ${item.id === project.id ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}
          </select>
          <button class="icon-btn" id="new-project" title="新建项目">＋</button>
          <button class="icon-btn" id="project-menu" title="项目操作">⋯</button>
        </div>
        <div class="file-list" id="file-list"></div>
        <form class="file-new" id="file-form">
          <input id="file-name" placeholder="新文件名" autocomplete="off">
          <button class="btn sm" type="submit">添加</button>
        </form>
      </aside>

      <div class="studio-editor">
        <div class="editor-head">
          <span class="mono small" id="file-title"></span>
          <span class="badge" id="editor-kind"></span>
          <span class="spacer"></span>
          <span class="tiny faint" id="save-state">已保存</span>
          <button class="btn sm" id="complete-btn" title="Ctrl+Space">补全</button>
          <button class="btn sm primary" id="save-btn" title="Ctrl+S">保存</button>
        </div>
        <div class="editor-body">
          <pre class="editor-gutter" id="gutter">1</pre>
          <textarea id="code" spellcheck="false" autocomplete="off"></textarea>
        </div>
        <div class="complete-bar" id="complete-bar" hidden></div>
        <div class="editor-status">
          <span id="cursor-pos">行 1 · 列 1</span>
          <span class="faint" id="editor-size"></span>
          <span class="spacer"></span>
          <span class="faint" id="editor-quota"></span>
        </div>
      </div>

      <aside class="studio-side">
        <div class="side-tabs">
          <button data-panel="review">审查</button>
          <button data-panel="suggest">建议</button>
          <button data-panel="outline">大纲</button>
          <button data-panel="quota">额度</button>
          <button data-panel="chat">对话</button>
        </div>
        <div class="side-body" id="side-body"></div>
      </aside>
    </div>`;

  const code = host.querySelector('#code');
  const gutter = host.querySelector('#gutter');
  const saveState = host.querySelector('#save-state');
  const completeBar = host.querySelector('#complete-bar');
  const sideBody = host.querySelector('#side-body');
  const cursorPos = host.querySelector('#cursor-pos');
  const editorSize = host.querySelector('#editor-size');
  const quota = host.querySelector('#editor-quota');

  code.value = file ? file.content : '';
  host.querySelector('#file-title').textContent = file ? file.name : '—';
  host.querySelector('#editor-kind').textContent = project.language;
  quota.textContent = quotaLine();

  const paintFiles = () => {
    host.querySelector('#file-list').innerHTML = project.files.map((item) => `<button class="file-item ${file && item.id === file.id ? 'active' : ''}" data-file="${esc(item.id)}">
      <span class="mono">${esc(item.name)}</span>
      <span class="faint tiny">${lineCount(item.content)}</span>
    </button>`).join('');
    host.querySelectorAll('[data-file]').forEach((button) => {
      button.addEventListener('click', () => {
        if (state.dirty) { toast('当前文件未保存', 'bad'); return; }
        navigate(`/studio/app/code?project=${project.id}&file=${button.dataset.file}`);
      });
    });
  };

  const paintGutter = () => {
    const total = lineCount(code.value);
    const rows = [];
    for (let index = 1; index <= total; index += 1) rows.push(index);
    gutter.textContent = rows.join('\n');
    gutter.scrollTop = code.scrollTop;
    editorSize.textContent = `${total} 行 · ${code.value.length} 字符`;
  };

  const caret = () => {
    const before = code.value.slice(0, code.selectionStart);
    const line = before.split('\n').length;
    const column = before.length - before.lastIndexOf('\n');
    cursorPos.textContent = `行 ${line} · 列 ${column}`;
    return { line, column };
  };

  const markDirty = () => {
    state.dirty = true;
    saveState.textContent = '未保存';
    saveState.className = 'tiny badge warn';
  };

  const save = async () => {
    if (!file) return;
    const response = await api(`/api/studio/projects/${project.id}/files/${file.id}`, {
      method: 'PATCH',
      body: { content: code.value },
    });
    if (!response.ok) { toast('保存失败', 'bad'); return; }
    file.content = code.value;
    state.dirty = false;
    saveState.textContent = '已保存';
    saveState.className = 'tiny faint';
    toast('已保存', 'ok');
  };

  code.addEventListener('input', () => {
    markDirty();
    paintGutter();
    caret();
    completeBar.hidden = true;
  });
  code.addEventListener('scroll', () => { gutter.scrollTop = code.scrollTop; completeBar.hidden = true; });
  ['click', 'keyup'].forEach((name) => code.addEventListener(name, caret));
  code.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save(); }
    if ((event.ctrlKey || event.metaKey) && event.code === 'Space') { event.preventDefault(); complete(); }
    if (event.key === 'Escape') { completeBar.hidden = true; }
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = code.selectionStart;
      code.setRangeText('  ', start, code.selectionEnd, 'end');
      markDirty();
      paintGutter();
    }
  });

  const insert = (text) => {
    const start = code.selectionStart;
    const end = code.selectionEnd;
    const from = state.completion && state.completion.start <= start && state.completion.end >= start
      ? state.completion.start
      : start;
    code.setRangeText(text, from, end, 'end');
    code.focus();
    markDirty();
    paintGutter();
    caret();
    completeBar.hidden = true;
  };

  const complete = async () => {
    const response = await api('/api/studio/complete', {
      method: 'POST',
      body: { code: code.value, cursor: code.selectionStart, language: project.language },
    }).catch(() => null);
    if (!response || !response.ok) {
      toast(response && response.data && response.data.message ? response.data.message : '补全失败', 'bad');
      return;
    }
    state.completion = response.data;
    if (response.data.usage) state.usage = response.data.usage;
    if (response.data.quota) state.quotas = response.data.quota;
    if (!response.data.items.length) {
      completeBar.hidden = false;
      completeBar.innerHTML = `<span class="small faint">没有匹配的补全项</span>`;
      return;
    }
    completeBar.hidden = false;
    completeBar.innerHTML = `
      <span class="faint tiny">补全</span>
      ${response.data.items.map((item, index) => `<button data-complete="${index}" title="${esc(item.detail)}"><span class="mono">${esc(item.label)}</span><span class="faint tiny">${esc(item.kind)}</span></button>`).join('')}
      <span class="spacer"></span>
      <span class="faint tiny">Tab 插入 · Esc 关闭</span>`;
    completeBar.querySelectorAll('[data-complete]').forEach((button) => {
      button.addEventListener('mousedown', (event) => {
        event.preventDefault();
        insert(response.data.items[Number(button.dataset.complete)].insert);
      });
    });
    quota.textContent = quotaLine();
  };

  host.querySelector('#complete-btn').addEventListener('click', complete);
  host.querySelector('#save-btn').addEventListener('click', () => busy(host.querySelector('#save-btn'), save));

  host.querySelector('#file-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = host.querySelector('#file-name');
    const name = input.value.trim();
    if (!name) return;
    const response = await api(`/api/studio/projects/${project.id}/files`, { method: 'POST', body: { name, content: '' } });
    if (!response.ok) { toast(response.data && response.data.message ? response.data.message : '添加失败', 'bad'); return; }
    input.value = '';
    project.files.push(response.data.file);
    navigate(`/studio/app/code?project=${project.id}&file=${response.data.file.id}`);
  });

  host.querySelector('#project-select').addEventListener('change', (event) => {
    if (state.dirty) { toast('当前文件未保存', 'bad'); event.currentTarget.value = project.id; return; }
    navigate(`/studio/app/code?project=${event.currentTarget.value}`);
  });
  host.querySelector('#new-project').addEventListener('click', () => newProject(context));
  host.querySelector('#project-menu').addEventListener('click', () => {
    modal({
      title: project.name,
      body: `<div class="stack" style="gap:10px">
        <label class="field"><span>项目名</span><input id="rename-project" value="${esc(project.name)}" maxlength="60"></label>
        <div class="small faint">${project.files.length} 个文件 · 创建于 ${esc(fmtDate(project.created_at))}</div>
      </div>`,
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '删除项目',
          kind: 'danger',
          onClick: async () => {
            const response = await api(`/api/studio/projects/${project.id}`, { method: 'DELETE' });
            if (!response.ok) { toast('删除失败', 'bad'); return false; }
            toast('项目已删除', 'ok');
            navigate('/studio/app/code');
            return true;
          },
        },
        {
          label: '保存名称',
          kind: 'primary',
          onClick: async ({ mask }) => {
            const value = mask.querySelector('#rename-project').value.trim();
            if (!value) return false;
            const response = await api(`/api/studio/projects/${project.id}`, { method: 'PATCH', body: { name: value } });
            if (!response.ok) { toast('保存失败', 'bad'); return false; }
            toast('已保存', 'ok');
            navigate(`/studio/app/code?project=${project.id}&file=${file ? file.id : ''}`);
            return true;
          },
        },
      ],
    });
  });

  const panels = {
    review: async () => {
      const response = await api('/api/studio/review', { method: 'POST', body: { code: code.value, language: project.language } });
      if (!response.ok) { sideBody.innerHTML = '<div class="empty">审查失败</div>'; return; }
      const { issues, score, lines } = response.data;
      sideBody.innerHTML = `
        <div class="review-head">
          <span class="badge ${score >= 90 ? 'ok' : score >= 70 ? 'warn' : 'bad'}">${score} 分</span>
          <span class="small faint">${lines} 行 · ${issues.length} 条</span>
        </div>
        ${issues.length ? `<div class="review-list">${issues.map((issue) => `<button class="review-item ${issue.level}" data-line="${issue.line}">
          <span class="mono tiny">${issue.line}</span>
          <span>${esc(issue.message)}</span>
          <span class="faint tiny">${esc(issue.rule)}</span>
        </button>`).join('')}</div>` : '<div class="small faint" style="padding:10px">没有发现问题</div>'}`;
      sideBody.querySelectorAll('[data-line]').forEach((button) => {
        button.addEventListener('click', () => {
          const line = Number(button.dataset.line);
          const lines = code.value.split('\n');
          let offset = 0;
          for (let index = 0; index < line - 1 && index < lines.length; index += 1) offset += lines[index].length + 1;
          code.focus();
          code.setSelectionRange(offset, offset + (lines[line - 1] || '').length);
          const lineHeight = 20;
          code.scrollTop = Math.max(0, (line - 3) * lineHeight);
          gutter.scrollTop = code.scrollTop;
        });
      });
    },
    suggest: () => {
      sideBody.innerHTML = `<div class="stack" style="gap:8px;padding:8px">
        <div class="row"><span class="small faint">基于当前文件</span><span class="spacer"></span><button class="btn sm primary" id="gen-suggest">生成建议</button></div>
        <div id="suggest-out" class="small muted">还没有生成。</div>
      </div>`;
      sideBody.querySelector('#gen-suggest').addEventListener('click', async (event) => {
        await busy(event.currentTarget, async () => {
          const response = await api('/api/studio/suggest', {
            method: 'POST',
            body: { code: code.value, language: project.language },
          }).catch(() => null);
          if (!response || !response.ok) {
            toast(response && response.data && response.data.message ? response.data.message : '生成失败', 'bad');
            return;
          }
          state.usage = response.data.studio || state.usage;
          state.quotas = response.data.quota || state.quotas;
          quota.textContent = quotaLine();
          const out = sideBody.querySelector('#suggest-out');
          out.className = '';
          out.innerHTML = `<div class="small" style="white-space:pre-wrap">${esc(response.data.suggestion)}</div>
            <div class="row" style="margin-top:6px"><button class="btn sm" id="use-suggest">插入到光标</button><span class="small faint">${esc(response.data.model)}</span></div>`;
          out.querySelector('#use-suggest').addEventListener('click', () => insert(response.data.suggestion));
        });
      });
    },
    quota: () => {
      const rows = [
        ['completion', '代码补全'],
        ['credits', '对话 credits'],
        ['suggestion', '建议'],
        ['video', '视频粗剪'],
        ['image', '图片粗修'],
        ['search', '资料查阅'],
      ];
      sideBody.innerHTML = `<div class="stack" style="padding:8px">
        ${rows.map(([key, label]) => {
          const item = studioQuota(key);
          return `<div class="row small"><span>${label}</span><span class="spacer"></span><span class="mono">${Number(item.used).toFixed(key === 'credits' ? 1 : 0)}/${limitText(item.limit)}</span></div>`;
        }).join('')}
        <div class="tiny faint">按当前规格每月重置</div>
      </div>`;
    },
    outline: () => {
      const rows = outlineOf(code.value, project.language);
      sideBody.innerHTML = rows.length
        ? `<div class="outline-list">${rows.map((row) => `<button class="outline-item" data-line="${row.line}">
            <span class="mono small">${esc(row.name)}</span><span class="faint tiny">${esc(row.kind)} · ${row.line}</span>
          </button>`).join('')}</div>`
        : '<div class="small faint" style="padding:10px">没有识别到函数或类</div>';
      sideBody.querySelectorAll('[data-line]').forEach((button) => {
        button.addEventListener('click', () => {
          const line = Number(button.dataset.line);
          const offset = code.value.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
          code.focus();
          code.setSelectionRange(offset, offset);
          code.scrollTop = Math.max(0, (line - 3) * 20);
          gutter.scrollTop = code.scrollTop;
        });
      });
    },
    chat: () => paintSideChat(sideBody, project, code),
  };

  host.querySelectorAll('[data-panel]').forEach((button) => {
    button.addEventListener('click', () => {
      host.querySelectorAll('[data-panel]').forEach((item) => item.classList.toggle('active', item === button));
      panels[button.dataset.panel]();
    });
  });
  host.querySelector('[data-panel="review"]').classList.add('active');

  paintFiles();
  paintGutter();
  caret();
  panels.review();
}

function newProject(context) {
  modal({
    title: '新建项目',
    body: `<div class="stack" style="gap:10px">
      <label class="field"><span class="required">项目名</span><input id="project-name" maxlength="60" placeholder="例如 Router 网关"></label>
      <label class="field"><span>语言</span><select id="project-lang">${LANGUAGES.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}</select></label>
    </div>`,
    actions: [
      { label: '取消', kind: 'ghost' },
      {
        label: '创建',
        kind: 'primary',
        onClick: async ({ mask }) => {
          const name = mask.querySelector('#project-name').value.trim();
          if (!name) { toast('项目名不能为空', 'bad'); return false; }
          const response = await api('/api/studio/projects', { method: 'POST', body: { name, language: mask.querySelector('#project-lang').value } });
          if (!response.ok) { toast('创建失败', 'bad'); return false; }
          toast('项目已创建', 'ok');
          navigate(`/studio/app/code?project=${response.data.project.id}`);
          return true;
        },
      },
    ],
  });
}

/* ------------------------------------------------------------------ 对话 */

async function paintSideChat(host, project, code) {
  if (!state.models.length) {
    const models = await api('/api/ai/models').catch(() => null);
    if (models && models.ok) {
      state.models = models.data.all || [];
      state.available = new Set((models.data.models || []).map((model) => model.id));
      state.model = (models.data.models[0] || {}).id || '';
    }
  }
  host.innerHTML = `
    <div class="side-chat">
      <div class="side-chat-head">
        <select id="side-model">${state.models.map((model) => `<option value="${esc(model.id)}" ${state.available.has(model.id) ? '' : 'disabled'} ${model.id === state.model ? 'selected' : ''}>${esc(model.id)}${state.available.has(model.id) ? '' : ' · 不可用'}</option>`).join('')}</select>
        <label class="switch tiny"><input type="checkbox" id="include-file" checked><span class="track"></span><span>引用文件</span></label>
      </div>
      <div class="side-chat-log" id="side-log"></div>
      <div class="side-chat-input">
        <textarea id="side-prompt" rows="2" placeholder="问当前文件或写一段代码"></textarea>
        <button class="btn primary sm" id="side-send">发送</button>
      </div>
    </div>`;

  const log = host.querySelector('#side-log');
  const prompt = host.querySelector('#side-prompt');

  const paint = () => {
    log.innerHTML = state.messages.length
      ? state.messages.map((message, index) => `<div class="msg ${message.role}">
          ${message.thinking ? `<details class="think"><summary>思考</summary><div>${esc(message.thinking)}</div></details>` : ''}
          <div class="body">${message.role === 'user' ? esc(message.content) : renderMarkdown(message.content)}</div>
          ${message.role === 'assistant' ? `<div class="row" style="gap:6px"><button class="btn sm ghost" data-copy="${index}">复制</button><button class="btn sm ghost" data-insert="${index}">插入文件</button></div>` : ''}
        </div>`).join('')
      : '<div class="small faint" style="padding:8px">对话只发送你输入的内容，勾选“引用文件”时会附带当前文件。</div>';
    log.scrollTop = log.scrollHeight;
    log.querySelectorAll('[data-copy]').forEach((button) => {
      button.addEventListener('click', async () => {
        const text = state.messages[Number(button.dataset.copy)].content;
        await navigator.clipboard.writeText(text).then(() => toast('已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
      });
    });
    log.querySelectorAll('[data-insert]').forEach((button) => {
      button.addEventListener('click', () => {
        const text = state.messages[Number(button.dataset.insert)].content;
        const block = /```[\w-]*\n([\s\S]*?)```/.exec(text);
        const payload = block ? block[1] : text;
        const start = code.selectionStart;
        code.setRangeText(payload, start, code.selectionEnd, 'end');
        code.focus();
        code.dispatchEvent(new Event('input'));
        toast('已插入', 'ok');
      });
    });
  };

  const send = async () => {
    const text = prompt.value.trim();
    if (!text || state.streaming) return;
    prompt.value = '';
    const payload = host.querySelector('#include-file').checked
      ? `${text}\n\n当前文件 ${project.files.find((file) => file.content === code.value)?.name || ''}：\n\`\`\`${project.language}\n${code.value.slice(0, 4000)}\n\`\`\``
      : text;
    state.messages.push({ role: 'user', content: text });
    const bubble = { role: 'assistant', content: '', thinking: '' };
    state.messages.push(bubble);
    paint();

    const node = log.lastElementChild;
    const body = node.querySelector('.body');
    let think = null;
    think = document.createElement('details');
    think.className = 'think';
    think.innerHTML = '<summary>思考</summary><div></div>';
    node.insertBefore(think, body);

    state.streaming = true;
    state.controller = new AbortController();
    try {
      await streamChat({
        model: host.querySelector('#side-model').value,
        thinking: 'high',
        messages: state.messages.filter((message) => message.content).map((message) => ({ role: message.role, content: message.content })),
        signal: state.controller.signal,
        onEvent: (event) => {
          if (event.type === 'thinking') {
            bubble.thinking += event.delta;
            think.querySelector('div').textContent = bubble.thinking;
          }
          if (event.type === 'delta') {
            bubble.content += event.delta;
            body.innerHTML = renderMarkdown(bubble.content);
            log.scrollTop = log.scrollHeight;
          }
          if (event.type === 'usage' || event.type === 'done') {
            const usage = event.usage;
            if (usage) toast(`credits ${Number(usage.credits || 0).toFixed(3)}`, '');
          }
        },
      });
    } catch (error) {
      if (error.name !== 'AbortError') body.innerHTML = `<span class="bad">${esc(error.message)}</span>`;
    } finally {
      state.streaming = false;
      state.controller = null;
      paint();
    }
  };

  host.querySelector('#side-send').addEventListener('click', send);
  prompt.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  });
  paint();
}

async function paintChat(host, context, user) {
  if (!state.models.length) {
    const models = await api('/api/ai/models').catch(() => null);
    if (models && models.ok) {
      state.models = models.data.all || [];
      state.available = new Set((models.data.models || []).map((model) => model.id));
      state.model = (models.data.models[0] || {}).id || '';
    }
  }
  host.innerHTML = `
    <div class="studio-chat">
      <div class="chat-toolbar">
        <select id="chat-model">${state.models.map((model) => `<option value="${esc(model.id)}" ${state.available.has(model.id) ? '' : 'disabled'} ${model.id === state.model ? 'selected' : ''}>${esc(model.id)}${state.available.has(model.id) ? '' : ' · 不可用'}</option>`).join('')}</select>
        <select id="chat-thinking">${['off', 'low', 'high', 'xhigh', 'max', 'full'].map((level) => `<option value="${level}" ${level === state.thinking ? 'selected' : ''}>${level}</option>`).join('')}</select>
        <span class="spacer"></span>
        <span class="small faint" id="chat-credit">规格 ${String(state.plan || 'free').toUpperCase()} · credits ${Number(state.usage.credits || 0).toFixed(2)}</span>
        <button class="btn sm" id="chat-clear">清空</button>
      </div>
      <div class="chat-thread" id="chat-thread"></div>
      <div class="chat-composer">
        <textarea id="chat-prompt" rows="2" placeholder="Enter 发送，Shift+Enter 换行"></textarea>
        <button class="btn primary" id="chat-send">发送</button>
        <button class="btn" id="chat-stop" hidden>停止</button>
      </div>
    </div>`;

  document.title = 'Studio 对话 · Infinity Studio';
  const thread = host.querySelector('#chat-thread');
  const prompt = host.querySelector('#chat-prompt');

  const paint = () => {
    thread.innerHTML = state.messages.length
      ? state.messages.map((message) => `<div class="msg ${message.role}">
          ${message.thinking ? `<details class="think" open><summary>思考</summary><div>${esc(message.thinking)}</div></details>` : ''}
          <div class="body">${message.role === 'user' ? esc(message.content) : renderMarkdown(message.content)}</div>
        </div>`).join('')
      : '<div class="chat-empty">输入消息开始</div>';
    thread.scrollTop = thread.scrollHeight;
  };

  const send = async () => {
    const text = prompt.value.trim();
    if (!text || state.streaming) return;
    prompt.value = '';
    state.messages.push({ role: 'user', content: text });
    const bubble = { role: 'assistant', content: '', thinking: '' };
    state.messages.push(bubble);
    paint();
    const node = thread.lastElementChild;
    const body = node.querySelector('.body');
    const think = document.createElement('details');
    think.className = 'think';
    think.innerHTML = '<summary>思考</summary><div></div>';
    node.insertBefore(think, body);

    state.streaming = true;
    state.controller = new AbortController();
    host.querySelector('#chat-stop').hidden = false;
    try {
      await streamChat({
        model: host.querySelector('#chat-model').value,
        thinking: host.querySelector('#chat-thinking').value,
        messages: state.messages.filter((message) => message.content).map((message) => ({ role: message.role, content: message.content })),
        signal: state.controller.signal,
        onEvent: (event) => {
          if (event.type === 'thinking') {
            bubble.thinking += event.delta;
            think.querySelector('div').textContent = bubble.thinking;
          }
          if (event.type === 'delta') {
            bubble.content += event.delta;
            body.innerHTML = renderMarkdown(bubble.content);
            thread.scrollTop = thread.scrollHeight;
          }
          if (event.type === 'done') {
            if (event.usage) state.usage.credits = Number(state.usage.credits || 0) + Number(event.usage.credits || 0);
            if (event.quota) state.quotas = event.quota;
            const credit = host.querySelector('#chat-credit');
            if (credit) credit.textContent = `规格 ${String(state.plan || 'free').toUpperCase()} · credits ${Number(state.usage.credits || 0).toFixed(2)}`;
          }
        },
      });
    } catch (error) {
      if (error.name !== 'AbortError') body.innerHTML = `<span class="bad">${esc(error.message)}</span>`;
    } finally {
      state.streaming = false;
      state.controller = null;
      host.querySelector('#chat-stop').hidden = true;
      paint();
    }
  };

  host.querySelector('#chat-send').addEventListener('click', send);
  host.querySelector('#chat-stop').addEventListener('click', () => { if (state.controller) state.controller.abort(); });
  host.querySelector('#chat-clear').addEventListener('click', () => { state.messages = []; paint(); });
  prompt.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  });
  paint();
}

/* ------------------------------------------------------------------ 视频 */

async function paintVideo(host, user) {
  host.innerHTML = `
    <div class="studio-media">
      <div class="media-head">
        <strong>视频粗剪</strong>
        <span class="small faint">在浏览器内解码，导出选中区间</span>
        <span class="spacer"></span>
        <a class="btn sm ghost" href="/services/video">网页端视频库</a><a class="btn sm ghost" href="/infinityvideo/live">直播</a><a class="btn sm ghost" href="/infinityvideo">视频首页</a><span class="small faint" id="video-quota">视频 ${studioQuota('video').used}/${limitText(studioQuota('video').limit)}</span>
      </div>
      <div class="media-body">
        <div class="media-stage">
          <video id="video" controls preload="metadata"></video>
          <div class="empty" id="video-empty">选择一个视频文件</div>
        </div>
        <aside class="media-controls">
          <label class="field"><span>文件</span><input id="video-file" type="file" accept="video/*"></label>
          <label class="field"><span>入点 <span class="mono" id="in-label">0.00s</span></span><input id="video-in" type="range" min="0" max="0" step="0.05" value="0"></label>
          <label class="field"><span>出点 <span class="mono" id="out-label">0.00s</span></span><input id="video-out" type="range" min="0" max="0" step="0.05" value="0"></label>
          <div class="row wrap">
            <button class="btn sm" id="video-play">播放区间</button>
            <button class="btn sm" id="video-frame">导出当前帧</button>
            <button class="btn sm primary" id="video-export">导出片段</button>
          </div>
          <div class="small faint" id="video-info">支持 mp4、webm 等浏览器可解码的格式。</div>
          <div class="progress" id="video-progress" hidden><div class="bar"></div></div>
          <div id="video-out-link"></div>
        </aside>
      </div>
    </div>`;

  const video = host.querySelector('#video');
  const input = host.querySelector('#video-file');
  const inRange = host.querySelector('#video-in');
  const outRange = host.querySelector('#video-out');
  const inLabel = host.querySelector('#in-label');
  const outLabel = host.querySelector('#out-label');
  const libHost = document.createElement('div');
  libHost.id = 'studio-video-lib';
  libHost.className = 'studio-video-lib';
  host.appendChild(libHost);
  fetch('/api/video/manifest').then((response) => response.json()).then((data) => {
    const items = (data && (data.videos || data.items)) || [];
    libHost.innerHTML = items.length
      ? '<div class="small faint" style="margin:12px 0 6px">网页端视频（' + items.length + '）</div><div class="video-rail">' + items.slice(0, 12).map((item) => '<a class="watch-collection-item" href="/infinityvideo/video/' + encodeURIComponent(item.id) + '">' + String(item.title || '未命名').slice(0, 20) + '</a>').join('') + '</div>'
      : '<div class="small faint" style="margin:12px 0 6px">网页端还没有视频</div>';
  }).catch(() => {});

  const info = host.querySelector('#video-info');
  const progress = host.querySelector('#video-progress');
  const outLink = host.querySelector('#video-out-link');
  let url = null;

  const sync = () => {
    inLabel.textContent = `${Number(inRange.value).toFixed(2)}s`;
    outLabel.textContent = `${Number(outRange.value).toFixed(2)}s`;
  };

  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) return;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(file);
    video.src = url;
    host.querySelector('#video-empty').hidden = true;
    video.hidden = false;
    info.textContent = `${file.name} · ${(file.size / 1024 / 1024).toFixed(2)} MB`;
    video.addEventListener('loadedmetadata', () => {
      inRange.max = String(video.duration);
      outRange.max = String(video.duration);
      outRange.value = String(video.duration);
      sync();
    }, { once: true });
  });

  inRange.addEventListener('input', () => {
    if (Number(inRange.value) > Number(outRange.value)) inRange.value = outRange.value;
    sync();
    video.currentTime = Number(inRange.value);
  });
  outRange.addEventListener('input', () => {
    if (Number(outRange.value) < Number(inRange.value)) outRange.value = inRange.value;
    sync();
    video.currentTime = Number(outRange.value);
  });

  const playRange = () => {
    if (!video.duration) return;
    video.currentTime = Number(inRange.value);
    video.play();
    const stopAt = Number(outRange.value);
    const tick = () => {
      if (video.currentTime >= stopAt || video.paused) {
        video.removeEventListener('timeupdate', tick);
        video.pause();
        return;
      }
      video.addEventListener('timeupdate', tick, { once: true });
    };
    video.addEventListener('timeupdate', tick, { once: true });
  };

  const drawFrame = (target) => {
    const canvas = document.createElement('canvas');
    canvas.width = target.videoWidth || 1280;
    canvas.height = target.videoHeight || 720;
    canvas.getContext('2d').drawImage(target, 0, 0, canvas.width, canvas.height);
    return canvas;
  };

  host.querySelector('#video-play').addEventListener('click', playRange);

  host.querySelector('#video-frame').addEventListener('click', async (event) => {
    if (!video.videoWidth) { toast('先选择视频', 'bad'); return; }
    await busy(event.currentTarget, async () => {
      const canvas = drawFrame(video);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) { toast('导出失败', 'bad'); return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `frame-${Date.now()}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      toast('已导出当前帧', 'ok');
    });
  });

  host.querySelector('#video-export').addEventListener('click', async (event) => {
    if (!video.videoWidth || !video.duration) { toast('先选择视频', 'bad'); return; }
    if (!window.MediaRecorder) { toast('当前浏览器不支持录制导出', 'bad'); return; }
    await busy(event.currentTarget, async () => {
      const from = Number(inRange.value);
      const to = Number(outRange.value);
      if (to - from < 0.2) { toast('区间太短', 'bad'); return; }
      const quota = await api('/api/studio/usage', { method: 'POST', body: { action: 'video' } }).catch(() => null);
      if (!quota || !quota.ok) { toast(quota && quota.data && quota.data.message ? quota.data.message : '额度不足', 'bad'); return; }
      state.usage = quota.data.usage;
      state.quotas = quota.data.quota || state.quotas;
      host.querySelector('#video-quota').textContent = `视频 ${studioQuota('video').used}/${limitText(studioQuota('video').limit)}`;

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const context = canvas.getContext('2d');
      const stream = canvas.captureStream(30);
      if (video.captureStream) {
        for (const track of video.captureStream().getAudioTracks()) stream.addTrack(track);
      }
      const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((type) => MediaRecorder.isTypeSupported(type)) || '';
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks = [];
      recorder.ondataavailable = (chunk) => { if (chunk.data.size) chunks.push(chunk.data); };

      progress.hidden = false;
      outLink.innerHTML = '';
      video.pause();
      video.currentTime = from;
      await new Promise((resolve) => video.addEventListener('seeked', resolve, { once: true }));
      video.muted = true;
      await video.play();
      recorder.start(200);
      let stopped = false;
      const stop = () => {
        if (stopped) return;
        stopped = true;
        recorder.stop();
      };
      const loop = () => {
        if (video.currentTime >= to || video.ended) { stop(); return; }
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        progress.querySelector('.bar').style.width = `${Math.min(100, ((video.currentTime - from) / (to - from)) * 100)}%`;
        requestAnimationFrame(loop);
      };
      loop();
      recorder.onstop = () => {
        video.pause();
        video.muted = false;
        const blob = new Blob(chunks, { type: 'video/webm' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `clip-${Math.round(from * 100) / 100}-${Math.round(to * 100) / 100}.webm`;
        link.textContent = `下载片段（${(blob.size / 1024 / 1024).toFixed(2)} MB）`;
        link.className = 'btn sm primary';
        outLink.innerHTML = '';
        outLink.appendChild(link);
        progress.hidden = true;
        toast('片段已生成', 'ok');
      };
    });
  });
}

/* ------------------------------------------------------------------ 图片 */

async function paintImage(host, user) {
  host.innerHTML = `
    <div class="studio-media">
      <div class="media-head">
        <strong>图片粗修</strong>
        <span class="small faint">亮度、对比、饱和度、旋转与翻转</span>
        <span class="spacer"></span>
        <span class="small faint" id="image-quota">图片 ${studioQuota('image').used}/${limitText(studioQuota('image').limit)}</span>
      </div>
      <div class="media-body">
        <div class="media-stage">
          <canvas id="image-canvas"></canvas>
          <div class="empty" id="image-empty">选择一张图片</div>
        </div>
        <aside class="media-controls">
          <label class="field"><span>文件</span><input id="image-file" type="file" accept="image/*"></label>
          <label class="field"><span>亮度 <span class="mono" id="brightness-label">100%</span></span><input id="brightness" type="range" min="20" max="200" value="100"></label>
          <label class="field"><span>对比度 <span class="mono" id="contrast-label">100%</span></span><input id="contrast" type="range" min="20" max="200" value="100"></label>
          <label class="field"><span>饱和度 <span class="mono" id="saturate-label">100%</span></span><input id="saturate" type="range" min="0" max="200" value="100"></label>
          <div class="row wrap">
            <button class="btn sm" id="rotate">旋转 90°</button>
            <button class="btn sm" id="flip-h">水平翻转</button>
            <button class="btn sm" id="flip-v">垂直翻转</button>
            <button class="btn sm" id="reset">还原</button>
          </div>
          <label class="field"><span>格式</span><select id="image-format"><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option></select></label>
          <button class="btn primary" id="image-export">导出图片</button>
          <div class="small faint" id="image-info">最大输出 2400 像素边长。</div>
        </aside>
      </div>
    </div>`;

  const canvas = host.querySelector('#image-canvas');
  const context = canvas.getContext('2d');
  const input = host.querySelector('#image-file');
  const labels = {
    brightness: host.querySelector('#brightness-label'),
    contrast: host.querySelector('#contrast-label'),
    saturate: host.querySelector('#saturate-label'),
  };
  const ranges = {
    brightness: host.querySelector('#brightness'),
    contrast: host.querySelector('#contrast'),
    saturate: host.querySelector('#saturate'),
  };
  let image = null;
  let rotation = 0;
  let flipH = false;
  let flipV = false;
  let scale = 1;

  const filter = () => `brightness(${ranges.brightness.value}%) contrast(${ranges.contrast.value}%) saturate(${ranges.saturate.value}%)`;

  const render = () => {
    if (!image) return;
    const width = image.width * scale;
    const height = image.height * scale;
    const turned = rotation % 180 !== 0;
    canvas.width = turned ? height : width;
    canvas.height = turned ? width : height;
    context.save();
    context.filter = filter();
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((rotation * Math.PI) / 180);
    context.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    context.drawImage(image, -width / 2, -height / 2, width, height);
    context.restore();
    labels.brightness.textContent = `${ranges.brightness.value}%`;
    labels.contrast.textContent = `${ranges.contrast.value}%`;
    labels.saturate.textContent = `${ranges.saturate.value}%`;
    host.querySelector('#image-info').textContent = `${Math.round(image.width)} × ${Math.round(image.height)} → 输出 ${canvas.width} × ${canvas.height}`;
  };

  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) return;
    const imageUrl = URL.createObjectURL(file);
    const element = new Image();
    element.onload = () => {
      image = element;
      scale = Math.min(1, 2400 / Math.max(element.width, element.height));
      host.querySelector('#image-empty').hidden = true;
      canvas.hidden = false;
      render();
      URL.revokeObjectURL(imageUrl);
    };
    element.onerror = () => { toast('无法读取这张图片', 'bad'); URL.revokeObjectURL(imageUrl); };
    element.src = imageUrl;
  });

  Object.values(ranges).forEach((range) => range.addEventListener('input', render));
  host.querySelector('#rotate').addEventListener('click', () => { rotation = (rotation + 90) % 360; render(); });
  host.querySelector('#flip-h').addEventListener('click', () => { flipH = !flipH; render(); });
  host.querySelector('#flip-v').addEventListener('click', () => { flipV = !flipV; render(); });
  host.querySelector('#reset').addEventListener('click', () => {
    rotation = 0;
    flipH = false;
    flipV = false;
    Object.values(ranges).forEach((range) => { range.value = '100'; });
    render();
  });

  host.querySelector('#image-export').addEventListener('click', async (event) => {
    if (!image) { toast('先选择图片', 'bad'); return; }
    await busy(event.currentTarget, async () => {
      const quota = await api('/api/studio/usage', { method: 'POST', body: { action: 'image' } }).catch(() => null);
      if (!quota || !quota.ok) { toast(quota && quota.data && quota.data.message ? quota.data.message : '额度不足', 'bad'); return; }
      state.usage = quota.data.usage;
      state.quotas = quota.data.quota || state.quotas;
      host.querySelector('#image-quota').textContent = `图片 ${studioQuota('image').used}/${limitText(studioQuota('image').limit)}`;
      const type = host.querySelector('#image-format').value;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
      if (!blob) { toast('导出失败', 'bad'); return; }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `image-${Date.now()}.${type === 'image/png' ? 'png' : 'jpg'}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      toast(`已导出 ${(blob.size / 1024).toFixed(0)} KB`, 'ok');
    });
  });
}

/* ------------------------------------------------------------------ 资料 */

async function paintDocs(host, user) {
  host.innerHTML = `
    <div class="studio-docs">
      <div class="docs-search">
        <input type="search" id="docs-query" placeholder="搜索资料或项目文件，Enter 检索">
        <button class="btn primary sm" id="docs-go">检索</button>
      </div>
      <div class="docs-body">
        <div class="docs-results" id="docs-results"><div class="small faint" style="padding:10px">输入关键词检索站内资料与项目文件。</div></div>
        <div class="docs-detail" id="docs-detail"><div class="empty">选择一条结果</div></div>
      </div>
    </div>`;

  const query = host.querySelector('#docs-query');
  const results = host.querySelector('#docs-results');
  const detail = host.querySelector('#docs-detail');

  const open = async (item) => {
    detail.innerHTML = `<div class="stack" style="gap:8px">
      <div class="row"><span class="badge accent">${esc(item.source)}</span><span class="spacer"></span><a class="btn sm" href="${esc(item.href)}">打开</a></div>
      <h3 style="margin:0">${esc(item.title)}</h3>
      <div class="small faint">${item.line ? `第 ${item.line} 行` : ''}</div>
      <div class="code" style="white-space:pre-wrap">${esc(item.snippet)}</div>
    </div>`;
  };

  const search = async () => {
    const text = query.value.trim();
    if (!text) return;
    const response = await api(`/api/studio/search?q=${encodeURIComponent(text)}`).catch(() => null);
    if (!response || !response.ok) { toast('检索失败', 'bad'); return; }
    const list = response.data.results || [];
    results.innerHTML = list.length
      ? list.map((item, index) => `<button class="docs-item" data-index="${index}">
          <span class="docs-title">${esc(item.title)}</span>
          <span class="faint tiny">${esc(item.source)}</span>
          <span class="docs-snippet">${esc(item.snippet)}</span>
        </button>`).join('')
      : '<div class="small faint" style="padding:10px">没有匹配结果</div>';
    results.querySelectorAll('[data-index]').forEach((button) => {
      button.addEventListener('click', () => {
        results.querySelectorAll('.docs-item').forEach((node) => node.classList.toggle('active', node === button));
        open(list[Number(button.dataset.index)]);
      });
    });
    if (list.length) open(list[0]);
  };

  host.querySelector('#docs-go').addEventListener('click', search);
  query.addEventListener('keydown', (event) => { if (event.key === 'Enter') search(); });
}
