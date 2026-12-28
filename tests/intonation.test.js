import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INTONATION_MAX_FREQ, IntonationCheck, isIntonated } from '../js/intonation.js';
import { detectPitch } from '../js/pitch.js';
import { PitchSmoother, TUNINGS, centsBetween } from '../js/tuning.js';

const STANDARD = TUNINGS[0].strings;
const DROP_D = TUNINGS.find((t) => t.id === 'drop-d').strings;
const shift = (freq, cents) => freq * 2 ** (cents / 1200);

// Fa passare il tempo: play(freq, ms) suona, play(null, ms) tace.
function session(strings, locked = null) {
  const check = new IntonationCheck();
  let now = 1000;
  const play = (freq, ms) => {
    let view;
    for (const end = now + ms; now < end; now += 50) view = check.update(freq, now, { strings, locked });
    return view;
  };
  return { check, play };
}

test('misura lo scarto al 12º tasto su ogni corda, anche se è scordata', () => {
  for (const string of STANDARD) {
    for (const [detune, offset] of [[0, 0], [30, 7], [-40, -12]]) {
      const { check, play } = session(STANDARD);
      const open = shift(string.freq, detune);
      assert.equal(play(open, 1200).step, 'fret');
      play(null, 400);
      const view = play(shift(2 * open, offset), 1200);
      assert.deepEqual([view.step, view.string, view.cents], ['done', string, offset]);
      assert.equal(check.results.get(string), offset);
    }
  }
});

test('la corda a vuoto che continua a suonare non vale come 12º tasto', () => {
  const { check, play } = session(STANDARD);
  const view = play(110, 6000);
  assert.deepEqual([view.step, view.progress, check.results.size], ['fret', 0, 0]);
});

test('il risultato resta visibile finché non si suona un\'altra corda', () => {
  const { play } = session(STANDARD);
  play(110, 1200);
  play(222, 3000);
  assert.equal(play(null, 8000).step, 'done');
  const next = play(146.8, 300);
  assert.deepEqual([next.step, next.string], ['open', STANDARD[2]]);
});

test('in Drop D il 12º tasto della sesta non è la quarta a vuoto', () => {
  const { check, play } = session(DROP_D);
  const [sixth, , fourth] = DROP_D;
  play(sixth.freq, 1200);
  play(null, 400);
  play(fourth.freq, 4000); // continua a suonare anche dopo la misura
  assert.deepEqual([...check.results], [[sixth, 0]]);
  assert.equal(play(null, 400).step, 'done');
  assert.equal(play(fourth.freq, 300).string, fourth);
});

test('una nota breve o instabile non viene misurata', () => {
  const { play } = session(STANDARD);
  assert.equal(play(110, 700).step, 'open');
  play(null, 400);
  assert.equal(play(110, 700).step, 'open');
  for (let i = 0; i < 30; i++) play(shift(110, i % 2 ? 40 : 0), 50);
  assert.equal(play(null, 400).step, 'open');
});

test('con una corda bloccata si ascolta solo quella', () => {
  const { play } = session(STANDARD, STANDARD[1]);
  assert.equal(play(146.8, 1500).progress, 0);
  assert.equal(play(110, 1200).step, 'fret');
});

test('zona corretta entro 4 cents', () => {
  assert.ok(isIntonated(4) && isIntonated(-4) && !isIntonated(5) && !isIntonated(-5));
});

// Dal suono al risultato, con corde rigide: le armoniche vere sono crescenti,
// e al 12º tasto, a corda dimezzata, lo sono quattro volte di più.
function strum(freq, ms, stiffness, rate = 48000) {
  return Float32Array.from({ length: (rate * ms) / 1000 }, (_, i) => {
    const t = i / rate;
    let v = 0;
    for (let h = 1; h <= 8; h++) {
      const partial = freq * h * Math.sqrt(1 + stiffness * h * h);
      v += ((h === 1 ? 0.5 : 1 / h) * Math.exp(-t * h * 0.8)) * Math.sin(2 * Math.PI * partial * t + h);
    }
    return 0.1 * v;
  });
}

test('dal suono al risultato: errore entro 2 cents', () => {
  const stiffness = [6e-5, 5e-5, 4e-5, 8e-5, 4e-5, 2e-5];
  const errors = STANDARD.map((string, i) => {
    const check = new IntonationCheck();
    const smoother = new PitchSmoother();
    let now = 1000;
    const play = (audio) => {
      for (let start = 0; start + 4096 <= audio.length; start += 2400, now += 50) {
        const hit = detectPitch(audio.subarray(start, start + 4096), 48000, INTONATION_MAX_FREQ);
        check.update(hit && smoother.push(hit.freq), now, { strings: STANDARD });
      }
    };
    play(strum(string.freq, 1300, stiffness[i]));
    play(new Float32Array(19200));
    smoother.reset();
    play(strum(shift(2 * string.freq, 8), 1300, 4 * stiffness[i]));
    return check.results.get(string) - 8;
  });
  assert.ok(errors.every((e) => Math.abs(e) <= 2), `errori: ${errors}`);
});
