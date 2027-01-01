import React from 'react';
import { html, ICON } from './ui.js';

const svg = (d) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TABS = [
  { key: 'home', label: 'ホーム', icon: svg(html`<path d="M4 11.5 12 4l8 7.5" /><path d="M6 10v9a1 1 0 0 0 1 1h3v-6h4v6h3a1 1 0 0 0 1-1v-9" />`) },
  { key: 'explore', label: '探す', icon: svg(html`<circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.2" y2="16.2" />`) },
  { key: 'write' },
  { key: 'jibun', label: 'じぶん', icon: svg(html`<path d="M5 5h14a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-7l-4 3.5V16H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" /><path d="M10.2 8.8a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.3" /><line x1="12" y1="13.6" x2="12" y2="13.7" />`) },
  { key: 'menu', label: 'メニュー', icon: ICON.menu },
];

// 真ん中の「書く」は、どの画面にいても1回で入力画面を出す(親指の届く所)。
// badge: 送れていないメモがあるときの印(メニューの奥に隠れて気づかない、を防ぐ)
export function BottomNav({ active, onChange, onWrite, menuOpen, badge }) {
  return html`
    <nav class="bottom-nav" aria-label="おもな画面">
      ${TABS.map((tab) => tab.key === 'write'
        ? html`
          <button key="write" type="button" class="bottom-nav__write" onClick=${onWrite} aria-label="メモを書く">
            <span class="bottom-nav__write-btn">${ICON.plus}</span>
            <span>書く</span>
          </button>
        `
        : html`
          <button
            key=${tab.key}
            type="button"
            class=${`bottom-nav__item${active === tab.key ? ' is-active' : ''}`}
            aria-current=${active === tab.key ? 'page' : undefined}
            aria-haspopup=${tab.key === 'menu' ? 'dialog' : undefined}
            aria-expanded=${tab.key === 'menu' ? menuOpen : undefined}
            onClick=${() => onChange(tab.key)}
          >
            <span class="bottom-nav__icon">${tab.icon}${tab.key === 'menu' && badge && html`<i class="bottom-nav__badge" aria-label="送れていないメモがあります"></i>`}</span>
            <span>${tab.label}</span>
          </button>
        `
      )}
    </nav>
  `;
}
