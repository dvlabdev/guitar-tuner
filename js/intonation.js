// Controllo dell'intonazione: la nota premuta al 12º tasto deve essere
// l'ottava esatta della corda a vuoto. Se cresce, la corda è troppo corta e la
// selletta va allontanata dal manico; se cala, va avvicinata.
import { IN_TUNE_ZONE, centsBetween } from './tuning.js';

const SETTLE_MS = 300; // l'attacco è crescente: non si misura
const MEASURE_MS = 700;
const GAP_MS = 200; // una pausa più lunga è silenzio
const REACH = 100; // cents entro cui una nota è quella attesa
const RINGING = 60; // cents entro cui è ancora la nota appena misurata
const JUMP = 25; // cents tra due letture oltre i quali si ricomincia

export const INTONATION_MAX_FREQ = 1400; // il Mi cantino al 12º tasto è a 659 Hz

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];
const isNear = (freq, target, cents) => Math.abs(centsBetween(freq, target)) < cents;

/** Alterna corda a vuoto e 12º tasto, riconoscendo la corda da sola. */
export class IntonationCheck {
  results = new Map(); // corda -> cents di scarto al 12º tasto
  #string = null;
  #step = 'open'; // open | fret | done
  #open = 0; // frequenza misurata a vuoto
  #take = null; // misura in corso
  #ringing = null; // nota già misurata che sta ancora suonando
  #lastHeard = 0;

  /** @param {number | null} freq ultima lettura, null se c'è silenzio */
  update(freq, now, { strings, locked = null }) {
    if (now - this.#lastHeard > GAP_MS) this.#take = this.#ringing = null;
    if (freq === null) return this.view(locked);
    this.#lastHeard = now;
    if (this.#ringing && isNear(freq, this.#ringing, RINGING)) return this.view(locked);

    const target = this.#recognise(freq, locked ? [locked] : strings);
    if (!target) {
      this.#take = null;
      return this.view(locked);
    }
    const take = this.#take;
    if (take?.string !== target.string || take.step !== target.step || !isNear(freq, take.freq, JUMP)) {
      this.#take = { ...target, freq, since: now, held: 0, values: [] };
      return this.view(locked);
    }
    take.freq = freq;
    take.held = now - take.since;
    if (take.held >= SETTLE_MS) take.values.push(freq);
    if (take.held >= SETTLE_MS + MEASURE_MS) this.#finish(take);
    return this.view(locked);
  }

  /** Ricomincia dalla corda a vuoto, senza perdere i risultati. */
  rest() {
    this.#string = this.#take = this.#ringing = null;
    this.#step = 'open';
  }

  view(locked = null) {
    const take = this.#take;
    if (take) {
      const cents = take.step === 'fret' ? centsBetween(take.freq, 2 * this.#open) : null;
      return { string: take.string, step: take.step, progress: take.held / (SETTLE_MS + MEASURE_MS), cents };
    }
    const cents = this.#step === 'done' ? this.results.get(this.#string) : null;
    return { string: this.#string ?? locked, step: this.#step, progress: 0, cents };
  }

  #recognise(freq, strings) {
    // Prima il 12º tasto: in Drop D quello della sesta è il Re della quarta a vuoto.
    if (this.#step === 'fret' && isNear(freq, 2 * this.#open, REACH)) return { string: this.#string, step: 'fret' };
    const string = strings.find((s) => isNear(freq, s.freq, REACH));
    return string && { string, step: 'open' };
  }

  #finish({ string, step, values }) {
    const freq = median(values);
    if (step === 'open') {
      this.#string = string;
      this.#open = freq;
      this.#step = 'fret';
    } else {
      this.results.set(string, Math.round(centsBetween(freq, 2 * this.#open)));
      this.#step = 'done';
    }
    this.#ringing = freq;
    this.#take = null;
  }
}

export const isIntonated = (cents) => Math.abs(cents) <= IN_TUNE_ZONE;
