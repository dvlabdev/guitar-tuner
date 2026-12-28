const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const A4_FREQ = 440;
const A4_MIDI = 69;

// Accordatura standard, dalla sesta corda (la più grave) alla prima.
export const STRINGS = [40, 45, 50, 55, 59, 64].map((midi, i) => ({
  number: 6 - i,
  ...noteFromMidi(midi),
}));

function noteFromMidi(midi) {
  return {
    name: NOTE_NAMES[midi % 12],
    octave: Math.floor(midi / 12) - 1,
    freq: A4_FREQ * 2 ** ((midi - A4_MIDI) / 12),
  };
}

/** Distanza in cents: negativa se la nota è calante. */
export function centsBetween(freq, target) {
  return 1200 * Math.log2(freq / target);
}

export function nearestString(freq) {
  return STRINGS.reduce((best, s) =>
    Math.abs(centsBetween(freq, s.freq)) < Math.abs(centsBetween(freq, best.freq)) ? s : best
  );
}

/** Mediana delle ultime letture: scarta i valori isolati e segue i cambi di corda. */
export class PitchSmoother {
  #size;
  #values = [];
  #outliers = [];

  constructor(size = 5) {
    this.#size = size;
  }

  push(freq) {
    if (this.#values.length && Math.abs(centsBetween(freq, this.#median())) > 80) {
      this.#outliers.push(freq);
      if (this.#outliers.length < 3) return this.#median();
      this.#values = this.#outliers;
    } else {
      this.#values.push(freq);
      if (this.#values.length > this.#size) this.#values.shift();
    }
    this.#outliers = [];
    return this.#median();
  }

  reset() {
    this.#values = [];
    this.#outliers = [];
  }

  #median() {
    const sorted = [...this.#values].sort((a, b) => a - b);
    return sorted[sorted.length >> 1];
  }
}

const IN_TUNE = 4; // cents per entrare nella zona accordata
const OUT_OF_TUNE = 6; // cents per uscirne: evita lo sfarfallio
const CONFIRM_MS = 500; // tenuta necessaria per la conferma
const REVOKE_MS = 1000; // quanto deve restare fuori una corda per perdere il segno
const GAP_MS = 200; // una pausa più lunga azzera il conteggio

/** Decide lo stato della corda e ricorda quelle già accordate. */
export class TuningJudge {
  done = new Set();
  #string = null;
  #state = null;
  #since = 0;
  #last = 0;

  update(string, cents, now) {
    if (string !== this.#string) {
      this.#string = string;
      this.#state = null;
    }
    const wasInTune = this.#state === 'ok' || this.#state === 'tuned';
    const inTune = Math.abs(cents) <= (wasInTune ? OUT_OF_TUNE : IN_TUNE);
    const paused = now - this.#last > GAP_MS;
    if (this.#state === null || inTune !== wasInTune || paused) this.#since = now;
    this.#last = now;
    const held = now - this.#since;

    if (inTune) {
      this.#state = this.#state === 'tuned' || held >= CONFIRM_MS ? 'tuned' : 'ok';
      if (this.#state === 'tuned') this.done.add(string);
    } else {
      this.#state = cents < 0 ? 'flat' : 'sharp';
      if (held >= REVOKE_MS) this.done.delete(string);
    }
    return this.#state;
  }

  /** Dimentica la lettura in corso, non le corde accordate. */
  rest() {
    this.#string = this.#state = null;
  }
}

export const IN_TUNE_ZONE = IN_TUNE;
const SCALE_RANGE = 50; // cents ai due estremi
const SCALE_ZOOM = 8; // quanto è dilatato il centro

/** Posizione sulla scala, da -1 a 1: più spazio vicino al centro, dove serve precisione. */
export function scalePosition(cents) {
  const x = Math.min(Math.abs(cents) / SCALE_RANGE, 1);
  return (Math.sign(cents) * Math.log1p(SCALE_ZOOM * x)) / Math.log1p(SCALE_ZOOM);
}
