// 文档骨架：一次只显示一章，侧栏列出全部章节，带上一章/下一章、锚点与页内查找。

import { esc, toast } from '../core.js';

function slugify(title, index) {
  const base = String(title)
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${index + 1}-${base || 'section'}`;
}

function decorateCodeBlocks(scope) {
  scope.querySelectorAll('pre').forEach((pre) => {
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
        <input id="docs-search" placeholder="搜索章节" class="docs-search">
        <div class="docs-rail-title">${sections.length} 章</div>
        <nav class="docs-toc">
          ${sections.map((section) => `<a href="#${section.id}" data-toc="${section.id}"><span class="docs-toc-index">${String(section.index + 1).padStart(2, '0')}</span><span class="docs-toc-text">${esc(section.title)}</span></a>`).join('')}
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
            <span class="small faint" id="docs-position"></span>
            <span class="spacer"></span>
            <button class="btn sm" id="docs-link">复制本章链接</button>
          </div>
        </header>
        <div class="docs-stage" id="docs-stage"></div>
        <nav class="docs-pager">
          <button class="btn sm" id="docs-prev">← 上一章</button>
          <span class="small faint" id="docs-pager-label"></span>
          <button class="btn sm primary" id="docs-next">下一章 →</button>
        </nav>
        ${config.footer ? `<div class="notice">${config.footer}</div>` : ''}
      </article>
    </div>`;

  document.title = `${config.title} · Infinity.Inc`;

  const stage = root.querySelector('#docs-stage');
  const tocLinks = [...root.querySelectorAll('[data-toc]')];
  const position = root.querySelector('#docs-position');
  const pagerLabel = root.querySelector('#docs-pager-label');
  const prevBtn = root.querySelector('#docs-prev');
  const nextBtn = root.querySelector('#docs-next');
  let current = 0;

  const paintChapter = (index) => {
    const section = sections[index];
    if (!section) return;
    current = index;
    stage.innerHTML = `
      <section class="docs-section" id="${section.id}">
        <div class="docs-chapter-head">
          <span class="docs-chapter-index">第 ${index + 1} 章 / 共 ${sections.length} 章</span>
          <h2>${esc(section.title)}</h2>
        </div>
        <div class="docs-chapter-body">${section.html}</div>
        <div class="docs-actions">
          <button class="btn sm ghost" id="copy-chapter">复制本章</button>
          <span class="spacer"></span>
          <span class="small faint">${section.html.replace(/<[^>]+>/g, '').trim().length} 字</span>
        </div>
      </section>`;
    tocLinks.forEach((link, i) => {
      link.classList.toggle('active', i === index);
      link.classList.toggle('visited', i < index);
    });
    if (position) position.textContent = `${index + 1} / ${sections.length}`;
    if (pagerLabel) pagerLabel.textContent = section.title;
    if (prevBtn) prevBtn.disabled = index === 0;
    if (nextBtn) nextBtn.disabled = index === sections.length - 1;
    history.replaceState(null, '', '#' + section.id);
    root.querySelector('.docs-body').scrollIntoView({ block: 'start', behavior: 'smooth' });
    const copy = stage.querySelector('#copy-chapter');
    if (copy) {
      copy.addEventListener('click', () => {
        const text = `${section.title}\n\n${stage.innerText.trim()}`;
        navigator.clipboard.writeText(text).then(() => toast('本章已复制', 'ok')).catch(() => toast('复制失败', 'bad'));
      });
    }
    decorateCodeBlocks(stage);
  };

  tocLinks.forEach((link, index) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      paintChapter(index);
    });
  });

  if (prevBtn) prevBtn.addEventListener('click', () => paintChapter(Math.max(0, current - 1)));
  if (nextBtn) nextBtn.addEventListener('click', () => paintChapter(Math.min(sections.length - 1, current + 1)));

  document.addEventListener('keydown', (event) => {
    if (event.target && /input|textarea/i.test(event.target.tagName)) return;
    if (event.key === 'ArrowRight' && current < sections.length - 1) paintChapter(current + 1);
    if (event.key === 'ArrowLeft' && current > 0) paintChapter(current - 1);
  });

  const search = root.querySelector('#docs-search');
  if (search) {
    search.addEventListener('input', () => {
      const query = search.value.trim().toLowerCase();
      let hits = 0;
      tocLinks.forEach((link, index) => {
        const section = sections[index];
        const match = !query || (section.title + section.html).toLowerCase().includes(query);
        link.hidden = !match;
        if (match) hits += 1;
      });
      if (query && hits === 0) toast('没有匹配的章节', 'bad');
    });
  }

  const copyLink = root.querySelector('#docs-link');
  if (copyLink) {
    copyLink.addEventListener('click', () => {
      const url = location.origin + location.pathname + '#' + sections[current].id;
      navigator.clipboard.writeText(url).then(() => toast('本章链接已复制', 'ok')).catch(() => toast(url, 'ok'));
    });
  }

  const startIndex = Math.max(0, sections.findIndex((section) => '#' + section.id === location.hash));
  paintChapter(startIndex);
}
