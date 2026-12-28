// Scelta delle accordature che compaiono nella ghiera e nel ventaglio.
import { setupPanel } from './panel.js';
import { CHROMATIC, TUNINGS } from './tuning.js';

const $ = (id) => document.getElementById(id);
const ALL = [...TUNINGS, CHROMATIC];
const list = $('tuningChoices');

const boxes = ALL.map((tuning) => {
  const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: tuning.id });
  const name = Object.assign(document.createElement('span'), { textContent: tuning.name });
  const notes = Object.assign(document.createElement('span'), {
    className: 'notes',
    textContent: tuning.chromatic ? 'Any note' : tuning.strings.map((s) => s.letter + s.accidental).join(' '),
  });
  const label = document.createElement('label');
  label.append(box, name, notes);
  const item = document.createElement('li');
  item.append(label);
  list.append(item);
  return box;
});

setupPanel($('tunings'), $('openTunings'));

/** handler riceve gli id delle accordature tolte, separati da virgole. */
export const onVisible = (handler) => list.addEventListener('change', () => {
  handler(boxes.filter((box) => !box.checked).map((box) => box.value).join(','));
});

export function showVisible(visible) {
  for (const box of boxes) {
    box.checked = visible.some(({ id }) => id === box.value);
    box.disabled = box.checked && visible.length === 1; // almeno una resta
  }
  $('tuningsHint').textContent = visible.length === ALL.length ? 'Choose which ones to swipe through' : `${visible.length} of ${ALL.length} shown`;
}
