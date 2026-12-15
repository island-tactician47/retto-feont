// 列島フロント（コア）：自動投資
'use strict';
/* ---- 自動投資：いちばん効く所から順に、残す金を下回らない範囲でまとめて建てる ---- */
// 建てたときの増え方（その地域と陸続きの隣の自領。集積ボーナスの波及も含む）
function buildGain(st, f, rid, kind) {
  const ids = [rid].concat(map(st.J).land[rid].filter(a => st.regions[a].owner === f));
  const sum = () => { let g = 0, t = 0; for (const x of ids) { g += regionGold(st, x); t += regionTroops(st, x); } return [g, t]; };
  const [g0, t0] = sum(); st.regions[rid][kind]++; const [g1, t1] = sum(); st.regions[rid][kind]--;
  return { gold: g1 - g0, troops: t1 - t0 };
}
// mode：'gold'＝毎秒の金、'troops'＝兵力の上限、'even'＝両方を今の量に対する割合で足し合わせる
// fk：腐海対策。世界地図で腐海ありのとき、建物のない荒廃地（荒廃度の高い所から）を優先して建てる（建物のない荒廃地は腐海の発生源になるため）
// sam：防空基地も建てる（v2.9）。重要な地域（金・兵力の大きい地域、首都、ミサイル基地）をなるべく多く守備範囲に入れる位置に建てる。
//   1枚目：まだ守備範囲に入っていない重要な地域を最も多く覆う所。重要な地域（帝国の0.3%以上の価値）がひととおり覆えたら、
//   2枚目：重要度が上位4分の1の地域で、1基にしか覆われていない所を優先して重ねる（1基は撃つと20秒装填するので、重ねると連続した攻撃に強い）。
//   ほかの建物と「守れる価値÷値段」で比べる（1枚目は価値の30%、2枚目は12%ぶんとして数える）。
const SAM_K1 = 0.3, SAM_K2 = 0.12, SAM_MIN = 0.003;
function samPlan(st, f) {
  const gr = Math.max(1, goldRate(st, f)), mx = Math.max(1, maxTroops(st, f)), fa = st.factions[f];
  const own = st.regions.filter(r => r.owner === f).map(r => r.id);
  const imp = new Map(own.map(id => { const r = st.regions[id]; return [id, regionGold(st, id) / gr + regionTroops(st, id) / mx + (fa.capital === id ? 0.05 : 0) + (r.silo ? 0.02 : 0)]; }));
  const ck = f + ':' + (st.ver || 0) + ':' + own.length + ':' + own[0] + ':' + own[own.length - 1];   // 距離の表は、領土が変わるまで使い回す
  if (!st._samN || st._samN.k !== ck) { const R = SAM_R; st._samN = { k: ck, near: new Map(own.map(id => [id, own.filter(x => pdist(st, id, x) <= R)])) }; }
  const near = st._samN.near;
  const sites = own.filter(id => st.regions[id].sam || (st.regions[id].build && st.regions[id].build.kind === 'sam'));
  const cov = new Map(own.map(id => [id, 0])); for (const sid of sites) for (const x of near.get(sid)) cov.set(x, cov.get(x) + 1);
  const vals = [...imp.values()].sort((a, b) => b - a), top = vals[Math.floor(vals.length / 4)] ?? Infinity;
  const layer1Left = own.some(x => cov.get(x) === 0 && imp.get(x) >= SAM_MIN);
  let best = null;
  for (const id of own) {
    const r = st.regions[id]; if (r.sam || r.build) continue;
    let g = 0;
    for (const x of near.get(id)) { const c = cov.get(x), v = imp.get(x); if (layer1Left) { if (c === 0) g += v * SAM_K1; } else if (c === 1 && v >= top && v >= SAM_MIN) g += v * SAM_K2; }
    if (g > 0 && (!best || g > best.g)) best = { id, g, layer: layer1Left ? 1 : 2 };
  }
  return best;
}
function autoInvest(st, f, mode, reserve, fk, sam) {
  const fa = st.factions[f], done = []; let pl;
  for (let n = 0; n < 80; n++) {
    const gr = Math.max(1, goldRate(st, f)), mx = Math.max(1, maxTroops(st, f));
    let best = null, bv = 0, bp = 0, bc = Infinity;
    for (const r of st.regions) {
      if (r.owner !== f || r.build) continue;
      const pr = fk && st.fukai && bare(r) && devOf(r) > 0 ? (devOf(r) >= 1 - FK.scar - 1e-9 ? 2 : 1) : 0;
      for (const kind of ['city', 'factory', 'port']) {
        const c = canBuild(st, f, r.id, kind); if (!c.ok || fa.gold - c.cost < reserve) continue;
        const g = buildGain(st, f, r.id, kind);
        const v = (mode === 'gold' ? g.gold / gr : mode === 'troops' ? g.troops / mx : g.gold / gr + g.troops / mx) / c.cost;
        if (pr > bp || (pr === bp && (v > bv || (pr > 0 && v === bv && c.cost < bc)))) { if (pr === 0 && !(v > 0)) continue; bp = pr; bv = v; bc = c.cost; best = [r.id, kind]; }
      }
    }
    if (sam && bp === 0) {   // 防空基地：守れる価値÷値段がほかの建物より高ければ（候補地は1回の一括で1度だけ求め、防空基地を建てたら求め直す）
      if (pl === undefined) pl = samPlan(st, f);
      if (pl) { const c = canBuild(st, f, pl.id, 'sam'); if (c.ok && fa.gold - c.cost >= reserve && pl.g / c.cost > bv) { best = [pl.id, 'sam']; bv = pl.g / c.cost; } }
    }
    if (!best || !build(st, f, best[0], best[1])) break;
    if (best[1] === 'sam') pl = undefined;
    done.push(best);
  }
  return done;
}
