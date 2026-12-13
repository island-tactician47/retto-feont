// 列島フロント（コア）：作戦目標（v2.42）
// 試合の途中に「この地域を○秒以内に取れ」という小さな目標が出る。取れば金の報酬（連続で達成するほど増える）。
// 目標は、自領と接していて、今の兵の半分で攻めれば取れそうな敵の地域から、人口の多い所・首都・一位の国を優先して選ぶ。
// プレイヤーだけの仕掛け（CPUには出ない）。観戦・VS腐海（国どうしが戦わない）では出ない
'use strict';
const MIS = {
  first: 40,          // 試合が始まってから最初の目標が出るまでの秒数
  gap: [35, 60],      // 達成・失敗のあと、次の目標が出るまでの秒数（この間でばらつく）
  retry: 15,          // 狙える地域がないとき、次に探すまでの秒数
  dur: 90,            // 制限時間（太陽系は SPACE_SLOW 倍）
  sec: 40,            // 報酬：今の毎秒の金の何秒ぶんか
  min: 1500,          //   〃 最低額
  streak: 0.25,       //   〃 連続達成1回ごとに+25%
  maxStreak: 4,       //   〃 連続の上乗せは4回ぶん（×2）まで
  capMul: 1.5,        //   〃 首都なら×1.5
  share: 0.4,         // 狙える地域：兵の半分で攻めたときの損が、今の兵の4割以下
};
const misOn = st => !st.spectator && st.player != null && st.player >= 0 && !st.vs && !st.over;
// 目標の候補（価値の高い順）
function misCands(st) {
  const me = st.factions[st.player], out = [];
  if (!me || !me.alive || me.troops < 50) return out;
  for (const r of st.regions) {
    const o = r.owner; if (o < 0 || o === st.player || !st.factions[o] || !st.factions[o].alive) continue;
    if (!canAttack(st, st.player, r.id)) continue;
    const from = originFor(st, st.player, r.id); if (from == null) continue;
    if (st.J.space && (spaceSunBlocked(st, from, r.id) || laneEta(st, from, r.id) * SPACE_SLOW > MIS.dur * 0.4)) continue;   // 太陽系：遠い星への航路（時間内に着かない）は目標にしない
    const sea = laneType(st, from, r.id) === 2, port = !!st.regions[from].port;
    const cost = atkCost(st, r.id, me.troops * 0.5, sea, port, from) * (me.atkMul || 1);
    if (cost > me.troops * MIS.share) continue;
    const cap = st.factions[o].capital === r.id;
    const v = (Math.sqrt(Math.max(0, effPop(st, r.id))) + 300) * (cap ? 2 : 1) * (isLead(st, o) ? 1.3 : 1);
    out.push({ rid: r.id, o, v, cap, cost });
  }
  return out.sort((a, b) => b.v - a.v);
}
function misReward(st, cap) {
  const s = Math.min(MIS.maxStreak, st.misS || 0);
  const g = Math.max(MIS.min, goldRate(st, st.player) * MIS.sec) * (1 + MIS.streak * s) * (cap ? MIS.capMul : 1);
  return Math.round(g / 100) * 100;
}
function misNew(st) {
  const cs = misCands(st);
  if (!cs.length) { st.misNext = st.t + MIS.retry; return; }
  const c = cs[Math.floor(rnd() * Math.min(4, cs.length))];
  const dur = Math.round(MIS.dur * (st.J.space ? SPACE_SLOW : 1));
  st.mis = { rid: c.rid, o: c.o, cap: c.cap, t0: st.t, until: st.t + dur, gold: misReward(st, c.cap) };
  news(st, `🎯 作戦目標：${dur}秒以内に${st.factions[c.o].short}の${st.J.provs[c.rid].name}${c.cap ? '（首都）' : ''}を取れ。報酬💰${kF(st.mis.gold)}${st.misS ? `（${st.misS}連続中）` : ''}。目安は兵の7割以上で攻める`, [st.player], 'warn');
}
const misGap = () => MIS.gap[0] + rnd() * (MIS.gap[1] - MIS.gap[0]);
// 1秒ごと（step の中）：目標の達成・失敗・取り下げと、次の目標
function stepMission(st) {
  if (!misOn(st)) return;
  if (!st.factions[st.player].alive) { st.mis = null; return; }
  const m = st.mis;
  if (!m) { if (st.misNext == null) st.misNext = Math.max(st.t, MIS.first); if (st.t >= st.misNext) misNew(st); return; }
  const r = st.regions[m.rid], nm = st.J.provs[m.rid].name;
  if (r.owner === st.player) {
    st.factions[st.player].gold += m.gold; st.misOk = (st.misOk || 0) + 1; st.misS = (st.misS || 0) + 1;
    news(st, `🎯 作戦目標を達成：${nm}を取った！ 報酬💰${kF(m.gold)}${st.misS >= 2 ? `（${st.misS}連続）` : ''}`, [st.player], 'good');
    st.mis = null; st.misNext = st.t + misGap(); return;
  }
  const o = r.owner;
  if (o === FUKAI || o === -2 || (o >= 0 && (pactOf(st, st.player, o) || allied(st, st.player, o)))) {   // 腐海に飲まれた・条約や同盟の相手のものになった：取り下げ（失敗に数えない）
    news(st, `🎯 作戦目標（${nm}）は状況が変わったので取り下げた`, [st.player], 'warn');
    st.mis = null; st.misNext = st.t + MIS.retry; return;
  }
  if (st.t >= m.until) {
    st.misNg = (st.misNg || 0) + 1; st.misS = 0;
    news(st, `⌛ 作戦目標（${nm}）は時間切れ。連続達成は0に戻った`, [st.player], 'warn');
    st.mis = null; st.misNext = st.t + misGap();
  }
}
