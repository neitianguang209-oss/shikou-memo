// 開け閉め。開いているかは覚えておき、次に来たときも同じ
import React, { useLayoutEffect, useRef, useState } from 'react';
import { useUi } from '../lib/uiState.js';
import { tilt } from '../lib/motion.js';
import { html, ICON } from './ui.js';

// id: 覚えるための名前。title: 見出し。aside: 右に出す件数など。sticky: 見出しが上に残る
export function Accordion({ id, title, aside, open: first = false, sticky, plain, className = '', children }) {
  const [open, setOpen] = useUi(`acc.${id}`, first);
  const [shown, setShown] = useState(open);
  const panel = useRef(null);
  const root = useRef(null);
  const moved = useRef(false);

  function toggle() {
    moved.current = true;
    if (open) {
      setOpen(false);
      // 長い中身の途中で閉じたら、見出しが画面の外に行かないように戻す
      const head = root.current;
      tilt(panel.current, false, () => {
        setShown(false);
        const scroller = head && head.closest('.app-body');
        if (scroller && head.getBoundingClientRect().top < scroller.getBoundingClientRect().top) head.scrollIntoView({ block: 'start' });
      });
    } else {
      setOpen(true);
      setShown(true);
    }
  }

  useLayoutEffect(() => {
    if (moved.current && open && shown) tilt(panel.current, true);
  }, [open]);

  return html`
    <section class=${`acc${plain ? ' acc--plain' : ''}${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`} ref=${root}>
      <button type="button" class=${`acc__head${sticky ? ' is-sticky' : ''}`} aria-expanded=${open} onClick=${toggle}>
        <span class="acc__title">${title}</span>
        ${aside !== undefined && aside !== null && html`<span class="acc__aside">${aside}</span>`}
        <span class="acc__mark">${ICON.down}</span>
      </button>
      ${(open || shown) && html`<div class="acc__panel" ref=${panel}><div class="acc__body">${typeof children === 'function' ? children() : children}</div></div>`}
    </section>
  `;
}
