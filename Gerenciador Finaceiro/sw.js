// Service Worker: guarda os arquivos do app para abrir sem internet.
// Os dados financeiros ficam no localStorage do aparelho, então continuam disponíveis offline.
// Se mudar os arquivos do app, aumente o número da versão (mf-v1 vira mf-v2) para forçar a atualização.
const CACHE = 'mf-v1';
const ARQUIVOS = ['./', 'styles.css', 'script.js', 'extras.js', 'manifest.json',
    'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)));
    self.skipWaiting();
});

self.addEventListener('activate', e => {
    e.waitUntil(caches.keys()
        .then(chaves => Promise.all(chaves.filter(k => k !== CACHE).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET') return;
    const url = new URL(e.request.url);
    const fonte = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
    if (url.origin !== location.origin && !fonte) return;

    const buscar = () => fetch(e.request).then(r => {
        if ((r.ok && !r.redirected) || r.type === 'opaque') {
            const copia = r.clone();
            caches.open(CACHE).then(c => c.put(e.request, copia));
        }
        return r;
    });

    if (fonte) { // fontes: usa a guardada, se houver
        e.respondWith(caches.match(e.request).then(c => c || buscar()));
        return;
    }
    // arquivos do app: tenta a internet primeiro (sempre a versão nova); sem internet, usa a guardada
    e.respondWith(buscar().catch(() => caches.match(e.request).then(c =>
        c || (e.request.mode === 'navigate' ? caches.match('./') : Response.error()))));
});
