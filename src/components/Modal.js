// 小窓の土台。✕・背景・戻る(とEsc)の3つで閉じる。書きかけ(dirty)があれば閉じる前に聞く
import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLayer, useFocusInside } from '../lib/nav.js';
import { html, ICON } from './ui.js';

export function CloseButton({ onClick, label }) {
  return html`<button type="button" class="u-close" onClick=${onClick} aria-label=${label || '閉じる'}>${ICON.close}</button>`;
}

// dirty: 書きかけがあるかを返す関数。place: 'bottom' | 'top' | 'full'
export function Modal({ label, title, onClose, dirty, place = 'bottom', className = '', role = 'dialog', noClose, children }) {
  const [asking, setAsking] = useState(false);
  const cardRef = useRef(null);
  function request() {
    if (dirty && dirty()) {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      setAsking(true);
      return;
    }
    onClose();
  }
  useLayer(request);
  useFocusInside(cardRef);
  const over = place === 'top' ? ' overlay--top' : place === 'full' ? ' overlay--full' : '';
  return createPortal(html`
    <div class=${`overlay${over}`} onClick=${(e) => { if (e.target === e.currentTarget) request(); }}>
      <div class=${`modal-card ${className}`} ref=${cardRef} tabIndex="-1" role=${role} aria-modal="true" aria-label=${label || title}>
        ${!noClose && html`<div class="u-modal-head"><div class="modal-card__title">${title || ''}</div><${CloseButton} onClick=${request} /></div>`}
        ${typeof children === 'function' ? children(request) : children}
      </div>
      ${asking && html`<${Discard} onStay=${() => setAsking(false)} onLeave=${onClose} />`}
    </div>
  `, document.body);
}

function Discard({ onStay, onLeave }) {
  useLayer(onStay);
  const ref = useRef(null);
  useFocusInside(ref);
  return html`
    <div class="overlay" onClick=${(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onStay(); }}>
      <div class="modal-card" ref=${ref} tabIndex="-1" role="alertdialog" aria-modal="true" aria-label="書きかけがあります">
        <div class="modal-card__message">書いた内容がまだ保存されていません。閉じると消えます。</div>
        <div class="modal-card__actions">
          <button type="button" class="modal-card__btn" onClick=${onLeave}>消して閉じる</button>
          <button type="button" class="modal-card__btn modal-card__btn--primary" onClick=${onStay}>続きを書く</button>
        </div>
      </div>
    </div>
  `;
}
