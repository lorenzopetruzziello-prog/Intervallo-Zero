/* Intervallo Zero service worker: keeps the app working offline.
   Bump VERSION whenever you change a file so phones pick up the new one. */
const VERSION = 'iz-v16';
const SHELL = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'assets/keep-awake.mp4',
  'assets/fonts/barlow-latin-500-normal.woff2', 'assets/fonts/barlow-latin-600-normal.woff2',
  'assets/fonts/barlow-latin-700-normal.woff2', 'assets/fonts/barlow-condensed-latin-700-normal.woff2',
  'assets/fonts/barlow-condensed-latin-800-normal.woff2',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png', 'assets/icons/apple-touch-icon.png'
];
// With a weak signal (pool, gym basement) the app must not hang on a white screen:
// after this long the saved copy is shown, and the network answer still refreshes it.
const NETWORK_WAIT = 3000;

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the phone's HTTP cache, so a new version never stores old files.
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function store(req, res) {
  // Only good answers are kept: a 404 or a server error must never replace a working copy.
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone();
    return caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
  }
  return Promise.resolve();
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Fonts: saved copy first, they never change (and the first screen waits for them).
  if (url.pathname.endsWith('.woff2')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => { store(req, res); return res; }))
    );
    return;
  }

  // Our own files: network first (always fresh when online), saved copy when offline or too slow.
  // cache: 'no-cache' makes the phone check GitHub for a newer file every time
  // instead of trusting its own 10-minute HTTP cache.
  const network = fetch(req, { cache: 'no-cache' }).then((res) => { store(req, res); return res; });
  e.waitUntil(network.then(() => {}, () => {}));
  // The page itself falls back to index.html; a script or a style never gets HTML instead of itself.
  const saved = () => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined));

  e.respondWith(new Promise((resolve) => {
    let answered = false;
    const answer = (res) => { if (!answered && res) { answered = true; resolve(res); } };
    const slow = setTimeout(() => { saved().then(answer); }, NETWORK_WAIT);
    network.then((res) => { clearTimeout(slow); answer(res); }, () => {
      clearTimeout(slow);
      saved().then((hit) => { if (hit) answer(hit); else if (!answered) { answered = true; resolve(Response.error()); } });
    });
  }));
});
