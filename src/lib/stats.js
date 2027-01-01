// メモの集計と、振り返りに出すものの選び方。すべて端末の中だけで計算する
import { toDateKey, dateKeyToDate } from './format.js';
import { getUi } from './uiState.js';

export const byNew = (a, b) => (a.createdAt > b.createdAt ? -1 : 1);
export const byOld = (a, b) => (a.createdAt < b.createdAt ? -1 : 1);

export function addDays(dateKey, n) {
  const d = dateKeyToDate(dateKey);
  d.setDate(d.getDate() + n);
  return toDateKey(d);
}

export function dayGap(a, b) {
  return Math.round((dateKeyToDate(b) - dateKeyToDate(a)) / 86400000);
}

// 'YYYY-MM' を n か月ずらす
export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return toDateKey(d).slice(0, 7);
}

export function monthText(ym, withYear) {
  const [y, m] = ym.split('-').map(Number);
  return withYear || y !== new Date().getFullYear() ? `${y}年${m}月` : `${m}月`;
}

export function shortDay(dateKey) {
  const [, m, d] = dateKey.split('-').map(Number);
  return `${m}/${d}`;
}

// その日を含む週の日曜日
export function weekStart(dateKey) {
  return addDays(dateKey, -dateKeyToDate(dateKey).getDay());
}

export function weekRange(start) {
  return `${shortDay(start)}〜${shortDay(addDays(start, 6))}`;
}

export function groupBy(list, keyOf) {
  const map = new Map();
  for (const x of list) {
    const k = keyOf(x);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(x);
  }
  return map;
}

export function monthsBetween(first, last) {
  const out = [];
  for (let m = first; m <= last && out.length < 240; m = addMonths(m, 1)) out.push(m);
  return out;
}

// 主タグ(1つ目のタグ)。色と「種類」はこれで決まる
export const mainTagId = (n) => (n.tagIds && n.tagIds[0]) || null;

// 日付の文字から、その日のあいだ変わらない番号を作る
function dayNumber(dateKey) {
  let h = 7;
  for (const c of dateKey) h = (h * 31 + c.charCodeAt(0)) % 100003;
  return h;
}

const URL_RE = /https?:\/\/\S+/g;

// 振り返りに出す短い言葉。文の切れ目で切り、長ければ「…」
export function shortWords(body, max = 64) {
  const text = (body || '').replace(/\n\n― 『[\s\S]*$/, '').replace(URL_RE, '').replace(/\n{2,}/g, '\n').trim();
  if (text.length <= max) return text;
  const parts = text.match(/[^。！？\n]+[。！？\n]*/g) || [text];
  let out = '';
  for (const p of parts) {
    if (out && (out + p).length > max) break;
    out += p;
    if (out.length > max) break;
  }
  return out.length > max ? `${out.slice(0, max)}…` : out.trim();
}

// ちょうど同じ日が無ければ、前後3日のうちいちばん近い日
function nearDay(days, dateKey) {
  for (const off of [0, -1, 1, -2, 2, -3, 3]) {
    const k = addDays(dateKey, off);
    if (days.has(k)) return k;
  }
  return null;
}

function monthsAgo(dateKey, n) {
  const d = dateKeyToDate(dateKey);
  const last = new Date(d.getFullYear(), d.getMonth() - n + 1, 0).getDate();
  return toDateKey(new Date(d.getFullYear(), d.getMonth() - n, Math.min(d.getDate(), last)));
}

function bestOf(list) {
  return [...list].sort((a, b) => Math.min(b.body.length, 120) - Math.min(a.body.length, 120))[0];
}

// ホームの「ふりかえり」カード(最大5枚)
export function reviewCards(notes, tags, today) {
  const cards = [];
  const days = groupBy(notes, (n) => n.dateKey);
  const weekday = dateKeyToDate(today).getDay();

  if (weekday <= 1) {
    const start = addDays(weekStart(today), -7);
    const list = notes.filter((n) => n.dateKey >= start && n.dateKey <= addDays(start, 6));
    if (list.length) {
      cards.push({ key: 'week', type: 'week', start, label: '先週のまとめ', count: list.length, days: new Set(list.map((n) => n.dateKey)).size, list });
    }
  }
  const used = new Set();
  [[1, '1か月前'], [12, '1年前']].forEach(([n, label]) => {
    const target = monthsAgo(today, n);
    const k = nearDay(days, target);
    if (!k) return;
    const note = bestOf(days.get(k));
    used.add(note.id);
    cards.push({ key: `ago${n}`, type: 'words', label: k === target ? `${label}のきょう` : `${label}のころ`, note });
  });

  // しばらく見ていないメモ: 30日以上前で、読み返しがいのある長さのもの。その日のあいだは同じ1件
  const seen = getUi('seen', {});
  const limit = addDays(today, -30);
  const old = notes.filter((n) => n.dateKey <= limit && n.body.trim().length >= 40 && !used.has(n.id) && !(seen[n.id] && seen[n.id] > limit && seen[n.id] < today));
  if (old.length) {
    const list = [...old].sort(byOld);
    cards.push({ key: 'old', type: 'words', label: 'しばらく見ていないメモ', note: list[dayNumber(today) % list.length] });
  }

  const from = addDays(today, -13);
  const count = new Map();
  for (const n of notes) if (n.dateKey >= from) (n.tagIds || []).forEach((id) => count.set(id, (count.get(id) || 0) + 1));
  const top = tags.filter((t) => count.get(t.id) >= 2).sort((a, b) => count.get(b.id) - count.get(a.id))[0];
  if (top) {
    const latest = notes.filter((n) => (n.tagIds || []).includes(top.id)).sort(byNew)[0];
    cards.push({ key: 'tag', type: 'tag', label: 'このごろ多いタグ', tag: top, count: count.get(top.id), note: latest });
  }
  return cards.slice(0, 5);
}

// 「この週の言葉」: 考えがまとまった種類を優先し、短く言い切っているものを選ぶ
const WORD_TAGS = ['心がけ', '発見', '内省', 'アイデア'];
export function weekWords(list, tags) {
  const good = new Set(tags.filter((t) => WORD_TAGS.includes(t.name)).map((t) => t.id));
  const scored = list
    .map((n) => ({ n, text: shortWords(n.body, 60) }))
    .filter((x) => x.text.replace(/\s/g, '').length >= 8)
    .map((x) => ({ ...x, s: ((x.n.tagIds || []).some((id) => good.has(id)) ? 2 : 0) + (x.text.length <= 48 ? 1 : 0) + (/…$/.test(x.text) ? -1 : 0) }))
    .sort((a, b) => b.s - a.s || byNew(a.n, b.n));
  return scored[0] || null;
}
