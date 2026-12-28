// Pannello per creare o modificare un'accordatura: una colonna per corda.
import { NAME_LENGTH, autoName, canSet, notesOf } from './custom.js';
import { setupPanel } from './panel.js';
import { stringAt } from './tuning.js';

const $ = (id) => document.getElementById(id);
const dialog = $('editor');
const name = $('editorName');
const remove = $('editorDelete');
let midis = [];
let id = null; // null se è nuova
let confirming = false;
let handlers = { start: () => null, save: () => {}, remove: () => {} };

const pegs = Array.from({ length: 6 }, (_, i) => {
  const peg = document.createElement('div');
  peg.className = 'peg';
  peg.style.setProperty('--gauge', `${7 - i}px`);
  peg.setAttribute('role', 'group');
  peg.setAttribute('aria-label', `String ${6 - i}`);
  const step = (delta, label, path) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    button.addEventListener('click', () => {
      midis[i] += delta;
      show();
    });
    return button;
  };
  const up = step(1, 'Higher', 'M6 15l6-6 6 6');
  const down = step(-1, 'Lower', 'M6 9l6 6 6-6');
  const note = document.createElement('output');
  peg.append(up, note, down);
  $('pegs').append(peg);
  return { up, down, note };
});

function show() {
  pegs.forEach(({ up, down, note }, i) => {
    const { letter, accidental, octave } = stringAt(6 - i, midis[i]);
    note.innerHTML = `${letter}${accidental}<small>${octave}</small>`;
    up.disabled = !canSet(midis, i, midis[i] + 1);
    down.disabled = !canSet(midis, i, midis[i] - 1);
  });
  name.placeholder = autoName(midis);
}

function askAgain(on) {
  confirming = on;
  remove.textContent = on ? 'Tap again to delete' : 'Delete';
}

function prepare(tuning, saved) {
  id = saved?.id ?? null;
  midis = notesOf(tuning);
  name.value = saved?.name ?? '';
  $('editorTitle').textContent = saved ? 'Edit tuning' : 'New tuning';
  remove.hidden = !saved;
  askAgain(false);
  show();
}

name.maxLength = NAME_LENGTH;
name.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') name.blur(); // chiude la tastiera, non salva
});
// Una nuova parte dalle note dell'accordatura in uso.
const open = setupPanel(dialog, $('newTuning'), () => prepare(handlers.start(), null));
$('editorSave').addEventListener('click', () => {
  dialog.close();
  handlers.save({ id, name: name.value.trim().slice(0, NAME_LENGTH), midis: [...midis] });
});
remove.addEventListener('click', () => {
  if (!confirming) {
    askAgain(true);
    return;
  }
  dialog.close();
  handlers.remove(id);
});

/** start: accordatura da cui partire; save riceve { id, name, midis }, con id null se è nuova. */
export const onEditor = (given) => { handlers = given; };

export const editTuning = (tuning) => open(() => prepare(tuning, tuning.saved));
