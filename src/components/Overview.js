// 全体を見る。いちばん引いた画面。月やタグを押すと、そこへ寄る
import React, { useMemo, useRef } from 'react';
import { useUi } from '../lib/uiState.js';
import { growBars, reduced, useOnceVisible } from '../lib/motion.js';
import { todayDateKey, dateKeyToDate } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { addDays, byOld, groupBy, mainTagId, monthText, monthsBetween, shortDay, weekStart } from '../lib/stats.js';
import { Breadcrumbs } from './Breadcrumbs.js';
import { RadioChips } from './Choice.js';
import { Blank, Gate, html, useMemoData } from './ui.js';

const WEEKS = 8;

// 数が1回だけ数え上がる
function Num({ value }) {
  const ref = useRef(null);
  useOnceVisible(ref, (el) => {
    if (reduced() || value < 5) return;
    const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / 280);
      el.textContent = String(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1 && el.isConnected) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [value]);
  return html`<strong ref=${ref} aria-label=${String(value)}>${value}</strong>`;
}

function MiniMonth({ ym, colorOf, count, max, onOpen }) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay();
  const total = new Date(y, m, 0).getDate();
  return html`
    <button type="button" class="map__month" data-crane=${ym} aria-label=${`${monthText(ym)} ${count}件`} onClick=${(e) => onOpen(ym, e.currentTarget)}>
      <span class="map__grid" aria-hidden="true">
        ${Array.from({ length: first }, (_, i) => html`<i key=${`e${i}`} class="is-out"></i>`)}
        ${Array.from({ length: total }, (_, i) => {
          const c = colorOf.get(`${ym}-${String(i + 1).padStart(2, '0')}`);
          return html`<i key=${i} class=${c ? 'is-on' : ''} style=${c && c !== 'none' ? tagColorVars(c) : null}></i>`;
        })}
      </span>
      <span class="map__name">${monthText(ym)}<b>${count}</b></span>
      <span class="map__bar" aria-hidden="true"><i data-grow="x" style=${{ width: `${max ? (count / max) * 100 : 0}%` }}></i></span>
    </button>
  `;
}

function Body() {
  const { notes, tags, openTag, openMonth, write } = useMemoData();
  const [mode, setMode] = useUi('overview.map', 'all');
  const map = useRef(null);
  const bars = useRef(null);
  const weeks = useRef(null);
  const today = todayDateKey();
  const diary = tags.find((t) => t.name === '日記');
  const onlyDiary = mode === 'diary' && !!diary;

  const data = useMemo(() => {
    const colors = new Map(tags.map((t) => [t.id, t.colorKey]));
    const use = onlyDiary ? notes.filter((n) => (n.tagIds || []).includes(diary.id)) : notes;
    const colorOf = new Map();
    for (const n of [...use].sort(byOld)) {
      const c = onlyDiary ? diary.colorKey : colors.get(mainTagId(n));
      if (!colorOf.has(n.dateKey) || colorOf.get(n.dateKey) === 'none') colorOf.set(n.dateKey, c || 'none');
    }
    const perMonth = groupBy(use, (n) => n.dateKey.slice(0, 7));
    const first = notes.reduce((m, n) => (n.dateKey < m ? n.dateKey : m), today).slice(0, 7);
    const months = monthsBetween(first, today.slice(0, 7));
    const counts = months.map((m) => (perMonth.get(m) || []).length);
    const spread = tags.map((t) => ({ t, count: notes.filter((n) => (n.tagIds || []).includes(t.id)).length })).filter((x) => x.count).sort((a, b) => b.count - a.count);
    const diaryDays = new Set(diary ? notes.filter((n) => (n.tagIds || []).includes(diary.id)).map((n) => n.dateKey) : []);
    const thisWeek = weekStart(today);
    const run = Array.from({ length: WEEKS }, (_, i) => {
      const start = addDays(thisWeek, (i - WEEKS + 1) * 7);
      return { start, days: Array.from({ length: 7 }, (_x, d) => addDays(start, d)).filter((k) => diaryDays.has(k)).length };
    });
    return { colorOf, months, counts, max: Math.max(...counts), spread, run, diaryDays };
  }, [notes, tags, onlyDiary, today]);

  useOnceVisible(map, growBars);
  useOnceVisible(bars, growBars);
  useOnceVisible(weeks, growBars);

  if (!notes.length) return html`<${Blank} text="まだメモがありません" sub="1件書くと、ここに月の地図ができていきます。" action="書く" onAction=${() => write()} />`;
  const days = new Set(notes.map((n) => n.dateKey));
  const monthDays = [...days].filter((k) => k.startsWith(today.slice(0, 7))).length;
  const top = data.spread.length ? data.spread[0].count : 1;
  const passed = dateKeyToDate(today).getDay() + 1;
  return html`
    <div class="page__body">
      <div class="stat">
        <span><${Num} value=${notes.length} />メモ</span>
        <span><${Num} value=${days.size} />書いた日</span>
        <span><${Num} value=${monthDays} />${dateKeyToDate(today).getMonth() + 1}月に書いた日</span>
      </div>
      <section class="panel" ref=${map}>
        <div class="panel__head"><h2>月の地図</h2>
          ${diary && html`<${RadioChips} label="地図に出すメモ" options=${[{ key: 'all', label: '全部' }, { key: 'diary', label: '日記' }]} value=${mode} onChange=${setMode} />`}
        </div>
        <div class="map">${data.months.map((m, i) => html`<${MiniMonth} key=${m} ym=${m} colorOf=${data.colorOf} count=${data.counts[i]} max=${data.max} onOpen=${openMonth} />`)}</div>
        <p class="u-note">色はその日の最初のメモの種類です。月を押すと、その月のメモが開きます。</p>
      </section>
      ${data.spread.length > 0 && html`
        <section class="panel" ref=${bars}>
          <div class="panel__head"><h2>タグの分布</h2></div>
          ${data.spread.map(({ t, count }) => html`
            <button key=${t.id} type="button" class="hbar" style=${tagColorVars(t.colorKey)} onClick=${(e) => openTag(t.id, e.currentTarget)}>
              <span>${t.name}</span><span class="hbar__track"><i data-grow="x" style=${{ width: `${(count / top) * 100}%` }}></i></span><b>${count}</b>
            </button>
          `)}
        </section>
      `}
      ${diary && html`
        <section class="panel" ref=${weeks}>
          <div class="panel__head"><h2>日記の続きぐあい</h2><span class="panel__aside">書いた日 ${data.diaryDays.size}日</span></div>
          <div class="cols cols--weeks" style=${tagColorVars(diary.colorKey)}>
            ${data.run.map((w, i) => html`
              <div key=${w.start} aria-label=${`${shortDay(w.start)}からの週 ${w.days}日`}>
                <b>${w.days}</b><span class="cols__box"><i data-grow="y" style=${{ height: `${(w.days / 7) * 100}%` }}></i></span><small>${i === WEEKS - 1 ? '今週' : shortDay(w.start)}</small>
              </div>
            `)}
          </div>
          <p class="u-note">1週間のうち日記を書いた日数です(いちばん上で7日)。今週は${passed}日目です。</p>
        </section>
      `}
    </div>
  `;
}

export function Overview() {
  return html`
    <div class="page">
      <header class="page__head"><${Breadcrumbs} /></header>
      <${Gate}><${Body} /><//>
    </div>
  `;
}
