// 試作版（/preview/）だけで読み込む。本番には入らない。
// 1. 保存データを本番と分ける：localStorage のキーを "preview-retto:" 付きに読み替える。
//    初めて開いたときだけ、本番の保存データ（列島フロントのキー）を写して続きから試せるようにする。
//    （github.io の同じ場所にある異界戦線の試作版は "preview:" を使うので、名前を変えて混ざらないようにしている）
// 2. 画面の左下に「試作版」と版の目印を出す。
(function () {
  var P = 'preview-retto:', SHA = '__PREVIEW_SHA__';
  // 列島フロントの保存キー：retto_front_save / sekai_front_save / space_front_save / retto_front_meta / front_mode / front_perksel / front_pcolor など
  var OURS = /^(front_|retto_front_|sekai_front_|space_front_)/;
  try {
    var S = Storage.prototype, get = S.getItem, set = S.setItem, rm = S.removeItem, ls = window.localStorage;
    if (get.call(ls, P + '__init') === null) {
      var keys = [];
      for (var i = 0; i < ls.length; i++) keys.push(ls.key(i));
      keys.forEach(function (k) {
        if (k && OURS.test(k) && get.call(ls, P + k) === null) set.call(ls, P + k, get.call(ls, k));
      });
      set.call(ls, P + '__init', String(Date.now()));
    }
    S.getItem = function (k) { return get.call(this, this === ls ? P + k : k); };
    S.setItem = function (k, v) { return set.call(this, this === ls ? P + k : k, v); };
    S.removeItem = function (k) { return rm.call(this, this === ls ? P + k : k); };
  } catch (e) { /* 保存できない環境ではそのまま */ }

  function mark() {
    var d = document.createElement('div');
    d.textContent = '試作版 ' + SHA;
    d.style.cssText = 'position:fixed;left:2px;bottom:calc(2px + env(safe-area-inset-bottom));z-index:99999;font:10px/1.2 sans-serif;color:#ffd479;background:rgba(0,0,0,.55);padding:1px 4px;border-radius:3px;pointer-events:none;opacity:.8';
    document.body.appendChild(d);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark); else mark();
})();
