import { esc } from '../core.js';

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>',
  volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h3l4-4v14l-4-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h3l4-4v14l-4-4H4z"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  pip: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor"/></svg>',
};

const fmt = (seconds) => {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const m = Math.floor(value / 60);
  const s = value % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

export function mountPlayer(host, options) {
  const { src, poster = '', title = '' } = options || {};
  host.innerHTML = `<div class="ip-layer" tabindex="0">
    <video class="ip-video" preload="metadata" ${poster ? `poster="${esc(poster)}"` : ''} src="${esc(src || '')}"></video>
    <div class="ip-center" data-center>
      <button class="ip-big" type="button" aria-label="播放">${ICON.play}</button>
    </div>
    <div class="ip-bar">
      <button class="ip-btn" type="button" data-act="toggle" aria-label="播放/暂停">${ICON.play}</button>
      <span class="ip-time" data-time>0:00 / 0:00</span>
      <div class="ip-progress" data-progress>
        <div class="ip-buffer" data-buffer></div>
        <div class="ip-played" data-played></div>
        <div class="ip-knob" data-knob></div>
      </div>
      <div class="ip-volume">
        <button class="ip-btn" type="button" data-act="mute" aria-label="静音">${ICON.volume}</button>
        <input class="ip-range" data-volume type="range" min="0" max="1" step="0.05" value="1" aria-label="音量">
      </div>
      <button class="ip-btn ip-rate" type="button" data-act="rate" aria-label="倍速">1×</button>
      <button class="ip-btn" type="button" data-act="pip" aria-label="画中画">${ICON.pip}</button>
      <button class="ip-btn" type="button" data-act="full" aria-label="全屏">${ICON.full}</button>
    </div>
  </div>`;

  const layer = host.querySelector('.ip-layer');
  const video = host.querySelector('.ip-video');
  const bar = host.querySelector('.ip-bar');
  const toggle = host.querySelector('[data-act="toggle"]');
  const muteBtn = host.querySelector('[data-act="mute"]');
  const volume = host.querySelector('[data-volume]');
  const rateBtn = host.querySelector('[data-act="rate"]');
  const progress = host.querySelector('[data-progress]');
  const played = host.querySelector('[data-played]');
  const buffer = host.querySelector('[data-buffer]');
  const knob = host.querySelector('[data-knob]');
  const time = host.querySelector('[data-time]');
  const center = host.querySelector('[data-center]');
  const big = host.querySelector('.ip-big');
  const RATES = [1, 1.25, 1.5, 2, 0.75];

  const paintIcon = () => {
    const paused = video.paused;
    toggle.innerHTML = paused ? ICON.play : ICON.pause;
    big.innerHTML = paused ? ICON.play : ICON.pause;
    center.classList.toggle('show', paused);
    muteBtn.innerHTML = video.muted || video.volume === 0 ? ICON.mute : ICON.volume;
  };
  const paintProgress = () => {
    const duration = video.duration || 0;
    const ratio = duration ? video.currentTime / duration : 0;
    played.style.width = (ratio * 100) + '%';
    knob.style.left = (ratio * 100) + '%';
    if (video.buffered.length && duration) {
      buffer.style.width = (video.buffered.end(video.buffered.length - 1) / duration * 100) + '%';
    }
    time.textContent = `${fmt(video.currentTime)} / ${fmt(duration)}`;
  };
  const play = () => video.play().catch(() => {});
  const pause = () => video.pause();
  const togglePlay = () => (video.paused ? play() : pause());

  toggle.addEventListener('click', togglePlay);
  big.addEventListener('click', togglePlay);
  video.addEventListener('click', togglePlay);
  video.addEventListener('play', paintIcon);
  video.addEventListener('pause', paintIcon);
  video.addEventListener('timeupdate', paintProgress);
  video.addEventListener('progress', paintProgress);
  video.addEventListener('loadedmetadata', () => { paintIcon(); paintProgress(); });
  video.addEventListener('volumechange', paintIcon);
  video.addEventListener('ended', paintIcon);

  muteBtn.addEventListener('click', () => { video.muted = !video.muted; });
  volume.addEventListener('input', () => {
    video.muted = false;
    video.volume = Number(volume.value);
  });
  rateBtn.addEventListener('click', () => {
    const next = RATES[(RATES.indexOf(video.playbackRate) + 1) % RATES.length];
    video.playbackRate = next;
    rateBtn.textContent = (next === 1 ? '1' : String(next)) + '×';
  });
  host.querySelector('[data-act="pip"]').addEventListener('click', () => {
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    else if (video.requestPictureInPicture) video.requestPictureInPicture().catch(() => {});
  });
  host.querySelector('[data-act="full"]').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else layer.requestFullscreen().catch(() => {});
  });

  const seek = (event) => {
    const rect = progress.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    if (video.duration) video.currentTime = ratio * video.duration;
  };
  progress.addEventListener('pointerdown', (event) => {
    seek(event);
    const move = (moveEvent) => seek(moveEvent);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });

  layer.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === ' ' || key === 'k' || key === 'K') { event.preventDefault(); togglePlay(); }
    else if (key === 'ArrowRight') { video.currentTime = Math.min(video.duration || 0, video.currentTime + 5); }
    else if (key === 'ArrowLeft') { video.currentTime = Math.max(0, video.currentTime - 5); }
    else if (key === 'ArrowUp') { video.muted = false; video.volume = Math.min(1, video.volume + 0.1); volume.value = String(video.volume); }
    else if (key === 'ArrowDown') { video.muted = false; video.volume = Math.max(0, video.volume - 0.1); volume.value = String(video.volume); }
    else if (key === 'm' || key === 'M') { video.muted = !video.muted; }
    else if (key === 'f' || key === 'F') { host.querySelector('[data-act="full"]').click(); }
  });

  let hideTimer = 0;
  const wake = () => {
    layer.classList.add('active');
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!video.paused) layer.classList.remove('active');
    }, 2400);
  };
  layer.addEventListener('pointermove', wake);
  layer.addEventListener('pointerleave', () => { if (!video.paused) layer.classList.remove('active'); });
  layer.addEventListener('focusin', wake);
  wake();
  paintIcon();
  paintProgress();
  if (title) layer.setAttribute('aria-label', title);
  return { video, layer };
}

export function externalShell(host, options) {
  const { src, title = '', note = '外部播放源' } = options || {};
  host.innerHTML = `<div class="ip-layer ip-external">
    <iframe src="${esc(src)}" scrolling="no" frameborder="0" allowfullscreen allow="autoplay; fullscreen; picture-in-picture"></iframe>
    <div class="ip-ext-top"><span class="ip-ext-note">${esc(note)}</span><span class="ip-ext-title">${esc(title)}</span>
      <button class="ip-btn" type="button" data-act="full" aria-label="全屏">${ICON.full}</button>
    </div>
  </div>`;
  const layer = host.querySelector('.ip-layer');
  layer.querySelector('[data-act="full"]').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else layer.requestFullscreen().catch(() => {});
  });
  return { layer };
}

const YT_API = 'https://www.youtube.com/iframe_api';

function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  return new Promise((resolve) => {
    const prior = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prior === 'function') prior();
      resolve(window.YT);
    };
    if (!document.querySelector('script[data-yt-api]')) {
      const script = document.createElement('script');
      script.src = YT_API;
      script.async = true;
      script.dataset.ytApi = '1';
      document.head.appendChild(script);
    }
  });
}

export async function mountYouTube(host, options) {
  const { videoId, title = '' } = options || {};
  mountPlayer(host, { src: '', title });
  const layer = host.querySelector('.ip-layer');
  const video = host.querySelector('.ip-video');
  video.remove();
  const slot = document.createElement('div');
  slot.className = 'ip-yt-slot';
  layer.insertBefore(slot, layer.firstChild);

  const api = await loadYouTubeApi();
  const state = { ready: false, duration: 0, current: 0, playing: false };
  const toggle = layer.querySelector('[data-act="toggle"]');
  const big = layer.querySelector('.ip-big');
  const center = layer.querySelector('[data-center]');
  const played = layer.querySelector('[data-played]');
  const knob = layer.querySelector('[data-knob]');
  const time = layer.querySelector('[data-time]');
  const progress = layer.querySelector('[data-progress]');
  const rateBtn = layer.querySelector('[data-act="rate"]');

  const player = new api.Player(slot, {
    videoId,
    playerVars: { controls: 0, modestbranding: 1, rel: 0, playsinline: 1, iv_load_policy: 3, disablekb: 1, fs: 0 },
    events: {
      onReady: () => {
        state.ready = true;
        state.duration = player.getDuration() || 0;
        paint();
      },
      onStateChange: (event) => {
        state.playing = event.data === 1;
        state.duration = player.getDuration() || state.duration;
        paint();
      },
    },
  });

  const paint = () => {
    toggle.innerHTML = state.playing ? ICON.pause : ICON.play;
    big.innerHTML = state.playing ? ICON.pause : ICON.play;
    center.classList.toggle('show', !state.playing);
    center.classList.toggle('yt-hidden', state.playing);
  };
  const togglePlay = () => {
    if (!state.ready) return;
    if (state.playing) player.pauseVideo();
    else player.playVideo();
  };
  toggle.addEventListener('click', togglePlay);
  big.addEventListener('click', togglePlay);
  const iframe = () => slot.querySelector('iframe');
  iframe() && iframe().addEventListener('click', togglePlay);

  const tick = window.setInterval(() => {
    if (!state.ready) return;
    state.current = player.getCurrentTime() || 0;
    state.duration = player.getDuration() || state.duration;
    const ratio = state.duration ? state.current / state.duration : 0;
    played.style.width = ratio * 100 + '%';
    knob.style.left = ratio * 100 + '%';
    time.textContent = `${fmt(state.current)} / ${fmt(state.duration)}`;
  }, 400);
  layer.addEventListener('ip:teardown', () => window.clearInterval(tick));

  progress.addEventListener('pointerdown', (event) => {
    const rect = progress.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    if (state.duration) player.seekTo(ratio * state.duration, true);
  });

  layer.querySelector('[data-act="mute"]').addEventListener('click', () => {
    if (!state.ready) return;
    if (player.isMuted()) player.unMute();
    else player.mute();
  });
  layer.querySelector('[data-volume]').addEventListener('input', (event) => {
    if (!state.ready) return;
    player.unMute();
    player.setVolume(Number(event.target.value) * 100);
  });
  rateBtn.addEventListener('click', () => {
    if (!state.ready) return;
    const rates = [1, 1.25, 1.5, 2, 0.75];
    const next = rates[(rates.indexOf(Number(rateBtn.dataset.rate || 1)) + 1) % rates.length];
    rateBtn.dataset.rate = String(next);
    rateBtn.textContent = (next === 1 ? '1' : String(next)) + '×';
    player.setPlaybackRate(next);
  });
  layer.querySelector('[data-act="full"]').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else layer.requestFullscreen().catch(() => {});
  });
  layer.querySelector('[data-act="pip"]').style.display = 'none';
  layer.addEventListener('keydown', (event) => {
    if (!state.ready) return;
    if (event.key === ' ' || event.key === 'k' || event.key === 'K') { event.preventDefault(); togglePlay(); }
    else if (event.key === 'ArrowRight') player.seekTo(Math.min(state.duration, state.current + 5), true);
    else if (event.key === 'ArrowLeft') player.seekTo(Math.max(0, state.current - 5), true);
    else if (event.key === 'ArrowUp') player.setVolume(Math.min(100, player.getVolume() + 10));
    else if (event.key === 'ArrowDown') player.setVolume(Math.max(0, player.getVolume() - 10));
    else if (event.key === 'm' || event.key === 'M') { if (player.isMuted()) player.unMute(); else player.mute(); }
    else if (event.key === 'f' || event.key === 'F') layer.querySelector('[data-act="full"]').click();
  });
  return { player, layer };
}
