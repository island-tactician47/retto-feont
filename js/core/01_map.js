// 列島フロント（コア）：地図と地形（地域のつながり・航路・地形・川）
'use strict';
/* ---- 地図 ---- */
let MAP = null;
/* ---- 地形（v1.8）：1地域を取る手間は「広さ」ではなく、その地域の性質で決まる ----
   山岳×1.5／都市（被害後の人口）○×1.15・◎×1.3・◉×1.5（山岳と重なれば大きい方）／大河を越える攻撃×1.3。広さは取り終わるまでの時間にだけ効く。
   山地は [名前, 半幅km, [[緯度,経度],…]]、河川は [名前, [[緯度,経度],…]]。地域の中心が山地の線から半幅以内で、人口密度が300人/km²未満なら山岳 */
const MOUNTAINS = [
  ['天塩山地', 20, [[45.0, 142.0], [44.0, 142.1]]],
  ['北見山地', 25, [[44.6, 142.6], [43.9, 143.2]]],
  ['日高山脈', 18, [[43.1, 142.8], [42.6, 142.95], [42.0, 143.2]]],
  ['北上高地', 18, [[40.1, 141.7], [39.5, 141.65], [39.0, 141.55]]],
  ['奥羽山脈', 18, [[41.0, 140.9], [40.0, 140.85], [39.0, 140.75], [38.2, 140.4], [37.3, 140.0]]],
  ['出羽山地', 10, [[40.3, 140.35], [39.5, 140.3], [38.8, 140.1]]],
  ['阿武隈高地', 18, [[37.9, 140.7], [37.3, 140.6], [36.8, 140.55]]],
  ['関東山地', 18, [[36.1, 138.6], [35.85, 138.85], [35.65, 139.05]]],
  ['越後山脈', 18, [[37.4, 139.5], [37.0, 139.2], [36.8, 138.9]]],
  ['赤石山脈', 15, [[35.8, 138.2], [35.2, 138.1]]],
  ['木曽山脈', 15, [[35.9, 137.85], [35.5, 137.75]]],
  ['飛驒山脈', 15, [[36.9, 137.65], [36.2, 137.6], [35.9, 137.5]]],
  ['鈴鹿山脈', 15, [[35.3, 136.45], [34.8, 136.35]]],
  ['紀伊山地', 30, [[34.4, 135.9], [34.0, 135.9], [33.8, 135.7]]],
  ['中国山地', 15, [[34.4, 131.8], [34.8, 132.4], [35.1, 133.0], [35.2, 133.6], [35.2, 134.3], [35.2, 134.8]]],
  ['四国山地', 22, [[33.7, 132.9], [33.8, 133.5], [33.9, 134.1]]],
  ['筑紫山地', 18, [[33.65, 130.8], [33.5, 130.4], [33.35, 130.1]]],
  ['九州山地', 22, [[32.85, 131.3], [32.5, 131.05], [32.1, 130.9]]],
  ['白頭大幹', 22, [[42.0, 128.1], [41.2, 127.9], [40.5, 126.9], [39.6, 127.0], [38.9, 127.5], [38.6, 128.1], [38.1, 128.45], [37.8, 128.55], [37.1, 128.9], [36.95, 128.5], [36.55, 127.9], [35.85, 127.75], [35.33, 127.73]]],
];
const RIVERS = [
  ['信濃川', [[36.0, 138.4], [36.4, 138.25], [36.65, 138.2], [37.0, 138.6], [37.45, 138.85], [37.92, 139.05]]],
  ['利根川', [[36.8, 139.0], [36.4, 139.05], [36.2, 139.4], [36.05, 139.8], [35.95, 140.2], [35.74, 140.85]]],
  ['石狩川', [[43.65, 142.9], [43.77, 142.36], [43.6, 141.9], [43.2, 141.75], [43.24, 141.35]]],
  ['最上川', [[37.9, 140.1], [38.25, 140.3], [38.55, 140.35], [38.75, 140.1], [38.92, 139.84]]],
  ['木曽川', [[35.85, 137.7], [35.6, 137.5], [35.4, 137.1], [35.35, 136.85], [35.0, 136.75]]],
  ['長良川', [[35.9, 136.9], [35.45, 136.75], [35.1, 136.7]]],
  ['揖斐川', [[35.7, 136.45], [35.35, 136.6], [35.05, 136.7]]],
  ['四万十川', [[33.3, 133.1], [33.2, 132.9], [33.25, 132.7], [33.05, 132.85], [32.95, 132.95]]],
  ['筑後川', [[33.32, 130.95], [33.35, 130.6], [33.3, 130.5], [33.15, 130.35]]],
  ['鴨緑江', [[41.9, 128.0], [41.4, 126.9], [40.9, 125.5], [40.1, 124.4]]],
  ['豆満江', [[42.0, 128.1], [42.6, 129.0], [42.9, 129.9], [42.3, 130.65]]],
  ['大同江', [[40.0, 126.8], [39.3, 125.9], [39.02, 125.75], [38.7, 125.3]]],
  ['臨津江', [[38.9, 127.4], [38.4, 127.0], [37.75, 126.65]]],
  ['漢江', [[37.4, 128.9], [37.5, 127.9], [37.55, 127.3], [37.55, 126.9], [37.75, 126.55]]],
  ['錦江', [[35.7, 127.5], [36.3, 127.6], [36.5, 127.3], [36.1, 126.9], [36.0, 126.7]]],
  ['洛東江', [[37.1, 128.9], [36.6, 128.6], [36.0, 128.4], [35.5, 128.6], [35.1, 128.95]]],
  ['長江', [[28.77, 104.6], [29.56, 106.5], [30.7, 111.3], [30.6, 114.3], [29.7, 116.0], [32.06, 118.8], [31.4, 121.8]]],
];
const FE_PREFS = [101, 102, 103, 104];   // 沿海地方・ハバロフスク地方・アムール州・ユダヤ自治州
const FAREAST_ON = true;   // ロシア極東（アムール州・ユダヤ自治州・ハバロフスク地方・沿海地方、北緯54度まで。Natural Earth の州境で作成）
const TERRAIN = { riversOn: false,   // 河川は精密な地形データが揃うまで切っておく（データと処理は残してある。true で効果と表示が戻る）
  mountain: 1.5, river: 1.3, city: [[5e6, 1.5], [1e6, 1.3], [5e5, 1.15]] };
// 大陸・台湾・ロシア極東・樺太の主な山地（名前, 中心線からの幅km, 中心線［緯度, 経度］）。位置は概形
const MOUNTAINS_CN = [
  ['西樺太山脈', 22, [[50.5, 142.3], [48.5, 142.2], [46.8, 142.2]]], ['東樺太山脈', 22, [[51.3, 143.2], [50.0, 143.4], [49.2, 143.6]]],
  ['シホテアリン山脈', 90, [[43.5, 133.5], [45.5, 135.8], [47.5, 137.5], [49.5, 139.0]]], ['ブレヤ山脈', 80, [[50.0, 133.5], [51.5, 134.2], [52.8, 134.8]]],
  ['大興安嶺', 100, [[52.5, 123.5], [50.0, 122.0], [47.5, 120.5], [45.0, 119.0], [43.0, 118.0]]], ['小興安嶺', 70, [[50.5, 127.0], [49.0, 128.5], [47.5, 129.5]]],
  ['長白山脈', 80, [[44.5, 129.5], [43.0, 128.5], [42.0, 127.5], [41.0, 126.0]]],
  ['太行山脈', 60, [[40.6, 117.0], [40.0, 114.5], [38.0, 113.7], [36.0, 113.3], [35.2, 112.5]]],
  ['秦嶺', 60, [[34.2, 105.0], [33.9, 107.5], [33.8, 110.0], [34.2, 112.0]]], ['大巴山脈', 50, [[32.6, 106.5], [32.0, 108.5], [31.5, 110.3]]],
  ['武夷山脈', 50, [[28.2, 118.0], [27.0, 117.2], [25.8, 116.5]]], ['南嶺', 50, [[25.5, 110.5], [25.2, 112.5], [24.9, 114.5]]],
  ['ヒマラヤ山脈', 100, [[32.0, 79.0], [30.3, 81.0], [28.8, 84.0], [28.0, 87.0], [27.8, 90.0], [28.3, 93.0], [29.5, 95.5]]],
  ['横断山脈', 120, [[31.5, 98.5], [29.0, 99.5], [27.0, 99.8], [25.0, 99.5]]],
  ['崑崙山脈', 100, [[36.5, 77.0], [36.3, 82.0], [36.0, 88.0], [35.7, 94.0], [35.0, 99.0]]], ['祁連山脈', 70, [[39.5, 97.0], [38.5, 99.5], [37.5, 102.0]]],
  ['天山山脈', 90, [[41.5, 77.0], [42.0, 81.0], [42.8, 85.0], [43.3, 88.5], [43.0, 93.0]]], ['アルタイ山脈', 80, [[49.0, 87.0], [47.5, 89.5], [46.0, 91.5]]],
  ['チベット高原', 250, [[33.0, 82.0], [33.0, 88.0], [33.0, 94.0]]],
  ['台湾中央山脈', 30, [[24.6, 121.4], [23.8, 121.1], [23.0, 120.9], [22.5, 120.8]]],
];
const geoX = lon => 80.03 * lon - 5786.8, geoY = lat => -4554.0 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) + 4939.0;   // 緯度経度→地図座標（メルカトル）
function segDist(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); }
function segCross(a, b, c, d) { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); }
function buildTerrain(J, adj, lane) {
  const mountain = new Array(J.provs.length).fill(null), river = new Map();
  if (J.world) { for (const p of J.provs) if (p.mt) mountain[p.id] = p.mt; return { mountain, river, midRiver: new Array(J.provs.length).fill(null), riverLines: [] }; }   // 世界地図：山地は地図データ（mt＝山脈の名前）から。河川なし
  for (const [nm, w, pl] of MOUNTAINS) {
    const pts = pl.map(([la, lo]) => [geoX(lo), geoY(la)]), wu = w / (111.3 * Math.cos(pl[0][0] * Math.PI / 180) / 80.03);
    for (const p of J.provs) {
      if (mountain[p.id] || p.pop / Math.max(1, p.area) >= 300) continue;
      let d = Infinity; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(p.x, p.y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
      if (d <= wu) mountain[p.id] = nm;
    }
  }
  const eqX = lon => 81.39694 * lon - 5969.130, eqY = lat => -99.97329 * lat + 5461.222;   // 中国・樺太・極東の部分の座標（gen_fareast.py と同じ式）
  for (const [nm, w, pl] of MOUNTAINS_CN) {
    const pts = pl.map(([la, lo]) => [eqX(lo), eqY(la)]), wu = w * 99.97329 / 111.3;
    for (const p of J.provs) {
      if (p.pref < 67 || mountain[p.id] || p.pop / Math.max(1, p.area) >= 300) continue;
      let d = Infinity; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(p.x, p.y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
      if (d <= wu) mountain[p.id] = nm;
    }
  }
  const rl = RIVERS.map(([nm, pl]) => [nm, pl.map(([la, lo]) => [geoX(lo), geoY(la)])]);
  // 地域の真ん中を流れる川：中心から約9km以内を通るなら、その地域そのものに河川補正（境界には寄せない）
  const midRiver = new Array(J.provs.length).fill(null);
  for (const p of J.provs) for (const [nm, pts] of rl) {
    let d = Infinity; for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, segDist(p.x, p.y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
    if (d <= 8) { midRiver[p.id] = nm; break; }
  }
  for (let a = 0; a < adj.length; a++) for (const b of adj[a]) {
    if (b < a || lane.get(a * 4096 + b)) continue;   // 陸続きの隣どうしだけ
    const A = [J.provs[a].x, J.provs[a].y], B = [J.provs[b].x, J.provs[b].y];
    for (const [nm, pts] of rl) { if (midRiver[a] === nm || midRiver[b] === nm) continue; let hit = false; for (let i = 0; i < pts.length - 1 && !hit; i++) hit = segCross(A, B, pts[i], pts[i + 1]); if (hit) { river.set(a * 4096 + b, nm); river.set(b * 4096 + a, nm); break; } }
  }
  return { mountain, river, midRiver, riverLines: rl };
}
// 地域そのものの攻めにくさ（山岳・都市）と、どこから攻めるかで決まる渡河
function terrainOf(st, rid) {
  const M = map(st.J), mt = M.terrain.mountain[rid], e = st.J.provs[rid].pop * (st.regions[rid].scar ?? 1);
  let city = 1; for (const [th, m] of TERRAIN.city) if (e >= th) { city = m; break; }
  return { mountain: mt, city, mul: Math.max(mt ? TERRAIN.mountain : 1, city) };
}
// 渡河：境界を流れる川を越える攻撃か、真ん中を川が流れる地域への攻撃
const riverOf = (st, from, rid) => !TERRAIN.riversOn ? null : map(st.J).terrain.midRiver[rid] || (from == null ? null : map(st.J).terrain.river.get(from * 4096 + rid) || null);
// 追加の航路（実在した日本海横断航路）：新潟〜元山（万景峰号 1971〜2006）、新潟〜清津（帰国船 1959〜84）。座標はデータと同じ2倍の単位
const EXTRA_LANES = [
  [155, 507, 2, [10698, 3362, 10500, 3280, 9900, 3180, 9300, 3090, 8920, 3062, 8820, 3056]],   // 終点は元山の海岸（地域の中心は内陸なので）
  [155, 449, 2, [10698, 3362, 10500, 3250, 10000, 3000, 9500, 2750, 9168, 2560]],
  // v2.47：金門（1280）〜台中（1253）。台湾だけを盤面に入れると、金門は泉州（中国）としか繋がらず孤立するため、本島と繋ぐ（台湾海峡を東へ。澎湖は通らない）
  [1280, 1253, 2, [7342, 6026, 7450, 6040, 7560, 6062, 7660, 6068, 7706, 6086]],
];
function map(J) {
  if (MAP && MAP.J === J) return MAP;
  if (J.world && J.provs[1408] && J.provs[1408].name === '福岡市' && J.provs[1561] && J.provs[1561].name === '釜山広域市' && !J.lanes.some(x => (x[0] === 1408 && x[1] === 1561) || (x[0] === 1561 && x[1] === 1408))) J.lanes.push([1408, 1561, 2, [6434, 2460, 6410, 2425, 6380, 2390]]);   // 九州（福岡）〜釜山の海路
  if (!J.world) for (const l of EXTRA_LANES) if (J.provs[l[0]] && J.provs[l[1]] && !J.lanes.some(x => (x[0] === l[0] && x[1] === l[1]) || (x[0] === l[1] && x[1] === l[0]))) J.lanes.push(l);
  const n = J.provs.length, adj = Array.from({ length: n }, () => []), lane = new Map();
  for (const [a, b, t] of J.lanes) { adj[a].push(b); adj[b].push(a); lane.set(a * 4096 + b, t); lane.set(b * 4096 + a, t); }
  const coastal = J.provs.map((p, i) => adj[i].some(j => lane.get(i * 4096 + j) === 2));
  const land = adj.map((l, i) => l.filter(j => !lane.get(i * 4096 + j)));   // 陸続き（海峡・航路を除く）
  MAP = { J, adj, lane, coastal, land };
  MAP.terrain = buildTerrain(J, adj, lane);
  return MAP;
}
const laneType = (st, a, b) => map(st.J).lane.get(a * 4096 + b) || 0;
const fcapOf = r => C.factoryCap;   // どこに建てても同じ（v1.8）
const ccapOf = r => Math.max(1, r.cap);
// 太陽系（v2.33）：星の位置は時刻の関数。系（星と衛星のまとまり）ごとに、軌道の上を平行移動する（回転はしない）。
//   J.space.systems[i]：{ ro 軌道の半径, th0 最初の角度(度), P 周期(ゲーム内の分), dx, dy（t=0 からのずれ。spacePose が更新） }。地域の p.sys が系の番号
function spaceSetStart(J, th) { J.space.systems.forEach((y, i) => { y.thr = th[i] ?? y.th0; }); }   // 公転の最初の角度（度）。ゲームを始めるたびにランダム（st.sth に持つ。セーブ・リプレイで同じ位置になる）
function spaceOff(y, t) { const a0 = y.th0 * Math.PI / 180, a = (y.thr ?? y.th0) * Math.PI / 180 + 2 * Math.PI * t / (y.P * 60);   // a0：地図データを作ったときの角度（x0,y0 の基準）、a：いまの角度
  return [y.ro * (Math.cos(a) - Math.cos(a0)), y.ro * (Math.sin(a) - Math.sin(a0))]; }
function spacePose(J, t) {   // 全地域の x,y（と各系の dx,dy）を、時刻 t の位置にする
  const S = J.space; if (!S) return;
  S.systems.forEach(y => { const o = spaceOff(y, t); y.dx = o[0]; y.dy = o[1]; });
  for (const p of J.provs) { if (p.x0 === undefined) { p.x0 = p.x; p.y0 = p.y; } const y = S.systems[p.sys]; p.x = p.x0 + y.dx; p.y = p.y0 + y.dy; }
  S.t = t;
}
function spaceDistAt(J, a, b, t) {   // 時刻 t の2つの地域の距離（位置は書き換えない）
  const A = J.provs[a], B = J.provs[b], ya = J.space.systems[A.sys], yb = J.space.systems[B.sys], oa = spaceOff(ya, t), ob = spaceOff(yb, t);
  return Math.hypot(A.x0 + oa[0] - B.x0 - ob[0], A.y0 + oa[1] - B.y0 - ob[1]);
}
// 星の間の航路の時間：距離に比例（近い星どうしは短く、遠い星は長い）。地球〜火星は、近いとき約40秒、遠いとき約170秒
const spaceLaneK = d => Math.max(1, 0.6 + d / 230);
// 太陽に遮られた航路は通れない：2つの地域（今の位置）を結ぶ線が、太陽（半径＋余白）にかかっている間。星と星の間の航路（type 2）だけ
let SPACE_SUN_MARGIN = 0;
function spaceSunHit(J, ax, ay, bx, by) {
  const S = J.space.sun, R = S.r + SPACE_SUN_MARGIN, dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const u = L2 > 0 ? Math.max(0, Math.min(1, ((S.x - ax) * dx + (S.y - ay) * dy) / L2)) : 0;
  return Math.hypot(ax + u * dx - S.x, ay + u * dy - S.y) < R;
}
function spaceSunBlocked(st, a, b) {
  const J = st.J; if (!J.space || laneType(st, a, b) !== 2) return false;
  return spaceSunBlockedAt(J, a, b, st.t);   // 画面用に動かしている位置ではなく、ゲームの時刻 st.t で判定（リプレイ中・描画のずれの影響を受けない）
}
function spaceSunBlockedAt(J, a, b, t) {   // 時刻 t に遮られているか（位置は書き換えない）
  const A = J.provs[a], B = J.provs[b], oa = spaceOff(J.space.systems[A.sys], t), ob = spaceOff(J.space.systems[B.sys], t);
  return spaceSunHit(J, A.x0 + oa[0], A.y0 + oa[1], B.x0 + ob[0], B.y0 + ob[1]);
}
function spaceSunNext(st, a, b, horizon = 7200) {   // いまの状態（遮られている／通れる）が次に変わる時刻。horizon 秒のうちに変わらなければ null
  const J = st.J, now = spaceSunBlockedAt(J, a, b, st.t);
  for (let t = st.t + 5; t <= st.t + horizon; t += 5) if (spaceSunBlockedAt(J, a, b, t) !== now) return t;
  return null;
}
// 太陽系：星の間の航路が長いほど、攻める側の損が増える（守りが固くなる）。距離100pxまでは1倍、そこから1500pxごとに+1倍、最大 1+SPACE_DEF_MAX 倍（世界版の「遠い海路ほど渡りにくい」に当たる）
let SPACE_DEF_MAX = 1.5;
const spaceLaneDef = d => 1 + Math.min(SPACE_DEF_MAX, Math.max(0, (d - 100) / 1500));
function spaceLaneDefOf(st, a, b) { const J = st.J; return J.space && a != null && laneType(st, a, b) === 2 ? spaceLaneDef(Math.hypot(J.provs[a].x - J.provs[b].x, J.provs[a].y - J.provs[b].y)) : 1; }
function laneEta(st, a, b) { const J = st.J; return 3 * Math.sqrt(Math.max(1, J.provs[b].area / 1500)) * (J.space && laneType(st, a, b) !== 0 ? spaceLaneK(Math.hypot(J.provs[a].x - J.provs[b].x, J.provs[a].y - J.provs[b].y)) : 1); }
function spaceNear(st, a, b, horizon = 7200) {   // これから horizon 秒のうち、2つの地域がいちばん近づく時刻と、そのときの所要時間（秒）
  const J = st.J, t0 = st.t; let best = Infinity, tb = t0;
  for (let t = t0; t <= t0 + horizon; t += 15) { const d = spaceDistAt(J, a, b, t); if (d < best) { best = d; tb = t; } }
  return { t: tb, eta: 3 * Math.sqrt(Math.max(1, J.provs[b].area / 1500)) * spaceLaneK(best) };
}
