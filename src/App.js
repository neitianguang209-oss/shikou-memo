import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav.js';
import { HomeView } from './components/HomeView.js';
import { SearchView } from './components/SearchView.js';
import { SettingsView } from './components/SettingsView.js';
import { JibunView } from './components/JibunView.js';
import { InputSheet } from './components/InputSheet.js';
import { NoteView } from './components/NoteView.js';
import { TagView, MonthView } from './components/ListView.js';
import { Overview } from './components/Overview.js';
import { WeekReview } from './components/WeekReview.js';
import { TagManageView } from './components/TagManageView.js';
import { MenuDrawer, syncNeedsCare } from './components/MenuDrawer.js';
import { ActionSheet } from './components/ActionSheet.js';
import { ConfirmDialog } from './components/ConfirmDialog.js';
import { html, MemoContext } from './components/ui.js';
import { useNav, screenKey, takeMotion, getScroll, setScroll, push, back, goTab, goRoot } from './lib/nav.js';
import { enterScreen, rectOf } from './lib/motion.js';
import { shortWords } from './lib/stats.js';
import * as db from './lib/db.js';
import { getSyncState, onRemoteData, onSyncState, syncNow } from './lib/sync.js';
import { takeLinkedDraft, readInbox, addToInbox, removeFromInbox, sourceLabel, draftBody } from './lib/inbox.js';
import { readUnsent, writeUnsent, clearUnsent } from './lib/unsent.js';
import { takeKeyFromHash, writeKey, readKey } from './lib/jibun.js';
import { readNoteStyle, writeNoteStyle, readQuickOpen, writeQuickOpen } from './lib/prefs.js';
import { todayDateKey } from './lib/format.js';

// これより長く離れてから戻ってきたら「新しく書きに来た」とみなして入力画面を出す
const AWAY_MS = 10 * 60 * 1000;

// 日記の同期は合言葉で守る。この端末でまだ入っていない・ちがうときに出す
function SyncKeyCard({ wrong }) {
  // 合言葉は全アプリ共通の入力画面(aikotoba.js)で入れる
  const open = async () => {
    const k = await window.Aikotoba?.ask({ app: '思考メモ', wrong });
    if (k) writeKey(k);
  };
  return html`
    <div class="sync-key">
      <p>${wrong ? 'この端末の合言葉が古くなっています。新しい合言葉を入れてください。' : 'クラウドの保存は合言葉で守っています。どのアプリとも同じ合言葉を、この端末で1回だけ入れてください。それまで書いたメモは、この端末に残ります。'}</p>
      <div class="sync-key__row">
        <button type="button" onClick=${open}>合言葉を入れる</button>
      </div>
    </div>
  `;
}

// '#new' か '#new=本文' で開かれたら、その本文で入力画面を出す(ショートカット・ホーム画面の長押しから)
function takeNewFromHash() {
  const hash = window.location.hash || '';
  const m = /^#new(?:=(.*))?$/s.exec(hash);
  if (!m) return null;
  try {
    history.replaceState(history.state, '', window.location.pathname + window.location.search);
  } catch (e) {
    window.location.hash = '';
  }
  let text = '';
  try { text = m[1] ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : ''; } catch (e) { text = m[1] || ''; }
  return { text };
}

function anyOverlayOpen() {
  return !!document.querySelector('.overlay');
}

export function App() {
  const nav = useNav();
  const view = nav.tab;
  const stack = nav.stacks[view];
  const entry = stack[stack.length - 1] || null;
  const key = screenKey(nav);
  // タグ一覧・検索・書いた直後にホームへジャンプする際に使う: { dateKey, noteId }
  const [homeJump, setHomeJump] = useState(null);
  // クラウドから取り込んだり、ここで書いたりして中身が変わるたびに増える。各画面はこれを見て読み直す
  const [dataVersion, setDataVersion] = useState(0);
  const [sync, setSync] = useState(getSyncState());
  // お知らせ。文字だけか、{ text, action: { label, run } }(「元に戻す」など)
  const [toast, setToast] = useState(null);
  // メモの見せ方(吹き出し/タイムライン/日記帳)。この端末だけの好み
  const [noteStyle, setNoteStyle] = useState(readNoteStyle);
  const [quickOpen, setQuickOpen] = useState(readQuickOpen);
  // 合言葉入りのリンクで開かれるたびに増える(「じぶん」が読み直す)
  const [jibunKeyVersion, setJibunKeyVersion] = useState(0);
  // ホームのメモから「問いにする」で渡す文章
  const [questionDraft, setQuestionDraft] = useState(null);
  // 入力画面(どのタブからでも開ける)
  const [composer, setComposer] = useState(null);
  const [tags, setTags] = useState([]);
  // 全部のメモ。どの画面もこれを見るので、行き来しても読み込み待ちが出ない
  const [notes, setNotes] = useState([]);
  const [loaded, setLoaded] = useState('');   // '' | 'ok' | 'failed'
  const [menuOpen, setMenuOpen] = useState(false);
  const [actionNote, setActionNote] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const screenRef = useRef(null);
  // 読書メモから届いて、まだメモにしていない下書き
  const [drafts, setDrafts] = useState(readInbox);
  // ホームで見ている日(今日以外なら、入力画面に「その日に書く」を出す)
  const viewedDateRef = useRef(todayDateKey());

  const bodyRef = useRef(null);
  const composerRef = useRef(null);
  composerRef.current = composer;
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const quickOpenRef = useRef(quickOpen);
  quickOpenRef.current = quickOpen;
  const tagsRef = useRef(tags);
  tagsRef.current = tags;
  const viewRef = useRef(view);
  viewRef.current = stack.length ? '' : view;
  const keyRef = useRef(key);

  useEffect(() => onSyncState(setSync), []);

  const loadId = useRef(0);
  async function reloadTags() {
    setTags(await db.getAllTags());
  }
  async function reload() {
    const id = ++loadId.current;
    try {
      const [t, n] = await Promise.all([db.getAllTags(), db.getAllNotes()]);
      if (id !== loadId.current) return;
      setTags(t);
      setNotes(n);
      setLoaded('ok');
    } catch (e) {
      // 前に読めたものがあれば、それを見せたままにする
      if (id === loadId.current) setLoaded((v) => v || 'failed');
    }
  }
  useEffect(() => { reload(); }, [dataVersion]);

  // 画面が替わったら、その画面で見ていた位置に戻し、動きを付ける
  useLayoutEffect(() => {
    keyRef.current = key;
    if (bodyRef.current) bodyRef.current.scrollTop = getScroll(key);
    enterScreen(screenRef.current, takeMotion());
  }, [key]);
  // 開き直したときは、メモが読めてから元の位置へ
  useLayoutEffect(() => {
    if (loaded && bodyRef.current && getScroll(key)) bodyRef.current.scrollTop = getScroll(key);
  }, [loaded]);

  function showToast(t) {
    setToast(typeof t === 'string' ? { text: t } : t);
  }

  // ---- 入力画面 ----

  function openComposer(opts = {}) {
    if (composerRef.current) return;
    const unsent = opts.text ? null : readUnsent();
    const viewed = viewedDateRef.current;
    const today = todayDateKey();
    setComposer({
      mode: 'create',
      token: Date.now(),
      dateKey: opts.dateKey || today,
      // ホームで過去の日を見ていたら、その日に書く近道も出す
      altDateKey: !opts.dateKey && viewRef.current === 'home' && viewed !== today ? viewed : null,
      initialBody: opts.text || (unsent ? unsent.body : ''),
      initialTagIds: unsent ? unsent.tagIds.filter((id) => tagsRef.current.some((t) => t.id === id)) : (opts.tagIds || []),
      placeholder: opts.placeholder,
      notice: unsent ? '書きかけを戻しました' : '',
    });
  }

  function openEdit(note) {
    setComposer({ mode: 'edit', token: Date.now(), note, dateKey: note.dateKey });
  }

  // 読書メモから届いた文章を、いつもの入力画面で今日のメモとして開く。
  // via: 'link'(いま「日記へ」で開かれた) | 'inbox'(上のお知らせから開いた)
  function openDraft(draft, via) {
    const s = draft.source || {};
    // リンクで届いた文章は、入れる前にアプリが閉じても残るよう、先に受け取り箱へ置く
    if (via === 'link') {
      addToInbox(draft);
      setDrafts(readInbox());
    }
    setComposer({
      mode: 'create',
      token: Date.now(),
      dateKey: todayDateKey(),
      draft,
      draftId: draft.id,
      initialBody: draftBody(draft),
      initialTagIds: [],
      sourceLabel: sourceLabel(draft),
      submitLabel: '日記に入れる',
      noteExtra: {
        source: {
          app: 'reading-log',
          bookId: s.bookId || null,
          title: s.title || '',
          author: s.author || '',
          page: s.page || '',
          field: s.field || '',
        },
      },
    });
  }

  // 書いている途中と、送らずに閉じたとき。ふつうの新規メモは「書きかけ」として覚え、次に開いたら戻す。
  // 読書メモから届いた文章は、直した中身ごと受け取り箱に置いておく(書きかけとは混ぜない)
  function handleUnsent(body, tagIds) {
    const c = composerRef.current;
    if (!c || c.mode !== 'create') return;
    if (c.draft) {
      addToInbox({ ...c.draft, editedBody: body.trim() ? body : undefined });
      setDrafts(readInbox());
      return;
    }
    writeUnsent(body, tagIds);
  }

  // 読書メモから開かれたときは、この画面をすぐ閉じられても残るよう、その場でクラウドへ送る
  async function sendDraftNow(noteId) {
    showToast('日記に入れました。クラウドへ送っています…');
    async function stillWaiting() {
      try {
        const box = await db.getOutbox();
        return box.some((c) => c.id === noteId);
      } catch (e) {
        return getSyncState().pending > 0;
      }
    }
    await syncNow();
    let waiting = await stillWaiting();
    if (waiting && getSyncState().phase === 'ok') {
      await syncNow();
      waiting = await stillWaiting();
    }
    showToast(waiting ? '日記に入れました。電波が戻ったら自動で送ります' : '✓ 日記に入れました');
  }

  function discardDraft(draftId) {
    removeFromInbox(draftId);
    setDrafts(readInbox());
    setComposer(null);
  }

  function handleSaved(savedNote) {
    const c = composerRef.current;
    if (c && c.draftId) {
      removeFromInbox(c.draftId);
      setDrafts(readInbox());
      if (savedNote) sendDraftNow(savedNote.id);
    } else if (c && c.mode === 'create') {
      clearUnsent();
    }
    setDataVersion((v) => v + 1);
    if (!savedNote) return;
    // 直したときは、いま見ている画面のまま。新しく書いたときはホームのその日に戻って見せる
    if (c && c.mode === 'edit' && viewRef.current !== 'home') {
      showToast('保存しました');
      return;
    }
    jumpToHome(savedNote.dateKey, savedNote.id);
  }

  // ---- 開き方(リンク・ショートカット・起動・戻ってきたとき) ----

  // 開いたときと、すでに開いているタブへもう一度送られてきたとき
  useEffect(() => {
    function receive(isStart) {
      const hash = window.location.hash || '';
      // 旧じぶんノートのリンク(#jibun、合言葉つきなら #jibun&k=...)は「じぶん」を開く
      if (/^#(jibun|k=)/.test(hash)) {
        if (takeKeyFromHash()) setJibunKeyVersion((v) => v + 1);
        try {
          history.replaceState(history.state, '', window.location.pathname + window.location.search);
        } catch (e) {
          window.location.hash = '';
        }
        goRoot('jibun');
        return;
      }
      const quick = takeNewFromHash();
      if (quick) {
        goRoot('home');
        if (composerRef.current) {
          if (quick.text) showToast('書いている途中なので、届いた文は開けませんでした');
          return;
        }
        openComposer({ text: quick.text });
        return;
      }
      const draft = takeLinkedDraft();
      if (draft) {
        goRoot('home');
        if (composerRef.current) {
          // 書きかけを潰さないよう、受け取り箱に置いておく
          addToInbox(draft);
          setDrafts(readInbox());
          showToast('読書メモから届きました。書き終えたらホームのお知らせから開けます');
          return;
        }
        openDraft(draft, 'link');
        return;
      }
      if (isStart) maybeQuickOpen();
    }
    receive(true);
    const onHash = () => receive(false);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // 開いたらすぐ書ける(設定でオフにできる)。合言葉がまだの端末では、先に合言葉を入れてもらう
  function maybeQuickOpen() {
    if (!quickOpenRef.current) return;
    if (composerRef.current || anyOverlayOpen()) return;
    if (!readKey() || syncRef.current.phase === 'nokey') return;
    openComposer();
  }

  // しばらく離れてから戻ってきたら、新しく書きに来たとみなす。あわせて受け取り箱も見直す
  useEffect(() => {
    let hiddenAt = 0;
    function onVis() {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      setDrafts(readInbox());
      if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS) {
        // 新しい版への切り替え(読み込み直し)と重ならないよう少し待つ
        setTimeout(maybeQuickOpen, 300);
      }
      hiddenAt = 0;
    }
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // パソコン: N で書く、/ で探す
  useEffect(() => {
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (anyOverlayOpen()) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        openComposer();
      } else if (e.key === '/') {
        e.preventDefault();
        goRoot('explore');
        setTimeout(() => {
          const input = document.querySelector('.search-input');
          if (input) input.focus();
        }, 50);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  useEffect(() => onRemoteData((result) => {
    setDataVersion((v) => v + 1);
    if (result.wasEmpty && result.notesAdded > 0) {
      showToast(`クラウドから${result.notesAdded}件のメモを戻しました`);
    }
  }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 6000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  function jumpToHome(dateKey, noteId) {
    setHomeJump({ dateKey, noteId, token: Date.now() });
    goRoot('home');
  }

  const onChanged = () => setDataVersion((v) => v + 1);

  async function copyNote(note) {
    try {
      await navigator.clipboard.writeText(note.body);
      showToast('コピーしました');
    } catch (e) {
      showToast('コピーできませんでした');
    }
  }

  // 確かめてから消し、消したあとも数秒は「元に戻す」を出す
  async function deleteNow(note) {
    setDeleting(null);
    try {
      await db.deleteNote(note.id);
    } catch (e) {
      showToast('削除できませんでした。もう一度お試しください');
      return;
    }
    if (entry && entry.type === 'note' && entry.noteId === note.id) back();
    onChanged();
    showToast({
      text: 'メモを削除しました',
      action: {
        label: '元に戻す',
        run: async () => {
          // 消した印より新しい時刻にして戻す(クラウドでも戻る)
          await db.addNote({ ...note, updatedAt: new Date(Date.now() + 5).toISOString() });
          onChanged();
        },
      },
    });
  }

  const shared = useMemo(() => ({
    notes,
    tags,
    ready: loaded === 'ok',
    failed: loaded === 'failed',
    retry: () => { setLoaded(''); onChanged(); },
    openNote: (n, { from, via, el } = {}) => push({ type: 'note', noteId: n.id, from, via }, { type: 'in', rect: rectOf(el) }),
    openTag: (tagId) => push({ type: 'tag', tagId }, { type: 'in' }),
    openMonth: (month) => push({ type: 'month', month }, { type: 'in' }),
    openWeek: (start) => push({ type: 'week', start }, { type: 'in' }),
    openOverview: (month, rect) => push({ type: 'overview' }, { type: 'crane', key: month, rect }),
    openDay: (dateKey) => jumpToHome(dateKey),
    noteActions: setActionNote,
    write: (opts) => openComposer(opts),
    edit: openEdit,
    makeQuestion,
    toast: showToast,
    onChanged,
  }), [notes, tags, loaded]);

  function makeQuestion(text) {
    setQuestionDraft({ text, token: Date.now() });
    goRoot('jibun');
  }

  // いまのタブをもう一度押したら、そのタブのいちばん手前へ。もう手前にいれば上へ
  function pickTab(tab) {
    if (tab === 'menu') { setMenuOpen(true); return; }
    if (tab !== view) { goTab(tab); return; }
    if (stack.length) goRoot(tab, { type: 'out' });
    else if (bodyRef.current) bodyRef.current.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const Screen = entry && { note: NoteView, tag: TagView, month: MonthView, overview: Overview, week: WeekReview, tags: TagManageView }[entry.type];

  return html`
    <${MemoContext.Provider} value=${shared}>
    <div class="app">
      <div class="app-body" ref=${bodyRef} onScroll=${(e) => { if (e.target === e.currentTarget) setScroll(keyRef.current, e.currentTarget.scrollTop); }}>
        ${sync.phase === 'nokey' && view !== 'jibun' && !entry && html`<${SyncKeyCard} wrong=${sync.error === 'bad key'} />`}
        <div class="screen" key=${key} ref=${screenRef}>
        ${Screen && html`<${Screen} entry=${entry} />`}
        ${!entry && view === 'home' && html`<${HomeView}
          jump=${homeJump}
          onJumpConsumed=${() => setHomeJump(null)}
          sync=${sync}
          noteStyle=${noteStyle}
          drafts=${drafts}
          onOpenDraft=${(d) => openDraft(d, 'inbox')}
          onViewDate=${(k) => { viewedDateRef.current = k; }}
        />`}
        ${view === 'jibun' && html`<${JibunView}
          onToast=${showToast}
          keyVersion=${jibunKeyVersion}
          questionDraft=${questionDraft}
          onQuestionDraftConsumed=${() => setQuestionDraft(null)}
        />`}
        ${!entry && view === 'explore' && html`<${SearchView} />`}
        ${entry && entry.type === 'settings' && html`<${SettingsView}
          dataVersion=${dataVersion}
          sync=${sync}
          noteStyle=${noteStyle}
          onChangeNoteStyle=${(s) => { setNoteStyle(s); writeNoteStyle(s); }}
          quickOpen=${quickOpen}
          onChangeQuickOpen=${(on) => { setQuickOpen(on); writeQuickOpen(on); }}
          onToast=${showToast}
        />`}
        </div>
      </div>
      <${BottomNav} active=${view} onChange=${pickTab} onWrite=${() => openComposer()} menuOpen=${menuOpen} badge=${syncNeedsCare(sync)} />
      ${menuOpen && html`<${MenuDrawer} sync=${sync} onClose=${() => setMenuOpen(false)} />`}
      ${actionNote && html`
        <${ActionSheet}
          onClose=${() => setActionNote(null)}
          actions=${[
            { label: '編集(本文・タグ・日付)', onSelect: () => openEdit(actionNote) },
            { label: 'コピー', onSelect: () => copyNote(actionNote) },
            { label: 'この日のメモを見る', onSelect: () => jumpToHome(actionNote.dateKey, actionNote.id) },
            // 「じぶん」の問いストックへ。メモの文をそのまま問いの下書きにする
            { label: '問いにする', onSelect: () => makeQuestion(actionNote.body) },
            { label: '削除', danger: true, onSelect: () => setDeleting(actionNote) },
          ]}
        />
      `}
      ${deleting && html`
        <${ConfirmDialog}
          message="このメモを削除しますか?"
          detail=${`「${shortWords(deleting.body, 40)}」`}
          confirmLabel="削除"
          danger=${true}
          onCancel=${() => setDeleting(null)}
          onConfirm=${() => deleteNow(deleting)}
        />
      `}
      ${composer && html`
        <${InputSheet}
          key=${composer.token}
          mode=${composer.mode}
          dateKey=${composer.dateKey}
          altDateKey=${composer.altDateKey}
          note=${composer.note}
          initialBody=${composer.initialBody}
          initialTagIds=${composer.initialTagIds}
          sourceLabel=${composer.sourceLabel}
          notice=${composer.notice}
          placeholder=${composer.placeholder}
          submitLabel=${composer.submitLabel}
          noteExtra=${composer.noteExtra}
          onDiscard=${composer.draftId ? () => discardDraft(composer.draftId) : null}
          onUnsent=${handleUnsent}
          allTags=${tags}
          tagsLoading=${tags.length === 0 && (sync.phase === 'syncing' || (sync.phase === 'idle' && !sync.everSynced))}
          onClose=${() => setComposer(null)}
          onSaved=${handleSaved}
          onTagsChanged=${reloadTags}
        />
      `}
      ${toast && html`
        <div class=${`toast${toast.action ? ' toast--action' : ''}`} role="status" onClick=${() => setToast(null)}>
          <span>${toast.text}</span>
          ${toast.action && html`
            <button class="toast__action" onClick=${(e) => { e.stopPropagation(); setToast(null); toast.action.run(); }}>${toast.action.label}</button>
          `}
        </div>
      `}
    </div>
    <//>
  `;
}
