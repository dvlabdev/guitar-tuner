import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settle } from '../js/dial.js';

test('la ghiera si ferma allo scatto più vicino', () => {
  assert.equal(settle(0.4, 0), 0);
  assert.equal(settle(0.6, 0), 1);
  assert.equal(settle(-1.7, 0.1), -2);
});

test('un colpetto veloce avanza di uno scatto, nel suo verso', () => {
  assert.equal(settle(0.2, 0.8), 1);
  assert.equal(settle(-0.2, -0.8), -1);
  assert.equal(settle(0.2, -0.8), 0); // ripensamento: si torna indietro
});
