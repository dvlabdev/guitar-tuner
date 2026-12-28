// Accordature create dall'utente: limiti, nomi e salvataggio.
import { CHROMATIC, TUNINGS, midiOf, stringAt } from './tuning.js';

export const MAX_CUSTOM = 8;
export const NAME_LENGTH = 14; // di più non entra in una stecca del ventaglio
const STANDARD = TUNINGS[0].strings.map((s) => midiOf(s.freq));
const REACH = 7; // semitoni di distanza da Standard, per corda
const LOWEST = 35; // Si1: più in basso il riconoscimento non è affidabile
const HIGHEST = 67; // Sol4

/** Vero se la corda i può avere quella nota: entro i limiti e sempre tra le due corde vicine. */
export function canSet(midis, i, midi) {
  return Number.isInteger(midi) && midi >= LOWEST && midi <= HIGHEST && Math.abs(midi - STANDARD[i]) <= REACH
    && midi > (midis[i - 1] ?? -Infinity) && midi < (midis[i + 1] ?? Infinity);
}

/** Note di partenza per crearne una nuova. */
export const notesOf = (tuning) => (tuning.chromatic ? [...STANDARD] : tuning.strings.map((s) => midiOf(s.freq)));

/** Senza un nome scelto valgono le note, come per DADGAD. */
export const autoName = (midis) => midis.map((midi, i) => stringAt(6 - i, midi)).map((s) => s.letter + s.accidental).join('');

/** saved: { id, name, midis }, come viene salvata. */
export const customTuning = (saved) => ({
  id: saved.id,
  name: saved.name || autoName(saved.midis),
  strings: saved.midis.map((midi, i) => stringAt(6 - i, midi)),
  saved,
});

export const allTunings = (custom) => [...TUNINGS, ...custom, CHROMATIC];

export function nextId(custom) {
  return `custom-${Math.max(0, ...custom.map(({ id }) => Number(id.split('-')[1]))) + 1}`;
}

export const serialize = (custom) => JSON.stringify(custom.map(({ saved }) => saved));

/** Legge le accordature salvate, ignorando quelle non valide. */
export function parseCustom(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((item) => {
    const valid = /^custom-\d+$/.test(item?.id) && !seen.has(item.id) && typeof item.name === 'string'
      && Array.isArray(item.midis) && item.midis.length === 6 && item.midis.every((midi, i) => canSet(item.midis, i, midi));
    if (valid) seen.add(item.id);
    return valid;
  }).slice(0, MAX_CUSTOM).map(({ id, name, midis }) => customTuning({ id, name: name.trim().slice(0, NAME_LENGTH), midis }));
}
