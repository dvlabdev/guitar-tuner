import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch } from '../js/pitch.js';
import { STRINGS, PitchSmoother, centsBetween, nearestNote, nearestString } from '../js/tuning.js';

const SIZE = 4096;

function random(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

// Corda pizzicata: armoniche in decadimento, fase casuale, rumore di fondo.
function pluck(freq, rate, { fundamental = 1, noise = 0.01, level = 0.1, seed = 7 } = {}) {
  const rnd = random(seed);
  const phases = Array.from({ length: 8 }, () => rnd() * 2 * Math.PI);
  return Float32Array.from({ length: SIZE }, (_, i) => {
    const t = i / rate;
    let v = 0;
    for (let h = 1; h <= 8; h++) {
      const amp = (h === 1 ? fundamental : 1 / h) * Math.exp(-t * h);
      v += amp * Math.sin(2 * Math.PI * freq * h * t + phases[h - 1]);
    }
    return level * (v + noise * (rnd() * 2 - 1));
  });
}

test('le corde sono E A D G B E alle frequenze standard', () => {
  assert.equal(STRINGS.map((s) => s.name + s.octave).join(' '), 'E2 A2 D3 G3 B3 E4');
  const expected = [82.41, 110, 146.83, 196, 246.94, 329.63];
  STRINGS.forEach((s, i) => assert.ok(Math.abs(s.freq - expected[i]) < 0.01));
});

for (const rate of [44100, 48000]) {
  for (const fundamental of [1, 0.1]) {
    test(`errore sotto 1.5 cents a ${rate} Hz, fondamentale ${fundamental}`, () => {
      let worst = 0;
      for (const s of STRINGS) {
        for (const detune of [-90, -40, -10, -3, 0, 3, 10, 40, 90]) {
          for (const seed of [7, 99, 1234]) {
            const freq = s.freq * 2 ** (detune / 1200);
            const hit = detectPitch(pluck(freq, rate, { fundamental, seed }), rate);
            assert.ok(hit, `${s.name}${s.octave} ${detune}: nessuna nota`);
            worst = Math.max(worst, Math.abs(centsBetween(hit.freq, freq)));
          }
        }
      }
      assert.ok(worst < 1.5, `errore massimo ${worst.toFixed(2)} cents`);
    });
  }
}

test('silenzio e rumore non producono note', () => {
  assert.equal(detectPitch(new Float32Array(SIZE), 48000), null);
  for (const seed of [1, 2, 3, 4, 5]) {
    const rnd = random(seed * 1000);
    const noise = Float32Array.from({ length: SIZE }, () => 0.2 * (rnd() * 2 - 1));
    assert.equal(detectPitch(noise, 48000), null);
  }
});

test('riconosce corda e nota più vicine', () => {
  assert.equal(nearestString(105).number, 5);
  assert.equal(nearestString(335).number, 1);
  assert.equal(nearestNote(92.5).name, 'F♯');
});

test('la mediana ignora un errore isolato ma segue il cambio di corda', () => {
  const s = new PitchSmoother();
  for (let i = 0; i < 5; i++) s.push(110);
  assert.equal(s.push(220), 110);
  assert.equal(s.push(110), 110);
  s.push(146.8);
  s.push(146.8);
  assert.equal(s.push(146.8), 146.8);
});
