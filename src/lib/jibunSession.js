// 20分セッション(進め方の指示文・関連する自分の情報・タイマー)と、振り返りのまとめ方。
import { CERTAINTY, RECORD_START, RECORD_END, shortId, similarity, profileFor, dayOf } from './jibun.js';

// テーマごとの「現在地」の見出し(指示文と画面で使う)
export const GENZAICHI_LABEL = {
  'キャリア': '私の就活の現在地',
  '恋愛・人間関係': '私の人間関係の背景',
  '人生観': '私の優先順位・大事にしていること',
  '日々の気持ち': '私の最近の状況',
};
// 書くときのヒント
export const GENZAICHI_HINT = {
  'キャリア': '例: 何卒か・志望(第一・次)・内定や選考の状況',
  '恋愛・人間関係': '例: 大事にしている関係・最近あった出来事や背景',
  '人生観': '例: 大事なものの優先順位',
  '日々の気持ち': '例: 最近の生活・忙しさ・気になっていること',
};

// ---- 日付 ----
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function thisMonth() { return today().slice(0, 7); }
export function addMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export function monthLabel(ym) { return `${Number(ym.slice(5, 7))}月`; }

// ---- 問いの状態 ----
// 未着手 / 掘り中 / 仮説あり / 結論 は中身から決まる(自分で切り替える手間はない)。卒業(結論)と保留だけ本人が押す
export function stageOf(q, talks) {
  if (q.status === '決着') return '結論';
  if (q.status === '保留') return '保留';
  if (q.hypothesis) return '仮説あり';
  if (q.times_talked || (talks || []).some((t) => t.question_id === q.id)) return '掘り中';
  return '未着手';
}
export function isActive(q) {
  return q.status !== '決着' && q.status !== '保留' && q.status !== '違和感' && q.status !== 'しまう';
}
export function talksOf(q, talks) {
  return (talks || []).filter((t) => t.question_id === q.id || (!t.question_id && t.title === q.question));
}
// 大事(★か2回以上話した)なのに、仮説がまだあやふやな問い
export function shaky(questions) {
  return (questions || [])
    .filter((q) => isActive(q) && (q.pinned || q.times_talked >= 2) && (q.certainty || 0) <= 1 && (q.hypothesis || q.times_talked))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.times_talked - a.times_talked)
    .slice(0, 3);
}

// ---- 関連する自分の情報 ----
const STOP = new Set(['自分', '場面', '瞬間', '理由', '何', '今', '最近', '本当', '出来事', '一番', '具体', '具体的', '感じ', '思考', '時間', '部分', '以上', 'とき', 'こと']);
export function autoKeywords(text) {
  const m = String(text || '').match(/[一-龠々]{2,}|[ァ-ヶー]{3,}|[A-Za-z]{2,}/g) || [];
  return [...new Set(m.filter((w) => !STOP.has(w)))].slice(0, 8);
}
export function keywordsOf(q) {
  return (q.keywords && q.keywords.length) ? q.keywords : autoKeywords(q.question);
}

// 指示文に入れる量(盛りすぎない。その問いに要る分だけ)
const MAX_INSIGHTS = 5;
const MAX_EPISODES = 3;

export function relatedFor(q, data) {
  const words = [...new Set([...keywordsOf(q), ...autoKeywords(q.question + ' ' + (q.hypothesis || ''))])];
  const base = q.question + (q.hypothesis || '');
  const same = (theme) => theme === q.theme;
  const rate = (text, theme) => {
    const hit = words.filter((w) => text.includes(w)).length;
    const sim = similarity(base, text);
    return { hit, ok: hit > 0 || sim >= 0.12, score: hit + sim * 3 + (same(theme) ? 0.35 : 0) };
  };
  const rank = (list, textOf) => list
    .map((x) => ({ x, ...rate(textOf(x), x.theme) }))
    .sort((a, b) => b.score - a.score);

  // 今の考えだけ(変化した・卒業した古い考えや、未解決は混ぜない)
  const cur = (data.insights || []).filter((i) => i.status === '今の考え');
  // 同じテーマから関係の深い順。足りなければ同じテーマの確かなものを足す
  const mine = rank(cur.filter((i) => same(i.theme)), (i) => i.statement);
  let insights = mine.filter((r) => r.ok).slice(0, MAX_INSIGHTS).map((r) => r.x);
  if (insights.length < 3) {
    const more = mine.map((r) => r.x).filter((i) => !insights.includes(i))
      .sort((a, b) => (b.confidence || 1) - (a.confidence || 1));
    insights = [...insights, ...more.slice(0, 3 - insights.length)];
  }
  // ほかのテーマは、言葉が2つ以上重なるほど近いものを1件だけ(キャリアの問いに恋愛の話は入れない)
  if (insights.length < MAX_INSIGHTS) {
    const cross = rank(cur.filter((i) => !same(i.theme) && !(q.theme === 'キャリア' && i.theme === '恋愛・人間関係')), (i) => i.statement)
      .find((r) => r.hit >= 2);
    if (cross) insights.push(cross.x);
  }

  // 出来事も同じテーマ(またはこの問いで話したもの)だけ
  const eps = (data.talks || [])
    .filter((t) => same(t.theme) || t.question_id === q.id)
    .map((t) => ({ theme: t.theme, on: t.talked_on, mine: t.question_id === q.id, text: t.evidence || t.new_material || '' }))
    .filter((e) => e.text);
  const episodes = rank(eps, (e) => e.text).filter((r) => r.ok || r.x.mine)
    .sort((a, b) => Number(b.x.mine) - Number(a.x.mine) || b.score - a.score)
    .slice(0, MAX_EPISODES).map((r) => r.x);

  const others = (data.questions || []).filter((o) => o.id !== q.id && o.status !== '違和感' && same(o.theme));
  const questions = rank(others, (o) => o.question + (o.hypothesis || '')).filter((r) => r.ok)
    .sort((a, b) => b.score - a.score || Number(!!b.x.hypothesis) - Number(!!a.x.hypothesis))
    .slice(0, 3).map((r) => r.x);

  return { insights, episodes, questions };
}

// ---- 20分の進め方 ----
export const LENSES = ['感情', '行動パターン', '対人関係', '時間軸', '他者の目'];
const LENS_HINT = {
  '感情': '出来事ごとに、体の反応と感情の名前を特定する。表の感情の下にある感情(悔しさ・怖さ・寂しさ など)まで掘る',
  '行動パターン': '同じ状況で繰り返している行動と、その引き金・得ているものを特定する',
  '対人関係': '誰の前で・どんな関係で出るかを比べる。出ない相手との違いを掘る',
  '時間軸': '昔・今・これからで比べる。いつ始まり、何をきっかけに変わったかを掘る',
  '他者の目': '親・友だち・バイト先の人から見たらどう説明されるかを比べ、自分の説明とのずれを掘る',
};

function clip(s, n) {
  const t = (s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n) + '…' : t;
}

// ---- 思考メモの、問いにつながるメモ(話のきっかけに使う) ----
const SELF_TAGS = ['内省', '仕事', '心がけ', '疑問', '日記', '発見'];
export function relatedMemos(q, notes, tags, n = 4) {
  if (!notes || !notes.length) return [];
  const self = new Set((tags || []).filter((t) => SELF_TAGS.includes(t.name)).map((t) => t.id));
  const words = [...new Set([...keywordsOf(q), ...autoKeywords(q.question + ' ' + (q.hypothesis || ''))])];
  const base = q.question + (q.hypothesis || '');
  const since = Date.now() - 120 * 86400000;
  return notes
    .filter((m) => (m.body || '').trim().length >= 15)
    .map((m) => {
      const body = m.body || '';
      const hit = words.filter((w) => body.includes(w)).length;
      const mine = (m.tagIds || []).some((id) => self.has(id));
      const recent = Date.parse(m.createdAt || 0) > since;
      return { m, hit, score: hit * 2 + similarity(base, body) * 4 + (mine ? 0.6 : 0) + (recent ? 0.3 : 0) };
    })
    .filter((r) => r.hit > 0 || r.score >= 1.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((r) => ({ date: r.m.dateKey || '', text: r.m.body.replace(/\s+/g, ' ').trim() }));
}

// 話し方: talk=会話でゆるく(ふだん) / deep=しっかり詰める
export const STYLES = [
  { key: 'talk', label: '会話しながら' },
  { key: 'deep', label: 'しっかり詰める' },
];
const STYLE_STORE = 'jibun-note:style';
export function readStyle() {
  try { return localStorage.getItem(STYLE_STORE) === 'deep' ? 'deep' : 'talk'; } catch (e) { return 'talk'; }
}
export function writeStyle(v) {
  try { localStorage.setItem(STYLE_STORE, v); } catch (e) { /* 覚えなくても動く */ }
}

const TALK_RULES = (q) => `
■ 話し方(いちばん大事。質問を並べる面接にしない)
- 毎回まず、私の話へのあなたの素直な反応を1〜2文(「それ分かる」「そこ意外だった」「その言い方おもしろい」など、あなた自身の感想や連想)。私の言葉のオウム返しはしない
- 次に、あなたの見立てを1つ「聞いてて思ったのは、〜なのかもって」の形で出す。下の「私の今の考え」や「最近のメモ」とのつながり・食い違いに気づいたら「前に〜って言ってたのとつながってそう」と出す。たとえ話や「別の人ならこうしそう」を挟んでもいい
- 質問は毎回しなくていい。聞くときは1つだけ、軽く。2回に1回くらいは質問で終わらず、見立てや感想で終わって、私が自由に続けられるようにする
- 私が脱線したら、まず乗る。面白そうならそっちを掘る。ただ今日の問いへの戻り道は覚えておき、いいところで「これ、さっきの〜とつながってない?」と戻す
- 抽象的な答えには「たとえばどんな場面?」と具体的な出来事に寄せる。出来事が出たら、そのときの気持ちと「なぜそうしたか」まで一緒にたどる
- 突き詰め方: 私の言葉で気持ちのこもった言葉(「なんか」「嫌」「やっぱり」「別に」など)を拾って「その『なんか』ってなに?」と掘る。「なぜ」を重ねて芯に近づける。答えは決めつけず「〜かも」で出して、私に選ばせる
- 大事そうな言葉が出たら「今の、けっこう大事な気づきじゃない?」と一言はさみ、私の言葉で言い直してもらう
- 返事は短め(3〜6行)。長い箇条書き・説教・一般論・ほめちぎり・「あなたはどう思う?」の丸投げはしない。くだけた話し言葉で

■ 流れの目安(回数や時計は気にしない。20分くらいで一区切り)
はじめ: ${q.hypothesis ? '前回の仮説を軽く出して「今もそう思う?」から' : '最近の出来事や下のメモから、話しやすいところに入る'}
なか: 出来事を1つ一緒にたどる → 「いつから?」「誰の前だと強く出る?」「逆だったら?」のどれかで角度を変える → 前の考えとのつながり・食い違いを話す
おわり近く: 「ここまでで分かったのは〜って感じかな」と見立てをまとめ、いちばん強い反対の見方を1つ出して、私に反論してもらう
私が「まとめて」「時間です」「バイバイ」と言ったら、すぐ締める`;

const DEEP_RULES = (q) => `
■ 毎回の返事の形(全部で5行まで)
先頭に「3/10」のように回数
反応: 私の答えへのあなたの素直な反応か、新しく分かったことを1行(オウム返しはしない)
仮説: 「たぶん、〜だから〜」を1つ。言い切る。外れてよい
質問: 1つだけ。○△×・二択・具体的な場面のどれかで、すぐ答えられる形
禁止: 質問だけを返す / ほめ言葉 / 一般論や助言 / 長い箇条書き / 「あなたはどう思う?」の丸投げ

■ 進め方(私の返事は全部で10回まで。20分で必ず終える)
1回目: ${q.hypothesis ? '今の仮説' : 'あなたが立てた最初の仮説'}をぶつけて、どこが違うか聞く
2〜4回目: 具体的な出来事を1つに絞る(いつ・誰と・何をした・何を感じた)。出来事が出るまで抽象論に進まない
5〜7回目: 次の切り口を3つとも必ず使う ①いつからそう思うか ②誰の前で強く出るか ③逆が真実なら何が起きるか
5回目のあと: 3行の中間まとめ(今の仮説 / 根拠 / まだ引っかかる点)
8回目: いちばん強い反対の解釈を必ず1つ出して、私に反論させる
9回目: 上の「私の今の考え」と食い違うところがあれば指摘して、どちらが本当か聞く
10回目、または私が「まとめて」「時間です」「バイバイ」と言ったら: すぐ締める`;

export function sessionPrompt(q, data, { lens, ai, style, memos } = {}) {
  const deep = style === 'deep';
  const rel = relatedFor(q, data);
  const talks = talksOf(q, data.talks);
  const last = talks[0];
  const paused = talks.find((t) => t.status === '途中');
  const lines = [];
  lines.push(deep
    ? 'これから20分の自己分析をします。あなたは鋭い分析の相手です。日本語で。'
    : 'これから、私が自分のことを考えるための会話をします。あなたは、私の話を面白がって聞きながら、一緒に考えを深めてくれる、頭のいい友だちです。日本語で。');
  lines.push('');
  lines.push(`■ 今日の問い「${q.question}」(テーマ: ${q.theme})`);
  lines.push(q.hypothesis
    ? `■ 今の仮説(確信度: ${CERTAINTY[q.certainty || 1]}): ${q.hypothesis}${q.evidence ? `\n  根拠の出来事: ${clip(q.evidence, 160)}` : ''}`
    : '■ 今の仮説: まだない(下の私の情報から、最初の仮説をあなたが立てる)');
  if (last && last.counter) lines.push(`■ 前回の反証・違和感: ${clip(last.counter, 160)}`);
  if (last && last.next_question) lines.push(`■ 前回「次に掘る」と決めたこと: ${clip(last.next_question, 100)}`);
  if (paused) lines.push(`■ 前回は途中: ${clip(paused.summary || paused.headline, 200)} / 次に聞くこと: ${clip(paused.resume_note, 80) || 'なし'}`);
  if (lens) lines.push(`■ 今回のレンズ「${lens}」: ${LENS_HINT[lens]}`);
  const now = profileFor(data, q.theme);
  if (now.body.trim()) {
    lines.push('', `■ ${GENZAICHI_LABEL[q.theme] || '私の現在地'}(${dayOf(now.updated_at)} 時点)`);
    now.body.trim().split('\n').map((l) => l.trim()).filter(Boolean)
      .forEach((l) => lines.push(/^[-・]/.test(l) ? `- ${l.replace(/^[-・]\s*/, '')}` : `- ${l}`));
  }
  if (rel.insights.length) {
    lines.push('', '■ この問いに関係する、私の今の考え(#は記録に使うid)');
    rel.insights.forEach((i) => lines.push(`- #${shortId(i.id)} [${i.kind}] ${clip(i.statement, 80)}`));
  }
  if (rel.episodes.length) {
    lines.push('', '■ 関係しそうな出来事');
    rel.episodes.forEach((e) => lines.push(`- ${clip(e.text, 110)}`));
  }
  const linked = rel.questions.filter((o) => o.hypothesis);
  if (linked.length) {
    lines.push('', '■ つながる問いの仮説');
    linked.forEach((o) => lines.push(`- ${clip(o.question, 50)} → ${clip(o.hypothesis, 60)}`));
  }
  if (memos && memos.length) {
    lines.push('', '■ 最近の私のメモ(思考メモから。話のきっかけや、つながりの指摘に使ってよい)');
    memos.forEach((m) => lines.push(`- ${m.date ? m.date.slice(5).replace('-', '/') + ' ' : ''}${clip(m.text, 120)}`));
  }
  lines.push(deep ? DEEP_RULES(q) : TALK_RULES(q));
  lines.push(`
■ 締め(質問も感想も足さず、下の形をコードブロック1つで出す。私が言っていないことは書かない。項目名と | は変えない)
${RECORD_START}
日付: YYYY-MM-DD
問い: ${q.question}
問いのid: ${q.id}
テーマ: ${q.theme}
状態: 完了 か 途中
答え: 出た か まだ
レンズ: ${lens || 'なし'}
仮説: 今の時点の仮説を1行(60字まで)
確信度: なんとなく か かなり確か か 確信(具体的な出来事がなければ なんとなく)
根拠: 根拠になった出来事(いつ・何があった・私が何をした)。なければ なし
反証: いちばん強い反対の解釈と、それへの私の返事
次に掘る問い: 1つ
キーワード: 話に出た言葉を2〜4個、読点で区切る
気づき:
- 新しい | 種類 | 文
- 同じ | #id
- 変わった | #id | 種類 | 新しい文 | きっかけ
【ここまで】
(気づきは今日はっきり言えたものだけ、最大3件。上の考えと同じなら「同じ」、食い違って新しい方が本当なら「変わった」。種類は 一言の自分/価値観/幸福観/強み/弱み/動き方のクセ/感情のクセ/やりたいこと/避けたいこと/企業選びの軸/働き方の条件/キャリア仮説/恋愛観/人との関わり方)`.replace('【ここまで】', RECORD_END));
  if (ai === 'claude') {
    lines.push('', `(Claudeへ: 自分を知るトークのスキルを使い、締めの記録は画面に出したうえで自分データベースにも保存して。途中保存は${deep ? '5回目のあと' : '私の返事が5回くらいになったところ'}で1回だけでよい。話し方はこの文が最優先)`);
  }
  return lines.join('\n');
}

// ---- セッションのタイマー(この端末で覚える) ----
const SESSION_STORE = 'jibun-note:session';
export const SESSION_MIN = 20;
export function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_STORE) || 'null');
    // 1日たったものは忘れる
    return s && Date.now() - s.at < 86400000 ? s : null;
  } catch (e) { return null; }
}
export function writeSession(s) {
  try { s ? localStorage.setItem(SESSION_STORE, JSON.stringify(s)) : localStorage.removeItem(SESSION_STORE); } catch (e) { /* なくても動く */ }
}
export function phaseOf(min, style) {
  if (style !== 'deep') {
    if (min < 3) return '近況や前回の続きから';
    if (min < 9) return '出来事を一緒にたどる';
    if (min < 14) return '角度を変えてみる';
    if (min < 18) return 'つながりと反対の見方';
  } else {
    if (min < 3) return '仮説を伝える';
    if (min < 9) return '出来事を1つに絞る';
    if (min < 14) return '3つの切り口で考える';
    if (min < 18) return '反証と食い違い';
  }
  if (min < SESSION_MIN) return 'もうすぐ「まとめて」と送る時間';
  return '時間です。まとめをもらう';
}

// ---- 振り返り(差分だけ・問いごと) ----
export function monthReview(data, ym) {
  const inMonth = (d) => (d || '').slice(0, 7) === ym;
  const byId = Object.fromEntries((data.insights || []).map((i) => [i.id, i]));
  const used = new Set();
  const cards = [];
  for (const q of data.questions || []) {
    if (q.status === '違和感') continue;
    const talks = talksOf(q, data.talks).filter((t) => inMonth(t.talked_on));
    const log = q.hypo_log || [];
    const monthLog = log.filter((h) => inMonth(h.on));
    if (!talks.length && !monthLog.length) continue;
    const prior = log.filter((h) => (h.on || '').slice(0, 7) < ym).slice(-1)[0];
    const now = monthLog.slice(-1)[0];
    const before = prior || (monthLog.length > 1 ? monthLog[0] : null);
    const changed = now && (!before || before.text !== now.text || before.certainty !== now.certainty);
    const ids = new Set(talks.map((t) => t.id));
    const mine = (data.insights || []).filter((i) => (i.talk_ids || []).some((x) => ids.has(x)));
    const fresh = mine.filter((i) => inMonth(i.first_seen) && i.status === '今の考え');
    const olds = (data.insights || []).filter((o) => o.status === '変化した' && fresh.some((i) => i.id === o.replaced_by));
    fresh.forEach((i) => used.add(i.id));
    olds.forEach((i) => used.add(i.id));
    const last = talks[0];
    const open = q.status === '決着' ? '' : (last && (last.next_question || last.resume_note)) || '';
    // 仮説がまだ無い問いは、その月の「分かったこと」を見せる
    const found = !now && last ? last.headline || '' : '';
    if (!changed && !fresh.length && !olds.length && !open && !found) continue;
    cards.push({
      q, before: changed ? before : null, now: changed ? now : null, found,
      fresh: fresh.filter((i) => !olds.some((o) => o.replaced_by === i.id)),
      olds: olds.map((o) => ({ old: o, next: byId[o.replaced_by] })),
      counter: q.status === '決着' ? '' : (last && last.counter) || '',
      open,
      at: [last && last.talked_on, now && now.on].filter(Boolean).sort().slice(-1)[0] || '',
    });
  }
  cards.sort((a, b) => Number(!!b.now) - Number(!!a.now) || b.at.localeCompare(a.at));
  // どの問いのカードにも入らなかった、今月の変化と新しい気づき
  const restChanged = (data.insights || [])
    .filter((o) => o.status === '変化した' && !used.has(o.id) && inMonth((byId[o.replaced_by] || {}).first_seen || o.updated_at))
    .map((o) => ({ old: o, next: byId[o.replaced_by] }));
  restChanged.forEach((c) => { if (c.next) used.add(c.next.id); });
  const restNew = (data.insights || []).filter((i) => i.status === '今の考え' && inMonth(i.first_seen) && !used.has(i.id));
  return { cards, restChanged, restNew };
}

// 月1の棚卸し: 30日以上確かめていない今の考え(古い順)
export function inventoryList(insights) {
  const limit = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  return (insights || [])
    .filter((i) => i.status === '今の考え' && (i.last_confirmed || i.first_seen || '') < limit)
    .sort((a, b) => (a.last_confirmed || '').localeCompare(b.last_confirmed || ''));
}
