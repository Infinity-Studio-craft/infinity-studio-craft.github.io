// InfinityVideo 视频页：/infinityvideo/video/<id>，播放器：/infinityvideo/video/player/<id> → 302 到播放域名。

import { esc, toast } from '../core.js';

const MANIFEST_URL = 'https://github.com/Infinity-Studio-craft/infinity-video-manifest/releases/latest/download/manifest.json';
const PLAYER_ORIGIN = 'https://infinity-video.pages.dev';

export function videoPlayer(root, context) {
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
      <iframe src="${esc(isBili ? bilibiliEmbed(video.bvid, video.page) : playerUrl)}" allowfullscreen allow="autoplay; fullscreen; picture-in-picture" frameborder="0" scrolling="no"></iframe>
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
