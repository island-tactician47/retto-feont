// 列島フロント（コア）：1コマの進行
'use strict';
/* ---- 進行 ---- */
function step(st, dt) {
  if (st.over) return;
  st.t += dt;
  if (st.J.space) spacePose(st.J, st.t);   // 太陽系：星は公転する（位置は時刻の関数）
  const F = st.factions;
  const S = ownerSums(st, true);   // v2.46：全勢力の上限・収入を1回で数える（勢力ごとに全地域をなめない）
  st.cnt = S.n;
  for (const f of F) {
    if (!f.alive) continue;
    const mx = mtMul(st, f.id, S.mt[f.id]), ia = inAttack(st, f.id);
    const cap = mx - ia; let tr = f.troops + growRate(st, f.id, mx, ia) * dt;
    if (!Number.isFinite(tr)) {   // v2.48：防衛の兵力が NaN などの異常値になったら、全回復する（攻撃に出ている兵は別に残る）。原因を探せるよう、記録とコンソールに残す
      tr = Number.isFinite(cap) ? cap : 0; st.nanFix = (st.nanFix || 0) + 1;
      addLog(st, `⚠ ${f.short}の防衛兵力が異常値になったので、全回復した`, f.id);
      if (typeof console !== 'undefined' && st.nanFix <= 5) console.warn('[列島フロント] 防衛兵力が異常値→全回復', { key: f.key, t: Math.round(st.t), was: String(f.troops), mx, ia, atk: st.attacks.filter(a => a.att === f.id).length });
    }
    f.troops = Math.max(0, Number.isFinite(cap) ? Math.min(cap, tr) : tr);
    f.gold += gdMul(st, f.id, S.gd[f.id]) * dt;
  }
  for (const r of st.regions) if (r.build) { r.build.left -= dt; if (r.build.left <= 0) { r[r.build.kind] = (r[r.build.kind] || 0) + 1; r.build = null; st.ver = (st.ver || 0) + 1; } }
  stepAttacks(st, dt);
  st.encT = (st.encT || 0) + dt;
  stepMissiles(st); stepClaims(st, dt); stepReserve(st, dt); if (st.vs) stepVS(st); if (st.mw) stepMW(st, dt); if (st.mu) stepMu(st); stepFukai(st, dt);
  if (st.encT >= 1) { st.encT = 0; snapshot(st); if (!st.pacts) { st.pacts = []; st.requests = []; st.refused = {}; st.betrayed = {}; } stepPacts(st); stepEnclosure(st); if (st.fukai) stepIsolated(st); if (st.blocs) stepBlocs(st); for (const f of F) if (f.alive) f.peak = Math.max(f.peak, regionsOf(st, f.id).length); }
  for (const f of F) {
    if (!f.alive || !f.ai) continue;
    f.think -= dt;
    if (f.think <= 0) { const D_ = DIFF[st.diff] || DIFF.normal; f.think = D_.think[0] + rnd() * (D_.think[1] - D_.think[0]); aiDiplomacy(st, f.id); aiThink(st, f.id); }
  }
  checkOver(st);
}
// 被害（焼け野原の跡）を反映した人口
const effPop = (st, rid) => st.J.provs[rid].pop * (st.regions[rid].scar ?? 1);

// 同盟の共同の目標（v2.29）：20秒ごとに、同盟ごとに「みんなで攻める国」を1つ決める。CPUの攻撃・ミサイルの狙いがその国に寄る。
//   プレイヤーの同盟は、プレイヤーが攻めている相手に合わせる。ほかは、同盟の国と多く接していて弱い敵（一位の同盟の国は優先）。ミサイル合戦の全面戦争前は、陸の目標を中立国に、ミサイルの目標を相手の同盟にする
function stepBlocs(st) {
  if (st._btT !== undefined && st.t < st._btT) return; st._btT = st.t + 20;
  st.bt = st.bt || {};
  st.blocs.forEach((b, al) => {
    const mem = st.factions.filter(f => f.alive && f.al === al).map(f => f.id);
    if (!mem.length) { delete st.bt[al]; return; }
    const foe = o => st.factions[o].alive && !allied(st, mem[0], o) && !(st.mw && st.defcon > 1 && mwRivals(st, mem[0], o));   // 陸で攻める相手になりうるか
    let land = -1;
    if (!st.spectator && st.factions[st.player].al === al) { const a = st.attacks.find(x => x.att === st.player && x.def >= 0 && st.factions[x.def].alive && foe(x.def)); if (a) land = a.def; }
    if (land < 0) {
      const sc = new Map();
      for (const m of mem) for (const o of neighborsOf(st, m)) if (foe(o) && !pactOf(st, m, o)) sc.set(o, (sc.get(o) || 0) + 1);
      const prev = st.bt[al] ? st.bt[al].f : -1; let bv = -1;
      for (const [o, n] of sc) { const v = n / (maxTroops(st, o) + 300) * (isLead(st, o) ? 2 : 1) * (o === prev ? 1.4 : 1); if (v > bv) { bv = v; land = o; } }
    }
    let mis = land;
    if (st.mw) { let bm = -1; for (const f of st.factions) if (f.alive && mwRivals(st, mem[0], f.id)) { const v = maxTroops(st, f.id); if (v > bm) { bm = v; mis = f.id; } } }
    st.bt[al] = { f: land, m: mis };
  });
}
