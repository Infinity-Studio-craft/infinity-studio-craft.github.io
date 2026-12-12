// 账户：主页、个人信息、设置、关闭账户、个人空间与项目。

import { api, esc, fmtDate, navigate, toast, busy, modal, requireUser, sectionHead } from '../core.js';

const PRODUCT_PLANS = [
  ['mail', 'Infinity Mail'],
  ['studio', 'Infinity Studio'],
  ['ai', 'InfinityAI'],
  ['server', 'Infinity Server'],
  ['infinityos', 'InfinityOS'],
];

const PLAN_LABEL = { free: 'Free', go: 'Go', pro: 'Pro', proplus: 'Pro+', ultra: 'Ultra', max: 'Max' };

function sideNav(active) {
  const item = (href, label, key) => `<a href="${href}" class="${active === key ? 'active' : ''}">${esc(label)}</a>`;
  return `<aside class="side-nav">
    <a href="/account" class="${active === 'home' ? 'active' : ''}">账户主页</a>
    ${item('/account/mydata', '个人信息', 'mydata')}
    ${item('/account/settings', '设置', 'settings')}
    ${item('/account/myspace', '个人空间', 'myspace')}
    ${item('/account/myspace/project', '项目', 'projects')}
    ${item('/account/myspace/settings', '空间设置', 'spacesettings')}
    <div class="group">订阅</div>
    ${item('/mail/subscribe', 'Mail 规格', 'submail')}
    ${item('/studio/subscribe', 'Studio 规格', 'substudio')}
    ${item('/ai/subscribe', 'AI 规格', 'subai')}
    <div class="group">其他</div>
    ${item('/account/close', '关闭账户', 'close')}
    ${item('/signout', '退出登录', 'signout')}
  </aside>`;
}

function layout(active, body) {
  return `<div class="account-grid">${sideNav(active)}<div class="stack">${body}</div></div>`;
}

function planBadge(plan) {
  return `<span class="plan-chip">${esc(PLAN_LABEL[plan] || plan || 'Free')}</span>`;
}

/* ------------------------------------------------------------------ 主页 */

export function accountHome(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const usage = user.usage || {};
  const ai = usage.ai || {};
  const mailUsage = usage.mail || {};
  root.innerHTML = layout('home', `
    <div class="card">
      <div class="profile-head">
        <span class="avatar">${esc((user.display_name || user.username).slice(0, 1).toUpperCase())}</span>
        <div style="flex:1">
          <div class="row"><strong style="font-size:18px">${esc(user.display_name || user.username)}</strong>
            ${user.role === 'developer' ? '<span class="badge accent">开发者</span>' : ''}
            ${user.unlimited ? '<span class="badge ok">不限量</span>' : ''}</div>
          <div class="small faint">${esc(user.email)} · 注册于 ${esc(fmtDate(user.created_at))}</div>
        </div>
        <a class="btn sm" href="/account/mydata/edit">编辑资料</a>
      </div>
    </div>

    <div class="grid cols-3">
      ${PRODUCT_PLANS.map(([key, label]) => `<div class="card tight">
        <div class="row"><span class="small muted">${esc(label)}</span><span class="spacer"></span>${planBadge(user.plans[key])}</div>
        <div class="small faint" style="margin-top:8px">${key === 'mail' ? `已发送 ${mailUsage.sent || 0} 封 · 翻译 ${mailUsage.translate || 0} 次`
          : key === 'ai' ? `今日对话 ${ai.day || 0} 次 · credits ${Number(ai.coins || 0).toFixed(2)}`
          : key === 'server' || key === 'infinityos' ? '许可证按节点登记'
          : `补全 ${((usage.studio || {}).completion || 0)} 次 · 对话 ${((usage.studio || {}).credits || 0)} credits`}</div>
      </div>`).join('')}
    </div>

    <div class="grid cols-2">
      <div class="card">
        <h3>账号状态</h3>
        <div class="stack" style="gap:8px;margin-top:8px">
          <div class="row small"><span class="badge">会话</span><span class="muted">当前浏览器已登录</span><span class="spacer"></span><a class="faint" href="/signout">退出</a></div>
          <div class="row small"><span class="badge">项目</span><span class="muted">${user.project_count} 个个人项目</span><span class="spacer"></span><a class="faint" href="/account/myspace">查看</a></div>
          <div class="row small"><span class="badge">订阅</span><span class="muted">AI 规格 ${esc(PLAN_LABEL[user.plans.ai] || 'Free')}</span><span class="spacer"></span><a class="faint" href="/ai/subscribe">管理</a></div>
        </div>
      </div>
      <div class="card">
        <h3>快捷入口</h3>
        <div class="grid" style="gap:8px;margin-top:8px">
          <a class="btn block" href="/mail">打开 Infinity Mail</a>
          <a class="btn block" href="/ai/chat">打开对话</a>
          <a class="btn block" href="/ai/platform/console">API 控制台</a>
          <a class="btn block" href="/account/myspace/project/new">新建项目</a>
        </div>
      </div>
    </div>`);
  document.title = '账户 · Infinity.Inc';
}

/* --------------------------------------------------------------- 个人信息 */

export function myData(root, context) {
  const user = requireUser(context);
  if (!user) return;
  root.innerHTML = layout('mydata', `
    ${sectionHead('个人信息', '')}
    <div class="card">
      <dl class="kv">
        <dt>用户名</dt><dd class="mono">${esc(user.username)}</dd>
        <dt>显示名称</dt><dd>${esc(user.display_name)}</dd>
        <dt>邮箱</dt><dd>${esc(user.email)}</dd>
        <dt>简介</dt><dd>${user.bio ? esc(user.bio) : '<span class="faint">未填写</span>'}</dd>
        <dt>角色</dt><dd>${user.role === 'developer' ? '开发者' : '成员'}</dd>
        <dt>两步验证</dt><dd>${user.settings.two_factor ? '<span class="badge ok">已开启</span>' : '<span class="badge">未开启</span>'}</dd>
      </dl>
      <div class="row" style="margin-top:16px"><a class="btn primary" href="/account/mydata/edit">编辑</a></div>
    </div>`);
  document.title = '个人信息 · Infinity.Inc';
}

export function myDataEdit(root, context) {
  const user = requireUser(context);
  if (!user) return;
  root.innerHTML = layout('mydata', `
    ${sectionHead('编辑个人信息', '')}
    <form class="card stack" id="profile-form">
      <label class="field"><span>显示名称</span><input name="display_name" value="${esc(user.display_name)}" maxlength="40"></label>
      <label class="field"><span>邮箱</span><input name="email" type="email" value="${esc(user.email)}"></label>
      <label class="field"><span>简介</span><textarea name="bio" maxlength="280" placeholder="一句话介绍自己">${esc(user.bio || '')}</textarea></label>
      <div class="row"><button class="btn primary" type="submit">保存</button><a class="btn ghost" href="/account/mydata">取消</a></div>
    </form>`);
  document.title = '编辑资料 · Infinity.Inc';
  const form = root.querySelector('#profile-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    await busy(form.querySelector('button[type=submit]'), async () => {
      const response = await api('/api/account', {
        method: 'PATCH',
        body: { display_name: data.get('display_name'), email: data.get('email'), bio: data.get('bio') },
      });
      if (!response.ok) { toast('保存失败', 'bad'); return; }
      const { refreshSession } = await import('../core.js');
      await refreshSession();
      toast('已保存', 'ok');
      navigate('/account/mydata');
    });
  });
}

/* ------------------------------------------------------------------ 设置 */

export function settings(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const local = {
    get(key, fallback) {
      try {
        const value = localStorage.getItem(`infinity.local.${key}`);
        return value === null ? fallback : value;
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(`infinity.local.${key}`, String(value)); } catch { /* 忽略 */ }
    },
  };
  const theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  const motion = local.get('motion', 'on');

  root.innerHTML = layout('settings', `
    ${sectionHead('设置', '')}

    <div class="card stack" id="page-settings">
      <h3>页面设置</h3>
      <div class="small faint">只影响这台设备的浏览器。</div>
      <label class="field"><span>主题</span>
        <select name="theme">
          <option value="light" ${theme === 'light' ? 'selected' : ''}>浅色</option>
          <option value="dark" ${theme === 'dark' ? 'selected' : ''}>深色</option>
        </select>
      </label>
      <label class="switch"><input type="checkbox" name="motion" ${motion === 'on' ? 'checked' : ''}><span class="track"></span><span>界面动效</span></label>
    </div>

    <form class="card stack" id="account-settings">
      <h3>个人设置</h3>
      <div class="small faint">跟着账号保存在云端，换设备也保留。</div>
      <label class="switch"><input type="checkbox" name="notifications" ${user.settings.notifications ? 'checked' : ''}><span class="track"></span><span>产品更新与安全提醒</span></label>
      <label class="field"><span>语言</span>
        <select name="language">
          <option value="zh" ${user.settings.language !== 'en' ? 'selected' : ''}>中文</option>
          <option value="en" ${user.settings.language === 'en' ? 'selected' : ''}>English</option>
        </select>
      </label>
      <div class="row"><button class="btn primary" type="submit">保存到云端</button></div>
    </form>

    <div class="card stack" id="security-card">
      <h3>两步验证</h3>
      <div id="totp-state"></div>
    </div>

    <div class="card stack" id="local-settings">
      <h3>本机设置</h3>
      <div class="small faint">只保存在这台设备，不随账号同步。</div>
      <label class="field"><span>对话默认思考档位</span>
        <select name="thinking">
          ${['off', 'low', 'high', 'xhigh', 'max', 'full'].map((level) => `<option value="${level}" ${local.get('thinking', 'high') === level ? 'selected' : ''}>${level}</option>`).join('')}
        </select>
      </label>
      <label class="switch"><input type="checkbox" name="show_thinking" ${local.get('show_thinking', 'on') === 'on' ? 'checked' : ''}><span class="track"></span><span>对话页展示思考过程</span></label>
    </div>

    ${user.role === 'developer' ? `<form class="card stack" id="dev-form">
      <h3>开发者</h3>
      <div class="grid cols-3">
        ${[['mail', 'Infinity Mail'], ['studio', 'Infinity Studio'], ['ai', 'InfinityAI']].map(([key, label]) => `<label class="field"><span>${esc(label)}</span>
          <select data-plan="${key}">
            ${['free', 'go', 'pro', 'proplus', 'ultra', 'max'].map((plan) => `<option value="${plan}" ${user.plans[key] === plan ? 'selected' : ''}>${esc(PLAN_LABEL[plan])}</option>`).join('')}
          </select></label>`).join('')}
      </div>
      <label class="switch"><input type="checkbox" name="unlimited" ${user.unlimited ? 'checked' : ''}><span class="track"></span><span>不限量使用全部模型</span></label>
      <div class="row"><button class="btn primary" type="submit">应用</button></div>
    </form>` : ''}
    <div class="card">
      <h3>会话</h3>
      <p class="muted small">当前浏览器的会话有效期七天；退出登录会立即让它失效。</p>
      <a class="btn sm" href="/signout">退出登录</a>
    </div>`);
  document.title = '设置 · Infinity.Inc';

  const pageForm = root.querySelector('#page-settings');
  pageForm.querySelector('[name=theme]').addEventListener('change', (event) => {
    const value = event.currentTarget.value;
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem('infinity.theme', value); } catch { /* 忽略 */ }
    toast('主题已切换', 'ok');
  });
  pageForm.querySelector('[name=motion]').addEventListener('change', (event) => {
    const value = event.currentTarget.checked ? 'on' : 'off';
    local.set('motion', value);
    document.documentElement.dataset.motion = value === 'off' ? 'off' : 'on';
    toast('已保存', 'ok');
  });

  const accountForm = root.querySelector('#account-settings');
  accountForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(accountForm);
    await busy(accountForm.querySelector('button[type=submit]'), async () => {
      const response = await api('/api/account', {
        method: 'PATCH',
        body: {
          settings: {
            notifications: data.get('notifications') === 'on',
            language: data.get('language'),
          },
        },
      });
      if (!response.ok) { toast('保存失败', 'bad'); return; }
      const { refreshSession } = await import('../core.js');
      await refreshSession();
      toast('已保存到云端', 'ok');
    });
  });

  const localForm = root.querySelector('#local-settings');
  localForm.querySelector('[name=thinking]').addEventListener('change', (event) => {
    local.set('thinking', event.currentTarget.value);
    toast('已保存到本机', 'ok');
  });
  localForm.querySelector('[name=show_thinking]').addEventListener('change', (event) => {
    local.set('show_thinking', event.currentTarget.checked ? 'on' : 'off');
    toast('已保存到本机', 'ok');
  });

  const devForm = root.querySelector('#dev-form');
  if (devForm) {
    devForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const plans = {};
      devForm.querySelectorAll('[data-plan]').forEach((select) => { plans[select.dataset.plan] = select.value; });
      await busy(devForm.querySelector('button[type=submit]'), async () => {
        const response = await api('/api/dev/account', {
          method: 'POST',
          body: { plans, unlimited: devForm.querySelector('input[name=unlimited]').checked },
        });
        if (!response.ok) { toast('保存失败', 'bad'); return; }
        const { refreshSession } = await import('../core.js');
        await refreshSession();
        toast('开发者设置已应用', 'ok');
      });
    });
  }

  paintTotp(root);
}

/* -------------------------------------------------------------- 关闭账户 */

export function closeAccount(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const sub = context.params.sub || '';
  const leaf = context.params.leaf || '';
  const step = sub.startsWith('step') ? Number(sub.replace('step', '')) || 1 : sub === 'finish' ? 4 : 1;

  if (sub === 'finish') {
    root.innerHTML = layout('close', `<div class="card stack center" style="padding:44px">
      <div style="font-size:40px">✓</div>
      <h1 style="font-size:24px;margin:0">账户已关闭</h1>
      <p class="muted small">所有产品的登录都已失效，仓库里的账号记录保留为归档状态。</p>
      <a class="btn primary" href="/">回到主页</a>
    </div>`);
    document.title = '账户已关闭 · Infinity.Inc';
    return;
  }

  root.innerHTML = layout('close', `
    ${sectionHead('关闭账户', '关闭后所有产品立即停用，个人项目随账号一起归档。')}
    <div class="stepper">
      ${['说明', '确认身份', '最后确认'].map((label, index) => {
        const n = index + 1;
        return `<div class="step-dot ${n === step ? 'active' : n < step ? 'done' : ''}"><span class="n">${n < step ? '✓' : n}</span><span>${label}</span></div>`;
      }).join('')}
    </div>
    <div class="card stack" id="close-body"></div>`);

  const body = root.querySelector('#close-body');
  if (step === 1) {
    body.innerHTML = `<h3>关闭会发生什么</h3>
      <ul class="muted small" style="padding-left:18px;margin:0">
        <li>所有产品立刻停用，包括邮件、Studio 与 API 平台。</li>
        <li>个人空间里的项目转为归档，不再出现在列表里。</li>
        <li>订阅在下一个结算周期停止。</li>
      </ul>
      <div class="row"><a class="btn danger" href="/account/close/step2">我了解，继续</a><a class="btn ghost" href="/account">取消</a></div>`;
    return;
  }
  if (step === 2) {
    body.innerHTML = `<h3>确认身份</h3>
      <p class="muted small">输入完整用户名 <span class="mono">${esc(user.username)}</span> 继续。</p>
      <label class="field"><span class="required">用户名</span><input id="confirm-name" autocomplete="off"></label>
      <div class="row"><button class="btn danger" id="to-step3">继续</button><a class="btn ghost" href="/account/close/step1">上一步</a></div>`;
    body.querySelector('#to-step3').addEventListener('click', () => {
      const value = body.querySelector('#confirm-name').value.trim();
      if (value.toLowerCase() !== user.username) { toast('用户名不一致', 'bad'); return; }
      navigate('/account/close/step3');
    });
    return;
  }
  body.innerHTML = `<h3>最后确认</h3>
    <div class="notice bad">这一步不可撤销。关闭后同一用户名不能再注册。</div>
    <div class="row">
      <button class="btn danger" id="do-close">关闭我的账户</button>
      <a class="btn ghost" href="/account">取消</a>
    </div>
    <div id="close-result"></div>`;
  body.querySelector('#do-close').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/account/close', { method: 'POST', body: { confirm: user.username } });
      if (!response.ok) {
        body.querySelector('#close-result').innerHTML = `<div class="notice warn">${esc((response.data && response.data.message) || '关闭失败')}</div>`;
        return;
      }
      const { refreshSession } = await import('../core.js');
      await refreshSession();
      navigate('/account/close/finish');
    });
  });
  document.title = '关闭账户 · Infinity.Inc';
}

/* --------------------------------------------------------------- 个人空间 */

export async function mySpace(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const result = await api('/api/projects').catch(() => ({ data: { projects: [] } }));
  const projects = result.data.projects || [];
  root.innerHTML = layout('myspace', `
    ${sectionHead('个人空间', '项目、问题与反馈都挂在这里。', '<a class="btn primary sm" href="/account/myspace/project/new">新建项目</a>')}
    ${projects.length ? `<div class="grid cols-2">${projects.map((project) => `<a class="card hover" href="/account/myspace/project/${esc(project.id)}">
      <div class="row"><strong>${esc(project.name)}</strong><span class="spacer"></span>${project.visibility === 'public' ? '<span class="badge ok">公开</span>' : '<span class="badge">私有</span>'}</div>
      <p class="muted small" style="margin:8px 0 0">${esc(project.description || '没有描述')}</p>
      <div class="row small faint" style="margin-top:10px"><span>${project.issues.length} 个问题</span><span>·</span><span>${project.feedback.length} 条反馈</span></div>
    </a>`).join('')}</div>` : '<div class="empty">还没有项目。<a href="/account/myspace/project/new">新建一个</a></div>'}`);
  document.title = '个人空间 · Infinity.Inc';
}

export async function projectList(root, context) {
  return mySpace(root, context);
}

export function projectNew(root, context) {
  const user = requireUser(context);
  if (!user) return;
  root.innerHTML = layout('projects', `
    ${sectionHead('新项目', '项目名之后还能改，标识会跟着走。')}
    <form class="card stack" id="project-form">
      <label class="field"><span class="required">项目名</span><input name="name" required minlength="2" maxlength="60" placeholder="例如 Infinity Router"></label>
      <label class="field"><span>描述</span><textarea name="description" maxlength="280" placeholder="这个项目做什么"></textarea></label>
      <label class="field"><span>可见性</span><select name="visibility"><option value="private">私有</option><option value="public">公开</option></select></label>
      <div class="row"><button class="btn primary" type="submit">创建</button><a class="btn ghost" href="/account/myspace">取消</a></div>
    </form>`);
  document.title = '新项目 · Infinity.Inc';
  const form = root.querySelector('#project-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    await busy(form.querySelector('button[type=submit]'), async () => {
      const response = await api('/api/projects', { method: 'POST', body: { name: data.get('name'), description: data.get('description'), visibility: data.get('visibility') } });
      if (!response.ok) { toast('创建失败', 'bad'); return; }
      toast('项目已创建', 'ok');
      navigate(`/account/myspace/project/${response.data.project.id}`);
    });
  });
}

export async function projectDetail(root, context) {
  const user = requireUser(context);
  if (!user) return;
  const id = context.params.id;
  const result = await api(`/api/projects/${id}`).catch(() => null);
  if (!result || !result.ok) {
    root.innerHTML = layout('projects', '<div class="empty">项目不存在</div>');
    return;
  }
  const project = result.data.project;
  const tab = context.params.tab || 'overview';
  const tabs = [
    ['overview', '概览', `/account/myspace/project/${id}`],
    ['issues', '问题报告', `/account/myspace/project/${id}/issues`],
    ['repo', '项目反馈', `/account/myspace/project/${id}/repo`],
    ['settings', '设置', `/account/myspace/project/${id}/settings`],
  ];
  root.innerHTML = layout('projects', `
    <div class="row"><a class="btn sm ghost" href="/account/myspace">← 个人空间</a><span class="spacer"></span>
      ${project.visibility === 'public' ? '<span class="badge ok">公开</span>' : '<span class="badge">私有</span>'}</div>
    <div>
      <h1 style="font-size:26px;margin-bottom:4px">${esc(project.name)}</h1>
      <p class="muted small">${esc(project.description || '没有描述')} · 创建于 ${esc(fmtDate(project.created_at))}</p>
    </div>
    <div class="row wrap" style="gap:6px">
      ${tabs.map(([key, label, href]) => `<a class="btn sm ${tab === key ? 'primary' : ''}" href="${href}">${label}</a>`).join('')}
    </div>
    <div id="project-panel"></div>`);

  const panel = root.querySelector('#project-panel');
  if (tab === 'overview') {
    panel.innerHTML = `<div class="grid cols-2">
      <div class="card"><h3>问题</h3><div class="small muted">${project.issues.length} 个问题，${project.issues.filter((i) => i.status === 'open').length} 个未关闭。</div><a class="btn sm" style="margin-top:10px" href="/account/myspace/project/${id}/issues">查看</a></div>
      <div class="card"><h3>反馈</h3><div class="small muted">${project.feedback.length} 条反馈。</div><a class="btn sm" style="margin-top:10px" href="/account/myspace/project/${id}/repo">查看</a></div>
    </div>`;
    return;
  }
  if (tab === 'issues') {
    panel.innerHTML = `<div class="stack">
      <form class="card stack" id="issue-form">
        <h3>提交问题</h3>
        <label class="field"><span class="required">标题</span><input name="title" required maxlength="120"></label>
        <label class="field"><span>类型</span><select name="kind"><option value="bug">缺陷</option><option value="idea">建议</option><option value="question">提问</option></select></label>
        <label class="field"><span>详情</span><textarea name="body" maxlength="2000"></textarea></label>
        <div class="row"><button class="btn primary" type="submit">提交</button></div>
      </form>
      ${project.issues.length ? `<div class="card" style="padding:0;overflow:hidden"><table><thead><tr><th>标题</th><th>类型</th><th>状态</th><th>时间</th></tr></thead><tbody>
        ${project.issues.map((issue) => `<tr><td>${esc(issue.title)}</td><td class="muted small">${esc(issue.kind)}</td><td><span class="badge ok">${esc(issue.status)}</span></td><td class="muted small">${esc(fmtDate(issue.created_at))}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">还没有问题</div>'}
    </div>`;
    const form = panel.querySelector('#issue-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      await busy(form.querySelector('button'), async () => {
        const response = await api(`/api/projects/${id}/issues`, { method: 'POST', body: { title: data.get('title'), kind: data.get('kind'), body: data.get('body') } });
        if (!response.ok) { toast('提交失败', 'bad'); return; }
        toast('已提交', 'ok');
        navigate(`/account/myspace/project/${id}/issues`);
      });
    });
    return;
  }
  if (tab === 'repo') {
    panel.innerHTML = `<div class="stack">
      <form class="card stack" id="feedback-form">
        <h3>给项目反馈</h3>
        <label class="field"><span class="required">内容</span><textarea name="body" required maxlength="1000" placeholder="哪里好用，哪里卡住"></textarea></label>
        <label class="field"><span>评分</span><select name="rating"><option value="5">5</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1</option></select></label>
        <div class="row"><button class="btn primary" type="submit">提交反馈</button></div>
      </form>
      ${project.feedback.length ? `<div class="stack">${project.feedback.map((item) => `<div class="card tight"><div class="row"><span class="badge accent">${item.rating} 分</span><span class="spacer"></span><span class="small faint">${esc(fmtDate(item.created_at))}</span></div><p class="small" style="margin:8px 0 0">${esc(item.body)}</p></div>`).join('')}</div>` : '<div class="empty">还没有反馈</div>'}
    </div>`;
    const form = panel.querySelector('#feedback-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      await busy(form.querySelector('button'), async () => {
        const response = await api(`/api/projects/${id}/feedback`, { method: 'POST', body: { body: data.get('body'), rating: Number(data.get('rating')) } });
        if (!response.ok) { toast('提交失败', 'bad'); return; }
        toast('反馈已记录', 'ok');
        navigate(`/account/myspace/project/${id}/repo`);
      });
    });
    return;
  }
  panel.innerHTML = `<form class="card stack" id="psettings">
    <h3>项目设置</h3>
    <label class="field"><span>项目名</span><input name="name" value="${esc(project.name)}"></label>
    <label class="field"><span>描述</span><textarea name="description">${esc(project.description)}</textarea></label>
    <label class="field"><span>可见性</span><select name="visibility">
      <option value="private" ${project.visibility === 'private' ? 'selected' : ''}>私有</option>
      <option value="public" ${project.visibility === 'public' ? 'selected' : ''}>公开</option>
    </select></label>
    <div class="row"><button class="btn primary" type="submit">保存</button><button class="btn danger" type="button" id="delete-project">删除项目</button></div>
  </form>`;
  panel.querySelector('#psettings').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await busy(event.currentTarget.querySelector('button[type=submit]'), async () => {
      const response = await api(`/api/projects/${id}`, { method: 'PATCH', body: { name: data.get('name'), description: data.get('description'), visibility: data.get('visibility') } });
      if (!response.ok) { toast('保存失败', 'bad'); return; }
      toast('已保存', 'ok');
      navigate(`/account/myspace/project/${id}`);
    });
  });
  panel.querySelector('#delete-project').addEventListener('click', () => {
    modal({
      title: '删除项目',
      body: '<p class="small muted">删除后项目、问题与反馈都会消失，无法恢复。</p>',
      actions: [
        { label: '取消', kind: 'ghost' },
        {
          label: '删除',
          kind: 'danger',
          onClick: async () => {
            const response = await api(`/api/projects/${id}`, { method: 'DELETE' });
            if (!response.ok) { toast('删除失败', 'bad'); return; }
            toast('项目已删除', 'ok');
            navigate('/account/myspace');
          },
        },
      ],
    });
  });
  document.title = `${project.name} · Infinity.Inc`;
}

export function mySpaceSettings(root, context) {
  const user = requireUser(context);
  if (!user) return;
  root.innerHTML = layout('spacesettings', `
    ${sectionHead('空间设置', '个人空间只属于你，项目可以单独设为公开。')}
    <div class="card stack">
      <dl class="kv"><dt>空间</dt><dd class="mono">${esc(user.username)}</dd><dt>项目数</dt><dd>${user.project_count}</dd><dt>默认可见性</dt><dd>私有</dd></dl>
      <div class="row"><a class="btn" href="/account/myspace">打开个人空间</a><a class="btn ghost" href="/account/settings">网站设置</a></div>
    </div>`);
  document.title = '空间设置 · Infinity.Inc';
}

/* -------------------------------------------------------------- 两步验证 */

async function paintTotp(root) {
  const host = root.querySelector('#totp-state');
  if (!host) return;
  const state = await api('/api/auth/totp').catch(() => null);
  const enabled = Boolean(state && state.ok && state.data.enabled);

  if (!enabled) {
    host.innerHTML = `<div class="stack" style="gap:10px">
      <div class="small muted">开启后每次登录都需要验证码或恢复码。</div>
      <div><button class="btn primary" id="totp-start">开启</button></div>
      <div id="totp-setup"></div>
    </div>`;
    host.querySelector('#totp-start').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await api('/api/auth/totp/setup', { method: 'POST' });
        if (!response.ok) { toast('生成失败', 'bad'); return; }
        const { secret, otpauth, recovery } = response.data;
        const box = host.querySelector('#totp-setup');
        box.innerHTML = `<div class="stack" style="gap:10px">
          <div class="small">密钥 <span class="mono">${esc(secret)}</span></div>
          <div class="small faint mono" style="word-break:break-all">${esc(otpauth)}</div>
          <div><div class="small">恢复码（只显示一次）</div><div class="code" style="white-space:pre-wrap">${recovery.map((code) => esc(code)).join('\n')}</div></div>
          <label class="field"><span>验证码</span><input id="totp-code" inputmode="numeric" maxlength="6"></label>
          <div class="row"><button class="btn primary" id="totp-enable">确认开启</button></div>
        </div>`;
        box.querySelector('#totp-enable').addEventListener('click', async (event2) => {
          await busy(event2.currentTarget, async () => {
            const result = await api('/api/auth/totp/enable', { method: 'POST', body: { code: box.querySelector('#totp-code').value } });
            if (!result.ok) { toast('验证码不正确', 'bad'); return; }
            toast('已开启两步验证', 'ok');
            paintTotp(root);
          });
        });
      });
    });
    return;
  }

  host.innerHTML = `<div class="stack" style="gap:10px">
    <div class="row"><span class="badge ok">已开启</span><span class="small muted">登录需要验证码或恢复码</span></div>
    <label class="field"><span>验证码</span><input id="totp-code" inputmode="numeric" maxlength="6" placeholder="关闭或重新生成时需要"></label>
    <div class="row"><button class="btn" id="totp-regen">重新生成恢复码</button><button class="btn danger" id="totp-disable">关闭两步验证</button></div>
    <div id="totp-out"></div>
  </div>`;

  host.querySelector('#totp-disable').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const result = await api('/api/auth/totp/disable', { method: 'POST', body: { code: host.querySelector('#totp-code').value } });
      if (!result.ok) { toast('验证码不正确', 'bad'); return; }
      toast('已关闭两步验证', 'ok');
      paintTotp(root);
    });
  });

  host.querySelector('#totp-regen').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const result = await api('/api/auth/recovery/regenerate', { method: 'POST', body: { code: host.querySelector('#totp-code').value } });
      if (!result.ok) { toast('验证码不正确', 'bad'); return; }
      host.querySelector('#totp-out').innerHTML = `<div class="code" style="white-space:pre-wrap">${result.data.recovery.map((code) => esc(code)).join('\n')}</div>`;
    });
  });
}
