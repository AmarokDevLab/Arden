// Entrada unificada: teclado, ratón, pantalla táctil (joystick virtual) y mando.
import { clamp } from './util.js';

export const input = {
  mx: 0, my: 0,             // movimiento analógico -1..1
  ax: 0, ay: 0,             // dirección de apuntado manual (stick derecho)
  aimMode: 'auto',          // auto | mouse | stick
  mouseX: 0, mouseY: 0,     // posición del ratón en pantalla (CSS px)
  fire: false,              // disparo mantenido
  device: 'kb',             // kb | pad | touch
  pressed: new Set()        // acciones de un solo pulso: dodge, skill, swap, interact, pause, up, down, left, right, accept, back
};

const keys = new Set();
let mouseFire = false, keyFire = false, touchFire = false, padFire = false, lastMouseMove = 0;
let touchMove = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const padPrev = new Array(17).fill(false);
let padAxesPrev = { x: 0, y: 0 };

export function consume(action) {
  if (input.pressed.has(action)) { input.pressed.delete(action); return true; }
  return false;
}
export function endFrame() { input.pressed.clear(); }

const KEYMAP = {
  Space: 'dodge', ShiftLeft: 'dodge', ShiftRight: 'dodge',
  KeyQ: 'swap', KeyE: 'interact', KeyF: 'skill', KeyR: 'skill', KeyM: 'map', Tab: 'map',
  Escape: 'pause', KeyP: 'pause',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  Enter: 'accept'
};

export function initInput(canvas, touchRoot) {
  addEventListener('keydown', e => {
    if (e.repeat) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    input.device = 'kb';
    keys.add(e.code);
    const act = KEYMAP[e.code];
    if (act) input.pressed.add(act);
    if (e.code === 'Escape') input.pressed.add('back');
    if (e.code === 'KeyJ' || e.code === 'KeyK') keyFire = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && document.activeElement === document.body) e.preventDefault();
  });
  addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'KeyJ' || e.code === 'KeyK') keyFire = false;
  });
  addEventListener('blur', () => { keys.clear(); keyFire = mouseFire = touchFire = false; });

  canvas.addEventListener('mousemove', e => {
    input.mouseX = e.clientX; input.mouseY = e.clientY; lastMouseMove = performance.now();
    if (input.device !== 'touch') input.device = 'kb';
  });
  canvas.addEventListener('mousedown', e => {
    if (e.button === 0) { mouseFire = true; lastMouseMove = performance.now(); input.mouseX = e.clientX; input.mouseY = e.clientY; }
    if (e.button === 2) input.pressed.add('skill');
  });
  addEventListener('mouseup', e => { if (e.button === 0) mouseFire = false; });
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  // Joystick virtual: aparece donde el dedo toca la mitad izquierda.
  const stick = touchRoot.querySelector('.stick'), knob = touchRoot.querySelector('.knob');
  const zone = touchRoot.querySelector('.move-zone');
  zone.addEventListener('pointerdown', e => {
    input.device = 'touch';
    touchMove = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
    zone.setPointerCapture(e.pointerId);
    stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; stick.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== touchMove.id) return;
    touchMove.x = e.clientX; touchMove.y = e.clientY;
    const dx = touchMove.x - touchMove.ox, dy = touchMove.y - touchMove.oy, len = Math.hypot(dx, dy), max = 48;
    const k = len > max ? max / len : 1;
    knob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
  });
  const endMove = e => { if (e.pointerId === touchMove.id) { touchMove.id = null; stick.classList.remove('on'); } };
  zone.addEventListener('pointerup', endMove); zone.addEventListener('pointercancel', endMove);

  const bind = (sel, down, up) => {
    const el = touchRoot.querySelector(sel);
    el.addEventListener('pointerdown', e => { e.preventDefault(); input.device = 'touch'; el.classList.add('down'); el.setPointerCapture(e.pointerId); down(); });
    const release = () => { el.classList.remove('down'); up?.(); };
    el.addEventListener('pointerup', release); el.addEventListener('pointercancel', release);
  };
  bind('.t-fire', () => { touchFire = true; input.pressed.add('fireTap'); }, () => { touchFire = false; });
  bind('.t-skill', () => input.pressed.add('skill'));
  bind('.t-swap', () => input.pressed.add('swap'));
  bind('.t-dodge', () => input.pressed.add('dodge'));
  bind('.t-pause', () => input.pressed.add('pause'));
  bind('.t-map', () => input.pressed.add('map'));
}

export function activePad() {
  try {
    for (const p of navigator.getGamepads?.() || []) if (p && p.connected) return p;
  } catch { /* sin permiso */ }
  return null;
}

const dead = v => Math.abs(v) < 0.22 ? 0 : (v - Math.sign(v) * 0.22) / 0.78;

export function pollInput() {
  let mx = 0, my = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;

  if (touchMove.id !== null) {
    const dx = touchMove.x - touchMove.ox, dy = touchMove.y - touchMove.oy, len = Math.hypot(dx, dy);
    if (len > 6) { const k = Math.min(1, len / 48) / len; mx = dx * k; my = dy * k; }
  }

  input.ax = 0; input.ay = 0; padFire = false;
  const pad = activePad();
  if (pad) {
    const b = i => !!pad.buttons[i]?.pressed || (pad.buttons[i]?.value ?? 0) > 0.5;
    const lx = dead(pad.axes[0] || 0), ly = dead(pad.axes[1] || 0);
    let px = lx + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), py = ly + (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    const rx = dead(pad.axes[2] || 0), ry = dead(pad.axes[3] || 0);
    const any = pad.buttons.some(x => x.pressed) || Math.abs(px) + Math.abs(py) + Math.abs(rx) + Math.abs(ry) > 0;
    if (any) input.device = 'pad';
    if (Math.abs(px) + Math.abs(py) > 0) { mx = px; my = py; }
    if (Math.hypot(rx, ry) > 0.35) { input.ax = rx; input.ay = ry; input.aimMode = 'stick'; }
    padFire = b(0) || b(7);
    const edge = (i, act) => { const now = b(i); if (now && !padPrev[i]) input.pressed.add(act); padPrev[i] = now; };
    edge(0, 'accept'); edge(1, 'dodge'); edge(1, 'back'); edge(2, 'interact'); edge(3, 'swap');
    edge(4, 'skill'); edge(5, 'skill'); edge(9, 'pause'); edge(8, 'map');
    edge(12, 'up'); edge(13, 'down'); edge(14, 'left'); edge(15, 'right');
    // El stick también navega menús con un pulso por inclinación.
    const sx = lx > 0.6 ? 1 : lx < -0.6 ? -1 : 0, sy = ly > 0.6 ? 1 : ly < -0.6 ? -1 : 0;
    if (sx && sx !== padAxesPrev.x) input.pressed.add(sx > 0 ? 'right' : 'left');
    if (sy && sy !== padAxesPrev.y) input.pressed.add(sy > 0 ? 'down' : 'up');
    padAxesPrev = { x: sx, y: sy };
  }

  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  input.mx = clamp(mx, -1, 1); input.my = clamp(my, -1, 1);
  input.fire = mouseFire || keyFire || touchFire || padFire;
  if (input.aimMode !== 'stick' || !(input.ax || input.ay)) {
    input.aimMode = input.device === 'kb' && (mouseFire || performance.now() - lastMouseMove < 1500) ? 'mouse' : 'auto';
  }
}

export function rumble(strong = 0.4, ms = 120) {
  const pad = activePad();
  try { pad?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }); } catch { /* sin vibración */ }
}
