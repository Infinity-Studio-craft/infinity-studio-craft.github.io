// 公共页面：主页、产品页、文档、版本、下载、订阅、退出登录。

import { api, esc, fmtDate, navigate, toast, state, sectionHead, busy, loginPathOf, refreshSession } from '../core.js';

const SUITE = [
  { id: 'mail', name: 'Infinity Mail', desc: '带模型的邮箱：翻译、回复建议与安全链接。', href: '/mail' },
  { id: 'studio', name: 'Infinity Studio', desc: '代码补全、对话与素材处理的桌面工作台。', href: '/studio' },
  { id: 'infinityos', name: 'InfinityOS', desc: '为本地推理整理的桌面系统镜像。', href: '/infinityos' },
  { id: 'ai', name: 'InfinityAI', desc: '对话、API 平台与两种接口格式。', href: '/ai' },
  { id: 'arc', name: 'Arc Cloud', desc: '点数、缓存、存储、CDN 与转发的按量付费云服务。', href: '/arc' },
];

const PRODUCT_META = {
  studio: {
    name: 'Infinity Studio',
    tag: '桌面工作台',
    lead: '代码补全、对话、建议、视频粗剪与图片粗修放在同一个窗口里。模型由你手动选择，思考档位随时可调。',
    features: [
      ['代码补全', '按规格开放。'],
      ['对话', '长上下文对话。'],
      ['建议', '给出下一段实现的建议。'],
      ['视频粗剪', '按脚本切段。'],
      ['图片粗修', '批量处理。'],
      ['资料查阅', '需要外部事实时检索。'],
    ],
    docs: [
      ['安装', '安装包与同目录资源一起落盘，安装后不需要额外运行时。'],
      ['登录', '统一使用 Infinity OAuth（Infinity 通行证）登录。'],
      ['模型', '可用模型由订阅规格决定，思考档位在对话里选择。'],
    ],
  },
  infinityos: {
    name: 'InfinityOS',
    tag: '系统镜像',
    lead: '把本地推理需要的运行时、驱动与模型缓存整理进一个镜像，装完就能跑。',
    features: [
      ['镜像', '整理好的系统镜像。'],
      ['本地模型', '按当前订阅拉取可用模型。'],
    ],
    docs: [
      ['安装', '写入介质后从该介质启动。'],
      ['账号', '登录后拉取当前订阅可用的模型。'],
    ],
  },
};

/* ------------------------------------------------------------------ 主页 */

export function home(root) {
  const modelCount = (state.catalog && state.catalog.models ? state.catalog.models.length : 15);
  root.innerHTML = `
  <section class="hero">
    <div class="eyebrow">Infinity.Inc</div>
    <h1>一个账号，<span class="gradient-text">五个产品</span>。</h1>
    <p class="lede">邮件、工作台、私有部署、系统镜像、API 平台与云服务，共用同一个身份与订阅。</p>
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
    ${sectionHead('产品', '')}
    <div class="grid auto">
      ${SUITE.map((item) => `<a class="product-tile" href="${item.href}">
        <div class="name">${esc(item.name)}</div>
        <div class="desc">${esc(item.desc)}</div>
        <div class="go">进入 →</div>
      </a>`).join('')}
    </div>
  </section>



  <section class="section">
    ${sectionHead('最新发布', '')}
    <div class="card flat" id="latest-body"><div class="empty" style="border:none">读取中…</div></div>
  </section>`;

  document.title = 'Infinity.Inc — 账号、邮件、工作台与推理';

  Promise.all([
    loadReleases('studio').then((list) => ({ product: 'studio', name: 'Infinity Studio', list })),
    loadReleases('infinityos').then((list) => ({ product: 'infinityos', name: 'InfinityOS', list })),
  ]).then((groups) => {
    const host = root.querySelector('#latest-body');
    if (!host) return;
    const rows = groups.filter((group) => group.list.length);
    if (!rows.length) {
      host.innerHTML = '<div class="empty" style="border:none">暂无发布</div>';
      return;
    }
    host.innerHTML = `<table><thead><tr><th>产品</th><th>版本</th><th>时间</th><th></th></tr></thead><tbody>
      ${rows.map((group) => {
        const latest = group.list[0];
        return `<tr>
          <td><a href="/${group.product}">${esc(group.name)}</a></td>
          <td class="mono">${esc(latest.version)}</td>
          <td class="muted">${esc(fmtDate(latest.published_at))}</td>
          <td><a class="small" href="${esc(latest.url)}" target="_blank" rel="noreferrer">发布记录</a></td>
        </tr>`;
      }).join('')}
    </tbody></table>`;
  });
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
        ${productId === 'studio' ? '<a class="btn primary" href="/studio/app">打开工作台</a>' : ''}
        ${productId === 'ai' ? '<a class="btn primary" href="/ai/chat">打开对话</a>' : ''}
        ${RELEASE_REPO[productId] ? `<a class="btn ${productId === 'studio' || productId === 'ai' ? '' : 'primary'}" href="/${productId}/download">下载</a>` : ''}
        <a class="btn ${RELEASE_REPO[productId] || productId === 'studio' || productId === 'ai' ? '' : 'primary'}" href="/${productId}/docs">文档</a>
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

const RELEASE_REPO = {
  studio: 'zssx-2026/Infinity-Studio',
  infinityos: '',
};

async function loadReleases(product) {
  const repo = RELEASE_REPO[product];
  if (!repo) return [];
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=20`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) return [];
    const list = await response.json();
    return list.map((release) => ({
      id: release.id,
      version: release.tag_name,
      channel: release.prerelease ? 'beta' : 'stable',
      body: release.body || '',
      author: release.author ? release.author.login : '',
      published_at: release.published_at,
      url: release.html_url,
      assets: release.assets || [],
    }));
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------- 文档 */

function slugify(title, index) {
  const base = String(title)
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${index + 1}-${base || 'section'}`;
}

export function docsPage(productId) {
  return (root) => {
    const meta = PRODUCT_META[productId];
    if (!meta) return;
    const sections = meta.docs.map(([title, text], index) => ({
      id: slugify(title, index),
      title,
      text,
      index,
    }));
    const order = Object.keys(PRODUCT_META);
    const position = order.indexOf(productId);
    const previous = position > 0 ? order[position - 1] : null;
    const next = position >= 0 && position < order.length - 1 ? order[position + 1] : null;

    root.innerHTML = `
    <div class="docs-shell">
      <aside class="docs-rail">
        <a class="btn sm ghost" href="/${productId}">← ${esc(meta.name)}</a>
        <div class="docs-rail-title">本页目录</div>
        <nav class="docs-toc">
          ${sections.map((section) => `<a href="#${section.id}" data-toc="${section.id}"><span class="docs-toc-index">${String(section.index + 1).padStart(2, '0')}</span>${esc(section.title)}</a>`).join('')}
        </nav>
        <div class="docs-rail-title">其他产品</div>
        <div class="docs-rail-links">
          ${order.filter((key) => key !== productId).map((key) => `<a href="/${key}/docs">${esc(PRODUCT_META[key].name)}</a>`).join('')}
        </div>
      </aside>
      <article class="docs-body">
        <div class="docs-progress"><span id="docs-progress-bar"></span></div>
        <header class="docs-head">
          <div class="eyebrow">文档</div>
          <h1>${esc(meta.name)} 文档</h1>
          <p class="muted">${sections.length} 个章节，可直接跳到任意一节，链接带锚点可分享。</p>
          <div class="row wrap docs-tools">
            <input id="docs-search" placeholder="在本文中查找" style="max-width:280px">
            <span class="small faint" id="docs-search-hit"></span>
            <span class="spacer"></span>
            <button class="btn sm" id="docs-expand">全部展开</button>
            <button class="btn sm" id="docs-link">复制本页链接</button>
          </div>
        </header>
        <div class="docs-sections">
          ${sections.map((section) => `
            <section class="docs-section" id="${section.id}" data-section="${section.id}">
              <h2>
                <span class="docs-index">${String(section.index + 1).padStart(2, '0')}</span>
                <a class="docs-anchor" href="#${section.id}" title="复制这一节的链接">${esc(section.title)}</a>
              </h2>
              <p class="docs-text">${esc(section.text)}</p>
              <div class="docs-actions">
                <button class="btn sm ghost" data-copy-section="${section.id}">复制本节</button>
                <a class="btn sm ghost" href="#top">回到顶部</a>
              </div>
            </section>`).join('')}
        </div>
        <div class="notice">接口与错误码统一在 <a class="mono" href="/ai/platform/docs">/ai/platform/docs</a> 维护，产品文档只描述产品本身。</div>
        <nav class="docs-pager">
          ${previous ? `<a class="pager-card" href="/${previous}/docs"><span class="small faint">上一个产品</span><strong>${esc(PRODUCT_META[previous].name)} 文档</strong></a>` : '<span></span>'}
          ${next ? `<a class="pager-card right" href="/${next}/docs"><span class="small faint">下一个产品</span><strong>${esc(PRODUCT_META[next].name)} 文档</strong></a>` : '<span></span>'}
        </nav>
      </article>
    </div>`;

    document.title = `${meta.name} 文档 · Infinity.Inc`;

    const tocLinks = [...root.querySelectorAll('[data-toc]')];
    const sections_ = [...root.querySelectorAll('.docs-section')];
    const progress = root.querySelector('#docs-progress-bar');

    const spy = () => {
      const top = root.querySelector('.docs-body').getBoundingClientRect().top;
      let active = sections_[0];
      sections_.forEach((section) => {
        if (section.getBoundingClientRect().top - top <= 80) active = section;
      });
      tocLinks.forEach((link) => link.classList.toggle('active', link.dataset.toc === active.id));
      const body = root.querySelector('.docs-body');
      const total = body.scrollHeight - body.clientHeight;
      const done = total > 0 ? (root.scrollTop || document.documentElement.scrollTop) / total : 0;
      if (progress) progress.style.width = `${Math.min(100, Math.max(0, done * 100))}%`;
    };

    window.addEventListener('scroll', spy, { passive: true });
    spy();

    const search = root.querySelector('#docs-search');
    const hit = root.querySelector('#docs-search-hit');
    if (search) {
      search.addEventListener('input', () => {
        const query = search.value.trim().toLowerCase();
        let count = 0;
        sections_.forEach((section) => {
          const match = !query || section.innerText.toLowerCase().includes(query);
          section.hidden = !match;
          if (match) count += 1;
        });
        if (hit) hit.textContent = query ? `${count} / ${sections_.length} 节命中` : '';
      });
    }

    let expanded = false;
    const expand = root.querySelector('#docs-expand');
    if (expand) {
      expand.addEventListener('click', () => {
        expanded = !expanded;
        root.querySelectorAll('.docs-section').forEach((section) => section.classList.toggle('wide', expanded));
        expand.textContent = expanded ? '恢复悦读宽度' : '全部展开';
      });
    }

    const copyLink = root.querySelector('#docs-link');
    if (copyLink) {
      copyLink.addEventListener('click', () => {
        navigator.clipboard.writeText(location.href)
          .then(() => toast('本页链接已复制', 'ok'))
          .catch(() => toast(location.href, 'ok'));
      });
    }

    root.querySelectorAll('[data-copy-section]').forEach((button) => {
      button.addEventListener('click', () => {
        const section = root.querySelector(`#${button.dataset.copySection}`);
        if (!section) return;
        const text = `${section.querySelector('h2').innerText.trim()}\n\n${section.querySelector('.docs-text').innerText.trim()}`;
        navigator.clipboard.writeText(text).then(() => toast('本节已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
      });
    });

    root.querySelectorAll('.docs-anchor').forEach((anchor) => {
      anchor.addEventListener('click', (event) => {
        event.preventDefault();
        const target = root.querySelector(anchor.getAttribute('href'));
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', anchor.getAttribute('href'));
        toast('链接已更新到地址栏', 'ok');
      });
    });

    if (location.hash) {
      const target = root.querySelector(location.hash);
      if (target) setTimeout(() => target.scrollIntoView({ block: 'start' }), 60);
    }
  };
}

/* -------------------------------------------------------------------- 归档 */

export function archivePage(productId) {
  return async (root) => {
    const meta = PRODUCT_META[productId] || { name: productId };
    const releases = await loadReleases(productId);
    const archived = releases.slice(5);
    root.innerHTML = `
    <div class="mid stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}">← ${esc(meta.name)}</a></div>
      <div class="eyebrow">归档</div>
      <h1>历史版本</h1>
      <div class="card flat">
        ${archived.length
          ? `<table><thead><tr><th>版本</th><th>通道</th><th>发布时间</th><th></th></tr></thead><tbody>
              ${archived.map((release) => `<tr>
                <td class="mono">${esc(release.version)}</td>
                <td>${release.channel === 'beta' ? '<span class="badge warn">beta</span>' : '<span class="badge ok">stable</span>'}</td>
                <td class="muted">${esc(fmtDate(release.published_at))}</td>
                <td><a class="small" href="${esc(release.url)}" target="_blank" rel="noreferrer">发布记录</a></td>
              </tr>`).join('')}
            </tbody></table>`
          : '<div class="empty">暂无归档记录</div>'}
      </div>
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
  return (root) => {
    const meta = PRODUCT_META[productId] || { name: productId };
    const repo = RELEASE_REPO[productId];
    root.innerHTML = `
    <div class="narrow stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}/versions">← 所有版本</a></div>
      <div class="eyebrow">发布</div>
      <h1>发布 ${esc(meta.name)}</h1>
      <div class="card stack">
        <p class="muted small">版本由构建脚本推送：先打包并核对字节数与 SHA-256，再在仓库的 Release 里上传安装包。</p>
        ${repo
          ? `<div class="row wrap">
              <a class="btn primary" href="https://github.com/${repo}/releases/new" target="_blank" rel="noreferrer">新建发布</a>
              <a class="btn" href="https://github.com/${repo}/releases" target="_blank" rel="noreferrer">已有发布</a>
            </div>`
          : '<div class="notice">该产品暂未绑定发布仓库。</div>'}
      </div>
    </div>`;
    document.title = `发布 · ${meta.name}`;
  };
}

/* -------------------------------------------------------------------- 下载 */

function platformOf(name) {
  const text = String(name || '').toLowerCase();
  if (/win|windows/.test(text)) return 'Windows';
  if (/mac|darwin|osx/.test(text)) return 'macOS';
  if (/linux|appimage|\.deb|\.rpm/.test(text)) return 'Linux';
  return '其他';
}

function sizeText(bytes) {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024 * 1024) return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

export function downloadPage(productId) {
  return async (root) => {
    const meta = PRODUCT_META[productId] || { name: productId };
    const repo = RELEASE_REPO[productId];
    const header = (body) => `
      <div class="row"><a class="btn sm ghost" href="/${productId}">← ${esc(meta.name)}</a>
        <span class="spacer"></span>
        <a class="btn sm" href="/${productId}/versions">所有版本</a>
        <a class="btn sm ghost" href="/${productId}/docs">安装文档</a>
      </div>
      <div class="eyebrow">下载</div>
      <h1>${esc(meta.name)}</h1>
      ${body}`;

    root.innerHTML = `<div class="mid stack">${header('<div class="empty">读取发布记录…</div>')}</div>`;
    document.title = `下载 ${meta.name} · Infinity.Inc`;

    if (!repo) {
      root.innerHTML = `<div class="mid stack">${header(`<div class="empty">${esc(meta.name)} 还没有可下载的镜像。发布后会在这里列出文件与校验信息。</div>`)}</div>`;
      return;
    }

    const releases = await loadReleases(productId);
    const latest = releases[0];
    const assets = latest ? latest.assets || [] : [];
    if (!latest) {
      root.innerHTML = `<div class="mid stack">${header('<div class="empty">还没有发布记录</div>')}</div>`;
      return;
    }

    const groups = new Map();
    assets.forEach((asset) => {
      const platform = platformOf(asset.name);
      if (!groups.has(platform)) groups.set(platform, []);
      groups.get(platform).push(asset);
    });

    root.innerHTML = `<div class="mid stack">${header(`
      <p class="lede">${esc(latest.version)} · ${latest.channel === 'beta' ? '预览版' : '正式版'} · ${esc(fmtDate(latest.published_at))}</p>
      ${assets.length ? `<div class="stack">
        ${Array.from(groups.entries()).map(([platform, list]) => `<div class="card">
          <h3>${esc(platform)}</h3>
          <table><thead><tr><th>文件</th><th class="num">大小</th><th></th></tr></thead><tbody>
            ${list.map((asset) => `<tr>
              <td class="mono small">${esc(asset.name)}</td>
              <td class="num muted small">${sizeText(asset.size)}</td>
              <td class="num"><a class="btn sm primary" href="/${productId}/download/thank?asset=${encodeURIComponent(asset.name)}">下载</a></td>
            </tr>`).join('')}
          </tbody></table>
        </div>`).join('')}
      </div>` : '<div class="empty">这个版本没有附带文件</div>'}
      <div class="notice">文件由 GitHub Releases 直接提供。校验值与发布说明在版本记录里。</div>
    `)}</div>`;
  };
}

export function thankPage(productId) {
  return async (root, context) => {
    const meta = PRODUCT_META[productId] || { name: productId };
    const assetName = context.query.get('asset') || '';
    root.innerHTML = `
    <div class="narrow stack">
      <div class="row"><a class="btn sm ghost" href="/${productId}/download">← 下载</a></div>
      <div class="eyebrow">下载</div>
      <h1>${esc(meta.name)}</h1>
      <div class="card stack" id="thank-body"><div class="small faint">准备下载…</div></div>
    </div>`;
    document.title = `下载 ${meta.name} · Infinity.Inc`;

    const body = root.querySelector('#thank-body');
    const repo = RELEASE_REPO[productId];
    if (!repo) {
      body.innerHTML = '<div class="empty">还没有可下载的文件</div>';
      return;
    }
    const releases = await loadReleases(productId);
    const latest = releases[0];
    if (!latest || !(latest.assets || []).length) {
      body.innerHTML = '<div class="empty">当前没有可下载的文件</div>';
      return;
    }
    const asset = latest.assets.find((item) => item.name === assetName) || latest.assets[0];
    const url = asset.browser_download_url || asset.url || '';
    body.innerHTML = `
      <div class="row"><span class="badge">${esc(latest.version)}</span><span class="small faint">${esc(fmtDate(latest.published_at))}</span></div>
      <div class="mono small" style="word-break:break-all">${esc(asset.name)}</div>
      <div class="small faint">${sizeText(asset.size)}</div>
      <div class="notice">下载会自动开始；如果浏览器拦截，点下面的按钮。</div>
      <div class="row wrap">
        <a class="btn primary" href="${esc(url)}" rel="noreferrer">开始下载</a>
        <a class="btn ghost" href="/${productId}/versions">版本记录</a>
        <a class="btn ghost" href="/${productId}/docs">安装文档</a>
      </div>`;
    if (url) setTimeout(() => { location.href = url; }, 600);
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
      <div class="notice">付费规格需要绑定银行卡并完成支付后生效。</div>
    </div>`;
    document.title = `${productName(product)} 订阅 · Infinity.Inc`;
  };
}

function productName(product) {
  return { mail: 'Infinity Mail', studio: 'Infinity Studio', ai: 'InfinityAI' }[product] || 'Infinity';
}

export function payPage(product) {
  return async (root, context) => {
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
        </dl>
        <div class="row wrap">
          <button class="btn sm" data-cycle="monthly" id="c-monthly">连续包月</button>
          <button class="btn sm" data-cycle="yearly" id="c-yearly">连续包年</button>
        </div>
        <hr>
        <div id="card-section"><div class="small faint">读取支付方式…</div></div>
        <div class="row"><button class="btn primary" id="pay">支付并订阅</button><span class="small faint" id="pay-state"></span></div>
        <div class="row wrap"><input id="redeem-code" placeholder="兑换码" style="flex:1;min-width:180px"><button class="btn" id="redeem-go">用兑换码开通</button></div>
        <div class="small faint" id="redeem-state"></div>
      </div>
    </div>`;
    document.title = '确认订单 · Infinity.Inc';

    const cardHost = root.querySelector('#card-section');
    const payState = root.querySelector('#pay-state');

    const redeemState = root.querySelector('#redeem-state');
    root.querySelector('#redeem-go').addEventListener('click', async (event) => {
      const code = root.querySelector('#redeem-code').value.trim();
      if (!code) { redeemState.textContent = '请输入兑换码'; return; }
      await busy(event.currentTarget, async () => {
        const response = await api('/api/billing/redeem', { method: 'POST', body: { code, product } }).catch((error) => error);
        if (!response || !response.ok) {
          redeemState.textContent = (response && response.data && response.data.message) || '兑换失败';
          return;
        }
        await refreshSession();
        redeemState.textContent = '已开通';
        navigate(`/${product}/subscribe/finish?plan=${encodeURIComponent(plan)}`);
      });
    });
    let card = null;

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

    const paintCard = () => {
      if (card) {
        cardHost.innerHTML = `<div class="stack" style="gap:8px">
          <div class="row"><span class="badge ok">已绑定</span><span class="mono">${esc(card.brand)} ···· ${esc(card.last4)}</span><span class="faint small">${esc(card.expiry)}</span><span class="spacer"></span><button class="btn sm" id="change-card">更换</button></div>
          <label class="switch"><input type="checkbox" id="payg"><span class="track"></span><span>按量付费</span></label>
        </div>`;
        cardHost.querySelector('#change-card').addEventListener('click', () => { card = null; paintCard(); });
        const payg = cardHost.querySelector('#payg');
        payg.checked = Boolean(context.user.billing && context.user.billing.pay_as_you_go);
        payg.addEventListener('change', async () => {
          const result = await api('/api/billing/payg', { method: 'POST', body: { enabled: payg.checked } }).catch(() => null);
          if (!result || !result.ok) { payg.checked = !payg.checked; toast(result && result.data ? result.data.message : '设置失败', 'bad'); return; }
          toast(payg.checked ? '已开启按量付费' : '已关闭按量付费', 'ok');
          const { refreshSession } = await import('../core.js');
          await refreshSession();
        });
        return;
      }
      cardHost.innerHTML = `<form class="stack" id="card-form" style="gap:8px">
        <div class="row" style="justify-content:space-between"><strong>银行卡</strong><span class="small faint">仅保存后四位</span></div>
        <label class="field"><span class="required">卡号</span><input name="number" inputmode="numeric" autocomplete="cc-number"></label>
        <div class="grid cols-2">
          <label class="field"><span class="required">有效期</span><input name="expiry" inputmode="numeric" autocomplete="cc-exp"></label>
          <label class="field"><span class="required">安全码</span><input name="cvc" inputmode="numeric" autocomplete="cc-csc"></label>
        </div>
        <label class="field"><span>持卡人</span><input name="name" autocomplete="cc-name"></label>
        <div class="row"><button class="btn primary" type="submit">绑定银行卡</button></div>
      </form>`;
      cardHost.querySelector('#card-form').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        await busy(form.querySelector('button[type=submit]'), async () => {
          const result = await api('/api/billing/card', {
            method: 'POST',
            body: { number: data.get('number'), expiry: data.get('expiry'), cvc: data.get('cvc'), name: data.get('name') },
          }).catch(() => null);
          if (!result || !result.ok) { toast(result && result.data ? result.data.message : '绑定失败', 'bad'); return; }
          card = result.data.card;
          context.user.billing = { card, pay_as_you_go: false, overage: 0 };
          const { refreshSession } = await import('../core.js');
          await refreshSession();
          toast('银行卡已绑定', 'ok');
          paintCard();
        });
      });
    };

    const billing = await api('/api/billing').catch(() => null);
    card = billing && billing.ok ? billing.data.card : null;
    paintCard();

    root.querySelector('#pay').addEventListener('click', async (event) => {
      await busy(event.currentTarget, async () => {
        if (plan !== 'free' && !card) { toast('先绑定银行卡', 'bad'); return; }
        if (plan !== 'free') {
          payState.textContent = '创建订单…';
          const checkout = await api('/api/billing/checkout', { method: 'POST', body: { product, plan, cycle } }).catch(() => null);
          if (!checkout || !checkout.ok) { toast(checkout && checkout.data ? checkout.data.message : '下单失败', 'bad'); payState.textContent = ''; return; }
          payState.textContent = '支付中…';
          const paid = await api('/api/billing/pay', { method: 'POST', body: { order: checkout.data.order.id } }).catch(() => null);
          if (!paid || !paid.ok) { toast(paid && paid.data ? paid.data.message : '支付失败', 'bad'); payState.textContent = ''; return; }
        }
        const result = await api('/api/billing/subscribe', { method: 'POST', body: { product, plan, cycle } }).catch(() => null);
        if (!result || !result.ok) { toast(result && result.data ? result.data.message : '订阅失败', 'bad'); payState.textContent = ''; return; }
        const { refreshSession } = await import('../core.js');
        await refreshSession();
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
      // 所有产品共用同一个会话，退出后整页重启，避免别的产品页残留登录态。
      location.replace('/');
    });
  });
}
