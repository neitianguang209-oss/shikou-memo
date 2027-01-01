// 画面どうしで共有するもの(メモ・タグ・開く操作)と、小さな共通部品
import htm from 'htm';
import React, { createContext, useContext } from 'react';

export const html = htm.bind(React.createElement);

// App が入れる: { notes, tags, ready, failed, retry, openNote, openTag, openMonth, openWeek, openOverview, noteActions, write, edit, toast, onChanged }
export const MemoContext = createContext(null);
export const useMemoData = () => useContext(MemoContext);

const line = (d, w = 2) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width=${w} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = {
  close: line(html`<path d="M6 6l12 12M18 6L6 18" />`),
  down: line(html`<path d="M6 9l6 6 6-6" />`),
  up: line(html`<path d="M6 15l6-6 6 6" />`),
  left: line(html`<path d="M15 6l-6 6 6 6" />`),
  right: line(html`<path d="M9 6l6 6-6 6" />`),
  menu: line(html`<path d="M4 7h16M4 12h16M4 17h16" />`),
  more: html`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9" /><circle cx="12" cy="12" r="1.9" /><circle cx="19" cy="12" r="1.9" /></svg>`,
  plus: line(html`<path d="M12 5v14M5 12h14" />`),
  check: line(html`<path d="M5 12.5l4.5 4.5L19 7.5" />`, 3),
};

// 出る場所を先に取っておく薄い枠(読み込み中)
export function Skeleton({ count = 3 }) {
  return html`<div class="u-skel" role="status" aria-label="読み込み中">${Array.from({ length: count }, (_, i) => html`<div key=${i} class="u-skel__card"><i></i><i></i></div>`)}</div>`;
}

// 空・エラーのときに「何をすればよいか」とボタンを出す
export function Blank({ text, sub, action, onAction }) {
  return html`
    <div class="u-blank">
      <p>${text}</p>
      ${sub && html`<p class="u-blank__sub">${sub}</p>`}
      ${action && html`<button type="button" class="u-btn" onClick=${onAction}>${action}</button>`}
    </div>
  `;
}

// メモを使う画面の共通の入口: エラー → もう一度、読み込み中 → 薄い枠、それ以外は中身
export function Gate({ children }) {
  const { failed, retry, ready } = useMemoData();
  if (failed) return html`<${Blank} text="メモを読み込めませんでした" sub="この端末の中のメモは消えていません。" action="もう一度" onAction=${retry} />`;
  if (!ready) return html`<div class="u-pad"><${Skeleton} /></div>`;
  return children;
}
