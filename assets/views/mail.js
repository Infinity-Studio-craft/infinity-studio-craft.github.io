// Infinity Mail：三栏邮箱界面。

import { api, esc, fmtDate, toast, busy, modal, requireUser } from '../core.js';

const FOLDERS = [
  ['inbox', '收件箱'],
  ['sent', '已发送'],
  ['drafts', '草稿'],
  ['archive', '归档'],
  ['trash', '垃圾箱'],
];

const MAIL_BASE = location.hostname.endsWith('traesite.cn') ? '' : 'https://37p7lt87mdv4yo5s604.traesite.cn';

const state = {
  items: [],
  counts: {},
  folder: 'inbox',
  selected: null,
  keyword: '',
};

export async function mailApp(root, context) {
  const user = requireUser(context);
  if (!user) return;

  root.innerHTML = `
    <div class="row wrap" style="margin-bottom:16px">
      <div>
        <h1 style="font-size:28px;margin:0">Infinity Mail</h1>
        <div class="small faint">${esc(user.username)}@infinity.mail · 规格 ${esc((user.plans.mail || 'free').toUpperCase())}</div>
      </div>
      <div class="spacer"></div>
      <input type="search" id="mail-search" placeholder="搜索邮件" style="max-width:240px">
      <button class="btn primary" id="compose">写邮件</button>
      <a class="btn ghost" href="/mail/subscribe">订阅规格</a>
    </div>
    <div class="mail-shell">
      <div class="mail-folders" id="folders"></div>
      <div class="mail-list" id="list"><div class="empty" style="border:none">载入中…</div></div>
      <div class="mail-read" id="read"><div class="empty" style="border:none">选择一封邮件</div></div>
    </div>`;

  document.title = 'Infinity Mail · Infinity.Inc';

  const foldersHost = root.querySelector('#folders');
  const listHost = root.querySelector('#list');
  const readHost = root.querySelector('#read');

  const paintFolders = () => {
    foldersHost.innerHTML = FOLDERS.map(([key, label]) => {
      const count = key === 'inbox' ? (state.counts.unread || 0) : (state.counts[key] || 0);
      return `<button data-folder="${key}" class="${state.folder === key ? 'active' : ''}">
        <span>${label}</span><span class="count">${count ? count : ''}</span>
      </button>`;
    }).join('');
    foldersHost.querySelectorAll('button').forEach((button) => {
      button.addEventListener('click', () => {
        state.folder = button.dataset.folder;
        state.selected = null;
        paintFolders();
        paintList();
        readHost.innerHTML = '<div class="empty" style="border:none">选择一封邮件</div>';
      });
    });
  };

  const visible = () => state.items
    .filter((item) => item.folder === state.folder)
    .filter((item) => {
      if (!state.keyword) return true;
      const text = `${item.subject} ${item.from.name} ${item.from.email} ${item.preview}`.toLowerCase();
      return text.includes(state.keyword.toLowerCase());
    })
    .sort((a, b) => b.date - a.date);

  const paintList = () => {
    const items = visible();
    if (!items.length) {
      listHost.innerHTML = '<div class="empty" style="border:none">没有邮件</div>';
      return;
    }
    listHost.innerHTML = items.map((item) => `<div class="mail-item ${state.selected === item.id ? 'active' : ''} ${item.unread ? 'unread' : ''}" data-id="${esc(item.id)}">
      <div class="top"><span class="from">${esc(item.from.name)}</span><span class="date">${esc(fmtDate(item.date))}</span></div>
      <div class="subject">${item.unread ? '<span class="dot"></span> ' : ''}${esc(item.subject)}</div>
      <div class="preview">${esc(item.preview)}</div>
    </div>`).join('');
    listHost.querySelectorAll('.mail-item').forEach((node) => {
      node.addEventListener('click', () => openThread(node.dataset.id));
    });
  };

  const openThread = async (id) => {
    state.selected = id;
    const result = await api(`/api/mail/${id}`).catch(() => null);
    if (!result || !result.ok) { toast('邮件读取失败', 'bad'); return; }
    const item = result.data.item;
    const target = state.items.find((entry) => entry.id === id);
    if (target) target.unread = false;
    paintFolders();
    paintList();
    readHost.innerHTML = `
      <div class="stack">
        <div class="row"><span class="badge">${esc(item.labels.join(' · ') || '邮件')}</span><span class="spacer"></span>
          <span class="small faint">${esc(fmtDate(item.date))}</span></div>
        <div class="subject">${esc(item.subject)}</div>
        <div class="small muted">${esc(item.from.name)} &lt;${esc(item.from.email)}&gt; → ${item.to.map((to) => esc(to.email)).join(', ')}</div>
        ${item.attachments.length ? `<div class="row wrap">${item.attachments.map((file) => `<span class="badge">${esc(file.name)} · ${Math.round(file.size / 1024)} KB</span>`).join('')}</div>` : ''}
        <div class="body">${esc(item.body)}</div>
        <hr>
        <div class="row wrap">
          <button class="btn sm" id="reply">回复</button>
          <button class="btn sm" id="forward">转发</button>
          <button class="btn sm" id="draft">存草稿</button>
          <button class="btn sm" id="translate">翻译</button>
          <button class="btn sm" id="suggest">建议回复</button>
          <button class="btn sm" id="unread">标为未读</button>
          <button class="btn sm" id="archive">归档</button>
          <button class="btn sm danger" id="trash">删除</button>
          <span class="spacer"></span>
          <a class="btn sm ghost" href="/mail">返回列表</a>
        </div>
        <div id="thread-extra"></div>
      </div>`;

    const extra = readHost.querySelector('#thread-extra');
    const quote = `\n\n---\n${item.from.name} 写道：\n${item.body}`;

    readHost.querySelector('#reply').addEventListener('click', () => {
      composeDialog(quote, { to: item.from.email, subject: item.subject.startsWith('Re:') ? item.subject : `Re: ${item.subject}` });
    });

    readHost.querySelector('#forward').addEventListener('click', () => {
      composeDialog(quote, { subject: item.subject.startsWith('Fwd:') ? item.subject : `Fwd: ${item.subject}` });
    });

    readHost.querySelector('#draft').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await api('/api/mail/draft', {
          method: 'POST',
          body: { to: item.from.email, subject: item.subject.startsWith('Re:') ? item.subject : `Re: ${item.subject}`, body: quote },
        });
        if (!response.ok) { toast('保存失败', 'bad'); return; }
        toast('已保存到草稿', 'ok');
        state.folder = 'drafts';
        await reload();
      });
    });

    readHost.querySelector('#unread').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        await api(`/api/mail/${id}/action`, { method: 'POST', body: { action: 'unread' } });
        await reload();
        toast('已标为未读', 'ok');
      });
    });

    readHost.querySelector('#translate').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await api(`/api/mail/${id}/translate`, { method: 'POST' });
        if (!response.ok) { toast('翻译失败', 'bad'); return; }
        extra.innerHTML = `<div class="card tight"><div class="row small"><span class="badge accent">${esc(response.data.source_language)} → ${esc(response.data.target_language)}</span><span class="spacer"></span><span class="faint">${esc(response.data.model)}</span></div>
          <div class="small" style="margin-top:10px;white-space:pre-wrap">${esc(response.data.text)}</div></div>`;
      });
    });

    readHost.querySelector('#suggest').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await api(`/api/mail/${id}/suggest`, { method: 'POST' });
        if (!response.ok) { toast('生成失败', 'bad'); return; }
        extra.innerHTML = `<div class="card tight"><div class="row small"><span class="badge accent">建议回复</span><span class="spacer"></span><span class="faint">${esc(response.data.model)}</span></div>
          <div class="stack" style="gap:8px;margin-top:10px">
            ${response.data.options.map((text, index) => `<button class="btn sm" data-reply="${index}" style="justify-content:flex-start;height:auto;padding:10px 12px;white-space:normal;text-align:left">${esc(text)}</button>`).join('')}
          </div></div>`;
        extra.querySelectorAll('[data-reply]').forEach((button) => {
          button.addEventListener('click', () => {
            composeDialog(response.data.options[Number(button.dataset.reply)], {
              to: item.from.email,
              subject: item.subject.startsWith('Re:') ? item.subject : `Re: ${item.subject}`,
            });
          });
        });
      });
    });

    readHost.querySelector('#archive').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        await api(`/api/mail/${id}/action`, { method: 'POST', body: { action: 'archive' } });
        await reload();
        toast('已归档', 'ok');
      });
    });

    readHost.querySelector('#trash').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        await api(`/api/mail/${id}/action`, { method: 'POST', body: { action: 'trash' } });
        await reload();
        toast('已移入垃圾箱', 'ok');
      });
    });
  };

  const reload = async () => {
    const result = await api('/api/mail').catch(() => null);
    if (!result || !result.ok) { toast('邮箱读取失败', 'bad'); return; }
    state.items = result.data.items;
    state.counts = result.data.counts;
    paintFolders();
    paintList();
    if (state.selected) {
      const still = state.items.find((item) => item.id === state.selected);
      if (!still || still.folder !== state.folder) {
        readHost.innerHTML = '<div class="empty" style="border:none">选择一封邮件</div>';
        state.selected = null;
      }
    }
  };

  const composeDialog = (presetBody = '', preset = {}) => {
    const box = modal({
      title: '写邮件',
      dismissible: true,
      body: `<form class="stack" id="compose-form">
        <label class="field"><span class="required">收件人</span><input name="to" type="email" required value="${esc(preset.to || '')}" placeholder="name@example.com"></label>
        <label class="field"><span class="required">主题</span><input name="subject" required value="${esc(preset.subject || '')}"></label>
        <label class="field"><span>正文</span><textarea name="body" required>${esc(presetBody)}</textarea></label>
        <label class="field"><span>附件</span><input name="attachment" type="file" multiple></label>
        <div class="row"><button class="btn primary" type="submit">发送</button><button class="btn" type="button" id="save-draft">存草稿</button></div>
      </form>`,
      actions: [],
    });
    const form = box.mask.querySelector('#compose-form');
    form.querySelector('#save-draft').addEventListener('click', async (event) => {
      const data = new FormData(form);
      await busy(event.currentTarget, async () => {
        const response = await api('/api/mail/draft', {
          method: 'POST',
          body: { to: data.get('to'), subject: data.get('subject'), body: data.get('body') },
        });
        if (!response.ok) { toast('保存失败', 'bad'); return; }
        box.close();
        toast('已保存到草稿', 'ok');
        state.folder = 'drafts';
        await reload();
      });
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      await busy(form.querySelector('button[type=submit]'), async () => {
        const files = Array.from(form.querySelector('input[name=attachment]').files || []);
        const smtp = await fetch(`${MAIL_BASE}/mail/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: data.get('to'), subject: data.get('subject'), body: data.get('body') }),
        }).then((res) => res.json()).catch(() => null);
        if (!smtp || !smtp.ok) {
          toast(smtp && smtp.error === 'smtp_unconfigured' ? '服务端未配置发信账户' : '发送失败', 'bad');
          return;
        }
        const response = await api('/api/mail/send', {
          method: 'POST',
          body: {
            to: data.get('to'),
            subject: data.get('subject'),
            body: data.get('body'),
            attachments: files.map((file) => ({ name: file.name, size: file.size })),
          },
        });
        if (!response.ok) {
          toast(response.data && response.data.message ? response.data.message : '发送失败', 'bad');
          return;
        }
        box.close();
        toast('邮件已发送', 'ok');
        state.folder = 'sent';
        await reload();
      });
    });
  };

  root.querySelector('#compose').addEventListener('click', () => composeDialog());
  root.querySelector('#mail-search').addEventListener('input', (event) => {
    state.keyword = event.currentTarget.value.trim();
    paintList();
  });

  await reload();
}
