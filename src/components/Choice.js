// 選ぶ部品。丸は「1つだけ」、四角は「いくつでも」にそろえる
import React from 'react';
import { html, ICON } from './ui.js';

function arrow(e, options, value, onPick) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const i = options.findIndex((o) => o.key === value);
  const next = options[(i + step + options.length) % options.length];
  onPick(next.key);
  const btn = e.currentTarget.parentElement.children[options.indexOf(next)];
  if (btn) btn.focus();
}

// options: [{ key, label, style, count, icon }]。canClear: もう一度押すと外れる
export function RadioChips({ label, options, value, onChange, canClear, row }) {
  const has = options.some((o) => o.key === value);
  return html`
    <div class=${`choice${row ? ' choice--row' : ''}`} role="radiogroup" aria-label=${label}>
      ${options.map((o, i) => html`
        <button
          key=${o.key}
          type="button"
          role="radio"
          aria-checked=${value === o.key}
          tabIndex=${value === o.key || (!has && i === 0) ? 0 : -1}
          class=${`choice__item${value === o.key ? ' is-on' : ''}${o.style ? ' has-color' : ''}`}
          style=${o.style || null}
          onClick=${() => onChange(canClear && value === o.key ? null : o.key)}
          onKeyDown=${(e) => arrow(e, options, value, onChange)}
        ><i class="choice__dot"></i><span>${o.label}</span>${o.count !== undefined && html`<small>${o.count}</small>`}</button>
      `)}
    </div>
  `;
}

export function CheckChips({ label, options, values, onToggle }) {
  return html`
    <div class="choice" role="group" aria-label=${label}>
      ${options.map((o) => {
        const on = values.includes(o.key);
        return html`
          <button
            key=${o.key}
            type="button"
            role="checkbox"
            aria-checked=${on}
            class=${`choice__item${on ? ' is-on' : ''}${o.style ? ' has-color' : ''}`}
            style=${o.style || null}
            onClick=${() => onToggle(o.key)}
          ><i class="choice__box">${on && ICON.check}</i><span>${o.label}</span></button>
        `;
      })}
    </div>
  `;
}
