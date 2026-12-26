// 账户：主页、个人信息、设置、关闭账户、个人空间与项目。

import { api, esc, fmtDate, navigate, toast, busy, modal, requireUser, sectionHead, mountChunks, state, refreshSession } from '../core.js';
import * as repo from '../repo-cloud.js';
import { renderMarkdown } from '../markdown.js';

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
    ${item('/account/suspend', '停用账户', 'suspend')}
    ${item('/account/close', '删除账户（注销）', 'close')}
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
  rememberAccount(user.username);
  setTimeout(() => paintAccountSwitch(root, user.username), 0);
  const usage = user.usage || {};
  const ai = usage.ai || {};
  const mailUsage = usage.mail || {};
  const quotas = user.quotas || {};
  const reopen = root.querySelector('#closure-reopen');
  if (reopen) {
    reopen.addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await api('/api/account/reopen', { method: 'POST' });
        if (!response.ok) { toast((response.data && response.data.message) || '恢复失败', 'bad'); return; }
        await refreshSession();
        toast('账户已恢复', 'ok');
        navigate('/account');
      });
    });
  }

  const usedOf = (product, key) => Number((((quotas[product] || {}).usage) || {})[key] || 0);
  const limitOf = (product, key) => {
    const value = (((quotas[product] || {}).limits) || {})[key];
    return value === undefined ? '—' : value < 0 ? '∞' : value;
  };
  const closure = state.session && state.session.closure;
  root.innerHTML = layout('home', `
    ${closure ? `<div class="card" id="closure-banner" style="border-color:var(--warn, #b45309)">
      <h3>账户已关闭</h3>
      <div class="small muted">关闭时间 ${esc(fmtDate(closure.closed_at))}，${esc(String(Math.max(0, Math.ceil((closure.reopen_deadline - Date.now()) / 86400000))))} 天后（${esc(fmtDate(closure.reopen_deadline))}）将永久清理。</div>
      <div class="small faint">在冷却期内完成本人验证并登录后，可以随时取消关闭。</div>
      <div class="row"><button class="btn primary" id="closure-reopen">取消关闭并恢复账户</button></div>
    </div>` : ''}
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


    <div class="card stack" id="account-switch-card">
      <div class="row"><strong>账号切换</strong><span class="spacer"></span><a class="btn sm" href="/signin?redirect=%2Faccount">添加账户</a></div>
      <div id="account-switch-list" class="stack" style="gap:6px"></div>
    </div>
    ${user.role === 'developer' ? `<div class="card dev-panel stack">
      <div class="row"><strong>开发者</strong><span class="badge accent">DEV</span><span class="spacer"></span><span class="small faint">不受规格与额度限制</span></div>
      <div class="row wrap">
        <a class="btn sm primary" href="/ai/platform/console">控制台</a>
        <a class="btn sm" href="/ai/platform/console/redeem">兑换码</a>
        <a class="btn sm" href="/ai/platform/console/oauth">OAuth 应用</a>
        <a class="btn sm" href="/ai/models">全部模型</a>
        <a class="btn sm" href="/account/settings">账号与安全</a>
        <a class="btn sm" href="/account/settings/page">页面设置</a>
      </div>
      <div class="small faint">15 个模型全部可用，额度与订阅可自行调整，思考过程按模型档位全量返回。</div>
    </div>` : ''}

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
      <label class="field"><span>简介</span><textarea name="bio" maxlength="280">${esc(user.bio || '')}</textarea></label>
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

function mountSubUsers(root) {
  const listHost = root.querySelector('#su-list');
  if (!listHost) return;
  const hint = root.querySelector('#su-hint');
  const form = root.querySelector('#su-form');

  const paint = async () => {
    const response = await api('/api/account/subusers').catch(() => null);
    const data = (response && response.ok && response.data) || { children: [], canCreate: false };
    if (hint) hint.textContent = data.canCreate ? '' : '当前层级不能再建子账号';
    if (form) form.hidden = !data.canCreate;
    listHost.innerHTML = data.children.length
      ? data.children.map((child) => `<div class="row" style="gap:8px">
          <span class="mono">${esc(child.username)}</span>
          <span class="small faint">第 ${Number(child.depth) + 1} 层</span>
          <span class="badge">${child.ownPlans ? '自有订阅' : '共享额度'}</span>
          <span class="spacer"></span>
          <span class="small faint">${esc(new Date(child.created_at || Date.now()).toLocaleDateString('zh-CN'))}</span>
          <button class="btn sm danger" data-remove="${esc(child.username)}">移除</button>
        </div>`).join('')
      : '<div class="small faint">还没有子用户</div>';
    listHost.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', async () => {
      const result = await api('/api/account/subusers', { method: 'DELETE', body: { username: button.dataset.remove } });
      if (!result.ok) { toast('移除失败', 'bad'); return; }
      toast('已移除', 'ok');
      paint();
    }));
  };

  const create = root.querySelector('#su-create');
  if (create) {
    create.addEventListener('click', async () => {
      const username = (root.querySelector('#su-name') || {}).value || '';
      const password = (root.querySelector('#su-pass') || {}).value || '';
      const result = await api('/api/account/subusers', { method: 'POST', body: { username, password } });
      if (!result.ok) {
        toast((result.data && result.data.message) || '创建失败', 'bad');
        return;
      }
      toast('已创建子用户', 'ok');
      root.querySelector('#su-name').value = '';
      root.querySelector('#su-pass').value = '';
      paint();
    });
  }

  paint();
}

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

    <div class="card stack" id="subusers-card">
      <div class="row"><h3 style="margin:0">子用户</h3><span class="spacer"></span><span class="small faint" id="su-hint"></span></div>
      <div class="small muted">子用户共享你的额度；子用户自己订阅后改用自己那份。最多嵌套三层。</div>
      <div id="su-list" class="stack" style="gap:6px"></div>
      <div class="row wrap" id="su-form">
        <input id="su-name" placeholder="用户名（3-24 位）" style="max-width:200px">
        <input id="su-pass" type="password" placeholder="初始密码（≥8 位）" style="max-width:200px">
        <button class="btn sm primary" id="su-create">创建子用户</button>
      </div>
    </div>

    <div class="card stack" id="security-card">
      <h3>账号与安全</h3>
      <div class="small muted">可以同时绑定多个，也可以随时解绑。</div>
      <div id="email-state"></div>
      <div id="password-state"></div>
      <div id="identity-state"></div>
    </div>

    <div class="card stack" id="totp-card">
      <h3>两步验证</h3>
      <div id="totp-state"></div>
    </div>

    <div class="card stack" id="cloud-card">
      <h3>云端同步</h3>
      <div class="small muted">把账号、邮箱、设置与身份写入 GitHub Releases，换设备后用同一令牌即可恢复。</div>
      <div id="cloud-state"></div>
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

  setTimeout(() => mountSubUsers(root), 0);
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

  paintSecurity(root, user);
  paintTotp(root);
  paintCloud(root);
}

/* -------------------------------------------------------------- 云端同步 */

async function paintCloud(root) {
  const host = root.querySelector('#cloud-state');
  if (!host) return;
  const status = (await api('/api/cloud').catch(() => null)) || { data: { configured: false } };
  const data = status.data || {};
  host.innerHTML = `<div class="stack" style="gap:8px">
    <div class="row" style="justify-content:space-between">
      <span class="small muted">存储仓库</span>
      <span class="mono small">${esc(data.repo || 'zssx-2026/infinity-chat-data')}</span>
    </div>
    <label class="field"><span>访问令牌</span><input type="password" id="cloud-token" autocomplete="off" placeholder="${data.configured ? '已保存，重新输入可替换' : '粘贴具有 repo 权限的令牌'}"></label>
    <label class="field"><span>仓库</span><input id="cloud-repo" value="${esc(data.repo || 'zssx-2026/infinity-chat-data')}"></label>
    <div class="row" style="gap:8px">
      <button class="btn primary sm" id="cloud-save">保存并同步</button>
      <button class="btn sm" id="cloud-pull">从云端拉取</button>
      <button class="btn sm" id="cloud-push">推送到云端</button>
    </div>
    <div class="small faint" id="cloud-hint">${data.configured ? `已配置${data.last ? `，上次同步 ${new Date(data.last).toLocaleString()}` : ''}` : '未配置：当前数据只保存在这台设备'}</div>
  </div>`;

  const hint = host.querySelector('#cloud-hint');
  host.querySelector('#cloud-save').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const token = host.querySelector('#cloud-token').value.trim();
      const repo = host.querySelector('#cloud-repo').value.trim();
      if (!token) { toast('请先粘贴访问令牌', 'bad'); return; }
      const saved = await api('/api/cloud', { method: 'POST', body: { token, repo } });
      if (!saved.ok) { toast('保存失败', 'bad'); return; }
      const sync = await api('/api/cloud/sync', { method: 'POST', body: { direction: 'push' } });
      if (!sync.ok || !(sync.data.result && sync.data.result.ok)) { toast('已保存，但推送失败', 'bad'); }
      else toast('已同步到云端', 'ok');
      if (hint) hint.textContent = sync.data && sync.data.result && sync.data.result.ok ? '刚刚同步完成' : '配置已保存，尚未成功同步';
    });
  });

  host.querySelector('#cloud-pull').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const result = await api('/api/cloud/sync', { method: 'POST', body: { direction: 'pull' } });
      if (!result.ok || !(result.data.result && result.data.result.ok)) { toast('拉取失败', 'bad'); return; }
      toast('已从云端恢复', 'ok');
      location.reload();
    });
  });

  host.querySelector('#cloud-push').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const result = await api('/api/cloud/sync', { method: 'POST', body: { direction: 'push' } });
      if (!result.ok || !(result.data.result && result.data.result.ok)) { toast('推送失败', 'bad'); return; }
      toast('已推送到云端', 'ok');
    });
  });
}

/* -------------------------------------------------------------- 账号与安全 */

const IDENTITY_LABEL = {
  password: '密码',
  email: '邮箱',
  github: 'GitHub',
  discord: 'Discord',
  microsoft: 'Microsoft',
  infinity: 'Infinity',
};

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function paintSecurity(root, user) {
  const emailHost = root.querySelector('#email-state');
  const pwdHost = root.querySelector('#password-state');
  const idHost = root.querySelector('#identity-state');
  if (!emailHost || !pwdHost || !idHost) return;

  emailHost.innerHTML = `<div class="row" style="justify-content:space-between;align-items:flex-start">
    <div>
      <div class="small muted">验证邮箱</div>
      <div>${esc(user.email || '未绑定')} ${user.email_verified ? '<span class="badge ok">已验证</span>' : '<span class="badge warn">未验证</span>'}</div>
    </div>
    <div class="row" style="gap:6px">
      <input id="email-target" placeholder="换一个邮箱" style="max-width:190px">
      <button class="btn sm" id="email-send">发送验证码</button>
    </div>
  </div>
  <div id="email-verify-box" class="row" style="gap:8px" hidden>
    <input id="email-code" inputmode="numeric" maxlength="6" placeholder="6 位验证码" style="max-width:150px">
    <button class="btn primary sm" id="email-verify">确认验证</button>
  </div>
  <div class="small faint" id="email-hint"></div>`;

  emailHost.querySelector('#email-send').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const value = emailHost.querySelector('#email-target').value.trim();
      const response = await api('/api/auth/email/code', { method: 'POST', body: value ? { email: value } : {} });
      if (!response.ok) { toast(response.data.message || '验证码发送失败', 'bad'); return; }
      emailHost.querySelector('#email-verify-box').hidden = false;
      emailHost.querySelector('#email-hint').textContent =
        response.data.delivery === 'local' ? '验证码已投递到站内信箱，可在 Infinity Mail 查看。'
          : response.data.delivery === 'smtp' ? '验证码已通过邮件发出。'
            : '没有可用的发送通道，验证码已记入服务端待投递队列。';
      toast('验证码已发送', 'ok');
    });
  });

  emailHost.querySelector('#email-verify').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const value = emailHost.querySelector('#email-target').value.trim();
      const code = emailHost.querySelector('#email-code').value.trim();
      const response = await api('/api/auth/email/verify', { method: 'POST', body: { email: value || user.email, code } });
      if (!response.ok) { toast(response.data.message || '验证失败', 'bad'); return; }
      const { refreshSession } = await import('../core.js');
      await refreshSession();
      toast('邮箱已验证', 'ok');
      paintSecurity(root, response.data.user);
    });
  });

  pwdHost.innerHTML = `<div class="stack" style="gap:8px">
    <div class="small muted">修改密码</div>
    <div class="grid cols-3">
      <label class="field"><span>当前密码</span><input type="password" id="pwd-current" autocomplete="current-password"></label>
      <label class="field"><span>新密码</span><input type="password" id="pwd-next" autocomplete="new-password"></label>
      <label class="field"><span>确认新密码</span><input type="password" id="pwd-confirm" autocomplete="new-password"></label>
    </div>
    <div class="row" style="justify-content:space-between">
      <button class="btn primary sm" id="pwd-save">保存新密码</button>
      <button class="btn ghost sm" id="pwd-reset">忘记当前密码，用邮箱验证码重置</button>
    </div>
  </div>`;

  pwdHost.querySelector('#pwd-save').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const current = pwdHost.querySelector('#pwd-current').value;
      const next = pwdHost.querySelector('#pwd-next').value;
      const confirm = pwdHost.querySelector('#pwd-confirm').value;
      if (next !== confirm) { toast('两次输入的新密码不一致', 'bad'); return; }
      const response = await api('/api/auth/password/change', { method: 'POST', body: { current, next } });
      if (!response.ok) { toast(response.data.message || '修改失败', 'bad'); return; }
      pwdHost.querySelectorAll('input').forEach((input) => { input.value = ''; });
      toast('密码已更新', 'ok');
    });
  });

  pwdHost.querySelector('#pwd-reset').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/auth/password/code', { method: 'POST', body: { email: user.email } });
      if (!response.ok) { toast('验证码发送失败', 'bad'); return; }
      const box = document.createElement('div');
      box.className = 'row';
      box.style.gap = '8px';
      box.innerHTML = `<input id="reset-code" placeholder="邮箱验证码" style="max-width:150px">
        <input id="reset-next" type="password" placeholder="新密码" style="max-width:190px">
        <button class="btn primary sm" id="reset-confirm">重置密码</button>`;
      pwdHost.appendChild(box);
      box.querySelector('#reset-confirm').addEventListener('click', async (event2) => {
        await busy(event2.currentTarget, async () => {
          const result = await api('/api/auth/password/reset', {
            method: 'POST',
            body: { email: user.email, code: box.querySelector('#reset-code').value.trim(), next: box.querySelector('#reset-next').value },
          });
          if (!result.ok) { toast(result.data.message || '重置失败', 'bad'); return; }
          toast('密码已重置', 'ok');
          box.remove();
        });
      });
    });
  });

  const loaded = (await api('/api/account/identities').catch(() => null)) || { data: { identities: user.identities || [] } };
  const identities = loaded.data.identities || user.identities || [];
  idHost.innerHTML = `<div class="stack" style="gap:8px">
    <div class="small muted">登录方式</div>
    ${identities.map((item) => `<div class="row" style="justify-content:space-between;border-top:1px solid var(--line);padding-top:8px">
      <div><span class="badge">${esc(IDENTITY_LABEL[item.type] || item.type)}</span> <span class="mono small">${esc(item.value)}</span>
        ${item.verified ? '<span class="badge ok">已验证</span>' : '<span class="badge warn">未验证</span>'}
        ${item.primary ? '<span class="badge">主身份</span>' : ''}</div>
      ${item.primary ? '' : `<button class="btn sm danger" data-unbind="${esc(item.id)}">解绑</button>`}
    </div>`).join('')}
    <div class="row wrap" style="gap:6px">
      <button class="btn sm" data-bind="password">添加密码</button>
      <button class="btn sm" data-bind="github">绑定 GitHub</button>
      <button class="btn sm" data-bind="discord">绑定 Discord</button>
      <button class="btn sm" data-bind="microsoft">绑定 Microsoft</button>
      <button class="btn sm" data-bind="infinity">绑定 Infinity</button>
    </div>
  </div>`;

  idHost.querySelectorAll('[data-unbind]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        const response = await api('/api/account/identities/unbind', { method: 'POST', body: { id: button.dataset.unbind } });
        if (!response.ok) { toast(response.data.message || '解绑失败', 'bad'); return; }
        toast('已解绑', 'ok');
        paintSecurity(root, user);
      });
    });
  });

  idHost.querySelectorAll('[data-bind]').forEach((button) => {
    button.addEventListener('click', async (event) => {
      const type = button.dataset.bind;
      if (type === 'password') {
        pwdHost.scrollIntoView({ behavior: 'smooth', block: 'center' });
        pwdHost.querySelector('#pwd-current').focus();
        return;
      }
      await busy(event.currentTarget, async () => {
        const response = await api('/api/account/identities/bind', { method: 'POST', body: { type } });
        if (!response.ok) { toast(response.data.message || '该登录方式尚未配置凭据', 'bad'); return; }
        if (response.data.redirect) window.location.href = response.data.redirect;
      });
    });
  });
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
    <div class="notice bad">关闭后有 30 天冷却，到期账号彻底删除，该用户名可以重新注册。</div>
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
      <label class="field"><span class="required">项目名</span><input name="name" required minlength="2" maxlength="60"></label>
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
    root.innerHTML = '<div class="mid stack"><div class="empty">项目不存在。<a href="/account/myspace">返回个人空间</a></div></div>';
    return;
  }
  const project = result.data.project;
  const rawTab = context.params.tab || 'code';
  const tab = rawTab === 'overview' ? 'code' : rawTab;
  const base = `/project/${id}`;
  const owner = project.owner || user.username;
  const tabs = [
    ['code', '代码', `${base}/code`],
    ['commits', '提交', `${base}/commits`],
    ['issues', 'Issues', `${base}/issues`],
    ['repo', '反馈', `${base}/repo`],
    ['settings', '设置', `${base}/settings`],
  ];
  root.innerHTML = `<div class="repo-page">
    <div class="repo-head">
      <div class="repo-title">
        <span class="repo-mark">◈</span>
        <a class="repo-owner" href="/account/myspace">${esc(owner)}</a>
        <span class="repo-slash">/</span>
        <a class="repo-name" href="${base}">${esc(project.name)}</a>
        <span class="repo-vis">${project.visibility === 'public' ? 'Public' : 'Private'}</span>
      </div>
      <div class="repo-actions">
        <a class="btn sm" href="${base}/settings">项目设置</a>
      </div>
    </div>
    <nav class="repo-tabs">
      ${tabs.map(([key, label, href]) => `<a class="repo-tab ${tab === key || (key === 'commits' && tab === 'commit') ? 'active' : ''}" href="${href}">${esc(label)}</a>`).join('')}
    </nav>
    <div class="repo-body">
      <div class="repo-main" id="project-panel"></div>
      <aside class="repo-side" id="project-side"></aside>
    </div>
  </div>`;
  document.title = `${project.name} · ${owner}`;
  const panel = root.querySelector('#project-panel');
  const side = root.querySelector('#project-side');

  const formatSize = (size) => (Number(size) < 1024 ? `${Number(size) || 0} B` : `${Math.max(1, Math.round(Number(size) / 1024))} KB`);
  const aboutBlock = `<div class="repo-side-block">
    <h3>About</h3>
    <p class="small muted">${esc(project.description || '还没有描述')}</p>
    <div class="repo-facts">
      <span>${project.visibility === 'public' ? '公开仓库' : '私有仓库'}</span>
      <span id="repo-file-count">— 个文件</span>
      <span>${project.issues.length} 个 Issues</span>
      <span>${project.feedback.length} 条反馈</span>
    </div>
  </div>`;
  const paintSide = (files, commits) => {
    const latest = commits && commits[0];
    side.innerHTML = `${aboutBlock}
      <div class="repo-side-block">
        <div class="row"><h3 style="margin:0">Releases</h3><span class="spacer"></span><span class="badge">${commits ? commits.length : 0}</span></div>
        ${latest
          ? `<a class="repo-release" href="${base}/commit/${latest.id}"><strong>${esc(latest.message)}</strong><span class="small faint">${esc(fmtDate(latest.created_at))}</span></a>`
          : '<p class="small faint">还没有发布。</p>'}
      </div>`;
    const counter = side.querySelector('#repo-file-count');
    if (counter) counter.textContent = `${files.length} 个文件`;
  };
  paintSide([], []);

  if (tab === 'code') {
    let currentPath = '';
    let filesCache = [];
    let commitsCache = [];
    panel.innerHTML = `
      <div class="repo-toolbar">
        <span class="repo-branch">main</span>
        <span class="repo-crumb" id="repo-crumb"></span>
        <span class="spacer"></span>
        <button class="btn sm primary" type="button" id="repo-add">添加文件</button>
        <a class="btn sm" id="repo-zip" href="#" download>下载 ZIP</a>
        <button class="btn sm" type="button" id="repo-refresh">刷新</button>
      </div>
      <form class="repo-upload" id="repo-upload" hidden>
        <div class="row"><strong>提交更改</strong><span class="spacer"></span><button class="btn sm ghost" type="button" id="repo-cancel">取消</button></div>
        <label class="field"><span class="required">文件</span><input name="files" type="file" multiple required></label>
        <label class="field"><span>目录</span><input name="dir" placeholder="留空为根目录"></label>
        <label class="field"><span>提交说明</span><input name="message" maxlength="200" placeholder="提交说明"></label>
        <div class="row"><button class="btn primary" type="submit">提交</button><span class="small faint" id="repo-state"></span></div>
      </form>
      <div class="repo-latest" id="repo-latest"></div>
      <div class="repo-filelist" id="repo-list"><div class="repo-loading">读取仓库…</div></div>
      <div class="repo-readme" id="repo-readme"></div>`;
    const listHost = panel.querySelector('#repo-list');
    const crumbHost = panel.querySelector('#repo-crumb');
    const latestHost = panel.querySelector('#repo-latest');
    const readmeHost = panel.querySelector('#repo-readme');
    const uploadForm = panel.querySelector('#repo-upload');
    const stateHost = panel.querySelector('#repo-state');

    const paintCrumb = () => {
      const parts = currentPath ? currentPath.split('/') : [];
      crumbHost.innerHTML = `<button type="button" data-path="">${esc(project.name)}</button>${parts.map((part, index) => `<span>/</span><button type="button" data-path="${esc(parts.slice(0, index + 1).join('/'))}">${esc(part)}</button>`).join('')}`;
      crumbHost.querySelectorAll('[data-path]').forEach((button) => {
        button.addEventListener('click', () => {
          currentPath = button.dataset.path;
          paintCrumb();
          paintList();
        });
      });
    };

    const paintLatest = () => {
      const latest = commitsCache[0];
      latestHost.innerHTML = latest
        ? `<span class="repo-avatar">${esc((latest.author || 'z').slice(0, 1).toUpperCase())}</span>
           <a class="repo-latest-msg" href="${base}/commit/${latest.id}">${esc(latest.message)}</a>
           <span class="spacer"></span>
           <span class="small faint">${esc(latest.author || '')}</span>
           <span class="small faint">${esc(fmtDate(latest.created_at))}</span>
           <a class="mono small" href="${base}/commit/${latest.id}">${esc(String(latest.hash).slice(-7))}</a>`
        : '<span class="small faint">还没有提交</span>';
    };

    const paintReadme = async () => {
      if (currentPath) { readmeHost.innerHTML = ''; return; }
      const readme = filesCache.find((file) => file.path.toLowerCase() === 'readme.md');
      if (!readme) { readmeHost.innerHTML = ''; return; }
      readmeHost.innerHTML = `<div class="repo-readme-head">README.md</div><div class="repo-readme-body">加载中…</div>`;
      try {
        const file = await repo.readFile(id, readme.path);
        readmeHost.querySelector('.repo-readme-body').innerHTML = renderMarkdown(file.text);
      } catch {
        readmeHost.innerHTML = '';
      }
    };

    const paintList = () => {
      const prefix = currentPath ? `${currentPath}/` : '';
      const entries = new Map();
      for (const file of filesCache) {
        if (!file.path.startsWith(prefix)) continue;
        const rest = file.path.slice(prefix.length);
        if (!rest) continue;
        const segments = rest.split('/');
        const head = segments[0];
        if (!head) continue;
        if (segments.length > 1) entries.set(`dir:${head}`, { type: 'dir', name: head });
        else entries.set(`file:${head}`, { type: 'file', name: head, file });
      }
      const items = Array.from(entries.values()).sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
      if (!items.length) {
        listHost.innerHTML = `<div class="repo-empty">这个目录还没有文件。<button class="btn sm primary" type="button" id="repo-empty-add">添加文件</button></div>`;
        const emptyAdd = listHost.querySelector('#repo-empty-add');
        if (emptyAdd) emptyAdd.addEventListener('click', () => openUpload());
        return;
      }
      listHost.innerHTML = items.map((entry) => {
        if (entry.type === 'dir') {
          return `<button class="repo-row dir" type="button" data-dir="${esc(entry.name)}">
            <span class="repo-row-icon">▸</span>
            <span class="repo-row-name">${esc(entry.name)}</span>
            <span class="spacer"></span>
            <span class="repo-row-meta">目录</span>
          </button>`;
        }
        const file = entry.file;
        return `<div class="repo-row">
          <span class="repo-row-icon">▤</span>
          <button class="repo-row-name" type="button" data-preview="${esc(file.path)}">${esc(entry.name)}</button>
          <span class="spacer"></span>
          <span class="repo-row-meta repo-row-msg">${esc(file.message || '')}</span>
          <span class="repo-row-meta">${formatSize(file.size)}</span>
          <button class="repo-row-dl" type="button" data-download="${esc(file.path)}" title="下载">↓</button>
          <button class="repo-row-del" type="button" data-remove="${esc(file.path)}" title="删除">×</button>
        </div>`;
      }).join('');
      listHost.querySelectorAll('[data-dir]').forEach((button) => {
        button.addEventListener('click', () => {
          currentPath = currentPath ? `${currentPath}/${button.dataset.dir}` : button.dataset.dir;
          paintCrumb();
          paintList();
        });
      });
      listHost.querySelectorAll('[data-preview]').forEach((button) => {
        button.addEventListener('click', () => {
          const file = filesCache.find((item) => item.path === button.dataset.preview);
          if (file) previewFile(file);
        });
      });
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
            body: `<p class="small muted" style="margin:0">删除 ${esc(button.dataset.remove)} 后会生成一条删除记录。</p>`,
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

    const openUpload = () => {
      uploadForm.hidden = false;
      uploadForm.querySelector('input[name=dir]').value = currentPath;
      uploadForm.querySelector('input[name=files]').focus();
    };

    const previewFile = async (file) => {
      try {
        if (Number(file.size) > 200 * 1024) { await repo.downloadFile(id, file.path); return; }
        const data = await repo.readFile(id, file.path);
        if (data.text.includes('\uFFFD')) { await repo.downloadFile(id, file.path); return; }
        modal({
          title: file.path,
          body: `<pre class="repo-preview">${esc(data.text)}</pre>`,
          actions: [
            { label: '关闭', kind: 'ghost' },
            { label: '下载', kind: 'primary', onClick: () => repo.downloadFile(id, file.path) },
          ],
        });
      } catch (error) {
        toast(error.message || '读取失败', 'bad');
      }
    };

    const load = async () => {
      listHost.innerHTML = '<div class="repo-loading">读取仓库…</div>';
      try {
        const [files, commits] = await Promise.all([repo.listFiles(id), repo.listCommits(id, 1).catch(() => [])]);
        filesCache = files;
        commitsCache = commits;
        paintLatest();
        paintSide(files, commits);
        paintCrumb();
        paintList();
        paintReadme();
      } catch (error) {
        listHost.innerHTML = `<div class="repo-empty bad">${esc(error.message || '仓库不可用')}</div>`;
      }
    };

    panel.querySelector('#repo-add').addEventListener('click', openUpload);
    panel.querySelector('#repo-zip').href = repo.archiveUrl(id);
    panel.querySelector('#repo-cancel').addEventListener('click', () => { uploadForm.hidden = true; });
    panel.querySelector('#repo-refresh').addEventListener('click', load);
    uploadForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(uploadForm);
      const input = uploadForm.querySelector('input[name=files]');
      const dir = String(data.get('dir') || '').trim().replace(/^\/+|\/+$/g, '');
      const files = Array.from(input.files || []);
      if (!files.length) { toast('选择要提交的文件', 'bad'); return; }
      const entries = files.map((file) => ({ file, path: dir ? `${dir}/${file.name}` : file.name }));
      await busy(uploadForm.querySelector('button[type=submit]'), async () => {
        stateHost.textContent = '提交中…';
        try {
          await repo.uploadCommit(id, entries, data.get('message') || '提交更改', user.username);
          stateHost.textContent = '';
          uploadForm.reset();
          uploadForm.hidden = true;
          toast('已提交', 'ok');
          await load();
        } catch (error) {
          stateHost.textContent = '';
          toast(error.message || '提交失败', 'bad');
        }
      });
    });
    load();
    return;
  }

  if (tab === 'commits') {
    panel.innerHTML = '<div class="repo-loading">读取提交…</div>';
    try {
      const commits = await repo.listCommits(id, 40);
      const files = await repo.listFiles(id).catch(() => []);
      paintSide(files, commits);
      panel.innerHTML = commits.length
        ? `<div class="repo-commit-list">${commits.map((commit) => `<a class="repo-commit-row" href="${base}/commit/${commit.id}">
            <span class="repo-commit-dot"></span>
            <div class="repo-commit-main">
              <strong>${esc(commit.message)}</strong>
              <div class="small faint">${esc(commit.author || 'unknown')} 提交于 ${esc(fmtDate(commit.created_at))}</div>
            </div>
            <span class="repo-commit-files">${commit.files.length} 个文件</span>
            <span class="mono small">${esc(String(commit.hash).slice(-7))}</span>
          </a>`).join('')}</div>`
        : '<div class="repo-empty">还没有提交。</div>';
    } catch (error) {
      panel.innerHTML = `<div class="repo-empty bad">${esc(error.message || '提交读取失败')}</div>`;
    }
    return;
  }

  if (tab === 'commit') {
    panel.innerHTML = '<div class="repo-loading">读取提交…</div>';
    try {
      const commit = await repo.getCommit(id, context.params.leaf);
      const files = await repo.listFiles(id).catch(() => []);
      paintSide(files, [commit]);
      panel.innerHTML = `<div class="repo-commit-detail">
        <div class="repo-commit-head">
          <strong>${esc(commit.message)}</strong>
          <div class="small faint">${esc(commit.author || 'unknown')} 提交于 ${esc(fmtDate(commit.created_at))} · <span class="mono">${esc(String(commit.hash).slice(-7))}</span></div>
        </div>
        <div class="repo-filelist">${commit.files.map((file) => `<div class="repo-row">
          <span class="repo-row-icon">▤</span>
          <button class="repo-row-name" type="button" data-download="${esc(file.path)}">${esc(file.path)}</button>
          <span class="spacer"></span>
          <span class="repo-row-meta">${formatSize(file.size)}</span>
        </div>`).join('')}</div>
      </div>`;
      panel.querySelectorAll('[data-download]').forEach((button) => {
        button.addEventListener('click', async () => {
          await busy(button, async () => {
            try { await repo.downloadFile(id, button.dataset.download); } catch (error) { toast(error.message || '下载失败', 'bad'); }
          });
        });
      });
    } catch (error) {
      panel.innerHTML = `<div class="repo-empty bad">${esc(error.message || '提交不存在')}</div>`;
    }
    return;
  }

  if (tab === 'issues') {
    panel.innerHTML = `<div class="repo-stack">
      <div class="repo-issue-head">
        <strong>Issues</strong>
        <span class="spacer"></span>
        <button class="btn sm primary" type="button" id="issue-new">新建 Issue</button>
      </div>
      <form class="card stack" id="issue-form" hidden>
        <label class="field"><span class="required">标题</span><input name="title" required maxlength="120"></label>
        <label class="field"><span>类型</span><select name="kind"><option value="bug">缺陷</option><option value="idea">建议</option><option value="question">提问</option></select></label>
        <label class="field"><span>详情</span><textarea name="body" maxlength="2000"></textarea></label>
        <div class="row"><button class="btn primary" type="submit">提交</button></div>
      </form>
      ${project.issues.length ? `<div class="repo-issue-list">${project.issues.map((issue, index) => `<div class="repo-issue-row">
        <span class="repo-issue-dot ${issue.status === 'open' ? 'open' : ''}"></span>
        <div class="repo-issue-main"><strong>${esc(issue.title)}</strong><div class="small faint">#${project.issues.length - index} · ${esc(issue.kind)} · ${esc(fmtDate(issue.created_at))}</div></div>
        <span class="badge ${issue.status === 'open' ? 'ok' : ''}">${issue.status === 'open' ? 'open' : 'closed'}</span>
      </div>`).join('')}</div>` : '<div class="repo-empty">还没有 Issue。</div>'}
    </div>`;
    const form = panel.querySelector('#issue-form');
    panel.querySelector('#issue-new').addEventListener('click', () => { form.hidden = !form.hidden; });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      await busy(form.querySelector('button'), async () => {
        const response = await api(`/api/projects/${id}/issues`, { method: 'POST', body: { title: data.get('title'), kind: data.get('kind'), body: data.get('body') } });
        if (!response.ok) { toast('提交失败', 'bad'); return; }
        toast('已提交', 'ok');
        navigate(`${base}/issues`);
      });
    });
    repo.listFiles(id).then((files) => paintSide(files, [])).catch(() => null);
    return;
  }

  if (tab === 'repo') {
    panel.innerHTML = `<div class="repo-stack">
      <div class="repo-issue-head"><strong>反馈</strong><span class="spacer"></span><span class="small faint">${project.feedback.length} 条</span></div>
      <form class="card stack" id="feedback-form">
        <label class="field"><span class="required">内容</span><textarea name="body" required maxlength="1000"></textarea></label>
        <label class="field"><span>评分</span><select name="rating"><option value="5">5</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1</option></select></label>
        <div class="row"><button class="btn primary" type="submit">提交反馈</button></div>
      </form>
      ${project.feedback.length ? `<div class="repo-issue-list">${project.feedback.map((item) => `<div class="repo-issue-row">
        <span class="repo-issue-dot open"></span>
        <div class="repo-issue-main"><strong>${esc(item.body)}</strong><div class="small faint">${esc(fmtDate(item.created_at))}</div></div>
        <span class="badge accent">${item.rating} 分</span>
      </div>`).join('')}</div>` : '<div class="repo-empty">还没有反馈。</div>'}
    </div>`;
    const form = panel.querySelector('#feedback-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      await busy(form.querySelector('button'), async () => {
        const response = await api(`/api/projects/${id}/feedback`, { method: 'POST', body: { body: data.get('body'), rating: Number(data.get('rating')) } });
        if (!response.ok) { toast('提交失败', 'bad'); return; }
        toast('反馈已记录', 'ok');
        navigate(`${base}/repo`);
      });
    });
    repo.listFiles(id).then((files) => paintSide(files, [])).catch(() => null);
    return;
  }

  panel.innerHTML = `<div class="repo-stack">
    <form class="card stack" id="psettings">
      <h3>常规</h3>
      <label class="field"><span>项目名</span><input name="name" value="${esc(project.name)}"></label>
      <label class="field"><span>描述</span><textarea name="description">${esc(project.description)}</textarea></label>
      <label class="field"><span>可见性</span><select name="visibility">
        <option value="private" ${project.visibility === 'private' ? 'selected' : ''}>私有</option>
        <option value="public" ${project.visibility === 'public' ? 'selected' : ''}>公开</option>
      </select></label>
      <div class="row"><button class="btn primary" type="submit">保存</button></div>
    </form>
    <div class="card stack repo-danger">
      <h3>危险区域</h3>
      <div class="row"><span class="small muted">删除项目、问题与反馈，无法恢复。</span><span class="spacer"></span><button class="btn danger" type="button" id="delete-project">删除项目</button></div>
    </div>
  </div>`;
  panel.querySelector('#psettings').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await busy(event.currentTarget.querySelector('button[type=submit]'), async () => {
      const response = await api(`/api/projects/${id}`, { method: 'PATCH', body: { name: data.get('name'), description: data.get('description'), visibility: data.get('visibility') } });
      if (!response.ok) { toast('保存失败', 'bad'); return; }
      toast('已保存', 'ok');
      navigate(base);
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
  repo.listFiles(id).then((files) => paintSide(files, [])).catch(() => null);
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
        const { secret, otpauth, account } = response.data;
        const box = host.querySelector('#totp-setup');
        box.innerHTML = `<div class="stack" style="gap:10px">
          <div class="small">账号 <span class="mono">${esc(account || '')}</span></div>
          <div class="small">密钥 <span class="mono">${esc(secret)}</span></div>
          <div class="small faint mono" style="word-break:break-all">${esc(otpauth)}</div>
          <div class="small faint">把密钥加进验证器，再输入当前验证码。</div>
          <label class="field"><span>验证码</span><input id="totp-code" inputmode="numeric" maxlength="6"></label>
          <div class="row"><button class="btn primary" id="totp-enable">确认开启</button></div>
        </div>`;
        box.querySelector('#totp-enable').addEventListener('click', async (event2) => {
          await busy(event2.currentTarget, async () => {
            const result = await api('/api/auth/totp/enable', { method: 'POST', body: { code: box.querySelector('#totp-code').value } });
            if (!result.ok) { toast(result.data.message || '验证码不正确', 'bad'); return; }
            toast('已开启两步验证', 'ok');
            paintTotp(root);
            const codes = (result.data.recovery || []).join('\n');
            if (codes) downloadText('infinity-recovery-codes.txt', `Infinity 恢复码\n账号：${account || ''}\n生成时间：${new Date().toISOString()}\n\n${codes}\n`);
          });
        });
      });
    });
    return;
  }

  host.innerHTML = `<div class="stack" style="gap:10px">
    <div class="row"><span class="badge ok">已开启</span><span class="small muted">登录需要验证码或恢复码</span></div>
    <div class="small muted">恢复码剩余 <span id="totp-left">-</span> 个</div>
    <label class="field"><span>验证码</span><input id="totp-code" inputmode="numeric" maxlength="6" placeholder="关闭或重新生成时需要"></label>
    <div class="row"><button class="btn" id="totp-regen">重新生成恢复码</button><button class="btn" id="totp-download">下载恢复码</button><button class="btn danger" id="totp-disable">关闭两步验证</button></div>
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
      const codes = result.data.recovery || [];
      host.querySelector('#totp-out').innerHTML = `<div class="code" style="white-space:pre-wrap">${codes.map((code) => esc(code)).join('\n')}</div>`;
      downloadText('infinity-recovery-codes.txt', `Infinity 恢复码\n生成时间：${new Date().toISOString()}\n\n${codes.join('\n')}\n`);
      const left = host.querySelector('#totp-left');
      if (left) left.textContent = String(codes.length);
    });
  });

  host.querySelector('#totp-download').addEventListener('click', () => {
    downloadText('infinity-recovery-codes.txt', 'Infinity 恢复码\n恢复码只在生成时以明文提供，已哈希保存在服务端。\n如需新的恢复码，请用验证码重新生成一次，再保存下载的文件。\n');
    toast('已下载恢复码说明', 'ok');
  });

  const status = await api('/api/auth/totp').catch(() => null);
  const left = host.querySelector('#totp-left');
  if (left && status && status.data) left.textContent = String(status.data.recovery_remaining ?? 0);
}

export function suspendAccount(root, context) {
  const user = requireUser(context);
  if (!user) return;
  root.innerHTML = layout('suspend', `
    <div class="stack">
      ${sectionHead('停用账户', '停用后该账号无法登录任何产品，账号数据保留。要重新登录必须通过严格验证：密码 + 完整用户名 + 两步验证码。')}
      <div class="card stack" style="gap:10px">
        <label class="field"><span>输入完整用户名以确认停用</span><input id="suspend-confirm" placeholder="${esc(user.username)}"></label>
        <label class="field"><span>停用原因（可选）</span><input id="suspend-reason" maxlength="200"></label>
        <div class="row"><button class="btn primary" id="suspend-btn">停用账户</button><a class="btn ghost" href="/account">取消</a></div>
      </div>
    </div>`);
  document.title = '停用账户 · Infinity.Inc';
  const button = root.querySelector('#suspend-btn');
  if (button) {
    button.addEventListener('click', async () => {
      const confirmValue = (root.querySelector('#suspend-confirm') || {}).value || '';
      const reason = (root.querySelector('#suspend-reason') || {}).value || '';
      const response = await api('/api/account/suspend', { method: 'POST', body: { confirm: confirmValue, reason } });
      if (!response.ok) {
        toast((response.data && response.data.message) || '停用失败', 'bad');
        return;
      }
      toast('账户已停用', 'ok');
      navigate('/signin');
    });
  }
}

export function accountSwitchList() {
  try {
    const list = JSON.parse(localStorage.getItem('infinity.accounts') || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function rememberAccount(username) {
  if (!username) return;
  const list = accountSwitchList().filter((item) => item !== username);
  list.unshift(username);
  localStorage.setItem('infinity.accounts', JSON.stringify(list.slice(0, 8)));
}

export function paintAccountSwitch(root, currentUsername) {
  const host = root.querySelector('#account-switch-list');
  if (!host) return;
  const list = accountSwitchList();
  if (!list.length) {
    host.innerHTML = '<div class="small faint">还没有添加其他账户。点击「添加账户」登录另一个账号即可加入切换列表。</div>';
    return;
  }
  host.innerHTML = list.map((name) => {
    const isCurrent = name === currentUsername;
    const action = isCurrent
      ? '<span class="badge accent">当前</span>'
      : '<span class="spacer"></span><button class="btn sm" data-switch="' + esc(name) + '">切换</button>';
    return '<div class="row" style="gap:8px"><span class="avatar" style="width:28px;height:28px;font-size:12px">' + esc(String(name).slice(0, 1).toUpperCase()) + '</span><span class="mono small">' + esc(name) + '</span>' + action + '</div>';
  }).join('');
  host.querySelectorAll('[data-switch]').forEach((button) => {
    button.addEventListener('click', async () => {
      const target = button.dataset.switch;
      const response = await api('/api/account/switch', { method: 'POST', body: { username: target } });
      if (!response.ok) {
        toast((response.data && response.data.message) || '切换失败', 'bad');
        return;
      }
      await refreshSession();
      toast('已切换到 ' + target, 'ok');
      navigate('/account');
    });
  });
}
