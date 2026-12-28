import { test } from 'node:test';
import assert from 'node:assert/strict';
import { follow, soundLevel } from '../js/level.js';

const sine = (amplitude) => Float32Array.from({ length: 4096 }, (_, i) => 0.3 + amplitude * Math.sin(i / 10));

test('il livello cresce con il volume e resta tra 0 e 1', () => {
  assert.equal(soundLevel(new Float32Array(4096)), 0);
  assert.equal(soundLevel(sine(0.0003)), 0);
  assert.equal(soundLevel(sine(0.5)), 1);
  const levels = [0.001, 0.003, 0.01, 0.03, 0.1].map((a) => soundLevel(sine(a)));
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
  assert.ok(levels[0] > 0 && levels[4] < 1);
});

test('un suono troppo debole per la nota si vede comunque', () => {
  assert.ok(soundLevel(sine(0.0025)) > 0.15); // sotto la soglia di detectPitch
});

test('sale subito e scende piano', () => {
  assert.equal(follow(0.1, 0.9), 0.9);
  assert.ok(follow(0.9, 0) > 0.6);
});
