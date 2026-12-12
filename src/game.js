// Lógica de «Arden: El Laberinto Vivo».
import { TILE, TAU, R, clamp, dist, dist2, angleTo, weighted, shuffle, store } from './util.js';
import { HEROES, WEAPONS, RUNES, MAX_RUNES, BLESSINGS, MONSTERS, BOSSES, BIOMES, FLOORS_PER_WORLD, WORLDS } from './data.js';
import { generateFloor, shiftMaze, T, isSolidTile, solidAt, roomAt } from './dungeon.js';
import { input, consume, rumble } from './input.js';
import { sfx, setMusic } from './audio.js';

export const G = {
  mode: 'menu', run: null, map: null, player: null, biome: BIOMES[0],
  enemies: [], bullets: [], ebullets: [], pickups: [], items: [], fx: [], particles: [], floaters: [],
  telegraphs: [], spawns: [], pings: [], timers: [], boss: null, decoy: null, activeRoom: null, hover: null,
  cam: { x: 0, y: 0, shake: 0 }, time: 0, flow: null, flowKey: -1, hurtFlash: 0, slowmo: 0, seen: null, revealT: 0, dirtyTiles: null
};
export const hooks = { toast() {}, banner() {}, choice() {}, over() {}, hud() {}, minimap() {}, map() {} };

// ---------- Progreso permanente ----------
const META_KEY = 'arden-laberinto-meta', RUN_KEY = 'arden-laberinto-run';
export const meta = Object.assign({ relics: 0, heroes: ['arden'], talents: {}, bestFloor: 0, runs: 0, wins: 0, kills: 0, hero: 'arden' }, store.get(META_KEY, {}));
export const saveMeta = () => store.set(META_KEY, meta);
export const savedRun = () => store.get(RUN_KEY, null);
export const clearSavedRun = () => store.del(RUN_KEY);
const talent = id => meta.talents[id] || 0;
export const floorLabel = f => `${Math.floor(f / FLOORS_PER_WORLD) + 1}-${(f % FLOORS_PER_WORLD) + 1}`;
const bless = id => G.run?.blessings[id] || 0;
export const heroOf = p => HEROES.find(h => h.id === p.hero) || HEROES[0];

// ---------- Armas con runas ----------
export function weaponStats(w) {
  const d = WEAPONS[w.id], n = id => w.runes.filter(r => r === id).length;
  return {
    ...d,
    dmg: d.dmg * (1 + n('filo') * 0.35),
    rate: d.rate * Math.pow(0.8, n('presteza')),
    bullets: (d.bullets || 1) + n('tormenta'),
    spread: (d.spread || 0) + n('tormenta') * 0.12,
    arc: (d.arc || 0) * (1 + n('tormenta') * 0.3),
    bounce: (d.bounce || 0) + n('eco'),
    wave: d.wave || n('eco') > 0,
    explode: d.explode || (n('fuego') ? 22 + n('fuego') * 8 : 0),
    burn: n('fuego'),
    slow: d.slow || (n('escarcha') ? 1.2 + n('escarcha') * 0.6 : 0),
    light: Math.ceil((d.light || 0) * Math.pow(0.6, n('vigilia'))),
    vigil: n('vigilia')
  };
}
const newWeapon = (id, runes = []) => ({ id, runes });

function rollWeapon(bonus = 0) {
  const f = G.run.floorIndex + bonus * 3;
  const tier = weighted([[1, Math.max(8, 50 - f * 8)], [2, 40], [3, 5 + f * 4]]);
  const held = G.player.weapons.filter(Boolean).map(w => w.id);
  const starters = HEROES.map(h => h.weapon);
  let pool = Object.keys(WEAPONS).filter(id => WEAPONS[id].tier === tier && !held.includes(id) && !starters.includes(id));
  if (!pool.length) pool = Object.keys(WEAPONS).filter(id => !held.includes(id) && !starters.includes(id));
  const runes = G.map.world >= 1 && R() < 0.35 ? [R.pick(Object.keys(RUNES))] : [];
  return newWeapon(R.pick(pool), runes);
}

// ---------- Partida ----------
export function newRun(heroId) {
  const hero = HEROES.find(h => h.id === heroId) || HEROES[0];
  G.run = { hero: hero.id, floorIndex: 0, keys: 0, relics: 0, kills: 0, bosses: 0, blessings: {}, time: 0 };
  const p = G.player = makePlayer(hero);
  p.weapons = [newWeapon(hero.weapon, talent('runa') ? [R.pick(Object.keys(RUNES))] : []), null];
  meta.runs++; saveMeta();
  startFloor(0);
}

export function continueRun() {
  const s = savedRun(); if (!s) return false;
  const hero = HEROES.find(h => h.id === s.run.hero) || HEROES[0];
  G.run = s.run;
  G.player = Object.assign(makePlayer(hero), s.player);
  startFloor(G.run.floorIndex, true);
  return true;
}

function makePlayer(hero) {
  const hearts = hero.hearts + talent('vida'), light = hero.light + talent('luz') * 20;
  return {
    x: 0, y: 0, r: 7, face: 1, aim: 0, hero: hero.id, maxHearts: hearts, hearts, shield: 0, maxLight: light, light,
    speed: hero.speed, weapons: [null, null], slot: 0, cd: 0, skillCd: 0, invul: 0, dodgeT: 0, dodgeCd: 0, dodgeX: 0, dodgeY: 0,
    walk: 0, moving: false, swingT: 0, swingDir: 1, recoil: 0, invisible: 0, noLight: 0, pushT: 0
  };
}

function saveRunState() {
  const p = G.player;
  store.set(RUN_KEY, { run: { ...G.run, keys: 0 }, player: { maxHearts: p.maxHearts, hearts: p.hearts, maxLight: p.maxLight, light: p.maxLight, speed: p.speed, weapons: p.weapons, slot: p.slot } });
}

export function startFloor(floorIndex, resumed = false) {
  G.run.floorIndex = floorIndex; G.run.keys = 0;
  const map = G.map = generateFloor(floorIndex, (Math.random() * 0xffffffff) >>> 0);
  G.biome = BIOMES[map.world % BIOMES.length];
  G.seen = new Uint8Array(map.w * map.h);
  for (const rm of map.rooms) { rm.cleared = !['combat', 'flechas', 'puzzle', 'boss'].includes(rm.kind); rm.locked = false; rm.active = false; }
  G.enemies = []; G.bullets = []; G.ebullets = []; G.pickups = []; G.items = []; G.fx = []; G.particles = []; G.floaters = [];
  G.telegraphs = []; G.spawns = []; G.pings = []; G.timers = []; G.boss = null; G.decoy = null; G.activeRoom = null; G.flowKey = -1; G.dirtyTiles = null;
  map.blockAt = (tx, ty) => map.rooms.some(rm => rm.blocks?.some(b => b.x === tx && b.y === ty));

  const at = (tx, ty) => [(tx + 0.5) * TILE, (ty + 0.5) * TILE];
  for (const it of map.items) {
    const [x, y] = at(it.tx, it.ty);
    G.items.push(it.kind === 'brazier' ? { kind: 'brazier', x, y, fuel: 90 } : { kind: it.kind, x, y });
  }
  for (const rm of map.rooms) {
    const cx = (rm.cx + 1) * TILE, cy = (rm.cy + 1) * TILE;
    if (rm.kind === 'combat' || rm.kind === 'flechas') G.items.push({ kind: 'sigil', x: cx, y: cy, room: rm.id, flechas: rm.kind === 'flechas' });
    if (rm.kind === 'treasure') G.items.push({ kind: 'chest', loot: 'weapon', x: cx, y: cy, room: rm.id });
    if (rm.kind === 'gate' || rm.kind === 'boss') G.items.push({ kind: 'gate', x: cx, y: (rm.y0 + 1) * TILE, room: rm.id });
    if (rm.puzzle === 'runas') G.items.push({ kind: 'obelisk', x: cx, y: cy, room: rm.id });
    if (rm.puzzle === 'bloques') G.items.push({ kind: 'lever', x: (rm.x0 + 0.5) * TILE, y: (rm.y0 + 0.5) * TILE, room: rm.id });
  }
  for (const m of map.monsters) {
    const type = weighted([['cazador', 4], ['guardian', 2.5], ['espectro', floorIndex >= 1 ? 2 : 0.5], ['demonio', floorIndex >= 2 ? 2 : 0]]);
    G.enemies.push(makeEnemy(type, ...at(m.tx, m.ty), null));
  }
  const start = map.rooms[0], p = G.player;
  p.x = (start.cx + 1) * TILE; p.y = (start.cy + 1) * TILE; p.invul = 1; p.dodgeT = 0;
  p.shield = Math.max(p.shield || 0, (p.hero === 'arden' ? 1 : 0) + bless('escudo'));
  G.cam.x = p.x; G.cam.y = p.y;
  reveal(true);
  saveRunState();
  setMusic(G.biome.id);
  hooks.banner(floorLabel(floorIndex), map.isBoss ? '⚔ Guarida del guardián' : G.biome.name);
  if (floorIndex === 0 && !resumed) later(2.6, () => hooks.toast(`Reúne ${map.totalKeys} llaves y abre la Gran Puerta`));
  G.mode = 'play';
}

// ---------- Mundo ----------
function moveCircle(e, dx, dy) {
  const r = e.r * 0.85;
  let hit = '';
  if (dx) {
    const nx = e.x + dx, edge = nx + Math.sign(dx) * r;
    if (!solidAt(G.map, edge, e.y - r) && !solidAt(G.map, edge, e.y + r) && !solidAt(G.map, edge, e.y)) e.x = nx; else hit = 'x';
  }
  if (dy) {
    const ny = e.y + dy, edge = ny + Math.sign(dy) * r;
    if (!solidAt(G.map, e.x - r, edge) && !solidAt(G.map, e.x + r, edge) && !solidAt(G.map, e.x, edge)) e.y = ny; else hit += 'y';
  }
  return hit;
}

export function lineOfSight(ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by), steps = Math.ceil(d / 8);
  for (let i = 1; i < steps; i++) { const t = i / steps; if (solidAt(G.map, ax + (bx - ax) * t, ay + (by - ay) * t)) return false; }
  return true;
}

export function lightRadius() { const p = G.player; return (2.6 + 4.6 * (p.light / p.maxLight)) * TILE; }
function revealRadius() { return lightRadius() / TILE + 1.5 + (G.player.hero === 'salome' ? 2.5 : 0) + talent('mapa') + bless('cartografo') * 2; }

// Descubre el mapa con rayos desde el jugador (no atraviesa muros).
function reveal(force) {
  const m = G.map, p = G.player, seen = G.seen, rad = revealRadius();
  let changed = force;
  for (let k = 0; k < 72; k++) {
    const a = k / 72 * TAU, cx = Math.cos(a), cy = Math.sin(a);
    for (let s = 0; s <= rad; s += 0.4) {
      const tx = Math.floor(p.x / TILE + cx * s), ty = Math.floor(p.y / TILE + cy * s);
      if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) break;
      const i = ty * m.w + tx;
      if (!seen[i]) { seen[i] = 1; changed = true; }
      const t = m.tiles[i]; if (t === T.WALL || t === T.PILLAR) break;
    }
  }
  if (changed) hooks.minimap();
}

function nearestEnemy(x, y, range = 300, needSight = true) {
  let best = null, bd = range * range;
  for (const e of G.enemies) {
    if (e.dead || e.phaseOut) continue;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd && (!needSight || lineOfSight(x, y, e.x, e.y))) { bd = d; best = e; }
  }
  return best;
}

export function floater(x, y, text, color = '#fff', size = 10) { G.floaters.push({ x, y, text, color, size, t: 0, life: 0.8 }); }
export function burst(x, y, color, n = 8, speed = 90, life = 0.45) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, s = speed * (0.3 + R() * 0.7);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, t: 0, life: life * (0.6 + R() * 0.6), size: 2 + (R() * 2 | 0) });
  }
}
const shake = s => { G.cam.shake = Math.max(G.cam.shake, s); };

// ---------- Ataques ----------
const CRIT = 0.06;
function attack(w, angle) {
  const s = weaponStats(w), p = G.player;
  if (s.light > 0) {
    if (p.light < s.light) { if (p.noLight <= 0) { floater(p.x, p.y - 30, 'SIN LUZ', '#ffe9a0', 9); sfx('deny'); p.noLight = 1; } return false; }
    p.light -= s.light;
  }
  const hx = p.x + Math.cos(angle) * 8, hy = p.y - 8 + Math.sin(angle) * 6;
  if (s.kind === 'melee') {
    meleeHit(p.x, p.y - 6, angle, s.range, s.arc, s.dmg, s);
    p.swingT = 0.2; p.swingDir = -p.swingDir;
    G.fx.push({ kind: 'slash', x: p.x, y: p.y - 6, angle, range: s.range, arc: s.arc, t: 0, life: 0.18, color: w.runes.length ? RUNES[w.runes[0]].color : '#ffffff', dir: p.swingDir });
    if (s.wave) G.bullets.push(makeBullet(hx, hy, angle, 300, s.dmg * 0.6, { r: 7, pierce: 4, shot: 'wave', life: 0.45, color: w.runes.includes('eco') ? '#c9a0ff' : '#cfe8ff' }));
    if (s.quake) { G.fx.push({ kind: 'boom', x: p.x + Math.cos(angle) * 30, y: p.y + Math.sin(angle) * 30, radius: 30, t: 0, life: 0.3 }); shake(3); }
    sfx(s.dmg >= 10 ? 'heavy' : 'slash');
  } else {
    const n = s.bullets;
    for (let i = 0; i < n; i++) {
      let a = angle; if (n > 1) a = angle - s.spread / 2 + s.spread * (i / (n - 1));
      a += (R() - 0.5) * 0.04;
      const crit = R() < CRIT;
      G.bullets.push(makeBullet(hx, hy, a, s.speed * (0.95 + R() * 0.1), s.dmg * (crit ? 2 : 1), {
        crit, pierce: s.pierce || 0, bounce: s.bounce, explode: s.explode, burn: s.burn, slow: s.slow, shot: s.shot,
        color: s.color || '#fff', r: s.shot === 'sun' ? 7 : s.shot === 'rock' ? 3 : 4, vigil: s.vigil
      }));
    }
    p.recoil = 3;
    G.fx.push({ kind: 'muzzle', x: hx + Math.cos(angle) * 10, y: hy + Math.sin(angle) * 10, t: 0, life: 0.07, color: s.color || '#fff6d0' });
    sfx(s.shot === 'arrow' || s.shot === 'bolt' || s.shot === 'moon' ? 'arrow' : s.shot === 'sun' ? 'heavy' : s.shot === 'rock' ? 'shoot' : 'magic');
  }
  return true;
}

function makeBullet(x, y, a, speed, dmg, o = {}) {
  return { x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, r: o.r || 4, pierce: o.pierce || 0, bounce: o.bounce || 0,
    explode: o.explode || 0, burn: o.burn || 0, slow: o.slow || 0, shot: o.shot || 'orb', color: o.color || '#fff', crit: !!o.crit,
    life: o.life || 1.3, t: 0, hits: new Set(), trail: [], vigil: o.vigil || 0 };
}

function meleeHit(x, y, angle, range, arc, dmg, s) {
  const inArc = (tx, ty, extra) => {
    const d = dist(x, y, tx, ty); if (d > range + extra) return false;
    const da = Math.abs(((angleTo(x, y, tx, ty) - angle + Math.PI * 3) % TAU) - Math.PI);
    return da <= arc / 2 || d < extra + 6;
  };
  for (const e of G.enemies) {
    if (e.dead || !inArc(e.x, e.y, e.r)) continue;
    const crit = R() < CRIT;
    hitEnemy(e, dmg * (crit ? 2 : 1), { crit, angle, knock: 150, slow: s.slow, burn: s.burn, from: { x, y }, vigil: s.vigil });
    if (s.burn && !e.dead) burst(e.x, e.y - 6, '#ff7a2f', 6, 70, 0.3);
  }
  let blocked = 0;
  for (const b of G.ebullets) if (!b.dead && inArc(b.x, b.y, 6)) { b.dead = true; blocked++; burst(b.x, b.y, '#ffffff', 3, 60, 0.2); }
  if (blocked) sfx('armor');
}

// Reglas de los monstruos del clásico: guardia frontal y espectro etéreo.
export function hitEnemy(e, dmg, o = {}) {
  if (e.dead || e.phaseOut) return false;
  if (e.ai === 'ghost' && !e.casting && !(e.stun > 0)) {
    if (e.etherNote <= 0) { floater(e.x, e.y - 22, 'ETÉREO', '#d8b4ff', 9); e.etherNote = 1; if (!G.run.ghostHint) { G.run.ghostHint = true; hooks.toast('👻 El espectro es etéreo: golpéalo cuando ataca'); } }
    return false;
  }
  if (e.ai === 'guard' && o.from && !(e.stun > 0) && e.state !== 'recover') {
    const diff = Math.abs(((angleTo(e.x, e.y, o.from.x, o.from.y) - e.facing + Math.PI * 3) % TAU) - Math.PI);
    if (diff < 1.1) {
      if (e.blockNote <= 0) { floater(e.x, e.y - 22, 'BLOQUEADO', '#ffe27a', 9); e.blockNote = 0.6; sfx('armor'); burst(e.x + Math.cos(e.facing) * 8, e.y - 6 + Math.sin(e.facing) * 8, '#ffe27a', 4, 60, 0.2); }
      if (!G.run.guardHint) { G.run.guardHint = true; hooks.toast('🛡 Guardia frontal: rodea al guardián o espera a que ataque'); }
      return false;
    }
    if (diff > 2.2) { dmg += 2; floater(e.x, e.y - 28, '¡ESPALDA!', '#ffe27a', 9); }
  }
  damageEnemy(e, dmg, o.crit, o.angle ?? null, o.knock ?? 60);
  if (o.slow) e.slowT = o.slow;
  if (o.burn && !e.dead) e.burnT = 2;
  if (e.dead && o.vigil) for (let i = 0; i < o.vigil; i++) dropPickup(e.x, e.y, 'light');
  return true;
}

export function damageEnemy(e, dmg, crit = false, angle = null, knock = 60) {
  if (e.dead) return;
  dmg = Math.max(1, Math.round(dmg));
  e.hp -= dmg; e.flash = 0.12;
  floater(e.x + (R() - 0.5) * 8, e.y - e.r - 14, (crit ? '¡' : '') + dmg + (crit ? '!' : ''), crit ? '#ffe14d' : '#ffffff', crit ? 13 : 10);
  sfx(crit ? 'crit' : 'hit');
  if (angle !== null && !e.boss) { e.kx = (e.kx || 0) + Math.cos(angle) * knock; e.ky = (e.ky || 0) + Math.sin(angle) * knock; }
  if (!e.alert && !e.boss) alertEnemy(e);
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  e.dead = true;
  burst(e.x, e.y - 6, e.boss ? '#ffd36b' : e.elite ? '#ffe27a' : '#ff6b81', e.boss ? 40 : 14, e.boss ? 200 : 120, 0.6);
  sfx(e.boss ? 'explode' : 'kill'); shake(e.boss ? 14 : 3);
  if (e.boss) { bossDefeated(e); return; }
  G.run.kills++; meta.kills++;
  if (R() < 0.7) dropPickup(e.x, e.y, 'light');
  if (R() < 0.3) dropPickup(e.x, e.y, 'light');
  if (e.elite) { dropPickup(e.x, e.y, 'relic'); if (R() < 0.35) dropPickup(e.x, e.y, 'heart'); }
  else if (R() < 0.08) dropPickup(e.x, e.y, 'relic');
  if (e.volatile) explode(e.x, e.y, 46, 1, 'enemy');
}

function dropPickup(x, y, kind) { const a = R() * TAU, s = 40 + R() * 70; G.pickups.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, kind, t: 0 }); }

function explode(x, y, radius, dmg, source) {
  G.fx.push({ kind: 'boom', x, y, radius, t: 0, life: 0.35 });
  burst(x, y, '#ffb347', 14, radius * 3, 0.5); sfx('explode'); shake(4);
  if (source === 'player') { for (const e of G.enemies) if (!e.dead && dist(x, y, e.x, e.y) < radius + e.r) hitEnemy(e, dmg, { angle: angleTo(x, y, e.x, e.y), knock: 100 }); }
  else if (dist(x, y, G.player.x, G.player.y) < radius + G.player.r) hurtPlayer(dmg);
}

// ---------- Jugador ----------
export function hurtPlayer(n = 1) {
  const p = G.player;
  if (p.invul > 0 || p.dodgeT > 0 || G.mode !== 'play') return;
  if (p.shield > 0) {
    p.shield--; sfx('armor'); burst(p.x, p.y - 8, '#ffe27a', 12, 90, 0.4); floater(p.x, p.y - 30, 'BLOQUEADO', '#ffe9a0', 10);
    p.invul = 1; shake(3); return;
  }
  p.hearts -= n; sfx('hurt'); G.hurtFlash = 0.5; burst(p.x, p.y - 8, '#ff5a6e', 12, 100, 0.5); floater(p.x, p.y - 30, '-' + n + ' ♥', '#ff6b81', 12);
  p.invul = 1.2; shake(6); rumble(0.6, 180);
  if (p.hearts <= 0) gameOver(false);
}

function updatePlayer(dt) {
  const p = G.player, hero = heroOf(p);
  p.invul = Math.max(0, p.invul - dt); p.cd -= dt; p.skillCd = Math.max(0, p.skillCd - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt); p.noLight -= dt; p.swingT = Math.max(0, p.swingT - dt);
  p.recoil = Math.max(0, p.recoil - dt * 30); p.invisible = Math.max(0, p.invisible - dt);
  // Ethan recarga su farol solo; todos recuperan un mínimo para no quedarse a ciegas.
  const regen = (p.hero === 'ethan' ? 2.6 : 0) + (p.light < p.maxLight * 0.2 ? 0.8 : 0);
  p.light = Math.min(p.maxLight, p.light + regen * dt);

  const speed = p.speed * (1 + bless('pies') * 0.15);
  if (p.dodgeT > 0) {
    p.dodgeT -= dt;
    moveCircle(p, p.dodgeX * 320 * dt, 0); moveCircle(p, 0, p.dodgeY * 320 * dt);
    if (R() < 0.7) G.particles.push({ x: p.x, y: p.y - 4, vx: 0, vy: 0, color: 'rgba(220,240,255,.5)', t: 0, life: 0.22, size: 4 });
  } else {
    const mx = input.mx, my = input.my;
    p.moving = Math.abs(mx) + Math.abs(my) > 0.05;
    if (p.moving) {
      const before = [p.x, p.y];
      moveCircle(p, mx * speed * dt, 0); moveCircle(p, 0, my * speed * dt);
      p.walk += dt * 11;
      tryPushBlock(mx, my, before, dt);
    }
  }

  let aim = null;
  if (input.aimMode === 'mouse') { const w = screenToWorld(input.mouseX, input.mouseY); aim = angleTo(p.x, p.y - 8, w.x, w.y); p.target = null; }
  else if (input.aimMode === 'stick') { aim = Math.atan2(input.ay, input.ax); p.target = null; }
  else {
    const t = nearestEnemy(p.x, p.y, Math.max(160, lightRadius() + 40));
    p.target = t;
    if (t) aim = angleTo(p.x, p.y - 8, t.x, t.y - 6); else if (p.moving) aim = Math.atan2(input.my, input.mx);
  }
  if (aim !== null) p.aim = aim;
  p.face = Math.cos(p.aim) < 0 ? -1 : 1;

  G.hover = null; let hd = 30 * 30;
  for (const it of G.items) {
    if (it.gone || !['weapon', 'chest', 'gate', 'obelisk', 'lever', 'stairs'].includes(it.kind) || (it.kind === 'chest' && it.opened)) continue;
    const d = dist2(p.x, p.y, it.x, it.y); if (d < hd) { hd = d; G.hover = it; }
  }
  const touchInteract = input.device === 'touch' && G.hover && consume('fireTap');
  if ((consume('interact') || touchInteract) && G.hover) { interact(G.hover); p.cd = Math.max(p.cd, 0.25); p.blockFire = input.device === 'touch'; }
  if (!input.fire) p.blockFire = false;
  if (consume('swap') && p.weapons[1]) { p.slot = 1 - p.slot; sfx('swap'); hooks.hud(true); }
  if (consume('dodge') && p.dodgeCd <= 0) {
    let dx = input.mx, dy = input.my;
    if (Math.abs(dx) + Math.abs(dy) < 0.1) { dx = Math.cos(p.aim); dy = Math.sin(p.aim); }
    const l = Math.hypot(dx, dy); p.dodgeX = dx / l; p.dodgeY = dy / l; p.dodgeT = 0.2;
    p.dodgeCd = (p.hero === 'hayley' ? 0.55 : 0.9) * (bless('pies') ? 0.7 : 1);
    sfx('dodge');
  }
  if (consume('skill')) useSkill(hero);
  if (consume('map')) hooks.map();

  if (input.fire && !p.blockFire && p.cd <= 0 && !(input.device === 'touch' && G.hover)) {
    const w = p.weapons[p.slot];
    p.cd = attack(w, p.aim) ? weaponStats(w).rate : 0.15;
  }

  for (const it of G.items) {
    if (it.gone) continue;
    const d = dist(p.x, p.y, it.x, it.y);
    if (d < 13 && (it.kind === 'key' || it.kind === 'relic' || it.kind === 'flower')) collect(it);
    if (it.kind === 'sigil' && d < 12) activateChamber(G.map.rooms[it.room], it);
    if (it.kind === 'brazier' && d < 34 && it.fuel > 0 && p.light < p.maxLight) {
      const give = Math.min(45 * dt, it.fuel, p.maxLight - p.light); p.light += give; it.fuel -= give;
      if (R() < 0.3) G.particles.push({ x: it.x + (R() - 0.5) * 8, y: it.y - 12, vx: (p.x - it.x) * 2, vy: (p.y - it.y) * 2, color: '#ffd36b', t: 0, life: 0.35, size: 2 });
    }
  }
  const ptx = Math.floor(p.x / TILE), pty = Math.floor(p.y / TILE);
  if (G.map.traps.has(pty * G.map.w + ptx) && trapState(ptx, pty) === 'active') hurtPlayer(1);
  checkPlates(ptx, pty);
}

export function trapState(tx, ty) {
  const phase = (G.time + ((tx * 7 + ty * 13) % 4) * 0.45) % 3.4;
  return phase < 1.7 ? 'safe' : phase < 2.35 ? 'warn' : 'active';
}

function useSkill(hero) {
  const p = G.player;
  if (p.skillCd > 0) { sfx('deny'); return; }
  const s = hero.skill.id;
  if (s === 'torbellino') {
    G.fx.push({ kind: 'spin', x: p.x, y: p.y - 6, t: 0, life: 0.45, radius: 72 });
    for (const e of G.enemies) if (!e.dead && dist(p.x, p.y, e.x, e.y) < 72 + e.r) hitEnemy(e, 12, { angle: angleTo(p.x, p.y, e.x, e.y), knock: 220 });
    for (const b of G.ebullets) if (dist(p.x, p.y, b.x, b.y) < 92) { b.dead = true; burst(b.x, b.y, '#fff', 2, 50, 0.2); }
    shake(6);
  } else if (s === 'eco') {
    const m = G.map, ptx = Math.floor(p.x / TILE), pty = Math.floor(p.y / TILE), R2 = 14;
    for (let y = pty - R2; y <= pty + R2; y++) for (let x = ptx - R2; x <= ptx + R2; x++)
      if (x >= 0 && y >= 0 && x < m.w && y < m.h && (x - ptx) ** 2 + (y - pty) ** 2 <= R2 * R2) G.seen[y * m.w + x] = 1;
    G.pings = G.items.filter(it => !it.gone && (it.kind === 'key' || it.kind === 'relic' || it.kind === 'gate') && dist(p.x, p.y, it.x, it.y) < 24 * TILE).map(it => ({ it, t: 9 }));
    G.fx.push({ kind: 'echo', x: p.x, y: p.y, t: 0, life: 0.9, radius: R2 * TILE });
    hooks.minimap();
  } else if (s === 'etereo') {
    if (!etherealStep()) { sfx('deny'); floater(p.x, p.y - 30, 'NO PUEDES PASAR', '#7fd8ff', 8); return; }
  } else if (s === 'senuelo') {
    G.decoy = { x: p.x, y: p.y, t: 4, face: p.face }; G.flowKey = -1;
    p.invisible = 1.6;
    burst(p.x, p.y - 8, '#d6334a', 14, 110, 0.5);
  }
  p.skillCd = hero.skill.cd * Math.pow(0.7, bless('paciencia'));
  sfx('skill'); rumble(0.4, 140);
}

// Ethan atraviesa el muro que tiene delante.
function etherealStep() {
  const p = G.player, m = G.map;
  let dx = input.mx, dy = input.my;
  if (Math.abs(dx) + Math.abs(dy) < 0.2) { dx = Math.cos(p.aim); dy = Math.sin(p.aim); }
  if (Math.abs(dx) > Math.abs(dy)) { dx = Math.sign(dx); dy = 0; } else { dy = Math.sign(dy); dx = 0; }
  const tx0 = Math.floor(p.x / TILE), ty0 = Math.floor(p.y / TILE), here = roomAt(m, p.x, p.y);
  let crossed = false;
  for (let k = 1; k <= 4; k++) {
    const tx = tx0 + dx * k, ty = ty0 + dy * k;
    if (tx < 1 || ty < 1 || tx >= m.w - 1 || ty >= m.h - 1) break;
    if (isSolidTile(m, tx, ty)) { crossed = true; continue; }
    if (!crossed && k < 3) continue;
    const there = roomAt(m, (tx + 0.5) * TILE, (ty + 0.5) * TILE);
    if ((there?.locked && there !== here) || (here?.locked && there !== here)) return false;
    burst(p.x, p.y - 8, '#7fd8ff', 16, 100, 0.5);
    G.fx.push({ kind: 'ghostTrail', x: p.x, y: p.y, x2: (tx + 0.5) * TILE, y2: (ty + 0.5) * TILE, t: 0, life: 0.35 });
    p.x = (tx + 0.5) * TILE; p.y = (ty + 0.5) * TILE; p.invul = Math.max(p.invul, 0.4);
    burst(p.x, p.y - 8, '#7fd8ff', 16, 100, 0.5);
    reveal(); return true;
  }
  return false;
}

function interact(it) {
  const p = G.player;
  if (it.kind === 'weapon') {
    if (!p.weapons[1]) { p.weapons[1] = it.w; p.slot = 1; it.gone = true; }
    else { const old = p.weapons[p.slot]; p.weapons[p.slot] = it.w; it.w = old; }
    sfx('pickup'); hooks.hud(true);
    floater(p.x, p.y - 34, WEAPONS[p.weapons[p.slot].id].name.toUpperCase(), '#fff1b0', 9);
  } else if (it.kind === 'chest') openChest(it);
  else if (it.kind === 'gate') useGate(it);
  else if (it.kind === 'obelisk') showSequence(G.map.rooms[it.room]);
  else if (it.kind === 'lever') resetBlocks(G.map.rooms[it.room]);
  else if (it.kind === 'stairs') finishFloor();
}

function collect(it) {
  const p = G.player;
  it.gone = true;
  if (it.kind === 'key') {
    G.run.keys++; sfx('pickup'); burst(it.x, it.y, '#ffd84a', 18, 120, 0.6);
    if (G.run.keys < G.map.totalKeys) { hooks.toast(`🗝 Llave ${G.run.keys}/${G.map.totalKeys}`); later(0.9, moveMaze); }
    else hooks.toast('🗝 ¡Tienes todas las llaves! Busca la Gran Puerta');
  } else if (it.kind === 'relic') { G.run.relics++; sfx('coin'); burst(it.x, it.y, '#7af0ff', 10, 80, 0.5); floater(it.x, it.y - 14, '+1 ◆', '#7af0ff', 10); }
  else if (it.kind === 'flower') {
    if (p.hearts < p.maxHearts) { p.hearts++; floater(p.x, p.y - 30, '+1 ♥', '#ff8da1', 11); }
    else { p.shield = Math.min(3, p.shield + 1); floater(p.x, p.y - 30, '+ ESCUDO', '#ffe9a0', 10); }
    sfx('pickup'); burst(it.x, it.y, '#ff8da1', 10, 80, 0.5);
  }
}

// El laberinto se mueve al coger una llave.
function moveMaze() {
  const m = G.map, p = G.player;
  const near = (t, x, y, r) => { const tx = t % m.w, ty = (t / m.w) | 0; return Math.abs((tx + 0.5) * TILE - x) < r && Math.abs((ty + 0.5) * TILE - y) < r; };
  const avoid = tiles => tiles.some(t => near(t, p.x, p.y, TILE * 3.5) || G.enemies.some(e => near(t, e.x, e.y, TILE * 1.5)) ||
    G.items.some(it => !it.gone && near(t, it.x, it.y, TILE)) || G.pickups.some(k => near(t, k.x, k.y, TILE)) || (G.decoy && near(t, G.decoy.x, G.decoy.y, TILE * 2)));
  const changed = shiftMaze(m, R, 6 + m.world * 2, avoid);
  for (const t of changed) if (m.tiles[t] === T.WALL) m.traps.delete(t);
  G.dirtyTiles = changed; G.flowKey = -1;
  for (const t of changed) {
    const x = (t % m.w + 0.5) * TILE, y = (((t / m.w) | 0) + 0.5) * TILE;
    if (dist(x, y, p.x, p.y) < lightRadius() + 80) { burst(x, y, '#c8b89a', 6, 60, 0.6); G.fx.push({ kind: 'shift', x, y, t: 0, life: 0.6, closing: m.tiles[t] === T.WALL }); }
  }
  shake(5); rumble(0.5, 400); sfx('door');
  hooks.toast('⟲ El laberinto se mueve…');
  hooks.minimap();
}

function openChest(it) {
  it.opened = true; sfx('open'); burst(it.x, it.y, '#ffd36b', 16, 100, 0.6);
  const relics = it.loot === 'boss' ? 8 : it.loot === 'weapon' ? 3 : 2 + R.int(0, 2);
  for (let i = 0; i < relics; i++) dropPickup(it.x, it.y, 'relic');
  for (let i = 0; i < 3; i++) dropPickup(it.x, it.y, 'light');
  if (it.loot === 'boss' || R() < 0.25) dropPickup(it.x, it.y, 'heart');
  if (it.loot !== 'room' || R() < 0.15) G.items.push({ kind: 'weapon', w: rollWeapon(it.loot === 'boss' ? 2 : 0), x: it.x, y: it.y + 20 });
}

// ---------- Cámaras ----------
function activateChamber(rm, sigil) {
  if (rm.cleared || rm.active || roomAt(G.map, G.player.x, G.player.y, 1) !== rm) return;
  rm.active = true; rm.locked = true; sigil.gone = true;
  sfx('door'); shake(3);
  if (rm.kind === 'combat') { rm.waves = 1 + (G.map.world >= 1 ? 1 : 0); spawnWave(rm); hooks.toast('⚔ ¡Vence a todos los monstruos!'); }
  else { rm.timer = 15; rm.volley = 0; hooks.banner('Sala de flechas', 'Sobrevive 15 segundos'); }
}

function freeSpots(rm, minDist) {
  const out = [], m = G.map, p = G.player;
  for (let y = rm.y0 + 1; y <= rm.y1 - 1; y++) for (let x = rm.x0 + 1; x <= rm.x1 - 1; x++) {
    if (m.tiles[y * m.w + x] !== T.FLOOR) continue;
    const px = (x + 0.5) * TILE, py = (y + 0.5) * TILE;
    out.push([px, py, dist(px, py, p.x, p.y)]);
  }
  // Las cámaras son pequeñas: si no hay sitios lejos, usa los más alejados del jugador.
  const far = shuffle(out.filter(s => s[2] >= minDist));
  const rest = out.filter(s => s[2] < minDist && s[2] > 36).sort((a, b) => b[2] - a[2]);
  return far.concat(rest);
}

function spawnWave(rm, size) {
  const f = G.run.floorIndex, n = size ?? Math.min(7, 3 + Math.floor(f / 3) + R.int(0, 1));
  const pool = [['cazador', 4], ['guardian', 2], ['espectro', f >= 1 ? 2 : 0.5], ['demonio', f >= 2 ? 2 : 0]];
  freeSpots(rm, 70).slice(0, n).forEach(([x, y], i) => G.spawns.push({ x, y, type: weighted(pool), t: 0, delay: 0.8 + i * 0.1, room: rm.id }));
  sfx('spawn');
}

function makeEnemy(type, x, y, room) {
  const d = MONSTERS[type], f = G.run.floorIndex;
  const e = { type, sprite: d.sprite, ai: d.ai, x, y, r: d.r, hp: Math.round(d.hp * (1 + f * 0.12)), speed: d.speed, sight: d.sight,
    t: 0.8 + R() * 1.4, st: 0, state: 'move', room, flash: 0, walk: R() * 10, kx: 0, ky: 0, slowT: 0, burnT: 0, face: 1,
    facing: R() * TAU, alert: room != null, wanderA: R() * TAU, wanderT: 0, etherNote: 0, blockNote: 0, stun: 0, alertT: 0 };
  if (f >= 1 && R() < 0.1 + f * 0.012) {
    e.elite = R.pick(['veloz', 'acorazado', 'volatil']); e.r += 1; e.hp = Math.round(e.hp * 1.7);
    if (e.elite === 'veloz') e.speed *= 1.5;
    if (e.elite === 'acorazado') e.hp = Math.round(e.hp * 1.4);
    if (e.elite === 'volatil') e.volatile = true;
  }
  e.maxHp = e.hp;
  return e;
}

function clearChamber(rm) {
  rm.locked = false; rm.cleared = true; rm.active = false; sfx('open');
  const cx = (rm.cx + 1) * TILE, cy = (rm.cy + 1) * TILE;
  G.items.push({ kind: 'chest', loot: 'room', x: cx, y: cy, room: rm.id });
  if (rm.givesKey) G.items.push({ kind: 'key', x: cx, y: cy - 30 });
  hooks.toast(rm.givesKey ? '¡Cámara superada! Ha aparecido una llave' : '¡Cámara superada!');
}

function updateChambers(dt) {
  const m = G.map;
  G.activeRoom = m.rooms.find(rm => rm.locked) || null;
  const rm = G.activeRoom; if (!rm || rm.kind === 'boss') return;
  if (rm.kind === 'flechas') {
    rm.timer -= dt; rm.volley -= dt;
    if (rm.volley <= 0) {
      rm.volley = Math.max(0.55, 1.05 - G.run.floorIndex * 0.04);
      const side = R.int(0, 3), horiz = side < 2, len = horiz ? rm.y1 - rm.y0 + 1 : rm.x1 - rm.x0 + 1, gap = 3, start = R.int(0, len - gap);
      for (let i = 0; i < len; i++) {
        if (i >= start && i < start + gap) continue;
        const x = horiz ? (side === 0 ? rm.x0 : rm.x1 + 1) * TILE : (rm.x0 + i + 0.5) * TILE;
        const y = horiz ? (rm.y0 + i + 0.5) * TILE : (side === 2 ? rm.y0 : rm.y1 + 1) * TILE;
        enemyBullet(x, y, horiz ? (side === 0 ? 0 : Math.PI) : (side === 2 ? Math.PI / 2 : -Math.PI / 2), 115, { color: '#ffcf5a', kind: 'arrow' });
      }
    }
    if (rm.timer <= 0) { G.ebullets.length = 0; clearChamber(rm); }
    return;
  }
  if (rm.kind === 'combat') {
    const alive = G.enemies.some(e => !e.dead && e.room === rm.id) || G.spawns.length;
    if (!alive) { if (rm.waves > 0) { rm.waves--; spawnWave(rm); } else clearChamber(rm); }
  }
}

// Acertijo de runas: el obelisco muestra la secuencia; hay que pisar las placas en ese orden.
function showSequence(rm) { if (rm.cleared) return; rm.showT = 0; rm.progress = 0; rm.lastPlate = -1; sfx('magic'); }
function checkPlates(ptx, pty) {
  const rm = roomAt(G.map, G.player.x, G.player.y);
  if (!rm?.plates || rm.cleared) return;
  const k = rm.plates.findIndex(pl => pl.x === ptx && pl.y === pty);
  if (k < 0) { rm.lastPlate = -1; return; }
  if (k === rm.lastPlate) return;
  rm.lastPlate = k;
  if (rm.showT == null) { hooks.toast('Toca el obelisco para ver el orden de las runas'); return; }
  if (rm.showT < rm.sequence.length * 0.7 + 0.3) return;
  if (rm.sequence[rm.progress] === k) { rm.progress++; sfx('coin'); if (rm.progress >= rm.sequence.length) solvePuzzle(rm); }
  else { rm.progress = 0; rm.fail = 0.6; sfx('deny'); hooks.toast('✕ Orden incorrecto · toca el obelisco para verlo otra vez'); }
}
function solvePuzzle(rm) {
  rm.cleared = true; sfx('win');
  const cx = (rm.cx + 1) * TILE, cy = (rm.cy + 1) * TILE;
  burst(cx, cy, '#ffd84a', 30, 140, 0.8);
  if (rm.givesKey) G.items.push({ kind: 'key', x: cx, y: cy + 26 });
  G.items.push({ kind: 'chest', loot: 'room', x: cx + 30, y: cy + 26, room: rm.id });
  hooks.toast('✦ ¡Acertijo resuelto!');
}

// Acertijo de bloques: empuja cada bloque hasta su placa.
function tryPushBlock(mx, my, before, dt) {
  const p = G.player, rm = roomAt(G.map, p.x, p.y);
  if (!rm?.blocks || rm.cleared) return;
  const moved = Math.abs(p.x - before[0]) + Math.abs(p.y - before[1]) > 0.2;
  const dx = Math.abs(mx) > 0.6 ? Math.sign(mx) : 0, dy = Math.abs(my) > 0.6 ? Math.sign(my) : 0;
  if (moved || (dx && dy) || (!dx && !dy)) { p.pushT = 0; return; }
  const tx = Math.floor((p.x + dx * (p.r + 4)) / TILE), ty = Math.floor((p.y + dy * (p.r + 4)) / TILE);
  const b = rm.blocks.find(b => b.x === tx && b.y === ty); if (!b) { p.pushT = 0; return; }
  p.pushT += dt; if (p.pushT < 0.22) return; p.pushT = 0;
  const nx = b.x + dx, ny = b.y + dy, m = G.map;
  const inside = nx >= rm.x0 && nx <= rm.x1 && ny >= rm.y0 && ny <= rm.y1;
  if (!inside || m.tiles[ny * m.w + nx] !== T.FLOOR || rm.blocks.some(o => o.x === nx && o.y === ny)) { sfx('deny'); return; }
  b.x = nx; b.y = ny; sfx('hit'); shake(1.5);
  if (rm.goals.every(g => rm.blocks.some(b2 => b2.x === g.x && b2.y === g.y))) solvePuzzle(rm);
}
function resetBlocks(rm) { if (rm.cleared) return; rm.blocks = rm.blocksInit.map(b => ({ ...b })); sfx('door'); hooks.toast('↺ Bloques reiniciados'); }

// ---------- Gran Puerta y guardián ----------
function useGate(it) {
  const rm = G.map.rooms[it.room], need = G.map.totalKeys - G.run.keys;
  if (it.open) { if (rm.kind === 'gate') finishFloor(); return; }
  if (need > 0) { sfx('deny'); hooks.toast(`🔒 La Gran Puerta necesita ${need} llave${need > 1 ? 's' : ''} más`); return; }
  it.open = true; sfx('open'); shake(6); burst(it.x, it.y, '#ffd84a', 30, 140, 0.8);
  if (rm.kind === 'boss') {
    rm.locked = true; setMusic('jefe'); sfx('boss');
    const type = BIOMES[G.map.world % BIOMES.length].boss;
    hooks.banner('⚔', BOSSES[type].name + ' despierta');
    later(1.3, () => { if (!G.boss) spawnBoss(rm, type); });
  } else hooks.toast('La Gran Puerta se abre… cruza para bajar');
}

function spawnBoss(rm, type) {
  const d = BOSSES[type], f = G.run.floorIndex;
  const b = { boss: true, type, name: d.name, sprite: d.sprite, color: d.color, x: (rm.cx + 1) * TILE, y: (rm.cy + 1) * TILE, r: d.r,
    hp: Math.round(d.hp * (1 + G.map.world * 0.5 + f * 0.02)), speed: d.speed, t: 2, st: 0, pattern: -1, flash: 0, walk: 0, face: 1,
    room: rm.id, phase: 1, slowT: 0, burnT: 0, alert: true, facing: 0 };
  b.maxHp = b.hp; G.enemies.push(b); G.boss = b;
  burst(b.x, b.y, d.color, 40, 160, 0.8); shake(10);
}

function bossDefeated(b) {
  const rm = G.map.rooms[b.room];
  G.boss = null; G.run.bosses++;
  for (const e of G.enemies) if (!e.dead) { e.dead = true; burst(e.x, e.y, '#fff', 8); }
  G.ebullets.length = 0; G.spawns = [];
  rm.locked = false; rm.cleared = true; G.slowmo = 1.2;
  const cx = (rm.cx + 1) * TILE, cy = (rm.cy + 1) * TILE;
  G.items.push({ kind: 'chest', loot: 'boss', x: cx - 30, y: cy + 20 });
  G.items.push({ kind: 'stairs', x: cx + 30, y: cy });
  sfx('win'); hooks.banner('¡Victoria!', b.name + ' derrotado'); setMusic(G.biome.id);
}

function updateBoss(b, dt) {
  const p = G.player, rm = G.map.rooms[b.room];
  b.flash = Math.max(0, b.flash - dt); b.t -= dt; b.st -= dt;
  b.face = p.x < b.x ? -1 : 1;
  if (b.burnT > 0) { b.burnT -= dt; b.burnTick = (b.burnTick || 0) - dt; if (b.burnTick <= 0) { b.burnTick = 0.5; damageEnemy(b, 1); if (b.dead) return; } }
  if (b.phase === 1 && b.hp < b.maxHp / 2) { b.phase = 2; hooks.toast('¡' + b.name + ' se enfurece!'); sfx('boss'); shake(8); b.t = 1; }
  const enr = b.phase === 2, a = angleTo(b.x, b.y, p.x, p.y);
  if (!b.busy && !b.phaseOut) {
    const sa = steer(b, p.x, p.y), d = dist(b.x, b.y, p.x, p.y);
    if (d > 70) { moveCircle(b, Math.cos(sa) * b.speed * dt, 0); moveCircle(b, 0, Math.sin(sa) * b.speed * dt); b.walk += dt * 5; }
  }
  if (dist(b.x, b.y, p.x, p.y) < b.r + p.r && !b.phaseOut) hurtPlayer(1);
  if (b.t > 0 && !b.busy) return;
  if (!b.busy) { b.pattern = (b.pattern + 1) % 3; b.busy = true; b.step = 0; b.st = 0; }
  const end = rest => { b.busy = false; b.t = rest * (enr ? 0.7 : 1); };
  if (b.type === 'golem') {
    if (b.pattern === 0) {
      if (b.st <= 0) { b.st = 0.55; const n = enr ? 22 : 14; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, i / n * TAU + b.step * 0.2, 90, { r: 5, color: '#e0a060' }); b.step++; sfx('heavy'); shake(3); }
      if (b.step >= 3) end(1.4);
    } else if (b.pattern === 1) {
      if (b.step === 0) { const n = enr ? 5 : 3; for (let i = 0; i < n; i++) G.telegraphs.push({ x: p.x + (i ? (R() - 0.5) * 140 : 0), y: p.y + (i ? (R() - 0.5) * 140 : 0), r: 34, t: 0, life: 0.95, kind: 'slam' }); b.step = 1; b.st = 1.05; sfx('warn'); }
      else if (b.st <= 0) end(1.2);
    } else {
      if (b.step === 0) { b.dashA = a; b.step = 1; b.st = 0.65; G.telegraphs.push({ x: b.x, y: b.y, a, len: 260, t: 0, life: 0.65, kind: 'line', w: b.r * 2 }); sfx('warn'); }
      else if (b.step === 1 && b.st <= 0) { b.step = 2; b.st = 0.6; }
      else if (b.step === 2) { const hit = moveCircle(b, Math.cos(b.dashA) * 340 * dt, Math.sin(b.dashA) * 340 * dt); if (hit || b.st <= 0) { shake(8); sfx('explode'); for (let i = 0; i < 12; i++) enemyBullet(b.x, b.y, i / 12 * TAU, 105, { r: 5, color: '#e0a060' }); end(1.3); } }
    }
  } else if (b.type === 'espectro') {
    if (b.pattern === 0) {
      if (b.step === 0) { const s = freeSpots(rm, 110)[0] || [b.x, b.y]; b.tx = s[0]; b.ty = s[1]; b.phaseOut = true; b.step = 1; b.st = 0.75; G.telegraphs.push({ x: b.tx, y: b.ty, r: b.r + 6, t: 0, life: 0.75, kind: 'ghost' }); }
      else if (b.st <= 0) { b.x = b.tx; b.y = b.ty; b.phaseOut = false; burst(b.x, b.y, '#b9d8ff', 20, 120); const n = enr ? 14 : 9; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, i / n * TAU, 95, { color: '#b9d8ff' }); end(0.8); }
    } else if (b.pattern === 1) {
      if (b.st <= 0) { b.st = 0.1; b.step++; const arms = enr ? 3 : 2; for (let k = 0; k < arms; k++) enemyBullet(b.x, b.y, b.step * 0.32 + k * TAU / arms, 100, { color: '#d8e8ff' }); }
      if (b.step >= 30) end(1.2);
    } else {
      if (b.st <= 0) { b.st = 0.4; b.step++; for (let i = -2; i <= 2; i++) enemyBullet(b.x, b.y, a + i * 0.17, 140, { color: '#b9d8ff' }); }
      if (b.step >= 4) { if (enr && G.enemies.length < 6) for (const s of freeSpots(rm, 100).slice(0, 2)) G.spawns.push({ x: s[0], y: s[1], type: 'cazador', t: 0, delay: 0.8, room: rm.id }); end(1.2); }
    }
  } else {
    if (b.pattern === 0) {
      if (b.st <= 0) { b.st = 0.5; b.step++; const n = enr ? 9 : 7; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, a - 0.8 + i * 1.6 / (n - 1), 125, { color: '#d08cff' }); sfx('magic'); }
      if (b.step >= 3) end(1);
    } else if (b.pattern === 1) {
      if (b.step === 0) { b.step = 1; const n = enr ? 5 : 3; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, a + (i - (n - 1) / 2) * 0.7, 80, { r: 7, color: '#ff6ad5', homing: 1.6, life: 5 }); sfx('skill'); b.st = 1.6; }
      else if (b.st <= 0) end(0.6);
    } else {
      if (b.st <= 0) { b.st = 0.13; b.step++; for (let k = 0; k < 4; k++) enemyBullet(b.x, b.y, b.step * 0.14 + k * TAU / 4, 110, { color: '#c084fc' }); if (enr) for (let k = 0; k < 4; k++) enemyBullet(b.x, b.y, -b.step * 0.14 + k * TAU / 4 + 0.4, 95, { color: '#ff8ad8' }); }
      if (b.step >= 26) { if (G.enemies.length < 5) for (const s of freeSpots(rm, 100).slice(0, enr ? 3 : 2)) G.spawns.push({ x: s[0], y: s[1], type: 'demonio', t: 0, delay: 0.8, room: rm.id }); end(1.3); }
    }
  }
}

// ---------- Monstruos ----------
function enemyBullet(x, y, a, speed, o = {}) {
  G.ebullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: o.r || 4, color: o.color || '#ff5a7a', kind: o.kind || 'orb', life: o.life || 6, t: 0, homing: o.homing || 0 });
}

function computeFlow() {
  const p = G.player, m = G.map, target = G.decoy || p;
  const key = Math.floor(target.y / TILE) * m.w + Math.floor(target.x / TILE);
  if (key === G.flowKey && G.flow) return;
  G.flowKey = key;
  const flow = G.flow && G.flow.length === m.w * m.h ? G.flow.fill(-1) : new Int16Array(m.w * m.h).fill(-1);
  G.flow = flow; flow[key] = 0;
  const q = [key];
  for (let h = 0; h < q.length; h++) {
    const c = q[h]; if (flow[c] > 30) continue;
    const cx = c % m.w, cy = (c / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, n = ny * m.w + nx;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || flow[n] >= 0 || isSolidTile(m, nx, ny)) continue;
      flow[n] = flow[c] + 1; q.push(n);
    }
  }
}

function steer(e, tx, ty) {
  if (lineOfSight(e.x, e.y, tx, ty)) return angleTo(e.x, e.y, tx, ty);
  const m = G.map, ex = Math.floor(e.x / TILE), ey = Math.floor(e.y / TILE);
  let best = null, bv = G.flow?.[ey * m.w + ex] ?? -1; if (bv < 0) bv = 9999;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const v = G.flow?.[(ey + dy) * m.w + ex + dx] ?? -1;
    if (v >= 0 && v < bv && (!dx || !dy || (!isSolidTile(m, ex + dx, ey) && !isSolidTile(m, ex, ey + dy)))) { bv = v; best = [dx, dy]; }
  }
  if (!best) return angleTo(e.x, e.y, tx, ty);
  return angleTo(e.x, e.y, (ex + best[0] + 0.5) * TILE, (ey + best[1] + 0.5) * TILE);
}

function alertEnemy(e) { if (!e.alert) { e.alert = true; e.alertT = 0.9; sfx('warn'); } }

function updateEnemies(dt) {
  const p = G.player;
  computeFlow();
  for (const s of G.spawns) s.t += dt;
  for (const s of G.spawns.filter(s => s.t >= s.delay)) G.enemies.push(makeEnemy(s.type, s.x, s.y, s.room));
  G.spawns = G.spawns.filter(s => s.t < s.delay);
  const w = G.map.world, f = G.run.floorIndex, tgt = G.decoy || p;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.boss) { updateBoss(e, dt); continue; }
    e.flash = Math.max(0, e.flash - dt); e.slowT = Math.max(0, e.slowT - dt); e.etherNote -= dt; e.blockNote -= dt;
    e.stun = Math.max(0, e.stun - dt); e.alertT = Math.max(0, e.alertT - dt);
    if (e.burnT > 0) { e.burnT -= dt; e.burnTick = (e.burnTick || 0) - dt; if (e.burnTick <= 0) { e.burnTick = 0.5; damageEnemy(e, 1); burst(e.x, e.y - 8, '#ff7a2f', 3, 40, 0.3); if (e.dead) continue; } }
    const slow = e.slowT > 0 ? 0.5 : 1;
    e.t -= dt * slow; e.st -= dt;
    const d = dist(e.x, e.y, tgt.x, tgt.y), a = angleTo(e.x, e.y, tgt.x, tgt.y);
    const sight = (e.sight - (p.hero === 'hayley' ? 2 : 0)) * TILE;
    if (!e.alert) { if (p.invisible <= 0 && dist(e.x, e.y, p.x, p.y) < sight && lineOfSight(e.x, e.y, p.x, p.y)) alertEnemy(e); }
    else if (e.room == null && ((p.invisible > 0 && !G.decoy) || d > sight + 9 * TILE)) e.alert = false;

    let mvx = 0, mvy = 0;
    if (!e.alert) {
      e.wanderT -= dt;
      if (e.wanderT <= 0) { e.wanderT = 1 + R() * 2; e.wanderA = R.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]); e.idle = R() < 0.3; }
      if (!e.idle) { mvx = Math.cos(e.wanderA) * 0.45; mvy = Math.sin(e.wanderA) * 0.45; }
      e.facing = e.wanderA;
    } else if (e.ai === 'chase') {
      const sa = steer(e, tgt.x, tgt.y); mvx = Math.cos(sa); mvy = Math.sin(sa);
    } else if (e.ai === 'guard') {
      // Gira despacio hacia su objetivo: se le puede rodear.
      const diff = ((a - e.facing + Math.PI * 3) % TAU) - Math.PI;
      e.facing += clamp(diff, -2.2 * dt, 2.2 * dt);
      if (e.state === 'move') {
        if (d > 30) { const sa = steer(e, tgt.x, tgt.y); mvx = Math.cos(sa) * 0.8; mvy = Math.sin(sa) * 0.8; }
        else if (e.t <= 0) { e.state = 'windup'; e.st = 0.5; sfx('warn'); }
      } else if (e.state === 'windup' && e.st <= 0) {
        e.state = 'recover'; e.st = 0.8; e.t = 1.2;
        G.fx.push({ kind: 'slash', x: e.x, y: e.y - 6, angle: e.facing, range: 36, arc: 1.8, t: 0, life: 0.18, color: '#ff8a7a', dir: 1 });
        const da = Math.abs(((angleTo(e.x, e.y, p.x, p.y) - e.facing + Math.PI * 3) % TAU) - Math.PI);
        if (dist(e.x, e.y, p.x, p.y) < 40 && da < 0.95) hurtPlayer(1);
      } else if (e.state === 'recover' && e.st <= 0) e.state = 'move';
    } else if (e.ai === 'ghost') {
      if (d > 120) { const sa = steer(e, tgt.x, tgt.y); mvx = Math.cos(sa) * 0.7; mvy = Math.sin(sa) * 0.7; }
      if (e.t <= 0 && d < 300 && !e.casting) { e.casting = 0.6; e.cast = 0; }
      if (e.casting) {
        e.casting -= dt; mvx = mvy = 0;
        if (e.casting <= 0.3 && !e.cast) { e.cast = 1; const n = w >= 1 ? 5 : 3; for (let i = 0; i < n; i++) enemyBullet(e.x, e.y - 6, a - (n - 1) * 0.15 + i * 0.3, 100 + f * 2, { color: '#c084fc' }); }
        if (e.casting <= -0.6) { e.casting = 0; e.t = 2.4; }
      }
    } else if (e.ai === 'lunge') {
      if (e.state === 'move') {
        const sa = steer(e, tgt.x, tgt.y); mvx = Math.cos(sa); mvy = Math.sin(sa);
        if (e.t <= 0 && d < 170 && lineOfSight(e.x, e.y, tgt.x, tgt.y)) { e.state = 'windup'; e.st = 0.65; e.dashA = a; sfx('warn'); }
      } else if (e.state === 'windup') { if (e.st <= 0) { e.state = 'dash'; e.st = 0.4; } }
      else if (e.state === 'dash') {
        const hit = moveCircle(e, Math.cos(e.dashA) * 300 * dt, Math.sin(e.dashA) * 300 * dt);
        if (hit || e.st <= 0) { e.state = 'rest'; e.st = 0.7; e.stun = hit ? 0.7 : 0; if (hit) { shake(3); burst(e.x, e.y, '#ccc', 6, 60); } }
      } else if (e.state === 'rest' && e.st <= 0) { e.state = 'move'; e.t = 2.2; }
    }
    if (e.state !== 'dash' && e.state !== 'windup') {
      const sp = e.speed * slow * (e.state === 'rest' || e.state === 'recover' ? 0.2 : 1);
      const hit = moveCircle(e, mvx * sp * dt, 0) + moveCircle(e, 0, mvy * sp * dt);
      if (hit && !e.alert) e.wanderT = 0;
      if (mvx || mvy) e.walk += dt * 8;
    }
    if (e.ai !== 'guard' && (mvx || mvy)) e.facing = Math.atan2(mvy, mvx);
    e.face = Math.cos(e.facing) < 0 ? -1 : 1;
    if (e.kx || e.ky) { moveCircle(e, e.kx * dt, 0); moveCircle(e, 0, e.ky * dt); e.kx *= Math.pow(0.002, dt); e.ky *= Math.pow(0.002, dt); if (Math.abs(e.kx) + Math.abs(e.ky) < 4) e.kx = e.ky = 0; }
    for (const o of G.enemies) {
      if (o === e || o.dead || o.boss) continue;
      const dd = dist(e.x, e.y, o.x, o.y), min = e.r + o.r;
      if (dd > 0 && dd < min) { const push = (min - dd) / 2; moveCircle(e, (e.x - o.x) / dd * push, (e.y - o.y) / dd * push); }
    }
    if (dist(e.x, e.y, p.x, p.y) < e.r + p.r - 1 && e.ai !== 'ghost' && e.alert) hurtPlayer(1);
  }
  G.enemies = G.enemies.filter(e => !e.dead);
  if (G.decoy) { G.decoy.t -= dt; if (G.decoy.t <= 0) { explode(G.decoy.x, G.decoy.y, 56, 15, 'player'); G.decoy = null; G.flowKey = -1; } }
}

// ---------- Proyectiles, recogidas, efectos ----------
function updateBullets(dt) {
  const m = G.map, p = G.player;
  for (const b of G.bullets) {
    b.t += dt; if (b.t > b.life) { b.dead = true; continue; }
    b.trail.push([b.x, b.y]); if (b.trail.length > 5) b.trail.shift();
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    if (solidAt(m, nx, ny)) {
      if (b.bounce > 0 && b.shot !== 'wave') { b.bounce--; if (solidAt(m, nx, b.y)) b.vx = -b.vx; else b.vy = -b.vy; continue; }
      b.dead = true; if (b.explode) explode(b.x, b.y, b.explode, b.dmg * 0.7, 'player'); else burst(b.x, b.y, b.color, 4, 60, 0.25);
      continue;
    }
    b.x = nx; b.y = ny;
    for (const e of G.enemies) {
      if (e.dead || b.hits.has(e) || e.phaseOut) continue;
      if (dist2(b.x, b.y, e.x, e.y - 6) < (e.r + b.r) ** 2) {
        b.hits.add(e);
        const landed = hitEnemy(e, b.dmg, { crit: b.crit, angle: Math.atan2(b.vy, b.vx), knock: b.shot === 'sun' ? 160 : 50, slow: b.slow, burn: b.burn, from: { x: b.x - b.vx * 0.05, y: b.y - b.vy * 0.05 }, vigil: b.vigil });
        if (!landed) { b.dead = true; burst(b.x, b.y, '#ffe27a', 3, 50, 0.2); break; }
        if (b.explode) explode(b.x, b.y, b.explode, b.dmg * 0.6, 'player');
        if (b.pierce-- <= 0) { b.dead = true; break; }
      }
    }
  }
  G.bullets = G.bullets.filter(b => !b.dead);
  for (const b of G.ebullets) {
    b.t += dt; if (b.t > b.life || b.dead) { b.dead = true; continue; }
    if (b.homing && b.t < b.homing) {
      const want = angleTo(b.x, b.y, p.x, p.y), cur = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy);
      const diff = ((want - cur + Math.PI * 3) % TAU) - Math.PI, na = cur + clamp(diff, -2 * dt, 2 * dt);
      b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.t > 0.05 && solidAt(m, b.x, b.y)) { b.dead = true; burst(b.x, b.y, b.color, 3, 40, 0.2); continue; }
    if (dist2(b.x, b.y, p.x, p.y - 6) < (b.r + p.r - 2) ** 2 && p.dodgeT <= 0 && p.invul <= 0) { b.dead = true; hurtPlayer(1); }
  }
  G.ebullets = G.ebullets.filter(b => !b.dead);
  for (const t of G.telegraphs) {
    t.t += dt;
    if (t.t >= t.life && !t.done) {
      t.done = true;
      if (t.kind === 'slam') {
        G.fx.push({ kind: 'boom', x: t.x, y: t.y, radius: t.r, t: 0, life: 0.3 }); shake(5); sfx('explode');
        if (dist(t.x, t.y, p.x, p.y) < t.r + p.r) hurtPlayer(1);
        for (let i = 0; i < 6; i++) enemyBullet(t.x, t.y, i / 6 * TAU, 85, { color: '#e0a060' });
      }
    }
  }
  G.telegraphs = G.telegraphs.filter(t => t.t < t.life + 0.05);
}

function updatePickups(dt) {
  const p = G.player;
  for (const k of G.pickups) {
    k.t += dt; k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= Math.pow(0.02, dt); k.vy *= Math.pow(0.02, dt);
    if (solidAt(G.map, k.x, k.y)) { k.x -= k.vx * dt * 2; k.y -= k.vy * dt * 2; k.vx = k.vy = 0; }
    if (k.t < 0.4) continue;
    const d = dist(k.x, k.y, p.x, p.y);
    if (d < 60 || (k.t > 1.2 && d < 160 && k.kind !== 'heart')) { const a = angleTo(k.x, k.y, p.x, p.y), s = 260 + (160 - Math.min(160, d)) * 2; k.x += Math.cos(a) * s * dt; k.y += Math.sin(a) * s * dt; }
    if (d < 12) {
      k.dead = true;
      if (k.kind === 'light') { p.light = Math.min(p.maxLight, p.light + 7); sfx('energy'); }
      if (k.kind === 'relic') { G.run.relics++; sfx('coin'); }
      if (k.kind === 'heart') { if (p.hearts < p.maxHearts) { p.hearts++; floater(p.x, p.y - 30, '+1 ♥', '#ff8da1', 11); } else p.shield = Math.min(3, p.shield + 1); sfx('pickup'); }
    }
  }
  G.pickups = G.pickups.filter(k => !k.dead);
}

function updateFx(dt) {
  for (const f of G.fx) f.t += dt; G.fx = G.fx.filter(f => f.t < f.life);
  for (const q of G.particles) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(0.05, dt); q.vy *= Math.pow(0.05, dt); }
  G.particles = G.particles.filter(q => q.t < q.life);
  if (G.particles.length > 600) G.particles.splice(0, G.particles.length - 600);
  for (const f of G.floaters) { f.t += dt; f.y -= 26 * dt; } G.floaters = G.floaters.filter(f => f.t < f.life);
  for (const pg of G.pings) pg.t -= dt; G.pings = G.pings.filter(pg => pg.t > 0 && !pg.it.gone);
  G.cam.shake = Math.max(0, G.cam.shake - dt * 30); G.hurtFlash = Math.max(0, G.hurtFlash - dt);
  for (const rm of G.map.rooms) { if (rm.showT != null) rm.showT += dt; if (rm.fail > 0) rm.fail -= dt; }
}

// ---------- Cámara ----------
export const view = { w: 0, h: 0, scale: 2 };
export function screenToWorld(sx, sy) { return { x: G.cam.x + (sx - view.w / 2) / view.scale, y: G.cam.y + (sy - view.h / 2) / view.scale }; }
function updateCamera(dt) {
  const p = G.player, k = 1 - Math.pow(0.0005, dt);
  G.cam.x += (p.x + Math.cos(p.aim) * 22 - G.cam.x) * k; G.cam.y += (p.y - 8 + Math.sin(p.aim) * 16 - G.cam.y) * k;
}

// ---------- Fin de piso / partida ----------
function finishFloor() {
  sfx('portal');
  const next = G.run.floorIndex + 1;
  if (next >= FLOORS_PER_WORLD * WORLDS) { gameOver(true); return; }
  G.mode = 'choice';
  const p = G.player;
  if (G.map.isBoss) {
    hooks.choice('bendicion', shuffle(BLESSINGS.slice()).slice(0, 3), id => {
      G.run.blessings[id] = bless(id) + 1;
      if (id === 'corazon') { p.maxHearts++; p.hearts = p.maxHearts; }
      if (id === 'farol') { p.maxLight += 40; p.light = p.maxLight; }
      startFloor(next);
    });
  } else {
    const w = p.weapons[p.slot];
    hooks.choice('runa', shuffle(Object.keys(RUNES)).slice(0, 3).map(id => ({ id, ...RUNES[id] })), id => {
      w.runes.push(id); if (w.runes.length > MAX_RUNES) w.runes.shift();
      startFloor(next);
    }, w);
  }
}

export function relicsForRun() { return G.run.relics + G.run.bosses * 15 + (G.run.won ? 40 : 0); }

function gameOver(won) {
  const r = G.run; r.won = won; G.mode = 'over';
  const relics = relicsForRun();
  meta.relics += relics; meta.bestFloor = Math.max(meta.bestFloor, r.floorIndex + (won ? 1 : 0));
  if (won) meta.wins++;
  saveMeta(); clearSavedRun();
  sfx(won ? 'win' : 'lose'); setMusic('menu');
  hooks.over(won, relics);
}
export function abandonRun() { if (G.run) { G.player.hearts = 0; gameOver(false); } }

// Temporizadores en tiempo de juego (se detienen con la pausa).
function later(sec, fn) { G.timers.push({ t: sec, fn }); }
function runTimers(dt) {
  for (const tm of G.timers) tm.t -= dt;
  const due = G.timers.filter(tm => tm.t <= 0); G.timers = G.timers.filter(tm => tm.t > 0);
  for (const tm of due) tm.fn();
}

// ---------- Bucle ----------
export function update(dt) {
  if (G.mode !== 'play') return;
  if (G.slowmo > 0) { G.slowmo -= dt; dt *= 0.35; }
  G.time += dt; G.run.time += dt;
  runTimers(dt); if (G.mode !== 'play') return;
  updatePlayer(dt); if (G.mode !== 'play') return;
  G.revealT -= dt; if (G.revealT <= 0) { G.revealT = 0.1; reveal(); }
  updateChambers(dt);
  updateEnemies(dt);
  updateBullets(dt);
  updatePickups(dt);
  updateFx(dt);
  updateCamera(dt);
}
