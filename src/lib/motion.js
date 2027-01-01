// 画面の動き。カメラの言葉でそろえる:
//  寄る(Dolly In)=開く / 横(Pan)=隣へ / 縦(Tilt)=開け閉め / 引く(Crane)=週→月→全体
// どれも0.3秒以内。動いている途中に次を押したら、その場で終わらせて操作を待たせない。
import { useEffect, useRef } from 'react';

export const MS = { tilt: 180, pan: 220, dolly: 240, crane: 280, words: 600, soft: 120 };
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const running = new Set();

// 「視差効果を減らす」がオンか
export function reduced() {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

export function play(el, frames, ms, opts) {
  if (!el || !el.animate) return null;
  const a = el.animate(frames, { duration: ms, easing: EASE, ...(opts || {}) });
  running.add(a);
  const done = () => running.delete(a);
  a.addEventListener('finish', done);
  a.addEventListener('cancel', done);
  return a;
}

export function finishAll() {
  for (const a of [...running]) {
    try { a.finish(); } catch (e) { running.delete(a); }
  }
}

export function startMotion() {
  document.addEventListener('pointerdown', finishAll, true);
  document.addEventListener('keydown', finishAll, true);
}

const soft = (el) => play(el, [{ opacity: 0.35 }, { opacity: 1 }], MS.soft, { easing: 'linear' });

export function pan(el, dir) {
  if (!el) return;
  if (reduced()) { soft(el); return; }
  play(el, [{ transform: `translateX(${dir * 64}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], MS.pan);
}

// 押した場所の四角。動きの出発点に使う
export function rectOf(el) {
  if (!el || !el.getBoundingClientRect) return null;
  const r = el.getBoundingClientRect();
  return r.width ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}

// 画面が切り替わった直後に呼ぶ。screen は新しい画面のいちばん外側
export function enterScreen(screen, m) {
  if (!screen || !m) return;
  if (reduced() || m.type === 'fade') { soft(screen); return; }
  if (m.type === 'pan') { pan(screen.querySelector('[data-pan]') || screen, m.dir); return; }
  if (m.type === 'out') {
    play(screen, [{ transform: 'scale(1.03)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], MS.dolly, { });
    return;
  }
  const target = m.type === 'crane'
    ? screen.querySelector(`[data-crane="${m.key}"]`)
    : screen.querySelector('[data-dolly]');
  const to = m.rect && rectOf(target);
  if (!to) {
    play(screen, [{ transform: 'scale(0.96)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], MS.dolly);
    return;
  }
  const from = m.rect;
  const scale = from.width / to.width;
  if (m.type === 'crane') {
    // 今見ていた月が縮んで、並んだ月の1つに収まる
    play(target, [
      { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`, opacity: 0.6, zIndex: 3 },
      { transformOrigin: '0 0', transform: 'none', opacity: 1, zIndex: 3 },
    ], MS.crane);
    screen.querySelectorAll('[data-crane]').forEach((el) => { if (el !== target) play(el, [{ opacity: 0 }, { opacity: 1 }], MS.crane); });
    return;
  }
  // 押したカードが、その場所から広がって本文になる
  const cut = Math.max(0, to.height - from.height / scale);
  play(target, [
    { transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scale})`, clipPath: `inset(0 0 ${cut}px 0 round 14px)` },
    { transformOrigin: '0 0', transform: 'none', clipPath: 'inset(-6px -6px -6px -6px round 14px)' },
  ], MS.dolly);
  screen.querySelectorAll('[data-rest]').forEach((el) => play(el, [{ opacity: 0 }, { opacity: 1 }], MS.dolly));
}

// 開け閉め(縦)。閉じるときは終わってから done
export function tilt(panel, opening, done) {
  if (!panel) { done && done(); return; }
  if (reduced()) {
    if (opening) soft(panel);
    done && done();
    return;
  }
  const h = `${panel.scrollHeight}px`;
  const a = play(panel, opening
    ? [{ height: '0px', opacity: 0.3, overflow: 'hidden' }, { height: h, opacity: 1, overflow: 'hidden' }]
    : [{ height: h, opacity: 1, overflow: 'hidden' }, { height: '0px', opacity: 0.3, overflow: 'hidden' }], MS.tilt);
  if (done) {
    if (a) { a.addEventListener('finish', done); a.addEventListener('cancel', done); } else done();
  }
}

// 画面に入ったときに1回だけ fn を呼ぶ
export function useOnceVisible(ref, fn, deps) {
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || done.current) return undefined;
    if (!('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((list) => {
      if (!list.some((x) => x.isIntersecting) || done.current) return;
      done.current = true;
      io.disconnect();
      fn(el);
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, deps || []);
}

// 棒が伸びる(図の動き)。横は data-grow="x"、縦は data-grow="y"
export function growBars(el) {
  if (reduced()) return;
  el.querySelectorAll('[data-grow]').forEach((bar, i) => {
    const y = bar.dataset.grow === 'y';
    play(bar, [
      { transformOrigin: y ? '50% 100%' : '0 50%', transform: y ? 'scaleY(0)' : 'scaleX(0)' },
      { transformOrigin: y ? '50% 100%' : '0 50%', transform: 'none' },
    ], MS.crane, { delay: Math.min(i, 8) * 12, fill: 'backwards' });
  });
}

// 横なぞり。画面の端から始まったもの(iPhoneの戻る)と、横に送れる部品の上は相手にしない
export function useSwipe(onStep) {
  const start = useRef(null);
  const swiped = useRef(false);
  return {
    onPointerDown(e) {
      swiped.current = false;
      const edge = e.clientX < 26 || e.clientX > window.innerWidth - 26;
      start.current = edge || e.target.closest('[data-noswipe]') ? null : { x: e.clientX, y: e.clientY };
    },
    onPointerUp(e) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        swiped.current = true;
        onStep(dx < 0 ? 1 : -1);
      }
    },
    onPointerCancel() { start.current = null; },
    onClickCapture(e) {
      if (!swiped.current) return;
      swiped.current = false;
      e.stopPropagation();
      e.preventDefault();
    },
  };
}
