// Arc Cloud：主页、文档、控制台与按量付费。

import { api, esc, navigate, toast, busy, sectionHead } from '../core.js';

export const ARC_SERVICES = [
  { id: 'credit', name: 'Credits', full: '—', price: '2.837 / 点', desc: 'Arc Cloud 的点数，持有点数时优先抵扣。', regions: true },
  { id: 'kv', name: 'KV', full: 'KV Cache', price: '0.583 / GB / 小时', desc: '超高速键值缓存，可设置保留时间，读 150 GB/s、写 50 GB/s。', regions: true },
  { id: 'wkr', name: 'Worker', full: 'Worker', price: '0.736 / RAMGB / msCPU / StrGB', desc: '全自动工作机器，可以把其他服务当作工具调用。', regions: true },
  { id: 'sto-1', name: 'S1', full: 'Storage1', price: '10.252 / GB / 天', desc: '最快的对象存储，读 125 GB/s、写 35 GB/s。', regions: true },
  { id: 'sto-2', name: 'S2', full: 'Storage2', price: '7.884 / GB / 天', desc: '极快的对象存储，读 75 GB/s、写 20 GB/s。', regions: true },
  { id: 'sto-3', name: 'S3', full: 'Storage3', price: '1.792 / GB / 天', desc: '快速的对象存储，读 15 GB/s、写 5 GB/s。', regions: true },
  { id: 'sto-4', name: 'S4', full: 'Storage4', price: '0.018 / GB / 天', desc: '冷数据对象存储，读 1 GB/s、写 300 MB/s。', regions: true },
  { id: 'cdn', name: 'CDN', full: 'CDN', price: 'HTTP 1.783 / 条 / 月 · HTTPS 5.956 / 条 / 月 · 下行 0.378 / TB', desc: '对象 CDN，支持 HTTP 与 HTTPS，单条下行 50 GB/s。', regions: true },
  { id: 'pages', name: 'Pages', full: 'Pages', price: '2.387 / 根页 / 月 · 0.926 / 子页 / 月', desc: '静态页面托管，通过全球节点快速访问。', regions: true },
  { id: 'server', name: 'Server', full: 'Server', price: '19.227 / RAMGB / Core / VRAMGB / GPUTFL / StrGB / 小时', desc: '带内网 tunnel 转发到自己的 Pages，不额外计费。', regions: true },
  { id: 'captcha', name: 'CAPTCHA', full: 'CAPTCHA', price: '0.017 / 次请求', desc: '人机验证。', regions: true },
  { id: 'ddos-prot', name: 'DDoS Protect', full: 'DDoS Protect', price: '139.012 / 十亿请求 · 0.176 / TB 流量', desc: 'DDoS 防护。', regions: true },
  { id: 'tnl', name: 'Tunnel', full: 'Tunnel', price: '每条免费 · 下行 0.039 / GB · 上行 0.296 / GB', desc: '本地端口转发。', regions: true },
  { id: 'redir', name: 'Redirect', full: 'Redirect', price: '0.017 / 次请求', desc: '自动与批量重定向。', regions: true },
  { id: 'bsi', name: 'BSI', full: 'Browser Saft-visit Isolation', price: '下行 0.929 / GB · 上行 5.243 / GB', desc: '运行在云端的浏览器隔离。', regions: true },
  { id: 'str-forw', name: 'SF', full: 'Stream Forward', price: '12.7 / TB', desc: '流式转发。', regions: false },
  { id: 'vid-host', name: 'VH', full: 'Video Host', price: '按用量结算', desc: '视频托管。', regions: true },
  { id: 'img-host', name: 'IH', full: 'Image Host', price: '按用量结算', desc: '图片托管。', regions: true },
  { id: 'file-host', name: 'FH', full: 'File Host', price: '按用量结算', desc: '文件托管。', regions: true },
  { id: 'cloud-hardware', name: 'CH', full: 'Cloud Hardware', price: '按用量结算', desc: '云端硬件。', regions: true },
];

const REGION_TEXT = '中国非大陆地区、南美洲、非洲、德国、加拿大';

const ORG_DOMAIN = 'arc-cloud.github.io';

const SERVICE_SITES = {
  credit: `https://${ORG_DOMAIN}`,
  kv: 'https://kv-arc.github.io',
  wkr: 'https://worker-arc.github.io',
  'sto-1': 'https://storage-arc.github.io',
  'sto-2': 'https://storage-arc.github.io',
  'sto-3': 'https://storage-arc.github.io',
  'sto-4': 'https://storage-arc.github.io',
  cdn: 'https://cdn-arc.github.io',
  pages: 'https://page-arc.github.io',
  server: 'https://server-arc.github.io',
  captcha: 'https://captcha-arc.github.io',
  'ddos-prot': 'https://ddos-arc.github.io',
  tnl: 'https://tunnel-arc.github.io',
  redir: 'https://redirect-arc.github.io',
  bsi: 'https://bsi-arc.github.io',
  'str-forw': 'https://stream-arc.github.io',
  'vid-host': 'https://video-arc.github.io',
  'img-host': 'https://image-arc.github.io',
  'file-host': 'https://file-arc.github.io',
  'cloud-hardware': 'https://hardware-arc.github.io',
};

function servicesTable() {
  return `<div class="card" style="padding:0;overflow:hidden">
    <table>
      <thead><tr><th>服务</th><th>全名</th><th>按量付费</th><th>说明</th><th>不支持地区</th></tr></thead>
      <tbody>
        ${ARC_SERVICES.map((service) => `<tr>
          <td>${SERVICE_SITES[service.id]
            ? `<a href="${esc(SERVICE_SITES[service.id])}" target="_blank" rel="noreferrer"><strong>${esc(service.name)}</strong></a>`
            : `<strong>${esc(service.name)}</strong>`}<div class="small faint mono">${esc(service.id)}</div></td>
          <td class="small muted">${esc(service.full)}</td>
          <td class="small">${esc(service.price)}</td>
          <td class="small muted">${esc(service.desc)}</td>
          <td class="small faint">${service.regions ? esc(REGION_TEXT) : '无'}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </div>
  <div class="notice">M = 1,000,000，K = 1,000；R 读取，W 写入，Re 请求，D 下行，U 上行，L 流量，TFL 算力（1 TFL ≈ 1 × RTX5090），Str 存储。</div>`;
}

export function arcHome(root) {
  root.innerHTML = `
  <section class="hero">
    <div class="eyebrow">Arc Cloud</div>
    <h1>二十项服务，<span class="gradient-text">按量结算</span>。</h1>
    <p class="lede">点数、缓存、工作机器、对象存储、CDN、页面托管与转发，全部在同一条计费线上。</p>
    <div class="hero-actions">
      <a class="btn primary" href="/arc/console">打开控制台</a>
      <a class="btn" href="/arc/docs">查看文档</a>
      <a class="btn ghost" href="/arc/subscribe">计费方式</a>
      <a class="btn ghost" href="https://arc-cloud.github.io" target="_blank" rel="noreferrer">arc-cloud.github.io</a>
    </div>
    <div class="stat-row">
      <div class="stat"><div class="v">20</div><div class="k">服务</div></div>
      <div class="stat"><div class="v">4</div><div class="k">存储层级</div></div>
      <div class="stat"><div class="v">按量</div><div class="k">计费</div></div>
    </div>
  </section>
  <section class="section">
    ${sectionHead('服务与价格', '')}
    ${servicesTable()}
  </section>`;
  document.title = 'Arc Cloud · Infinity.Inc';
}

export function arcDocs(root) {
  root.innerHTML = `
  <div class="mid stack">
    <div class="row"><a class="btn sm ghost" href="/arc">← Arc Cloud</a></div>
    <div class="eyebrow">文档</div>
    <h1>Arc Cloud 接入</h1>
    <div class="card stack">
      <h3>开通</h3>
      <p class="small muted" style="margin:0">登录后进入控制台，绑定银行卡并开启按量付费，即可调用全部服务。</p>
      <div class="row"><a class="btn primary sm" href="/arc/console">打开控制台</a><a class="btn sm" href="/arc/console/docs">控制台文档</a></div>
    </div>
    <div class="card stack">
      <h3>计费</h3>
      <p class="small muted" style="margin:0">每条服务按自己的单位结算：存储按 GB 每日，缓存按 GB 每小时，请求与流量按次或按 TB。点数存在时优先抵扣点数。</p>
    </div>
    <div class="card stack">
      <h3>区域</h3>
      <p class="small muted" style="margin:0">除 Stream Forward 外，其余服务不支持 ${esc(REGION_TEXT)}。</p>
    </div>
    ${sectionHead('服务清单', '')}
    ${servicesTable()}
  </div>`;
  document.title = 'Arc Cloud 文档 · Infinity.Inc';
}

export function arcSubscribe(root, context) {
  root.innerHTML = `
  <div class="mid stack">
    <div class="row"><a class="btn sm ghost" href="/arc">← Arc Cloud</a></div>
    <div class="eyebrow">计费</div>
    <h1>Arc Cloud 计费</h1>
    <p class="lede">Arc Cloud 按用量结算，不开订阅也能用；开启按量付费需要先绑定银行卡。</p>
    <div class="grid cols-2">
      <div class="card stack">
        <h3>按量付费</h3>
        <div class="small muted">每条服务按自己的单位计费，用量在控制台里查看。</div>
        <a class="btn primary sm" href="/arc/subscribe/pay">开启按量付费</a>
      </div>
      <div class="card stack">
        <h3>控制台</h3>
        <div class="small muted">查看服务、用量与结算记录。</div>
        <a class="btn sm" href="/arc/console">打开控制台</a>
      </div>
    </div>
    ${sectionHead('服务价格', '')}
    ${servicesTable()}
  </div>`;
  document.title = 'Arc Cloud 计费 · Infinity.Inc';
}

export async function arcPay(root, context) {
  if (!context.user) {
    root.innerHTML = `<div class="narrow stack"><div class="empty">开启按量付费前需要登录。<div style="margin-top:14px"><a class="btn primary" href="/arc/console/login?redirect=${encodeURIComponent('/arc/subscribe/pay')}">去登录</a></div></div></div>`;
    return;
  }
  const user = context.user;
  const card = user.billing && user.billing.card;
  const enabled = Boolean(user.billing && user.billing.payAsYouGo);
  root.innerHTML = `
  <div class="narrow stack">
    <div class="row"><a class="btn sm ghost" href="/arc/subscribe">← 计费</a></div>
    <div class="eyebrow">按量付费</div>
    <h1>开启按量付费</h1>
    <div class="card stack">
      <dl class="kv">
        <dt>账号</dt><dd class="mono">${esc(user.username)}</dd>
        <dt>银行卡</dt><dd>${card ? `${esc(card.brand)} · ${esc(card.last4)}` : '<span class="badge warn">未绑定</span>'}</dd>
        <dt>状态</dt><dd>${enabled ? '<span class="badge ok">已开启</span>' : '<span class="badge">未开启</span>'}</dd>
      </dl>
      ${card ? '' : '<div class="notice bad">按量付费强制绑卡：请先在账户设置里绑定银行卡。</div>'}
      <div class="row">
        <button class="btn primary" id="arc-payg" ${card ? '' : 'disabled'}>${enabled ? '关闭按量付费' : '开启按量付费'}</button>
        <a class="btn ghost" href="/account/settings">账户设置</a>
      </div>
    </div>
  </div>`;
  document.title = 'Arc Cloud 按量付费 · Infinity.Inc';
  root.querySelector('#arc-payg').addEventListener('click', async (event) => {
    await busy(event.currentTarget, async () => {
      const response = await api('/api/billing/payg', { method: 'POST', body: { enabled: !enabled } });
      if (!response.ok) { toast(response.message || '操作失败', 'bad'); return; }
      toast(!enabled ? '已开启按量付费' : '已关闭按量付费', 'ok');
      navigate('/arc/subscribe/finish');
    });
  });
}

export function arcFinish(root) {
  root.innerHTML = `
  <div class="narrow stack center" style="padding:50px 0">
    <div style="font-size:44px">✓</div>
    <h1 style="margin:0">按量付费已更新</h1>
    <p class="lede" style="margin:0 auto">结算状态已保存，控制台会按实际用量计费。</p>
    <div class="row" style="justify-content:center;margin-top:10px">
      <a class="btn primary" href="/arc/console">打开控制台</a>
      <a class="btn" href="/arc">返回 Arc Cloud</a>
    </div>
  </div>`;
  document.title = 'Arc Cloud · Infinity.Inc';
}

export async function arcConsole(root, context) {
  const user = context.user;
  if (!user) {
    root.innerHTML = `
    <div class="narrow stack center" style="padding:60px 0">
      <div class="eyebrow">控制台</div>
      <h1 style="margin:0">Arc Cloud 控制台</h1>
      <p class="lede" style="margin:0 auto">登录后查看服务、用量与结算。</p>
      <div class="row" style="justify-content:center">
        <a class="btn primary" href="/arc/console/login?redirect=${encodeURIComponent('/arc/console')}">登录</a>
        <a class="btn" href="/arc/console/signup">创建账号</a>
      </div>
    </div>`;
    document.title = 'Arc Cloud 控制台 · Infinity.Inc';
    return;
  }
  const billing = user.billing || {};
  const card = billing.card;
  const enabled = Boolean(billing.payAsYouGo);
  root.innerHTML = `
  <div class="console-shell">
    <aside class="console-nav">
      <div class="row" style="padding:6px 8px"><strong>Arc Cloud</strong></div>
      <button class="active" type="button">概览</button>
      <a class="btn sm block" href="/arc/console/docs">文档</a>
      <a class="btn sm block" href="/arc/subscribe">计费</a>
      <a class="btn sm block" href="/account">账户</a>
    </aside>
    <div class="console-main">
      <div class="console-head row">
        <h1 style="margin:0;font-size:20px">控制台</h1>
        <span class="spacer"></span>
        <span class="badge ${enabled ? 'ok' : ''}">${enabled ? '按量付费已开启' : '按量付费未开启'}</span>
      </div>
      <div class="grid cols-3">
        <div class="card tight"><div class="small muted">账号</div><div class="mono" style="margin-top:6px">${esc(user.username)}</div></div>
        <div class="card tight"><div class="small muted">银行卡</div><div style="margin-top:6px">${card ? `${esc(card.brand)} · ${esc(card.last4)}` : '<span class="badge warn">未绑定</span>'}</div></div>
        <div class="card tight"><div class="small muted">服务</div><div style="margin-top:6px">${ARC_SERVICES.length} 项</div></div>
      </div>
      <div class="card stack">
        <div class="row"><h3 style="margin:0">按量付费</h3><span class="spacer"></span>
          <a class="btn sm" href="/arc/subscribe/pay">${enabled ? '管理' : '开启'}</a></div>
        <div class="small muted">开启后按实际用量结算；未绑定银行卡时不能开启。</div>
      </div>
      <div class="card stack" id="instances-card">
        <div class="row"><h3 style="margin:0">实例</h3><span class="spacer"></span><span class="small faint" id="instance-count"></span></div>
        <form class="grid cols-3" id="instance-form">
          <label class="field"><span>服务</span><select name="service">${ARC_SERVICES.map((item) => `<option value="${item.id}">${esc(item.full)}</option>`).join('')}</select></label>
          <label class="field"><span>名称</span><input name="name" placeholder="my-worker" required minlength="2" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9-]{1,39}"></label>
          <label class="field"><span>区域</span><select name="region">${ARC_REGIONS.map((item) => `<option value="${item}">${esc(item)}</option>`).join('')}</select></label>
          <div class="row" style="grid-column:1/-1"><button class="btn primary sm" type="submit">创建实例</button><span class="small faint" id="instance-state"></span></div>
        </form>
        <div id="instance-list"></div>
      </div>
      ${sectionHead('服务', '')}
      ${servicesTable()}
    </div>
  </div>`;
  document.title = 'Arc Cloud 控制台 · Infinity.Inc';
  paintInstances(root);
}

const ARC_REGIONS = ['cn-hk', 'sg', 'jp', 'de', 'ca', 'sa', 'af'];

async function paintInstances(root) {
  const list = root.querySelector('#instance-list');
  const count = root.querySelector('#instance-count');
  const state = root.querySelector('#instance-state');
  const form = root.querySelector('#instance-form');
  if (!list) return;
  const render = (instances) => {
    count.textContent = `${instances.length} 个`;
    if (!instances.length) {
      list.innerHTML = '<div class="empty">还没有实例</div>';
      return;
    }
    list.innerHTML = `<table><thead><tr><th>名称</th><th>服务</th><th>区域</th><th>密钥</th><th></th></tr></thead><tbody>
      ${instances.map((item) => `<tr data-id="${esc(item.id)}">
        <td class="mono">${esc(item.name)}</td>
        <td>${esc(item.service)}</td>
        <td>${esc(item.region)}</td>
        <td class="mono small">${esc(item.key.slice(0, 8))}…<button class="btn sm ghost" data-act="copy">复制</button></td>
        <td class="row"><button class="btn sm" data-act="rotate">轮换</button><button class="btn sm ghost" data-act="delete">删除</button></td>
      </tr>`).join('')}
    </tbody></table>`;
    list.querySelectorAll('tr[data-id]').forEach((row) => {
      const id = row.dataset.id;
      const entry = instances.find((item) => item.id === id);
      row.querySelector('[data-act=copy]').addEventListener('click', async () => {
        await navigator.clipboard.writeText(entry.key).then(() => toast('密钥已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
      });
      row.querySelector('[data-act=rotate]').addEventListener('click', async (event) => {
        await busy(event.currentTarget, async () => {
          const response = await api(`/api/arc/instances/${id}/rotate?product=arc`, { method: 'POST' });
          if (!response.ok) { toast((response.data && response.data.message) || '轮换失败', 'bad'); return; }
          toast('密钥已轮换', 'ok');
          load();
        });
      });
      row.querySelector('[data-act=delete]').addEventListener('click', async (event) => {
        await busy(event.currentTarget, async () => {
          const response = await api(`/api/arc/instances/${id}?product=arc`, { method: 'DELETE' });
          if (!response.ok) { toast((response.data && response.data.message) || '删除失败', 'bad'); return; }
          toast('实例已删除', 'ok');
          load();
        });
      });
    });
  };
  const load = async () => {
    const response = await api('/api/arc/instances?product=arc');
    render(response.ok && response.data && Array.isArray(response.data.instances) ? response.data.instances : []);
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    await busy(form.querySelector('button[type=submit]'), async () => {
      const response = await api('/api/arc/instances', {
        method: 'POST',
        body: { product: 'arc', service: data.get('service'), name: String(data.get('name') || '').trim(), region: data.get('region') },
      });
      if (!response.ok) {
        state.textContent = (response.data && response.data.message) || '创建失败';
        return;
      }
      state.textContent = '';
      form.reset();
      load();
    });
  });
  load();
}

export function arcConsoleDocs(root) {
  root.innerHTML = `
  <div class="console-shell">
    <aside class="console-nav">
      <div class="row" style="padding:6px 8px"><strong>Arc Cloud</strong></div>
      <a class="btn sm block" href="/arc/console">概览</a>
      <button class="active" type="button">文档</button>
      <a class="btn sm block" href="/arc/subscribe">计费</a>
    </aside>
    <div class="console-main">
      <div class="console-head"><h1 style="margin:0;font-size:20px">文档</h1></div>
      <div class="card stack">
        <h3>调用方式</h3>
        <p class="small muted" style="margin:0">在控制台开启按量付费后，用账号凭据调用各项服务；每条服务使用自己的端点与单位。</p>
      </div>
      <div class="card stack">
        <h3>区域</h3>
        <p class="small muted" style="margin:0">除 Stream Forward 外，其余服务不支持 ${esc(REGION_TEXT)}。</p>
      </div>
      ${sectionHead('服务', '')}
      ${servicesTable()}
    </div>
  </div>`;
  document.title = 'Arc Cloud 控制台文档 · Infinity.Inc';
}
