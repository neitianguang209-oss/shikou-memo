// 「じぶん」タブの「そのまま貼って整理」用。
// どこで話した内容でも(ChatGPT・Claude・ボイスメモの文字起こし・自分で書いた振り返り)、貼った文章を
// 「話した記録」の形(問い・今日の一言・具体的には・気づき・新しい問い)に Gemini で整理して返す。
// 保存はしない(アプリが確認画面を見せてから jibun_api の import_talk で保存する)。
// mode='suggest' のときは、過去の記録からまだ言葉になっていない問いの候補を返す。
// mode='portrait' のときは、気づき・話した記録・経験・思考メモから「わたしの物語」(就活用 career / 人として whole)を作り、jibun_portrait に保存して返す。
// 合言葉は jibun_api('load') を通して確かめる。Gemini のキーはあさよみ用(asayomi_secret)を借りる。
import { createClient } from 'jsr:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/';
const TEXT_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];
const THEMES = ['キャリア', '恋愛・人間関係', '人生観', '日々の気持ち'];
const KINDS = ['一言の自分', '価値観', '幸福観', '強み', '弱み', '動き方のクセ', '感情のクセ', 'やりたいこと', '避けたいこと', '企業選びの軸', '働き方の条件', 'キャリア仮説', '恋愛観', '人との関わり方', '問い'];

async function geminiSetup() {
  const { data } = await db.from('asayomi_secret').select('k,v').in('k', ['gemini_key', 'gemini_models']);
  const get = (k: string) => (data || []).find((r: { k: string }) => r.k === k)?.v || '';
  let models = TEXT_MODELS;
  try {
    const m = JSON.parse(get('gemini_models') || '{}');
    if (Array.isArray(m.text) && m.text.length) models = [...new Set([...m.text.slice(0, 3), ...TEXT_MODELS])];
  } catch {
    // 決まった順で
  }
  return { key: Deno.env.get('GEMINI_API_KEY') || get('gemini_key'), models };
}

const SYSTEM = `あなたは、本人が「自分を知るため」に話した内容を、決まった形の記録に整理する係です。
渡されるのは、ChatGPT・Claude・ボイスメモの文字起こし・自分で書いた振り返りなど、形のばらばらな文章です。1つの話のこともあれば、別々の話が複数まとめて貼られていることもあります。

【守ること】
- 本人が言っていないこと・言い切っていないことは書かない。AIの側の提案や解釈ではなく、本人の気持ち・経験・考えを書く。
- 別の話題・別の日の話が混ざっていたら、records を分けて複数返す(1つなら1件)。
- 文章は本人の言い回しを生かし、「〜する」「〜と感じる」の形で書く。「私は」は付けない。
- 気づき(insights)は、本人がはっきり言えたことだけ。1件は1文で、あとで就活や自己理解に使えるように具体的に。
- 下の「いまの気づき一覧」と同じことなら op=same(それが何度も確かめられた・強く言い切っていれば strong=true)、前と食い違うなら op=changed(ref=前の気づきのid、statement=新しい文、note=何がどう変わったか)、新しいことなら op=new。same / changed / withdrawn は必ず一覧にある ref(6文字のid)を付ける。迷ったら new。
- 問いは、下の「問い一覧」に近いものがあれば question_id にそのid(6文字)を入れ、question はその一覧の文をそのまま書く。無ければ question_id は空にして、この話の中心を表す問いを「〜?」の形で新しく作って question に書く。
- 話の中で出てきた「今後さらに掘りたいこと」は new_questions に入れる(最大4つ。すでに一覧にあるものは入れない)。
- theme は キャリア / 恋愛・人間関係 / 人生観 / 日々の気持ち のどれか1つ。仕事・就活・将来の働き方が中心ならキャリア。
- kind は 一言の自分 / 価値観 / 幸福観 / 強み / 弱み / 動き方のクセ / 感情のクセ / やりたいこと / 避けたいこと / 企業選びの軸 / 働き方の条件 / キャリア仮説 / 恋愛観 / 人との関わり方 のどれか。
- status は、話が最後まで行っていれば「完了」、途中で終わっていれば「途中」。answered は、本人が「この問いはもう答えが出た」と言えそうなら true、そうでなければ false。
- hypothesis は、本人が認めた・言い切った「今の時点の仮説」を1行(60字以内)。無ければ空文字。evidence はその根拠になった具体的な出来事(いつ・何があった・本人が何をした)。出来事が無ければ空文字(抽象的な理由は入れない)。certainty は なんとなく=1 / かなり確か=2 / 確信=3(evidence が無ければ 1)。counter は話に出た反証・違和感・まだ引っかかる点(無ければ空文字)。
- headline は「今日分かった自分」を1文(40字以内)。summary は流れと結論を3〜6文。quotes は本人のそのままの言い回しを2〜4個(「」なしで)。topics は2〜5個。new_material は新しく出た経験・事実(数字・時期も)、無ければ空文字。
- date は文章に日付があれば YYYY-MM-DD、無ければ空文字。next は、途中なら次に聞くこと、完了なら次に深掘りしたい問いを1つ(無ければ空文字)。

【答えの形】JSONだけ:
{"records":[{"hypothesis":"","certainty":1,"evidence":"","counter":"","date":"","question_id":"","question":"","theme":"","status":"完了","answered":false,"headline":"","summary":"","quotes":[],"topics":[],"new_material":"","next":"","insights":[{"op":"new","ref":"","kind":"","statement":"","note":"","strong":false}],"new_questions":[]}]}`;

type Rec = Record<string, unknown>;

const SUGGEST = `あなたは、本人の自己分析の記録を読んで「まだ言葉になっていない問い」を見つける係です。
【守ること】
- 問い一覧にあるものと同じ意味の問いは出さない。
- 記録の中で、何度も出てくるのに掘られていないこと・考え同士が食い違っているところ・出来事はあるのに理由が分かっていないことから作る。
- 一般的な自己分析の質問は禁止。本人の出来事や言葉が入った、具体的で鋭い問いを「〜?」の形で。60字以内。
- why は、どの記録からそう思ったかを30字以内で。
- theme は キャリア / 恋愛・人間関係 / 人生観 / 日々の気持ち のどれか。
- 3〜4件。
【答えの形】JSONだけ: {"suggestions":[{"question":"","theme":"","why":""}]}`;

// deno-lint-ignore no-explicit-any
async function callGeminiRaw(prompt: string, system: string, temperature: number): Promise<any | null> {
  const { key, models } = await geminiSetup();
  if (!key) return null;
  for (const model of models.slice(0, 2)) {
    const r = await fetch(`${GEMINI}models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: 16000,
          responseMimeType: 'application/json',
          ...(model.includes('2.5-flash') ? { thinkingConfig: { thinkingBudget: 2048 } } : {}),
        },
      }),
      signal: AbortSignal.timeout(65000),
    }).catch(() => null);
    if (!r) continue;
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) return null;
      continue;
    }
    // deno-lint-ignore no-explicit-any
    const j: any = await r.json().catch(() => ({}));
    // deno-lint-ignore no-explicit-any
    const raw = (j?.candidates?.[0]?.content?.parts || []).filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join('');
    try {
      return JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim());
    } catch {
      // 次のモデルで
    }
  }
  return null;
}

async function callGemini(prompt: string, system = SYSTEM, field = 'records'): Promise<Rec[] | null> {
  const { key, models } = await geminiSetup();
  if (!key) return null;
  for (const model of models.slice(0, 3)) {
    const r = await fetch(`${GEMINI}models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: field === 'records' ? 0.2 : 0.7,
          maxOutputTokens: 16000,
          responseMimeType: 'application/json',
          // 待ち時間を短くするため、2.5-flash は考える時間を切る
          ...(model.includes('2.5-flash') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      }),
      signal: AbortSignal.timeout(55000),
    }).catch(() => null);
    if (!r) continue;
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) return null; // キーがだめ
      continue; // 混んでいる・そのモデルが無い → 次のモデル
    }
    // deno-lint-ignore no-explicit-any
    const j: any = await r.json().catch(() => ({}));
    // deno-lint-ignore no-explicit-any
    const raw = (j?.candidates?.[0]?.content?.parts || []).filter((p: any) => p.text && !p.thought).map((p: any) => p.text).join('');
    try {
      const o = JSON.parse(raw.replace(/^```(?:json)?|```$/g, '').trim());
      const recs = Array.isArray(o) ? o : o[field];
      if (Array.isArray(recs) && recs.length) return recs;
    } catch {
      // 次のモデルで
    }
  }
  return null;
}

const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

// ---- わたしの物語(じぶん像を「こういうことで→だから→だから」の筋道にまとめる) ----
const PORTRAIT_BASE = `あなたは、本人が自己分析で言葉にしてきたこと(気づき・話した記録・経験・日々のメモ)を読み、
「わたしはどんな人か」を、本人が読んで一目で分かる“筋道の通った物語”にまとめる係です。

【いちばん大事なこと】
- 気づきを種類ごとに並べ直すのではなく、「〇〇という経験があって → だから△△を大事にするようになり → だから□□が得意で → だから☆☆をやりたい」のように、因果でつながった流れにする。
- 書くのは本人の材料にあることだけ。本人が言っていない経験・数字・気持ちを作らない。材料が足りない段は、無理に埋めず gaps に回す。
- 1文は短く(60字前後まで)、本人の言い回しを生かす。「私は」は付けない。抽象語だけの文(「成長したい」等)は禁止。必ず具体的な出来事か本人の言葉を混ぜる。
- refs には、その文の根拠にした気づきのid(# のあとの6文字)を入れる(最大4つ)。メモや記録が根拠なら refs は空でよい。
- 日々のメモ(思考メモ)は、本人のふだんの考えが分かる補助材料。気づきと同じ方向のことを裏づけるのに使い、メモだけを根拠に大きな結論を作らない。
- 食い違い(tensions)は、材料の中で本当に食い違っている2つの考えだけ。無ければ空配列。
- change は、前の版が渡されたときだけ「前は〜だったが、今は〜」の形で2〜3文。前の版が無ければ空文字。`;

const PORTRAIT_CAREER = PORTRAIT_BASE + `

【今回は「就活用のわたし」】仕事・働き方・就活に関係する材料だけを使う(恋愛の話は使わない)。
story は5段: 原点(きっかけの経験) → 大事にしていること → 得意なこと(強み) → やりたいこと → 選ぶ場所(企業選びの軸)。
label は段の名前を本人向けの言葉で(例「原点」「だから大事にしている」「だから得意」「だからやりたい」「だから選ぶ」)。

【答えの形】JSONだけ:
{"one_line":"一言でいうと(30字まで)","one_line_note":"その一言を支える理由1文",
"story":[{"label":"","text":"","refs":[]}],
"strengths":[{"name":"強みの名前(10字まで)","text":"どんな力か1文","episode":"根拠の出来事1文","refs":[]}],
"cautions":[{"name":"","text":"弱み・クセと、どう付き合っているか1文","refs":[]}],
"axis":[{"name":"軸の短い言葉","why":"自分の経験から、なぜか1文"}],
"tensions":[{"text":"AとBが食い違っている、を1文","question":"どちらが本当か確かめる問い(〜?)"}],
"gaps":[{"text":"何が足りないか1文","question":"それを埋める問い(〜?)"}],
"shukatsu":{"pr":"自己PRの芯を2文(結論→根拠の出来事)","gakuchika":["ガクチカに使える話の題(最大3)"],"motive":"志望動機の型を2文(原点→やりたいこと→だからこの会社、の形。会社名は〇〇)","interview":["面接で聞かれそうで、まだ答えが弱い質問(最大3)"]},
"change":""}
strengths は最大3、cautions は最大2、axis は最大3、tensions は最大2、gaps は最大3。`;

const PORTRAIT_WHOLE = PORTRAIT_BASE + `

【今回は「人としてのわたし」(本人だけが見る)】キャリア・人生観・恋愛と人間関係・日々の気持ちの全部を使う。
story は4〜6段: 原点(自分をつくった経験) → 大事にしていること → 幸せを感じるとき → 人との関わり方 → 心が動く/揺れるとき → これからどう生きたいか(材料が無い段は省く)。

【答えの形】JSONだけ:
{"one_line":"一言でいうと(30字まで)","one_line_note":"その一言を支える理由1文",
"story":[{"label":"","text":"","refs":[]}],
"strengths":[{"name":"らしさの名前(10字まで)","text":"1文","episode":"根拠の出来事1文","refs":[]}],
"cautions":[{"name":"","text":"気をつけたいクセと、どう付き合っているか1文","refs":[]}],
"values":[{"name":"大事にしていること(短く)","why":"経験から1文"}],
"tensions":[{"text":"","question":""}],
"gaps":[{"text":"","question":""}],
"change":""}
strengths は最大3、cautions は最大2、values は最大3、tensions は最大2、gaps は最大3。`;

// deno-lint-ignore no-explicit-any
async function buildPortrait(data: any, scope: 'career' | 'whole') {
  const career = scope === 'career';
  // deno-lint-ignore no-explicit-any
  const ins: any[] = (data.insights || []).filter((i: any) => i.status === '今の考え' && (!career || i.theme === 'キャリア'));
  if (ins.length < 3) return { error: 'too few' };
  const insList = ins
    .sort((a, b) => (b.confidence || 1) - (a.confidence || 1))
    .slice(0, 160)
    .map((i) => `#${String(i.id).slice(0, 6)} [${i.theme}/${i.kind}/${['', '仮', 'かなり確か', '確信'][i.confidence || 1]}] ${i.statement}`).join('\n');
  // deno-lint-ignore no-explicit-any
  const talks = (data.talks || []).filter((t: any) => !career || t.theme === 'キャリア').slice(0, 30).map((t: any) =>
    `- [${t.theme} ${t.talked_on}] ${[t.headline || t.title, t.hypothesis && '仮説:' + t.hypothesis, t.evidence && '出来事:' + t.evidence, t.new_material && '経験:' + t.new_material, (t.quotes || []).length ? '本人の言葉:「' + t.quotes.slice(0, 3).join('」「') + '」' : ''].filter(Boolean).join(' / ')}`).join('\n');
  // deno-lint-ignore no-explicit-any
  const prof = (data.profile || []).filter((p: any) => p.body && (!career || p.theme === 'キャリア')).map((p: any) => `- [${p.theme}] ${p.body.replace(/\s+/g, ' ').slice(0, 400)}`).join('\n');

  const { data: eps } = await db.from('shukatsu_episodes').select('title,category,period,situation,challenge,actions,result,numbers,learning,strengths,status').neq('status', '却下').limit(30);
  // deno-lint-ignore no-explicit-any
  const epList = (eps || []).map((e: any) => `- 【${e.title}】(${e.category || ''} ${e.period || ''}${e.status === '確認待ち' ? ' ・本人確認前' : ''}) ${[e.situation, e.challenge, e.actions, e.result, e.numbers, e.learning].filter(Boolean).join(' / ').slice(0, 420)}`).join('\n');

  // 思考メモの、自分の考えが出ているメモ(内省・仕事・心がけ・疑問・日記)
  const { data: tagRows } = await db.from('shikou_memo_records').select('id,data').eq('kind', 'tag').eq('deleted', false);
  const want = career ? ['内省', '仕事', '心がけ', '疑問'] : ['内省', '仕事', '心がけ', '疑問', '日記', '発見'];
  // deno-lint-ignore no-explicit-any
  const tagIds = new Set((tagRows || []).filter((t: any) => want.includes(t.data?.name)).map((t: any) => t.data?.id || t.id));
  const { data: noteRows } = await db.from('shikou_memo_records').select('data,updated_at').eq('kind', 'note').eq('deleted', false).order('updated_at', { ascending: false }).limit(400);
  // deno-lint-ignore no-explicit-any
  const memos = (noteRows || []).map((r: any) => r.data).filter((n: any) => n && (n.body || '').length >= 20 && (n.tagIds || []).some((id: string) => tagIds.has(id)))
    .slice(0, 40)
    // deno-lint-ignore no-explicit-any
    .map((n: any) => `- (${n.dateKey || ''}) ${String(n.body).replace(/\s+/g, ' ').slice(0, 160)}`).join('\n');

  const { data: prevRows } = await db.from('jibun_portrait').select('body,created_at').eq('scope', scope).order('created_at', { ascending: false }).limit(1);
  const prev = prevRows && prevRows[0];
  // deno-lint-ignore no-explicit-any
  const prevText = prev ? `一言: ${prev.body.one_line}\n` + (prev.body.story || []).map((x: any) => `${x.label}: ${x.text}`).join('\n') : '';

  const prompt = [
    prof && `■ 本人の現在地(本人が書いた)\n${prof}`,
    `■ 今の気づき(# のあとが refs に使うid。[テーマ/種類/確からしさ])\n${insList}`,
    talks && `■ 話した記録(新しい順)\n${talks}`,
    epList && `■ 経験(エピソード)\n${epList}`,
    memos && `■ 日々のメモ(思考メモ・新しい順。補助材料)\n${memos}`,
    prevText && `■ 前の版(${String(prev.created_at).slice(0, 10)})\n${prevText}`,
  ].filter(Boolean).join('\n\n');

  const o = await callGeminiRaw(prompt, career ? PORTRAIT_CAREER : PORTRAIT_WHOLE, 0.4);
  if (!o || typeof o !== 'object' || !s(o.one_line) || !Array.isArray(o.story) || !o.story.length) return { error: 'ai failed' };

  // 形をそろえる(余計なもの・存在しないidは落とす)
  const known = new Set(ins.map((i) => String(i.id).slice(0, 6)));
  const refs = (v: unknown) => (Array.isArray(v) ? v.map((x) => s(x).replace('#', '').toLowerCase()).filter((x) => known.has(x)).slice(0, 4) : []);
  // deno-lint-ignore no-explicit-any
  const arr = (v: unknown, n: number, f: (x: any) => any) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').map(f).slice(0, n) : []);
  const body: Rec = {
    one_line: s(o.one_line).slice(0, 60),
    one_line_note: s(o.one_line_note),
    story: arr(o.story, 6, (x) => ({ label: s(x.label).slice(0, 20), text: s(x.text), refs: refs(x.refs) })).filter((x) => x.text),
    strengths: arr(o.strengths, 3, (x) => ({ name: s(x.name).slice(0, 20), text: s(x.text), episode: s(x.episode), refs: refs(x.refs) })).filter((x) => x.name || x.text),
    cautions: arr(o.cautions, 2, (x) => ({ name: s(x.name).slice(0, 20), text: s(x.text), refs: refs(x.refs) })).filter((x) => x.text),
    tensions: arr(o.tensions, 2, (x) => ({ text: s(x.text), question: s(x.question) })).filter((x) => x.text),
    gaps: arr(o.gaps, 3, (x) => ({ text: s(x.text), question: s(x.question) })).filter((x) => x.text),
    change: prev ? s(o.change) : '',
  };
  if (career) {
    body.axis = arr(o.axis, 3, (x) => ({ name: s(x.name).slice(0, 30), why: s(x.why) })).filter((x) => x.name);
    const sk = o.shukatsu && typeof o.shukatsu === 'object' ? o.shukatsu : {};
    const list = (v: unknown, n: number) => (Array.isArray(v) ? v.map(s).filter(Boolean).slice(0, n) : []);
    body.shukatsu = { pr: s(sk.pr), gakuchika: list(sk.gakuchika, 3), motive: s(sk.motive), interview: list(sk.interview, 3) };
  } else {
    body.values = arr(o.values, 3, (x) => ({ name: s(x.name).slice(0, 30), why: s(x.why) })).filter((x) => x.name);
  }
  const { data: saved, error } = await db.from('jibun_portrait').insert({ scope, body, basis_count: ins.length }).select('id,scope,body,basis_count,created_at').single();
  if (error) return { error: 'save failed' };
  return { portrait: saved };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'post only' }, 405);
  let body: { key?: string; text?: string; mode?: string; scope?: string } = {};
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad json' }, 400);
  }
  const suggest = body.mode === 'suggest';
  const portrait = body.mode === 'portrait';
  const text = s(body.text);
  if (!suggest && !portrait && text.length < 30) return json({ error: 'too short' }, 400);
  if (text.length > 40000) return json({ error: 'too long' }, 400);

  // 合言葉の確認と、いまの気づき・問いの取り出し(どちらも jibun_api の load を通す)
  const { data, error } = await db.rpc('jibun_api', { p_key: body.key || '', p_action: 'load', p_args: {} });
  if (error || !data) return json({ error: 'bad key' }, 401);

  if (portrait) {
    // deno-lint-ignore no-explicit-any
    const scope = (body as any).scope === 'whole' ? 'whole' : 'career';
    const r = await buildPortrait(data, scope);
    if (r.error) return json({ error: r.error }, r.error === 'too few' ? 400 : 502);
    return json(r);
  }

  // deno-lint-ignore no-explicit-any
  const insights: any[] = (data.insights || []).filter((i: any) => i.status === '今の考え' || i.status === '未解決').slice(0, 140);
  // deno-lint-ignore no-explicit-any
  const questions: any[] = (data.questions || []).filter((q: any) => q.status !== '違和感');
  const insList = insights.map((i) => `#${String(i.id).slice(0, 6)} [${i.theme}/${i.kind}] ${i.statement}`).join('\n');
  const qList = questions.map((q) => `#${String(q.id).slice(0, 6)} [${q.theme}] ${q.question}`).join('\n');
  const prompt = `■ いまの気づき一覧(# のあとが ref に使うid)\n${insList || '(まだなし)'}\n\n■ 問い一覧(# のあとが question_id に使うid)\n${qList || '(まだなし)'}\n\n■ 整理してほしい文章\n${text}`;

  if (suggest) {
    // deno-lint-ignore no-explicit-any
    const talks = (data.talks || []).slice(0, 25).map((t: any) =>
      `- [${t.theme}] ${[t.title, t.hypothesis || t.headline, t.evidence || t.new_material, t.counter, t.next_question].filter(Boolean).join(' / ')}`).join('\n');
    // deno-lint-ignore no-explicit-any
    const catches = (data.questions || []).filter((q: any) => q.status === '違和感').map((q: any) => `- ${q.question}`).join('\n');
    const got = await callGemini(
      `■ 今の考え\n${insList || '(まだなし)'}\n\n■ 話した記録\n${talks || '(まだなし)'}\n\n■ 違和感メモ\n${catches || '(なし)'}\n\n■ すでにある問い\n${qList}`,
      SUGGEST, 'suggestions');
    if (!got) return json({ error: 'ai failed' }, 502);
    const have = new Set(questions.map((q) => s(q.question)));
    return json({
      suggestions: got.map((x) => ({ question: s(x.question), theme: THEMES.includes(s(x.theme)) ? s(x.theme) : '人生観', why: s(x.why) }))
        .filter((x) => x.question && !have.has(x.question)).slice(0, 4),
    });
  }

  const recs = await callGemini(prompt);
  if (!recs) return json({ error: 'ai failed' }, 502);

  const qByShort = new Map(questions.map((q) => [String(q.id).slice(0, 6), q]));
  const iByShort = new Map(insights.map((i) => [String(i.id).slice(0, 6), i]));
  const out = recs.slice(0, 6).map((r) => {
    const q = qByShort.get(s(r.question_id).replace('#', '').toLowerCase());
    const status = s(r.status) === '途中' ? '途中' : '完了';
    const theme = THEMES.includes(s(r.theme)) ? s(r.theme) : '';
    const ins = (Array.isArray(r.insights) ? r.insights : []).map((x: Rec) => {
      const opw = s(x.op);
      const op = opw === 'same' || opw === 'changed' || opw === 'withdrawn' ? opw : 'new';
      const ref = s(x.ref).replace('#', '').toLowerCase();
      const kind = KINDS.includes(s(x.kind)) ? s(x.kind) : '';
      if (op !== 'new' && !iByShort.has(ref)) {
        // 一覧に無い id を指していたら、新しい気づきとして扱う(文があれば)
        return s(x.statement) ? { op: 'new', ref: '', kind, statement: s(x.statement), note: '' } : null;
      }
      if (op === 'same' || op === 'withdrawn') return { op, ref, strong: x.strong === true, note: s(x.note) };
      if (!s(x.statement)) return null;
      return { op, ref: op === 'changed' ? ref : '', kind, statement: s(x.statement), note: s(x.note) };
    }).filter(Boolean);
    const strArr = (v: unknown, n: number) => (Array.isArray(v) ? v.map(s).filter(Boolean).slice(0, n) : []);
    const next = s(r.next);
    return {
      talked_on: (s(r.date).match(/\d{4}-\d{2}-\d{2}/) || [''])[0],
      question: q ? q.question : s(r.question),
      question_id: q ? q.id : '',
      theme: q ? q.theme : theme,
      status,
      answered: status === '完了' && r.answered === true,
      headline: s(r.headline).slice(0, 80),
      hypothesis: s(r.hypothesis).slice(0, 120),
      certainty: s(r.hypothesis) ? (s(r.evidence) ? Math.min(3, Math.max(1, Number(r.certainty) || 1)) : 1) : null,
      evidence: s(r.evidence),
      counter: s(r.counter),
      summary: s(r.summary),
      quotes: strArr(r.quotes, 5).map((x) => x.replace(/^[「]|[」]$/g, '')),
      topics: strArr(r.topics, 6),
      new_material: s(r.new_material),
      next_question: status === '完了' ? next : '',
      resume_note: status === '途中' ? next : '',
      insights: ins,
      new_questions: strArr(r.new_questions, 4),
      from_ai: true,
    };
  }).filter((r) => r.headline || r.summary);
  if (!out.length) return json({ error: 'ai failed' }, 502);
  return json({ records: out });
});
