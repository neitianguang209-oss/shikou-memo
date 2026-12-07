// この端末だけの見た目の好み(クラウドには送らない)

const NOTE_STYLE_KEY = 'shikou-memo:noteStyle';
const STYLES = ['bubble', 'timeline', 'diary'];

export function readNoteStyle() {
  try {
    const v = localStorage.getItem(NOTE_STYLE_KEY);
    return STYLES.includes(v) ? v : 'bubble';
  } catch (e) {
    return 'bubble';
  }
}

export function writeNoteStyle(style) {
  try { localStorage.setItem(NOTE_STYLE_KEY, style); } catch (e) { /* 覚えられなくても今回は切り替わる */ }
}

const ACCENT_KEY = 'shikou-memo:accent';
export const ACCENTS = [
  { key: 'orange', label: 'オレンジ', color: '#E87400' },
  { key: 'forest', label: '緑', color: '#26804F' },
  { key: 'navy', label: '紺', color: '#3456B8' },
  { key: 'pink', label: 'ピンク', color: '#D35C8A' },
  { key: 'mono', label: '黒', color: '#2B2B2B' },
];

export function readAccent() {
  try {
    const v = localStorage.getItem(ACCENT_KEY);
    return ACCENTS.some((a) => a.key === v) ? v : 'orange';
  } catch (e) {
    return 'orange';
  }
}

export function applyAccent(key) {
  document.documentElement.dataset.accent = key;
}

export function writeAccent(key) {
  applyAccent(key);
  try { localStorage.setItem(ACCENT_KEY, key); } catch (e) { /* 覚えられなくても今回は切り替わる */ }
}

// 開いたら(しばらく離れてから戻ったときも)すぐ入力画面を出すか。初期はオン
const QUICK_OPEN_KEY = 'shikou-memo:quickOpen';
export function readQuickOpen() {
  try { return localStorage.getItem(QUICK_OPEN_KEY) !== '0'; } catch (e) { return true; }
}
export function writeQuickOpen(on) {
  try { localStorage.setItem(QUICK_OPEN_KEY, on ? '1' : '0'); } catch (e) { /* 今回だけ切り替わる */ }
}
