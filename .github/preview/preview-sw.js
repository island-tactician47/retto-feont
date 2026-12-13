// 試作版（/preview/）専用の service worker。本番の sw.js の代わりに置く。
// ・いつも最新を取りに行き（ネット優先）、つながらないときだけ手元の写しを使う
// ・写しは "retto-preview" という名前の置き場だけを使い、本番の置き場には触らない
// ・ここに置くことで、本番の service worker が試作版のページを古いまま出すのを防ぐ
const STORE = 'retto-preview';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(STORE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.open(STORE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || Response.error()))
  );
});
