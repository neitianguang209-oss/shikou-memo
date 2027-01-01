// 過去の自分の言葉が、行ごとに現れる(文字の動き)。同じ場所では1日1回だけ。書く画面・読む画面では使わない
import React, { useRef } from 'react';
import { play, reduced, MS, useOnceVisible } from '../lib/motion.js';
import { getUi, setUi } from '../lib/uiState.js';
import { todayDateKey } from '../lib/format.js';
import { html } from './ui.js';

export function Words({ text, place }) {
  const ref = useRef(null);
  const parts = (text.match(/[^、。！？\n]+[、。！？」』…]*\n?/g) || [text]).filter((p) => p.trim());
  useOnceVisible(ref, (el) => {
    const key = `words.${place}`;
    const today = todayDateKey();
    if (getUi(key, '') === today || reduced()) return;
    setUi(key, today);
    const step = Math.min(90, 330 / Math.max(1, parts.length - 1));
    [...el.children].forEach((s, i) => play(s, [
      { opacity: 0, transform: 'translateY(10px)' },
      { opacity: 1, transform: 'none' },
    ], MS.words - 330, { delay: i * step, fill: 'backwards' }));
  }, [text]);
  return html`<p class="words" ref=${ref}>${parts.map((p, i) => html`<span key=${i}>${p.trim()}</span>`)}</p>`;
}
