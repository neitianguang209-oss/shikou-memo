// 今週のふりかえり。前後の週へは横に送る
import React, { useMemo, useRef } from 'react';
import { swap } from '../lib/nav.js';
import { growBars, useOnceVisible, useSwipe } from '../lib/motion.js';
import { formatDateHeading, todayDateKey } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { addDays, byOld, mainTagId, weekRange, weekStart, weekWords } from '../lib/stats.js';
import { Breadcrumbs } from './Breadcrumbs.js';
import { Accordion } from './Accordion.js';
import { MemoCard, MemoList } from './MemoCard.js';
import { GhostWeek, readGroups, useShape } from './Ghost.js';
import { Words } from './Words.js';
import { Blank, Gate, GO, html, ICON, useMemoData } from './ui.js';

const NAMES = ['日', '月', '火', '水', '木', '金', '土'];

function Body({ start }) {
  const { notes, tags, openNote, openDay, write } = useMemoData();
  const today = todayDateKey();
  const cols = useRef(null);
  const box = useRef(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const list = useMemo(() => notes.filter((n) => n.dateKey >= start && n.dateKey <= addDays(start, 6)).sort(byOld), [notes, start]);
  const perDay = days.map((k) => list.filter((n) => n.dateKey === k));
  const max = Math.max(3, ...perDay.map((x) => x.length));
  const words = weekWords(list, tags);
  const color = new Map(tags.map((t) => [t.id, t.colorKey]));
  useOnceVisible(cols, growBars);
  useShape('week', box, (el) => ({ words: (el.querySelector('.panel--words') || {}).offsetHeight || 0, groups: el.querySelector('.surface') ? readGroups(el.querySelector('.surface')) : [] }), [start, notes]);
  const filled = perDay.map((l, i) => ({ day: days[i], l })).filter((x) => x.l.length).reverse();
  return html`
    <div class="page__stack" ref=${box}>
    <section class="panel" ref=${cols}>
      <div class="panel__head"><h2>${list.length}件のメモ</h2><span class="panel__aside">${filled.length}日書いた</span></div>
      <div class="cols">
        ${perDay.map((l, i) => html`
          <button key=${days[i]} type="button" disabled=${days[i] > today} aria-label=${`${formatDateHeading(days[i])} ${l.length}件`} onClick=${() => openDay(days[i])}>
            <b>${l.length || ''}</b>
            <span class="cols__box"><span class="cols__stack" data-grow="y" style=${{ height: `${(l.length / max) * 100}%` }}>${l.map((n) => html`<i key=${n.id} style=${color.get(mainTagId(n)) ? tagColorVars(color.get(mainTagId(n))) : null}></i>`)}</span></span>
            <small class=${days[i] === today ? 'is-today' : ''}>${NAMES[i]}</small>
          </button>
        `)}
      </div>
    </section>
    ${words && html`
      <button type="button" class="panel panel--words" onClick=${(e) => openNote(words.n, { el: e.currentTarget })}>
        <span class="panel__main">
          <span class="panel__aside">この週の言葉・${formatDateHeading(words.n.dateKey)}</span>
          <${Words} key=${start} text=${words.text} place=${`week.${start}`} />
        </span>
        ${GO}
      </button>
    `}
    ${!list.length && html`<${Blank} text="この週のメモはありません" />`}
    <button type="button" class="u-btn u-btn--wide" onClick=${() => write({ placeholder: 'この1週間で、気づいたこと・変わったこと' })}>ふりかえりを書く</button>
    ${filled.length > 0 && html`<div class="surface">${filled.map((x, i) => html`
      <${Accordion} key=${x.day} id=${`week.${x.day}`} title=${formatDateHeading(x.day)} aside=${`${x.l.length}件`} open=${i === 0}>
        ${() => html`<${MemoList}>${x.l.map((n) => html`<${MemoCard} key=${n.id} note=${n} from=${{ ids: list.map((y) => y.id) }} />`)}<//>`}
      <//>
    `)}</div>`}
    </div>
  `;
}

export function WeekReview({ entry }) {
  const { notes } = useMemoData();
  const start = entry.start || weekStart(todayDateKey());
  const now = weekStart(todayDateKey());
  const first = notes.length ? weekStart(notes.reduce((m, n) => (n.dateKey < m ? n.dateKey : m), start)) : start;
  function go(dir) {
    const next = addDays(start, dir * 7);
    if (next < first || next > now) return;
    swap({ type: 'week', start: next }, { type: 'pan', dir });
  }
  const swipe = useSwipe(go);
  return html`
    <div class="page">
      <header class="page__head">
        <${Breadcrumbs} />
        <div class="stepper">
          <button type="button" disabled=${start <= first} onClick=${() => go(-1)} aria-label="前の週">${ICON.left}</button>
          <strong>${weekRange(start)}${start === now ? '(今週)' : ''}</strong>
          <button type="button" disabled=${start >= now} onClick=${() => go(1)} aria-label="次の週">${ICON.right}</button>
        </div>
      </header>
      <${Gate} ghost=${html`<${GhostWeek} />`}><div class="page__body" data-pan ...${swipe}><${Body} start=${start} /></div><//>
    </div>
  `;
}
