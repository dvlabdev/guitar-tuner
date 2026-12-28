const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTALS = { '♭': -1, '': 0, '♯': 1 };
const A4_FREQ = 440;
const A4_MIDI = 69;

// Stessa corda e stessa nota danno lo stesso oggetto in ogni accordatura:
// passando da Standard a Drop D, le altre cinque corde restano accordate.
const known = new Map();

function getString(number, note) {
  const key = `${number} ${note}`;
  if (!known.has(key)) {
    const [, letter, accidental, octave] = note.match(/^([A-G])([♭♯]?)(\d)$/);
    const midi = 12 * (Number(octave) + 1) + SEMITONES[letter] + ACCIDENTALS[accidental];
    const freq = A4_FREQ * 2 ** ((midi - A4_MIDI) / 12);
    known.set(key, { number, letter, accidental, octave: Number(octave), freq });
  }
  return known.get(key);
}

// Le note vanno dalla sesta corda (la più grave) alla prima.
export const TUNINGS = [
  ['standard', 'Standard', 'E2 A2 D3 G3 B3 E4'],
  ['drop-d', 'Drop D', 'D2 A2 D3 G3 B3 E4'],
  ['double-drop-d', 'Double drop D', 'D2 A2 D3 G3 B3 D4'],
  ['drop-c', 'Drop C', 'C2 G2 C3 F3 A3 D4'],
  ['half-step-down', 'Half step down', 'E♭2 A♭2 D♭3 G♭3 B♭3 E♭4'],
  ['full-step-down', 'Full step down', 'D2 G2 C3 F3 A3 D4'],
  ['dadgad', 'DADGAD', 'D2 A2 D3 G3 A3 D4'],
  ['open-d', 'Open D', 'D2 A2 D3 F♯3 A3 D4'],
  ['open-e', 'Open E', 'E2 B2 E3 G♯3 B3 E4'],
  ['open-g', 'Open G', 'D2 G2 D3 G3 B3 D4'],
].map(([id, name, notes]) => ({
  id,
  name,
  strings: notes.split(' ').map((note, i) => getString(6 - i, note)),
}));

// La di riferimento, in Hz: dal barocco (415) al corista alto (466).
export const REFERENCE = { min: 415, max: 466, standard: A4_FREQ };

/** Legge un La salvato; se manca o non è valido torna a 440. */
export function parseReference(value) {
  const hz = Number(value);
  return Number.isInteger(hz) && hz >= REFERENCE.min && hz <= REFERENCE.max ? hz : REFERENCE.standard;
}

// Le corde sono definite a La 440: si converte la frequenza, non le corde.
export const toStandard = (freq, reference) => (freq * REFERENCE.standard) / reference;
export const fromStandard = (freq, reference) => (freq * reference) / REFERENCE.standard;

/** Distanza in cents: negativa se la nota è calante. */
export function centsBetween(freq, target) {
  return 1200 * Math.log2(freq / target);
}

export function nearestString(freq, strings) {
  return strings.reduce((best, s) =>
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
