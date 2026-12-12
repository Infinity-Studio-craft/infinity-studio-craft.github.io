// 公共页面：主页、产品页、文档、版本、下载、订阅、退出登录。

import { api, esc, fmtDate, navigate, toast, state, sectionHead, busy, loginPathOf } from '../core.js';

const SUITE = [
  { id: 'mail', name: 'Infinity Mail', desc: '带模型的邮箱：翻译、回复建议与安全链接。', href: '/mail' },
  { id: 'studio', name: 'Infinity Studio', desc: '代码补全、对话与素材处理的桌面工作台。', href: '/studio' },
  { id: 'server', name: 'Infinity Server', desc: '把同一套模型能力放进自己的机房。', href: '/server' },
  { id: 'infinityos', name: 'InfinityOS', desc: '为本地推理整理的桌面系统镜像。', href: '/infinityos' },
  { id: 'ai', name: 'InfinityAI', desc: '对话、API 平台与两种接口格式。', href: '/ai' },
];

const PRODUCT_META = {
  studio: {
    name: 'Infinity Studio',
    tag: '桌面工作台',
    lead: '代码补全、对话、建议、视频粗剪与图片粗修放在同一个窗口里。模型由你手动选择，思考档位随时可调。',
    features: [
      ['代码补全', '按当前文件与项目上下文补全，缓存命中后重复补全不重复计费。'],
      ['对话', '长上下文对话，会话可以固定在项目侧栏里。'],
      ['建议', '在编辑位置给出下一段实现的建议，可整段接受或逐行接受。'],
      ['视频粗剪', '按脚本切段，先出粗剪再进精修。'],
      ['图片粗修', '批量去背、扩图与尺寸统一。'],
      ['资料查阅', '需要外部事实时检索公开网页，结果只作为引用进入回答。'],
    ],
    docs: [
      ['安装', '安装包与同目录的资源一起落盘，安装后不需要 Node、不需要浏览器内核，也不需要额外的运行库。'],
      ['登录', '首次启动输入账号与密码，凭据加密保存在本机；也可以用令牌登录，令牌只用于访问你自己的仓库。'],
      ['模型', '订阅规格决定可选模型范围；Free 走自动路由，其余规格可以手动指定模型与思考档位。'],
      ['更新通道', 'stable 跟随正式版，beta 提前拿到预览特性；通道在设置里切换，不影响已经打开的项目。'],
    ],
    archive: ['1.0.0-pre6', '1.0.0-pre5', '1.0.0-pre4', '1.0.0-pre2', '0.9.8'],
  },
  server: {
    name: 'Infinity Server',
    tag: '私有部署',
    lead: '同一套模型调度放进自己的机房：请求排队、优先级、缓存与配额都在你自己的控制面上。',
    features: [
      ['私有部署', '一个进程承载调度与转发，许可证按节点登记。'],
      ['OpenAI 兼容', '/v1/chat/completions 与 /v1/models，流式与非流式都支持。'],
      ['Anthropic 兼容', '/anthropic/v1/messages，思考块原样返回。'],
      ['多卡排队', '按显存与优先级排队，长请求不会挤掉短请求。'],
      ['配额', '按项目与服务账号分别计量，超限先降档再拒绝。'],
      ['审计', '每次调用保留请求标识与用量，日志可以只落本地。'],
    ],
    docs: [
      ['部署', '单机单进程启动，监听一个端口；反向代理由你现有的网关承担。'],
      ['许可证', '许可证绑定节点数量，续期不中断现有服务。'],
      ['模型同步', '控制面下发模型清单，节点只加载清单内的权重。'],
      ['故障处理', '节点离线时调度器把请求转到同组其他节点，转发现象会写进日志。'],
    ],
    archive: ['1.0.0-pre6', '1.0.0-pre5', '1.0.0-pre4', '1.0.0-pre3'],
  },
  infinityos: {
    name: 'InfinityOS',
    tag: '系统镜像',
    lead: '把本地推理需要的运行时、驱动与模型缓存整理进一个镜像，装完就能跑。',
    features: [
      ['镜像', '精简镜像，首次启动自动探测显卡与可用显存。'],
      ['本地模型', '本地权重按需下载，缓存可以搬到外置盘。'],
      ['账号', '用 Infinity 账号登录后自动拉取当前订阅可用的模型清单。'],
      ['还原', '系统分区可以回滚到上一个稳定快照。'],
    ],
    docs: [
      ['安装', '写入 U 盘后从 U 盘启动，安装过程不需要联网。'],
      ['显卡', '首次启动会跑一次探测，把结果写进本地配置，之后不再重复。'],
      ['模型缓存', '缓存目录可以挂到外置盘，换机器时直接带走。'],
      ['回滚', '每次系统更新前自动打一个快照，设置里可以手动回滚。'],
    ],
    archive: ['0.9.4', '0.9.2', '0.9.0', '0.8.6'],
  },
};

/* ------------------------------------------------------------------ 主页 */

export function home(root) {
  const modelCount = (state.catalog && state.catalog.models ? state.catalog.models.length : 15);
  root.innerHTML = `
  <section class="hero">
    <div class="eyebrow">Infinity.Inc</div>
    <h1>一个账号，<span class="gradient-text">五个产品</span>。</h1>
    <p class="lede">邮件、工作台、私有部署、系统镜像与 API 平台，共用同一个身份与订阅。</p>
    <div class="hero-actions">
      <a class="btn primary" href="/signup">创建账号</a>
      <a class="btn" href="/ai/chat">打开对话</a>
      <a class="btn ghost" href="/ai/platform/docs">接口文档</a>
    </div>
    <div class="stat-row">
      <div class="stat"><div class="v">${modelCount}</div><div class="k">模型</div></div>
      <div class="stat"><div class="v">2</div><div class="k">接口格式</div></div>
      <div class="stat"><div class="v">6</div><div class="k">订阅规格</div></div>
    </div>
  </section>

  <section class="section" id="products">
    ${sectionHead('产品', '每个产品都可以单独订阅，账号与邮件跟随主账号。')}
    <div class="grid auto">
      ${SUITE.map((item) => `<a class="product-tile" href="${item.href}">
        <div class="name">${esc(item.name)}</div>
        <div class="desc">${esc(item.desc)}</div>
        <div class="go">进入 →</div>
      </a>`).join('')}
    </div>
  </section>

  <section class="section">
    ${sectionHead('同一套账号', '一个身份走完所有产品。')}
    <div class="grid cols-3">
      <div class="card">
        <h3>一次登录</h3>
        <p class="muted small">邮件、工作台、API 平台共用同一个账号与订阅。</p>
      </div>
      <div class="card">
        <h3>模型统一</h3>
        <p class="muted small">同一份模型目录，对话与接口用的是同一批模型。</p>
      </div>
      <div class="card">
        <h3>规格各自独立</h3>
        <p class="muted small">每个产品单独选规格，切换立即生效。</p>
      </div>
    </div>
  </section>

  <section class="section">
    ${sectionHead('模型目录', '按规格开放，思考档位可选。')}
    <div class="card" style="padding:0;overflow:hidden">
      <table>
        <thead><tr><th>模型</th><th>上下文</th><th>思考档位</th><th>开源</th></tr></thead>
        <tbody>
          ${(state.catalog && state.catalog.models ? state.catalog.models : []).slice(0, 8).map((model) => `<tr>
            <td class="mono">${esc(model.id)}</td>
            <td>${Math.round(model.ctx / 1024)}K</td>
            <td class="muted small">${model.thinking.join(' / ')}</td>
            <td>${model.open ? '<span class="badge ok">是</span>' : '<span class="badge">否</span>'}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div class="row" style="margin-top:14px"><a class="btn sm" href="/ai">完整目录</a></div>
  </section>`;

  document.title = 'Infinity.Inc — 账号、邮件、工作台与推理';
}

/* ------------------------------------------------------------------ 产品页 */

export function productPage(productId) {
  return (root) => {
    const meta = PRODUCT_META[productId];
    if (!meta) { root.innerHTML = '<div class="empty">产品不存在</div>'; return; }
    root.innerHTML = `
    <section class="hero" style="padding-bottom:26px">
      <div class="eyebrow">${esc(meta.tag)}</div>
      <h1>${esc(meta.name)}</h1>
      <p class="lede">${esc(meta.lead)}</p>
      <div class="hero-actions">
        <a class="btn primary" href="/${productId}/download">下载</a>
        <a class="btn" href="/${productId}/docs">文档</a>
        ${productId === 'studio' ? `<a class="btn ghost" href="/${productId}/subscribe">订阅规格</a>` : ''}
        <a class="btn ghost" href="/${productId}/versions">所有版本</a>
      </div>
    </section>

    <section class="section">
      ${sectionHead('能力', '')}
      <div class="grid cols-3">
        ${meta.features.map(([title, text]) => `<div class="card hover">
          <h3>${esc(title)}</h3><p class="muted small">${esc(text)}</p>
        </div>`).join('')}
      </div>
    </section>

    <section class="section">
      ${sectionHead('最近版本', '')}
      <div class="card flat" id="release-list"><div class="empty">读取版本…</div></div>
    </section>`;

    document.title = `${meta.name} · Infinity.Inc`;
    loadReleases(productId).then((releases) => {
      const host = root.querySelector('#release-list');
      if (!host) return;
      if (!releases.length) { host.innerHTML = '<div class="empty">还没有发布记录</div>'; return; }
      host.innerHTML = `<table><thead><tr><th>版本</th><th>通道</th><th>时间</th><th></th></tr></thead><tbody>
        ${releases.slice(0, 5).map((release) => `<tr>
          <td class="mono">${esc(release.version)}</td>
          <td>${release.channel === 'beta' ? '<span class="badge warn">beta</span>' : '<span class="badge ok">stable</span>'}</td>
          <td class="muted">${esc(fmtDate(release.published_at))}</td>
          <td class="muted small">${esc(release.body).slice(0, 56)}</td>
        </tr>`).join('')}
      </tbody></table>`;
    });
  };
}

async function loadReleases(product) {
  try {
    const result = await api(`/api/releases?product=${encodeURIComponent(product)}`);
    return result.data.releases || [];
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------- 文档 */

export function docsPage(productId) {
  return (root) => {
    const meta = PRODUCT_META[productId];
    if (!meta) return;
    root.innerHTML = `
    <div class="mid stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}">← ${esc(meta.name)}</a></div>
      <div class="eyebrow">文档</div>
      <h1>${esc(meta.name)} 文档</h1>
      <p class="lede">四件事：装好、登录、选模型、出问题怎么查。</p>
      <div class="stack" style="margin-top:10px">
        ${meta.docs.map(([title, text], index) => `<div class="card">
          <div class="row" style="align-items:flex-start"><span class="badge accent">${String(index + 1).padStart(2, '0')}</span><h3 style="margin:0">${esc(title)}</h3></div>
          <p class="muted small" style="margin-top:10px">${esc(text)}</p>
        </div>`).join('')}
      </div>
      <div class="notice">接口与错误码统一在 <a class="mono" href="/ai/platform/docs">/ai/platform/docs</a> 维护，产品文档只描述产品本身。</div>
    </div>`;
    document.title = `${meta.name} 文档 · Infinity.Inc`;
  };
}

/* -------------------------------------------------------------------- 归档 */

export function archivePage(productId) {
  return (root) => {
    const meta = PRODUCT_META[productId] || { name: productId, archive: [] };
    root.innerHTML = `
    <div class="mid stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}">← ${esc(meta.name)}</a></div>
      <div class="eyebrow">归档</div>
      <h1>历史版本</h1>
      <p class="lede">已归档的版本保留安装包与校验值，不再更新。</p>
      <div class="card flat">
        <table><thead><tr><th>版本</th><th>状态</th><th>归档时间</th></tr></thead><tbody>
          ${meta.archive.map((version, index) => `<tr>
            <td class="mono">${esc(version)}</td>
            <td>${index === 0 ? '<span class="badge">最近归档</span>' : '<span class="badge">归档</span>'}</td>
            <td class="muted">${esc(fmtDate(Date.now() - (index + 2) * 45 * 86400000))}</td>
          </tr>`).join('')}
        </tbody></table>
      </div>
      <div class="notice">归档版本只用于核对版本号。</div>
    </div>`;
    document.title = `${meta.name} 归档 · Infinity.Inc`;
  };
}

/* -------------------------------------------------------------------- 版本 */

export function versionsPage(productId) {
  return async (root, context) => {
    const releases = await loadReleases(productId);
    const meta = PRODUCT_META[productId] || { name: productId };
    root.innerHTML = `
    <div class="mid stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}">← ${esc(meta.name)}</a>
        <div class="spacer"></div>
        <a class="btn sm" href="/${productId}/versions/release">发布版本</a></div>
      <div class="eyebrow">版本</div>
      <h1>所有版本</h1>
      <p class="lede">${releases.length} 条发布记录。stable 跟随正式版，beta 提前拿到预览特性。</p>
      ${releases.length ? `<div class="stack">${releases.map((release) => `<div class="card">
        <div class="row wrap"><span class="mono" style="font-size:16px">${esc(release.version)}</span>
          ${release.channel === 'beta' ? '<span class="badge warn">beta</span>' : '<span class="badge ok">stable</span>'}
          <span class="spacer"></span><span class="small faint">${esc(fmtDate(release.published_at))} · ${esc(release.author)}</span></div>
        <p class="muted small" style="margin:10px 0 0">${esc(release.body)}</p>
      </div>`).join('')}</div>` : '<div class="empty">还没有发布记录</div>'}
    </div>`;
    document.title = `${meta.name} 版本 · Infinity.Inc`;
  };
}

export function releasePage(productId) {
  return (root, context) => {
    const meta = PRODUCT_META[productId] || { name: productId };
    if (!context.user) {
      root.innerHTML = `<div class="narrow stack"><div class="empty">发布版本需要先登录。<div style="margin-top:14px"><a class="btn primary" href="/login?redirect=${encodeURIComponent(`/${productId}/versions/release`)}">去登录</a></div></div></div>`;
      return;
    }
    root.innerHTML = `
    <div class="narrow stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}/versions">← 所有版本</a></div>
      <div class="eyebrow">发布</div>
      <h1>发布 ${esc(meta.name)} 版本</h1>
      <p class="lede">发布记录会写在 ${esc(meta.name)} 的版本列表第一条。</p>
      <form class="card stack" id="release-form">
        <label class="field"><span class="required">版本号</span><input name="version" placeholder="1.0.0-pre9" required></label>
        <label class="field"><span>通道</span><select name="channel"><option value="stable">stable</option><option value="beta">beta</option></select></label>
        <label class="field"><span>说明</span><textarea name="body" placeholder="这一版改了什么"></textarea></label>
        <div class="row"><button class="btn primary" type="submit">发布</button><span class="small faint" id="release-hint"></span></div>
      </form>
    </div>`;
    document.title = `发布 · ${meta.name}`;
    const form = root.querySelector('#release-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const button = form.querySelector('button[type=submit]');
      await busy(button, async () => {
        const result = await api('/api/releases', {
          method: 'POST',
          body: { product: productId, version: data.get('version'), channel: data.get('channel'), body: data.get('body') },
        });
        if (result.ok) {
          toast('已发布', 'ok');
          navigate(`/${productId}/versions`);
        } else {
          toast(result.data.message || '发布失败', 'bad');
        }
      });
    });
  };
}

/* -------------------------------------------------------------------- 下载 */

export function downloadPage(productId) {
  return (root) => {
    const meta = PRODUCT_META[productId] || { name: productId };
    root.innerHTML = `
    <div class="mid stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}">← ${esc(meta.name)}</a></div>
      <div class="eyebrow">下载</div>
      <h1>下载 ${esc(meta.name)}</h1>
      <p class="lede">Windows 10/11 x64。</p>
      <div class="grid cols-2">
        <div class="card">
          <h3>Windows x64</h3>
          <p class="muted small">安装包与同目录资源一起落盘，安装后不需要额外运行时。</p>
          <a class="btn primary" href="/${productId}/download/thank?platform=win64">继续</a>
        </div>
        <div class="card">
          <h3>校验信息</h3>
          <p class="muted small">每个安装包的字节数与 SHA-256 随发布记录给出，下载后可以逐字节核对。</p>
          <a class="btn" href="/${productId}/versions">版本记录</a>
        </div>
      </div>
    </div>`;
    document.title = `下载 ${meta.name} · Infinity.Inc`;
  };
}

export function thankPage(productId) {
  return (root, context) => {
    const meta = PRODUCT_META[productId] || { name: productId };
    root.innerHTML = `
    <div class="narrow stack">
      <div class="eyebrow">下载</div>
      <h1>${esc(meta.name)}</h1>
      <div class="card stack">
        <div class="row wrap">
          <button class="btn primary" id="direct">下载安装包</button>
          <a class="btn" href="/${productId}/versions">版本记录</a>
          <a class="btn ghost" href="/${productId}/docs">安装文档</a>
        </div>
        <div id="direct-result"></div>
      </div>
    </div>`;
    document.title = `下载 · ${meta.name}`;
    const result = root.querySelector('#direct-result');
    root.querySelector('#direct').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      await busy(button, async () => {
        const response = await api(`/api/download/${productId}`).catch((error) => ({ status: error.status || 0, data: { message: error.message } }));
        if (response.status === 403) {
          result.innerHTML = '<div class="notice warn">下载暂未开放。</div>';
        } else if (response.ok) {
          result.innerHTML = '<div class="notice ok">已开始下载。</div>';
        } else {
          result.innerHTML = '<div class="notice warn">下载失败，请稍后重试。</div>';
        }
      });
    });
  };
}

/* -------------------------------------------------------------------- 订阅 */

const PLAN_ORDER = ['free', 'go', 'pro', 'proplus', 'ultra', 'max'];
const PLAN_LABEL = { free: 'Free', go: 'Go', pro: 'Pro', proplus: 'Pro+', ultra: 'Ultra', max: 'Max' };

function planLevel(product, planId) {
  const rank = PLAN_ORDER.indexOf(planId);
  if (product === 'ai') {
    if (rank <= 1) return '基础模型';
    if (rank <= 3) return '进阶模型';
    if (rank === 4) return '含 Arc-1.5';
    return '全部模型';
  }
  if (rank === 0) return '自动路由';
  if (rank <= 2) return '基础模型';
  if (rank === 3) return '含 Arc 预览';
  if (rank === 4) return '含 Arc-1.5';
  return '全部模型';
}

export function subscribePage(product) {
  return (root, context) => {
    const current = context.user ? context.user.plans[product] : 'free';
    const rows = {
      mail: [
        ['邮箱容量', (rank) => (rank >= 4 ? '不限' : rank >= 2 ? '大容量' : '基础')],
        ['附件', (rank) => (rank >= 2 ? '大附件' : '标准附件')],
        ['邮件翻译', (rank) => (rank >= 2 ? '不限量' : '按规格')],
        ['安全链接', (rank) => (rank >= 4 ? '不限量' : rank >= 1 ? '可用' : '基础')],
        ['邮件建议', (rank) => (rank >= 3 ? '高额度' : rank >= 1 ? '可用' : '基础')],
        ['模型范围', (rank) => planLevel(product, PLAN_ORDER[rank])],
      ],
      studio: [
        ['代码补全', (rank) => (rank >= 3 ? '不限量' : '按规格')],
        ['对话', (rank) => (rank >= 3 ? '高额度' : '按规格')],
        ['视频粗剪', (rank) => (rank >= 1 ? '可用' : '基础')],
        ['图片粗修', (rank) => (rank >= 5 ? '不限量' : rank >= 1 ? '可用' : '基础')],
        ['模型范围', (rank) => planLevel(product, PLAN_ORDER[rank])],
        ['思考档位', (rank) => (rank >= 2 ? '全部档位' : '基础档位')],
      ],
      ai: [
        ['对话额度', (rank) => (rank >= 3 ? '高额度' : rank >= 1 ? '按规格' : '基础额度')],
        ['模型范围', (rank) => planLevel(product, PLAN_ORDER[rank])],
        ['思考档位', (rank) => (rank >= 2 ? '全部档位' : '基础档位')],
        ['API 平台', (rank) => (rank >= 2 ? '支持' : '只读')],
      ],
    }[product] || [];
    root.innerHTML = `
    <div class="mid stack">
      <div class="row"><a class="btn sm ghost" href="/${product}">← 返回产品</a></div>
      <div class="eyebrow">订阅</div>
      <h1>${esc(productName(product))} 订阅规格</h1>
      <p class="lede">当前账号在 ${esc(productName(product))} 上使用 <span class="plan-chip">${esc(PLAN_LABEL[current])}</span>。</p>
      <div class="grid cols-3" style="margin-top:8px">
        ${PLAN_ORDER.map((plan) => {
          const rank = PLAN_ORDER.indexOf(plan);
          return `<div class="card ${plan === current ? 'flat' : ''}" style="display:grid;gap:12px">
            <div class="row"><h3 style="margin:0">${PLAN_LABEL[plan]}</h3><span class="spacer"></span>${plan === current ? '<span class="badge ok">当前</span>' : ''}</div>
            <div class="stack" style="gap:7px">
              ${rows.map(([label, fn]) => `<div class="row small"><span class="muted">${label}</span><span class="spacer"></span><span>${esc(fn(rank))}</span></div>`).join('')}
            </div>
            <a class="btn ${plan === current ? '' : 'primary'} block" href="/${product}/subscribe/pay?plan=${plan}">${plan === current ? '管理订阅' : plan === 'free' ? '使用 Free' : '选择该规格'}</a>
          </div>`;
        }).join('')}
      </div>
      <div class="notice">切换规格立即生效。</div>
    </div>`;
    document.title = `${productName(product)} 订阅 · Infinity.Inc`;
  };
}

function productName(product) {
  return { mail: 'Infinity Mail', studio: 'Infinity Studio', ai: 'InfinityAI' }[product] || 'Infinity';
}

export function payPage(product) {
  return (root, context) => {
    if (!context.user) {
      root.innerHTML = `<div class="narrow stack"><div class="empty">支付前需要登录。<div style="margin-top:14px"><a class="btn primary" href="${loginPathOf(product)}?redirect=${encodeURIComponent(`/${product}/subscribe/pay?plan=${context.query.get('plan') || 'pro'}`)}">去登录</a></div></div></div>`;
      return;
    }
    const plan = PLAN_LABEL[context.query.get('plan')] ? context.query.get('plan') : 'pro';
    let cycle = context.query.get('cycle') === 'yearly' ? 'yearly' : 'monthly';
    root.innerHTML = `
    <div class="narrow stack">
      <div class="row"><a class="btn sm ghost" href="/${product}/subscribe">← 订阅规格</a></div>
      <div class="eyebrow">支付</div>
      <h1>确认订单</h1>
      <div class="card stack">
        <dl class="kv">
          <dt>产品</dt><dd>${esc(productName(product))}</dd>
          <dt>规格</dt><dd>${esc(PLAN_LABEL[plan])}</dd>
          <dt>周期</dt><dd id="cycle-label">连续包月</dd>
          <dt>生效</dt><dd>确认后立即生效</dd>
        </dl>
        <div class="row wrap">
          <button class="btn sm" data-cycle="monthly" id="c-monthly">连续包月</button>
          <button class="btn sm" data-cycle="yearly" id="c-yearly">连续包年</button>
        </div>
        <hr>
        <div class="stack" style="gap:8px">
          ${['支付宝', '微信支付', '银行卡'].map((name, index) => `<label class="switch" style="justify-content:space-between">
            <span class="row"><input type="radio" name="method" value="${name}" ${index === 0 ? 'checked' : ''} style="width:auto"><span>${name}</span></span>
            <span class="badge">可用</span>
          </label>`).join('')}
        </div>
        <div class="row"><button class="btn primary" id="pay">确认支付</button><span class="small faint">测试阶段不会真实扣款</span></div>
      </div>
    </div>`;
    document.title = '确认订单 · Infinity.Inc';

    const markCycle = () => {
      root.querySelectorAll('[data-cycle]').forEach((node) => {
        node.classList.toggle('primary', node.dataset.cycle === cycle);
      });
      root.querySelector('#cycle-label').textContent = cycle === 'yearly' ? '连续包年' : '连续包月';
    };
    root.querySelectorAll('[data-cycle]').forEach((node) => {
      node.addEventListener('click', () => { cycle = node.dataset.cycle; markCycle(); });
    });
    markCycle();

    root.querySelector('#pay').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      await busy(button, async () => {
        const result = await api('/api/billing/subscribe', { method: 'POST', body: { product, plan, cycle } });
        if (!result.ok) { toast(result.data.message || '订阅失败', 'bad'); return; }
        navigate(`/${product}/subscribe/finish?plan=${plan}`);
      });
    });
  };
}

export function subscribeFinishPage(product) {
  return (root, context) => {
    const plan = context.query.get('plan') || 'pro';
    root.innerHTML = `
    <div class="narrow stack center" style="padding:50px 0">
      <div style="font-size:44px">✓</div>
      <h1 style="margin:0">订阅已生效</h1>
      <p class="lede" style="margin:0 auto">${esc(productName(product))} 已切换到 <span class="plan-chip">${esc(PLAN_LABEL[plan] || plan)}</span>，模型范围与额度立即按新规格计算。</p>
      <div class="row" style="justify-content:center;margin-top:10px">
        <a class="btn primary" href="/${product}">回到 ${esc(productName(product))}</a>
        <a class="btn" href="/account">账户主页</a>
        <a class="btn ghost" href="/${product}/subscribe">再改规格</a>
      </div>
    </div>`;
    document.title = '订阅完成 · Infinity.Inc';
  };
}

/* ------------------------------------------------------------------ 退出登录 */

export function signoutPage(root, context) {
  if (!context.user) {
    root.innerHTML = `<div class="narrow stack center" style="padding:60px 0">
      <h1 style="font-size:26px">当前没有登录的账号</h1>
      <p class="muted">可以直接使用公开页面，或登录另一个账号。</p>
      <div class="row" style="justify-content:center"><a class="btn primary" href="/login">登录</a><a class="btn" href="/">主页</a></div>
    </div>`;
    return;
  }
  root.innerHTML = `
  <div class="narrow stack">
    <div class="eyebrow">退出</div>
    <h1>退出登录？</h1>
    <p class="lede">退出后当前浏览器的会话立即失效，其他设备上的登录不受影响。</p>
    <div class="card stack">
      <div class="profile-head">
        <span class="avatar">${esc((context.user.display_name || context.user.username).slice(0, 1).toUpperCase())}</span>
        <div><div style="font-weight:600">${esc(context.user.display_name || context.user.username)}</div><div class="small faint">${esc(context.user.email)}</div></div>
      </div>
      <hr>
      <div class="row"><button class="btn danger" id="signout">退出登录</button><a class="btn ghost" href="/account">留在账户</a></div>
    </div>
  </div>`;
  document.title = '退出登录 · Infinity.Inc';
  root.querySelector('#signout').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      await api('/api/auth/signout', { method: 'POST' });
      const { refreshSession } = await import('../core.js');
      await refreshSession();
      toast('已退出登录', 'ok');
      navigate('/');
    });
  });
}
