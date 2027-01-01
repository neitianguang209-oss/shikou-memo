// タグの管理: 作る・名前と色・並べ替え・削除
import React, { useEffect, useState } from 'react';
import * as db from '../lib/db.js';
import { tagColorVars } from '../lib/tagColors.js';
import { TagEditorModal } from './TagEditorModal.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { Breadcrumbs } from './Breadcrumbs.js';
import { GhostTags, rememberTags } from './Ghost.js';
import { Gate, GO, html, ICON, useMemoData } from './ui.js';

const TRASH = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M4 7h16" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /><path d="M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12" />
</svg>`;

export function TagManageView() {
  const { notes, tags, onChanged, toast } = useMemoData();
  const [editing, setEditing] = useState(null);   // 'new' かタグ
  const [deleting, setDeleting] = useState(null);
  const countFor = (id) => notes.filter((n) => (n.tagIds || []).includes(id)).length;

  useEffect(() => { rememberTags(tags.length); }, [tags.length]);

  async function move(i, delta) {
    const next = [...tags];
    [next[i], next[i + delta]] = [next[i + delta], next[i]];
    // 番号が重なっていたり飛んでいたりしても確実に並ぶよう、並びの位置で振り直す(変わるものだけ保存)
    for (let k = 0; k < next.length; k++) {
      if (next[k].order !== k) await db.updateTag({ ...next[k], order: k });
    }
    onChanged();
  }

  async function remove() {
    const { id, name } = deleting;
    setDeleting(null);
    try {
      await db.deleteTag(id);
      for (const n of await db.getAllNotes()) {
        if ((n.tagIds || []).includes(id)) await db.updateNote({ ...n, tagIds: n.tagIds.filter((t) => t !== id) });
      }
      toast(`タグ「${name}」を削除しました`);
    } catch (e) {
      toast('削除できませんでした。もう一度お試しください');
    }
    onChanged();
  }

  return html`
    <div class="page">
      <header class="page__head"><${Breadcrumbs} /></header>
      <${Gate} ghost=${html`<${GhostTags} />`}>
        <div class="page__body">
          <button type="button" class="u-btn u-btn--wide" onClick=${() => setEditing('new')}>新しいタグを作る</button>
          ${tags.length > 0 && html`
            <div class="list-card">
              ${tags.map((t, i) => html`
                <div key=${t.id} class="tag-row">
                  <button type="button" class="tag-row__main" onClick=${() => setEditing(t)}>
                    <span class="tag-dot tag-dot--lg" style=${tagColorVars(t.colorKey)}></span>
                    <span class="tag-row__name">${t.name}</span>
                    <span class="tag-row__count">${countFor(t.id)}件</span>
                    ${GO}
                  </button>
                  <button type="button" class="tag-row__btn" disabled=${i === 0} onClick=${() => move(i, -1)} aria-label=${`${t.name}を上へ`}>${ICON.up}</button>
                  <button type="button" class="tag-row__btn" disabled=${i === tags.length - 1} onClick=${() => move(i, 1)} aria-label=${`${t.name}を下へ`}>${ICON.down}</button>
                  <button type="button" class="tag-row__btn" onClick=${() => setDeleting(t)} aria-label=${`${t.name}を削除`}>${TRASH}</button>
                </div>
              `)}
            </div>
          `}
          <p class="u-note">並び順は、書くときの「種類」の並びにもなります。</p>
        </div>
      <//>
      ${editing && html`
        <${TagEditorModal}
          mode=${editing === 'new' ? 'create' : 'edit'}
          tag=${editing === 'new' ? null : editing}
          existingTags=${tags}
          onClose=${() => setEditing(null)}
          onSaved=${() => { setEditing(null); onChanged(); }}
        />
      `}
      ${deleting && html`
        <${ConfirmDialog}
          message=${`タグ「${deleting.name}」を削除しますか?`}
          detail=${`付いている${countFor(deleting.id)}件のメモは消えず、タグだけが外れます。`}
          confirmLabel="削除"
          danger=${true}
          onCancel=${() => setDeleting(null)}
          onConfirm=${remove}
        />
      `}
    </div>
  `;
}
