// Infinity Mail：三栏邮箱、草稿、附件、星标与发信通道。

import { api, esc, fmtDate, navigate, toast, busy, modal, requireUser } from '../core.js';
import * as outlook from '../outlook.js';

const FOLDERS = [
  ['inbox', '收件箱'],
  ['starred', '星标'],
  ['sent', '已发送'],
  ['drafts', '草稿'],
  ['archive', '归档'],
  ['trash', '垃圾箱'],
];

const MAIL_BASE = '';
const SMTP_KEY = 'infinity.mail.smtp';
const CHANNEL_LIMIT = 5 * 1024 * 1024;


function mailBodyHtml(body) {
  const raw = String(body || '');
  const looksHtml = /<\s*(a|p|div|table|style|img|br|h[1-6]|ul|ol|span)\b/i.test(raw);
  if (!looksHtml) return `<div class="body plain">${esc(raw).replace(/\n/g, '<br>')}</div>`;
  const cleaned = raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/?(?:iframe|object|embed|form|input|button|meta|link)[^>]*>/gi, '');
  return `<iframe class="mail-frame" sandbox srcdoc="${esc(cleaned)}" title="邮件正文"></iframe>`;
}

function sizeMailFrames(host) {
  host.querySelectorAll('iframe.mail-frame').forEach((frame) => {
    const fit = () => {
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        const height = Math.min(4000, Math.max(120, doc.documentElement.scrollHeight + 16));
        frame.style.height = `${height}px`;
      } catch { /* 跨域时保持默认高度 */ }
    };
    frame.addEventListener('load', fit);
    setTimeout(fit, 120);
  });
}

const state = {
  items: [],
  counts: {},
  quota: { attachmentCount: 10, attachmentMb: 500, storage: 250 },
  storage: { used: 0, limit: 250 },
  folder: 'inbox',
  selected: null,
  keyword: '',
};

function readSmtp() {
  try {
    const raw = localStorage.getItem(SMTP_KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && data.host && data.user && data.pass) return data;
  } catch { /* 忽略 */ }
  return null;
}

function readFileData(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, size: file.size, type: file.type || 'application/octet-stream', data: String(reader.result || '') });
    reader.onerror = () => reject(new Error('读取附件失败'));
    reader.readAsDataURL(file);
  });
}

function attachmentLabel(files) {
  return files.map((file) => `<span class="badge">${esc(file.name)} · ${Math.round(file.size / 1024)} KB</span>`).join('');
}

export async function mailApp(root, context) {
  const user = requireUser(context);
  if (!user) return;

  root.innerHTML = `
    <div class="mail-band">
      <div>
        <h1 style="font-size:22px;margin:0">Infinity Mail</h1>
        <div class="small faint">${esc(user.username)}@infinity.mail · 规格 ${esc((user.plans.mail || 'free').toUpperCase())} · <span id="mail-storage">0/250 封</span></div>
      </div>
      <div class="spacer"></div>
      <input type="search" id="mail-search" placeholder="搜索邮件" style="max-width:220px">
      <a class="btn" href="/mail/settings">设置</a>
      <button class="btn" id="mail-outlook-sync">同步 Outlook</button>
      <button class="btn" id="mail-cloud" hidden>从云端拉取</button>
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
      const count = key === 'inbox' ? (state.counts.unread || 0)
        : key === 'starred' ? (state.counts.starred || 0)
          : (state.counts[key] || 0);
      return `<button data-folder="${key}" class="${state.folder === key ? 'active' : ''}">
        <span>${label}</span><span class="count">${count || ''}</span>
      </button>`;
    }).join('');
    foldersHost.querySelectorAll('button').forEach((button) => {
      button.addEventListener('click', () => {
        state.folder = button.dataset.folder;
        state.selected = null;
        paintFolders();
  setTimeout(() => syncOutlook(true), 600);
  const outlookBtn = root.querySelector("#mail-outlook-sync");
  if (outlookBtn) outlookBtn.addEventListener("click", () => syncOutlook(false));
        paintList();
        readHost.innerHTML = '<div class="empty" style="border:none">选择一封邮件</div>';
      });
    });
  };

  const visible = () => state.items
    .filter((item) => (state.folder === 'starred' ? item.starred : item.folder === state.folder))
    .filter((item) => {
      if (!state.keyword) return true;
      const text = `${item.subject} ${item.from.name} ${item.from.email} ${item.preview}`.toLowerCase();
      return text.includes(state.keyword.toLowerCase());
    })
    .sort((a, b) => b.date - a.date);

  const syncOutlook = async (silent) => {
    if (!outlook.status().connected) return;
    const result = await outlook.fetchInbox(20).catch(() => null);
    if (!result || !result.ok) {
      if (!silent) toast('Outlook 同步失败', 'bad');
      return;
    }
    const existing = new Set(state.items.map((item) => item.ext || item.id));
    let added = 0;
    (result.data || []).forEach((item) => {
      if (existing.has(item.ext)) return;
      state.items.unshift({ id: item.ext, ext: item.ext, folder: 'inbox', subject: item.subject, preview: item.preview, body: item.body, from: item.from, date: item.date, unread: item.unread, attachments: item.attachments, external: true });
      added += 1;
    });
    paintList();
    if (!silent) toast(added ? '已同步 ' + added + ' 封 Outlook 邮件' : 'Outlook 没有新邮件', 'ok');
  };
  const paintList = () => {
    const items = visible();
    if (!items.length) {
      listHost.innerHTML = `<div class="mail-empty"><div class="mail-empty-mark">∞</div><strong>${state.folder === 'drafts' ? '还没有草稿' : '收件箱是空的'}</strong><p class="small faint">${state.folder === 'drafts' ? '写邮件时点「存草稿」会出现在这里。' : '新邮件会出现在这里；也可以先给自己写一封试试。'}</p><button class="btn sm primary" id="mail-empty-write">写一封邮件</button></div>`;
      const writeBtn = listHost.querySelector('#mail-empty-write');
      if (writeBtn) writeBtn.addEventListener('click', () => root.querySelector('#compose')?.click());
      return;
    }
    const unreadItems = items.filter((item) => item.unread);
    const readItems = items.filter((item) => !item.unread);
    const card = (item) => `<div class="mail-item ${state.selected === item.id ? 'active' : ''} ${item.unread ? 'unread' : ''}" data-id="${esc(item.id)}">
      <div class="top"><span class="from">${item.starred ? '★ ' : ''}${esc(item.from.name)}</span><span class="date">${esc(fmtDate(item.date))}</span></div>
      <div class="subject">${item.unread ? '<span class="dot"></span> ' : ''}${esc(item.subject)}${mailCategory(item) ? `<span class="mail-tag">${esc(mailCategory(item))}</span>` : ''}</div>
      <div class="preview">${item.attachments && item.attachments.length ? '📎 ' : ''}${esc(item.preview)}</div>
    </div>`;
    listHost.innerHTML = [
      unreadItems.length ? `<div class="mail-divider unread-divider">未读 · ${unreadItems.length}</div>` : '',
      unreadItems.map(card).join(''),
      unreadItems.length && readItems.length ? `<div class="mail-divider read-divider">以下为已读 · ${readItems.length}</div>` : '',
      readItems.map(card).join(''),
    ].join('');
    listHost.querySelectorAll('.mail-item').forEach((node) => {
      node.addEventListener('click', () => openThread(node.dataset.id));
    });
  };

  const act = async (id, action, extra = {}) => {
    const response = await api(`/api/mail/${id}/action`, { method: 'POST', body: { action, ...extra } });
    return response;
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

    const quote = `\n\n---\n${item.from.name} 写道：\n${item.body}`;
    const isDraft = item.folder === 'drafts';
    readHost.innerHTML = `
      <div class="stack">
        <div class="row"><span class="badge">${esc(item.labels.join(' · ') || '邮件')}</span><span class="spacer"></span>
          <span class="small faint">${esc(fmtDate(item.date))}</span></div>
        <div class="subject">${esc(item.subject)}</div>
        <div class="small muted">${esc(item.from.name)} &lt;${esc(item.from.email)}&gt; → ${item.to.map((to) => esc(to.email)).join(', ')}</div>
        ${item.folder === 'sent' ? `<div class="small"><span class="badge ${item.delivery === 'queued' ? 'warn' : 'ok'}">${esc(item.delivery === 'cloud' ? '已写入云端信箱' : item.delivery === 'smtp' ? '已通过 SMTP 发出' : item.delivery === 'local' ? '已投递站内' : '待投递')}</span></div>` : ''}
        ${item.attachments.length ? `<div class="row wrap">${item.attachments.map((file) => (file.data
          ? `<a class="badge accent" download="${esc(file.name)}" href="${esc(file.data)}">${esc(file.name)} · ${Math.round(file.size / 1024)} KB</a>`
          : `<span class="badge">${esc(file.name)} · ${Math.round(file.size / 1024)} KB</span>`)).join('')}</div>` : ''}
        ${mailBodyHtml(item.body)}
        <hr>
        <div class="row wrap">
          <button class="btn sm" id="reply">回复</button>
          <button class="btn sm" id="forward">转发</button>
          <button class="btn sm" id="draft">存草稿</button>
          <button class="btn sm" id="translate">翻译</button>
          <button class="btn sm" id="suggest">建议回复</button>
          <button class="btn sm" id="safelink">安全链接</button>
          <button class="btn sm" id="star">${item.starred ? '取消星标' : '加星标'}</button>
          <button class="btn sm" id="unread">标为未读</button>
          ${item.folder === 'trash' ? '<button class="btn sm" id="restore">移回收件箱</button><button class="btn sm danger" id="purge">永久删除</button>'
            : item.folder === 'archive' ? '<button class="btn sm" id="restore">移回收件箱</button>'
              : '<button class="btn sm" id="archive">归档</button>'}
          ${item.folder === 'drafts' ? '' : '<button class="btn sm danger" id="trash">删除</button>'}
          ${isDraft ? '<button class="btn sm primary" id="edit-draft">继续编辑</button>' : ''}
          <span class="spacer"></span>
          <a class="btn sm ghost" href="/mail">返回列表</a>
        </div>
        <div id="thread-extra"></div>
      </div>`;

    sizeMailFrames(readHost);
    const extra = readHost.querySelector('#thread-extra');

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
        await act(id, 'unread');
        await reload();
        toast('已标为未读', 'ok');
      });
    });
    readHost.querySelector('#star').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await act(id, item.starred ? 'unstar' : 'star');
        if (!response.ok) { toast('操作失败', 'bad'); return; }
        await reload();
        openThread(id);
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
    readHost.querySelector('#safelink').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await api(`/api/mail/${id}/safelink`, { method: 'POST' }).catch(() => null);
        if (!response || !response.ok) {
          toast(response && response.data && response.data.message ? response.data.message : '检查失败', 'bad');
          return;
        }
        const links = response.data.links || [];
        extra.innerHTML = `<div class="card tight">
          <div class="row small"><span class="badge accent">安全链接</span><span class="spacer"></span><span class="faint">${response.data.scanned} 个 · ${response.data.dangerous} 个需注意</span></div>
          ${links.length ? `<div class="stack" style="gap:6px;margin-top:8px">${links.map((link) => `<div class="row small wrap">
            <span class="badge ${link.risk === 'ok' ? 'ok' : link.risk === 'bad' ? 'bad' : 'warn'}">${link.risk === 'ok' ? '安全' : link.risk === 'bad' ? '危险' : '注意'}</span>
            <span class="mono" style="word-break:break-all">${esc(link.url)}</span>
            <span class="faint">${esc(link.reasons.join('、'))}</span>
          </div>`).join('')}</div>` : '<div class="small faint" style="margin-top:8px">这封邮件没有链接</div>'}
          <div class="small faint" style="margin-top:6px">本周已检查 ${response.data.usage.safelink || 0} 次</div>
        </div>`;
      });
    });

    readHost.querySelector('#archive')?.addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        await act(id, 'archive');
        await reload();
        toast('已归档', 'ok');
      });
    });
    readHost.querySelector('#trash')?.addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        await act(id, 'trash');
        await reload();
        toast('已移入垃圾箱', 'ok');
      });
    });
    readHost.querySelector('#restore')?.addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        await act(id, 'restore');
        await reload();
        toast('已移回收件箱', 'ok');
      });
    });
    readHost.querySelector('#purge')?.addEventListener('click', () => {
      modal({
        title: '永久删除',
        body: '<p class="small muted" style="margin:0">删除后无法恢复。</p>',
        actions: [
          { label: '取消', kind: 'ghost' },
          {
            label: '删除',
            kind: 'danger',
            onClick: async () => {
              const response = await act(id, 'delete');
              if (!response.ok) { toast('删除失败', 'bad'); return; }
              state.selected = null;
              await reload();
              readHost.innerHTML = '<div class="empty" style="border:none">选择一封邮件</div>';
              toast('已永久删除', 'ok');
            },
          },
        ],
      });
    });
    readHost.querySelector('#edit-draft')?.addEventListener('click', () => {
      composeDialog(item.body, {
        to: (item.to[0] || {}).email || '',
        subject: item.subject,
        draftId: item.id,
      });
    });
  };

  const reload = async () => {
    const result = await api('/api/mail').catch(() => null);
    if (!result || !result.ok) { toast('邮箱读取失败', 'bad'); return; }
    state.items = result.data.items;
    state.counts = result.data.counts;
    state.quota = result.data.quota || state.quota;
    state.storage = result.data.storage || state.storage;
    const storageLabel = root.querySelector('#mail-storage');
    if (storageLabel) storageLabel.textContent = `${state.storage.used}/${state.storage.limit} 封`;
    paintFolders();
    paintList();
    if (state.selected) {
      const still = state.items.find((item) => item.id === state.selected);
      if (!still || (state.folder !== 'starred' && still.folder !== state.folder)) {
        readHost.innerHTML = '<div class="empty" style="border:none">选择一封邮件</div>';
        state.selected = null;
      }
    }
  };

  const composeDialog = (presetBody = '', preset = {}) => {
    const signature = (user.settings && user.settings.signature) || '';
    const body = presetBody || (signature ? `\n\n--\n${signature}` : '');
    const maxFiles = state.quota.attachmentCount || 10;
    const maxTotal = Math.min((state.quota.attachmentMb || 500) * 1024 * 1024, CHANNEL_LIMIT);
    const limitText = `${maxFiles} 个，单次总计 ≤ ${(maxTotal / 1024 / 1024).toFixed(0)} MB`;
    const inline = preset.host || readHost;
    const formHtml = `<form class="stack compose-inline" id="compose-form">
        <label class="field"><span class="required">收件人</span><input name="to" type="email" required value="${esc(preset.to || '')}"></label>
        <label class="field"><span class="required">主题</span><input name="subject" required value="${esc(preset.subject || '')}"></label>
        <label class="field"><span>正文</span><textarea name="body" required style="min-height:220px">${esc(body)}</textarea></label>
        <label class="field"><span>附件</span><input name="attachment" type="file" multiple><span class="tiny faint">${limitText}</span></label>
        <div class="row wrap" id="attach-list"></div>
        <div class="row"><button class="btn primary" type="submit">发送</button><button class="btn" type="button" id="save-draft">存草稿</button><button class="btn ghost" type="button" id="cancel-compose">取消</button><span class="spacer"></span><span class="small faint" id="compose-state"></span></div>
      </form>`;
    const box = { close: () => {} };
    if (preset.dialog) {
      const dialog = modal({
        title: preset.draftId ? '编辑草稿' : '写邮件',
        dismissible: true,
        body: formHtml.replace('class="stack compose-inline"', 'class="stack"'),
        actions: [],
      });
      box.close = dialog.close;
      box.mask = dialog.mask;
    } else {
      inline.innerHTML = `<div class="compose-pane"><div class="small faint" style="margin-bottom:8px">${preset.draftId ? '编辑草稿' : '写邮件'}</div>${formHtml}</div>`;
      box.close = () => {
        inline.innerHTML = '<div class="empty" style="border:none">选择一封邮件</div>';
        state.selected = null;
      };
      box.mask = inline;
    }
    const form = box.mask.querySelector('#compose-form');
    const attachHost = form.querySelector('#attach-list');
    const stateHost = form.querySelector('#compose-state');
    const fileInput = form.querySelector('input[name=attachment]');

    const picked = () => Array.from(fileInput.files || []);
    const paintFiles = () => {
      const files = picked();
      attachHost.innerHTML = files.length ? files.map((file) => `<span class="badge ${file.size > CHANNEL_LIMIT ? 'bad' : ''}">${esc(file.name)} · ${Math.round(file.size / 1024)} KB</span>`).join('') : '';
      const total = files.reduce((sum, file) => sum + file.size, 0);
      stateHost.textContent = files.length ? `${files.length} 个附件 · ${(total / 1024 / 1024).toFixed(2)} MB` : '';
    };
    fileInput.addEventListener('change', paintFiles);

    const validateFiles = (files) => {
      if (files.length > maxFiles) return `当前规格最多 ${maxFiles} 个附件`;
      if (files.reduce((sum, file) => sum + file.size, 0) > maxTotal) return `单次发送附件总量不能超过 ${(maxTotal / 1024 / 1024).toFixed(0)} MB`;
      return '';
    };

    const saveDraft = async () => {
      const data = new FormData(form);
      const payload = { to: data.get('to'), subject: data.get('subject'), body: data.get('body') };
      const response = preset.draftId
        ? await api(`/api/mail/${preset.draftId}/edit`, { method: 'POST', body: payload })
        : await api('/api/mail/draft', { method: 'POST', body: payload });
      if (!response.ok) { toast(response.data && response.data.message ? response.data.message : '保存失败', 'bad'); return false; }
      return true;
    };

    const cancel = form.querySelector('#cancel-compose');
    if (cancel) cancel.addEventListener('click', () => box.close());

    form.querySelector('#save-draft').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        if (!(await saveDraft())) return;
        box.close();
        toast('已保存到草稿', 'ok');
        state.folder = 'drafts';
        await reload();
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const files = picked();
      const problem = validateFiles(files);
      if (problem) { toast(problem, 'bad'); return; }
      await busy(form.querySelector('button[type=submit]'), async () => {
        stateHost.textContent = '读取附件…';
        let attachments = [];
        try {
          attachments = await Promise.all(files.map(readFileData));
        } catch {
          toast('附件读取失败', 'bad');
          return;
        }
        stateHost.textContent = '正在发信…';
        const recipient = String(data.get('to') || '');
        const domain = recipient.split('@')[1] || '';
        const external = Boolean(domain) && domain !== 'infinity.mail' && domain !== 'infinity.inc';
        if (external && outlook.status().connected) {
          const sent = await outlook.send(recipient, String(data.get('subject') || ''), String(data.get('body') || ''));
          if (!sent.ok) {
            toast(`Outlook 发信失败：${sent.reason || '未知错误'}`, 'bad');
            return;
          }
          await api('/api/mail/outlook/record', { method: 'POST', body: { to: recipient, subject: data.get('subject'), body: data.get('body') } });
          if (preset.draftId) await act(preset.draftId, 'delete');
          box.close();
          toast('已通过 Outlook 发出', 'ok');
          state.folder = 'sent';
          await reload();
          return;
        }
        const response = await api('/api/mail/send', {
          method: 'POST',
          body: {
            to: data.get('to'),
            subject: data.get('subject'),
            body: data.get('body'),
            attachments,
          },
        });
        if (!response.ok) {
          toast(response.data && response.data.message ? response.data.message : '已发出但记录失败', 'bad');
          return;
        }
        if (preset.draftId) await act(preset.draftId, 'delete');
        box.close();
        const delivery = response.data && response.data.delivery;
        if (delivery === 'mailto') {
          const link = `mailto:${encodeURIComponent(data.get('to'))}?subject=${encodeURIComponent(data.get('subject'))}&body=${encodeURIComponent(data.get('body'))}`;
          window.open(link, '_self');
          toast('已交给本机邮件应用发送（未配置外发通道时使用）', 'ok');
        } else {
          toast(delivery === 'local' ? '已投递到站内信箱' : delivery === 'cloud' ? '已写入云端信箱' : delivery === 'smtp' ? '已通过发信通道发出' : '已进入外发队列，配置发信通道后自动补发', delivery === 'queued' ? 'bad' : 'ok');
        }
        state.folder = 'sent';
        await reload();
      });
    });
  };

  root.querySelector('#compose').addEventListener('click', () => composeDialog());

  const cloudButton = root.querySelector('#mail-cloud');
  api('/api/cloud').then((response) => {
    if (response.ok && response.data && response.data.configured && cloudButton) {
      cloudButton.hidden = false;
      cloudButton.textContent = response.data.managed === 'server' ? '服务端云端存储' : '从云端拉取';
      if (response.data.managed === 'server') cloudButton.disabled = true;
    }
  }).catch(() => null);
  cloudButton.addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const result = await api('/api/cloud/sync', { method: 'POST', body: { direction: 'pull' } });
      if (!result.ok || !(result.data.result && result.data.result.ok)) { toast('云端拉取失败', 'bad'); return; }
      toast('已从云端同步信箱', 'ok');
      await reload();
    });
  });
  root.querySelector('#mail-search').addEventListener('input', (event) => {
    state.keyword = event.currentTarget.value.trim();
    paintList();
  });

  // 文件夹与工具栏先可操作，邮件数据到了再填列表。
  paintFolders();
  await reload();
}

/* -------------------------------------------------------------- 发信设置 */

function mailCategory(item) {
  if (!item) return '';
  if (Array.isArray(item.labels) && item.labels.length) return String(item.labels[0]).slice(0, 8);
  const address = String((item.from && item.from.email) || '').toLowerCase();
  const domain = address.split('@')[1] || '';
  if (!domain) return '';
  if (/(noreply|no-reply|notification|notify|newsletter|mailer)/.test(address)) return '通知';
  if (/(github|gitlab|gitee|atlassian|jira)/.test(domain)) return '开发';
  if (/(bilibili|youtube|twitter|x\.com|facebook|instagram|weibo|douyin)/.test(domain)) return '社交';
  if (/(bank|alipay|paypal|stripe|tenpay)/.test(domain)) return '账单';
  return '外部';
}

async function paintOutlookCard(root) {
  const stateHost = root.querySelector('#outlook-state');
  const input = root.querySelector('#outlook-client');
  const result = root.querySelector('#outlook-result');
  if (!stateHost) return;

  const paint = async () => {
    const info = outlook.status();
    const id = await outlook.clientId();
    if (input && !input.value) input.value = id;
    stateHost.textContent = info.connected
      ? (info.account ? `已连接 ${info.account}` : '已连接 Outlook')
      : (id ? '未连接' : '未配置应用 ID');
  };

  const runSync = async () => {
    result.innerHTML = '<div class="notice">正在拉取 Outlook 收件箱…</div>';
    const inbox = await outlook.fetchInbox(30);
    if (!inbox.ok) {
      result.innerHTML = `<div class="notice bad">拉取失败：${esc(inbox.reason || '未知错误')}</div>`;
      return;
    }
    const saved = await api('/api/mail/outlook/import', { method: 'POST', body: { items: inbox.data } });
    if (!saved.ok) {
      result.innerHTML = '<div class="notice bad">写入信箱失败</div>';
      return;
    }
    result.innerHTML = `<div class="notice good">收件箱新增 ${saved.data.added} 封，共读取 ${inbox.data.length} 封。</div>`;
    paint();
  };

  root.querySelector('#outlook-save')?.addEventListener('click', async () => {
    outlook.setClientId(input.value);
    await paint();
    toast('已保存应用 ID', 'ok');
  });
  root.querySelector('#outlook-connect')?.addEventListener('click', async () => {
    if (input.value && !(await outlook.clientId())) outlook.setClientId(input.value);
    const started = await outlook.connect();
    if (!started.ok) result.innerHTML = '<div class="notice bad">先保存应用（客户端）ID</div>';
  });
  root.querySelector('#outlook-sync')?.addEventListener('click', runSync);
  root.querySelector('#outlook-off')?.addEventListener('click', async () => {
    outlook.disconnect();
    result.innerHTML = '<div class="notice">已断开 Outlook。</div>';
    paint();
  });

  paint();
  if (outlook.status().connected) runSync();
}

export async function mailSettings(root, context) {
  const user = requireUser(context);
  if (!user) return;
  let smtp = {};
  try { smtp = JSON.parse(localStorage.getItem(SMTP_KEY) || '{}') || {}; } catch { smtp = {}; }

  root.innerHTML = `
    <div class="narrow stack">
      <div class="row"><a class="btn sm ghost" href="/mail">← 返回邮箱</a><span class="spacer"></span><span class="small faint">${esc(user.username)}@infinity.mail</span></div>
      <div class="eyebrow">设置</div>
      <h1 style="margin:0">发信通道</h1>

      <div class="card stack" id="outlook-card">
        <div class="row"><h3 style="margin:0">Outlook 收发</h3><span class="spacer"></span><span class="small faint" id="outlook-state">检查中…</span></div>
        <div class="small muted">用 Microsoft 账号直连，收件箱与发信都走 Graph，不需要服务器。</div>
        <label class="field"><span>应用（客户端）ID</span><input id="outlook-client" placeholder="00000000-0000-0000-0000-000000000000" autocomplete="off"></label>
        <div class="row wrap">
          <button class="btn primary" type="button" id="outlook-save">保存 ID</button>
          <button class="btn" type="button" id="outlook-connect">连接 Outlook</button>
          <button class="btn" type="button" id="outlook-sync">立即同步</button>
          <button class="btn ghost" type="button" id="outlook-off">断开</button>
        </div>
        <div class="small faint">重定向地址填 <span class="mono">${esc(location.origin)}/outlook/callback</span>，权限勾选 <span class="mono">Mail.ReadWrite Mail.Send offline_access</span>。</div>
        <div id="outlook-result"></div>
      </div>

      <div class="card stack" id="mail-quota"><div class="small faint">额度读取中…</div></div>

      <form class="card stack" id="relay-form">
        <h3>外发通道（浏览器可用）</h3>
        <div class="small muted">填跨域邮件 API 才能发到站外，不填则调用本机邮件应用。</div>
        <label class="field"><span>接口地址</span><input name="endpoint" placeholder="https://api.example.com/send"></label>
        <div class="grid cols-2">
          <label class="field"><span>令牌</span><input name="key" type="password" autocomplete="off"></label>
          <label class="field"><span>发件地址</span><input name="from" placeholder="no-reply@your-domain.com"></label>
        </div>
        <div class="row"><button class="btn primary" type="submit">保存通道</button><span class="small faint" id="relay-state"></span></div>
      </form>

      <form class="card stack" id="smtp-form">
        <div class="grid cols-2">
          <label class="field"><span class="required">SMTP 服务器</span><input name="host" required value="${esc(smtp.host || '')}"></label>
          <label class="field"><span>端口</span><input name="port" type="number" value="${esc(smtp.port || 465)}"></label>
        </div>
        <div class="grid cols-2">
          <label class="field"><span class="required">账号</span><input name="user" required value="${esc(smtp.user || '')}" autocomplete="off"></label>
          <label class="field"><span class="required">授权码 / 密码</span><input name="pass" type="password" required value="${esc(smtp.pass || '')}" autocomplete="new-password"></label>
        </div>
        <label class="field"><span>发件地址</span><input name="from" value="${esc(smtp.from || '')}" placeholder="留空则使用账号"></label>
        <label class="switch"><input type="checkbox" id="smtp-secure" ${smtp.secure === false ? '' : 'checked'}><span class="track"></span><span>使用 TLS（465）</span></label>
        <div class="row">
          <button class="btn primary" type="submit">保存</button>
          <button class="btn" type="button" id="smtp-test">测试连接</button>
          <span class="spacer"></span>
          <span class="small faint" id="smtp-state"></span>
        </div>
        <div class="notice">凭据只存在本机浏览器。</div>
        <div id="smtp-result"></div>
      </form>

      <form class="card stack" id="signature-form">
        <h3>邮件签名</h3>
        <label class="field"><span>签名</span><textarea name="signature" maxlength="200">${esc((user.settings && user.settings.signature) || '')}</textarea></label>
        <div class="row"><button class="btn primary" type="submit">保存签名</button></div>
      </form>

      <div class="card">
        <h3>发信服务</h3>
        <div class="small faint mono" style="word-break:break-all">${esc(MAIL_BASE || location.origin)}/mail/send</div>
        <div class="small muted" style="margin-top:6px">未配置发信服务时不会假装成功。</div>
      </div>
    </div>`;

  document.title = '发信设置 · Infinity Mail';

  paintOutlookCard(root);

  const relayForm = root.querySelector('#relay-form');
  const relayState = root.querySelector('#relay-state');
  if (relayForm) {
    api('/api/mail/relay').then((response) => {
      if (!response.ok || !response.data) return;
      if (response.data.managed === 'server') {
        relayState.textContent = response.data.configured ? '服务端已配置 SMTP' : '服务端未配置 SMTP';
        relayForm.querySelectorAll('input').forEach((input) => { input.disabled = true; });
        return;
      }
      relayForm.elements.endpoint.value = response.data.endpoint || '';
      relayForm.elements.key.value = response.data.key || '';
      relayForm.elements.from.value = response.data.from || '';
      relayState.textContent = response.data.configured ? '已配置' : '未配置';
    }).catch(() => null);
    relayForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(relayForm);
      const response = await api('/api/mail/relay', { method: 'POST', body: { endpoint: data.get('endpoint'), key: data.get('key'), from: data.get('from') } });
      if (!response.ok) { toast('保存失败', 'bad'); return; }
      relayState.textContent = response.data.configured ? '已配置' : '未配置';
      toast('外发通道已保存', 'ok');
    });
  }

  const form = root.querySelector('#smtp-form');
  const result = root.querySelector('#smtp-result');
  const stateHost = root.querySelector('#smtp-state');
  const collect = () => {
    const data = new FormData(form);
    return {
      host: String(data.get('host') || '').trim(),
      port: Number(data.get('port')) || 465,
      user: String(data.get('user') || '').trim(),
      pass: String(data.get('pass') || ''),
      from: String(data.get('from') || '').trim(),
      secure: root.querySelector('#smtp-secure').checked,
    };
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const config = collect();
    if (!config.host || !config.user || !config.pass) { toast('服务器、账号与密码都要填', 'bad'); return; }
    try { localStorage.setItem(SMTP_KEY, JSON.stringify(config)); } catch { toast('保存失败', 'bad'); return; }
    stateHost.textContent = '已保存';
    toast('发信通道已保存', 'ok');
  });

  root.querySelector('#smtp-test').addEventListener('click', async (event) => {
    const config = collect();
    if (!config.host || !config.user || !config.pass) { toast('服务器、账号与密码都要填', 'bad'); return; }
    await busy(event.currentTarget, async () => {
      result.innerHTML = '';
      const response = await fetch(`${MAIL_BASE}/mail/smtp/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ smtp: config }),
      }).then((res) => res.json()).catch(() => null);
      if (!response) { result.innerHTML = '<div class="notice bad">发信服务不可达</div>'; return; }
      result.innerHTML = response.ok
        ? `<div class="notice ok">连接成功 · ${response.data ? response.data.latency : 0} ms</div>`
        : `<div class="notice bad">${esc(response.error === 'smtp_auth' ? 'SMTP 登录失败' : response.error || '连接失败')}</div>`;
    });
  });

  const quotaHost = root.querySelector('#mail-quota');
  api('/api/mail').then((response) => {
    if (!response.ok) { quotaHost.innerHTML = '<div class="small faint">额度读取失败</div>'; return; }
    const data = response.data;
    const limits = data.quota || {};
    const usage = ((data.quotas || {}).mail || {}).usage || {};
    const limitText = (value) => (value === undefined ? '—' : value < 0 ? '∞' : value);
    const rows = [
      ['邮箱存储', `${data.storage.used}/${limitText(data.storage.limit)}`, data.storage.used, data.storage.limit],
      ['附件数量', `${limitText(limits.attachmentCount)} 个`, 0, 0],
      ['附件总量', `${limitText(limits.attachmentMb)} MB`, 0, 0],
      ['邮件翻译', `${usage.translate || 0}/${limitText(limits.translate)}`, usage.translate || 0, limits.translate],
      ['邮件建议', `${usage.suggestion || 0}/${limitText(limits.suggestion)}`, usage.suggestion || 0, limits.suggestion],
      ['安全链接', `${usage.safelink || 0}/${limitText(limits.safelink)}`, usage.safelink || 0, limits.safelink],
    ];
    quotaHost.innerHTML = `<h3>额度</h3>${rows.map(([label, text, used, limit]) => `<div class="row small">
      <span>${esc(label)}</span><span class="spacer"></span><span class="mono">${esc(text)}</span>
    </div>`).join('')}<div class="tiny faint">按当前规格每月重置</div>`;
  }).catch(() => { quotaHost.innerHTML = '<div class="small faint">额度读取失败</div>'; });

  root.querySelector('#signature-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('signature');
    await busy(event.currentTarget.querySelector('button'), async () => {
      const response = await api('/api/account', { method: 'PATCH', body: { settings: { signature: value } } });
      if (!response.ok) { toast('保存失败', 'bad'); return; }
      toast('签名已保存', 'ok');
    });
  });
}

export async function outlookCallback(root, context) {
  root.innerHTML = '<div class="auth-card card center" style="padding:40px"><span class="muted small">正在完成 Outlook 授权…</span></div>';
  const code = context.query.get('code') || '';
  const stateParam = context.query.get('state') || '';
  const error = context.query.get('error_description') || context.query.get('error') || '';

  const fail = (text) => {
    root.innerHTML = `<div class="auth-card card stack">
      <h1 style="font-size:20px">Outlook 未连接</h1>
      <p class="muted small">${esc(text)}</p>
      <a class="btn primary" href="/mail/settings">回到发信设置</a>
    </div>`;
  };

  if (error) return fail(error);
  if (!code) return fail('没有拿到授权码');
  const result = await outlook.handleRedirect(code, stateParam);
  if (!result.ok) return fail(result.reason === 'state' ? '状态校验失败，请重新发起' : String(result.reason || '授权失败'));

  const inbox = await outlook.fetchInbox(30);
  let summary = '已连接 Outlook。';
  if (inbox.ok) {
    const saved = await api('/api/mail/outlook/import', { method: 'POST', body: { items: inbox.data } });
    if (saved.ok) summary = `已连接 ${result.account || 'Outlook'}，收件箱写入 ${saved.data.added} 封。`;
  }
  root.innerHTML = `<div class="auth-card card stack center">
    <div style="font-size:40px">✓</div>
    <h1 style="font-size:20px">${esc(summary)}</h1>
    <a class="btn primary" href="/mail">打开收件箱</a>
  </div>`;
  document.title = 'Outlook · Infinity Mail';
}
