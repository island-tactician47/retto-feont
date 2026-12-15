// 列島フロント（画面）：操作（タップ・ドラッグ・キー）
'use strict';
/* ---- 操作 ---- */
const pointers = new Map(); let drag = null, pinch = null;
function lxy(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
// 指の記録が残り続けないように（v2.35）：指を離す・取り消すイベントが届かなかった指（システムの操作・画面の切り替え・マウスのボタンなど）が表に残ると、
// 次から1本の指でも「2本」と数えて拡大縮小になったり（地図が動かせない）、2本が「3本」になってズームできなくなったりした。
// 最初の指（isPrimary。マウスは常に）が触れた時点で、残っている記録を全部捨てる。ほかに指がない状態から始まっているので、残りはすべて古い記録
function resetPtrs() { pointers.clear(); drag = null; pinch = null; }
cv.addEventListener('pointerdown', e => {
  if (e.isPrimary) resetPtrs();
  try { cv.setPointerCapture(e.pointerId); } catch (_) {}
  if (e.pointerType === 'touch' && pointers.size >= 2) return;   // 3本目以降の指は無視
  const p = lxy(e); pointers.set(e.pointerId, p);
  if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, sc: view.sc, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, ox: view.ox, oy: view.oy }; drag = null; }
  else drag = { id: e.pointerId, x: p.x, y: p.y, ox: view.ox, oy: view.oy, moved: false, type: e.pointerType };
});
cv.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  const p = lxy(e); pointers.set(e.pointerId, p);
  if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; const nsc = Math.max(minSc(), Math.min(MAXSC, pinch.sc * d / pinch.d)); const wx = (pinch.cx - pinch.ox) / pinch.sc, wy = (pinch.cy - pinch.oy) / pinch.sc; view.sc = nsc; view.ox = cx - wx * nsc; view.oy = cy - wy * nsc; return; }
  if (drag && drag.id === e.pointerId) { if (Math.hypot(p.x - drag.x, p.y - drag.y) > (drag.type === 'touch' ? 10 : 4)) drag.moved = true; if (drag.moved) { followSel = false; view.ox = drag.ox + p.x - drag.x; view.oy = drag.oy + p.y - drag.y; } }
});
function endP(e) {
  if (!pointers.has(e.pointerId)) return;   // 記録にない指（リセット済み）のイベントは無視
  const wasPinch = !!pinch; pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null;
  if (wasPinch && pointers.size === 1) {   // ピンチの片方を離した：残った指で、そのまま地図を動かせる（離しても、タップにはしない）
    const [[id, q]] = [...pointers.entries()]; drag = { id, x: q.x, y: q.y, ox: view.ox, oy: view.oy, moved: true, type: e.pointerType }; return;
  }
  if (!drag || drag.id !== e.pointerId) return; const p = lxy(e), moved = drag.moved; drag = null;
  if (moved || wasPinch || e.type === 'pointercancel') return;
  tap(p);
}
cv.addEventListener('pointerup', endP); cv.addEventListener('pointercancel', endP);
cv.addEventListener('lostpointercapture', e => { if (pointers.has(e.pointerId)) { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; if (drag && drag.id === e.pointerId) drag = null; } });
cv.addEventListener('contextmenu', resetPtrs);
window.addEventListener('blur', resetPtrs);
document.addEventListener('visibilitychange', () => { if (document.hidden) resetPtrs(); });
cv.addEventListener('wheel', e => { e.preventDefault(); const p = lxy(e), w = S2W(p.x, p.y), f = Math.exp(-e.deltaY * 0.0015); view.sc = Math.max(minSc(), Math.min(MAXSC, view.sc * f)); view.ox = p.x - w.x * view.sc; view.oy = p.y - w.y * view.sc; }, { passive: false });
function tap(p) {
  if (replay) return;   // リプレイ中は地図を動かすだけ（終了は上のバーをタップ）
  const w = S2W(p.x, p.y), rid = regionAt(w.x, w.y);
  if (rid === null) { sel = null; followSel = false; renderSel(); return; }
  const o = st.regions[rid].owner;
  // タップは選ぶだけ。敵の地域なら、その勢力に「攻撃」か「外交」を選ぶカードが出る
  sel = rid; renderSel(true);
  if (J.space) followSel = true;   // 太陽系：星は公転で動くので、カメラが追いかける
}
window.addEventListener('keydown', e => {
  if ($('#overlay').style.display === 'flex') return;
  if (e.key === ' ') { paused = !paused; renderTop(); e.preventDefault(); }
  if (e.key >= '1' && e.key <= '9') { ratio = +e.key / 10; if ($('#rIn')) $('#rIn').value = ratio * 100; renderRatioVal(); }
  if (e.key === '0') { ratio = 1; if ($('#rIn')) $('#rIn').value = 100; renderRatioVal(); }
  if (e.key === 'Escape') { sel = null; renderSel(); }
});
window.addEventListener('resize', () => { resize(); });
$('#bMenu').onclick = () => { const m = $('#menu'); m.style.display = m.style.display === 'flex' ? 'none' : 'flex'; };
$('#bRep').onclick = () => { if (canReplay()) startReplay(); };
$('#bAuto').onclick = () => showAuto();
document.querySelectorAll('#menu [data-m]').forEach(b => b.onclick = () => {
  $('#menu').style.display = 'none';
  if (b.dataset.m === 'hist') showHistory(); if (b.dataset.m === 'code') showCode();
  if (b.dataset.m === 'replay') { if (canReplay()) startReplay(); else toast('リプレイできるゲームがありません'); }   // v2.25：「盤面を見る」のあとでも見られる
  if (b.dataset.m === 'result') { if (st && st.over) showOver(true); else toast('まだ終わっていません'); }
  if (b.dataset.m === 'resign') { if (!st || st.over || st.spectator) { toast('投了できるゲームがありません'); return; } const f = me(); overlay(`<h2>投了</h2><p>ここで投了して、戦歴ポイントを確定します。</p><p class="small">最大版図 ${Math.max(f.peak, Fr.regionsOf(st, f.id).length)}地域・倒した勢力 ${(st.elim || []).filter(e => e.by === st.player).length} → <b>${Fr.score(st)}pt</b>（勝利の150ptは入りません）</p>`, [{ label: '投了する', primary: true, fn: () => { Fr.resign(st); save(); } }, { label: 'やめる' }], true); }
  if (b.dataset.m === 'new') showSetup(); if (b.dataset.m === 'all') fitAll(); if (b.dataset.m === 'help') overlay(HELP(), [{ label: '閉じる', primary: true }], true);
});

