import htm from 'htm';
import React, { useEffect, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav.js';
import { HomeView } from './components/HomeView.js';
import { SearchView } from './components/SearchView.js';
import { SettingsView } from './components/SettingsView.js';
import { JibunView } from './components/JibunView.js';
import { InputSheet } from './components/InputSheet.js';
import * as db from './lib/db.js';
import { getSyncState, onRemoteData, onSyncState, syncNow } from './lib/sync.js';
import { takeLinkedDraft, readInbox, addToInbox, removeFromInbox, sourceLabel, draftBody } from './lib/inbox.js';
import { readUnsent, writeUnsent, clearUnsent } from './lib/unsent.js';
import { takeKeyFromHash, writeKey, readKey } from './lib/jibun.js';
import { readNoteStyle, writeNoteStyle, readQuickOpen, writeQuickOpen } from './lib/prefs.js';
import { todayDateKey } from './lib/format.js';

const html = htm.bind(React.createElement);
// これより長く離れてから戻ってきたら「新しく書きに来た」とみなして入力画面を出す
const AWAY_MS = 10 * 60 * 1000;

// 日記の同期は合言葉で守る。この端末でまだ入っていない・ちがうときに出す
function SyncKeyCard({ wrong }) {
  const [value, setValue] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (value.trim()) { writeKey(value.trim()); setValue(''); }
  };
  return html`
    <form class="sync-key" onSubmit=${submit}>
      <p>${wrong ? '合言葉がちがうようです。もう一度入れてください。' : 'クラウドの保存は合言葉で守るようになりました。家計簿・就活アプリと同じ合言葉を、この端末で1回だけ入れてください。それまで書いたメモは、この端末に残ります。'}</p>
      <div class="sync-key__row">
        <input type="password" placeholder="合言葉（リンクを貼ってもOK）" autocomplete="current-password" autocapitalize="off" value=${value} onInput=${(e) => setValue(e.target.value)} />
        <button type="submit" disabled=${!value.trim()}>つなぐ</button>
      </div>
    </form>
  `;
}

// '#new' か '#new=本文' で開かれたら、その本文で入力画面を出す(ショートカット・ホーム画面の長押しから)
function takeNewFromHash() {
  const hash = window.location.hash || '';
  const m = /^#new(?:=(.*))?$/s.exec(hash);
  if (!m) return null;
  try {
    history.replaceState(null, '', window.location.pathname + window.location.search);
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
  const [view, setView] = useState('home');
  // タグ一覧・検索・書いた直後にホームへジャンプする際に使う: { dateKey, noteId }
  const [homeJump, setHomeJump] = useState(null);
  // 設定画面の「タグを管理」からタグ編集モードで開く際に使う
  const [tagsOpenToken, setTagsOpenToken] = useState(null);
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
  viewRef.current = view;

  useEffect(() => onSyncState(setSync), []);

  async function reloadTags() {
    setTags(await db.getAllTags());
  }
  useEffect(() => { reloadTags(); }, [dataVersion]);

  // 画面を切り替えたら、前の画面のスクロール位置を持ち越さず上から見せる
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [view]);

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
      dateKey: today,
      // ホームで過去の日を見ていたら、その日に書く近道も出す
      altDateKey: viewRef.current === 'home' && viewed !== today ? viewed : null,
      initialBody: opts.text || (unsent ? unsent.body : ''),
      initialTagIds: unsent ? unsent.tagIds.filter((id) => tagsRef.current.some((t) => t.id === id)) : [],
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
    // 送ったらホームのその日に戻って、いま書いたメモを見せる
    if (savedNote) jumpToHome(savedNote.dateKey, savedNote.id);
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
          history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch (e) {
          window.location.hash = '';
        }
        setView('jibun');
        return;
      }
      const quick = takeNewFromHash();
      if (quick) {
        setView('home');
        if (composerRef.current) {
          if (quick.text) showToast('書いている途中なので、届いた文は開けませんでした');
          return;
        }
        openComposer({ text: quick.text });
        return;
      }
      const draft = takeLinkedDraft();
      if (draft) {
        setView('home');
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
    setView('home');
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
        setView('explore');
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
    setView('home');
  }

  function manageTags() {
    setTagsOpenToken(Date.now());
    setView('explore');
  }

  return html`
    <div class="app">
      <div class="app-body" ref=${bodyRef}>
        ${sync.phase === 'nokey' && view !== 'jibun' && html`<${SyncKeyCard} wrong=${sync.error === 'bad key'} />`}
        ${view === 'home' && html`<${HomeView}
          jump=${homeJump}
          onJumpConsumed=${() => setHomeJump(null)}
          onToast=${showToast}
          dataVersion=${dataVersion}
          onChanged=${() => setDataVersion((v) => v + 1)}
          sync=${sync}
          noteStyle=${noteStyle}
          tags=${tags}
          drafts=${drafts}
          onOpenDraft=${(d) => openDraft(d, 'inbox')}
          onWrite=${() => openComposer()}
          onEdit=${openEdit}
          onViewDate=${(key) => { viewedDateRef.current = key; }}
          onMakeQuestion=${(text) => { setQuestionDraft({ text, token: Date.now() }); setView('jibun'); }}
        />`}
        ${view === 'jibun' && html`<${JibunView}
          onToast=${showToast}
          keyVersion=${jibunKeyVersion}
          questionDraft=${questionDraft}
          onQuestionDraftConsumed=${() => setQuestionDraft(null)}
        />`}
        ${view === 'explore' && html`<${SearchView} onJumpToHome=${jumpToHome} startEditToken=${tagsOpenToken} onStartEditConsumed=${() => setTagsOpenToken(null)} dataVersion=${dataVersion} />`}
        ${view === 'settings' && html`<${SettingsView}
          onManageTags=${manageTags}
          dataVersion=${dataVersion}
          sync=${sync}
          noteStyle=${noteStyle}
          onChangeNoteStyle=${(s) => { setNoteStyle(s); writeNoteStyle(s); }}
          quickOpen=${quickOpen}
          onChangeQuickOpen=${(on) => { setQuickOpen(on); writeQuickOpen(on); }}
          onToast=${showToast}
        />`}
      </div>
      <${BottomNav} active=${view} onChange=${setView} onWrite=${() => openComposer()} />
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
  `;
}
