// Scrive in sw.js una versione calcolata dal contenuto dell'app: npm run stamp
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
// Git può cambiare i fine riga su Windows: non devono contare.
const read = (file) => readFileSync(path(file), 'latin1').replaceAll('\r\n', '\n');
const VERSION = /const VERSION = '([^']*)'/;

export function stamps() {
  const sw = read('sw.js');
  const files = [...sw.match(/const FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const hash = createHash('sha256').update(sw.replace(VERSION, ''));
  for (const file of files) hash.update(file).update(read(file === './' ? 'index.html' : file));
  return { current: sw.match(VERSION)[1], expected: hash.digest('hex').slice(0, 10), files };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { expected } = stamps();
  const sw = readFileSync(path('sw.js'), 'utf8');
  writeFileSync(path('sw.js'), sw.replace(VERSION, `const VERSION = '${expected}'`));
  console.log(`sw.js: ${expected}`);
}
