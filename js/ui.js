import { createDial } from './dial.js';
import { Fan } from './fan.js';
import { isIntonated } from './intonation.js';
import { syncThemeColor } from './theme.js';
import { IN_TUNE_ZONE, scalePosition, withCapo } from './tuning.js';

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
  ['main', 'message', 'prompt', 'passing', 'drum', 'detents', 'start', 'startTone', 'mic', 'note', 'scale', 'zone', 'gap', 'needle', 'strings', 'spoken', 'tone', 'openSettings', 'checkIntonation', 'openIntonation', 'intonationHint', 'leaveIntonation', 'neck', 'tuning', 'tuningName', 'capoName'].map((id) => [id, $(id)])
);

const halfZone = scalePosition(IN_TUNE_ZONE) * 50;
el.zone.style.left = el.zone.style.right = `${50 - halfZone}%`;
for (const cents of TICKS.flatMap((c) => (c ? [-c, c] : [c]))) {
  const tick = document.createElement('div');
  tick.className = cents % 50 === 0 ? 'tick major' : 'tick';
  tick.style.left = `${50 + scalePosition(cents) * 50}%`;
  el.scale.append(tick);
}


let shown = { strings: [] }; // accordatura mostrata, con le note del capotasto
let capo = 0;
let dial = []; // accordature nella ghiera e nel ventaglio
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
export const onMic = (handler) => el.mic.addEventListener('click', handler);
export const showMic = (on) => el.mic.setAttribute('aria-pressed', on);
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
export const onTuning = (handler) => el.tuning.addEventListener('input', () => handler(dial[el.tuning.value].id));

export function onMode(handler) {
  el.checkIntonation.addEventListener('click', () => handler(true));
  el.openIntonation.addEventListener('click', () => {
    el.openIntonation.closest('dialog').close();
    handler(true);
  });
  el.leaveIntonation.addEventListener('click', () => handler(false));
}

let checking = false;
function showPrompt() {
  el.prompt.textContent = checking ? 'Play an open string' : shown.chromatic ? 'Play a note' : 'Play a string';
}

function showTitle() {
  el.tuningName.textContent = checking ? 'Intonation' : shown.name;
  el.capoName.textContent = capo ? `Capo ${capo}` : '';
}

export function showMode(mode) {
  checking = mode.checking;
  document.body.classList.toggle('checking', checking);
  // Durante il controllo in alto resta solo la X, per tornare ad accordare.
  el.openSettings.hidden = el.mic.hidden = checking;
  el.leaveIntonation.hidden = !checking;
  if (checking) el.leaveIntonation.focus();
  showTitle();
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
  showPrompt();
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

/** Riempie una faccia della ghiera e restituisce i suoi pulsanti. */
function fillFace(list, tuning) {
  const faceButtons = tuning.strings.map((string) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = noteMarkup(string) + (tuning.chromatic ? '' : `${CHECK}<span class="offset"></span>`);
    if (tuning.chromatic) button.setAttribute('aria-label', string.letter + ACCIDENTALS[string.accidental].spoken);
    else button.style.setProperty('--gauge', `${string.number + 1}px`);
    return button;
  });
  list.classList.toggle('chromatic', Boolean(tuning.chromatic));
  list.replaceChildren(...faceButtons.map((button) => {
    const item = document.createElement('li');
    item.append(button);
    return item;
  }));
  return faceButtons;
}

const position = ({ id }) => dial.findIndex((tuning) => tuning.id === id);
const tuningAt = (offset) => {
  const index = position(shown) + offset;
  return dial[((index % dial.length) + dial.length) % dial.length];
};
function markDetent(index) {
  [...el.detents.children].forEach((mark, i) => mark.classList.toggle('current', i === index));
}

const NAME_MS = 900; // quanto resta il nome dopo lo scatto
let nameTimer = 0;
const fan = new Fan(el.main);

/** Accordature tra cui scorrere; subito dopo va richiamata showTuning. */
export function setDial(tunings) {
  dial = tunings;
  el.tuning.max = dial.length - 1;
  el.detents.replaceChildren(...dial.map(() => document.createElement('i')));
  fan.names = dial.map((tuning) => tuning.name);
}

/** Mostra in grande l'accordatura su cui ci si trova, con uno scatto a ogni cambio. */
function announce(tuning) {
  clearTimeout(nameTimer);
  const { classList } = document.body;
  if (classList.contains('passing') && el.passing.textContent !== tuning.name) navigator.vibrate?.(8);
  classList.add('passing');
  el.passing.textContent = tuning.name;
  markDetent(position(tuning));
}

function choose(tuning, handler) {
  nameTimer = setTimeout(() => document.body.classList.remove('passing'), NAME_MS);
  if (tuning.id !== shown.id) handler(tuning.id);
}

export function onTurn(handler) {
  createDial(el.drum, {
    makeFace(offset) {
      const face = document.createElement('ol');
      face.className = 'strings';
      fillFace(face, withCapo(tuningAt(offset), capo));
      return face;
    },
    onPass: (offset) => announce(tuningAt(offset)),
    onRelease: (offset) => choose(tuningAt(offset), handler),
    onHold(x, y) {
      navigator.vibrate?.(15);
      document.body.classList.add('fanned');
      fan.open(el.drum.getBoundingClientRect(), position(shown), { x, y });
    },
    onHoldMove: (x, y) => announce(dial[fan.move(x, y)] ?? shown),
    onHoldEnd(cancelled) {
      const chosen = fan.close();
      document.body.classList.remove('fanned');
      const tuning = (!cancelled && dial[chosen]) || shown;
      announce(tuning);
      choose(tuning, handler);
    },
  });
}

/** tuning ha già le note del capotasto, al tasto fret. */
export function showTuning(tuning, fret) {
  shown = tuning;
  capo = tuning.chromatic ? 0 : fret;
  document.body.classList.toggle('capoed', capo > 0);
  document.body.classList.toggle('chromatic', Boolean(tuning.chromatic));
  // L'intonazione si misura sulla corda intera.
  el.openIntonation.disabled = Boolean(tuning.chromatic) || capo > 0;
  el.intonationHint.textContent = tuning.chromatic ? 'Not available in Chromatic' : capo ? 'Remove the capo first' : 'Compare each open string with its 12th fret';
  shownNote = null;
  el.note.innerHTML = '';
  showPrompt();
  el.strings.setAttribute('aria-label', tuning.chromatic ? 'Notes. Tap one to lock it.' : 'Strings, lowest to highest. Tap one to lock it.');
  el.tuning.value = position(tuning);
  el.tuning.setAttribute('aria-valuetext', tuning.name);
  showTitle();
  buttons = fillFace(el.strings, tuning);
  markDetent(position(tuning));
}

export function showStart(message) {
  setState('off');
  setText(el.message, message);
}

export function showListening({ locked, done }) {
  setState('listening');
  showPrompt();
  showNote(locked);
  setText(el.spoken, locked ? `Locked on ${noteName(locked)}` : el.prompt.textContent);
  showStrings({ active: locked, locked, done });
}

/** Tutte le corde sono accordate. */
export function showComplete({ locked, done }) {
  setState('complete');
  showNote(null);
  el.prompt.textContent = 'All tuned';
  setText(el.spoken, 'All strings tuned');
  moveNeedle(0);
  showStrings({ active: null, locked, done });
}

/** Le tacche della scala si alzano con il suono: level va da 0 a 1. */
export const showLevel = (level) => el.scale.style.setProperty('--level', level.toFixed(3));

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
