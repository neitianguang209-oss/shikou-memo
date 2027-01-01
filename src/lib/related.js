// 関連メモ選び。AIは使わず、端末の中で「同じ言葉・同じ本や人・タグ・日の近さ」を点数にする。
// 言葉は珍しいものほど重く見る(どのメモにも出る言葉では結び付けない)。弱い一致は出さない。
import { sourceOf } from './sources.js';
import { dayGap } from './stats.js';

const MAX = 5;
// 考えごとのメモにはどこにでも出て、つながりの手がかりにならない言葉
const STOP = new Set(('最初 最後 多分 疑問 質問 結局 正直 相手 今日 昨日 明日 今回 今度 最近 時間 自分 自身 人間 場合 必要 本当 感じ 気持 意味 理由 結果 問題 状態 部分 全部 一番 一緒 一つ 二つ 自然 普通 大事 大切 重要 可能 以外 以上 以下 場所 言葉 内容 '
  + '思 考 言 見 出 入 行 来 持 使 分 知 聞 書 読 話 何 人 今 前 後 中 上 下 日 月 年 時 方 事 物 気 私 僕 誰 他 全 多 少 大 小 高 低 良 悪 新 古 同 違 作 取 付 合 変 始 終 続 立 生 手 目 感 的 性 化 '
  + 'こと もの ため よう とき ところ メモ').split(/\s+/));
const KANJI = /^[\u4E00-\u9FFF々]+/;
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;

function clean(body) {
  return (body || '').normalize('NFKC').replace(/https?:\/\/\S+/g, ' ').replace(/\n\n― 『[\s\S]*$/, ' ').toLowerCase();
}

function keyOf(w) {
  const m = KANJI.exec(w);
  if (m) return m[0];                                 // 「歩いた」「歩く」は「歩」でそろえる
  if (/^[\u30A1-\u30FAー]{2,}$/.test(w)) return w;    // カタカナ
  if (/^[a-z][a-z0-9]{2,}$/.test(w)) return w;        // 英単語
  return null;
}

// 言葉 → 元の書き方
function termsOf(body) {
  const text = clean(body);
  const words = seg
    ? [...seg.segment(text)].filter((s) => s.isWordLike).map((s) => s.segment)
    : (text.match(/[\u4E00-\u9FFF々]+[\u3041-\u3096]?|[\u30A1-\u30FAー]{2,}|[a-z][a-z0-9]{2,}/g) || []);
  const out = new Map();
  for (const w of words) {
    const k = keyOf(w);
    if (!k || STOP.has(k)) continue;
    // 言い切りの形(歩く・考え)が見つかったら、表に出す書き方はそちらにする
    if (!out.has(k) || /[うくすつぬむるぐぶえけせてめれ]$/.test(w)) out.set(k, w);
  }
  return out;
}

let cache = { notes: null, terms: null, df: null };
function indexOf(notes) {
  if (cache.notes === notes) return cache;
  const terms = new Map();
  const df = new Map();
  for (const n of notes) {
    const t = termsOf(n.body);
    terms.set(n.id, t);
    for (const k of t.keys()) df.set(k, (df.get(k) || 0) + 1);
  }
  cache = { notes, terms, df };
  return cache;
}

const show = (k, a, b) => {
  if (k.length >= 2 && KANJI.test(k)) return k;
  const forms = [a.get(k), b.get(k)].filter(Boolean);
  return forms.find((w) => /[うくすつぬむるぐぶ]$/.test(w)) || forms.sort((x, y) => x.length - y.length)[0] || k;
};

// [{ note, score, why }] を点の高い順に。why は画面にそのまま出す理由
export function relatedNotes(note, notes, tags, max = MAX) {
  if (!note || !notes || notes.length < 2) return [];
  const { terms, df } = indexOf(notes);
  const mine = terms.get(note.id) || termsOf(note.body);
  const N = notes.length;
  const src = sourceOf(note);
  const nameOf = new Map(tags.map((t) => [t.id, t.name]));
  const weight = (k) => {
    const d = df.get(k) || 1;
    if (d > Math.max(6, N * 0.1)) return 0;
    const w = Math.log(N / d) / Math.log(Math.max(N, 20));
    return k.length === 1 ? w * 0.4 : w;             // 漢字1字は意味がぶれやすい
  };
  const out = [];
  for (const o of notes) {
    if (o.id === note.id) continue;
    const theirs = terms.get(o.id);
    const hits = [];
    for (const k of mine.keys()) {
      if (!theirs.has(k)) continue;
      const w = weight(k);
      if (w > 0.2) hits.push({ k, w });
    }
    hits.sort((a, b) => b.w - a.w);
    const words = hits.reduce((s, h) => s + h.w, 0) / Math.sqrt(1 + Math.max(0, theirs.size - 12) / 12);
    const os = sourceOf(o);
    const sameSource = !!(src && os && src.name && os.name && src.kind === os.kind && src.name.replace(/ p\..*$/, '') === os.name.replace(/ p\..*$/, ''));
    const shared = (note.tagIds || []).filter((id) => (o.tagIds || []).includes(id) && nameOf.has(id));
    const gap = Math.abs(dayGap(note.dateKey, o.dateKey));
    // 言葉か出どころの一致が無いものは、タグと日が近くても出さない
    // 1語だけの一致は偶然が多い。2字以上の言葉が2つ重なるときだけ
    const strong = hits.filter((h) => h.k.length > 1);
    if (!sameSource && (strong.length < 2 || words < 0.9)) continue;
    const score = words + (sameSource ? 1.2 : 0) + shared.length * 0.2 + (gap <= 1 ? 0.2 : gap <= 7 ? 0.1 : 0);
    if (score < 1.05) continue;
    const why = [];
    if (sameSource) why.push(`同じ出どころ: ${os.name}`);
    if (hits.length) why.push(`同じ言葉: ${(strong.length ? strong : hits).slice(0, 3).map((h) => show(h.k, mine, theirs)).join('・')}`);
    if (why.length < 2 && shared.length) why.push(`同じタグ: ${shared.map((id) => nameOf.get(id)).join('・')}`);
    out.push({ note: o, score, why: why.slice(0, 2).join(' / ') });
  }
  return out.sort((a, b) => b.score - a.score || (a.note.createdAt > b.note.createdAt ? -1 : 1)).slice(0, max);
}
