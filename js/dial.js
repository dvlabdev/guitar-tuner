// Ghiera delle accordature: le note stanno su una faccia di un tamburo a sei
// lati, che ruota seguendo il dito e si ferma a scatti.
const FACE_DEG = 60;
const FACE_TRAVEL = 0.55; // quota di larghezza da percorrere per uno scatto
const START_PX = 10; // sotto questa soglia è un tocco sulla corda
const FLICK_PX_MS = 0.35; // un colpetto veloce basta a cambiare faccia
const SETTLE_MS = 260;
const HOLD_MS = 350; // dito quasi fermo dopo un piccolo scorrimento: si apre il ventaglio
const HOLD_PX = 4;

/** Scatto su cui fermarsi. position: facce percorse; speed: facce verso cui si va, in px/ms. */
export function settle(position, speed) {
  if (Math.abs(speed) < FLICK_PX_MS) return Math.round(position);
  return speed > 0 ? Math.ceil(position) : Math.floor(position);
}

/**
 * @param {HTMLElement} drum contiene il cilindro, che contiene la faccia attuale
 * @param {{makeFace: (offset: number) => HTMLElement, onPass: (offset: number) => void,
 *   onRelease: (offset: number) => void, onHold: (x: number, y: number) => void,
 *   onHoldMove: (x: number, y: number) => void, onHoldEnd: (cancelled: boolean) => void}} handlers offset: scatti dalla faccia attuale
 */
export function createDial(drum, { makeFace, onPass, onRelease, onHold, onHoldMove, onHoldEnd }) {
  const cylinder = drum.firstElementChild;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const faces = new Map();
  let pointer = null; // { id, x, lastX, lastTime, speed, turning, holding }
  let holdTimer = 0;
  let holdAt = null;
  let width = 0;
  let passed = 0;
  let settling = 0;
  let swallowClick = false;

  function turn(position) {
    for (const offset of [Math.floor(position), Math.ceil(position)]) {
      if (offset === 0 || faces.has(offset)) continue;
      const face = makeFace(offset);
      face.inert = true;
      face.classList.add('ghost');
      face.style.setProperty('--face', `${offset * FACE_DEG}deg`);
      faces.set(offset, face);
      cylinder.append(face);
    }
    cylinder.style.setProperty('--turn', `${-position * FACE_DEG}deg`);
    if (Math.round(position) !== passed) {
      passed = Math.round(position);
      onPass(passed);
    }
  }

  function begin() {
    pointer.turning = true;
    passed = 0;
    width = drum.clientWidth;
    drum.style.setProperty('--radius', `${width / 2 / Math.tan((FACE_DEG / 2) * (Math.PI / 180))}px`);
    drum.classList.add('turning');
    onPass(0);
  }

  function reset() {
    settling = 0;
    for (const face of faces.values()) face.remove();
    faces.clear();
    drum.classList.remove('turning', 'settling');
    cylinder.style.removeProperty('--turn');
  }

  function finish(offset) {
    reset();
    onRelease(offset);
  }

  // Il timer riparte a ogni movimento: scatta solo a dito fermo e vicino alla partenza.
  function watchHold(x, y) {
    if (holdAt && Math.hypot(x - holdAt.x, y - holdAt.y) < HOLD_PX) return;
    holdAt = { x, y };
    clearTimeout(holdTimer);
    if (Math.abs(positionAt(x)) >= 0.5) return;
    holdTimer = setTimeout(() => {
      pointer.holding = true;
      reset();
      onHold(x, y);
    }, HOLD_MS);
  }

  const positionAt = (x) => (pointer.x - x) / (width * FACE_TRAVEL);

  drum.addEventListener('pointerdown', (event) => {
    swallowClick = false;
    if (settling || pointer || !event.isPrimary || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, lastX: event.clientX, lastTime: event.timeStamp, speed: 0, turning: false };
  });
  drum.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer?.id) return;
    if (pointer.holding) {
      onHoldMove(event.clientX, event.clientY);
      return;
    }
    if (!pointer.turning) {
      if (Math.abs(event.clientX - pointer.x) < START_PX) return;
      pointer.x = event.clientX; // si parte da fermi, senza salto
      drum.setPointerCapture(event.pointerId);
      begin();
    }
    const elapsed = event.timeStamp - pointer.lastTime;
    if (elapsed > 0) {
      pointer.speed = 0.6 * ((pointer.lastX - event.clientX) / elapsed) + 0.4 * pointer.speed;
      pointer.lastX = event.clientX;
      pointer.lastTime = event.timeStamp;
    }
    turn(positionAt(event.clientX));
    watchHold(event.clientX, event.clientY);
  });

  function release(event, cancelled) {
    if (event.pointerId !== pointer?.id) return;
    clearTimeout(holdTimer);
    holdAt = null;
    const { turning, holding, speed, lastTime } = pointer;
    if (!turning) {
      pointer = null;
      return;
    }
    swallowClick = true;
    setTimeout(() => { swallowClick = false; }, 50); // il clic, se c'è, arriva subito
    if (holding) {
      pointer = null;
      onHoldEnd(cancelled);
      return;
    }
    const still = event.timeStamp - lastTime > 80; // dito fermo prima di alzarsi
    const target = cancelled ? 0 : settle(positionAt(event.clientX), still ? 0 : speed);
    pointer = null;
    if (reduced.matches) {
      finish(target);
      return;
    }
    drum.classList.add('settling');
    turn(target);
    settling = setTimeout(finish, SETTLE_MS, target);
  }
  drum.addEventListener('pointerup', (event) => release(event, false));
  drum.addEventListener('pointercancel', (event) => release(event, true));
  // Alzare il dito dopo la rotazione non deve bloccare una corda.
  drum.addEventListener('click', (event) => {
    if (swallowClick) event.stopPropagation();
    swallowClick = false;
  }, { capture: true });
}
