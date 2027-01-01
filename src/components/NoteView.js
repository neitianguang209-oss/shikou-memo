// 読む画面。来た道(パンくず)・本文・関連メモ・前後のメモ
import React, { useEffect, useMemo, useRef } from 'react';
import { swap } from '../lib/nav.js';
import { useSwipe } from '../lib/motion.js';
import { formatDateHeadingWithYear, formatTime, todayDateKey } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { sourceOf, SourceBadge } from '../lib/sources.js';
import { byNew } from '../lib/stats.js';
import { markSeen } from '../lib/uiState.js';
import { relatedNotes } from '../lib/related.js';
import { LinkedText } from './LinkedText.js';
import { Breadcrumbs } from './Breadcrumbs.js';
import { Accordion } from './Accordion.js';
import { MemoCard, MemoList } from './MemoCard.js';
import { GhostReader, useShape } from './Ghost.js';
import { Blank, Gate, html, ICON, useMemoData } from './ui.js';

// 前後に送る並び。タグの中・月・探した結果から来たら、その中だけを行き来する
function lineOf(from, notes) {
  if (from && from.ids) {
    const set = new Set(from.ids);
    return notes.filter((n) => set.has(n.id)).sort(byNew);
  }
  if (from && from.tagId !== undefined) return notes.filter((n) => (from.tagId ? (n.tagIds || []).includes(from.tagId) : !(n.tagIds || []).length)).sort(byNew);
  if (from && from.month) return notes.filter((n) => n.dateKey.startsWith(from.month)).sort(byNew);
  return [...notes].sort(byNew);
}

function Reader({ entry, note }) {
  const { notes, tags, openTag, edit, noteActions, makeQuestion } = useMemoData();
  const line = useMemo(() => lineOf(entry.from, notes), [entry.from, notes]);
  const at = line.findIndex((n) => n.id === note.id);
  const older = at >= 0 ? line[at + 1] : null;
  const newer = at > 0 ? line[at - 1] : null;
  const related = useMemo(() => relatedNotes(note, notes, tags), [note, notes, tags]);
  const noteTags = (note.tagIds || []).map((id) => tags.find((t) => t.id === id)).filter(Boolean);
  const src = sourceOf(note);

  useEffect(() => { markSeen(note.id, todayDateKey()); }, [note.id]);

  function step(dir) {
    const next = dir > 0 ? newer : older;
    if (next) swap({ type: 'note', noteId: next.id, from: entry.from, via: entry.via }, { type: 'pan', dir });
  }
  const swipe = useSwipe(step);
  const box = useRef(null);
  useShape('reader', box, (el) => ({ card: el.querySelector('.reader__card').offsetHeight, rows: [...el.querySelectorAll('.memo')].slice(0, 5).map((m) => m.offsetHeight) }), [note, related]);

  return html`
    <div class="reader" ref=${box} ...${swipe}>
      <div data-pan>
        <article class="reader__card" data-dolly>
          <div class="reader__date">${formatDateHeadingWithYear(note.dateKey)} ${formatTime(note.createdAt)}</div>
          <div class="reader__body"><${LinkedText} text=${note.body} /></div>
          ${(noteTags.length > 0 || src) && html`
            <div class="reader__tags">
              ${noteTags.map((t) => html`<button key=${t.id} type="button" class="reader__tag" style=${tagColorVars(t.colorKey)} onClick=${(e) => openTag(t.id, e.currentTarget)}><span class="tag-chip">#${t.name}</span></button>`)}
              ${src && html`<${SourceBadge} src=${src} />`}
            </div>
          `}
        </article>
        <div data-rest>
          ${related.length > 0
            ? html`
              <${Accordion} id="related" title="関連メモ" aside=${`${related.length}件`} open=${true}>
                <${MemoList}>${related.map((r) => html`<${MemoCard} key=${r.note.id} note=${r.note} reason=${r.why} via="related" showDate=${true} />`)}<//>
              <//>
            `
            : html`<p class="u-note">このメモとはっきりつながるメモは、まだありません。</p>`}
          <div class="reader__step">
            <button type="button" disabled=${!older} onClick=${() => step(-1)}>${ICON.left}<span>前のメモ</span></button>
            <button type="button" disabled=${!newer} onClick=${() => step(1)}><span>次のメモ</span>${ICON.right}</button>
          </div>
        </div>
      </div>
    </div>
    <div class="reader__bar">
      <button type="button" class="u-btn" onClick=${() => edit(note)}>編集</button>
      <button type="button" class="u-btn u-btn--quiet" onClick=${() => makeQuestion(note.body)}>問いにする</button>
      <button type="button" class="u-btn u-btn--quiet u-btn--icon" aria-label="ほかの操作" onClick=${() => noteActions(note)}>${ICON.more}</button>
    </div>
  `;
}

export function NoteView({ entry }) {
  const { notes } = useMemoData();
  const note = notes.find((n) => n.id === entry.noteId);
  return html`
    <div class="page page--reader">
      <header class="page__head"><${Breadcrumbs} /></header>
      <${Gate} ghost=${html`<${GhostReader} />`}>
        ${note
          ? html`<${Reader} key=${note.id} entry=${entry} note=${note} />`
          : html`<${Blank} text="このメモは見つかりません" sub="削除したか、別の端末で消したメモです。上の「ホーム」から戻れます。" />`}
      <//>
    </div>
  `;
}
