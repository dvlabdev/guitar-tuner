// Elenco delle accordature: quali mostrare nella ghiera, e quelle dell'utente da modificare.
import { MAX_CUSTOM } from './custom.js';
import { setupPanel } from './panel.js';

const $ = (id) => document.getElementById(id);
const list = $('tuningChoices');
let shown = []; // elenco disegnato
let boxes = [];
let edit = () => {};

const create = (tag, properties) => Object.assign(document.createElement(tag), properties);

function row(tuning) {
  const box = create('input', { type: 'checkbox', value: tuning.id });
  const notes = tuning.chromatic ? 'Any note' : tuning.strings.map((s) => s.letter + s.accidental).join(' ');
  const label = document.createElement('label');
  label.append(box, create('span', { textContent: tuning.name }), create('span', { className: 'notes', textContent: notes }));
  const item = document.createElement('li');
  item.append(label);
  if (tuning.saved) {
    const button = create('button', {
      type: 'button',
      innerHTML: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500"/></svg>',
    });
    button.setAttribute('aria-label', `Edit ${tuning.name}`);
    button.addEventListener('click', () => edit(tuning));
    item.append(button);
  }
  list.append(item);
  return box;
}

setupPanel($('tunings'), $('openTunings'));

export const onEdit = (handler) => { edit = handler; };

/** handler riceve gli id delle accordature tolte, separati da virgole. */
export const onVisible = (handler) => list.addEventListener('change', () => {
  handler(boxes.filter((box) => !box.checked).map((box) => box.value).join(','));
});

export function showVisible(visible, all) {
  if (all !== shown) {
    shown = all;
    list.replaceChildren();
    boxes = all.map(row);
  }
  for (const box of boxes) {
    box.checked = visible.some(({ id }) => id === box.value);
    box.disabled = box.checked && visible.length === 1; // almeno una resta
  }
  const full = all.filter((tuning) => tuning.saved).length >= MAX_CUSTOM;
  $('newTuning').disabled = full;
  $('newTuningLabel').textContent = full ? `Up to ${MAX_CUSTOM} tunings of your own` : 'New tuning';
  $('tuningsHint').textContent = visible.length === all.length ? 'Choose or create your own' : `${visible.length} of ${all.length} shown`;
}
