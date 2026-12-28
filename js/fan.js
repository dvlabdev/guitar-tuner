// Ventaglio delle accordature: una stecca per voce, a semicerchio sopra il dito.
const SVG = 'http://www.w3.org/2000/svg';
const HUB = 40; // raggio del centro, dove non si sceglie nulla
const OUTSIDE = 32; // tolleranza oltre il bordo
const OPEN_PX = 14; // il dito deve muoversi prima di scegliere

/** Stecca sotto il dito, da sinistra a destra, o null. dx, dy dal perno, con dy verso il basso. */
export function bladeAt(dx, dy, radius, count) {
  const distance = Math.hypot(dx, dy);
  if (distance < HUB || distance > radius + OUTSIDE || dy > HUB / 2) return null;
  const turn = Math.atan2(Math.max(-dy, 0), dx) / Math.PI; // 0 a destra, 1 a sinistra
  return Math.min(Math.floor((1 - turn) * count), count - 1);
}

function create(tag, attributes, text = '') {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.textContent = text;
  return node;
}

export class Fan {
  #host;
  #names = [];
  #svg = null;
  #pivot = null; // { x, y } nello schermo
  #start = null;
  #radius = 0;
  #blades = [];
  #chosen = null;

  constructor(host) {
    this.#host = host;
  }

  set names(names) {
    this.#names = names;
  }

  /** Si apre sopra la ghiera, largo quanto lo schermo permette. */
  open(area, current, finger) {
    const host = this.#host.getBoundingClientRect();
    this.#pivot = { x: area.left + area.width / 2, y: area.top + area.height * 0.6 };
    this.#radius = Math.min(area.width / 2 + 16, this.#pivot.y - host.top - 8, 200);
    this.#start = finger;
    this.#chosen = null;
    const r = this.#radius;
    const step = 180 / this.#names.length;
    const half = (step / 2) * (Math.PI / 180);
    const at = (radius, angle) => `${radius * Math.cos(angle)} ${radius * Math.sin(angle)}`;
    const shape = `M${at(HUB, -half)}L${at(r, -half)}A${r} ${r} 0 0 1 ${at(r, half)}L${at(HUB, half)}A${HUB} ${HUB} 0 0 0 ${at(HUB, -half)}Z`;

    this.#svg = create('svg', { class: 'fan', viewBox: `${-r - 2} ${-r - 2} ${2 * r + 4} ${r + 22}`, 'aria-hidden': 'true' });
    this.#svg.style.cssText = `left:${this.#pivot.x - host.left - r - 2}px;top:${this.#pivot.y - host.top - r - 2}px;width:${2 * r + 4}px`;
    this.#blades = this.#names.map((name, i) => {
      const angle = 180 - (i + 0.5) * step;
      const blade = create('g', { class: i === current ? 'blade current' : 'blade' });
      blade.style.setProperty('--angle', `${-angle}deg`);
      // Nella metà sinistra la scritta si gira, per non leggersi capovolta.
      const flip = angle > 90;
      blade.append(create('path', { d: shape }), create('text', {
        x: flip ? -(r - 10) : r - 10,
        dy: '0.35em',
        'text-anchor': flip ? 'start' : 'end',
        ...(flip && { transform: 'rotate(180)' }),
      }, name));
      this.#svg.append(blade);
      return blade;
    });
    this.#host.append(this.#svg);
    // Un nome largo si stringe per restare nella sua stecca.
    const room = r - HUB - 16;
    for (const text of this.#svg.querySelectorAll('text')) {
      if (text.getComputedTextLength() <= room) continue;
      text.setAttribute('textLength', room);
      text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
  }

  /** Aggiorna la scelta e restituisce l'indice, o null se il dito è fuori. */
  move(x, y) {
    if (this.#start && Math.hypot(x - this.#start.x, y - this.#start.y) < OPEN_PX) return null;
    this.#start = null;
    const chosen = bladeAt(x - this.#pivot.x, y - this.#pivot.y, this.#radius, this.#names.length);
    if (chosen !== this.#chosen) {
      this.#blades[this.#chosen]?.classList.remove('chosen');
      this.#blades[chosen]?.classList.add('chosen');
      this.#chosen = chosen;
    }
    return chosen;
  }

  close() {
    this.#svg?.remove();
    this.#svg = null;
    return this.#chosen;
  }
}
