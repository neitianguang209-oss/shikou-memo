import React, { useEffect, useRef, useState } from 'react';
import { TAG_COLORS, nextUnusedColor, tagColorVars } from '../lib/tagColors.js';
import * as db from '../lib/db.js';
import { uuid } from '../lib/format.js';
import { Modal } from './Modal.js';
import { html } from './ui.js';

// 名前と色の欄。小窓の中でも、書く画面の中でも使う。
// api: { dirty(), save() } を入れる入れ物。save は保存できたタグか null を返す
export function TagFields({ mode, tag, existingTags, onSaved, api }) {
  const [name, setName] = useState(tag ? tag.name : '');
  const [colorKey, setColorKey] = useState(tag ? tag.colorKey : nextUnusedColor(existingTags));
  const [error, setError] = useState('');
  const inputRef = useRef(null);
  const savingRef = useRef(false);
  const firstColor = useRef(colorKey);

  useEffect(() => {
    if (mode === 'create' && inputRef.current) inputRef.current.focus();
  }, []);

  async function handleSave() {
    if (savingRef.current) return null;
    const trimmed = name.trim();
    if (!trimmed) { setError('名前を入力してください'); return null; }
    if (trimmed.length > 12) { setError('12文字以内で入力してください'); return null; }
    if (existingTags.some((t) => t.name === trimmed && t.id !== (tag && tag.id))) { setError('同じ名前のタグがあります'); return null; }
    savingRef.current = true;
    try {
      if (mode === 'create') {
        // 並び順は今いちばん後ろのタグの次(番号が飛んでいても重ならないように)
        const lastOrder = existingTags.reduce((m, t) => Math.max(m, typeof t.order === 'number' ? t.order : -1), -1);
        const newTag = { id: uuid(), name: trimmed, colorKey, order: lastOrder + 1, createdAt: new Date().toISOString() };
        await db.addTag(newTag);
        onSaved(newTag);
        return newTag;
      }
      const updated = { ...tag, name: trimmed, colorKey };
      await db.updateTag(updated);
      onSaved(updated);
      return updated;
    } catch (e) {
      savingRef.current = false;
      setError('保存できませんでした。もう一度お試しください');
      return null;
    }
  }

  const dirty = () => (mode === 'create' ? !!name.trim() : name.trim() !== tag.name || colorKey !== firstColor.current);
  api.current = { dirty, save: handleSave };
  useEffect(() => () => { api.current = null; }, []);

  return html`
      <input
        ref=${inputRef}
        class="modal-card__input"
        value=${name}
        maxlength="12"
        placeholder="タグ名"
        aria-label="タグ名"
        enterkeyhint="done"
        onInput=${(e) => { setName(e.target.value); setError(''); }}
        onKeyDown=${(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); handleSave(); } }}
      />
      <div class="color-picker" role="radiogroup" aria-label="タグの色">
        ${TAG_COLORS.map((c) => html`
          <button
            key=${c.key}
            type="button"
            role="radio"
            aria-checked=${colorKey === c.key}
            class=${`color-swatch${colorKey === c.key ? ' is-selected' : ''}`}
            style=${tagColorVars(c.key)}
            aria-label=${c.name}
            onClick=${() => setColorKey(c.key)}
          ></button>
        `)}
      </div>
      <div class="modal-card__error" role="alert">${error}</div>
  `;
}

// mode: 'create' | 'edit'. tag: 編集対象(editのみ)。existingTags: 重複チェック・デフォルト色決定用。
export function TagEditorModal({ mode, tag, existingTags, onClose, onSaved }) {
  const api = useRef(null);
  return html`
    <${Modal} place="top" title=${mode === 'create' ? '新しいタグ' : 'タグを編集'} onClose=${onClose} dirty=${() => !!api.current && api.current.dirty()}>
      <${TagFields} mode=${mode} tag=${tag} existingTags=${existingTags} onSaved=${onSaved} api=${api} />
      <div class="modal-card__actions">
        <button type="button" class="modal-card__btn modal-card__btn--primary" onClick=${() => api.current.save()}>保存</button>
      </div>
    <//>
  `;
}
