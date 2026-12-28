// Capotasto: si sceglie il tasto su un manico disegnato.
import { setupPanel } from './panel.js';
import { CAPO_FRETS } from './tuning.js';

const $ = (id) => document.getElementById(id);
const dialog = $('capo');
const opener = $('openCapo');

const buttons = Array.from({ length: CAPO_FRETS + 1 }, (_, fret) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = fret || 'Off';
  button.setAttribute('aria-label', fret ? `Fret ${fret}` : 'No capo');
  return button;
});
$('frets').append(...buttons);
setupPanel(dialog, opener);

export const onCapo = (handler) => $('frets').addEventListener('click', (event) => {
  const fret = buttons.indexOf(event.target.closest('button'));
  if (fret < 0) return;
  dialog.close();
  handler(fret);
});

export function showCapo(fret) {
  buttons.forEach((button, i) => button.setAttribute('aria-pressed', i === fret));
  opener.classList.toggle('on', fret > 0);
  opener.setAttribute('aria-label', fret ? `Capo, fret ${fret}` : 'Capo');
  $('capoFret').textContent = fret || '';
}
