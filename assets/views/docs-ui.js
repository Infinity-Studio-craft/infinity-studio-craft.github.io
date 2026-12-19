// 文档骨架：目录、锚点、进度、页内查找、代码块复制。所有产品文档共用同一套阅读体验。

import { esc, toast } from '../core.js';

function slugify(title, index) {
  const base = String(title)
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${index + 1}-${base || 'section'}`;
}

function decorateCodeBlocks(host) {
  host.querySelectorAll('.docs-section pre').forEach((pre) => {
    if (pre.dataset.ready === '1') return;
    pre.dataset.ready = '1';
    const wrap = document.createElement('div');
    wrap.className = 'docs-code';
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(pre);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn sm ghost docs-code-copy';
    button.textContent = '复制';
    button.addEventListener('click', () => {
      navigator.clipboard.writeText(pre.innerText)
        .then(() => { button.textContent = '已复制'; setTimeout(() => { button.textContent = '复制'; }, 1200); })
        .catch(() => toast('复制失败', 'bad'));
    });
    wrap.appendChild(button);
  });
}

export function renderDocs(root, config) {
  const sections = (config.sections || []).map((section, index) => ({
    id: section.id || slugify(section.title, index),
    title: section.title,
    html: section.html || `<p class="docs-text">${esc(section.text || '')}</p>`,
    index,
  }));
  const rail = config.rail || [];

  root.innerHTML = `
    <div class="docs-shell">
      <aside class="docs-rail">
        ${config.back ? `<a class="btn sm ghost" href="${esc(config.back.href)}">← ${esc(config.back.label)}</a>` : ''}
        <div class="docs-rail-title">本页目录</div>
        <nav class="docs-toc">
          ${sections.map((section) => `<a href="#${section.id}" data-toc="${section.id}"><span class="docs-toc-index">${String(section.index + 1).padStart(2, '0')}</span>${esc(section.title)}</a>`).join('')}
        </nav>
        ${rail.length ? `<div class="docs-rail-title">${esc(config.railTitle || '其他页面')}</div><div class="docs-rail-links">${rail.map((item) => `<a href="${esc(item.href)}">${esc(item.label)}</a>`).join('')}</div>` : ''}
      </aside>
      <article class="docs-body">
        <div class="docs-progress"><span id="docs-progress-bar"></span></div>
        <header class="docs-head">
          <div class="eyebrow">${esc(config.eyebrow || '文档')}</div>
          <h1>${esc(config.title)}</h1>
          ${config.lead ? `<p class="muted">${config.lead}</p>` : ''}
          <div class="row wrap docs-tools">
            <input id="docs-search" placeholder="在本文中查找" style="max-width:280px">
            <span class="small faint" id="docs-search-hit"></span>
            <span class="spacer"></span>
            <button class="btn sm" id="docs-link">复制本页链接</button>
          </div>
        </header>
        <div class="docs-sections">
          ${sections.map((section) => `
            <section class="docs-section" id="${section.id}" data-section="${section.id}">
              <h2><span class="docs-index">${String(section.index + 1).padStart(2, '0')}</span><a class="docs-anchor" href="#${section.id}">${esc(section.title)}</a></h2>
              ${section.html}
              <div class="docs-actions"><button class="btn sm ghost" data-copy-section="${section.id}">复制本节</button><a class="btn sm ghost" href="#top">回到顶部</a></div>
            </section>`).join('')}
        </div>
        ${config.footer ? `<div class="notice">${config.footer}</div>` : ''}
      </article>
    </div>`;

  document.title = `${config.title} · Infinity.Inc`;

  const tocLinks = [...root.querySelectorAll('[data-toc]')];
  const parts = [...root.querySelectorAll('.docs-section')];
  const progress = root.querySelector('#docs-progress-bar');

  const spy = () => {
    let active = parts[0];
    parts.forEach((section) => {
      if (section.getBoundingClientRect().top <= 120) active = section;
    });
    tocLinks.forEach((link) => link.classList.toggle('active', active && link.dataset.toc === active.id));
    if (progress) {
      const body = root.querySelector('.docs-body');
      const total = body ? body.scrollHeight - window.innerHeight : 0;
      const done = total > 0 ? Math.min(1, Math.max(0, document.documentElement.scrollTop / total)) : 0;
      progress.style.width = `${Math.round(done * 100)}%`;
    }
  };
  window.addEventListener('scroll', spy, { passive: true });
  spy();

  const search = root.querySelector('#docs-search');
  const hit = root.querySelector('#docs-search-hit');
  if (search && hit) {
    search.addEventListener('input', () => {
      const query = search.value.trim().toLowerCase();
      let count = 0;
      parts.forEach((section) => {
        const match = !query || section.innerText.toLowerCase().includes(query);
        section.hidden = !match;
        if (match) count += 1;
      });
      hit.textContent = query ? `${count} / ${parts.length} 节命中` : '';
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
      const text = `${section.querySelector('h2').innerText.trim()}\n\n${section.innerText.trim()}`;
      navigator.clipboard.writeText(text).then(() => toast('本节已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
    });
  });

  root.querySelectorAll('.docs-anchor').forEach((anchor) => {
    anchor.addEventListener('click', (event) => {
      event.preventDefault();
      const target = root.querySelector(`#${anchor.getAttribute('href').slice(1)}`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', anchor.getAttribute('href'));
    });
  });

  decorateCodeBlocks(root);

  if (location.hash) {
    const target = root.querySelector(location.hash);
    if (target) setTimeout(() => target.scrollIntoView({ block: 'start' }), 60);
  }
}
