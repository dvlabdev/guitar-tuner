import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bladeAt } from '../js/fan.js';

const at = (degrees, distance = 110) =>
  bladeAt(distance * Math.cos((degrees * Math.PI) / 180), -distance * Math.sin((degrees * Math.PI) / 180), 170, 11);

test('ogni stecca occupa il suo spicchio, da sinistra a destra', () => {
  for (let i = 0; i < 11; i++) assert.equal(at(180 - ((i + 0.5) * 180) / 11), i);
  assert.equal(at(180), 0);
  assert.equal(at(0), 10);
});

test('al centro, sotto o lontano dal ventaglio non si sceglie nulla', () => {
  assert.equal(at(90, 20), null);
  assert.equal(at(90, 230), null);
  assert.equal(at(-60), null);
});
