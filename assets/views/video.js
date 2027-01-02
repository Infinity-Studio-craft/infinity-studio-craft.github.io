// InfinityVideo 视频页：/infinityvideo/video/<id>，播放器：/infinityvideo/video/player/<id> → 302 到播放域名。

import { esc, toast, navigate } from '../core.js';
import { mountPlayer, mountYouTube, externalShell } from '../player.js';

const MANIFEST_URL = '/api/video/manifest';

export async function videoPlayer(root, context) {
  document.body.dataset.shell = 'video';
  const id = String((context.params && context.params.id) || '');
  root.innerHTML = '<div class="video-player-shell"><div class="mid stack center" style="padding:60px 0"><div class="small faint">正在载入播放器…</div></div></div>';
  document.title = '播放器 · InfinityVideo';
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const video = list.find((item) => item && item.id === id);
  if (!video) {
    root.innerHTML = '<div class="mid stack center" style="padding:60px 0"><strong>找不到这个视频</strong><div class="small faint">清单里没有对应记录。</div><a class="btn sm" href="/infinityvideo">回到视频</a></div>';
    return;
  }
  const embed = `<div class="ip-host" id="player-host"></div>`;
  root.innerHTML = `<div class="video-player-shell">
    <div class="video-stage" id="player-stage">${embed}</div>
    <div class="row" style="justify-content:space-between;padding:10px 2px">
      <strong>${esc(video.title || '未命名视频')}</strong>
      <a class="btn sm ghost" href="/infinityvideo/video/${encodeURIComponent(video.id)}">详情页</a>
    </div>
  </div>`;
  const host = root.querySelector('#player-host');
  if (host) {
    const ytId = fromYoutubeUrl(video);
    if (video.url && String(video.source || '').toLowerCase() !== 'bilibili') mountPlayer(host, { src: video.url, poster: video.cover || '', title: video.title || '' });
    else if (video.bvid) externalShell(host, { src: bilibiliEmbed(video.bvid, 0), title: video.title || '', note: 'B 站源' });
    else if (ytId) mountYouTube(host, { videoId: ytId, title: video.title });
    else if (video.url) mountPlayer(host, { src: video.url, poster: video.cover || '', title: video.title || '' });
  }
}

const HISTORY_KEY = 'infinity.video.history';

function readHistory() {
  try {
    const items = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

function pushHistory(id) {
  const items = readHistory().filter((item) => item !== id);
  items.unshift(id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 30)));
}

async function reportView(id) {
  try {
    await fetch('/api/video/' + encodeURIComponent(id) + '/view', { method: 'POST' });
  } catch {
    return;
  }
}

function videoTabbar(active) {
  const tabs = [
    ['home', '/infinityvideo', '首页'],
    ['ranking', '/infinityvideo/ranking', '热门'],
    ['live', '/infinityvideo/live', '直播'],
    ['collections', '/infinityvideo/collections', '合集'],
    ['history', '/infinityvideo/history', '历史'],
    ['search', '/infinityvideo/search', '搜索'],
    ['later', '/infinityvideo/watchlater', '稍后再看'],
    ['fav', '/infinityvideo/favorites', '收藏'],
    ['channel', '/infinityvideo/channel', '分区'],
  ];
  return '<nav class="video-tabbar">' + tabs.map(([key, href, label]) => `<a class="video-tab${active === key ? ' active' : ''}" href="${href}">${label}</a>`).join('') + '</nav>';
}

function readLocalList(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function toggleLocalList(key, id) {
  const list = readLocalList(key);
  const index = list.indexOf(id);
  if (index >= 0) list.splice(index, 1);
  else list.unshift(id);
  localStorage.setItem(key, JSON.stringify(list.slice(0, 100)));
  return index < 0;
}

function readQueue() {
  try {
    const raw = JSON.parse(localStorage.getItem('infinity.video.queue') || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeQueue(ids) {
  localStorage.setItem('infinity.video.queue', JSON.stringify(ids.slice(0, 200)));
}

function nextInQueue(id) {
  const queue = readQueue();
  const index = queue.indexOf(id);
  if (index < 0) return '';
  return queue[index + 1] || '';
}

function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!value) return '';
  const h = Math.floor(value / 3600);
  const m = Math.floor((value % 3600) / 60);
  const sec = value % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(sec).padStart(2, '0');
}

function timeAgo(ms) {
  const diff = Date.now() - Number(ms || 0);
  if (!ms || diff < 0) return '';
  const day = 86400000;
  if (diff < 3600000) return Math.max(1, Math.round(diff / 60000)) + ' 分钟前';
  if (diff < day) return Math.round(diff / 3600000) + ' 小时前';
  if (diff < day * 30) return Math.round(diff / day) + ' 天前';
  if (diff < day * 365) return Math.round(diff / (day * 30)) + ' 个月前';
  return Math.round(diff / (day * 365)) + ' 年前';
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

function fromYoutubeUrl(video) {
  const raw = String((video && (video.url || video.source)) || '');
  const match = raw.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
  if (match) return match[1];
  return /^[A-Za-z0-9_-]{6,20}$/.test(String((video && video.youtubeId) || '')) ? video.youtubeId : '';
}

function biliLiveEmbed(video) {
  const raw = String((video && (video.url || video.room)) || '');
  const match = raw.match(/live\.bilibili\.com\/(?:h5\/)?(\d+)/) || raw.match(/^\/?(\d{3,12})$/);
  return match ? 'https://live.bilibili.com/blanc/' + match[1] + '?liteVersion=true' : '';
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
  const hasDirect = Boolean(video.url) && String(video.source || '').toLowerCase() !== 'bilibili';
  const isBili = !hasDirect && (String(video.source || '').toLowerCase() === 'bilibili' || Boolean(video.bvid));
  const biliLive = video.live === true ? biliLiveEmbed(video) : '';
  const playerUrl = `/infinityvideo/video/player/${encodeURIComponent(id)}`;
  const related = list.filter((item) => item.id !== id).slice(0, 10);
  const embed = `<div class="ip-host" id="watch-player-host"></div>`;

  root.innerHTML = `
    ${videoTabbar('')}
    <div class="watch-shell">
      <div class="watch-main">
        <div class="video-stage">${embed}<div class="danmaku-layer" id="danmaku-layer" aria-hidden="true"></div></div>
        <h1 class="watch-title">${video.live === true || video.type === 'live' ? '<span class="watch-live-badge">LIVE</span> ' : ''}${esc(video.title || '未命名视频')}</h1>
        <div class="watch-meta">
          ${authorId ? `<a class="watch-author" id="author-link" href="/infinityvideo/author/${encodeURIComponent(authorId)}">` : `<div class="watch-author">`}
            <span class="watch-avatar">${esc((video.author || 'I').slice(0, 1).toUpperCase())}</span>
            <div>
              <strong>${esc(video.author || '未知作者')}</strong>
              <div class="small faint">${authorId ? esc(authorId.slice(0, 12)) + '…' : ''}</div>
            </div>
          ${authorId ? '</a>' : '</div>'}
          <button class="btn sm primary" id="watch-sub">订阅</button>
          <div class="watch-actions">
            <div class="pill-group">
              <button class="pill-btn" id="watch-like" aria-label="赞">👍 <span id="like-count">0</span></button>
              <button class="pill-btn" id="watch-dislike" aria-label="踩">👎</button>
            </div>
            <button class="pill-btn pill-standalone" id="watch-later" aria-label="稍后再看">⏱ 稍后再看</button>
            <button class="pill-btn pill-standalone" id="watch-fav" aria-label="收藏">★ 收藏</button>
            <button class="btn sm" id="copy-link">分享</button>
            <a class="btn sm ghost" href="${esc(playerUrl)}" target="_blank" rel="noreferrer">独立播放器</a>
            ${isBili ? `<a class="btn sm ghost" href="https://www.bilibili.com/video/${esc(video.bvid)}" target="_blank" rel="noreferrer">在 B 站打开</a>` : ''}
          </div>
        </div>
        ${Array.isArray(video.pages) && video.pages.length > 1 ? `<div class="watch-pages" id="watch-pages">${video.pages.map((page, index) => `<button class="watch-page ${index === 0 ? "active" : ""}" data-page="${index}">P${index + 1} ${esc(page.title || "")}</button>`).join("")}</div>` : ""}
        ${video.collection ? `<div class="watch-collection"><div class="small faint">合集 · ${esc(video.collection)}</div><div class="watch-collection-list">${list.filter((item) => item.collection === video.collection).map((item) => `<a class="watch-collection-item ${item.id === id ? "active" : ""}" href="/infinityvideo/video/${encodeURIComponent(item.id)}">${esc(item.title || "未命名")}</a>`).join("")}</div></div>` : ""}
        <div class="danmaku-bar">
          <label class="row" style="gap:6px"><input type="checkbox" id="danmaku-toggle" checked><span class="small">弹幕</span></label>
          <input id="danmaku-input" maxlength="250" placeholder="发一条弹幕（最长 250 字）">
          <button class="btn sm" id="danmaku-send">发送</button>
        </div>
        <div class="danmaku-settings" id="danmaku-settings">
          <label class="small">最多显示
            <select id="dm-max"><option value="20">20 条</option><option value="50">50 条</option><option value="100" selected>100 条</option><option value="200">200 条</option></select>
          </label>
          <label class="small">显示区域
            <select id="dm-area"><option value="full" selected>全屏</option><option value="top">上半屏</option><option value="top25">顶部 25%</option><option value="bottom25">底部 25%</option></select>
          </label>
          <label class="small"><input type="checkbox" id="dm-avoid" checked> 防遮挡</label>
          <span class="spacer"></span>
          <button class="btn sm" id="dm-ai">AI 字幕</button>
        </div>
        <div class="ai-subtitle card" id="ai-subtitle" hidden></div>
        <div class="watch-tabs" id="watch-tabs">
          <button class="active" data-tab="intro">简介</button>
          <button data-tab="comments">评论 <span id="comment-count">0</span></button>
        </div>
        <div class="watch-panel" id="watch-intro">
          <div class="small faint">${esc(video.views ? video.views + ' 次观看' : '尚无观看数据')}${video.at ? ' · ' + esc(new Date(video.at).toLocaleString('zh-CN')) : ''}</div>
          <p class="small">${esc(video.description || '这个视频还没有简介。')}</p>
          ${video.collection ? `<div class="small faint watch-intro-collection">合集：<a href="/infinityvideo/author/${encodeURIComponent(authorId)}?c=${encodeURIComponent(video.collection)}">${esc(video.collection)}</a></div>` : ""}
        </div>
        <div class="watch-panel" id="watch-comments" hidden>
          <div class="watch-comment-form">
            <input id="comment-input" placeholder="发一条友善的评论" maxlength="200">
            <button class="btn sm primary" id="comment-send">发布</button>
          </div>
          <div id="comment-list" class="watch-comments"></div>
        </div>
      </div>
      <aside class="watch-side">
        <div class="small faint" style="margin-bottom:8px">推荐</div>
        ${related.length ? related.map((item) => `<a class="watch-rel" href="/infinityvideo/video/${encodeURIComponent(item.id)}">
          <div class="watch-rel-frame">${item.bvid ? `<img alt="" src="https://i0.hdslb.com/bfs/archive/${esc(item.cover || '')}" onerror="this.style.display='none'">` : '<span>▶</span>'}</div>
          <div>
            <div class="watch-rel-title">${esc(item.title || '未命名视频')}</div>
            <div class="small faint">${esc(item.author || '')}</div>
          </div>
        </a>`).join('') : '<div class="small faint">暂无其他视频</div>'}
      </aside>
    </div>`;

  const authorLink = root.querySelector('#author-link');
  const watchSub = root.querySelector('#watch-sub');
  if (watchSub && authorId) {
    const applySub = (on) => { watchSub.textContent = on ? '已订阅' : '订阅'; watchSub.classList.toggle('primary', !on); };
    fetch('/api/video/author/' + authorId + '/sub').then((response) => response.json()).then((data) => { if (data && typeof data.subscribed === 'boolean') applySub(data.subscribed); }).catch(() => {});
    watchSub.addEventListener('click', () => {
      const next = watchSub.textContent !== '已订阅';
      applySub(next);
      localStorage.setItem('infinity.video.sub.' + authorId, next ? '1' : '0');
      fetch('/api/video/author/' + authorId + '/sub', { method: 'POST' }).catch(() => {});
      toast(next ? '已订阅' : '已取消订阅', 'ok');
    });
  } else if (watchSub) {
    watchSub.hidden = true;
  }
  const danmakuLayer = root.querySelector('#danmaku-layer');
  const danmakuInput = root.querySelector('#danmaku-input');
  const danmakuSend = root.querySelector('#danmaku-send');
  const danmakuToggle = root.querySelector('#danmaku-toggle');
  const danmakuKey = 'infinity.video.danmaku.' + id;
  const dmSettingsKey = 'infinity.video.danmakuSettings';
  const readDmSettings = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(dmSettingsKey) || '{}');
      return { max: Number(raw.max) || 100, area: raw.area || 'full', avoid: raw.avoid !== false };
    } catch {
      return { max: 100, area: 'full', avoid: true };
    }
  };
  let dmSettings = readDmSettings();
  const dmMax = root.querySelector('#dm-max');
  const dmArea = root.querySelector('#dm-area');
  const dmAvoid = root.querySelector('#dm-avoid');
  if (dmMax) dmMax.value = String(dmSettings.max);
  if (dmArea) dmArea.value = dmSettings.area;
  if (dmAvoid) dmAvoid.checked = dmSettings.avoid;
  const saveDmSettings = () => {
    dmSettings = {
      max: Number((dmMax || {}).value) || 100,
      area: (dmArea || {}).value || 'full',
      avoid: dmAvoid ? Boolean(dmAvoid.checked) : true,
    };
    localStorage.setItem(dmSettingsKey, JSON.stringify(dmSettings));
    danmakuLayer.style.setProperty('--dm-area', dmSettings.area);
    danmakuLayer.dataset.area = dmSettings.area;
  };
  [dmMax, dmArea, dmAvoid].forEach((node) => node && node.addEventListener('change', saveDmSettings));
  saveDmSettings();

  const readDanmaku = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(danmakuKey) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  };
  const dmTracks = [];
  const pickTrack = () => {
    if (!dmSettings.avoid) return 8 + Math.random() * 72;
    const free = [];
    for (let i = 0; i < 10; i += 1) if (!dmTracks.includes(i)) free.push(i);
    const track = free.length ? free[Math.floor(Math.random() * free.length)] : Math.floor(Math.random() * 10);
    dmTracks.push(track);
    window.setTimeout(() => {
      const index = dmTracks.indexOf(track);
      if (index >= 0) dmTracks.splice(index, 1);
    }, 3600);
    return 6 + track * 8.6;
  };
  const flyDanmaku = (text) => {
    if (!danmakuLayer || !text) return;
    if (danmakuLayer.children.length >= dmSettings.max) return;
    const node = document.createElement('span');
    node.className = 'danmaku-item';
    node.textContent = String(text).slice(0, 250);
    node.style.top = pickTrack() + '%';
    node.style.animationDuration = (7 + Math.random() * 4) + 's';
    node.dataset.text = String(text).slice(0, 250);
    danmakuLayer.appendChild(node);
    node.addEventListener('animationend', () => node.remove());
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      openDanmakuMenu(node);
    });
  };
  const openDanmakuMenu = (node) => {
    const old = danmakuLayer.querySelector('.danmaku-menu');
    if (old) old.remove();
    const menu = document.createElement('div');
    menu.className = 'danmaku-menu';
    menu.style.left = String(Math.min(70, Math.max(2, (node.offsetLeft / Math.max(1, danmakuLayer.clientWidth)) * 100))) + '%';
    menu.style.top = '8px';
    menu.innerHTML = '<button type="button" data-dm="copy">复制</button><button type="button" data-dm="report">举报</button>';
    danmakuLayer.appendChild(menu);
    menu.querySelector('[data-dm="copy"]').addEventListener('click', () => {
      navigator.clipboard.writeText(node.dataset.text || '').then(() => toast('已复制弹幕', 'ok')).catch(() => toast('复制失败', 'bad'));
      menu.remove();
    });
    menu.querySelector('[data-dm="report"]').addEventListener('click', () => {
      fetch('/api/video/' + encodeURIComponent(id) + '/danmaku/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: node.dataset.text || '', reason: '用户举报' }) }).catch(() => {});
      toast('已举报', 'ok');
      menu.remove();
    });
    window.setTimeout(() => menu.remove(), 6000);
  };
  const pool = readDanmaku();
  const fetchDanmaku = () => {
    fetch('/api/video/' + encodeURIComponent(id) + '/danmaku').then((response) => response.json()).then((data) => {
      const items = (data && data.items) || [];
      const seen = new Set(pool.map((item) => item.text + item.at));
      for (const item of items) {
        const key = item.text + item.at;
        if (seen.has(key)) continue;
        pool.push(item);
        seen.add(key);
      }
      if (items.length) localStorage.setItem(danmakuKey, JSON.stringify(pool.slice(-200)));
    }).catch(() => {});
  };
  fetchDanmaku();
  let dmTime = null;
  const dmTimed = () => pool.some((item) => Number.isFinite(Number(item.t)));
  let dmFlown = new Set();
  let dmLastT = -1;
  const flyDue = () => {
    if (!danmakuToggle || !danmakuToggle.checked) return;
    const t = Math.max(0, Number(dmTime()) || 0);
    if (t < dmLastT - 1.2) dmFlown = new Set();
    dmLastT = t;
    pool.forEach((item, index) => {
      const at = Number(item.t);
      if (!Number.isFinite(at) || dmFlown.has(index)) return;
      if (at <= t && t - at <= 1.5) {
        dmFlown.add(index);
        flyDanmaku(item.text);
      }
    });
  };
  const dmAligned = window.setInterval(() => {
    if (!danmakuLayer.isConnected) { window.clearInterval(dmAligned); return; }
    if (!dmTime || !dmTimed()) return;
    flyDue();
  }, 500);
  let danmakuTimer = window.setInterval(() => {
    if (!danmakuLayer.isConnected) { window.clearInterval(danmakuTimer); return; }
    if (dmTime && dmTimed()) return;
    if (!danmakuToggle || !danmakuToggle.checked) return;
    const legacy = pool.filter((item) => !Number.isFinite(Number(item.t)));
    if (!legacy.length) return;
    flyDanmaku(legacy[Math.floor(Math.random() * legacy.length)].text);
  }, 2600);
  if (danmakuSend && danmakuInput) {
    const send = () => {
      const text = danmakuInput.value.trim();
      if (!text) return;
      const item = { text, at: Date.now() };
      if (dmTime) item.t = Math.max(0, Math.round(Number(dmTime()) || 0));
      pool.push(item);
      localStorage.setItem(danmakuKey, JSON.stringify(pool.slice(-200)));
      fetch('/api/video/' + encodeURIComponent(id) + '/danmaku', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, t: item.t }) }).catch(() => {});
      dmFlown.add(pool.length - 1);
      flyDanmaku(text);
      danmakuInput.value = '';
    };
    danmakuSend.addEventListener('click', send);
    danmakuInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') send();
    });
  }
  const aiSubtitleBtn = root.querySelector('#dm-ai');
  const aiSubtitleBox = root.querySelector('#ai-subtitle');
  if (aiSubtitleBtn && aiSubtitleBox) {
    aiSubtitleBtn.addEventListener('click', async () => {
      aiSubtitleBox.hidden = false;
      aiSubtitleBox.textContent = '正在生成 AI 字幕…';
      const prompt = '为这个视频生成中文章节字幕：标题《' + (video.title || '未命名') + '》，时长 ' + Math.round(Number(video.duration) || 0) + ' 秒。'
        + '请输出 5 到 8 行，每行格式 "mm:ss 文本"，时间均匀分布，不要额外解释。';
      try {
        const response = await fetch('https://infinity-relay.pages.dev/api/ai/relay', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: 'G1', messages: [{ role: 'user', content: prompt }], stream: false }),
        });
        const data = await response.json();
        const choice = data && data.choices && data.choices[0];
        const text = (data && (data.text || data.content)) || (choice && choice.message && choice.message.content) || '';
        if (!text) { aiSubtitleBox.textContent = 'AI 字幕生成失败：' + ((data && data.error_code) || '无返回'); return; }
        aiSubtitleBox.innerHTML = '<div class="small faint" style="margin-bottom:6px">AI 字幕（由模型根据标题生成的章节，非语音识别）</div>'
          + text.split('\n').filter(Boolean).slice(0, 12).map((line) => '<div class="small">' + esc(line) + '</div>').join('');
      } catch {
        aiSubtitleBox.textContent = 'AI 字幕生成失败：网络不可达';
      }
    });
  }
  const tabHost = root.querySelector('#watch-tabs');
  const intro = root.querySelector('#watch-intro');
  const commentsBox = root.querySelector('#watch-comments');
  const commentList = root.querySelector('#comment-list');
  const commentCount = root.querySelector('#comment-count');
  const commentKey = 'infinity.video.comments.' + id;

  const fetchComments = async () => {
    try {
      const response = await fetch('/api/video/' + encodeURIComponent(id) + '/comment');
      const data = await response.json();
      if (data && Array.isArray(data.items)) {
        localStorage.setItem(commentKey, JSON.stringify(data.items));
        return data.items;
      }
    } catch {
      return null;
    }
    return null;
  };
  const readComments = () => {
    try { return JSON.parse(localStorage.getItem(commentKey) || '[]'); } catch { return []; }
  };
  const likeKey = 'infinity.video.commentLikes.' + id;
  const readLikes = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(likeKey) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  };
  const paintComments = () => {
    const items = readComments();
    const likes = readLikes();
    if (commentCount) commentCount.textContent = String(items.length);
    if (!commentList) return;
    if (!items.length) {
      commentList.innerHTML = '<div class="small faint">还没有评论，来说两句。</div>';
      return;
    }
    const repliesBy = {};
    const parents = [];
    items.forEach((item, index) => {
      if (item.replyTo != null) {
        const key = String(item.replyTo);
        (repliesBy[key] = repliesBy[key] || []).push({ item, index });
      } else {
        parents.push({ item, index });
      }
    });
    const replyBox = (parentAt) => `
      <div class="comment-reply-row" hidden data-reply-row="${parentAt}">
        <input maxlength="200" placeholder="回复 @${esc(String((items.find((entry) => entry.at === parentAt) || {}).by || '楼主'))}">
        <button class="btn sm" data-reply-send="${parentAt}">回复</button>
      </div>`;
    const commentNode = (entry, nested) => {
      const { item, index } = entry;
      return `<div class="watch-comment${nested ? ' watch-comment-nested' : ''}" data-index="${index}">
        <span class="im-avatar ${nested ? 'xs' : 'sm'}">${esc(String(item.by || '我').slice(0, 1).toUpperCase())}</span>
        <div style="flex:1;min-width:0">
          <div class="small faint">${esc(item.by || '我')} · ${esc(new Date(item.at).toLocaleString('zh-CN'))}</div>
          <div class="small">${esc(item.text)}</div>
          <div class="comment-actions">
            <button class="comment-like${likes[index] ? ' active' : ''}" data-like="${index}">♥ ${likes[index] ? 1 : 0}</button>
            ${nested ? '' : `<button class="comment-reply-btn" data-reply="${Number(item.at) || 0}">回复</button>`}
          </div>
          ${nested ? '' : replyBox(Number(item.at) || 0)}
        </div>
      </div>`;
    };
    const matchedKeys = new Set(parents.map((parent) => String(Number(parent.item.at) || 0)));
    const orphanReplies = [];
    items.forEach((item, index) => {
      if (item.replyTo != null && !matchedKeys.has(String(item.replyTo))) orphanReplies.push({ item, index });
    });
    commentList.innerHTML = parents.map((parent) => {
      const replies = (repliesBy[String(Number(parent.item.at) || 0)] || []);
      return commentNode(parent, false) + (replies.length
        ? `<div class="watch-replies">${replies.map((entry) => commentNode(entry, true)).join('')}</div>`
        : '');
    }).join('') + orphanReplies.map((entry) => commentNode(entry, false)).join('');
    const bindReplyUi = () => {
      commentList.querySelectorAll('[data-like]').forEach((button) => {
        button.addEventListener('click', () => {
          const key = button.dataset.like;
          const next = !readLikes()[key];
          const store = readLikes();
          if (next) store[key] = 1; else delete store[key];
          localStorage.setItem(likeKey, JSON.stringify(store));
          paintComments();
        });
      });
      commentList.querySelectorAll('[data-reply]').forEach((button) => {
        button.addEventListener('click', () => {
          commentList.querySelectorAll('[data-reply-row]').forEach((row) => { row.hidden = row.dataset.replyRow !== button.dataset.reply; });
          const row = commentList.querySelector('[data-reply-row="' + button.dataset.reply + '"]');
          if (row) row.querySelector('input').focus();
        });
      });
      commentList.querySelectorAll('[data-reply-send]').forEach((button) => {
        button.addEventListener('click', () => {
          const parentAt = Number(button.dataset.replySend) || 0;
          const row = commentList.querySelector('[data-reply-row="' + parentAt + '"]');
          const input = row && row.querySelector('input');
          const text = input ? input.value.trim() : '';
          if (!text) return;
          const store = readComments();
          store.unshift({ text, by: '我', at: Date.now(), replyTo: parentAt });
          localStorage.setItem(commentKey, JSON.stringify(store.slice(0, 100)));
          fetch('/api/video/' + encodeURIComponent(id) + '/comment', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, replyTo: parentAt }) }).catch(() => {});
          if (input) input.value = '';
          paintComments();
          toast('回复已发布', 'ok');
        });
      });
    };
    bindReplyUi();
  };
  if (tabHost) {
    tabHost.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => {
      tabHost.querySelectorAll('[data-tab]').forEach((item) => item.classList.toggle('active', item === button));
      if (intro) intro.hidden = button.dataset.tab !== 'intro';
      if (commentsBox) commentsBox.hidden = button.dataset.tab !== 'comments';
    }));
  }
  const commentSend = root.querySelector('#comment-send');
  const commentInput = root.querySelector('#comment-input');
  if (commentSend && commentInput) {
    commentSend.addEventListener('click', () => {
      const text = commentInput.value.trim();
      if (!text) return;
      const items = readComments();
      items.unshift({ text, by: '我', at: Date.now() });
      localStorage.setItem(commentKey, JSON.stringify(items.slice(0, 100)));
      fetch('/api/video/' + encodeURIComponent(id) + '/comment', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }).catch(() => {});
      commentInput.value = '';
      paintComments();
      toast('评论已发布', 'ok');
    });
  }
  paintComments();
  fetchComments().then((items) => { if (items) paintComments(); });

  const playerHost = root.querySelector("#watch-player-host");
  const ytId = fromYoutubeUrl(video);
  const player = playerHost && !isBili && !ytId ? mountPlayer(playerHost, { src: video.url, poster: video.cover || '', title: video.title }).video : null;
  if (player) dmTime = () => (Number(player.currentTime) || 0);
  if (playerHost && ytId) {
    mountYouTube(playerHost, { videoId: ytId, title: video.title }).then((mount) => {
      dmTime = () => {
        try { return Number(mount.player.getCurrentTime()) || 0; } catch { return 0; }
      };
    }).catch(() => {});
  }
  if (playerHost && biliLive) externalShell(playerHost, { src: biliLive, title: video.title || '', note: 'B 站直播' });
  if (playerHost && !biliLive && isBili) externalShell(playerHost, { src: bilibiliEmbed(video.bvid, video.page), title: video.title || '', note: 'B 站源' });
  let shortcutHelp = null;
  const watchShortcuts = (event) => {
    if (player && document.activeElement && /input|textarea/i.test(document.activeElement.tagName)) return;
    if (!player) return;
    if (event.code === "Space") { event.preventDefault(); if (player.paused) player.play(); else player.pause(); }
    else if (event.code === "ArrowRight") { event.preventDefault(); player.currentTime = Math.min(player.duration || 0, player.currentTime + 5); }
    else if (event.code === "ArrowLeft") { event.preventDefault(); player.currentTime = Math.max(0, player.currentTime - 5); }
    else if (event.code === "ArrowUp") { event.preventDefault(); player.volume = Math.min(1, player.volume + 0.1); }
    else if (event.code === "ArrowDown") { event.preventDefault(); player.volume = Math.max(0, player.volume - 0.1); }
    else if (event.code === "KeyM") { player.muted = !player.muted; }
    else if (event.code === "KeyF") { if (document.fullscreenElement) document.exitFullscreen(); else (player.requestFullscreen ? player.requestFullscreen() : null); }
    else if (event.code === "KeyK") { if (player.paused) player.play(); else player.pause(); }
  };
  if (player) document.addEventListener("keydown", watchShortcuts);
  if (player) {
    const posKey = 'infinity.video.pos.' + id;
    let lastSave = 0;
    player.addEventListener('loadedmetadata', () => {
      const saved = Number(localStorage.getItem(posKey) || 0);
      if (saved > 5 && player.duration && saved < player.duration - 5) {
        player.currentTime = saved;
        toast('已从上次的 ' + formatDuration(saved) + ' 继续播放', 'ok');
      }
    });
    player.addEventListener('timeupdate', () => {
      if (Date.now() - lastSave < 4000) return;
      lastSave = Date.now();
      if (player.currentTime > 3) localStorage.setItem(posKey, String(Math.floor(player.currentTime)));
    });
    player.addEventListener('ended', () => {
      localStorage.removeItem(posKey);
      const nextId = nextInQueue(id);
      if (nextId) navigate('/infinityvideo/video/' + encodeURIComponent(nextId));
    });
  }
  const likeBtn = root.querySelector('#watch-like');
  if (likeBtn) {
    const key = 'infinity.video.like.' + id;
    const liked = localStorage.getItem(key) === '1';
    const countNode = root.querySelector('#like-count');
    if (countNode) countNode.textContent = liked ? '1' : '0';
    likeBtn.classList.toggle('primary', liked);
    likeBtn.addEventListener('click', () => {
      const next = localStorage.getItem(key) !== '1';
      localStorage.setItem(key, next ? '1' : '0');
      likeBtn.classList.toggle('primary', next);
      if (countNode) countNode.textContent = next ? '1' : '0';
    });
  }

  pushHistory(id);
  reportView(id);
  document.title = `${video.title || 'InfinityVideo'} · Infinity.Inc`;
  const bindList = (key, buttonId, label) => {
    const button = root.querySelector(buttonId);
    if (!button) return;
    const apply = (on) => {
      button.classList.toggle('active', on);
      button.textContent = (label === '稍后再看' ? '⏱ ' : '★ ') + label + (on ? ' · 已加入' : '');
    };
    apply(readLocalList(key).includes(id));
    button.addEventListener('click', () => {
      const on = toggleLocalList(key, id);
      apply(on);
      toast(on ? '已加入' + label : '已从' + label + '移除', 'ok');
    });
  };
  bindList('infinity.video.later', '#watch-later', '稍后再看');
  bindList('infinity.video.fav', '#watch-fav', '收藏');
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
  root.innerHTML = `<div class="video-home">
    <header class="video-home-head">
      <div>
        <div class="eyebrow">InfinityVideo</div>
        <h1>视频</h1>
        <p class="small muted">发布、播放与统计；支持直链与 B 站来源。</p>
      </div>
      <div class="row"><a class="btn sm" href="/services/video">发布与管理</a><a class="btn sm ghost" href="/infinityvideo/live">直播</a><a class="btn sm ghost" href="/infinityvideo/video/player/">播放器</a></div>
    </header>
    ${videoTabbar('home')}
    <div id="video-history" class="video-history"></div>
    <div id="video-collections" class="video-collections"></div>
    <div class="row" id="video-home-tools" style="gap:8px;margin:8px 0">
      <input id="video-home-search" class="input" placeholder="搜索标题或作者" style="max-width:240px">
      <select id="video-home-sort" class="input" style="max-width:150px">
        <option value="new">最新发布</option>
        <option value="views">最多观看</option>
        <option value="title">标题排序</option>
      </select>
    </div>
    <div id="video-home-grid" class="video-grid"><div class="small faint">正在读取清单…</div></div>
  </div>`;
  document.title = 'InfinityVideo · Infinity.Inc';
  const grid = root.querySelector('#video-home-grid');
  const historyHost = root.querySelector('#video-history');
  const manifest = await loadManifest();
  const historyList = (manifest && (manifest.videos || manifest.items)) || [];
  const recent = readHistory().map((hid) => historyList.find((item) => item && item.id === hid)).filter(Boolean).slice(0, 6);
  const collectionsHost = root.querySelector('#video-collections');
  const collectionNames = Array.from(new Set(historyList.map((item) => item && item.collection).filter(Boolean)));
  if (collectionsHost && collectionNames.length) {
    collectionsHost.innerHTML = '<div class="small faint" style="margin:8px 0 6px">合集</div><div class="video-rail">' + collectionNames.map((name) => {
      const items = historyList.filter((item) => item && item.collection === name);
      const first = items[0];
      const authorId = String(first.authorId || (first.id || '').split('-').pop());
      return `<a class="watch-collection-item" href="/infinityvideo/author/${encodeURIComponent(authorId)}?c=${encodeURIComponent(name)}">${esc(name)} · ${items.length}</a>`;
    }).join('') + '</div>';
  }
  if (historyHost && recent.length) {
    historyHost.innerHTML = '<div class="small faint" style="margin-bottom:6px">继续观看</div><div class="video-rail">' + recent.map((item) => `<a class="btn sm ghost" href="/infinityvideo/video/${encodeURIComponent(item.id)}">${esc(String(item.title || '未命名').slice(0, 24))}</a>`).join('') + '</div>';
  }
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  if (!list.length) {
    grid.innerHTML = `<div class="card stack vd-empty">
      <strong>还没有视频</strong>
      <p class="small faint">清单暂时为空或不可达。发布后会自动进入清单。</p>
      <div><a class="btn sm primary" href="/services/video">去发布</a></div>
    </div>`;
    return;
  }
  const renderTiles = (items) => items.map((video) => {
    const duration = formatDuration(video.duration || (video.pages && video.pages[0] && video.pages[0].duration));
    const cover = video.cover ? (String(video.cover).startsWith('http') ? video.cover : 'https://i0.hdslb.com/bfs/archive/' + video.cover) : '';
    return `<a class="video-tile yt-card" href="/infinityvideo/video/${encodeURIComponent(video.id)}">
      <div class="video-tile-frame">
        ${cover ? `<img class="video-tile-cover" alt="" src="${esc(cover)}" onerror="this.style.display='none'">` : '<span class="video-tile-play">▶</span>'}
        ${duration ? `<span class="video-tile-duration">${esc(duration)}</span>` : ''}
        ${video.live === true ? '<span class="video-live-badge">LIVE</span>' : ''}
      </div>
      <div class="video-tile-row">
        <span class="video-tile-avatar">${esc((video.author || 'I').slice(0, 1).toUpperCase())}</span>
        <div class="video-tile-body">
          <div class="video-tile-title">${esc(video.title || '未命名视频')}</div>
          <div class="small faint">${esc(video.author || '未知作者')}</div>
          <div class="small faint">${video.views ? video.views + ' 次观看' : '尚无观看'}${video.at ? ' · ' + esc(timeAgo(video.at)) : ''}</div>
        </div>
      </div>
    </a>`;
  }).join('');
  const searchInput = root.querySelector('#video-home-search');
  const sortSelect = root.querySelector('#video-home-sort');
  const apply = () => {
    const keyword = String((searchInput && searchInput.value) || '').trim().toLowerCase();
    const mode = (sortSelect && sortSelect.value) || 'new';
    let items = list.filter((item) => !keyword || String(item.title || '').toLowerCase().includes(keyword) || String(item.author || '').toLowerCase().includes(keyword));
    if (mode === 'views') items = items.slice().sort((a, b) => (Number(b.views) || 0) - (Number(a.views) || 0));
    else if (mode === 'title') items = items.slice().sort((a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'zh'));
    else items = items.slice().sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
    grid.innerHTML = items.length ? renderTiles(items) : '<div class="small faint">没有匹配的视频</div>';
  };
  if (searchInput) searchInput.addEventListener('input', apply);
  if (sortSelect) sortSelect.addEventListener('change', apply);
  grid.innerHTML = renderTiles(list);
  apply();
  const vbQuery = root.querySelector('#vb-query');
  if (vbQuery) vbQuery.addEventListener('input', () => { const q = vbQuery.value.trim().toLowerCase(); grid.innerHTML = q ? renderTiles(list.filter((v) => String(v.title || '').toLowerCase().includes(q))) : renderTiles(list); });
}

export async function videoAuthor(root, context) {
  const authorId = String((context.params && context.params.id) || '');
  root.innerHTML = `<div class="video-home"><div class="small faint">正在读取作者视频…</div></div>`;
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const mine = list.filter((item) => String(item.authorId || (item.id || '').split('-').pop()) === authorId);
  const name = mine.length ? mine[0].author || authorId.slice(0, 8) : authorId.slice(0, 8);
  const totalViews = mine.reduce((sum, item) => sum + (Number(item.views) || 0), 0);
  const groups = Array.from(new Set(mine.map((item) => item.collection).filter(Boolean)));
  const selected = String(new URLSearchParams(location.search).get('c') || (context.query && context.query.c) || '');
  const shown = selected ? mine.filter((item) => item.collection === selected) : mine;
  root.innerHTML = `<div class="video-home">
    <header class="video-author-head">
      <span class="watch-avatar big">${esc(name.slice(0, 1).toUpperCase())}</span>
      <div>
        <h1>${esc(name)}</h1>
        <div class="small faint">${mine.length} 个视频 · ${totalViews} 次观看 · ${esc(authorId.slice(0, 12))}…</div>
      </div>
      <span class="spacer"></span>
      <button class="btn sm" id="author-sub">订阅</button>
      <span class="small faint" id="author-sub-count"></span>
    </header>
    ${groups.length ? `<div class="video-collection-block"><div class="small faint">合集</div><div class="row" style="flex-wrap:wrap;gap:6px;margin:6px 0 12px">${groups.map((g) => `<a class="watch-collection-item${g === selected ? " active" : ""}" href="/infinityvideo/author/${encodeURIComponent(authorId)}?c=${encodeURIComponent(g)}">${esc(g)} · ${mine.filter((item) => item.collection === g).length}</a>`).join("")}</div></div>` : ""}
    <div class="row" style="gap:8px;margin:6px 0 10px">
      <button class="video-tab active" data-author-order="new">最新投稿</button>
      <button class="video-tab" data-author-order="views">最多播放</button>
      ${groups.length ? `<span class="small faint" style="align-self:center">合集 ${groups.length} 个 · 视屏 ${mine.length} 个</span>` : ""}
    </div>
    <div id="author-grid" class="video-grid"></div>
  </div>`;
  const authorGrid = root.querySelector('#author-grid');
  const paintAuthorGrid = (order) => {
    const items = shown.slice().sort((a, b) => (order === 'views'
      ? (Number(b.views) || 0) - (Number(a.views) || 0)
      : (Number(b.at) || 0) - (Number(a.at) || 0)));
    if (!items.length) { authorGrid.innerHTML = '<div class="small faint">这个作者还没有视频</div>'; return; }
    authorGrid.innerHTML = items.map((video) => {
      const cover = video.cover ? (String(video.cover).startsWith('http') ? video.cover : 'https://i0.hdslb.com/bfs/archive/' + video.cover) : '';
      const duration = formatDuration(video.duration);
      return `<a class="video-tile yt-card" href="/infinityvideo/video/${encodeURIComponent(video.id)}">
        <div class="video-tile-frame">${cover ? `<img class="video-tile-cover" alt="" src="${esc(cover)}" onerror="this.style.display='none'">` : '<span class="video-tile-play">▶</span>'}
          ${duration ? `<span class="video-tile-duration">${esc(duration)}</span>` : ''}
          ${video.live === true ? '<span class="video-live-badge">LIVE</span>' : ''}</div>
        <div class="video-tile-row"><span class="video-tile-avatar">${esc((video.author || 'I').slice(0, 1).toUpperCase())}</span>
          <div class="video-tile-body"><div class="video-tile-title">${esc(video.title || '未命名视频')}</div>
            <div class="small faint">${video.views ? video.views + ' 次观看' : '尚无观看'}${video.at ? ' · ' + esc(timeAgo(video.at)) : ''}</div>
            ${video.collection ? `<div class="small faint">合集 · ${esc(video.collection)}</div>` : ''}</div></div>
      </a>`;
    }).join('');
  };
  paintAuthorGrid('new');
  root.querySelectorAll('[data-author-order]').forEach((button) => {
    button.addEventListener('click', () => {
      root.querySelectorAll('[data-author-order]').forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      paintAuthorGrid(button.dataset.authorOrder);
    });
  });
  document.title = name + ' · InfinityVideo';
  const subState = { on: localStorage.getItem('infinity.video.sub.' + authorId) === '1' };
  const sub = root.querySelector('#author-sub');
  if (sub) {
    const key = 'infinity.video.sub.' + authorId;
    const on = localStorage.getItem(key) === '1';
    sub.textContent = subState.on ? '已订阅' : '订阅';
    sub.classList.toggle('primary', subState.on);
    fetch('/api/video/author/' + authorId + '/sub').then((response) => response.json()).then((data) => { if (data && typeof data.subscribed === 'boolean') { subState.on = data.subscribed; const countNode = root.querySelector('#author-sub-count'); if (countNode) countNode.textContent = data.count ? data.count + ' 人订阅' : ''; sub.textContent = data.subscribed ? '已订阅' : '订阅'; sub.classList.toggle('primary', data.subscribed); } }).catch(() => {});
    sub.addEventListener('click', () => {
      const next = !subState.on;
      subState.on = next;
      localStorage.setItem(key, next ? '1' : '0');
      sub.textContent = next ? '已订阅' : '订阅';
      sub.classList.toggle('primary', next);
      fetch('/api/video/author/' + authorId + '/sub', { method: 'POST' }).catch(() => {});
      toast(next ? '已订阅' : '已取消订阅', 'ok');
    });
  }
}


export async function videoLive(root, context) {
  document.body.dataset.shell = 'video';
  root.innerHTML = `<div class="video-home">
    <header class="video-home-head">
      <div>
        <div class="eyebrow">InfinityVideo</div>
        <h1>直播</h1>
        <p class="small muted">正在直播与即将开始的场次。</p>
      </div>
      <div class="row"><a class="btn sm ghost" href="/infinityvideo">回到视频</a></div>
    </header>
    ${videoTabbar('live')}
    <div id="live-grid" class="video-grid"><div class="small faint">正在读取直播…</div></div>
  </div>`;
  document.title = '直播 · InfinityVideo';
  const grid = root.querySelector('#live-grid');
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const lives = list
    .filter((item) => item && (item.live === true || item.type === 'live'))
    .sort((a, b) => Number(b.live === true) - Number(a.live === true) || (Number(b.startedAt) || 0) - (Number(a.startedAt) || 0));
  if (!lives.length) {
    grid.innerHTML = '<div class="card stack vd-empty"><strong>当前没有直播</strong><div class="small faint">开播后会在清单里以 live 字段标记，并出现在这里。</div></div>';
    return;
  }
  grid.innerHTML = lives.map((item) => `<a class="video-tile" href="/infinityvideo/video/${encodeURIComponent(item.id)}">
    <div class="video-tile-frame"><span class="video-live-badge">LIVE</span><span class="video-tile-play">▶</span></div>
    <div class="video-tile-title">${esc(item.title || '未命名直播')}</div>
    <div class="small faint">${esc(item.author || '')}${item.viewers ? ' · ' + item.viewers + ' 人在看' : ''}${item.live === true ? ' · 直播中' : ' · 未开播'}</div>
  </a>`).join('');
}


export async function videoCollections(root, context) {
  document.body.dataset.shell = 'video';
  root.innerHTML = `<div class="video-home">
    ${videoTabbar('collections')}
    <header class="video-home-head"><div><div class="eyebrow">InfinityVideo</div><h1>合集</h1><p class="small muted">按合集查看整季视频。</p></div></header>
    <div id="collections-grid" class="video-grid"><div class="small faint">正在读取合集…</div></div>
  </div>`;
  document.title = '合集 · InfinityVideo';
  const host = root.querySelector('#collections-grid');
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const names = Array.from(new Set(list.map((item) => item && item.collection).filter(Boolean)));
  if (!names.length) {
    host.innerHTML = '<div class="card stack vd-empty"><strong>还没有合集</strong><div class="small faint">发布视频时填写合集名称即可出现。</div></div>';
    return;
  }
  host.innerHTML = names.map((name) => {
    const items = list.filter((item) => item && item.collection === name);
    const first = items[0];
    const authorId = String(first.authorId || (first.id || '').split('-').pop());
    return `<a class="video-tile yt-card" href="/infinityvideo/author/${encodeURIComponent(authorId)}?c=${encodeURIComponent(name)}">
      <div class="video-tile-frame"><span class="video-tile-play">▶</span><span class="video-tile-duration">${items.length} 个视频</span></div>
      <div class="video-tile-row"><span class="video-tile-avatar">${esc(String(name).slice(0, 1).toUpperCase())}</span>
        <div class="video-tile-body"><div class="video-tile-title">${esc(name)}</div><div class="small faint">${esc(first.author || '')}</div></div></div>
    </a>`;
  }).join('');
}

export async function videoHistory(root) {
  document.body.dataset.shell = 'video';
  root.innerHTML = `<div class="video-home">
    ${videoTabbar('history')}
    <header class="video-home-head"><div><div class="eyebrow">InfinityVideo</div><h1>观看历史</h1><p class="small muted">最近看过的视频，只保存在这台设备上。</p></div></header>
    <div id="history-grid" class="video-grid"><div class="small faint">正在读取历史…</div></div>
  </div>`;
  document.title = '观看历史 · InfinityVideo';
  const host = root.querySelector('#history-grid');
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const recent = readHistory().map((hid) => list.find((item) => item && item.id === hid)).filter(Boolean);
  if (!recent.length) {
    host.innerHTML = '<div class="card stack vd-empty"><strong>还没有观看记录</strong><div class="small faint">看过一个视频后这里会出现它。</div></div>';
    return;
  }
  host.innerHTML = recent.map((video) => `<a class="video-tile yt-card" href="/infinityvideo/video/${encodeURIComponent(video.id)}">
    <div class="video-tile-frame"><span class="video-tile-play">▶</span></div>
    <div class="video-tile-row"><span class="video-tile-avatar">${esc((video.author || 'I').slice(0, 1).toUpperCase())}</span>
      <div class="video-tile-body"><div class="video-tile-title">${esc(video.title || '未命名视频')}</div><div class="small faint">${esc(video.author || '')}</div></div></div>
  </a>`).join('');
}


function listPageShell(tab, title, lead) {
  return `<div class="video-home">
    ${videoTabbar(tab)}
    <header class="video-home-head"><div><div class="eyebrow">InfinityVideo</div><h1>${esc(title)}</h1><p class="small muted">${esc(lead)}</p></div></header>
    <div id="list-grid" class="video-grid"><div class="small faint">正在读取…</div></div>
  </div>`;
}

function paintCards(items) {
  return items.map((video) => {
    const cover = video.cover ? (String(video.cover).startsWith('http') ? video.cover : 'https://i0.hdslb.com/bfs/archive/' + video.cover) : '';
    const duration = formatDuration(video.duration);
    return `<a class="video-tile yt-card" href="/infinityvideo/video/${encodeURIComponent(video.id)}">
      <div class="video-tile-frame">${cover ? `<img class="video-tile-cover" alt="" src="${esc(cover)}" onerror="this.style.display='none'">` : '<span class="video-tile-play">▶</span>'}
        ${duration ? `<span class="video-tile-duration">${esc(duration)}</span>` : ''}</div>
      <div class="video-tile-row"><span class="video-tile-avatar">${esc((video.author || 'I').slice(0, 1).toUpperCase())}</span>
        <div class="video-tile-body"><div class="video-tile-title">${esc(video.title || '未命名视频')}</div>
          <div class="small faint">${esc(video.author || '')}</div></div></div>
    </a>`;
  }).join('');
}

async function renderListPage(root, tab, title, lead, storageKey) {
  root.innerHTML = listPageShell(tab, title, lead);
  document.title = title + ' · InfinityVideo';
  const host = root.querySelector('#list-grid');
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  const paint = () => {
    const ids = readLocalList(storageKey);
    const items = ids.map((id) => list.find((item) => item && item.id === id)).filter(Boolean);
    if (!items.length) {
      host.innerHTML = '<div class="card stack vd-empty"><strong>列表是空的</strong><div class="small faint">在观看页点「' + esc(title) + '」即可把视频收进来。</div></div>';
      return;
    }
    host.innerHTML = '<div class="row wrap list-actions" style="gap:8px;margin-bottom:10px">'
      + '<span class="small faint" style="align-self:center">共 ' + items.length + ' 条</span>'
      + '<span class="spacer"></span>'
      + '<button class="btn sm ghost" id="list-clear">清空' + esc(title) + '</button>'
      + '<button class="btn sm ghost" id="list-play">按顺序播放</button>'
      + '</div><div class="video-grid" id="list-cards">' + paintCards(items) + '</div>';
    const cardsHost = host.querySelector('#list-cards');
    items.forEach((item) => {
      const node = cardsHost.querySelector('[href="/infinityvideo/video/' + encodeURIComponent(item.id) + '"]');
      if (!node || !node.parentElement) return;
      const remove = document.createElement('button');
      remove.className = 'btn sm ghost list-remove';
      remove.textContent = '移除';
      remove.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        localStorage.setItem(storageKey, JSON.stringify(readLocalList(storageKey).filter((id) => id !== item.id)));
        paint();
      });
      const row = node.querySelector('.video-tile-row');
      (row || node).appendChild(remove);
    });
    const playAll = host.querySelector('#list-play');
    if (playAll) playAll.addEventListener('click', () => {
      const ids = items.map((item) => item.id);
      writeQueue(ids);
      if (ids[0]) navigate('/infinityvideo/video/' + encodeURIComponent(ids[0]));
    });
    const clear = host.querySelector('#list-clear');
    if (clear) clear.addEventListener('click', () => {
      localStorage.setItem(storageKey, '[]');
      paint();
      toast('已清空', 'ok');
    });
  };
  paint();
}

export async function videoWatchLater(root) {
  document.body.dataset.shell = 'video';
  await renderListPage(root, 'later', '稍后再看', '点观看页的「稍后再看」加入，最多保存 100 条。', 'infinity.video.later');
}

export async function videoFavorites(root) {
  document.body.dataset.shell = 'video';
  await renderListPage(root, 'fav', '收藏', '点观看页的「收藏」加入，最多保存 100 条。', 'infinity.video.fav');
}

export async function videoChannels(root) {
  document.body.dataset.shell = 'video';
  root.innerHTML = `<div class="video-home">
    ${videoTabbar('channel')}
    <header class="video-home-head"><div><div class="eyebrow">InfinityVideo</div><h1>分区</h1><p class="small muted">按分区查看视频。</p></div></header>
    <div id="channel-tabs" class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:12px"></div>
    <div id="channel-grid" class="video-grid"><div class="small faint">正在读取分区…</div></div>
  </div>`;
  document.title = '分区 · InfinityVideo';
  const tabsHost = root.querySelector('#channel-tabs');
  const grid = root.querySelector('#channel-grid');
  const manifest = await loadManifest();
  const list = (manifest && (manifest.videos || manifest.items)) || [];
  if (!list.length) {
    grid.innerHTML = '<div class="card stack vd-empty"><strong>还没有视频</strong><div class="small faint">有视频后这里会按分区归类。</div></div>';
    return;
  }
  const categoryOf = (item) => String(item.category || (item.source === 'bilibili' || item.bvid ? 'B 站' : item.source === 'youtube' ? 'YouTube' : '直链'));
  const names = Array.from(new Set(list.map(categoryOf)));
  const render = (name) => {
    tabsHost.innerHTML = names.map((item) => `<button class="video-tab${item === name ? ' active' : ''}" data-channel="${esc(item)}">${esc(item)} · ${list.filter((video) => categoryOf(video) === item).length}</button>`).join('');
    grid.innerHTML = paintCards(list.filter((video) => categoryOf(video) === name));
    tabsHost.querySelectorAll('[data-channel]').forEach((button) => {
      button.addEventListener('click', () => render(button.dataset.channel));
    });
  };
  render(names[0]);
}
