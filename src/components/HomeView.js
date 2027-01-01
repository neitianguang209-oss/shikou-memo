import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Calendar } from './Calendar.js';
import { NoteItem } from './NoteItem.js';
import { Carousel } from './Carousel.js';
import { Words } from './Words.js';
import { Blank, GO, html, useMemoData } from './ui.js';
import { GhostHome, readHome, useShape } from './Ghost.js';
import { syncNow } from '../lib/sync.js';
import { useUi } from '../lib/uiState.js';
import { pan, play, reduced, rectOf, useSwipe, MS } from '../lib/motion.js';
import { byOld, mainTagId, reviewCards, shortWords, weekRange } from '../lib/stats.js';
import { tagColorVars } from '../lib/tagColors.js';
import { formatDateHeading, todayDateKey, toDateKey, dateKeyToDate } from '../lib/format.js';

// 上に残る「週の帯」の高さ(測れないときの目安。この分だけ月のカレンダーが隠れたら帯を出す)
const MINI_BAR_HEIGHT = 104;

const CHEVRON_UP = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 15 12 9 18 15" /></svg>`;
const CHEVRON_DOWN = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>`;

// 別の画面へ行って戻っても、見ていた日のまま(今日を見ていたなら、日付が変わっても今日)
let kept = null;
function startDay() {
  return kept && !kept.today ? kept.key : todayDateKey();
}

// ふりかえりのカード1枚
function ReviewCard({ c }) {
  const { tags, openNote, openTag, openWeek } = useMemoData();
  if (c.type === 'week') {
    return html`
      <button type="button" class="rev" onClick=${(e) => openWeek(c.start, e.currentTarget)}>
        <span class="rev__main">
          <span class="rev__label">${c.label}</span>
          <b class="rev__big">${c.count}件・${c.days}日</b>
          <span class="rev__sub">${weekRange(c.start)}</span>
        </span>
        ${GO}
      </button>
    `;
  }
  if (c.type === 'tag') {
    return html`
      <button type="button" class="rev" onClick=${(e) => openTag(c.tag.id, e.currentTarget)}>
        <span class="rev__main" style=${tagColorVars(c.tag.colorKey)}>
          <span class="rev__label">${c.label}</span>
          <b class="rev__big"><i class="tag-dot tag-dot--lg"></i>#${c.tag.name}<small>2週間で${c.count}件</small></b>
          <span class="rev__sub">${shortWords(c.note.body, 50)}</span>
        </span>
        ${GO}
      </button>
    `;
  }
  const main = tags.find((t) => t.id === mainTagId(c.note));
  return html`
    <button type="button" class="rev" onClick=${(e) => openNote(c.note, { el: e.currentTarget })}>
      <span class="rev__main" style=${main ? tagColorVars(main.colorKey) : null}>
        <span class="rev__label"><span>${main && html`<i class="tag-dot"></i>`}${c.label}</span><small>${formatDateHeading(c.note.dateKey)}</small></span>
        <${Words} text=${shortWords(c.note.body)} place=${`home.${c.key}`} />
      </span>
      ${GO}
    </button>
  `;
}

export function HomeView({ jump, onJumpConsumed, sync, noteStyle, onViewDate }) {
  const { notes: allNotes, tags, ready, failed, retry, openNote, openOverview, noteActions, write } = useMemoData();
  const [selectedDateKey, setSelectedDateKey] = useState(() => (jump ? jump.dateKey : startDay()));
  const [today, setToday] = useState(todayDateKey());
  const firstDate = dateKeyToDate(selectedDateKey);
  const [calMonth, setCalMonth] = useState({ year: firstDate.getFullYear(), month: firstDate.getMonth() });
  // 週だけか月か。押したほうを覚える(最初は週だけ)
  const [calendarMode, setCalendarMode] = useUi('calendar', 'week');
  const calendarExpanded = calendarMode === 'month';
  const [highlightedId, setHighlightedId] = useState(null);
  const notes = useMemo(() => allNotes.filter((n) => n.dateKey === selectedDateKey).sort(byOld), [allNotes, selectedDateKey]);
  // 日付 → その日のメモの主タグ(書いた順。タグなしは null)。カレンダーの色の点に使う
  const dayTagIds = useMemo(() => {
    const map = new Map();
    for (const n of [...allNotes].sort(byOld)) {
      if (!map.has(n.dateKey)) map.set(n.dateKey, []);
      map.get(n.dateKey).push(mainTagId(n));
    }
    return map;
  }, [allNotes]);
  // 今日のメモの下に出す振り返り(今日を見ているときだけ)
  const cards = useMemo(() => (selectedDateKey === today ? reviewCards(allNotes, tags, today) : []), [allNotes, tags, today, selectedDateKey]);
  // 月のカレンダーが上に流れて見えなくなったら、週の帯を上に出す
  const [compact, setCompact] = useState(false);
  // メモが少ない日でも、週の帯の位置までスクロールできるだけの高さをメモ欄に持たせる
  const [notesMinHeight, setNotesMinHeight] = useState(0);
  const calRef = useRef(null);
  const notesRef = useRef(null);
  const listRef = useRef(null);
  const craneRef = useRef(null);
  const selectedRef = useRef(selectedDateKey);
  selectedRef.current = selectedDateKey;
  const headerRef = useRef(null);
  const compactRef = useRef(false);
  const miniBarRef = useRef(null);
  compactRef.current = compact;

  function miniHeight() {
    return (miniBarRef.current && miniBarRef.current.offsetHeight) || MINI_BAR_HEIGHT;
  }

  // 日付 → メモの件数。カレンダーの量のバーに使う
  const dayCounts = useMemo(
    () => new Map(Array.from(dayTagIds, ([key, ids]) => [key, ids.length])),
    [dayTagIds]
  );

  // 日付 → 点の色(重ならないように最大3つ)
  const dayDots = useMemo(() => {
    const colorOf = new Map(tags.map((t) => [t.id, t.colorKey]));
    const out = new Map();
    for (const [key, ids] of dayTagIds) {
      const colors = [];
      for (const id of ids) {
        const c = (id && colorOf.get(id)) || null;
        if (!colors.includes(c)) colors.push(c);
        if (colors.length >= 3) break;
      }
      out.set(key, colors);
    }
    return out;
  }, [dayTagIds, tags]);

  // 見ている日を親に伝える(過去の日を見ながら書くとき、その日に書く近道を出すため)
  useEffect(() => {
    onViewDate && onViewDate(selectedDateKey);
    kept = { key: selectedDateKey, today: selectedDateKey === todayDateKey() };
  }, [selectedDateKey]);

  // 前・次に「メモがある日」(空の日を飛ばして行き来する)
  const { prevKey, nextKey } = useMemo(() => {
    let prev = null;
    let next = null;
    for (const key of dayTagIds.keys()) {
      if (key < selectedDateKey && (!prev || key > prev)) prev = key;
      if (key > selectedDateKey && (!next || key < next)) next = key;
    }
    return { prevKey: prev, nextKey: next };
  }, [dayTagIds, selectedDateKey]);

  // 開きっぱなしで日付が変わっていたら「今日」を進める
  useEffect(() => {
    function refreshOnReturn() {
      if (document.visibilityState === 'hidden') return;
      const nowKey = todayDateKey();
      setToday((prev) => {
        if (prev !== nowKey && selectedRef.current === prev) setSelectedDateKey(nowKey);
        return nowKey;
      });
    }
    refreshOnReturn();
    document.addEventListener('visibilitychange', refreshOnReturn);
    window.addEventListener('focus', refreshOnReturn);
    return () => {
      document.removeEventListener('visibilitychange', refreshOnReturn);
      window.removeEventListener('focus', refreshOnReturn);
    };
  }, []);

  // スクロールに合わせて、週の帯を出し入れする
  useEffect(() => {
    const scroller = document.querySelector('.app-body');
    if (!scroller) return;
    let frame = 0;
    function check() {
      frame = 0;
      const header = headerRef.current;
      if (!header) return;
      const bottom = header.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top;
      setCompact(bottom < miniHeight());
      setNotesMinHeight(Math.max(0, scroller.clientHeight - miniHeight() + 12));
    }
    function onScroll() {
      if (!frame) frame = requestAnimationFrame(check);
    }
    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    check();
    return () => {
      scroller.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // 週の帯が出ているときに日付を変えたら、その日のメモの頭から見せる
  useEffect(() => {
    if (!compactRef.current) return;
    const scroller = document.querySelector('.app-body');
    const header = headerRef.current;
    if (!scroller || !header) return;
    scroller.scrollTop = Math.max(0, header.offsetHeight - miniHeight() + 8);
  }, [selectedDateKey]);

  useEffect(() => {
    if (!jump) return;
    setSelectedDateKey(jump.dateKey);
    setHighlightedId(jump.noteId || null);
    // 消費したら親側のjumpをクリアする。しないと、タグ/検索から一度ジャンプした後は
    // ホームタブを行き来するたびに同じ日付へ再ジャンプし続けてしまう
    onJumpConsumed && onJumpConsumed();
  }, [jump && jump.token]);

  // 日を変えたら、進む向きへ横に送る
  const shownDay = useRef(selectedDateKey);
  useLayoutEffect(() => {
    if (shownDay.current === selectedDateKey) return;
    const dir = selectedDateKey > shownDay.current ? 1 : -1;
    shownDay.current = selectedDateKey;
    pan(listRef.current, dir);
  }, [selectedDateKey]);

  // 週 ⇔ 月。選んでいる週がその場に残ったまま、まわりの週が広がる(引く)
  function toggleCalendar() {
    const row = Math.floor((new Date(calMonth.year, calMonth.month, 1).getDay() + dateKeyToDate(selectedDateKey).getDate() - 1) / 7);
    craneRef.current = { h: headerRef.current.offsetHeight, row };
    setCalendarMode(calendarExpanded ? 'week' : 'month');
  }
  useLayoutEffect(() => {
    const from = craneRef.current;
    craneRef.current = null;
    if (!from || reduced()) return;
    const header = headerRef.current;
    const diff = header.offsetHeight - from.h;
    play(notesRef.current, [{ transform: `translateY(${-diff}px)` }, { transform: 'none' }], MS.crane);
    if (diff > 0) {
      const grid = calRef.current.querySelector('.calendar__grid');
      const cell = grid && grid.querySelector('.calendar__cell');
      play(grid, [{ transform: `translateY(${-from.row * (cell ? cell.offsetHeight : 52)}px)`, opacity: 0.5 }, { transform: 'none', opacity: 1 }], MS.crane);
      play(calRef.current, [{ clipPath: `inset(0 0 ${diff}px 0)` }, { clipPath: 'inset(0 0 0 0)' }], MS.crane);
    }
  }, [calendarExpanded]);

  // 選択中の日付が変わったら、カレンダーに表示する月もそれに追従させる
  useEffect(() => {
    const d = dateKeyToDate(selectedDateKey);
    setCalMonth({ year: d.getFullYear(), month: d.getMonth() });
  }, [selectedDateKey]);

  useEffect(() => {
    if (!highlightedId) return;
    const el = document.getElementById(`note-${highlightedId}`);
    if (!el) return undefined;
    el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
    // 書いたメモが、一覧の自分の場所へ収まる
    if (!reduced()) play(el, [{ transform: 'translateY(-36px) scale(0.97)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], MS.dolly);
    const timer = setTimeout(() => setHighlightedId(null), 1800);
    return () => clearTimeout(timer);
  }, [highlightedId, notes]);

  function selectDate(dateKey) {
    setSelectedDateKey(dateKey);
  }

  // カレンダー(白い部分)を左右スワイプ: 月を移動し、選択中の日付も同じ日番号のまま移動する
  function changeMonth(delta) {
    setSelectedDateKey((prevKey) => {
      const prevDate = dateKeyToDate(prevKey);
      const day = prevDate.getDate();
      const target = new Date(prevDate.getFullYear(), prevDate.getMonth() + delta, 1);
      const daysInTargetMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
      target.setDate(Math.min(day, daysInTargetMonth));
      return toDateKey(target);
    });
  }

  // カレンダー(週表示/折りたたみ時)を左右スワイプ: 1週間分だけ前後にずらす
  function shiftWeek(delta) {
    setSelectedDateKey((prevKey) => {
      const d = dateKeyToDate(prevKey);
      d.setDate(d.getDate() + delta * 7);
      return toDateKey(d);
    });
  }

  // メモ一覧(地色の部分)を左右スワイプ: 1日だけ前後にずらす
  function shiftDay(delta) {
    setSelectedDateKey((prevKey) => {
      const d = dateKeyToDate(prevKey);
      d.setDate(d.getDate() + delta);
      return toDateKey(d);
    });
  }

  const swipe = useSwipe(shiftDay);

  function jumpToToday() {
    selectDate(todayDateKey());
  }

  function scrollToTop() {
    const scroller = document.querySelector('.app-body');
    if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const isToday = selectedDateKey === today;
  const showFirstSync = ready && dayTagIds.size === 0 && sync && !sync.everSynced;
  const showEmpty = ready && notes.length === 0 && !showFirstSync;
  const variant = noteStyle || 'bubble';
  // この日に書いた種類。下へ送っても上に残る
  const kinds = tags.map((t) => ({ t, n: notes.filter((x) => mainTagId(x) === t.id).length })).filter((x) => x.n);
  // 0件の日も同じ高さで出す(日を替えても下の一覧が上下しないように)
  const daySum = html`
    <div class="day-sum" data-noswipe><span>${ready ? `${notes.length}件` : '\u00a0'}</span>${kinds.map(({ t, n }) => html`<span key=${t.id} style=${tagColorVars(t.colorKey)}><i class="tag-dot"></i>${t.name} ${n}</span>`)}</div>
  `;

  useShape('home', listRef, (el) => (ready ? { day: selectedDateKey, rows: readHome(el) } : null), [ready, selectedDateKey, notes, variant]);

  const items = notes.map(
    (note) => html`
      <${NoteItem}
        key=${note.id}
        note=${note}
        tags=${tags}
        variant=${variant}
        highlighted=${highlightedId === note.id}
        onTap=${(n, el) => openNote(n, { el })}
        onLongPress=${noteActions}
      />
    `
  );

  return html`
    <div class="home">
      <div class="home__mini" aria-hidden=${!compact}>
        <div class=${`home__mini-bar${compact ? ' is-visible' : ''}`} ref=${miniBarRef}>
          <div class="home__mini-row">
            <button class="home__mini-date" onClick=${scrollToTop} tabIndex=${compact ? 0 : -1}>
              ${formatDateHeading(selectedDateKey)}
            </button>
            ${!isToday && html`<button class="home__today-btn" onClick=${jumpToToday} tabIndex=${compact ? 0 : -1}>今日</button>`}
            <button class="home__calendar-toggle" onClick=${scrollToTop} aria-label="月のカレンダーを出す" tabIndex=${compact ? 0 : -1}>
              ${CHEVRON_DOWN}
            </button>
          </div>
          <${Calendar}
            year=${calMonth.year}
            month=${calMonth.month}
            selectedDateKey=${selectedDateKey}
            todayKey=${today}
            dayDots=${dayDots}
            dayCounts=${dayCounts}
            expanded=${false}
            onSelectDate=${selectDate}
            onChangeMonth=${changeMonth}
            onShiftWeek=${shiftWeek}
          />
          ${daySum}
        </div>
      </div>
      <div class="home__header" ref=${headerRef}>
        <div class="home__header-row">
          <button class="home__date-heading" onClick=${jumpToToday} aria-label="今日へ移動">
            ${formatDateHeading(selectedDateKey)}
          </button>
          ${!isToday && html`<button class="home__today-btn" onClick=${jumpToToday}>今日</button>`}
          <button type="button" class="home__range" aria-expanded=${calendarExpanded} onClick=${toggleCalendar}>
            <span>${calendarExpanded ? '週だけ' : '月で見る'}</span>${calendarExpanded ? CHEVRON_UP : CHEVRON_DOWN}
          </button>
        </div>
        <div ref=${calRef}><${Calendar}
          year=${calMonth.year}
          month=${calMonth.month}
          selectedDateKey=${selectedDateKey}
          todayKey=${today}
          dayDots=${dayDots}
          dayCounts=${dayCounts}
          expanded=${calendarExpanded}
          onSelectDate=${selectDate}
          onChangeMonth=${changeMonth}
          onShiftWeek=${shiftWeek}
        /></div>
        ${calendarExpanded && html`
          <button type="button" class="home__all" onClick=${() => openOverview(toDateKey(new Date(calMonth.year, calMonth.month, 1)).slice(0, 7), rectOf(calRef.current))}>全体を見る</button>
        `}
        ${daySum}
      </div>
      <div
        ref=${notesRef}
        class=${`home__notes home__notes--${variant}`}
        style=${notesMinHeight ? { minHeight: `${notesMinHeight}px` } : null}
        ...${swipe}
      >
        ${failed && html`<${Blank} text="メモを読み込めませんでした" sub="この端末の中のメモは消えていません。" action="読み込み直す" onAction=${retry} />`}
        ${!ready && !failed && html`<${GhostHome} variant=${variant} dateKey=${selectedDateKey} />`}
        ${showFirstSync && html`
          <div class="sync-banner" role="status">
            ${sync.phase === 'nokey'
              ? html`<span>合言葉を入れると、クラウドのメモが戻ります。</span>`
              : sync.phase === 'offline' || sync.phase === 'error'
              ? html`
                  <span>まだクラウドのメモを読み込めていません。電波のある所で開くと自動で戻ります。</span>
                  <button class="sync-banner__retry" onClick=${() => syncNow()}>読み込み直す</button>
                `
              : html`<span>クラウドからメモを読み込んでいます…</span>`}
          </div>
        `}
        <div ref=${listRef}>
        ${showEmpty && html`
          <div class="home__empty">
            <div>${isToday ? 'まだ今日のメモはありません' : 'この日のメモはありません'}</div>
            <button class="home__empty-write" onClick=${() => write(isToday ? {} : { dateKey: selectedDateKey })}>書く</button>
          </div>
        `}
        ${notes.length > 0 && (variant === 'timeline'
          ? html`<div class="tl-list">${items}</div>`
          : variant === 'diary'
          ? html`<div class="diary-paper">${items}</div>`
          : items)}
        </div>
        <${Carousel} label="ふりかえり" items=${cards} render=${(c) => html`<${ReviewCard} c=${c} />`} />
        ${(prevKey || nextKey) && html`
          <div class="day-nav">
            ${prevKey
              ? html`<button class="day-nav__btn" onClick=${() => selectDate(prevKey)}>‹ ${formatDateHeading(prevKey)}</button>`
              : html`<span></span>`}
            ${nextKey
              ? html`<button class="day-nav__btn day-nav__btn--next" onClick=${() => selectDate(nextKey)}>${formatDateHeading(nextKey)} ›</button>`
              : html`<span></span>`}
          </div>
        `}
      </div>
    </div>
  `;
}
