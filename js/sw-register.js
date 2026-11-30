// オフライン用（https で開いたときだけ Service Worker を登録する）
if('serviceWorker' in navigator && location.protocol==='https:'){navigator.serviceWorker.register('sw.js').catch(function(){});}
