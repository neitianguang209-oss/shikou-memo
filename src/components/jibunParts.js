// 「じぶん」タブの画面で共通に使う部品
import React from 'react';
import { Modal } from './Modal.js';
import { html } from './ui.js';
import { getUi, setUi } from '../lib/uiState.js';
import { THEMES, themeStyle, CERTAINTY } from '../lib/jibun.js';

export { html };

// テーマは、色の付いた名前のラベルで見分ける
export function ThemeLabel({ theme }) {
  return html`<span class="jibun-theme" style=${themeStyle(theme)}>${theme}</span>`;
}

export function ThemeChips({ value, onChange, withAll }) {
  const names = [...(withAll ? ['すべて'] : []), ...THEMES.map((t) => t.name)];
  return html`
    <div class=${`jibun-chips${withAll ? '' : ' jibun-chips--wrap'}`} role="radiogroup" aria-label="テーマ">
      ${names.map((n) => html`
        <button
          key=${n}
          type="button"
          role="radio"
          aria-checked=${value === n}
          class=${`jibun-chip${value === n ? ' is-active' : ''}`}
          style=${themeStyle(n)}
          onClick=${() => onChange(n)}
        >
          ${!withAll && html`<i class="choice__dot"></i>`}${n !== 'すべて' && html`<span class="jibun-dot"></span>`}${n}
        </button>
      `)}
    </div>
  `;
}

// 確信度の ●●○
export function Certainty({ value, label }) {
  if (!value) return null;
  return html`<span class="jibun-cert"><span class="jibun-conf">${'●'.repeat(value)}${'○'.repeat(3 - value)}</span>${label !== false && CERTAINTY[value]}</span>`;
}

// 本体だけがスクロールし、下の足は動かないカード。書きかけ(dirty)があれば閉じる前に聞く
export function Sheet({ label, title, onClose, dirty, onKeep, foot, children }) {
  return html`
    <${Modal} label=${label || title} title=${title} place="full" className="jibun-sheet jibun-sheet--fixed-foot" onClose=${onClose} dirty=${dirty} onKeep=${onKeep}>
      ${(close) => html`
        <div class="jibun-sheet__body">${children}</div>
        <div class="jibun-sheet__foot jibun-row jibun-row--between">${typeof foot === 'function' ? foot(close) : foot}</div>
      `}
    <//>
  `;
}

// 開け閉めを覚える折りたたみ
export function Fold({ id, open, class: cls = 'jibun-fold', children }) {
  return html`<details class=${cls} open=${getUi(`fold.${id}`, !!open)} onToggle=${(e) => { if (e.target === e.currentTarget && e.currentTarget.open !== getUi(`fold.${id}`, !!open)) setUi(`fold.${id}`, e.currentTarget.open); }}>${children}</details>`;
}
