// 小窓の土台。✕・背景・戻る(とEsc)の3つで閉じる。書きかけ(dirty)があれば閉じる前に聞く
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLayer, useFocusInside } from '../lib/nav.js';
import { html, ICON } from './ui.js';

export function CloseButton({ onClick, label }) {
  return html`<button type="button" class="u-close" onClick=${onClick} aria-label=${label || '閉じる'}>${ICON.close}</button>`;
}

// 閉じる前の確認。小窓を重ねず、同じ小窓の中の段として出す。stay: 押すと続きに戻るもの(最初に選ばれている)
export function Ask({ message, actions }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const b = el && el.querySelector('[data-stay]');
    if (b) b.focus({ preventScroll: true });
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, []);
  return html`
    <div class="ask" ref=${ref} role="alertdialog" aria-label=${message}>
      <p class="ask__text">${message}</p>
      <div class="ask__row">
        ${actions.map((a) => html`<button key=${a.label} type="button" data-stay=${a.stay ? '' : undefined} class=${`ask__btn${a.primary ? ' is-primary' : ''}`} onClick=${a.run}>${a.label}</button>`)}
      </div>
    </div>
  `;
}

// onKeep: 書きかけを保存して閉じる道があるときに渡す(うまくいったら true)。dirty: 書きかけがあるかを返す関数。place: 'bottom' | 'top' | 'full'
export function Modal({ label, title, onClose, dirty, onKeep, place = 'bottom', className = '', role = 'dialog', noClose, children }) {
  const [asking, setAsking] = useState(false);
  const cardRef = useRef(null);
  function request() {
    // 聞いている間に戻る・Esc・背景を押したら、続きに戻る
    if (asking) { setAsking(false); return; }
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
      <div class=${`modal-card ${className}${asking ? ' is-asking' : ''}`} ref=${cardRef} tabIndex="-1" role=${role} aria-modal="true" aria-label=${label || title}>
        ${!noClose && html`<div class="u-modal-head"><div class="modal-card__title">${title || ''}</div><${CloseButton} onClick=${request} /></div>`}
        ${typeof children === 'function' ? children(request) : children}
        ${asking && html`<${Ask}
          message=${onKeep ? '書き換えた内容がまだ保存されていません。' : '書いた内容がまだ保存されていません。閉じると消えます。'}
          actions=${[
            { label: '捨てる', run: onClose },
            { label: '続きを書く', stay: true, primary: !onKeep, run: () => setAsking(false) },
            ...(onKeep ? [{ label: '保存する', primary: true, run: async () => { if (!(await onKeep())) setAsking(false); } }] : []),
          ]}
        />`}
      </div>
    </div>
  `, document.body);
}
