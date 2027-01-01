// 確認用の見本データ。本物のクラウドへは1回も送らない(supabase への通信と接続をすべて差し替える)
(function () {
  var q = new URLSearchParams(location.search);
  if (q.has('fx')) localStorage.setItem('fx', q.get('fx'));
  var mode = localStorage.getItem('fx') || '';
  var has = function (m) { return mode.split(',').indexOf(m) >= 0; };
  window.__slow = has('slow') ? 600000 : 0;
  if (!has('nokey') && !localStorage.getItem('jibun-note:key')) localStorage.setItem('jibun-note:key', 'sample-key');
  if (has('nokey')) localStorage.removeItem('jibun-note:key');
  if (localStorage.getItem('fx-init') !== '1') { localStorage.setItem('fx-init', '1'); localStorage.setItem('shikou-memo:quickOpen', '0'); }
  window.WebSocket = function () { this.readyState = 0; this.send = this.close = this.addEventListener = function () {}; };
  window.WebSocket.OPEN = 1;
  var p2 = function (n) { return String(n).padStart(2, '0'); };
  var day = function (ago) { var d = new Date(); d.setDate(d.getDate() - ago); return d; };
  var key = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  var tags = [['日記', 'coral'], ['内省', 'blue'], ['仕事', 'green'], ['心がけ', 'lavender'], ['疑問', 'olive'], ['発見', 'teal'], ['アイデア', 'pink'], ['読書', 'sand']]
    .map(function (t, i) { return { id: 'tag' + i, name: t[0], colorKey: t[1], order: i, createdAt: '2026-09-01T00:00:00Z' }; });
  var long = '今日は朝から雨だったので、家で本を読みながら考えごとをしていた。前に書いた「続けられることは、始めるのが楽なこと」という話が、また別の形で出てきた気がする。道具をそろえるより、机に置きっぱなしにしておくほうが早い。\n\n夕方になって雨が上がったので、少し歩いた。歩いていると考えが1つにまとまってくる。帰ってきてすぐ書いたら、思ったより長くなった。明日もう一度読み返して、残すところだけ残す。\n次に試すのは、朝いちばんに10分だけ書くこと。';
  var texts = ['駅前のパン屋が新しくなっていた。', '人に説明すると、自分が分かっていない所が見つかる。', long, '集中が切れるのは、だいたい次にやることが決まっていないとき。先に1つだけ決めておく。', 'なぜ、夜になると急にやる気が出るのだろう? 昼に疲れていないからか、締め切りが近いからか。', '散歩の途中で思いついた: 一覧は「次に何をするか」が先頭にあればいい。', '本を読んで、https://example.com/article/12345 の話とつながった。', '今日は早く寝る。'];
  var notes = [];
  var n = 0;
  for (var a = 0; a < 95; a++) {
    var c = a === 0 ? 4 : a === 1 ? 0 : (a * 7) % 4 === 3 ? 0 : 1 + (a % 2);
    for (var i = 0; i < c; i++) {
      var d = day(a); d.setHours(8 + i * 2, (a * 13) % 60, 0, 0); if (a === 0) d.setHours(0, 5 + i * 7, 0, 0);
      var t = [tags[(n * 3) % 8].id]; if (n % 5 === 0) t.push(tags[(n + 2) % 8].id); if (n % 11 === 10) t = [];
      notes.push({ id: 'n' + n, body: texts[n % texts.length], dateKey: key(d), createdAt: d.toISOString(), updatedAt: d.toISOString(), tagIds: t });
      if (n % 9 === 4) notes[notes.length - 1].source = { app: 'from', kind: 'book', title: '', name: '考える本' };
      n++;
    }
  }
  var iso = function (ago) { return day(ago).toISOString(); }, k = function (ago) { return key(day(ago)); };
  var Q = function (id, question, theme, o) { return Object.assign({ id: id, question: question, theme: theme, status: 'ストック', pinned: false, times_talked: 0, certainty: 0, hypothesis: '', evidence: '', hypo_log: [], keywords: [], created_at: iso(20), last_talked: null, month_of: null }, o || {}); };
  var ym = k(0).slice(0, 7);
  var J = {
    questions: [
      Q('q1', 'どんなときに、時間を忘れて続けられるのか?', 'キャリア', { status: '今日', times_talked: 2, hypothesis: '手ごたえがすぐ返ってくるとき', evidence: '文化祭の準備で毎日工夫していた', certainty: 2, last_talked: k(3), hypo_log: [{ on: k(40), text: '人に喜ばれるとき', certainty: 1 }, { on: k(3), text: '手ごたえがすぐ返ってくるとき', certainty: 2 }] }),
      Q('q2', '人に頼るのが遅くなるのは、なぜ?', '人生観', { month_of: ym, times_talked: 1, last_talked: k(8) }),
      Q('q3', '断るのが苦手なのは、どんな相手のとき?', '日々の気持ち', { pinned: true, times_talked: 2, hypothesis: '期待されていると感じる相手', certainty: 1, last_talked: k(5) }),
      Q('q4', '一緒にいて楽な人の共通点は?', '恋愛・人間関係', { times_talked: 1, last_talked: k(12) }),
      Q('q5', '最近いちばん悔しかったことは?', '日々の気持ち'), Q('q6', '5年後、平日の朝に何をしていたい?', 'キャリア'), Q('q7', '大事にしてきた約束は?', '人生観'), Q('q8', '小さいころ好きだったことと、今のつながりは?', '人生観'), Q('q9', '褒められてうれしくなかった言葉は?', '日々の気持ち'), Q('q10', 'お金をかけてもいいと思えるものは?', '人生観'),
      Q('q11', 'どうして朝型に戻したいのか?', '日々の気持ち', { status: '決着', times_talked: 1, hypothesis: '一日の主導権を持ちたい', certainty: 3, last_talked: k(30) }),
      Q('q12', '引っ越したい理由は?', '人生観', { status: '保留' }),
      Q('q13', '会議で黙ってしまった', '日々の気持ち', { status: '違和感', created_at: iso(1) })],
    insights: ['手を動かすと考えが進む', '準備が9割だと思っている', '小さく試してから決める', '人の話を聞くと元気になる', '締め切りがあると動ける', '1人の時間が必要'].map(function (s, i) { return { id: 'abc' + i + 'ef-0000', statement: s, theme: ['キャリア', '人生観', 'キャリア', '恋愛・人間関係', 'キャリア', '日々の気持ち'][i], kind: ['強み', '価値観', '行動パターン', '価値観', '強み', '価値観'][i], status: '今の考え', confidence: 1 + i % 3, first_seen: i < 2 ? k(3) : k(60), last_confirmed: i < 2 ? k(3) : k(50), updated_at: iso(50), talk_ids: i < 2 ? ['t1'] : [] }; }),
    talks: [{ id: 't1', question_id: 'q1', title: 'どんなときに、時間を忘れて続けられるのか?', theme: 'キャリア', talked_on: k(0), status: '話した', headline: '手ごたえの速さがカギ', summary: '結果がすぐ見えると工夫が続く、という話をした。', quotes: ['すぐ返ってくると、もう1回やりたくなる'], evidence: '文化祭の準備', counter: '結果が遅くても続いたこともある', next_question: '手ごたえが遅い仕事では、どう続ける?', lens: '行動パターン' }],
    profile: [{ theme: 'キャリア', body: '大学3年。秋から就活を始めた。', updated_at: iso(90) }],
    portraits: [{ id: 'p1', scope: 'career', created_at: iso(2), basis_count: 6, body: { one_line: '小さく試して、続く形にする人', one_line_note: '手ごたえを早く返す工夫が得意。', story: [{ label: '原点', text: '文化祭の準備で、毎日少しずつ直すのが楽しかった。', refs: ['abc0ef'] }, { label: '身についたこと', text: 'まず試して、結果を見て直す。', refs: ['abc2ef', 'abc4ef'] }, { label: '強み', text: '続けられる形に変えるのがうまい。', refs: [] }], strengths: [{ name: '続く形にする力', text: '手間を減らして習慣にする。', episode: '毎朝の記録を1分で済む形に変えた', refs: ['abc2ef'] }, { name: '聞く力', text: '相手の困りごとを引き出す。', episode: '', refs: [] }], cautions: [{ name: '抱え込む', text: '頼るのが遅くなることがある。' }], axis: [{ name: '早く試せる', why: '手ごたえが返ってくるから。' }], shukatsu: { pr: '私は続く形に変えることが得意です。', motive: '〇〇の試し続ける姿勢に共感しました。', gakuchika: ['文化祭の準備'], interview: ['失敗した経験は?'] }, tensions: [{ text: '速さを大事にしつつ、準備も大事にしている。', question: '準備をやめて動くのはどんなとき?' }], gaps: [{ text: '失敗の話が少ない。', question: 'いちばん大きな失敗は?' }] } }],
    reports: [],
  };
  var ok = function (o) { return new Response(JSON.stringify(o), { status: 200, headers: { 'Content-Type': 'application/json' } }); };
  var real = window.fetch.bind(window);
  window.__calls = [];
  window.fetch = function (u, init) {
    var url = typeof u === 'string' ? u : u.url;
    if (url.indexOf('supabase.co') < 0) return real(u, init);
    var b = {}; try { b = JSON.parse(init.body); } catch (e) { /* なし */ }
    window.__calls.push(url.split('/').pop() + ':' + (b.p_action || (b.p_changes || []).length));
    if (has('offline')) return Promise.reject(new TypeError('offline'));
    if (/shikou_memo_sync/.test(url)) {
      if (b.p_since !== 0) return Promise.resolve(ok({ records: [], rev: 500, full: false }));
      var w = function (x, kind) { return { id: x.id, kind: kind, deleted: false, updatedAt: x.updatedAt || x.createdAt, rev: 1, data: x }; };
      return Promise.resolve(ok({ records: tags.map(function (t) { return w(t, 'tag'); }).concat(notes.map(function (x) { return w(x, 'note'); })), rev: 500, full: true }));
    }
    if (/jibun_api/.test(url)) {
      if (has('slow')) return new Promise(function () {});
      var a = b.p_args || {};
      if (b.p_action === 'load') return Promise.resolve(ok(JSON.parse(JSON.stringify(J))));
      if (b.p_action === 'update_question') { var x = J.questions.find(function (y) { return y.id === a.id; }); Object.assign(x, a); return Promise.resolve(ok(x)); }
      if (b.p_action === 'add_question') { var y = Q('qn' + Date.now(), a.question, a.theme, { status: a.status || 'ストック', created_at: new Date().toISOString() }); J.questions.unshift(y); return Promise.resolve(ok(y)); }
      if (b.p_action === 'review_insight') { var z = J.insights.find(function (y2) { return y2.id === a.id; }); z.last_confirmed = k(0); return Promise.resolve(ok({ ok: true })); }
      return Promise.resolve(ok({ ok: true }));
    }
    return Promise.resolve(ok({}));
  };
})();
