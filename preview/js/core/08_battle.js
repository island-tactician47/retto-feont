// 列島フロント（コア）：戦闘の計算（攻撃コスト・守り）
'use strict';
/* ---- 戦闘 ---- */
// 守り（OpenFront と同じ考え方）：守る兵は国全体で1つ（HP）。地域を1つ取られるたびに「兵力×その地域の広さ÷領土全体の広さ」を失う。
// 攻める側の損は、その分×1.3×（守る側の兵力÷攻める兵、0.6〜2）×（県庁1.6・防衛拠点2.5・港のない海越し1.5）。大軍で攻めるほど安く、小勢だと高くつく
const sizeOf = (st, rid) => Math.sqrt(Math.max(1, st.J.provs[rid].area / 1500));
let SZC = null;   // v2.46：攻撃の進行中（stepAttacks）だけ使う、勢力ごとの地域数の控え。地域が取られたら capture で消す
function sizeSum(st, f) { const C_ = SZC; if (C_) { const v = C_.get(f); if (v !== undefined) return v; } let s = 0; for (const r of st.regions) if (r.owner === f) s++; s = Math.max(1, s); if (C_) C_.set(f, s); return s; }   // v1.8：守りの兵は地域数で割る（広さでは割らない）
function defPer(st, f) { if (f < 0) return C.minGarrison; return st.factions[f].troops / sizeSum(st, f) + C.minGarrison * 0.2; }   // 1地域あたりの兵（密度）
function modOf(st, rid, viaSea, port, from) {
  const r = st.regions[rid], fa = st.factions[r.owner];
  let m = terrainOf(st, rid).mul + C.postBonus[Math.min(C.postCap, r.post || 0)]; if (riverOf(st, from, rid)) m *= TERRAIN.river; if (fa && fa.capital === rid) m *= C.capitalDef; if (st.J.provs[rid].fort) m *= C.fortDef; if (viaSea && !port) m *= C.seaDef; if (st.J.space) m *= spaceLaneDefOf(st, from, rid); return m;
}
const defLossOf = (st, rid) => (st.regions[rid].owner >= 0 ? st.factions[st.regions[rid].owner].troops / sizeSum(st, st.regions[rid].owner) : 0);
function atkCost(st, rid, attTroops, viaSea, port, from) {
  const o = st.regions[rid].owner, T = o >= 0 ? st.factions[o].troops : 0;
  return C.atkLoss * defLossOf(st, rid) * clamp(T / Math.max(1, attTroops), 0.6, 2) * modOf(st, rid, viaSea, port, from) + C.minGarrison * 0.5;
}
// 目安の守り（同じ兵力で攻めた時の損）
function holdOf(st, rid, viaSea, port, from) { const o = st.regions[rid].owner; return atkCost(st, rid, o >= 0 ? Math.max(1, st.factions[o].troops) : 1, viaSea, port, from); }
// 見込み：今の兵で何地域取れるか（回復は無視した概算）
function predict(st, f, def, troops) {
  const regs = st.regions.filter(r => r.owner === def).map(r => ({ id: r.id, sz: 1, m: modOf(st, r.id, false, false) })).sort((a, b) => a.m - b.m);
  let T = st.factions[def].troops, S = regs.reduce((a, r) => a + r.sz, 0), A = troops, n = 0;
  for (const r of regs) {
    const dl = T / Math.max(1, S), cost = (C.atkLoss * dl * clamp(T / Math.max(1, A), 0.6, 2) * r.m + C.minGarrison * 0.5) * (st.factions[f].atkMul || 1);
    if (A < cost) { T -= dl * A / cost; break; }
    A -= cost; T -= dl; S -= r.sz; n++;
  }
  return { n, total: regs.length, left: Math.max(0, Math.round(A)), enemyLeft: Math.max(0, Math.round(T)) };
}
// 攻撃元：目標に接する自領（港があれば港を優先）
function originFor(st, f, rid) {
  const M = map(st.J); let best = null, bs = -1;
  for (const a of M.adj[rid]) { const r = st.regions[a]; if (r.owner !== f) continue; if (st.J.space && spaceSunBlocked(st, a, rid)) continue; /* 太陽に遮られた航路は通れない */ const sea = laneType(st, a, rid) === 2; const s = (sea ? (r.port ? 2 : 0) : riverOf(st, a, rid) ? 2.5 : 3); /* 川を渡らずに済む隣を優先 */ if (s > bs) { bs = s; best = a; } }
  return best;
}
function canAttack(st, f, rid) {
  const r = st.regions[rid]; if (!r || r.owner < 0 || r.owner === f) return false;
  if (st.vs) return false;   // VS腐海：国どうしは戦わない
  if (st.mw && st.defcon > 1 && mwRivals(st, f, r.owner)) return false;   // ミサイル合戦：全面戦争までは西側と東側は陸で戦えない
  if (pactOf(st, f, r.owner)) return false;
  return originFor(st, f, rid) !== null;
}
