// 列島フロント（コア）：大海嘯
'use strict';
/* ---- 大海嘯（v2.13） ----
   怒り（国ごと、0〜1）：腐海を取り返すたびにたまり（wGain×(0.5＋払った兵の重さ)）、敵の腐海ミサイルを撃ち込まれると+20%（この効果では70%まで）。時間で下がる（wDecay）。
   表示は段階：静か（30%未満）・ざわめき（60%未満）・不穏。いちばん恨まれている国には、そのことも知らせる。
   発動：腐海に接する国のうち怒りがいちばん高い国について、1分あたり kHaz×怒り² の確率（100%なら確定）。世界全体で、前の発動から kCool 秒は起きない。同時に1つだけ。
   軍勢：その国に接する腐海のかたまり全体から、兵力の kPool×怒り 割（本体に充足率2割は残す）を切り出す。狙われた国の怒りは0に戻る。
   進み方：kStep 秒ごとに、発動時の首都の地点（そのあと首都が移っても、持ち主が変わっても）への最短の道を、腐海の先端から1地域ずつ飲み込む。大海嘯の間は海（航路）も渡る。
     守り×1の兵を使い、足りなければ力尽きる。通り道は腐海に沈み、荒廃度が70%になる。
   先端の腐海（次に飲む地域の隣・軍勢が出た地域）をミサイルで焼くと、その地域を取り返すのに要る兵の分だけ軍勢の兵が減る。
   目的地に着いたら、残った兵はそこの腐海のかたまりの充足率に加わり、ふつうの腐海として振る舞う。 */
const wrathStage = w => w >= 0.6 ? '不穏' : w >= 0.3 ? 'ざわめき' : '静か';
function wrathTop(st) {   // 腐海に接する国のうち、怒りがいちばん高い国
  const M = map(st.J), R = st.regions; let best = -1, bw = 0;
  for (const fa of st.factions) {
    if (!fa.alive || !((fa.wrath || 0) > bw)) continue;
    if (!R.some(r => r.owner === fa.id && M.adj[r.id].some(b => R[b].owner === FUKAI && R[b].fd > 0))) continue;
    best = fa.id; bw = fa.wrath;
  }
  return best;
}
function wrathNote(st, f) {   // 段階が上がったときと、いちばん恨まれる国になったときに知らせる
  const fa = st.factions[f], sg = wrathStage(fa.wrath || 0);
  if (sg !== fa.wrathSg) { const up = !fa.wrathSg || (sg === '不穏' || (sg === 'ざわめき' && fa.wrathSg === '静か')); fa.wrathSg = sg; if (up && sg !== '静か') { news(st, `🌊 腐海の怒りが「${sg}」になった。大海嘯が起きると、いちばん恨まれている国の首都へ押し寄せる`, [f], sg === '不穏' ? 'bad' : 'warn'); addLog(st, `🌊 腐海の${fa.short}への怒りが「${sg}」に`, f); } }
}
function kaiBurn(st, rid, by) {   // 大海嘯の先端の腐海が焼かれたら、軍勢の兵を削る
  for (const k of st.kai || []) {
    if (k.from !== rid && !(k.to != null && map(st.J).adj[k.to].includes(rid))) continue;
    const cut = claimCost(st, rid); k.pool = Math.max(0, k.pool - cut);
    addLog(st, `🔥 ${st.factions[by] ? st.factions[by].short : ''}が大海嘯の先端（${st.J.provs[rid].name}）を焼き、軍勢の兵を${kF(cut)}削った（残り${kF(k.pool)}）`, k.f);
  }
}
function kaiNext(st, k) {   // 目的地から外へ、腐海に接する所まで最短の道をたどる（海も渡る）。返すのは次に飲む地域と、その隣の腐海
  const R = st.regions, M = map(st.J), isFk = q => q.owner === FUKAI && q.fd > 0;
  if (R[k.cap].owner === FUKAI) return null;
  const seen = new Set([k.cap]), qu = [k.cap];
  for (let i = 0; i < qu.length; i++) {
    const x = qu[i], fk = M.adj[x].find(b => isFk(R[b]));
    if (fk != null) return { to: x, from: fk };
    for (const b of M.adj[x]) if (!seen.has(b) && R[b].owner !== FUKAI && R[b].owner !== -2) { seen.add(b); qu.push(b); }
  }
  return null;
}
function stepKaisho(st, T, clusters) {
  const R = st.regions, M = map(st.J), D = fkd(st), F = st.factions; let redraw = false;
  st.kai = st.kai || [];
  for (const fa of F) if (fa.alive && fa.wrath > 0) { fa.wrath = Math.max(0, fa.wrath - T * D.wDecay); wrathNote(st, fa.id); }
  // いちばん恨まれている国が変わったら知らせる
  const top = wrathTop(st);
  if (top !== st.wrathTop) { st.wrathTop = top; if (top >= 0 && (F[top].wrath || 0) >= 0.3) news(st, `🌊 腐海の怒りが最も向いているのは自国だ（${wrathStage(F[top].wrath)}）`, [top], 'warn'); }
  // 発動
  if (top >= 0 && !st.kai.length && st.t >= (st.kaiCd || 0)) {
    const w = Math.min(1, F[top].wrath || 0), p = w >= 1 ? 1 : 1 - Math.pow(1 - Math.min(1, D.kHaz * w * w), T / 60);
    if (rnd() < p) {
      const fa = F[top], cap = fa.capital;
      let pool = 0; const ids = [];
      for (const cl of clusters) {
        if (!(cl.S > 0) || !cl.comp.some(id => M.adj[id].some(b => R[b].owner === fa.id))) continue;
        const base = fkTroops(cl.S, st, 1), d = Math.min(D.kPool * w, Math.max(0, cl.F - 0.2));
        if (d <= 0) continue;
        pool += base * d;
        for (const id of cl.comp) { R[id].fp = Math.max(0, (R[id].fp ?? 1) - d); R[id].fkF = Math.max(0, cl.F - d); ids.push(id); }
        if (cl.g != null && st.fkGs && st.fkGs[cl.g]) st.fkGs[cl.g].F = Math.max(0, cl.F - d);
      }
      fa.wrath = 0; wrathNote(st, fa.id); st.kaiCd = st.t + FK.kCool;
      if (pool > 0 && cap != null && R[cap]) {
        const k = { f: fa.id, cap, pool, pool0: pool, next: st.t + D.kStep, n: 0 };
        const nx = kaiNext(st, k); if (nx) { k.to = nx.to; k.from = nx.from; }
        st.kai.push(k);
        addLog(st, `🌊 大海嘯！ 腐海が${fa.short}の首都・${st.J.provs[cap].name}へ押し寄せる（兵${kF(pool)}）`, fa.id);
        news(st, `🌊 大海嘯！ 腐海の軍勢（兵${kF(pool)}）が首都・${st.J.provs[cap].name}へ向かってくる。先端の腐海をミサイルで焼けば軍勢を削れる`, [fa.id], 'bad');
        news(st, `🌊 大海嘯：腐海の軍勢が${fa.short}の首都・${st.J.provs[cap].name}へ向かっている`, F.filter(x => x.alive && x.id !== fa.id).map(x => x.id), 'warn');
      }
    }
  }
  // 進む
  for (const k of st.kai) {
    if (st.t < k.next) continue;
    const nx = kaiNext(st, k);
    if (!nx) { k.done = true; addLog(st, R[k.cap].owner === FUKAI ? `🌊 大海嘯は${st.J.provs[k.cap].name}に達した` : `🌊 ${st.J.provs[k.cap].name}への道が途切れ、大海嘯は力尽きた`, k.f); if (R[k.cap].owner === FUKAI) kaiArrive(st, k); continue; }
    const step = nx.to, o = R[step].owner;
    const need = o >= 0 ? defPer(st, o) * modOf(st, step, false, true, nx.from) : C.minGarrison;
    if (k.pool < need) { k.done = true; addLog(st, `🌊 大海嘯は${st.J.provs[step].name}で力尽きた（残りの兵${kF(k.pool)}）`, o >= 0 ? o : k.f); continue; }
    k.pool -= need; k.n++;
    if (o >= 0) F[o].troops = Math.max(0, F[o].troops - defLossOf(st, step));
    if (swallow(st, step, true)) { redraw = true; R[step].fd = FK.kFd; R[step].fb = fkBand(FK.kFd); }   // 通り道は荒廃度70%
    if (step === k.cap) { k.done = true; addLog(st, `🌊 大海嘯が目的地・${st.J.provs[step].name}を飲み込んだ（残りの兵${kF(k.pool)}は腐海に加わる）`, o >= 0 ? o : k.f); if (o >= 0) news(st, `🌊 ${st.J.provs[step].name}が大海嘯に飲まれた`, [o], 'bad'); kaiArrive(st, k); continue; }
    if (o >= 0) addLog(st, `🌊 大海嘯が${st.J.provs[step].name}を飲み込んだ（目的地・${st.J.provs[k.cap].name}へ、残りの兵${kF(k.pool)}）`, o);
    const nn = kaiNext(st, k); if (nn) { k.to = nn.to; k.from = nn.from; }
    k.next = st.t + D.kStep * (nn ? laneTime(st, nn.from, nn.to) : 1);   // 航路をまたぐ一歩は、距離が長いほど時間がかかる（v2.28）
  }
  st.kai = st.kai.filter(k => !k.done);
  for (const k of st.kai) if (k.to != null && R[k.to]) { const o2 = R[k.to].owner; k.od = k.pool / Math.max(1, o2 >= 0 ? defPer(st, o2) * modOf(st, k.to, false, true, k.from) : C.minGarrison); }   // 次の1歩の見込み（画面の表示用、v2.19）
  return redraw;
}
function kaiArrive(st, k) {   // 目的地に着いた軍勢：残った兵を、そこの腐海のかたまりの充足率に足す（ふつうの腐海として振る舞う）
  const R = st.regions; if (!(k.pool > 0)) return;
  const g = R[k.cap].fkG, e = g != null && st.fkGs ? st.fkGs[g] : null;   // v2.19：所属全体（飛び地を含む）
  const comp = e ? R.filter(r => r.owner === FUKAI && r.fd > 0 && r.fkG === g).map(r => r.id) : [k.cap];
  const S = e ? (e.S || 0) : (R[k.cap].fd || 0) * fkd(st).pw;
  const add = k.pool / Math.max(1, fkTroops(S, st, 1));
  for (const id of comp) R[id].fp = Math.min(1, (R[id].fp ?? 0) + add);
}
