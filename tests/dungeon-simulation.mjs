// Comprueba que los laberintos se generan conectados, con todas las llaves alcanzables,
// y que siguen conectados después de que los muros se muevan.
// Uso: node tests/dungeon-simulation.mjs
import { generateFloor, shiftMaze, tileBfs } from '../src/dungeon.js';
import { rng } from '../src/util.js';

let checked = 0;
function check(m, floor, s, when) {
  const kinds = m.rooms.map(r => r.kind);
  const fail = msg => { console.error(`Piso ${floor}, semilla ${s} (${when}): ${msg} [${kinds}]`); process.exit(1); };
  if (kinds[0] !== 'start') fail('la primera cámara no es la de inicio');
  if (!kinds.includes(m.isBoss ? 'boss' : 'gate')) fail('falta la Gran Puerta');
  const d = tileBfs(m, m.rooms[0].cx, m.rooms[0].cy);
  for (const r of m.rooms) {
    if (d[r.cy * m.w + r.cx] < 0) fail(`cámara ${r.kind} inalcanzable`);
    if (!r.doors.length && r.kind !== 'start') fail(`cámara ${r.kind} sin puertas`);
  }
  for (const it of m.items) if (d[it.ty * m.w + it.tx] < 0) fail(`${it.kind} inalcanzable`);
  const keys = m.items.filter(i => i.kind === 'key').length + m.rooms.filter(r => r.givesKey).length;
  if (keys !== m.totalKeys) fail(`hay ${keys} llaves de ${m.totalKeys}`);
}
for (let floor = 0; floor < 15; floor++) {
  for (let s = 1; s <= 120; s++) {
    const m = generateFloor(floor, s * 7919 + floor);
    check(m, floor, s, 'inicio');
    const r = rng(s);
    for (let k = 0; k < 4; k++) { shiftMaze(m, r, 10, () => false); check(m, floor, s, 'tras mover muros ' + (k + 1)); }
    checked++;
  }
}
console.log(`OK: ${checked} laberintos generados, movidos 4 veces y siempre conectados.`);
