// 「わたしの物語」: じぶん像を「こういうことで → だから → だから」の筋道で見せる。
// 中身は jibun_portrait(サーバーの jibun-structure が気づき・話した記録・経験・思考メモから作る)。
// 就活用(career)と、人として(whole。恋愛・人生観も入る、本人だけが見る)の2つ。
import React, { useState } from 'react';
import { shortId, SHUKATSU_MODES } from '../lib/jibun.js';
import { html, ThemeLabel, Certainty, Fold } from './jibunParts.js';
import { ICON } from './ui.js';

// 開け閉めの印と根拠の件数
const More = ({ refs }) => html`<span class="story-step__more"><span>根拠${refs && refs.length ? ` ${refs.length}件` : ''}</span>${ICON.down}</span>`;

const SCOPE_STORE = 'jibun-note:storyScope';
export const SCOPES = [
  { key: 'career', label: '就活用のわたし' },
  { key: 'whole', label: '人としてのわたし' },
];

export function readScope() {
  try { return localStorage.getItem(SCOPE_STORE) === 'whole' ? 'whole' : 'career'; } catch (e) { return 'career'; }
}
function writeScope(v) {
  try { localStorage.setItem(SCOPE_STORE, v); } catch (e) { /* 覚えなくても動く */ }
}

function dayLabel(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

// この版を作ったあとに増えた・変わった気づきの数
export function freshCount(data, p) {
  if (!p) return 0;
  const at = p.created_at || '';
  return (data.insights || []).filter((i) => (p.scope === 'whole' || i.theme === 'キャリア')
    && ((i.status === '今の考え' && (i.first_seen || '') > at.slice(0, 10)) || (i.status === '変化した' && (i.updated_at || '') > at))).length;
}

// 根拠の気づき(タップで開く)
function Refs({ refs, byShort }) {
  const list = (refs || []).map((r) => byShort.get(r)).filter(Boolean);
  if (!list.length) return html`<div class="story-refs"><span class="jibun-meta">根拠は話した記録・メモから</span></div>`;
  return html`
    <div class="story-refs">
      ${list.map((i) => html`
        <div key=${i.id} class="story-ref">
          <span class="jibun-meta"><${ThemeLabel} theme=${i.theme} />${i.kind} <${Certainty} value=${i.confidence || 1} label=${false} /></span>
          <span>${i.statement}</span>
        </div>
      `)}
    </div>
  `;
}

function Step({ s, n, last, byShort }) {
  const [open, setOpen] = useState(false);
  return html`
    <div class="story-step">
      <button type="button" class=${`story-step__box${open ? ' is-open' : ''}`} onClick=${() => setOpen(!open)} aria-expanded=${open}>
        <span class="story-step__label"><span class="story-step__n">${n}</span>${s.label}</span>
        <span class="story-step__text">${s.text}</span>
        <${More} refs=${s.refs} />
      </button>
      ${open && html`<${Refs} refs=${s.refs} byShort=${byShort} />`}
      ${!last && html`<div class="story-arrow" aria-hidden="true">↓</div>`}
    </div>
  `;
}

function Strength({ x, byShort }) {
  const [open, setOpen] = useState(false);
  return html`
    <button type="button" class=${`story-strength${open ? ' is-open' : ''}`} onClick=${() => setOpen(!open)} aria-expanded=${open}>
      <b>${x.name}</b>
      <span>${x.text}</span>
      ${x.episode
        ? html`<span class="story-strength__ep">根拠: ${x.episode}</span>`
        : html`<span class="story-strength__ep is-empty">根拠の出来事がまだない(面接で聞かれたら弱いところ)</span>`}
      <${More} refs=${x.refs} />
      ${open && html`<${Refs} refs=${x.refs} byShort=${byShort} />`}
    </button>
  `;
}

// 問いに追加するボタン(もうストックにあれば押せない)
function AddQ({ q, stock, onAdd }) {
  const [done, setDone] = useState(false);
  if (!q) return null;
  const has = done || stock.has(q);
  return html`<button class="jibun-btn jibun-btn--ghost jibun-btn--small" disabled=${has} onClick=${async () => { if (await onAdd(q)) setDone(true); }}>${has ? '追加済み' : '問いに追加'}</button>`;
}

function CopyLine({ label, text, onCopy }) {
  if (!text) return null;
  return html`
    <div class="story-use">
      <div class="story-use__head"><span class="jibun-meta">${label}</span><button class="jibun-btn jibun-btn--plain jibun-btn--small" onClick=${() => onCopy(text, label)}>コピー</button></div>
      <div class="story-use__text">${text}</div>
    </div>
  `;
}

export function Story({ data, scope, onScope, onRemake, remaking, onAddQuestion, onShukatsu, onCopy }) {
  const list = (data.portraits || []).filter((p) => p.scope === scope);
  const [ver, setVer] = useState(0);
  const p = list[Math.min(ver, list.length - 1)];
  const latest = list[0];
  const byShort = new Map((data.insights || []).map((i) => [shortId(i.id), i]));
  const stock = new Set((data.questions || []).map((q) => q.question));
  const fresh = freshCount(data, latest);
  const theme = scope === 'career' ? 'キャリア' : '人生観';
  const pick = (k) => { writeScope(k); setVer(0); onScope(k); };
  const b = p ? p.body : null;

  const remakeBtn = html`
    <button class=${`jibun-btn${fresh ? '' : ' jibun-btn--ghost'} jibun-btn--small`} disabled=${remaking} onClick=${() => { setVer(0); onRemake(scope); }}>
      ${remaking ? '作っています…' : p ? (fresh ? `作り直す(新しい気づき${fresh})` : '作り直す') : '物語を作る'}
    </button>
  `;

  return html`
    <div class="story">
      <div class="segmented" role="tablist" aria-label="どのわたし">
        ${SCOPES.map((s) => html`
          <button key=${s.key} role="tab" aria-selected=${scope === s.key} class=${`segmented__item${scope === s.key ? ' is-active' : ''}`} onClick=${() => pick(s.key)}>${s.label}</button>
        `)}
      </div>
      ${scope === 'whole' && html`<p class="jibun-hint">恋愛・人生観も入る、自分だけが見る版です(就活には使いません)。</p>`}

      ${!b ? html`
        <div class="jibun-card story-hero">
          <p class="jibun-hint">話した記録と気づきから、「こういうことで → だから → だから」の筋道で、自分を1枚にまとめます。</p>
          <div class="jibun-row jibun-row--end">${remakeBtn}</div>
        </div>
      ` : html`
        <div class="jibun-card story-hero">
          <div class="jibun-meta">一言でいうと</div>
          <div class="story-hero__one">${b.one_line}</div>
          ${b.one_line_note && html`<div class="story-hero__note">${b.one_line_note}</div>`}
          <div class="jibun-row jibun-row--between story-hero__foot">
            <span class="jibun-meta">${dayLabel(p.created_at)} ・ 気づき${p.basis_count}件から${ver > 0 ? ' ・ 前の版' : ''}</span>
            ${ver === 0 ? remakeBtn : html`<button class="jibun-btn jibun-btn--ghost jibun-btn--small" onClick=${() => setVer(0)}>今の版に戻る</button>`}
          </div>
          ${remaking && html`<p class="jibun-hint">30秒〜1分ほどかかります。画面を閉じずにお待ちください。</p>`}
        </div>

        ${b.change && html`<div class="jibun-card story-change"><span class="jibun-meta">前の版からの変化</span><div>${b.change}</div></div>`}

        <div class="jibun-section">原点から強みまで</div>
        <div class="story-steps">
          ${(b.story || []).map((s, n) => html`<${Step} key=${n} s=${s} n=${n + 1} last=${n === b.story.length - 1} byShort=${byShort} />`)}
        </div>

        ${(b.strengths || []).length > 0 && html`
          <div class="jibun-section">${scope === 'career' ? '強み' : 'わたしらしさ'}</div>
          <div class="story-strengths">${b.strengths.map((x, n) => html`<${Strength} key=${n} x=${x} byShort=${byShort} />`)}</div>
        `}

        ${(b.cautions || []).length > 0 && html`
          <div class="jibun-section">気をつけたいところ</div>
          <div class="jibun-card">
            ${b.cautions.map((x, n) => html`<div key=${n} class="story-line"><b>${x.name}</b><span>${x.text}</span></div>`)}
          </div>
        `}

        ${(b.axis || b.values || []).length > 0 && html`
          <div class="jibun-section">${scope === 'career' ? '会社を選ぶ軸' : '大事にしていること'}</div>
          <div class="jibun-card">
            ${(b.axis || b.values).map((x, n) => html`<div key=${n} class="story-line"><b>${n + 1}. ${x.name}</b><span>${x.why}</span></div>`)}
          </div>
        `}

        ${scope === 'career' && b.shukatsu && html`
          <div class="jibun-section">就活ではこう話す</div>
          <div class="jibun-card">
            <${CopyLine} label="自己PRの芯" text=${b.shukatsu.pr} onCopy=${onCopy} />
            <${CopyLine} label="志望動機の型(〇〇に会社名)" text=${b.shukatsu.motive} onCopy=${onCopy} />
            ${(b.shukatsu.gakuchika || []).length > 0 && html`
              <div class="story-use"><span class="jibun-meta">ガクチカに使える話</span>
                <ul class="story-list">${b.shukatsu.gakuchika.map((g, n) => html`<li key=${n}>${g}</li>`)}</ul>
              </div>
            `}
            ${(b.shukatsu.interview || []).length > 0 && html`
              <div class="story-use"><span class="jibun-meta">面接で聞かれそうで、まだ答えが弱い質問</span>
                ${b.shukatsu.interview.map((q, n) => html`
                  <div key=${n} class="jibun-gap"><div>${q}</div><${AddQ} q=${q} stock=${stock} onAdd=${(t) => onAddQuestion(t, 'キャリア')} /></div>
                `)}
              </div>
            `}
            <div class="jibun-row story-use__btns">
              ${SHUKATSU_MODES.map((m) => html`<button key=${m.key} class="jibun-btn jibun-btn--ghost jibun-btn--small" onClick=${() => onShukatsu(m.key)}>${m.label}</button>`)}
            </div>
            <p class="jibun-hint">ボタンは、この物語とキャリアの考えだけをChatGPTに渡します(恋愛・人生観は入れません)。</p>
          </div>
        `}

        ${((b.tensions || []).length > 0 || (b.gaps || []).length > 0) && html`
          <div class="jibun-section">まだ確かめたいこと</div>
          <div class="jibun-card">
            ${(b.tensions || []).map((x, n) => html`
              <div key=${'t' + n} class="story-open">
                <span class="story-open__kind">食い違い</span>
                <div class="story-open__text">${x.text}</div>
                ${x.question && html`<div class="jibun-gap"><div class="story-open__q">${x.question}</div><${AddQ} q=${x.question} stock=${stock} onAdd=${(t) => onAddQuestion(t, theme)} /></div>`}
              </div>
            `)}
            ${(b.gaps || []).map((x, n) => html`
              <div key=${'g' + n} class="story-open">
                <span class="story-open__kind is-gap">足りない</span>
                <div class="story-open__text">${x.text}</div>
                ${x.question && html`<div class="jibun-gap"><div class="story-open__q">${x.question}</div><${AddQ} q=${x.question} stock=${stock} onAdd=${(t) => onAddQuestion(t, theme)} /></div>`}
              </div>
            `)}
          </div>
        `}

        ${list.length > 1 && html`
          <${Fold} id="s.a">
            <summary>前の版を見る(${list.length - 1})</summary>
            ${list.slice(1).map((x, n) => html`
              <button key=${x.id} type="button" class="jibun-log jibun-log--btn" onClick=${() => { setVer(n + 1); document.querySelector('.app-body')?.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                <span class="jibun-meta">${dayLabel(x.created_at)}</span><span>${x.body.one_line}</span>
              </button>
            `)}
          <//>
        `}
      `}
    </div>
  `;
}

// 就活の頼み文に入れる、物語の要約(キャリアだけ)
export function storyText(data) {
  const p = (data.portraits || []).find((x) => x.scope === 'career');
  if (!p) return '';
  const b = p.body;
  return [
    `一言: ${b.one_line}`,
    ...(b.story || []).map((s) => `${s.label}: ${s.text}`),
    ...(b.strengths || []).map((s) => `強み「${s.name}」: ${s.text}${s.episode ? `(根拠: ${s.episode})` : ''}`),
    ...(b.axis || []).map((a) => `軸「${a.name}」: ${a.why}`),
  ].join('\n');
}
