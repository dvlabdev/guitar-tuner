import { Microphone } from './audio.js';
import { INTONATION_MAX_FREQ, IntonationCheck } from './intonation.js';
import { detectPitch } from './pitch.js';
import { load, save } from './storage.js';
import { Tone } from './tone.js';
import {
  CHROMATIC, PitchSmoother, TUNINGS, TuningJudge, centsBetween, convertTarget, fromStandard, nearestNote,
  parseReference, pickTarget, toStandard,
} from './tuning.js';
import {
  onIntonation, onReference, onStart, onStop, onString, onTone, onTuning,
  showIntonation, showListening, showMode, showReading, showReference, showStart, showTone, showTuning,
} from './ui.js';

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
const findTuning = (id) => [...TUNINGS, CHROMATIC].find((t) => t.id === id) ?? TUNINGS[0];
let tuning = findTuning(load('tuning'));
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
  clearInterval(timer);
  silence();
  mic.close();
  letScreenSleep();
  showStart(message);
}

function pause() {
  resumeOnReturn = status === 'on';
  if (playing) stopTone();
  stop();
}

function rest() {
  reading = false;
  smoother.reset();
  judge.rest();
  if (checking) {
    check.rest();
    showIntonation({ ...check.view(locked), locked, results: check.results });
    return;
  }
  showListening({ locked, done: judge.done });
}

function setChecking(on) {
  checking = on;
  showMode({ checking });
}

function playTone(string) {
  if (!playing) keepScreenOn();
  playing = current = string;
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

function tick() {
  const now = performance.now();
  // Mentre suona il tono non si ascolta: l'app sentirebbe se stessa.
  if (playing || now < deafUntil) return;
  if (checking) {
    checkIntonation(now);
    return;
  }
  const hit = detectPitch(mic.read(), mic.sampleRate, tuning.maxFreq);
  if (!hit) {
    if (reading && now - lastHeard > HOLD_MS) rest();
    return;
  }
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
  const hit = detectPitch(mic.read(), mic.sampleRate, INTONATION_MAX_FREQ);
  if (now - lastHeard > GAP_MS) smoother.reset();
  if (hit) lastHeard = now;
  const freq = hit && toStandard(smoother.push(hit.freq), reference);
  const view = check.update(freq, now, { strings: tuning.strings, locked });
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

showTuning(tuning);
onTuning((id) => {
  tuning = findTuning(id);
  save('tuning', id);
  if (!tuning.strings.includes(locked)) locked = null;
  check = new IntonationCheck();
  if (tuning.chromatic) setChecking(false); // senza corde non c'è 12º tasto
  showTuning(tuning);
  if (current) current = convertTarget(current, tuning);
  if (playing) playTone(convertTarget(playing, tuning));
  else if (status === 'on') rest();
});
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
  if (playing) stopTone();
  else playTone(locked ?? current ?? (tuning.chromatic ? nearestNote(440) : tuning.strings[0]));
});
onIntonation(() => {
  setChecking(!checking);
  if (playing) {
    silence();
    deafUntil = performance.now() + TONE_TAIL_MS;
  }
  if (status === 'on') rest();
  else start();
});
onStart(() => start());
onStop(() => {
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
    if (permission.state === 'granted' && !document.hidden) start({ automatic: true });
  })
  .catch(() => {});

// A questo punto i file della pagina sono caricati: una versione nuova può
// subentrare senza mescolarsi, e si vedrà alla prossima apertura.
async function installOffline() {
  const registration = await navigator.serviceWorker.register('sw.js');
  const promote = (worker) => {
    if (!worker) return;
    const activate = () => worker.state === 'installed' && worker.postMessage('activate');
    worker.addEventListener('statechange', activate);
    activate();
  };
  promote(registration.waiting);
  promote(registration.installing);
  registration.addEventListener('updatefound', () => promote(registration.installing));
}
if ('serviceWorker' in navigator) installOffline().catch(console.error);
