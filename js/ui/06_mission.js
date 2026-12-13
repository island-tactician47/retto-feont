// 列島フロント（画面）：作戦目標（v2.42）
// 攻撃一覧のいちばん前に「🎯 目標」の行（残り時間と報酬）。行をタップすると、その地域を選んで地図の真ん中に出す。
// 地図には、目標の地域に金色の脈打つ輪と🎯の印
'use strict';
const misCur = () => (st && !st.spectator && !st.over && st.mis && st.regions[st.mis.rid]) ? st.mis : null;
const misKey = () => { const m = misCur(); return m ? 'm' + m.rid + ':' + m.t0 : ''; };
const misLeft = m => Math.max(0, Math.ceil(m.until - st.t)) + '秒';
function misRow() {
  const m = misCur(); if (!m) return '';
  const o = st.regions[m.rid].owner, who = o >= 0 && st.factions[o] ? esc(st.factions[o].short) + 'の' : '';
  return `<div class="a mis" data-mis="1" title="タップで目標の地域へ"><span>🎯 ${who}${esc(J.provs[m.rid].name)}${m.cap ? '（首都）' : ''}を取る</span><b>💰${kfmt(m.gold)}</b><span class="dim" data-ml="1">${misLeft(m)}</span></div>`;
}
function misTick() { const m = misCur(), t = document.querySelector('[data-ml]'); if (m && t) t.textContent = misLeft(m); }
function misBind() {
  const b = document.querySelector('[data-mis]'); if (!b) return;
  b.onclick = () => { const m = misCur(); if (!m) return; sel = m.rid; misCenter(m.rid); renderSel(true); if (J.space) followSel = true; };
}
// 地域を画面の真ん中へ（拡大はそのまま。引きすぎなら少し寄る）
function misCenter(rid) {
  const q = J.provs[rid], r = cv.getBoundingClientRect(), top = 80, bottom = isNarrow() ? 170 : 120;
  followSel = false;
  view.ox = r.width / 2 - (q.x + WX) * view.sc; view.oy = top + (r.height - top - bottom) / 2 - q.y * view.sc; layerKey = '';
}
// 地図の印（drawOver から）：金色の輪（残り時間で欠けていく）と🎯
function misDraw() {
  const m = misCur(); if (!m || replay) return;
  const pv = J.provs[m.rid], q = W2S(pv.x, pv.y), K = uk(), tnow = performance.now() / 1000;
  const R = (20 + 3 * Math.sin(tnow * 4)) * K, lw = Math.max(0.6, Math.min(1, K)), left = Math.max(0, Math.min(1, (m.until - st.t) / Math.max(1, m.until - m.t0)));
  ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, 7); ctx.lineWidth = 5 * lw; ctx.strokeStyle = 'rgba(8,12,20,0.7)'; ctx.stroke();
  ctx.save(); ctx.setLineDash([4 * lw, 4 * lw]); ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, 7); ctx.lineWidth = 1.5 * lw; ctx.strokeStyle = 'rgba(255,209,102,0.45)'; ctx.stroke(); ctx.restore();
  ctx.beginPath(); ctx.arc(q.x, q.y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.lineWidth = 3 * lw; ctx.strokeStyle = left < 0.25 ? '#ff8a5a' : '#ffd166'; ctx.stroke();
  ctx.font = `${Math.round(14 * K)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText('🎯', q.x, q.y - R - 8 * K);
}
