import { esc, toast } from '../core.js';

const API = '/api/social/posts';

async function readPosts() {
  try {
    const response = await fetch(API, { cache: 'no-store' });
    const data = await response.json();
    return (data && data.items) || [];
  } catch {
    return [];
  }
}

function paint(items, host, user) {
  if (!items.length) {
    host.innerHTML = '<div class="social-empty">还没有动态。发第一条吧。</div>';
    return;
  }
  host.innerHTML = items.map((item) => {
    const liked = Boolean(user && Array.isArray(item.likes) && item.likes.includes(user.username));
    return `<article class="post" data-id="${esc(item.id)}">
      <span class="post-avatar">${esc((item.by || 'I').slice(0, 1).toUpperCase())}</span>
      <div class="post-body">
        <div class="post-head">
          <strong>${esc(item.by || '匿名')}</strong>
          <span class="small faint">@${esc(item.handle || 'user')} · ${esc(new Date(item.at).toLocaleString('zh-CN', { hour12: false }))}</span>
        </div>
        <p class="post-text">${esc(item.text || '')}</p>
        <div class="post-actions">
          <button class="post-act${liked ? ' active' : ''}" data-act="like">♥ <span>${(item.likes || []).length}</span></button>
          <button class="post-act" data-act="reply">评论</button>
        </div>
      </div>
    </article>`;
  }).join('');
}

export async function socialHome(root, context) {
  document.body.dataset.shell = 'social';
  const user = context && context.user;
  root.innerHTML = `<div class="social-shell">
      <aside class="social-nav">
        <div class="social-brand">Infinity</div>
        <nav>
          <a class="on" href="/social">首页</a>
          <a href="/social/explore">探索</a>
          <a href="/social/notifications">通知</a>
          <a href="/social/bookmarks">书签</a>
          <a href="/account">个人资料</a>
        </nav>
        <a class="btn primary social-compose-btn" href="/social">发帖</a>
      </aside>
      <main class="social-feed">
        <header class="social-head">
          <h1>首页</h1>
          <div class="social-tabs"><button class="on">为你推荐</button><button>正在关注</button></div>
        </header>
        <div class="social-composer">
          <span class="post-avatar">${esc(((user && (user.display_name || user.username)) || 'I').slice(0, 1).toUpperCase())}</span>
          <textarea id="social-text" rows="2" maxlength="280" placeholder="有什么新鲜事？"></textarea>
          <button class="btn primary sm" id="social-post">发帖</button>
        </div>
        <section id="social-list" class="social-list"><div class="small faint">正在读取动态…</div></section>
      </main>
      <aside class="social-side">
        <div class="social-card"><div class="small faint">搜索</div><input class="input" placeholder="搜索 Infinity"></div>
        <div class="social-card"><div class="label">正在发生</div>
          <ul class="social-trends">
            <li><strong>#InfinityVideo</strong><span class="small faint">视频站上线</span></li>
            <li><strong>#InfinityStudio</strong><span class="small faint">视频粗剪</span></li>
            <li><strong>#InfinityAI</strong><span class="small faint">模型与对话</span></li>
          </ul>
        </div>
      </aside>
    </div>`;

  const listHost = root.querySelector('#social-list');
  let items = await readPosts();
  paint(items, listHost, user);

  const textBox = root.querySelector('#social-text');
  const postBtn = root.querySelector('#social-post');
  postBtn.addEventListener('click', async () => {
    const text = textBox.value.trim();
    if (!text) return;
    const response = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) }).catch(() => null);
    if (!response || !response.ok) {
      toast('发布失败', 'bad');
      return;
    }
    textBox.value = '';
    items = (await response.json()).items || items;
    paint(items, listHost, user);
    toast('已发布', 'ok');
  });

  listHost.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-act="like"]');
    if (!button) return;
    const article = button.closest('.post');
    const id = article && article.dataset.id;
    if (!id) return;
    const response = await fetch(API + '/' + encodeURIComponent(id) + '/like', { method: 'POST' }).catch(() => null);
    if (!response || !response.ok) return;
    items = (await response.json()).items || items;
    paint(items, listHost, user);
  });

  document.title = '首页 · Infinity';
}
