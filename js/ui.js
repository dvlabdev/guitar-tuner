import { syncThemeColor } from './theme.js';
import { IN_TUNE_ZONE, REFERENCE, TUNINGS, scalePosition } from './tuning.js';

const TICKS = [0, 10, 20, 30, 40, 50];
const CHECK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>';
// Solo per lo screen reader: a schermo parla la grafica.
const SPOKEN = { flat: 'too low', sharp: 'too high', ok: 'almost there', tuned: 'in tune' };

const ACCIDENTALS = {
  '': { icon: '', spoken: '' },
  '♭': { icon: '<svg class="accidental" viewBox="0 0 24 24"><path d="M8 3v17c4-2 8-5 8-8.5 0-3-4.5-3.5-8 0"/></svg>', spoken: ' flat' },
  '♯': { icon: '<svg class="accidental" viewBox="0 0 24 24"><path d="M9 4v17M15 3v17M5.5 10l13-3M5.5 17l13-3"/></svg>', spoken: ' sharp' },
};
const noteMarkup = ({ letter, accidental }) => `<span class="letter">${letter}${ACCIDENTALS[accidental].icon}</span>`;
const noteName = ({ letter, accidental, octave }) => `${letter}${ACCIDENTALS[accidental].spoken} ${octave}`;

const $ = (id) => document.getElementById(id);
const el = Object.fromEntries(
  ['message', 'start', 'startTone', 'stop', 'note', 'scale', 'zone', 'gap', 'needle', 'strings', 'spoken', 'tone', 'tuning', 'tuningName', 'reference', 'referenceName'].map((id) => [id, $(id)])
);

const halfZone = scalePosition(IN_TUNE_ZONE) * 50;
el.zone.style.left = el.zone.style.right = `${50 - halfZone}%`;
for (const cents of TICKS.flatMap((c) => (c ? [-c, c] : [c]))) {
  const tick = document.createElement('div');
  tick.className = cents % 50 === 0 ? 'tick major' : 'tick';
  tick.style.left = `${50 + scalePosition(cents) * 50}%`;
  el.scale.append(tick);
}

for (const { id, name, strings } of TUNINGS) {
  const notes = strings.map((s) => s.letter + s.accidental).join(' ');
  el.tuning.append(new Option(`${name}  (${notes})`, id));
}

const REFERENCE_NAMES = { 415: ' (baroque)', 440: ' (standard)' };
for (let hz = REFERENCE.min; hz <= REFERENCE.max; hz++) {
  el.reference.append(new Option(`A = ${hz} Hz${REFERENCE_NAMES[hz] ?? ''}`, hz));
}

let strings = []; // corde dell'accordatura mostrata
let shownNote = null;
const buttons = Array.from({ length: 6 }, () => {
  const button = document.createElement('button');
  button.type = 'button';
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
  el.tone.setAttribute('aria-pressed', state === 'tone');
  syncThemeColor();
}

function showNote(string) {
  if (string === shownNote) return;
  shownNote = string;
  el.note.innerHTML = string ? noteMarkup(string) : '';
}

function showStrings({ active, locked, done }) {
  strings.forEach((string, i) => {
    const button = buttons[i];
    const isDone = done.has(string);
    button.classList.toggle('active', string === active);
    button.classList.toggle('done', isDone);
    button.setAttribute('aria-pressed', string === locked);
    button.setAttribute('aria-label', `String ${string.number}, ${noteName(string)}${isDone ? ', tuned' : ''}`);
  });
}

export const onStart = (handler) => el.start.addEventListener('click', handler);
export const onStop = (handler) => el.stop.addEventListener('click', handler);
export function onString(handler) {
  buttons.forEach((button, i) => button.addEventListener('click', () => handler(strings[i])));
}
export function onTone(handler) {
  el.tone.addEventListener('click', handler);
  el.startTone.addEventListener('click', handler);
}
export const onTuning = (handler) => el.tuning.addEventListener('change', () => handler(el.tuning.value));

export const onReference = (handler) => el.reference.addEventListener('change', () => handler(el.reference.value));

export function showReference(hz) {
  el.reference.value = hz;
  el.referenceName.textContent = `${hz} Hz`;
}

export function showTuning(tuning) {
  strings = tuning.strings;
  el.tuning.value = tuning.id;
  el.tuningName.textContent = tuning.name;
  strings.forEach((string, i) => {
    buttons[i].innerHTML = noteMarkup(string) + CHECK;
    buttons[i].style.setProperty('--gauge', `${string.number + 1}px`);
  });
}

export function showStart(message) {
  setState('off');
  setText(el.message, message);
}

export function showListening({ locked, done }) {
  setState('listening');
  showNote(locked);
  setText(el.spoken, locked ? `Locked on ${noteName(locked)}` : 'Play a string');
  showStrings({ active: locked, locked, done });
}

export function showTone({ string, locked, done }) {
  setState('tone');
  showNote(string);
  setText(el.spoken, `Playing ${noteName(string)}`);
  showStrings({ active: string, locked, done });
}

export function showReading({ string, cents, state, locked, done }) {
  setState(state);
  showNote(string);
  setText(el.spoken, `${noteName(string)}, ${SPOKEN[state]}`);
  const position = scalePosition(cents);
  el.needle.style.transform = `translateX(${position * 50}%)`;
  el.gap.style.transform = `scaleX(${position})`;
  showStrings({ active: string, locked, done });
}
