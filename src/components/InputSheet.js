import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as db from '../lib/db.js';
import { formatDateHeading, formatTime, todayDateKey, uuid } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { TagFields } from './TagEditorModal.js';
import { Ask } from './Modal.js';
import { GhostChips, rememberTags } from './Ghost.js';
import { SourcePicker } from './SourcePicker.js';
import { useLayer } from '../lib/nav.js';
import { Accordion } from './Accordion.js';
import { RadioChips, CheckChips } from './Choice.js';
import { html } from './ui.js';
import { sourceOf, packSource, rememberName } from '../lib/sources.js';

// 入力欄の中身と「送信」の見た目がずれていないか、念のため見直す間隔
const RECHECK_MS = 400;
// 手が止まってから書きかけを覚えるまでの間
const REMEMBER_AFTER_MS = 600;

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 本文の「#タグ名」(既にあるタグだけ)を見つける。長い名前を先に見る(「日記」と「日記帳」など)
function tagMentions(text, tags) {
  const found = [];
  const sorted = [...tags].sort((a, b) => b.name.length - a.name.length);
  let rest = text;
  for (const t of sorted) {
    if (!t.name) continue;
    const re = new RegExp(`[#＃]${escapeRe(t.name)}(?=$|[\\s、。,.!?！？])`, 'g');
    if (re.test(rest)) {
      found.push(t.id);
      rest = rest.replace(re, '');
    }
  }
  return { ids: found, text: rest };
}

// 送るときに「#タグ名」を本文から外し、そのタグを付ける
function pullTagMentions(text, tags) {
  const { ids, text: rest } = tagMentions(text, tags);
  if (ids.length === 0) return { ids, text };
  const cleaned = rest.replace(/[ \u3000]+\n/g, '\n').replace(/[ \u3000]{2,}/g, ' ').trim();
  return { ids, text: cleaned };
}

function sameIds(a, b) {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((id) => set.has(id));
}

const BOOK_ICON = html`<svg class="input-sheet__source-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v15H5.5A1.5 1.5 0 0 0 4 20.5z" />
  <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v15h5.5a1.5 1.5 0 0 1 1.5 1.5z" />
</svg>`;
const CLOSE_ICON = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
  <line x1="6" y1="6" x2="18" y2="18" />
  <line x1="18" y1="6" x2="6" y2="18" />
</svg>`;
const SEND_ICON = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M5 12h14M13 6l6 6-6 6" />
</svg>`;

// mode: 'create' | 'edit'
// 画面の上から出るカード。キーボードは下から出るので、送るボタンをいちばん上に置いておけば
// キーボードやタグ欄の出入りで隠れることがない。
// initialBody / initialTagIds / sourceLabel / onDiscard は、読書記録から届いた文章や
// 書きかけを戻すときに使う。notice は「書きかけを戻しました」などの一言。
// onUnsent(body, tagIds): 新規のシートを送らずに閉じたとき(書きかけを残すため)
// 送ったら(保存したら)必ず閉じて、ホームの一覧に戻る。
export function InputSheet({
  mode, dateKey, altDateKey, note, allTags, tagsLoading, onClose, onSaved, onTagsChanged,
  initialBody, initialTagIds, sourceLabel, notice, onDiscard, onUnsent,
  submitLabel, noteExtra, placeholder,
}) {
  const startBody = mode === 'edit' ? note.body : (initialBody || '');
  const startTagIds = mode === 'edit' ? [...(note.tagIds || [])] : [...(initialTagIds || [])];
  // 本文は入力欄そのものが持つ(こちらからは書き換えない)。日本語の変換中や音声入力の文字を
  // じゃましないため。body は「送れるか」の表示に使う写しで、送るときは入力欄から直接読む
  const [body, setBody] = useState(startBody);
  const [selectedTagIds, setSelectedTagIds] = useState(startTagIds);
  // どの日のメモにするか(日時を押すと変えられる。編集では別の日へ移せる)
  const [targetDate, setTargetDate] = useState(mode === 'edit' ? note.dateKey : dateKey);
  const [showTagCreator, setShowTagCreator] = useState(false);
  const [showNotice, setShowNotice] = useState(!!notice);
  // 閉じる・送る前に聞くこと: { kind: 'note' } = 直した中身 / { kind: 'tag', next } = 名前を打ったまま追加していないタグ
  const [asking, setAsking] = useState(null);
  const tagApi = useRef(null);
  const [error, setError] = useState('');
  // どこから(きっかけ)。編集では今の印、読書記録・あさよみから届いたときはその印から始める
  const baseSource = mode === 'edit' ? note.source : (noteExtra && noteExtra.source);
  const [source, setSource] = useState(() => (mode === 'edit' ? sourceOf(note) : sourceOf({ source: baseSource })));
  const [now] = useState(() => new Date());
  const overlayRef = useRef(null);
  const textareaRef = useRef(null);
  const sendingRef = useRef(false);
  const doneRef = useRef(false);
  const rememberRef = useRef(null);

  function currentBody() {
    const el = textareaRef.current;
    return el ? el.value : body;
  }

  function syncBody() {
    setBody(currentBody());
    setError('');
  }

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    // 届いた文章や書きかけは、続きを書けるよう末尾にカーソルを置く
    const end = el.value.length;
    try { el.setSelectionRange(end, end); } catch (e) { /* 対応していなければそのまま */ }
  }, []);

  // 打った文字が「送信」の見た目に必ず反映されるように、入力欄の中身を定期的に見直す
  // (音声入力や予測変換など、入力の知らせが来ない入れ方があっても取りこぼさない)
  useEffect(() => {
    const timer = setInterval(() => {
      const el = textareaRef.current;
      if (el) setBody((prev) => (prev === el.value ? prev : el.value));
    }, RECHECK_MS);
    return () => clearInterval(timer);
  }, []);

  // 書きかけは、打っているそばから覚えておく。閉じる操作をしないままアプリを切り替えたり
  // 落ちたりしても、次に開いたときに戻せる(送ったあとは覚え直さない)
  rememberRef.current = () => {
    if (mode !== 'create' || !onUnsent || doneRef.current) return;
    onUnsent(currentBody(), selectedTagIds);
  };
  useEffect(() => {
    const timer = setTimeout(() => rememberRef.current(), REMEMBER_AFTER_MS);
    return () => clearTimeout(timer);
  }, [body, selectedTagIds]);
  useEffect(() => {
    function onHide() {
      if (document.visibilityState === 'hidden') rememberRef.current();
    }
    function onLeave() {
      rememberRef.current();
    }
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onLeave);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onLeave);
    };
  }, []);

  useEffect(() => { rememberTags(allTags.length); }, [allTags.length]);
  // 開いたタグの欄が、小窓の下に隠れないように見える所まで動かす
  const makerRef = useRef(null);
  useEffect(() => { if (showTagCreator && makerRef.current) makerRef.current.scrollIntoView({ block: 'nearest' }); }, [showTagCreator]);

  // 中身に合わせて入力欄の高さを伸ばす(上限は CSS。超えたら中でスクロール)
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [body]);

  // キーボードが出ているあいだ、カードの外をなぞっても画面ごと動かないようにする
  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    function block(e) {
      if (e.target === el) e.preventDefault();
    }
    el.addEventListener('touchmove', block, { passive: false });
    return () => el.removeEventListener('touchmove', block);
  }, []);

  function isDirty() {
    return mode === 'edit'
      && (currentBody().trim() !== note.body || !sameIds(selectedTagIds, note.tagIds || []) || targetDate !== note.dateKey
        || JSON.stringify(sourceOf(note)) !== JSON.stringify(source));
  }

  // 確認は上の段に出る。先にキーボードをしまう
  function ask(a) {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    setAsking(a);
  }
  const tagPending = () => !!tagApi.current && tagApi.current.dirty();

  function requestClose() {
    if (asking) { setAsking(null); return; }
    if (tagPending()) { ask({ kind: 'tag', next: finishClose }); return; }
    finishClose();
  }

  // added: 閉じる直前に追加したタグ
  function finishClose({ added } = {}) {
    const text = currentBody();
    if (mode === 'edit') {
      if ((isDirty() || added) && text.trim()) { ask({ kind: 'note' }); return; }
      onClose();
      return;
    }
    onUnsent && onUnsent(text, added ? [...selectedTagIds, added.id] : selectedTagIds);
    onClose();
  }

  async function addTagThen(next) {
    const added = await tagApi.current.save();
    setAsking(null);
    if (added) next({ added });
  }
  function dropTagThen(next) {
    setShowTagCreator(false);
    setAsking(null);
    next({ dropped: true });
  }

  async function onTagSaved(newTag) {
    setShowTagCreator(false);
    // 作ったタグはそのまま選んだ状態にする
    setSelectedTagIds((prev) => (prev.includes(newTag.id) ? prev : [...prev, newTag.id]));
    await onTagsChanged();
  }

  useLayer(requestClose);

  function toggleTag(id) {
    // 本文に「#タグ名」と書いて付いているタグは、本文からその印を外して外す
    if (mentioned.includes(id)) {
      const el = textareaRef.current;
      const t = allTags.find((x) => x.id === id);
      if (el && t) {
        const re = new RegExp(`[#＃]${escapeRe(t.name)}(?=$|[\\s、。,.!?！？])`, 'g');
        el.value = el.value.replace(re, '');
        syncBody();
      }
      setSelectedTagIds((prev) => prev.filter((x) => x !== id));
      return;
    }
    setSelectedTagIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  // 種類 = 1つ目のタグ。選び直すと前の種類は外れ、同じものをもう一度押すと外れる
  function pickKind(id) {
    const list = [...selectedTagIds, ...mentioned.filter((x) => !selectedTagIds.includes(x))];
    const first = list[0];
    if (first && mentioned.includes(first) && first !== id) toggleTag(first);
    if (!id) { if (first) toggleTag(first); return; }
    setSelectedTagIds([id, ...list.slice(1).filter((x) => x !== id && !mentioned.includes(x))]);
  }

  async function handleSend({ added, dropped } = {}) {
    if (!added && !dropped && tagPending()) { ask({ kind: 'tag', next: handleSend }); return; }
    const pulled = pullTagMentions(currentBody(), allTags);
    const trimmed = pulled.text.trim();
    const tagIdsToSave = [...selectedTagIds, ...pulled.ids.filter((id) => !selectedTagIds.includes(id))];
    if (added && !tagIdsToSave.includes(added.id)) tagIdsToSave.push(added.id);
    if (!trimmed) {
      setBody(currentBody());
      textareaRef.current && textareaRef.current.focus();
      return;
    }
    if (sendingRef.current) return;
    sendingRef.current = true;
    try {
      let saved;
      const packed = packSource(source, baseSource);
      if (source) rememberName(source.kind, source.name);
      if (mode === 'create') {
        const nowIso = new Date().toISOString();
        saved = {
          ...(noteExtra || {}),   // 読書メモから来た印(source)など
          id: uuid(),
          body: trimmed,
          dateKey: targetDate,
          createdAt: nowIso,
          updatedAt: nowIso,
          tagIds: tagIdsToSave,
        };
        if (packed) saved.source = packed; else delete saved.source;
        await db.addNote(saved);
      } else {
        saved = {
          ...note,
          body: trimmed,
          dateKey: targetDate,
          tagIds: tagIdsToSave,
          updatedAt: new Date().toISOString(),
        };
        if (packed) saved.source = packed; else delete saved.source;
        await db.updateNote(saved);
      }
      doneRef.current = true;
      // キーボードをしまって、ホームの一覧に戻る
      textareaRef.current && textareaRef.current.blur();
      onSaved(saved);
      onClose();
    } catch (e) {
      setAsking(null);
      setError('保存できませんでした。もう一度お試しください');
    } finally {
      sendingRef.current = false;
    }
  }

  function handleKeyDown(e) {
    // パソコンでは Ctrl(⌘)+Enter で送れる
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSend();
    }
  }

  function clearRestored() {
    const el = textareaRef.current;
    if (el) el.value = '';
    setBody('');
    setSelectedTagIds([]);
    setShowNotice(false);
    onUnsent && onUnsent('', []);
    el && el.focus();
  }

  const isTodayTarget = targetDate === todayDateKey();
  const timeLabel = formatTime(mode === 'create' ? now.toISOString() : note.createdAt);
  const dateLabel = isTodayTarget ? `今日 ${timeLabel}` : `${formatDateHeading(targetDate)} ${timeLabel}`;
  // 本文の「#タグ名」で付くタグ(送るときに本文から外す)
  const mentioned = tagMentions(body, allTags).ids;
  const onIds = [...selectedTagIds, ...mentioned.filter((id) => !selectedTagIds.includes(id))].filter((id) => allTags.some((t) => t.id === id));
  const kindId = onIds[0] || null;
  const moreIds = onIds.slice(1);
  const tagOption = (t) => ({ key: t.id, label: t.name, style: tagColorVars(t.colorKey) });
  const canSend = !!pullTagMentions(body, allTags).text.trim();
  const showAlt = mode === 'create' && altDateKey && altDateKey !== targetDate;
  const showBackToToday = mode === 'create' && !isTodayTarget;
  const sendLabel = submitLabel || (mode === 'create' ? '送信' : '保存');

  const tagMaker = showTagCreator ? html`
    <div class="tag-maker" ref=${makerRef} role="group" aria-label="新しいタグ">
      <${TagFields} mode="create" existingTags=${allTags} onSaved=${onTagSaved} api=${tagApi} />
      <div class="tag-maker__row">
        <button type="button" class="ask__btn" onClick=${() => setShowTagCreator(false)}>やめる</button>
        <button type="button" class="ask__btn is-primary" onClick=${() => tagApi.current.save()}>追加</button>
      </div>
    </div>
  ` : html`<button type="button" class="choice__new" onClick=${() => setShowTagCreator(true)}>＋ 新しいタグ</button>`;

  return html`
    <div class="overlay overlay--top" ref=${overlayRef} onClick=${(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div class="input-sheet" role="dialog" aria-label=${mode === 'create' ? '新しいメモ' : 'メモを編集'}>
        <div class="input-sheet__header">
          <button class="input-sheet__close" onClick=${requestClose} aria-label="閉じる">${CLOSE_ICON}</button>
          <label class=${`input-sheet__datetime${isTodayTarget ? '' : ' is-other-day'}`} title="押すと日付を変えられます">
            <span>${dateLabel}</span>
            <svg class="input-sheet__date-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
            <input
              type="date"
              class="input-sheet__date-input"
              aria-label="日付を変える"
              value=${targetDate}
              max=${todayDateKey()}
              onChange=${(e) => { if (e.target.value) setTargetDate(e.target.value); }}
              onClick=${(e) => { try { e.target.showPicker && e.target.showPicker(); } catch (err) { /* 出せない環境はそのまま */ } }}
            />
          </label>
          <button
            class=${`input-sheet__send${canSend ? '' : ' is-empty'}`}
            aria-disabled=${!canSend}
            onClick=${() => handleSend()}
          >
            <span>${sendLabel}</span>
            ${mode === 'create' && SEND_ICON}
          </button>
        </div>
        ${asking && asking.kind === 'note' && html`<${Ask} message="変更がまだ保存されていません" actions=${[
          { label: '捨てる', run: onClose },
          { label: '編集を続ける', stay: true, run: () => setAsking(null) },
          { label: '保存する', primary: true, run: () => handleSend() },
        ]} />`}
        ${asking && asking.kind === 'tag' && html`<${Ask} message="新しいタグがまだ追加されていません" actions=${[
          { label: '追加しない', run: () => dropTagThen(asking.next) },
          { label: '編集を続ける', stay: true, run: () => setAsking(null) },
          { label: '追加する', primary: true, run: () => addTagThen(asking.next) },
        ]} />`}
        <div class="input-sheet__body" onFocus=${() => { if (asking) setAsking(null); }}>
          ${(sourceLabel || onDiscard) && html`
            <div class="input-sheet__top">
              ${sourceLabel && !source && html`<div class="input-sheet__source">${BOOK_ICON}<span>${sourceLabel}</span></div>`}
              ${onDiscard && html`<button class="input-sheet__discard" onClick=${onDiscard}>捨てる</button>`}
            </div>
          `}
          ${(showAlt || showBackToToday) && html`
            <div class="input-sheet__dates">
              ${showAlt && html`<button class="input-sheet__date-chip" onClick=${() => setTargetDate(altDateKey)}>見ていた ${formatDateHeading(altDateKey)} に書く</button>`}
              ${showBackToToday && html`<button class="input-sheet__date-chip" onClick=${() => setTargetDate(todayDateKey())}>今日に書く</button>`}
            </div>
          `}
          ${notice && showNotice && html`
            <div class="input-sheet__notice">
              <span>${notice}</span>
              <button class="input-sheet__notice-btn" onClick=${clearRestored}>消す</button>
            </div>
          `}
          <textarea
            ref=${textareaRef}
            class="input-sheet__textarea"
            defaultValue=${startBody}
            onInput=${syncBody}
            onCompositionEnd=${syncBody}
            onKeyUp=${syncBody}
            onBlur=${syncBody}
            onKeyDown=${handleKeyDown}
            placeholder=${placeholder || mode === 'create' ? placeholder || 'いま考えていること（#タグ名 でタグも付く）' : ''}
          ></textarea>
          <div class="input-sheet__error" role="alert">${error}</div>
          ${allTags.length === 0 && tagsLoading ? html`
            <div class="sheet-part"><div class="sheet-part__name">種類</div><${GhostChips} /></div>
            <div class="acc acc--plain ghost" aria-hidden="true"><div class="acc__head"><span class="acc__title">ほかのタグも付ける</span></div></div>
          ` : html`
            <div class="sheet-part">
              <div class="sheet-part__name">種類</div>
              ${allTags.length > 0 && html`<${RadioChips} label="種類" options=${allTags.map(tagOption)} value=${kindId} onChange=${pickKind} canClear=${true} />`}
              ${allTags.length === 0 && tagMaker}
            </div>
            ${allTags.length > 0 && html`
              <${Accordion} id=${mode === 'edit' && moreIds.length ? 'moretags.used' : 'moretags'} title="ほかのタグも付ける" aside=${moreIds.length ? `${moreIds.length}個` : null} open=${mode === 'edit' && moreIds.length > 0} plain=${true}>
                <${CheckChips} label="ほかのタグ" options=${allTags.filter((t) => t.id !== kindId).map(tagOption)} values=${moreIds} onToggle=${toggleTag} />
                ${tagMaker}
              <//>
            `}
          `}
          <${SourcePicker} value=${source} onChange=${setSource} />
        </div>
      </div>
    </div>
  `;
}
