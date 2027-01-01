// 横に送るカード。自動では送らない。今どこかは「点」と「1 / 4」と、次のカードの端で分かる
import React, { useRef, useState } from 'react';
import { reduced } from '../lib/motion.js';
import { html, ICON } from './ui.js';

export function Carousel({ label, items, render }) {
  const track = useRef(null);
  const [at, setAt] = useState(0);
  const frame = useRef(0);
  const n = items.length;

  function onScroll() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const el = track.current;
      if (!el || !el.children.length) return;
      const step = el.children.length > 1 ? el.children[1].offsetLeft - el.children[0].offsetLeft : 1;
      const end = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
      setAt(end && el.scrollLeft > 0 ? n - 1 : Math.min(n - 1, Math.round(el.scrollLeft / step)));
    });
  }
  function go(i) {
    const el = track.current;
    const card = el && el.children[Math.max(0, Math.min(n - 1, i))];
    if (card) el.scrollTo({ left: card.offsetLeft - el.children[0].offsetLeft, behavior: reduced() ? 'auto' : 'smooth' });
  }
  if (!n) return null;
  return html`
    <section class="car" data-noswipe aria-roledescription="カルーセル" aria-label=${label}>
      <div class="car__head">
        <h2>${label}</h2>
        ${n > 1 && html`
          <button type="button" class="car__move" disabled=${at === 0} onClick=${() => go(at - 1)} aria-label="前のカード">${ICON.left}</button>
          <span class="car__count" aria-live="polite">${at + 1} / ${n}</span>
          <button type="button" class="car__move" disabled=${at === n - 1} onClick=${() => go(at + 1)} aria-label="次のカード">${ICON.right}</button>
        `}
      </div>
      <div class=${`car__track${n === 1 ? ' is-single' : ''}`} ref=${track} onScroll=${onScroll}>
        ${items.map((x, i) => html`<div key=${x.key} class="car__cell" aria-label=${`${i + 1} / ${n}`}>${render(x, i)}</div>`)}
      </div>
      ${n > 1 && html`<div class="car__dots" aria-hidden="true">${items.map((x, i) => html`<i key=${x.key} class=${i === at ? 'is-on' : ''}></i>`)}</div>`}
    </section>
  `;
}
