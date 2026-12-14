// 列島フロント（コア）：勢力の定義
'use strict';
/* ---- 勢力の定義 ---- */
const REGION_GROUPS = [
  ['北海道', '北海道', [1], 1], ['東北地方', '東北', [2, 3, 4, 5, 6, 7], 4], ['関東地方', '関東', [8, 9, 10, 11, 12, 13, 14], 13],
  ['中部地方', '中部', [15, 16, 17, 18, 19, 20, 21, 22, 23], 23], ['近畿地方', '近畿', [24, 25, 26, 27, 28, 29, 30], 27],
  ['中国地方', '中国', [31, 32, 33, 34, 35], 34], ['四国地方', '四国', [36, 37, 38, 39], 37], ['九州・沖縄地方', '九州', [40, 41, 42, 43, 44, 45, 46, 47], 40],
];
// シナリオ（全国マップの開始配置だけを変える）：[名前, 略称, 県, 県庁の県]。def＝自分で戦うときの最初の選択
// 5番目の数字は国力補正（兵力上限と収入に掛かる）。地理だけでは釣り合わないシナリオを五分に近づける
const SCENARIOS = {
  // 東西の境界線：北海道〜関東・新潟に、山梨の郡内（富士吉田・都留・大月・上野原）と伊豆を加えたのが東。CPUどうし32局で東19勝・西13勝（補正なし）
  eastwest: { name: '東西決戦', noRu: true, text: '東軍（北海道〜関東・新潟＋山梨の郡内・伊豆・北方領土）と西軍（長野・甲府・静岡以西）の一騎打ち。補正なしでほぼ五分', def: 0, groups: [
    ['東軍', '東軍', range(1, 15).concat([48]), 13, 1, [175, 200]], ['西軍', '西軍', range(1, 47).filter(i => i > 15), 27]] },
  // 東日本・西日本は東西決戦と同じ境界線。朝鮮半島は海越しでしか攻められず人口も薄いので国力補正1.1（地形導入後に測り直し）。日本海側は新潟〜元山・清津の航路で東日本ともつながる（西日本だけが挟まれない）
  sangoku: { name: '三国鼎立', noRu: true, korea: true, text: '東日本・西日本（東西決戦と同じ境界線）と朝鮮半島の三つ巴。朝鮮は釜山で西日本と、新潟〜元山・清津の航路で東日本とつながる', def: 0, groups: [
    ['東日本', '東日本', range(1, 15).concat([48]), 13, 1, [175, 200]], ['西日本', '西日本', range(1, 47).filter(i => i > 15), 27], ['朝鮮半島', '朝鮮', range(49, 66), 49, 1.1]] },
  shutoken: { name: '首都圏 vs 地方', text: '1都3県がまとまった強大な首都圏に、地方ブロックが挑む', def: 0, groups: [
    ['首都圏', '首都圏', [11, 12, 13, 14], 13], ['北海道', '北海道', [1], 1], ['東北地方', '東北', [2, 3, 4, 5, 6, 7], 4], ['北関東', '北関東', [8, 9, 10], 8],
    ['中部地方', '中部', range(15, 23), 23], ['近畿地方', '近畿', range(24, 30), 27], ['中国地方', '中国', range(31, 35), 34], ['四国地方', '四国', range(36, 39), 37], ['九州・沖縄地方', '九州', range(40, 47), 40]] },
  // 国単位の東アジア：日本・中国（本土）・台湾・韓国・北朝鮮・ロシア（北方領土と樺太・千島、極東）
  nations: { name: '日中台韓露', noRu: true, korea: true, china: true, sakhalin: true, text: '日本・中国・台湾・韓国・ロシアの国どうしの戦い（北朝鮮も小勢力で参加）。中国が圧倒的に大きく、日本は海を盾にどう戦うか', def: 0, groups: [
    ['日本', '日本', range(1, 47), 13], ['中華人民共和国', '中国', range(68, 99), 80], ['台湾', '台湾', [100], 100], ['大韓民国', '韓国', range(49, 65), 49],
    ['朝鮮民主主義人民共和国', '北朝鮮', [66], 66], ['ロシア', 'ロシア', FAREAST_ON ? [48, 67, ...FE_PREFS] : [48, 67], 67]] },
  hokkaido: { name: '北海道独立', text: '独立した北海道が、残りの日本（日本政府）と戦う。日本政府は大きいが動きが鈍い（国力補正あり）。かなり難しい', def: 0, groups: [
    ['北海道共和国', '北海道', [1], 1], ['日本政府', '日本政府', range(2, 47), 13, 0.12]] },
};
function range(a, b) { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; }
const scenarioKey = (sc, g) => 's:' + sc + ':' + g[1];
// 延長戦の大きな枠組み：[キー, 名前, 略称, 県, 首都の県]。中国は伝統的な7区分（台湾は別）、朝鮮は半島で1つ
const BLOCS = {
  korea: [['b:ko', '朝鮮', '朝鮮', range(49, 66), 49]],
  china: [['b:cn-hb', '華北', '華北', [80, 91, 79, 87, 88], 80], ['b:cn-db', '東北', '東北', [83, 93, 92], 83],
          ['b:cn-hd', '華東', '華東', [77, 69, 71, 78, 75, 82, 70], 77], ['b:cn-hz', '華中', '華中', [73, 74, 76], 74],
          ['b:cn-hn', '華南', '華南', [68, 86, 95, 99], 68], ['b:cn-xn', '西南', '西南', [84, 72, 89, 85, 98], 84],
          ['b:cn-xb', '西北', '西北', [81, 94, 97, 96, 90], 81], ['p100', '台湾', '台湾', [100], 100]],
  // 朝鮮半島を最初から入れていた延長戦：中国本土は1つ（中華人民共和国）＋台湾
  prc: [['b:prc', '中華人民共和国', '中国', range(68, 99), 80], ['p100', '台湾', '台湾', [100], 100]],
};
// 日中台韓露：中国が圧倒的なので、日本で戦うと倍率を高く、中国で戦うと低く（ほかは国力から自動）
Object.assign(FACTION_MUL, { 's:nations:中国': 0.6, 's:nations:日本': 2, 's:nations:韓国': 4, 's:nations:ロシア': 6, 's:nations:台湾': 8, 's:nations:北朝鮮': 10 });
const CONT_JA = { Mercury: '水星', Venus: '金星', Earth: '地球', Moon: '月', Mars: '火星', Belt: '小惑星帯', Jupiter: '木星圏', Saturn: '土星圏', Uranus: '天王星圏', Neptune: '海王星圏', Europe: 'ヨーロッパ', Asia: 'アジア', Africa: 'アフリカ', 'North America': '北アメリカ', 'South America': '南アメリカ', Oceania: 'オセアニア', Antarctica: '南極' };
const worldMap = (J, opts) => J.maps.find(m => m[0] === (opts || {}).map) || J.maps[0];
// 世界地図のシナリオ（v2.21、全世界マップだけ）：国をいくつかの陣営にまとめる。groups：[名前, 略称, 首都にする国, 国力補正]
//   遊び方は2通り：バランス（国力補正あり、ふつう）と史実（opts.wsHist：補正なし、国の力そのまま）
//   of(J, 国)：その国が入る陣営の番号（-1 なら陣営に入らず、ふつうの国として残る＝中立国）
const WS_LIST = (lists, rest) => (J, p) => { for (let i = 0; i < lists.length; i++) if (lists[i].includes(p.key)) return i; return rest ?? -1; };
const WS_SOVIET = ['RUS', 'UKR', 'BLR', 'MDA', 'EST', 'LVA', 'LTU', 'GEO', 'ARM', 'AZE', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK'];
const WS_YUGO = ['SRB', 'HRV', 'BIH', 'SVN', 'MKD', 'MNE', 'KOS'];
const wLat = (J, p) => 84 - J.provs[p.capital].y / 24.57;   // 首都の緯度（世界地図の投影から）
const WORLD_SC = {
  // v2.29：冷戦・第二次世界大戦・ミサイル合戦は、陣営を1国にまとめず、時代の国境の国どうしの「同盟」にする（data/data-hist.js、tools/gen_hist.py で作る）。
  //   hist：時代（ww2＝1939年、cold＝1962年）。groups：陣営 [名前, 略称, 地図の色相（0〜360）, （使わない）]。国力補正はなし（史実のみ。バランス版は作らない）。同盟国は相互不可侵（pactOf）で、なるべく同じ国を攻める（stepBlocs）
  coldwar: { name: '冷戦の三つ巴', hist: 'cold', text: '1962年の国境で、西側（NATO・日米・親米の国々）、東側（ソ連・東欧・中国・北朝鮮・北ベトナム・キューバ）、第三世界（それ以外のすべて）の三つの同盟が争う',
    groups: [['西側諸国', '西側', 210, 1], ['東側諸国', '東側', 355, 1.3], ['第三世界', '第三世界', 125, 1.6]] },   // 国力補正：陣営の全員にかかる。CPUどうしの対戦で決め直す
  ww2: { name: '第二次世界大戦', hist: 'ww2', text: '1939年の国境と植民地で、連合国・枢軸国・共産（ソ連・モンゴル・中国共産党）の三つの同盟が争う。ほかの国は中立国として1国ずつ残る',
    groups: [['連合国', '連合国', 210, 1], ['枢軸国', '枢軸国', 38, 1], ['共産', '共産', 355, 1]] },
  mwar: { name: '冷戦（ミサイル合戦）', hist: 'cold', hidden: true, text: '1962年の国境で、西側と東側の二大同盟。ほかの国は中立国として1国ずつ残る（代理戦争の舞台）',
    groups: [['西側諸国', '西側', 210, 1], ['東側諸国', '東側', 355, 1.6]] },   // 国力補正：東側は西側の4割ほど
  // v2.34：太陽系の陣営モード。水星〜火星の地球連合軍、木星〜海王星のグランゼーラ革命軍、冥王星・カロンの太陽系解放同盟の三つ巴。革命軍の根拠地は木星の衛星軌道上の要塞ゲイルロズ、解放同盟は冥王星軌道上の要塞グリトニル（それぞれ首都）。戦力比は 連合:革命:同盟＝5:4:1（g[3]＝国力補正。mx0 の比がちょうどこうなるよう、perk なしで測って決めた）
  frontline: { name: '太陽系の三つ巴', spaceOnly: true, hidden: true, text: '地球連合軍（水星〜火星）、グランゼーラ革命軍（木星〜海王星）、太陽系解放同盟（冥王星・カロン）。革命軍の根拠地は木星の要塞ゲイルロズ、解放同盟の根拠地は冥王星の要塞グリトニル',
    groups: [['地球連合軍', '連合', 'EAR', 0.7557], ['グランゼーラ革命軍', '革命', 'GEI', 1], ['太陽系解放同盟', '解放', 'GLI', 0.9119]],
    of: (J, p) => ['MER', 'VEN', 'EAR', 'LUN', 'MAR'].includes(p.key) ? 0 : ['GAL', 'SAT', 'URA', 'NEP', 'GEI'].includes(p.key) ? 1 : ['PLU', 'GLI'].includes(p.key) ? 2 : -1 },
  hemis: { name: '北半球 vs 南半球', text: '首都が赤道より北か南かで二つに分かれる',
    groups: [['北半球連合', '北半球', 'USA'], ['南半球連合', '南半球', 'BRA', 10]],   // 南半球は国力が北の1割ほどしかない
    of: (J, p) => wLat(J, p) >= 0 ? 0 : 1 },
  oldnew: { name: '旧大陸 vs 新大陸', text: 'ユーラシア・アフリカの旧大陸と、南北アメリカ・オセアニアの新大陸の戦い',
    groups: [['旧大陸連合', '旧大陸', 'CHN'], ['新大陸連合', '新大陸', 'USA', 2.2]],
    of: (J, p) => ['North America', 'South America', 'Oceania'].includes(J.provs[p.capital].cont) ? 1 : 0 },
};
function factionDefs(J, opts = {}) {
  const P = id => J.prefs[id - 1];
  const defs = [];
  // 世界地図：国ごとに1勢力。地方マップではその大陸にある地域だけを使い、首都が外にある国は範囲内でいちばん人口の多い地域を首都にする
  if (J.world) {
    const conts = new Set(worldMap(J, opts)[2]);
    for (const p of J.prefs) {
      if (p.fort && !(J.space && opts.scenario === 'frontline')) continue;   // 要塞は、太陽系の陣営モードだけの地域（ふつうのモードでは勢力にならない。地域は使われない土地）
      const ps = J.provs.filter(r => r.pref === p.id && conts.has(r.cont)); if (!ps.length) continue;
      const cap = conts.has(J.provs[p.capital].cont) ? p.capital : ps.reduce((a, b) => b.pop > a.pop ? b : a).id;
      defs.push({ key: 'w' + p.key, name: p.name, short: p.short, prefs: [p.id], cap, group: CONT_JA[J.provs[cap].cont] || '' });
    }
    if (opts.muExt && J.mu && !opts.mu && !opts.vsFukai && !opts.mwar && !opts.scenario && worldMap(J, opts)[0] === 'world') defs.push({ key: 'wmu', name: 'ムー帝国', short: 'ムー', prefs: [J.mu.pref], cap: J.mu.cap, group: 'ムー' });
    if (opts.atExt && J.atl && !opts.mu && !opts.atl && !opts.vsFukai && !opts.mwar && !opts.scenario && worldMap(J, opts)[0] === 'world') defs.push({ key: 'watl', name: 'アトランティス十王連合', short: 'アトランティス', prefs: J.atl.prefs.slice(), cap: J.atl.cap, group: 'アトランティス' });   // v2.32：拡張マップ「ムー＆アトランティス入り」（十王は1つの連合国として動く）   // v2.31：拡張マップ「ムー大陸入り」（VSムー大陸をクリアすると選べる）
    // 世界地図のシナリオ（v2.21）：陣営にまとめる。陣営に入らない国は中立国としてそのまま
    const scK = opts.mwar && !opts.vsFukai ? 'mwar' : opts.scenario, WS = !opts.vsFukai && !opts.mu && !opts.atl && scK && WORLD_SC[scK] && !!WORLD_SC[scK].spaceOnly === !!J.space && WORLD_SC[scK];   // ミサイル合戦（v2.24）は専用の陣営
    if (WS && WS.hist && G.DATA_HIST && worldMap(J, opts)[0] === 'world') {   // v2.29：時代の国境の国どうしの同盟
      const H = G.DATA_HIST[WS.hist], nb = WS.groups.length, tag = 'h' + String(H.year).slice(2) + ':', out = [];
      for (const s of H.states) {
        const bi = s.b >= 0 && s.b < nb ? s.b : -1, g = bi >= 0 ? WS.groups[bi] : null;   // ミサイル合戦では第三世界は陣営にしない（個別の中立国）
        out.push({ key: tag + s.k, name: s.n, short: s.s, prefs: [], cap: s.c, extraProvs: s.p, group: g ? g[0] : '中立国', al: bi, scMul: 1, col: !!s.col, pop: s.p.reduce((a, id) => a + J.provs[id].pop, 0) });
      }
      out.blocs = WS.groups.map(g => ({ name: g[0], short: g[1], hue: g[2] }));
      out.histK = WS.hist;   // 時代の名（ww2・cold）。newGame が st.histK に入れ、地域ごとの国力の倍率（data-hist.js の mc・mt）を引く
      return out;
    }
    if (WS && (J.space || worldMap(J, opts)[0] === 'world')) {
      const gdp = d => J.prefs[d.prefs[0] - 1].gdp, bins = WS.groups.map(() => []), solo = [];
      for (const d of defs) { const i = WS.of(J, J.prefs[d.prefs[0] - 1]); if (i >= 0) bins[i].push(d); else solo.push(d); }
      const out = [];
      WS.groups.forEach((g, i) => {
        const ds = bins[i]; if (!ds.length) return;
        const capD = ds.find(d => J.prefs[d.prefs[0] - 1].key === g[2]) || ds.reduce((a, b) => gdp(b) > gdp(a) ? b : a);
        out.push({ key: 's:' + scK + ':' + g[1], name: g[0], short: g[1], prefs: ds.map(d => d.prefs[0]), cap: capD.cap, group: 'シナリオ：' + WS.name, scMul: opts.wsHist ? 1 : g[3] || 1 });   // wsHist：史実（国力補正なし）、ふつうはバランス（補正あり）
      });
      return out.concat(solo.map(d => ({ ...d, group: '中立国（' + d.group + '）' })));
    }
    // 大きな組み分け：大陸ごとに1勢力（2つ以上の大陸があるマップだけ）。首都はその大陸でGDPがいちばん大きい国の首都。
    // ロシアなど大陸をまたぐ国は地域ごとに分ける（extraProvs）
    if (!J.space && !opts.vsFukai && !opts.mwar && !opts.mu && !opts.atl && opts.scenario === 'continents' && conts.size >= 2 && worldMap(J, opts)[0] !== 'eurasia') {   // v2.25：ユーラシアでは「大陸ごと」を選べない（欧州とアジアの2勢力になるだけ）
      const out = [];
      for (const c of conts) {
        const ds = defs.filter(d => J.provs[d.cap].cont === c); if (!ds.length) continue;
        const top = ds.reduce((a, b) => J.prefs[b.prefs[0] - 1].gdp > J.prefs[a.prefs[0] - 1].gdp ? b : a);
        out.push({ key: 'c:' + c, name: CONT_JA[c] + '連合', short: CONT_JA[c], prefs: ds.map(d => d.prefs[0]), cap: top.cap, group: 'シナリオ：大陸ごと', extraProvs: J.provs.filter(r => r.cont === c).map(r => r.id) });
      }
      return out;
    }
    return defs;
  }
  const one = (key, prefs, cap, extra = {}) => { const p = P(prefs[0]); defs.push({ key, name: extra.name || p.name, short: extra.short || p.short, prefs, cap, group: extra.group || REGIONS[PREF_REGION[prefs[0]]], ...extra }); };
  // 地方区分：8地方（＋北方領土のロシア）で戦う短い版
  if (opts.map === 'region') {
    for (const [name, short, prefs, capPref] of REGION_GROUPS) one('g:' + short, prefs, P(capPref).capital, { name, short, group: '地方' });
    one('ru', [48], P(48).capital);
    return defs;
  }
  // 関東だけ：1都6県で戦う短い版
  if (opts.map === 'kanto') { for (let id = 8; id <= 14; id++) one('p' + id, [id], J.kanto ? J.kanto.caps[id] : P(id).capital); return defs; }   // J.kanto：市区町村の区分（data-kanto.js）。首都は県庁所在地の市区町村
  const SC = opts.map !== 'region' && opts.map !== 'kanto' && opts.scenario && SCENARIOS[opts.scenario];
  if (SC) for (const g of SC.groups) one(scenarioKey(opts.scenario, g), g[2], P(g[3]).capital, { name: g[0], short: g[1], group: 'シナリオ：' + SC.name, scMul: g[4] || 1, extraProvs: g[5] || null });
  else for (let id = 1; id <= 47; id++) one('p' + id, [id], P(id).capital);
  if (SC && SC.noRu) { /* ロシアなし（北方領土はシナリオ側の勢力に含める） */ }
  else {   // 中国（＝極東の各州）も入るときは、ロシアではなく「サハリン州」（北方領土・千島はサハリン州の管轄）
    const obl = FAREAST_ON && opts.china && !opts.blocs && !SC ? { name: 'サハリン州', short: 'サハリン' } : null;
    if (opts.sakhalin && J.prefs[66]) one('ru', [48, 67], P(67).capital, obl || { name: 'ロシア（サハリン州）', short: 'ロシア' });
    else one('ru', [48], P(48).capital, obl || {});
  }
  // 延長戦では中国・朝鮮を大きな枠組みで（中国は日本のGDPに近い4ブロック＋台湾、朝鮮は韓国＋北朝鮮）
  if (opts.blocs) {
    if (opts.korea && J.prefs[65] && !(SC && SC.korea)) for (const b of BLOCS.korea) one(b[0], b[3], P(b[4]).capital, { name: b[1], short: b[2] });
    if (opts.china) for (const b of (opts.prc ? BLOCS.prc : BLOCS.china)) one(b[0], b[3], P(b[4]).capital, { name: b[1], short: b[2], china: 'cn' });
  }
  if (opts.korea && J.prefs[65] && !(SC && SC.korea) && !opts.blocs) { for (let id = 49; id <= 66; id++) one('p' + id, [id], P(id).capital); }
  // ロシア極東（china: 'fe'、gen_fareast.py で作った地域）：最初から中国を入れたときは州ごとに1勢力（沿海地方・ハバロフスク地方・アムール州・ユダヤ自治州）、延長戦ではロシアにひとまとめ（extendGame）
  // v2.43：台湾は中国とは別の選択。最初から入れるときは県市ごと（22勢力、data-tw.js の細かい地域）。中国を選んでも、旧来の「台湾」1地域群（県100）は使わない
  if (opts.taiwan && !opts.blocs && !SC) J.prefs.filter(p => p.china === 'twc').forEach(p => one('p' + p.id, [p.id], p.capital, { china: 'tw', group: '台湾' }));
  if (opts.china && !opts.blocs && !(SC && SC.china)) J.prefs.filter(p => p.china && p.china !== 'tw' && p.china !== 'twc' && (p.china !== 'fe' || FAREAST_ON)).forEach(p => one('p' + p.id, [p.id], p.capital, p.china === 'fe' ? { china: 'fe', group: 'ロシア' } : { china: p.china }));
  return defs;
}

