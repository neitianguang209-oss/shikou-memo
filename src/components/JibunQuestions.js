// 「問い」の画面: 今日の問い → 今月の問い → 一言と違和感メモ → 考え中の問い → まだ話していない問い。解決・保留はたたむ
import React, { useEffect, useRef, useState } from 'react';
import { shortDate, suggestQuestions } from '../lib/jibun.js';
import { stageOf, isActive, thisMonth, monthLabel, phaseOf, SESSION_MIN } from '../lib/jibunSession.js';
import { html, ThemeLabel, Certainty, Fold } from './jibunParts.js';
import { readJibun, remember } from './Ghost.js';
import { GO } from './ui.js';

// 画面に出す状態の名前(中で使う値は変えない)
export const stageText = (stage) => (stage === '掘り中' ? '考え中' : stage);

// 20分セッション中の帯。経過時間は始めた時刻から数えるので、AIのアプリに行っていても正しい
export function SessionBar({ session, onWrap, onPaste, onReopen, onEnd }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const sec = Math.max(0, Math.floor((now - session.at) / 1000));
  const min = sec / 60;
  const left = SESSION_MIN * 60 - sec;
  const over = left <= 0;
  const clock = over ? '時間です' : `あと ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return html`
    <div class=${`jibun-card jibun-session${min >= 18 ? ' is-wrap' : ''}`}>
      <div class="jibun-session__top"><b>${clock}</b><span>${phaseOf(min, session.style)}</span></div>
      <div class="jibun-session__bar"><i style=${{ width: Math.min(100, (min / SESSION_MIN) * 100) + '%' }}></i></div>
      <div class="jibun-session__q">${session.question}</div>
      <div class="jibun-row">
        <button class="jibun-btn" onClick=${onPaste}>記録を貼る</button>
        <button class="jibun-btn jibun-btn--ghost" onClick=${onWrap}>「まとめて」をコピー</button>
      </div>
      <div class="jibun-row jibun-row--between">
        <button class="jibun-btn jibun-btn--plain" onClick=${onReopen}>指示文をもう一度コピー</button>
        <button class="jibun-btn jibun-btn--plain" onClick=${onEnd}>終わる</button>
      </div>
    </div>
  `;
}

function QuestionItem({ q, talks, onOpen }) {
  const stage = stageOf(q, talks);
  return html`
    <button class="jibun-q" onClick=${() => onOpen(q)}>
      <span class="jibun-q__main">
        <span class="jibun-q__text">${q.status === '決着' && html`<span class="jibun-q__done">✓ </span>`}${q.pinned && html`<span class="jibun-q__pin">★ </span>`}${q.question}</span>
        ${q.hypothesis && html`<span class="jibun-q__answer">→ ${q.hypothesis}</span>`}
        <span class="jibun-meta"><${ThemeLabel} theme=${q.theme} />${stage === '未着手' ? '' : stageText(stage)}${q.hypothesis ? html` <${Certainty} value=${q.certainty} label=${false} />` : ''}${q.last_talked ? ` ・ ${shortDate(q.last_talked)}` : ''}</span>
      </span>
      ${GO}
    </button>
  `;
}

function Suggest({ stock, onAdd }) {
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  async function run() {
    setBusy(true);
    setError('');
    try { setList(await suggestQuestions()); } catch (e) { setError('候補を出せませんでした。少しおいて、もう一度押してください'); }
    setBusy(false);
  }
  return html`
    <button class="jibun-import-link" disabled=${busy} onClick=${run}>${busy ? '記録を読んでいます…(10〜30秒)' : '問いの候補をAIに出してもらう'}</button>
    ${error && html`<p class="jibun-hint jibun-hint--warn">${error}</p>`}
    ${list && list.length === 0 && html`<p class="jibun-hint">今は新しい候補がありませんでした。</p>`}
    ${list && list.length > 0 && html`
      <div class="jibun-card">
        ${list.map((s) => html`
          <div key=${s.question} class="jibun-gap">
            <div><${ThemeLabel} theme=${s.theme} />${s.question}${s.why && html`<span class="jibun-meta jibun-meta--block">${s.why}</span>`}</div>
            <button class="jibun-btn jibun-btn--ghost jibun-btn--small" disabled=${stock.has(s.question)} onClick=${() => onAdd(s.question, s.theme)}>${stock.has(s.question) ? '追加済み' : '追加'}</button>
          </div>
        `)}
      </div>
    `}
  `;
}

export function Questions({ data, inFilter, onOpen, onCatch, onAdd, onPaste }) {
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [allFresh, setAllFresh] = useState(false);
  const ym = thisMonth();
  const todayQ = data.questions.find((q) => q.status === '今日');
  const monthQ = data.questions.find((q) => q.month_of === ym && isActive(q) && q.id !== (todayQ && todayQ.id));
  const heads = new Set([todayQ && todayQ.id, monthQ && monthQ.id]);
  const open = data.questions.filter((q) => isActive(q) && !heads.has(q.id) && inFilter(q.theme));
  const going = open.filter((q) => stageOf(q, data.talks) !== '未着手')
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.last_talked || '').localeCompare(a.last_talked || ''));
  const fresh = open.filter((q) => stageOf(q, data.talks) === '未着手');
  const closed = data.questions.filter((q) => (q.status === '決着' || q.status === '保留') && inFilter(q.theme));
  const catches = data.questions.filter((q) => q.status === '違和感');
  const stock = new Set(data.questions.map((q) => q.question));

  async function submit(e) {
    e.preventDefault();
    if (!word.trim() || busy) return;
    setBusy(true);
    if (await onCatch(word.trim())) setWord('');
    setBusy(false);
  }

  const head = (q, label) => html`
    <button type="button" class="jibun-card jibun-today" onClick=${() => onOpen(q)}>
      <span class="jibun-today__main">
        <span class="jibun-today__label">${label} ・ <${ThemeLabel} theme=${q.theme} /></span>
        <span class="jibun-today__q">${q.question}</span>
        ${q.hypothesis && html`<span class="jibun-q__answer">→ ${q.hypothesis} <${Certainty} value=${q.certainty} label=${false} /></span>`}
      </span>
      ${GO}
    </button>
  `;
  const list = (items, sunk) => html`
    <div class=${`jibun-card jibun-card--list${sunk ? ' jibun-card--sunk' : ''}`}>
      ${items.map((q) => html`<${QuestionItem} key=${q.id} q=${q} talks=${data.talks} onOpen=${onOpen} />`)}
    </div>
  `;

  // 次に開いたときの、読み込み中の枠の形
  const form = useRef(null);
  useEffect(() => {
    if (form.current && form.current.offsetWidth) remember('jibun', readJibun(form.current));
  });

  return html`
    ${todayQ && head(todayQ, '今日の問い')}
    ${monthQ && head(monthQ, `${monthLabel(ym)}の問い`)}
    <form class="jibun-catch" ref=${form} onSubmit=${submit}>
      <input value=${word} placeholder="モヤっとしたことを一言" enterkeyhint="send" onInput=${(e) => setWord(e.target.value)} />
      <button type="submit" disabled=${!word.trim() || busy}>追加</button>
    </form>
    ${catches.length > 0 && html`
      <${Fold} id="catch" class="jibun-fold jibun-fold--card">
        <summary>違和感メモ ${catches.length}件</summary>
        ${catches.map((q) => html`
          <button key=${q.id} type="button" class="jibun-log jibun-log--btn jibun-log--go" onClick=${() => onOpen(q)}>
            <span class="jibun-log__main"><span class="jibun-meta">${shortDate(q.created_at)}</span><span>${q.question}</span></span>${GO}
          </button>
        `)}
      <//>
    `}
    ${going.length > 0 && html`<div class="jibun-section">考え中の問い</div>${list(going)}`}
    <div class="jibun-section">まだ話していない問い${fresh.length ? ` ${fresh.length}` : ''}</div>
    ${fresh.length ? list(allFresh ? fresh : fresh.slice(0, 5)) : html`<div class="jibun-empty">まだありません。上の「＋ 問いを追加」から追加できます。</div>`}
    ${fresh.length > 5 && html`<button class="jibun-more" onClick=${() => setAllFresh(!allFresh)}>${allFresh ? 'たたむ' : `ほか${fresh.length - 5}件を見る`}</button>`}
    ${closed.length > 0 && html`
      <${Fold} id="closed">
        <summary>解決・保留した問い(${closed.length})</summary>
        ${list(closed, true)}
      <//>
    `}
    <button class="jibun-import-link" onClick=${() => onPaste()}>話した内容を貼る</button>
    <${Suggest} stock=${stock} onAdd=${onAdd} />
  `;
}
