// 列島フロント（画面）：今日の挑戦（v2.41）
// 日付で決まる「今日の1戦」（マップ・勢力・ひとひねり）。勝てばその試合の戦歴ポイントが×1.5（その日の1回目のクリアだけ）。
// 連続でクリアした日数を meta.daily に残す（引き継ぎコードにも入る）
'use strict';
const DAILY_MUL = 1.5;
const DAILY_TWISTS = [
  { k: '', name: '' }, { k: '', name: '' }, { k: '', name: '' },
  { k: 'np', name: '🤝 条約なし' },
  { k: 'hard', name: '⚔ CPUむずかしい' },
];
const dayKeyOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const dailyToday = () => dayKeyOf(new Date());
const dailyPrev = k => { const [y, m, d] = k.split('-').map(Number); return dayKeyOf(new Date(y, m - 1, d - 1)); };
// 日付と地図の種類から決まる乱数（同じ日・同じ地図なら、どの端末でも同じ挑戦になる）
function dailyRng(seed) {
  let h = 2166136261; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
let dailyCache = null;
// 今日の挑戦：弱い所から始める勢力を選ぶ（日本＝勢力の倍率1.5以上、世界＝大陸マップで1.5〜6、太陽系＝1以上）
function dailyPick() {
  const key = dailyToday(), mode = J.space ? 'space' : J.world ? 'world' : 'jp';
  if (dailyCache && dailyCache.key === key && dailyCache.mode === mode) return dailyCache;
  const R = dailyRng(key + '|' + mode), pick = a => a[Math.floor(R() * a.length) % a.length];
  let map, cands;
  if (J.space) {
    map = 'space';
    const t = Fr.newGame(J, { map, spectator: true, perks: {} });
    if (st && st.sth) Fr.spaceSetStart(J, st.sth);   // 下見の newGame で星の最初の位置が変わるので、今のゲームの位置に戻す
    cands = t.factions.map((f, i) => ({ key: f.key, short: f.short, mul: Fr.factionMul(t, i) })).filter(c => c.mul >= 1);
  } else if (J.world) {
    map = pick(['europe', 'asia', 'africa', 'namerica', 'samerica'].filter(m => J.maps.some(x => x[0] === m)));
    const t = Fr.newGame(J, { map, spectator: true, perks: {} });
    cands = t.factions.map((f, i) => ({ key: f.key, short: f.short, mul: Fr.factionMul(t, i) })).filter(c => c.mul >= 1.5 && c.mul <= 6);
  } else {
    map = 'all';
    cands = Fr.factionDefs(J, { map }).filter(d => /^p\d+$/.test(d.key)).map(d => ({ key: d.key, short: d.short, mul: Fr.FACTION_MUL[d.key] ?? 1 })).filter(c => c.mul >= 1.5);
  }
  if (!cands.length) return null;
  const f = pick(cands), tw = pick(DAILY_TWISTS);
  const mapName = J.space ? '太陽系' : J.world ? String((J.maps.find(x => x[0] === map) || [0, map])[1]).replace(/^\S+\s/, '') : '全国';
  dailyCache = { key, mode, map, fkey: f.key, short: f.short, fmul: f.mul, twist: tw.k, twistName: tw.name, mapName };
  return dailyCache;
}
const dailyState = () => meta.daily || { last: '', streak: 0, total: 0 };
const dailyDone = () => dailyState().last === dailyToday();
function dailyHtml() {
  let d; try { d = dailyPick(); } catch (e) { return ''; }
  if (!d) return '';
  const s = dailyState(), alive = s.last === d.key || s.last === dailyPrev(d.key);
  const streak = alive && s.streak ? `　🔥 連続${s.streak}日` : '';
  return `<div class="daily"><h4>📅 今日の挑戦<span class="small dim">${streak}${s.total ? `　累計${s.total}回` : ''}</span></h4>
    <div class="small"><b>${esc(d.mapName)}</b>で <b>${esc(d.short)}</b><small>（勢力×${d.fmul}）</small>${d.twistName ? '　' + esc(d.twistName) : ''}</div>
    <div class="small dim">${dailyDone() ? '✅ 今日はクリア済み。また明日、別の挑戦が出ます（遊ぶことはできます。ボーナスはなし）。' : `勝てばこの試合の戦歴ポイントが×${DAILY_MUL}（今日の1回目のクリアだけ）。強化は好きに選べます。日付が変わると挑戦も変わります。`}</div>
    <div class="chips" style="margin-top:4px"><button data-daily="1">📅 この挑戦で始める</button></div></div>`;
}
function startDaily() {
  const d = dailyPick(); if (!d) return;
  Object.assign(setup, { map: d.map, scenario: '', korea: false, sakhalin: false, china: false, taiwan: false, vsFukai: false, mwar: false, mu: false, atl: false, muExt: false, atExt: false, spectator: false, playerKey: d.fkey, difficulty: d.twist === 'hard' ? 'hard' : 'normal', noPact: d.twist === 'np' });
  startNew();
  if (st && !st.spectator && st.factions[st.player].key === d.fkey && !dailyDone()) { st.daily = { key: d.key, mul: DAILY_MUL }; toast(`📅 今日の挑戦：${d.short}で勝てば戦歴ポイント×${DAILY_MUL}。右上の「▶ 開始」で始まります`); }
}
// 勝ったとき：今日の挑戦のクリアを記録（連続日数）。表示する文を返す
function dailyMark() {
  if (!st || st.spectator || !st.daily || !st.over || !st.over.win) return '';
  const s = dailyState(), k = st.daily.key;
  if (s.last === k) return '';
  meta.daily = { last: k, streak: s.last === dailyPrev(k) ? (s.streak || 0) + 1 : 1, total: (s.total || 0) + 1 };
  saveMeta();
  return `📅 今日の挑戦クリア（連続${meta.daily.streak}日）`;
}
