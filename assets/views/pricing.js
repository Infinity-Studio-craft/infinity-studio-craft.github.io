import { MODELS } from '../catalog-data.js';
import { esc, navigate, toast } from '../core.js';

const GROUPS = [
  { key: 'all', label: '全部' },
  { key: 'open', label: '开源权重' },
  { key: 'closed', label: '闭源权重' },
  { key: 'cache', label: '支持缓存' },
  { key: 'long', label: '长上下文' },
  { key: 'thinking', label: '可调思考' },
];

const COLUMNS = [
  { key: 'id', label: '模型', align: 'left' },
  { key: 'input', label: '输入 / 百万', money: true },
  { key: 'output', label: '输出 / 百万', money: true },
  { key: 'cacheRead', label: '缓存读', money: true },
  { key: 'cacheWrite', label: '缓存写', money: true },
  { key: 'cacheStore', label: '缓存存储 / 小时', money: true },
  { key: 'batchIn', label: '批量输入', money: true },
  { key: 'batchOut', label: '批量输出', money: true },
  { key: 'context', label: '上下文', align: 'left' },
  { key: 'thinking', label: '思考档位', align: 'left' },
  { key: 'multiplier', label: '倍率' },
  { key: 'open', label: '权重', align: 'left' },
];

function moneyText(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (number === 0) return '免费';
  return String(number);
}

function cellText(model, column) {
  const raw = model[column.key];
  if (column.money) return moneyText(raw);
  if (column.key === 'thinking') return Array.isArray(raw) ? raw.join(' · ') : '—';
  if (column.key === 'open') return raw ? '开源' : '闭源';
  return raw === undefined || raw === null || raw === '' ? '—' : String(raw);
}

function longContext(model) {
  const text = String(model.context || '');
  if (!/M$/i.test(text)) return false;
  return parseFloat(text) >= 1;
}

export function paintPricing(host) {
  const shipped = MODELS.filter((model) => model.status !== 'retired');
  let group = 'all';
  let sortKey = 'input';
  let sortDir = 1;
  let query = '';

  const matches = (model) => {
    if (query && !model.id.toLowerCase().includes(query.toLowerCase())) return false;
    if (group === 'open') return Boolean(model.open);
    if (group === 'closed') return !model.open;
    if (group === 'cache') return Number(model.cacheStore) > 0;
    if (group === 'long') return longContext(model);
    if (group === 'thinking') return Array.isArray(model.thinking) && model.thinking.length > 1;
    return true;
  };

  const rows = () => {
    const list = shipped.filter(matches);
    list.sort((left, right) => {
      const a = left[sortKey];
      const b = right[sortKey];
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * sortDir;
      return String(a === undefined ? '' : a).localeCompare(String(b === undefined ? '' : b)) * sortDir;
    });
    return list;
  };

  const paint = () => {
    const list = rows();
    const cheapest = list.reduce((min, model) => (Number(model.input) < Number(min.input) ? model : min), list[0] || { input: 0 });

    host.innerHTML = `
      <div class="console-head">
        <div><h2>模型与定价</h2><p>全部 ${shipped.length} 个模型的输入、输出、缓存、批量价格与思考档位。</p></div>
        <div class="row"><button class="btn sm" id="price-csv">导出 CSV</button><a class="btn sm" href="/ai/models">模型目录</a></div>
      </div>
      <div class="card stack price-toolbar">
        <div class="row wrap" style="gap:6px" id="price-groups">
          ${GROUPS.map((item) => `<button class="btn sm${item.key === group ? ' primary' : ''}" data-group="${item.key}">${esc(item.label)}</button>`).join('')}
        </div>
        <div class="row wrap">
          <input id="price-search" placeholder="按模型名筛选" value="${esc(query)}" style="max-width:280px">
          <span class="spacer"></span>
          <span class="small faint">${list.length} 个 · 最低输入 ${moneyText(cheapest && cheapest.input)}</span>
        </div>
      </div>
      <div class="card price-table" id="price-table">${list.length ? table(list, cheapest) : '<div class="empty-state"><p class="small faint">没有匹配的模型，换一个筛选条件。</p></div>'}</div>`;

    host.querySelectorAll('[data-group]').forEach((button) => {
      button.addEventListener('click', () => { group = button.dataset.group; paint(); });
    });
    host.querySelectorAll('[data-sort]').forEach((cell) => {
      cell.addEventListener('click', () => {
        if (sortKey === cell.dataset.sort) sortDir = -sortDir;
        else { sortKey = cell.dataset.sort; sortDir = 1; }
        paint();
      });
    });
    const search = host.querySelector('#price-search');
    if (search) {
      search.addEventListener('input', () => {
        query = search.value;
        const position = search.selectionStart;
        paint();
        const next = host.querySelector('#price-search');
        if (next) {
          next.focus();
          next.setSelectionRange(position, position);
        }
      });
    }
    host.querySelectorAll('tr[data-model]').forEach((row) => {
      row.addEventListener('click', () => navigate(`/ai/chat?model=${encodeURIComponent(row.dataset.model)}`));
    });
    const csv = host.querySelector('#price-csv');
    if (csv) {
      csv.addEventListener('click', () => {
        const header = COLUMNS.map((column) => `"${column.label}"`).join(',');
        const body = list.map((model) => COLUMNS.map((column) => {
          const raw = model[column.key];
          const text = Array.isArray(raw) ? raw.join('|') : raw === undefined || raw === null ? '' : String(raw);
          return `"${text.replace(/"/g, '""')}"`;
        }).join(',')).join('\n');
        const blob = new Blob([`\ufeff${header}\n${body}`], { type: 'text/csv;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'infinity-ai-pricing.csv';
        link.click();
        toast('已导出定价表', 'ok');
      });
    }
  };

  const table = (list, cheapest) => `<table><thead><tr>${COLUMNS.map((column) => {
    const arrow = column.key === sortKey ? (sortDir > 0 ? ' ↑' : ' ↓') : '';
    return `<th class="${column.align === 'left' ? '' : 'num'}${column.key === sortKey ? ' sorted' : ''}" data-sort="${column.key}">${esc(column.label)}${arrow}</th>`;
  }).join('')}</tr></thead><tbody>${list.map((model) => `<tr data-model="${esc(model.id)}">${COLUMNS.map((column) => {
    const text = cellText(model, column);
    const classes = [column.align === 'left' ? '' : 'num', column.key === 'id' ? 'mono' : 'small'];
    if (column.key === 'input' && cheapest && model.input === cheapest.input) classes.push('cheapest');
    return `<td class="${classes.filter(Boolean).join(' ')}">${esc(text)}</td>`;
  }).join('')}</tr>`).join('')}</tbody></table>`;

  paint();
}
