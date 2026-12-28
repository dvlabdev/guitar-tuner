// Tema chiaro o scuro: segue il telefono finché non lo si sceglie a mano.
// La prima applicazione è nello script in index.html, prima che la pagina si disegni.
import { load, save } from './storage.js';

const KEY = 'theme';
const root = document.documentElement;
const buttons = [...document.querySelectorAll('#theme button')];
const themeColor = document.querySelector('meta[name="theme-color"]');
const system = matchMedia('(prefers-color-scheme: dark)');

/** La barra di stato di Android segue il colore della pagina. */
export function syncThemeColor() {
  themeColor.content = getComputedStyle(document.body).getPropertyValue('--page').trim();
}

function apply(theme) {
  root.dataset.theme = theme;
  for (const button of buttons) button.setAttribute('aria-pressed', button.dataset.choice === theme);
  syncThemeColor();
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    save(KEY, button.dataset.choice);
    apply(button.dataset.choice);
  });
}
system.addEventListener('change', () => {
  if (!load(KEY)) apply(system.matches ? 'dark' : 'light');
});
apply(root.dataset.theme);
