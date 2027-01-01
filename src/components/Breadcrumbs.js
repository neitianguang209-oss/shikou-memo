// パンくず: 来た道をそのまま並べ、どこへでも1回で戻れる。入りきらなければ途中を「…」にまとめる
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useNav, backTo, goRoot, goTab } from '../lib/nav.js';
import { Popover } from './Dropdown.js';
import { html, ICON, useMemoData } from './ui.js';
import { dateKeyToDate } from '../lib/format.js';
import { monthText } from '../lib/stats.js';

const NAMES = { overview: '全体', week: '今週のふりかえり', tags: 'タグの管理', settings: '設定' };

export function crumbName(e, notes, tags) {
  if (NAMES[e.type]) return NAMES[e.type];
  if (e.type === 'tag') {
    const t = tags.find((x) => x.id === e.tagId);
    return e.tagId ? `#${t ? t.name : 'タグ'}` : 'タグなし';
  }
  if (e.type === 'month') return monthText(e.month);
  if (e.type === 'note') {
    const n = notes.find((x) => x.id === e.noteId);
    if (!n) return 'メモ';
    const d = dateKeyToDate(n.dateKey);
    return `${e.via === 'related' ? '関連 ' : ''}${d.getMonth() + 1}月${d.getDate()}日`;
  }
  return '';
}

export function Breadcrumbs() {
  const nav = useNav();
  const { notes, tags } = useMemoData();
  const box = useRef(null);
  const dots = useRef(null);
  const [fold, setFold] = useState({ key: '', n: 0 });
  const [open, setOpen] = useState(false);
  const stack = nav.stacks[nav.tab];
  const items = [
    { name: 'ホーム', go: () => (nav.tab === 'home' ? goRoot('home', { type: 'out' }) : goTab('home')) },
    ...(nav.tab === 'explore' ? [{ name: '探す', go: () => goRoot('explore', { type: 'out' }) }] : []),
    ...stack.map((e, i) => ({ name: crumbName(e, notes, tags), go: () => backTo(i + 1) })),
  ];
  const key = items.map((x) => x.name).join('/');

  const hidden = fold.key === key ? fold.n : 0;

  // 入りきるまで、ホームのすぐ後ろから順に畳む
  useLayoutEffect(() => {
    const el = box.current;
    if (el && el.scrollWidth > el.clientWidth + 1 && hidden < items.length - 2) setFold({ key, n: hidden + 1 });
  }, [key, hidden]);

  const last = items.length - 1;
  const folded = items.slice(1, 1 + hidden);
  const shown = items.map((x, i) => ({ ...x, i })).filter((x) => x.i === 0 || x.i > hidden);
  return html`
    <nav class="crumbs" ref=${box} aria-label="いまいる場所">
      ${shown.map((x) => html`
        <${React.Fragment} key=${x.i}>
          ${x.i > 0 && html`<span class="crumbs__sep">${ICON.right}</span>`}
          ${x.i === hidden + 1 && hidden > 0 && html`
            <button type="button" ref=${dots} class="crumbs__item" aria-label="途中の画面を出す" onClick=${() => setOpen(true)}>…</button>
            <span class="crumbs__sep">${ICON.right}</span>
          `}
          ${x.i === last
            ? html`<span class="crumbs__item is-here" aria-current="page">${x.name}</span>`
            : html`<button type="button" class="crumbs__item" onClick=${x.go}>${x.name}</button>`}
        <//>
      `)}
      ${open && html`
        <${Popover} anchor=${dots.current} label="途中の画面" onClose=${() => setOpen(false)}>
          <div class="pop__list">
            ${folded.map((x, i) => html`<button key=${i} type="button" class="pop__item" onClick=${() => { setOpen(false); x.go(); }}><span>${x.name}</span></button>`)}
          </div>
        <//>
      `}
    </nav>
  `;
}
