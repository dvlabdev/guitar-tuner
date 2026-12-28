import { Microphone } from './audio.js';
import { detectPitch } from './pitch.js';
import { PitchSmoother, centsBetween, nearestNote, nearestString } from './tuning.js';
import { onToggle, showIdle, showReading } from './ui.js';

const INTERVAL_MS = 50;
const HOLD_MS = 1500; // quanto resta visibile l'ultima nota dopo il silenzio
const IN_TUNE = 4; // cents per entrare nello stato "accordata"
const OUT_OF_TUNE = 6; // cents per uscirne: evita lo sfarfallio

const LISTENING = 'Suona una corda';
const STOPPED = 'Attiva il microfono e suona una corda';
const ERRORS = {
  NotAllowedError: 'Microfono bloccato. Consentilo nelle impostazioni del sito e riprova.',
  NotFoundError: 'Nessun microfono trovato.',
  NotReadableError: 'Il microfono è occupato da un\'altra app.',
  NotSupportedError: 'Il microfono richiede una connessione HTTPS e un browser aggiornato.',
};

const mic = new Microphone();
const smoother = new PitchSmoother();
let status = 'off'; // off | starting | on
let resumeOnReturn = false;
let timer = 0;
let lastHeard = 0;
let state = null;
let wakeLock = null;

async function start() {
  if (status !== 'off') return;
  status = 'starting';
  try {
    await mic.open(() => stop('Il microfono si è scollegato.'));
  } catch (error) {
    status = 'off';
    console.error(error);
    showIdle(ERRORS[error.name] ?? 'Non riesco ad aprire il microfono.');
    return;
  }
  status = 'on';
  showIdle(LISTENING, { listening: true });
  timer = setInterval(tick, INTERVAL_MS);
  keepScreenOn();
}

function stop(message = STOPPED) {
  if (status !== 'on') return;
  status = 'off';
  clearInterval(timer);
  mic.close();
  wakeLock?.release();
  wakeLock = null;
  clearReading();
  showIdle(message);
}

function clearReading() {
  smoother.reset();
  state = null;
}

function tick() {
  const hit = detectPitch(mic.read(), mic.sampleRate);
  const now = performance.now();
  if (!hit) {
    if (state && now - lastHeard > HOLD_MS) {
      clearReading();
      showIdle(LISTENING, { listening: true });
    }
    return;
  }
  lastHeard = now;
  const freq = smoother.push(hit.freq);
  const string = nearestString(freq);
  const cents = centsBetween(freq, string.freq);
  const limit = state === 'ok' ? OUT_OF_TUNE : IN_TUNE;
  state = Math.abs(cents) <= limit ? 'ok' : cents < 0 ? 'flat' : 'sharp';
  showReading({ string, cents, state, freq, heard: nearestNote(freq) });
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

onToggle(() => (status === 'on' ? stop() : start()));

// In background il microfono si spegne e riparte al ritorno.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resumeOnReturn = status === 'on';
    stop();
  } else if (resumeOnReturn) {
    resumeOnReturn = false;
    start();
  }
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(console.error);
}
