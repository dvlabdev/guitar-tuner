import { isIntonated } from './intonation.js';
import { syncThemeColor } from './theme.js';
import { CHROMATIC, IN_TUNE_ZONE, REFERENCE, TUNINGS, scalePosition } from './tuning.js';

const TICKS = [0, 10, 20, 30, 40, 50];
const CHECK = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>';
// Solo per lo screen reader: a schermo parla la grafica.
const SPOKEN = { flat: 'too low', sharp: 'too high', ok: 'almost there', tuned: 'in tune' };

const ACCIDENTALS = {
  '': { icon: '', spoken: '' },
  '♭': { icon: '<svg class="accidental" viewBox="0 0 24 24"><path d="M8 3v17c4-2 8-5 8-8.5 0-3-4.5-3.5-8 0"/></svg>', spoken: ' flat' },
  '♯': { icon: '<svg class="accidental" viewBox="0 0 24 24"><path d="M9 4v17M15 3v17M5.5 10l13-3M5.5 17l13-3"/></svg>', spoken: ' sharp' },
};
const noteMarkup = ({ letter, accidental }, extra = '') =>
  `<span class="letter">${letter}${ACCIDENTALS[accidental].icon}${extra}</span>`;
const noteName = ({ letter, accidental, octave }) => `${letter}${ACCIDENTALS[accidental].spoken} ${octave}`;

const $ = (id) => document.getElementById(id);
const el = Object.fromEntries(
  ['message', 'prompt', 'start', 'startTone', 'stop', 'note', 'scale', 'zone', 'gap', 'needle', 'strings', 'spoken', 'tone', 'intonation', 'neck', 'tuning', 'tuningName', 'reference', 'referenceName'].map((id) => [id, $(id)])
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

el.tuning.append(new Option(`${CHROMATIC.name}  (any note)`, CHROMATIC.id));

const REFERENCE_NAMES = { 415: ' (baroque)', 440: ' (standard)' };
for (let hz = REFERENCE.min; hz <= REFERENCE.max; hz++) {
  el.reference.append(new Option(`A = ${hz} Hz${REFERENCE_NAMES[hz] ?? ''}`, hz));
}

let shown = { strings: [] }; // accordatura mostrata
let buttons = []; // una corda, o una delle 12 note, per pulsante
let shownNote = null;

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
  // Con le note libere l'ottava non si deduce dalla corda: va mostrata.
  const octave = shown.chromatic ? '<span class="octave">' + string?.octave + '</span>' : '';
  el.note.innerHTML = string ? noteMarkup(string, octave) : '';
}

function showStrings({ active, locked, done }) {
  const matches = (key, target) => (shown.chromatic ? key.pitchClass === target?.pitchClass : key === target);
  shown.strings.forEach((string, i) => {
    const button = buttons[i];
    const isDone = !shown.chromatic && done.has(string);
    button.classList.toggle('active', matches(string, active));
    button.classList.toggle('done', isDone);
    button.querySelector('.offset')?.replaceChildren();
    button.setAttribute('aria-pressed', string === locked);
    if (shown.chromatic) return;
    button.setAttribute('aria-label', `String ${string.number}, ${noteName(string)}${isDone ? ', tuned' : ''}`);
  });
}

export const onStart = (handler) => el.start.addEventListener('click', handler);
export const onStop = (handler) => el.stop.addEventListener('click', handler);
export function onString(handler) {
  el.strings.addEventListener('click', (event) => {
    const i = buttons.indexOf(event.target.closest('button'));
    if (i >= 0) handler(shown.strings[i]);
  });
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

export const onIntonation = (handler) => el.intonation.addEventListener('click', handler);

let checking = false;
function showPrompt() {
  el.prompt.textContent = checking ? 'Play an open string' : shown.chromatic ? 'Play a note' : 'Play a string';
}

export function showMode(mode) {
  checking = mode.checking;
  document.body.classList.toggle('checking', checking);
  el.intonation.setAttribute('aria-pressed', checking);
  showPrompt();
}

const signed = (cents) => (cents > 0 ? `+${cents}` : String(cents).replace('-', '−'));
const SPOKEN_SADDLE = { flat: 'flat. Move the saddle towards the neck', sharp: 'sharp. Move the saddle away from the neck' };

/** step: open | fret | done; cents: scarto dall'ottava, se c'è. */
export function showIntonation({ string, step, progress, cents, locked, results }) {
  const done = step === 'done';
  const good = cents !== null && isIntonated(cents);
  const state = cents === null ? 'measuring' : good ? (done ? 'tuned' : 'ok') : cents < 0 ? 'flat' : 'sharp';
  setState(string ? state : 'listening');
  showNote(string);
  if (cents !== null) moveNeedle(cents);

  el.neck.dataset.step = step;
  // Prima metà della corda: misura a vuoto; seconda: 12º tasto.
  const travelled = { open: progress / 2, fret: 0.5 + progress / 2, done: 1 }[step];
  el.neck.style.setProperty('--progress', Math.min(travelled, 1));

  if (!string) setText(el.spoken, 'Play an open string');
  else if (step === 'open') setText(el.spoken, `${noteName(string)}, open string`);
  else if (step === 'fret') setText(el.spoken, `${noteName(string)}, now play the 12th fret`);
  else setText(el.spoken, `${noteName(string)}, ${good ? 'intonation correct' : `${Math.abs(cents)} cents ${SPOKEN_SADDLE[state]}`}`);

  shown.strings.forEach((s, i) => {
    const button = buttons[i];
    const result = results.get(s);
    const known = result !== undefined;
    button.classList.toggle('active', s === string);
    button.classList.toggle('done', known && isIntonated(result));
    button.querySelector('.offset').textContent = known && !isIntonated(result) ? signed(result) : '';
    button.setAttribute('aria-pressed', s === locked);
    button.setAttribute('aria-label', `String ${s.number}, ${noteName(s)}${known ? `, ${signed(result)} cents at the 12th fret` : ''}`);
  });
}

export function showTuning(tuning) {
  shown = tuning;
  el.intonation.hidden = Boolean(tuning.chromatic);
  shownNote = null;
  el.note.innerHTML = '';
  showPrompt();
  el.strings.classList.toggle('chromatic', Boolean(tuning.chromatic));
  el.strings.setAttribute('aria-label', tuning.chromatic ? 'Notes. Tap one to lock it.' : 'Strings, lowest to highest. Tap one to lock it.');
  el.tuning.value = tuning.id;
  el.tuningName.textContent = tuning.name;
  buttons = tuning.strings.map((string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = noteMarkup(string) + (tuning.chromatic ? '' : `${CHECK}<span class="offset"></span>`);
    if (tuning.chromatic) button.setAttribute('aria-label', string.letter + ACCIDENTALS[string.accidental].spoken);
    else button.style.setProperty('--gauge', `${string.number + 1}px`);
    return button;
  });
  el.strings.replaceChildren(...buttons.map((button) => {
    const item = document.createElement('li');
    item.append(button);
    return item;
  }));
}

export function showStart(message) {
  setState('off');
  setText(el.message, message);
}

export function showListening({ locked, done }) {
  setState('listening');
  showNote(locked);
  setText(el.spoken, locked ? `Locked on ${noteName(locked)}` : el.prompt.textContent);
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
  moveNeedle(cents);
  showStrings({ active: string, locked, done });
}

function moveNeedle(cents) {
  const position = scalePosition(cents);
  el.needle.style.transform = `translateX(${position * 50}%)`;
  el.gap.style.transform = `scaleX(${position})`;
}
