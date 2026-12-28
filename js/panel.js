// Pannelli dal basso: si chiudono con la X, toccando fuori o con Indietro.
const VERSION_PREFIX = 'guitar-tuner-'; // come in sw.js
const $ = (id) => document.getElementById(id);

export function setupPanel(dialog, opener, onOpen = () => {}) {
  opener.addEventListener('click', () => {
    onOpen();
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close(); // lo sfondo, non il pannello
  });
}

// La versione installata è quella della copia locale; senza copia non si mostra.
async function showVersion() {
  const keys = 'caches' in window ? await caches.keys() : [];
  const key = keys.find((name) => name.startsWith(VERSION_PREFIX));
  $('version').textContent = key ? `Version ${key.slice(VERSION_PREFIX.length)}` : '';
}

setupPanel($('about'), $('openAbout'), () => showVersion().catch(() => {}));
