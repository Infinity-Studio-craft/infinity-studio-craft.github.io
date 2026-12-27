import { esc } from '../core.js';

const MANIFEST_URL = '/api/video/manifest';

async function loadManifest() {
  try {
    const response = await fetch(MANIFEST_URL, { cache: 'no-store' });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function tabbar(active) {
  const tabs = [
    ['home', '/infinityvideo', '首页'],
    ['ranking', '/infinityvideo/ranking', '热门'],
    ['live', '/infinityvideo/live', '直播'],
    ['collections', '/infinityvideo/collections', '合集'],
    ['history', '/infinityvideo/history', '历史'],
  ];
  return '<nav class="video-tabbar">' + tabs.map(([key, href, label]) => `<a class="video-tab${active === key ? ' active' : ''}" href="${href}">${label}</a>`).join('') + '</nav>';
}

function card(video) {
  const cover = video.cover ? (String(video.cover).startsWith('http') ? video.cover : 'https://i0.hdslb.com/bfs/archive/' + video.cover) : '';
  return `<a class="video-tile yt-card" href="/infinityvideo/video/${encodeURIComponent(video.id)}">
    <div class="video-tile-frame">${cover ? `<img class="video-tile-cover" alt="" src="${esc(cover)}" onerror="this.style.display='none'">` : '<span class="video-tile-play">▶</span>'}
      ${video.live === true ? '<span class="video-live-badge">LIVE</span>' : ''}</div>
    <div class="video-tile-row"><span class="video-tile-avatar">${esc((video.author || 'I').slice(0, 1).toUpperCase())}</span>
      <div class="video-tile-body"><div class="video-tile-title">${esc(video.title || '未命名视频')}</div>
        <div class="small faint">${esc(video.author || '')}</div>
        <div class="small faint">${video.views ? video.views + ' 次观看' : '尚无观看'}</div></div></div>
  </a>`;
}

export async function videoRanking(root) {
  document.body.dataset.shell = 'video';
  root.innerHTML = `<div class="video-home">
    ${tabbar('ranking')}
    <header class="video-home-head"><div><div class="eyebrow">InfinityVideo</div><h1>热门</h1><p class="small muted">按观看次数排序的榜单。</p></div></header>
    <div id="rank-list" class="rank-list"><div class="small faint">正在读取榜单…</div></div>
  </div>`;
  document.title = '热门 · InfinityVideo';
  const host = root.querySelector('#rank-list');
  const manifest = await loadManifest();
  const list = ((manifest && (manifest.videos || manifest.items)) || [])
    .slice()
    .sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0) || (Number(b.at) || 0) - (Number(a.at) || 0));
  if (!list.length) {
    host.innerHTML = '<div class="card stack vd-empty"><strong>榜单还是空的</strong><div class="small faint">有视频并产生观看后这里会出现。</div></div>';
    return;
  }
  host.innerHTML = list.map((video, index) => `<a class="rank-item" href="/infinityvideo/video/${encodeURIComponent(video.id)}">
    <span class="rank-no${index < 3 ? ' top' : ''}">${index + 1}</span>
    <span class="rank-title">${esc(video.title || '未命名视频')}</span>
    <span class="small faint">${esc(video.author || '')}</span>
    <span class="small faint">${video.views ? video.views + ' 次观看' : '尚无观看'}</span>
  </a>`).join('');
}

export async function videoSearch(root, context) {
  document.body.dataset.shell = 'video';
  root.innerHTML = `<div class="video-home">
    ${tabbar('')}
    <header class="video-home-head"><div><div class="eyebrow">InfinityVideo</div><h1>搜索</h1></div></header>
    <div class="row" style="gap:8px;margin-bottom:12px">
      <input id="search-input" class="input" placeholder="搜索视频、UP 主或合集" style="max-width:420px">
      <select id="search-order" class="input" style="max-width:140px"><option value="new">最新</option><option value="views">最多播放</option></select>
    </div>
    <div id="search-grid" class="video-grid"><div class="small faint">输入关键词开始搜索</div></div>
  </div>`;
  document.title = '搜索 · InfinityVideo';
  const input = root.querySelector('#search-input');
  const order = root.querySelector('#search-order');
  const grid = root.querySelector('#search-grid');
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const query = String(new URLSearchParams(location.search).get('q') || '');
  if (input) input.value = query;
  const paint = () => {
    const keyword = String(input && input.value || '').trim().toLowerCase();
    if (!keyword) {
      grid.innerHTML = '<div class="small faint">输入关键词开始搜索</div>';
      return;
    }
    let items = list.filter((item) => [item.title, item.author, item.collection, item.bvid].some((field) => String(field || '').toLowerCase().includes(keyword)));
    items = order && order.value === 'views'
      ? items.slice().sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0))
      : items.slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
    grid.innerHTML = items.length ? items.map(card).join('') : '<div class="small faint">没有找到匹配的视频</div>';
  };
  if (input) input.addEventListener('input', paint);
  if (order) order.addEventListener('change', paint);
  paint();
}
