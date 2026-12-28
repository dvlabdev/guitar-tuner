// Pannello delle impostazioni: si chiude con la X, toccando fuori o con Indietro.
import { REFERENCE } from './tuning.js';

const $ = (id) => document.getElementById(id);
const dialog = $('settings');
const REPEAT_DELAY_MS = 400;
const REPEAT_MS = 80;

let hz = REFERENCE.standard;
let notify = () => {};

$('openSettings').addEventListener('click', () => dialog.showModal());
$('closeSettings').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close(); // lo sfondo, non il pannello
});

// Un tocco sposta di 1 Hz, tenendo premuto si continua.
function stepper(button, step) {
  let timer = 0;
  let repeated = false;
  const move = () => {
    const next = Math.min(Math.max(hz + step, REFERENCE.min), REFERENCE.max);
    if (next !== hz) notify(next);
  };
  const repeat = () => {
    repeated = true;
    move();
    timer = setTimeout(repeat, REPEAT_MS);
  };
  const release = () => clearTimeout(timer);
  button.addEventListener('pointerdown', () => {
    repeated = false;
    release();
    timer = setTimeout(repeat, REPEAT_DELAY_MS);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, release);
  dialog.addEventListener('close', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    if (!repeated) move();
    repeated = false;
  });
}
stepper($('referenceDown'), -1);
stepper($('referenceUp'), 1);
$('referenceReset').addEventListener('click', () => {
  notify(REFERENCE.standard);
  $('referenceUp').focus(); // il pulsante appena usato scompare
});

export const onReference = (handler) => { notify = handler; };

export function showReference(value) {
  hz = value;
  const custom = hz !== REFERENCE.standard;
  $('reference').textContent = `${hz} Hz`;
  $('referenceReset').hidden = !custom;
  $('referenceDown').disabled = hz === REFERENCE.min;
  $('referenceUp').disabled = hz === REFERENCE.max;
  // Un punto sull'icona ricorda che il La non è quello standard.
  $('openSettings').classList.toggle('custom', custom);
  $('openSettings').setAttribute('aria-label', custom ? `Settings, reference A ${hz} Hz` : 'Settings');
}
