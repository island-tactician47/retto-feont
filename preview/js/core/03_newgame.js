// 列島フロント（コア）：新しいゲームの作成
'use strict';
/* ---- 新しいゲーム ---- */
function newGame(J, opts = {}) {
  const M = map(J);
  if (!J.world) { const sc0 = opts.map !== 'region' && opts.map !== 'kanto' && opts.scenario && SCENARIOS[opts.scenario]; if (sc0) opts = { ...opts, korea: opts.korea || !!sc0.korea, china: opts.china || !!sc0.china, sakhalin: opts.sakhalin || !!sc0.sakhalin }; }   // 朝鮮半島を含むシナリオ
  const defs = factionDefs(J, opts);
  const prefOwner = {};
  let sth = null;
  if (J.space) { sth = J.space.systems.map(() => Math.floor(rnd() * 360)); spaceSetStart(J, sth); spacePose(J, 0); }   // 星の最初の位置は、ゲームごとにランダム（前のゲームやリプレイで動いた星も、ここで最初の位置にもどる）
  const st = { J, t: 0, opts, diff: opts.difficulty || 'normal', spectator: !!opts.spectator, player: -1, over: null, log: [], attacks: [], nextAtk: 1, pacts: [], requests: [], refused: {}, betrayed: {}, noPact: opts.noPact === true, fukai: !!J.world && !J.space && (opts.fukai !== false || !!opts.vsFukai), vs: !!J.world && !J.space && !!opts.vsFukai, mu: !!J.world && !opts.vsFukai && !opts.mwar && ancKs(J, opts).length > 0, mw: !!J.world && !!opts.mwar && !opts.vsFukai, defcon: 5, tension: 0 };   // mw：ミサイル合戦（v2.24）   // vs：VS腐海モード（v2.23）
  if (sth) st.sth = sth;
  st.factions = defs.map((d, i) => ({ id: i, key: d.key, name: d.name, short: d.short, group: d.group, color: PALETTE[i % PALETTE.length], prefs: d.prefs, capital: d.cap, alive: true, troops: 0, gold: 300, ai: true, think: rnd() * 2, persona: ['攻め', '慎重', '守り'][i % 3], china: d.china || null, peak: 0, scMul: d.scMul || 1, ...(defs.blocs ? { al: d.al ?? -1 } : {}) }));
  if (st.mu) { const ks = ancKs(J, opts); st.pows = ks.map(k => ({ k, ids: [], sunk: null, cap: ancD(J, k).cap })); st.blocs = [{ name: '人類連合', short: '人類' }, ancBloc(ks)]; st.factions.forEach(f => { f.al = -1; }); }   // 古代帝国：浮上するまで各国はばらばら、浮上したら人類連合（同盟）になる   // v2.31：VSムー大陸。浮上するまで各国はばらばら、浮上したら人類連合（同盟）になる
  defs.forEach((d, i) => { if (d.col) st.factions[i].col = true; });   // 植民地（第二次世界大戦）：内政だけ（14_cpu.js）
  if (defs.histK) st.histK = defs.histK;   // 時代シナリオ：土地ごとの国力の倍率（histMul）を引く印
  if (defs.blocs) st.blocs = defs.blocs.map(b => ({ ...b }));   // v2.29：同盟（陣営）。faction.al が陣営の番号（-1は中立国）
  st.factions.forEach(f => f.prefs.forEach(p => { prefOwner[p] = f.id; }));
  const extraOwner = {}; defs.forEach((d, i) => (d.extraProvs || []).forEach(r => { extraOwner[r] = i; }));   // シナリオで県の一部だけ別の勢力に入れる地域
  // 関東マップは市区町村の地域（p.fine）、ほかのマップはこれまでの地域。使わないほうは持ち主なし（-2）
  st.regions = J.provs.map(p => ({ id: p.id, owner: (p.fine ? opts.map !== 'kanto' : opts.map === 'kanto' && !!J.kanto && p.pref >= 8 && p.pref <= 14) ? -2 : (extraOwner[p.id] ?? prefOwner[p.pref] ?? -2), city: (opts.muExt && J.mu && p.pref === J.mu.pref) || (opts.atExt && J.atl && p.cont === 'Atl') ? p.muCity || 0 : 0, factory: 0, port: 0, post: p.fort ? C.postCap : 0, silo: 0, sam: 0, build: null }));   // p.fort：要塞（太陽系の陣営モード）は最初から防衛拠点3段
  if (J.world) { const conts = new Set(worldMap(J, opts)[2]); for (const r of st.regions) if (!conts.has(J.provs[r.id].cont) && !(opts.muExt && J.mu && J.provs[r.id].cont === 'Mu') && !(opts.atExt && J.atl && J.provs[r.id].cont === 'Atl')) r.owner = -2; }
  const SC = !J.world && opts.map !== 'region' && opts.map !== 'kanto' && opts.scenario && SCENARIOS[opts.scenario];
  const pk = J.world ? (opts.playerKey || (defs.some(d => d.key === 'wJPN') ? 'wJPN' : (defs.find(d => /^h\d\d:JP$/.test(d.key)) || defs[0]).key)) : opts.playerKey || (SC ? scenarioKey(opts.scenario, SC.groups[SC.def]) : opts.map === 'region' ? 'g:関東' : 'p13');
  const pi = st.factions.findIndex(f => f.key === pk);
  if (!st.spectator && pi >= 0) { st.player = pi; st.factions[pi].ai = false; }
  else { st.spectator = true; st.player = Math.max(0, st.factions.findIndex(f => f.key === 'p13' || f.key === 'g:関東' || (SC && f.key === scenarioKey(opts.scenario, SC.groups[0])))); }
  assignColors(st);
  // v2.35：拡張マップ（範囲でムー・アトランティスを加える）の古代帝国も、VS人類モードと同じ強さ（国力補正・守り・初期資金・全地域に防衛拠点3段）。同盟は組まず、どの国とも条約を結ばない（anc）
  for (const f of st.factions) if (f.key === 'wmu' || f.key === 'watl') { const ak = f.key === 'wmu' ? 'mu' : 'atl', A = ANC[ak].A; f.scMul = A.mul[st.diff] ?? A.mul.normal; f.defMul = A.def[st.diff] ?? A.def.normal; f.gold = A.gold; f.anc = ak; for (const r of st.regions) if (r.owner === f.id) r.post = C.postCap; }
  for (const f of st.factions) { f.mx0 = maxTroops(st, f.id); f.troops = f.mx0 * (f.anc ? 0.9 : 0.5); f.peak = regionsOf(st, f.id).length; }
  st.rep = { o0: st.regions.map(r => r.owner), ev: [] };
  st.factions.forEach(f => { f.start = st.regions.filter(r => r.owner === f.id).length; });   // リプレイ用：開始時の持ち主と、持ち主が変わるたびの [時刻, 地域, 新しい持ち主]
  st.items = []; st.elim = []; st.awarded = 0; st.missiles = []; st.nextMis = 1; st.hate = {};
  if (!st.spectator) applyPerks(st, st.player, opts.perks || {});
  st.activeN = st.regions.filter(r => r.owner >= 0).length;
  addLog(st, st.spectator ? '観戦を始めた' : `${st.factions[st.player].name}として戦いを始めた`);
  if (J.world) for (const f of st.factions) {   // v2.25（世界地図だけ。日本地図は結果を変えない）：最初から本土（県庁のかたまり）と陸続きでない飛び地（アラスカなど）に印。包囲で降らない
    const comps = compsOf(st, regionsOf(st, f.id).map(r => r.id)), main = comps.find(c => c.includes(f.capital)) || comps[0];
    for (const c of comps) if (c !== main) for (const id of c) st.regions[id].exo = true;
  }
  if (st.vs) vsSeed(st);   // VS腐海（v2.23）：最初から腐海を置く
  return st;
}
// 隣り合う勢力が似た色にならないよう塗り分け
function applyPerks(st, f, perks) {
  const fa = st.factions[f], L = k => Math.max(0, Math.round(perks[k] || 0));
  st.perks = {}; for (const k in PERKS) if (L(k)) st.perks[k] = L(k);
  fa.goldMul = 1 + L('gold') * 0.0125; fa.growMul = 1 + L('grow') * 0.0125; fa.capMul = 1 + L('cap') * 0.0125;   // v1.8：1段階あたり半分
  fa.buildGrow = 2 - 0.8 * AS(L('build')); fa.buildTime = 4 - 2.5 * AS(L('speed'));
  fa.atkMul = 1 - 0.5 * AS(L('atk')); fa.defMul = 1 + AS(L('def'));
  fa.misMul = 1 - AS(L('mis')) / 3;   // v1.8：割引は最大1/3（値段の2/3まで）
  fa.samBoost = AS(L('sam'));   // v2.18：前の行のコメントに入っていて効いていなかったのを修正
  fa.gold += L('fund') * 125;
  fa.troops = maxTroops(st, f) * (0.5 + 0.5 * AS(L('start')));
}
// マップの倍率（広いほど・敵が多いほど高い）と、勢力の倍率（弱い所から勝つほど高い）
// v2.34：仕事量＝地域の数＋勢力の数×3 に比例（全世界＝25）。下限1
const WORLD_MAPMUL = { world: 25, eurasia: 12.5, asia: 9.5, africa: 6, europe: 3, namerica: 3.5, samerica: 2.5, oceania: 1, antarctica: 1 };
// VS腐海モード（v2.23、世界地図）：国どうしは戦わず（攻撃・ミサイルの撃ち合いなし）、人類で腐海と戦う。
//   勝ち：腐海を一掃する。負け：自国が滅ぶか、腐海が陸地の VS.lose（5割）を覆う。最初から、陸続きのまとまった地域が国ごとまるごと沈んでいる（vsSeed、v2.25）。
//   腐海から取り返した土地がそのまま国の成長になる（国どうしで食べ合えない）
//   腐海は波で押し寄せる（VS.waves 回、VS.waveT 秒ごと、波ごとに数と強さが増す。8割は、すでにある腐海に接する地域から）。最後の波のあとで一掃すれば勝ち
const VS = { per: { easy: 60, normal: 35, hard: 25, veryhard: 18 }, minN: 8, blob: 5, dev: 0.7, lose: 0.5,
  waves: { easy: 3, normal: 4, hard: 5, veryhard: 6 }, waveT: 360, warn: 30, waveN: 0.25, waveGrow: 0.5, waveDev: 0.05,
  pfSelf: 0.4, pfNb: 0.7, pfF: 0.15, immune: 90,
  sink: { easy: 0.10, normal: 0.15, hard: 0.20, veryhard: 0.25 }, sinkDev: [0.6, 0.95] };   // sink：最初から沈んでいる陸地の割合（v2.25）、sinkDev：沈んだ土地の荒廃度の範囲   // 浄化ミサイル：着弾地の荒廃度×0.4、まわりの同じ腐海×0.7、その腐海の充足率−15%、90秒は侵食されない
// 最初から沈んでいる地域（v2.25）：国を単位に、陸続きのひとかたまり（大陸やまとまった地域）がまるごと腐海に沈んだ状態で始まる。
//   沈む割合は VS.sink（陸地の何割か）。自分の国は沈まない。自分の国に隣り合う（航路でつながる）国から沈め、最初から腐海と接して戦えるようにする。
//   沈んだ国は滅亡扱い（その国の勢力は最初からいない）。荒廃度は VS.sinkDev の範囲でばらつかせる
function vsSeed(st) {
  const M = map(st.J), R = st.regions, F = st.factions, sp = st.spectator;
  const cnt = F.map(() => 0); for (const r of R) if (r.owner >= 0) cnt[r.owner]++;
  const land = cnt.reduce((a, b) => a + b, 0), target = Math.max(1, Math.round(land * (VS.sink[st.diff] ?? VS.sink.normal)));
  const me = sp ? -1 : st.player, cap = f => F[f].capital;
  const nb = F.map(() => new Set()), nbAny = F.map(() => new Set());   // 国どうしの隣り合い（陸続き／航路を含む）
  for (const r of R) if (r.owner >= 0) for (const b of M.adj[r.id]) { const o = R[b].owner; if (o < 0 || o === r.owner) continue; nbAny[r.owner].add(o); nbAny[o].add(r.owner); if (laneType(st, r.id, b) !== 2) { nb[r.owner].add(o); nb[o].add(r.owner); } }
  const ok = f => f !== me && cnt[f] > 0, lim = target * 1.3;
  // 最初の1国から、陸続きで隣り合う国を足していく（首都が近い順＝まとまった形に）。目標の割合に届くまで
  const grow = seed => {
    const zone = [seed]; let sum = cnt[seed];
    while (sum < target * 0.85) {
      const cand = new Set(); for (const z of zone) for (const o of nb[z]) if (!zone.includes(o) && ok(o) && sum + cnt[o] <= lim) cand.add(o);
      if (!cand.size) break;
      const next = [...cand].sort((a, b) => pdist(st, cap(a), cap(seed)) - pdist(st, cap(b), cap(seed)))[0];
      zone.push(next); sum += cnt[next];
    }
    return { zone, sum };
  };
  // 最初の1国：目標の6割以上まで育つ国のうち、自分の国に隣り合う国（なければ首都がいちばん近い国）。大きすぎる国は避ける
  const cands = F.filter(f => ok(f.id) && cnt[f.id] <= lim).map(f => ({ f: f.id, ...grow(f.id) }));
  if (!cands.length) for (const f of F.filter(f => ok(f.id)).sort((a, b) => cnt[a.id] - cnt[b.id]).slice(0, 3)) cands.push({ f: f.id, ...grow(f.id) });
  const good = cands.filter(c => c.sum >= target * 0.6), use = good.length ? good : cands.sort((a, b) => b.sum - a.sum).slice(0, 3);
  const dist = c => me >= 0 ? pdist(st, cap(c.f), cap(me)) : 0;
  const adjc = me >= 0 ? use.filter(c => c.zone.some(z => nbAny[me].has(z))) : [];   // ゾーンのどこかが自分の国と隣り合う
  const pickFrom = adjc.length ? adjc : me >= 0 ? use.sort((a, b) => dist(a) - dist(b)).slice(0, 3) : use;   // 隣り合う国が見つからない（間に大国がある）ときは、いちばん近いまとまり。最初の波までは腐海に手が届かない
  const { zone, sum } = pickFrom[Math.floor(rnd() * pickFrom.length)];
  // 沈める順：首都から陸続きに広げる（1つのひとかたまりの腐海としてつながるように）。つながらない島はあとから
  const inZ = new Set(zone), order = [], seen = new Set();
  const bfs = s0 => { const q = [s0]; seen.add(s0); for (let i = 0; i < q.length; i++) { order.push(q[i]); for (const b of landAdj(st, M, q[i])) if (!seen.has(b) && inZ.has(R[b].owner)) { seen.add(b); q.push(b); } } };
  for (const z of zone) { const c = R.find(r => r.id === cap(z) && r.owner === z); if (c && !seen.has(c.id)) bfs(c.id); }
  for (const r of R) if (inZ.has(r.owner) && !seen.has(r.id)) bfs(r.id);
  const n0 = st.log.length; st.spectator = true;   // 沈める途中の通知・記録は出さない
  const names = zone.map(f => F[f].short);
  for (const id of order) { const dv = VS.sinkDev[0] + rnd() * (VS.sinkDev[1] - VS.sinkDev[0]); R[id].scar = 1 - dv; swallow(st, id, true); }
  st.spectator = sp; st.log.splice(0, st.log.length - n0);
  st.activeN = R.filter(r => r.owner !== -2).length;
  st.rep.o0 = R.map(r => r.owner); st.rep.ev = [];   // リプレイは、沈んだあとの盤面から
  st.vsSunk = { names, n: order.length, land };
  addLog(st, `🍄 ${names.slice(0, 6).join('・')}${names.length > 6 ? `ほか${names.length - 6}か国` : ''}（${order.length}地域・陸地の${Math.round(order.length / land * 100)}%）は、すでに腐海に沈んでいる`, -1);
  st.vsPeak = R.filter(r => r.owner === FUKAI).length;
  st.vsWave = 0; st.vsWaves = VS.waves[st.diff] || VS.waves.normal; st.vsNext = VS.waveT;
}
// 次の波（v2.23）：最初の配置の VS.waveN 倍×（1＋VS.waveGrow×波の番号）の数の腐海を、国の大きさに比例した確率で置く。波ごとに荒廃度も上がる
function stepVS(st) {
  if (st.vsWave >= st.vsWaves) return;
  if (!st.vsWarned && st.t >= st.vsNext - VS.warn) { st.vsWarned = true; news(st, `🍄 腐海の第${st.vsWave + 1}波が近づいている（約${VS.warn}秒後）`, st.factions.map(f => f.id), 'warn'); }
  if (st.t < st.vsNext) return;
  st.vsWave++; st.vsWarned = false; st.vsNext = st.t + VS.waveT;
  const M = map(st.J), R = st.regions, F = st.factions.filter(f => f.alive);
  const base = F.reduce((a, f) => { const n = R.filter(r => r.owner === f.id).length; return a + (n >= VS.minN ? Math.max(1, Math.round(n / (VS.per[st.diff] || VS.per.normal))) : 0); }, 0);
  const k = Math.max(1, Math.round(base * VS.waveN * (1 + VS.waveGrow * st.vsWave))), dev = Math.min(0.95, VS.dev + VS.waveDev * st.vsWave);
  let placed = 0;
  const front = R.filter(r => r.owner >= 0 && F.some(f => f.id === r.owner) && landAdj(st, M, r.id).some(b => R[b].owner === FUKAI));   // v2.25：すでにある腐海に接する地域（波は、広がる海岸線から押し寄せる）
  for (let i = 0; i < k * 4 && placed < k; i++) {
    const c = front.length && rnd() < 0.8 ? front[Math.floor(rnd() * front.length)] : R[Math.floor(rnd() * R.length)];   // 8割は海岸線から、残りは地域を一様に選ぶ＝国の大きさに比例
    if (c.owner < 0 || F.every(f => f.id !== c.owner) || c.id === st.factions[c.owner].capital || R.filter(r => r.owner === c.owner).length < VS.minN) continue;
    const bn = Math.max(1, Math.min(VS.blob, Math.floor(R.filter(r => r.owner === c.owner).length / 4)));
    const blob = [c.id]; for (const b of landAdj(st, M, c.id)) if (blob.length < bn && R[b].owner === c.owner && b !== st.factions[c.owner].capital) blob.push(b);
    for (const id of blob) { R[id].scar = 1 - dev; swallow(st, id, true); }
    placed++;
  }
  addLog(st, `🍄 腐海の第${st.vsWave}波：${placed}か所に腐海が生まれた${st.vsWave >= st.vsWaves ? '（最後の波）' : ''}`, -1);
  news(st, `🍄 腐海の第${st.vsWave}波：世界の${placed}か所に腐海が生まれた${st.vsWave >= st.vsWaves ? '（最後の波。一掃すれば勝ち）' : ''}`, st.factions.map(f => f.id), 'bad');
}
// ミサイル合戦（冷戦）モード（v2.24、世界地図）：西側と東側の二大陣営（ほかは中立国）。DEFCON 1（全面戦争）までは陣営どうしの陸の攻撃・条約はなく、
//   ミサイルと代理戦争（中立国の取り合い）で争う。ミサイル・基地は割安（MW.cost・MW.build）で、装填も速い（MW.cd）。戦略核は DEFCON 2 から。
//   陣営どうしのミサイル発射で緊張がたまり（MW.tension、時間で MW.decay ずつ下がる）、MW.lv を超えるごとに DEFCON 5→1。DEFCON 1 は戻らない（全面戦争）。
//   戦略核を撃ち込まれた陣営（CPU）は、必ず戦略核で撃ち返す。勝ち：MW.T 秒たった時点で影響力（地域の割合＋収入の割合）がいちばん大きい勢力。全面戦争のあとはふつうの勝利条件でも勝てる
const MW = { T: 2700, cost: 0.6, build: 0.6, cd: 0.5, aiMis: 0.35, aiSilo: 70,   // aiMis：CPU が撃つ間隔の倍率、aiSilo：CPU は自領 aiSilo 地域ごとにミサイル基地を1つまで
  tension: { cruise: 3, ballistic: 9, strategic: 30, fukai: 12, purify: 0 }, decay: 0.04, lv: [20, 40, 60, 80] };
const mwBloc = (st, f) => !!(st.mw && f >= 0 && st.factions[f] && st.factions[f].al >= 0);   // v2.29：同盟（西側・東側）に入っている国
const mwRivals = (st, a, b) => a !== b && mwBloc(st, a) && mwBloc(st, b) && st.factions[a].al !== st.factions[b].al;   // 別の同盟の国どうし
function mwInfluence(st) {   // 影響力：地域の割合＋収入の割合（合計2）
  const F = st.factions.filter(f => f.alive), n = f => st.cnt ? st.cnt[f.id] || 0 : st.regions.filter(r => r.owner === f.id).length;
  const land = F.reduce((a, f) => a + n(f), 0) || 1, gold = F.reduce((a, f) => a + goldRate(st, f.id), 0) || 1;
  if (st.blocs) {   // v2.29：同盟は陣営ごとに足す（陣営の f は名前だけの代表、ids に所属する国）。中立国は1国ずつ
    const um = new Map();
    for (const f of F) { const u = f.al >= 0 ? 'b' + f.al : f.id, e = um.get(u) || { f: f.al >= 0 ? { id: -1 - f.al, name: st.blocs[f.al].name, short: st.blocs[f.al].short, bloc: f.al } : f, v: 0, ids: [] }; e.v += n(f) / land + goldRate(st, f.id) / gold; e.ids.push(f.id); um.set(u, e); }
    return [...um.values()].sort((a, b) => b.v - a.v);
  }
  return F.map(f => ({ f, v: n(f) / land + goldRate(st, f.id) / gold })).sort((a, b) => b.v - a.v);
}
const infHas = (x, id) => x.ids ? x.ids.includes(id) : x.f.id === id;   // 影響力の行に、その国が入っているか
// 古代帝国（世界地図）：VSムー大陸（v2.31）・VSアトランティス／二正面（v2.32）。開始からしばらくは、ふつうの世界の戦い。MU.T 秒たつと、古代の大陸が突如浮上し、全世界に宣戦布告する。
//   ムー（data/data-mu.js・1国）とアトランティス（data/data-atl.js・十王＝10国）。二正面は両方が同時に浮上し、同じ陣営（古代帝国連合）になる。
//   浮上した瞬間、古代帝国以外の国はすべて「人類連合」の同盟になる（国どうしの戦いはやみ、なるべく同じ相手を大勢で攻める。同盟の仕組みを使う）。
//   勝ち：各大陸の王都（ラ・ムー／ポセイドニア）を取ると（ミサイルで焼いただけではだめ）その大陸は海に沈む。すべて沈めれば人類の勝ち。負け：自国が滅ぶか、古代帝国が世界の MU.lose を支配する。古代帝国とは条約を結べない
const MU = { T: { easy: 0, normal: 0, hard: 0, veryhard: 0 }, warn: 60,   // T：浮上までの秒数。v2.35：待たずに、始まってすぐ浮上する（0。前は難しさごとに420〜720秒。0より大きければ、その warn 秒前に前兆が出る）
   mul: { easy: 12, normal: 22, hard: 34, veryhard: 50 }, def: { easy: 2, normal: 3, hard: 4, veryhard: 5 }, lose: 0.35, gold: 4000 };   // mul：国力（兵力の上限と収入）の補正、def：攻める側の損の倍率（守りの固さ）。全地域に防衛拠点も
const ATL = { mul: { easy: 6, normal: 11, hard: 17, veryhard: 25 }, def: { easy: 2, normal: 3, hard: 4, veryhard: 5 }, gold: 4000 };   // アトランティス（十王それぞれに適用。ムーの約0.5倍：十王が同時に動くぶん、観戦の対戦でムーと同じくらいの伸びになるよう調整）。浮上の時刻 MU.T と、負けの割合 MU.lose は共通
const ANC = { mu: { name: 'ムー大陸', blocName: 'ムー帝国', blocShort: 'ムー', capName: '王都ラ・ムー', sea: '太平洋', color: '#b44dff', A: MU }, atl: { name: 'アトランティス', blocName: 'アトランティス十王連合', blocShort: 'アトランティス', capName: '王都ポセイドニア', sea: '大西洋', color: '#2ec4b6', A: ATL } };
function ancD(J, k) {   // 古代帝国の地図データ。kings：その大陸の国（ムーは1国、アトランティスは十王）
  if (k === 'mu') return J.mu ? { ...J.mu, kings: [{ key: 'mu', pref: J.mu.pref, name: 'ムー帝国', short: 'ムー', cap: J.mu.cap }] } : null;
  return J.atl || null;
}
function ancKs(J, o) { return ['mu', 'atl'].filter(k => o[k] && ancD(J, k)); }   // 今のゲームに出る古代帝国
function ancBloc(ks) { return ks.length > 1 ? { name: '古代帝国連合', short: '古代' } : { name: ANC[ks[0]].blocName, short: ANC[ks[0]].blocShort }; }
const ancIds = st => { const s = new Set(); for (const pw of st.pows || []) for (const i of pw.ids) s.add(i); return s; };
const muShield = (st, rid) => !!st.J.provs[rid].fort || st.mu && st.pows.some(pw => pw.ids.length && pw.sunk == null && rid === pw.cap && pw.ids.some(i => st.factions[i].alive));   // 王都の結界：ミサイルでは焼けない（取るには攻め落とすしかない）。太陽系の要塞（p.fort）も同じ：ミサイルでは焼けず、攻め落とすしかない
function stepMu(st) {
  const J = st.J, T = MU.T[st.diff] ?? MU.T.normal;
  if (st.ancRose != null) {   // 王都を「取られた」ときだけ沈む（ミサイルで焼け野原になっただけでは沈まない。焼けたら、人類が取りにいく）
    for (const pw of st.pows) { if (pw.sunk != null) continue; const o = st.regions[pw.cap].owner; if (o >= 0 && !pw.ids.includes(o)) ancSink(st, pw); else if (o === FUKAI) ancSink(st, pw, true); }   // 最後の領土が王都だったときは、取った瞬間に国が滅びる（alive=false）。それでも沈める。王都が腐海に飲まれたときも沈める（人類の勝ち。結界はミサイルだけに効き、腐海の進軍・大海嘯は防げないため）
    return;
  }
  if (T > 0 && !st.ancWarned && st.t >= T - MU.warn) { st.ancWarned = true; const m = '🌊 ' + st.pows.map(pw => ANC[pw.k].sea).join('と') + 'の海底に異変…大きな何かが浮かび上がろうとしている（あと' + MU.warn + '秒）'; addLog(st, m, -1); news(st, m, st.factions.map(f => f.id), 'warn'); }
  if (st.t >= T) ancRise(st);
}
function ancRise(st) {
  const J = st.J, F = st.factions, df = st.diff; st.ancRose = st.t;
  for (const pw of st.pows) {
    const D_ = ancD(J, pw.k), A = ANC[pw.k].A; pw.cap = D_.cap;
    const kings = pw.k === 'atl' && st.pows.length > 1 ? [{ key: 'atl', name: 'アトランティス', short: 'アトランティス', prefs: D_.prefs.slice(), cap: D_.cap }] : D_.kings;   // 二正面（ムーと同時）のアトランティスは、十王の連合ではなく、大陸ぜんたいで1つの国家
    for (const k of kings) { const id = F.length; pw.ids.push(id); F.push({ id, key: k.key, name: k.name, short: k.short, group: ANC[pw.k].blocShort, color: k.color || ANC[pw.k].color, prefs: k.prefs || [k.pref], capital: k.cap, alive: true, troops: 0, gold: A.gold, ai: true, think: rnd() * 2, persona: '攻め', china: null, peak: 0, scMul: A.mul[df] ?? A.mul.normal, al: 1, anc: pw.k }); }
    for (let i = D_.first; i < D_.first + D_.n; i++) { const id = pw.ids[Math.max(0, kings.findIndex(k => (k.prefs || [k.pref]).includes(J.provs[i].pref)))]; st.regions[i].owner = id; if (st.rep) st.rep.ev.push(Math.round(st.t * 10) / 10, i, id); }
  }
  st.activeN = st.regions.filter(r => r.owner >= 0).length;
  const anc = ancIds(st); st.ancMulti = anc.size > 1;
  st._sgT = -1; st.cnt = F.map(() => 0); for (const r of st.regions) if (r.owner >= 0) st.cnt[r.owner]++;   // 順位・地域数の控えを、新しい国ぶん作り直す
  for (const f of F) if (!anc.has(f.id) && f.alive) f.al = 0;   // 人類連合
  for (const a of st.attacks.slice()) if (!anc.has(a.def) && !anc.has(a.att) && a.def >= 0 && F[a.att].al === 0 && F[a.def].al === 0) { F[a.att].troops += a.troops; st.attacks.splice(st.attacks.indexOf(a), 1); }   // 国どうしの攻撃は引き上げる
  for (const pw of st.pows) {
    const D_ = ancD(J, pw.k), A = ANC[pw.k].A;
    for (let i = D_.first; i < D_.first + D_.n; i++) { st.regions[i].post = C.postCap; st.regions[i].city = J.provs[i].muCity || 0; }   // 古代の要塞（防衛拠点3段）と、最初からある都市
    for (const id of pw.ids) F[id].defMul = A.def[df] ?? A.def.normal;
  }
  for (const id of anc) { const f = F[id]; f.mx0 = maxTroops(st, id); f.troops = f.mx0 * 0.9; f.peak = f.start = regionsOf(st, id).length; }
  const nm = st.pows.map(pw => ANC[pw.k].name).join('と'), caps = st.pows.map(pw => ANC[pw.k].capName).join('と');
  const m = st.pows.length > 1 ? `🌊 ${nm}が同時に浮上した！ 古代帝国が全世界に宣戦布告。各国は同盟して「人類連合」となり、二正面で立ち向かう（${caps}を落とせば、その大陸は海に沈む）` : `🌊 ${nm}が浮上した！ ${ANC[st.pows[0].k].blocName}が全世界に宣戦布告。各国は同盟して「人類連合」となり、立ち向かう（${caps}を落とせば、${nm}は海に沈む）`;
  addLog(st, m, -1); news(st, m, F.map(x => x.id), 'bad'); st.ver = (st.ver || 0) + 1;
}
function ancSink(st, pw, byFk) {   // 王都が落ちた（byFk：腐海に飲まれた）：その大陸は海に沈む（残りの地域も消える）
  const F = st.factions, ids = new Set(pw.ids);
  for (const a of st.attacks.slice()) if (ids.has(a.def) || ids.has(a.att)) { if (!ids.has(a.att)) F[a.att].troops += a.troops; st.attacks.splice(st.attacks.indexOf(a), 1); }
  for (const r of st.regions) if (ids.has(r.owner)) { r.owner = -2; r.city = r.factory = r.port = r.post = r.silo = r.sam = 0; r.build = null; r.claim = null; if (st.rep) st.rep.ev.push(Math.round(st.t * 10) / 10, r.id, -2); }
  for (const id of pw.ids) { const f = F[id]; if (f.alive) (st.elim = st.elim || []).push({ f: id, by: st.ancLast ?? -1, t: st.t }); f.alive = false; f.troops = 0; }
  pw.sunk = st.t;
  const m = byFk ? `🍄🌊 ${ANC[pw.k].capName}が腐海に飲まれ、${ANC[pw.k].name}は海に沈んだ！` : `🌊 ${ANC[pw.k].capName}が陥落し、${ANC[pw.k].name}は海に沈んだ！`; addLog(st, m, -1); news(st, m, F.map(x => x.id), 'good'); st.ver = (st.ver || 0) + 1;
}
const DEFCON_TXT = { 5: '平時', 4: '警戒', 3: '緊迫', 2: '核の危機', 1: '全面戦争' };
function stepMW(st, dt) {
  st.tension = Math.max(0, (st.tension || 0) - MW.decay * dt);
  const d = st.defcon === 1 ? 1 : 5 - MW.lv.filter(x => st.tension >= x).length;
  if (d === st.defcon) return;
  const up = d < st.defcon; st.defcon = d;
  const msg = d === 1 ? '🚨 DEFCON 1：全面戦争。西側と東側が陸でも戦えるようになった（もう戻らない）' : d === 2 && up ? '☢ DEFCON 2：核の危機。戦略核が使えるようになった（これ以上撃ち合うと全面戦争）' : `${up ? '⚠' : '🕊'} DEFCON ${d}：${DEFCON_TXT[d]}${up ? '' : '（緊張が下がった）'}`;
  addLog(st, msg, -1); news(st, msg, st.factions.map(f => f.id), up ? 'bad' : 'good');
}
const vsLand = st => st.regions.filter(r => r.owner !== -2).length;
const vsFk = st => st.regions.filter(r => r.owner === FUKAI).length;
function mapMul(st) {
  const o = st.opts || {};
  if (st.J.space) return WORLD_MAPMUL.world + 1;   // 太陽系：全世界マップの倍率＋1（全世界が25なら26）
  if (st.J.world) return WORLD_MAPMUL[o.map || 'world'] || 1;
  if (o.map === 'kanto') return 0.5;
  if (o.map === 'region') return 0.5;
  const tw = o.taiwan ? 0.1 : 0, r = x => Math.round((x + tw) * 100) / 100;   // v2.43：台湾（県市ごと、40地域）を最初から入れると＋0.1
  if (o.china) return r(1.5);
  if (o.korea && o.sakhalin) return r(1.25);
  if (o.korea) return r(1.2);
  if (o.sakhalin) return r(1.1);
  return r(1);
}
function factionMul(st, f) {
  if (st.J.space) {   // 太陽系：開始時の戦力（mx0＝perk を掛ける前）の中央値を1として、戦力に反比例（弱いほど高い）。陣営モードは 連合:革命:同盟＝5:4:1 なので 0.8・1・4
    const fa = st.factions[f], mx = st.factions.filter(x => x.prefs).map(x => x.mx0 || 0).sort((a, b) => a - b), med = mx[Math.floor(mx.length / 2)] || 1;
    return Math.round(med / Math.max(1, fa.mx0 || med) * 10) / 10;
  }
  if (st.J.world) {   // 世界（通常・第二次世界大戦・冷戦・ミサイル合戦）：そのマップでいちばん強い勢力（開始時の戦力 mx0＝perk を掛ける前）を ×0.5 として、戦力の比（強い順）の0.4乗で上がる（0.5〜100）。1未満は0.01刻み・10未満は0.1刻み・10以上は整数
    const fa = st.factions[f], top = Math.max(1, ...st.factions.filter(x => x.prefs).map(x => x.mx0 || 0));
    let v = 0.5 * Math.pow(top / Math.max(1, fa.mx0 || top), 0.4);
    if (st.histK && st.blocs && fa.al >= 0) {   // 第二次世界大戦・冷戦・ミサイル合戦：陣営の不利。陣営ごとの開始時の戦力の合計が、いちばん強い陣営より小さいほど高い（その比の0.5乗。連合・西側は1）
      const sum = st.blocs.map(() => 0); for (const x of st.factions) if (x.al >= 0) sum[x.al] += x.mx0 || 0;
      v *= Math.sqrt(Math.max(...sum) / Math.max(1, sum[fa.al]));
    }
    v = Math.max(0.5, Math.min(100, v));
    return v < 1 ? Math.round(v * 100) / 100 : v < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  }
  const fa = st.factions[f], key = (st.opts && st.opts.map === 'kanto' ? 'k:' : st.opts && st.opts.map === 'region' ? 'r:' : '') + fa.key;
  if (FACTION_MUL[key] != null) return FACTION_MUL[key];
  // 計算していない勢力（朝鮮半島・中国など）は、開始時の国力から：同じマップの中央値との比の0.5乗
  const mx = st.factions.filter(x => x.prefs).map(x => x.mx0 || 0).sort((a, b) => a - b), med = mx[Math.floor(mx.length / 2)] || 1;
  return Math.round(Math.max(0.8, Math.min(3, Math.pow(med / Math.max(1, fa.mx0 || med), 0.5))) * 10) / 10;
}
// 戦歴ポイント：最大版図×2＋倒した勢力×5＋勝利150、難しさの倍率、強化を使わないほど上乗せ（全部Lv0で×1.5、全部最大で×1.0）
function score(st) {
  if (st.spectator || st.player < 0) return 0;
  const fa = st.factions[st.player];
  const peak = Math.max(fa.peak || 0, regionsOf(st, st.player).length);
  const gain = Math.max(0, peak - (fa.start ?? 0));   // 最初から持っていた地域は数えない（すぐ投了してもポイントが出ないように）
  let pts = (gain * 2 + (st.elim || []).filter(e => e.by === st.player).length * 5) * (DIFF_PTS[st.diff] || 1);   // v2.35：勝利ボーナス（150）はなくした
  if (!((st.over && st.over.win) || st.won)) pts *= 0.5;   // 勝利以外で終わった（投了・途中でやめた・敗北）ときは半分（延長戦で続けているときは勝利済み）
  const used = Object.values(st.perks || {}).reduce((a, v) => a + v, 0);
  pts *= Math.max(1, 1.5 / (1 + used * 0.01));          // 強化を使わないほど上乗せ（全部Lv0で×1.5、下限×1.0）
  pts *= mapMul(st) * factionMul(st, st.player);
  pts *= 1 + ((st.perks || {}).earn || 0) * 0.0125;      // 戦歴ポイント獲得（v1.8：1段階+2.5%）
  if (st.daily && ((st.over && st.over.win) || st.won)) pts *= Math.min(2, Math.max(1, +st.daily.mul || 1));   // v2.41：今日の挑戦に勝った（js/ui/06_daily.js）
  return Math.round(pts);
}
// 同盟の色分け（v2.29）：陣営ごとに色相をそろえ（西側＝青・東側＝赤・第三世界＝緑など）、国ごとに明るさと色相を少しずらす。中立国はグレー系。
//   味方（同じ色の系統）と敵（ちがう系統）が地図で見分けられる。同じ陣営で隣り合う国は別の明るさにする
function hsl2hex(h, s, l) { h = ((h % 360) + 360) % 360; s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))); return '#' + [f(0), f(8), f(4)].map(v => v.toString(16).padStart(2, '0')).join(''); }
const BLOC_L = [58, 44, 70, 36, 52, 64, 41, 76], NEUT_L = [56, 44, 66, 36, 50, 72];
// 陣営の中の色の候補：明るさ8段 × 色相のずれ3段 × 彩度2段（中立国は明るさ6段 × 彩度4段）。使われた回数が少なく、隣と被らない候補から選ぶ
const blocShade = (hue, i) => hsl2hex(hue + ([0, -9, 9][Math.floor(i / 8) % 3]), 60 + (Math.floor(i / 24) % 2) * 14, BLOC_L[i % 8]);
const neutShade = i => hsl2hex(30, [4, 11, 0, 7][Math.floor(i / 6) % 4], NEUT_L[i % 6]);
function assignBlocColors(st, nb) {
  const used = new Map(), uses = {}, order = st.factions.map(f => f.id).sort((a, b) => nb[b].size - nb[a].size);
  for (const f of order) {
    const fa = st.factions[f], key = fa.al >= 0 ? fa.al : -1, N = fa.al >= 0 ? 48 : 24, bad = new Set(), us = uses[key] = uses[key] || new Array(N).fill(0);
    for (const o of nb[f]) if (st.factions[o].al === fa.al && used.has(o)) bad.add(used.get(o));
    let best = -1; for (let i = 0; i < N; i++) if (!bad.has(i) && (best < 0 || us[i] < us[best])) best = i;
    if (best < 0) best = f % N;
    used.set(f, best); us[best]++;
    fa.color = fa.al >= 0 ? blocShade(st.blocs[fa.al].hue, best) : neutShade(best);
  }
}
function assignColors(st) {
  const M = map(st.J), nb = st.factions.map(() => new Set());
  st.regions.forEach(r => { if (r.owner < 0) return; for (const a of M.adj[r.id]) { const o = st.regions[a].owner; if (o >= 0 && o !== r.owner) nb[r.owner].add(o); } });
  if (st.blocs && st.blocs[0] && st.blocs[0].hue != null) {   // 同盟：陣営の色。自国だけは選んだ色があればそれ
    assignBlocColors(st, nb);
    const pc = st.opts && /^#[0-9a-f]{6}$/i.test(st.opts.playerColor || '') ? st.opts.playerColor : null;
    if (!st.spectator && st.player >= 0 && pc) st.factions[st.player].color = pc;
    return;
  }
  const order = st.factions.map(f => f.id).sort((a, b) => nb[b].size - nb[a].size);
  const used = {};
  for (const f of order) {
    const bad = new Set([...nb[f]].map(o => used[o]).filter(c => c !== undefined));
    let ci = PALETTE.findIndex((c, i) => !bad.has(i) && !Object.values(used).filter(x => x === i).length);
    if (ci < 0) ci = PALETTE.findIndex((c, i) => !bad.has(i));
    if (ci < 0) ci = f % PALETTE.length;
    used[f] = ci; st.factions[f].color = PALETTE[ci];
  }
  if (!st.spectator && st.player >= 0) {
    const pc = (st.opts && /^#[0-9a-f]{6}$/i.test(st.opts.playerColor || '')) ? st.opts.playerColor : null;   // v2.29：自国の色をプレイヤーが選べる（未指定は従来の青）
    st.factions[st.player].color = pc || '#5aa9e6';
    if (pc) {   // 選んだ色に近い色は、ほかの勢力に使わない（候補が尽きたらそのまま）
      const rgb = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)), pr = rgb(pc), dist = h => Math.hypot(...rgb(h).map((v, i) => v - pr[i]));
      const far = PALETTE.filter(c => dist(c) >= 90);
      st.factions.forEach(f => { if (f.id !== st.player && dist(f.color) < 90 && far.length) { const bad = new Set([...nb[f.id]].map(o => st.factions[o].color)); f.color = far.find(c => !bad.has(c)) || far[f.id % far.length]; } });
    }
  }
}
