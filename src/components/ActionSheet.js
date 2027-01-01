import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLayer, useFocusInside } from '../lib/nav.js';
import { html } from './ui.js';

// actions: [{ label, danger, onSelect }]。message は上に出す一言(任意)
export function ActionSheet({ actions, onClose, message, cancelLabel }) {
  const ref = useRef(null);
  useLayer(onClose);
  useFocusInside(ref);
  return createPortal(html`
    <div class="overlay" onClick=${(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div class="action-sheet" ref=${ref} tabIndex="-1" role="menu">
        <div class="action-sheet__group">
          ${message && html`<div class="action-sheet__message">${message}</div>`}
          ${actions.map((a, i) => html`
            <button
              key=${i}
              type="button"
              role="menuitem"
              class=${`action-sheet__item${a.danger ? ' is-danger' : ''}`}
              onClick=${() => { onClose(); a.onSelect(); }}
            >${a.label}</button>
          `)}
        </div>
        <button type="button" class="action-sheet__item action-sheet__cancel" onClick=${onClose}>${cancelLabel || '閉じる'}</button>
      </div>
    </div>
  `, document.body);
}
