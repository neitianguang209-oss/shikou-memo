import React from 'react';
import { Modal } from './Modal.js';
import { html } from './ui.js';

export function ConfirmDialog({ message, detail, confirmLabel, danger, onConfirm, onCancel }) {
  return html`
    <${Modal} label=${message} title=${message} role="alertdialog" onClose=${onCancel}>
      ${detail && html`<div class="modal-card__message">${detail}</div>`}
      <div class="modal-card__actions">
        <button type="button" class="modal-card__btn" onClick=${onCancel}>やめる</button>
        <button type="button" class=${`modal-card__btn modal-card__btn--primary${danger ? ' is-danger' : ''}`} onClick=${onConfirm}>${confirmLabel || 'OK'}</button>
      </div>
    <//>
  `;
}
