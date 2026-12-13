// 起動の準備：読み込みエラーを画面に出す・遊ぶ地図（日本／世界）を選ぶ
window.addEventListener('error',function(e){if(!e.filename&&/^Script error/i.test(e.message||''))return;var d=document.createElement('div');d.onclick=function(){d.remove()};d.style.cssText='position:fixed;left:0;right:0;top:0;z-index:99;background:#400;color:#fff;font:12px sans-serif;padding:8px;white-space:pre-wrap';d.textContent='読み込みエラー：'+(e.message||e)+'\n'+(e.filename||'').slice(-30)+':'+(e.lineno||'')+'\n（タップで閉じる）';document.body&&document.body.appendChild(d);});
(function(){var m='jp';try{m=localStorage.getItem('front_mode')||'jp'}catch(e){}
if(/space/.test(location.hash))m='space';else if(/world/.test(location.hash))m='world';else if(/jp/.test(location.hash))m='jp';
var D={jp:window.DATA_JP,world:window.DATA_WORLD,space:window.DATA_SPACE};if(!D[m])m='jp';window.FRONT_MODE=m;window.JAPAN=D[m];
// 関東マップ（市区町村の区分）の地域を、日本版の地域の最後に足す（data-kanto.js。もとの地域の番号が変わっていれば足さない）
var K=window.DATA_KANTO;if(m==='jp'&&K&&K.base===D.jp.provs.length){D.jp.provs=D.jp.provs.concat(K.provs);D.jp.lanes=D.jp.lanes.concat(K.lanes);D.jp.kanto={caps:K.caps,base:K.base};}
// 台湾の県市（data-tw.js、v2.43）：県市（番号105〜）と地域を、関東の後ろに足す（番号が合わなければ足さない）
var T=window.DATA_TW;if(m==='jp'&&T&&D.jp.kanto&&T.base===D.jp.provs.length&&T.prefs[0].id===D.jp.prefs.length+1){D.jp.prefs=D.jp.prefs.concat(T.prefs);D.jp.provs=D.jp.provs.concat(T.provs);D.jp.lanes=D.jp.lanes.concat(T.lanes);D.jp.tw={base:T.base};}})();
