/* Keeps a copy of the app so it opens without internet. Songs live in the
   browser database, not here. Raise the number when you change any file. */
const NAME = 'pissicato-5';
const FILES = ['./', 'index.html', 'css/style.css', 'fonts/inter.woff2', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['util', 'db', 'tags', 'presets', 'themes', 'engine', 'demo', 'library', 'online', 'spotify', 'player', 'transfer', 'ui', 'ui-library', 'ui-discover', 'ui-now', 'ui-sound', 'ui-looks', 'ui-settings', 'app'].map((f) => `js/${f}.js`)];
addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pissicato-') && k !== NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // online music goes straight to the network
  e.respondWith(caches.open(NAME).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
