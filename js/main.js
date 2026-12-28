import { Microphone } from './audio.js';
import { detectPitch } from './pitch.js';
import { load, save } from './storage.js';
import { PitchSmoother, TUNINGS, TuningJudge, centsBetween, nearestString } from './tuning.js';
import { onStart, onStop, onString, onTuning, showListening, showReading, showStart, showTuning } from './ui.js';

const INTERVAL_MS = 50;
const HOLD_MS = 1500; // quanto resta visibile l'ultima nota dopo il silenzio

const INVITE = 'Turn on the microphone and play a string';
const ERRORS = {
  NotAllowedError: 'Microphone blocked. Allow it in the site settings and try again.',
  NotFoundError: 'No microphone found.',
  NotReadableError: 'Another app is using the microphone.',
  NotSupportedError: 'The microphone needs HTTPS and an up-to-date browser.',
};

const mic = new Microphone();
const smoother = new PitchSmoother();
let judge = new TuningJudge();
let tuning = TUNINGS.find(({ id }) => id === load('tuning')) ?? TUNINGS[0];
let locked = null; // corda scelta a mano, altrimenti riconosciuta da sola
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
    showStart(ERRORS[error.name] ?? 'The microphone could not be opened.');
    return;
  }
  status = 'on';
  if (document.hidden) {
    pause();
    return;
  }
  rest();
  timer = setInterval(tick, INTERVAL_MS);
  keepScreenOn();
}

function stop(message = INVITE) {
  if (status !== 'on') return;
  status = 'off';
  clearInterval(timer);
  mic.close();
  wakeLock?.release();
  wakeLock = null;
  showStart(message);
}

function pause() {
  resumeOnReturn = status === 'on';
  stop();
}

function rest() {
  reading = false;
  smoother.reset();
  judge.rest();
  showListening({ locked, done: judge.done });
}

function tick() {
  const hit = detectPitch(mic.read(), mic.sampleRate);
  const now = performance.now();
  if (!hit) {
    if (reading && now - lastHeard > HOLD_MS) rest();
    return;
  }
  reading = true;
  lastHeard = now;
  const freq = smoother.push(hit.freq);
  const string = locked ?? nearestString(freq, tuning.strings);
  const cents = centsBetween(freq, string.freq);
  const state = judge.update(string, cents, now);
  showReading({ string, cents, state, locked, done: judge.done });
}

async function keepScreenOn() {
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if (status === 'on') wakeLock = lock;
    else lock?.release();
  } catch {
    // Facoltativo: può essere negato, ad esempio in risparmio energetico.
  }
}

showTuning(tuning);
onTuning((id) => {
  tuning = TUNINGS.find((t) => t.id === id);
  save('tuning', id);
  if (!tuning.strings.includes(locked)) locked = null;
  showTuning(tuning);
  if (status === 'on') rest();
});
onStart(() => start());
onStop(() => {
  locked = null;
  judge = new TuningJudge();
  stop();
});
onString((string) => {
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
