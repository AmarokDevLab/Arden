// Lógica de juego: jugador, armas, enemigos, jefes, salas, botín y progreso de la partida.
import { TILE, TAU, R, rng, clamp, dist, dist2, angleTo, weighted, shuffle, store } from './util.js';
import { HEROES, PETS, WEAPONS, UPGRADES, ENEMIES, BOSSES, BIOMES, TALENTS, FLOORS_PER_WORLD, WORLDS } from './data.js';
import { generateFloor, T, isSolidTile, solidAt, roomAt } from './dungeon.js';
import { input, consume, rumble } from './input.js';
import { sfx, setMusic } from './audio.js';

export const G = {
  mode: 'menu', run: null, map: null, player: null, biome: BIOMES[0],
  enemies: [], bullets: [], ebullets: [], pickups: [], items: [], fx: [], particles: [], floaters: [], allies: [],
  telegraphs: [], spawns: [], boss: null, activeRoom: null, hover: null, cam: { x: 0, y: 0, shake: 0 },
  time: 0, flow: null, flowKey: -1, hurtFlash: 0, slowmo: 0
};
export const hooks = { toast() {}, banner() {}, upgrade() {}, over() {}, hud() {}, minimap() {} };

// ---------- Progreso permanente ----------
const META_KEY = 'arden-rogue-meta', RUN_KEY = 'arden-rogue-run';
export const meta = Object.assign({ gems: 0, heroes: ['arden'], pets: ['buho'], talents: {}, bestFloor: 0, runs: 0, wins: 0, kills: 0, hero: 'arden', pet: 'buho', seenHelp: false }, store.get(META_KEY, {}));
export const saveMeta = () => store.set(META_KEY, meta);
export const savedRun = () => store.get(RUN_KEY, null);
export const clearSavedRun = () => store.del(RUN_KEY);
const talent = id => meta.talents[id] || 0;

export const floorLabel = f => `${Math.floor(f / FLOORS_PER_WORLD) + 1}-${(f % FLOORS_PER_WORLD) + 1}`;
const up = id => G.run?.upgrades[id] || 0;
const wdef = id => WEAPONS[id];

// ---------- Inicio de partida y pisos ----------
export function newRun(heroId, petId) {
  const hero = HEROES.find(h => h.id === heroId) || HEROES[0];
  G.run = { hero: hero.id, pet: petId, floorIndex: 0, coins: 10 + talent('oro') * 15, kills: 0, bosses: 0, upgrades: {}, time: 0, killsForHeal: 0 };
  const p = G.player = makePlayer(hero);
  p.weapons = [hero.weapon, null];
  meta.runs++; saveMeta();
  startFloor(0);
}

export function continueRun() {
  const s = savedRun(); if (!s) return false;
  const hero = HEROES.find(h => h.id === s.run.hero) || HEROES[0];
  G.run = s.run;
  const p = G.player = makePlayer(hero);
  Object.assign(p, s.player);
  startFloor(G.run.floorIndex, true);
  return true;
}

function makePlayer(hero) {
  return {
    x: 0, y: 0, r: 7, face: 1, aim: 0, hero: hero.id,
    maxHp: hero.hp + talent('vida'), hp: hero.hp + talent('vida'),
    maxArmor: hero.armor, armor: hero.armor,
    maxEnergy: hero.energy + talent('energia') * 40, energy: hero.energy + talent('energia') * 40,
    speed: hero.speed, weapons: [hero.weapon, null], slot: 0, cd: 0, cd2: 0, skillCd: 0, invul: 0,
    dodgeT: 0, dodgeCd: 0, dodgeX: 0, dodgeY: 0, armorDelay: 0, armorTick: 0, dual: 0, walk: 0, moving: false, noEnergyNote: 0, swing: 0
  };
}

function saveRunState() {
  const p = G.player;
  store.set(RUN_KEY, {
    run: G.run,
    player: { maxHp: p.maxHp, hp: p.hp, maxArmor: p.maxArmor, armor: p.maxArmor, maxEnergy: p.maxEnergy, energy: p.energy, speed: p.speed, weapons: p.weapons, slot: p.slot }
  });
}

export function startFloor(floorIndex, resumed = false) {
  G.run.floorIndex = floorIndex;
  const map = G.map = generateFloor(floorIndex, (Math.random() * 0xffffffff) >>> 0);
  G.biome = BIOMES[map.world % BIOMES.length];
  for (const rm of map.rooms) {
    rm.cleared = !['combat', 'challenge', 'boss'].includes(rm.kind);
    rm.visited = false; rm.locked = false; rm.waves = 0;
  }
  G.enemies = []; G.bullets = []; G.ebullets = []; G.pickups = []; G.items = []; G.fx = []; G.particles = []; G.floaters = [];
  G.telegraphs = []; G.spawns = []; G.allies = []; G.boss = null; G.activeRoom = null; G.flowKey = -1;
  const start = map.rooms[0];
  const p = G.player;
  p.x = (start.cx + 0.5) * TILE; p.y = (start.cy + 0.5) * TILE; p.invul = 1; p.dodgeT = 0;
  G.cam.x = p.x; G.cam.y = p.y;
  start.visited = true;
  // Mascota
  const pet = PETS.find(x => x.id === G.run.pet);
  if (pet) G.allies.push({ kind: 'pet', pet: pet.id, x: p.x - 16, y: p.y + 8, t: 0, bob: 0 });
  // Objetos fijos por sala
  for (const rm of map.rooms) {
    const cx = (rm.cx + 0.5) * TILE, cy = (rm.cy + 0.5) * TILE;
    if (rm.kind === 'treasure') G.items.push({ kind: 'chest', loot: 'weapon', x: cx, y: cy, room: rm.id });
    if (rm.kind === 'portal') G.items.push({ kind: 'portal', x: cx, y: cy, room: rm.id });
    if (rm.kind === 'challenge') G.items.push({ kind: 'statue', x: cx, y: cy, room: rm.id });
    if (rm.kind === 'shop') setupShop(rm, cx, cy);
  }
  if (!resumed && floorIndex === 0 && !meta.seenHelp) { meta.seenHelp = true; saveMeta(); }
  saveRunState();
  setMusic(G.biome.id);
  hooks.banner(floorLabel(floorIndex), map.isBoss ? '⚔ Guarida del jefe' : G.biome.name);
  G.mode = 'play';
}

function setupShop(rm, cx, cy) {
  const w = G.map.world;
  G.items.push({ kind: 'merchant', x: cx, y: cy - TILE * 2.2, room: rm.id });
  const weapon = rollWeapon(1);
  G.items.push({ kind: 'shop', x: cx - TILE * 2.5, y: cy + TILE, room: rm.id, item: { type: 'weapon', id: weapon }, price: 25 + wdef(weapon).r * 22 + w * 10 });
  G.items.push({ kind: 'shop', x: cx, y: cy + TILE, room: rm.id, item: { type: 'heal' }, price: 22 + w * 8 });
  G.items.push({ kind: 'shop', x: cx + TILE * 2.5, y: cy + TILE, room: rm.id, item: { type: 'energy' }, price: 15 + w * 6 });
}

function rollWeapon(bonus = 0) {
  const f = G.run.floorIndex + bonus * 3 + talent('suerte') * 3;
  const r = weighted([[0, Math.max(4, 36 - f * 4)], [1, 34], [2, 16 + f * 2], [3, 4 + f * 1.6], [4, 1 + f * 0.7]]);
  const pool = Object.keys(WEAPONS).filter(id => WEAPONS[id].r === r && !G.player.weapons.includes(id));
  return pool.length ? R.pick(pool) : R.pick(Object.keys(WEAPONS).filter(id => WEAPONS[id].r >= 1));
}

// ---------- Utilidades de mundo ----------
function moveCircle(e, dx, dy) {
  const r = e.r * 0.85;
  if (dx) {
    const nx = e.x + dx, edge = nx + Math.sign(dx) * r;
    if (!solidAt(G.map, edge, e.y - r) && !solidAt(G.map, edge, e.y + r) && !solidAt(G.map, edge, e.y)) e.x = nx;
    else return 'x' + moveCircle(e, 0, dy);
  }
  if (dy) {
    const ny = e.y + dy, edge = ny + Math.sign(dy) * r;
    if (!solidAt(G.map, e.x - r, edge) && !solidAt(G.map, e.x + r, edge) && !solidAt(G.map, e.x, edge)) e.y = ny;
    else return 'y';
  }
  return '';
}

export function lineOfSight(ax, ay, bx, by) {
  const d = dist(ax, ay, bx, by), steps = Math.ceil(d / 8);
  for (let i = 1; i < steps; i++) {
    const t = i / steps, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    if (solidAt(G.map, x, y)) return false;
  }
  return true;
}

function nearestEnemy(x, y, range = 320, needSight = true) {
  let best = null, bd = range * range;
  for (const e of G.enemies) {
    if (e.dead || e.spawning) continue;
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

// ---------- Armas ----------
const dmgMul = () => 1 + up('fuerza') * 0.25;
const critChance = () => 0.05 + up('critico') * 0.15;

function weaponCost(def) { return def.cost ? Math.max(0, Math.round(def.cost * (1 - up('ahorro') * 0.3))) || 1 : 0; }

function fireWeapon(id, angle, secondary = false) {
  const def = wdef(id), p = G.player;
  const cost = weaponCost(def);
  if (cost > 0) {
    if (p.energy < cost) {
      if (p.noEnergyNote <= 0) { floater(p.x, p.y - 18, 'SIN ENERGÍA', '#7ab8ff', 9); sfx('deny'); p.noEnergyNote = 1; }
      return false;
    }
    p.energy -= cost;
  }
  const mul = dmgMul();
  const hx = p.x + Math.cos(angle) * 10, hy = p.y + Math.sin(angle) * 10 + 2;
  if (def.kind === 'melee') {
    const range = def.range * (1 + up('filo') * 0.35);
    meleeHit(p.x, p.y, angle, range, def.arc, def.dmg * mul, def.look);
    G.fx.push({ kind: 'slash', x: p.x, y: p.y, angle, range, arc: def.arc, t: 0, life: 0.16, color: def.r >= 3 ? '#e0b0ff' : '#fff' });
    p.swing = 0.16;
    if (def.wave || up('filo')) {
      G.bullets.push(makeBullet(hx, hy, angle, 300, def.dmg * mul * 0.6, { r: 7, pierce: 4, shot: 'wave', life: 0.45, color: def.r >= 3 ? '#d8a8ff' : '#cfe8ff' }));
    }
    sfx(def.dmg >= 9 ? 'heavy' : 'slash');
  } else {
    const n = (def.bullets || 1) + (def.spread >= 6 ? up('multi') * 3 : up('multi'));
    const spread = def.spread >= 6 ? TAU : (def.spread || 0) + up('multi') * 0.08;
    for (let i = 0; i < n; i++) {
      let a = angle;
      if (spread >= TAU) a = angle + (i / n) * TAU;
      else if (n > 1) a = angle - spread / 2 + spread * (i / (n - 1));
      else if (def.spread) a = angle + (R() - 0.5) * def.spread;
      const crit = R() < critChance();
      const color = def.color === 'chaos' ? R.pick(['#ff6a6a', '#7af0ff', '#c084fc', '#fff27a']) : def.color;
      G.bullets.push(makeBullet(hx, hy, a, def.speed * (0.95 + R() * 0.1), def.dmg * mul * (crit ? 2 : 1), {
        crit, pierce: def.pierce || 0, bounce: (def.bounce || 0) + up('rebote'), explode: def.explode || (up('polvora') ? 26 : 0),
        slow: def.slow || 0, shot: def.shot, color, r: def.shot === 'big' ? 7 : def.shot === 'pellet' || def.shot === 'spark' ? 3 : 4
      }));
    }
    G.fx.push({ kind: 'muzzle', x: hx + Math.cos(angle) * 8, y: hy + Math.sin(angle) * 8, t: 0, life: 0.06 });
    sfx(def.shot === 'arrow' || def.shot === 'bolt' ? 'arrow' : def.dmg >= 15 ? 'heavy' : def.shot === 'orb' || def.shot === 'star' || def.shot === 'spark' ? 'magic' : 'shoot');
    if (!secondary) { p.x -= Math.cos(angle) * (def.dmg >= 15 ? 4 : 0.6); }
  }
  return true;
}

function makeBullet(x, y, a, speed, dmg, o = {}) {
  return { x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, dmg, r: o.r || 4, pierce: o.pierce || 0, bounce: o.bounce || 0,
    explode: o.explode || 0, slow: o.slow || 0, shot: o.shot || 'orb', color: o.color || '#fff', crit: !!o.crit, life: o.life || 1.4, t: 0, hits: new Set() };
}

function meleeHit(x, y, angle, range, arc, dmg, look) {
  const inArc = (tx, ty, extra) => {
    const d = dist(x, y, tx, ty);
    if (d > range + extra) return false;
    let da = Math.abs(((angleTo(x, y, tx, ty) - angle + Math.PI * 3) % TAU) - Math.PI);
    return da <= arc / 2 || d < extra + 6;
  };
  for (const e of G.enemies) {
    if (e.dead || e.spawning || !inArc(e.x, e.y, e.r)) continue;
    const crit = R() < critChance();
    damageEnemy(e, dmg * (crit ? 2 : 1), crit, angle, 140);
  }
  // Las armas cuerpo a cuerpo destruyen balas enemigas: la clave de su valor.
  let blocked = 0;
  for (const b of G.ebullets) if (!b.dead && inArc(b.x, b.y, 6)) { b.dead = true; blocked++; burst(b.x, b.y, '#ffffff', 3, 60, 0.2); }
  if (blocked) sfx('armor');
  hitCratesInArc(x, y, angle, range, arc, dmg);
}

function hitCratesInArc(x, y, angle, range, arc, dmg) {
  const m = G.map;
  const tx0 = Math.floor((x - range) / TILE), tx1 = Math.floor((x + range) / TILE), ty0 = Math.floor((y - range) / TILE), ty1 = Math.floor((y + range) / TILE);
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * m.w + tx; if (m.tiles[i] !== T.CRATE) continue;
    const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
    if (dist(x, y, cx, cy) > range + 10) continue;
    let da = Math.abs(((angleTo(x, y, cx, cy) - angle + Math.PI * 3) % TAU) - Math.PI);
    if (da <= arc / 2 + 0.3) damageCrate(tx, ty, dmg);
  }
}

function damageCrate(tx, ty, dmg) {
  const m = G.map, i = ty * m.w + tx;
  const hp = (m.crates.get(i) ?? 6) - dmg;
  const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
  burst(cx, cy, '#a8743f', 4, 70, 0.3);
  if (hp <= 0) {
    m.tiles[i] = T.FLOOR; m.crates.delete(i); m.dirty = true;
    burst(cx, cy, '#c08a4a', 12, 110, 0.5); sfx('hit');
    if (R() < 0.35) dropPickup(cx, cy, R() < 0.5 ? 'coin' : 'energy');
  } else m.crates.set(i, hp);
}

export function damageEnemy(e, dmg, crit = false, angle = null, knock = 60) {
  if (e.dead || e.spawning) return;
  if (e.phaseOut) return; // espectro desvanecido
  dmg = Math.max(1, Math.round(dmg));
  e.hp -= dmg; e.flash = 0.12;
  floater(e.x + (R() - 0.5) * 8, e.y - e.r - 4, (crit ? '¡' : '') + dmg + (crit ? '!' : ''), crit ? '#ffe14d' : '#ffffff', crit ? 13 : 10);
  sfx(crit ? 'crit' : 'hit');
  if (angle !== null && !e.boss && e.ai !== 'turret') { e.kx = (e.kx || 0) + Math.cos(angle) * knock; e.ky = (e.ky || 0) + Math.sin(angle) * knock; }
  if (e.hp <= 0) killEnemy(e);
}

function killEnemy(e) {
  e.dead = true;
  const p = G.player;
  burst(e.x, e.y, e.boss ? '#ffd36b' : e.elite ? '#ffe27a' : '#ff6b81', e.boss ? 40 : 14, e.boss ? 200 : 120, 0.6);
  sfx(e.boss ? 'explode' : 'kill'); shake(e.boss ? 14 : 3);
  if (e.boss) { bossDefeated(e); return; }
  G.run.kills++; meta.kills++;
  const coins = e.coins + (e.elite ? 3 : 0);
  for (let i = 0; i < coins; i++) dropPickup(e.x, e.y, 'coin');
  if (R() < 0.65) dropPickup(e.x, e.y, 'energy');
  if (R() < 0.25) dropPickup(e.x, e.y, 'energy');
  if (e.elite && R() < 0.3) dropPickup(e.x, e.y, 'heart');
  if (up('vampiro')) {
    G.run.killsForHeal++;
    if (G.run.killsForHeal >= 20 / up('vampiro')) { G.run.killsForHeal = 0; if (p.hp < p.maxHp) { p.hp++; floater(p.x, p.y - 16, '+1 ♥', '#ff8da1', 11); } }
  }
  if (e.ai === 'volatile' || e.volatile) explode(e.x, e.y, 46, 2, 'enemy');
}

function dropPickup(x, y, kind) {
  const a = R() * TAU, s = 40 + R() * 70;
  G.pickups.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, kind, t: 0 });
}

function explode(x, y, radius, dmg, source) {
  G.fx.push({ kind: 'boom', x, y, radius, t: 0, life: 0.35 });
  burst(x, y, '#ffb347', 16, radius * 3, 0.5); sfx('explode'); shake(5);
  if (source === 'player') {
    for (const e of G.enemies) if (!e.dead && dist(x, y, e.x, e.y) < radius + e.r) damageEnemy(e, dmg, false, angleTo(x, y, e.x, e.y), 100);
    const m = G.map, r = Math.ceil(radius / TILE);
    for (let ty = Math.floor(y / TILE) - r; ty <= Math.floor(y / TILE) + r; ty++) for (let tx = Math.floor(x / TILE) - r; tx <= Math.floor(x / TILE) + r; tx++)
      if (m.tiles[ty * m.w + tx] === T.CRATE && dist(x, y, (tx + 0.5) * TILE, (ty + 0.5) * TILE) < radius + 12) damageCrate(tx, ty, 99);
  } else if (dist(x, y, G.player.x, G.player.y) < radius + G.player.r) hurtPlayer(dmg);
}

// ---------- Jugador ----------
export function hurtPlayer(n = 1) {
  const p = G.player;
  if (p.invul > 0 || p.dodgeT > 0 || G.mode !== 'play') return;
  p.armorDelay = up('escudo') ? 2 : 3.2; p.armorTick = 0;
  if (p.armor > 0) {
    const absorbed = Math.min(p.armor, n); p.armor -= absorbed; n -= absorbed;
    sfx('armor'); burst(p.x, p.y, '#cfd8e3', 8, 80, 0.35);
  }
  if (n > 0) { p.hp -= n; sfx('hurt'); G.hurtFlash = 0.5; burst(p.x, p.y, '#ff5a6e', 12, 100, 0.5); floater(p.x, p.y - 18, '-' + n, '#ff6b81', 12); }
  p.invul = 0.9; shake(6); rumble(0.6, 180);
  if (p.hp <= 0) gameOver(false);
}

function updatePlayer(dt) {
  const p = G.player;
  p.invul = Math.max(0, p.invul - dt); p.cd -= dt; p.cd2 -= dt; p.skillCd = Math.max(0, p.skillCd - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt); p.dual = Math.max(0, p.dual - dt); p.noEnergyNote -= dt; p.swing = Math.max(0, p.swing - dt);

  // Escudo que se recarga si no recibes daño.
  p.armorDelay -= dt;
  if (p.armorDelay <= 0 && p.armor < p.maxArmor) {
    p.armorTick += dt;
    if (p.armorTick >= (up('escudo') ? 0.45 : 0.8)) { p.armorTick = 0; p.armor++; }
  }

  // Movimiento libre.
  let speed = p.speed * (1 + up('veloz') * 0.15) * (p.dual > 0 ? 1.25 : 1);
  if (p.dodgeT > 0) {
    p.dodgeT -= dt;
    moveCircle(p, p.dodgeX * 330 * dt, 0); moveCircle(p, 0, p.dodgeY * 330 * dt);
    if (R() < 0.6) G.particles.push({ x: p.x, y: p.y + 6, vx: 0, vy: 0, color: 'rgba(200,240,255,.6)', t: 0, life: 0.25, size: 4 });
  } else {
    const mx = input.mx, my = input.my;
    p.moving = Math.abs(mx) + Math.abs(my) > 0.05;
    if (p.moving) { moveCircle(p, mx * speed * dt, 0); moveCircle(p, 0, my * speed * dt); p.walk += dt * 10; p.lastMx = mx; p.lastMy = my; }
  }

  // Apuntado: ratón, stick derecho o automático al enemigo más cercano.
  let aim = null;
  if (input.aimMode === 'mouse') {
    const w = screenToWorld(input.mouseX, input.mouseY); aim = angleTo(p.x, p.y, w.x, w.y);
  } else if (input.aimMode === 'stick') aim = Math.atan2(input.ay, input.ax);
  else {
    const target = nearestEnemy(p.x, p.y, 300);
    p.target = target;
    if (target) aim = angleTo(p.x, p.y, target.x, target.y);
    else if (p.moving) aim = Math.atan2(input.my, input.mx);
  }
  if (input.aimMode !== 'auto') p.target = null;
  if (aim !== null) p.aim = aim;
  p.face = Math.cos(p.aim) < 0 ? -1 : 1;

  // Interacción (objetos cercanos).
  G.hover = null; let hd = 30 * 30;
  for (const it of G.items) {
    if (it.gone || it.kind === 'merchant' || (it.kind === 'chest' && it.opened) || (it.kind === 'statue' && it.used)) continue;
    const d = dist2(p.x, p.y, it.x, it.y); if (d < hd) { hd = d; G.hover = it; }
  }
  const touchInteract = input.device === 'touch' && G.hover && consume('fireTap');
  if ((consume('interact') || touchInteract) && G.hover) { interact(G.hover); p.cd = Math.max(p.cd, 0.25); p.blockFire = input.device === 'touch'; }
  if (!input.fire) p.blockFire = false;

  if (consume('swap') && p.weapons[1]) { p.slot = 1 - p.slot; sfx('swap'); hooks.hud(true); }
  if (consume('dodge') && p.dodgeCd <= 0) {
    let dx = input.mx, dy = input.my;
    if (Math.abs(dx) + Math.abs(dy) < 0.1) { dx = Math.cos(p.aim); dy = Math.sin(p.aim); }
    const l = Math.hypot(dx, dy); p.dodgeX = dx / l; p.dodgeY = dy / l; p.dodgeT = 0.2; p.dodgeCd = up('veloz') ? 0.6 : 0.95;
    sfx('dodge');
  }
  if (consume('skill')) useSkill();

  // Disparo.
  if (input.fire && !p.blockFire && p.cd <= 0 && !(input.device === 'touch' && G.hover)) {
    const id = p.weapons[p.slot];
    if (fireWeapon(id, p.aim)) p.cd = wdef(id).rate;
    else p.cd = 0.15;
  }
  if (p.dual > 0 && input.fire && p.cd2 <= 0) {
    const other = p.weapons[1 - p.slot] || p.weapons[p.slot];
    if (fireWeapon(other, p.aim + 0.08, true)) p.cd2 = wdef(other).rate;
  }
}

function useSkill() {
  const p = G.player, hero = HEROES.find(h => h.id === p.hero);
  if (p.skillCd > 0) { sfx('deny'); return; }
  p.skillCd = hero.skill.cd * Math.pow(0.75, up('enfoque'));
  sfx('skill'); rumble(0.5, 160);
  const mul = dmgMul();
  if (hero.skill.id === 'torbellino') {
    G.fx.push({ kind: 'spin', x: p.x, y: p.y, t: 0, life: 0.45, radius: 74 });
    for (const e of G.enemies) if (!e.dead && dist(p.x, p.y, e.x, e.y) < 74 + e.r) damageEnemy(e, 12 * mul, false, angleTo(p.x, p.y, e.x, e.y), 220);
    for (const b of G.ebullets) if (dist(p.x, p.y, b.x, b.y) < 96) { b.dead = true; burst(b.x, b.y, '#fff', 2, 50, 0.2); }
    hitCratesInArc(p.x, p.y, 0, 74, TAU, 99);
    shake(6);
  } else if (hero.skill.id === 'lluvia') {
    for (let i = 0; i < 18; i++) G.bullets.push(makeBullet(p.x, p.y, p.aim + i / 18 * TAU, 420, 6 * mul, { pierce: 1, shot: 'arrow', color: '#e8f5c8' }));
  } else if (hero.skill.id === 'torreta') {
    G.allies.push({ kind: 'turret', x: p.x + Math.cos(p.aim) * 18, y: p.y + Math.sin(p.aim) * 18, t: 0, life: 9, cd: 0 });
    burst(p.x, p.y, '#b07ae4', 16, 120, 0.5);
  } else if (hero.skill.id === 'doble') {
    p.dual = 5; floater(p.x, p.y - 20, 'DOBLE FILO', '#ff8da1', 12);
  }
}

function interact(it) {
  const p = G.player;
  if (it.kind === 'weapon') {
    // Si hay hueco libre se guarda; si no, se cambia por el arma en mano.
    if (!p.weapons[1]) { p.weapons[1] = it.id; p.slot = 1; it.gone = true; }
    else { const old = p.weapons[p.slot]; p.weapons[p.slot] = it.id; it.id = old; it.x += (R() - 0.5) * 6; }
    sfx('pickup'); hooks.hud(true);
    floater(p.x, p.y - 22, wdef(p.weapons[p.slot]).name.toUpperCase(), RARITYC(wdef(p.weapons[p.slot]).r), 10);
  } else if (it.kind === 'chest') openChest(it);
  else if (it.kind === 'shop') buy(it);
  else if (it.kind === 'statue') startChallenge(it);
  else if (it.kind === 'portal') enterPortal();
}
const RARITYC = r => ['#e8eef5', '#7ee07a', '#5fb3ff', '#c084fc', '#ffb340'][r];

function openChest(it) {
  it.opened = true; sfx('open'); burst(it.x, it.y, '#ffd36b', 16, 100, 0.6);
  const n = it.loot === 'room' ? 3 + R.int(0, 3) : 6;
  for (let i = 0; i < n; i++) dropPickup(it.x, it.y, 'coin');
  for (let i = 0; i < (it.loot === 'room' ? 3 : 5); i++) dropPickup(it.x, it.y, 'energy');
  if (it.loot === 'room' && R() < 0.12) dropPickup(it.x, it.y, 'heart');
  if (it.loot === 'boss') { dropPickup(it.x, it.y, 'heart'); dropPickup(it.x, it.y, 'heart'); }
  const giveWeapon = it.loot !== 'room' || R() < 0.16;
  if (giveWeapon) {
    const id = rollWeapon(it.loot === 'boss' ? 2 : it.loot === 'challenge' ? 1 : 0);
    G.items.push({ kind: 'weapon', id, x: it.x, y: it.y + 18, room: it.room });
    floater(it.x, it.y - 20, RARITY_NAME(wdef(id).r), RARITYC(wdef(id).r), 11);
  }
}
const RARITY_NAME = r => ['COMÚN', 'POCO COMÚN', 'RARA', 'ÉPICA', '¡LEGENDARIA!'][r];

function buy(it) {
  if (it.gone) return;
  if (G.run.coins < it.price) { sfx('deny'); hooks.toast('No tienes monedas suficientes'); return; }
  const p = G.player;
  if (it.item.type === 'heal' && p.hp >= p.maxHp) { hooks.toast('Ya tienes la vida completa'); return; }
  G.run.coins -= it.price; sfx('buy');
  if (it.item.type === 'weapon') { it.kind = 'weapon'; it.id = it.item.id; interact(it); return; }
  if (it.item.type === 'heal') { p.hp = Math.min(p.maxHp, p.hp + 3); floater(p.x, p.y - 18, '+3 ♥', '#ff8da1', 12); }
  if (it.item.type === 'energy') { p.energy = p.maxEnergy; floater(p.x, p.y - 18, 'ENERGÍA LLENA', '#7ab8ff', 11); }
  it.gone = true;
}

// ---------- Salas y oleadas ----------
function updateRooms(dt) {
  const p = G.player, m = G.map;
  const inside = roomAt(m, p.x, p.y, 0);
  if (inside && !inside.visited) { inside.visited = true; hooks.minimap(); }
  const deep = roomAt(m, p.x, p.y, 1);
  if (deep && !deep.cleared && !deep.locked && (deep.kind === 'combat' || deep.kind === 'boss')) lockRoom(deep);
  G.activeRoom = m.rooms.find(rm => rm.locked) || null;

  const rm = G.activeRoom;
  if (!rm) return;
  if (rm.kind === 'challenge') return updateChallenge(rm, dt);
  if (rm.kind === 'boss') return;
  const alive = G.enemies.some(e => !e.dead) || G.spawns.length;
  if (!alive) {
    if (rm.waves > 0) { rm.waves--; spawnWave(rm); }
    else clearRoom(rm);
  }
}

function lockRoom(rm) {
  rm.locked = true; sfx('door'); shake(3);
  const f = G.run.floorIndex;
  if (rm.kind === 'boss') {
    setMusic('jefe'); sfx('boss');
    const type = BIOMES[G.map.world % BIOMES.length].boss;
    hooks.banner('⚔', BOSSES[type].name);
    setTimeout(() => { if (G.activeRoom === rm && !G.boss) spawnBoss(rm, type); }, 1200);
    return;
  }
  rm.waves = 1 + (f >= 5 ? 1 : 0); // 2 oleadas, 3 desde el mundo 2
  spawnWave(rm);
}

function freeSpotsIn(rm, minDist) {
  const spots = [], p = G.player, m = G.map;
  for (let y = rm.y0 + 1; y <= rm.y1 - 1; y++) for (let x = rm.x0 + 1; x <= rm.x1 - 1; x++) {
    if (m.tiles[y * m.w + x] !== T.FLOOR) continue;
    const px = (x + 0.5) * TILE, py = (y + 0.5) * TILE;
    if (dist(px, py, p.x, p.y) >= minDist) spots.push([px, py]);
  }
  return shuffle(spots);
}

function spawnWave(rm, sizeOverride) {
  const f = G.run.floorIndex, w = G.map.world;
  const size = sizeOverride ?? Math.min(8, 3 + Math.floor(f / 3) + R.int(0, 1));
  const pool = [['slime', 4], ['arquero', 3], ['brujo', f >= 1 ? 2 : 0], ['bestia', f >= 2 ? 2 : 0], ['totem', w >= 1 ? 1.2 : f >= 3 ? 0.6 : 0]];
  const spots = freeSpotsIn(rm, 90);
  for (let i = 0; i < size && i < spots.length; i++) {
    const type = weighted(pool);
    G.spawns.push({ x: spots[i][0], y: spots[i][1], type, t: 0, delay: 0.8 + i * 0.08, room: rm.id });
  }
  sfx('spawn');
}

function makeEnemy(type, x, y, room) {
  const d = ENEMIES[type], f = G.run.floorIndex;
  const hpScale = 1 + f * 0.22;
  const e = { type, sprite: d.sprite, ai: d.ai, x, y, r: d.r, hp: Math.round(d.hp * hpScale), speed: d.speed, coins: d.coins,
    fireRate: d.fire || 2, t: 0.6 + R() * 1.2, state: 'move', st: 0, room, flash: 0, walk: R() * 10, kx: 0, ky: 0, slowT: 0, face: 1 };
  if (f >= 2 && R() < 0.12 + f * 0.01) {
    e.elite = R.pick(['veloz', 'blindado', 'volatil']);
    e.r += 2; e.hp = Math.round(e.hp * 1.8);
    if (e.elite === 'veloz') e.speed *= 1.5, e.fireRate *= 0.7;
    if (e.elite === 'blindado') e.hp = Math.round(e.hp * 1.4);
    if (e.elite === 'volatil') e.volatile = true;
  }
  e.maxHp = e.hp;
  return e;
}

function clearRoom(rm) {
  rm.locked = false; rm.cleared = true; sfx('open');
  G.items.push({ kind: 'chest', loot: 'room', x: (rm.cx + 0.5) * TILE, y: (rm.cy + 0.5) * TILE, room: rm.id });
  hooks.toast('¡Sala despejada!'); hooks.minimap();
  setMusic(G.biome.id);
}

function startChallenge(it) {
  const rm = G.map.rooms[it.room];
  it.used = true; rm.locked = true; rm.challengeT = 20; rm.volley = 0; rm.waveT = 0;
  sfx('door'); hooks.banner('⚡ Reto', 'Sobrevive 20 segundos');
}

function updateChallenge(rm, dt) {
  rm.challengeT -= dt; rm.volley -= dt; rm.waveT -= dt;
  if (rm.volley <= 0) {
    rm.volley = Math.max(0.5, 1.1 - G.run.floorIndex * 0.04);
    // Una fila de flechas desde una pared con un hueco seguro.
    const side = R.int(0, 3), gap = R.int(2, 6);
    const horiz = side < 2, len = horiz ? rm.y1 - rm.y0 + 1 : rm.x1 - rm.x0 + 1, start = R.int(0, len - gap);
    for (let i = 0; i < len; i += 2) {
      if (i >= start && i < start + gap) continue;
      const x = horiz ? (side === 0 ? rm.x0 : rm.x1 + 1) * TILE : (rm.x0 + i + 0.5) * TILE;
      const y = horiz ? (rm.y0 + i + 0.5) * TILE : (side === 2 ? rm.y0 : rm.y1 + 1) * TILE;
      const a = horiz ? (side === 0 ? 0 : Math.PI) : (side === 2 ? Math.PI / 2 : -Math.PI / 2);
      enemyBullet(x, y, a, 120, { color: '#ffcf5a', kind: 'arrow' });
    }
  }
  if (rm.waveT <= 0) { rm.waveT = 7; spawnWave(rm, 3); }
  if (rm.challengeT <= 0) {
    for (const e of G.enemies) if (!e.dead) killEnemy(e);
    G.spawns = []; G.ebullets.length = 0;
    rm.locked = false; rm.cleared = true; G.run.challengeGems = (G.run.challengeGems || 0) + 10;
    G.items.push({ kind: 'chest', loot: 'challenge', x: (rm.cx + 0.5) * TILE, y: (rm.cy + 1.5) * TILE, room: rm.id });
    sfx('win'); hooks.toast('¡Reto superado! +10 gemas');
  }
}

// ---------- Enemigos ----------
function enemyBullet(x, y, a, speed, o = {}) {
  G.ebullets.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: o.r || 4, dmg: o.dmg || 1, color: o.color || '#ff5a7a', kind: o.kind || 'orb', life: o.life || 6, t: 0, homing: o.homing || 0 });
}

function computeFlow() {
  const p = G.player, m = G.map, rm = G.activeRoom;
  const ptx = Math.floor(p.x / TILE), pty = Math.floor(p.y / TILE), key = pty * m.w + ptx;
  if (key === G.flowKey && G.flow) return;
  G.flowKey = key;
  const flow = G.flow && G.flow.length === m.w * m.h ? G.flow.fill(-1) : new Int16Array(m.w * m.h).fill(-1);
  G.flow = flow;
  if (!rm) return;
  const q = [key]; flow[key] = 0; let head = 0;
  while (head < q.length) {
    const c = q[head++], cx = c % m.w, cy = (c / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < rm.x0 || nx > rm.x1 || ny < rm.y0 || ny > rm.y1) continue;
      const n = ny * m.w + nx;
      if (flow[n] >= 0 || isSolidTile(m, nx, ny)) continue;
      flow[n] = flow[c] + 1; q.push(n);
    }
  }
}

function steer(e, tx, ty) {
  // Directo si hay visión; si no, sigue el campo de distancias hacia el jugador.
  if (lineOfSight(e.x, e.y, tx, ty)) return angleTo(e.x, e.y, tx, ty);
  const m = G.map, ex = Math.floor(e.x / TILE), ey = Math.floor(e.y / TILE);
  let best = null, bv = G.flow?.[ey * m.w + ex] ?? -1;
  if (bv < 0) bv = 9999;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const v = G.flow?.[(ey + dy) * m.w + ex + dx] ?? -1;
    if (v >= 0 && v < bv && (!dx || !dy || (!isSolidTile(m, ex + dx, ey) && !isSolidTile(m, ex, ey + dy)))) { bv = v; best = [dx, dy]; }
  }
  if (!best) return angleTo(e.x, e.y, tx, ty);
  return angleTo(e.x, e.y, (ex + best[0] + 0.5) * TILE, (ey + best[1] + 0.5) * TILE);
}

function updateEnemies(dt) {
  const p = G.player;
  computeFlow();
  for (const s of G.spawns) s.t += dt;
  for (const s of G.spawns.filter(s => s.t >= s.delay)) G.enemies.push(makeEnemy(s.type, s.x, s.y, s.room));
  G.spawns = G.spawns.filter(s => s.t < s.delay);

  const w = G.map.world, f = G.run.floorIndex;
  for (const e of G.enemies) {
    if (e.dead) continue;
    if (e.boss) { updateBoss(e, dt); continue; }
    e.flash = Math.max(0, e.flash - dt); e.slowT = Math.max(0, e.slowT - dt);
    const slow = e.slowT > 0 ? 0.5 : 1;
    e.t -= dt * slow; e.st -= dt;
    const d = dist(e.x, e.y, p.x, p.y), a = angleTo(e.x, e.y, p.x, p.y);
    e.face = p.x < e.x ? -1 : 1;
    let mvx = 0, mvy = 0;
    if (e.ai === 'chase') {
      const sa = steer(e, p.x, p.y); mvx = Math.cos(sa); mvy = Math.sin(sa);
    } else if (e.ai === 'ranged') {
      if (d < 110) { mvx = -Math.cos(a); mvy = -Math.sin(a); }
      else if (d > 210 || !lineOfSight(e.x, e.y, p.x, p.y)) { const sa = steer(e, p.x, p.y); mvx = Math.cos(sa); mvy = Math.sin(sa); }
      else { const s = (e.strafe ??= R() < 0.5 ? 1 : -1); mvx = Math.cos(a + s * Math.PI / 2) * 0.6; mvy = Math.sin(a + s * Math.PI / 2) * 0.6; if (R() < dt * 0.5) e.strafe = -s; }
      if (e.t <= 0 && d < 340 && lineOfSight(e.x, e.y, p.x, p.y)) {
        e.t = e.fireRate; const n = w >= 1 ? 3 : 1;
        for (let i = 0; i < n; i++) enemyBullet(e.x, e.y, a + (i - (n - 1) / 2) * 0.18, 125 + f * 3);
      }
    } else if (e.ai === 'caster') {
      if (d > 140) { const sa = steer(e, p.x, p.y); mvx = Math.cos(sa) * 0.7; mvy = Math.sin(sa) * 0.7; }
      if (e.t <= 0 && d < 360) {
        e.t = e.fireRate; e.cast = (e.cast || 0) + 1;
        if (w >= 1 && e.cast % 2 === 0) for (let i = 0; i < 10; i++) enemyBullet(e.x, e.y, i / 10 * TAU + e.cast, 90, { color: '#c084fc' });
        else for (let i = 0; i < 5; i++) enemyBullet(e.x, e.y, a - 0.6 + i * 0.3, 105 + f * 2, { color: '#c084fc' });
      }
    } else if (e.ai === 'charger') {
      if (e.state === 'move') {
        const sa = steer(e, p.x, p.y); mvx = Math.cos(sa); mvy = Math.sin(sa);
        if (e.t <= 0 && d < 220 && lineOfSight(e.x, e.y, p.x, p.y)) { e.state = 'windup'; e.st = 0.65; e.dashA = a; sfx('warn'); }
      } else if (e.state === 'windup') {
        if (e.st <= 0) { e.state = 'dash'; e.st = 0.45; }
      } else if (e.state === 'dash') {
        const hit = moveCircle(e, Math.cos(e.dashA) * 320 * dt, Math.sin(e.dashA) * 320 * dt);
        if (hit || e.st <= 0) { e.state = 'rest'; e.st = 0.7; if (hit) { shake(3); burst(e.x, e.y, '#ccc', 6, 60); } }
      } else if (e.state === 'rest' && e.st <= 0) { e.state = 'move'; e.t = e.fireRate; }
    } else if (e.ai === 'turret') {
      if (e.t <= 0 && d < 380) { e.t = e.fireRate; e.volleys = 4; e.spin = R() * TAU; }
      if (e.volleys > 0 && e.st <= 0) {
        e.st = 0.22; e.volleys--; e.spin += 0.35;
        for (let i = 0; i < 4; i++) enemyBullet(e.x, e.y, e.spin + i * TAU / 4, 95, { color: '#ffb347' });
      }
    }
    // Movimiento + empuje del golpe
    if (e.ai !== 'turret' && e.state !== 'dash' && e.state !== 'windup') {
      const sp = e.speed * slow * (e.state === 'rest' ? 0.2 : 1);
      moveCircle(e, mvx * sp * dt, 0); moveCircle(e, 0, mvy * sp * dt);
      if (mvx || mvy) e.walk += dt * 8;
    }
    if (e.kx || e.ky) { moveCircle(e, e.kx * dt, 0); moveCircle(e, 0, e.ky * dt); e.kx *= Math.pow(0.002, dt); e.ky *= Math.pow(0.002, dt); if (Math.abs(e.kx) + Math.abs(e.ky) < 4) e.kx = e.ky = 0; }
    // Separación entre enemigos
    for (const o of G.enemies) {
      if (o === e || o.dead || o.boss) continue;
      const dd = dist(e.x, e.y, o.x, o.y), min = e.r + o.r;
      if (dd > 0 && dd < min) { const push = (min - dd) / 2; moveCircle(e, (e.x - o.x) / dd * push, (e.y - o.y) / dd * push); }
    }
    // Contacto
    if (d < e.r + p.r - 1) hurtPlayer(e.state === 'dash' ? 2 : 1);
  }
  G.enemies = G.enemies.filter(e => !e.dead);
}

// ---------- Jefes ----------
function spawnBoss(rm, type) {
  const d = BOSSES[type], f = G.run.floorIndex;
  const b = { boss: true, type, name: d.name, sprite: d.sprite, color: d.color, x: (rm.cx + 0.5) * TILE, y: (rm.cy - 3) * TILE, r: d.r,
    hp: Math.round(d.hp * (1 + G.map.world * 0.5 + f * 0.02)), speed: d.speed, t: 2, st: 0, pattern: -1, flash: 0, walk: 0, face: 1, room: rm.id, phase: 1, slowT: 0 };
  b.maxHp = b.hp;
  G.enemies.push(b); G.boss = b;
  burst(b.x, b.y, d.color, 40, 160, 0.8); shake(10);
}

function bossDefeated(b) {
  const rm = G.map.rooms[b.room];
  G.boss = null; G.run.bosses++;
  for (const e of G.enemies) if (!e.dead && !e.boss) { e.dead = true; burst(e.x, e.y, '#fff', 8); }
  G.ebullets.length = 0; G.spawns = [];
  rm.locked = false; rm.cleared = true;
  G.slowmo = 1.2;
  const cx = (rm.cx + 0.5) * TILE, cy = (rm.cy + 0.5) * TILE;
  G.items.push({ kind: 'chest', loot: 'boss', x: cx - 30, y: cy + 20, room: rm.id });
  G.items.push({ kind: 'portal', x: cx + 30, y: cy, room: rm.id });
  for (let i = 0; i < 12; i++) dropPickup(b.x, b.y, 'coin');
  sfx('win'); hooks.banner('¡Victoria!', b.name + ' derrotado');
  setMusic(G.biome.id);
}

function updateBoss(b, dt) {
  const p = G.player, rm = G.map.rooms[b.room];
  b.flash = Math.max(0, b.flash - dt); b.t -= dt; b.st -= dt;
  b.face = p.x < b.x ? -1 : 1;
  if (b.phase === 1 && b.hp < b.maxHp / 2) { b.phase = 2; hooks.toast('¡' + b.name + ' se enfurece!'); sfx('boss'); shake(8); b.t = 1; }
  const enraged = b.phase === 2, a = angleTo(b.x, b.y, p.x, p.y);
  const cx = (rm.cx + 0.5) * TILE, cy = (rm.cy + 0.5) * TILE;

  // Movimiento lento hacia el jugador salvo cuando está ocupado.
  if (!b.busy && !b.phaseOut) {
    const sa = steer(b, p.x, p.y), d = dist(b.x, b.y, p.x, p.y);
    if (d > 70) { moveCircle(b, Math.cos(sa) * b.speed * dt, 0); moveCircle(b, 0, Math.sin(sa) * b.speed * dt); b.walk += dt * 5; }
  }
  if (dist(b.x, b.y, p.x, p.y) < b.r + p.r && !b.phaseOut) hurtPlayer(1);
  if (b.t > 0 && !b.busy) return;

  if (b.type === 'golem') {
    if (!b.busy) { b.pattern = (b.pattern + 1) % 3; b.busy = true; b.step = 0; b.st = 0; }
    if (b.pattern === 0) { // anillos
      if (b.st <= 0) { b.st = 0.5; const n = enraged ? 24 : 16; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, i / n * TAU + b.step * 0.2, 95, { r: 5, color: '#e0a060' }); b.step++; sfx('heavy'); shake(3); }
      if (b.step >= 3) endPattern(b, 1.4);
    } else if (b.pattern === 1) { // golpes marcados en el suelo
      if (b.step === 0) {
        const n = enraged ? 5 : 3;
        for (let i = 0; i < n; i++) { const ox = i === 0 ? 0 : (R() - 0.5) * 140, oy = i === 0 ? 0 : (R() - 0.5) * 140; G.telegraphs.push({ x: p.x + ox, y: p.y + oy, r: 34, t: 0, life: 0.9, kind: 'slam' }); }
        b.step = 1; b.st = 1.0; sfx('warn');
      } else if (b.st <= 0) endPattern(b, 1.2);
    } else { // embestida
      if (b.step === 0) { b.dashA = a; b.step = 1; b.st = 0.6; G.telegraphs.push({ x: b.x, y: b.y, a, len: 260, t: 0, life: 0.6, kind: 'line', w: b.r * 2 }); sfx('warn'); }
      else if (b.step === 1 && b.st <= 0) { b.step = 2; b.st = 0.6; }
      else if (b.step === 2) {
        const hit = moveCircle(b, Math.cos(b.dashA) * 360 * dt, Math.sin(b.dashA) * 360 * dt);
        if (hit || b.st <= 0) { shake(8); sfx('explode'); for (let i = 0; i < 12; i++) enemyBullet(b.x, b.y, i / 12 * TAU, 110, { r: 5, color: '#e0a060' }); endPattern(b, 1.3); }
      }
    }
  } else if (b.type === 'espectro') {
    if (!b.busy) { b.pattern = (b.pattern + 1) % 3; b.busy = true; b.step = 0; b.st = 0; }
    if (b.pattern === 0) { // teletransporte
      if (b.step === 0) {
        const spots = freeSpotsIn(rm, 110); const s = spots[0] || [cx, cy];
        b.tx = s[0]; b.ty = s[1]; b.phaseOut = true; b.step = 1; b.st = 0.7;
        G.telegraphs.push({ x: b.tx, y: b.ty, r: b.r + 6, t: 0, life: 0.7, kind: 'ghost' });
      } else if (b.st <= 0) {
        b.x = b.tx; b.y = b.ty; b.phaseOut = false; burst(b.x, b.y, '#b9d8ff', 20, 120);
        const n = enraged ? 16 : 10; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, i / n * TAU, 100, { color: '#b9d8ff' });
        endPattern(b, 0.8);
      }
    } else if (b.pattern === 1) { // espiral
      if (b.st <= 0) { b.st = 0.09; b.step++; const arms = enraged ? 3 : 2; for (let k = 0; k < arms; k++) enemyBullet(b.x, b.y, b.step * 0.32 + k * TAU / arms, 105, { color: '#d8e8ff' }); }
      if (b.step >= 34) endPattern(b, 1.2);
    } else { // ráfaga dirigida + invocación
      if (b.st <= 0) { b.st = 0.35; b.step++; for (let i = -2; i <= 2; i++) enemyBullet(b.x, b.y, a + i * 0.16, 150, { color: '#b9d8ff' }); }
      if (b.step >= 4) {
        if (enraged && G.enemies.length < 6) for (const s of freeSpotsIn(rm, 100).slice(0, 2)) G.spawns.push({ x: s[0], y: s[1], type: 'slime', t: 0, delay: 0.8, room: rm.id });
        endPattern(b, 1.2);
      }
    }
  } else { // hechicero
    if (!b.busy) { b.pattern = (b.pattern + 1) % 3; b.busy = true; b.step = 0; b.st = 0; }
    if (b.pattern === 0) { // abanicos
      if (b.st <= 0) { b.st = 0.45; b.step++; const n = enraged ? 9 : 7; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, a - 0.8 + i * 1.6 / (n - 1), 130, { color: '#d08cff' }); sfx('magic'); }
      if (b.step >= 3) endPattern(b, 1);
    } else if (b.pattern === 1) { // orbes que persiguen
      if (b.step === 0) { b.step = 1; const n = enraged ? 5 : 3; for (let i = 0; i < n; i++) enemyBullet(b.x, b.y, a + (i - (n - 1) / 2) * 0.7, 80, { r: 7, color: '#ff6ad5', homing: 1.6, life: 5 }); sfx('skill'); b.st = 1.6; }
      else if (b.st <= 0) endPattern(b, 0.6);
    } else { // cruz giratoria + invocación
      if (b.st <= 0) { b.st = 0.12; b.step++; for (let k = 0; k < 4; k++) enemyBullet(b.x, b.y, b.step * 0.14 + k * TAU / 4, 115, { color: '#c084fc' }); if (enraged) for (let k = 0; k < 4; k++) enemyBullet(b.x, b.y, -b.step * 0.14 + k * TAU / 4 + 0.4, 100, { color: '#ff8ad8' }); }
      if (b.step >= 28) {
        if (G.enemies.length < 5) for (const s of freeSpotsIn(rm, 100).slice(0, enraged ? 3 : 2)) G.spawns.push({ x: s[0], y: s[1], type: 'brujo', t: 0, delay: 0.8, room: rm.id });
        endPattern(b, 1.3);
      }
    }
  }
}
function endPattern(b, rest) { b.busy = false; b.t = rest * (b.phase === 2 ? 0.7 : 1); }

// ---------- Proyectiles, recogidas, aliados ----------
function updateBullets(dt) {
  const m = G.map;
  for (const b of G.bullets) {
    b.t += dt; if (b.t > b.life) { b.dead = true; continue; }
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    const tx = Math.floor(nx / TILE), ty = Math.floor(ny / TILE);
    if (isSolidTile(m, tx, ty)) {
      if (m.tiles[ty * m.w + tx] === T.CRATE) damageCrate(tx, ty, b.dmg);
      if (b.bounce > 0 && b.shot !== 'wave') {
        b.bounce--;
        if (isSolidTile(m, Math.floor(nx / TILE), Math.floor(b.y / TILE))) b.vx = -b.vx; else b.vy = -b.vy;
        continue;
      }
      b.dead = true; if (b.explode) explode(b.x, b.y, b.explode, b.dmg * 0.7, 'player'); else burst(b.x, b.y, b.color === 'chaos' ? '#fff' : b.color, 4, 60, 0.25);
      continue;
    }
    b.x = nx; b.y = ny;
    for (const e of G.enemies) {
      if (e.dead || e.spawning || b.hits.has(e) || e.phaseOut) continue;
      if (dist2(b.x, b.y, e.x, e.y) < (e.r + b.r) ** 2) {
        b.hits.add(e);
        if (b.slow) e.slowT = b.slow;
        damageEnemy(e, b.dmg, b.crit, Math.atan2(b.vy, b.vx), b.shot === 'big' ? 160 : 50);
        if (b.explode) explode(b.x, b.y, b.explode, b.dmg * 0.6, 'player');
        if (b.pierce-- <= 0) { b.dead = true; break; }
      }
    }
  }
  G.bullets = G.bullets.filter(b => !b.dead);

  const p = G.player;
  for (const b of G.ebullets) {
    b.t += dt; if (b.t > b.life || b.dead) { b.dead = true; continue; }
    if (b.homing && b.t < b.homing) {
      const want = angleTo(b.x, b.y, p.x, p.y), cur = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy);
      let diff = ((want - cur + Math.PI * 3) % TAU) - Math.PI; const na = cur + clamp(diff, -2 * dt, 2 * dt);
      b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.t > 0.05 && solidAt(m, b.x, b.y)) { b.dead = true; burst(b.x, b.y, b.color, 3, 40, 0.2); continue; }
    if (dist2(b.x, b.y, p.x, p.y) < (b.r + p.r - 2) ** 2 && p.dodgeT <= 0 && p.invul <= 0) { b.dead = true; hurtPlayer(b.dmg); }
  }
  G.ebullets = G.ebullets.filter(b => !b.dead);

  for (const t of G.telegraphs) {
    t.t += dt;
    if (t.t >= t.life && !t.done) {
      t.done = true;
      if (t.kind === 'slam') {
        G.fx.push({ kind: 'boom', x: t.x, y: t.y, radius: t.r, t: 0, life: 0.3 }); shake(5); sfx('explode');
        if (dist(t.x, t.y, p.x, p.y) < t.r + p.r) hurtPlayer(1);
        for (let i = 0; i < 6; i++) enemyBullet(t.x, t.y, i / 6 * TAU, 90, { color: '#e0a060' });
      }
    }
  }
  G.telegraphs = G.telegraphs.filter(t => t.t < t.life + 0.05);
}

function updatePickups(dt) {
  const p = G.player, magnet = 44 + up('iman') * 90;
  const fox = G.allies.some(a => a.pet === 'zorro');
  for (const k of G.pickups) {
    k.t += dt;
    k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= Math.pow(0.02, dt); k.vy *= Math.pow(0.02, dt);
    if (solidAt(G.map, k.x, k.y)) { k.x -= k.vx * dt * 2; k.y -= k.vy * dt * 2; k.vx = k.vy = 0; }
    if (k.t < 0.35 || k.kind === 'heart' && k.t < 0.6) continue;
    const d = dist(k.x, k.y, p.x, p.y);
    const pull = d < magnet || (fox && !G.activeRoom && roomAt(G.map, k.x, k.y) === roomAt(G.map, p.x, p.y)) || (!G.activeRoom && k.kind !== 'heart' && d < 400 && k.t > 1.2);
    if (pull) { const a = angleTo(k.x, k.y, p.x, p.y), s = 280 + (400 - Math.min(400, d)); k.x += Math.cos(a) * s * dt; k.y += Math.sin(a) * s * dt; }
    if (d < 12) {
      k.dead = true;
      if (k.kind === 'coin') { G.run.coins++; sfx('coin'); }
      if (k.kind === 'energy') { p.energy = Math.min(p.maxEnergy, p.energy + 8 * (1 + up('iman') * 0.5)); sfx('energy'); }
      if (k.kind === 'heart') { if (p.hp < p.maxHp) { p.hp++; floater(p.x, p.y - 16, '+1 ♥', '#ff8da1', 11); } else { p.armor = p.maxArmor; } sfx('pickup'); }
    }
  }
  G.pickups = G.pickups.filter(k => !k.dead);
}

function updateAllies(dt) {
  const p = G.player;
  for (const a of G.allies) {
    a.t += dt; a.cd = (a.cd || 0) - dt; a.bob += dt;
    if (a.kind === 'pet') {
      const tx = p.x - p.face * 18, ty = p.y + 4;
      const d = dist(a.x, a.y, tx, ty);
      if (d > 300) { a.x = tx; a.y = ty; }
      else if (d > 6) { const k = Math.min(1, dt * (d > 60 ? 6 : 3)); a.x += (tx - a.x) * k; a.y += (ty - a.y) * k; }
      a.face = tx > a.x ? 1 : p.face;
      if (a.pet === 'buho' && a.cd <= 0) {
        const e = nearestEnemy(a.x, a.y, 240);
        if (e) { a.cd = 1.0; G.bullets.push(makeBullet(a.x, a.y - 6, angleTo(a.x, a.y, e.x, e.y), 320, 2 + G.run.floorIndex * 0.4, { shot: 'spark', color: '#ffe066', r: 3 })); }
      }
      if (a.pet === 'zorro' && a.cd <= 0) {
        const e = nearestEnemy(a.x, a.y, 70, false);
        if (e) { a.cd = 0.9; a.x += (e.x - a.x) * 0.5; a.y += (e.y - a.y) * 0.5; damageEnemy(e, 3 + G.run.floorIndex * 0.5, false, angleTo(a.x, a.y, e.x, e.y), 60); }
      }
    } else if (a.kind === 'turret') {
      a.life -= dt;
      if (a.cd <= 0) {
        const e = nearestEnemy(a.x, a.y, 300);
        if (e) { a.cd = 0.28; a.aim = angleTo(a.x, a.y, e.x, e.y); G.bullets.push(makeBullet(a.x, a.y - 8, a.aim, 380, 3 * dmgMul(), { shot: 'orb', color: '#b07ae4' })); sfx('magic'); }
      }
      if (a.life <= 0) { a.dead = true; burst(a.x, a.y, '#b07ae4', 14, 100); }
    }
  }
  G.allies = G.allies.filter(a => !a.dead);
}

function updateFx(dt) {
  for (const f of G.fx) f.t += dt;
  G.fx = G.fx.filter(f => f.t < f.life);
  for (const q of G.particles) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(0.05, dt); q.vy *= Math.pow(0.05, dt); }
  G.particles = G.particles.filter(q => q.t < q.life);
  if (G.particles.length > 600) G.particles.splice(0, G.particles.length - 600);
  for (const f of G.floaters) { f.t += dt; f.y -= 26 * dt; }
  G.floaters = G.floaters.filter(f => f.t < f.life);
  G.cam.shake = Math.max(0, G.cam.shake - dt * 30);
  G.hurtFlash = Math.max(0, G.hurtFlash - dt);
}

// ---------- Cámara ----------
export const view = { w: 0, h: 0, scale: 2 };
export function screenToWorld(sx, sy) {
  return { x: G.cam.x + (sx - view.w / 2) / view.scale, y: G.cam.y + (sy - view.h / 2) / view.scale };
}
function updateCamera(dt) {
  const p = G.player;
  const lookX = Math.cos(p.aim) * 28, lookY = Math.sin(p.aim) * 20;
  const k = 1 - Math.pow(0.0005, dt);
  G.cam.x += (p.x + lookX - G.cam.x) * k; G.cam.y += (p.y + lookY - G.cam.y) * k;
}

// ---------- Fin de piso / partida ----------
function enterPortal() {
  sfx('portal');
  const next = G.run.floorIndex + 1;
  if (next >= FLOORS_PER_WORLD * WORLDS) { gameOver(true); return; }
  G.mode = 'upgrade';
  const choices = shuffle(UPGRADES.filter(u => up(u.id) < u.max).slice()).slice(0, 3);
  hooks.upgrade(choices, id => {
    G.run.upgrades[id] = up(id) + 1;
    const p = G.player;
    if (id === 'corazon') { p.maxHp += 2; p.hp = p.maxHp; }
    if (id === 'coraza') { p.maxArmor += 2; p.armor = p.maxArmor; }
    if (id === 'reserva') { p.maxEnergy += 80; p.energy = p.maxEnergy; }
    startFloor(next);
  });
}

export function gemsForRun() {
  const r = G.run;
  return Math.round(r.kills * 1 + r.floorIndex * 6 + r.bosses * 40 + (r.challengeGems || 0) + (r.won ? 150 : 0));
}

function gameOver(won) {
  const r = G.run;
  r.won = won;
  G.mode = 'over';
  const gems = gemsForRun();
  meta.gems += gems; meta.bestFloor = Math.max(meta.bestFloor, r.floorIndex + (won ? 1 : 0));
  if (won) meta.wins++;
  saveMeta(); clearSavedRun();
  sfx(won ? 'win' : 'lose'); setMusic('menu');
  hooks.over(won, gems);
}

export function abandonRun() { if (G.run) { G.player.hp = 0; gameOver(false); } }

// ---------- Bucle de actualización ----------
export function update(dt) {
  if (G.mode !== 'play') return;
  if (G.slowmo > 0) { G.slowmo -= dt; dt *= 0.35; }
  G.time += dt; G.run.time += dt;
  updatePlayer(dt);
  if (G.mode !== 'play') return;
  updateRooms(dt);
  updateEnemies(dt);
  updateBullets(dt);
  updatePickups(dt);
  updateAllies(dt);
  updateFx(dt);
  updateCamera(dt);
}
