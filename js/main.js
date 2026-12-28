import { Microphone } from './audio.js';
import { onCapo, showCapo } from './capo.js';
import { allTunings, customTuning, nextId, parseCustom, serialize } from './custom.js';
import { editTuning, onEditor } from './editor.js';
import { INTONATION_MAX_FREQ, IntonationCheck } from './intonation.js';
import { follow, soundLevel } from './level.js';
import { detectPitch } from './pitch.js';
import { onReference, showReference } from './settings.js';
import { load, save } from './storage.js';
import { Tone } from './tone.js';
import {
  PitchSmoother, TuningJudge, centsBetween, convertTarget, fromStandard, nearestNote,
  parseReference, pickTarget, toStandard, visibleTunings, withCapo,
} from './tuning.js';
import { onEdit, onVisible, showVisible } from './tunings.js';
import {
  onMic, onMode, onStart, onString, onTone, onTuning, onTurn,
  setDial, showComplete, showIntonation, showLevel, showListening, showMic, showMode, showReading, showStart, showTone, showTuning,
} from './ui.js';
import { keepUpdated } from './update.js';

const INTERVAL_MS = 50;
const TONE_TAIL_MS = 500; // il microfono sente ancora il tono appena spento
const GAP_MS = 200; // silenzio che separa una nota dalla successiva
const HOLD_MS = 1500; // quanto resta visibile l'ultima nota dopo il silenzio

const INVITE = 'Turn on the microphone and play a string';
const ERRORS = {
  NotAllowedError: 'Microphone blocked. Allow it in the site settings and try again.',
  NotFoundError: 'No microphone found.',
  NotReadableError: 'Another app is using the microphone.',
  NotSupportedError: 'The microphone needs HTTPS and an up-to-date browser.',
};

const mic = new Microphone();
const tone = new Tone();
const smoother = new PitchSmoother();
let judge = new TuningJudge();
let check = new IntonationCheck();
let checking = false; // controllo dell'intonazione al posto dell'accordatura
let custom = parseCustom(load('customTunings'));
let all = allTunings(custom);
let hidden = load('hiddenTunings') ?? '';
let visible = visibleTunings(hidden, all); // accordature nella ghiera
const findTuning = (id) => visible.find((t) => t.id === id) ?? visible[0];
let open = findTuning(load('tuning')); // accordatura delle corde a vuoto
let capo = 0; // non si salva: dimenticato attivo, farebbe accordare alle note sbagliate
let tuning = open; // note da cercare, capotasto compreso
let reference = parseReference(load('reference')); // La di riferimento in Hz
let locked = null; // corda scelta a mano, altrimenti riconosciuta da sola
let current = null; // ultima corda riconosciuta o ascoltata
let playing = null; // corda del tono di riferimento, anche a microfono spento
let deafUntil = 0;
let status = 'off'; // off | starting | on
let resumeOnReturn = false;
let timer = 0;
let lastHeard = 0;
let reading = false;
let level = 0; // volume mostrato mentre si aspetta una nota
let wakeLock = null;

async function start({ automatic = false } = {}) {
  if (status === 'starting') mic.nudge();
  if (status !== 'off') return;
  status = 'starting';
  try {
    await mic.open(() => stop('The microphone was disconnected.'));
  } catch (error) {
    status = 'off';
    if (automatic) return; // resta la schermata iniziale con il pulsante
    console.error(error);
    silence();
    setChecking(false);
    showStart(ERRORS[error.name] ?? 'The microphone could not be opened.');
    return;
  }
  status = 'on';
  showMic(true);
  if (document.hidden) {
    pause();
    return;
  }
  if (!playing) rest(); // se suona il tono, si ascolterà quando finisce
  timer = setInterval(tick, INTERVAL_MS);
  keepScreenOn();
}

function stop(message = INVITE) {
  if (status !== 'on') return;
  status = 'off';
  meter(null);
  showMic(false);
  clearInterval(timer);
  silence();
  mic.close();
  letScreenSleep();
  showStart(message);
}

function pause() {
  resumeOnReturn = status === 'on';
  if (playing) stopTone();
  if (isComplete()) judge = new TuningJudge(); // al ritorno si ricomincia ad accordare
  stop();
}

const isComplete = () => !tuning.chromatic && tuning.strings.every((string) => judge.done.has(string));

function rest() {
  reading = false;
  smoother.reset();
  judge.rest();
  if (checking) {
    check.rest();
    showIntonation({ ...check.view(locked), locked, results: check.results });
    return;
  }
  if (isComplete()) showComplete({ locked, done: judge.done });
  else showListening({ locked, done: judge.done });
}

function setChecking(on) {
  checking = on;
  showMode({ checking });
}

function playTone(string) {
  if (!playing) keepScreenOn();
  playing = current = string;
  meter(null);
  tone.play(fromStandard(string.freq, reference));
  showTone({ string, locked, done: judge.done });
}

function silence() {
  playing = null;
  tone.stop();
}

function stopTone() {
  silence();
  if (status !== 'on') {
    letScreenSleep();
    showStart(INVITE);
    return;
  }
  deafUntil = performance.now() + TONE_TAIL_MS;
  rest();
}

/** Aggiorna il livello del microfono; null quando non si sta aspettando una nota. */
function meter(samples) {
  level = samples ? follow(level, soundLevel(samples)) : 0;
  showLevel(level);
}

function tick() {
  const now = performance.now();
  // Mentre suona il tono non si ascolta: l'app sentirebbe se stessa.
  if (playing || now < deafUntil) return;
  if (checking) {
    checkIntonation(now);
    return;
  }
  const samples = mic.read();
  const hit = detectPitch(samples, mic.sampleRate, tuning.maxFreq);
  if (!hit) {
    meter(reading ? null : samples);
    if (reading && now - lastHeard > HOLD_MS) rest();
    return;
  }
  meter(null);
  const previous = reading ? current : null;
  reading = true;
  lastHeard = now;
  const freq = toStandard(smoother.push(hit.freq), reference);
  const string = pickTarget(freq, { tuning, locked, previous });
  current = string;
  const cents = centsBetween(freq, string.freq);
  const state = judge.update(string, cents, now);
  showReading({ string, cents, state, locked, done: judge.done });
}

function checkIntonation(now) {
  const samples = mic.read();
  const hit = detectPitch(samples, mic.sampleRate, INTONATION_MAX_FREQ);
  if (now - lastHeard > GAP_MS) smoother.reset();
  if (hit) lastHeard = now;
  const freq = hit && toStandard(smoother.push(hit.freq), reference);
  const view = check.update(freq, now, { strings: tuning.strings, locked });
  meter(view.string ? null : samples);
  current = view.string ?? current;
  showIntonation({ ...view, locked, results: check.results });
}

async function keepScreenOn() {
  if (wakeLock) return;
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if (!wakeLock && (status === 'on' || playing)) wakeLock = lock;
    else lock?.release();
  } catch {
    // Facoltativo: può essere negato, ad esempio in risparmio energetico.
  }
}

function letScreenSleep() {
  wakeLock?.release();
  wakeLock = null;
}

setDial(visible);
showVisible(visible, all);
showTuning(tuning, capo);
showCapo(capo);

/** Ricalcola le note da cercare dopo un cambio di accordatura o di capotasto. */
function retune() {
  tuning = withCapo(open, capo);
  if (!tuning.strings.includes(locked)) locked = null;
  if (tuning.chromatic) setChecking(false); // senza corde non c'è 12º tasto
  showTuning(tuning, capo);
  if (current) current = convertTarget(current, tuning);
  if (playing) playTone(convertTarget(playing, tuning));
  else if (status === 'on') rest();
}
function changeTuning(id) {
  open = findTuning(id);
  save('tuning', open.id);
  retune();
}

/** Aggiorna ghiera ed elenco. Se l'accordatura chiesta non c'è, si passa alla prima. */
function changeDial(id = open.id) {
  save('hiddenTunings', hidden);
  visible = visibleTunings(hidden, all);
  setDial(visible);
  showVisible(visible, all);
  changeTuning(id);
}
onVisible((ids) => {
  hidden = ids;
  changeDial();
});

function changeCustom(list, id) {
  custom = list;
  save('customTunings', serialize(custom));
  all = allTunings(custom);
  changeDial(id);
}
// Un id può tornare libero: chi lo riusa non deve nascere nascosto.
const unhide = (id) => { hidden = hidden.split(',').filter((other) => other !== id).join(','); };
onEdit(editTuning);
onEditor({
  start: () => open,
  save(edited) {
    if (edited.id) {
      changeCustom(custom.map((t) => (t.id === edited.id ? customTuning(edited) : t)));
      return;
    }
    const created = customTuning({ ...edited, id: nextId(custom) });
    unhide(created.id);
    changeCustom([...custom, created], created.id);
    // Si torna all'accordatore, già su quella nuova.
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  },
  remove(id) {
    unhide(id);
    changeCustom(custom.filter((t) => t.id !== id));
  },
});
onCapo((fret) => {
  if (fret === capo) return;
  capo = fret;
  showCapo(capo);
  judge = new TuningJudge(); // le corde vanno ricontrollate
  retune();
});
onTuning(changeTuning);
onTurn(changeTuning);
showReference(reference);
onReference((hz) => {
  reference = parseReference(hz);
  save('reference', reference);
  showReference(reference);
  judge = new TuningJudge(); // le corde accordate col La precedente non valgono più
  if (playing) playTone(playing);
  else if (status === 'on') rest();
});
onTone(() => {
  if (checking) setChecking(false); // dalla schermata iniziale, a microfono scollegato
  if (playing) stopTone();
  else playTone(locked ?? current ?? (tuning.chromatic ? nearestNote(440) : tuning.strings[0]));
});
onMode((intonation) => {
  if (intonation === checking) return;
  setChecking(intonation);
  if (playing) {
    silence();
    deafUntil = performance.now() + TONE_TAIL_MS;
  }
  if (status === 'on') rest();
  else if (checking) start();
  else showStart(INVITE);
});
onStart(() => start());
onMic(() => {
  if (status !== 'on') { // suona solo il tono: si passa ad ascoltare
    silence();
    deafUntil = performance.now() + TONE_TAIL_MS;
    start();
    return;
  }
  locked = current = null;
  judge = new TuningJudge();
  check = new IntonationCheck();
  setChecking(false);
  if (playing) stopTone();
  stop();
});
onString((string) => {
  if (playing) {
    playTone(string);
    return;
  }
  locked = locked === string ? null : string;
  rest();
});

// In background il microfono si spegne e riparte al ritorno.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
  } else if (resumeOnReturn) {
    resumeOnReturn = false;
    start();
  }
});

// Se il microfono è già consentito si comincia subito ad ascoltare.
navigator.permissions
  ?.query({ name: 'microphone' })
  .then((permission) => {
    if (permission.state !== 'granted') return;
    if (document.hidden) resumeOnReturn = true;
    else start({ automatic: true });
  })
  .catch(() => {});

// Si può ricaricare se non si sta suonando e non c'è nulla da perdere.
const isIdle = () => !playing && !reading && !checking && !locked && !capo && !document.querySelector('dialog[open]') && status !== 'starting'
  && judge.done.size === 0 && check.results.size === 0;
if ('serviceWorker' in navigator) keepUpdated(isIdle).catch(console.error);
