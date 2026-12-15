// 列島フロント（コア）：不可侵条約
'use strict';
/* ---- 不可侵条約 ---- */
const pk = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
// 同盟（v2.29）：同じ陣営（faction.al）の国どうしは、期限のない不可侵条約（破棄できない）として扱う。攻撃・ミサイル・取る・CPUの狙いは、条約相手を避ける既存の判定がそのまま働く
const ALLY_PACT = { a: -1, b: -1, until: Infinity, end: null, ally: true };
function allied(st, a, b) { if (!st.blocs || a === b) return false; const A = st.factions[a], B = st.factions[b]; return !!A && !!B && A.al >= 0 && A.al === B.al; }
function pactOf(st, a, b) { if (st.blocs && allied(st, a, b)) return ALLY_PACT; return (st.pacts || []).find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a)) || null; }
function neighborsOf(st, f) {
  const M = map(st.J), s = new Set();
  for (const r of st.regions) if (r.owner === f) for (const a of M.adj[r.id]) { const o = st.regions[a].owner; if (o >= 0 && o !== f) s.add(o); }
  return s;
}
// 申し込めるか（理由つき）
function canPropose(st, f, to) {
  if (st.noPact) return { ok: false, why: '不可侵条約なしの設定' };
  const F = st.factions;
  if (to < 0 || to === f || !F[to] || !F[to].alive) return { ok: false, why: '相手がいない' };
  if (pactOf(st, f, to)) return { ok: false, why: allied(st, f, to) ? '同盟国' : '条約中' };
  if (F[f].anc || F[to].anc) return { ok: false, why: '古代帝国は条約を結ばない' };   // VSムー・アトランティスと、延長戦で加わった古代帝国
  if (mwRivals(st, f, to)) return { ok: false, why: '冷戦の相手陣営とは条約を結べない' };
  const cd = (st.refused || {})[pk(f, to)];
  if (cd && st.t < cd) return { ok: false, why: `断られたばかり（あと${Math.ceil(cd - st.t)}秒）` };
  if ((st.requests || []).some(q => (q.from === f && q.to === to) || (q.from === to && q.to === f))) return { ok: false, why: '返事待ち' };
  return { ok: true };
}
// CPUが受けるかどうか：その相手と戦っていて押している時や、裏切られた相手とは結ばない。
// 背中を預けて別の相手に集中したい時、相手の方が強い時は受けやすい
function aiAccepts(st, to, from) {
  const F = st.factions, me = F[to], him = F[from];
  if ((st.betrayed || {})[to + '>' + from]) return false;
  if (isLead(st, from)) return false;   // 一位（の陣営）とは結ばない
  if (hateOf(st, to, from) > 40) return false;
  const mx = Math.max(1, maxTroops(st, to)), hx = Math.max(1, maxTroops(st, from));
  const myAtk = st.attacks.find(a => a.att === to && a.def === from);
  if (myAtk && myAtk.troops > defPer(st, from) * 2) return false;      // 押している
  const nb = neighborsOf(st, to);
  const others = [...nb].filter(o => o !== from && !pactOf(st, to, o)).length;
  let v = 0.25 + (hx / mx > 1 ? 0.35 : hx / mx > 0.6 ? 0.15 : -0.2) + (others >= 1 ? 0.25 : -0.25) + (st.attacks.some(a => a.att === from && a.def === to) ? 0.2 : 0);
  if (me.persona === '攻め') v -= 0.1; if (me.persona === '守り') v += 0.1;
  if (him.troops > me.troops * 4) v += 0.2;
  if (standing(st).late) v -= 0.25;   // 終盤は結びにくい
  if (warOf(st, to)) v -= 0.5;      // 総力戦中の国は結ばない
  return rnd() < v;
}
function signPact(st, a, b) {
  st.pacts = st.pacts || [];
  st.pacts.push({ a, b, until: st.t + PACT.dur, end: null });
  // 互いの攻撃は引き上げる（兵は戻る）
  for (const x of st.attacks.slice()) if ((x.att === a && x.def === b) || (x.att === b && x.def === a)) { st.factions[x.att].troops += x.troops; st.attacks.splice(st.attacks.indexOf(x), 1); }
  addLog(st, `🤝 ${st.factions[a].short}と${st.factions[b].short}が不可侵条約を結んだ（${Math.round(PACT.dur / 60)}分）`, a);
  st.ver = (st.ver || 0) + 1;
}
function proposePact(st, f, to) {
  const c = canPropose(st, f, to); if (!c.ok) return { ok: false, why: c.why };
  if (st.factions[to].ai) {
    if (aiAccepts(st, to, f)) { signPact(st, f, to); return { ok: true, accepted: true }; }
    st.refused[pk(f, to)] = st.t + PACT.cooldown;
    if (!st.factions[f].ai || !st.factions[to].ai) addLog(st, `${st.factions[to].short}は不可侵条約を断った`, f);
    return { ok: true, accepted: false };
  }
  // 相手がプレイヤー：返事を待つ
  st.requests.push({ from: f, to, t: st.t, until: st.t + PACT.reqLife });
  addLog(st, `🤝 ${st.factions[f].short}が不可侵条約を申し込んできた`, f);
  return { ok: true, pending: true };
}
function answerRequest(st, from, yes) {
  const i = st.requests.findIndex(q => q.from === from && q.to === st.player); if (i < 0) return;
  st.requests.splice(i, 1);
  if (yes) signPact(st, from, st.player); else st.refused[pk(from, st.player)] = st.t + PACT.cooldown;
}
// 破棄の通告：PACT.notice 秒後に切れる。破棄された側のCPUは、以後その相手と結ばない
function breakPact(st, f, other) {
  const p = pactOf(st, f, other); if (!p || p.end || p.ally) return false;   // 同盟は破棄できない
  p.end = st.t + PACT.notice; p.by = f;
  st.betrayed[other + '>' + f] = true;
  addLog(st, `⚠ ${st.factions[f].short}が${st.factions[other].short}との不可侵条約の破棄を通告した（${PACT.notice}秒後に失効）`, f);
  news(st, `🚨 ${st.factions[f].short}が不可侵条約の破棄を通告！ ${PACT.notice}秒後に失効し、攻撃を受ける恐れがある`, [other], 'bad'); news(st, `⚠ ${st.factions[other].short}への不可侵条約の破棄を通告した（${PACT.notice}秒後に失効）`, [f], 'warn');
  return true;
}
function stepPacts(st) {
  const F = st.factions;
  for (const p of st.pacts.slice()) {
    const dead = !F[p.a].alive || !F[p.b].alive;
    const expire = st.t >= p.until, broken = p.end !== null && st.t >= p.end, pl = st.player;
    if (!dead && p.end === null && !p.warned && st.t >= p.until - 15 && st.t < p.until && (pl === p.a || pl === p.b)) { p.warned = 1; news(st, `⏳ ${F[pl === p.a ? p.b : p.a].short}との不可侵条約は約15秒で満了する`, [pl], 'warn'); }
    if (!dead && expire && p.end === null && F[p.a].ai && F[p.b].ai && aiAccepts(st, p.a, p.b) && aiAccepts(st, p.b, p.a) && (!standing(st).late || rnd() < 0.25)) { p.until = st.t + PACT.dur; p.warned = 0; continue; }   // CPUどうしは延長することも
    if (dead || expire || broken) {
      st.pacts.splice(st.pacts.indexOf(p), 1); st.ver = (st.ver || 0) + 1;
      if (!dead) addLog(st, broken ? `${F[p.a].short}と${F[p.b].short}の不可侵条約が破棄された` : `${F[p.a].short}と${F[p.b].short}の不可侵条約が期限切れになった`, p.a);
      if (!dead && (pl === p.a || pl === p.b)) { const ot = F[pl === p.a ? p.b : p.a].short; news(st, broken ? (p.by === pl ? `⚠ ${ot}との不可侵条約が失効した` : `🚨 ${ot}との不可侵条約が失効！ いつ攻撃されてもおかしくない`) : `⌛ ${ot}との不可侵条約が満了した（続けるなら外交から再度申し込み）`, [pl], broken && p.by !== pl ? 'bad' : 'warn'); }
    }
  }
  st.requests = st.requests.filter(q => st.t < q.until && F[q.from].alive);
}
function aiDiplomacy(st, f) {
  if (st.noPact || st.vs) return;   // VS腐海：条約は使わない
  const fa = st.factions[f], nb = [...neighborsOf(st, f)];
  const open = nb.filter(o => !pactOf(st, f, o));
  // 背中を固める：隣が2つ以上あるとき、いちばん強い隣（自分が攻めていない相手）に申し込む
  if (open.length >= 2 && rnd() < 0.08) {
    const cand = open.filter(o => !st.attacks.some(a => a.att === f && a.def === o)).sort((a, b) => maxTroops(st, b) - maxTroops(st, a))[0];
    if (cand !== undefined && canPropose(st, f, cand).ok && !(st.betrayed || {})[f + '>' + cand] && hateOf(st, f, cand) < 20 && !isLead(st, cand)) proposePact(st, f, cand);
  }
  // 一位との条約は破棄する
  const L = leaderOf(st);
  if (L >= 0 && L !== f) { const pl = pactOf(st, f, L); if (pl && !pl.end && !pl.ally && rnd() < 0.15) breakPact(st, f, L); }
  // 破棄：もう攻める相手がいないのに、条約の相手がずっと弱い
  const late = standing(st).late;
  if ((!open.length || late || warOf(st, f)) && (fa.persona !== '守り' || late)) {   // 終盤は、攻める相手が残っていても、弱い条約相手との条約を切る
    const lim = warOf(st, f) ? 0.9 : late ? 0.6 : 0.35;
    const weak = nb.map(o => pactOf(st, f, o)).filter(p => p && !p.end && !p.ally).map(p => (p.a === f ? p.b : p.a)).filter(o => maxTroops(st, o) < maxTroops(st, f) * lim).sort((a, b) => st.factions[a].troops - st.factions[b].troops)[0];
    if (weak !== undefined && rnd() < (late ? 0.15 : 0.3)) breakPact(st, f, weak);
  }
  // プレイヤーからの返事待ちに、CPUは関与しない（期限で消える）
}
