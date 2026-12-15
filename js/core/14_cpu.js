// 列島フロント（コア）：CPU
'use strict';
/* ---- CPU ---- */
// 気づくまでの遅れ：1秒ごとの記録（兵力と、誰が誰を攻めているか）を取っておき、CPUは delay 秒前の状況で判断する
function snapshot(st) {
  st.snaps = st.snaps || [];
  st.snaps.push({ t: st.t, troops: st.factions.map(f => f.troops), atk: st.attacks.map(a => [a.att, a.def]) });
  if (st.snaps.length > 12) st.snaps.shift();
}
function lagView(st, delay) {
  const S = st.snaps || [];
  for (let i = S.length - 1; i >= 0; i--) if (S[i].t <= st.t - delay) return S[i];
  return S[0] || { troops: st.factions.map(f => f.troops), atk: st.attacks.map(a => [a.att, a.def]) };
}
function pickByWeight(list, w) { if (!list.length) return null; let x = rnd(), acc = 0; for (let i = 0; i < Math.min(list.length, w.length); i++) { acc += w[i]; if (x <= acc) return list[i]; } return list[Math.min(list.length, w.length) - 1]; }
// CPU の強さ（v2.35）：難しさの段階（やさしい0・ふつう1・むずかしい2・超難3）。2以上のとき、守りを厚くする（予備の兵・前線の防衛拠点・防空基地に迎撃されにくい目標）。CPU_SMART で切り替えられる（試験用。A/B 比較）
let CPU_SMART = true;
const cpuLv = st => !CPU_SMART ? 0 : ({ easy: 0, normal: 1, hard: 2, veryhard: 3 }[st.diff] ?? 1);
// 難しさごとの設定（やさしい＝なし。ふつう→むずかしい→超難と段階的に強くする）
//   reserve：攻めに出さず残す予備の兵（最大兵力に対する割合）／postUA：攻められている地域に防衛拠点を建てる重み（0＝建てない）／samK：ミサイルの目標選びで相手の防空基地を避ける強さ／
//   homeProg・homeCd：本土の防衛（首都が攻められて、進みがこれ以上のとき引き上げる。9＝しない。cd＝同じ国の間隔・秒）／
//   xLost・xAdj・xSend：新天地を求める動き（腐海に60秒で xLost 地域以上飲まれた、または自領の xAdj 以上が腐海の隣になったら、攻めに出す兵の割合 xSend で総攻撃。0＝しない）
const CPU_TUNE = [
  { reserve: 0,    postUA: 0, samK: 0,   homeProg: 9,   homeCd: 0,   xLost: 99, xAdj: 2,    xSend: 0 },
  { reserve: 0.05, postUA: 2, samK: 0.3, homeProg: 9,   homeCd: 0,   xLost: 8,  xAdj: 0.8,  xSend: 0.5 },
  { reserve: 0.12, postUA: 4, samK: 0.6, homeProg: 0.7, homeCd: 150, xLost: 5,  xAdj: 0.65, xSend: 0.65 },
  { reserve: 0.2,  postUA: 6, samK: 0.8, homeProg: 0.5, homeCd: 90,  xLost: 3,  xAdj: 0.5,  xSend: 0.8 },
];
const cpuT = st => CPU_TUNE[cpuLv(st)];
// 新天地を求める（v2.35）：腐海に追われているとき（短時間に何地域も飲まれた／自領の多くが腐海の隣）、守りをやめて、攻めに出す兵を増やして総攻撃に出る（弱い隣国・焼け野原・腐海の取り返しに向かう）。首都の移転はしない。
let CPU_EXO = true;   // 試験用スイッチ
function aiExodus(st, f, mine) {
  const fa = st.factions[f], T = cpuT(st);
  if (!CPU_EXO || !T.xSend || !st.fukai) return;
  fa.fkLost = (fa.fkLost || []).filter(t => st.t - t <= 60);
  const M = map(st.J); let adj = 0; for (const r of mine) if (landAdj(st, M, r.id).some(x => st.regions[x].owner === FUKAI)) adj++;
  if (fa.fkLost.length >= T.xLost || adj >= Math.max(2, mine.length * T.xAdj)) {
    if (!(fa.exodus > st.t)) { st.exoN = (st.exoN || 0) + 1; addLog(st, `🧳 ${fa.short}は腐海に追われ、新天地を求めて総攻撃に出た`, f); }
    fa.exodus = st.t + 30;
  }
}
// 自分（f）が攻められている：自分を攻めている敵の攻撃隊（腐海を除く）の兵力が、自分の今の兵力の15%以上
const underAttackBy = (st, f) => st.attacks.some(a => a.def === f && a.att !== f && a.troops >= st.factions[f].troops * 0.15);
// 本土の防衛（v2.35）：超難だけ。攻めている最中に自分が攻められて、首都（本土）が取られそうなら、出している攻撃を引き上げて（兵は全部戻る）、しばらく新しい攻撃を始めない。攻めてきた相手そのものへの反撃・もうすぐ取れる前線・腐海戦は続ける。CPU_HOME で切り替え（試験用）
let CPU_HOME = true;
function aiHomeDefense(st, f, mine) {
  const fa = st.factions[f], atk = st.attacks.filter(a => a.def === f && a.att !== f && a.fronts.length);
  const HT = cpuT(st);
  if (!atk.length || fa.exodus > st.t || st.t < (fa.homeCd || 0)) return;   // 新天地を求めているときはしない。同じ国は homeCd 秒に1回まで
  const cap = fa.capital, comps = compsOf(st, mine.map(r => r.id)), main = new Set(comps.find(c => c.includes(cap)) || comps[0] || []);
  const foes = new Set();
  for (const a of atk) {
    if (a.troops < fa.troops * 0.5) continue;   // 自分の兵の半分に満たない攻撃は気にしない
    const danger = a.fronts.filter(x => main.has(x.rid) && (x.os ?? 0) <= 1);   // 本土の地域で、攻め手が優勢か接戦
    if (danger.some(x => x.rid === cap && x.prog >= HT.homeProg)) foes.add(a.att);   // 首都が狙われて、攻め手が優勢か接戦で、5割以上進んでいる
  }
  if (!foes.size) return;
  fa.homeDef = st.t + 15; fa.homeCd = st.t + HT.homeCd; fa.homeFoes = [...foes];
  let n = 0;
  for (const a of st.attacks.slice()) {
    if (a.att !== f || a.def === FUKAI || foes.has(a.def) || a.fronts.some(x => x.prog >= 0.8)) continue;
    fa.troops += a.troops; st.attacks.splice(st.attacks.indexOf(a), 1); n++;   // 兵は全部戻る（人間の撤退は7割。CPU の引き上げは損をさせない＝兵力が減り続けて停滞しないように）
  }
  if (n) { st.homeRecalls = (st.homeRecalls || 0) + n; addLog(st, `🛡 ${fa.short}が${n}件の攻撃を引き上げ、本土の防衛に回った`, f); }
}
function aiThink(st, f) {
  const fa = st.factions[f], D = DIFF[st.diff] || DIFF.normal, M = map(st.J);
  const mine = regionsOf(st, f); if (!mine.length) return;
  const mx = maxTroops(st, f);
  const B = { n: D.acts + (warOf(st, f) ? 2 : 0) };   // この回にできる行動の数（総力戦中は多め）
  aiExodus(st, f, mine);
  if (CPU_HOME && cpuT(st).homeProg <= 1) aiHomeDefense(st, f, mine);
  const thr = { '攻め': 0.45, '慎重': 0.6, '守り': 0.7 }[fa.persona] / D.aggr;
  const wantAtk = fa.troops >= mx * thr || fa.exodus > st.t;
  if (wantAtk) aiAttack(st, f, mine, mx, D, B);
  if (!fa.col) aiMissiles(st, f, mine, B);   // 植民地は内政だけ（ミサイルを撃たない・防空も建てない）／ミサイル基地・防空基地・発射は建設より先に考える（後回しにすると金が建物に消える）
  aiBuild(st, f, mine, B);
  aiClaim(st, f, mine, B);
  aiFukai(st, f, mine, B);
  if (!wantAtk) aiAttack(st, f, mine, mx, D, B);
}
function aiBuild(st, f, mine, B) {
  const fa = st.factions[f], M = map(st.J);
  const T = cpuT(st), exo = fa.exodus > st.t, onlyPost = !!(fa.saving && mine.some(r => r.silo));
  if (onlyPost && T.postUA === 0) return;   // ミサイルのために貯めている（ふつう以上は、攻められている前線の防衛拠点だけは建てる）
  const underAtk = new Set(); if (T.postUA > 0) for (const a of st.attacks) if (a.def === f && a.att !== f) for (const x of a.fronts) underAtk.add(x.rid);
  for (let k = 0; k < 2 && B.n > 0; k++) {
    let best = null, bv = 0;
    const cc = {}, costOf = kind => cc[kind] ?? (cc[kind] = buildCost(st, f, kind));   // v2.46：建設費は種類ごとに1回だけ数える（建てるまで変わらない）
    for (const r of mine) {
      if (r.build) continue;
      const p = st.J.provs[r.id];
      const border = M.adj[r.id].some(a => st.regions[a].owner >= 0 && st.regions[a].owner !== f);
      const fkAdj = exo && landAdj(st, M, r.id).some(x => st.regions[x].owner === FUKAI);   // 新天地を求めているとき、腐海の隣には建てない（飲まれるので）
      const opts = [];
      // 集積ボーナスと大都市の効果を見込んで、まとめて建てる（前線は少し避ける）
      const gain = kind => 1 + clusterOf(st, r.id, kind, 1) + CLUSTER.adj * map(st.J).land[r.id].filter(a => st.regions[a].owner === f && st.regions[a][kind]).length * 0.5;
      const safe = border ? 0.8 : 1;
      if (onlyPost && !underAtk.has(r.id)) continue;
      if (r.city < ccapOf(p) && !onlyPost) opts.push(['city', (1 + p.credits) * cityPopMul(st, r.id) * gain('city') * safe * (fa.persona === '守り' ? 1 : 1.2) * (warOf(st, f) ? 1.8 : 1)]);   // 総力戦中は兵力（都市）寄り
      if (r.factory < fcapOf(p) && !onlyPost) opts.push(['factory', 3.5 * gain('factory') * safe]);
      if (r.port < C.portCap && M.coastal[r.id] && !onlyPost) opts.push(['port', (M.adj[r.id].some(a => laneType(st, r.id, a) === 2 && st.regions[a].owner >= 0 && st.regions[a].owner !== f) && !r.port ? 2.5 : 1.6) * gain('port') * safe]);
      if (r.post < C.postCap && border && (fa.persona === '守り' || fa.capital === r.id || (T.postUA > 0 && underAtk.has(r.id)))) opts.push(['post', (fa.capital === r.id ? 3 : 1.2) * (underAtk.has(r.id) ? T.postUA : 1) / (1 + r.post)]);   // むずかしい以上は、どの性格でも前線に建てる。攻められている地域は優先（×4）
      for (const [kind, v0] of opts) { const c = costOf(kind); const v = v0 / c * (fkAdj ? 0.2 : 1); if (c <= fa.gold && v > bv) { bv = v; best = [r.id, kind]; } }
    }
    if (!best) break;
    if (build(st, f, best[0], best[1])) B.n--;
  }
}
// 焼け野原（誰のものでもない地域）を、隣にあれば取りにいく
function aiClaim(st, f, mine, B) {
  if (B.n <= 0) return;
  const fa = st.factions[f], M = map(st.J);
  for (const r of mine) for (const a of M.adj[r.id]) {
    const w = st.regions[a];
    if (w.owner === -1 && !w.claim && claimCost(st, a) < fa.troops * (fa.exodus > st.t ? 0.6 : 0.3)) { if (claim(st, f, a)) { B.n--; return; } }   // 怒り（大海嘯のゲージ）が6割を超えたら腐海は取り返さない
  }
}
// 腐海戦（v2.19）：隣の腐海へ、1地域ぶんが兵の3割以下なら攻め込む（旧 aiClaim の基準と同じ）。自領が侵食されている腐海を優先。
//   怒り（大海嘯のゲージ）が6割を超えていちばん恨まれている国は手を出さない。攻める腐海は2つまで、攻めている腐海には接戦・劣勢なら兵を足す
function aiFukai(st, f, mine, B) {
  if (B.n <= 0 || !st.fukai) return;
  const fa = st.factions[f], M = map(st.J);
  if ((fa.wrath || 0) > 0.6 && wrathTop(st) === f) return;
  const mineFk = st.attacks.filter(a => a.att === f && a.def === FUKAI);
  let best = null, bv = Infinity;
  for (const r of mine) for (const b of M.adj[r.id]) {
    if (st.regions[b].owner !== FUKAI || originFor(st, f, b) === null) continue;
    const ex = mineFk.find(a => a.fkG === (st.regions[b].fkG ?? null));
    if (ex ? !(ex.os >= 1) : mineFk.length >= (st.vs || fa.exodus > st.t ? 3 : 2)) continue;   // 攻めている腐海は、接戦・劣勢のときだけ兵を足す。新しく攻める腐海は2つまで
    const v = claimCost(st, b) * ((r.rot || 0) > 0.2 ? 0.5 : 1);
    if (v < bv) { bv = v; best = b; }
  }
  if (best === null) return;
  const c = claimCost(st, best); if (c > fa.troops * (st.vs || fa.exodus > st.t ? 0.6 : 0.3)) return;   // 新天地を求めているときは、腐海の取り返しも強める（3割→6割・攻める腐海は3つまで）   // VS腐海ではほかにすることがないので、積極的に攻める
  const send = st.vs ? Math.min(fa.troops * 0.7, Math.max(c * 3, fa.troops * 0.3)) : Math.min(fa.troops * 0.5, Math.max(c * 2.5, fa.troops * 0.2));
  if (attack(st, f, best, send / Math.max(1, fa.troops))) B.n--;
}
function aiAttack(st, f, mine, mx, D, B) {
  if (B.n <= 0 || st.vs) return;   // VS腐海：国どうしは戦わない
  const fa = st.factions[f], M = map(st.J);
  const sg = standing(st), war = warOf(st, f), late = sg.late;
  const muB = st.mu && !!fa.anc;   // VSムー大陸：ムーは本拠を空にしないよう、予備の兵を残して攻める
  const thr = muB ? 0.6 : { '攻め': 0.45, '慎重': 0.6, '守り': 0.7 }[fa.persona] / D.aggr * (war ? 0.6 : 1);
  const myAtk = st.attacks.filter(a => a.att === f && a.def !== FUKAI);   // 腐海戦は数に入れない（v2.19）
  const exo = fa.exodus > st.t, CT = cpuT(st);   // exo：新天地を求めている（腐海に追われている）
  if ((!exo && fa.troops < mx * thr) || myAtk.length >= (war ? 4 : late || exo ? 3 : 2)) return;
  if (fa.focus != null && (!st.factions[fa.focus] || !st.factions[fa.focus].alive || st.t - (fa.focusT || 0) > 240)) fa.focus = null;   // 集中する相手：倒すか、4分たったら選び直す
  const V = lagView(st, D.delay);                     // 少し前の状況で判断する
  const trp = o => (V.troops[o] ?? st.factions[o].troops);
  const busyOf = o => V.atk.some(([at, df]) => df === o && at !== f);
  const nb = new Map();
  for (const r of mine) for (const a of M.adj[r.id]) {
    const o = st.regions[a].owner;
    if (o < 0 || o === f || pactOf(st, f, o) || !canAttack(st, f, a)) continue;
    if (!st.spectator && o === st.player && st.t < D.grace) continue;   // 開始直後はプレイヤーを狙わない
    nb.set(o, true);
  }
  if (fa.col) { const atkMe = new Set(st.attacks.filter(a => a.def === f).map(a => a.att)); for (const o of [...nb.keys()]) if (!atkMe.has(o)) nb.delete(o); }   // 植民地は内政だけ：自分からは攻めず、攻められているときの反撃だけ
  if (CPU_HOME && CT.homeProg <= 1 && !exo && fa.homeDef > st.t) for (const o of [...nb.keys()]) if (!(fa.homeFoes || []).includes(o)) nb.delete(o);   // 本土の防衛中は、攻めてきた相手以外を新しく攻めない
  if (!nb.size) return;
  const jt = st.blocs && fa.al >= 0 && st.bt && st.bt[fa.al] ? st.bt[fa.al].f : -1;   // v2.29：同盟の共同の目標（なるべく同じ相手を大勢で攻める）
  // 終盤（案2・3）：弱った国（兵が上限の4割未満）と、首都に手が届く国を優先し、決めた相手に集中する
  const capReach = o => { const c = st.factions[o].capital; return c != null && st.regions[c] && st.regions[c].owner === o && canAttack(st, f, c); };
  const cand = [...nb.keys()].map(o => {
    const busy = busyOf(o) ? 0.6 : 1, lead = isLead(st, o) ? 0.3 : 1, joint = o === jt ? 0.45 : 1;
    const weak = trp(o) / Math.max(1, maxTroops(st, o)) < 0.4 ? (late || war ? 0.4 : 0.7) : 1;
    const capm = (late || war) && capReach(o) ? 0.7 : 1, foc = (late || war) && fa.focus === o ? 0.5 : 1;
    return { o, v: (trp(o) + 200) * busy * lead * joint * weak * capm * foc / (1 + hateOf(st, f, o) / 50) * (0.85 + rnd() * 0.3) / (st.attacks.some(a => a.att === f && a.def === o) ? 0.6 : 1) };
  }).sort((a, b) => a.v - b.v);
  const tgt = pickByWeight(cand, D.pick).o;            // 難しさによって最善でない相手を選ぶこともある
  const T = trp(tgt), ex = myAtk.find(a => a.def === tgt);
  if (fa.troops < T * (isLead(st, tgt) ? 0.3 : 0.7) && !busyOf(tgt)) return;
  if (ex && ex.troops > T * (late || war ? 1.2 : 0.6) + 300) return;   // 終盤は、押し返されても兵を足して攻め続ける
  const send = muB ? fa.troops * 0.3 : war ? fa.troops * 0.65 : fa.troops * ({ '攻め': 0.5, '慎重': 0.38, '守り': 0.3 }[fa.persona] * D.aggr) * (late ? 1.15 : 1);
  // 首都を直接目標にすると（県庁は守り×1.6）かえって決着が遅れたので、攻め口はふつうどおり守りの薄い所から（首都に手が届く相手を選びやすくするだけ）
  let frac = Math.min(war ? 0.85 : 0.8, send / fa.troops);
  if (exo) frac = Math.min(0.85, Math.max(frac, CT.xSend));   // 新天地を求める：予備を残さず、攻めに出す兵を増やす
  else if (CT.reserve > 0 && !muB) {   // 守りの予備：ふつう0.05・むずかしい0.12・超難0.2（最大兵力に対する割合）。攻められているときは1.3倍。総力戦中は半分
    const reserve = mx * CT.reserve * (underAttackBy(st, f) ? 1.3 : 1) * (war ? 0.5 : 1);
    frac = Math.min(frac, Math.max(0, (fa.troops - reserve) / Math.max(1, fa.troops)));
    if (frac < 0.08) return;
  }
  const a = attackFaction(st, f, tgt, frac, null);
  if (a) { B.n--; if ((late || war) && fa.focus !== tgt) { fa.focus = tgt; fa.focusT = st.t; } }
}

function aiMissiles(st, f, mine, B = { n: 9 }) {
  const fa = st.factions[f], M = map(st.J), D = DIFF[st.diff] || DIFF.normal;
  if (st.t < 240 || B.n <= 0) return;
  const hasSilo = mine.some(r => r.silo || (r.build && r.build.kind === 'silo'));
  if (st.vs) {   // VS腐海（v2.23）：ミサイル基地を建てて、浄化ミサイルで腐海を撃つ（攻めている腐海の前線を優先、なければ自領に接するいちばん強い腐海）
    if (!hasSilo) { if (fa.gold >= BUILD.silo.base * 1.2 && mine.length >= 6 && rnd() < 0.5) { const r = mine.find(r => !r.build && !r.silo && landAdj(st, M, r.id).some(x => st.regions[x].owner === FUKAI)) || mine.find(r => !r.build && !r.silo); if (r && build(st, f, r.id, 'silo')) B.n--; } return; }
    if (fa.gold < missileCost(st, f, 'purify') * 1.2) return;
    let cand = st.attacks.filter(a => a.att === f && a.def === FUKAI).flatMap(a => a.fronts.map(x => x.rid));
    if (!cand.length) { const s = new Set(); for (const r of mine) for (const x of landAdj(st, M, r.id)) if (st.regions[x].owner === FUKAI) s.add(x); cand = [...s]; }
    cand = cand.filter(id => canLaunch(st, f, id, 'purify').ok);
    if (cand.length) { const t = cand.reduce((a, b) => claimCost(st, b) > claimCost(st, a) ? b : a); if (launch(st, f, t, 'purify')) B.n--; }
    return;
  }
  const enemySilo = st.regions.some(r => r.owner >= 0 && r.owner !== f && r.silo);
  // 防空基地（v2.35：難しさで守る範囲が変わる）：敵がミサイル基地を持っているとき、守備範囲にまだ入っていない重要な地域に建てる（範囲の重ね掛けはしない）。
  //   やさしい＝首都だけ（従来どおり）／ふつう＝首都・ミサイル基地・巨大都市（人口500万以上）／むずかしい＝さらに人口100万以上の都市／超難＝さらに人口50万以上の都市と、都市・工場が集まる地域。
  //   基数の上限（1・3・8・12）と、お金の余裕（ふつうは価格の1.5倍・むずかしい以上は価格ちょうど）、判断の頻度（むずかしい以上は80%）でお金を使いすぎないようにする
  const lv = { easy: 0, normal: 1, hard: 2, veryhard: 3 }[st.diff] ?? 1;
  if (enemySilo && rnd() < (lv >= 2 ? 0.8 : 0.5)) {
    const isSam = r => r.sam || (r.build && r.build.kind === 'sam');
    const cost = buildCost(st, f, 'sam'), keep = fa.saving && MISSILE[fa.saving] ? missileCost(st, f, fa.saving) : 0;   // keep：ミサイルのために貯めているお金は削らない
    if (mine.filter(isSam).length < [1, 3, 8, 12][lv] && fa.gold >= cost * (lv >= 2 ? 1 : lv === 1 ? 1.5 : 1) + keep) {
      const need = [];   // まだ守備範囲に入っていない重要な地域と、その重要度
      for (const r of mine) {
        if (lv === 0 && r.id !== fa.capital) continue;
        const e = st.J.provs[r.id].pop * (r.scar ?? 1) / (st.J.space ? 60 : 1);   // 太陽系は人口が世界の合計にスケールされている（約60倍）ので、割って比べる
        const s = r.id === fa.capital ? 100 : lv === 0 ? 0 : r.silo ? 60 : e >= 5e6 ? 50 : lv >= 2 && e >= 1e6 ? 30 : lv >= 3 && e >= 5e5 ? 20 : lv >= 3 && r.city + r.factory >= 4 ? 15 : 0;
        if (s > 0 && !mine.some(x => isSam(x) && pdist(st, x.id, r.id) <= SAM_R)) need.push({ r, s });
      }
      // 置き場所：守られていない重要な地域を、守備範囲にいちばん多く（重要度の合計で）含められる所（重なりを避けて、少ない基数で広く守る）
      let best = null, bg = 0;
      for (const c of need) {
        if (c.r.build) continue;
        let g = 0; for (const d of need) if (d === c || pdist(st, c.r.id, d.r.id) <= SAM_R) g += d.s;
        if (g > bg) { bg = g; best = c.r; }
      }
      if (best && build(st, f, best.id, 'sam')) { B.n--; return; }
    }
  }
  // ミサイル基地：金が余り、敵と接していれば
  const siloN = mine.filter(r => r.silo || (r.build && r.build.kind === 'silo')).length;   // ミサイル合戦（v2.24）：大きい国は基地を増やす
  if ((!hasSilo || (st.mw && siloN < Math.floor(mine.length / MW.aiSilo))) && fa.gold >= buildCost(st, f, 'silo') && mine.length >= 10 && rnd() < 0.5) {
    const r = mine.filter(r => !r.build && !r.silo).sort((a, b) => (M.adj[a.id].some(x => st.regions[x].owner >= 0 && st.regions[x].owner !== f) ? 1 : 0) - (M.adj[b.id].some(x => st.regions[x].owner >= 0 && st.regions[x].owner !== f) ? 1 : 0))[0];
    if (r && build(st, f, r.id, 'silo')) { B.n--; return; }
  }
  if (!hasSilo) return;
  // 発射：一位か、いちばん憎い相手か、今攻めている相手の、建物の多い地域へ
  const L = leaderOf(st);
  // 何を撃つか決めて金を貯める（貯めている間は建設を控える）。一位がいれば弾道を狙うことも
  if ((fa.misNext || 0) > st.t) { fa.saving = null; return; }
  if (!fa.saving) {
    const x = rnd(), late = st.extended || st.t > 900 || (st.cnt && Math.max(...st.cnt) >= st.activeN * 0.4);   // 終盤＝15分以降か、最大勢力が4割以上を持つ   // 終盤・延長戦は3種類を同じくらいの頻度で（戦略核は高く貯まりにくいので、選ぶ確率を高めにして釣り合わせる）
    const fkT = st.fukai && st.fukaiN > 0 && st.regions.some(q => q.owner >= 0 && q.owner !== f && !pactOf(st, f, q.owner) && landAdj(st, M, q.id).some(y => st.regions[y].owner === FUKAI && st.regions[y].fd > 0) && !landAdj(st, M, q.id).some(y => st.regions[y].owner === f));
    if (fkT && rnd() < 0.5) fa.saving = x < 0.4 ? 'ballistic' : 'cruise';   // 腐海を使って敵をつぶせる所があれば、巡航・弾道を多めに
    else if (st.mw && fa.mwRev != null) fa.saving = 'strategic';   // ミサイル合戦：報復
    else fa.saving = late ? (x < 0.22 ? 'cruise' : x < 0.44 ? 'ballistic' : x < 0.56 && st.fukai ? 'fukai' : 'strategic') : L >= 0 && !isLead(st, f) && x < 0.35 ? (x < 0.15 ? 'strategic' : 'ballistic') : 'cruise';
  }
  if (st.mw && fa.saving === 'strategic' && st.defcon > 2) fa.saving = 'ballistic';   // 戦略核は DEFCON 2 から
  const need = missileCost(st, f, fa.saving);
  // 貯まるまでの時間で判断：今の収入で長くかかりすぎるなら、別のミサイルに切り替える（戦略核は高いので長めに待つ）
  if (fa.gold < need) { const wait = (need - fa.gold) / Math.max(1, goldRate(st, f)); if (wait > (fa.saving === 'strategic' ? 600 : 180) && rnd() < 0.05) fa.saving = null; return; }
  const kind = fa.saving;
  fa.misNext = st.t + (D.mis[0] + rnd() * (D.mis[1] - D.mis[0])) * (warOf(st, f) ? 0.5 : 1) * (st.mw ? MW.aiMis : 1);   // ミサイル合戦はよく撃つ   // 難しさに応じた間隔でしか撃たない（総力戦中は半分）
  const war = st.attacks.find(a => a.att === f), jtM = st.blocs && fa.al >= 0 && st.bt && st.bt[fa.al] ? st.bt[fa.al].m : -1;   // v2.29：同盟のミサイルの共同の目標
  let best = null, bv = 0;
  // 腐海に飲ませる値打ち：敵の地域の建物と残っている人口・経済（一位や憎い相手ほど高い。条約相手と自分は数えない）
  const fkVal = x => { const q = st.regions[x]; if (q.owner < 0 || q.owner === f || pactOf(st, f, q.owner)) return 0; return (q.city * 2 + q.factory * 2 + q.silo * 4 + q.sam * 2 + (st.factions[q.owner].capital === x ? 3 : 0) + 1) * (isLead(st, q.owner) ? 2 : 1); };
  for (const r of st.regions) {
    if (kind === 'fukai' && r.owner === -1) {   // 焼け野原：まわり1マスにいる敵の値打ちで決める（自領が巻き込まれる所は撃たない）
      const ring = landAdj(st, M, r.id); if (ring.some(x => st.regions[x].owner === f)) continue;
      const v = ring.reduce((a, x) => a + fkVal(x), 0);
      if (v > bv && canLaunch(st, f, r.id, kind).ok) { bv = v; best = r.id; }
      continue;
    }
    if (r.owner < 0 || r.owner === f || pactOf(st, f, r.owner)) continue;
    if (!st.spectator && r.owner === st.player && st.t < D.grace) continue;
    const w = (isLead(st, r.owner) ? 3 : 1) * (jtM >= 0 && r.owner === jtM ? 2.5 : 1) * (1 + hateOf(st, f, r.owner) / 30) * (war && war.def === r.owner ? 2 : 1) * (fa.focus === r.owner ? 2 : 1)
      * (mwRivals(st, f, r.owner) ? (fa.mwRev === r.owner ? 8 : st.defcon === 2 ? 0.2 : 3) : 1);   // ミサイル合戦：相手陣営を狙う（報復は最優先、核の危機のときは控える）   // 集中している相手（終盤・総力戦）も狙う
    const fkNb = st.fukai && kind !== 'fukai' && landAdj(st, M, r.id).some(x => st.regions[x].owner === FUKAI && st.regions[x].fd > 0);
    const ob = originBonus(st, f, r.id, kind);   // 自分を攻めている敵の攻勢元（焼けば攻撃隊の兵力が消える）
    if (w < (fkNb ? 1 : 1.5) && ob <= 0) continue;   // 腐海の隣の敵地は、一位や憎い相手でなくても狙う。攻めてきている敵の攻勢元も狙う
    const val = x => { const q = st.regions[x]; return q.city * 2 + q.factory * 2 + q.silo * 4 + q.sam * 2 + (st.factions[q.owner].capital === x ? 2 : 0) + 0.5; };
    let v = (kind === 'strategic' ? nukePoints(st, r.id).reduce((a, x) => { const q = st.regions[x]; return q.owner === f ? a - 4 * (val(x) + 1) : q.owner < 0 || pactOf(st, f, q.owner) ? a : a + val(x) * (x === r.id ? 1 : 0.6); }, 0) : val(r.id)) * w;   // 自分の領土に落ちる所は避ける
    if (st.fukai) {
      const ring = landAdj(st, M, r.id), own = ring.some(x => st.regions[x].owner === f);
      if (kind === 'fukai') v = own ? 0 : (val(r.id) + ring.reduce((a, x) => a + fkVal(x), 0)) * w;   // 腐海ミサイル：着弾地点とまわり1マスをまとめて飲ませる
      // 巡航・弾道：腐海の隣にある建物のない敵地は、荒廃させれば腐海が伝播して、まわり1マスごと飲まれる（自領が巻き込まれる所は狙わない）
      // 巡航・弾道・戦略核：腐海の隣の敵地を焼けば、荒廃した焼け野原が腐海に飲まれ、腐海はさらに敵地へ育つ（荒廃度81%以上になれば確実に飲まれる）。自領が巻き込まれる所は狙わない
      else if (fkNb && !own) {
        const after = 1 - (1 - devOf(r)) * (kind === 'cruise' ? 0.8 : kind === 'ballistic' ? 0.5 : 0.2);
        v += (val(r.id) * 1.5 + ring.reduce((a, x) => a + fkVal(x), 0)) * w * (after >= FK.fastDev ? 2 : 1) * ((st.factions[r.owner].wrath || 0) > 0.6 ? 1.5 : 1);   // 怒りが高い国は、腐海を育てて大海嘯を後押し
      }
    }
    v += ob * Math.max(1, w);
    { const K = cpuT(st).samK; if (K > 0 && kind !== 'fukai' && kind !== 'purify') v *= (1 - K) + K * Math.pow(1 - samRate(st, r.owner, MISSILE[kind]), samsInRange(st, r.owner, [r.id]).length); }   // むずかしい以上：相手の防空基地に迎撃されにくい目標を選ぶ（撃てる防空基地の数ぶん、通る確率が下がる）
    if (v > bv && canLaunch(st, f, r.id, kind).ok) { bv = v; best = r.id; }
  }
  if (best !== null && launch(st, f, best, kind)) { B.n--; fa.saving = null; }
  else { fa.misNext = st.t + 20; if (kind === 'fukai') fa.saving = null; }   // 腐海ミサイルは荒廃した敵地がなければ撃てないので、別のに切り替える
}

