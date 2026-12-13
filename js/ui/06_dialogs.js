// 列島フロント（画面）：画面の切り替え（自動投資・ゲーム設定・終了画面・リプレイ・引き継ぎ）
'use strict';
/* ---- 画面の切り替え ---- */
// 自動投資：重視するもの（金額・最大兵力・均等）と残す金を選んで、一括で建てる
// 自動投資の設定はゲームごと（新しいゲーム・続きの読み込みで初期値に戻る）。防空基地は高いので初期は「建てない」
const AUTO_DEF = { mode: 'even', reserve: 0, fukai: false, sam: false, keep: false };
const autoSet = Object.assign({}, AUTO_DEF);
const resetAuto = () => Object.assign(autoSet, AUTO_DEF);
try { localStorage.removeItem('front_auto'); } catch (e) {}
function showAuto() {
  if (!st || st.spectator || st.over) { toast('自動投資は自分で戦っているときだけ使えます'); return; }
  const f = me(), modes = [['gold', '💰 金額（毎秒の収入）'], ['troops', '⚔ 最大兵力'], ['even', '⚖ 均等']], res = [0, 50000, 100000, 500000, 1000000, 5000000, 10000000, 50000000];   // v2.35：10M・50M を追加
  const box = overlay(`<h3>🏗 自動投資</h3>
    <div class="small dim">いちばん効く所から順に、都市・工場・港（と防空基地）をまとめて建てます（集積ボーナスも計算に入れる）。今の金：💰${kfmt(f.gold)}</div>
    <h4>重視するもの</h4><div class="chips">${modes.map(([k, l]) => `<button data-am="${k}" class="${autoSet.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <h4>残す金</h4><div class="chips">${res.map(v => `<button data-ar="${v}" class="${autoSet.reserve === v ? 'on' : ''}">${v ? '💰' + kfmt(v) : '残さない'}</button>`).join('')}</div>
    ${st.fukai ? `<h4>腐海対策</h4><div class="chips"><button data-af="0" class="${!autoSet.fukai ? 'on' : ''}">ふつうに建てる</button><button data-af="1" class="${autoSet.fukai ? 'on' : ''}">🍄 未建築の荒廃地を優先</button></div>
    <div class="small dim">オンにすると、建物のない荒廃地（腐海の発生源になる）を荒廃度の高い所から先に建てます。建物があれば、そこから腐海が生まれることはありません（隣から飲み込まれる侵食は止まりません）。</div>` : ''}
    <h4>防空基地</h4><div class="chips"><button data-as="1" class="${autoSet.sam === true ? 'on' : ''}">📡 建てる</button><button data-as="0" class="${autoSet.sam === false ? 'on' : ''}">建てない</button></div>
    <div class="small dim">重要な地域（収入・兵力の大きい地域、首都、ミサイル基地）をなるべく多く守備範囲に入れられる位置に建てます。ひととおり覆えたら、特に重要な地域から二重目の防空網を重ねます（1基は撃つと装填に20秒かかるので、重ねると続けざまのミサイルに強くなります）。ほかの建物と効き目を比べて、割に合うときだけ建てます。</div>
    <h4>続けるか</h4><div class="chips"><button data-ak="0" class="${!autoSet.keep ? 'on' : ''}">今回だけ</button><button data-ak="1" class="${autoSet.keep ? 'on' : ''}">🔁 建設が終わるたびに続ける</button></div>
    <div class="small dim">1つの地域では同時に1件しか建てられないので、一括でも「建設中でない地域の数」までになります。続ける設定なら、建て終わるたびに残りを自動で建てます。</div>
    <div class="small" style="margin-top:6px">金額で指定：<input id="arIn" type="number" min="0" step="1000" value="${autoSet.reserve}" style="width:110px;font:inherit;background:#0f1522;color:inherit;border:1px solid #26324a;border-radius:6px;padding:4px"></div>`,
    [{ label: '一括で建てる', primary: true, fn: runAuto }, { label: 'やめる' }], true);
  const saveSet = () => {};
  box.querySelectorAll('[data-am]').forEach(b => b.onclick = () => { autoSet.mode = b.dataset.am; saveSet(); showAuto(); });
  box.querySelectorAll('[data-ar]').forEach(b => b.onclick = () => { autoSet.reserve = +b.dataset.ar; saveSet(); showAuto(); });
  box.querySelectorAll('[data-af]').forEach(b => b.onclick = () => { autoSet.fukai = b.dataset.af === '1'; saveSet(); showAuto(); });
  box.querySelectorAll('[data-as]').forEach(b => b.onclick = () => { autoSet.sam = b.dataset.as === '1'; saveSet(); showAuto(); });
  box.querySelectorAll('[data-ak]').forEach(b => b.onclick = () => { autoSet.keep = b.dataset.ak === '1'; saveSet(); showAuto(); });
  box.querySelector('#arIn').onchange = e => { autoSet.reserve = Math.max(0, Math.round(+e.target.value || 0)); saveSet(); };
}
function runAuto() {
  const f = me(), g0 = f.gold, done = Fr.autoInvest(st, f.id, autoSet.mode, autoSet.reserve, autoSet.fukai, autoSet.sam === true);
  if (!done.length) { toast(`建てられる所がありません（残す金💰${kfmt(autoSet.reserve)}を下回るか、上限に達しています）`); return; }
  const cnt = {}; done.forEach(([, k]) => { cnt[k] = (cnt[k] || 0) + 1; });
  toast(`🏗 ${Object.entries(cnt).map(([k, n]) => Fr.BUILD[k].icon + Fr.BUILD[k].name + '×' + n).join('・')}を建設開始（💰${kfmt(g0 - f.gold)}使用・残り💰${kfmt(f.gold)}）`);
  selKey = ''; renderSel(true);
}
function autoTick() {   // 続ける設定のとき、約1秒ごとに空いた地域へ建てる
  if (!autoSet.keep || !st || st.spectator || st.over || paused) return;
  if (Fr.autoInvest(st, me().id, autoSet.mode, autoSet.reserve, autoSet.fukai, autoSet.sam === true).length) { selKey = ''; }
}
let ovWas = null;   // 開いたままダイアログを作り直したとき（自動投資の項目を切り替えたときなど）も、最初に開く前の一時停止の状態を覚えておく（v2.27）
function overlay(html, buttons, keep) {   // keep：閉じたら開く前の一時停止の状態に戻す（ゲーム中に開くダイアログ用、v2.20）
  const el = $('#overlay'), was = el.style.display === 'flex' && ovWas !== null ? ovWas : paused; ovWas = was; paused = true;
  $('#ovbox').innerHTML = html + `<div class="btns" style="margin-top:12px">${buttons.map((b, i) => `<button data-ov="${i}" class="${b.primary ? 'primary' : ''}">${b.label}</button>`).join('')}</div>`;
  el.style.display = 'flex'; $('#ovbox').scrollTop = 0;
  buttons.forEach((b, i) => { $(`[data-ov="${i}"]`).onclick = () => { el.style.display = 'none'; ovWas = null; if (st && !st.over) paused = keep ? was : false; if (b.fn) b.fn(); renderTop(); }; });
  return $('#ovbox');
}
function showSetup() {
  const keepScroll = $('#overlay').style.display === 'flex' && $('#ovbox').querySelector('[data-mp]') ? $('#ovbox').scrollTop : 0;
  if (!J.world || J.space) { setup.mwar = false; setup.mu = false; setup.atl = false; }   // ミサイル合戦・ムー・アトランティスは全世界版だけ
  const worldOnly = !!J.world && !J.space && (setup.mwar || setup.mu || setup.atl);   // この3つのモードでは、マップは「全世界」だけ
  if (worldOnly) setup.map = 'world';
  if (setup.map !== 'all' || setup.scenario) { setup.korea = false; setup.sakhalin = false; setup.china = false; setup.taiwan = false; }
  if (!J.world || setup.map !== 'world' || setup.scenario || setup.vsFukai || setup.mwar || setup.mu || setup.atl) { setup.muExt = false; setup.atExt = false; }
  if (!muUnlocked()) setup.muExt = false;
  if (!atlUnlocked()) setup.atExt = false;
  const SC = setup.map === 'all' && setup.scenario ? Fr.SCENARIOS[setup.scenario] : null;
  if (J.space && setup.scenario !== 'frontline') setup.scenario = '';   // 太陽系のモードは「通常」か「陣営（三つ巴）」だけ
  const defs = Fr.factionDefs(J, setup);
  if (J.space && !defs.some(d => d.key === setup.playerKey)) setup.playerKey = (defs.find(d => d.key === 'wEAR') || defs[0]).key;   // 地球連邦（陣営モードでは地球連合軍）
  if (!defs.some(d => d.key === setup.playerKey)) setup.playerKey = J.world ? (defs.some(d => d.key === 'wJPN') ? 'wJPN' : (defs.find(d => /^h\d\d:JP$/.test(d.key)) || defs.slice().sort((a, b) => (b.pop ?? J.prefs[b.prefs[0] - 1].pop) - (a.pop ?? J.prefs[a.prefs[0] - 1].pop))[0]).key) : setup.map === 'region' ? 'g:関東' : SC ? Fr.scenarioKey(setup.scenario, SC.groups[SC.def]) : 'p13';
  const by = {}; defs.forEach(d => (by[d.group] = by[d.group] || []).push(d));
  const rest = () => (J.world && !J.space && !setup.vsFukai ? `<h4>腐海</h4><div class="chips"><button data-fuk="1" class="${setup.fukai !== false ? 'on' : ''}">🍄 腐海あり</button><button data-fuk="0" class="${setup.fukai === false ? 'on' : ''}">なし</button></div><div class="small dim">荒廃度90%以上で建物のない土地が、荒廃した土地（50%以上）と隣り合うと、カウントダウンのあとに腐海が生まれ、荒廃した土地を飲み込みます（飲まれた地域は人口と経済が0に）。大きく育った腐海は荒廃していない土地にも進軍します。腐海は時間では弱りません。一度飲まれた土地は、取り返しても勝利条件の地域数に数えません。🍄腐海ミサイルも使えます。順位や勝利条件の地域数には数えません。</div>` : '') + `<h4>外交</h4><div class="chips"><button data-np="0" class="${!setup.noPact ? 'on' : ''}">🤝 不可侵条約あり</button><button data-np="1" class="${setup.noPact ? 'on' : ''}">なし（全員が敵）</button></div>
    <h4>CPUの強さ</h4><div class="chips">${Object.entries(Fr.DIFF).map(([k, d]) => `<button data-d="${k}" class="${setup.difficulty === k ? 'on' : ''}">${d.name}</button>`).join('')}</div>
    <div class="small dim">${(() => { const d = Fr.DIFF[setup.difficulty] || Fr.DIFF.normal; return `CPUは${d.think[0]}〜${d.think[1]}秒ごとに考え、1回に${d.acts >= 99 ? '何でも' : d.acts + 'つまで'}行動。状況に気づくのに${d.delay}秒遅れる。${d.pick.length > 1 ? `最善でない相手を選ぶこともある（${Math.round((1 - d.pick[0]) * 100)}%）。` : ''}${d.grace ? `開始${d.grace / 60}分はあなたを狙わない。` : ''}CPUの収入×${d.inc}。戦歴ポイント×${Fr.DIFF_PTS[setup.difficulty]}`; })()}</div>
    <h4>遊び方</h4><div class="chips"><button data-sp0="0" class="${!setup.spectator ? 'on' : ''}">⚔ 自分で戦う</button><button data-sp0="1" class="${setup.spectator ? 'on' : ''}">👁 観戦（全勢力CPU）</button></div>
    ${setup.spectator ? '' : `<h4>引き継ぎ（強化）<span class="small dim">　戦歴ポイント <b>${meta.points}</b>pt</span></h4>
      <div class="small dim">戦歴ポイントで各項目の上限レベルを上げ（Lv n にするのに 20×n pt）、ゲーム開始時は上限までの好きなレベルを選べます。ポイントは最大版図×2＋倒した勢力×5＋勝利150、難しさの倍率つき。強化を使わないほど上乗せ（全部Lv0で×1.5〜全部最大で×1.0）。</div>
      <div class="small">このゲームのポイント倍率：マップ×${mapMulOf()}・勢力（${esc((defs.find(d => d.key === setup.playerKey) || {}).short || '')}）×${facMulOf()}・強化×${perkBonusOf().toFixed(2)}${(setup.perks.earn || 0) ? `・獲得+${Math.min(setup.perks.earn, perkMaxOf('earn')) * 2.5}%` : ''}</div>
      <div class="chips" style="margin-top:6px"><button data-pall="max">⬆ 全項目を最大レベルにする</button><button data-pall="0">⬇ 全項目をLv0にする</button></div>
      <div class="perks">${Object.entries(Fr.PERKS).map(([k, d]) => { const mx = perkMaxOf(k), cur = Math.min(setup.perks[k] || 0, mx), nx = mx + 1; return `<div class="pk"><div><span class="dim small">${esc(d.group)}</span> <b>${esc(d.name)}</b><br><span class="small">${esc(d.fmt(cur))}</span></div>
        <div class="row" style="align-items:center"><span class="small">Lv <button data-pl="${k}:-1" ${cur > 0 ? '' : 'disabled'}>−</button> <b>${cur}</b> <button data-pl="${k}:1" ${cur < mx ? '' : 'disabled'}>＋</button> <span class="dim">／上限${mx}</span></span>
        <button data-pu="${k}" ${meta.points >= Fr.perkCost(nx) ? '' : 'disabled'}>上限+1（${Fr.perkCost(nx)}pt）</button></div></div>`; }).join('')}</div>`}
    ${setup.spectator ? '' : `<h4>自国の色</h4><div class="chips">${['#5aa9e6', '#e6194b', '#3cb44b', '#ffe119', '#f58231', '#911eb4', '#f032e6', '#46f0f0'].map(c => `<button data-pcol="${c}" style="min-width:34px;background:${c};border:${(setup.playerColor || '#5aa9e6').toLowerCase() === c ? '3px solid #fff' : '1px solid #888'}">&nbsp;</button>`).join('')}<input type="color" id="pcolIn" value="${setup.playerColor || '#5aa9e6'}" style="height:34px;width:46px" title="好きな色"></div><div class="small dim">地図であなたの国を塗る色（近い色はほかの勢力に使いません）。</div>`}
    ${setup.spectator ? '' : `<h4>勢力</h4>${Object.entries(by).map(([g, ds]) => `<div class="small dim" style="margin-top:6px">${esc(g)}</div><div class="chips">${ds.map(d => `<button data-fk="${d.key}" class="${setup.playerKey === d.key ? 'on' : ''}">${esc(d.short)}${setup.spectator ? '' : trophyOf(setup, d.key)}${(() => { const m = facMulFor(d.key); return m != null && !setup.spectator ? `<small> ×${m}</small>` : ''; })()}</button>`).join('')}</div>`).join('')}`}`;
  const modeSw = dailyHtml() + (window.FRONT_MODE ? `<div class="chips"><button data-mode="jp" class="${J.world ? '' : 'on'}">🗾 日本列島・東アジア</button><button data-mode="world" class="${J.world && !J.space ? 'on' : ''}">🌍 全世界</button><button data-mode="space" class="${J.space ? 'on' : ''}">🚀 太陽系</button></div><div class="small dim">戦歴ポイントと引き継ぎは共通です（切り替えると読み込み直します。途中のゲームは地図ごとに別々に残ります）。</div>` : '');
  const wm = J.world && J.maps.find(m => m[0] === setup.map), wsc = wm && wm[2].length >= 2 && setup.map !== 'eurasia';   // v2.25：ユーラシアには「開始の配置」の選択はない
  const box = overlay(J.space ? modeSw + `<h2>太陽系フロント</h2>
    <p class="small">遠い未来の太陽系。勢力は星ごとに1つ（地球連邦・火星帝国・水星採掘公社…）。星は公転していて、星どうしの距離（＝兵が着くまでの時間）は刻々と変わります。攻撃に出す割合を決めて、敵の地域をタップするだけ。全プロビの8割を取れば勝ち。</p>
    <h4>モード</h4><div class="chips"><button data-sc="" class="${setup.scenario !== 'frontline' ? 'on' : ''}">🚀 通常（星ごとに1勢力）</button><button data-sc="frontline" class="${setup.scenario === 'frontline' ? 'on' : ''}">⚔ 陣営（三つ巴）</button></div>
    <div class="small dim">${setup.scenario === 'frontline' ? esc(Fr.WORLD_SC.frontline.text) + '。戦力比は 連合：革命：同盟 ＝ 5：4：1。要塞は最初から防衛拠点が3段で、首都（根拠地）になります。' : '冥王星・カロンの冥王星連邦（水星と同規模）も加わって10勢力。'}</div>
    <div class="small dim">${esc(J.source || '')}</div>` + rest() : J.world ? modeSw + `<h2>世界フロント</h2>
    <p class="small">列島フロントの世界地図版。国ごとに1つの勢力で、兵力は国全体で1つ。攻撃に出す割合を決めて、敵の地域をタップするだけ。地域に都市・工場・港・防衛拠点を建てて国を育てます。全地域の8割を取れば勝ち。地図は左右がつながっています。</p>
    <h4>モード</h4><div class="chips"><button data-vs="0" class="${!setup.vsFukai && !setup.mwar && !setup.mu && !setup.atl ? 'on' : ''}">⚔ 通常</button><button data-vs="1" class="${setup.vsFukai ? 'on' : ''}">🍄 VS腐海</button><button data-vs="2" class="${setup.mwar && !setup.vsFukai ? 'on' : ''}">🚀 ミサイル合戦（冷戦）</button><button data-vs="3" class="${setup.mu && !setup.atl && !setup.vsFukai && !setup.mwar ? 'on' : ''}">🌊 VSムー大陸</button><button data-vs="4" class="${setup.atl && !setup.mu && !setup.vsFukai && !setup.mwar ? 'on' : ''}">🔱 VSアトランティス</button><button data-vs="5" class="${setup.atl && setup.mu && !setup.vsFukai && !setup.mwar ? 'on' : ''}">🌊🔱 二正面（ムー＆アトランティス）</button></div>
    <div class="small dim">${(setup.atl || setup.mu) && !setup.vsFukai && !setup.mwar && setup.atl ? `全世界マップ。${(Fr.MU.T[setup.difficulty] ?? Fr.MU.T.normal) > 0 ? `最初は、ふつうの世界の戦い。${Math.round((Fr.MU.T[setup.difficulty] ?? Fr.MU.T.normal) / 60)}分たつと、` : 'ゲームが始まるとすぐに、'}${setup.mu ? '太平洋のムー大陸と大西洋のアトランティスが同時に' : '大西洋に、十人の王が治めるアトランティスが'}突如浮上し、全世界に宣戦布告します${(Fr.MU.T[setup.difficulty] ?? Fr.MU.T.normal) > 0 ? `（その${Fr.MU.warn}秒前に前兆）` : ''}。アトランティスは十王の十か国の同盟（なるべく同じ相手を狙う）、王都ポセイドニアは同心円の三重の環の中心にあり、外の環から順に取らないと届きません。${setup.mu ? 'この二正面では、アトランティスは十王の連合ではなく大陸ぜんたいで1つの国家になり、ムー（1国・232地域）と合わせて、同じ「古代帝国連合」として二正面から攻めてきます。' : ''}浮上した瞬間、古代帝国以外のすべての国が「人類連合」の同盟になり、古代帝国とは条約を結べません。勝ち：${setup.mu ? '両方の王都（ラ・ムーとポセイドニア）を取って、両方の大陸を沈める' : '王都ポセイドニアを取る（ミサイルで焼いただけではだめ。王都は結界に守られています）'}。負け：自国が滅ぶか、古代帝国が世界の${Math.round(Fr.MU.lose * 100)}%を支配する。強さと浮上の早さは難しさで変わります。` : setup.mu && !setup.vsFukai && !setup.mwar ? `全世界マップ。${(Fr.MU.T[setup.difficulty] ?? Fr.MU.T.normal) > 0 ? `最初は、ふつうの世界の戦い。${Math.round((Fr.MU.T[setup.difficulty] ?? Fr.MU.T.normal) / 60)}分たつと、` : 'ゲームが始まるとすぐに、'}太平洋に超絶国力のムー大陸が突如浮上し、全世界に宣戦布告します${(Fr.MU.T[setup.difficulty] ?? Fr.MU.T.normal) > 0 ? `（その${Fr.MU.warn}秒前に前兆）` : ''}。浮上した瞬間、ムー以外のすべての国が「人類連合」の同盟になり（国どうしの戦いはやみ、ムーを大勢で攻める）、ムーとは条約を結べません。勝ち：王都ラ・ムーを取れば（ミサイルで焼いただけではだめ）、ムー大陸は海に沈みます。負け：自国が滅ぶか、ムーが世界の${Math.round(Fr.MU.lose * 100)}%を支配する。ムーの強さと浮上の早さは難しさで変わります。` : setup.mwar && !setup.vsFukai ? `全世界マップ（1962年の国境）。西側と東側の二大同盟（ほかの国は中立国）。同盟国どうしは戦えず、なるべく同じ相手を狙う。全面戦争（DEFCON 1）になるまで、西側と東側の国どうしは陸で戦えず条約も結べない。争う手段はミサイルと、中立国の取り合い（代理戦争）。ミサイルと基地は${Math.round(Fr.MW.cost * 100)}%の値段で、装填も速い。陣営どうしでミサイルを撃つと緊張がたまり、DEFCON が 5→1 と上がる（時間で下がる）。DEFCON 2 で戦略核が解禁、DEFCON 1 で全面戦争（戻らない）。戦略核を撃ち込まれた CPU は必ず撃ち返す。${Math.round(Fr.MW.T / 60)}分たった時点で影響力（地域の割合＋収入の割合）がいちばん大きい勢力の勝ち。` : setup.vsFukai ? `国どうしは戦わず（攻撃・ミサイルの撃ち合いなし）、人類で腐海と戦います。最初から、陸続きのまとまった地域（大陸の一部など。陸地の${Math.round(Fr.VS.sink.easy * 100)}〜${Math.round(Fr.VS.sink.veryhard * 100)}%、強さで変わる）が国ごとまるごと腐海に沈んだ状態で始まります（沈んだ国は最初からいません）。そのあと、腐海の海岸線から波が押し寄せます。腐海から取り返した土地がそのまま国の成長に。腐海を一掃すれば勝ち、自国が滅ぶか腐海が陸地の${Math.round(Fr.VS.lose * 100)}%を覆えば負け。🌿浄化ミサイル（腐海を弱めながら焼け野原に戻す）が使えます。` : 'ふつうの対戦。'}</div>
    <h4>マップ</h4><div class="chips">${J.maps.map(m => `<button data-mp="${m[0]}" class="${setup.map === m[0] ? 'on' : ''}" ${worldOnly && m[0] !== 'world' ? 'disabled' : ''}>${esc(m[1])}<br><small>${Fr.factionDefs(J, { map: m[0] }).length}か国${m[0] === 'world' ? '（重い）' : ''}</small></button>`).join('')}</div>${worldOnly ? '<div class="small dim">ミサイル合戦・ムー・アトランティスは、全世界マップだけで遊べます。</div>' : ''}
    ${wsc && !setup.vsFukai && !setup.mwar && !setup.mu && !setup.atl ? (() => {   // 開始の配置：各国・大陸ごと、全世界マップでは陣営シナリオも（v2.21）
      const wsOK = setup.map === 'world', cur = setup.scenario === 'continents' || (wsOK && Fr.WORLD_SC[setup.scenario]) ? setup.scenario : '';
      const WS = cur && cur !== 'continents' ? Fr.WORLD_SC[cur] : null;
      return `<h4>開始の配置</h4><div class="chips"><button data-sc="" class="${!cur ? 'on' : ''}">各国（通常）</button><button data-sc="continents" class="${cur === 'continents' ? 'on' : ''}">🌐 大陸ごと（${wm[2].length}勢力）</button>${wsOK ? Object.entries(Fr.WORLD_SC).filter(([k, v]) => !v.hidden).map(([k, v]) => `<button data-sc="${k}" class="${cur === k ? 'on' : ''}">${esc(v.name)}</button>`).join('') : ''}</div>
    ${WS && !WS.hist ? `<div class="chips" style="margin-top:5px"><button data-wsh="0" class="${!setup.wsHist ? 'on' : ''}">⚖ バランス<br><small>弱い陣営に国力補正</small></button><button data-wsh="1" class="${setup.wsHist ? 'on' : ''}">📜 史実<br><small>補正なし・国の力そのまま</small></button></div>` : ''}
    <div class="small dim">${cur === 'continents' ? '大陸ごとに1つの勢力（' + wm[2].map(c => Fr.CONT_JA[c]).join('・') + '）。ロシアなど大陸をまたぐ国は地域ごとに分かれます。全地域の8割を取れば勝ち（最初から大きい勢力は、最初の地域＋全体の2割まで）。' : WS ? esc(WS.text) + `。陣営：${WS.groups.map(g => esc(g[0]) + (!WS.hist && !setup.wsHist && g[3] && g[3] !== 1 ? `（国力×${g[3]}）` : '')).join('・')}。${WS.hist ? '同盟国どうしは戦わず、なるべく同じ相手を攻めます。国力補正はなし（史実：陣営の大きさの差がそのまま出ます）。勝利条件は同盟ぜんたいで数えます（同盟の地域の合計が全地域の8割、または最初の地域＋全体の2割）。' : (setup.wsHist ? '史実：国力補正なし。陣営の大きさの差がそのまま出ます。' : 'バランス：弱い陣営に国力補正をかけて、勝ち目をそろえています。') + '勝利条件はふつうと同じ（全地域の8割。最初から大きい陣営は、最初の地域＋全体の2割まで）。'}` : '国ごとに1つの勢力。'}${wsOK ? '' : '（陣営のシナリオは全世界マップだけ）'}</div>`; })() : ''}
    ${setup.map === 'world' && !setup.scenario && !setup.vsFukai && !setup.mwar && !setup.mu && !setup.atl ? `<h4>範囲（追加する地域）</h4><div class="chips"><button data-ext="mu" class="${setup.muExt ? 'on' : ''}" ${muUnlocked() ? '' : 'disabled'}>🌊 ムー大陸を加える${muUnlocked() ? '' : '（🔒 VSムー大陸をクリアで解放）'}</button><button data-ext="atl" class="${setup.atExt ? 'on' : ''}" ${atlUnlocked() ? '' : 'disabled'}>🔱 アトランティスを加える${atlUnlocked() ? '' : '（🔒 VSアトランティスをクリアで解放）'}</button></div><div class="small dim">どちらも別々に選べて、両方選ぶこともできます。太平洋にムー大陸（232地域）、大西洋にアトランティス（60地域）が最初からある世界になり、それぞれ大陸ぜんたいで1つの勢力（アトランティスは十王の連合）として、ふつうに行動します。勝ったあとの延長戦では、まだ入っていない方が一気に加わります。${muUnlocked() || atlUnlocked() ? '' : 'VSムー大陸／VSアトランティスで沈めると解放されます（二正面のクリアはどちらにも数えます）。'}</div>` : ''}
    <div class="small dim">${esc(J.source || '')}</div>` + rest() : modeSw + `<h2>列島フロント</h2>
    <p class="small">日本列島戦記の地図と経済で遊ぶ、リアルタイムの陣取り。兵力は国全体で1つ。攻撃に出す割合を決めて、敵の地域をタップするだけ。地域に都市・工場・港・防衛拠点を建てて国を育てます。全地域の8割を取れば勝ち。</p>
    <h4>マップ</h4><div class="chips">
      <button data-mp="all" class="${setup.map === 'all' ? 'on' : ''}">🗾 全国（都道府県）${extStar('all')}</button>
      <button data-mp="region" class="${setup.map === 'region' ? 'on' : ''}">🏯 地方区分（8地方＋ロシア）<br><small>サクッと遊べる</small></button>
      <button data-mp="kanto" class="${setup.map === 'kanto' ? 'on' : ''}">🗼 関東だけ（1都6県）<br><small>市区町村（政令市は区）・354地域</small></button></div>
    ${setup.map === 'all' ? `<h4>開始の配置（シナリオ）</h4><div class="chips"><button data-sc="" class="${!setup.scenario ? 'on' : ''}">47都道府県（通常）</button>${Object.entries(Fr.SCENARIOS).map(([k, v]) => `<button data-sc="${k}" class="${setup.scenario === k ? 'on' : ''}">${esc(v.name)}${extStar('all:' + k)}</button>`).join('')}</div>
    <div class="small dim">${SC ? esc(SC.text) + '。ほかのシナリオ勢力をすべて倒せば勝ち' + (SC.noRu ? '' : '（北方領土のロシアは数えない）') + '。勝った後は延長戦で' + (SC.korea ? '樺太・中国' : '樺太・朝鮮・中国') + 'を加えられる。' : '各都道府県が1つの勢力。全地域の8割を取れば勝ち。'}</div>` : ''}
    <h4>範囲（追加する地域）</h4><div class="chips">
      <button data-o="sakhalin" class="${setup.sakhalin ? 'on' : ''}" ${setup.map === 'all' && !SC ? '' : 'disabled'}>🧊 樺太・千島</button>
      <button data-o="korea" class="${setup.korea ? 'on' : ''}" ${setup.map === 'all' && !SC ? '' : 'disabled'}>🌏 朝鮮半島</button>
      <button data-o="china" class="${setup.china ? 'on' : ''}" ${setup.map === 'all' && !SC ? '' : 'disabled'}>🐉 中国・極東ロシア（重い）</button>
      <button data-o="taiwan" class="${setup.taiwan ? 'on' : ''}" ${setup.map === 'all' && !SC ? '' : 'disabled'}>🏝 台湾（県市ごと）</button></div>
    <div class="small dim">${SC ? 'シナリオでは範囲の追加はできません（勝った後の延長戦で加わります）。' : setup.map === 'all' ? '樺太・千島はロシアの領土に、朝鮮半島は韓国17＋北朝鮮、中国は省ごと＋香港の32勢力、台湾は22県市（40地域）が加わります。' : '範囲の追加は「🗾 全国」のときだけ選べます。'}</div>
${rest()}`,
    [{ label: '始める', primary: true, fn: startNew }].concat(st && !st.over ? [{ label: '続ける' }] : [], [{ label: '🔁 引き継ぎコード', fn: () => showCode(showSetup) }]));
  box.scrollTop = keepScroll;
  box.querySelectorAll('[data-pcol]').forEach(b => b.onclick = () => { setup.playerColor = b.dataset.pcol === '#5aa9e6' ? '' : b.dataset.pcol; savePColor(); showSetup(); });
  { const pi = box.querySelector('#pcolIn'); if (pi) pi.onchange = () => { setup.playerColor = pi.value; savePColor(); showSetup(); }; }
  box.querySelectorAll('[data-pall]').forEach(b => b.onclick = () => { for (const k in Fr.PERKS) setup.perks[k] = b.dataset.pall === 'max' ? perkMaxOf(k) : 0; savePerkSel(); showSetup(); });   // 一括：選ぶレベルを上限まで（ポイントは使わない）／すべて0
  box.querySelectorAll('[data-pl]').forEach(b => b.onclick = () => { const [k, d] = b.dataset.pl.split(':'); setup.perks[k] = Math.max(0, Math.min(perkMaxOf(k), (Math.min(setup.perks[k] || 0, perkMaxOf(k))) + +d)); savePerkSel(); showSetup(); });
  box.querySelectorAll('[data-pu]').forEach(b => b.onclick = () => { const k = b.dataset.pu, nx = perkMaxOf(k) + 1; if (meta.points < Fr.perkCost(nx)) return; meta.points -= Fr.perkCost(nx); meta.perks[k] = nx; setup.perks[k] = nx; saveMeta(); savePerkSel(); showSetup(); });
  box.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
    if (b.dataset.mode === window.FRONT_MODE) return;
    if (st && !st.over) save();
    try { localStorage.setItem('front_mode', b.dataset.mode); } catch (e) {}
    location.hash = b.dataset.mode; location.reload();
  });
  box.querySelectorAll('[data-mp]').forEach(b => b.onclick = () => { setup.map = b.dataset.mp; showSetup(); });
  box.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { setup.scenario = b.dataset.sc; showSetup(); });
  box.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { setup[b.dataset.o] = !setup[b.dataset.o]; showSetup(); });
  box.querySelectorAll('[data-vs]').forEach(b => b.onclick = () => { const v = b.dataset.vs, was = setup.mwar, wasAnc = setup.mu || setup.atl; setup.vsFukai = v === '1'; setup.mwar = v === '2'; setup.mu = v === '3' || v === '5'; setup.atl = v === '4' || v === '5'; if (setup.mwar && !was) { setup.map = 'world'; setup.fukai = false; } if ((setup.mu || setup.atl) && !wasAnc) setup.map = 'world'; showSetup(); });
  box.querySelectorAll('[data-ext]').forEach(b => b.onclick = () => { const v = b.dataset.ext; if (v === 'mu') setup.muExt = !setup.muExt; else setup.atExt = !setup.atExt; showSetup(); });   // ミサイル合戦は全世界マップ・腐海なしから
  box.querySelectorAll('[data-wsh]').forEach(b => b.onclick = () => { setup.wsHist = b.dataset.wsh === '1'; showSetup(); });
  box.querySelectorAll('[data-fuk]').forEach(b => b.onclick = () => { setup.fukai = b.dataset.fuk === '1'; showSetup(); });
  box.querySelectorAll('[data-np]').forEach(b => b.onclick = () => { setup.noPact = b.dataset.np === '1'; showSetup(); });
  box.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { setup.difficulty = b.dataset.d; showSetup(); });
  box.querySelectorAll('[data-sp0]').forEach(b => b.onclick = () => { setup.spectator = b.dataset.sp0 === '1'; showSetup(); });
  box.querySelectorAll('[data-fk]').forEach(b => b.onclick = () => { setup.playerKey = b.dataset.fk; showSetup(); });
  box.querySelectorAll('[data-daily]').forEach(b => b.onclick = () => { $('#overlay').style.display = 'none'; ovWas = null; startDaily(); renderTop(); });   // v2.41：今日の挑戦（06_daily.js）
}
function startNew() {
  resetAuto();
  if (st && !st.over && !st.spectator) awardPoints();   // 途中でやめても最大版図の分は入る
  for (const k in setup.perks) setup.perks[k] = Math.min(setup.perks[k], perkMaxOf(k));
  st = Fr.newGame(J, setup); miniG = null; sel = null; paused = true; speed = 1; overShown = false;
  resize(); fitHome(); renderAll(true);
  toast(st.spectator ? '⏸ 停止中：右上の「▶ 開始」で始まります' : '⏸ 停止中：地図を見て、右上の「▶ 開始」で始まります');
}
let overShown = false;
// 戦いの集計：被害を受けた人数（ミサイルの被害と腐海で減った人口の総和）と、発射されたミサイルの数
function warStats() {
  let cas = 0, all = 0;
  for (const pr of J.provs) { const r = st.regions[pr.id]; if (r.owner === -2) continue; all += pr.pop; cas += pr.pop * (1 - (r.scar ?? 1)); }
  const kinds = {}; let total = 0, mine = 0;
  for (const f of st.factions) for (const k in f.fired || {}) { kinds[k] = (kinds[k] || 0) + f.fired[k]; total += f.fired[k]; if (!st.spectator && f.id === st.player) mine += f.fired[k]; }
  return { cas, all, kinds, total, mine };
}
const peopleFmt = n => n >= 99995000 ? (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + '億人' : n >= 1e4 ? Math.round(n / 1e4).toLocaleString() + '万人' : Math.round(n) + '人';
function warLine() {
  const w = warStats(), pc = w.all > 0 ? w.cas / w.all * 100 : 0;
  return `<p class="small">☠ 戦いで被害を受けた人数：<b>${peopleFmt(w.cas)}</b>（総人口の${pc < 10 ? pc.toFixed(1) : Math.round(pc)}%）<span class="dim">　ミサイルの被害と腐海で減った人口の合計</span><br>🚀 発射されたミサイル：<b>${w.total}発</b>${w.total ? '（' + Object.entries(w.kinds).filter(([, n]) => n).map(([k, n]) => (Fr.MISSILE[k] ? Fr.MISSILE[k].name : k) + n).join('・') + '）' : ''}${!st.spectator && w.mine ? `　うち自分 <b>${w.mine}発</b>` : ''}</p>`;
}
function showOver(again) {
  overShown = true;
  const f = st.spectator ? null : me();
  const add = f ? (again ? (st.lastAdd || 0) : (st.lastAdd = awardPoints())) : 0;
  if (!again) st.lastTrophy = [giveTrophy(), dailyMark()].filter(Boolean).join('　');
  overlay(`<h2>${st.over.win ? (st.spectator ? '決着' : '🎉 勝利') : st.over.resign ? '🏳 投了' : '敗北'}</h2><p>${esc(st.over.text)}（${mmss(st.over.t)}）</p>${st.lastTrophy ? `<p><b>${esc(st.lastTrophy)}</b></p>` : ''}${warLine()}
    ${f ? `<p class="small">最大版図：${f.peak}地域・倒した勢力：${(st.elim || []).filter(e => e.by === st.player).length}${(st.misOk || 0) + (st.misNg || 0) ? `・🎯作戦目標 ${st.misOk || 0}/${(st.misOk || 0) + (st.misNg || 0)}達成` : ''}</p>
    <p>戦歴ポイント：<b>+${add}</b>（このゲーム ${st.awarded}pt・累計 ${meta.points}pt）<br><span class="small">倍率：難しさ×${Fr.DIFF_PTS[st.diff] || 1}・マップ×${Fr.mapMul(st)}・勢力×${Fr.factionMul(st, st.player)}${st.daily ? `・今日の挑戦×${st.daily.mul}${st.over.win ? '' : '（勝ったときだけ）'}` : ''}</span><br><span class="small dim">ポイントは新しいゲームの画面で、強化項目の上限レベルを上げるのに使えます。</span></p>` : ''}`, (st.over.win && Fr.canExtend(st, ancWant()) ? [{ label: '⏩ 延長戦（' + extNames() + 'を追加）', primary: true, fn: startExtension }] : []).concat([{ label: '新しいゲーム', primary: !(st.over.win && Fr.canExtend(st, ancWant())), fn: showSetup }, { label: '盤面を見る' }]).concat(st.rep && st.rep.ev.length ? [{ label: '🎞 リプレイ', fn: () => startReplay(true) }] : []));
}
// リプレイ：記録した持ち主の変化を、8〜20秒に縮めて早送りで流す（地図をタップすると終了）
let replay = null, autoT = 0;
const canReplay = () => !!(st && st.over && st.rep && st.rep.ev.length && !replay);   // v2.25：ゲームが終わっていて、記録があるとき
function startReplay(reopen) {   // reopen：リプレイが終わったら結果の画面に戻る（結果の画面から始めたとき）
  const R = st.rep; if (!R) return;
  fitAll();
  replay = { reopen: !!reopen, real: st.regions.map(r => r.owner), scar: st.regions.map(r => r.scar), k: 0, t: 0, T: st.over ? st.over.t : st.t, hold: 0 };
  replay.dur = Math.max(8, Math.min(20, replay.T / 60));
  st.regions.forEach((r, i) => { r.owner = R.o0[i]; r.scar = undefined; });
  sel = null; renderSel(true); st.ver++;
  let b = $('#rp'); if (!b) { b = document.createElement('div'); b.id = 'rp'; document.body.appendChild(b); b.onclick = stopReplay; }
  b.style.display = 'block';
}
// リプレイ中のミサイルと爆発：早回しなので、飛んでいる時間は実時間で0.9秒以上、爆発は1.2秒に引き伸ばして見せる
const KINDS = ['cruise', 'ballistic', 'strategic', 'fukai'];
function replayMissiles() {
  const a = st.rep && st.rep.mis; if (!a) return [];
  const sp = replay.T / replay.dur, out = [];
  for (let i = 0; i < a.length; i += 6) {
    const eta = a[i + 1], t0 = Math.min(a[i], eta - 0.9 * sp);
    if (replay.t >= t0 && replay.t <= eta) out.push({ t0, eta, from: a[i + 2], to: a[i + 3], kind: KINDS[a[i + 4]], owner: a[i + 5], def: -9 });
  }
  return out;
}
function replayBooms() {
  const a = st.rep && st.rep.bm; if (!a) return [];
  const span = 1.2 * replay.T / replay.dur, out = [];
  for (let i = 0; i < a.length; i += 3) { const k = (replay.t - a[i]) / span; if (k >= 0 && k < 1) out.push({ rid: a[i + 1], kind: a[i + 2] ? 'ballistic' : 'cruise', k }); }
  return out;
}
function stepReplay(dt) {
  const R = st.rep, ev = R.ev; let ch = false;
  replay.t += dt * replay.T / replay.dur;
  while (replay.k < ev.length && ev[replay.k] <= replay.t) { st.regions[ev[replay.k + 1]].owner = ev[replay.k + 2]; replay.k += 3; ch = true; }
  if (ch) st.ver++;
  $('#rp').textContent = `🎞 リプレイ ${mmss(Math.min(replay.t, replay.T))} / ${mmss(replay.T)}　（このバーをタップで終了）`;
  if (replay.t >= replay.T) { replay.hold += dt; if (replay.hold > 1.5) stopReplay(); }
}
function stopReplay() {
  if (!replay) return;
  const reopen = replay.reopen;
  st.regions.forEach((r, i) => { r.owner = replay.real[i]; r.scar = replay.scar[i]; });
  replay = null; st.ver++; $('#rp').style.display = 'none';
  if (st.over && reopen) showOver(true);
}
function extNames() { if (J.world) { const w = ancWant(), o = st.opts || {}; return [w.mu && !o.muExt && 'ムー大陸', w.atl && !o.atExt && 'アトランティス'].filter(Boolean).join('と'); } const o = st.opts || {}; return [!o.sakhalin && '樺太・千島', !o.korea && '朝鮮半島', !o.china && '極東ロシア・中国', !Fr.twHave(st) && '台湾'].filter(Boolean).join('・'); }
function startExtension() {
  const r = Fr.extendGame(st, ancWant()); if (!r) return; st.extPending = true;
  sel = null; paused = true; overShown = false; atkKey = ''; selKey = '';
  resize(); fitAll(); renderAll(true); save();
  toast(`⏩ 延長戦：${r.names.join('・')}の${r.added}勢力が加わった。「▶ 開始」で再開`);
}
function showHistory() {
  const tl = Object.entries(meta.trophies).sort((a, b) => b[1] - a[1]);
  const hb = overlay(`<div class="btns" style="margin-bottom:6px"><button id="mExp">📤 引き継ぎコードを書き出す</button><button id="mImp">📥 コードから読み込む</button></div><div id="mIO"></div><h2>戦歴</h2><p>戦歴ポイント：<b>${meta.points}pt</b>　トロフィー：${tl.length}個（🏆${tl.filter(t => t[1] === 3).length}・🥇${tl.filter(t => t[1] === 2).length}・🥈${tl.filter(t => t[1] === 1).length}・🥉${tl.filter(t => t[1] === 0).length}）　強化の上限：${Object.keys(Fr.PERKS).map(k => `${Fr.PERKS[k].name}Lv${perkMaxOf(k)}`).join('・')}</p>
    ${meta.history.length ? `<div class="small">${meta.history.slice(0, 15).map(h => `<div style="border-top:1px solid #2a3448;padding:4px 0">${esc(h.date)} <b>${esc(h.faction)}</b>（${esc(h.diff || '')}）${h.where ? `<span class="dim">［${esc(h.where)}］</span>` : ''}${esc(h.result)}・${esc(h.time)}・最大${h.peak}地域・<b>${h.points}pt</b>${h.items && h.items.length ? `<br><span class="dim">持ち込み：${esc(h.items.join('・'))}</span>` : ''}</div>`).join('')}</div>` : '<p class="small dim">まだ記録がありません。</p>'}`, [{ label: '閉じる', primary: true }]);
  bindCodeIO(hb, showHistory);
}
// 引き継ぎコード：戦歴ポイント・引き継ぎレベル・トロフィー・戦歴をまとめた文字列。別のファイルや端末（ホーム画面版など）に移すとき用
function bindCodeIO(hb, after) {
  const io = hb.querySelector('#mIO');
  hb.querySelector('#mExp').onclick = () => {
    const code = btoa(unescape(encodeURIComponent(JSON.stringify(meta))));
    io.innerHTML = '<div class="small dim">下の文字を全部コピーして、メモなどに残してください。</div><textarea id="mTx" readonly style="width:100%;height:70px;font-size:11px"></textarea>';
    const tx = io.querySelector('#mTx'); tx.value = code; tx.focus(); tx.select();
    try { navigator.clipboard.writeText(code).then(() => toast('📋 コピーしました'), () => {}); } catch (e) {}
  };
  hb.querySelector('#mImp').onclick = () => {
    io.innerHTML = '<div class="small dim">書き出したコードを貼り付けて「読み込む」。今の戦歴ポイント・引き継ぎ・トロフィーは置き換わります。</div><textarea id="mTx" style="width:100%;height:70px;font-size:11px"></textarea><div class="btns"><button id="mGo" class="primary">読み込む</button></div>';
    io.querySelector('#mGo').onclick = () => {
      try {
        const m = JSON.parse(decodeURIComponent(escape(atob(io.querySelector('#mTx').value.trim()))));
        if (typeof m.points !== 'number') throw 0;
        meta = { points: m.points, perks: m.perks || {}, history: m.history || [], trophies: m.trophies || {}, trophiesExt: m.trophiesExt || {}, extStars: m.extStars || {}, daily: m.daily || null };
        saveMeta(); toast('📥 読み込みました'); after();
      } catch (e) { toast('コードが正しくありません'); }
    };
  };
}
function showCode(back) {
  const hb = overlay(`<h2>引き継ぎコード</h2><p class="small">戦歴ポイント・引き継ぎレベル・トロフィー・戦歴をまとめた文字列です。別の端末や、ホーム画面に追加した版へ移すときに使います（ページの場所ごとに保存が別のため）。<br>移す元で「書き出す」→ コピー → 移す先で「読み込む」に貼り付け。</p><p class="small">今の戦歴ポイント：<b>${meta.points}pt</b></p><div class="btns" style="margin-bottom:6px"><button id="mExp">📤 引き継ぎコードを書き出す</button><button id="mImp">📥 コードから読み込む</button></div><div id="mIO"></div>`, [{ label: back ? '戻る' : '閉じる', primary: true, fn: back }]);
  bindCodeIO(hb, () => showCode(back));
}
