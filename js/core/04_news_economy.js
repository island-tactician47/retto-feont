// 列島フロント（コア）：通知と経済（収入・兵の回復・建物）
'use strict';
/* ---- 通知（プレイヤーが関わる出来事を、画面にアナウンスする）：被害・戦果・迎撃・条約・腐海の接近 ---- */
const BLD = [['city', '都市'], ['factory', '工場'], ['port', '港'], ['post', '要塞'], ['silo', 'ミサイル基地'], ['sam', '防空基地']];
const bsnap = r => BLD.map(([k]) => r[k] || 0);
const bltext = bl => BLD.map(([k, n], j) => bl[j] ? n + '×' + bl[j] : '').filter(Boolean).join('・') || 'なし';
const pplF = n => n >= 99995000 ? (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + '億人' : n >= 1e4 ? Math.round(n / 1e4).toLocaleString() + '万人' : Math.round(n) + '人';
const kF = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n));
const snapR = (st, id) => ({ b: bsnap(st.regions[id]), pop: st.J.provs[id].pop * (st.regions[id].scar ?? 1) });
function news(st, text, inv, kind) {
  if (st.spectator || st.player == null || st.player < 0 || !inv.includes(st.player)) return;
  (st.news = st.news || []).push({ id: st.newsN = (st.newsN || 0) + 1, t: st.t, text, kind: kind || 'warn' });
  if (st.news.length > 40) st.news.shift();
}
function reportHit(st, m, o, ids, sn0, tb0) {   // 巡航・弾道の着弾：被害（防ぐ側）と戦果（撃った側）
  const F = st.factions, M_ = MISSILE[m.kind], P = st.J.provs;
  let pop = 0; const bl = BLD.map(() => 0);
  ids.forEach((x, i) => { pop += sn0[i].pop - st.J.provs[x].pop * (st.regions[x].scar ?? 1); const b = bsnap(st.regions[x]); sn0[i].b.forEach((v, j) => { bl[j] += Math.max(0, v - b[j]); }); });
  const nm = P[m.to].name + (ids.length > 1 ? `ほか${ids.length - 1}地域` : ''), body = `人口−${pplF(pop)}・建物 ${bltext(bl)}・兵力−${kF(Math.max(0, tb0 - F[o].troops))}`;
  news(st, `💥 ${nm}に${F[m.owner].short}の${M_.name}が着弾！（${body}）`, [o], 'bad');
  news(st, `🎯 戦果：${F[o].short}の${nm}に${M_.name}が命中（${body}）`, [m.owner], 'good');
}
function addLog(st, text, who) { st.log.unshift({ t: st.t, text, who: who ?? -1 }); if (st.log.length > 200) st.log.length = 200; }

/* ---- 経済 ---- */
const regionsOf = (st, f) => st.regions.filter(r => r.owner === f);
// 都市は人口の多い地域ほど効く（被害後の人口で判定）：500万以上×2・100万以上×1.6・50万以上×1.3
const CITY_TIERS = [[5e6, 2], [1e6, 1.6], [5e5, 1.3]];
const cityPopMul = (st, rid) => { const e = st.J.provs[rid].pop * (st.regions[rid].scar ?? 1); for (const [th, m] of CITY_TIERS) if (e >= th) return m; return 1; };
// 集積ボーナス（港・工場・都市）：同じ地域に重ねた段階1つにつき+15%、陸続きの隣の自分の同じ建物1段階につき+10%（上限+100%）
// 違う種類（港・工場・都市のうち別のもの）は、同じ地域でも陸続きの隣でも1段階ごとに+5%（v1.8）
const CLUSTER = { self: 0.15, adj: 0.10, other: 0.05, max: 1.0, kinds: ['city', 'factory', 'port'] };
function clusterOf(st, rid, kind, extra = 0) {
  const r = st.regions[rid], o = r.owner, lv = (r[kind] || 0) + extra;
  const others = q => CLUSTER.kinds.reduce((a, k) => k === kind ? a : a + (q[k] || 0), 0);
  let b = CLUSTER.self * Math.max(0, lv - 1) + CLUSTER.other * others(r);
  for (const a of map(st.J).land[rid]) { const q = st.regions[a]; if (q.owner === o) b += CLUSTER.adj * (q[kind] || 0) + CLUSTER.other * others(q); }
  return Math.min(CLUSTER.max, b);
}
const cityTroopsOf = (st, rid) => { const r = st.regions[rid]; return r.city ? r.city * C.cityTroops * cityPopMul(st, rid) * (1 + clusterOf(st, rid, 'city')) : 0; };
// 時代シナリオ（第二次世界大戦）の土地ごとの国力の倍率：兵力 mt・収入 mc（tools/gen_hist.py。現代の値を1939年の国力に近づける）。st.histK がなければ（ほかのモード・旧セーブ）常に1
const histMul = (st, rid, k) => { const H = st.histK && G.DATA_HIST && G.DATA_HIST[st.histK]; return H && H[k] ? H[k][rid] ?? 1 : 1; };
const regionTroops = (st, rid) => { const p = st.J.provs[rid], r = st.regions[rid]; return (p.tb ?? C.regionBase) + (p.tp ?? p.pop / C.popPerTroop) * (r.scar ?? 1) * (st.histK ? histMul(st, rid, 'mt') : 1) + cityTroopsOf(st, rid); };
const regionGold = (st, rid) => { const p = st.J.provs[rid], r = st.regions[rid];
  return p.credits * C.goldPerCredit * (r.scar ?? 1) * (st.histK ? histMul(st, rid, 'mc') : 1) + (r.factory ? r.factory * C.factoryGold * (1 + clusterOf(st, rid, 'factory')) : 0) + (r.port ? r.port * C.portGold * (1 + clusterOf(st, rid, 'port')) : 0); };
const mtMul = (st, f, m) => m * ((st.factions[f] && st.factions[f].capMul) || 1) * ((st.factions[f] && st.factions[f].scMul) || 1);
const gdMul = (st, f, g) => g * (st.factions[f].goldMul || 1) * (st.factions[f].scMul || 1) * (st.factions[f].ai ? (DIFF[st.diff] || DIFF.normal).inc : 1);
function maxTroops(st, f) {
  let m = 0;
  for (const r of st.regions) if (r.owner === f) m += regionTroops(st, r.id);
  return mtMul(st, f, m);
}
function goldRate(st, f) {
  let g = 0;
  for (const r of st.regions) if (r.owner === f) g += regionGold(st, r.id);
  return gdMul(st, f, g);
}
// v2.46（処理の軽量化）：全勢力の「兵力の上限のもと」（mt）・地域数（n）・収入のもと（gd）を、地域を1回なめるだけで数える。
//   勢力ごとに maxTroops・goldRate を呼ぶと勢力の数だけ全地域をなめる（全世界版は約170勢力×約2000地域）。足す順は同じなので結果も同じ（倍率は mtMul・gdMul で掛ける）
function ownerSums(st, gold) {
  const n = st.factions.length, mt = new Array(n).fill(0), cn = new Array(n).fill(0), gd = gold ? new Array(n).fill(0) : null;
  for (const r of st.regions) { const o = r.owner; if (o >= 0 && o < n) { mt[o] += regionTroops(st, r.id); cn[o]++; if (gd) gd[o] += regionGold(st, r.id); } }
  return { mt, n: cn, gd };
}
function growRate(st, f, mx, ia = 0) {
  const fa = st.factions[f], x = clamp((fa.troops + ia) / Math.max(1, mx), 0, 1);
  const dm = fa.ai ? (DIFF[st.diff] || DIFF.normal).inc : 1;
  return mx * (C.growBase + C.growPeak * 4 * x * (1 - x)) * dm * (fa.growMul || 1);
}
function countB(st, f, kind) { let n = 0; for (const r of st.regions) if (r.owner === f) { n += r[kind] || 0; if (r.build && r.build.kind === kind) n++; } return n; }
// 小国の建設割引（v2.28）：最大兵力が生存勢力の平均の半分以下なら最大30%引き、平均以上は割引なし（間はなめらか）。ミサイル基地は対象外。2秒ごとに計算し直す
const SMALL_DISC = 0.3;
function smallDisc(st, f) {
  const k = Math.floor((st.t || 0) / 2) + ':' + (st.ver || 0);
  if (!st._sd || st._sd.k !== k) {
    const S = ownerSums(st), rows = st.factions.filter(x => x.alive).map(x => [x.id, mtMul(st, x.id, S.mt[x.id])]), avg = rows.reduce((s, x) => s + x[1], 0) / Math.max(1, rows.length), m = {};
    for (const [id, v] of rows) m[id] = avg > 0 && v < avg ? 1 - SMALL_DISC * Math.min(1, (1 - v / avg) / 0.5) : 1;
    st._sd = { k, m };
  }
  return st._sd.m[f] ?? 1;
}
function buildCost(st, f, kind) { const b = BUILD[kind], mm = st.mw && (kind === 'silo' || kind === 'sam') ? MW.build : 1, dm = kind === 'silo' ? 1 : smallDisc(st, f); if (b.fixed) return Math.round(b.base * mm * dm); return Math.round(mm * dm * Math.round(Math.min(b.cap, b.base * Math.pow(st.factions[f].buildGrow || 2, countB(st, f, kind))))); }
function canBuild(st, f, rid, kind) {
  const r = st.regions[rid], p = st.J.provs[rid];
  if (r.owner !== f || r.build) return { ok: false, why: r.build ? '建設中' : '自領ではない' };
  if (kind === 'city' && r.city >= ccapOf(p)) return { ok: false, why: `上限（${ccapOf(p)}段階）` };
  if (kind === 'factory' && r.factory >= fcapOf(p)) return { ok: false, why: fcapOf(p) ? `上限（${fcapOf(p)}段階）` : '工業がない' };
  if (kind === 'port' && (r.port >= C.portCap || !map(st.J).coastal[rid])) return { ok: false, why: r.port ? `上限（${C.portCap}段階）` : '航路がない' };
  if (kind === 'post' && r.post >= C.postCap) return { ok: false, why: `上限（${C.postCap}段階）` };
  if ((kind === 'silo' || kind === 'sam') && r[kind]) return { ok: false, why: '建設済み' };
  const cost = buildCost(st, f, kind);
  if (st.factions[f].gold < cost) return { ok: false, why: '金が足りない', cost };
  return { ok: true, cost };
}
function build(st, f, rid, kind) {
  const c = canBuild(st, f, rid, kind); if (!c.ok) return false;
  st.factions[f].gold -= c.cost; st.regions[rid].build = { kind, left: st.factions[f].buildTime || C.buildTime }; st.ver = (st.ver || 0) + 1;
  return true;
}

