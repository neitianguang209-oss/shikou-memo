// 一覧に並べるメモ1件(探す・タグの中・月・今週・関連メモで共通)
import React from 'react';
import { formatDateHeadingWithYear, formatTime } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { sourceOf, SourceBadge } from '../lib/sources.js';
import { LinkedText, NoteLink, findUrls } from './LinkedText.js';
import { usePress } from './NoteItem.js';
import { GO, html, useMemoData } from './ui.js';

const SNIPPET_LEAD = 18;   // 一致した所がこれより後ろにあるときは、手前を「…」で省いて見せる

export function normalize(s) {
  return s.normalize('NFKC').toLowerCase();
}

// 1文字ずつそろえた文字列と、そろえた後の位置 → 元の文字の位置の対応
function indexBody(body) {
  const chars = Array.from(body);
  let norm = '';
  const map = [];
  chars.forEach((ch, i) => {
    const n = normalize(ch);
    norm += n;
    for (let k = 0; k < n.length; k++) map.push(i);
  });
  return { chars, norm, map };
}

// 一致した所(元の文字の位置で [start, end))をすべて返す
function findRanges(index, normQuery) {
  const ranges = [];
  if (!normQuery) return ranges;
  let from = 0;
  while (from <= index.norm.length - normQuery.length) {
    const at = index.norm.indexOf(normQuery, from);
    if (at === -1) break;
    ranges.push([index.map[at], index.map[at + normQuery.length - 1] + 1]);
    from = at + normQuery.length;
  }
  return ranges;
}

function Snippet({ body, query }) {
  const index = indexBody(body);
  const ranges = findRanges(index, normalize(query));
  if (ranges.length === 0) return html`<${LinkedText} text=${body} />`;
  const cut = ranges[0][0] > SNIPPET_LEAD + 6 ? ranges[0][0] - SNIPPET_LEAD : 0;

  // 1文字ごとに「どのURLの中か」「色を付けるか」を決め、同じもの同士をまとめて出す
  const n = index.chars.length;
  const urlOf = new Array(n).fill(-1);
  const urls = findUrls(body);
  if (urls.length > 0) {
    let off = 0;
    index.chars.forEach((ch, i) => {
      urlOf[i] = urls.findIndex((x) => off >= x.start && off < x.end);
      off += ch.length;
    });
  }
  const marked = new Array(n).fill(false);
  ranges.forEach(([s, e]) => { for (let i = s; i < e; i++) marked[i] = true; });

  const parts = [];
  let i = cut;
  while (i < n) {
    const u = urlOf[i];
    const at = i;
    const pieces = [];
    while (i < n && urlOf[i] === u) {
      const m = marked[i];
      let j = i;
      while (j < n && urlOf[j] === u && marked[j] === m) j++;
      const text = index.chars.slice(i, j).join('');
      pieces.push(html`<${React.Fragment} key=${i}>${m ? html`<mark class="search-highlight">${text}</mark>` : text}<//>`);
      i = j;
    }
    parts.push(u >= 0 ? html`<${NoteLink} key=${`u${at}`} href=${urls[u].url}>${pieces}<//>` : html`<${React.Fragment} key=${`t${at}`}>${pieces}<//>`);
  }
  return html`${cut > 0 ? '…' : ''}${parts}`;
}

// from: 前後のメモの並びを決めるための「どの一覧から来たか」。via: 'related' なら関連メモとして開く
export function MemoCard({ note, query, from, via, showDate, reason }) {
  const { tags, openNote, noteActions } = useMemoData();
  const open = (n, el) => openNote(n, { from, via, el });
  const { handlers, consumeSuppressed } = usePress(note, open, noteActions);
  const noteTags = (note.tagIds || []).map((id) => tags.find((t) => t.id === id)).filter(Boolean);
  const src = sourceOf(note);

  return html`
    <article
      class="memo"
      role="button"
      tabIndex="0"
      onClick=${(e) => { if (!consumeSuppressed()) open(note, e.currentTarget); }}
      ...${handlers}
    >
      <div class="memo__main">
        <div class="memo__meta">
          <span>${showDate ? `${formatDateHeadingWithYear(note.dateKey)} ` : ''}${formatTime(note.createdAt)}</span>
          ${noteTags.map((t) => html`<span key=${t.id} class="tag-chip tag-chip--mini" style=${tagColorVars(t.colorKey)}>#${t.name}</span>`)}
          ${src && html`<${SourceBadge} src=${src} compact=${true} />`}
        </div>
        <div class="memo__body">${query ? html`<${Snippet} body=${note.body} query=${query} />` : html`<${LinkedText} text=${note.body} />`}</div>
        ${reason && html`<div class="memo__why">${reason}</div>`}
      </div>
      ${GO}
    </article>
  `;
}

// メモの行を並べる白い面。行の間は細い横線
export function MemoList({ children }) {
  return html`<div class="rows">${children}</div>`;
}
