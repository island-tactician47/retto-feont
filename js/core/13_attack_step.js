// 列島フロント（コア）：勝利条件の数え方・撤退・攻撃の進行（前線・見込み）・占領・包囲
'use strict';
const barren = r => r.fd != null;   // 一度腐海に飲まれた土地（不毛な土地）
function liveN(st) {   // 勝利条件の分母：腐海と不毛な土地は数えない
  const k = Math.floor(st.t * 2) + ':' + (st.ver || 0);
  if (st._lnK === k) return st._ln;
  let n = 0; for (const r of st.regions) if (r.owner !== -2 && r.owner !== FUKAI && !barren(r)) n++;
  st._lnK = k; st._ln = n; return n;
}
const winCount = (st, f) => { let n = 0; for (const r of st.regions) if (r.owner === f && !barren(r)) n++; return n; };   // 勝利条件に数える地域数
function retreat(st, aid) {
  const i = st.attacks.findIndex(a => a.id === aid); if (i < 0) return;
  const a = st.attacks[i]; st.factions[a.att].troops += a.troops * 0.7; st.attacks.splice(i, 1);
}
// その攻撃の目標になる地域か（腐海戦は、同じ腐海＝所属の地域。v2.19）
const isAtkT = (st, a, rid) => { const r = st.regions[rid]; return a.def === FUKAI ? r.owner === FUKAI && (r.fkG ?? null) === a.fkG : r.owner === a.def; };
// 腐海の1地域あたりのコスト（所属全体の兵力÷地域数^0.6。claimCost と同じ）
function fkGCost(st, g) { const e = g != null && st.fkGs ? st.fkGs[g] : null; return e ? Math.round(fkTroops(e.S || 0, st, e.F) / Math.pow(Math.max(1, e.N || 1), C.defExp)) : C.minGarrison * 3; }
function nextTarget(st, a, last, excl) {
  const M = map(st.J), fk = a.def === FUKAI;
  let best = null, bv = Infinity;
  const consider = (rid, near) => {
    if (!isAtkT(st, a, rid) || (excl && excl.has(rid))) return;
    const o = originFor(st, a.att, rid); if (o === null) return;
    const sea = laneType(st, o, rid) === 2;
    const v = (fk ? claimCost(st, rid) * (sea && !st.regions[o].port ? C.seaDef : 1) : holdOf(st, rid, sea, st.regions[o].port, o)) * Math.sqrt(Math.max(1, st.J.provs[rid].area / 1500)) * (near ? 1 : 2.5) * (0.85 + rnd() * 0.3);
    if (v < bv) { bv = v; best = rid; }
  };
  if (last !== null) for (const n of M.adj[last]) consider(n, true);   // 取ったばかりの地域を足場に、その隣から
  if (best === null) for (const r of (fk || !SZC ? st.regions : regsOf(st, a.def))) if (isAtkT(st, a, r.id) && M.adj[r.id].some(x => st.regions[x].owner === a.att)) consider(r.id, false);   // v2.46：攻撃の進行中は、相手の地域の一覧（同じ並び）だけを見る   // なければ、自領に接するところから（腐海戦は、その腐海の飛び地も含む）
  return best;
}
function capture(st, rid, f) {
  const r = st.regions[rid], old = r.owner, F = st.factions;
  if (st.cnt) { if (old >= 0) st.cnt[old]--; st.cnt[f]++; }
  if (st.mu && old >= 0 && st.factions[old].anc && f >= 0 && !st.factions[f].anc) st.ancLast = f;   // ムー大陸：最後にムーの地域を取った国（沈めた国）
  r.owner = f; r.build = null; r.exo = false; st.ver = (st.ver || 0) + 1; if (SZC) SZC.clear();   // exo：最初から本土と陸続きでない飛び地（v2.25）。取られたら外れる
  if (f === -1 && st.attacks) burntPrio(st, rid);   // v2.20：攻めていた地域が焼け野原になったら、攻撃軍が優先して取りにいく
  if (st.rep) st.rep.ev.push(Math.round(st.t * 10) / 10, rid, f);
  if (r.post) r.post--;   // 要塞は取られると1段壊れ、残りは取った側のものになる
  // 首都決戦：敵の県庁を落とすと、その勢力の金の半分を奪う
  if (old >= 0 && f >= 0 && F[old].capital === rid && F[old].gold > 0) {
    const g = Math.floor(F[old].gold * C.capitalLoot); F[old].gold -= g; F[f].gold += g;
    if (g >= 1) addLog(st, `💰 ${F[f].short}が${F[old].short}の県庁を落とし、金${g >= 1000 ? Math.round(g / 1000) + 'k' : g}を奪った`, f);
  }
  if (old >= 0 && F[old].capital === rid) {
    const rest = regionsOf(st, old);
    if (rest.length) {
      // 新しい県庁は「いちばん大きいかたまり」の中で人口最大の地域へ（切り離された小さい飛び地に移ると、本体が包囲で丸ごと降ってしまうため）
      const big = compsOf(st, rest.map(x => x.id))[0];
      const nc = st.regions[big.reduce((b, id) => st.J.provs[id].pop > st.J.provs[b].pop ? id : b, big[0])];
      F[old].capital = nc.id; F[old].troops *= 0.8;
      addLog(st, `${F[old].short}の県庁が陥落し、${st.J.provs[nc.id].name}へ移った`, old);
    }
  }
  if (old >= 0 && !regionsOf(st, old).length) eliminate(st, old, f);
}
function eliminate(st, f, by) {
  const F = st.factions; F[f].alive = false; F[f].troops = 0;
  (st.elim = st.elim || []).push({ f, by, t: st.t });
  st.attacks = st.attacks.filter(a => { if (a.att === f) return false; return true; });
  if (st.pacts) st.pacts = st.pacts.filter(p => p.a !== f && p.b !== f);
  addLog(st, `【滅亡】${F[f].name}は${by >= 0 ? F[by].short + 'に' : ''}併呑された`, f);
}
const inAttack = (st, f) => st.attacks.reduce((t, a) => t + (a.att === f ? a.troops : 0), 0);
// 見込み（v2.19）：満タンまでの残り時間が短い前線から順にコストを積み上げ、残りの兵で足りるか。
//   x.od＝残りの兵÷そこまでのコストの合計、x.os＝0 優勢（1.25以上）・1 接戦（1〜1.25）・2 劣勢（1未満）。境目の前後3%は前の状態のまま（ちらつき防止）
//   a.os＝前線のうちいちばん悪い状態、a.nOk＝今の兵で取れる見込みの地域数
function frontOdds(a) {
  const fr = a.fronts.filter(x => x.c > 0 && x.v > 0).sort((p, q) => (1 - p.prog) / p.v - (1 - q.prog) / q.v);
  const lv = od => od < 1 ? 2 : od < 1.25 ? 1 : 0;
  let sum = 0, ok = 0;
  for (const x of fr) {
    sum += x.c; x.od = a.troops / sum; if (x.od >= 1) ok++;
    const p = x.os || 0; let s = lv(x.od);
    if (s > p && lv(x.od * 1.03) <= p) s = p; else if (s < p && lv(x.od / 1.03) >= p) s = p;
    x.os = s;
  }
  a.nOk = ok; a.os = fr.reduce((m, x) => Math.max(m, x.os || 0), 0);
}
// 多正面のデバフ（v2.28）：同時に攻めている（30秒以内に攻めた）勢力が2つ目から、攻撃の損が+15%ずつ（最大+45%）。
//   自分を攻めている相手（反撃）と腐海は数えない。a.att の勢力ごとに、最後に攻めた時刻を fa.mfT[相手] に持つ
const MF_SEC = 30, MF_ADD = 0.15, MF_MAX = 0.45;
function multiFront(st, a) {
  const fa = st.factions[a.att]; fa.mfT = fa.mfT || {}; fa.mfT[a.def] = st.t;
  let n = 0;
  for (const o in fa.mfT) {
    const id = +o;
    if (st.t - fa.mfT[o] > MF_SEC || !st.factions[id] || !st.factions[id].alive) { if (st.t - fa.mfT[o] > MF_SEC) delete fa.mfT[o]; continue; }
    if (st.attacks.some(x => x.att === id && x.def === a.att && x.troops > 0)) continue;
    n++;
  }
  return 1 + Math.min(MF_MAX, MF_ADD * Math.max(0, n - 1));
}
function stepAttacks(st, dt) {   // v2.46：地域数の控え（sizeSum）を、この中だけ使う
  SZC = new Map(); OL.delete(st);
  try { stepAttacks0(st, dt); } finally { SZC = null; }
}
function stepAttacks0(st, dt) {
  const J = st.J, F = st.factions;
  // 攻め合い：互いへの攻撃は、まず兵どうしで相殺する（残った方だけが進む）
  const byPair = new Map(); for (const x of st.attacks) { const k = x.att + ',' + x.def; const l = byPair.get(k); if (l) l.push(x); else byPair.set(k, [x]); }   // v2.46：向きごとの攻撃の一覧（並びは st.attacks と同じ）
  for (const a of st.attacks) {
    const b = (byPair.get(a.def + ',' + a.att) || []).find(x => x.troops > 0);
    if (b && a.troops > 0) { const m = Math.min(a.troops, b.troops); a.troops -= m; b.troops -= m; }
  }
  for (const a of st.attacks.slice()) {
    const fa = F[a.att], fk = a.def === FUKAI, end = (back = 1) => { if (fa.alive) fa.troops += Math.max(0, a.troops) * back; st.attacks.splice(st.attacks.indexOf(a), 1); };
    if (a.troops < 1) { st.attacks.splice(st.attacks.indexOf(a), 1); continue; }
    if (!fa.alive || (!fk && (!F[a.def] || !F[a.def].alive))) { end(); continue; }
    const def = fk ? null : F[a.def];   // 腐海戦（v2.19）：相手は勢力ではない（st.factions を見ない）
    // 前線の数：兵が多いほど同時に多くの地域へ（最大4）。腐海戦は1地域のコストを密度の代わりに使う
    const dens = fk ? fkGCost(st, a.fkG) : defPer(st, a.def);
    const want = clamp(Math.ceil(a.troops / (dens * 4 + 200)), 1, C.maxFronts * (warOf(st, a.att) ? 2 : 1));   // 総力戦中は前線を2倍まで広げる
    a.fronts = a.fronts.filter(x => isAtkT(st, a, x.rid) && originFor(st, a.att, x.rid) !== null);   // 取られた・つながらなくなった目標は外す（腐海戦で他国が先に取った地域も）
    while (a.fronts.length < want) { const nx = nextTarget(st, a, a.lastCap ?? null, new Set(a.fronts.map(x => x.rid))); if (nx === null) break; a.fronts.push({ rid: nx, prog: 0 }); }
    if (!a.fronts.length) { end(); continue; }
    const share = a.troops / a.fronts.length;
    const mfMul = fk ? 1 : multiFront(st, a);
    let dead = false;
    for (const x of a.fronts.slice()) {
      const from = originFor(st, a.att, x.rid); if (from === null) continue; x.from = from;
      const sea = laneType(st, from, x.rid) === 2, port = st.regions[from].port > 0;
      const cost = fk ? claimCost(st, x.rid) * (fa.atkMul || 1) : atkCost(st, x.rid, a.troops, sea, port, from) * (fa.atkMul || 1) * (def.defMul || 1) * mfMul;
      const size = sizeOf(st, x.rid);
      const v = C.atkSpeed * Math.pow(clamp(share / cost, 0.3, 6), 0.6) / size * (sea && !port ? C.seaSlow : 1) / laneTime(st, from, x.rid) * (fk ? FK.atkSpd : 1);   // 腐海戦は FK.atkSpd 倍（兵が同等なら旧来の奪還と同じ 6秒×広さ）
      x.c = cost; x.v = v;
      x.prog += dt * v;
      if (x.prog < 1) continue;
      if (fk) {   // 腐海戦：腐海の兵は減らない（旧来の奪還と同じ）。足りなければ取れずに尽きる
        if (a.troops >= cost) { a.troops -= cost; fkTaken(st, x.rid, a.att, cost); a.taken++; a.lastCap = x.rid; a.fronts.splice(a.fronts.indexOf(x), 1); }
        else { a.troops = 0; break; }
        continue;
      }
      const dl = defLossOf(st, x.rid);
      if (a.troops >= cost) {
        a.troops -= cost; def.troops = Math.max(0, def.troops - dl);
        capture(st, x.rid, a.att); a.taken++; a.lastCap = x.rid;
        a.fronts.splice(a.fronts.indexOf(x), 1);
        if (!def.alive) { dead = true; break; }
      } else {   // 兵が足りない：取れずに尽きるが、相手もその分は失う
        def.troops = Math.max(0, def.troops - dl * a.troops / cost); a.troops = 0; break;
      }
    }
    if (dead) { end(); continue; }
    if (a.troops < 1) { st.attacks.splice(st.attacks.indexOf(a), 1); continue; }
    frontOdds(a);
  }
}
// v2.46：勢力ごとの地域の一覧を、地域を1回なめて作る（regionsOf と同じ並び）。包囲・孤立の判定の中だけで使い、st.ver が変わったら（地域が取られたら）作り直す
const OL = new WeakMap();   // 保存（JSON）に入らないよう、st の外に持つ
function ownerLists(st) {
  const c = OL.get(st); if (c && c.v === st.ver) return c.m;
  const m = new Map(); for (const r of st.regions) { let a = m.get(r.owner); if (!a) m.set(r.owner, a = []); a.push(r); }
  OL.set(st, { v: st.ver, m }); return m;
}
const regsOf = (st, f) => ownerLists(st).get(f) || [];
// 地域の集合を、つながったかたまりに分ける（大きい順）
function compsOf(st, ids) {
  const M = map(st.J), mine = new Set(ids), seen = new Set(), out = [];
  for (const s of ids) {
    if (seen.has(s)) continue;
    const comp = [s]; seen.add(s);
    for (let i = 0; i < comp.length; i++) for (const w of M.adj[comp[i]]) if (mine.has(w) && !seen.has(w)) { seen.add(w); comp.push(w); }
    out.push(comp);
  }
  return out.sort((a, b) => b.length - a.length);
}
// 包囲：県庁のあるかたまりとも、いちばん大きいかたまりともつながっていない飛び地が、1つの勢力に完全に囲まれたら、その勢力のものになる
function stepEnclosure(st) {
  const M = map(st.J); OL.delete(st);   // 一覧は毎回ここで作り直す（この中では地域が取られると st.ver が変わる）
  for (const f of st.factions) {
    if (!f.alive) continue;
    const ids = regsOf(st, f.id).map(r => r.id), mine = new Set(ids);
    const comps = compsOf(st, ids);
    for (let ci = 1; ci < comps.length; ci++) {   // 0番目（いちばん大きいかたまり）は包囲で降らない
      const comp = comps[ci];
      if (comp.includes(f.capital)) continue;      // 県庁のあるかたまりも降らない
      if (comp.some(v => st.regions[v].exo)) continue;   // v2.25：最初から飛び地だった所（アラスカなど）は、囲まれても降らない（直接攻められれば取られる）
      const around = new Set(); for (const v of comp) for (const w of M.adj[v]) if (!mine.has(w)) around.add(st.regions[w].owner);
      around.delete(-2);
      if (st.blocs && around.size > 1 && [...around].every(o => o >= 0 && allied(st, o, [...around][0]) || o === [...around][0])) {   // v2.29：同じ同盟の国が囲んだときも包囲（いちばん多く接している国のものになる）
        const cn = new Map(); for (const v of comp) for (const w of M.adj[v]) if (!mine.has(w)) { const o = st.regions[w].owner; if (o >= 0) cn.set(o, (cn.get(o) || 0) + 1); }
        const by = [...cn.entries()].sort((a, b) => b[1] - a[1])[0][0]; for (const v of comp) capture(st, v, by); addLog(st, `${f.short}の飛び地（${comp.length}地域）が${st.factions[by].short}（同盟）に包囲され降った`, f.id); continue;
      }
      if (around.size === 1) { const by = [...around][0]; if (by >= 0) { for (const v of comp) capture(st, v, by); addLog(st, `${f.short}の飛び地（${comp.length}地域）が${st.factions[by].short}に包囲され降った`, f.id); } }
    }
  }
}


// 孤立した飛び地の崩壊（v2.29）：まわりが腐海か海だけで、ほかの勢力の領土にもつながらない小さな飛び地（5地域まで）は、
//   腐海に囲まれたまま90秒たつと補給を絶たれて崩壊し、焼け野原になる（終盤に、腐海の向こうにぽつんと残った敵領土をミサイルで1つずつ潰す手間をなくす）。
//   対象は陸地の飛び地だけ（4地域まで）。陸続きの地塊が小さい島（ISO.island 地域未満）にある領土は、そのまま残る。プレイヤーの領土は対象外。最後の飛び地（首都）が崩壊すれば、その勢力は滅亡する
const ISO = { max: 4, wait: 90, island: 15 };
function landmassSize(M, v) {   // 陸続き（海峡・航路を除く）の地塊の大きさ（持ち主は問わない。地図ごとに1回だけ数える）
  const lm = M.lmSize || (M.lmSize = new Array(M.adj.length).fill(0));
  if (!lm[v]) { const seen = new Set([v]), q = [v]; for (let i = 0; i < q.length; i++) for (const w of M.land[q[i]]) if (!seen.has(w)) { seen.add(w); q.push(w); } for (const x of q) lm[x] = q.length; }
  return lm[v];
}
function stepIsolated(st) {
  OL.delete(st); const M = map(st.J), seen = st.iso = st.iso || {}, now = new Set();
  for (const f of st.factions) {
    if (!f.alive || f.id === st.player && !st.spectator) continue;
    const ids = regsOf(st, f.id).map(r => r.id); if (!ids.length) continue;
    for (const comp of compsOf(st, ids)) {
      if (comp.length > ISO.max || landmassSize(M, comp[0]) < ISO.island) continue;   // 島はそのまま残す
      const mine = new Set(comp); let iso = true;
      for (const v of comp) { for (const w of M.adj[v]) if (!mine.has(w)) { const o = st.regions[w].owner; if (o !== FUKAI && o !== -2) { iso = false; break; } } if (!iso) break; }
      if (!iso) continue;
      const key = f.id + ':' + Math.min(...comp); now.add(key);
      if (seen[key] == null) { seen[key] = st.t; news(st, `🍄 ${f.short}の飛び地（${comp.length}地域）が腐海に囲まれて孤立した（${ISO.wait}秒で崩壊）`, st.factions.filter(x => x.alive && x.id !== f.id).map(x => x.id), 'warn'); continue; }
      if (st.t - seen[key] < ISO.wait) continue;
      addLog(st, `🍄 ${f.short}の孤立した飛び地（${comp.length}地域）は補給を絶たれて崩壊した`, f.id);
      for (const v of comp) { const r = st.regions[v]; r.city = 0; r.factory = 0; r.port = 0; r.post = 0; r.silo = 0; r.sam = 0; r.build = null; r.claim = null; r.scar = Math.min(r.scar ?? 1, 0.4); capture(st, v, -1); }
      delete seen[key];
    }
  }
  for (const k of Object.keys(seen)) if (!now.has(k)) delete seen[k];
}
