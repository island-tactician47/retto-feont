// 列島フロント オフライン用 Service Worker
// 新しい版を配るときは VERSION を書き換える（例: v2.17-1 → v2.18-1）。FILES は src/tools/sync_pwa.py が game.html の読み込み一覧から作る
const VERSION = 'v2.43-1';
const CACHE = 'retto-front-' + VERSION;
const FILES = ['./', './index.html', './manifest.json', './icon-180.png', './css/style.css', './data/data-jp.js', './data/data-kanto.js', './data/data-tw.js', './data/data-world.js', './data/data-mu.js', './data/data-atl.js', './data/data-space.js', './data/data-hist.js', './js/boot.js', './js/core/00_config.js', './js/core/01_map.js', './js/core/02_factions.js', './js/core/03_newgame.js', './js/core/04_news_economy.js', './js/core/05_autoinvest.js', './js/core/06_standing.js', './js/core/07_missile.js', './js/core/08_battle.js', './js/core/09_pact.js', './js/core/10_attack_claim.js', './js/core/11_fukai.js', './js/core/12_kaisho.js', './js/core/13_attack_step.js', './js/core/14_cpu.js', './js/core/15_step.js', './js/core/16_extend.js', './js/core/17_mission.js', './js/core/99_export.js', './js/ui/00_base.js', './js/ui/01_shapes.js', './js/ui/02_view.js', './js/ui/03_draw.js', './js/ui/04_panels.js', './js/ui/05_input.js', './js/ui/06_daily.js', './js/ui/06_mission.js', './js/ui/06_dialogs.js', './js/ui/07_help.js', './js/ui/08_loop.js', './js/sw-register.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// 端末に保存した版を優先して即起動、裏で通信できれば最新を取り直す
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || c.match('./index.html');
  }));
});
