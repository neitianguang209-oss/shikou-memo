// 開け閉め・絞り込み・週か月かなど、画面の状態をこの端末に覚えておく(クラウドには送らない)
import { useState } from 'react';

const KEY = 'shikou-memo:ui';
let store = null;

function read() {
  if (store) return store;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}');
    store = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch (e) {
    store = {};
  }
  return store;
}

export function getUi(key, fallback) {
  const v = read()[key];
  return v === undefined ? fallback : v;
}

export function setUi(key, value) {
  const s = read();
  if (value === undefined) delete s[key]; else s[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* 今回だけ効く */ }
}

export function useUi(key, fallback) {
  const [v, setV] = useState(() => getUi(key, fallback));
  return [v, (next) => { setV(next); setUi(key, next); }];
}

// 読んだメモの日付(「しばらく見ていないメモ」を選ぶため)。いちばん古い分から捨てて増えすぎないように
export function markSeen(id, dateKey) {
  const seen = { ...getUi('seen', {}) };
  if (seen[id] === dateKey) return;
  seen[id] = dateKey;
  const ids = Object.keys(seen);
  if (ids.length > 600) ids.sort((a, b) => (seen[a] < seen[b] ? -1 : 1)).slice(0, ids.length - 600).forEach((k) => delete seen[k]);
  setUi('seen', seen);
}
