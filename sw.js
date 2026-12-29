/* 離線快取：先回傳手機裡的存檔，再於背景更新，訊號差時不必等待。 */
const CACHE = 'c109-v1';
const PAGE = new URL('./', self.registration.scope).href;
const ICON = new URL('icon.png', self.registration.scope).href;

// 只存完整下載的頁面，避免把斷線時的半截檔案存進去
async function refreshPage(){
  const res = await fetch(PAGE, { cache:'no-cache' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const text = await res.clone().text();
  if (!/<\/html>\s*$/.test(text)) throw new Error('incomplete');
  const cache = await caches.open(CACHE);
  const old = await cache.match(PAGE);
  const oldText = old ? await old.text() : null;
  if (oldText !== text) await cache.put(PAGE, res.clone());
  if (oldText !== null && oldText !== text){
    for (const c of await self.clients.matchAll({ type:'window' })) c.postMessage('c109-updated');
  }
  return res;
}

self.addEventListener('install', e => {
  e.waitUntil(refreshPage().then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('c109-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
    try{ await (await caches.open(CACHE)).add(ICON); }catch(err){}
  })());
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const path = url.origin + url.pathname;
  if (e.request.mode === 'navigate' && (path === PAGE || path === PAGE + 'index.html')){
    const fresh = refreshPage();
    e.waitUntil(fresh.catch(() => {}));
    e.respondWith(caches.open(CACHE).then(c => c.match(PAGE)).then(hit => hit || fresh));
  } else if (path === ICON){
    e.respondWith(caches.match(ICON).then(hit => hit || fetch(e.request)));
  }
});
