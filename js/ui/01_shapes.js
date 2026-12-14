// 列島フロント（画面）：地図の図形
'use strict';
/* ---- 地図の図形 ---- */
const FE0 = J.provs.findIndex(p => p.pref >= 101);   // 極東の最初の地域（盤面にあるかの判定用）
let GEO = null;
function geo() {
  if (GEO) return GEO;
  const cellPath = [], cellPoly = [];
  for (const pr of J.provs) {
    const path = new Path2D(), rings = [];
    for (const r of pr.cell) {
      const pts = []; for (let i = 0; i < r.length; i += 2) pts.push([r[i] / 2, r[i + 1] / 2]);
      rings.push(pts); path.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) path.lineTo(pts[i][0], pts[i][1]); path.closePath();
    }
    cellPath[pr.id] = path; cellPoly[pr.id] = rings;
  }
  const segMap = new Map();
  for (const pr of J.provs) for (const ring of cellPoly[pr.id]) for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const fw = p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]), A = fw ? p : q, B = fw ? q : p, ax = J.wrap ? ((A[0] % J.W) + J.W) % J.W : A[0];
    const k = ax + ',' + A[1] + ',' + (ax + B[0] - A[0]) + ',' + B[1];
    const e = segMap.get(k); if (e) e.b = pr.id; else segMap.set(k, { a: pr.id, b: -1, x1: p[0], y1: p[1], x2: q[0], y2: q[1] });
  }
  // 極東の外周で既存の地域と向かい合う線（J.borders）：線は共有していないので、向かいの地域を nb に覚えておき、ふつうの境界と同じ判定にする。
  // 向かい側（既存の地域）の外周で、その線のすぐそばを通る分は fe に印をつけ、極東が盤面にある間は海岸線として描かない
  const segKey = (x1, y1, x2, y2) => x1 < x2 || (x1 === x2 && y1 < y2) ? x1 + ',' + y1 + ',' + x2 + ',' + y2 : x2 + ',' + y2 + ',' + x1 + ',' + y1;   // （極東は左右がつながらない地図なので、そのままの座標で合う）
  const facing = new Map();
  for (const b of J.borders || []) for (let i = 2; i + 3 < b.length; i += 2) {
    const s = segMap.get(segKey(b[i] / 2, b[i + 1] / 2, b[i + 2] / 2, b[i + 3] / 2)); if (s && s.b === -1) s.nb = b[1];
    if (!facing.has(b[1])) facing.set(b[1], []); facing.get(b[1]).push([b[i] / 2, b[i + 1] / 2, b[i + 2] / 2, b[i + 3] / 2]);
  }
  for (const s of segMap.values()) {
    const fs = s.b === -1 && facing.get(s.a); if (!fs) continue;
    const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
    if (fs.some(f => Fr.segDist(mx, my, f[0], f[1], f[2], f[3]) < 4)) s.fe = true;
  }
  const bb = []; for (const pr of J.provs) bb[pr.id] = bbox(cellPoly[pr.id]);   // v2.46：地域の外枠（画面の外の地域を描かないため）
  GEO = { cellPath, cellPoly, segs: [...segMap.values()], bb };
  return GEO;
}
function inRings(rings, x, y) {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; }
  return inside;
}
function regionAt(x, y) {
  const g = geo(); let best = null, bd = Infinity;
  if (J.wrap) x = ((x % J.W) + J.W) % J.W;
  for (const pr of J.provs) {
    if (st.regions[pr.id].owner === -2) continue;
    for (const xx of J.wrap ? [x, x + J.W] : [x]) {   // 継ぎ目をまたぐ地域は幅より右に置いてある
      const d = Math.hypot(pr.x - xx, pr.y - y);
      if (!J.wrap && d > 400) continue;
      if (J.wrap && (pr.bb || (pr.bb = bbox(g.cellPoly[pr.id]))) && (xx < pr.bb[0] || xx > pr.bb[2] || y < pr.bb[1] || y > pr.bb[3])) continue;
      if (inRings(g.cellPoly[pr.id], xx, y)) return pr.id;
      if (d < bd) { bd = d; best = pr.id; }
    }
  }
  return bd < 25 / view.sc ? best : null;
}
function bbox(rings) { let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity; for (const r of rings) for (const [x, y] of r) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; } return [a, b, c, e]; }
let WX = 0;   // 左右がつながった地図で、いま描いている写しのずれ（地図の幅の整数倍）
const W2S = (x, y) => ({ x: (x + WX) * view.sc + view.ox, y: y * view.sc + view.oy });
const nearX = (ref, x) => J.wrap ? x + Math.round((ref - x) / J.W) * J.W : x;   // ref にいちばん近い写しの x
function wraps() {
  if (!J.wrap) return [0];
  const r = cv.getBoundingClientRect(), left = -view.ox / view.sc, right = (r.width - view.ox) / view.sc, out = [];
  for (let k = Math.floor((left - 800) / J.W); k <= Math.floor(right / J.W); k++) out.push(k * J.W);
  return out;
}
const MAXSC = J.world ? 8 : 4;
const minSc = () => J.wrap ? cv.getBoundingClientRect().width / J.W : 0.05;   // 左右がつながった地図は、1周ぶんより引けない
function normView() { if (!J.wrap) return; const span = J.W * view.sc; view.ox = ((view.ox % span) + span) % span - span; }
const S2W = (x, y) => ({ x: (x - view.ox) / view.sc, y: (y - view.oy) / view.sc });

