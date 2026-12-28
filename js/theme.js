// Tema chiaro o scuro: segue il telefono finché non lo si sceglie a mano.
// La prima applicazione è nello script in index.html, prima che la pagina si disegni.
import { load, save } from './storage.js';

const KEY = 'theme';
const root = document.documentElement;
const button = document.getElementById('theme');
const themeColor = document.querySelector('meta[name="theme-color"]');
const system = matchMedia('(prefers-color-scheme: dark)');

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
  save(KEY, theme);
  apply(theme);
});
system.addEventListener('change', () => {
  if (!load(KEY)) apply(system.matches ? 'dark' : 'light');
});
apply(root.dataset.theme);
