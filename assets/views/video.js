// InfinityVideo 视频页：/infinityvideo/video/<id>，播放器：/infinityvideo/video/player/<id> → 302 到播放域名。

import { esc, toast } from '../core.js';

const MANIFEST_URL = '/api/video/manifest';
const PLAYER_ORIGIN = 'https://infinity-video.pages.dev';

export function videoPlayer(root, context) {
  document.body.dataset.shell = 'video';
  const id = String((context.params && context.params.id) || '');
  const target = `${PLAYER_ORIGIN}/player/${encodeURIComponent(id)}`;
  root.innerHTML = `<div class="mid stack center" style="padding:60px 0">
    <div class="small faint">正在打开播放器…</div>
    <a class="btn sm" href="${esc(target)}">继续</a>
  </div>`;
  location.replace(target);
}

async function loadManifest() {
  try {
    const response = await fetch(MANIFEST_URL, { cache: 'no-store' });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function bilibiliEmbed(bvid, page) {
  const p = Number(page) > 1 ? `&page=${Number(page)}` : '';
  return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&autoplay=0&high_quality=1${p}`;
}

export async function videoPage(root, context) {
  document.body.dataset.shell = 'video';
  const id = String((context.params && context.params.id) || '');
  const authorId = id.includes('-') ? id.slice(id.lastIndexOf('-') + 1) : '';
  root.innerHTML = `<div class="mid stack" style="padding:24px 0">
    <div class="small faint">正在读取视频信息…</div>
  </div>`;
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const video = list.find((item) => item.id === id) || null;
  if (!video) {
    root.innerHTML = `<div class="mid stack center" style="padding:60px 0">
      <div class="eyebrow">InfinityVideo</div>
      <h1 style="margin:0;font-size:22px">找不到这个视频</h1>
      <p class="small faint">ID <span class="mono">${esc(id)}</span> 不在清单里，或清单暂时不可达。</p>
      <div class="row" style="justify-content:center"><a class="btn sm" href="/services/video">返回视频列表</a></div>
    </div>`;
    return;
  }
  const isBili = String(video.source || '').toLowerCase() === 'bilibili' || Boolean(video.bvid);
  const playerUrl = `${PLAYER_ORIGIN}/player/${encodeURIComponent(id)}`;
  root.innerHTML = `<div class="video-page">
    <div class="video-stage">
      ${isBili ? `<iframe src="${esc(bilibiliEmbed(video.bvid, video.page))}" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" frameborder="0" scrolling="no"></iframe>` : `<video id="video-native" controls playsinline preload="metadata" style="width:100%;height:100%;background:#000"><source src="${esc(video.url)}"></video>`}
    </div>
    <div class="video-meta">
      <h1>${esc(video.title || '未命名视频')}</h1>
      <div class="small faint">${esc(video.author || '')}${authorId ? ` · ${esc(authorId)}` : ''}${video.at ? ` · ${esc(new Date(video.at).toLocaleString('zh-CN'))}` : ''}</div>
      <div class="row wrap" style="margin-top:10px">
        <button class="btn sm" id="copy-link">复制视频链接</button>
        <a class="btn sm ghost" href="${esc(playerUrl)}" target="_blank" rel="noreferrer">独立播放器</a>
        ${isBili ? `<a class="btn sm ghost" href="https://www.bilibili.com/video/${esc(video.bvid)}" target="_blank" rel="noreferrer">在 B 站打开</a>` : ''}
      </div>
    </div>
  </div>`;
  document.title = `${video.title || 'InfinityVideo'} · Infinity.Inc`;
  const copy = root.querySelector('#copy-link');
  if (copy) {
    copy.addEventListener('click', () => {
      navigator.clipboard.writeText(location.href).then(() => toast('链接已复制', 'ok')).catch(() => toast(location.href, 'ok'));
    });
  }
}

export async function videoHome(root, context) {
  document.body.dataset.shell = 'video';
  const user = context && context.user;
  root.innerHTML = `<div class="video-topbar"><a class="vb-brand" href="/infinityvideo"><span class="brand-mark">◭</span>InfinityVideo</a><div class="vb-search"><input id="vb-query" placeholder="搜索视频"></div><div class="vb-actions"><a class="btn sm" href="/services/video">发布</a><a class="btn sm ghost" href="/">门户</a></div></div><div class="video-home">
    <header class="video-home-head">
      <div>
        <div class="eyebrow">InfinityVideo</div>
        <h1>视频</h1>
        <p class="small muted">发布、播放与统计；支持直链与 B 站来源。</p>
      </div>
      <div class="row"><a class="btn sm" href="/services/video">发布与管理</a><a class="btn sm ghost" href="/infinityvideo/video/player/">播放器</a></div>
    </header>
    <div id="video-home-grid" class="video-grid"><div class="small faint">正在读取清单…</div></div>
  </div>`;
  document.title = 'InfinityVideo · Infinity.Inc';
  const grid = root.querySelector('#video-home-grid');
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  if (!list.length) {
    grid.innerHTML = `<div class="card stack vd-empty">
      <strong>还没有视频</strong>
      <p class="small faint">清单暂时为空或不可达。发布后会自动进入清单。</p>
      <div><a class="btn sm primary" href="/services/video">去发布</a></div>
    </div>`;
    return;
  }
  const renderTiles = (items) => items.map((video) => `<a class="video-tile" href="/infinityvideo/video/${encodeURIComponent(video.id)}">
    <div class="video-tile-frame">${video.bvid
      ? `<iframe src="https://player.bilibili.com/player.html?bvid=${encodeURIComponent(video.bvid)}&autoplay=0&danmaku=0" scrolling="no" frameborder="0" allowfullscreen></iframe>`
      : '<span class="video-tile-play">▶</span>'}</div>
    <div class="video-tile-title">${esc(video.title || '未命名视频')}</div>
    <div class="small faint">${esc(video.author || '')}${video.views ? ` · ${video.views} 次观看` : ''}</div>
  </a>`).join('');
  grid.innerHTML = renderTiles(list);
  const vbQuery = root.querySelector('#vb-query');
  if (vbQuery) vbQuery.addEventListener('input', () => { const q = vbQuery.value.trim().toLowerCase(); grid.innerHTML = q ? renderTiles(list.filter((v) => String(v.title || '').toLowerCase().includes(q))) : renderTiles(list); });
}
