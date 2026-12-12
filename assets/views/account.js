// 账户：主页、个人信息、设置、关闭账户、个人空间与项目。

import { api, esc, fmtDate, navigate, toast, busy, modal, requireUser, sectionHead, mountChunks, versionSupports } from '../core.js';
import * as repo from '../repo-cloud.js';

const PRODUCT_PLANS = [
  ['mail', 'Infinity Mail'],
  ['studio', 'Infinity Studio'],
  ['ai', 'InfinityAI'],
  ['infinityos', 'InfinityOS'],
  ['arc', 'Arc Cloud'],
];

const PLAN_LABEL = { free: 'Free', go: 'Go', pro: 'Pro', proplus: 'Pro+', ultra: 'Ultra', max: 'Max' };

function sideNav(active) {
  const item = (href, label, key) => `<a href="${href}" class="${active === key ? 'active' : ''}">${esc(label)}</a>`;
  return `<aside class="side-nav">
    <a href="/account" class="${active === 'home' ? 'active' : ''}">账户主页</a>
    ${item('/account/mydata', '个人信息', 'mydata')}
    ${item('/account/settings', '设置', 'settings')}
    ${item('/account/settings/page', '页面', 'page')}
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

export function accountLayout(active, body) {
  return layout(active, body);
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
  const quotas = user.quotas || {};
  const usedOf = (product, key) => Number((((quotas[product] || {}).usage) || {})[key] || 0);
  const limitOf = (product, key) => {
    const value = (((quotas[product] || {}).limits) || {})[key];
    return value === undefined ? '—' : value < 0 ? '∞' : value;
  };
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
        <div class="small faint" style="margin-top:8px">${key === 'mail'
          ? `翻译 ${mailUsage.translate || 0}/${limitOf('mail', 'translate')} · 建议 ${mailUsage.suggestion || 0}/${limitOf('mail', 'suggestion')}`
          : key === 'ai'
            ? `今日 ${ai.day || 0}/${limitOf('ai', 'day')} · 7 天 ${ai.week || 0}/${limitOf('ai', 'week')}`
            : key === 'infinityos'
              ? '镜像按发布记录提供'
              : key === 'arc'
                ? '按量付费 · 控制台结算'
                : `补全 ${usedOf('studio', 'completion')}/${limitOf('studio', 'completion')} · credits ${usedOf('studio', 'credits')}/${limitOf('studio', 'credits')}`}</div>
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
  const settings = user.settings || {};

  root.innerHTML = layout('settings', `
    ${sectionHead('设置', '')}
    <div class="card stack" id="appearance">
      <h3>外观</h3>
      <div class="row"><span class="small muted" style="width:88px">页面</span><a class="btn sm" href="/account/settings/page">主题、材质与交互</a></div>
      <label class="switch"><input type="checkbox" id="set-motion" ${settings.motion === 'off' ? '' : 'checked'}><span class="track"></span><span>界面动效</span></label>
    </div>

    <div class="card stack" id="conversation">
      <h3>对话</h3>
      <div class="row"><span class="small muted" style="width:88px">思考档位</span>
        <select id="set-thinking" style="max-width:180px">
          ${['off', 'low', 'high', 'xhigh', 'max', 'full'].map((level) => `<option value="${level}" ${(settings.thinking || 'high') === level ? 'selected' : ''}>${level}</option>`).join('')}
        </select>
      </div>
      <label class="switch"><input type="checkbox" id="set-showthinking" ${settings.show_thinking === 'off' ? '' : 'checked'}><span class="track"></span><span>展示思考过程</span></label>
      <label class="switch"><input type="checkbox" id="set-notify" ${settings.notifications ? 'checked' : ''}><span class="track"></span><span>更新与安全提醒</span></label>
    </div>

    <div class="card stack" id="security-card">
      <h3>两步验证</h3>
      <div id="totp-state"></div>
    </div>

    ${user.role === 'developer' ? `<form class="card stack" id="dev-form">
      <h3>开发者</h3>
      <div class="grid cols-3">
        ${[['infinity', 'Infinity'], ['mail', 'Infinity Mail'], ['studio', 'Infinity Studio'], ['infinityos', 'InfinityOS'], ['ai', 'InfinityAI'], ['arc', 'Arc Cloud']].map(([key, label]) => `<label class="field"><span>${esc(label)}</span>
          <select data-plan="${key}">
            ${['free', 'go', 'pro', 'proplus', 'ultra', 'max'].map((plan) => `<option value="${plan}" ${user.plans[key] === plan ? 'selected' : ''}>${esc(PLAN_LABEL[plan])}</option>`).join('')}
          </select></label>`).join('')}
      </div>
      <label class="switch"><input type="checkbox" name="unlimited" ${user.unlimited ? 'checked' : ''}><span class="track"></span><span>不限量</span></label>
      <div class="grid cols-3">
        <label class="field"><span>额度产品</span><select id="quota-product"><option value="studio">Studio</option><option value="mail">Mail</option><option value="ai">AI</option></select></label>
        <label class="field"><span>额度项</span><select id="quota-key">
          <option value="completion" data-product="studio">代码补全</option>
          <option value="credits" data-product="studio">对话 credits</option>
          <option value="suggestion" data-product="studio">建议</option>
          <option value="video" data-product="studio">视频粗剪</option>
          <option value="image" data-product="studio">图片粗修</option>
          <option value="search" data-product="studio">资料查阅</option>
          <option value="storage" data-product="mail">邮箱存储</option>
          <option value="translate" data-product="mail">邮件翻译</option>
          <option value="safelink" data-product="mail">安全链接</option>
          <option value="suggestion" data-product="mail">邮件建议</option>
          <option value="attachmentCount" data-product="mail">附件数量</option>
          <option value="attachmentMb" data-product="mail">附件总量</option>
          <option value="day" data-product="ai">24 小时额度</option>
          <option value="week" data-product="ai">7 天额度</option>
          <option value="month" data-product="ai">30 天额度</option>
        </select></label>
        <label class="field"><span>额度值</span><input id="quota-value" type="number" value="-1"></label>
      </div>
      <div class="small faint">额度值 -1 表示不限量；修改后下一轮请求按新额度检查。</div>
      <div class="row"><button class="btn primary" type="submit">应用</button><button class="btn" type="button" id="apply-quota">设置额度</button><button class="btn" type="button" id="reset-usage">重置全部用量</button></div>
    </form>` : ''}

    <div class="card">
      <h3>会话</h3>
      <a class="btn sm" href="/signout">退出登录</a>
    </div>`);
  document.title = '设置 · Infinity.Inc';

  const save = async (patch, apply) => {
    const response = await api('/api/account', { method: 'PATCH', body: { settings: patch } }).catch(() => null);
    if (!response || !response.ok) { toast('保存失败', 'bad'); return; }
    if (apply) apply();
    const { refreshSession } = await import('../core.js');
    await refreshSession();
    toast('已保存', 'ok');
  };

  root.querySelector('#set-motion').addEventListener('change', (event) => {
    const value = event.currentTarget.checked ? 'on' : 'off';
    document.documentElement.dataset.motion = value;
    save({ motion: value });
  });
  root.querySelector('#set-thinking').addEventListener('change', (event) => {
    save({ thinking: event.currentTarget.value });
  });
  root.querySelector('#set-showthinking').addEventListener('change', (event) => {
    save({ show_thinking: event.currentTarget.checked ? 'on' : 'off' });
  });
  root.querySelector('#set-notify').addEventListener('change', (event) => {
    save({ notifications: event.currentTarget.checked });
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
        toast('已应用', 'ok');
      });
    });

    const quotaButton = root.querySelector('#apply-quota');
    const quotaProduct = root.querySelector('#quota-product');
    const quotaKey = root.querySelector('#quota-key');
    const syncQuotaKeys = () => {
      let first = null;
      quotaKey.querySelectorAll('option').forEach((option) => {
        const match = option.dataset.product === quotaProduct.value;
        option.hidden = !match;
        option.disabled = !match;
        if (match && !first) first = option;
      });
      if (first) quotaKey.value = first.value;
    };
    quotaProduct.addEventListener('change', syncQuotaKeys);
    syncQuotaKeys();
    if (quotaButton) {
      quotaButton.addEventListener('click', async () => {
        await busy(quotaButton, async () => {
          const response = await api('/api/dev/quota', {
            method: 'POST',
            body: {
              quotaProduct: root.querySelector('#quota-product').value,
              key: root.querySelector('#quota-key').value.trim(),
              value: Number(root.querySelector('#quota-value').value),
            },
          });
          if (!response.ok) { toast(response.data && response.data.message ? response.data.message : '设置失败', 'bad'); return; }
          const { refreshSession } = await import('../core.js');
          await refreshSession();
          toast('额度已更新', 'ok');
        });
      });
    }

    const reset = root.querySelector('#reset-usage');
    if (reset) {
      reset.addEventListener('click', async (event) => {
        await busy(event.currentTarget, async () => {
          const response = await api('/api/dev/usage', { method: 'POST' });
          if (!response.ok) { toast('重置失败', 'bad'); return; }
          const { refreshSession } = await import('../core.js');
          await refreshSession();
          toast('用量已重置', 'ok');
        });
      });
    }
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

export function mySpace(root, context) {
  const user = requireUser(context);
  if (!user) return;
  root.innerHTML = layout('myspace', `
    ${sectionHead('个人空间', '项目、问题与反馈都挂在这里。', '<a class="btn primary sm" href="/account/myspace/project/new">新建项目</a>')}
    <div class="chunk-grid" id="space-chunks"></div>`);
  document.title = '个人空间 · Infinity.Inc';
  mountChunks(root.querySelector('#space-chunks'), [{
    lines: 5,
    error: '项目加载失败',
    load: async () => {
      const result = await api('/api/projects');
      if (!result.ok) throw new Error('projects');
      const projects = result.data.projects || [];
      if (!projects.length) return '<div class="empty">还没有项目。<a href="/account/myspace/project/new">新建一个</a></div>';
      return projects.map((project) => `<a class="card hover" href="/account/myspace/project/${esc(project.id)}">
        <div class="row"><strong>${esc(project.name)}</strong><span class="spacer"></span>${project.visibility === 'public' ? '<span class="badge ok">公开</span>' : '<span class="badge">私有</span>'}</div>
        <p class="muted small" style="margin:8px 0 0">${esc(project.description || '没有描述')}</p>
        <div class="row small faint" style="margin-top:10px"><span>${project.issues.length} 个问题</span><span>·</span><span>${project.feedback.length} 条反馈</span></div>
      </a>`).join('');
    },
  }]);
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
    ['code', '代码', `/account/myspace/project/${id}/code`],
    ['issues', '问题报告', `/account/myspace/project/${id}/issues`],
    ['repo', '项目反馈', `/account/myspace/project/${id}/repo`],
    ['settings', '设置', `/account/myspace/project/${id}/settings`],
  ].filter(([key]) => key !== 'code' || versionSupports('repoCode'));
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
    panel.innerHTML = `<div class="grid cols-3">
      ${versionSupports('repoCode') ? `<div class="card"><h3>代码</h3><div class="small muted">文件保存在 GitHub Releases。</div><a class="btn sm" style="margin-top:10px" href="/account/myspace/project/${id}/code">打开仓库</a></div>` : ''}
      <div class="card"><h3>问题</h3><div class="small muted">${project.issues.length} 个问题，${project.issues.filter((i) => i.status === 'open').length} 个未关闭。</div><a class="btn sm" style="margin-top:10px" href="/account/myspace/project/${id}/issues">查看</a></div>
      <div class="card"><h3>反馈</h3><div class="small muted">${project.feedback.length} 条反馈。</div><a class="btn sm" style="margin-top:10px" href="/account/myspace/project/${id}/repo">查看</a></div>
    </div>`;
    return;
  }
  if (tab === 'code') {
    panel.innerHTML = `<div class="stack">
      <form class="card stack" id="repo-upload">
        <div class="row"><h3 style="margin:0">上传文件</h3><span class="spacer"></span><span class="badge accent">GitHub Releases</span></div>
        <div class="grid cols-2">
          <label class="field"><span class="required">路径</span><input name="path" required maxlength="200" placeholder="src/main.js"></label>
          <label class="field"><span class="required">文件</span><input name="file" type="file" required></label>
        </div>
        <label class="field"><span>提交说明</span><input name="message" maxlength="200" placeholder="更新说明"></label>
        <div class="row"><button class="btn primary" type="submit">上传</button><span class="small faint" id="repo-state"></span></div>
      </form>
      <div class="card" style="padding:0;overflow:hidden">
        <div class="row" style="padding:10px 12px;border-bottom:1px solid var(--line)">
          <h3 style="margin:0">文件</h3><span class="spacer"></span>
          <button class="btn sm" type="button" id="repo-refresh">刷新</button>
        </div>
        <div id="repo-list"><div class="empty" style="border:none">读取仓库…</div></div>
      </div>
    </div>`;
    const listHost = panel.querySelector('#repo-list');
    const stateHost = panel.querySelector('#repo-state');
    const paint = (files) => {
      if (!files.length) {
        listHost.innerHTML = '<div class="empty" style="border:none">仓库里还没有文件</div>';
        return;
      }
      listHost.innerHTML = `<table><thead><tr><th>路径</th><th class="num">大小</th><th>更新</th><th>说明</th><th></th></tr></thead><tbody>
        ${files.map((file) => `<tr>
          <td class="mono small">${esc(file.path)}</td>
          <td class="num muted small">${file.size < 1024 ? `${file.size} B` : `${Math.max(1, Math.round(file.size / 1024))} KB`}</td>
          <td class="muted small">${esc(fmtDate(file.updated_at))}</td>
          <td class="muted small">${esc(file.message || '—')}</td>
          <td class="num"><button class="btn sm" data-download="${esc(file.path)}">下载</button> <button class="btn sm danger" data-remove="${esc(file.path)}">删除</button></td>
        </tr>`).join('')}
      </tbody></table>`;
      listHost.querySelectorAll('[data-download]').forEach((button) => {
        button.addEventListener('click', async () => {
          await busy(button, async () => {
            try { await repo.downloadFile(id, button.dataset.download); } catch (error) { toast(error.message || '下载失败', 'bad'); }
          });
        });
      });
      listHost.querySelectorAll('[data-remove]').forEach((button) => {
        button.addEventListener('click', () => {
          modal({
            title: '删除文件',
            body: `<p class="small muted" style="margin:0">将从 GitHub Releases 删除 ${esc(button.dataset.remove)}。</p>`,
            actions: [
              { label: '取消', kind: 'ghost' },
              {
                label: '删除',
                kind: 'danger',
                onClick: async () => {
                  try { await repo.deleteFile(id, button.dataset.remove); toast('已删除', 'ok'); load(); } catch (error) { toast(error.message || '删除失败', 'bad'); }
                },
              },
            ],
          });
        });
      });
    };
    const load = async () => {
      listHost.innerHTML = '<div class="empty" style="border:none">读取仓库…</div>';
      try {
        paint(await repo.listFiles(id));
      } catch (error) {
        listHost.innerHTML = `<div class="notice bad">${esc(error.message || '仓库不可用')}</div>`;
      }
    };
    panel.querySelector('#repo-upload').addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const file = form.querySelector('input[name=file]').files[0];
      const filePath = String(data.get('path') || '').trim() || (file ? file.name : '');
      if (!file || !filePath) { toast('选择文件并填写路径', 'bad'); return; }
      await busy(form.querySelector('button[type=submit]'), async () => {
        stateHost.textContent = '上传中…';
        try {
          await repo.uploadFile(id, file, filePath, data.get('message') || `上传 ${filePath}`);
          stateHost.textContent = '已上传';
          form.reset();
          await load();
          toast('已上传到 GitHub Releases', 'ok');
        } catch (error) {
          stateHost.textContent = '';
          toast(error.message || '上传失败', 'bad');
        }
      });
    });
    panel.querySelector('#repo-refresh').addEventListener('click', load);
    load();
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
