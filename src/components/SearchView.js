import htm from 'htm';
import React, { useEffect, useRef, useState } from 'react';
import * as db from '../lib/db.js';
import { formatDateHeadingWithYear, formatTime } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { sourceOf, SourceBadge, sourceText, SOURCE_KINDS } from '../lib/sources.js';
import { LinkedText, NoteLink, findUrls, pressable } from './LinkedText.js';
import { TagsView } from './TagsView.js';

const html = htm.bind(React.createElement);
const SNIPPET_LEAD = 18;   // 一致した所がこれより後ろにあるときは、手前を「…」で省いて見せる

// 別のタブへ行って戻っても、さっきの検索語のまま開く
let savedQuery = '';
let savedKind = '';

function normalize(s) {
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
    const start = index.map[at];
    const end = index.map[at + normQuery.length - 1] + 1;
    ranges.push([start, end]);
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
      const u = urls.findIndex((x) => off >= x.start && off < x.end);
      urlOf[i] = u;
      off += ch.length;
    });
  }
  const marked = new Array(n).fill(false);
  let last = 0;
  ranges.forEach(([s, e]) => {
    if (s < last) return;
    for (let i = s; i < e; i++) marked[i] = true;
    last = e;
  });

  const parts = [];
  let i = cut;
  while (i < n) {
    const u = urlOf[i];
    const pieces = [];
    while (i < n && urlOf[i] === u) {
      const m = marked[i];
      let j = i;
      while (j < n && urlOf[j] === u && marked[j] === m) j++;
      const text = index.chars.slice(i, j).join('');
      pieces.push(m ? html`<mark key=${i} class="search-highlight">${text}</mark>` : text);
      i = j;
    }
    parts.push(u >= 0 ? html`<${NoteLink} key=${`u${i}`} href=${urls[u].url}>${pieces}<//>` : pieces);
  }
  return html`${cut > 0 ? '…' : ''}${parts}`;
}

// 「探す」タブ。検索欄に何も入れていないときはタグの一覧、打つと検索結果を出す
export function SearchView({ onJumpToHome, startEditToken, onStartEditConsumed, dataVersion }) {
  // 設定の「タグを管理」から来たときは、検索語を残さずタグの一覧を出す
  if (startEditToken) savedQuery = '';
  const [query, setQuery] = useState(savedQuery);
  const [results, setResults] = useState([]);
  // どこから(本・SNS…)で絞る。検索語が空でも、選べばその種類のメモを並べる
  const [kind, setKind] = useState(startEditToken ? '' : savedKind);
  const [kindCounts, setKindCounts] = useState({});
  const [tags, setTags] = useState([]);
  const inputRef = useRef(null);
  const runId = useRef(0);

  async function search(value, k = kind) {
    const id = ++runId.current;
    const trimmed = value.trim();
    if (!trimmed && !k) {
      setResults([]);
      return;
    }
    const all = await db.getAllNotes();
    if (id !== runId.current) return;   // 打ち続けているときは、最後の入力の結果だけ出す
    const inKind = (n) => { const s = sourceOf(n); return !k || (s && s.kind === k); };
    if (!trimmed) {
      setResults(all.filter(inKind).sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1)));
      return;
    }
    const normQuery = normalize(trimmed).replace(/^[#＃]/, '');
    if (!normQuery) { setResults([]); return; }
    // タグの名前に当たったら、そのタグのメモも出す(「#」を付けて打ってもよい)
    const allTags = await db.getAllTags();
    if (id !== runId.current) return;
    const tagHits = new Set(allTags.filter((t) => normalize(t.name).includes(normQuery)).map((t) => t.id));
    const matched = all
      .filter((n) => inKind(n) && (normalize(n.body).includes(normQuery)
        || (n.tagIds || []).some((t) => tagHits.has(t))
        || normalize(sourceText(sourceOf(n))).includes(normQuery)))
      .sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));
    setResults(matched);
  }

  // 開いたとき・クラウドから変更が届いたときは、今の検索語で探し直す
  useEffect(() => {
    db.getAllTags().then(setTags);
    db.getAllNotes().then((all) => {
      const c = {};
      for (const n of all) { const s = sourceOf(n); if (s) c[s.kind] = (c[s.kind] || 0) + 1; }
      setKindCounts(c);
    }).catch(() => {});
    if (query.trim() || kind) search(query);
  }, [dataVersion]);

  function handleInput(value) {
    setQuery(value);
    savedQuery = value;
    search(value);
  }

  function pickKind(k) {
    const next = kind === k ? '' : k;
    setKind(next);
    savedKind = next;
    search(query, next);
  }

  function clear() {
    handleInput('');
    inputRef.current && inputRef.current.focus();
  }

  const trimmed = query.trim();
  const kindLabel = kind ? (SOURCE_KINDS.find((x) => x.key === kind) || {}).label : '';
  const usedKinds = SOURCE_KINDS.filter((k) => kindCounts[k.key] || k.key === kind);

  const searchHeader = html`
      <div class="view-header">
        <div class="search-box">
          <svg class="search-box__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <line x1="21" y1="21" x2="16.2" y2="16.2" />
          </svg>
          <input
            ref=${inputRef}
            class="search-input"
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            value=${query}
            placeholder="言葉・タグ・どこから(人や本の名前)で探す"
            aria-label="検索"
            onInput=${(e) => handleInput(e.target.value)}
            onKeyDown=${(e) => { if (e.key === 'Enter') e.target.blur(); }}
          />
          ${query && html`
            <button class="search-box__clear" onClick=${clear} aria-label="検索語を消す">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="8" y1="8" x2="16" y2="16" /><line x1="16" y1="8" x2="8" y2="16" /></svg>
            </button>
          `}
        </div>
        ${usedKinds.length > 0 && html`
          <div class="src-filter" role="group" aria-label="どこからで絞る">
            <span class="src-filter__label">どこから</span>
            ${usedKinds.map((k) => html`
              <button key=${k.key} type="button" class=${`src-pick__kind src-mark--${k.key}${kind === k.key ? ' is-on' : ''}`} aria-pressed=${kind === k.key} onClick=${() => pickKind(k.key)}>
                ${k.icon}<span>${k.label}</span><small>${kindCounts[k.key] || 0}</small>
              </button>
            `)}
          </div>
        `}
      </div>
  `;
  const searchResults = (trimmed || kind) ? html`
      <div class="search-results">
        ${results.length === 0 && html`<div class="view-placeholder">${trimmed ? `「${trimmed}」を含む` : ''}${kindLabel ? `${kindLabel}からの` : ''}メモはありません</div>`}
        ${results.length > 0 && html`<div class="search-count">${kindLabel ? `${kindLabel}から・` : ''}${results.length}件</div>`}
        ${results.map((n) => {
          const noteTags = (n.tagIds || []).map((id) => tags.find((t) => t.id === id)).filter(Boolean);
          return html`
            <div key=${n.id} class="search-result" ...${pressable(() => onJumpToHome(n.dateKey, n.id))}>
              <div class="search-result__meta">
                <span>${formatDateHeadingWithYear(n.dateKey)} ${formatTime(n.createdAt)}</span>
                ${sourceOf(n) && html`<${SourceBadge} src=${sourceOf(n)} compact=${true} />`}
                ${noteTags.map((t) => html`<span key=${t.id} class="tag-chip tag-chip--mini" style=${tagColorVars(t.colorKey)}>#${t.name}</span>`)}
              </div>
              <div class="search-result__body">${trimmed ? html`<${Snippet} body=${n.body} query=${trimmed} />` : html`<${LinkedText} text=${n.body} />`}</div>
            </div>
          `;
        })}
      </div>
  ` : null;

  return html`<${TagsView}
    header=${searchHeader}
    results=${searchResults}
    onJumpToHome=${onJumpToHome}
    startEditToken=${startEditToken}
    onStartEditConsumed=${onStartEditConsumed}
    dataVersion=${dataVersion}
  />`;
}
