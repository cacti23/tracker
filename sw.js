const CACHE = 'tracker-cache-v1';
const ASSETS = ['index.html', 'manifest.json', 'css/hub.css', 'css/notebook.css', 'css/fonts.css', 'js/actions.js', 'js/dates.js', 'js/data.js', 'js/sync.js', 'js/notebook/state.js', 'js/notebook/helpers.js', 'js/notebook/nav.js', 'js/notebook/views.js', 'js/notebook/topic.js', 'js/notebook/notes.js', 'js/notebook/questions.js', 'js/notebook/practice.js', 'js/notebook/quick-practice.js', 'js/notebook/main.js', 'js/back-button.js', 'js/focus-shell.js', 'apps/focus.html', 'apps/focus.css', 'apps/focus-core.js', 'apps/focus.js', 'apps/focus-tick.js', 'icons/focus.svg', 'visuals/visuals.html', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/AtkinsonHyperlegible-Regular.woff2', 'fonts/AtkinsonHyperlegible-Bold.woff2', 'fonts/AtkinsonHyperlegible-Italic.woff2', 'fonts/AtkinsonHyperlegible-BoldItalic.woff2',
  // Self-hosted libraries (vendor/): precached so the very first offline open still has Bootstrap and Prism.
  'vendor/bootstrap/css/bootstrap.min.css', 'vendor/bootstrap/js/bootstrap.bundle.min.js', 'vendor/prism/prism.min.js',
  'vendor/prism/plugins/autoloader/prism-autoloader.min.js', 'vendor/prism/themes/prism-tomorrow.min.css'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  // CacheStorage is shared by every service worker on this origin: only drop our own old versions.
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('tracker-cache-') && k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // network-first for the GitHub sync API, cache-first for the app shell
  if (e.request.url.includes('api.github.com') || e.request.url.includes('gist.githubusercontent.com')) return;
  // our own serverless functions (GitHub sign-in): always live, never cached
  if (new URL(e.request.url).pathname.startsWith('/api/')) return;
  // Vercel's anonymous page counts: always live, never cached
  if (new URL(e.request.url).pathname.startsWith('/_vercel/')) return;
  // HTML/JS: network-first so new deploys show immediately; cache is the offline fallback
  if (e.request.mode === 'navigate' || e.request.url.endsWith('.html') || e.request.url.endsWith('.js')) {
    // A slow network (a busy deploy, bad signal) must not freeze an embedded page: after 4 s, show the
    // cached copy if there is one. The network answer still lands in the cache for next time.
    const net = fetch(e.request).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    });
    const slow = new Promise((resolve) => setTimeout(() => caches.match(e.request).then((hit) => hit ? resolve(hit) : net.then(resolve, () => resolve(undefined))), 4000));
    e.respondWith(
      Promise.race([net, slow]).then((r) => r || net).catch(() => caches.match(e.request).then((hit) => {
        // The first visit to "/" runs before this worker controls the page, so only the
        // precached index.html is stored, not "/": serve it for a folder URL offline.
        if (hit || !new URL(e.request.url).pathname.endsWith('/')) return hit;
        return caches.match(new URL('index.html', e.request.url).href);
      }))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const fetchPromise = fetch(e.request).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
