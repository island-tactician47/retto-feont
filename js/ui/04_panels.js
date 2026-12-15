// 列島フロント（画面）：画面の部品（上の表示・勢力表・攻撃一覧・地域カード）
'use strict';
/* ---- 画面の部品 ---- */
const me = () => st.factions[st.player];
// 中身が同じなら作り直さない（押している最中のボタンを差し替えない）
function setHTML(el, h) { if (!el) return false; if (el._h === h) return false; el._h = h; el.innerHTML = h; return true; }
const SPEEDS = [0.5, 1, 2, 4, 5];
function renderTop() {
  const f = me();
  if (st.spectator) { setHTML($('#stats'), `<span>👁 観戦</span><span>${mmss(st.t)}</span><span class="small dim">残り${st.factions.filter(x => x.alive).length}勢力</span>`); }
  else {
    const mx = Fr.maxTroops(st, f.id), ia = Fr.inAttack(st, f.id), gr = Fr.growRate(st, f.id, mx, ia);
    setHTML($('#stats'), `<span><span class="dot" style="${dotStyle(f)}"></span><b>${esc(f.short)}</b></span>
      <span title="兵力／上限（メーターの青は手元の兵、橙は攻撃に出ている兵）">⚔ <b>${kfmt(f.troops)}</b><small>/${kfmt(mx)}</small><span class="tbar"><i style="width:${Math.min(100, f.troops / mx * 100)}%"></i><b style="width:${Math.max(0, Math.min(100 - Math.min(100, f.troops / mx * 100), ia / mx * 100))}%"></b></span><small> +${kfmt(gr)}/秒</small></span>
      <span title="金">💰 <b>${kfmt(f.gold)}</b><small> +${kfmt(Fr.goldRate(st, f.id))}/秒</small></span>
      <span>🗾 ${Fr.regionsOf(st, f.id).length}</span>${vpBar(f.id)}<span>${mmss(st.t)}</span>${Fr.isLead(st, f.id) ? `<span class="bad" title="国力が一位なので、各国があなたを優先して狙い、条約も結んでくれません">👑 一位${isNarrow() ? '' : '：各国に狙われています'}</span>` : ''}`);
  }
  syncTopH();
  const startHint = paused && st && !st.over && (st.t < 0.05 || st.extPending);
  setHTML($('#speed'), isNarrow() ? `<button data-sp="p" class="${paused ? 'on' : ''}${startHint ? ' pulse' : ''}">${paused ? (startHint ? '▶ 開始' : '▶') : '⏸'}</button><button data-sp="c">×${speed}</button>`
    : `<button data-sp="p" class="${paused ? 'on' : ''}${startHint ? ' pulse' : ''}">${paused ? (startHint ? '▶ 開始' : '▶') : '⏸'}</button>${SPEEDS.map(v => `<button data-sp="${v}" class="${speed === v ? 'on' : ''}">×${v}</button>`).join('')}`);
}
// 上のバーの高さ（一位の表示などで段が増えると高くなる）に合わせて、勢力表・ニュース・通知を下にずらす
let topH = 0;
function syncTopH() { const h = $('#top').offsetHeight; if (h && h !== topH) { topH = h; document.documentElement.style.setProperty('--topH', h + 'px'); } }
window.addEventListener('resize', () => { topH = 0; if (st) renderTop(); });
$('#speed').onclick = e => {
  const b = e.target.closest('[data-sp]'); if (!b) return; const v = b.dataset.sp;
  if (v === 'p') { paused = !paused; if (!paused) st.extPending = false; }
  else if (v === 'c') { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; }   // 停止中でも速度だけ変えられる
  else { speed = +v; }
  if (!paused && st) st.extPending = false;
  renderTop();
};
// 勝利までの目安のメーター
function vpBar(fid) { const v = Fr.victoryProgress(st, fid), p = Math.round(v.pct * 100); return `<span class="vp" title="勝利までの目安：${esc(v.text)}">🏁 ${p}%<span class="tbar vbar"><i style="width:${p}%"></i></span><small> ${esc(v.text)}</small></span>`; }
const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const blocCol = al => hsl2hex(st.blocs[al].hue ?? [210, 285][al] ?? 0, 70, 62);   // 陣営の代表色（勢力表・地域カードの文字）
let boardMin = isNarrow();
function renderBoard() {
  const S = Fr.ownerSums(st);   // v2.46：全勢力の地域数と兵力の上限を1回で数える（勢力ごとに全地域をなめない）
  const rows = st.factions.filter(f => f.alive).map(f => ({ f, n: S.n[f.id], mx: Fr.mtMul(st, f.id, S.mt[f.id]) })).sort((a, b) => b.mx - a.mx);   // 最大国力（兵力の上限）の順
  const top = rows.slice(0, isNarrow() ? 6 : 10);
  const mine = rows.findIndex(r => r.f.id === st.player);
  $('#board').className = boardMin ? 'min' : '';
  setHTML($('#board'), `<div class="r" id="bdT" style="cursor:pointer"><b>勢力（${rows.length}）</b><span class="dim">${boardMin ? '▾' : '▴'}</span></div><div class="rows">${top.map((r, i) => `<div class="r" ${r.f.id === st.player ? 'style="color:#ffe08a"' : ''}><span><span class="dot" style="${dotStyle(r.f)}"></span>${i + 1}. ${esc(r.f.short)}${r.f.id === Fr.leaderOf(st) ? ' 👑' : ''}${st.blocs && r.f.al >= 0 ? `<small style="color:${blocCol(r.f.al)}"> ${esc(st.blocs[r.f.al].short)}</small>` : ''}${!st.spectator && Fr.pactOf(st, st.player, r.f.id) ? ' 🤝' : ''}</span><span title="兵力の上限（最大国力）・地域数">⚔${kfmt(r.mx)}・${r.n}</span></div>`).join('')}${mine >= top.length ? `<div class="r" style="color:#ffe08a"><span>${mine + 1}. ${esc(me().short)}</span><span>${rows[mine].n}・${kfmt(me().troops)}</span></div>` : ''}${st.fukaiN ? `<div class="r" style="color:#c77dff" title="順位・勝利条件には数えない。兵力はいちばん大きい腐海のもの（飛び地も同じ腐海の兵力を共有する。別の腐海どうしは共有しない）"><span>🍄 腐海${st.fukaiC > 1 ? `（${st.fukaiC}つ）` : ''}</span><span title="いちばん大きい腐海の兵力・腐海の地域数の合計">最大⚔${kfmt(Fr.fkTroops(st.fukaiMax || 0, st))}・計${st.fukaiN}</span></div>` : ''}</div>`);
}
$('#board').onclick = e => { if (e.target.closest('#bdT')) { boardMin = !boardMin; renderBoard(); } };
function renderRatio() {
  if (st.spectator) { $('#ratio').style.display = 'none'; return; }
  $('#ratio').style.display = 'flex';
  if (!$('#rIn')) {
    $('#ratio').innerHTML = `<span class="small dim">攻撃に出す兵</span><input id="rIn" type="range" min="5" max="100" step="5"><b id="rVal"></b>`;
    $('#rIn').value = Math.round(ratio * 100);
    $('#rIn').oninput = e => { ratio = +e.target.value / 100; renderRatioVal(); };
  }
  renderRatioVal();
}
function renderRatioVal() { const v = $('#rVal'); if (v) v.textContent = `${Math.round(ratio * 100)}%（${kfmt(me().troops * ratio)}）`; }
let atkKey = '';
// 攻撃一覧の相手の名前・色（腐海戦は腐海の名前、v2.19）と、見込みの表示
const atkName = a => a.def === Fr.FUKAI ? (st.fkGs && st.fkGs[a.fkG] ? Fr.fkName(st, a.fkG) : '腐海') : st.factions[a.def].short;
const atkCol = a => a.def === Fr.FUKAI ? '#c77dff' : st.factions[a.def].color;
function oddsTag(a, vs) {   // 次の地域も取れない＝劣勢。いくつか取れるが今の前線を全部は取れない＝あとn地域で尽きる
  const s = a.os || 0; if (!s) return '';
  if (s === 2 && !a.nOk) return vs ? '<span style="color:#8fdc8f">✕押し返せる見込み</span>' : '<span class="bad">✕劣勢（取れずに尽きる）</span>';
  if (s === 2) return `<span style="color:#ffc24a">!あと${a.nOk}地域で${vs ? '止まる見込み' : '尽きる'}</span>`;
  return '<span style="color:#ffc24a">!接戦</span>';
}
// 自国への侵食を腐海ごとにまとめる（v2.19）：進んでいるもの（🍄）と、逆侵攻で止めているもの（⏸）
function erosionList() {
  if (st.spectator) return [];
  const m = new Map(), R = st.regions, add = (k, g, stop, rot) => { const e = m.get(k) || { k, g, n: 0, max: 0, stop }; e.n++; e.max = Math.max(e.max, rot); m.set(k, e); };
  for (const id of st.rotList || []) { const r = R[id]; if (r.owner !== st.player || !(r.rot > 0.05)) continue; const fr = (st.rotFrom || {})[id], g = fr != null ? R[fr].fkG : null; add('e' + g, g, false, r.rot); }
  for (const [id, fr] of st.rotStop || []) { const r = R[id]; if (r.owner !== st.player) continue; const g = R[fr].fkG; add('s' + g, g, true, r.rot || 0); }
  return [...m.values()];
}
const erText = e => { const nm = esc(e.g != null && st.fkGs && st.fkGs[e.g] ? Fr.fkName(st, e.g) : '腐海'); return e.stop ? `⏸ ${nm}の侵食を止めている（逆侵攻中・${e.n}地域）` : `🍄 ${nm}が侵食中（${e.n}地域・最大${Math.min(99, Math.round(e.max * 100))}%）`; };
function renderAtks() {
  if (st.spectator) { $('#atks').innerHTML = ''; atkKey = ''; return; }
  const mine = st.attacks.filter(a => a.att === st.player), vs = st.attacks.filter(a => a.def === st.player), ers = erosionList();
  const reqs = (st.requests || []).filter(q => q.to === st.player);
  const mis = (st.missiles || []).filter(m => m.def === st.player || m.owner === st.player);
  const key = mine.map(a => a.id).join(',') + '|' + vs.map(a => a.id).join(',') + '|' + reqs.map(q => q.from).join(',') + '|' + mis.map(m => m.id).join(',') + '|' + ers.map(e => e.k).join(',');
  if (key === atkKey) {   // 数字だけ更新（ボタンを押している最中に作り直さない）
    mine.concat(vs).forEach(a => { const b = document.querySelector(`[data-at="${a.id}"]`); if (b) b.textContent = kfmt(a.troops); const t = document.querySelector(`[data-tk="${a.id}"]`); if (t) t.textContent = a.taken + '取'; const od = document.querySelector(`[data-od="${a.id}"]`); if (od) { const h = oddsTag(a, a.att !== st.player); if (od._h !== h) { od._h = h; od.innerHTML = h; } } });
    reqs.forEach(q => { const t = document.querySelector(`[data-rq="${q.from}"]`); if (t) t.textContent = Math.ceil(q.until - st.t) + '秒'; });
    mis.forEach(m => { const t = document.querySelector(`[data-ms="${m.id}"]`); if (t) t.textContent = Math.max(0, Math.ceil(m.eta - st.t)) + '秒'; });
    ers.forEach(e => { const t = document.querySelector(`[data-er="${e.k}"]`); if (t) { const h = erText(e); if (t._h !== h) { t._h = h; t.innerHTML = h; } } });
    return;
  }
  atkKey = key;
  $('#atks').innerHTML = mis.map(m => `<div class="a" style="border-color:${m.def === st.player ? '#7a3a3a' : '#6a5a2a'}"><span class="${m.def === st.player ? 'bad' : ''}">${Fr.MISSILE[m.kind].icon} ${m.def === st.player ? `${esc(st.factions[m.owner].short)}の${Fr.MISSILE[m.kind].name}が${esc(J.provs[m.to].name)}へ接近` : `${Fr.MISSILE[m.kind].name}→${esc(J.provs[m.to].name)}`}</span><b data-ms="${m.id}">${Math.max(0, Math.ceil(m.eta - st.t))}秒</b></div>`).join('') + reqs.map(q => `<div class="a" style="border-color:#3a6a4a"><span>🤝 <b style="color:${st.factions[q.from].color}">${esc(st.factions[q.from].short)}</b>が不可侵条約を申し込んできた</span><span class="dim" data-rq="${q.from}">${Math.ceil(q.until - st.t)}秒</span><button data-ry="${q.from}">受ける</button><button data-rn="${q.from}">断る</button></div>`).join('') +
    mine.map(a => `<div class="a"><span style="color:${atkCol(a)}">⚔→${esc(atkName(a))}</span><b data-at="${a.id}">${kfmt(a.troops)}</b><span class="dim" data-tk="${a.id}">${a.taken}取</span><span data-od="${a.id}">${oddsTag(a, false)}</span><button data-rt="${a.id}">撤退</button></div>`).join('') +
    vs.map(a => `<div class="a" style="border-color:#7a3a3a"><span class="bad">🛡 ${esc(st.factions[a.att].short)}が侵攻中</span><b data-at="${a.id}">${kfmt(a.troops)}</b><span data-od="${a.id}">${oddsTag(a, true)}</span></div>`).join('') +
    ers.map(e => `<div class="a" style="border-color:${e.stop ? '#4a4a7a' : '#5b2a78'}"><span data-er="${e.k}" style="color:${e.stop ? '#cecbf6' : '#c77dff'}">${erText(e)}</span></div>`).join('');
  document.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { Fr.retreat(st, +b.dataset.rt); toast('撤退させた（7割が戻る）'); atkKey = ''; renderAtks(); });
  document.querySelectorAll('[data-ry]').forEach(b => b.onclick = () => { Fr.answerRequest(st, +b.dataset.ry, true); toast(`🤝 ${st.factions[+b.dataset.ry].short}と不可侵条約を結んだ（${Math.round(Fr.PACT.dur / 60)}分）`); atkKey = ''; renderAtks(); renderSel(true); renderBoard(); });
  document.querySelectorAll('[data-rn]').forEach(b => b.onclick = () => { Fr.answerRequest(st, +b.dataset.rn, false); atkKey = ''; renderAtks(); });
}
let selKey = '';
const BK = { city: '🏙', factory: '🏭', port: '⚓' };
const pct = x => '+' + Math.round(x * 100) + '%';
function clusterKey(rid) { return Fr.CLUSTER.kinds.map(k => Fr.clusterOf(st, rid, k).toFixed(2) + '/' + Fr.clusterOf(st, rid, k, 1).toFixed(2)).join(',') + Fr.cityPopMul(st, rid); }
// 建物の効き目を実数で：工場・港は毎秒の金、都市は兵力の上限
function bEffect(rid, k, extra = 0) {
  const r = st.regions[rid], lv = (r[k] || 0) + extra; if (!lv) return 0;
  const b = 1 + Fr.clusterOf(st, rid, k, extra);
  return k === 'factory' ? lv * Fr.C.factoryGold * b : k === 'port' ? lv * Fr.C.portGold * b : lv * Fr.C.cityTroops * Fr.cityPopMul(st, rid) * b;
}
const bUnit = k => k === 'city' ? '上限' : '毎秒';
function nextBonus(k) { if (!BK[k]) return ''; const d = bEffect(sel, k, 1) - bEffect(sel, k); return `・${bUnit(k)}+${kfmt(d)}`; }
function nextBonusOld(k) { if (!BK[k]) return ''; const b = Fr.clusterOf(st, sel, k, 1); return (b > 0 ? '・集積' + pct(b) : '') + (k === 'city' && Fr.cityPopMul(st, sel) > 1 ? '・×' + Fr.cityPopMul(st, sel) : ''); }
// 地形：山岳・都市・渡河（攻めにくさの倍率）
function terrainLine(rid) {
  const t = Fr.terrainOf(st, rid), parts = [];
  if (t.mountain) parts.push(`⛰ 山岳（${t.mountain}）×${Fr.TERRAIN.mountain}`);
  if (t.city > 1) parts.push(`🏙 都市 ×${t.city}`);
  const pv = st.regions[rid].post || 0; if (pv) parts.push(`🛡 要塞${pv}段 +${Fr.C.postBonus[pv]}`);
  const f = st.spectator ? null : me(), o = st.regions[rid].owner;
  let rv = null;
  if (f && o !== f.id && o !== -2) { const from = Fr.originFor(st, f.id, rid); rv = Fr.riverOf(st, from, rid); if (rv) parts.push(Fr.map(J).terrain.midRiver[rid] ? `🌊 河川が流れる（${rv}）×${Fr.TERRAIN.river}` : `🌊 渡河（${rv}）×${Fr.TERRAIN.river}`); }
  if (!parts.length) return '';
  const mul = (t.mul + (pv ? Fr.C.postBonus[pv] : 0)) * (rv ? Fr.TERRAIN.river : 1);
  return `<div class="small">${parts.join('・')}${parts.length > 1 || rv || pv ? `　攻めにくさ×${Math.round(mul * 100) / 100}` : ''}${t.mountain && t.city > 1 ? '（山岳と都市は大きい方）' : ''}</div>`;
}
function terrainKey(rid) { const f = st.spectator ? null : me(); return f ? Fr.originFor(st, f.id, rid) : ''; }
function bonusLine(rid) {
  const r = st.regions[rid], parts = [];
  for (const k of Fr.CLUSTER.kinds) if (r[k]) { const b = Fr.clusterOf(st, rid, k); parts.push(`${BK[k]}${bUnit(k)}+${kfmt(bEffect(rid, k))}${b > 0 ? '（集積' + pct(b) + '）' : ''}`); }
  const pm = Fr.cityPopMul(st, rid), e = Fr.effPop(st, rid);
  const pmTxt = pm > 1 ? `都市の効果×${pm}（人口${e >= 5e6 ? '500' : e >= 1e6 ? '100' : '50'}万以上）` : '';
  if (!parts.length && !pmTxt) return '';
  return `<div class="small">${[parts.length ? parts.join('・') : '', pmTxt].filter(Boolean).join('　')}</div>`;
}
// 腐海を選んだとき：腐海戦の侵攻・撤退（v2.19）
let fkOpen = false;   // 腐海カードの「詳しく」を開いているか（カードは30秒ごとに作り直されるので覚えておく）
const fkEx = (r, f) => st.attacks.find(a => a.att === f.id && a.def === Fr.FUKAI && a.fkG === (r.fkG ?? null));
function fkAtkLabel(r, f) {
  const send = f.troops * ratio, ex = fkEx(r, f), c = Fr.claimCost(st, sel), n = Math.min(Fr.fkGrp(st, r).N || 1, Math.floor((send + (ex ? ex.troops : 0)) / Math.max(1, c)));
  return `⚔ ${esc(Fr.fkNameOf(st, sel))}へ侵攻（${kfmt(send)}）<br><small>${Fr.canAttackFk(st, f.id, sel) ? `1地域 約${kfmt(c)}・見込み約${n}地域${ex ? '（今の攻撃と合わせて）' : ''}` : '自領と接していない'}</small>`;
}
function fkBtns(r, f) {
  const ex = fkEx(r, f), can = Fr.canAttackFk(st, f.id, sel) && f.troops * ratio >= 10;
  return `<button class="primary" id="bAtkFk" ${can ? '' : 'disabled'}>${fkAtkLabel(r, f)}</button>${ex ? `<button id="bRetFk">↩ 撤退（${kfmt(ex.troops * 0.7)}が戻る）</button>` : ''}`;
}
function renderSel(force) {
  if (sel === null) { if ($('#sel').innerHTML) $('#sel').innerHTML = ''; selKey = ''; return; }
  const r = st.regions[sel], p = J.provs[sel], o = r.owner;
  const f = st.spectator ? null : me();
  const key = [sel, J.space ? Math.floor(st.t / 5) : '', o, st.mw ? st.defcon : '', st.regions[sel] && st.regions[sel].claim ? st.regions[sel].claim.f : '', r.prio && st.t < r.prio.until ? Math.ceil((r.prio.until - st.t) / 5) : '', !!(f && st.attacks.some(a => a.att === f.id && a.def === o && (o !== Fr.FUKAI || a.fkG === (r.fkG ?? null)))), r.city, r.factory, r.port, r.post, r.build ? r.build.kind : '', r.scar, r.fb, o === Fr.FUKAI ? Math.floor(st.t / 30) : '', f ? !!Fr.canAttack(st, f.id, sel) : '', f ? (Fr.siloFor(st, f.id, sel, 'cruise') != null) + '' + (Fr.siloFor(st, f.id, sel, 'ballistic') != null) : '', f && o >= 0 ? (c => c.ok + (c.why || '').replace(/[0-9]+/g, ''))(Fr.canPropose(st, f.id, o)) : '', f && o >= 0 && Fr.pactOf(st, f.id, o) ? Fr.pactOf(st, f.id, o).end : '', clusterKey(sel), terrainKey(sel)].join('|');
  if (!force && key === selKey) { updSel(); return; } selKey = key;
  const pref = J.prefs[p.pref - 1];
  let h = `<div class="card"><div class="row"><h3>${esc(p.name)} <span class="small dim">${esc(pref.short)}</span></h3><button id="selX" style="min-height:28px;padding:0 8px">✕</button></div>
    <div class="small"><span class="dot" style="${o >= 0 ? dotStyle(st.factions[o]) : 'background:' + colorOf(o)}"></span>${o >= 0 ? esc(st.factions[o].name) : '—'}　${cityMark(sel)}人口${popCardF(Fr.effPop(st, sel))}${(r.scar != null && r.scar < 1) || r.fd != null ? '<span class="bad">（被害後）</span>' : ''}・${fmt(p.area)}km²　${r.city ? '🏙' + r.city : ''}${r.factory ? ' 🏭' + r.factory : ''}${r.port ? ' ⚓' + (r.port > 1 ? r.port : '') : ''}${r.post ? ' 🛡' + (r.post > 1 ? r.post : '') : ''}${r.build ? ' 🚧' + Fr.BUILD[r.build.kind].name + '建設中' : ''}${(r.scar != null && r.scar < 1) || r.fd != null ? ` <span class="bad">荒廃度 ${Math.round((r.fd != null ? r.fd : 1 - r.scar) * 100)}%${r.fd != null && r.owner !== Fr.FUKAI ? '・不毛（勝利条件に数えない）' : ''}</span>` : ''}</div>${bonusLine(sel)}${terrainLine(sel)}`;
  if (J.space) h += spaceRoutesHTML(sel);
  h += originHintHTML(sel);
  if (f && o === f.id) {
    h += `<div class="btns">${Object.entries(Fr.BUILD).map(([k, b]) => { const c = Fr.canBuild(st, f.id, sel, k); const cost = Fr.buildCost(st, f.id, k); return `<button data-b="${k}" ${c.ok ? '' : 'disabled'} title="${esc(b.text)}">${b.icon} ${b.name}<br><small>${c.ok || c.why === '金が足りない' ? '💰' + kfmt(cost) + nextBonus(k) : esc(c.why)}</small></button>`; }).join('')}</div>
      <div class="small dim">都市の上限${Fr.ccapOf(p)}段階（現実の人口密度・経済力から）・工場はどこでも${Fr.fcapOf(p)}段階・港は3段階まで。港・工場・都市は、重ねたり隣に並べたりすると集積ボーナス（同じ種類：重ねて1段階+15%・陸続きの隣1段階+10%、違う種類：同じ地域か隣の1段階ごとに+5%、上限+100%）。まとめるほど強いが、ミサイル（特に戦略核）でまとめて焼かれる</div>`;
  } else if (f && (o === -1 || o === Fr.FUKAI)) {
    const c = Fr.canClaim(st, f.id, sel);
    h += (o === Fr.FUKAI ? `<div class="small" style="margin-top:4px">🍄 <b>${esc(Fr.fkNameOf(st, sel))}</b>　兵力 <b>${kfmt(Fr.fkTroops(Fr.fkGrp(st, r).S || 0, st, Fr.fkGrp(st, r).F))}</b>・${Fr.fkGrp(st, r).N || 1}地域（この地域を取るには <b>${kfmt(Fr.claimCost(st, sel))}</b>）・この地域の荒廃度${Math.round((r.fd ?? 1) * 100)}%${f ? `・<span class="${(f.wrath || 0) >= 0.3 ? 'bad' : 'dim'}">腐海の怒り（自国）：${Fr.wrathStage(f.wrath || 0)}${Fr.wrathTop(st) === f.id && (f.wrath || 0) > 0 ? '・最も恨まれている' : ''}</span>` : ''}${st.kai && st.kai.length ? `<br>🌊 大海嘯：${st.kai.map(k => esc(st.factions[k.f].short) + 'の首都・' + esc(J.provs[k.cap].name) + 'へ（兵' + kfmt(k.pool) + '）').join('、')}` : ''}<br><span class="dim">飲まれた地域は人口・経済が0になり、取り返しても戻らず、勝利条件の地域数にも数えない。取り返すと兵×1.2の金が入るが、腐海の怒りがたまって大海嘯を招く。ミサイルで焼くと焼け野原に戻る。</span><details style="margin-top:3px"${fkOpen ? ' open' : ''} ontoggle="fkOpen=this.open"><summary class="dim">詳しく</summary>兵力が大きいほど、まわりを速く飲み込み、取り返すのに多くの兵が要る（荒廃度が高い土地ほど速く飲まれ、荒廃度0の土地は飲まれない。荒廃度81%以上の土地は約10秒で飲まれる）。飲まれた地域は建物が消え、人口と経済が0になる（取り返しても戻らない）。腐海は時間では弱らない（荒廃度は飲まれた時点のまま）。取り返した土地は不毛な土地として、勝利条件の地域数に数えない。取り返すと、払った兵×1.2の金（上限は戦略核1発ぶん）が手に入る。ただし取り返すほど腐海の怒りがたまり、大海嘯（腐海の軍勢が、いちばん恨まれている国の首都へ押し寄せる）を招く。育った腐海は守りに見合う兵を出して多方面へ進軍し、腐海に囲まれた土地は残さず沈めにくる（勝てない相手には構えない）。ミサイルで焼くと焼け野原に戻るが、荒廃度が上がる。まわりに腐海が残っていればすぐ飲まれ直す（小さいうちなら焼けば消える）。</details></div><div class="small dim">` : '') + (o === -1 && r.fd === 0 ? `<div class="small" style="margin-top:4px">🌱 <b>不毛な土地</b>：腐海に飲まれたことのある空き地（荒廃度0%）。人口と経済は0のまま、勝利条件の地域数にも数えない。ミサイルで荒れると、また腐海になりうる。</div>` : '') + `<div class="small" style="margin-top:4px">🔥 <b>焼け野原</b>：ミサイルで誰のものでもなくなった土地（荒廃度${Math.round(Fr.devOf(r) * 100)}%・取り直しても人口と経済は戻らない分）。隣に自領があれば、兵を出して取り直せる。</div>
      ${r.claim ? `<div class="small">🚩 ${esc(st.factions[r.claim.f].short)}が取りにいっている（あと${Math.ceil(r.claim.left)}秒）</div>` : ''}${!r.claim && r.prio && st.t < r.prio.until && st.factions[r.prio.f] ? `<div class="small">🚩 ${r.prio.f === st.player ? 'あなた' : esc(st.factions[r.prio.f].short)}が優先権を持っている（あと${Math.ceil(r.prio.until - st.t)}秒）</div>` : ''}
      <div class="btns">${o === Fr.FUKAI ? fkBtns(r, f) : `<button class="primary" id="bClaim" ${c.ok ? '' : 'disabled'}>🚩 兵${kfmt(Fr.claimCost(st, sel))}で取る${c.ok ? '' : `<br><small>${esc(c.why)}</small>`}</button>`}${o === -1 ? (r.resv && r.resv.f === f.id ? '<button id="bUnresv">🚩 予約をやめる<br><small>予約中（取れるようになったら自動で取る）</small></button>' : '<button id="bResv">🚩 予約<br><small>取れるようになったら自動で取る</small></button>') : ''}${st.fukai && st.regions.some(x => x.owner === f.id && x.silo) ? Object.entries(Fr.MISSILE).filter(([k, M_]) => o === -1 ? M_.fukai : !M_.fukai).map(([k, M_]) => { const cl = Fr.canLaunch(st, f.id, sel, k); return `<button data-ms0="${k}" ${cl.ok ? '' : 'disabled'} title="${esc(M_.text)}">${M_.icon} ${o === -1 ? M_.name : M_.name + 'で焼く'}<br><small>${cl.ok || cl.why === '金が足りない' ? '💰' + kfmt(Fr.missileCost(st, f.id, k)) : esc(cl.why)}</small></button>`; }).join('') : ''}</div>` + (o === Fr.FUKAI ? '</div>' : '');
  } else if (f && o >= 0 && st.vs) {   // VS腐海（v2.23）：国どうしは戦わない
    const E = st.factions[o];
    h += `<div class="small" style="margin-top:4px">相手：<b style="color:${E.color}">${esc(E.name)}</b>　${Fr.regionsOf(st, o).length}地域・腐海から${E.vsTaken || 0}地域を取り返した</div><div class="small dim">🍄 VS腐海モードでは国どうしは戦わない（攻撃・ミサイル・条約なし）。腐海を一緒に押し返す仲間です。</div>`;
  } else if (f && o >= 0) {
    const E = st.factions[o], pc = Fr.pactOf(st, f.id, o), ex = st.attacks.find(a => a.att === f.id && a.def === o);
    const can = Fr.regionsOf(st, o).some(x => Fr.canAttack(st, f.id, x.id));
    const send = f.troops * ratio, pr = Fr.predict(st, f.id, o, send + (ex ? ex.troops : 0));
    h += `<div class="small" style="margin-top:4px">相手：<b style="color:${E.color}">${esc(E.name)}</b>${st.blocs && E.al >= 0 ? ` <small style="color:${blocCol(E.al)}">${esc(st.blocs[E.al].short)}${E.al === f.al ? '（味方）' : '（敵）'}</small>` : st.blocs ? ' <small class="dim">中立</small>' : ''}　兵力 <b>${kfmt(E.troops)}</b>・${pr.total}地域${E.capital === sel ? '・ここは県庁（守り×1.6）' : ''}${r.post ? '・防衛拠点（守り×2.5）' : ''}</div>`;
    if (pc && pc.ally) {   // v2.29：同盟国
      h += `<div class="small">🤝 <b>同盟国</b>（<span style="color:${blocCol(E.al)}">${esc(st.blocs[E.al].name)}</span>）：互いに攻撃できず、なるべく同じ相手を攻めます。同盟は破棄できません。</div>`;
    } else if (pc) {
      h += `<div class="small">🤝 <b>不可侵条約中</b>：<span id="pactLeft">${pactText(pc)}</span></div>
        <div class="btns">${pc.end ? '' : `<button class="danger" id="bBreak">⚠ 条約の破棄を通告（${Fr.PACT.notice}秒後に失効）</button>`}</div>
        <div class="small dim">条約中は互いに攻撃できません。破棄すると、相手のCPUはこの先あなたと条約を結びません。</div>`;
    } else {
      const c = Fr.canPropose(st, f.id, o), cold = st.mw && st.defcon > 1 && Fr.mwBloc(st, f.id) && Fr.mwBloc(st, o);   // ミサイル合戦（v2.24）：全面戦争までは陸で戦えない
      if (cold) h += `<div class="small dim">🚀 冷戦中：全面戦争（DEFCON 1）になるまで、相手陣営とは陸で戦えず条約も結べない。争うならミサイルで（撃つほど DEFCON が上がる。今は DEFCON ${st.defcon}）。</div>`;
      else h += `<div class="small" id="predTxt">${predText(pr, send, ex)}</div>
        <div class="btns"><button class="primary" id="bAtk" ${can ? '' : 'disabled'}>⚔ ${esc(E.short)}に攻撃（${kfmt(send)}）</button>${st.noPact ? '' : `<button id="bPact" ${c.ok ? '' : 'disabled'}>🤝 不可侵条約を申し込む${c.ok ? '' : `<br><small>${esc(c.why)}</small>`}</button>`}${ex ? `<button id="bRet">↩ 撤退（${kfmt(ex.troops * 0.7)}が戻る）</button>` : ''}</div>
        ${can ? '' : '<div class="small dim">この勢力とは接していないため攻撃できません</div>'}`;
      if (st.regions.some(x => x.owner === f.id && x.silo)) h += `<div class="btns">${Object.entries(Fr.MISSILE).filter(([k, M_]) => (!M_.fukai || (st.fukai && !st.vs)) && (!M_.purify || st.vs)).map(([k, M_]) => { const c = Fr.canLaunch(st, f.id, sel, k); return `<button data-ms0="${k}" ${c.ok ? '' : 'disabled'} title="${esc(M_.text)}">${M_.icon} ${M_.name}をここへ${k === 'strategic' ? `（弾頭${Fr.nukePoints(st, sel).length}発）` : ''}<br><small>💰${kfmt(Fr.missileCost(st, f.id, k))}${c.ok ? '' : '・' + esc(c.why)}</small></button>`; }).join('')}</div>`;
    }
  }
  h += '</div>';
  $('#sel').innerHTML = h;
  $('#selX').onclick = () => { sel = null; renderSel(); };
  document.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { if (Fr.build(st, st.player, sel, b.dataset.b)) toast(`${Fr.BUILD[b.dataset.b].name}を建設中`); renderSel(true); renderTop(); });
  if ($('#bAtk')) $('#bAtk').onclick = () => doAttack(sel);
  if ($('#bAtkFk')) $('#bAtkFk').onclick = () => doAttack(sel);
  if ($('#bRetFk')) $('#bRetFk').onclick = () => { const ex = fkEx(st.regions[sel], me()); if (ex) { Fr.retreat(st, ex.id); toast('撤退させた（7割が戻る）'); } atkKey = ''; renderAtks(); renderSel(true); };
  if ($('#bResv')) $('#bResv').onclick = () => { Fr.reserve(st, st.player, sel, st.t + 900); toast('🚩 予約した（取れるようになったら自動で取る）'); renderSel(true); };
  if ($('#bUnresv')) $('#bUnresv').onclick = () => { Fr.unreserve(st, sel); toast('予約をやめた'); renderSel(true); };
  if ($('#bClaim')) $('#bClaim').onclick = () => { toast(Fr.claim(st, st.player, sel) ? '🚩 焼け野原へ兵を出した' : '取れません'); renderSel(true); };
  document.querySelectorAll('[data-ms0]').forEach(b => b.onclick = () => { const m = Fr.launch(st, st.player, sel, b.dataset.ms0); toast(m ? `${Fr.MISSILE[m.kind].icon} ${Fr.MISSILE[m.kind].name}を発射（${Math.ceil(m.eta - st.t)}秒後に着弾）` : '撃てません'); atkKey = ''; renderAtks(); renderSel(true); renderTop(); });
  if ($('#bRet')) $('#bRet').onclick = () => { const ex = st.attacks.find(a => a.att === st.player && a.def === st.regions[sel].owner); if (ex) { Fr.retreat(st, ex.id); toast('撤退させた（7割が戻る）'); } atkKey = ''; renderAtks(); renderSel(true); };
  if ($('#bPact')) $('#bPact').onclick = () => {
    const o2 = st.regions[sel].owner, r2 = Fr.proposePact(st, st.player, o2);
    toast(!r2.ok ? r2.why : r2.accepted ? `🤝 ${st.factions[o2].short}と不可侵条約を結んだ（${Math.round(Fr.PACT.dur / 60)}分）` : `${st.factions[o2].short}に断られた`);
    renderSel(true); renderAtks(); renderBoard();
  };
  if ($('#bBreak')) $('#bBreak').onclick = () => { const o2 = st.regions[sel].owner; overlay(`<h2>条約の破棄</h2><p>${esc(st.factions[o2].name)}との不可侵条約の破棄を通告します。${Fr.PACT.notice}秒後に失効し、以後この相手とは条約を結べなくなります。</p>`, [{ label: '通告する', primary: true, fn: () => { Fr.breakPact(st, st.player, o2); renderSel(true); } }, { label: 'やめる' }], true); };
}
const predText = (pr, send, ex) => `見込み：${ex ? '今の攻撃と合わせて' : 'この兵で'}約<b>${pr.n}</b>地域（全${pr.total}）${pr.n >= pr.total ? '・滅ぼせる' : `・相手の兵は約${kfmt(pr.enemyLeft)}まで減る`}<span class="dim">（相手の回復は含まない）</span>`;
const pactText = pc => pc.end ? `破棄の通告済み（あと${Math.max(0, Math.ceil(pc.end - st.t))}秒で失効）` : `残り${mmss(Math.max(0, pc.until - st.t))}`;
// 金や兵の変化は、ボタンを作り直さずに表示だけ更新する（押している最中に消えないように）
function updSel() {
  if (sel === null || st.spectator) return;
  const f = me();
  document.querySelectorAll('[data-b]').forEach(b => {
    const k = b.dataset.b, c = Fr.canBuild(st, f.id, sel, k), cost = Fr.buildCost(st, f.id, k);
    b.disabled = !c.ok; const sm = b.querySelector('small'); if (sm) sm.textContent = c.ok || c.why === '金が足りない' ? '💰' + kfmt(cost) + nextBonus(k) : c.why;
  });
  const o = st.regions[sel].owner;
  document.querySelectorAll('[data-ms0]').forEach(b => { const c = Fr.canLaunch(st, f.id, sel, b.dataset.ms0); b.disabled = !c.ok; const sm = b.querySelector('small'); if (sm) sm.textContent = '💰' + kfmt(Fr.missileCost(st, f.id, b.dataset.ms0)) + (c.ok ? '' : '・' + c.why); });
  const bf = $('#bAtkFk'); if (bf && o === Fr.FUKAI) { const r2 = st.regions[sel]; bf.innerHTML = fkAtkLabel(r2, f); bf.disabled = !(Fr.canAttackFk(st, f.id, sel) && f.troops * ratio >= 10); }
  const ba = $('#bAtk'); if (ba && o >= 0) ba.textContent = `⚔ ${st.factions[o].short}に攻撃（${kfmt(f.troops * ratio)}）`;
  const pt = $('#predTxt'); if (pt && o >= 0) { const ex = st.attacks.find(a => a.att === f.id && a.def === o); pt.innerHTML = predText(Fr.predict(st, f.id, o, f.troops * ratio + (ex ? ex.troops : 0)), f.troops * ratio, ex); }
  const pl = $('#pactLeft'); if (pl) { const pc = Fr.pactOf(st, f.id, st.regions[sel].owner); if (pc) pl.textContent = pactText(pc); else renderSel(true); }
}
let lastAtkT = -1e9;   // 実時間（ミリ秒）。ゲーム内時刻だと、2回目のゲームで前の時刻が残って攻撃できなくなる
function doAttack(rid) {
  if (performance.now() - lastAtkT < 600) return;   // 連打で兵が出すぎないように
  const o = st.regions[rid].owner, before = me().troops;
  const a = Fr.attackFaction(st, st.player, o, ratio, rid);
  if (a) { lastAtkT = performance.now(); toast(`⚔ ${kfmt(before - me().troops)}で${o === Fr.FUKAI ? Fr.fkNameOf(st, rid) : st.factions[o].short}へ攻撃（合計${kfmt(a.troops)}）`); } else toast('攻撃できません（兵が足りないか、接していません）');
  renderAtks(); renderSel(true);
}
let toastT = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { el.style.display = 'none'; }, 1800); }
// 敵の攻勢元（v2.35）：進軍中の敵の前線が、この地域から出ているとき、焼けば攻撃隊の兵力がどれだけ消えるか（前線の数で均等に割った分 × 割合。焼け野原になるときだけ。巡航は防衛拠点があると焼けない）
function originHintHTML(rid) {
  if (!st || st.spectator || replay) return '';
  const r = st.regions[rid]; if (!r || r.owner < 0 || r.owner === st.player) return '';
  let share = 0, atMe = false; for (const a of st.attacks) { if (a.att !== r.owner || !a.fronts.length) continue; for (const x of a.fronts) if (x.from === rid) { share += a.troops / a.fronts.length; if (a.def === st.player) atMe = true; } }
  if (share < 1) return '';
  const k = v => Math.round(v / 100) / 10 + 'k';
  return `<div class="small" style="margin-top:4px;color:${atMe ? '#ffb38a' : 'inherit'}">⚔ ${atMe ? 'あなたを攻めている' : '敵の'}攻勢元（焼くと攻撃隊の兵力が消える）：${r.post > 0 ? '巡航は防衛拠点があり焼けない' : '巡航 −' + k(share * ORIGIN_RATE.cruise)}・弾道 −${k(share * ORIGIN_RATE.ballistic)}・戦略核 −${k(share * ORIGIN_RATE.strategic)}</div>`;
}
// 太陽系：選んだ地域から出る星の間の航路。いまの所要時間と、これからいちばん近づく時刻（そのときの所要時間）
function spaceRoutesHTML(sel) {
  const out = [], mm = s => `${Math.floor(s / 60)}分${String(Math.round(s % 60)).padStart(2, '0')}秒`;
  for (const l of J.lanes) {
    if (l[2] !== 2 || (l[0] !== sel && l[1] !== sel)) continue;
    const b = l[0] === sel ? l[1] : l[0], eta = Fr.laneEta(st, sel, b);
    if (Fr.spaceSunBlocked(st, sel, b)) { const nx = Fr.spaceSunNext(st, sel, b); out.push(`<div>☀ ${esc(J.provs[b].name)}（${esc(J.prefs[J.provs[b].pref - 1].short)}）　<b>太陽に遮られて通れない</b>${nx ? `（あと${mm(nx - st.t)}で通れる）` : ''}</div>`); continue; }
    const nr = Fr.spaceNear(st, sel, b), dt = nr.t - st.t;
    out.push(`<div>🚀 ${esc(J.provs[b].name)}（${esc(J.prefs[J.provs[b].pref - 1].short)}）　いま<b>${mm(eta)}</b>・守り×${Fr.spaceLaneDefOf(st, sel, b).toFixed(1)}${dt > 20 ? `・最短 ${mm(nr.eta)}（${Math.round(dt / 60)}分後）` : '・いま最短に近い'}</div>`);
  }
  return out.length ? `<div class="small dim" style="margin-top:4px">星の間の航路（兵が着くまで）：${out.join('')}</div>` : '';
}
