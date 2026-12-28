// Prima la rete, poi la copia locale: sempre aggiornata online, funzionante offline.
const CACHE = 'guitar-tuner-v1';
const PREFIX = 'guitar-tuner-';
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'js/main.js', 'js/audio.js', 'js/pitch.js', 'js/tuning.js', 'js/ui.js',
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

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES);
    // I caratteri sono facoltativi: senza, l'app usa quelli di sistema.
    await cacheFonts(cache).catch(() => {});
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin } = new URL(request.url);
  if (request.method !== 'GET') return;
  if (FONT_HOSTS.includes(origin)) {
    event.respondWith(caches.match(request, { ignoreVary: true }).then((hit) => hit ?? fetch(request)));
    return;
  }
  if (origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) event.waitUntil(cache.put(request, response.clone()));
      return response;
    } catch {
      return (await cache.match(request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
