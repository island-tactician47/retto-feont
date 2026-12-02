// 列島フロント（コア）：腐海（所属と名前・侵食・進軍・食い止め）
'use strict';
/* ---- 腐海（世界地図）：荒れ果てた土地から生まれ、まわりを飲み込む勢力外の存在（詳しくは「腐海システム仕様書.md」） ---- */
// 持ち主の番号は FUKAI（-4）。勢力ではなく、順位にも勝利条件の分母にも入らない。
// 荒廃度：ふつうは 1−scar（人口・経済の残り）。一度飲まれた地域は fd（荒廃度）を別に持ち、scar＝0（人口・経済は0で、取り返しても戻らない）になる。
//   飲まれても荒廃度は上がらない（飲まれたときの値のまま。荒廃度0の土地を進軍で飲んだときだけ20%から）。
//   浄化はない（v2.10）：fd は飲まれた時点の値のまま変わらない（ミサイルで焼かれたときだけ上がる）。取り返した土地や焼け野原がミサイルで荒れると、また腐海になりうる。
// 不毛な土地：一度腐海に飲まれた土地（fd を持つ）は、取り返しても人口・経済0で、勝利条件の地域数（分母・分子とも）に数えない（v2.10）。
// 戦力：陸続き（海峡を含む）でつながった、荒廃度が残っている腐海のかたまりごとに、fd の合計×難易度の倍率（pw）。くっつけば合算、切り離されればそれぞれの合計（包囲で消えることはない）。
//   兵力＝15000×cm×(1＋戦力)^1.5×充足率（fkTroops）。充足率は進軍で減り、10分で0→100%の速さで戻る。生まれたての腐海は100%から、飲み込んだ土地はかたまりの充足率を引き継ぐ。
// 侵食：腐海の隣で、荒廃度が0より大きい地域に侵食がたまり、1で飲み込む。速さ＝(1/40)×難易度倍率×√(戦力、上限20)×その地域の荒廃度÷守り（持ち主がいれば2、要塞1段ごとに+1）。
//   荒廃度81%以上の土地は、最低でも 難易度倍率÷10 毎秒（÷守り）の速さ（持ち主のいない土地で約10秒）。荒廃度0の土地と、取り返して90秒以内の土地は侵食されない。
// 発生：荒廃度90%以上で建物がなく、陸続きの隣（腐海でない）に荒廃度50%以上の土地がある地域（取り返して90秒以内を除く）。持ち主は問わない。
//   荒廃（50%以上）のひとかたまりごとにカウントダウンし（やさしい10分・ふつう6分・むずかしい4分・超難3分）、0で、かたまりのなかで最も荒れた地域が腐海になる。
//   カウントダウン中に建物を建てて条件を外せば、そのぶんの発生は止まる。腐海ミサイルは荒廃度が0%でない地域に直接生む。
// 取り返す：隣の自領から兵を出す。費用＝腐海の兵力÷地域数^0.6。時間は焼け野原の2倍。取り返しても腐海の兵力は減らない。
// 焼く：腐海にミサイルを撃つと、そこは焼け野原に戻る（戦略核は陸続きの隣の腐海も）が、荒廃度は上がる（巡航20%・弾道50%・戦略核80%と隣50%ぶん）。
//   侵食を0.6まで進めた状態で戻すので、隣に腐海が残っていればすぐ飲まれ直す。まわりに腐海がなければ、そのまま消える（小さいうちは焼けば片づく）。
// 進軍：戦力が難易度ごとの水準以上で充足率が minF 以上のかたまりは、同時に slots 方向まで、30秒の予告のあと隣の土地（荒廃度0・持ち主ありも）を攻める。
//   出す兵＝max(兵力×mf, 守り×1.5)、ただし兵力×capF まで。勝てない所には構えない。守りが上回れば退けられる（必ず成功する進軍はない）。
//   腐海に囲まれた土地は、水準未満の小さな腐海でも、勝てるならすべて沈めにいく。兵力が巨大な水準以上なら割合は2倍で、ほかの腐海と合体する道すじの1歩目も狙う。
//   CPUは、腐海の隣の敵地を巡航・弾道・戦略核で焼いて腐海に飲ませる（自領が隣にある所は狙わない）。
const FUKAI = -4, FK = { scar: 0.2, tick: 2, spawn: 0.25, minFd: 0.4, purify: 1 / 1800, er: 1 / 40, pow: 0.5, cap: 20, claim: 15000, immune: 90, hot: 0.9, near: 0.5, hold: 600, fastDev: 0.81, fastT: 10, regen: 1 / 600, warn: 30, marchFd: 0.2, bigMul: 2, loot: 1.2, misWrath: 0.2, misWrathCap: 0.7, kCool: 180, kFd: 0.7, atkSpd: 4.8 };   // loot：腐海の奪還の報酬（払った兵1につき金1.2、上限は戦略核1発ぶん）   // scar・spawn・minFd・purify は旧仕様の名残（もう使わない）
// 難易度ごと：発生までのカウントダウン（秒）、侵食の速さの倍率など（purify は v2.10 で浄化をやめたので使っていない）
const FKD = {   // pw：戦力の倍率、cm：兵力の倍率、mf：1回の進軍に出す最低の割合、mS：進軍を始める戦力、bigT：巨大な腐海の兵力、slots：同時に構える進軍の数（地域20ごとに+1、最大2倍）、minF：新しく構えるのに要る充足率、capF：1回に出せる兵の上限（兵力に対する割合）、regen：充足率の回復（毎秒）
  easy:     { delay: 600, purify: 5400, er: 0.6, pw: 1,   cm: 2, mf: 0.05, mS: 24, bigT: 1.5e8, slots: 1, minF: 0.9,  capF: 0.2,  regen: 1 / 900, wGain: 0.06, wDecay: 1 / 600,  kPool: 0.5,  kStep: 12, kHaz: 0.12 },
  normal:   { delay: 360, purify: 7200, er: 0.8, pw: 1.2, cm: 3, mf: 0.07, mS: 16, bigT: 1e8,   slots: 2, minF: 0.75, capF: 0.25, regen: 1 / 600, wGain: 0.08, wDecay: 1 / 900,  kPool: 0.6,  kStep: 8, kHaz: 0.2 },
  hard:     { delay: 240, purify: 7200, er: 1,   pw: 1.4, cm: 3, mf: 0.1,  mS: 12, bigT: 8e7,   slots: 3, minF: 0.6,  capF: 0.3,  regen: 1 / 450, wGain: 0.1,  wDecay: 1 / 1200, kPool: 0.7,  kStep: 6, kHaz: 0.25 },
  veryhard: { delay: 180, purify: 9000, er: 1.2, pw: 1.6, cm: 3, mf: 0.1,  mS: 9,  bigT: 6e7,   slots: 4, minF: 0.5,  capF: 0.35, regen: 1 / 300, wGain: 0.12, wDecay: 1 / 1500, kPool: 0.75, kStep: 5, kHaz: 0.3 } };   // wGain・wDecay：腐海の怒り（1回の奪還でたまる量・毎秒下がる量）、kPool：大海嘯に切り出す兵の割合、kStep：大海嘯が1地域進む秒数
const fkd = st => FKD[st.diff] || FKD.normal;
const fkBand = d => d > 1e-9 ? Math.ceil(d / 0.2 - 1e-9) : 0;   // 荒廃度を20%刻みの段階（1〜5）に。0なら0
const fkTroops = (S, st, F) => Math.round(FK.claim * fkd(st).cm * Math.pow(1 + S, 1.5) * (F == null ? 1 : F));   // F：兵力の充足率（進軍で減って、時間で戻る）   // 戦力を、取り返すのに要る兵（表示用の兵力）に換算
// 腐海の所属（v2.19）：つながったかたまりとは別に、腐海ごとに所属（r.fkG）と名前を持つ。
//   分断されても所属は変わらない（飛び地も同じ腐海）。陸続きで別の腐海と接したときだけ合流し、大きい方（地域数）の名前が残る。
//   兵力（取り返すコスト・大海嘯の切り出し・表示）は所属全体（st.fkGs[g] の S・N・F）、侵食と進軍の強さはつながったかたまり（fkS）のまま。
//   名前：発生地の地名＋規模。地域数5未満「〇〇腐海」、5以上「〇〇大腐海」、兵力が巨大（FKD.bigT 以上）なら「〇〇終末腐海」。同じ地名の2つ目は「新」、3つ目から「第三」…
const FK_MID = 5;
function fkPlace(s) {
  s = String(s || '').replace(/[\s　]*[0-9０-９]+$/, '');
  const a = s.split('・')[0]; if (a.length >= 2) s = a;
  const t = s.replace(/(自治区|自治州|自治県|自治旗|特別市|特別区|市|町|村|区|郡|県|府|州|省)$/, ''); return t.length >= 1 ? t : s;
}
function fkNewG(st, rid) {
  st.fkGs = st.fkGs || {}; st.fkNameN = st.fkNameN || {}; st.fkNextG = st.fkNextG || 1;
  const g = st.fkNextG++, pl = fkPlace(st.J.provs[rid].name), n = (st.fkNameN[pl] || 0) + 1, KN = ['', '', '', '三', '四', '五', '六', '七', '八', '九', '十'];
  st.fkNameN[pl] = n;
  st.fkGs[g] = { pl: (n === 1 ? '' : n === 2 ? '新' : '第' + (KN[n] || n)) + pl, t0: st.t, S: (st.regions[rid].fd || 0) * fkd(st).pw, N: 1, F: st.regions[rid].fp ?? 1 };
  return g;
}
function fkName(st, g) {
  const e = st.fkGs && st.fkGs[g]; if (!e) return '腐海';
  return e.pl + (fkTroops(e.S || 0, st, 1) >= fkd(st).bigT ? '終末腐海' : (e.N || 0) >= FK_MID ? '大腐海' : '腐海');
}
const fkNameOf = (st, rid) => fkName(st, st.regions[rid].fkG);
function fkGrp(st, r) {   // その地域の腐海の兵力の元（所属全体）。所属がない・荒廃度0の地域は、その地域のかたまりの値
  const e = r.fd > 0 && r.fkG != null && st.fkGs ? st.fkGs[r.fkG] : null;
  return e && e.S != null ? e : { S: r.fkS || 0, N: r.fkN || 1, F: r.fkF };
}
const bare = r => !r.city && !r.factory && !r.port && !r.post && !r.silo && !r.sam && !r.build;
const landAdj = (st, M, a) => M.adj[a].filter(b => laneType(st, a, b) !== 2);
const devOf = r => r.fd != null ? r.fd : 1 - (r.scar ?? 1);
const burn = (r, mul) => { if (r.fd != null) r.fd = 1 - (1 - r.fd) * mul; };
function swallow(st, id, force) {
  const r = st.regions[id]; if (r.owner === -2 || r.owner === FUKAI || (devOf(r) <= 1e-9 && !force)) return false;   // 荒廃度0の土地は、ふつうの侵食では飲まれない（進軍だけが飲める）
  const old = r.owner, had = !bare(r), s0 = snapR(st, id);
  if (old >= 0) { const fo = st.factions[old]; (fo.fkLost = fo.fkLost || []).push(st.t); }   // 腐海に飲まれた時刻（CPU が「短時間に何地域も失われている」を見る）
  const nbF = map(st.J).adj[id].filter(b => laneType(st, id, b) !== 2 && st.regions[b].owner === FUKAI && st.regions[b].fd > 0).map(b => st.regions[b].fkF ?? st.regions[b].fp ?? 1);
  const nbG = map(st.J).adj[id].filter(b => laneType(st, id, b) !== 2 && st.regions[b].owner === FUKAI && st.regions[b].fd > 0 && st.regions[b].fkG != null && st.fkGs && st.fkGs[st.regions[b].fkG]).map(b => st.regions[b].fkG);
  r.fd = devOf(r) > 1e-9 ? devOf(r) : FK.marchFd; r.fp = nbF.length ? Math.max(...nbF) : 1;
  const born = !nbG.length; r.fkG = born ? fkNewG(st, id) : nbG.reduce((a, b) => ((st.fkGs[b].N || 0) > (st.fkGs[a].N || 0) ? b : a));   // 2つ以上の腐海に挟まれた土地は、次の処理で合流する   // 生まれたての腐海は充足率100%から。飲み込んだ土地は、隣のかたまりの充足率を引き継ぐ   // 荒廃度は上げない（飲まれたときの値のまま。0の土地を進軍で飲んだときだけ20%から）
  r.city = 0; r.factory = 0; r.port = 0; r.post = 0; r.silo = 0; r.sam = 0; r.build = null; r.claim = null; r.rot = 0; r.scar = 0; r.hold = 0; r.arm = null; r.fb = fkBand(r.fd);
  capture(st, id, FUKAI);
  if (!st.fukaiN) addLog(st, `🍄 ${st.J.provs[id].name}に${fkNameOf(st, id)}が生まれた。小さいうちなら兵を出して取り返せる（人口と経済は戻らない）`, -1);
  else if (born) addLog(st, `🍄 ${st.J.provs[id].name}に${fkNameOf(st, id)}が生まれた`, old >= 0 ? old : -1);
  else if (old >= 0 && old === st.player) addLog(st, `🍄 ${st.J.provs[id].name}が腐海に飲まれた${had ? '（建物は消えた）' : ''}`, old);
  st.fukaiN = (st.fukaiN || 0) + 1;
  // 通知：自領が飲まれた／自領の近くに腐海が出た・迫ってきた
  if (!st.spectator && st.player >= 0) {
    const P = st.J.provs, Mp = map(st.J), R = st.regions, a1 = Mp.adj[id];
    if (old === st.player) news(st, `🍄 ${P[id].name}が腐海に飲まれた！（人口−${pplF(s0.pop)}・建物 ${bltext(s0.b)}）`, [old], 'bad');
    else {
      const near1 = a1.some(b => R[b].owner === st.player), near2 = near1 || a1.some(b => Mp.adj[b].some(c => R[c].owner === st.player)), spawn = !a1.some(b => R[b].owner === FUKAI);
      if (near2 && spawn) news(st, `🍄 ${fkNameOf(st, id)}が${P[id].name}に発生！ 自領の${near1 ? 'すぐ隣' : '近く'}。育つ前に取り返すか、荒廃地に建物を`, [st.player], 'bad');
      else if (near2 && st.t >= (st.fkAlT || 0)) { st.fkAlT = st.t + 15; news(st, `🍄 腐海が${P[id].name}まで広がった（自領の${near1 ? 'すぐ隣' : '近く'}）`, [st.player], 'warn'); }
    }
  }
  return true;
}
function stepFukai(st, dt) {
  if (!st.fukai) return;
  st.fkT = (st.fkT || 0) + dt; if (st.fkT < FK.tick) return;
  const T = st.fkT; st.fkT = 0; st.fkTick = (st.fkTick || 0) + 1;
  const M = map(st.J), R = st.regions, D = fkd(st);
  let redraw = false;
  // 荒廃度は飲まれた時点の値のまま（v2.10で浄化をやめた）
  for (const r of R) if (r.owner === FUKAI) {
    if (r.fd == null) r.fd = 1;
    const bd = fkBand(r.fd); if (bd !== r.fb) { r.fb = bd; redraw = true; }
  }
  // かたまりごとの戦力（荒廃度が残っている腐海だけがつながる。0になって猶予中の地域は戦力0）
  const seen = new Set(); let maxS = 0; const clusters = [];
  for (const r of R) {
    if (r.owner !== FUKAI) continue;
    if (!(r.fd > 0)) { r.fp = Math.min(1, (r.fp == null ? 1 : r.fp) + T * D.regen); r.fkS = 0; r.fkN = 1; r.fkC = r.id; r.fkF = r.fp; continue; }
    if (seen.has(r.id)) continue;
    const comp = [r.id]; seen.add(r.id); let S = 0;
    for (let i = 0; i < comp.length; i++) { S += (R[comp[i]].fd || 0) * D.pw; for (const b of landAdj(st, M, comp[i])) if (R[b].owner === FUKAI && R[b].fd > 0 && !seen.has(b)) { seen.add(b); comp.push(b); } }
    let Fs = 0; for (const id of comp) { const q = R[id]; q.fp = Math.min(1, (q.fp == null ? 1 : q.fp) + T * D.regen); Fs += q.fp; }
    const F = Fs / comp.length;
    for (const id of comp) { R[id].fkS = S; R[id].fkN = comp.length; R[id].fkC = r.id; R[id].fkF = F; }   // fkC：かたまりの代表（地図の名札用）
    clusters.push({ comp, S, F, rep: r.id });
    if (S > maxS) maxS = S;
  }
  // 腐海の所属（v2.19）：所属のないかたまり（古いセーブなど）に所属をつけ、1つのかたまりに複数の所属があれば合流させ、所属ごとに兵力の元を集計する
  st.fkGs = st.fkGs || {};
  const gCnt = new Map(), gMap = new Map(), gOf = g => { while (gMap.has(g)) g = gMap.get(g); return g; };   // gMap：合流で吸収された所属 → 残る所属
  for (const r of R) if (r.owner === FUKAI && r.fd > 0 && r.fkG != null && st.fkGs[r.fkG]) gCnt.set(r.fkG, (gCnt.get(r.fkG) || 0) + 1);
  for (const cl of clusters) {
    const gs = [...new Set(cl.comp.map(id => R[id].fkG).filter(g => g != null && st.fkGs[g]).map(gOf))];
    if (!gs.length) { const g = fkNewG(st, cl.comp.reduce((b, id) => ((R[id].fd || 0) > (R[b].fd || 0) ? id : b), cl.comp[0])); gCnt.set(g, 0); gs.push(g); }
    gs.sort((a, b) => (gCnt.get(b) || 0) - (gCnt.get(a) || 0) || a - b);
    for (const g of gs.slice(1)) { addLog(st, `🍄 ${fkName(st, gs[0])}が${fkName(st, g)}を呑み込んだ`, -1); gMap.set(g, gs[0]); gCnt.set(gs[0], (gCnt.get(gs[0]) || 0) + (gCnt.get(g) || 0)); }
    for (const id of cl.comp) if (R[id].fkG == null || !st.fkGs[R[id].fkG]) R[id].fkG = gs[0];
  }
  const grp = new Map();
  for (const r of R) if (r.owner === FUKAI && r.fd > 0 && r.fkG != null) {
    const g = gOf(r.fkG); r.fkG = g;
    let e = grp.get(g); if (!e) grp.set(g, e = { g, comp: [], S: 0, Fs: 0 });
    e.comp.push(r.id); e.S += (r.fd || 0) * D.pw; e.Fs += (r.fp == null ? 1 : r.fp);
  }
  let maxG = 0;
  for (const [g, e] of grp) { e.F = e.Fs / e.comp.length; Object.assign(st.fkGs[g], { S: e.S, N: e.comp.length, F: e.F }); if (e.S > maxG) maxG = e.S; }
  for (const g of Object.keys(st.fkGs)) if (!grp.has(+g)) delete st.fkGs[g];   // 消えた腐海（名前の通し番号 st.fkNameN は残す）
  const groups = [...grp.values()];
  if (gMap.size) {   // 合流した腐海への攻撃：所属を付け替え、同じ国の攻撃は1つにまとめる（v2.19）
    for (const a of st.attacks) if (a.def === FUKAI && a.fkG != null) a.fkG = gOf(a.fkG);
    for (const a of st.attacks.slice()) {
      if (a.def !== FUKAI || !st.attacks.includes(a)) continue;
      for (const b of st.attacks.filter(x => x !== a && x.def === FUKAI && x.att === a.att && x.fkG === a.fkG)) {
        a.troops += b.troops; a.sent += b.sent; a.taken += b.taken; for (const x of b.fronts) if (!a.fronts.some(y => y.rid === x.rid)) a.fronts.push(x);
        st.attacks.splice(st.attacks.indexOf(b), 1);
      }
    }
  }
  st.fukaiMax = maxG; st.fukaiC = groups.length;   // fukaiC：腐海の数（所属の数。勢力表の表示用）、fukaiMax：いちばん大きい腐海の戦力
  // 進軍：兵力が満タンで、戦力が難易度ごとの水準に達した腐海は、まわりの土地へ進軍する（予告のあと、兵力のmf割で攻める）。荒廃度0の土地も飲める
  const live0 = q => q.owner !== FUKAI && q.owner !== -2;
  // 巨大な腐海（兵力が難易度ごとの水準以上）は、腐海に囲まれた土地と、ほかの腐海と合体できるルートを優先して進軍する
  const encl = b => { const nb = landAdj(st, M, b); return nb.length > 0 && nb.every(n => R[n].owner === FUKAI || R[n].owner === -2); };
  const routeTo = comp => {   // ほかの腐海まで、荒廃していない土地を最短でたどり、最初の1歩を返す（6歩まで）
    const inC = new Set(comp), first = new Map(), qu = []; let hit = -1;
    for (const id of comp) for (const b of landAdj(st, M, id)) if (live0(R[b]) && !first.has(b)) { first.set(b, b); qu.push([b, 1]); }
    for (let i = 0; i < qu.length; i++) {
      const [x, d] = qu[i];
      if (landAdj(st, M, x).some(n => R[n].owner === FUKAI && !inC.has(n))) { hit = x; break; }
      if (d >= 6) continue;
      for (const n of landAdj(st, M, x)) if (live0(R[n]) && !first.has(n)) { first.set(n, first.get(x)); qu.push([n, d + 1]); }
    }
    return hit < 0 ? -1 : first.get(hit);
  };
  // 進軍（v2.8）：必ず成功する進軍はない。守りに見合う兵（守り×1.5、最低でも兵力×mf）を出し、勝てない所には構えない。
  //   かたまりごとに同時に複数の方向へ構える（slots）。腐海に囲まれた土地は、戦力が水準未満の小さな腐海でも、勝てるならすべて沈めにいく（数の制限なし）。
  const old = (st.fkM || []).slice(), nm = [];
  const needOf = (to, from) => { const o = R[to].owner; return o >= 0 ? defPer(st, o) * modOf(st, to, false, true, from) : C.minGarrison; };
  for (const cl of clusters) {
    if (!(cl.S > 0)) continue;
    const key = cl.rep, inCl = new Set(cl.comp), base = fkTroops(cl.S, st, 1), big = base >= D.bigT, active = cl.S >= D.mS, fn = fkNameOf(st, cl.rep);
    let F = cl.F;
    const spend = x => { const d = x / base; F = Math.max(0, F - d); for (const id of cl.comp) { R[id].fp = Math.max(0, (R[id].fp == null ? 1 : R[id].fp) - d); R[id].fkF = F; } };
    const room = () => Math.min(D.capF * base, F * base * 0.9);   // いま1回に出せる兵
    // 進軍先の候補（隣の、腐海でない土地）
    const nbr = new Map();
    for (const id of cl.comp) for (const b of landAdj(st, M, id)) if (live0(R[b]) && !nbr.has(b)) nbr.set(b, id);
    // 予告中のもの：同じかたまり（予告の元か代表を含む）を引き継ぐ
    const mine = [];
    for (let i = old.length - 1; i >= 0; i--) { const x = old[i]; if (inCl.has(x.c) || inCl.has(x.from)) { old.splice(i, 1); if (nbr.has(x.to)) { x.from = nbr.get(x.to); x.c = key; mine.push(x); } } }
    const keep = [], got = [];
    for (const e of mine) {
      if (st.t - e.t0 < FK.warn) { keep.push(e); continue; }
      const q = R[e.to], o = q.owner, need = needOf(e.to, e.from), mfx = (big || e.kind) ? D.mf * FK.bigMul : D.mf;
      const force = Math.min(Math.max(mfx * base, need * 1.5), room());
      if (force < need && e.kind === 1) { keep.push(e); continue; }   // 囲まれた土地は、兵がたまるまで構えたまま待つ
      spend(force);
      const ok = force >= need;
      if (ok) { if (o >= 0) st.factions[o].troops = Math.max(0, st.factions[o].troops - defLossOf(st, e.to)); if (swallow(st, e.to, true)) { redraw = true; got.push(e.to); } addLog(st, `🍄 ${fn}の進軍：${st.J.provs[e.to].name}が飲まれた（腐海の兵${kF(force)}）`, o); }
      else { if (o >= 0) st.factions[o].troops = Math.max(0, st.factions[o].troops - force * 0.4 / Math.max(1, modOf(st, e.to, false, true, e.from))); addLog(st, `🛡 ${st.J.provs[e.to].name}が腐海の進軍（兵${kF(force)}）を退けた`, o); }
      st.fkMarches = (st.fkMarches || 0) + 1; if (ok) st.fkMarchOk = (st.fkMarchOk || 0) + 1;
    }
    for (const id of got) { R[id].fp = F; R[id].fkF = F; }   // 進軍で飲んだ土地は、出し終えたあとの充足率にそろえる
    // 新しく構える
    const taken = new Set(keep.map(e => e.to)), near = new Set();
    for (const e of keep) for (const b of landAdj(st, M, e.to)) near.add(b);
    const canWin = (to, mul) => needOf(to, nbr.get(to)) * 1.5 <= Math.min(D.capF * base, base * 0.9) && Math.max(mul * base, needOf(to, nbr.get(to)) * 1.5) <= D.capF * base + 1;
    const announce = (to, kind) => {
      const e = { c: key, to, from: nbr.get(to), t0: st.t, kind, big }; keep.push(e); taken.add(to); for (const b of landAdj(st, M, to)) near.add(b);
      const nmz = st.J.provs[to].name;
      addLog(st, kind === 1 ? `⚠ ${fn}に囲まれた${nmz}が沈められる（${FK.warn}秒後）` : kind === 2 ? `⚠ ${fn}が別の腐海との合体を目指し、${nmz}へ進軍の構え（${FK.warn}秒後）` : `⚠ ${fn}が${nmz}へ進軍の構え（${FK.warn}秒後）`, R[to].owner);
    };
    if (F >= 0.3) for (const [b] of nbr) if (!taken.has(b) && encl(b) && needOf(b, nbr.get(b)) * 1.5 <= Math.min(D.capF * base, base * 0.9)) announce(b, 1);   // 囲まれた土地はすべて
    if (active && F >= D.minF) {
      const slots = Math.min(D.slots * 2, D.slots + Math.floor(cl.comp.length / 20));
      let free = slots - keep.filter(e => e.kind !== 1).length;
      if (free > 0 && big) { const rt = routeTo(cl.comp); if (rt >= 0 && !taken.has(rt) && nbr.has(rt) && canWin(rt, D.mf * FK.bigMul)) { announce(rt, 2); free--; } }
      const mul = big ? D.mf * FK.bigMul : D.mf;
      let cand = [...nbr.keys()].filter(b => !taken.has(b) && canWin(b, mul));
      while (free > 0 && cand.length) {
        const spread = cand.filter(b => !near.has(b)), pool = spread.length ? spread : cand;   // ほかの進軍先と隣り合わない方向を優先（多方面に）
        const b = pool[Math.floor(rnd() * pool.length)]; announce(b, 0); free--; cand = cand.filter(x => x !== b);
      }
    }
    nm.push(...keep);
  }
  st.fkM = nm;
  // 発生：条件を満たす地域に印（arm）をつけ、荒廃のかたまりごとにカウントダウンする
  const live = q => q.owner !== FUKAI && q.owner !== -2;
  const hot = r => live(r) && devOf(r) >= FK.hot - 1e-9 && bare(r) && (r.rotCd || 0) <= st.t && landAdj(st, M, r.id).some(b => live(R[b]) && devOf(R[b]) >= FK.near - 1e-9);
  for (const r of R) { if (hot(r)) { if (r.arm == null) r.arm = st.t; } else if (r.arm != null) r.arm = null; }
  const born = [], warn = [], seenC = new Set();
  for (const r of R) {
    if (r.arm == null || seenC.has(r.id)) continue;
    const comp = [r.id]; seenC.add(r.id);
    for (let i = 0; i < comp.length; i++) for (const b of landAdj(st, M, comp[i])) if (!seenC.has(b) && live(R[b]) && devOf(R[b]) >= FK.near - 1e-9) { seenC.add(b); comp.push(b); }
    let t0 = Infinity, pick = -1, pd = -1;
    for (const id of comp) { const q = R[id]; if (q.arm == null) continue; if (q.arm < t0) t0 = q.arm; const dv = devOf(q); if (dv > pd) { pd = dv; pick = id; } }
    const p = (st.t - t0) / D.delay;
    if (p >= 1) { born.push(pick); for (const id of comp) R[id].arm = null; } else warn.push({ id: pick, p: Math.round(p * 100) / 100 });
  }
  st.fkWarn = warn;
  // 侵食：隣り合う腐海のかたまりのうち、いちばん強いものの戦力で。荒廃度0の土地は飲まれない
  // 侵食の食い止め（v2.19）：その国が、その腐海に「1地域ぶんのコスト」以上の兵で腐海戦をしている間は、その腐海からその国の地域への侵食は止まる（侵食は減っていく）。
  //   ほかの腐海からの侵食・ほかの国への侵食・進軍・大海嘯は止まらない。pFrom：押している腐海（画面の矢印用）、stop：止めている地域
  const hold = new Set(); for (const a of st.attacks) if (a.def === FUKAI && a.fkG != null && a.fronts.length && a.troops >= fkGCost(st, a.fkG)) hold.add(a.att + ':' + a.fkG);
  const press = new Map(), pFrom = new Map(), stop = new Map();
  for (const r of R) if (r.owner === FUKAI && r.fd > 0) for (const b of landAdj(st, M, r.id)) {
    const q = R[b]; if (!(live(q) && devOf(q) > 1e-9 && (q.rotCd || 0) <= st.t)) continue;
    if (q.owner >= 0 && hold.has(q.owner + ':' + r.fkG)) { if (!stop.has(b)) stop.set(b, r.id); continue; }
    if (!press.has(b) || (r.fkS || 0) > press.get(b)) { press.set(b, r.fkS || 0); pFrom.set(b, r.id); }
  }
  const rot = [];
  for (const r of R) {
    const S = press.get(r.id);
    if (!S) { if (r.rot) r.rot = Math.max(0, r.rot - 0.03 * T); continue; }
    const guard = (r.owner >= 0 ? 2 : 1) + (r.post || 0), spd = FK.er * D.er * Math.pow(Math.min(S, FK.cap), FK.pow) * devOf(r), fast = devOf(r) >= FK.fastDev - 1e-9 ? D.er / FK.fastT : 0;   // 荒廃度81%以上は最速で取り返しても間に合わない速さで飲まれる
    r.rot = (r.rot || 0) + T * Math.max(spd, fast) / guard;
    if (!st.spectator && st.player >= 0 && r.owner === st.player) { if (r.rot >= 0.7 && !r.rotWarn) { r.rotWarn = 1; news(st, `🍄 ${st.J.provs[r.id].name}が腐海に飲まれかけている（侵食${Math.min(99, Math.round(r.rot * 100))}%）`, [st.player], 'bad'); } else if (r.rot < 0.3) r.rotWarn = 0; }
    if (r.rot >= 1) born.push(r.id); else rot.push(r.id);
  }
  st.rotList = rot;
  st.rotFrom = Object.fromEntries(pFrom); st.rotStop = [...stop].filter(([b]) => !press.has(b));   // 画面の表示用（v2.19）
  for (const id of born) if (swallow(st, id)) redraw = true;
  if (stepKaisho(st, T, groups)) redraw = true;   // 大海嘯の兵は、狙う国に接する腐海（飛び地を含む所属全体）から切り出す（v2.19）
  if (redraw) st.ver = (st.ver || 0) + 1;
}
