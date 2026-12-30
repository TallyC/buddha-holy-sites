// 離線與接收更新：
// 1. 第一次打開時，把工具的所有檔案存進手機，之後沒網路也能開，而且打開很快（先用存好的）。
// 2. 資料庫 pilgrim.db 另外存一格（pilgrim-data），換工具版本不會動到它；有新資料時由工具提示你按「更新」。
// 3. 改了工具的程式或畫面，要把下面的 V 改一個新名字（例如 pilgrim-v10），手機才會知道有新版。
const V = 'pilgrim-v10', DATA = 'pilgrim-data';
const FILES = ["./", "app.js", "atlas.js", "favicon.png", "icon-180.png", "icon-192.png", "icon-512.png", "icon.svg", "img/bodhgaya/animesh.jpg", "img/bodhgaya/mucalinda.jpg", "img/bodhgaya/peepal.jpg", "img/bodhgaya/plan.jpg", "img/bodhgaya/vajra.jpg", "img/bodhgaya/walk.jpg", "img/kushinagar/matha.jpg", "img/kushinagar/nirv.jpg", "img/kushinagar/plan.jpg", "img/kushinagar/rama.jpg", "img/kushinagar/stupa.jpg", "img/lumbini/pillar.jpg", "img/lumbini/plan.jpg", "img/lumbini/pond.jpg", "img/lumbini/temple.jpg", "img/lumbini/tilaurakot.jpg", "img/rajgir/jail.jpg", "img/rajgir/jivaka.jpg", "img/rajgir/plan.jpg", "img/rajgir/spa.jpg", "img/rajgir/venu.jpg", "img/rajgir/vulture.jpg", "img/rajgir/wall.jpg", "img/sankasya/bahirkot.jpg", "img/sankasya/elephant.jpg", "img/sankasya/plan.jpg", "img/sankasya/shrine.jpg", "img/sankasya/site.jpg", "img/sarnath/chaukhandi.jpg", "img/sarnath/dhamek.jpg", "img/sarnath/dharma.jpg", "img/sarnath/lion.jpg", "img/sarnath/monast.jpg", "img/sarnath/pillar.jpg", "img/sarnath/plan.jpg", "img/shravasti/ananda.jpg", "img/shravasti/anath.jpg", "img/shravasti/angulimala.jpg", "img/shravasti/jetavana.jpg", "img/shravasti/mula.jpg", "img/shravasti/plan.jpg", "img/vaishali/kolstupa.jpg", "img/vaishali/kuta.jpg", "img/vaishali/peace.jpg", "img/vaishali/pillar.jpg", "img/vaishali/plan.jpg", "img/vaishali/pond.jpg", "img/vaishali/relic.jpg", "index.html", "lib/sql-asm.js", "lib/sql-wasm.js", "lib/sql-wasm.wasm", "lib/sql.js-LICENSE", "manifest.webmanifest", "style.css"];
const DB = new URL('data/pilgrim.db', self.location).href;
self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))),
    caches.open(DATA).then(async c => { if (!(await c.match(DB))) await c.add(DB); }),
  ]));
  // 第一次安裝直接生效；之後的新版要等你按「更新」（見 message）
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== DATA).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('fresh')) return; // ?fresh= 一律直接上網
  if (u.origin + u.pathname === DB) {
    e.respondWith(caches.open(DATA).then(c => c.match(DB).then(r => r || fetch(req).then(n => { if (n.ok) c.put(DB, n.clone()); return n; }))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req).then(n => {
    if (n.ok) { const c = n.clone(); caches.open(V).then(x => x.put(req, c)); }
    return n;
  }).catch(() => req.mode === 'navigate' ? caches.match('./') : Response.error())));
});
