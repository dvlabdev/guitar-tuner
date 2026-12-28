// Tema chiaro o scuro: segue il telefono finché non lo si sceglie a mano.
// La prima applicazione è nello script in index.html, prima che la pagina si disegni.
const KEY = 'theme';
const root = document.documentElement;
const button = document.getElementById('theme');
const themeColor = document.querySelector('meta[name="theme-color"]');
const system = matchMedia('(prefers-color-scheme: dark)');

function saved() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // memoria del sito disattivata
  }
}

/** La barra di stato di Android segue il colore della pagina. */
export function syncThemeColor() {
  themeColor.content = getComputedStyle(document.body).getPropertyValue('--page').trim();
}

function apply(theme) {
  root.dataset.theme = theme;
  button.setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`);
  syncThemeColor();
}

button.addEventListener('click', () => {
  const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // La scelta vale solo per questa visita.
  }
  apply(theme);
});
system.addEventListener('change', () => {
  if (!saved()) apply(system.matches ? 'dark' : 'light');
});
apply(root.dataset.theme);
