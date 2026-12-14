// 列島フロント（画面）：結果の画面の「📈 勢力の推移」（v2.44）
// リプレイの記録（st.rep の o0 と ev）から、各勢力が持っていた地域の割合を時間ごとに数え、線グラフにする。
// 描くのは自分（太線）と、いちばん広く取った勢力から順に合わせて5本まで。腐海が広がった試合は腐海の線も足す。
// 記録を読むだけで、試合の中身は変えない
'use strict';
const CHART = { n: 72, lines: 5, w: 320, h: 140, pad: { l: 30, r: 8, t: 8, b: 18 } };
// 記録から推移を数える：{ T, xs:[時刻], rows: Map(持ち主 → [割合]) }
function chartSeries() {
  const R = st && st.rep; if (!R || !R.o0 || !R.ev) return null;
  const T = st.over ? st.over.t : st.t; if (!(T > 5)) return null;
  const own = R.o0.slice(), ev = R.ev, cnt = new Map();
  let live = 0;
  const add = (o, d) => { if (o === -2) { live += d; return; } if (o >= 0 || o === Fr.FUKAI) cnt.set(o, (cnt.get(o) || 0) + d); };
  for (const o of own) if (o !== -2) { live++; add(o, 1); }
  const xs = [], rows = new Map(), snap = () => { const L = Math.max(1, live); for (const [o, n] of cnt) { if (!rows.has(o)) rows.set(o, new Array(xs.length - 1).fill(0)); } for (const [o, a] of rows) a.push((cnt.get(o) || 0) / L); };
  let k = 0;
  for (let i = 0; i <= CHART.n; i++) {
    const t = T * i / CHART.n;
    while (k + 2 < ev.length && (ev[k] <= t || i === CHART.n)) {   // 最後の点は残りの記録を全部（記録の時刻は0.1秒に丸めてあり、終わりの時刻を少し越えることがある）
      const rid = ev[k + 1], o = ev[k + 2]; k += 3;
      if (!(rid >= 0)) continue;
      while (own.length <= rid) own.push(-2);   // 延長戦などで増えた地域
      const was = own[rid]; if (was === o) continue;
      if (was === -2) live++; else add(was, -1);
      if (o === -2) live--; else add(o, 1);
      own[rid] = o;
    }
    xs.push(t); snap();
  }
  return { T, xs, rows };
}
// 描く線を選ぶ：自分を先頭に、最大の割合が大きい順で合わせて5本。腐海は5%を超えたら別に足す
function chartPick(S) {
  const peak = o => Math.max(...S.rows.get(o)), mine = st.spectator ? null : st.player;
  const fs = [...S.rows.keys()].filter(o => o >= 0 && st.factions[o] && o !== mine && peak(o) > 0).sort((a, b) => peak(b) - peak(a));
  const out = (mine != null && S.rows.has(mine) ? [mine] : []).concat(fs).slice(0, CHART.lines);
  if (S.rows.has(Fr.FUKAI) && peak(Fr.FUKAI) > 0.05) out.push(Fr.FUKAI);
  return out;
}
const chartName = o => o === Fr.FUKAI ? '腐海' : (st.factions[o].short || st.factions[o].name);
const chartColor = o => o === Fr.FUKAI ? '#9b5de5' : /^#[0-9a-f]{3,8}$/i.test(st.factions[o].color || '') ? st.factions[o].color : '#aaa';
// 結果の画面に入れる HTML（記録がない・短すぎるときは空）
function overChart() {
  let S; try { S = chartSeries(); } catch (e) { return ''; }
  if (!S) return '';
  const ids = chartPick(S); if (!ids.length) return '';
  const { w, h, pad } = CHART, iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const top = Math.min(1, Math.max(0.1, Math.ceil(Math.max(...ids.map(o => Math.max(...S.rows.get(o)))) * 10 - 1e-9) / 10));   // 縦軸の上限（10%きざみ）
  const X = t => (pad.l + iw * t / S.T).toFixed(1), Y = v => (pad.t + ih * (1 - v / top)).toFixed(1);
  let g = '';
  for (let q = 0; q <= 2; q++) { const v = top * q / 2, y = Y(v); g += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${y}" y2="${y}" stroke="#ffffff" stroke-opacity="${q ? 0.08 : 0.25}"/><text x="${pad.l - 4}" y="${(+y + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#9aa3b2">${Math.round(v * 100)}%</text>`; }
  const ticks = S.T >= 600 ? 5 : 4;
  for (let q = 0; q <= ticks; q++) { const t = S.T * q / ticks; g += `<text x="${X(t)}" y="${h - 4}" text-anchor="${q === 0 ? 'start' : q === ticks ? 'end' : 'middle'}" font-size="9" fill="#9aa3b2">${mmss(t)}</text>`; }
  const mine = st.spectator ? null : st.player;
  const lines = ids.slice().reverse().map(o => {   // 自分を最後（いちばん上）に描く
    const a = S.rows.get(o), pts = a.map((v, i) => `${X(S.xs[i])},${Y(v)}`).join(' ');
    return `<polyline points="${pts}" fill="none" stroke="${chartColor(o)}" stroke-width="${o === mine ? 2.6 : 1.4}" stroke-linejoin="round" stroke-opacity="${o === mine ? 1 : 0.85}"${o === Fr.FUKAI ? ' stroke-dasharray="4 3"' : ''}/>`;
  }).join('');
  const legend = ids.map(o => { const a = S.rows.get(o), last = a[a.length - 1], pk = Math.max(...a); return `<span style="white-space:nowrap;margin-right:10px"><span style="display:inline-block;width:10px;height:${o === mine ? 4 : 2}px;background:${chartColor(o)};vertical-align:middle;margin-right:4px"></span>${o === mine ? '<b>' : ''}${esc(chartName(o))}${o === mine ? '</b>' : ''} ${Math.round(last * 100)}%<span class="dim">（最大${Math.round(pk * 100)}%）</span></span>`; }).join(' ');
  return `<div class="chart"><p class="small" style="margin:8px 0 2px">📈 勢力の推移（持っていた地域の割合）</p><svg viewBox="0 0 ${w} ${h}" width="100%" style="max-width:520px;display:block" role="img" aria-label="勢力の推移">${g}${lines}</svg><p class="small" style="margin:2px 0 0;line-height:1.7">${legend}</p></div>`;
}
