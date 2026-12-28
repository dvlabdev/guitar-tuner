// L'app viene servita sempre da una sola copia locale completa. Mescolare file di
// versioni diverse la rompe, e la cache HTTP di GitHub Pages (10 minuti) lo farebbe.
// Dopo ogni modifica ai file elencati: npm run stamp
const VERSION = '497132dd99';
const PREFIX = 'guitar-tuner-';
const CACHE = PREFIX + VERSION;
const LEGACY = ['guitar-tuner-v1', 'guitar-tuner-v2']; // versioni che mescolavano i file
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'js/main.js', 'js/audio.js', 'js/capo.js', 'js/custom.js', 'js/dial.js', 'js/editor.js', 'js/fan.js', 'js/intonation.js', 'js/level.js', 'js/panel.js', 'js/pitch.js', 'js/settings.js', 'js/storage.js', 'js/tone.js', 'js/tuning.js', 'js/tunings.js', 'js/theme.js', 'js/ui.js', 'js/update.js',
  'icons/favicon.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

const FONT_HOSTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

// Salva il foglio di stile dei caratteri e i soli file dell'alfabeto latino.
async function cacheFonts(cache) {
  const html = await (await cache.match('./')).text();
  const url = html.match(/https:\/\/fonts\.googleapis\.com\/css2[^"]+/)[0].replaceAll('&amp;', '&');
  const response = await fetch(url);
  if (!response.ok) return;
  const css = await response.clone().text();
  await cache.put(url, response);
  const files = [...css.matchAll(/\/\* latin \*\/[^}]*url\(([^)]+)\)/g)].map((m) => m[1]);
  await cache.addAll([...new Set(files)]);
}

const hasLegacy = async () => (await caches.keys()).some((key) => LEGACY.includes(key));

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 'reload' salta la cache HTTP: tutti i file vengono dalla stessa pubblicazione.
    await cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })));
    // I caratteri sono facoltativi: senza, l'app usa quelli di sistema.
    await cacheFonts(cache).catch(() => {});
    if (await hasLegacy()) await self.skipWaiting();
  })());
});

// La pagina lo chiede quando ha finito di caricare i propri file.
self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const rescue = await hasLegacy();
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
    if (!rescue) return;
    // Ricarica le pagine rimaste bloccate con file di versioni diverse.
    // Senza attendere: la navigazione aspetta a sua volta la fine di questa attivazione.
    for (const client of await self.clients.matchAll({ type: 'window' })) {
      client.navigate(client.url).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const { origin } = new URL(request.url);
  if (origin !== location.origin && !FONT_HOSTS.includes(origin)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? './' : request;
    return (await cache.match(key, { ignoreSearch: origin === location.origin, ignoreVary: true })) ?? fetch(request);
  })());
});
