import htm from 'htm';
import React from 'react';

const html = htm.bind(React.createElement);

const ICONS = {
  home: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 11.5 12 4l8 7.5" />
    <path d="M6 10v9a1 1 0 0 0 1 1h3v-6h4v6h3a1 1 0 0 0 1-1v-9" />
  </svg>`,
  jibun: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
    <path d="M10.2 8.8a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.3" />
    <line x1="12" y1="13.6" x2="12" y2="13.7" />
  </svg>`,
  search: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="11" cy="11" r="7" />
    <line x1="21" y1="21" x2="16.2" y2="16.2" />
  </svg>`,
  settings: html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 13a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.04 1.56V19a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.96 17a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 13a1.7 1.7 0 0 0-1.56-1.04H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 6.96a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 2.6a1.7 1.7 0 0 0 1.04-1.56V1a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15 2.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 6.96 1.7 1.7 0 0 0 20.96 8H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1z" />
  </svg>`,
};

const TABS = [
  { key: 'home', icon: 'home', label: 'ホーム' },
  { key: 'explore', icon: 'search', label: '探す' },
  { key: 'write' },
  { key: 'jibun', icon: 'jibun', label: 'じぶん' },
  { key: 'settings', icon: 'settings', label: '設定' },
];

const PEN = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
  <line x1="12" y1="5" x2="12" y2="19" />
  <line x1="5" y1="12" x2="19" y2="12" />
</svg>`;

// 真ん中の「書く」は、どのタブにいても1回で入力画面を出す(親指の届く所)
export function BottomNav({ active, onChange, onWrite }) {
  return html`
    <nav class="bottom-nav">
      ${TABS.map((tab) => tab.key === 'write'
        ? html`
          <button key="write" class="bottom-nav__write" onClick=${onWrite} aria-label="メモを書く">
            <span class="bottom-nav__write-btn">${PEN}</span>
            <span>書く</span>
          </button>
        `
        : html`
          <button
            key=${tab.key}
            class=${`bottom-nav__item${active === tab.key ? ' is-active' : ''}`}
            aria-current=${active === tab.key ? 'page' : undefined}
            onClick=${() => onChange(tab.key)}
          >
            <span class="bottom-nav__icon">${ICONS[tab.icon]}</span>
            <span>${tab.label}</span>
          </button>
        `
      )}
    </nav>
  `;
}
