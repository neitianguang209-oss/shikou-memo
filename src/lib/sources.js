// 「どこから」: メモのきっかけ(本・あさよみ・ニュース・SNS・人の話…)。
// メモの source に { kind, name, url } を残す。読書記録から入れた古い印(app: 'reading-log', title, page…)も読める。
// 名前の候補(最近使った人・本・アカウント)はこの端末に覚えておき、次に選ぶとき下に並べる。
import htm from 'htm';
import React from 'react';

const html = htm.bind(React.createElement);
const svg = (d) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const SOURCE_KINDS = [
  { key: 'asayomi', label: 'あさよみ', hint: '記事の題など', icon: svg(html`<circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />`) },
  { key: 'book', label: '本', hint: '書名・ページ', icon: svg(html`<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z" /><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z" />`) },
  { key: 'news', label: 'ニュース', hint: '見出し・どこの記事か', icon: svg(html`<rect x="3" y="5" width="18" height="14" rx="2" /><path d="M7 9h6M7 13h10M7 16h7" />`) },
  { key: 'sns', label: 'SNS', hint: '誰の投稿か(例: 〇〇さんのインスタ)', icon: svg(html`<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />`) },
  { key: 'person', label: '人の話', hint: '誰から聞いたか', icon: svg(html`<circle cx="12" cy="8" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />`) },
  { key: 'video', label: '動画・番組', hint: '番組名・チャンネル', icon: svg(html`<rect x="3" y="5" width="18" height="14" rx="2" /><path d="m10 9 5 3-5 3z" />`) },
  { key: 'web', label: 'ネット', hint: 'サイト名・記事の題', icon: svg(html`<circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.6 5.7 3.6 9s-1.1 6.3-3.6 9c-2.5-2.7-3.6-5.7-3.6-9S9.5 5.7 12 3z" />`) },
  { key: 'other', label: 'その他', hint: 'どこで見た・聞いたか', icon: svg(html`<circle cx="6" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="18" cy="12" r="1.3" />`) },
];
const KIND = Object.fromEntries(SOURCE_KINDS.map((k) => [k.key, k]));
export const kindOf = (key) => KIND[key] || null;

// 読書記録の古い印や、本文の最後の「― 『書名』 p.42」しかない分も、同じ形にそろえて返す。無ければ null
const SOURCE_LINE = /\n\n― 『([^』\n]+)』(?: p\.([^\n]+))?\s*$/;
export function sourceOf(note) {
  const s = note && note.source;
  if (s && typeof s === 'object') {
    if (s.kind && KIND[s.kind]) {
      return { kind: s.kind, name: String(s.name || ''), url: String(s.url || ''), sub: String(s.sub || '') };
    }
    if (s.app === 'reading-log') {
      const name = s.title ? `『${s.title}』` + (s.page ? ` p.${s.page}` : '') : '';
      return { kind: 'book', name, url: '', sub: '' };
    }
  }
  const m = note && typeof note.body === 'string' ? SOURCE_LINE.exec(note.body) : null;
  if (m) return { kind: 'book', name: `『${m[1]}』` + (m[2] ? ` p.${m[2]}` : ''), url: '', sub: '' };
  return null;
}

// 一覧や検索に出す短い一行(例: 「SNS・〇〇さん」「あさよみ ニュース・円安が…」)
export function sourceText(src) {
  if (!src) return '';
  const k = KIND[src.kind];
  const head = k ? k.label + (src.sub ? ' ' + src.sub : '') : '';
  return src.name ? `${head}・${src.name}` : head;
}

// 保存する形(空なら null)。読書記録から来た分は、元の細かい印(書名・著者・ページ)も残す
export function packSource(src, base) {
  if (!src || !src.kind || !KIND[src.kind]) return null;
  const out = { ...(base && typeof base === 'object' ? base : {}), kind: src.kind, name: (src.name || '').trim() };
  const url = (src.url || '').trim();
  if (url) out.url = url; else delete out.url;
  if (src.sub) out.sub = src.sub;
  return out;
}

// メモの横に出す小さな印
export function SourceBadge({ src, compact }) {
  if (!src) return null;
  const k = KIND[src.kind];
  const label = sourceText(src);
  const cls = `src-mark src-mark--${src.kind}${compact ? ' src-mark--compact' : ''}`;
  // リンクが残っていれば押して開ける(メモを開く操作とは分ける)
  if (src.url && /^https?:\/\//i.test(src.url)) {
    return html`<a class=${cls + ' is-link'} href=${src.url} target="_blank" rel="noopener" title=${label} onClick=${(e) => e.stopPropagation()} onPointerDown=${(e) => e.stopPropagation()}>${k && k.icon}<span>${label}</span></a>`;
  }
  return html`<span class=${cls} title=${label}>${k && k.icon}<span>${label}</span></span>`;
}

// ---- 最近使った名前(この端末だけ) ----
const RECENT_KEY = 'shikou-memo:sourceRecent';
function readRecentAll() {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    return {};
  }
}
export function recentNames(kind) {
  const list = readRecentAll()[kind];
  return Array.isArray(list) ? list.filter((x) => typeof x === 'string' && x) : [];
}
export function rememberName(kind, name) {
  const n = (name || '').trim();
  if (!kind || !n || kind === 'asayomi') return;
  try {
    const all = readRecentAll();
    all[kind] = [n, ...recentNames(kind).filter((x) => x !== n)].slice(0, 8);
    localStorage.setItem(RECENT_KEY, JSON.stringify(all));
  } catch (e) { /* 覚えられなくても書ける */ }
}

// 今までのメモから、その種類でよく使った名前を足す(どの端末でも候補が出るように)
export function namesFromNotes(notes, kind) {
  const count = new Map();
  for (const n of notes || []) {
    const s = sourceOf(n);
    if (!s || s.kind !== kind || !s.name || kind === 'asayomi') continue;
    count.set(s.name, (count.get(s.name) || 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name).slice(0, 8);
}
