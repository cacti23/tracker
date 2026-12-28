const CACHE = 'tracker-cache-v1';
const ASSETS = ['index.html', 'manifest.json', 'css/hub.css', 'css/notebook.css', 'css/fonts.css', 'js/actions.js', 'js/dates.js', 'js/data.js', 'js/videos.js', 'js/sync.js', 'js/notebook/state.js', 'js/notebook/helpers.js', 'js/notebook/nav.js', 'js/notebook/views.js', 'js/notebook/topic.js', 'js/notebook/notes.js', 'js/notebook/questions.js', 'js/notebook/practice.js', 'js/notebook/quick-practice.js', 'js/notebook/main.js', 'js/back-button.js', 'js/focus-shell.js', 'apps/focus.html', 'apps/focus.css', 'apps/focus-core.js', 'apps/focus.js', 'apps/focus-tick.js', 'icons/focus.svg', 'visuals/visuals.html', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/AtkinsonHyperlegible-Regular.woff2', 'fonts/AtkinsonHyperlegible-Bold.woff2', 'fonts/AtkinsonHyperlegible-Italic.woff2', 'fonts/AtkinsonHyperlegible-BoldItalic.woff2',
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
  // LeetCode problem of the day: always live, so the dashboard never shows yesterday's from the cache
  if (new URL(e.request.url).pathname.startsWith('/potd/')) return
  // Vercel's anonymous page counts: always live, never cached
  if (new URL(e.request.url).pathname.startsWith('/_vercel/')) return;
  // Data JSON (jobs feed, watchlist, funding leads): network first, the cache only offline. A cached
  // feed showed the last visit's jobs, and the 🆕 badges of everything in between were lost.
  if (new URL(e.request.url).pathname.endsWith('.json')) {
    e.respondWith(fetch(e.request).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request)));
    return;
  }
  // 💯 Drill page (sysdesign/my-questions.*): network first, the cache only offline. It needs GitHub to
  // load questions anyway, and the stale-while-revalidate copy kept showing the old labels and no ✨ New
  // flow pill for a whole open after each deploy (Adi, 2026-12-28).
  if (new URL(e.request.url).pathname.startsWith('/sysdesign/my-questions.')) {
    e.respondWith(fetch(e.request).then((res) => {
      if (res && res.status === 200 && !res.redirected) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request)));
    return;
  }
  // HTML/JS: answer from the cache at once and refresh it in the background (stale-while-revalidate).
  // Network-first made every file wait a full trip to the server (~300 ms from India), in waves, so
  // the hub took ~2.7 s to start and each tab ~1 s (measured 2026-12-07). A new deploy now shows on
  // the next open, all files of a page together. First visits and uncached pages still use the network.
  if (e.request.mode === 'navigate' || e.request.url.endsWith('.html') || e.request.url.endsWith('.js')) {
    const net = fetch(e.request).then((res) => {
      if (res && res.status === 200 && !res.redirected) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    });
    const refresh = net.catch(() => {});
    if (e.waitUntil) e.waitUntil(refresh);
    e.respondWith(
      caches.match(e.request).then((hit) => hit || net.catch(() => {
        // The first visit to "/" runs before this worker controls the page, so only the
        // precached index.html is stored, not "/": serve it for a folder URL offline.
        if (!new URL(e.request.url).pathname.endsWith('/')) return undefined;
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
