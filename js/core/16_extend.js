// 列島フロント（コア）：延長戦
'use strict';
/* ---- 延長戦：勝った時点の盤面に、まだ入っていない樺太・千島／朝鮮半島／中国・台湾をまとめて加える ---- */
// 世界地図の延長戦（v2.31 ムー、v2.32 アトランティス）：ムー大陸・アトランティスを加える（解放は画面側。want＝{ mu, atl }：加えてよいもの。ムーとアトランティスはまだ入っていなければ同時に加わる）
function ancExtWant(st, want) { const o = st.opts || {}, J = st.J, w = want || {}; return { mu: !!(w.mu && J.mu && !o.muExt), atl: !!(w.atl && J.atl && !o.atExt) }; }
function canExtendAnc(st, want) { const o = st.opts || {}, w = ancExtWant(st, want); return !!st.J.world && (o.map || 'world') === 'world' && !o.mu && !o.atl && !o.vsFukai && !o.mwar && !o.scenario && !st.mu && !st.vs && !st.mw && (w.mu || w.atl); }
// v2.43：台湾がもう盤面にあるか（最初から入れた県市ごとの地域、または旧来の台湾・シナリオの台湾）
const twHave = st => !st.J.world && st.regions.some(r => r.owner !== -2 && (st.J.provs[r.id].twf || st.J.provs[r.id].pref === 100));
function canExtend(st, want) { const o = st.opts || {}; return canExtendAnc(st, want) || (!st.J.world && (o.map || 'all') === 'all' && !(o.korea && o.sakhalin && o.china && twHave(st))); }
function extendAnc(st, want) {
  const J = st.J, o = st.opts || {}, w = ancExtWant(st, want), added = [], names = [];
  const add = (key, name, short, prefs, cap, first, n, nm) => {
    const id = st.factions.length;
    // v2.35：延長戦の古代帝国は、VS人類モードと同じ強さ（国力補正 mul・守り def・初期資金・全地域に防衛拠点3段・最初からある都市・最初の兵力は上限の9割）。同盟（陣営）は組まず、どの国とも条約を結ばない（anc）。プレイヤーとの三つ巴
    const ak = key === 'wmu' ? 'mu' : 'atl', A = ANC[ak].A, df = st.diff;
    st.factions.push({ id, key, name, short, group: short, color: null, prefs, capital: cap, alive: true, troops: 0, gold: A.gold, ai: true, think: rnd() * 2, persona: '攻め', china: null, peak: 0, scMul: A.mul[df] ?? A.mul.normal, defMul: A.def[df] ?? A.def.normal, anc: ak });
    for (let i = first; i < first + n; i++) { const r = st.regions[i]; r.owner = id; r.post = C.postCap; r.city = J.provs[i].muCity || 0; if (st.rep) st.rep.ev.push(Math.round(st.t * 10) / 10, i, id); }
    added.push(id); names.push(nm);
  };
  if (w.mu) add('wmu', 'ムー帝国', 'ムー', [J.mu.pref], J.mu.cap, J.mu.first, J.mu.n, 'ムー大陸');
  if (w.atl) add('watl', 'アトランティス十王連合', 'アトランティス', J.atl.prefs.slice(), J.atl.cap, J.atl.first, J.atl.n, 'アトランティス');
  const M = map(J), cnt = PALETTE.map(() => 0);
  st.factions.forEach(f => { const i = PALETTE.indexOf(f.color); if (i >= 0) cnt[i]++; });
  for (const id of added) {
    const bad = new Set();
    for (const r of st.regions) if (r.owner === id) for (const a of M.adj[r.id]) { const ow = st.regions[a].owner; if (ow >= 0 && ow !== id && st.factions[ow].color) bad.add(st.factions[ow].color); }
    let best = -1; for (let i = 0; i < PALETTE.length; i++) if (!bad.has(PALETTE[i]) && (best < 0 || cnt[i] < cnt[best])) best = i;
    if (best < 0) best = id % PALETTE.length;
    cnt[best]++; st.factions[id].color = PALETTE[best];
  }
  for (const id of added) { const f = st.factions[id]; f.mx0 = maxTroops(st, id); f.troops = f.mx0 * 0.9; f.peak = f.start = regionsOf(st, id).length; }
  st.opts = { ...o, muExt: o.muExt || w.mu, atExt: o.atExt || w.atl };
  st.won = st.won || !!(st.over && st.over.win); st.extended = (st.extended || 0) + 1; st.over = null;
  st.activeN = st.regions.filter(r => r.owner !== -2).length; st.ver = (st.ver || 0) + 1;
  addLog(st, '延長戦：' + names.join('と') + 'が加わった（' + added.length + '勢力）');
  return { added: added.length, names };
}
function extendGame(st, want) {
  if (!canExtend(st, want)) return null;
  if (canExtendAnc(st, want)) return extendAnc(st, want);
  const J = st.J, o = st.opts || {}, P = id => J.prefs[id - 1];
  const have = new Set(st.factions.map(f => f.key)), added = [], names = [];
  const mk = d => {
    const id = st.factions.length;
    st.factions.push({ id, key: d.key, name: d.name, short: d.short, group: d.group, color: null, prefs: d.prefs.slice(), capital: d.cap, alive: true, troops: 0, gold: 300, ai: true, think: rnd() * 2, persona: ['攻め', '慎重', '守り'][id % 3], china: d.china || null, peak: 0 });
    added.push(id); return id;
  };
  const give = (prefs, fid) => { const ps = new Set(prefs); for (const r of st.regions) if (r.owner === -2 && ps.has(J.provs[r.id].pref)) { r.owner = fid; if (st.rep) st.rep.ev.push(Math.round(st.t * 10) / 10, r.id, fid); } };
  // ロシア：樺太・千島と極東（沿海・ハバロフスク・アムール・ユダヤ）は、まだ入っていない分をひとまとめにして加える。
  // 北方領土のロシアが生きていればそこへ、滅んでいれば新しい「極東ロシア」（首都ウラジオストク）に
  {
    const fe = FAREAST_ON && !o.china && J.prefs[FE_PREFS[0] - 1] ? FE_PREFS.filter(id => J.prefs[id - 1]) : [];
    const add = [...(!o.sakhalin && J.prefs[66] ? [67] : []), ...fe];
    if (!o.sakhalin && J.prefs[66]) names.push('樺太・千島');
    if (fe.length) names.push('極東ロシア');
    if (add.length) {
      const ru = st.factions.find(f => f.key === 'ru');
      const nm = fe.length ? '極東ロシア' : o.china && FAREAST_ON ? 'サハリン州' : 'ロシア（サハリン州）';
      if (ru && ru.alive) {   // 加わった土地の分の兵も付け、極東が入るなら首都をウラジオストクへ移す
        ru.prefs.push(...add); give(add, ru.id); ru.name = nm; ru.short = nm === 'サハリン州' ? 'サハリン' : 'ロシア';
        if (fe.length) ru.capital = P(FE_PREFS[0]).capital;
        ru.mx0 = maxTroops(st, ru.id); ru.troops = Math.max(ru.troops, ru.mx0 * 0.5); ru.peak = Math.max(ru.peak || 0, regionsOf(st, ru.id).length);
      }
      else give(add, mk({ key: 'ru2', name: nm, short: fe.length ? '極東ロシア' : 'サハリン', group: REGIONS[PREF_REGION[48]] || 'ロシア', prefs: add, cap: P(fe.length ? FE_PREFS[0] : 67).capital }));
    }
  }
  const tw0 = twHave(st);   // v2.43：台湾は中国と別。まだ盤面になければ、延長戦では1つの「台湾」（旧来の地域）で加える
  if (!o.korea) names.push('朝鮮半島');
  if (!o.china) names.push(tw0 ? '中国' : '中国・台湾'); else if (!tw0) names.push('台湾');
  const all = factionDefs(J, { ...o, map: 'all', korea: !o.korea, sakhalin: false, china: !o.china, blocs: true, prc: !!o.korea });   // 朝鮮半島が最初から入っていれば、中国は中華人民共和国＋台湾
  if (o.china && !tw0) { const b = BLOCS.china.find(x => x[0] === 'p100'); all.push({ key: b[0], name: b[1], short: b[2], prefs: b[3], cap: P(b[4]).capital, group: REGIONS[PREF_REGION[100]], china: 'cn' }); }
  for (const d of all) if (!have.has(d.key) && d.key !== 'ru' && !(d.key === 'p100' && tw0) && st.regions.some(r => r.owner === -2 && d.prefs.includes(J.provs[r.id].pref))) give(d.prefs, mk(d));
  // 色：隣の勢力となるべくかぶらず、使われていない色から
  const M = map(J), cnt = PALETTE.map(() => 0);
  st.factions.forEach(f => { const i = PALETTE.indexOf(f.color); if (i >= 0) cnt[i]++; });
  for (const id of added) {
    const bad = new Set();
    for (const r of st.regions) if (r.owner === id) for (const a of M.adj[r.id]) { const ow = st.regions[a].owner; if (ow >= 0 && ow !== id && st.factions[ow].color) bad.add(st.factions[ow].color); }
    let best = -1; for (let i = 0; i < PALETTE.length; i++) if (!bad.has(PALETTE[i]) && (best < 0 || cnt[i] < cnt[best])) best = i;
    if (best < 0) best = id % PALETTE.length;
    cnt[best]++; st.factions[id].color = PALETTE[best];
  }
  for (const id of added) { const f = st.factions[id]; f.mx0 = maxTroops(st, id); f.troops = f.mx0 * 0.5; f.peak = regionsOf(st, id).length; }
  st.opts = { ...o, korea: true, sakhalin: true, china: true, taiwan: o.taiwan || !tw0 };
  st.won = st.won || !!(st.over && st.over.win); st.extended = (st.extended || 0) + 1; st.over = null;
  st.activeN = st.regions.filter(r => r.owner !== -2).length;
  st.ver = (st.ver || 0) + 1;
  addLog(st, `延長戦：${names.join('・')}が加わった（${added.length}勢力）`);
  return { added: added.length, names };
}
// 勝利に要る地域数（v2.21）：全地域の8割（延長戦は9割）。ただし最初から多くの地域を持つ勢力（オセアニアのオーストラリアなど）は、
//   最初の地域数＋全地域の2割まで取らないと勝てない（全地域が上限＝実質ほかの勢力の全滅）。開始直後に勝ってしまうのを防ぐ
function winNeed(st, f) {
  const n = liveN(st), base = Math.ceil(n * (st.extended ? C.winShareExt : C.winShare)), fa = st.factions[f];
  const start = st.blocs && fa && fa.al >= 0 ? st.factions.reduce((a, x) => a + (x.al === fa.al ? x.start || 0 : 0), 0) : (fa && fa.start || 0);   // v2.29：同盟は陣営全体の最初の地域数
  return Math.min(n, Math.max(base, start + Math.ceil(n * C.winGain)));
}
// 同盟（v2.29）：陣営ぜんたいの勝利条件の地域数（同盟でない国は、その国だけ）。1コマに1回だけ数える
function winCountU(st, f) {
  const fa = st.factions[f]; if (!st.blocs || !fa || fa.al < 0) return winCount(st, f);
  const k = Math.round(st.t * 10); if (st._wcT !== k) { st._wcT = k; st._wc = new Array(st.blocs.length).fill(0); for (const r of st.regions) if (r.owner >= 0 && !barren(r)) { const a = st.factions[r.owner].al; if (a >= 0) st._wc[a]++; } }
  return st._wc[fa.al];
}
const unitName = (st, f) => { const fa = st.factions[f]; return st.blocs && fa && fa.al >= 0 ? st.blocs[fa.al].name : fa.name; };
const unitsAlive = st => st.blocs ? new Set(st.factions.filter(f => f.alive).map(f => (f.al >= 0 ? 'b' + f.al : f.id))).size : st.factions.filter(f => f.alive).length;
// 勝利までの目安：通常は「全地域の8割（延長戦は9割）」に対する自分の地域、シナリオは「自分＋残っているシナリオ勢力の地域」に対する自分の地域
function victoryProgress(st, fid) {
  if (st.mw) { const inf = mwInfluence(st), i = inf.findIndex(x => infHas(x, fid)), left = Math.max(0, MW.T - st.t);
    return { pct: Math.min(1, st.t / MW.T), text: `DEFCON ${st.defcon}（${DEFCON_TXT[st.defcon]}）・残り${Math.floor(left / 60)}分・影響力${i >= 0 ? `${i + 1}位 ${Math.round(inf[i].v * 50)}%` : '—'}（首位 ${inf[0].f.short} ${Math.round(inf[0].v * 50)}%）` }; }
  if (st.mu) {
    const T = MU.T[st.diff] ?? MU.T.normal, mm = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, nms = st.pows.map(pw => ANC[pw.k].name).join('と');
    if (st.ancRose == null) return { pct: T > 0 ? Math.min(1, st.t / T) : 1, text: `${nms}の浮上まで ${mm(Math.max(0, T - st.t))}` };
    const ids = ancIds(st), fs = [...ids].map(i => st.factions[i]), n = st.regions.filter(r => ids.has(r.owner)).length, land = vsLand(st), start = fs.reduce((a, f) => a + (f.start || 0), 0), alive = st.pows.some(pw => pw.sunk == null);
    const tr = fs.reduce((a, f) => a + (f.alive ? f.troops : 0), 0), caps = st.pows.filter(pw => pw.sunk == null).map(pw => ANC[pw.k].capName).join('と');
    return { pct: alive ? Math.max(0, Math.min(1, 1 - n / Math.max(1, start))) : 1, text: alive ? `${st.pows.length > 1 ? '古代帝国' : ANC[st.pows[0].k].blocShort} ${n}地域・兵力${Math.round(tr / 1000)}k（${caps}を取れば勝ち・${Math.round(MU.lose * 100)}%支配で負け・今${Math.round(n / land * 100)}%）` : `${nms}は沈んだ` };
  }
  if (st.vs) { const fk = vsFk(st), land = vsLand(st), fa = st.factions[fid];
    return { pct: Math.max(0, Math.min(1, 1 - fk / Math.max(1, st.vsPeak || fk))), text: `${(st.vsWave || 0) < (st.vsWaves || 0) ? `第${st.vsWave + 1}波まで${Math.max(0, Math.ceil(st.vsNext - st.t))}秒（全${st.vsWaves}波）・` : '最後の波のあと・'}腐海${fk}地域（陸地の${Math.round(fk / land * 100)}%・${Math.round(VS.lose * 100)}%で負け）・取り返した${fa && fa.vsTaken || 0}` }; }
  let mine = regionsOf(st, fid).length;
  if (st.opts && st.opts.scenario && !st.extended && !st.J.world && (st.opts.map || 'all') === 'all') {   // 日本版のシナリオだけ（世界・太陽系の陣営は別）
    const foes = st.factions.filter(f => f.alive && f.id !== fid && f.key.startsWith('s:'));
    const fr = foes.reduce((a, f) => a + regionsOf(st, f.id).length, 0);
    return { pct: mine / Math.max(1, mine + fr), text: `残り${foes.length}勢力（敵${fr}地域）` };
  }
  mine = winCountU(st, fid);   // 不毛な土地は数えない（同盟は陣営ぜんたい）
  const n = liveN(st), need = winNeed(st, fid), base = Math.ceil(n * (st.extended ? C.winShareExt : C.winShare)), bl = st.blocs && st.factions[fid].al >= 0 ? st.blocs[st.factions[fid].al].short + '：' : '';
  return { pct: Math.min(1, mine / Math.max(1, need)), text: mine >= need ? (fortHeld(st, fid) ? bl + '勝利条件達成' : bl + '地域は足りた：あとは両方の要塞を押さえる') : `${bl}あと${need - mine}地域（${need > base ? `全${n}の${Math.round(need / n * 100)}%：最初の地域＋全体の2割` : `全${n}の${st.extended ? 9 : 8}割`}）` };
}
// 太陽系の陣営モード：全体の8割に加えて、両方の要塞（ゲイルロズ・グリトニル）の根拠地を自分が持っていること（要塞戦が鍵）。ほかのモードでは常に true
const fortHeld = (st, f) => !(st.opts && st.opts.scenario === 'frontline' && st.J.space) || st.J.provs.every(p => !(p.fort && p.capital) || st.regions[p.id].owner === f);
function checkOver(st) {
  const alive = st.factions.filter(f => f.alive);
  if (st.mu) {   // VSムー大陸（v2.31）：ふつうの勝利条件はなし。王都を落とせば人類の勝ち／自国が滅ぶか、ムーが世界の MU.lose を支配したら負け
    const me = st.spectator ? null : st.factions[st.player];
    if (me && !me.alive) { st.over = { win: false, t: st.t, text: `${me.name}は滅亡した` }; return; }
    if (st.ancRose != null) {
      const ids = ancIds(st);
      if (st.pows.every(pw => pw.sunk != null)) { const nms = st.pows.map(pw => ANC[pw.k].capName + 'が陥落し、' + ANC[pw.k].name + 'は海に沈んだ').join('。'); st.over = { win: true, t: st.t, winner: st.ancLast ?? (me ? me.id : 0), text: nms + '。人類の勝利' + (st.ancLast != null && me && st.ancLast !== me.id ? `（最後に沈めたのは${st.factions[st.ancLast].short}）` : '') }; return; }
      const n = st.regions.filter(r => ids.has(r.owner)).length, land = vsLand(st);
      if (n >= land * MU.lose) st.over = { win: false, t: st.t, text: `${ancBloc(st.pows.map(pw => pw.k)).name}が世界の${Math.round(n / land * 100)}%を支配した` };
    }
    return;
  }
  if (st.mw && st.t >= MW.T) {   // ミサイル合戦（v2.24）：時間切れ。影響力がいちばん大きい勢力の勝ち
    const inf = mwInfluence(st), w = inf[0].f, mine = st.spectator ? null : inf.find(x => infHas(x, st.player)), pw = !st.spectator && infHas(inf[0], st.player);
    st.over = { win: pw, t: st.t, winner: inf[0].ids ? inf[0].ids[0] : w.id, text: `冷戦の終わり：${w.name}が影響力${Math.round(inf[0].v * 50)}%で勝った${mine && !pw ? `（${st.factions[st.player].short}は${inf.indexOf(mine) + 1}位・${Math.round(mine.v * 50)}%）` : ''}` };
    return;
  }
  if (st.vs) {   // VS腐海（v2.23）：腐海を一掃したら人類の勝ち。自国が滅ぶか、腐海が陸地の5割を覆ったら負け
    const fk = vsFk(st), land = vsLand(st); st.vsPeak = Math.max(st.vsPeak || 0, fk);
    const me = st.spectator ? null : st.factions[st.player], got = me ? `（${me.short}は腐海から${me.vsTaken || 0}地域を取り返した）` : '';
    if (me && !me.alive) st.over = { win: false, t: st.t, text: `${me.name}は滅亡した` };
    else if (fk >= land * VS.lose) st.over = { win: false, t: st.t, text: `腐海が世界の${Math.round(VS.lose * 100)}%を覆った${got}` };
    else if (fk === 0 && st.t > 30 && (st.vsWave || 0) >= (st.vsWaves || 0)) { const top = alive.reduce((a, b) => (b.vsTaken || 0) > (a.vsTaken || 0) ? b : a, alive[0]); st.over = { win: true, t: st.t, winner: me ? me.id : top.id, text: `人類が腐海に打ち勝った${got}` }; }
    return;
  }
  // シナリオ（延長戦の前）：ほかのシナリオ勢力をすべて倒したら勝ち（北方領土のロシアは数えない）
  if (st.opts && st.opts.scenario && !st.extended && !st.J.world && (st.opts.map || 'all') === 'all') {   // 日本版のシナリオだけ（世界・太陽系の陣営は別）
    const sc = alive.filter(f => f.key.startsWith('s:'));
    if (!st.spectator && !st.factions[st.player].alive) { st.over = { win: false, t: st.t, text: `${st.factions[st.player].name}は滅亡した` }; return; }
    if (sc.length === 1) st.over = { win: st.spectator || sc[0].id === st.player, t: st.t, winner: sc[0].id, text: `${sc[0].name}がシナリオ「${SCENARIOS[st.opts.scenario].name}」を制した` };
    return;
  }
  if (!st.spectator) {
    const me = st.factions[st.player];
    if (!me.alive) { st.over = { win: false, t: st.t, text: `${me.name}は滅亡した` }; return; }
    const n = winCountU(st, me.id), one = unitsAlive(st) === 1;   // v2.29：同盟は陣営ぜんたいで勝つ
    if (one || (n >= winNeed(st, me.id) && fortHeld(st, me.id))) st.over = { win: true, t: st.t, text: one ? (st.J.world ? worldMap(st.J, st.opts)[1].replace(/^\S+ /, '') + 'を統一した' : st.opts.map === 'kanto' ? '関東を統一した' : '全国を統一した') : `全地域の${Math.round(n / st.activeN * 100)}%を手中に収めた` };
  } else {
    const wc = new Array(st.factions.length).fill(0); for (const r of st.regions) if (r.owner >= 0 && !barren(r)) wc[r.owner]++;   // v2.46：観戦は全勢力の地域数を1回で数える（winCount と同じ数）
    const wcu = id => { const fa = st.factions[id]; return !st.blocs || !fa || fa.al < 0 ? wc[id] : winCountU(st, id); };
    const won = unitsAlive(st) === 1 ? [alive[0]] : alive.filter(f => wcu(f.id) >= winNeed(st, f.id) && fortHeld(st, f.id));
    const top = won.length ? [won.reduce((a, b) => wcu(b.id) > wcu(a.id) ? b : a)] : null;
    if (top) st.over = { win: true, t: st.t, winner: top[0].id, text: `${unitName(st, top[0].id)}が覇権を握った` };
  }
}

