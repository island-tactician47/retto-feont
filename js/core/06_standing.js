// 列島フロント（コア）：一位へのヘイト・終盤の情勢
'use strict';
/* ---- 一位へのヘイト ---- */
// 一位：国力（兵力の上限）が最も多く、2位の1.3倍以上か全体の15%以上を持つ勢力（開始3分後から）。CPUはこぞって一位を狙う
/* ---- 終盤の情勢（v2.9）：1秒に1回まとめて数える ----
   late：終盤（残り8勢力以下か、30分以降）。standout：首位が突出（地域数が2位の1.5倍以上か、勝利に要る地域数の6割以上）。
   war：総力戦に入った首位のCPU（地域数が勝利に要る数の WAR_AT 以上で、2位の1.3倍以上。少し下回っても続く） */
const WAR_AT = { easy: Infinity, normal: 0.55, hard: 0.5, veryhard: 0.45 };
function standing(st) {
  const k = Math.floor(st.t); if (st._sgT === k && st._sg) return st._sg;
  const cnt = new Array(st.factions.length).fill(0); for (const r of st.regions) if (r.owner >= 0 && !barren(r)) cnt[r.owner]++;   // 不毛な土地は数えない
  let alive, uc = null;
  if (st.blocs) {   // v2.29：同盟は陣営ごとに数える（alive は陣営ごとの代表＝その陣営でいちばん大きい国、uc はその陣営の地域数）
    const um = new Map();
    for (const f of st.factions) if (f.alive) { const u = f.al >= 0 ? 'b' + f.al : f.id, e = um.get(u) || { n: 0, rep: f.id, rn: -1 }; e.n += cnt[f.id]; if (cnt[f.id] > e.rn) { e.rn = cnt[f.id]; e.rep = f.id; } um.set(u, e); }
    const us = [...um.values()].sort((a, b) => b.n - a.n); alive = us.map(e => e.rep); uc = us.map(e => e.n);
  } else alive = st.factions.filter(f => f.alive).map(f => f.id).sort((a, b) => cnt[b] - cnt[a]);
  const top = alive[0] ?? -1, need = Math.max(1, top >= 0 ? winNeed(st, top) : liveN(st) * C.winShare);   // v2.21：首位の勝利に要る地域数（最初から大きい勢力は多め）
  const c1 = top >= 0 ? (uc ? uc[0] : cnt[top]) : 0, c2 = alive.length > 1 ? (uc ? uc[1] : cnt[alive[1]]) : 0;
  const late = alive.length <= 8 || st.t >= 1800;
  const standout = top >= 0 && alive.length >= 2 && (c1 >= c2 * 1.5 || c1 >= need * 0.6);
  const wa = WAR_AT[st.diff] ?? 0.55, prev = st.war ?? -1;
  let war = -1;
  if (top >= 0 && st.factions[top].ai && alive.length >= 2) {
    if (c1 >= need * wa && c1 >= c2 * 1.3) war = top;
    else if (prev === top && c1 >= need * (wa - 0.1) && c1 >= c2 * 1.15) war = top;   // いったん入ったら、少し下回っても続ける
  }
  if (st.mu && st.ancRose != null && !st.ancMulti) { const a = st.factions.find(f => f.anc && f.alive); if (a) war = a.id; }   // VSムー大陸：浮上後のムーは常に総力戦（攻撃の数・前線・行動が増える）
  if (war !== prev) {
    if (war >= 0) { const F = st.factions[war]; addLog(st, `⚔ ${F.short}が総力戦に入った（覇権を目指して全力で攻めてくる）`, war); news(st, `⚔ ${F.short}が総力戦に入った！ 兵の大半を攻撃に回し、ミサイルも集中してくる`, st.factions.filter(x => x.alive && x.id !== war).map(x => x.id), 'warn'); }
    else if (prev >= 0 && st.factions[prev] && st.factions[prev].alive) addLog(st, `${st.factions[prev].short}の総力戦が止まった`, prev);
    st.war = war;
  }
  st._sgT = k; st._sg = { cnt, alive, need, top, late, standout, war };
  return st._sg;
}
function leaderOf(st) {
  if (st.mu) return -1;   // VSムー大陸：一位の概念は使わない（浮上後は全員が人類連合になるので、人類が一位になってしまう）
  if (st._ldT === Math.floor(st.t)) return st._ld;
  let L = -1;
  const sg = standing(st);
  if (sg.late) { L = sg.standout ? sg.top : -1; st._ldT = Math.floor(st.t); st._ld = L; return L; }   // 終盤は、首位が突出しているときだけ「一位」として狙われる
  if (st.t >= 180) {
    let rows = st.factions.filter(f => f.alive).map(f => [f.id, maxTroops(st, f.id)]);
    if (st.blocs) {   // v2.29：同盟は陣営の合計の国力で比べる（代表は陣営でいちばん国力の大きい国）
      const um = new Map();
      for (const [id, v] of rows) { const a = st.factions[id].al, u = a >= 0 ? 'b' + a : id, e = um.get(u) || { n: 0, rep: id, rv: -1 }; e.n += v; if (v > e.rv) { e.rv = v; e.rep = id; } um.set(u, e); }
      rows = [...um.values()].map(e => [e.rep, e.n]);
    }
    rows.sort((a, b) => b[1] - a[1]);
    const tot = rows.reduce((a, r) => a + r[1], 0);
    if (rows.length >= 3 && (rows[0][1] >= rows[1][1] * 1.3 || rows[0][1] >= tot * 0.15)) L = rows[0][0];
  }
  st._ldT = Math.floor(st.t); st._ld = L; return L;
}
// 一位（の陣営）か：同盟の国は、陣営の代表と同じ陣営なら一位の仲間
const isLead = (st, o) => { const L = leaderOf(st); return L >= 0 && (o === L || allied(st, o, L)); };
const addHate = (st, f, to, v) => { st.hate = st.hate || {}; const k = f + '>' + to; st.hate[k] = Math.min(100, (st.hate[k] || 0) + v); };
const hateOf = (st, f, to) => ((st.hate || {})[f + '>' + to] || 0);
const warOf = (st, f) => st.war === f || (!!st.ancMulti && st.mu && !!st.factions[f].anc && st.factions[f].alive);   // 総力戦か（古代帝国が複数の国のとき、どの国も総力戦）
