import { IN_TUNE_ZONE, STRINGS, scalePosition } from './tuning.js';

const TICKS = [0, 10, 20, 30, 40, 50];
const CHECK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>';
// Solo per lo screen reader: a schermo parla la grafica.
const SPOKEN = { flat: 'flat', sharp: 'sharp', ok: 'almost there', tuned: 'in tune' };

const $ = (id) => document.getElementById(id);
const el = Object.fromEntries(
  ['message', 'start', 'stop', 'note', 'scale', 'zone', 'gap', 'needle', 'strings', 'spoken'].map((id) => [id, $(id)])
);
const themeColor = document.querySelector('meta[name="theme-color"]');

const halfZone = scalePosition(IN_TUNE_ZONE) * 50;
el.zone.style.left = el.zone.style.right = `${50 - halfZone}%`;
for (const cents of TICKS.flatMap((c) => (c ? [-c, c] : [c]))) {
  const tick = document.createElement('div');
  tick.className = cents % 50 === 0 ? 'tick major' : 'tick';
  tick.style.left = `${50 + scalePosition(cents) * 50}%`;
  el.scale.append(tick);
}

const buttons = STRINGS.map((string) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.innerHTML = `<span>${string.name}</span>${CHECK}`;
  button.style.setProperty('--gauge', `${string.number + 1}px`);
  const item = document.createElement('li');
  item.append(button);
  el.strings.append(item);
  return button;
});

function setText(node, text) {
  // Evita che lo screen reader ripeta lo stesso messaggio a ogni lettura.
  if (node.textContent !== text) node.textContent = text;
}

function setState(state) {
  if (document.body.dataset.state === state) return;
  document.body.dataset.state = state;
  // La barra di stato di Android segue il colore della pagina.
  const token = state === 'tuned' ? '--color-success' : '--color-sand';
  themeColor.content = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
}

function showStrings({ active, locked, done }) {
  STRINGS.forEach((string, i) => {
    const button = buttons[i];
    const isDone = done.has(string);
    button.classList.toggle('active', string === active);
    button.classList.toggle('done', isDone);
    button.setAttribute('aria-pressed', string === locked);
    button.setAttribute('aria-label', `String ${string.number}, ${string.name}${string.octave}${isDone ? ', tuned' : ''}`);
  });
}

export const onStart = (handler) => el.start.addEventListener('click', handler);
export const onStop = (handler) => el.stop.addEventListener('click', handler);
export function onString(handler) {
  buttons.forEach((button, i) => button.addEventListener('click', () => handler(STRINGS[i])));
}

export function showStart(message) {
  setState('off');
  setText(el.message, message);
}

export function showListening({ locked, done }) {
  setState('listening');
  setText(el.note, locked?.name ?? '');
  setText(el.spoken, locked ? `Locked on ${locked.name}${locked.octave}` : 'Play a string');
  showStrings({ active: locked, locked, done });
}

export function showReading({ string, cents, state, locked, done }) {
  setState(state);
  setText(el.note, string.name);
  setText(el.spoken, `${string.name}${string.octave} ${SPOKEN[state]}`);
  const position = scalePosition(cents);
  el.needle.style.transform = `translateX(${position * 50}%)`;
  el.gap.style.transform = `scaleX(${position})`;
  showStrings({ active: string, locked, done });
}
