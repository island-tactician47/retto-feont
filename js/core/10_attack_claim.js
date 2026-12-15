// 列島フロント（コア）：攻撃の開始・腐海戦の開始・投了・焼け野原の奪取と優先権・腐海の攻略完了
'use strict';
// 腐海戦（v2.19）：腐海の地域を選ぶと、その腐海（所属＝飛び地を含む）への戦争。通常の攻撃と同じ st.attacks に def＝FUKAI・fkG＝所属で入れる（st.factions には入れない）
function canAttackFk(st, f, rid) { const r = st.regions[rid]; return !!r && r.owner === FUKAI && !!st.fukai && originFor(st, f, rid) !== null; }
function attackFk(st, f, rid, ratio) {
  if (!canAttackFk(st, f, rid)) return null;
  const fa = st.factions[f], troops = Math.floor(fa.troops * clamp(ratio, 0.01, 1));
  if (troops < 10) return null;
  const g = st.regions[rid].fkG ?? null;
  fa.troops -= troops;
  const ex = st.attacks.find(a => a.att === f && a.def === FUKAI && a.fkG === g);   // 同じ腐海への攻撃はまとめる
  if (ex) { ex.troops += troops; ex.sent += troops; if (!ex.fronts.some(x => x.rid === rid)) ex.fronts.unshift({ rid, prog: 0, from: originFor(st, f, rid) }); return ex; }
  const a = { id: st.nextAtk++, att: f, def: FUKAI, fkG: g, troops, fronts: [{ rid, prog: 0, from: originFor(st, f, rid) }], sent: troops, taken: 0 };
  st.attacks.push(a);
  return a;
}
function attack(st, f, rid, ratio) {
  if (st.regions[rid] && st.regions[rid].owner === FUKAI) return attackFk(st, f, rid, ratio);
  if (!canAttack(st, f, rid)) return null;
  const fa = st.factions[f], troops = Math.floor(fa.troops * clamp(ratio, 0.01, 1));
  if (!(troops >= 10)) return null;   // v2.48：NaN（割合や兵力が異常値）のときも出さない
  const def = st.regions[rid].owner;
  fa.troops -= troops;
  // 同じ相手への攻撃はまとめる（目標は今回の地域に）
  const ex = st.attacks.find(a => a.att === f && a.def === def);
  if (ex) { ex.troops += troops; ex.sent += troops; if (!ex.fronts.some(x => x.rid === rid)) ex.fronts.unshift({ rid, prog: 0, from: originFor(st, f, rid) }); return ex; }
  const a = { id: st.nextAtk++, att: f, def, troops, fronts: [{ rid, prog: 0, from: originFor(st, f, rid) }], sent: troops, taken: 0 };
  st.attacks.push(a);
  return a;
}
// 勢力に対して攻撃（rid があればそこから、なければ攻めやすい所から）
function attackFaction(st, f, def, ratio, rid) {
  if (def === FUKAI) return rid != null ? attackFk(st, f, rid, ratio) : null;
  if (rid == null || !canAttack(st, f, rid)) {
    rid = null; let bv = Infinity; const M = map(st.J);
    for (const r of st.regions) if (r.owner === def && canAttack(st, f, r.id)) { const v = holdOf(st, r.id, false, false, originFor(st, f, r.id)); if (v < bv) { bv = v; rid = r.id; } }
  }
  return rid == null ? null : attack(st, f, rid, ratio);
}
// 投了：その時点の最大版図で戦歴ポイントを確定して終わる
function resign(st) {
  if (st.over || st.spectator) return false;
  st.over = { win: false, t: st.t, text: `${st.factions[st.player].name}は投了した`, resign: true };
  return true;
}
// 焼け野原を取る：隣の自領から兵を出して数秒で自分の土地にする
function claimCost(st, rid) { const r = st.regions[rid]; if (r.owner === FUKAI) { const g = fkGrp(st, r); return Math.round(fkTroops(g.S || 0, st, g.F) / Math.pow(Math.max(1, g.N || 1), C.defExp)); } return Math.round(C.minGarrison * 3 * sizeOf(st, rid)); }   // 腐海は、その腐海（所属全体、飛び地を含む）の戦力が大きいほど高い（v2.19）
// 焼け野原の優先権（v2.20）：攻めていた地域が焼け野原になったら、その地域の前線がいちばん進んでいた攻撃が、その兵で焼け野原を取りにいく
//   （コストは通常の「取る」と同じ。かかる時間は前線の進み具合のぶん短い、最短で1割）。攻撃の兵が足りなければ、30秒間その国だけが「取る」を出せる
const PRIO_T = 30;
function burntPrio(st, rid) {
  const r = st.regions[rid]; let best = null;
  for (const a of st.attacks) { const x = a.fronts.find(y => y.rid === rid); if (x && st.factions[a.att] && st.factions[a.att].alive && (!best || (x.prog || 0) > (best.x.prog || 0))) best = { a, x }; }
  if (!best) return;
  const { a, x } = best, c = claimCost(st, rid), nm = st.J.provs[rid].name;
  for (const b of st.attacks) b.fronts = b.fronts.filter(y => y.rid !== rid);
  if (!r.claim && a.troops >= c && originFor(st, a.att, rid) !== null) {
    a.troops -= c; const T = 3 * sizeOf(st, rid) * laneTime(st, originFor(st, a.att, rid), rid);
    r.claim = { f: a.att, left: T * (1 - clamp(x.prog || 0, 0, 0.9)), total: T, paid: 0 }; r.prio = null;
    news(st, `🚩 攻めていた${nm}が焼け野原に。攻撃中の兵💂${kF(c)}で取りにいく`, [a.att], 'good');
  } else {
    r.prio = { f: a.att, until: st.t + PRIO_T };
    news(st, `🚩 攻めていた${nm}が焼け野原に。${PRIO_T}秒間の優先権（兵が足りないので、「取る」で取りにいける）`, [a.att], 'good');
  }
}
function canClaim(st, f, rid) {
  const r = st.regions[rid]; if (!r || r.owner !== -1) return { ok: false, why: '焼け野原ではない' };   // v2.19：腐海は腐海戦で攻め取る
  if (r.claim) return { ok: false, why: '取りにいっている勢力がいる' };
  if (r.prio && r.prio.f !== f && st.t < r.prio.until && st.factions[r.prio.f] && st.factions[r.prio.f].alive) return { ok: false, why: `${st.factions[r.prio.f].short}が優先権を持っている（あと${Math.ceil(r.prio.until - st.t)}秒）` };
  if (originFor(st, f, rid) === null) return { ok: false, why: '自領と接していない' };
  if (st.factions[f].troops < claimCost(st, rid)) return { ok: false, why: '兵が足りない' };
  return { ok: true, cost: claimCost(st, rid) };
}
function claim(st, f, rid) {
  const c = canClaim(st, f, rid); if (!c.ok) return false;
  st.regions[rid].prio = null; st.factions[f].troops -= c.cost; const T = 3 * sizeOf(st, rid) * (st.regions[rid].owner === FUKAI ? 2 : 1) * laneTime(st, originFor(st, f, rid), rid); st.regions[rid].claim = { f, left: T, total: T, paid: st.regions[rid].owner === FUKAI ? c.cost : 0 };   // total：画面の進み具合の表示用、paid：腐海の奪還の報酬の元（払った兵）
  return true;
}
// 焼け野原の予約（v2.26）：焼け野原になったら、取れるようになった時点で自動で「取る」。自領と接していない・兵が足りないうちは待つ。
//   戦略核の中心は、まわりが取れて自領と接したところで自動で取りにいく（まわりを取り終わるのを見張らなくてよい）。
//   自分で撃ったミサイルの目標（戦略核は弾頭の落ちる地域すべて）は、自動で予約される。期限（until）を過ぎると消える
function reserve(st, f, rid, until) { const r = st.regions[rid]; if (!r || r.owner === -2 || r.owner === FUKAI) return false; r.resv = { f, until }; return true; }
// 自分の領土がミサイルで焼けたら、その被害範囲を自動で予約する（v2.32。人間の国だけ。CPU は自分で判断する）。期限は手で予約するときと同じ15分
function reserveLost(st, o, rids) {
  const fa = st.factions[o]; if (!fa || fa.ai || !fa.alive) return;
  const hit = rids.filter(x => st.regions[x] && st.regions[x].owner === -1 && reserve(st, o, x, st.t + 900));
  if (hit.length) news(st, `🚩 焼けた${hit.slice(0, 3).map(x => st.J.provs[x].name).join('・')}${hit.length > 3 ? `ほか${hit.length - 3}地域` : ''}を自動で予約した（取れるようになったら取り返す）`, [o], 'good');
}
function unreserve(st, rid) { if (st.regions[rid]) st.regions[rid].resv = null; }
function stepReserve(st, dt) {
  st.rsvT = (st.rsvT || 0) + dt; if (st.rsvT < 0.5) return; st.rsvT = 0;
  for (const r of st.regions) {
    const v = r.resv; if (!v) continue;
    if (st.t > v.until || !st.factions[v.f] || !st.factions[v.f].alive) { r.resv = null; continue; }
    if (r.owner !== -1 || r.claim) continue;
    if (canClaim(st, v.f, r.id).ok && claim(st, v.f, r.id) && !st.factions[v.f].ai) news(st, `🚩 予約していた${st.J.provs[r.id].name}を取りにいく`, [v.f], 'good');
  }
}
function stepClaims(st, dt) {
  for (const r of st.regions) if (r.claim) {
    if (r.owner === FUKAI) { const fa = st.factions[r.claim.f]; if (fa && fa.alive) fa.troops += r.claim.paid || 0; r.claim = null; continue; }   // v2.19：腐海の奪還は腐海戦に変わった（古いセーブの奪還は兵を返して取り消す）
    if (r.owner !== -1 || !st.factions[r.claim.f].alive) { r.claim = null; continue; }
    r.claim.left -= dt; if (r.claim.left <= 0) { const f = r.claim.f; r.claim = null; r.rot = 0; capture(st, r.id, f); }
  }
}
// 腐海の地域を攻め取った（v2.19：腐海戦で地域の攻略が終わったとき。中身は旧 stepClaims の腐海の奪還と同じ）
function fkTaken(st, rid, f, paid) {
  const r = st.regions[rid], nm = fkNameOf(st, rid);
  r.rotCd = st.t + FK.immune; st.fukaiN = Math.max(0, (st.fukaiN || 0) - 1);
  // 奪還の報酬（v2.11）：払った兵×FK.loot の金（上限は戦略核1発ぶん）。CPUは収入と同じ難易度の倍率を掛ける
  const fa = st.factions[f], gold = Math.round(Math.min(MISSILE.strategic.cost, paid * FK.loot) * (fa.ai ? (DIFF[st.diff] || DIFF.normal).inc : 1));
  { const D = fkd(st), was = fa.wrath || 0; fa.wrath = Math.min(1, was + D.wGain * (0.5 + Math.min(1, paid / Math.max(1, maxTroops(st, f)) * 5)));   // 腐海の怒り（v2.12）：取り返すほどたまる
    wrathNote(st, f); }
  if (gold > 0) { fa.gold += gold; addLog(st, `🍄 ${fa.short}が${nm}から${st.J.provs[rid].name}を取り返し、💰${kF(gold)}を得た`, f); news(st, `💰 ${nm}から${st.J.provs[rid].name}を取り返した：報酬💰${kF(gold)}`, [f], 'good'); }
  r.rot = 0; capture(st, rid, f);
  if (st.vs) fa.vsTaken = (fa.vsTaken || 0) + 1;   // VS腐海：腐海から取り返した地域の数
}
