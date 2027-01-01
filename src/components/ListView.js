// タグの中・月の中。上の帯か横なぞりで隣へ(Pan)、見出しは上に残る(Tracking)
import React, { useEffect, useMemo, useRef } from 'react';
import { swap } from '../lib/nav.js';
import { useSwipe, reduced } from '../lib/motion.js';
import { formatDateHeadingWithYear } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { byNew, groupBy, monthText } from '../lib/stats.js';
import { Breadcrumbs } from './Breadcrumbs.js';
import { Accordion } from './Accordion.js';
import { MemoCard, MemoList } from './MemoCard.js';
import { GhostMonth, GhostTag, readGroups, useShape } from './Ghost.js';
import { Blank, Gate, html, useMemoData } from './ui.js';

// 横に並ぶ帯。選んでいるものが必ず見える位置に来る
function Strip({ label, items, value, onPick }) {
  const box = useRef(null);
  useEffect(() => {
    const el = box.current;
    const on = el && el.querySelector('.is-on');
    if (on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: reduced() ? 'auto' : 'smooth' });
  }, [value, items.length]);
  return html`
    <div class="strip" ref=${box} role="radiogroup" aria-label=${label} data-noswipe>
      ${items.map((x) => html`
        <button key=${x.key} type="button" role="radio" aria-checked=${value === x.key} class=${`strip__item${value === x.key ? ' is-on' : ''}`} style=${x.style || null} onClick=${() => onPick(x.key)}>
          ${x.style !== undefined && html`<i class=${`tag-dot tag-dot--lg${x.style ? '' : ' tag-dot--muted'}`}></i>`}<span>${x.label}</span><small>${x.count}</small>
        </button>
      `)}
    </div>
  `;
}

function usePanSwipe(keys, value, go) {
  return useSwipe((dir) => {
    const next = keys[keys.indexOf(value) + dir];
    if (next !== undefined) go(next, dir);
  });
}

export function TagView({ entry }) {
  const { notes, tags, ready, write } = useMemoData();
  const box = useRef(null);
  const tagId = entry.tagId || '';
  const items = useMemo(() => {
    const count = (id) => notes.filter((n) => (id ? (n.tagIds || []).includes(id) : !(n.tagIds || []).length)).length;
    const none = count('');
    return [
      ...tags.map((t) => ({ key: t.id, label: t.name, count: count(t.id), style: tagColorVars(t.colorKey) })),
      ...(none || !tagId ? [{ key: '', label: 'タグなし', count: none, style: null }] : []),
    ];
  }, [notes, tags, tagId]);
  const list = notes.filter((n) => (tagId ? (n.tagIds || []).includes(tagId) : !(n.tagIds || []).length)).sort(byNew);
  const months = [...groupBy(list, (n) => n.dateKey.slice(0, 7))];
  const keys = items.map((x) => x.key);
  function go(key) {
    if (key === tagId) return;
    swap({ type: 'tag', tagId: key }, { type: 'pan', dir: keys.indexOf(key) > keys.indexOf(tagId) ? 1 : -1 });
  }
  const swipe = usePanSwipe(keys, tagId, go);
  useShape('tag', box, readGroups, [ready, tagId, notes]);
  return html`
    <div class="page page--strip">
      <header class="page__head"><${Breadcrumbs} /><${Strip} label="タグ" items=${items} value=${tagId} onPick=${go} /></header>
      <${Gate} ghost=${html`<${GhostTag} />`}>
        <div class="page__body" ref=${box} data-pan ...${swipe}>
          ${list.length === 0 && html`<${Blank} text="このタグのメモはまだありません" action="このタグで書く" onAction=${() => write({ tagIds: tagId ? [tagId] : [] })} />`}
          ${months.map(([ym, group], i) => html`
            <${Accordion} key=${ym} id=${`tag.${tagId || 'none'}.${ym}`} title=${monthText(ym, i === 0)} aside=${`${group.length}件`} open=${i === 0} sticky=${true} plain=${true}>
              ${() => html`<${MemoList}>${group.map((n) => html`<${MemoCard} key=${n.id} note=${n} from=${{ tagId }} showDate=${true} />`)}<//>`}
            <//>
          `)}
        </div>
      <//>
    </div>
  `;
}

export function MonthView({ entry }) {
  const { notes, ready, openDay } = useMemoData();
  const box = useRef(null);
  const items = useMemo(() => [...groupBy([...notes].sort((a, b) => (a.dateKey < b.dateKey ? -1 : 1)), (n) => n.dateKey.slice(0, 7))]
    .map(([ym, l]) => ({ key: ym, label: monthText(ym), count: l.length })), [notes]);
  const list = notes.filter((n) => n.dateKey.startsWith(entry.month)).sort((a, b) => (a.dateKey === b.dateKey ? byNew(a, b) : a.dateKey < b.dateKey ? 1 : -1));
  const days = [...groupBy(list, (n) => n.dateKey)];
  const keys = items.map((x) => x.key);
  function go(key) {
    if (key !== entry.month) swap({ type: 'month', month: key }, { type: 'pan', dir: key > entry.month ? 1 : -1 });
  }
  const swipe = usePanSwipe(keys, entry.month, go);
  useShape('month', box, readGroups, [ready, entry.month, notes]);
  return html`
    <div class="page page--strip">
      <header class="page__head"><${Breadcrumbs} /><${Strip} label="月" items=${items} value=${entry.month} onPick=${go} /></header>
      <${Gate} ghost=${html`<${GhostMonth} />`}>
        <div class="page__body" ref=${box} data-pan ...${swipe}>
          ${list.length === 0 && html`<${Blank} text="この月のメモはありません" />`}
          ${days.map(([day, group]) => html`
            <section key=${day} class="day-group">
              <h2 class="day-group__head"><button type="button" onClick=${() => openDay(day)}>${formatDateHeadingWithYear(day)}</button></h2>
              <${MemoList}>${group.map((n) => html`<${MemoCard} key=${n.id} note=${n} from=${{ month: entry.month }} />`)}<//>
            </section>
          `)}
        </div>
      <//>
    </div>
  `;
}
