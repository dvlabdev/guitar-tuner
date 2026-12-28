// Rilevamento dell'altezza con il McLeod Pitch Method (MPM).
// Lavora sulla periodicità dell'onda, quindi regge anche quando il microfono
// del telefono attenua la fondamentale del Mi basso.

const MIN_FREQ = 50; // margine sotto il Do del Drop C (65,4 Hz)
export const MAX_FREQ = 500; // sopra le corde a vuoto: un limite basso evita errori di ottava
const MIN_RMS = 0.002; // sotto questa soglia è silenzio
const MIN_CLARITY = 0.9; // sotto questa soglia è rumore
const PEAK_RATIO = 0.9; // si accetta il primo picco vicino al massimo

/**
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {number} [maxFreq] nota più acuta da cercare
 * @returns {{freq: number, clarity: number} | null}
 */
export function detectPitch(samples, sampleRate, maxFreq = MAX_FREQ) {
  const n = samples.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i];
  mean /= n;

  const x = new Float32Array(n);
  let energy = 0;
  for (let i = 0; i < n; i++) {
    x[i] = samples[i] - mean;
    energy += x[i] * x[i];
  }
  if (Math.sqrt(energy / n) < MIN_RMS) return null;

  const maxLag = Math.min(Math.ceil(sampleRate / MIN_FREQ) + 1, n >> 1);
  const nsdf = normalizedSquareDifference(x, energy, maxLag);
  const peaks = findPeaks(nsdf, Math.floor(sampleRate / maxFreq));
  if (peaks.length === 0) return null;

  const best = Math.max(...peaks.map((p) => p.value));
  if (best < MIN_CLARITY) return null;

  // Il primo picco abbastanza alto evita gli errori di ottava verso il basso.
  const peak = peaks.find((p) => p.value >= best * PEAK_RATIO);
  return { freq: sampleRate / peak.lag, clarity: Math.min(peak.value, 1) };
}

function normalizedSquareDifference(x, energy, maxLag) {
  const n = x.length;
  const out = new Float32Array(maxLag + 1);
  let m = 2 * energy;
  for (let lag = 0; lag <= maxLag; lag++) {
    let acf = 0;
    for (let i = 0; i < n - lag; i++) acf += x[i] * x[i + lag];
    out[lag] = m > 0 ? (2 * acf) / m : 0;
    m -= x[lag] * x[lag] + x[n - 1 - lag] * x[n - 1 - lag];
  }
  return out;
}

// Il massimo di ogni tratto positivo, escluso quello attorno al ritardo zero.
function findPeaks(nsdf, minLag) {
  const last = nsdf.length - 1;
  const peaks = [];
  let i = 1;
  while (i < last && nsdf[i] > 0) i++;
  while (i < last) {
    while (i < last && nsdf[i] <= 0) i++;
    let top = i;
    while (i < last && nsdf[i] > 0) {
      if (nsdf[i] > nsdf[top]) top = i;
      i++;
    }
    const isPeak = nsdf[top] > nsdf[top - 1] && nsdf[top] >= nsdf[top + 1];
    if (top >= minLag && top < last && isPeak) peaks.push(refine(nsdf, top));
  }
  return peaks;
}

// Interpolazione parabolica: precisione inferiore al singolo campione.
function refine(y, i) {
  const a = y[i - 1];
  const b = y[i];
  const c = y[i + 1];
  const curve = a - 2 * b + c;
  const shift = curve === 0 ? 0 : (0.5 * (a - c)) / curve;
  return { lag: i + shift, value: b - 0.25 * (a - c) * shift };
}
