// Livello del microfono: in attesa mostra che l'app sente, anche quando il suono
// è troppo debole per riconoscere la nota.
const FLOOR_DB = -66; // stanza silenziosa
const FULL_DB = -20; // corda pizzicata vicino al telefono
const RECENT = 1024; // campioni: circa 20 ms, per seguire l'attacco
const FALL = 0.8; // discesa morbida a ogni lettura

/** Livello da 0 a 1 degli ultimi campioni, su scala logaritmica come l'orecchio. */
export function soundLevel(samples) {
  const recent = samples.subarray(-RECENT);
  let mean = 0;
  for (const v of recent) mean += v;
  mean /= recent.length;
  let energy = 0;
  for (const v of recent) energy += (v - mean) ** 2;
  if (energy === 0) return 0;
  const db = 10 * Math.log10(energy / recent.length);
  return Math.min(Math.max((db - FLOOR_DB) / (FULL_DB - FLOOR_DB), 0), 1);
}

/** Sale subito e scende piano. */
export const follow = (previous, level) => Math.max(level, previous * FALL);
