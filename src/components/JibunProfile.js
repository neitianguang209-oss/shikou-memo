// 「じぶん像」: 今の考えを、就活で聞かれる形に並べたもの(旧「気づき」もここ)
import React, { useState } from 'react';
import { profileOf, gapsOf, GAP_QUESTIONS, SHUKATSU_MODES, THEMES, profileFor, daysSince, STALE_DAYS } from '../lib/jibun.js';
import { GENZAICHI_LABEL, GENZAICHI_HINT } from '../lib/jibunSession.js';
import { html, ThemeLabel, Certainty } from './jibunParts.js';
import { Story } from './JibunStory.js';

// 「いつ更新したか」の短い言い方
export function ageLabel(iso) {
  const d = daysSince(iso);
  if (d === null) return '';
  if (d <= 0) return '今日更新';
  if (d < 31) return `${d}日前に更新`;
  return `${Math.floor(d / 30)}か月前に更新`;
}
export const isStale = (p) => !!p.body.trim() && (daysSince(p.updated_at) ?? 0) >= STALE_DAYS;

// わたしの現在地(テーマごと)。AIに話しかけるときの指示文は、毎回ここから組み立てる
function Genzaichi({ p, onSave }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(p.body);
  const [busy, setBusy] = useState(false);
  const stale = isStale(p);
  async function save() {
    setBusy(true);
    const ok = await onSave(p.theme, text.trim());
    setBusy(false);
    if (ok) setEditing(false);
  }
  return html`
    <div class="jibun-now">
      <div class="jibun-now__head">
        <span><${ThemeLabel} theme=${p.theme} />${GENZAICHI_LABEL[p.theme]}</span>
        ${!editing && html`<button class="jibun-btn jibun-btn--ghost jibun-btn--small" onClick=${() => { setText(p.body); setEditing(true); }}>${p.body.trim() ? '直す' : '書く'}</button>`}
      </div>
      ${editing ? html`
        <textarea class="jibun-sheet__text jibun-now__text" placeholder=${GENZAICHI_HINT[p.theme]} value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
        <div class="jibun-row jibun-row--end">
          <button class="jibun-btn jibun-btn--plain" onClick=${() => setEditing(false)}>やめる</button>
          <button class="jibun-btn" disabled=${busy} onClick=${save}>保存</button>
        </div>
      ` : p.body.trim() ? html`
        <div class="jibun-now__body">${p.body.trim()}</div>
        <div class=${`jibun-meta${stale ? ' jibun-now__stale' : ''}`}>${ageLabel(p.updated_at)}${stale ? '。古くなっていませんか?' : ''}</div>
      ` : html`<div class="jibun-meta">まだ書いていません(${GENZAICHI_HINT[p.theme]})</div>`}
    </div>
  `;
}

function GenzaichiList({ data, theme, onSave }) {
  const list = THEMES.map((t) => profileFor(data, t.name)).filter((p) => !theme || p.theme === theme);
  const stale = list.filter(isStale).length;
  return html`
    <details class="jibun-fold" open=${!!theme || stale > 0}>
      <summary>わたしの現在地${stale ? `(${stale}つ見直し時)` : ''}</summary>
      <p class="jibun-hint">AIに話しかけるとき、問いのテーマの分だけ指示文に入ります。節目で直してね。</p>
      ${list.map((p) => html`<${Genzaichi} key=${p.theme + (p.updated_at || '')} p=${p} onSave=${onSave} />`)}
    </details>
  `;
}

function Group({ g }) {
  const [all, setAll] = useState(false);
  return html`
    <div class="jibun-section">${g.title}</div>
    <div class=${`jibun-card${g.kinds[0] === '一言の自分' ? ' jibun-profile-lead' : ''}`}>
      ${g.items.slice(0, all ? undefined : 4).map((i) => html`
        <div key=${i.id} class="jibun-ins">
          <div class="jibun-ins__s"><${ThemeLabel} theme=${i.theme} />${i.statement}</div>
          <div class="jibun-meta"><${Certainty} value=${i.confidence || 1} label=${false} /></div>
        </div>
      `)}
      ${g.items.length > 4 && html`<button class="jibun-more" onClick=${() => setAll(!all)}>${all ? 'たたむ' : `ほか${g.items.length - 4}件`}</button>`}
    </div>
  `;
}

export function Profile({ data, filter, onAddGap, onShukatsu, onCopy, onSaveProfile, scope, onScope, onRemake, remaking, onAddQuestion, onCopyText }) {
  const theme = filter === 'すべて' ? null : filter;
  const groups = profileOf(data.insights, { theme }).filter((g) => g.items.length);
  const gaps = !theme || theme === 'キャリア' ? gapsOf(data.insights) : [];
  const stock = new Set(data.questions.map((q) => q.question));
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  return html`
    ${!theme && html`<${Story} data=${data} scope=${scope} onScope=${onScope} onRemake=${onRemake} remaking=${remaking}
      onAddQuestion=${onAddQuestion} onShukatsu=${onShukatsu} onCopy=${onCopyText} />`}
    <${GenzaichiList} data=${data} theme=${theme} onSave=${onSaveProfile} />
    ${groups.length === 0 ? html`<div class="jibun-empty">まだ気づきがありません。<br />問いについて話すと、ここに「じぶん像」ができていきます。</div>`
      : theme ? groups.map((g) => html`<${Group} key=${g.title} g=${g} />`)
      : html`
        <details class="jibun-fold">
          <summary>材料: 気づきを種類ごとに見る(${count})</summary>
          ${groups.map((g) => html`<${Group} key=${g.title} g=${g} />`)}
          <div class="jibun-row"><button class="jibun-btn jibun-btn--plain" onClick=${onCopy}>じぶん像(キャリア)をコピー</button></div>
        </details>
      `}
    ${theme === 'キャリア' && html`
      <details class="jibun-fold">
        <summary>就活に使う</summary>
        <p class="jibun-hint">キャリアの考えだけを渡します(恋愛・人生観は入れません)。</p>
        <div class="jibun-row">
          ${SHUKATSU_MODES.map((m) => html`<button key=${m.key} class="jibun-btn jibun-btn--ghost" onClick=${() => onShukatsu(m.key)}>${m.label}</button>`)}
          <button class="jibun-btn jibun-btn--plain" onClick=${onCopy}>じぶん像をコピー</button>
        </div>
      </details>
    `}
    ${gaps.length > 0 && html`
      <details class="jibun-fold">
        <summary>まだ薄いところ(${gaps.length})</summary>
        ${gaps.map((k) => {
          const qText = GAP_QUESTIONS[k];
          const has = stock.has(qText);
          return html`
            <div key=${k} class="jibun-gap">
              <div><span class="jibun-gap__kind">${k}</span>${qText}</div>
              <button class="jibun-btn jibun-btn--ghost jibun-btn--small" disabled=${has} onClick=${() => onAddGap(qText)}>${has ? '問いにある' : '問いに足す'}</button>
            </div>
          `;
        })}
      </details>
    `}
  `;
}
