// 「探す」: 言葉・タグ・期間・どこからで絞り、タグ別か月別にのぞく。絞り込みは次に開いても残す
import React, { useDeferredValue, useMemo, useRef, useState } from 'react';
import { useUi } from '../lib/uiState.js';
import { openFromMenu } from '../lib/nav.js';
import { todayDateKey } from '../lib/format.js';
import { tagColorVars } from '../lib/tagColors.js';
import { sourceOf, sourceText, SOURCE_KINDS } from '../lib/sources.js';
import { addDays, byNew, byOld, groupBy, monthText } from '../lib/stats.js';
import { MemoCard, MemoList, normalize } from './MemoCard.js';
import { GhostFind, readGroups, useShape } from './Ghost.js';
import { Accordion } from './Accordion.js';
import { Dropdown } from './Dropdown.js';
import { RadioChips } from './Choice.js';
import { Blank, Gate, html, ICON, useMemoData } from './ui.js';

const PEEK = 3;
const NONE = '__none__';
const PERIODS = [
  { key: '', label: 'すべて' },
  { key: '7', label: '1週間' },
  { key: '30', label: '1か月' },
  { key: '90', label: '3か月' },
  { key: '180', label: '半年' },
  { key: 'year', label: '今年' },
];
const SORTS = [
  { key: 'new', label: '新しい順' },
  { key: 'old', label: '古い順' },
  { key: 'long', label: '長い順' },
];
// 別のタブへ行って戻っても、さっきの検索語のまま開く
let savedQuery = '';

function sorter(sort) {
  if (sort === 'old') return byOld;
  if (sort === 'long') return (a, b) => b.body.length - a.body.length || byNew(a, b);
  return byNew;
}

function Body({ query, setQuery }) {
  const { notes, tags, openTag, openMonth, write } = useMemoData();
  const [tagPick, setTag] = useUi('find.tag', '');
  const [period, setPeriod] = useUi('find.period', '');
  const [kind, setKind] = useUi('find.kind', '');
  const [sort, setSort] = useUi('find.sort', 'new');
  const [group, setGroup] = useUi('find.group', 'tag');
  // 絞っていたタグが消えていたら、絞っていないことにする
  const tag = tagPick === NONE || tags.some((t) => t.id === tagPick) ? tagPick : '';
  const word = query.trim();
  const box = useRef(null);

  const list = useMemo(() => {
    const today = todayDateKey();
    const from = period === 'year' ? `${today.slice(0, 4)}-01-01` : period ? addDays(today, 1 - Number(period)) : '';
    const q = normalize(word).replace(/^[#＃]/, '');
    // タグの名前に当たったら、そのタグのメモも出す(「#」を付けて打ってもよい)
    const tagHits = new Set(q ? tags.filter((t) => normalize(t.name).includes(q)).map((t) => t.id) : []);
    return notes.filter((n) => {
      const ids = n.tagIds || [];
      if (tag && (tag === NONE ? ids.length : !ids.includes(tag))) return false;
      if (from && n.dateKey < from) return false;
      const src = sourceOf(n);
      if (kind && !(src && src.kind === kind)) return false;
      return !q || normalize(n.body).includes(q) || ids.some((t) => tagHits.has(t)) || normalize(sourceText(src)).includes(q);
    }).sort(sorter(sort));
  }, [notes, tags, word, tag, period, kind, sort]);

  const tagOptions = useMemo(() => [
    { key: '', label: 'すべて' },
    ...tags.map((t) => ({ key: t.id, label: t.name, style: tagColorVars(t.colorKey), count: notes.filter((n) => (n.tagIds || []).includes(t.id)).length })),
    { key: NONE, label: 'タグなし', count: notes.filter((n) => !(n.tagIds || []).length).length },
  ], [notes, tags]);
  const kindOptions = useMemo(() => {
    const c = {};
    for (const n of notes) { const s = sourceOf(n); if (s) c[s.kind] = (c[s.kind] || 0) + 1; }
    return [{ key: '', label: 'すべて' }, ...SOURCE_KINDS.filter((k) => c[k.key] || k.key === kind).map((k) => ({ key: k.key, label: k.label, count: c[k.key] || 0 }))];
  }, [notes, kind]);

  const filters = [
    word && { label: `「${word}」`, off: () => setQuery('') },
    tag && { label: (tagOptions.find((o) => o.key === tag) || {}).label, off: () => setTag('') },
    period && { label: (PERIODS.find((o) => o.key === period) || {}).label, off: () => setPeriod('') },
    kind && { label: (kindOptions.find((o) => o.key === kind) || {}).label, off: () => setKind('') },
  ].filter(Boolean);
  const clear = () => { setQuery(''); setTag(''); setPeriod(''); setKind(''); };
  const from = { ids: list.map((n) => n.id) };

  let groups = [];
  if (group === 'month') {
    groups = [...groupBy(list, (n) => n.dateKey.slice(0, 7))].sort((a, b) => (sort === 'old' ? 1 : -1) * (a[0] < b[0] ? -1 : 1))
      .map(([ym, l]) => ({ key: `month.${ym}`, name: monthText(ym, true), l, open: (e) => openMonth(ym, e.currentTarget) }));
  } else {
    groups = tags.filter((t) => !tag || t.id === tag).map((t) => ({
      key: `tag.${t.id}`, name: t.name, style: tagColorVars(t.colorKey), l: list.filter((n) => (n.tagIds || []).includes(t.id)), open: (e) => openTag(t.id, e.currentTarget),
    }));
    if (!tag || tag === NONE) {
      const l = list.filter((n) => !(n.tagIds || []).length);
      if (l.length) groups.push({ key: 'tag.none', name: 'タグなし', l, open: (e) => openTag('', e.currentTarget) });
    }
    if (filters.length) groups = groups.filter((g) => g.l.length);
  }

  useShape('find', box, readGroups, [groups.length, group, word, notes]);

  if (!notes.length) return html`<${Blank} text="まだメモがありません" action="書く" onAction=${() => write()} />`;
  return html`
    <div class="find__bar">
      <div class="find__row">
        <${Dropdown} label="タグ" options=${tagOptions} value=${tag} onChange=${setTag} />
        <${Dropdown} label="期間" options=${PERIODS} value=${period} onChange=${setPeriod} />
        ${kindOptions.length > 1 && html`<${Dropdown} label="どこから" options=${kindOptions} value=${kind} onChange=${setKind} />`}
      </div>
      <div class="find__sum">
        <span role="status">${filters.length ? html`${notes.length}件中 <b>${list.length}件</b>` : html`<b>${notes.length}件</b>`}</span>
        ${filters.length > 0 && html`<button type="button" class="find__clear" onClick=${clear}>すべて外す</button>`}
        <${Dropdown} plain=${true} label="並び順" options=${SORTS} value=${sort} onChange=${setSort} />
      </div>
    </div>
    <div class="page__body">
      ${list.length === 0 ? html`
        <div class="u-blank">
          <p>この条件に合うメモはありません</p>
          <p class="u-blank__sub">外すと出てくるかもしれません。</p>
          <div class="u-row">${filters.map((f) => html`<button key=${f.label} type="button" class="u-btn u-btn--quiet" onClick=${f.off}>${f.label}を外す</button>`)}</div>
        </div>
      ` : word ? html`<${MemoList}>${list.map((n) => html`<${MemoCard} key=${n.id} note=${n} query=${word} from=${from} showDate=${true} />`)}<//>` : html`
        <${RadioChips} label="まとめ方" options=${[{ key: 'tag', label: 'タグ別' }, { key: 'month', label: '月別' }]} value=${group} onChange=${setGroup} />
        ${groups.length > 0 && html`<div class="surface" ref=${box}>${groups.map((g) => html`
          <${Accordion}
            key=${g.key}
            id=${`find.${g.key}`}
            title=${html`${group === 'tag' && html`<i class=${`tag-dot tag-dot--lg${g.style ? '' : ' tag-dot--muted'}`} style=${g.style || null}></i>`}${g.name}`}
            aside=${`${g.l.length}件`}
            sticky=${true}
          >
            ${() => html`
              ${g.l.length === 0 && html`<p class="u-note">このタグのメモはまだありません。</p>`}
              ${g.l.length > 0 && html`<${MemoList}>${g.l.slice(0, PEEK).map((n) => html`<${MemoCard} key=${n.id} note=${n} from=${{ ids: g.l.map((x) => x.id) }} showDate=${true} />`)}<//>`}
              <button type="button" class="acc__all" onClick=${g.open}>${filters.length ? '絞らずに一覧を開く' : g.l.length > PEEK ? `${g.l.length}件すべて見る` : '一覧を開く'}${ICON.right}</button>
            `}
          <//>
        `)}</div>`}
        ${group === 'tag' && html`<button type="button" class="u-btn u-btn--quiet u-btn--wide" onClick=${() => openFromMenu({ type: 'tags' })}>タグを作る・直す</button>`}
      `}
    </div>
  `;
}

export function SearchView() {
  const [query, setQueryState] = useState(savedQuery);
  const input = useRef(null);
  const late = useDeferredValue(query);
  function setQuery(v) { savedQuery = v; setQueryState(v); }
  return html`
    <div class="page page--find">
      <header class="page__head page__head--search">
        <div class="search-box">
          <svg class="search-box__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.2" y2="16.2" /></svg>
          <input
            ref=${input}
            class="search-input"
            type="search"
            enterkeyhint="search"
            autocomplete="off"
            value=${query}
            placeholder="言葉・タグ・人や本の名前"
            aria-label="検索"
            onInput=${(e) => setQuery(e.target.value)}
            onKeyDown=${(e) => { if (e.key === 'Enter') e.target.blur(); }}
          />
          ${query && html`<button type="button" class="search-box__clear" onClick=${() => { setQuery(''); input.current && input.current.focus(); }} aria-label="検索語を消す">${ICON.close}</button>`}
        </div>
      </header>
      <${Gate} ghost=${html`<${GhostFind} />`}><${Body} query=${late} setQuery=${setQuery} /><//>
    </div>
  `;
}
