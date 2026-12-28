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

export function nearestNote(freq) {
  return noteFromMidi(Math.round(A4_MIDI + 12 * Math.log2(freq / A4_FREQ)));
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
