// Laberinto vivo: pasillos de 2 casillas, cámaras incrustadas con puertas, llaves, reliquias,
// braseros, flores y trampas. Los muros entre celdas pueden moverse durante la partida.
import { rng, TILE } from './util.js';
import { FLOORS_PER_WORLD } from './data.js';

export const T = { VOID: 0, FLOOR: 1, WALL: 2, DOOR: 3, PILLAR: 5 };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Celda (i,j) ocupa las casillas 3i+1..3i+2 × 3j+1..3j+2. Los muros entre celdas son de 1 casilla.
export function generateFloor(floorIndex, seed) {
  const r = rng(seed);
  const world = Math.floor(floorIndex / FLOORS_PER_WORLD), sub = floorIndex % FLOORS_PER_WORLD;
  const isBoss = sub === FLOORS_PER_WORLD - 1;
  const cw = Math.min(19, 12 + world * 2 + Math.floor(sub / 2)), ch = cw;
  const w = cw * 3 + 1, h = ch * 3 + 1;
  const tiles = new Uint8Array(w * h).fill(T.WALL);
  const idx = (x, y) => y * w + x;
  // Muros: hOpen[j*cw+i] entre (i,j)-(i+1,j); vOpen[j*cw+i] entre (i,j)-(i,j+1).
  const hOpen = new Uint8Array(cw * ch), vOpen = new Uint8Array(cw * ch);

  // 1. Árbol de expansión (DFS) + algunos atajos.
  const visited = new Uint8Array(cw * ch), stack = [[0, 0]]; visited[0] = 1;
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const opts = DIRS.map(([dx, dy]) => [i + dx, j + dy, dx, dy]).filter(([a, b]) => a >= 0 && b >= 0 && a < cw && b < ch && !visited[b * cw + a]);
    if (!opts.length) { stack.pop(); continue; }
    const [a, b, dx, dy] = opts[Math.floor(r() * opts.length)];
    setWall(hOpen, vOpen, cw, i, j, dx, dy, 1);
    visited[b * cw + a] = 1; stack.push([a, b]);
  }
  for (let k = 0; k < cw * ch * 0.08; k++) {
    const i = r.int(0, cw - 2), j = r.int(0, ch - 2);
    if (r() < 0.5) hOpen[j * cw + i] = 1; else vOpen[j * cw + i] = 1;
  }

  // 2. Cámaras (rectángulos de celdas que no se tocan).
  const cellRoom = new Int16Array(cw * ch).fill(-1);
  const rooms = [];
  const fits = (i0, j0, sw, sh) => {
    if (i0 < 0 || j0 < 0 || i0 + sw > cw || j0 + sh > ch) return false;
    for (let j = j0 - 1; j <= j0 + sh; j++) for (let i = i0 - 1; i <= i0 + sw; i++)
      if (i >= 0 && j >= 0 && i < cw && j < ch && cellRoom[j * cw + i] >= 0) return false;
    return true;
  };
  const addRoom = (kind, i0, j0, sw, sh) => {
    const room = { id: rooms.length, kind, i0, j0, i1: i0 + sw - 1, j1: j0 + sh - 1,
      x0: 3 * i0 + 1, y0: 3 * j0 + 1, x1: 3 * (i0 + sw - 1) + 2, y1: 3 * (j0 + sh - 1) + 2, doors: [] };
    room.cx = (room.x0 + room.x1) >> 1; room.cy = (room.y0 + room.y1) >> 1;
    for (let j = j0; j < j0 + sh; j++) for (let i = i0; i < i0 + sw; i++) cellRoom[j * cw + i] = room.id;
    rooms.push(room); return room;
  };
  addRoom('start', 0, 0, 2, 2);
  // La Gran Puerta va en la celda más lejana del inicio.
  const cellDist = cellBfs(cw, ch, hOpen, vOpen, 0);
  let far = 0; for (let k = 0; k < cw * ch; k++) if (cellDist[k] > cellDist[far]) far = k;
  const gs = isBoss ? 4 : 3;
  let gi = Math.min(cw - gs, Math.max(0, (far % cw) - 1)), gj = Math.min(ch - gs, Math.max(0, Math.floor(far / cw) - 1));
  if (!fits(gi, gj, gs, gs)) { gi = cw - gs; gj = ch - gs; }
  addRoom(isBoss ? 'boss' : 'gate', gi, gj, gs, gs);
  const wanted = ['treasure', 'puzzle', 'combat', 'combat'];
  if (floorIndex >= 1) wanted.push(r() < 0.5 ? 'flechas' : 'puzzle');
  if (floorIndex >= 3) wanted.push('combat');
  if (cw >= 16) wanted.push('combat', 'treasure');
  for (const kind of wanted) {
    const sz = kind === 'treasure' ? 2 : 3;
    for (let t = 0; t < 80; t++) {
      const i0 = r.int(0, cw - sz), j0 = r.int(0, ch - sz);
      if (i0 + j0 < 4) continue;
      if (fits(i0, j0, sz, sz)) { addRoom(kind, i0, j0, sz, sz); break; }
    }
  }

  // 3. Volcar celdas y muros abiertos a casillas.
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) tiles[idx(3 * i + 1 + x, 3 * j + 1 + y)] = T.FLOOR;
    if (hOpen[j * cw + i] && i < cw - 1) { tiles[idx(3 * i + 3, 3 * j + 1)] = T.FLOOR; tiles[idx(3 * i + 3, 3 * j + 2)] = T.FLOOR; }
    if (vOpen[j * cw + i] && j < ch - 1) { tiles[idx(3 * i + 1, 3 * j + 3)] = T.FLOOR; tiles[idx(3 * i + 2, 3 * j + 3)] = T.FLOOR; }
  }
  const doorRoom = new Int16Array(w * h).fill(-1);
  for (const rm of rooms) {
    for (let y = rm.y0; y <= rm.y1; y++) for (let x = rm.x0; x <= rm.x1; x++) tiles[idx(x, y)] = T.FLOOR;
    // Huecos en el perímetro = puertas.
    for (let y = rm.y0 - 1; y <= rm.y1 + 1; y++) for (let x = rm.x0 - 1; x <= rm.x1 + 1; x++) {
      const edge = x === rm.x0 - 1 || x === rm.x1 + 1 || y === rm.y0 - 1 || y === rm.y1 + 1;
      if (!edge || x < 0 || y < 0 || x >= w || y >= h) continue;
      if (tiles[idx(x, y)] === T.FLOOR) { tiles[idx(x, y)] = T.DOOR; doorRoom[idx(x, y)] = rm.id; rm.doors.push(idx(x, y)); }
    }
  }
  // Pilares en las cámaras de combate y en la del jefe.
  for (const rm of rooms) {
    if (rm.kind === 'combat' || rm.kind === 'flechas') for (const [dx, dy] of [[-2, -2], [3, -2], [-2, 3], [3, 3]]) if (rm.kind === 'combat') tiles[idx(rm.cx + dx, rm.cy + dy)] = T.PILLAR;
    if (rm.kind === 'boss') for (const [dx, dy] of [[-3, -3], [4, -3], [-3, 4], [4, 4]]) tiles[idx(rm.cx + dx, rm.cy + dy)] = T.PILLAR;
  }

  const map = { w, h, cw, ch, tiles, doorRoom, rooms, cellRoom, hOpen, vOpen, floorIndex, isBoss, world, sub, seed };

  // 4. Objetos del laberinto.
  const dist = tileBfs(map, rooms[0].cx, rooms[0].cy);
  map.dist = dist;
  const corridorCells = [], deadEnds = [];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    if (cellRoom[j * cw + i] >= 0) continue;
    const links = cellLinks(map, i, j).length;
    corridorCells.push([i, j]);
    if (links === 1) deadEnds.push([i, j]);
  }
  const used = new Set();
  const cellTile = ([i, j]) => [3 * i + 1 + r.int(0, 1), 3 * j + 1 + r.int(0, 1)];
  const take = (list, minStart, minSep, placed) => {
    const cands = list.filter(c => !used.has(c[1] * cw + c[0]) && dist[idx(3 * c[0] + 1, 3 * c[1] + 1)] >= minStart && placed.every(p => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) >= minSep));
    if (!cands.length) return null;
    const c = cands[Math.floor(r() * cands.length)]; used.add(c[1] * cw + c[0]); placed.push(c); return c;
  };
  const items = [];
  const totalKeys = 3 + world;
  const keyRooms = rooms.filter(rm => rm.kind === 'puzzle' || rm.kind === 'flechas').concat(rooms.filter(rm => rm.kind === 'combat').slice(0, 1));
  const chamberKeys = Math.min(totalKeys - 1, keyRooms.length);
  keyRooms.slice(0, chamberKeys).forEach(rm => rm.givesKey = true);
  const keyCells = [];
  for (let k = 0; k < totalKeys - chamberKeys; k++) {
    const c = take(deadEnds, 18, 5, keyCells) || take(corridorCells, 14, 4, keyCells) || take(corridorCells, 0, 0, keyCells);
    if (c) { const [x, y] = cellTile(c); items.push({ kind: 'key', tx: x, ty: y }); }
  }
  const relicCells = [];
  for (let k = 0; k < 6 + Math.floor(floorIndex / 2); k++) {
    const c = take(deadEnds, 8, 3, relicCells) || take(corridorCells, 8, 3, relicCells);
    if (c) { const [x, y] = cellTile(c); items.push({ kind: 'relic', tx: x, ty: y }); }
  }
  const brazierCells = [];
  for (let k = 0; k < 3 + Math.floor(cw / 5); k++) {
    const c = take(corridorCells, 10, 6, brazierCells);
    if (c) items.push({ kind: 'brazier', tx: 3 * c[0] + 1, ty: 3 * c[1] + 1 });
  }
  const flowerCells = [];
  for (let k = 0; k < 2 + world; k++) {
    const c = take(corridorCells, 12, 6, flowerCells);
    if (c) { const [x, y] = cellTile(c); items.push({ kind: 'flower', tx: x, ty: y }); }
  }
  // Trampas: pares de pinchos en los pasos entre celdas.
  const traps = new Set();
  const gaps = [];
  for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
    if (cellRoom[j * cw + i] >= 0) continue;
    if (i < cw - 1 && hOpen[j * cw + i] && cellRoom[j * cw + i + 1] < 0) gaps.push([idx(3 * i + 3, 3 * j + 1), idx(3 * i + 3, 3 * j + 2)]);
    if (j < ch - 1 && vOpen[j * cw + i] && cellRoom[(j + 1) * cw + i] < 0) gaps.push([idx(3 * i + 1, 3 * j + 3), idx(3 * i + 2, 3 * j + 3)]);
  }
  const trapCount = Math.min(gaps.length, 6 + floorIndex * 2);
  for (let k = 0, guard = 0; k < trapCount && guard < 400; guard++) {
    const g = gaps[Math.floor(r() * gaps.length)];
    if (dist[g[0]] < 12 || traps.has(g[0])) continue;
    traps.add(g[0]); traps.add(g[1]); k++;
  }
  // Monstruos que rondan el laberinto.
  const monsterCells = [];
  const monsters = [];
  for (let k = 0; k < Math.min(24, 6 + Math.floor(floorIndex * 1.3)); k++) {
    const c = take(corridorCells, 14, 3, monsterCells);
    if (c) monsters.push({ tx: 3 * c[0] + 1, ty: 3 * c[1] + 1 });
  }
  Object.assign(map, { items, traps, monsters, totalKeys });

  // 5. Contenido de las cámaras de acertijo.
  for (const rm of rooms) {
    if (rm.kind !== 'puzzle') continue;
    rm.puzzle = r() < 0.5 ? 'runas' : 'bloques';
    if (rm.puzzle === 'runas') {
      rm.plates = [[-2, -2], [3, -2], [-2, 3], [3, 3]].map(([dx, dy]) => ({ x: rm.cx + dx, y: rm.cy + dy }));
      const order = [0, 1, 2, 3].sort(() => r() - 0.5);
      rm.sequence = order.slice(0, floorIndex >= 5 ? 4 : 3);
    } else {
      rm.blocks = [{ x: rm.x0 + 2, y: rm.cy }];
      rm.goals = [{ x: rm.x1 - 1, y: rm.cy }];
      if (floorIndex >= 3) { rm.blocks.push({ x: rm.cx + 1, y: rm.y0 + 2 }); rm.goals.push({ x: rm.cx + 1, y: rm.y1 - 1 }); }
      rm.blocksInit = rm.blocks.map(b => ({ ...b }));
    }
  }
  return map;
}

function setWall(hOpen, vOpen, cw, i, j, dx, dy, v) {
  if (dx === 1) hOpen[j * cw + i] = v; else if (dx === -1) hOpen[j * cw + i - 1] = v;
  else if (dy === 1) vOpen[j * cw + i] = v; else vOpen[(j - 1) * cw + i] = v;
}

function cellLinks(map, i, j) {
  const { cw, ch, hOpen, vOpen } = map, out = [];
  if (i < cw - 1 && hOpen[j * cw + i]) out.push([i + 1, j]);
  if (i > 0 && hOpen[j * cw + i - 1]) out.push([i - 1, j]);
  if (j < ch - 1 && vOpen[j * cw + i]) out.push([i, j + 1]);
  if (j > 0 && vOpen[(j - 1) * cw + i]) out.push([i, j - 1]);
  return out;
}

function cellBfs(cw, ch, hOpen, vOpen, start) {
  const d = new Int32Array(cw * ch).fill(-1); d[start] = 0; const q = [start];
  const map = { cw, ch, hOpen, vOpen };
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    for (const [a, b] of cellLinks(map, c % cw, Math.floor(c / cw))) { const n = b * cw + a; if (d[n] < 0) { d[n] = d[c] + 1; q.push(n); } }
  }
  return d;
}

export function tileBfs(map, sx, sy, limit = 1e9) {
  const { w, h, tiles } = map, d = new Int32Array(w * h).fill(-1), s = sy * w + sx, q = [s]; d[s] = 0;
  for (let k = 0; k < q.length; k++) {
    const c = q[k]; if (d[c] >= limit) continue;
    const x = c % w, y = (c / w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx, t = tiles[n];
      if (d[n] < 0 && (t === T.FLOOR || t === T.DOOR)) { d[n] = d[c] + 1; q.push(n); }
    }
  }
  return d;
}

// El laberinto se mueve: abre y cierra muros entre celdas de pasillo manteniendo todo conectado.
// avoid(tileIndices) → true si no se puede tocar ese muro (jugador, monstruos u objetos cerca).
export function shiftMaze(map, r, swaps, avoid) {
  const { cw, ch, hOpen, vOpen, cellRoom, tiles, w } = map;
  const changed = [];
  const wallTiles = (horiz, i, j) => horiz ? [(3 * j + 1) * w + 3 * i + 3, (3 * j + 2) * w + 3 * i + 3] : [(3 * j + 3) * w + 3 * i + 1, (3 * j + 3) * w + 3 * i + 2];
  const free = (horiz, i, j) => {
    if (horiz ? i >= cw - 1 : j >= ch - 1) return false;
    const a = cellRoom[j * cw + i], b = horiz ? cellRoom[j * cw + i + 1] : cellRoom[(j + 1) * cw + i];
    return a < 0 && b < 0 && !avoid(wallTiles(horiz, i, j));
  };
  const all = () => { // conectividad de todas las celdas (las cámaras cuentan como un bloque)
    const seen = new Uint8Array(cw * ch), q = [0]; seen[0] = 1;
    for (let k = 0; k < q.length; k++) {
      const c = q[k], i = c % cw, j = (c / cw) | 0;
      const nb = cellLinks(map, i, j);
      const rm = cellRoom[c];
      if (rm >= 0) { const R = map.rooms[rm]; for (let b = R.j0; b <= R.j1; b++) for (let a = R.i0; a <= R.i1; a++) nb.push([a, b]); }
      for (const [a, b] of nb) { const n = b * cw + a; if (!seen[n]) { seen[n] = 1; q.push(n); } }
    }
    return q.length === cw * ch;
  };
  const setTiles = (horiz, i, j, open) => {
    for (const t of wallTiles(horiz, i, j)) { tiles[t] = open ? T.FLOOR : T.WALL; changed.push(t); }
    (horiz ? hOpen : vOpen)[j * cw + i] = open ? 1 : 0;
  };
  for (let s = 0, guard = 0; s < swaps && guard < swaps * 30; guard++) {
    const oh = r() < 0.5, oi = r.int(0, cw - 1), oj = r.int(0, ch - 1);
    if (!free(oh, oi, oj) || (oh ? hOpen : vOpen)[oj * cw + oi]) continue;
    setTiles(oh, oi, oj, true);
    let closed = false;
    for (let t = 0; t < 40 && !closed; t++) {
      const chh = r() < 0.5, ci = r.int(0, cw - 1), cj = r.int(0, ch - 1);
      if ((chh === oh && ci === oi && cj === oj) || !free(chh, ci, cj) || !(chh ? hOpen : vOpen)[cj * cw + ci]) continue;
      setTiles(chh, ci, cj, false);
      if (all()) closed = true; else { setTiles(chh, ci, cj, true); changed.length -= 4; }
    }
    s++;
  }
  return [...new Set(changed)];
}

// Consultas de colisión.
export function isSolidTile(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  const i = ty * map.w + tx, t = map.tiles[i];
  if (t === T.FLOOR) return !!map.blockAt?.(tx, ty);
  if (t === T.DOOR) return !!map.rooms[map.doorRoom[i]]?.locked;
  return true;
}
export const solidAt = (map, px, py) => isSolidTile(map, Math.floor(px / TILE), Math.floor(py / TILE));
export function roomAt(map, px, py, margin = 0) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  return map.rooms.find(rm => tx >= rm.x0 + margin && tx <= rm.x1 - margin && ty >= rm.y0 + margin && ty <= rm.y1 - margin) || null;
}
