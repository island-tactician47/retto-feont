// 列島フロント（画面）：画面の共通部品（状態・書式・設定の読み込み）
'use strict';
const Fr = window.Front, J = window.JAPAN;
const $ = q => document.querySelector(q);
const cv = $('#cv'), ctx = cv.getContext('2d');
const SAVE_KEY = J.space ? 'space_front_save' : J.world ? 'sekai_front_save' : 'retto_front_save';
const TITLE = J.space ? '太陽系フロント' : J.world ? '世界フロント' : '列島フロント';
const fmt = n => Math.round(n).toLocaleString();
// 地域カードの人口：1億（9999.5万）以上は億、1万以上は万（1桁）、それ未満は人。以前は万だけで、太陽系で「10000万」になっていた（v2.35）
const popCardF = n => n >= 99995000 ? (n / 1e8).toFixed(2).replace(/\.?0+$/, '') + '億' : n >= 1e4 ? (n / 1e4).toFixed(1) + '万' : Math.round(n) + '人';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isNarrow = () => window.innerWidth <= 820;
let st = null, sel = null, ratio = 0.3, speed = 1, paused = false;
const view = { ox: 0, oy: 0, sc: 1 };
let setup = { map: J.space ? 'space' : J.world ? 'world' : 'all', playerKey: J.space ? 'wEAR' : J.world ? 'wJPN' : 'p13', korea: false, sakhalin: false, china: false, taiwan: false, difficulty: 'normal', spectator: false, noPact: false, perks: {} };
// 引き継ぎ：戦歴ポイントと解放した周回ボーナス、戦歴
const META_KEY = 'retto_front_meta';
// 旧版の「周回ボーナス」を解放していた場合は、そのポイントを払い戻して新しい強化項目に使えるようにする
const OLD_ITEM_COST = { troops: 80, gold: 80, capital: 120, harbor: 100, fort: 150, drill: 200, trade: 200 };
let meta = (() => { try { const m = JSON.parse(localStorage.getItem(META_KEY) || 'null'); if (m) { const r = { points: m.points || 0, perks: m.perks || {}, history: m.history || [], trophies: m.trophies || {}, trophiesExt: m.trophiesExt || {}, extStars: m.extStars || {}, daily: m.daily || null }; if (Array.isArray(m.unlocked) && m.unlocked.length) r.points += m.unlocked.reduce((a, k) => a + (OLD_ITEM_COST[k] || 0), 0); return r; } } catch (e) {} return { points: 0, perks: {}, history: [], trophies: {}, trophiesExt: {}, extStars: {}, daily: null }; })();
const perkMaxOf = k => meta.perks[k] || 0;
// 引き継ぎ要素の「選んだレベル」は端末に保存して、日本列島⇔全世界の切り替え（読み込み直し）やアプリの再起動でも保つ
const PERKSEL_KEY = 'front_perksel';
try { const ps = JSON.parse(localStorage.getItem(PERKSEL_KEY) || 'null'); if (ps && typeof ps === 'object') for (const k in ps) if (Fr.PERKS[k]) setup.perks[k] = Math.max(0, Math.min(+ps[k] || 0, perkMaxOf(k))); } catch (e) {}
// 自国の色（v2.29）：選んだ色は端末に保存（空なら従来の青）
const PCOLOR_KEY = 'front_pcolor';
try { const c = localStorage.getItem(PCOLOR_KEY); if (/^#[0-9a-f]{6}$/i.test(c || '')) setup.playerColor = c; } catch (e) {}
const savePColor = () => { try { if (setup.playerColor) localStorage.setItem(PCOLOR_KEY, setup.playerColor); else localStorage.removeItem(PCOLOR_KEY); } catch (e) {} };
const savePerkSel = () => { try { localStorage.setItem(PERKSEL_KEY, JSON.stringify(setup.perks)); } catch (e) {} };
// トロフィー：勝った勢力ごとに、いちばん難しい難しさを記録（🥉やさしい・🥈ふつう・🥇むずかしい・🏆超難、延長戦も勝てば⭐）
const DIFF_ORDER = ['easy', 'normal', 'hard', 'veryhard'], TROPHY = ['🥉', '🥈', '🥇', '🏆'];
const scOn = o => !!o.scenario && !(J.world && (o.vsFukai || o.mwar || o.mu || o.atl)) && (J.space ? o.scenario === 'frontline' : J.world ? (o.scenario === 'continents' ? ((o.map || 'world') !== 'eurasia' && (J.maps.find(m => m[0] === (o.map || 'world')) || [0, 0, []])[2].length >= 2) : !!Fr.WORLD_SC[o.scenario] && (o.map || 'world') === 'world') : (o.map || 'all') === 'all');   // v2.21：世界地図のシナリオは全世界マップだけ   // シナリオが効いているか
const scTag = o => (J.world && (o.muExt || o.atExt) ? ':' + (o.muExt ? 'ムー' : '') + (o.muExt && o.atExt ? '＆' : '') + (o.atExt ? 'アトランティス' : '') + '拡張' : '') + (J.world && o.vsFukai ? ':VS腐海' : J.world && o.mu && o.atl ? ':VS二正面' : J.world && o.atl ? ':VSアトランティス' : J.world && o.mu ? ':VSムー' : J.world && o.mwar ? ':ミサイル合戦:同盟' : '') + (scOn(o) ? ':' + o.scenario + (J.world && o.wsHist && Fr.WORLD_SC[o.scenario] && !Fr.WORLD_SC[o.scenario].hist ? ':史実' : '') + (J.world && Fr.WORLD_SC[o.scenario] && Fr.WORLD_SC[o.scenario].hist ? ':同盟' : '') : '');   // v2.29：冷戦・第二次世界大戦・ミサイル合戦は同盟方式（国ごとの勢力）なので、以前の記録と分ける   // シナリオの記録の区別（世界のシナリオは、バランスと史実を別に記録）
const trophyKey = (o, key) => (o.map || 'all') + scTag(o) + '|' + key;
function trophyOf(o, key) { const r = meta.trophies[trophyKey(o, key)]; return r == null ? '' : TROPHY[r]; }
// 延長戦のクリアはマップ（シナリオ）ごとに1つの★。色はクリアした難しさ（銅・銀・金・超難は水色）
const STAR_COLOR = ['#cd7f32', '#d8dde6', '#ffd23f', '#6fe3ff'];
// 戦歴に載せる「どのマップ・モードか」（v2.30）：例「全世界・第二次世界大戦」「全国＋朝鮮＋中国」「VS腐海・アフリカ」
function whereOf(o, ext) {
  const parts = [];
  if (J.world) {
    const m = J.maps.find(x => x[0] === (o.map || 'world')) || J.maps[0]; parts.push(String(m[1]).replace(/^\S+\s/, ''));
    if (o.vsFukai) parts.push('VS腐海'); else if (o.mu && o.atl) parts.push('VS二正面（ムー＆アトランティス）'); else if (o.atl) parts.push('VSアトランティス'); else if (o.mu) parts.push('VSムー大陸'); else if (o.mwar) parts.push('ミサイル合戦（冷戦）');
    else if (o.scenario === 'continents') parts.push('大陸ごと'); else if (o.muExt || o.atExt) parts.push((o.muExt ? 'ムー' : '') + (o.muExt && o.atExt ? '＆' : '') + (o.atExt ? 'アトランティス' : '') + '入り'); else if (o.scenario && Fr.WORLD_SC[o.scenario]) parts.push(Fr.WORLD_SC[o.scenario].name + (!Fr.WORLD_SC[o.scenario].hist && o.wsHist ? '（史実）' : ''));
  } else {
    parts.push(o.map === 'kanto' ? '関東' : o.map === 'region' ? '地方区分' : '全国');
    if (o.scenario && (o.map || 'all') === 'all' && Fr.SCENARIOS[o.scenario]) parts.push(Fr.SCENARIOS[o.scenario].name);
    else { const a = [o.sakhalin ? '樺太' : '', o.korea ? '朝鮮' : '', o.china ? '中国' : '', o.taiwan ? '台湾' : ''].filter(Boolean); if (a.length) parts[0] += '＋' + a.join('＋'); }
  }
  if (ext) parts.push('延長戦');
  return parts.join('・');
}
const extKey = o => (o.map || 'all') + scTag({ ...o, muExt: false, atExt: false });
const trophyHas = tag => Object.keys(meta.trophies).some(k => k.includes(':' + tag + '|'));   // その名前のモードを（どの難しさでも）クリアしているか
const muUnlocked = () => trophyHas('VSムー') || trophyHas('VS二正面');   // v2.31：ムーを沈めたら、拡張マップ「ムー大陸入り」が解放される（二正面のクリアも、ムーのクリアに数える）
const atlUnlocked = () => trophyHas('VSアトランティス') || trophyHas('VS二正面');   // v2.32：アトランティスを沈めたら、拡張マップ「アトランティス入り」が解放される（ムーとは別々に解放・別々に選べる）
const ancWant = () => ({ mu: muUnlocked(), atl: atlUnlocked() });   // 延長戦で加えてよいもの
// 古い記録（勢力ごとの⭐）をマップごとの★へまとめる
for (const [k, r] of Object.entries(meta.trophiesExt || {})) { const mk = k.split('|')[0]; if (meta.extStars[mk] == null || meta.extStars[mk] < r) meta.extStars[mk] = r; }
function extStar(mk) { const r = meta.extStars[mk]; return r == null ? '' : `<span style="color:${STAR_COLOR[r]}" title="延長戦を${Fr.DIFF[DIFF_ORDER[r]].name}でクリア">★</span>`; }
function giveTrophy() {
  if (!st || st.spectator || !st.over || !st.over.win) return '';
  const k = trophyKey(st.opts, me().key), r = DIFF_ORDER.indexOf(st.diff);
  let msg = '';
  if (r >= 0 && (meta.trophies[k] == null || meta.trophies[k] < r)) { meta.trophies[k] = r; msg = `${TROPHY[r]} トロフィー獲得：${me().name}（${Fr.DIFF[st.diff].name}）`; }
  const mk = extKey(st.opts);
  if (st.extended && r >= 0 && (meta.extStars[mk] == null || meta.extStars[mk] < r)) { meta.extStars[mk] = r; msg += (msg ? '　' : '') + `★ 延長戦を${Fr.DIFF[st.diff].name}でクリア`; }
  saveMeta(); return msg;
}
const mapMulOf = () => J.space ? Fr.WORLD_MAPMUL.world + 1 : J.world ? (Fr.WORLD_MAPMUL[setup.map] || 1) : setup.map === 'kanto' || setup.map === 'region' ? 0.5 : Math.round(((setup.china ? 1.5 : setup.korea && setup.sakhalin ? 1.25 : setup.korea ? 1.2 : setup.sakhalin ? 1.1 : 1) + (setup.taiwan ? 0.1 : 0)) * 100) / 100;   // v2.43：台湾は＋0.1
const facMulCache = {};
function facMulFor(key) {
  const k = (setup.map === 'kanto' ? 'k:' : setup.map === 'region' ? 'r:' : '') + key;
  if (J.world) {   // 世界地図：そのマップの国力の中央値との比から（マップごとに1回だけ計算）
    const ck = 'w|' + setup.map + scTag(setup) + (J.space ? ':' + (setup.scenario || '') : '');
    if (!facMulCache[ck]) { const t = Fr.newGame(J, { map: setup.map, scenario: setup.scenario, spectator: true, perks: {} }); facMulCache[ck] = {}; t.factions.forEach((f, i) => { facMulCache[ck][f.key] = Fr.factionMul(t, i); }); }
    return facMulCache[ck][key] ?? 1;
  }
  if (Fr.FACTION_MUL[k] != null) return Fr.FACTION_MUL[k];
  if (!key.startsWith('s:')) return null;
  if (facMulCache[key] == null) { const t = Fr.newGame(J, { ...setup, spectator: true, perks: {} }); const i = t.factions.findIndex(f => f.key === key); facMulCache[key] = i >= 0 ? Fr.factionMul(t, i) : 1; }
  return facMulCache[key];
}
const facMulOf = () => facMulFor(setup.playerKey) ?? 1;
const perkBonusOf = () => { let u = 0; for (const k in setup.perks) u += Math.min(setup.perks[k] || 0, perkMaxOf(k)); return Math.max(1, 1.5 / (1 + u * 0.01)); };
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) {} }
// 今のゲームのポイントを加算（何度呼んでも差分だけ）
function awardPoints() {
  if (!st || st.spectator) return 0;
  const total = Fr.score(st), add = Math.max(0, total - (st.awarded || 0));
  st.awarded = total; meta.points += add;
  const f = me(), entry = { id: st.gid || (st.gid = Date.now()), date: new Date().toLocaleDateString('ja-JP'), faction: f.short, peak: Math.max(f.peak, Fr.regionsOf(st, f.id).length),
    result: st.over ? (st.over.win ? '勝利' : '滅亡') : '途中で終了', time: mmss(st.t), points: total, items: Object.entries(st.perks || {}).map(([k, v]) => `${Fr.PERKS[k].name}Lv${v}`), diff: (Fr.DIFF[st.diff] || Fr.DIFF.normal).name, where: whereOf(st.opts || {}, !!st.extended) + (st.daily ? '・📅今日の挑戦' : '') };
  const i = meta.history.findIndex(h => h.id === entry.id); if (i >= 0) meta.history[i] = entry; else meta.history.unshift(entry);
  if (meta.history.length > 50) meta.history.length = 50;
  saveMeta(); return add;
}

