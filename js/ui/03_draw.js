// 列島フロント（画面）：勢力の色と模様・地図の描画（攻撃の輪・侵食の矢印など）
'use strict';
/* ---- 勢力の見分け：色が被る分は模様で区別する（単色→斜線・横線・縦線・点・格子・市松。細かい柄と粗い柄で計15通り）。模様は暗い地の上に重ねるだけなので、核の被害の暗さもそのまま見える ---- */
const PAT_KINDS = ['fwd', 'bwd', 'hor', 'ver', 'dot', 'grid', 'chk'];
let patV = [], patKey = '';
function updatePats() {   // 同じ色の勢力に、番号順で 0（単色）・1・2…の柄を割り当てる
  const key = st.factions.map(f => f.color).join(','); if (key === patKey && patV.length === st.factions.length) return; patKey = key;
  const rank = {}; patV = st.factions.map(f => { const n = rank[f.color] = (rank[f.color] ?? -1) + 1; return n % 15; });
}
const lumOf = col => { const h = (col || '#888').replace('#', ''), v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0); return (0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2]) / 255; };
const inkOf = col => lumOf(col) > 0.55 ? 'rgba(0,0,0,0.42)' : 'rgba(255,255,255,0.5)';
const patCache = new Map();
function patternFor(col, v, d) {
  const key = col + '|' + v + '|' + d; let pt = patCache.get(key); if (pt) return pt;
  const S = v >= 8 ? 14 : 8, c = document.createElement('canvas'); c.width = c.height = S * d; const x = c.getContext('2d'); x.scale(d, d);
  x.fillStyle = col; x.fillRect(0, 0, S, S); x.fillStyle = x.strokeStyle = inkOf(col); x.lineWidth = S / 4;
  const L = (a, b, c2, e) => { x.beginPath(); x.moveTo(a, b); x.lineTo(c2, e); x.stroke(); }, kind = PAT_KINDS[(v - 1) % 7], h = S / 2;
  if (kind === 'fwd') { L(0, S, S, 0); L(-h, h, h, -h); L(h, S + h, S + h, h); }
  else if (kind === 'bwd') { L(0, 0, S, S); L(-h, h, h, S + h); L(h, -h, S + h, h); }
  else if (kind === 'hor') x.fillRect(0, 0, S, S * 0.3);
  else if (kind === 'ver') x.fillRect(0, 0, S * 0.3, S);
  else if (kind === 'dot') { x.beginPath(); x.arc(h, h, S * 0.2, 0, 7); x.fill(); }
  else if (kind === 'grid') { x.fillRect(0, 0, S, S * 0.18); x.fillRect(0, 0, S * 0.18, S); }
  else { x.fillRect(0, 0, h, h); x.fillRect(h, h, h, h); }
  pt = lctx.createPattern(c, 'repeat'); patCache.set(key, pt); return pt;
}
function dotStyle(f) {   // 一覧の丸印（地図と同じ柄）
  const v = patV[f.id] || 0, ink = inkOf(f.color); let bg = `background-color:${f.color}`; if (!v) return bg;
  const kind = PAT_KINDS[(v - 1) % 7], z = v >= 8 ? 7 : 4;
  const img = { fwd: `repeating-linear-gradient(45deg,${ink} 0 1.6px,transparent 1.6px ${z}px)`, bwd: `repeating-linear-gradient(-45deg,${ink} 0 1.6px,transparent 1.6px ${z}px)`, hor: `repeating-linear-gradient(0deg,${ink} 0 1.6px,transparent 1.6px ${z}px)`, ver: `repeating-linear-gradient(90deg,${ink} 0 1.6px,transparent 1.6px ${z}px)`,
    dot: `radial-gradient(${ink} 1.3px,transparent 1.6px)`, grid: `linear-gradient(${ink} 1.2px,transparent 1.2px),linear-gradient(90deg,${ink} 1.2px,transparent 1.2px)`, chk: `conic-gradient(${ink} 25%,transparent 0 50%,${ink} 0 75%,transparent 0)` }[kind];
  return bg + `;background-image:${img};background-size:${kind === 'dot' || kind === 'grid' ? z + 'px ' + z + 'px' : kind === 'chk' ? '6px 6px' : 'auto'}`;
}
// 画面上の目印（攻撃・奪還・侵食の輪など）の大きさ：引いて見るほど小さく、寄るほど大きく（ほどほどに比例）
const uk = () => Math.min(1.25, Math.max(0.32, Math.pow(view.sc / (J.world ? 0.5 : 1.5), 0.6)));
// 太陽系の背景（地域ではない飾り）：軌道の輪・太陽・ガス惑星（木星・土星・天王星・海王星の本体）と土星の環
// 太陽系：表示している時刻（リプレイ中はリプレイの時刻）の星の位置にする。星は平行移動だけなので、図形（cell）を動かして図形の控え（GEO）を作り直す（約0.1秒おき）
let poseT = -1, poseWall = 0, poseVer = 0;
function updateSpacePose() {
  if (!J.space) return;
  const t = replay ? replay.t : st.t, now = performance.now();
  if (poseT >= 0 && (t === poseT || now - poseWall < 90)) return;
  poseT = t; poseWall = now; Fr.spacePose(J, t);
  const S = J.space;
  for (const p of J.provs) { if (!p.cell0) p.cell0 = p.cell.map(r => r.slice()); const y = S.systems[p.sys], dx = 2 * y.dx, dy = 2 * y.dy; p.cell = p.cell0.map(r => r.map((v, i) => v + (i % 2 ? dy : dx))); }
  GEO = null; poseVer++;
}
function drawSpaceBg(c) {
  const S = J.space, sx = S.sun.x, sy = S.sun.y;
  c.save(); c.lineWidth = 1.2 / view.sc; c.setLineDash([10 / view.sc, 14 / view.sc]); c.strokeStyle = 'rgba(120,150,200,0.22)';
  for (const y of S.systems) { if (/^ast/.test(y.id)) continue; c.beginPath(); c.arc(sx, sy, y.ro, 0, Math.PI * 2); c.stroke(); }
  c.setLineDash([]); c.strokeStyle = 'rgba(120,150,200,0.07)';
  const ro = S.systems.filter(y => /^ast/.test(y.id)).map(y => y.ro), mid = (Math.min(...ro) + Math.max(...ro)) / 2; c.beginPath(); c.arc(sx, sy, mid, 0, Math.PI * 2); c.lineWidth = Math.max(...ro) - Math.min(...ro) + 90; c.stroke();
  const g = c.createRadialGradient(sx, sy, 0, sx, sy, S.sun.r * 2.6); g.addColorStop(0, '#fff6c8'); g.addColorStop(0.35, '#ffd24a'); g.addColorStop(1, 'rgba(255,170,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(sx, sy, S.sun.r * 2.6, 0, Math.PI * 2); c.fill();
  for (const y of S.systems) for (const dc of y.deco) {
    const x = y.cx0 + (y.dx || 0), yy = y.cy0 + (y.dy || 0);
    if (dc.k === 'gas') { const gg = c.createRadialGradient(x - dc.r * 0.3, yy - dc.r * 0.3, dc.r * 0.1, x, yy, dc.r); gg.addColorStop(0, dc.c1); gg.addColorStop(1, dc.c2); c.fillStyle = gg; c.beginPath(); c.arc(x, yy, dc.r, 0, Math.PI * 2); c.fill(); }
    else { c.strokeStyle = dc.c; c.lineWidth = 9; c.beginPath(); c.ellipse(x, yy, dc.r, dc.ry, -0.35, 0, Math.PI * 2); c.stroke(); c.lineWidth = 4; c.beginPath(); c.ellipse(x, yy, dc.r * 0.82, dc.ry * 0.82, -0.35, 0, Math.PI * 2); c.stroke(); }
  }
  c.restore();
}
function drawLayer() {
  updatePats();
  lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.fillStyle = '#0a1422'; lctx.fillRect(0, 0, layer.width, layer.height);
  for (const w of wraps()) { WX = w; drawLayerBody(); }
  WX = 0;
}
function drawLayerBody() {
  const g = geo(), d = window.devicePixelRatio || 1;
  lctx.setTransform(view.sc * d, 0, 0, view.sc * d, (view.ox + WX * view.sc) * d, view.oy * d);
  const pm = new DOMMatrix().scale(1 / (view.sc * d));
  // v2.46：画面に入る範囲（地図の座標）。外にある地域・境界線・印は描かない（寄って見ているとき、全世界版の約2000地域を毎回描かずに済む）
  const SW = layer.width / d, SH = layer.height / d, mg = 4 / view.sc, vx0 = -view.ox / view.sc - WX - mg, vx1 = (SW - view.ox) / view.sc - WX + mg, vy0 = -view.oy / view.sc - mg, vy1 = (SH - view.oy) / view.sc + mg;
  const vis = id => { const b = g.bb[id]; return b[2] >= vx0 && b[0] <= vx1 && b[3] >= vy0 && b[1] <= vy1; };
  const onScr = (p, m) => p.x > -m && p.x < SW + m && p.y > -m && p.y < SH + m;
  if (J.space) drawSpaceBg(lctx);
  for (const pr of J.provs) { const r = st.regions[pr.id]; if (r.owner === -2 || !vis(pr.id)) continue; if (r.owner >= 0 && patV[r.owner]) { const pt = patternFor(st.factions[r.owner].color, patV[r.owner], d); pt.setTransform(pm); lctx.fillStyle = pt; } else lctx.fillStyle = colorOf(r.owner); lctx.globalAlpha = 0.78; lctx.fill(g.cellPath[pr.id]); const dv = Fr.devOf(r); if (dv > 1e-9 || r.owner === Fr.FUKAI) { lctx.fillStyle = '#000'; lctx.globalAlpha = r.fd != null ? 0.55 * (Fr.fkBand(r.fd) / 5) + (r.owner === Fr.FUKAI && !(r.fd > 0) ? 0.04 : 0) : dv * 0.55; lctx.fill(g.cellPath[pr.id]); } }
  lctx.globalAlpha = 1;
  // 地域の境（細）と勢力の境（太）
  lctx.lineWidth = 0.6 / view.sc; lctx.strokeStyle = 'rgba(10,20,34,0.35)'; lctx.beginPath();
  const thick = new Path2D(), coast = new Path2D(), pactL = new Path2D();
  const P = st.spectator ? -9 : st.player, pacted = new Set((st.pacts || []).filter(x => x.a === P || x.b === P).map(x => (x.a === P ? x.b : x.a)));
  if (st.blocs && P >= 0 && st.factions[P].al >= 0) for (const x of st.factions) if (x.al === st.factions[P].al && x.id !== P) pacted.add(x.id);   // v2.29：同盟国も条約と同じ線で
  const feOn = FE0 >= 0 && st.regions[FE0].owner !== -2;
  for (const s of g.segs) {
    if ((s.x1 < vx0 && s.x2 < vx0) || (s.x1 > vx1 && s.x2 > vx1) || (s.y1 < vy0 && s.y2 < vy0) || (s.y1 > vy1 && s.y2 > vy1)) continue;   // 画面の外の線
    const oa = st.regions[s.a].owner; let ob = s.b >= 0 ? st.regions[s.b].owner : -3;
    if (s.nb != null && st.regions[s.nb].owner !== -2) ob = st.regions[s.nb].owner;   // 極東と向かいの地域
    if (oa === -2 && (ob === -2 || ob === -3)) continue;
    if (s.fe && feOn) continue;
    if (ob === -3 || ob === -2 || oa === -2) { coast.moveTo(s.x1, s.y1); coast.lineTo(s.x2, s.y2); }
    else if (oa !== ob) { const pl = (oa === P && pacted.has(ob)) || (ob === P && pacted.has(oa)); (pl ? pactL : thick).moveTo(s.x1, s.y1); (pl ? pactL : thick).lineTo(s.x2, s.y2); }
    else if (view.sc > 0.5) { lctx.moveTo(s.x1, s.y1); lctx.lineTo(s.x2, s.y2); }
  }
  lctx.stroke();
  lctx.lineWidth = 1.8 / view.sc; lctx.strokeStyle = 'rgba(8,12,20,0.95)'; lctx.stroke(thick);
  lctx.lineWidth = 1 / view.sc; lctx.strokeStyle = 'rgba(200,220,255,0.35)'; lctx.stroke(coast);
  if (pacted.size) { lctx.lineWidth = 2.4 / view.sc; lctx.strokeStyle = '#7dffa8'; lctx.setLineDash([5 / view.sc, 4 / view.sc]); lctx.stroke(pactL); lctx.setLineDash([]); }
  // 建物
  lctx.setTransform(d, 0, 0, d, 0, 0);
  if (view.sc > 0.38 && !replay) {
    lctx.font = `${Math.round(Math.min(13, 9 + view.sc * 3))}px sans-serif`; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
    for (const pr of J.provs) {
      const r = st.regions[pr.id]; if (r.owner < 0 || !onScr(W2S(pr.x, pr.y), 80)) continue;
      const items = [];
      if (r.city) items.push('🏙' + (r.city > 1 ? r.city : ''));
      if (r.factory) items.push('🏭' + (r.factory > 1 ? r.factory : ''));
      if (r.port) items.push('⚓'); if (r.post) items.push('🛡' + (r.post > 1 ? r.post : '')); if (r.silo) items.push('🚀'); if (r.sam) items.push('📡');
      if (r.build) items.push('🚧');
      if (!items.length) continue;
      // 都市の印・首都の星と重ならないよう、印がある地域では印の下に出す
      const mark = view.sc >= 0.4 && (cityTier(pr.id) || (r.scar != null && r.scar < 1 && tierOf(pr.pop))), capHere = st.factions[r.owner].capital === pr.id;
      const off = mark ? Math.min(7, 3.2 + view.sc * 2.2) * (cityTier(pr.id) === 3 ? 1.35 : 1) + 10 : capHere ? 13 : 9;
      const p = W2S(pr.x, pr.y), txt = items.join(''), tw = lctx.measureText(txt).width;
      lctx.fillStyle = 'rgba(8,12,20,0.55)'; lctx.beginPath(); lctx.roundRect ? lctx.roundRect(p.x - tw / 2 - 3, p.y + off - 8, tw + 6, 16, 5) : lctx.rect(p.x - tw / 2 - 3, p.y + off - 8, tw + 6, 16); lctx.fill();
      lctx.fillStyle = '#fff'; lctx.fillText(txt, p.x, p.y + off);
    }
  }
  drawRivers(lctx);
  drawLanes(lctx);
  if (replay) return;
  drawMountains(lctx, onScr);   // リプレイ中は建物・県庁・都市の印を出さない（最後の状態のものなので）
  drawCityMarks(lctx, onScr);
  // 県庁
  for (const f of st.factions) {
    if (!f.alive || st.regions[f.capital].owner !== f.id) continue;
    const p = W2S(J.provs[f.capital].x, J.provs[f.capital].y); if (!onScr(p, 20)) continue;
    lctx.fillStyle = '#fff'; lctx.strokeStyle = '#0a1422'; lctx.lineWidth = 1.2; star(lctx, p.x, p.y, 4.5); lctx.fill(); lctx.stroke();
  }
}
// 大都市の印（被害後の人口で判定）：◉500万以上・◎100万以上・○50万以上。被害を受けた地域は赤い点線の印に変わる
const HUGE = J.world ? 3e7 : 5e6, BIG = J.world ? 1e7 : 1e6, MID = J.world ? 4e6 : 5e5;   // 世界地図は地域が大きいので印の基準も大きく（3000万・1000万・400万）
const tierOf = e => e >= HUGE ? 3 : e >= BIG ? 2 : e >= MID ? 1 : 0;
function cityTier(rid) { return tierOf(Fr.effPop(st, rid)); }
function cityMark(rid) {
  const t = cityTier(rid), hurt = st.regions[rid].scar != null && st.regions[rid].scar < 1, t0 = tierOf(J.provs[rid].pop);
  if (!t && !(hurt && t0)) return '';
  return `<span class="${hurt ? 'bad' : ''}" title="${t === 3 ? (J.world ? '巨大都市圏（人口3000万以上）' : '巨大都市（人口500万以上）') : t === 2 ? (J.world ? '大都市圏（人口1000万以上）' : '大都市（人口100万以上）') : t === 1 ? (J.world ? '都市圏（人口400万以上）' : '都市（人口50万以上）') : '被害で人口が減った都市'}">${t === 3 ? '◉' : t === 2 ? '◎' : t === 1 ? '○' : '◌'}${hurt ? '↓' : ''}</span>`;
}
// 河川：境界を流れる川は元の境界線を青く太く、地域の真ん中を流れる川はその地域の中だけ川の線を描く
let RIVER_GEO = null;
function riverGeo() {
  if (RIVER_GEO) return RIVER_GEO;
  const T = Fr.map(J).terrain, g = geo(), border = [], mid = [];
  for (const s of g.segs) if (s.b >= 0 && T.river.get(s.a * 4096 + s.b)) border.push(s);
  for (const [nm, pts] of T.riverLines) {
    let cur = [];
    const flush = () => { if (cur.length >= 2) mid.push(cur); cur = []; };
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
      for (let k = 0; k <= n; k++) {
        const x = ax + (bx - ax) * k / n, y = ay + (by - ay) * k / n, rid = regionAt(x, y);
        if (rid != null && T.midRiver[rid] === nm) cur.push([x, y]); else flush();
      }
    }
    flush();
  }
  return (RIVER_GEO = { border, mid });
}
function drawRivers(c) {
  if (!Fr.TERRAIN.riversOn) return;
  const R = riverGeo(), d = window.devicePixelRatio || 1;
  c.save(); c.setTransform(view.sc * d, 0, 0, view.sc * d, (view.ox + WX * view.sc) * d, view.oy * d); c.lineCap = 'round'; c.lineJoin = 'round';
  const path = new Path2D();
  for (const s of R.border) { const oa = st.regions[s.a].owner, ob = st.regions[s.b].owner; if (oa === -2 || ob === -2) continue; path.moveTo(s.x1, s.y1); path.lineTo(s.x2, s.y2); }
  for (const l of R.mid) { if (l.some(([x, y]) => { const r = regionAt(x, y); return r != null && st.regions[r].owner === -2; })) continue; l.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y)); }
  const w = Math.max(1.6, Math.min(3.2, 1.2 + view.sc * 2.5));
  c.strokeStyle = 'rgba(5,10,18,0.55)'; c.lineWidth = (w + 1.6) / view.sc; c.stroke(path);
  c.strokeStyle = '#3d8bff'; c.lineWidth = w / view.sc; c.stroke(path);
  c.restore();
}
// 山岳の地域に小さな山の印（寄って見たときだけ）
function drawMountains(c, onScr = () => true) {
  if (view.sc < 0.38) return;
  c.save(); c.fillStyle = 'rgba(230,236,245,0.75)'; c.strokeStyle = 'rgba(8,12,20,0.7)'; c.lineWidth = 1;
  const s = Math.min(6, 3 + view.sc * 2);
  for (const pr of J.provs) {
    if (st.regions[pr.id].owner === -2 || !Fr.terrainOf(st, pr.id).mountain) continue;
    const p = W2S(pr.x, pr.y); if (!onScr(p, 30)) continue; const x = p.x + s * 2.2, y = p.y - s * 1.6;
    c.beginPath(); c.moveTo(x - s, y + s * 0.6); c.lineTo(x - s * 0.3, y - s * 0.6); c.lineTo(x + s * 0.1, y); c.lineTo(x + s * 0.5, y - s * 0.4); c.lineTo(x + s, y + s * 0.6); c.closePath(); c.fill(); c.stroke();
  }
  c.restore();
}
// 航路（水色の破線）と海峡（橙の破線）。どちらも陸続きではない（戦略核の弾頭は越えない）
function drawLanes(c) {
  if (J.space) return;   // 太陽系の航路は、毎フレーム描く（色が距離で変わる）drawSpaceLanes
  const far = view.sc < 0.25;
  c.save(); c.lineCap = 'round';
  for (const l of J.lanes) {
    const t = l[2]; if (t !== 1 && t !== 2) continue;
    if (st.regions[l[0]].owner === -2 || st.regions[l[1]].owner === -2) continue;
    const pts = l[3] && l[3].length >= 4 ? l[3] : [J.provs[l[0]].x * 2, J.provs[l[0]].y * 2, nearX(J.provs[l[0]].x, J.provs[l[1]].x) * 2, J.provs[l[1]].y * 2];
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) { const p = W2S(pts[i] / 2, pts[i + 1] / 2); i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y); }
    c.strokeStyle = 'rgba(5,10,18,0.7)'; c.lineWidth = t === 1 ? 4 : 3.2; c.setLineDash([]); if (!far && !J.space) c.stroke();
    c.strokeStyle = t === 1 ? '#ffb347' : '#7cc8ff'; c.globalAlpha = J.space ? (far ? 0.16 : 0.34) : far ? 0.45 : 0.9; c.lineWidth = t === 1 ? 2 : J.space ? 1 : 1.4; c.setLineDash(t === 1 ? [5, 3] : [4, 4]); c.stroke(); c.globalAlpha = 1;
  }
  c.restore();
}
function drawCityMarks(c, onScr = () => true) {
  if (view.sc < 0.4) return;   // 引きで見ているときは出さない
  const R = Math.min(7, 3.2 + view.sc * 2.2);
  for (const pr of J.provs) {
    const r = st.regions[pr.id]; if (r.owner === -2 || !onScr(W2S(pr.x, pr.y), 30)) continue;
    const t = cityTier(pr.id), hurt = r.scar != null && r.scar < 1, t0 = tierOf(pr.pop);
    if (!t && !(hurt && t0)) continue;
    const isCap = st.factions.some(f => f.alive && f.capital === pr.id && r.owner === f.id);
    const p = W2S(pr.x, pr.y), x = p.x + (isCap ? -R * (t === 3 ? 2.3 : 1.9) : 0), y = p.y;
    c.save();
    const RR = t === 3 ? R * 1.35 : R;
    c.strokeStyle = 'rgba(8,12,20,0.85)'; c.lineWidth = 3.2;
    c.beginPath(); c.arc(x, y, RR, 0, 7); c.stroke(); if (t >= 2) { c.beginPath(); c.arc(x, y, RR * 0.5, 0, 7); c.stroke(); }
    const dead = r.scar === 0;   // 腐海に飲まれて人口がなくなった地域：紫の点線の輪に×
    const col = dead ? '#c77dff' : hurt ? '#ff6b5a' : '#ffd84a';
    c.strokeStyle = col; c.lineWidth = t === 3 ? 2.2 : 1.5; if (hurt) c.setLineDash([2.5, 2]);
    c.beginPath(); c.arc(x, y, t ? RR : R * 0.75, 0, 7); c.stroke();
    if (t >= 2) { c.beginPath(); c.arc(x, y, RR * 0.5, 0, 7); c.stroke(); }
    if (t === 3) { c.setLineDash([]); c.fillStyle = col; c.beginPath(); c.arc(x, y, RR * 0.28, 0, 7); c.fill(); }
    if (dead) { const q = R * 0.42; c.setLineDash([]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - q, y - q); c.lineTo(x + q, y + q); c.moveTo(x + q, y - q); c.lineTo(x - q, y + q); c.stroke(); }
    c.restore();
  }
}
function star(c, x, y, R) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? R * 0.45 : R; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
let labelCache = { ver: -1, list: [] };
function labels() {
  if (labelCache.ver === st.ver && labelCache.st === st && labelCache.tick === st.fkTick) return labelCache.list;
  const acc = {}, fk = {};
  for (const pr of J.provs) {
    const rg = st.regions[pr.id], o = rg.owner; if (o < 0 && o !== Fr.FUKAI) continue;
    const tab = o === Fr.FUKAI ? fk : acc, key = o === Fr.FUKAI ? (rg.fkC ?? pr.id) : o;
    const a = tab[key] || (tab[key] = { x: 0, y: 0, w: 0, n: 0, c: 0, s: 0, A: 0 }); const w = Math.sqrt(pr.area); a.A += pr.area; a.x += pr.x * w; a.y += pr.y * w; a.w += w; a.n++; if (J.wrap) { const th = pr.x / J.W * 2 * Math.PI; a.c += Math.cos(th) * w; a.s += Math.sin(th) * w; }
  }
  const mk = (o, a, extra) => Object.assign({ o: +o, x: J.wrap ? ((Math.atan2(a.s, a.c) / (2 * Math.PI) * J.W) + J.W) % J.W : a.x / a.w, y: a.y / a.w, n: a.n, A: a.A }, extra);
  const list = Object.entries(acc).map(([o, a]) => mk(o, a)).concat(Object.entries(fk).map(([c, a]) => mk(Fr.FUKAI, a, { fk: true, rid: +c })));   // 腐海はつながったかたまりごとに名札を出す
  labelCache = { ver: st.ver, st, tick: st.fkTick, list };
  return list;
}
// 全体マップ（PC版だけ、右下）。勢力の色で塗った小さな地図に、いま見ている範囲を枠で示す。クリック・ドラッグでそこへ移動
const mini = document.createElement('canvas'); mini.id = 'mini'; document.body.appendChild(mini);
const miniOff = document.createElement('canvas'); let miniVer = -1, miniT = 0, miniG = null, miniPose = -1;
function miniGeom() {
  let b = activeBox(); if (b.x0 === Infinity) return null;
  if (J.wrap && b.x1 - b.x0 > J.W * 0.6) b = { x0: 0, x1: J.W, y0: b.y0, y1: b.y1 };
  const pad = Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.03; b = { x0: b.x0 - pad, x1: b.x1 + pad, y0: b.y0 - pad, y1: b.y1 + pad };
  const s = Math.min(240 / (b.x1 - b.x0), 170 / (b.y1 - b.y0));
  return { b, s, w: Math.round((b.x1 - b.x0) * s), h: Math.round((b.y1 - b.y0) * s) };
}
function drawMini() {
  if (!st || getComputedStyle(mini).display === 'none') return;
  const now = performance.now() / 1000, d = window.devicePixelRatio || 1;
  if (!miniG || ((st.ver !== miniVer || (J.space && poseVer !== miniPose)) && now - miniT > (J.space ? 0.5 : 0.8))) {
    const g = miniGeom(); if (!g) return;
    miniG = g; miniVer = st.ver; miniT = now; miniPose = poseVer;
    miniOff.width = g.w * d; miniOff.height = g.h * d; mini.width = g.w * d; mini.height = g.h * d; mini.style.width = g.w + 'px'; mini.style.height = g.h + 'px';
    const c = miniOff.getContext('2d'), G = geo(); c.fillStyle = '#0a1422'; c.fillRect(0, 0, miniOff.width, miniOff.height);
    for (const sh of J.wrap ? [0, -J.W] : [0]) {
      c.setTransform(g.s * d, 0, 0, g.s * d, (sh - g.b.x0) * g.s * d, -g.b.y0 * g.s * d);
      for (const pr of J.provs) { const o = st.regions[pr.id].owner; if (o === -2) continue; c.fillStyle = colorOf(o); c.fill(G.cellPath[pr.id]); }
    }
  }
  const g = miniG, c = mini.getContext('2d'), r = cv.getBoundingClientRect();
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(miniOff, 0, 0);
  c.setTransform(d, 0, 0, d, 0, 0); c.strokeStyle = '#fff'; c.lineWidth = 1.5;
  const vx = -view.ox / view.sc, vy = -view.oy / view.sc, vw = r.width / view.sc, vh = r.height / view.sc;
  for (const sh of J.wrap ? [-J.W, 0, J.W] : [0]) c.strokeRect((vx + sh - g.b.x0) * g.s, (vy - g.b.y0) * g.s, vw * g.s, vh * g.s);
}
function miniGo(e) {
  followSel = false;
  if (!miniG) return; const m = mini.getBoundingClientRect(), r = cv.getBoundingClientRect();
  const wx = miniG.b.x0 + (e.clientX - m.left) / miniG.s, wy = miniG.b.y0 + (e.clientY - m.top) / miniG.s;
  view.ox = r.width / 2 - wx * view.sc; view.oy = r.height / 2 - wy * view.sc;
}
let miniDown = false;
mini.addEventListener('pointerdown', e => { miniDown = true; mini.setPointerCapture(e.pointerId); miniGo(e); e.stopPropagation(); });
mini.addEventListener('pointermove', e => { if (miniDown) miniGo(e); });
mini.addEventListener('pointerup', () => { miniDown = false; }); mini.addEventListener('pointercancel', () => { miniDown = false; });
const LAYER_GAP = 200;
let layerVKey = '', layerSt = null, layerT = 0;
function draw() {
  updateSpacePose();
  if (followSel) followStep();
  normView();
  drawMini();
  const d = window.devicePixelRatio || 1;
  // v2.46：地図の下地（地域の色・境界・建物）は、見る位置が変わったときはすぐ、地域が取られただけのとき（st.ver）は0.2秒に1回まで描き直す。
  //   全世界版は地域が毎秒10〜20回以上取られ、そのたびに約2000地域を描き直していた（スマホが熱くなる一番の原因）。攻撃の輪・矢印・名前は今まで通り毎回描く。リプレイ中は今まで通り
  const vkey = [J.space ? poseVer : '', view.sc.toFixed(4), Math.round(view.ox), Math.round(view.oy), cv.width, cv.height].join('|'), key = st.ver + '|' + vkey, now = performance.now();
  if (key !== layerKey && (layerKey === '' || vkey !== layerVKey || layerSt !== st || replay || now - layerT >= LAYER_GAP)) { drawLayer(); layerKey = key; layerVKey = vkey; layerSt = st; layerT = now; }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  st.booms = (st.booms || []).filter(b => st.t - b.t < 2);
  for (const w of wraps()) { WX = w; drawOver(d); }
  WX = 0;
}
// 太陽系の星の間の航路：色が「いまの所要時間」を表す（緑＝近い・短い、赤＝遠い・長い）。地域を選ぶと、その地域から出る航路だけ太く明るくなり、所要時間と、縮んでいる(▼)か伸びている(▲)かを出す
function drawSpaceLanes(c) {
  const mm = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`, T = replay ? replay.t : st.t;
  c.save(); c.lineCap = 'round'; c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const l of J.lanes) {
    if (l[2] !== 2) continue;
    if (st.regions[l[0]].owner === -2 || st.regions[l[1]].owner === -2) continue;   // 使われない地域（ふつうのモードの要塞）の航路は描かない
    // プレイ中は「自国の地域と、他国・空き地の地域」をつなぐ航路だけ描く（全部描くとぐちゃぐちゃになる）。自国どうしの航路は薄く。選んだ地域の航路は常に描く
    let mineBoth = false;
    if (!st.spectator && st.player >= 0 && !(sel !== null && (l[0] === sel || l[1] === sel))) {
      const oa = st.regions[l[0]].owner, ob = st.regions[l[1]].owner, ma = oa === st.player, mb = ob === st.player;
      if (!ma && !mb) continue;
      if (ma && mb) mineBoth = true; else if ((ma ? ob : oa) === -2) continue;
    }
    const a = J.provs[l[0]], b = J.provs[l[1]], eta = Fr.laneEta(st, l[0], l[1]), k = Math.max(0, Math.min(1, (eta - 15) / 280)), hue = Math.round(130 - 130 * k), hot = sel !== null && (l[0] === sel || l[1] === sel), blk = Fr.spaceSunBlockedAt(J, l[0], l[1], T);   // blk：太陽に遮られて通れない（灰色）
    const p = W2S(a.x, a.y), q = W2S(b.x, b.y);
    c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y);
    if (hot) { c.strokeStyle = 'rgba(5,10,18,0.85)'; c.lineWidth = 5.5; c.setLineDash([]); c.stroke(); }
    c.strokeStyle = blk ? 'hsl(0,0%,52%)' : `hsl(${hue},85%,${hot ? 62 : 55}%)`; c.globalAlpha = blk ? (hot ? 0.8 : 0.16) : hot ? 1 : mineBoth ? 0.14 : 0.45; c.lineWidth = hot ? 3 : 1.5; c.setLineDash(hot ? [] : [6, 5]); c.stroke(); c.globalAlpha = 1;
    if (hot) {
      const d0 = Fr.spaceDistAt(J, l[0], l[1], T), d1 = Fr.spaceDistAt(J, l[0], l[1], T + 30), txt = blk ? '☀遮断' : mm(eta) + (d1 < d0 - 2 ? ' ▼' : d1 > d0 + 2 ? ' ▲' : ''), mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      c.setLineDash([]); c.lineWidth = 4; c.strokeStyle = 'rgba(5,10,18,0.9)'; c.strokeText(txt, mx, my); c.fillStyle = blk ? '#b8b8b8' : `hsl(${hue},85%,72%)`; c.fillText(txt, mx, my);
    }
  }
  c.restore();
}
function drawOver(d) {
  if (J.space) drawSpaceLanes(ctx);
  const tnow = performance.now() / 1000;
  // ミサイル（弧と弾頭）
  const NOW = replay ? replay.t : st.t;
  for (const m of replay ? replayMissiles() : st.missiles || []) {
    const p = W2S(J.provs[m.from].x, J.provs[m.from].y), q = W2S(nearX(J.provs[m.from].x, J.provs[m.to].x), J.provs[m.to].y);
    const k = Math.min(1, (NOW - m.t0) / Math.max(0.1, m.eta - m.t0)), dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy), h = Math.min(160, L * 0.35);
    const cx = (p.x + q.x) / 2, cy = (p.y + q.y) / 2 - h;
    const pt = t => ({ x: (1 - t) * (1 - t) * p.x + 2 * (1 - t) * t * cx + t * t * q.x, y: (1 - t) * (1 - t) * p.y + 2 * (1 - t) * t * cy + t * t * q.y });
    const mine = !st.spectator && m.owner === st.player, inc = !st.spectator && m.def === st.player;
    ctx.strokeStyle = inc ? 'rgba(255,90,90,0.8)' : mine ? 'rgba(255,224,138,0.8)' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(cx, cy, q.x, q.y); ctx.stroke(); ctx.setLineDash([]);
    const w = pt(k); ctx.fillStyle = m.kind === 'fukai' ? '#c77dff' : m.kind === 'strategic' ? '#ff3df0' : m.kind === 'ballistic' ? '#ff5a5a' : '#ffd166'; ctx.beginPath(); ctx.arc(w.x, w.y, m.kind === 'strategic' ? 6 : m.kind === 'ballistic' ? 5 : 3.5, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,90,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(q.x, q.y, (10 + 4 * Math.sin(tnow * 8)) * Math.max(0.5, uk()), 0, 7); ctx.stroke();
  }
  // 着弾の爆発（2秒）
  for (const b of replay ? replayBooms() : st.booms) {
    const p = W2S(J.provs[b.rid].x, J.provs[b.rid].y), k = replay ? b.k : (st.t - b.t) / 2, R = (b.kind === 'ballistic' ? 70 : 40) * (0.3 + k) * Math.max(0.45, uk());
    ctx.globalAlpha = 1 - k; ctx.fillStyle = b.kind === 'ballistic' ? '#ff5a3a' : '#ffb03a'; ctx.beginPath(); ctx.arc(p.x, p.y, R * 0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
  }
  // 自分の防空基地の守備範囲（選んだ地域に防空基地があるとき）
  if (sel !== null && st.regions[sel] && st.regions[sel].sam) { const p = W2S(J.provs[sel].x, J.provs[sel].y); ctx.strokeStyle = 'rgba(125,200,255,0.6)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(p.x, p.y, Fr.SAM_R * view.sc, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  // 選択中の地域
  if (sel !== null && st.regions[sel]) { ctx.save(); ctx.setTransform(view.sc * d, 0, 0, view.sc * d, (view.ox + WX * view.sc) * d, view.oy * d); ctx.lineWidth = 2.5 / view.sc; ctx.strokeStyle = '#ffe08a'; ctx.stroke(geo().cellPath[sel]); ctx.restore(); }
  // 勢力名と兵力
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const SW = cv.width / d, SH = cv.height / d, onScr = (p, m) => p.x > -m && p.x < SW + m && p.y > -m && p.y < SH + m;   // v2.46：画面の外の名前・輪は描かない
  for (const L of labels()) {
    if (!onScr(W2S(L.x, L.y), 320)) continue;
    const f = L.fk ? { short: '🍄' + Fr.fkNameOf(st, L.rid) } : st.factions[L.o], p = W2S(L.x, L.y);
    const fs = Math.max(9, Math.min(26, (6 + Math.sqrt(L.n) * 2.2) * Math.min(1.6, Math.max(0.55, view.sc * 1.2))));
    if (fs < 9.5 && L.n < 3) continue;
    if (L.fk) {   // 腐海：つながったかたまりごとに、名前と戦力・地域数
      const S = (st.regions[L.rid] && st.regions[L.rid].fkS) || 0;
      if (!(S > 0)) continue;   // 猶予中（戦力0）の腐海には名札を出さない
      ctx.font = `600 ${fs}px sans-serif`; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,12,20,0.9)';
      ctx.strokeText(f.short, p.x, p.y - fs * 0.45); ctx.fillStyle = '#e6b8ff'; ctx.fillText(f.short, p.x, p.y - fs * 0.45);
      ctx.font = `${Math.round(fs * 0.72)}px sans-serif`; const gp = Fr.fkGrp(st, st.regions[L.rid]), t = kfmt(Fr.fkTroops(gp.S || 0, st, gp.F));   // 兵力は充足率込み（進軍で減って、時間で戻る）。飛び地も同じ腐海の兵力（v2.19）
      ctx.strokeText(t, p.x, p.y + fs * 0.45); ctx.fillStyle = '#d9a8ff'; ctx.fillText(t, p.x, p.y + fs * 0.45); continue;
    }
    if (J.world && fs * f.short.length * 0.95 > Math.sqrt(L.A) / J.kmPerPx * view.sc * 2.2) continue;   // 世界地図：国の大きさに名前が収まらない間は出さない
    ctx.font = `600 ${fs}px sans-serif`; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,12,20,0.85)';
    ctx.strokeText(f.short, p.x, p.y - fs * 0.45); ctx.fillStyle = '#fff'; ctx.fillText(f.short, p.x, p.y - fs * 0.45);
    ctx.font = `${Math.round(fs * 0.72)}px sans-serif`; const t = kfmt(f.troops);
    if (!replay) { ctx.strokeText(t, p.x, p.y + fs * 0.45); ctx.fillStyle = '#ffe9b0'; ctx.fillText(t, p.x, p.y + fs * 0.45); }   // リプレイ中は兵力を出さない（今の数字なので）
  }
  // 予約した焼け野原（v2.26）：旗の印
  if (!replay && !st.spectator) for (const r of st.regions) if (r.resv && r.resv.f === st.player && r.owner === -1) {
    const q = W2S(J.provs[r.id].x, J.provs[r.id].y), K = uk(); ctx.font = `${Math.round(13 * K)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText('🚩', q.x, q.y - 14 * K);
  }
  // 腐海の発生カウントダウン：荒廃のかたまりごとに、いちばん荒れた地域にピンクの輪で進み具合を出す
  if (!replay && st.fkWarn) for (const w of st.fkWarn) {
    const q = W2S(J.provs[w.id].x, J.provs[w.id].y), K = uk(), RR = 17 * K, lw = Math.max(0.6, Math.min(1, K));
    ctx.beginPath(); ctx.arc(q.x, q.y, RR, 0, 7); ctx.lineWidth = 4 * lw; ctx.strokeStyle = 'rgba(8,12,20,0.7)'; ctx.stroke();
    ctx.save(); ctx.setLineDash([3 * lw, 3 * lw]); ctx.beginPath(); ctx.arc(q.x, q.y, RR, 0, 7); ctx.lineWidth = 1.5 * lw; ctx.strokeStyle = 'rgba(255,138,216,0.55)'; ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.arc(q.x, q.y, RR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, w.p)); ctx.lineWidth = 3 * lw; ctx.strokeStyle = '#ff8ad8'; ctx.stroke();
  }
  // 攻撃・奪還の矢印と進み具合：都市の印・建物・勢力名に埋もれないよう、最後に、印を囲む輪（暗いふち付き）で描く。大きさは引き・寄りに合わせて変わる
  // os（v2.19）：0 優勢（今まで通り）・1 接戦（右上に黄色の「!」）・2 劣勢（輪が破線・赤い「×」・矢印の流れも遅く）・3 止まっている（「⏸」と薄く）
  const front = (from, rid, prog, col, mineAtk, needFrom, os = 0) => {
    if (needFrom && from == null) return;
    // 関東（市区町村の地域）は1地域が小さいので、輪が地域の画面上の大きさ（面積から出した半径）を超えないよう縮める。ほかのマップは今まで通り
    const pv = J.provs[rid], rpx = pv.fine ? Math.sqrt(Math.max(1, pv.area) / Math.PI) / (J.kmPerPx || 1.13) * view.sc : Infinity;
    const K = Math.min(uk(), pv.fine ? Math.max(0.28, rpx * 0.85 / 12) : Infinity), lw = Math.max(pv.fine ? 0.35 : 0.6, Math.min(1, K)), AR = (mineAtk ? 12 : 8) * K;
    const q = W2S(nearX(J.provs[from ?? rid].x, J.provs[rid].x), J.provs[rid].y);
    { const p0 = from != null ? W2S(J.provs[from].x, J.provs[from].y) : q, m = AR + 24; if (Math.max(p0.x, q.x) < -m || Math.min(p0.x, q.x) > SW + m || Math.max(p0.y, q.y) < -m || Math.min(p0.y, q.y) > SH + m) return; }   // v2.46：矢印も輪も画面の外
    ctx.globalAlpha = mineAtk ? 1 : 0.55;
    if (from != null) {
      const p = W2S(J.provs[from].x, J.provs[from].y), dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1, ex = q.x - dx / L * AR, ey = q.y - dy / L * AR;   // 矢印は輪の手前で止める
      ctx.strokeStyle = 'rgba(8,12,20,0.7)'; ctx.lineWidth = 4.5 * lw; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 2.2 * lw; ctx.setLineDash(os === 2 ? [2 * lw, 7 * lw] : [5 * lw, 4 * lw]); ctx.lineDashOffset = -tnow * (os === 2 ? 7 : os === 3 ? 0 : 20);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.beginPath(); ctx.arc(q.x, q.y, AR, 0, 7); ctx.lineWidth = (mineAtk ? 6.5 : 5) * lw; ctx.strokeStyle = 'rgba(8,12,20,0.8)'; ctx.stroke();
    if (os === 2) { ctx.setLineDash([4 * lw, 4 * lw]); ctx.lineWidth = 1.6 * lw; ctx.strokeStyle = 'rgba(240,149,149,0.95)'; } else { ctx.lineWidth = 1.2 * lw; ctx.strokeStyle = os === 3 ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.45)'; }
    ctx.beginPath(); ctx.arc(q.x, q.y, AR, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    const ga = ctx.globalAlpha; if (os === 3) ctx.globalAlpha = ga * 0.5;
    if (os === 2) ctx.setLineDash([7 * lw, 5 * lw]);
    ctx.beginPath(); ctx.arc(q.x, q.y, AR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, prog)); ctx.lineWidth = (mineAtk ? 4 : 3) * lw; ctx.strokeStyle = col; ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = ga;
    if (os === 1 || os === 2) {   // 右上の印
      const bx = q.x + AR * 0.75, by = q.y - AR * 0.75, br = Math.max(4.5, 6.5 * K);
      ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fillStyle = os === 1 ? '#EF9F27' : '#E24B4A'; ctx.fill(); ctx.lineWidth = 2 * lw; ctx.strokeStyle = 'rgba(8,12,20,0.9)'; ctx.stroke();
      if (os === 1) { ctx.fillStyle = '#412402'; ctx.font = `700 ${Math.round(br * 1.6)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', bx, by + br * 0.08); }
      else { const d = br * 0.45; ctx.strokeStyle = '#FCEBEB'; ctx.lineWidth = 1.8 * lw; ctx.beginPath(); ctx.moveTo(bx - d, by - d); ctx.lineTo(bx + d, by + d); ctx.moveTo(bx + d, by - d); ctx.lineTo(bx - d, by + d); ctx.stroke(); }
    }
    if (os === 3) { const h = AR * 0.75, w = Math.max(2, AR * 0.22); ctx.fillStyle = '#CECBF6'; ctx.fillRect(q.x - w * 1.4, q.y - h / 2, w, h); ctx.fillRect(q.x + w * 0.4, q.y - h / 2, w, h); }
  };
  if (!replay) {
    // 腐海の侵食（v2.19）：自分の地域（観戦中は全部）に、押してくる腐海から紫の矢印と輪（進み具合＝侵食）。逆侵攻で止めている所は「⏸」
    const erShow = id => st.spectator || st.regions[id].owner === st.player;
    for (const id of st.rotList || []) { const r = st.regions[id]; if (r.rot > 0.05 && erShow(id)) front((st.rotFrom || {})[id] ?? null, id, r.rot, '#c77dff', true, false, 0); }
    for (const [id, from] of st.rotStop || []) if (erShow(id)) front(from, id, st.regions[id].rot || 0, '#c77dff', true, false, 3);
    for (const a of st.attacks) for (const x of a.fronts) front(x.from, x.rid, x.prog, st.factions[a.att].color, st.spectator || a.att === st.player || st.regions[x.rid].owner === st.player, true, x.os || 0);
    // 奪還（焼け野原・腐海を取り返している最中）も、攻撃と同じように矢印と進み具合の輪を出す
    for (const k of st.kai || []) if (k.from != null && k.to != null) {   // 大海嘯の軍勢：先端の腐海から次の地域へ、矢印と輪（次の1歩までの時間）と兵力
      const kS = Fr.fkd(st).kStep; front(k.from, k.to, 1 - Math.max(0, k.next - st.t) / kS, '#c77dff', true, true, k.od == null ? 0 : k.od < 1 ? 2 : k.od < 1.25 ? 1 : 0);
      const q = W2S(J.provs[k.to].x, J.provs[k.to].y), fs = 13; ctx.font = `700 ${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,12,20,0.9)';
      const t = '🌊' + kfmt(k.pool); ctx.strokeText(t, q.x, q.y - 22 * uk()); ctx.fillStyle = '#e6b8ff'; ctx.fillText(t, q.x, q.y - 22 * uk());
    }
    for (const r of st.regions) if (r.claim && st.factions[r.claim.f]) { const c = r.claim; front(Fr.originFor(st, c.f, r.id), r.id, 1 - c.left / (c.total || Math.max(c.left, 1)), st.factions[c.f].color, st.spectator || c.f === st.player, false); }
  }
  ctx.globalAlpha = 1;
}
const kfmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n));

