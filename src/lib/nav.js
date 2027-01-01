// 画面の行き来と「戻る」。
//  trail  : 通ってきた画面の控え。1つが { tab, stacks }(タブごとに、開いた画面の重なりを持つ)
//  layers : いま開いている小窓(上に重なっている順)
// ブラウザの履歴には深さの番号だけを積む。iPhoneの端からの戻る・Androidの戻る・パソコンの戻るは、
// いちばん上の小窓を閉じるか、1つ前の画面に戻す。
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';

const STORE = 'shikou-memo:trail';
// 覚えておく道の長さ。ブラウザの履歴は50件で勝手に間引かれて番号がずれるので、それより十分短くする
const MAX_TRAIL = 20;
const ROOT = { tab: 'home', stacks: { home: [], explore: [], jibun: [], menu: [] } };

let trail = [ROOT];
let actual = 0;          // ブラウザの履歴の深さ
let waiting = false;     // こちらから戻した知らせを待っている
let waitTimer = 0;
let syncTimer = 0;
let motion = null;       // 次の画面に付ける動き(画面側が1回だけ受け取る)
let serial = 0;
const layers = [];
const subs = new Set();
const scrolls = new Map(); // 画面ごとの縦の位置

const now = () => trail[trail.length - 1];
const depth = () => trail.length - 1 + layers.length;
const emit = () => subs.forEach((fn) => fn());

export function screenKey(s) {
  const stack = s.stacks[s.tab];
  return stack.length ? stack[stack.length - 1].id : s.tab;
}

export const getScroll = (key) => scrolls.get(key) || 0;
export const setScroll = (key, y) => { scrolls.set(key, y); };

function entry(e) {
  serial += 1;
  return { ...e, id: `${Date.now().toString(36)}-${serial}` };
}

function save() {
  try { sessionStorage.setItem(STORE, JSON.stringify({ trail, scrolls: [...scrolls] })); } catch (e) { /* 覚えられなくても動く */ }
}

// ---- ブラウザの履歴と深さを合わせる ----
function schedule() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(reconcile, 30);
}

function reconcile() {
  if (waiting) return;
  const want = depth();
  if (actual < want) {
    while (actual < want) {
      actual += 1;
      history.pushState({ d: actual }, '');
    }
  } else if (actual > want) {
    waiting = true;
    history.go(want - actual);
    // 知らせが遅いときに重ねて戻すと行き過ぎるので、本当に着いたかを見て、着くまでは次を出さない
    const goal = want;
    let tries = 0;
    clearInterval(waitTimer);
    waitTimer = setInterval(() => {
      const d = history.state && typeof history.state.d === 'number' ? history.state.d : null;
      tries += 1;
      if (d !== goal && tries < 15) return;
      clearInterval(waitTimer);
      waiting = false;
      actual = d === null ? depth() : d;
      schedule();
    }, 400);
  }
}

function onPop(e) {
  const d = e.state && typeof e.state.d === 'number' ? e.state.d : null;
  if (d === null) {
    // #new などのリンクで開き直された(番号の付いていない履歴が増えた)
    actual += 1;
    history.replaceState({ d: actual }, '');
    schedule();
    return;
  }
  actual = d;
  if (waiting) {
    waiting = false;
    clearInterval(waitTimer);
    schedule();
    return;
  }
  const back = depth() - d;
  if (back > 0) {
    if (layers.length) {
      layers[layers.length - 1].close();
    } else {
      trail = trail.slice(0, Math.max(1, trail.length - back));
      motion = null;   // 端からの戻るは iPhone 側が動かすので、二重に動かさない
      save();
      emit();
    }
  }
  schedule();
}

export function startNav() {
  // 番号が無い = 別の入口(リンクなど)から開き直された。今の画面だけ引き継ぎ、道は新しく始める
  const fresh = !(history.state && typeof history.state.d === 'number');
  try {
    const kept = JSON.parse(sessionStorage.getItem(STORE) || 'null');
    if (kept && Array.isArray(kept.trail) && kept.trail.length && kept.trail.every((s) => s && s.stacks && s.stacks.menu)) {
      trail = fresh ? kept.trail.slice(-1) : kept.trail;
      (kept.scrolls || []).forEach(([k, v]) => scrolls.set(k, v));
    }
  } catch (e) { /* 控えが読めなければホームから */ }
  actual = history.state && typeof history.state.d === 'number' ? history.state.d : 0;
  history.replaceState({ d: actual }, '');
  window.addEventListener('popstate', onPop);
  window.addEventListener('pagehide', save);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    if (layers.length) {
      e.preventDefault();
      layers[layers.length - 1].close();
    } else if (now().stacks[now().tab].length && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) {
      back();
    }
  });
  schedule();
}

// ---- 画面を動かす ----
function commit(next, m) {
  // 長くなったら、いちばん古い道(ホームの次)を忘れる。深さは変わらない
  trail = trail.length < MAX_TRAIL ? [...trail, next] : [trail[0], ...trail.slice(2), next];
  motion = m || null;
  save();
  emit();
  schedule();
}

function sameScreen(a, b) {
  return a.tab === b.tab && a.stacks[a.tab].length === b.stacks[b.tab].length && screenKey(a) === screenKey(b);
}

// 通ってきた道に同じ画面があればそこまで戻り、無ければ新しく進む
function goTo(next, m) {
  if (sameScreen(next, now())) return;
  for (let i = trail.length - 2; i >= 0 && i >= trail.length - 12; i--) {
    if (trail[i].tab !== next.tab) break;
    if (sameScreen(trail[i], next)) {
      trail = trail.slice(0, i + 1);
      motion = m || null;
      save();
      emit();
      schedule();
      return;
    }
  }
  commit(next, m);
}

const withStack = (s, tab, stack) => ({ tab, stacks: { ...s.stacks, [tab]: stack } });

// いまのタブの上に画面を重ねる
export function push(e, m) {
  const s = now();
  commit(withStack(s, s.tab, [...s.stacks[s.tab], entry(e)]), m || { type: 'in' });
}

// いまの画面を隣のものに入れ替える(前後のメモ・前後の週・隣のタグ)。来た道は変えない
export function swap(e, m) {
  const s = now();
  const stack = s.stacks[s.tab];
  trail = [...trail.slice(0, -1), withStack(s, s.tab, [...stack.slice(0, -1), entry(e)])];
  motion = m || null;
  save();
  emit();
}

export function back(m) {
  if (trail.length < 2) {
    const s = now();
    if (s.stacks[s.tab].length) goTo(withStack(s, s.tab, s.stacks[s.tab].slice(0, -1)), m || { type: 'out' });
    return;
  }
  trail = trail.slice(0, -1);
  motion = m || { type: 'out' };
  save();
  emit();
  schedule();
}

// パンくずの途中へ。count は残す重なりの数
export function backTo(count) {
  const s = now();
  goTo(withStack(s, s.tab, s.stacks[s.tab].slice(0, count)), { type: 'out' });
}

export function goTab(tab) {
  const s = now();
  if (s.tab === tab) return;
  goTo({ ...s, tab }, { type: 'fade' });
}

export function goRoot(tab, m) {
  goTo(withStack(now(), tab, []), m || { type: 'fade' });
}

// メニューから開く画面は、ほかのタブの位置を変えないよう別の重なりに置く
export function openFromMenu(e) {
  commit(withStack(now(), 'menu', [entry(e)]), { type: 'in' });
}

export function takeMotion() {
  const m = motion;
  motion = null;
  return m;
}

export function useNav() {
  return useSyncExternalStore((fn) => { subs.add(fn); return () => subs.delete(fn); }, now);
}

// ---- 小窓 ----
// 開いているあいだ「戻る」と Esc で閉じるようにする。onClose が閉じずに確認を出してもよい
export function useLayer(onClose) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useLayoutEffect(() => {
    const layer = { close: () => ref.current() };
    layers.push(layer);
    schedule();
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
      schedule();
    };
  }, []);
}

// 小窓が開いたら中に、閉じたら元の場所にフォーカスを戻す。Tab は小窓の中だけを回る
export function useFocusInside(ref, { auto = true } = {}) {
  useEffect(() => {
    const from = document.activeElement;
    const el = ref.current;
    if (auto && el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
    function onKey(e) {
      if (e.key !== 'Tab' || !el) return;
      const items = [...el.querySelectorAll('button:not(:disabled), a[href], input, textarea, select, [tabindex="0"]')].filter((x) => x.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    el && el.addEventListener('keydown', onKey);
    return () => {
      el && el.removeEventListener('keydown', onKey);
      if (from && from.isConnected && from !== document.body && from.focus) from.focus({ preventScroll: true });
    };
  }, []);
}
