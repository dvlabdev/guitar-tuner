import { STRINGS } from './tuning.js';

const RANGE = 50; // cents ai due estremi della scala
const MESSAGES = { flat: 'Tira la corda', sharp: 'Allenta la corda', ok: 'Accordata' };

const $ = (id) => document.getElementById(id);
const el = Object.fromEntries(
  ['note', 'octave', 'message', 'detail', 'scale', 'needle', 'cents', 'strings', 'toggle'].map((id) => [id, $(id)])
);

for (let c = -RANGE; c <= RANGE; c += 5) {
  const tick = document.createElement('div');
  tick.className = c === 0 ? 'tick center' : c % 25 === 0 ? 'tick major' : 'tick';
  tick.style.left = `${c + RANGE}%`;
  el.scale.append(tick);
}

const stringItems = STRINGS.map((s) => {
  const item = document.createElement('li');
  item.textContent = s.name;
  item.style.setProperty('--gauge', `${s.number + 1}px`);
  el.strings.append(item);
  return item;
});

function setMessage(text) {
  // Evita che lo screen reader ripeta lo stesso messaggio a ogni lettura.
  if (el.message.textContent !== text) el.message.textContent = text;
}

export function onToggle(handler) {
  el.toggle.addEventListener('click', handler);
}

export function showIdle(message, { listening = false } = {}) {
  document.body.dataset.state = listening ? 'listening' : 'off';
  el.note.textContent = '–';
  el.octave.textContent = el.detail.textContent = el.cents.textContent = '';
  el.needle.classList.remove('visible');
  stringItems.forEach((item) => item.classList.remove('active'));
  el.toggle.textContent = listening ? 'Ferma' : 'Attiva microfono';
  el.toggle.classList.toggle('quiet', listening);
  setMessage(message);
}

export function showReading({ string, cents, state, freq, heard }) {
  document.body.dataset.state = state;
  el.note.textContent = string.name;
  el.octave.textContent = string.octave;
  setMessage(MESSAGES[state]);

  const hz = `${freq.toFixed(1).replace('.', ',')} Hz`;
  const sameNote = heard.name === string.name && heard.octave === string.octave;
  el.detail.textContent = sameNote ? hz : `${hz}, ora suona ${heard.name}${heard.octave}`;

  const rounded = Math.round(cents);
  el.cents.textContent = `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${Math.abs(rounded)} cents`;
  el.needle.style.transform = `translateX(${Math.max(-RANGE, Math.min(RANGE, cents))}%)`;
  el.needle.classList.add('visible');
  stringItems.forEach((item, i) => item.classList.toggle('active', STRINGS[i] === string));
}
