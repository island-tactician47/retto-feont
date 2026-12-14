// 列島フロント（画面）：ループ・セーブ・起動
'use strict';
/* ---- ループ ---- */
function renderAll(force) { renderTop(); renderBoard(); renderRatio(); renderAtks(); renderSel(force); }
let last = performance.now(), acc = 0, uiT = 0, saveT = 0, pressT = 0, idleVs = '', idleT = 0, idleSt = null;
// 画面の部品を押している間は、定期の作り直しを止める（指を離す前にボタンが差し替わってタップが消えるのを防ぐ）
document.addEventListener('pointerdown', e => { if (e.target !== cv) pressT = performance.now(); }, true);
const unpress = () => setTimeout(() => { pressT = 0; }, 80);
document.addEventListener('pointerup', unpress, true); document.addEventListener('pointercancel', unpress, true);
// 通知（被害・戦果・迎撃・条約・腐海の接近）：画面の左上に数秒出す
let newsFor = null, newsSeen = 0;
function pumpNews() {
  const box = $('#news'); if (!box) return;
  if (newsFor !== st) { newsFor = st; newsSeen = st.newsN || 0; box.innerHTML = ''; return; }
  if (replay || st.spectator) return;
  for (const n of st.news || []) {
    if (n.id <= newsSeen) continue; newsSeen = n.id;
    const el = document.createElement('div'); el.className = 'nw ' + n.kind; el.textContent = n.text; el.title = 'タップで消す'; box.appendChild(el);
    while (box.children.length > 5) box.removeChild(box.firstChild);
    const kill = () => { el.style.opacity = '0'; setTimeout(() => el.remove(), 600); };
    const tm = setTimeout(kill, n.kind === 'bad' ? 12000 : 8000);
    el.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); clearTimeout(tm); kill(); });   // タップで消せる（ミサイルが飛び交う終盤でも画面がいっぱいにならない）
  }
}
function loop(now) {
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (st && !paused && !st.over) {
    acc += dt * speed;
    let n = 0;
    while (acc >= 0.1 && n < 12) { Fr.step(st, 0.1); acc -= 0.1; n++; }
    if (n >= 12) acc = 0;
  }
  if (st && replay) stepReplay(dt);
  autoT = (autoT || 0) + dt; if (autoT > 1) { autoT = 0; autoTick(); }
  { const ba = $('#bAuto'); if (ba) ba.classList.toggle('on', !!autoSet.keep); }
  { const cr = canReplay(), br = $('#bRep'), mr = $('#mReplay'), mo = $('#mResult'); if (br) br.style.display = cr ? '' : 'none'; if (mr) mr.style.display = cr ? '' : 'none'; if (mo) mo.style.display = st && st.over ? '' : 'none'; }   // 終わったら、上のバーにリプレイのボタンを出す（v2.25）
  if (st) {
    // v2.46：一時停止中・終わった後（リプレイ以外）は、見る位置も選択も変わっていなければ0.1秒に1回だけ描く（止まっている間も毎秒60回描いていた）
    const vs = view.sc + ',' + view.ox + ',' + view.oy + ',' + sel + ',' + cv.width + ',' + cv.height + ',' + st.ver;
    if (!((paused || st.over) && !replay && st === idleSt && vs === idleVs && now - idleT < 100)) { draw(); idleVs = vs; idleT = now; idleSt = st; }
    pumpNews();
    uiT += dt; if (uiT > 0.25 && !(pressT && now - pressT < 2500)) { uiT = 0; renderTop(); renderBoard(); renderAtks(); renderRatioVal(); renderSel(); }
    saveT += dt; if (saveT > 15) { saveT = 0; save(); }
    if (st.over && !overShown) showOver();
  }
  requestAnimationFrame(loop);
}
function save() { if (replay) return; try { localStorage.setItem(SAVE_KEY, JSON.stringify(st, (k, v) => (k === 'J' || k === 'cnt' ? undefined : v))); } catch (e) {} }
function migrateFk(o) { for (const r of o.regions) { if (r.pure) { r.pure = false; if (r.fd == null) r.fd = 0; } if (r.owner === Fr.FUKAI && r.fd == null) r.fd = 1; } }   // 旧セーブ：浄化済みの土地は荒廃度0の空き地として読む
function migrateRegions(o) { if (J.world || J.kanto) while (o.regions.length < J.provs.length) { const i = o.regions.length; o.regions.push({ id: i, owner: -2, city: 0, factory: 0, port: 0, post: 0, silo: 0, sam: 0, build: null }); if (o.rep && o.rep.o0) o.rep.o0.push(-2); } }   // v2.31：ムー大陸の地域（末尾に19個）が増えたので、古いセーブには「使われない地域」として足す
function migrateBloc(o) { if (o.mw && !o.blocs) { o.blocs = [{ name: '西側諸国', short: '西側' }, { name: '東側諸国', short: '東側' }]; for (const f of o.factions) f.al = f.key === 's:mwar:西側' ? 0 : f.key === 's:mwar:東側' ? 1 : -1; } }   // v2.28 のミサイル合戦のセーブ（陣営を1国にまとめていた）：同盟の形に直す。陣営は1国のままなので、そのまま続けられる
function migratePow(o) { if (o.mu && !o.pows) { const mu = o.factions.find(f => f.key === 'mu'); o.pows = [{ k: 'mu', ids: mu ? [mu.id] : [], sunk: o.muSunk ?? null, cap: J.mu.cap }]; if (mu) mu.anc = 'mu'; if (o.muRose != null) o.ancRose = o.muRose; if (o.muWarned) o.ancWarned = true; if (o.muLast != null) o.ancLast = o.muLast; } }   // v2.32：v2.31 のムー大陸モードの途中セーブを新しい形（古代帝国の一覧）に直す
function load() { try { const o = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (o && o.regions && (o.regions.length === J.provs.length || (J.world && o.regions.length >= 1678 && o.regions.length < J.provs.length) || (J.kanto && (o.regions.length === J.kanto.base || (J.tw && o.regions.length === J.tw.base))))) { o.J = J; migrateRegions(o); migrateFk(o); migrateBloc(o); migratePow(o); if (J.space && o.sth) Fr.spaceSetStart(J, o.sth); return o; } } catch (e) {} return null; }
document.addEventListener('visibilitychange', () => { if (document.hidden && st) save(); });

resize();
const saved = load();
if (saved && !saved.over) { st = saved; fitHome(); renderAll(true); paused = true; overlay('<h2>' + TITLE + '</h2><p>前回の続きがあります。</p>', [{ label: '続きから', primary: true }, { label: '新しいゲーム', fn: showSetup }]); }
else { st = Fr.newGame(J, { ...setup, spectator: true }); fitAll(); renderAll(true); showSetup(); }
window.__front = { st: () => st, view, sel: () => sel, startReplay, replay: () => replay };
requestAnimationFrame(loop);
