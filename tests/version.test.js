import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { stamps } from '../tools/stamp.js';

test('la versione in sw.js corrisponde ai file (altrimenti: npm run stamp)', () => {
  const { current, expected } = stamps();
  assert.equal(current, expected);
});

test('tutti i moduli dell\'app sono nella copia offline', () => {
  const { files } = stamps();
  for (const file of readdirSync(new URL('../js', import.meta.url))) assert.ok(files.includes(`js/${file}`), file);
});
