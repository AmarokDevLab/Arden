// Generación de pisos: salas en una cuadrícula unidas por pasillos cortos con puertas.
import { rng, TILE } from './util.js';
import { FLOORS_PER_WORLD } from './data.js';

export const T = { VOID: 0, FLOOR: 1, WALL: 2, DOOR: 3, CRATE: 4, PILLAR: 5 };
const SLOT = 26, GRID = 5;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generateFloor(floorIndex, seed) {
  const r = rng(seed);
  const sub = floorIndex % FLOORS_PER_WORLD;
  const isBoss = sub === FLOORS_PER_WORLD - 1;
  const count = isBoss ? 4 : Math.min(9, 6 + Math.floor(floorIndex / 2));

  // 1. Grafo de salas en la cuadrícula.
  const rooms = [], at = new Map();
  const key = (x, y) => x + ',' + y;
  const addRoom = (gx, gy, parent) => {
    const room = { id: rooms.length, gx, gy, links: [], kind: 'combat', depth: parent ? parent.depth + 1 : 0 };
    rooms.push(room); at.set(key(gx, gy), room);
    if (parent) { room.links.push(parent.id); parent.links.push(room.id); }
    return room;
  };
  addRoom(2, 2, null);
  let guard = 0;
  while (rooms.length < count && guard++ < 500) {
    // En el piso del jefe la cadena es lineal; en los demás se ramifica.
    const base = isBoss ? rooms[rooms.length - 1] : rooms[Math.floor(r() * rooms.length)];
    const [dx, dy] = DIRS[Math.floor(r() * 4)];
    const gx = base.gx + dx, gy = base.gy + dy;
    if (gx < 0 || gy < 0 || gx >= GRID || gy >= GRID || at.has(key(gx, gy))) continue;
    if (!isBoss && base.links.length >= 3) continue;
    addRoom(gx, gy, base);
  }
  // Un atajo extra para que el piso no sea siempre un árbol.
  if (!isBoss) {
    for (const a of rooms) {
      if (r() > 0.25) continue;
      for (const [dx, dy] of DIRS) {
        const b = at.get(key(a.gx + dx, a.gy + dy));
        if (b && !a.links.includes(b.id) && a.kind !== 'start' && b.id !== 0 && a.id !== 0) { a.links.push(b.id); b.links.push(a.id); break; }
      }
    }
  }

  // 2. Tipos de sala.
  const depth = bfsDepth(rooms);
  rooms.forEach((rm, i) => rm.depth = depth[i]);
  const far = rooms.slice(1).sort((a, b) => b.depth - a.depth || b.links.length - a.links.length)[0];
  rooms[0].kind = 'start';
  far.kind = isBoss ? 'boss' : 'portal';
  const rest = rooms.filter(rm => rm.kind === 'combat').sort((a, b) => a.links.length - b.links.length || r() - 0.5);
  const special = [];
  special.push('treasure');
  if (!isBoss && (sub === 1 || sub === 3)) special.push('shop');
  if (!isBoss && sub === 2) special.push('challenge');
  const minCombat = isBoss ? 1 : 2;
  for (const kind of special) if (rest.length > minCombat) rest.shift().kind = kind;

  // 3. Rectángulos de las salas.
  let minGX = 9, minGY = 9, maxGX = 0, maxGY = 0;
  for (const rm of rooms) { minGX = Math.min(minGX, rm.gx); minGY = Math.min(minGY, rm.gy); maxGX = Math.max(maxGX, rm.gx); maxGY = Math.max(maxGY, rm.gy); }
  const w = (maxGX - minGX + 1) * SLOT, h = (maxGY - minGY + 1) * SLOT;
  const tiles = new Uint8Array(w * h);
  const doorRoom = new Int16Array(w * h).fill(-1);
  const idx = (x, y) => y * w + x;
  for (const rm of rooms) {
    let rw, rh;
    if (rm.kind === 'boss') { rw = 23; rh = 19; }
    else if (rm.kind === 'start' || rm.kind === 'portal' || rm.kind === 'treasure' || rm.kind === 'shop') { rw = 11; rh = 9; }
    else { rw = 13 + 2 * Math.floor(r() * 4); rh = 11 + 2 * Math.floor(r() * 3); }
    rm.cx = (rm.gx - minGX) * SLOT + SLOT / 2; rm.cy = (rm.gy - minGY) * SLOT + SLOT / 2;
    rm.x0 = rm.cx - (rw >> 1); rm.x1 = rm.x0 + rw - 1; rm.y0 = rm.cy - (rh >> 1); rm.y1 = rm.y0 + rh - 1;
    for (let y = rm.y0 - 1; y <= rm.y1 + 1; y++) for (let x = rm.x0 - 1; x <= rm.x1 + 1; x++) {
      const inside = x >= rm.x0 && x <= rm.x1 && y >= rm.y0 && y <= rm.y1;
      tiles[idx(x, y)] = inside ? T.FLOOR : T.WALL;
    }
    rm.doors = [];
  }

  // 4. Pasillos de 3 casillas con puertas en ambos extremos.
  const carved = new Set();
  for (const a of rooms) for (const bid of a.links) {
    const b = rooms[bid], pair = Math.min(a.id, b.id) + '-' + Math.max(a.id, b.id);
    if (carved.has(pair)) continue; carved.add(pair);
    const horizontal = a.gy === b.gy;
    const [p, q] = horizontal ? (a.gx < b.gx ? [a, b] : [b, a]) : (a.gy < b.gy ? [a, b] : [b, a]);
    if (horizontal) {
      const cy = p.cy;
      for (let x = p.x1 + 1; x <= q.x0 - 1; x++) {
        for (let dy = -2; dy <= 2; dy++) {
          const i = idx(x, cy + dy);
          if (Math.abs(dy) === 2) { if (tiles[i] !== T.FLOOR) tiles[i] = T.WALL; }
          else if (x === p.x1 + 1 || x === q.x0 - 1) { tiles[i] = T.DOOR; const owner = x === p.x1 + 1 ? p : q; doorRoom[i] = owner.id; owner.doors.push(i); }
          else tiles[i] = T.FLOOR;
        }
      }
    } else {
      const cx = p.cx;
      for (let y = p.y1 + 1; y <= q.y0 - 1; y++) {
        for (let dx = -2; dx <= 2; dx++) {
          const i = idx(cx + dx, y);
          if (Math.abs(dx) === 2) { if (tiles[i] !== T.FLOOR) tiles[i] = T.WALL; }
          else if (y === p.y1 + 1 || y === q.y0 - 1) { tiles[i] = T.DOOR; const owner = y === p.y1 + 1 ? p : q; doorRoom[i] = owner.id; owner.doors.push(i); }
          else tiles[i] = T.FLOOR;
        }
      }
    }
  }

  // 5. Obstáculos: cajas rompibles y pilares, nunca sobre las líneas centrales (donde están las puertas).
  const crates = new Map();
  for (const rm of rooms) {
    if (rm.kind === 'boss') {
      for (const [ox, oy] of [[-6, -4], [5, -4], [-6, 3], [5, 3]]) for (let ay = 0; ay < 2; ay++) for (let ax = 0; ax < 2; ax++) tiles[idx(rm.cx + ox + ax, rm.cy + oy + ay)] = T.PILLAR;
      continue;
    }
    if (rm.kind !== 'combat' && rm.kind !== 'challenge') continue;
    const hw = rm.cx - rm.x0, hh = rm.cy - rm.y0;
    const pattern = Math.floor(r() * 5);
    const put = (dx, dy, type) => {
      const x = rm.cx + dx, y = rm.cy + dy;
      if (Math.abs(dx) <= 1 || Math.abs(dy) <= 1) return;               // libre la cruz central
      if (x <= rm.x0 || x >= rm.x1 || y <= rm.y0 || y >= rm.y1) return;   // libre el borde
      tiles[idx(x, y)] = type; if (type === T.CRATE) crates.set(idx(x, y), 6);
    };
    if (pattern === 0) for (const sx of [-1, 1]) for (const sy of [-1, 1]) { put(sx * 3, sy * 3, T.PILLAR); put(sx * 4, sy * 3, T.PILLAR); }
    else if (pattern === 1) for (let i = 0; i < 10; i++) put(r.int(-hw + 1, hw - 1), r.int(-hh + 1, hh - 1), T.CRATE);
    else if (pattern === 2) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (let k = 2; k <= Math.min(hw, hh) - 2; k++) put(sx * k, sy * k, k % 2 ? T.CRATE : T.PILLAR);
    else if (pattern === 3) for (const sx of [-1, 1]) { for (let dy = -hh + 2; dy <= hh - 2; dy++) put(sx * (hw - 3), dy, T.CRATE); }
    else for (let i = 0; i < 6; i++) { const dx = r.int(-hw + 2, hw - 2), dy = r.int(-hh + 2, hh - 2); put(dx, dy, T.PILLAR); put(dx + 1, dy, T.CRATE); }
  }

  return { w, h, tiles, doorRoom, rooms, crates, floorIndex, isBoss, seed, world: Math.floor(floorIndex / FLOORS_PER_WORLD), sub };
}

function bfsDepth(rooms) {
  const d = rooms.map(() => -1); d[0] = 0; const q = [0];
  while (q.length) { const c = q.shift(); for (const n of rooms[c].links) if (d[n] < 0) { d[n] = d[c] + 1; q.push(n); } }
  return d;
}

// Consultas de colisión.
export function isSolidTile(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  const i = ty * map.w + tx, t = map.tiles[i];
  if (t === T.FLOOR) return false;
  if (t === T.DOOR) { const rm = map.rooms[map.doorRoom[i]]; return !!rm?.locked; }
  return true;
}
export const solidAt = (map, px, py) => isSolidTile(map, Math.floor(px / TILE), Math.floor(py / TILE));

export function roomAt(map, px, py, margin = 0) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  return map.rooms.find(rm => tx >= rm.x0 + margin && tx <= rm.x1 - margin && ty >= rm.y0 + margin && ty <= rm.y1 - margin) || null;
}
