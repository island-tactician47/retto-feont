// 列島フロント（コア）：ミサイル・防空基地
'use strict';
/* ---- ミサイル ---- */
const wrapDx = (J, dx) => { if (!J.wrap) return dx; dx = ((dx % J.W) + J.W) % J.W; return dx > J.W / 2 ? dx - J.W : dx; };   // 左右がつながった地図では近い回りで測る
const pdist = (st, a, b) => Math.hypot(wrapDx(st.J, st.J.provs[a].x - st.J.provs[b].x), st.J.provs[a].y - st.J.provs[b].y);
// 渡河・上陸の距離の遅れ（v2.28）：航路・川・海峡をまたぐ移動は、100kmまでは変わらず、そこから400kmごとに+1倍かかる（最大5倍）。陸続きは1倍
let SPACE_SLOW = 1.3;   // 太陽系：侵攻・奪取・腐海の歩みの所要時間にかかる倍率（全体の長さの調整用。日本・世界には効かない）
const laneTime = (st, a, b) => st.J.space ? SPACE_SLOW * ((a === null || a === undefined || laneType(st, a, b) === 0) ? 1 : spaceLaneK(pdist(st, a, b))) : (a === null || a === undefined || laneType(st, a, b) === 0) ? 1 : Math.min(5, 1 + Math.max(0, pdist(st, a, b) - 100) / 400);
// 撃てる基地（射程内で装填済み、いちばん近い所）
function siloFor(st, f, target, kind) {
  let best = null, bd = Infinity;
  for (const r of st.regions) if (r.owner === f && r.silo && !(r.siloCd > st.t) && !r.build) { const d = pdist(st, r.id, target); if (d <= MISSILE[kind].range && d < bd) { bd = d; best = r.id; } }
  return best;
}
function canLaunch(st, f, target, kind) {
  const r = st.regions[target], M_ = MISSILE[kind], fa = st.factions[f];
  if (M_.fukai && !st.fukai) return { ok: false, why: '腐海なしの設定' };
  if (M_.purify && !st.vs) return { ok: false, why: 'VS腐海モードだけ' };
  if (st.mw && kind === 'strategic' && st.defcon > 2) return { ok: false, why: `戦略核は DEFCON 2 から（今は ${st.defcon}）` };
  if (st.vs && M_.fukai) return { ok: false, why: 'VS腐海モードでは使えない' };
  if (st.vs && r && r.owner !== FUKAI) return { ok: false, why: 'VS腐海モードでは腐海にしか撃てない' };
  if (M_.purify && (!r || r.owner !== FUKAI)) return { ok: false, why: '腐海ではない' };
  const waste = r && ((M_.fukai && r.owner === -1) || (!M_.fukai && r.owner === FUKAI));   // 腐海ミサイルは焼け野原にも、ほかのミサイルは腐海にも撃てる（腐海を焼くと荒廃度が上がり、かえって強くなる）
  if (!r || (!waste && r.owner < 0) || r.owner === f) return { ok: false, why: '敵の地域ではない' };
  if (M_.fukai && devOf(r) <= 1e-9) return { ok: false, why: '荒廃していない土地には効かない' };
  if (!waste && pactOf(st, f, r.owner)) return { ok: false, why: '不可侵条約中' };
  if (!st.regions.some(x => x.owner === f && x.silo)) return { ok: false, why: 'ミサイル基地がない' };
  const sf = siloFor(st, f, target, kind);
  if (sf === null) return { ok: false, why: st.regions.some(x => x.owner === f && x.silo && pdist(st, x.id, target) <= M_.range) ? '装填中' : '射程外' };
  if (fa.gold < missileCost(st, f, kind)) return { ok: false, why: '金が足りない' };
  return { ok: true, from: sf };
}
function launch(st, f, target, kind) {
  const c = canLaunch(st, f, target, kind); if (!c.ok) return null;
  const fa = st.factions[f], M_ = MISSILE[kind];
  fa.gold -= missileCost(st, f, kind); fa.fired = fa.fired || {}; fa.fired[kind] = (fa.fired[kind] || 0) + 1; st.regions[c.from].siloCd = st.t + SILO_CD * (st.mw ? MW.cd : 1);
  const d = pdist(st, c.from, target);
  if (st.mw && mwRivals(st, f, st.regions[target].owner)) {   // ミサイル合戦：陣営どうしの発射で緊張がたまる。戦略核を撃ち込まれた CPU の陣営は戦略核で撃ち返す
    st.tension = (st.tension || 0) + (MW.tension[kind] || 0);
    const v = st.factions[st.regions[target].owner];
    if (kind === 'strategic' && v.ai) { v.saving = 'strategic'; v.misNext = 0; v.mwRev = f; }
    if (fa.mwRev === st.regions[target].owner) fa.mwRev = null;
  }
  const m = { id: st.nextMis++, owner: f, kind, from: c.from, to: target, def: st.regions[target].owner, t0: st.t, eta: st.t + Math.max(4, d / M_.speed) };
  (st.missiles = st.missiles || []).push(m);
  if (st.rep) (st.rep.mis = st.rep.mis || []).push(Math.round(m.t0 * 10) / 10, Math.round(m.eta * 10) / 10, m.from, m.to, m.kind === 'strategic' ? 2 : m.kind === 'ballistic' ? 1 : m.kind === 'fukai' ? 3 : 0, m.owner);   // リプレイ用：発射の記録
  if (!fa.ai) { const until = m.eta + 180; for (const x of kind === 'strategic' ? nukePoints(st, target) : kind === 'cruise' || kind === 'ballistic' ? [target] : []) reserve(st, f, x, until); }   // v2.26：自分で撃ったミサイルで焼ける地域は、自動で予約（焼けたら自動で取る）
  if (m.def >= 0) addHate(st, m.def, f, kind === 'strategic' || kind === 'fukai' ? 80 : kind === 'ballistic' ? 60 : 25);
  addLog(st, `${M_.icon} ${fa.short}が${m.def >= 0 ? st.factions[m.def].short + 'の' : m.def === FUKAI ? '腐海の' : '焼け野原の'}${st.J.provs[target].name}へ${M_.name}を発射`, f);
  if (m.def >= 0) news(st, `🚨 ${fa.short}が${st.J.provs[target].name}へ${M_.name}を発射！ 着弾まで約${Math.round(m.eta - st.t)}秒`, [m.def], 'warn');
  return m;
}
function hitRegion(r, heavy) {
  if (heavy) { r.city = Math.floor(r.city / 2); r.factory = Math.floor(r.factory / 2); r.post = Math.max(0, (r.post || 0) - 1); r.silo = 0; r.sam = 0; r.port = 0; }
  else { r.city = Math.max(0, r.city - 1); r.factory = Math.max(0, r.factory - 1); r.post = Math.max(0, (r.post || 0) - 1); r.silo = Math.max(0, r.silo - 1); r.sam = Math.max(0, r.sam - 1); }
  r.build = null;
}
// 攻勢元の焼却（v2.35）：地域が焼け野原になる直前に呼ぶ。その地域を攻勢元（x.from）にしている敵の前線（攻撃の兵力は前線の数で均等に割る）の分から、rate の割合の兵力が消え、前線の進み具合は0に戻る。
// 焼け野原になる地域だけが対象（弾道の爆風だけ受けた隣・防衛拠点を削られただけの巡航は呼ばない）
function originStrike(st, rid, rate, shooter) {
  const o = st.regions[rid].owner; if (o < 0) return 0;
  let lost = 0;
  for (const a of st.attacks) {
    if (a.att !== o || !a.fronts.length) continue;
    const per = a.troops / a.fronts.length; let l = 0;
    for (const x of a.fronts) if (x.from === rid) { l += per * rate; x.prog = 0; }
    if (l > 0) { a.troops = Math.max(0, a.troops - l); lost += l; }
  }
  if (lost > 0) {
    const F = st.factions, nm = st.J.provs[rid].name;
    news(st, `🔥 ${F[shooter].short}が${F[o].short}の攻勢元${nm}を焼き払い、攻撃隊の兵力が${kF(lost)}消えた`, [shooter], 'good');
    news(st, `🔥 攻勢元${nm}が${F[shooter].short}に焼かれ、攻撃隊の兵力が${kF(lost)}消えた`, [o], 'bad');
    addLog(st, `🔥 ${F[o].short}の攻勢元${nm}が焼かれ、攻撃隊の兵力が${kF(lost)}消えた`, o);
  }
  return lost;
}
// CPU 用：この地域を焼いたとき、自分（f）を攻めている敵の攻撃隊から消せる兵力の見込み（敵の最大兵力に対する割合を、地域の価値と同じくらいの大きさに）
function originBonus(st, f, rid, kind) {
  const r = st.regions[rid]; if (r.owner < 0 || (kind === 'cruise' && r.post > 0)) return 0;
  let b = 0;
  for (const a of st.attacks) { if (a.att !== r.owner || a.def !== f || !a.fronts.length) continue; for (const x of a.fronts) if (x.from === rid) b += a.troops / a.fronts.length / Math.max(1, maxTroops(st, a.att)); }
  return b * 40 * (ORIGIN_RATE[kind] || 0);
}
// 戦略核：目標と、陸続きの隣の地域（海峡・航路の先は除く。持ち主を問わない。自分の領土・焼け野原も含む）に1発ずつ弾頭。
// 迎撃は、各地域の持ち主の防空基地（守備範囲内・装填済み）が近い順に、残った弾頭を撃つ（v2.18）
// 着弾の被害が及ぶ隣：太陽系では星の中だけ（星をまたがない）。ほかは従来どおり航路・海峡の先も含む
const blastNb = (st, rid) => st.J.space ? map(st.J).land[rid] : map(st.J).adj[rid];
const nukePoints = (st, rid) => { const M = map(st.J); return [rid].concat(M.land[rid].filter(a => st.regions[a].owner !== -2)); };   // 陸続きだけ（海峡・航路の先は含まない）
// 防空基地：持ち主 o の、目標（複数なら最も近いもの）から SAM_R 以内で装填済みの基地を近い順に（v2.18：外れたら次の基地が撃つ）
function samsInRange(st, o, targets) {
  const out = [];
  for (const r of st.regions) {
    if (r.owner !== o || !r.sam || r.samCd > st.t) continue;
    const d = Math.min(...targets.map(x => pdist(st, r.id, x)));
    if (d <= SAM_R) out.push({ r, d });
  }
  return out.sort((a, b) => a.d - b.d).map(x => x.r);
}
const samRate = (st, o, M_) => M_.intercept + (0.95 - M_.intercept) * (st.factions[o].samBoost || 0);
function hitStrategic(st, m) {
  const F = st.factions, M_ = MISSILE.strategic;
  const pts = nukePoints(st, m.to);
  const byOwner = {}; for (const x of pts) (byOwner[st.regions[x].owner] = byOwner[st.regions[x].owner] || []).push(x);
  const landed = [];
  for (const ok in byOwner) {
    const o = +ok, list = byOwner[ok];
    if (o < 0) { landed.push(...list); continue; }
    // 近い基地から順に、残った弾頭を迎撃する（撃ち漏らしがあれば次の基地へ。全弾落とすか、装填済みの基地がなくなるまで）
    const sams = samsInRange(st, o, list);
    if (!sams.length) { landed.push(...list); continue; }
    const rate = samRate(st, o, M_);
    let got = list, sam = sams[0], nUsed = 0;
    for (const b of sams) {
      if (!got.length) break;
      b.samCd = st.t + SAM_CD; nUsed++;
      got = got.filter(() => rnd() >= rate);
    }
    landed.push(...got);
    if (got.length < list.length) { news(st, `🛡 迎撃成功！${F[m.owner].short}の戦略核の弾頭${list.length}発のうち${list.length - got.length}発を撃ち落とした${got.length ? `（残り${got.length}発が着弾）` : '（全弾迎撃）'}`, [o], 'good'); news(st, `✖ 戦略核の弾頭${list.length}発のうち${list.length - got.length}発を${F[o].short}に迎撃された`, [m.owner], 'bad'); }
    if (got.length < list.length) addLog(st, `📡 ${F[o].short}の防空基地（${st.J.provs[sam.id].name}${nUsed > 1 ? `ほか${nUsed - 1}基` : ''}）が${F[m.owner].short}の${M_.name}の弾頭${list.length}発のうち${list.length - got.length}発を迎撃した`, o);
  }
  if (!landed.length) return;
  // 兵の損害：持ち主ごとに「各地域が兵力の上限に占める割合×（目標0.9・隣0.6）」の合計
  const loss = {};
  for (const x of landed) {
    const o = st.regions[x].owner; if (o < 0) continue;
    const p = st.J.provs[x], r = st.regions[x], mx = Math.max(1, maxTroops(st, o));
    loss[o] = (loss[o] || 0) + regionTroops(st, x) / mx * (x === m.to ? M_.kill : M_.killNb);
  }
  const tb = {}; for (const o in loss) tb[o] = F[o].troops;
  for (const o in loss) { F[o].troops = Math.max(0, F[o].troops * (1 - Math.min(1, loss[o]))); if (+o !== m.owner) addHate(st, +o, m.owner, 80); }
  const sn = landed.map(x => ({ x, o: st.regions[x].owner, s: snapR(st, x) }));
  for (const x of landed) {
    const r = st.regions[x];
    if (muShield(st, x)) { boom(st, { rid: x, t: st.t, kind: x === m.to ? 'ballistic' : 'cruise' }); continue; }   // ムーの王都の結界
    r.city = 0; r.factory = 0; r.port = 0; r.post = 0; r.silo = 0; r.sam = 0; r.build = null; r.claim = null;
    r.scar = Math.max(0, (r.scar ?? 1) * (x === m.to ? 0.2 : 0.5)); burn(r, x === m.to ? 0.2 : 0.5);
    boom(st, { rid: x, t: st.t, kind: x === m.to ? 'ballistic' : 'cruise' });
    if (r.owner >= 0) { originStrike(st, x, ORIGIN_RATE.strategic, m.owner); capture(st, x, -1); }
  }
  for (const o of new Set(sn.filter(e => e.o >= 0).map(e => e.o))) reserveLost(st, o, sn.filter(e => e.o === o).map(e => e.x));   // v2.32：焼けた自領を自動で予約
  { // 被害（持ち主ごと）と戦果
    const P = st.J.provs, grp = {};
    for (const e of sn) { const g = grp[e.o] = grp[e.o] || { n: 0, pop: 0, bl: BLD.map(() => 0), names: [] }, b = bsnap(st.regions[e.x]); g.n++; g.pop += e.s.pop - P[e.x].pop * (st.regions[e.x].scar ?? 1); e.s.b.forEach((v, j) => { g.bl[j] += Math.max(0, v - b[j]); }); g.names.push(P[e.x].name); }
    let tp = 0, tn = 0; const tbl = BLD.map(() => 0);
    for (const o in grp) {
      const g = grp[o];
      if (+o >= 0) news(st, `☢ 戦略核が着弾！${g.names.slice(0, 3).join('・')}${g.n > 3 ? `ほか${g.n - 3}地域` : ''}が焼け野原に（人口−${pplF(g.pop)}・建物 ${bltext(g.bl)}・兵力−${kF(Math.max(0, (tb[o] ?? F[o].troops) - F[o].troops))}）`, [+o], 'bad');
      if (+o !== m.owner) { tp += g.pop; tn += g.n; g.bl.forEach((v, j) => { tbl[j] += v; }); }
    }
    news(st, `🎯 戦果：戦略核が${P[m.to].name}一帯に着弾（${tn}地域が焼け野原・人口−${pplF(tp)}・建物 ${bltext(tbl)}を破壊）`, [m.owner], 'good');
  }
  st.ver = (st.ver || 0) + 1;
  addLog(st, `☄ ${F[m.owner].short}の戦略核が${st.J.provs[m.to].name}一帯に着弾（弾頭${landed.length}発、${landed.length}地域が焼け野原）`, m.def);
}
// 浄化ミサイル（v2.23、VS腐海だけ）：着弾した腐海を焼け野原に戻し、荒廃度を下げる（普通のミサイルと逆）。まわりの同じ腐海の荒廃度も下げ、
//   その腐海の充足率（兵力）を一時的に削る。浄化した土地はしばらく侵食されない。腐海戦で攻めていた地域なら、攻撃軍がそのまま取りにいく（v2.20 の優先権）
function purifyHit(st, m) {
  const R = st.regions, M = map(st.J), tr = R[m.to], g = tr.fkG, nm = fkNameOf(st, m.to), F = st.factions;
  boom(st, { rid: m.to, t: st.t, kind: 'cruise' }); kaiBurn(st, m.to, m.owner);
  for (const x of landAdj(st, M, m.to)) if (R[x].owner === FUKAI && R[x].fkG === g && R[x].fd > 0) R[x].fd = Math.max(0.02, R[x].fd * VS.pfNb);
  for (const r of R) if (r.owner === FUKAI && r.fkG === g) r.fp = Math.max(0, (r.fp ?? 1) - VS.pfF);
  if (g != null && st.fkGs && st.fkGs[g]) st.fkGs[g].F = Math.max(0, (st.fkGs[g].F ?? 1) - VS.pfF);
  tr.fd = (tr.fd || 0) * VS.pfSelf; tr.rot = 0; tr.rotCd = st.t + VS.immune; tr.hold = 0; tr.arm = null; tr.claim = null;
  capture(st, m.to, -1); st.fukaiN = Math.max(0, (st.fukaiN || 0) - 1);
  F[m.owner].vsPur = (F[m.owner].vsPur || 0) + 1;
  addLog(st, `🌿 ${F[m.owner].short}の浄化ミサイルが${nm}（${st.J.provs[m.to].name}）を浄化した`, -1);
  news(st, `🎯 戦果：浄化ミサイルで${nm}の${st.J.provs[m.to].name}を浄化（まわりの腐海も弱まり、兵力が一時的に${Math.round(VS.pfF * 100)}%減った）`, [m.owner], 'good');
}
// 飛んでいる間に目標が焼け野原（持ち主なし）になっていた巡航・弾道（v2.25）：目標はさらに荒れ（荒廃度が上がる）、
//   弾道は、もとの持ち主（m.def）の隣の地域にも被害を与える（建物−1段階・兵力を削る）。以前は何も起きなかった
function wasteHit(st, m) {
  const F = st.factions, M = map(st.J), tr = st.regions[m.to], M_ = MISSILE[m.kind], nm = st.J.provs[m.to].name, cr = m.kind === 'cruise', mul = cr ? 0.8 : 0.5;
  boom(st, { rid: m.to, t: st.t, kind: m.kind });
  tr.city = 0; tr.factory = 0; tr.port = 0; tr.post = 0; tr.silo = 0; tr.sam = 0; tr.build = null; tr.claim = null;
  tr.scar = Math.max(0, (tr.scar ?? 1) * mul); burn(tr, mul);
  let extra = '';
  if (!cr && m.def >= 0 && F[m.def] && F[m.def].alive) {
    const d = F[m.def], mx = Math.max(1, maxTroops(st, m.def)), area = blastNb(st, m.to).filter(a => st.regions[a].owner === m.def);
    if (area.length) {
      const loss = d.troops * area.reduce((s, x) => s + regionTroops(st, x) / mx, 0) * M_.kill;
      for (const x of area) hitRegion(st.regions[x], false);
      d.troops = Math.max(0, d.troops - loss);
      extra = `、隣の${area.length}地域の建物を壊し兵力−${kF(loss)}`;
      news(st, `💥 ${M_.name}が${nm}（すでに焼け野原）に着弾し、隣の${area.length}地域が被害を受けた（兵力−${kF(loss)}）`, [m.def], 'bad');
    }
  }
  st.ver = (st.ver || 0) + 1;
  addLog(st, `${M_.icon} ${F[m.owner].short}の${M_.name}が、すでに焼け野原の${nm}に着弾（荒廃度 ${Math.round(devOf(tr) * 100)}%${extra}）`, m.def);
  news(st, `🎯 戦果：${M_.name}が焼け野原の${nm}に着弾し、荒廃度が${Math.round(devOf(tr) * 100)}%になった${extra}`, [m.owner], 'good');
}
function boom(st, b) {   // 着弾の爆発。リプレイ用にも残す（時刻・地域・大きい爆発か）
  (st.booms = st.booms || []).push(b);
  if (st.rep) (st.rep.bm = st.rep.bm || []).push(Math.round(b.t * 10) / 10, b.rid, b.kind === 'ballistic' ? 1 : 0);
}
function stepMissiles(st) {
  const F = st.factions, M = map(st.J);
  for (const m of (st.missiles || []).slice()) {
    if (st.t < m.eta) continue;
    st.missiles.splice(st.missiles.indexOf(m), 1);
    const tr = st.regions[m.to], o = tr.owner, M_ = MISSILE[m.kind];
    if (o < 0) {   // 持ち主のいない土地：腐海ミサイルだけは焼け野原に腐海を生む（迎撃なし）
      if (M_.fukai && o === -1 && st.fukai && devOf(tr) > 1e-9) { boom(st, { rid: m.to, t: st.t, kind: 'cruise' }); addLog(st, `🍄 ${F[m.owner].short}の腐海ミサイルが焼け野原の${st.J.provs[m.to].name}に着弾し、腐海が生まれた`, -1); news(st, `🎯 戦果：焼け野原の${st.J.provs[m.to].name}に腐海が生まれた`, [m.owner], 'good'); swallow(st, m.to); }
      else if (o === FUKAI && M_.purify) purifyHit(st, m);   // v2.23：浄化ミサイル
      else if (o === FUKAI && !M_.fukai) {   // 腐海を焼く：焼け野原に戻るが、荒廃度は上がる。隣に腐海が残っていれば、すぐにまた飲まれて前より強くなる
        boom(st, { rid: m.to, t: st.t, kind: m.kind === 'cruise' ? 'cruise' : 'ballistic' });
        const scorch = (q, mul) => { kaiBurn(st, q.id, m.owner); burn(q, mul); q.rot = 0.6; q.hold = 0; q.arm = null; q.claim = null; capture(st, q.id, -1); st.fukaiN = Math.max(0, (st.fukaiN || 0) - 1); };
        if (m.kind === 'strategic') for (const x of landAdj(st, M, m.to)) if (st.regions[x].owner === FUKAI) scorch(st.regions[x], 0.5);
        scorch(tr, m.kind === 'cruise' ? 0.8 : m.kind === 'ballistic' ? 0.5 : 0.2);
        addLog(st, `🔥 ${F[m.owner].short}の${M_.name}が腐海（${st.J.provs[m.to].name}）を焼き払った。まわりに腐海が残っていれば、荒れた大地にすぐ戻ってくる`, -1);
        news(st, `🎯 戦果：${M_.name}で腐海（${st.J.provs[m.to].name}）を焼き払った。まわりに腐海が残っていれば、すぐ飲まれ直す`, [m.owner], 'good');
      }
      else if (o === -1 && M_.fukai) { boom(st, { rid: m.to, t: st.t, kind: 'cruise' }); addLog(st, `🍄 ${F[m.owner].short}の腐海ミサイルが焼け野原の${st.J.provs[m.to].name}に着弾したが、荒廃していない土地なので腐海は生まれなかった`, -1); news(st, `🍄 腐海ミサイルは${st.J.provs[m.to].name}に着弾したが、荒廃していない土地なので腐海は生まれなかった`, [m.owner], 'warn'); }
      else if (o === -1 && m.kind === 'strategic') hitStrategic(st, m);   // v2.25：飛んでいる間に焼け野原になった目標。以前は何も起きなかった
      else if (o === -1 && (m.kind === 'cruise' || m.kind === 'ballistic')) wasteHit(st, m);
      else if (o === -1 && M_.purify) { addLog(st, `🌿 ${F[m.owner].short}の浄化ミサイルが着弾したとき、${st.J.provs[m.to].name}はすでに焼け野原だった（不発）`, -1); news(st, `🌿 浄化ミサイル（→${st.J.provs[m.to].name}）は、着弾したときにはすでに焼け野原で、効果がなかった`, [m.owner], 'warn'); }
      continue;
    }
    if (o === m.owner) {   // v2.25：飛んでいる間に目標が自国の土地になった。自分の土地は撃たない
      addLog(st, `${M_.icon} ${F[m.owner].short}の${M_.name}は、目標の${st.J.provs[m.to].name}が自国の土地になったため、自爆処理された`, o);
      news(st, `${M_.icon} ${M_.name}（→${st.J.provs[m.to].name}）は、目標が自国の土地になったため自爆処理された`, [m.owner], 'warn');
      continue;
    }
    if (m.kind === 'strategic') { hitStrategic(st, m); continue; }
    // 迎撃：目標の持ち主の防空基地（半径 SAM_R、装填済み）
    // v2.18：近い基地から順に撃ち、外れたら次の基地が撃つ（迎撃できるか、装填済みの基地がなくなるまで）。撃った基地はそれぞれ再装填に入る
    let shot = false, sam = null, tries = 0;
    if (o >= 0) for (const b of samsInRange(st, o, [m.to])) {
      b.samCd = st.t + SAM_CD; tries++;
      if (rnd() < samRate(st, o, M_)) { sam = b; break; }
    }
    if (sam) {
      { shot = true; addLog(st, `📡 ${F[o].short}の防空基地（${st.J.provs[sam.id].name}）が${F[m.owner].short}の${M_.name}を迎撃した${tries > 1 ? `（${tries}基目で命中）` : ''}`, o); news(st, `🛡 迎撃成功！${F[m.owner].short}の${M_.name}（→${st.J.provs[m.to].name}）を${st.J.provs[sam.id].name}の防空基地が撃ち落とした`, [o], 'good'); news(st, `✖ ${M_.name}（→${st.J.provs[m.to].name}）は${F[o].short}の防空基地に迎撃された`, [m.owner], 'bad'); }
    }
    if (shot) continue;
    if (M_.fukai) {   // 腐海ミサイル：被害はなく、少しでも荒廃していればそこに腐海（核）を生む
      boom(st, { rid: m.to, t: st.t, kind: 'cruise' });
      if (st.fukai && devOf(tr) > 1e-9) { if (o >= 0 && (F[o].wrath || 0) < FK.misWrathCap) { F[o].wrath = Math.min(FK.misWrathCap, (F[o].wrath || 0) + FK.misWrath); wrathNote(st, o); }   // 灰を混ぜた胞子：着弾した国への腐海の怒り（v2.13）
        addLog(st, `🍄 ${F[m.owner].short}の腐海ミサイルが${st.J.provs[m.to].name}（${F[o].short}）に着弾し、腐海が生まれた`, o); news(st, `🎯 戦果：${F[o].short}の${st.J.provs[m.to].name}に腐海が生まれた`, [m.owner], 'good'); swallow(st, m.to); }
      else { addLog(st, `🍄 ${F[m.owner].short}の腐海ミサイルが${st.J.provs[m.to].name}に着弾したが、荒廃していない土地なので腐海は生まれなかった`, o); news(st, `🍄 腐海ミサイルは${st.J.provs[m.to].name}に着弾したが、荒廃していない土地なので腐海は生まれなかった`, [m.owner, o], 'warn'); }
      continue;
    }
    // 削れる兵＝相手の兵力×（着弾した地域が兵力の上限に占める割合＝人口と都市の段階）×係数。上限なし
    const def = F[o], mx = Math.max(1, maxTroops(st, o));
    const share = rid => regionTroops(st, rid) / mx;
    boom(st, { rid: m.to, t: st.t, kind: m.kind });
    if (m.kind === 'cruise' && tr.post > 0) {
      // 要塞のある地域への巡航は、焼け野原にせず要塞だけ1段削る（バンカーバスター）
      tr.post--; st.ver = (st.ver || 0) + 1;
      addLog(st, `🎯 ${F[m.owner].short}の巡航ミサイルが${st.J.provs[m.to].name}の要塞を1段壊した（残り${tr.post}段）`, o);
      news(st, `💥 ${st.J.provs[m.to].name}の要塞が${F[m.owner].short}の巡航ミサイルで1段壊された（残り${tr.post}段）`, [o], 'bad'); news(st, `🎯 戦果：${F[o].short}の${st.J.provs[m.to].name}の要塞を1段破壊（残り${tr.post}段）`, [m.owner], 'good');
      continue;
    }
    const area0 = m.kind === 'cruise' ? [m.to] : [m.to].concat(blastNb(st, m.to).filter(a => st.regions[a].owner === o)), sn0 = area0.map(x => snapR(st, x)), tb0 = def.troops;
    if (m.kind === 'cruise') {
      const loss = def.troops * share(m.to) * M_.kill;
      hitRegion(tr, false); def.troops = Math.max(0, def.troops - loss);
      // 着弾した地域は焼け野原：領土から外れ、取り直しても人口と経済は元の8割まで（重ねて撃たれると掛け算、下限2割）
      if (muShield(st, m.to)) { boom(st, { rid: m.to, t: st.t, kind: m.kind }); addLog(st, `🛡 ${st.J.provs[m.to].name}は結界に守られ、ミサイルは効かなかった`, o); continue; }   // ムーの王都の結界
      tr.city = 0; tr.factory = 0; tr.port = 0; tr.post = 0; tr.silo = 0; tr.sam = 0;
      tr.scar = Math.max(0, (tr.scar ?? 1) * 0.8); burn(tr, 0.8);
      originStrike(st, m.to, ORIGIN_RATE.cruise, m.owner);
      capture(st, m.to, -1); reserveLost(st, o, [m.to]);
      addLog(st, `🔥 ${st.J.provs[m.to].name}は焼け野原になった（荒廃度 ${Math.round(devOf(tr) * 100)}%）`, o);
    } else {
      const area = [m.to].concat(blastNb(st, m.to).filter(a => st.regions[a].owner === o));
      const loss = def.troops * area.reduce((a, x) => a + share(x), 0) * M_.kill;
      for (const a of area) hitRegion(st.regions[a], a === m.to);
      def.troops = Math.max(0, def.troops - loss);
      // 目標の地域は焼け野原：誰のものでもなくなる（隣の勢力が兵を出して取り直せる）
      if (muShield(st, m.to)) { boom(st, { rid: m.to, t: st.t, kind: m.kind }); addLog(st, `🛡 ${st.J.provs[m.to].name}は結界に守られ、ミサイルは効かなかった`, o); continue; }   // ムーの王都の結界
      tr.city = 0; tr.factory = 0; tr.port = 0; tr.post = 0; tr.silo = 0; tr.sam = 0;
      tr.scar = Math.max(0, (tr.scar ?? 1) * 0.5); burn(tr, 0.5);
      originStrike(st, m.to, ORIGIN_RATE.ballistic, m.owner);
      capture(st, m.to, -1); reserveLost(st, o, [m.to]);
      addLog(st, `☢ ${st.J.provs[m.to].name}は焼け野原になった（荒廃度 ${Math.round(devOf(tr) * 100)}%）`, o);
    }
    st.ver = (st.ver || 0) + 1;
    reportHit(st, m, o, area0, sn0, tb0);
    addLog(st, `💥 ${F[m.owner].short}の${M_.name}が${def.short}の${st.J.provs[m.to].name}に命中`, o);
  }
}

