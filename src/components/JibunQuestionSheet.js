// 問いを開いたカード。今の仮説 → 話す相手・話し方・考える角度・渡す情報を選ぶ → いちばん下の「この問いで話す」
import React, { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal.js';
import { CERTAINTY, shortDate, profileFor } from '../lib/jibun.js';
import { LENSES, STYLES, readStyle, writeStyle, stageOf, talksOf, relatedFor, keywordsOf, thisMonth, addMonth, monthLabel, GENZAICHI_LABEL } from '../lib/jibunSession.js';
import { ageLabel, isStale } from './JibunProfile.js';
import { stageText } from './JibunQuestions.js';
import { GO } from './ui.js';
import { html, ThemeLabel, ThemeChips, Certainty, Sheet, Fold } from './jibunParts.js';

const AI_STORE = 'jibun-note:ai';
const readAi = () => { try { return localStorage.getItem(AI_STORE) === 'claude' ? 'claude' : 'chatgpt'; } catch (e) { return 'chatgpt'; } };

// 新しい問いを追加するカード(文字を打つので上に出す)
export function AddSheet({ initialText, initialTheme, onClose, onAdd }) {
  const [text, setText] = useState(initialText || '');
  const [theme, setTheme] = useState(initialTheme || '人生観');
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) setTimeout(() => ref.current && ref.current.focus(), 50);
  }, []);
  return html`
    <${Modal} place="top" className="jibun-sheet" title="問いを追加" onClose=${onClose} dirty=${() => !!text.trim() && text !== (initialText || '')}>
        <textarea ref=${ref} class="jibun-sheet__text" placeholder="例: 最近いちばん悔しかったことは?" value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
        <${ThemeChips} value=${theme} onChange=${setTheme} />
        <div class="jibun-row jibun-row--end">
          <button class="jibun-btn" disabled=${!text.trim()} onClick=${() => onAdd(text.trim(), theme)}>追加</button>
        </div>
    <//>
  `;
}

// draft: 書き換えたがまだ保存していない中身(なければ null)を入れる入れ物
function HypothesisBox({ q, onSave, draft }) {
  const [editing, setEditing] = useState(false);
  const [hypo, setHypo] = useState('');
  const [evi, setEvi] = useState('');
  const [cert, setCert] = useState(1);
  const patch = { hypothesis: hypo.trim(), evidence: evi.trim(), certainty: evi.trim() ? cert : 1 };
  draft.current = editing && (patch.hypothesis !== (q.hypothesis || '') || patch.evidence !== (q.evidence || '') || (!!q.hypothesis && patch.certainty !== (q.certainty || 1))) ? patch : null;
  function open() {
    setHypo(q.hypothesis || '');
    setEvi(q.evidence || '');
    setCert(q.certainty || 1);
    setEditing(true);
  }
  if (!editing) {
    return html`
      <button type="button" class="jibun-hypo" onClick=${open}>
        <span class="jibun-hypo__label">今の仮説 <${Certainty} value=${q.certainty} /></span>
        <span class=${`jibun-hypo__text${q.hypothesis ? '' : ' is-empty'}`}>${q.hypothesis || 'まだない(話すと入ります。自分でも書けます)'}</span>
        ${q.evidence && html`<span class="jibun-hypo__evi">根拠: ${q.evidence}</span>`}
      </button>
    `;
  }
  return html`
    <div class="jibun-hypo jibun-hypo--edit">
      <span class="jibun-hypo__label">今の仮説(1行)</span>
      <input class="modal-card__input" value=${hypo} placeholder="たぶん、〜だから〜" onInput=${(e) => setHypo(e.target.value)} />
      <span class="jibun-hypo__label">根拠になった具体的な出来事</span>
      <textarea class="jibun-sheet__text" placeholder="いつ・何があった・自分は何をした" value=${evi} onInput=${(e) => setEvi(e.target.value)}></textarea>
      <div class="segmented" role="radiogroup">
        ${[1, 2, 3].map((n) => html`
          <button key=${n} type="button" role="radio" aria-checked=${(evi.trim() ? cert : 1) === n} disabled=${n > 1 && !evi.trim()}
            class=${`segmented__item${(evi.trim() ? cert : 1) === n ? ' is-active' : ''}`}
            onClick=${() => setCert(n)}><i class="choice__dot"></i>${CERTAINTY[n]}</button>
        `)}
      </div>
      ${!evi.trim() && html`<p class="jibun-hint">出来事が1つもない間は「なんとなく」になります。</p>`}
      <div class="jibun-row jibun-row--end">
        <button class="jibun-btn jibun-btn--plain" onClick=${() => setEditing(false)}>やめる</button>
        <button class="jibun-btn jibun-btn--ghost" onClick=${async () => {
          if (await onSave(q, patch, '仮説を保存しました', true)) setEditing(false);
        }}>仮説を保存</button>
      </div>
    </div>
  `;
}

function History({ q, talks, stock, onAddQuestion }) {
  const log = [...(q.hypo_log || [])].reverse();
  return html`
    ${log.length > 1 && html`
      <div class="jibun-section">仮説の移り変わり</div>
      ${log.map((h, n) => html`
        <div key=${n} class="jibun-log"><span class="jibun-meta">${shortDate(h.on)} <${Certainty} value=${h.certainty} label=${false} /></span><span>${h.text}</span></div>
      `)}
    `}
    ${talks.map((t) => html`
      <details key=${t.id} class="jibun-pasttalk">
        <summary>
          <span class="jibun-meta">${shortDate(t.talked_on)}${t.status === '途中' ? ' ・ 途中まで' : ''}${t.lens ? ` ・ ${t.lens}` : ''}</span>
          <span class="jibun-pasttalk__head">${t.headline || t.title || '(まとめなし)'}</span>
        </summary>
        ${t.evidence && html`<p class="jibun-hint">根拠: ${t.evidence}</p>`}
        ${t.counter && html`<p class="jibun-hint">反証・違和感: ${t.counter}</p>`}
        ${t.summary && html`<div class="jibun-talk__summary">${t.summary}</div>`}
        ${(t.quotes || []).map((x, i) => html`<blockquote key=${i} class="jibun-talk__quote">「${x}」</blockquote>`)}
        ${t.new_material && html`<p class="jibun-hint">新しく出た話: ${t.new_material}</p>`}
        ${t.next_question && html`
          <p class="jibun-hint">次の問い: ${t.next_question}
            ${!stock.has(t.next_question) && html` <button class="jibun-btn jibun-btn--ghost jibun-btn--small" onClick=${() => onAddQuestion(t.next_question, q.theme)}>問いに追加</button>`}
          </p>
        `}
      </details>
    `)}
  `;
}

export function QuestionSheet({ q, data, onClose, onSave, onStart, onPaste, onOpen, onAddQuestion }) {
  const [editing, setEditing] = useState(q.status === '違和感');
  const [text, setText] = useState(q.question);
  const [theme, setTheme] = useState(q.theme);
  const [ai, setAi] = useState(readAi);
  const [lens, setLens] = useState('');
  const [style, setStyle] = useState(readStyle);
  const [words, setWords] = useState(null);
  const draft = useRef(null);
  const talks = talksOf(q, data.talks);
  const rel = relatedFor(q, data);
  const now = profileFor(data, q.theme);
  const usedLens = new Set(talks.map((t) => t.lens).filter(Boolean));
  const stage = stageOf(q, data.talks);
  const nextMonth = addMonth(thisMonth(), 1);
  const stock = new Set(data.questions.map((x) => x.question));
  const closed = q.status === '決着' || q.status === '保留';
  const catching = q.status === '違和感';
  const edited = () => ({ ...(text.trim() && text.trim() !== q.question ? { question: text.trim() } : {}), ...(theme !== q.theme ? { theme } : {}) });
  // まだ保存していない書き換えの全部(問いの文・テーマ・仮説・関連ワード)
  const splitWords = () => words.split(/[、,，\s]+/).filter(Boolean).slice(0, 12);
  const pending = () => ({
    ...edited(),
    ...(draft.current || {}),
    ...(words !== null && splitWords().join('、') !== keywordsOf(q).join('、') ? { keywords: splitWords() } : {}),
  });
  const dirty = () => Object.keys(pending()).length > 0;
  const keep = () => onSave(q, pending(), '保存しました');
  const pickAi = (v) => { setAi(v); try { localStorage.setItem(AI_STORE, v); } catch (e) { /* 覚えなくても動く */ } };

  if (catching) {
    return html`
      <${Sheet} title="違和感を問いにする" onClose=${onClose} dirty=${dirty} foot=${html`
        <button class="jibun-btn jibun-btn--plain" onClick=${() => onSave(q, { status: 'しまう' }, '消しました')}>消す</button>
        <button class="jibun-btn" disabled=${!text.trim()} onClick=${() => onSave(q, { question: text.trim(), theme, status: 'ストック' }, '問いにしました')}>問いにする</button>
      `}>
        <p class="jibun-hint">モヤっとしたこと: ${q.question}</p>
        <textarea class="jibun-sheet__text" value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
        <p class="jibun-hint">「なぜ〜?」「どんなとき〜?」の形に直すと考えやすくなります。</p>
        <${ThemeChips} value=${theme} onChange=${setTheme} />
      <//>
    `;
  }

  // 話し始めるとこの小窓は閉じるので、書き換えは先に保存する(AIを開くのは待たせない)
  function begin() {
    const p = pending();
    if (Object.keys(p).length) onSave(q, p, '', true);
    onStart({ ...q, ...p }, { ai, lens, style });
  }

  return html`
    <${Sheet} label="問い" onClose=${onClose} dirty=${dirty} onKeep=${keep} foot=${html`
      <button class="jibun-btn jibun-btn--wide jibun-btn--start" onClick=${begin}>${style === 'deep' ? 'この問いで話す(20分)' : 'この問いで話す'}</button>
    `}>
      <div class="jibun-qhead">
        <span><${ThemeLabel} theme=${q.theme} /><span class="jibun-stage">${stageText(stage)}</span></span>
        <button type="button" class=${`jibun-star${q.pinned ? ' is-on' : ''}`} onClick=${() => onSave(q, { pinned: !q.pinned }, '', true)}>${q.pinned ? '★ 大事' : '☆ 大事'}</button>
      </div>
      ${editing ? html`
        <textarea class="jibun-sheet__text" value=${text} onInput=${(e) => setText(e.target.value)}></textarea>
        <${ThemeChips} value=${theme} onChange=${setTheme} />
        <div class="jibun-row jibun-row--end">
          <button class="jibun-btn jibun-btn--plain" onClick=${() => onSave(q, { status: 'しまう' }, 'しまいました')}>この問いをしまう</button>
          <button class="jibun-btn jibun-btn--ghost" onClick=${async () => { if (await onSave(q, edited(), '保存しました', true)) setEditing(false); }}>問いを保存</button>
        </div>
      ` : html`
        <button type="button" class="jibun-qtext" onClick=${() => setEditing(true)}>${q.question}</button>
      `}

      <${HypothesisBox} q=${q} onSave=${onSave} draft=${draft} />

      <div class="jibun-section jibun-section--first">話す相手</div>
      <div class="segmented" role="radiogroup" aria-label="話す相手">
        ${[['chatgpt', 'ChatGPT'], ['claude', 'Claude']].map(([k, label]) => html`
          <button key=${k} type="button" role="radio" aria-checked=${ai === k} class=${`segmented__item${ai === k ? ' is-active' : ''}`} onClick=${() => pickAi(k)}><i class="choice__dot"></i>${label}</button>
        `)}
      </div>
      <div class="jibun-section jibun-section--first">話し方</div>
      <div class="segmented segmented--sub" role="radiogroup" aria-label="話し方">
        ${STYLES.map((x) => html`
          <button key=${x.key} type="button" role="radio" aria-checked=${style === x.key} class=${`segmented__item${style === x.key ? ' is-active' : ''}`} onClick=${() => { setStyle(x.key); writeStyle(x.key); }}><i class="choice__dot"></i>${x.label}</button>
        `)}
      </div>
      <p class="jibun-hint">${style === 'deep' ? '仮説→出来事→反証を、10往復で一気に詰めます。' : '友だちと話す感じで。反応や見立てを返しながら、話の中で問いを突き詰めていきます。'}</p>
      <${Fold} id="q.lens">
        <summary>考える角度${lens ? `: ${lens}` : ''}</summary>
        <div class="jibun-row">
          ${LENSES.map((l) => html`
            <button key=${l} type="button" class=${`jibun-link jibun-link--chip${lens === l ? ' is-active' : ''}`} onClick=${() => setLens(lens === l ? '' : l)}>${l}${usedLens.has(l) ? ' ✓' : ''}</button>
          `)}
        </div>
        <p class="jibun-hint">✓ はもう話した角度です。</p>
      <//>

      <${Fold} id="q.info">
        <summary>一緒に渡す自分の情報(${rel.insights.length + rel.episodes.length}件)${isStale(now) ? ' ・現在地が古いかも' : ''}</summary>
        ${now.body.trim() ? html`
          <div class="jibun-log"><span class=${`jibun-meta${isStale(now) ? ' jibun-now__stale' : ''}`}>${GENZAICHI_LABEL[q.theme]} ・ ${ageLabel(now.updated_at)}</span><span class="jibun-now__body">${now.body.trim()}</span></div>
        ` : html`<div class="jibun-log"><span class="jibun-meta">${GENZAICHI_LABEL[q.theme] || '現在地'}</span><span>まだ書いていません(「じぶん像」で書けます)</span></div>`}
        ${rel.insights.map((i) => html`<div key=${i.id} class="jibun-log"><span class="jibun-meta">${i.theme} ・ ${i.kind}</span><span>${i.statement}</span></div>`)}
        ${rel.episodes.map((e, n) => html`<div key=${'e' + n} class="jibun-log"><span class="jibun-meta">出来事 ・ ${shortDate(e.on)}</span><span>${e.text}</span></div>`)}
        <div class="jibun-meta jibun-meta--gap">関連ワード(読点で区切る。合う情報が変わります)</div>
        <div class="jibun-row jibun-row--nowrap">
          <input class="modal-card__input" value=${words ?? keywordsOf(q).join('、')} onInput=${(e) => setWords(e.target.value)} />
          <button class="jibun-btn jibun-btn--ghost jibun-btn--small" disabled=${words === null} onClick=${async () => {
            await onSave(q, { keywords: splitWords() }, '関連ワードを保存しました', true);
            setWords(null);
          }}>保存</button>
        </div>
      <//>

      ${rel.questions.length > 0 && html`
        <${Fold} id="q.links">
          <summary>つながる問い(${rel.questions.length})</summary>
          ${rel.questions.map((o) => html`
            <button key=${o.id} type="button" class="jibun-log jibun-log--btn jibun-log--go" onClick=${() => onOpen(o)}>
              <span class="jibun-log__main"><span>${o.question}</span>${o.hypothesis && html`<span class="jibun-q__answer">→ ${o.hypothesis}</span>`}</span>${GO}
            </button>
          `)}
        <//>
      `}

      ${(talks.length > 0 || (q.hypo_log || []).length > 1) && html`
        <${Fold} id="q.log">
          <summary>これまでの記録(${talks.length}回)</summary>
          <${History} q=${q} talks=${talks} stock=${stock} onAddQuestion=${onAddQuestion} />
        <//>
      `}

      <div class="jibun-acts">
        <button class="jibun-btn jibun-btn--ghost" onClick=${() => onPaste(q)}>話した記録を貼る</button>
        ${!closed && html`
          ${q.status !== '今日' && html`<button class="jibun-btn jibun-btn--ghost" onClick=${() => onSave(q, { ...edited(), status: '今日' }, '今日の問いにしました')}>今日の問いにする</button>`}
          <button class="jibun-btn jibun-btn--ghost" onClick=${() => onSave(q, { month_of: q.month_of === nextMonth ? '' : nextMonth }, q.month_of === nextMonth ? `${monthLabel(nextMonth)}の問いから外しました` : `${monthLabel(nextMonth)}の問いにしました`, true)}>
            ${q.month_of === nextMonth ? `${monthLabel(nextMonth)}の問いから外す` : `${monthLabel(nextMonth)}の問いにする`}
          </button>
          <button class="jibun-btn jibun-btn--ghost" onClick=${() => onSave(q, { ...edited(), status: '決着' }, '解決にしました')}>解決にする</button>
          <button class="jibun-btn jibun-btn--ghost" onClick=${() => onSave(q, { ...edited(), status: '保留' }, '保留にしました')}>保留にする</button>
        `}
        ${closed && html`<button class="jibun-btn jibun-btn--ghost" onClick=${() => onSave(q, { ...edited(), status: q.times_talked ? '話した' : 'ストック' }, '問いに戻しました')}>問いに戻す</button>`}
      </div>
    <//>
  `;
}
