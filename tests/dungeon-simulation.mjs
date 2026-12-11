// Comprueba que todos los pisos del modo mazmorras se generan conectados y con las salas esperadas.
// Uso: node tests/dungeon-simulation.mjs
import { generateFloor } from '../src/dungeon.js';

let checked = 0;
for (let floor = 0; floor < 15; floor++) {
  for (let s = 1; s <= 300; s++) {
    const m = generateFloor(floor, s * 7919 + floor);
    const kinds = m.rooms.map(r => r.kind);
    const fail = msg => { console.error(`Piso ${floor}, semilla ${s}: ${msg} [${kinds}]`); process.exit(1); };
    if (kinds[0] !== 'start') fail('la primera sala no es la de inicio');
    if (m.isBoss ? !kinds.includes('boss') : !kinds.includes('portal')) fail('falta la salida');
    if (!kinds.includes('combat')) fail('no hay salas de combate');
    // Desde el inicio se alcanza el centro y todas las puertas de cada sala.
    const st = m.rooms[0], seen = new Uint8Array(m.w * m.h), q = [st.cy * m.w + st.cx];
    seen[q[0]] = 1;
    while (q.length) {
      const i = q.pop(), x = i % m.w, y = (i / m.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const j = (y + dy) * m.w + x + dx, t = m.tiles[j];
        if (!seen[j] && (t === 1 || t === 3)) { seen[j] = 1; q.push(j); }
      }
    }
    for (const r of m.rooms) {
      if (!seen[r.cy * m.w + r.cx]) fail(`sala ${r.kind} inalcanzable`);
      for (const d of r.doors) if (!seen[d]) fail(`puerta inalcanzable en ${r.kind}`);
    }
    checked++;
  }
}
console.log(`OK: ${checked} pisos generados y conectados.`);
