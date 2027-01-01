// プルダウン。押すとボタンのすぐ下に候補が開く。候補が8個以上なら上に検索欄が付く
import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLayer, useFocusInside } from '../lib/nav.js';
import { play, reduced, MS } from '../lib/motion.js';
import { html, ICON } from './ui.js';

const SEARCH_FROM = 8;
const norm = (s) => s.normalize('NFKC').toLowerCase();

export function Popover({ anchor, label, onClose, children }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  useLayer(onClose);
  useFocusInside(ref);
  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
    const below = window.innerHeight - r.bottom - 16;
    const up = below < 240 && r.top > below;
    setPos(up
      ? { left, width, bottom: window.innerHeight - r.top + 6, maxHeight: r.top - 16 }
      : { left, width, top: r.bottom + 6, maxHeight: Math.min(below, 460) });
  }, []);
  useLayoutEffect(() => {
    if (pos && !reduced()) play(ref.current, [{ transform: 'translateY(-8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], MS.tilt);
  }, [!!pos]);
  return createPortal(html`
    <div class="overlay overlay--clear" onClick=${(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div class="pop" ref=${ref} tabIndex="-1" role="dialog" aria-label=${label} style=${pos || { visibility: 'hidden' }}>${children}</div>
    </div>
  `, document.body);
}

// options: [{ key, label, count, style }]。value が '' のときは絞っていない
export function Dropdown({ label, options, value, onChange, plain }) {
  const btn = useRef(null);
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const current = options.find((o) => o.key === value);
  const active = !plain && !!value;
  const list = word.trim() ? options.filter((o) => norm(o.label).includes(norm(word.trim()))) : options;
  function close() { setOpen(false); setWord(''); }
  return html`
    <button
      type="button"
      ref=${btn}
      class=${`drop${active ? ' is-on' : ''}${plain ? ' drop--plain' : ''}`}
      aria-haspopup="dialog"
      aria-expanded=${open}
      aria-label=${`${label}: ${current ? current.label : 'すべて'}`}
      onClick=${() => setOpen(true)}
    ><span>${active || plain ? (current ? current.label : label) : label}</span>${ICON.down}</button>
    ${open && html`
      <${Popover} anchor=${btn.current} label=${label} onClose=${close}>
        ${options.length > SEARCH_FROM && html`
          <input class="pop__search" type="search" value=${word} placeholder=${`${label}をさがす`} aria-label=${`${label}をさがす`} onInput=${(e) => setWord(e.target.value)} />
        `}
        <div class="pop__list" role="radiogroup" aria-label=${label}>
          ${list.map((o) => html`
            <button
              key=${o.key || 'all'}
              type="button"
              role="radio"
              aria-checked=${value === o.key}
              class=${`pop__item${value === o.key ? ' is-on' : ''}`}
              style=${o.style || null}
              onClick=${() => { close(); if (o.key !== value) onChange(o.key); }}
            ><i class="choice__dot"></i>${o.style && html`<i class="tag-dot tag-dot--lg"></i>`}<span>${o.label}</span>${o.count !== undefined && html`<small>${o.count}</small>`}</button>
          `)}
          ${list.length === 0 && html`<p class="pop__none">「${word.trim()}」に合う候補はありません</p>`}
        </div>
      <//>
    `}
  `;
}
