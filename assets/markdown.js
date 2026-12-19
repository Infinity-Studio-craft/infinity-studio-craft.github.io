// 对话渲染：模型输出可以是 Markdown 或 HTML；用户输入始终按纯文本处理。

function sanitize(html) {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function inline(text) {
  return text
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
}

function renderTable(rows) {
  const head = rows[0].split('|').filter((cell) => cell.trim() !== '').map((cell) => `<th>${inline(cell.trim())}</th>`).join('');
  const body = rows.slice(2).map((row) => `<tr>${row.split('|').filter((cell) => cell.trim() !== '').map((cell) => `<td>${inline(cell.trim())}</td>`).join('')}</tr>`).join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function renderMarkdown(source) {
  const text = sanitize(String(source == null ? '' : source));
  const parts = text.split(/```/);
  let out = '';

  parts.forEach((part, index) => {
    if (index % 2 === 1) {
      const lines = part.replace(/^\n/, '').split('\n');
      const first = lines[0].trim();
      const hasLang = /^[a-zA-Z0-9+#]+$/.test(first);
      const code = (hasLang ? lines.slice(1) : lines).join('\n');
      const lang = hasLang ? first.toLowerCase() : '';
      out += `<pre class="code"><code class="language-${lang || 'text'}">${code.replace(/</g, '&lt;')}</code></pre>`;
      return;
    }

    const lines = part.split('\n');
    let buffer = [];
    let list = null;

    const flushParagraph = () => {
      if (!buffer.length) return;
      out += `<p>${buffer.map((line) => inline(line)).join('<br>')}</p>`;
      buffer = [];
    };
    const flushList = () => {
      if (!list) return;
      out += `<${list.tag}>${list.items.map((item) => `<li>${inline(item)}</li>`).join('')}</${list.tag}>`;
      list = null;
    };

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        flushParagraph();
        flushList();
        continue;
      }

      if (/^#{1,4}\s+/.test(trimmed)) {
        flushParagraph();
        flushList();
        const level = trimmed.match(/^#+/)[0].length;
        out += `<h${level + 1}>${inline(trimmed.replace(/^#+\s+/, ''))}</h${level + 1}>`;
        continue;
      }

      if (/^>\s?/.test(trimmed)) {
        flushParagraph();
        flushList();
        out += `<blockquote>${inline(trimmed.replace(/^>\s?/, ''))}</blockquote>`;
        continue;
      }

      if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
        flushParagraph();
        flushList();
        out += '<hr>';
        continue;
      }

      if (/^\|.*\|$/.test(trimmed) && lines[i + 1] && /^\|[\s:\-|]+\|$/.test(lines[i + 1].trim())) {
        flushParagraph();
        flushList();
        const rows = [trimmed];
        i += 1;
        while (i + 1 < lines.length && /^\|.*\|$/.test(lines[i + 1].trim())) {
          rows.push(lines[i + 1].trim());
          i += 1;
        }
        out += renderTable(rows);
        continue;
      }

      const ordered = /^\d+\.\s+/.test(trimmed);
      const bullet = /^[-*]\s+/.test(trimmed);
      if (ordered || bullet) {
        flushParagraph();
        const tag = ordered ? 'ol' : 'ul';
        if (!list || list.tag !== tag) {
          flushList();
          list = { tag, items: [] };
        }
        list.items.push(trimmed.replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, ''));
        continue;
      }

      if (list) flushList();
      buffer.push(line);
    }

    flushParagraph();
    flushList();
  });

  return out;
}
