import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CUSTOM, allTunings, autoName, canSet, customTuning, nextId, notesOf, parseCustom, serialize } from '../js/custom.js';
import { CAPO_FRETS, CHROMATIC, TUNINGS, nearestString, visibleTunings, withCapo } from '../js/tuning.js';

const OPEN_C = [36, 43, 48, 55, 60, 64];
const make = (id, name = '', midis = OPEN_C) => customTuning({ id, name, midis });

test('ogni accordatura esistente è un punto di partenza valido', () => {
  for (const tuning of [...TUNINGS, CHROMATIC]) {
    const midis = notesOf(tuning);
    assert.ok(midis.every((midi, i) => canSet(midis, i, midi)), tuning.name);
  }
});

test('le corde restano in ordine ed entro i limiti', () => {
  assert.equal(canSet(OPEN_C, 0, 35), true);
  assert.equal(canSet(OPEN_C, 0, 34), false); // troppo grave
  assert.equal(canSet(OPEN_C, 5, 68), false); // troppo acuta
  assert.equal(canSet(OPEN_C, 1, 48), false); // come la corda vicina
  assert.equal(canSet(OPEN_C, 1, 36), false);
  assert.equal(canSet(OPEN_C, 2, 42.5), false);
});

test('senza nome valgono le note, e ogni corda si riconosce', () => {
  assert.equal(autoName(OPEN_C), 'CGCGCE');
  assert.equal(make('custom-1').name, 'CGCGCE');
  const mine = make('custom-1', 'Open C');
  assert.equal(mine.name, 'Open C');
  for (let fret = 0; fret <= CAPO_FRETS; fret++) {
    const { strings } = withCapo(mine, fret);
    strings.forEach((s, i) => assert.equal(nearestString(s.freq * 1.01, strings), strings[i]));
  }
  assert.equal(TUNINGS[0].strings[5], mine.strings[5]); // il Mi cantino resta accordato
});

test('si salva e si rilegge uguale; i dati rovinati si ignorano', () => {
  const list = [make('custom-1', 'Open C'), make('custom-3')];
  assert.deepEqual(parseCustom(serialize(list)), list);
  for (const bad of [null, '', '{', '{}', '5', '[null,3,{}]']) assert.deepEqual(parseCustom(bad), []);
  const saved = { id: 'custom-1', name: 'x', midis: OPEN_C };
  const mixed = [saved, saved, { ...saved, id: 'standard' }, { ...saved, id: 'custom-2', midis: [1, 2, 3, 4, 5, 6] },
    { ...saved, id: 'custom-4', midis: OPEN_C.slice(1) }, { ...saved, id: 'custom-5', name: 'n'.repeat(99) }];
  assert.deepEqual(parseCustom(JSON.stringify(mixed)).map((t) => [t.id, t.name.length]), [['custom-1', 1], ['custom-5', 14]]);
  const many = Array.from({ length: 20 }, (_, i) => ({ ...saved, id: `custom-${i + 1}` }));
  assert.equal(parseCustom(JSON.stringify(many)).length, MAX_CUSTOM);
});

test('le nuove compaiono prima di Chromatic e si possono togliere dalla ghiera', () => {
  const all = allTunings([make('custom-1')]);
  assert.deepEqual(all.slice(-2).map((t) => t.id), ['custom-1', 'chromatic']);
  assert.equal(visibleTunings('custom-1', all).length, all.length - 1);
  assert.equal(nextId([]), 'custom-1');
  assert.equal(nextId([make('custom-1'), make('custom-3')]), 'custom-4');
});
