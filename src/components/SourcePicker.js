import React, { useEffect, useRef, useState } from 'react';
import * as db from '../lib/db.js';
import { SOURCE_KINDS, kindOf, recentNames, namesFromNotes, sourceText } from '../lib/sources.js';
import { html } from './ui.js';
const URL_RE = /^https?:\/\/\S+$/i;

// 入力画面の「どこから」。押すと種類(本・SNS・人の話…)を選び、誰・何からを一言書ける。
// value: { kind, name, url, sub } か null
export function SourcePicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState([]);
  const nameRef = useRef(null);
  const boxRef = useRef(null);
  // 開いた中身が小窓の下に隠れないように、見える所まで動かす
  useEffect(() => {
    if (open && boxRef.current) boxRef.current.scrollIntoView({ block: 'nearest' });
  }, [open, value && value.kind, names.length]);
  const kind = value ? kindOf(value.kind) : null;

  // 種類を選んだら、最近使った名前と、今までのメモでよく使った名前を候補に出す
  useEffect(() => {
    if (!open || !value || value.kind === 'asayomi') { setNames([]); return; }
    let alive = true;
    const mine = recentNames(value.kind);
    setNames(mine);
    db.getAllNotes().then((notes) => {
      if (!alive) return;
      const more = namesFromNotes(notes, value.kind);
      setNames([...mine, ...more.filter((n) => !mine.includes(n))].slice(0, 10));
    }).catch(() => {});
    return () => { alive = false; };
  }, [open, value && value.kind]);

  function pickKind(key) {
    if (value && value.kind === key) return;
    // 種類を変えたら名前は空から(あさよみから届いた題などはそのまま残さない)
    onChange({ kind: key, name: '', url: '', sub: '' });
    setTimeout(() => nameRef.current && nameRef.current.focus(), 0);
  }

  function setName(text) {
    // URL だけを貼ったら、リンクとして残す
    if (URL_RE.test(text.trim())) onChange({ ...value, url: text.trim(), name: value.name && !URL_RE.test(value.name) ? value.name : '' });
    else onChange({ ...value, name: text });
  }

  if (!open) {
    if (!value) {
      return html`<button type="button" class="src-pick__add" onClick=${() => setOpen(true)}>＋ どこから(本・SNS・人の話…)</button>`;
    }
    return html`
      <div class="src-pick__row">
        <button type="button" class=${`src-pick__current src-mark src-mark--${value.kind}`} onClick=${() => setOpen(true)} title="押すと変えられます">
          ${kind && kind.icon}<span>${sourceText(value) || kind.label}</span>
        </button>
        <button type="button" class="src-pick__clear" aria-label="どこからを外す" onClick=${() => onChange(null)}>×</button>
      </div>
    `;
  }

  return html`
    <div class="src-pick" ref=${boxRef} role="group" aria-label="どこから">
      <div class="src-pick__head">
        <span>どこから？</span>
        ${value && html`<button type="button" class="src-pick__none" onClick=${() => { onChange(null); setOpen(false); }}>なし</button>`}
        <button type="button" class="src-pick__done" onClick=${() => setOpen(false)}>決める</button>
      </div>
      <div class="src-pick__kinds" role="radiogroup" aria-label="どこからの種類">
        ${SOURCE_KINDS.map((k) => html`
          <button
            key=${k.key}
            type="button"
            class=${`src-pick__kind src-mark--${k.key}${value && value.kind === k.key ? ' is-on' : ''}`}
            role="radio"
            aria-checked=${!!(value && value.kind === k.key)}
            onClick=${() => pickKind(k.key)}
          ><i class="choice__dot"></i>${k.icon}<span>${k.label}</span></button>
        `)}
      </div>
      ${value && html`
        <input
          ref=${nameRef}
          class="src-pick__name"
          type="text"
          enterkeyhint="done"
          value=${value.name}
          placeholder=${kind ? kind.hint : ''}
          aria-label="誰・何から"
          onInput=${(e) => setName(e.target.value)}
          onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); setOpen(false); } }}
        />
        ${value.url && html`
          <div class="src-pick__url">
            <span>🔗 ${value.url}</span>
            <button type="button" aria-label="リンクを外す" onClick=${() => onChange({ ...value, url: '' })}>×</button>
          </div>
        `}
        ${names.length > 0 && html`
          <div class="src-pick__names">
            ${names.map((n) => html`
              <button key=${n} type="button" class=${`src-pick__nm${value.name === n ? ' is-on' : ''}`} onClick=${() => { onChange({ ...value, name: n }); setOpen(false); }}>${n}</button>
            `)}
          </div>
        `}
      `}
    </div>
  `;
}
