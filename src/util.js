// Utilidades compartidas: azar con semilla, matemáticas y almacenamiento seguro.
export const TILE = 24;
export const TAU = Math.PI * 2;

export function rng(seed) {
  let x = seed >>> 0;
  const next = () => {
    x += 0x6D2B79F5;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.int = (a, b) => a + Math.floor(next() * (b - a + 1));
  next.pick = arr => arr[Math.floor(next() * arr.length)];
  next.chance = p => next() < p;
  return next;
}

export const R = rng((Math.random() * 0xffffffff) >>> 0);
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => (ax - bx) ** 2 + (ay - by) ** 2;
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

export function shuffle(arr, r = R) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function weighted(entries, r = R) {
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = r() * total;
  for (const [value, w] of entries) { roll -= w; if (roll <= 0) return value; }
  return entries[entries.length - 1][0];
}

export const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin espacio o privado */ } },
  del(key) { try { localStorage.removeItem(key); } catch { /* nada */ } }
};
