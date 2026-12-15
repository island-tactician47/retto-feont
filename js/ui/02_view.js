// 列島フロント（画面）：描画の土台（画面サイズ・座標変換）
'use strict';
/* ---- 描画（地図は変化したときだけ描き直す） ---- */
const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
let layerKey = '';
// 太陽系：タップした地域をカメラが追いかける（星は公転で動くので）。地図をドラッグする・全体に戻す・選択を外すと止まる（v2.35）
let followSel = false;
function followStep() {
  if (!J.space || sel === null || replay) { followSel = false; return; }
  const q = J.provs[sel], r = cv.getBoundingClientRect(), top = 80, bottom = isNarrow() ? 170 : 120;   // 見える範囲（fitBox と同じ）の真ん中へ
  const tx = r.width / 2 - (q.x + WX) * view.sc, ty = top + (r.height - top - bottom) / 2 - q.y * view.sc;
  view.ox += (tx - view.ox) * 0.2; view.oy += (ty - view.oy) * 0.2;
}
function resize() {
  const d = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  layer.width = cv.width; layer.height = cv.height; layerKey = '';
}
function activeBox(own) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  // 遠く離れた小さな島（小笠原など）は除いて、まとまった範囲だけを映す
  const ps = J.provs.filter(pr => { const r = st.regions[pr.id]; return r.owner !== -2 && (own === undefined || r.owner === own); });
  if (!ps.length) return { x0, y0, x1, y1 };
  let cx = 0, cy = 0, w = 0; for (const pr of ps) { const a = Math.sqrt(pr.area); cx += pr.x * a; cy += pr.y * a; w += a; } cx /= w; cy /= w;
  const ds = ps.map(pr => Math.hypot(pr.x - cx, pr.y - cy)).sort((a, b) => a - b), lim = Math.max(150, ds[Math.floor(ds.length / 2)] * 3);
  for (const pr of ps) { if (Math.hypot(pr.x - cx, pr.y - cy) > lim) continue; x0 = Math.min(x0, pr.x); y0 = Math.min(y0, pr.y); x1 = Math.max(x1, pr.x); y1 = Math.max(y1, pr.y); }
  return { x0, y0, x1, y1 };
}
function fitBox(b, pad = 60) {
  followSel = false;
  const r = cv.getBoundingClientRect(), top = 80, bottom = isNarrow() ? 170 : 120;
  const w = r.width, h = r.height - top - bottom;
  const sc = Math.min(w / (b.x1 - b.x0 + pad * 2), h / (b.y1 - b.y0 + pad * 2));
  view.sc = sc; view.ox = w / 2 - (b.x0 + b.x1) / 2 * sc; view.oy = top + h / 2 - (b.y0 + b.y1) / 2 * sc; layerKey = '';
}
function fitAll() { fitBox(activeBox()); }
function fitHome() { if (st.spectator) return fitAll(); const b = activeBox(st.player); if (b.x0 === Infinity) return fitAll(); const small = st.opts && st.opts.map === 'kanto', cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, R = Math.max(small ? 90 : 250, (b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2) + (small ? 60 : 150); fitBox({ x0: cx - R, y0: cy - R, x1: cx + R, y1: cy + R }, 0); }
function colorOf(o) { return o >= 0 ? st.factions[o].color : o === -1 ? '#4a3a30' : o === Fr.FUKAI ? '#5b2a78' : '#2a3448'; }
