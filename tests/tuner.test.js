import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPitch } from '../js/pitch.js';
import {
  CAPO_FRETS, CHROMATIC, convertTarget, nearestNote, pickTarget, TUNINGS, PitchSmoother, TuningJudge, centsBetween, fromStandard, nearestString, parseReference, scalePosition, toStandard, visibleTunings, withCapo,
} from '../js/tuning.js';

const SIZE = 4096;
const STRINGS = TUNINGS[0].strings;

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
  assert.equal(STRINGS.map((s) => s.letter + s.octave).join(' '), 'E2 A2 D3 G3 B3 E4');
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
            assert.ok(hit, `${s.letter}${s.octave} ${detune}: nessuna nota`);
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

test('riconosce la corda più vicina', () => {
  assert.equal(nearestString(105, STRINGS).number, 5);
  assert.equal(nearestString(335, STRINGS).number, 1);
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

// Invia letture ogni 50 ms e restituisce l'ultimo stato.
function feed(judge, string, cents, from, ms) {
  let state;
  for (let t = from; t <= from + ms; t += 50) state = judge.update(string, cents, t);
  return state;
}

test('la conferma arriva solo dopo mezzo secondo di nota giusta', () => {
  const judge = new TuningJudge();
  const [e, a] = STRINGS;
  assert.equal(feed(judge, e, -20, 1000, 300), 'flat');
  assert.equal(feed(judge, e, 2, 1350, 400), 'ok');
  assert.equal(judge.done.size, 0);
  assert.equal(feed(judge, e, 5, 1800, 100), 'tuned');
  assert.ok(judge.done.has(e));
  assert.equal(judge.update(a, 0, 1950), 'ok');
  assert.ok(!judge.done.has(a));
});

test('il silenzio non vale come tenuta', () => {
  const judge = new TuningJudge();
  judge.update(STRINGS[0], 0, 1000);
  assert.equal(judge.update(STRINGS[0], 0, 2000), 'ok');
});

test('una corda perde il segno solo se resta scordata', () => {
  const judge = new TuningJudge();
  const e = STRINGS[0];
  feed(judge, e, 0, 1000, 600);
  assert.equal(feed(judge, e, 15, 1650, 500), 'sharp');
  assert.ok(judge.done.has(e));
  feed(judge, e, 15, 2200, 600);
  assert.ok(!judge.done.has(e));
});

test('la scala è simmetrica, crescente, limitata e dilatata al centro', () => {
  assert.equal(scalePosition(0), 0);
  assert.equal(scalePosition(50), 1);
  assert.equal(scalePosition(-300), -1);
  assert.equal(scalePosition(-12), -scalePosition(12));
  for (let c = 0; c < 50; c++) assert.ok(scalePosition(c + 1) > scalePosition(c));
  assert.ok(scalePosition(4) > 0.2);
});

test('ogni accordatura ha sei corde crescenti, riconosciute anche se un po\' scordate', () => {
  for (const { name, strings } of TUNINGS) {
    assert.equal(strings.length, 6, name);
    strings.forEach((s, i) => {
      if (i) assert.ok(s.freq > strings[i - 1].freq, name);
      for (const detune of [-90, 0, 90]) {
        const freq = s.freq * 2 ** (detune / 1200);
        for (const fundamental of [1, 0.1]) {
          const hit = detectPitch(pluck(freq, 48000, { fundamental }), 48000);
          assert.ok(hit && Math.abs(centsBetween(hit.freq, freq)) < 1.5, `${name} ${s.letter}${s.octave} ${detune}`);
        }
        assert.equal(nearestString(freq, strings), s);
      }
    });
  }
});

test('le frequenze più gravi e con alterazioni sono giuste', () => {
  const find = (id) => TUNINGS.find((t) => t.id === id).strings;
  assert.ok(Math.abs(find('drop-c')[0].freq - 65.41) < 0.01);
  assert.ok(Math.abs(find('half-step-down')[0].freq - 77.78) < 0.01);
  assert.ok(Math.abs(find('open-d')[3].freq - 185) < 0.01);
});

test('da Standard a Drop D cambia solo la sesta corda', () => {
  const dropD = TUNINGS.find((t) => t.id === 'drop-d').strings;
  assert.deepEqual(dropD.map((s, i) => s === STRINGS[i]), [false, true, true, true, true, true]);
});

test('il La di riferimento sposta tutte le note', () => {
  const [, a] = STRINGS;
  assert.equal(fromStandard(a.freq, 432), 108);
  assert.equal(toStandard(108, 432), a.freq);
  assert.ok(Math.abs(centsBetween(toStandard(110, 432), a.freq) - 31.77) < 0.01);
});

test('un La salvato non valido torna a 440', () => {
  assert.equal(parseReference('442'), 442);
  for (const bad of [null, '', 'abc', '100', '441.5', '9999']) assert.equal(parseReference(bad), 440);
});

test('le note estreme restano riconoscibili con ogni La', () => {
  const lowest = TUNINGS.find((t) => t.id === 'drop-c').strings[0].freq;
  const highest = STRINGS[5].freq;
  for (const freq of [fromStandard(lowest, 415), fromStandard(highest, 466)]) {
    const hit = detectPitch(pluck(freq, 48000, { fundamental: 0.1 }), 48000);
    assert.ok(hit && Math.abs(centsBetween(hit.freq, freq)) < 1.5);
  }
});

test('Chromatic riconosce ogni nota della chitarra, fino al 24º tasto', () => {
  let worst = 0;
  for (let midi = 36; midi <= 88; midi++) {
    for (const detune of [-30, 0, 30]) {
      const freq = 440 * 2 ** ((midi - 69) / 12 + detune / 1200);
      for (const fundamental of [1, 0.2]) {
        const hit = detectPitch(pluck(freq, 48000, { fundamental }), 48000, CHROMATIC.maxFreq);
        assert.ok(hit, `${midi} ${detune}`);
        worst = Math.max(worst, Math.abs(centsBetween(hit.freq, freq)));
        const note = nearestNote(hit.freq);
        assert.equal(12 * (note.octave + 1) + note.pitchClass, midi);
      }
    }
  }
  assert.ok(worst < 2, `errore massimo ${worst.toFixed(2)} cents`);
});

test('Chromatic: blocco per nome, isteresi e cambio di accordatura', () => {
  const tuning = CHROMATIC;
  const fSharp = tuning.strings[6];
  assert.equal(pickTarget(90, { tuning, locked: fSharp }), nearestNote(92.5));
  const a4 = nearestNote(440);
  const between = 440 * 2 ** (55 / 1200);
  assert.equal(pickTarget(between, { tuning, previous: a4 }), a4);
  assert.equal(pickTarget(between, { tuning }).letter + pickTarget(between, { tuning }).accidental, 'A♯');
  assert.equal(convertTarget(STRINGS[1], tuning), nearestNote(110));
  assert.equal(convertTarget(nearestNote(110), TUNINGS[0]), STRINGS[1]);
});

test('il capotasto alza ogni corda di un semitono per tasto', () => {
  const [standard] = TUNINGS;
  const name = (s) => s.letter + s.accidental + s.octave;
  assert.equal(withCapo(standard, 0), standard);
  assert.equal(withCapo(CHROMATIC, 3), CHROMATIC);
  assert.deepEqual(withCapo(standard, 2).strings.map(name), ['F♯2', 'B2', 'E3', 'A3', 'C♯4', 'F♯4']);
  for (const tuning of TUNINGS) {
    for (let fret = 1; fret <= CAPO_FRETS; fret++) {
      const raised = withCapo(tuning, fret);
      raised.strings.forEach((s, i) => {
        const open = tuning.strings[i];
        assert.equal(s.number, open.number);
        assert.ok(Math.abs(centsBetween(s.freq, open.freq) - fret * 100) < 0.01);
        const freq = fromStandard(s.freq, 466);
        const hit = detectPitch(pluck(freq, 48000, { fundamental: 0.1 }), 48000, raised.maxFreq);
        assert.ok(hit && Math.abs(centsBetween(hit.freq, freq)) < 1.5, name(s));
      });
    }
  }
});

test('le accordature tolte non si mostrano, ma ne resta sempre almeno una', () => {
  const all = [...TUNINGS, CHROMATIC];
  const ids = (hidden) => visibleTunings(hidden).map((t) => t.id);
  assert.equal(visibleTunings(null).length, all.length);
  assert.deepEqual(ids(all.slice(1).map((t) => t.id).join(',')), ['standard']);
  assert.equal(ids('drop-d,boh').includes('drop-d'), false);
  assert.equal(ids(all.map((t) => t.id).join(',')).length, all.length);
});
