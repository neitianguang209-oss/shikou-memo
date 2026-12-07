import htm from 'htm';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar } from './Calendar.js';
import { NoteItem } from './NoteItem.js';
import { ActionSheet } from './ActionSheet.js';
import * as db from '../lib/db.js';
import { syncNow } from '../lib/sync.js';
import { formatDateHeading, todayDateKey, toDateKey, dateKeyToDate } from '../lib/format.js';

const html = htm.bind(React.createElement);
// 上に残る「週の帯」の高さ(測れないときの目安。この分だけ月のカレンダーが隠れたら帯を出す)
const MINI_BAR_HEIGHT = 104;

const CHEVRON_UP = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 15 12 9 18 15" /></svg>`;
const CHEVRON_DOWN = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>`;

function syncWaitingText(sync) {
  if (!sync || sync.pending === 0) return '';
  if (sync.phase === 'nokey') return `未送信 ${sync.pending}件 · 合言葉を入れると送ります`;
  if (sync.phase === 'offline') return `未送信 ${sync.pending}件 · 電波が戻ったら自動で送ります`;
  if (sync.phase === 'error') return `未送信 ${sync.pending}件 · 自動でやり直しています`;
  return '';
}

// 1か月前・1年前の同じ日('YYYY-MM-DD')。その月に同じ日が無いときは null
function sameDayAgo(dateKey, months) {
  const d = dateKeyToDate(dateKey);
  const t = new Date(d.getFullYear(), d.getMonth() - months, d.getDate());
  return t.getDate() === d.getDate() ? toDateKey(t) : null;
}

function firstLine(body, max = 42) {
  const line = (body || '').split('\n').find((l) => l.trim()) || '';
  return line.length > max ? `${line.slice(0, max)}…` : line;
}

export function HomeView({ jump, onJumpConsumed, onToast, dataVersion, onChanged, sync, noteStyle, tags, drafts, onOpenDraft, onWrite, onEdit, onViewDate, onMakeQuestion }) {
  const [selectedDateKey, setSelectedDateKey] = useState(todayDateKey());
  const [today, setToday] = useState(todayDateKey());
  const initialDate = new Date();
  const [calMonth, setCalMonth] = useState({ year: initialDate.getFullYear(), month: initialDate.getMonth() });
  const [calendarExpanded, setCalendarExpanded] = useState(true);
  const [notes, setNotes] = useState([]);
  const [notesLoaded, setNotesLoaded] = useState(false);
  // 日付 → その日のメモの先頭タグ(書いた順。タグなしは null)。カレンダーの色の点に使う
  const [dayTagIds, setDayTagIds] = useState(new Map());
  const [dotsLoaded, setDotsLoaded] = useState(false);
  const [highlightedId, setHighlightedId] = useState(null);
  const [actionSheetNote, setActionSheetNote] = useState(null);
  // 今日を見ているときに出す「1か月前・1年前のきょう」
  const [memories, setMemories] = useState([]);
  // 月のカレンダーが上に流れて見えなくなったら、週の帯を上に出す
  const [compact, setCompact] = useState(false);
  // メモが少ない日でも、週の帯の位置までスクロールできるだけの高さをメモ欄に持たせる
  const [notesMinHeight, setNotesMinHeight] = useState(0);
  const notesDragRef = useRef(null);
  const selectedRef = useRef(selectedDateKey);
  selectedRef.current = selectedDateKey;
  const headerRef = useRef(null);
  const compactRef = useRef(false);
  const miniBarRef = useRef(null);
  compactRef.current = compact;

  function miniHeight() {
    return (miniBarRef.current && miniBarRef.current.offsetHeight) || MINI_BAR_HEIGHT;
  }

  async function reloadNotes() {
    const list = await db.getNotesByDateKey(selectedDateKey);
    setNotes(list);
    setNotesLoaded(true);
  }

  async function reloadDots() {
    const all = await db.getAllNotes();
    all.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    const map = new Map();
    for (const n of all) {
      const list = map.get(n.dateKey) || [];
      list.push((n.tagIds && n.tagIds[0]) || null);
      map.set(n.dateKey, list);
    }
    setDayTagIds(map);
    setDotsLoaded(true);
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

  // dataVersion はクラウドから別の端末の変更や復元が届いたときに増える
  useEffect(() => {
    reloadNotes();
  }, [selectedDateKey, dataVersion]);

  useEffect(() => {
    reloadDots();
  }, [dataVersion]);

  // 見ている日を親に伝える(過去の日を見ながら書くとき、その日に書く近道を出すため)
  useEffect(() => {
    onViewDate && onViewDate(selectedDateKey);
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

  // 今日を見ているときだけ、1か月前・1年前の同じ日にメモがあれば最初の一行を見せる
  useEffect(() => {
    let alive = true;
    if (selectedDateKey !== today) {
      setMemories([]);
      return undefined;
    }
    const wanted = [
      { label: '1か月前のきょう', key: sameDayAgo(today, 1) },
      { label: '1年前のきょう', key: sameDayAgo(today, 12) },
    ].filter((m) => m.key && dayTagIds.has(m.key));
    Promise.all(wanted.map(async (m) => {
      const list = await db.getNotesByDateKey(m.key);
      return { ...m, count: list.length, line: list.length ? firstLine(list[0].body) : '' };
    })).then((list) => { if (alive) setMemories(list.filter((m) => m.count > 0)); });
    return () => { alive = false; };
  }, [selectedDateKey, today, dayTagIds]);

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

  // 選択中の日付が変わったら、カレンダーに表示する月もそれに追従させる
  useEffect(() => {
    const d = dateKeyToDate(selectedDateKey);
    setCalMonth({ year: d.getFullYear(), month: d.getMonth() });
  }, [selectedDateKey]);

  useEffect(() => {
    if (!highlightedId) return;
    const el = document.getElementById(`note-${highlightedId}`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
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

  function handleNotesPointerDown(e) {
    notesDragRef.current = { x: e.clientX, y: e.clientY };
  }
  function handleNotesPointerUp(e) {
    if (!notesDragRef.current) return;
    const dx = e.clientX - notesDragRef.current.x;
    const dy = e.clientY - notesDragRef.current.y;
    notesDragRef.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      shiftDay(dx < 0 ? 1 : -1);
    }
  }

  function jumpToToday() {
    selectDate(todayDateKey());
  }

  function scrollToTop() {
    const scroller = document.querySelector('.app-body');
    if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function copyNote(note) {
    try {
      await navigator.clipboard.writeText(note.body);
      onToast && onToast('コピーしました');
    } catch (e) {
      onToast && onToast('コピーできませんでした');
    }
  }

  // 確かめずにすぐ消し、数秒だけ「元に戻す」を出す
  async function deleteNow(note) {
    await db.deleteNote(note.id);
    await reloadNotes();
    await reloadDots();
    onToast && onToast({
      text: 'メモを削除しました',
      action: {
        label: '元に戻す',
        run: async () => {
          // 消した印より新しい時刻にして戻す(クラウドでも戻る)
          await db.addNote({ ...note, updatedAt: new Date(Date.now() + 5).toISOString() });
          onChanged && onChanged();
          setHighlightedId(note.id);
        },
      },
    });
  }

  const isToday = selectedDateKey === today;
  const waiting = syncWaitingText(sync);
  const showFirstSync = dotsLoaded && dayTagIds.size === 0 && sync && !sync.everSynced;
  const showEmpty = notesLoaded && notes.length === 0 && !showFirstSync;
  const variant = noteStyle || 'bubble';

  const items = notes.map(
    (note) => html`
      <${NoteItem}
        key=${note.id}
        note=${note}
        tags=${tags}
        variant=${variant}
        highlighted=${highlightedId === note.id}
        onTap=${(n) => onEdit(n)}
        onLongPress=${(n) => setActionSheetNote(n)}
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
        </div>
      </div>
      <div class="home__header" ref=${headerRef}>
        <div class="home__header-row">
          <button class="home__date-heading" onClick=${jumpToToday} aria-label="今日へ移動">
            ${formatDateHeading(selectedDateKey)}
          </button>
          ${!isToday && html`<button class="home__today-btn" onClick=${jumpToToday}>今日</button>`}
          <button
            class="home__calendar-toggle"
            onClick=${() => setCalendarExpanded((v) => !v)}
            aria-label=${calendarExpanded ? 'カレンダーを週だけにする' : 'カレンダーを月で表示'}
          >
            ${calendarExpanded ? CHEVRON_UP : CHEVRON_DOWN}
          </button>
        </div>
        <${Calendar}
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
        />
      </div>
      <div
        class=${`home__notes home__notes--${variant}`}
        style=${notesMinHeight ? { minHeight: `${notesMinHeight}px` } : null}
        onPointerDown=${handleNotesPointerDown}
        onPointerUp=${handleNotesPointerUp}
      >
        ${showFirstSync && html`
          <div class="sync-banner" role="status">
            ${sync.phase === 'nokey'
              ? html`<span>合言葉を入れると、クラウドのメモが戻ります。</span>`
              : sync.phase === 'offline' || sync.phase === 'error'
              ? html`
                  <span>まだクラウドのメモを読み込めていません。電波のある所で開くと自動で戻ります。</span>
                  <button class="sync-banner__retry" onClick=${() => syncNow()}>もう一度</button>
                `
              : html`<span>クラウドからメモを読み込んでいます…</span>`}
          </div>
        `}
        ${waiting && html`<div class="sync-pill" role="status">${waiting}</div>`}
        ${drafts.length > 0 && html`
          <button class="inbox-banner" onClick=${() => onOpenDraft(drafts[0])}>
            <span class="inbox-banner__count">${drafts.length}</span>
            <span class="inbox-banner__text">読書メモから届いています</span>
            <span class="inbox-banner__chevron" aria-hidden="true">›</span>
          </button>
        `}
        ${showEmpty && html`
          <div class="home__empty">
            <div>${isToday ? 'まだ今日のメモはありません' : 'この日のメモはありません'}</div>
            <button class="home__empty-write" onClick=${onWrite}>書く</button>
          </div>
        `}
        ${memories.length > 0 && html`
          <div class="memories">
            ${memories.map((m) => html`
              <button key=${m.key} class="memories__item" onClick=${() => selectDate(m.key)}>
                <span class="memories__label">${m.label}<span class="memories__count">${m.count}件</span></span>
                <span class="memories__line">${m.line}</span>
              </button>
            `)}
          </div>
        `}
        ${notes.length > 0 && (variant === 'timeline'
          ? html`<div class="tl-list">${items}</div>`
          : variant === 'diary'
          ? html`<div class="diary-paper">${items}</div>`
          : items)}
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
      ${actionSheetNote && html`
        <${ActionSheet}
          onClose=${() => setActionSheetNote(null)}
          actions=${[
            { label: '編集(本文・タグ・日付)', onSelect: () => onEdit(actionSheetNote) },
            { label: 'コピー', onSelect: () => copyNote(actionSheetNote) },
            // 「じぶん」の問いストックへ。メモの文をそのまま問いの下書きにする
            ...(onMakeQuestion ? [{ label: '問いにする', onSelect: () => onMakeQuestion(actionSheetNote.body) }] : []),
            { label: '削除', danger: true, onSelect: () => deleteNow(actionSheetNote) },
          ]}
        />
      `}
    </div>
  `;
}
