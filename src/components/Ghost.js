// 読み込み中の灰色の枠。表示後と同じ部品(同じCSS)で組み、行数と高さは前に開いたときのものを使う
import React, { useLayoutEffect } from 'react';
import { getUi, setUi } from '../lib/uiState.js';
import { html } from './ui.js';

const MAX_ROWS = 8;

export function recall(key, fallback) {
  const v = getUi(`ghost.${key}`, undefined);
  return v === undefined || v === null || Array.isArray(v) !== Array.isArray(fallback) || typeof v !== typeof fallback ? fallback : v;
}

export function remember(key, value) {
  if (JSON.stringify(getUi(`ghost.${key}`, null)) !== JSON.stringify(value)) setUi(`ghost.${key}`, value);
}

// 表示できたとき・離れるときに、画面の形を覚える。read(要素) が覚える値を返す
export function useShape(key, ref, read, deps) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const save = () => { const v = el.isConnected && el.offsetWidth ? read(el) : null; if (v) remember(key, v); };
    save();
    // 開け閉めや、裏にあった画面が表に出たときも覚え直す(動きが落ち着いてから1回)
    let timer = null;
    const watch = new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(save, 400); });
    watch.observe(el);
    window.addEventListener('pagehide', save);
    return () => { clearTimeout(timer); watch.disconnect(); window.removeEventListener('pagehide', save); save(); };
  }, deps);
}

// かたまりごとの、メモの行の高さ(「すべて見る」の行は負の数)。閉じているかたまりは空
export function readGroups(el) {
  return [...el.children].slice(0, 12).map((g) => [...g.querySelectorAll('.memo, .acc__all')].slice(0, MAX_ROWS).map((m) => (m.classList.contains('memo') ? 1 : -1) * m.offsetHeight));
}

const T = ({ w }) => html`<i class="g" style=${{ width: w }}>${'\u00a0'}</i>`;
const Box = ({ children, cls = '' }) => html`<div class=${`ghost ${cls}`} role="status" aria-label="読み込み中">${children}</div>`;

function MemoRow({ h }) {
  const lines = Math.max(1, Math.min(4, Math.round((h - 52) / 25)));
  return html`
    <div class="memo" style=${{ height: `${h}px` }}>
      <div class="memo__main">
        <div class="memo__meta"><${T} w="40%" /></div>
        <div class="memo__body">${Array.from({ length: lines }, (_, i) => html`<div key=${i}><${T} w=${i === lines - 1 && lines > 1 ? '55%' : '96%'} /></div>`)}</div>
      </div>
    </div>
  `;
}
const Rows = ({ rows }) => rows.length > 0 && html`<div class="rows">${rows.map((h, i) => html`<${MemoRow} key=${i} h=${h} />`)}</div>`;

function Acc({ rows = [], plain }) {
  return html`
    <div class=${`acc${plain ? ' acc--plain' : ''}`}>
      <div class="acc__head"><span class="acc__title"><${T} w="7em" /></span><span class="acc__aside"><${T} w="2em" /></span></div>
      ${rows.length > 0 && html`<div class="acc__body"><${Rows} rows=${rows.filter((h) => h > 0)} />${rows.filter((h) => h < 0).map((h, i) => html`<div key=${i} class="acc__all" style=${{ height: `${-h}px` }}><${T} w="8em" /></div>`)}</div>`}
    </div>
  `;
}
const Accs = ({ groups, plain }) => groups.map((rows, i) => html`<${Acc} key=${i} rows=${rows} plain=${plain} />`);

export function GhostTag() {
  return html`<${Box} cls="page__body"><${Accs} groups=${recall('tag', [[102, 102, 102]])} plain=${true} /><//>`;
}

export function GhostMonth() {
  return html`
    <${Box} cls="page__body">
      ${recall('month', [[102], [102], [102]]).map((rows, i) => html`
        <div key=${i} class="day-group"><div class="day-group__head"><span class="day-group__ghost"><${T} w="9em" /></span></div><${Rows} rows=${rows} /></div>
      `)}
    <//>
  `;
}

const Chip = ({ w }) => html`<span class="choice__item"><${T} w=${w} /></span>`;

export function GhostFind() {
  return html`
    <${Box}>
      <div class="find__bar">
        <div class="find__row">${[0, 1, 2].map((i) => html`<span key=${i} class="drop"><${T} w="3em" /></span>`)}</div>
        <div class="find__sum"><${T} w="5em" /></div>
      </div>
      <div class="page__body">
        <div class="choice"><${Chip} w="4em" /><${Chip} w="3em" /></div>
        <div class="surface"><${Accs} groups=${recall('find', [[], [], [], [], [], []])} /></div>
        ${getUi('find.group', 'tag') === 'tag' && html`<div class="u-btn u-btn--wide ghost__btn"></div>`}
      </div>
    <//>
  `;
}

export function GhostOverview() {
  const { months, tags, diary, panels = [] } = recall('overview', { months: 4, tags: 6, diary: 1 });
  const fit = (i) => (panels[i] ? { height: `${panels[i]}px` } : undefined);
  return html`
    <${Box} cls="page__body">
      <div class="panel" style=${fit(0)}>
        <div class="panel__head"><h2><${T} w="6em" /></h2>${diary ? html`<div class="choice"><${Chip} w="2em" /><${Chip} w="2em" /></div>` : null}</div>
        <div class="map">
          ${Array.from({ length: months }, (_, i) => html`<div key=${i} class="map__month"><span class="map__grid"></span><span class="map__name"><${T} w="3em" /></span><span class="map__bar"></span></div>`)}
        </div>
        <p class="u-note"><${T} w="80%" /></p>
      </div>
      <div class="panel" style=${fit(1)}>
        <div class="panel__head"><h2><${T} w="5em" /></h2></div>
        ${Array.from({ length: tags }, (_, i) => html`<div key=${i} class="hbar"><span><${T} w="4em" /></span><span class="hbar__track"><${T} w=${`${90 - i * 9 > 8 ? 90 - i * 9 : 8}%`} /></span><b><${T} w="1.4em" /></b></div>`)}
      </div>
      ${diary ? html`<div class="panel" style=${fit(2)}><div class="panel__head"><h2><${T} w="8em" /></h2></div><div class="cols cols--weeks"><div></div></div><p class="u-note"><${T} w="80%" /></p></div>` : null}
    <//>
  `;
}

export function GhostWeek() {
  const { words, groups } = recall('week', { words: 110, groups: [[102, 102], [], []] });
  return html`
    <${Box} cls="page__body">
      <div class="panel"><div class="panel__head"><h2><${T} w="6em" /></h2><span class="panel__aside"><${T} w="4em" /></span></div><div class="cols"><div></div></div></div>
      ${words > 0 && html`<div class="panel" style=${{ height: `${words}px` }}><span class="panel__aside"><${T} w="9em" /></span><p class="words"><${T} w="85%" /></p></div>`}
      <div class="u-btn u-btn--wide ghost__btn"></div>
      ${groups.length > 0 && html`<div class="surface"><${Accs} groups=${groups} /></div>`}
    <//>
  `;
}

export function GhostTags() {
  return html`
    <${Box} cls="page__body">
      <div class="u-btn u-btn--wide ghost__btn"></div>
      <div class="list-card">${Array.from({ length: recall('tags', 8) }, (_, i) => html`<div key=${i} class="tag-row"><div class="tag-row__main"><span class="tag-row__name"><${T} w="5em" /></span><span class="tag-row__count"><${T} w="2em" /></span></div></div>`)}</div>
      <p class="u-note"><${T} w="85%" /></p>
    <//>
  `;
}

export function GhostReader() {
  const { card, rows } = recall('reader', { card: 220, rows: [124, 124] });
  const lines = Math.max(1, Math.min(14, Math.floor((card - 90) / 32)));
  return html`
    <${Box} cls="reader">
      <div class="reader__card" style=${{ height: `${card}px` }}>
        <div class="reader__date"><${T} w="11em" /></div>
        <div class="reader__body">${Array.from({ length: lines }, (_, i) => html`<div key=${i}><${T} w=${i === lines - 1 ? '60%' : '97%'} /></div>`)}</div>
      </div>
      ${rows.length > 0 && html`<${Acc} rows=${rows} />`}
    <//>
    <div class="reader__bar"><span class="u-btn ghost__btn ghost__btn--m"></span><span class="u-btn ghost__btn ghost__btn--l"></span><span class="u-btn u-btn--icon ghost__btn"></span></div>
  `;
}

// ホーム: その日のメモ。[行の高さ, 面の高さ, 面の幅]。前に開いたのが別の日なら、まだメモの無い日の形にする
export function readHome(el) {
  return [...el.querySelectorAll('.note-row, .tl-row, .diary-row')].slice(0, MAX_ROWS).map((r) => {
    const s = r.querySelector('.note-bubble, .tl-card') || r;
    return [r.offsetHeight, s.offsetHeight, s.offsetWidth];
  });
}

export function GhostHome({ variant, dateKey }) {
  const { day, rows } = recall('home', { day: '', rows: [] });
  const list = day === dateKey ? rows : [];
  const lines = (h) => Array.from({ length: Math.max(1, Math.floor((h - 18) / 27)) }, (_, i) => html`<div key=${i}><${T} w="92%" /></div>`);
  if (!list.length) return html`<${Box} cls="home__empty"><div><${T} w="13em" /></div><span class="home__empty-write ghost__btn"></span><//>`;
  const items = list.map(([h, sh, sw], i) => {
    if (variant === 'timeline') return html`<div key=${i} class="tl-row" style=${{ height: `${h}px` }}><div class="tl-time"><i class="g" aria-hidden="true">00:00</i></div><div class="tl-rail"><span class="tl-dot"></span></div><div class="tl-main"><div class="tl-card" style=${{ height: `${sh}px` }}><div class="note-text">${lines(sh)}</div></div></div></div>`;
    if (variant === 'diary') return html`<div key=${i} class="diary-row" style=${{ height: `${h}px` }}><div class="diary-meta"><i class="g" aria-hidden="true">00:00</i></div><div class="note-text">${lines(h - 34)}</div></div>`;
    return html`<div key=${i} class="note-row" style=${{ height: `${h}px` }}><span class="note-time"><i class="g" aria-hidden="true">00:00</i></span><div class="note-bubble-col"><div class="note-bubble" style=${{ height: `${sh}px`, width: `${sw}px` }}><div class="note-text">${lines(sh)}</div></div></div></div>`;
  });
  return html`<${Box} cls=${variant === 'timeline' ? 'tl-list' : variant === 'diary' ? 'diary-paper' : ''}>${items}<//>`;
}

// じぶんの「問い」: 上から順に [種類, 高さ]。問いの並びは行ごとの高さ
const KINDS = ['jibun-today', 'jibun-catch', 'jibun-fold', 'jibun-section', 'jibun-card--list'];
export function readJibun(form) {
  const kids = [...form.parentElement.children];
  const from = kids.findIndex((k) => k.classList.contains('jibun-today') || k === form);
  return kids.slice(from, from + 10).map((k) => {
    const kind = KINDS.findIndex((c) => k.classList.contains(c));
    return [kind, kind === 4 ? [...k.children].slice(0, MAX_ROWS).map((q) => q.offsetHeight) : k.offsetHeight];
  }).filter(([kind]) => kind >= 0);
}

// じぶん: 今日の問いと問いの行 / 区切りごとのカード
export function GhostJibun({ section }) {
  const row = (h, i) => html`<div key=${i} class="jibun-q" style=${{ height: `${h}px` }}><span class="jibun-q__main"><span class="jibun-q__text"><${T} w="88%" /></span><span class="jibun-meta"><${T} w="7em" /></span></span></div>`;
  if (section === 'questions') {
    const shape = recall('jibun', [[0, 110], [1, 44], [3, 19], [4, [74, 74, 74, 74, 74]]]);
    return html`<${Box}>${shape.map(([kind, h], i) => {
      const size = { height: `${h}px` };
      if (kind === 0) return html`<div key=${i} class="jibun-card jibun-today" style=${size}><span class="jibun-today__main"><span class="jibun-today__label"><${T} w="9em" /></span><span class="jibun-today__q"><${T} w="85%" /></span></span></div>`;
      if (kind === 1) return html`<div key=${i} class="jibun-catch ghost__catch"><span></span><span></span></div>`;
      if (kind === 2) return html`<div key=${i} class="jibun-fold jibun-fold--card ghost__fold" style=${size}><${T} w="7em" /></div>`;
      if (kind === 3) return html`<div key=${i} class="jibun-section" style=${size}><${T} w="7em" /></div>`;
      return html`<div key=${i} class="jibun-card jibun-card--list">${h.map(row)}</div>`;
    })}<//>`;
  }
  return html`
    <${Box}>
      ${section === 'review' && html`<div class="jibun-month"><b><${T} w="8em" /></b></div>`}
      ${[0, 1, 2].map((i) => html`<div key=${i} class="jibun-card"><div class="jibun-meta"><${T} w="6em" /></div><div class="story-hero__one"><${T} w="85%" /></div><div class="story-hero__note"><${T} w="92%" /></div></div>`)}
    <//>
  `;
}

// 書く画面: タグが届くまでの「種類」
export function GhostChips() {
  return html`<div class="choice ghost" aria-hidden="true">${Array.from({ length: recall('tags', 8) }, (_, i) => html`<${Chip} key=${i} w=${`${2 + (i % 3)}em`} />`)}</div>`;
}
export const rememberTags = (n) => { if (n) remember('tags', n); };
