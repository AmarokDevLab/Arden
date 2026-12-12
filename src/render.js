// Dibujado: laberinto pre-renderizado (con repintado de muros que se mueven), niebla de guerra,
// oscuridad con la luz del farol, héroes animados, armas con runas, monstruos y efectos.
import { TILE, TAU, R } from './util.js';
import { CHARACTERS, SPRITE_COLORS } from './sprites.js';
import { WEAPONS, RUNES } from './data.js';
import { T } from './dungeon.js';
import { G, view, lightRadius, trapState, weaponStats } from './game.js';
import { drawHero, drawWeaponArt } from './art.js';

let canvas, ctx, mapCanvas = null, mapFor = null, darkCanvas, dctx;
const spriteCache = new Map();

export function initRender(c) {
  canvas = c; ctx = c.getContext('2d', { alpha: false });
  darkCanvas = document.createElement('canvas'); dctx = darkCanvas.getContext('2d');
  resize(); addEventListener('resize', resize);
}
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  view.w = innerWidth; view.h = innerHeight; view.dpr = dpr;
  canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
  canvas.style.width = view.w + 'px'; canvas.style.height = view.h + 'px';
  darkCanvas.width = Math.ceil(view.w / 2); darkCanvas.height = Math.ceil(view.h / 2);
  view.scale = Math.max(1.6, Math.min(4, view.h / (TILE * 13)));
}

// ---------- Sprites de monstruos (modo clásico) ----------
function sprite(type, tint = null, flash = false) {
  const key = type + '|' + (tint || '') + '|' + flash;
  let c = spriteCache.get(key); if (c) return c;
  const rows = CHARACTERS[type]; if (!rows) return null;
  c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const s = c.getContext('2d');
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
    const ch = rows[j][i]; if (ch === '.') continue;
    s.fillStyle = flash ? '#ffffff' : SPRITE_COLORS[ch]; s.fillRect(i, j, 1, 1);
  }
  if (tint && !flash) { s.globalCompositeOperation = 'source-atop'; s.globalAlpha = 0.38; s.fillStyle = tint; s.fillRect(0, 0, 32, 32); }
  spriteCache.set(key, c); return c;
}
function drawSprite(img, x, y, size, flip = false, alpha = 1) {
  if (!img) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(Math.round(x), Math.round(y)); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.restore();
}
const shadow = (x, y, w) => { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.4, 0, 0, TAU); ctx.fill(); };

// ---------- Laberinto ----------
const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
function drawTile(c, m, x, y) {
  const b = G.biome, px = x * TILE, py = y * TILE, h = hash(x, y);
  const at = (a, bb) => (a < 0 || bb < 0 || a >= m.w || bb >= m.h) ? T.WALL : m.tiles[bb * m.w + a];
  const open = t => t === T.FLOOR || t === T.DOOR;
  const t = at(x, y);
  c.clearRect(px, py, TILE, TILE);
  if (t === T.WALL) {
    const front = open(at(x, y + 1)) || at(x, y + 1) === T.PILLAR;
    c.fillStyle = b.wallTop; c.fillRect(px, py, TILE, TILE);
    c.fillStyle = 'rgba(255,255,255,.07)'; if (h % 3 === 0) c.fillRect(px + 3 + h % 9, py + 3 + h % 7, 6, 3);
    c.fillStyle = 'rgba(0,0,0,.12)'; if (h % 4 === 1) c.fillRect(px + 2 + h % 11, py + 6 + h % 9, 4, 2);
    // bordes oscuros hacia otros bloques de muro para que el laberinto se lea bien
    c.fillStyle = b.wallDark;
    if (open(at(x, y - 1))) c.fillRect(px, py, TILE, 2);
    if (open(at(x - 1, y))) c.fillRect(px, py, 2, TILE);
    if (open(at(x + 1, y))) c.fillRect(px + TILE - 2, py, 2, TILE);
    if (front) {
      c.fillStyle = b.wall; c.fillRect(px, py + 11, TILE, TILE - 11);
      c.fillStyle = b.wallDark; c.fillRect(px, py + 11, TILE, 2);
      c.fillRect(px + (y % 2 ? 5 : 15), py + 13, 2, 5); c.fillRect(px, py + 18, TILE, 1); c.fillRect(px + (y % 2 ? 13 : 3), py + 19, 2, 5);
      if (h % 9 === 0) { c.fillStyle = b.accent + '55'; c.fillRect(px + 4, py + 20, 3, 3); c.fillRect(px + 7, py + 21, 2, 2); } // musgo
    }
    return;
  }
  c.fillStyle = (x + y) % 2 ? b.floorA : b.floorB; c.fillRect(px, py, TILE, TILE);
  c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(px, py, TILE, 1); c.fillRect(px, py, 1, TILE);
  if (h % 7 === 0) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(px + h % 17, py + (h % 13) + 4, 3, 2); }
  if (h % 11 === 0) { c.fillStyle = b.accent + '30'; c.fillRect(px + (h % 15) + 3, py + (h % 9) + 6, 2, 2); }
  if (at(x, y - 1) === T.WALL) { c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(px, py, TILE, 7); }
  if (at(x - 1, y) === T.WALL) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(px, py, 4, TILE); }
  if (t === T.PILLAR) {
    c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(px + 2, py + 14, TILE - 2, 10);
    c.fillStyle = b.wall; c.fillRect(px + 3, py + 2, TILE - 6, TILE - 5);
    c.fillStyle = b.wallTop; c.fillRect(px + 3, py + 2, TILE - 6, 7);
    c.fillStyle = b.wallDark; c.fillRect(px + 3, py + TILE - 5, TILE - 6, 2);
  }
}
function buildMap() {
  const m = G.map;
  mapCanvas = document.createElement('canvas'); mapCanvas.width = m.w * TILE; mapCanvas.height = m.h * TILE;
  const c = mapCanvas.getContext('2d');
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) drawTile(c, m, x, y);
  mapFor = m;
}
function repaintTiles(list) {
  const m = G.map, c = mapCanvas.getContext('2d'), done = new Set();
  for (const t of list) {
    const tx = t % m.w, ty = (t / m.w) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx, y = ty + dy, k = y * m.w + x;
      if (x < 0 || y < 0 || x >= m.w || y >= m.h || done.has(k)) continue;
      done.add(k); drawTile(c, m, x, y);
    }
  }
}

// ---------- Dibujado principal ----------
export function render(time) {
  const b = G.biome;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = b.void; ctx.fillRect(0, 0, view.w, view.h);
  if (!G.map || !G.player) return;
  if (mapFor !== G.map) buildMap();
  if (G.dirtyTiles) { repaintTiles(G.dirtyTiles); G.dirtyTiles = null; }

  const s = view.scale, m = G.map, p = G.player, sh = G.cam.shake;
  const camX = G.cam.x + (sh ? (R() - 0.5) * sh : 0), camY = G.cam.y + (sh ? (R() - 0.5) * sh : 0);
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2); ctx.scale(s, s); ctx.translate(-Math.round(camX * s) / s, -Math.round(camY * s) / s);
  const vx0 = camX - view.w / 2 / s - TILE, vy0 = camY - view.h / 2 / s - TILE, vx1 = camX + view.w / 2 / s + TILE, vy1 = camY + view.h / 2 / s + TILE;
  const onScreen = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;
  const sx = Math.max(0, vx0), sy = Math.max(0, vy0), sw = Math.min(mapCanvas.width, vx1) - sx, shh = Math.min(mapCanvas.height, vy1) - sy;
  if (sw > 0 && shh > 0) ctx.drawImage(mapCanvas, sx, sy, sw, shh, sx, sy, sw, shh);

  const tx0 = Math.max(0, Math.floor(vx0 / TILE)), ty0 = Math.max(0, Math.floor(vy0 / TILE));
  const tx1 = Math.min(m.w - 1, Math.floor(vx1 / TILE)), ty1 = Math.min(m.h - 1, Math.floor(vy1 / TILE));
  // Puertas de cámaras y trampas
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * m.w + tx, px = tx * TILE, py = ty * TILE;
    if (m.tiles[i] === T.DOOR && m.rooms[m.doorRoom[i]]?.locked) {
      ctx.fillStyle = '#1a1014'; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#c84a3a'; for (let k = 3; k < TILE; k += 6) ctx.fillRect(px + k, py + 1, 2, TILE - 2);
      ctx.fillStyle = '#ffb0a0'; ctx.fillRect(px, py + 1, TILE, 2); ctx.fillRect(px, py + TILE - 4, TILE, 2);
    }
    if (m.traps.has(i)) drawTrap(px, py, trapState(tx, ty));
  }
  // Placas y bloques de los acertijos, avisos
  for (const rm of m.rooms) drawPuzzle(rm, time);
  for (const t of G.telegraphs) {
    const k = Math.min(1, t.t / t.life);
    if (t.kind === 'slam') { ctx.fillStyle = `rgba(255,80,60,${0.15 + k * 0.25})`; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill(); ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(t.x, t.y, t.r * k, 0, TAU); ctx.stroke(); }
    else if (t.kind === 'line') { ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.a); ctx.fillStyle = `rgba(255,80,60,${0.15 + k * 0.25})`; ctx.fillRect(0, -t.w / 2, t.len, t.w); ctx.restore(); }
    else if (t.kind === 'ghost') { ctx.strokeStyle = `rgba(185,216,255,${0.4 + k * 0.5})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, t.r * (1.4 - k * 0.4), 0, TAU); ctx.stroke(); }
  }
  for (const sp of G.spawns) {
    const k = sp.t / sp.delay;
    ctx.strokeStyle = `rgba(255,90,120,${0.4 + k * 0.6})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sp.x, sp.y, 12 * (1.4 - k * 0.6), 0, TAU); ctx.stroke();
  }
  for (const it of G.items) if (!it.gone && onScreen(it.x, it.y)) drawItem(it, time);
  for (const k of G.pickups) if (onScreen(k.x, k.y)) drawPickup(k, time);

  // Entidades ordenadas por profundidad
  const ents = G.enemies.filter(e => onScreen(e.x, e.y));
  ents.push(p); if (G.decoy) ents.push(G.decoy);
  ents.sort((a, b2) => a.y - b2.y);
  for (const e of ents) {
    if (e === p) drawPlayer(time);
    else if (e === G.decoy) { shadow(e.x, e.y + 1, 7); drawHero(ctx, 'hayley', e.x, e.y + 2, { face: e.face, t: time, alpha: 0.55 + Math.sin(time * 12) * 0.15 }); }
    else drawEnemy(e, time);
  }
  for (const bl of G.bullets) if (onScreen(bl.x, bl.y)) drawBullet(bl, time);
  for (const bl of G.ebullets) if (onScreen(bl.x, bl.y)) drawEnemyBullet(bl, time);
  drawEffects(time);

  // Niebla: lo no descubierto es negro total.
  ctx.fillStyle = '#000';
  for (let ty = ty0; ty <= ty1; ty++) {
    let run = -1;
    for (let tx = tx0; tx <= tx1 + 1; tx++) {
      const unseen = tx <= tx1 && !G.seen[ty * m.w + tx];
      if (unseen && run < 0) run = tx;
      if (!unseen && run >= 0) { ctx.fillRect(run * TILE, ty * TILE, (tx - run) * TILE, TILE); run = -1; }
    }
  }
  ctx.restore();

  drawDarkness(camX, camY, time);
  drawLabelsOnTop(camX, camY, time);
  if (G.hurtFlash > 0) { ctx.fillStyle = `rgba(255,40,60,${G.hurtFlash * 0.4})`; ctx.fillRect(0, 0, view.w, view.h); }
  if (p.hearts === 1 && p.shield === 0) { ctx.fillStyle = `rgba(255,30,50,${0.1 + Math.sin(time * 5) * 0.07})`; ctx.fillRect(0, 0, view.w, view.h); }
}

// Oscuridad: capa negra con huecos de luz (farol, braseros, balas mágicas, explosiones).
function drawDarkness(camX, camY, time) {
  const s = view.scale, hw = darkCanvas.width, hh = darkCanvas.height, k = 0.5; // la capa va a media resolución
  const toS = (x, y) => [((x - camX) * s + view.w / 2) * k, ((y - camY) * s + view.h / 2) * k];
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, hw, hh);
  dctx.fillStyle = 'rgba(2,3,8,.93)'; dctx.fillRect(0, 0, hw, hh);
  dctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a = 1) => {
    const [cx, cy] = toS(x, y), rr = r * s * k;
    if (cx < -rr || cy < -rr || cx > hw + rr || cy > hh + rr) return;
    const g = dctx.createRadialGradient(cx, cy, rr * 0.15, cx, cy, rr);
    g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.75})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g; dctx.beginPath(); dctx.arc(cx, cy, rr, 0, TAU); dctx.fill();
  };
  const p = G.player, w = p.weapons[p.slot];
  const flick = 1 + Math.sin(time * 9) * 0.02 + Math.sin(time * 23) * 0.015;
  hole(p.x, p.y - 8, (lightRadius() + (WEAPONS[w.id].glow ? 40 : 0)) * flick, 1);
  for (const it of G.items) {
    if (it.gone) continue;
    if (it.kind === 'brazier' && it.fuel > 0) hole(it.x, it.y - 10, 50 + it.fuel * 0.6, 0.9);
    if (it.kind === 'gate') hole(it.x, it.y, 60, 0.6);
    if (it.kind === 'key') hole(it.x, it.y, 34, 0.7);
    if (it.kind === 'stairs') hole(it.x, it.y, 60, 0.8);
  }
  for (const b of G.bullets) if (b.shot !== 'arrow' && b.shot !== 'bolt' && b.shot !== 'rock') hole(b.x, b.y, b.shot === 'sun' ? 70 : 32, 0.7);
  for (const b of G.ebullets) hole(b.x, b.y, 16, 0.45);
  for (const f of G.fx) if (f.kind === 'boom') hole(f.x, f.y, f.radius * 2.2, 1 - f.t / f.life);
  for (const f of G.fx) if (f.kind === 'echo') hole(f.x, f.y, f.radius * (f.t / f.life), 0.5 * (1 - f.t / f.life));
  if (G.boss) hole(G.boss.x, G.boss.y, 90, 0.5);
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(darkCanvas, 0, 0, view.w, view.h); ctx.restore();
  // Ojos de los monstruos en la oscuridad
  for (const e of G.enemies) {
    if (e.dead || e.phaseOut) continue;
    const [ex, ey] = [((e.x - camX) * s + view.w / 2), ((e.y - 12 - camY) * s + view.h / 2)];
    if (ex < 0 || ey < 0 || ex > view.w || ey > view.h || !G.seen[Math.floor(e.y / TILE) * G.map.w + Math.floor(e.x / TILE)]) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < lightRadius() * 0.8) continue;
    ctx.fillStyle = e.alert ? '#ff4a4a' : '#ffd36b';
    const o = (e.face || 1) * 2 * s;
    ctx.fillRect(ex - 3 * s + o, ey, 2 * s, 1.5 * s); ctx.fillRect(ex + 1 * s + o, ey, 2 * s, 1.5 * s);
  }
}

// Textos que deben leerse por encima de la oscuridad.
function drawLabelsOnTop(camX, camY, time) {
  const s = view.scale;
  ctx.save(); ctx.translate(view.w / 2, view.h / 2); ctx.scale(s, s); ctx.translate(-camX, -camY);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of G.floaters) {
    const k = f.t / f.life; ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
    const pop = k < 0.15 ? 1 + (0.15 - k) * 3 : 1;
    ctx.font = `${f.size}px "Press Start 2P", monospace`;
    ctx.save(); ctx.translate(f.x, f.y); ctx.scale(pop * 0.5, pop * 0.5);
    ctx.fillStyle = '#000'; ctx.fillText(f.text, 2, 2); ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0); ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const e of G.enemies) if (e.alertT > 0 && !e.dead) {
    const y = e.y - e.r - 22 - (0.9 - e.alertT) * 6;
    ctx.fillStyle = '#000'; ctx.fillRect(e.x - 2, y - 5, 5, 9); ctx.fillStyle = '#ffd84a'; ctx.fillRect(e.x - 1, y - 4, 3, 5); ctx.fillRect(e.x - 1, y + 2, 3, 2);
  }
  const tg = G.player.target;
  if (tg && !tg.dead) {
    ctx.strokeStyle = 'rgba(255,230,120,.8)'; ctx.lineWidth = 1; const r = tg.r + 6 + Math.sin(time * 8);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + time; ctx.beginPath(); ctx.arc(tg.x, tg.y - 6, r, a, a + 0.6); ctx.stroke(); }
  }
  // Marcas del Eco de Salomé
  for (const pg of G.pings) {
    const it = pg.it, c = it.kind === 'key' ? '#ffd84a' : it.kind === 'gate' ? '#ff9a6a' : '#7af0ff';
    ctx.globalAlpha = Math.min(1, pg.t) * (0.6 + Math.sin(time * 6) * 0.3);
    ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(it.x, it.y, 10 + Math.sin(time * 4) * 2, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.restore();
}

function drawTrap(px, py, st) {
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const x = px + 5 + i * 6, y = py + 6 + j * 6;
    ctx.fillStyle = '#0d0d12'; ctx.fillRect(x, y, 3, 2);
    if (st === 'warn') { ctx.fillStyle = '#b8c4d0'; ctx.fillRect(x + 1, y - 1, 1, 2); }
    if (st === 'active') { ctx.fillStyle = '#dfe7f0'; ctx.fillRect(x, y - 5, 3, 6); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 1, y - 6, 1, 2); }
  }
  if (st === 'warn') { ctx.fillStyle = 'rgba(255,90,60,.18)'; ctx.fillRect(px, py, TILE, TILE); }
}

function drawPuzzle(rm, time) {
  if (rm.plates) {
    const showing = rm.showT != null && rm.showT < rm.sequence.length * 0.7 + 0.3 && !rm.cleared;
    const litNow = showing ? rm.sequence[Math.floor(rm.showT / 0.7)] : -1;
    rm.plates.forEach((pl, k) => {
      const px = pl.x * TILE, py = pl.y * TILE, done = rm.cleared || (!showing && rm.sequence.slice(0, rm.progress || 0).includes(k));
      ctx.fillStyle = '#1c1a24'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = k === litNow ? '#fff27a' : done ? '#7ec850' : rm.fail > 0 ? '#ff5a6a' : '#4a4466';
      ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
      ctx.fillStyle = '#0d0b14'; const g = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ'][k];
      ctx.font = '12px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g, px + TILE / 2, py + TILE / 2 + 1);
    });
  }
  if (rm.blocks) {
    for (const g of rm.goals) {
      const px = g.x * TILE, py = g.y * TILE, on = rm.blocks.some(b => b.x === g.x && b.y === g.y);
      ctx.strokeStyle = on ? '#7ec850' : '#ffd84a'; ctx.lineWidth = 2; ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = on ? 'rgba(126,200,80,.3)' : `rgba(255,216,74,${0.15 + Math.sin(time * 4) * 0.1})`; ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
    }
    for (const b of rm.blocks) {
      const px = b.x * TILE, py = b.y * TILE;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(px + 2, py + 6, TILE - 2, TILE - 4);
      ctx.fillStyle = '#7a6a58'; ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 3);
      ctx.fillStyle = '#a8957c'; ctx.fillRect(px + 1, py + 1, TILE - 2, 6);
      ctx.fillStyle = '#4a3f33'; ctx.fillRect(px + 1, py + TILE - 4, TILE - 2, 2); ctx.fillRect(px + 8, py + 10, 8, 2); ctx.fillRect(px + 11, py + 8, 2, 7);
    }
  }
}

function drawPickup(k, time) {
  const bob = Math.sin(time * 6 + k.t * 3) * 1.5;
  if (k.kind === 'light') {
    ctx.fillStyle = 'rgba(255,220,120,.35)'; ctx.beginPath(); ctx.arc(k.x, k.y + bob, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd36b'; ctx.fillRect(k.x - 2, k.y - 2 + bob, 4, 4); ctx.fillStyle = '#fff6d0'; ctx.fillRect(k.x - 1, k.y - 1 + bob, 2, 2);
  } else if (k.kind === 'relic') relic(k.x, k.y + bob, time);
  else if (k.kind === 'heart') heart(k.x, k.y + bob);
}
function heart(x, y) {
  ctx.fillStyle = '#ff4d6a'; ctx.fillRect(x - 4, y - 3, 3, 3); ctx.fillRect(x + 1, y - 3, 3, 3); ctx.fillRect(x - 4, y - 1, 8, 2); ctx.fillRect(x - 3, y + 1, 6, 2); ctx.fillRect(x - 1, y + 3, 2, 1);
  ctx.fillStyle = '#ffc0cc'; ctx.fillRect(x - 3, y - 2, 1, 1);
}
function relic(x, y, time) {
  ctx.fillStyle = 'rgba(122,240,255,.25)'; ctx.beginPath(); ctx.arc(x, y, 6 + Math.sin(time * 5), 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a8aa8'; ctx.fillRect(x - 3, y - 4, 6, 8); ctx.fillStyle = '#7af0ff'; ctx.fillRect(x - 2, y - 4, 4, 6); ctx.fillStyle = '#e8ffff'; ctx.fillRect(x - 1, y - 3, 1, 2);
}

function drawItem(it, time) {
  const b = Math.sin(time * 3 + it.x) * 1.5, hovered = G.hover === it;
  switch (it.kind) {
    case 'key': {
      shadow(it.x, it.y + 7, 5);
      const y = it.y - 2 + b;
      ctx.fillStyle = 'rgba(255,216,74,.3)'; ctx.beginPath(); ctx.arc(it.x, y, 9, 0, TAU); ctx.fill();
      ctx.fillStyle = '#a87c2a'; ctx.fillRect(it.x - 6, y - 3, 6, 6); ctx.fillStyle = '#ffd84a'; ctx.fillRect(it.x - 5, y - 2, 4, 4); ctx.fillStyle = '#3a2a10'; ctx.fillRect(it.x - 4, y - 1, 2, 2);
      ctx.fillStyle = '#ffd84a'; ctx.fillRect(it.x, y - 1, 7, 2); ctx.fillRect(it.x + 4, y + 1, 1, 2); ctx.fillRect(it.x + 6, y + 1, 1, 3);
      if (R() < 0.1) G.particles.push({ x: it.x + (R() - 0.5) * 10, y, vx: 0, vy: -20, color: '#fff27a', t: 0, life: 0.5, size: 1 });
      break;
    }
    case 'relic': relic(it.x, it.y + b, time); break;
    case 'flower':
      ctx.fillStyle = '#3f7a4a'; ctx.fillRect(it.x - 1, it.y - 2, 2, 8); ctx.fillRect(it.x + 1, it.y + 2, 3, 2);
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + time; ctx.fillStyle = '#ff8da1'; ctx.fillRect(it.x + Math.cos(a) * 3 - 1.5, it.y - 6 + Math.sin(a) * 3 - 1.5, 3, 3); }
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(it.x - 1, it.y - 7, 2, 2); break;
    case 'brazier': {
      shadow(it.x, it.y + 6, 8);
      ctx.fillStyle = '#3a3a44'; ctx.fillRect(it.x - 7, it.y - 4, 14, 8); ctx.fillStyle = '#5a5a66'; ctx.fillRect(it.x - 8, it.y - 6, 16, 3); ctx.fillRect(it.x - 2, it.y + 4, 4, 4);
      if (it.fuel > 0) {
        const f = Math.min(1, it.fuel / 60), fl = Math.sin(time * 14) * 1.5;
        ctx.fillStyle = '#ff7a2f'; ctx.fillRect(it.x - 5, it.y - 10 - 6 * f + fl, 10, 6 + 6 * f);
        ctx.fillStyle = '#ffd36b'; ctx.fillRect(it.x - 3, it.y - 9 - 4 * f + fl, 6, 4 + 4 * f);
        ctx.fillStyle = '#fff6d0'; ctx.fillRect(it.x - 1, it.y - 8, 2, 3);
        if (R() < 0.2) G.particles.push({ x: it.x + (R() - 0.5) * 6, y: it.y - 14, vx: (R() - 0.5) * 10, vy: -30, color: '#ffb347', t: 0, life: 0.6, size: 1 });
      } else { ctx.fillStyle = '#2a2a2a'; ctx.fillRect(it.x - 5, it.y - 8, 10, 3); }
      break;
    }
    case 'sigil': {
      const k = 0.5 + Math.sin(time * 3) * 0.3, col = it.flechas ? '255,207,90' : '255,90,110';
      ctx.strokeStyle = `rgba(${col},${k})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(it.x, it.y, 13, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(it.x, it.y, 8, 0, TAU); ctx.stroke();
      for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + time * 0.6; ctx.fillStyle = `rgba(${col},${k})`; ctx.fillRect(it.x + Math.cos(a) * 11 - 1, it.y + Math.sin(a) * 11 - 1, 2, 2); }
      ctx.fillStyle = `rgba(${col},${k})`; ctx.font = '9px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(it.flechas ? '➶' : '⚔', it.x, it.y + 1);
      break;
    }
    case 'chest': {
      shadow(it.x, it.y + 8, 10);
      const open = it.opened, col = it.loot === 'boss' ? ['#6a2a8a', '#b07ae4'] : it.loot === 'weapon' ? ['#2a5a8a', '#5fb3ff'] : ['#7a4a20', '#b07840'];
      ctx.fillStyle = col[0]; ctx.fillRect(it.x - 10, it.y - 6, 20, 13);
      ctx.fillStyle = col[1]; ctx.fillRect(it.x - 10, it.y - (open ? 12 : 8), 20, open ? 4 : 6);
      ctx.fillStyle = '#20140a'; ctx.fillRect(it.x - 10, it.y + 5, 20, 2);
      ctx.fillStyle = '#ffd84a'; ctx.fillRect(it.x - 2, it.y - 4, 4, 5); ctx.fillRect(it.x - 10, it.y - 6, 2, 13); ctx.fillRect(it.x + 8, it.y - 6, 2, 13);
      if (!open && hovered) glowRing(it.x, it.y, 16, '#ffd84a', time);
      break;
    }
    case 'weapon': {
      const w = it.w, d = WEAPONS[w.id];
      ctx.fillStyle = `rgba(255,240,200,${0.18 + Math.sin(time * 3) * 0.06})`; ctx.beginPath(); ctx.ellipse(it.x, it.y + 6, 13, 4, 0, 0, TAU); ctx.fill();
      drawWeaponArt(ctx, w.id, it.x - 4, it.y - 3 + b, d.kind === 'ranged' && (w.id === 'arco' || w.id === 'plata') ? -1.2 : -0.6, { runes: w.runes, t: time });
      for (let i = 0; i < d.tier; i++) { ctx.fillStyle = '#ffd84a'; ctx.fillRect(it.x - 4 + i * 4, it.y + 9, 2, 2); }
      if (hovered) glowRing(it.x, it.y, 15, '#ffffff', time);
      break;
    }
    case 'gate': {
      const open = it.open, need = G.map.totalKeys - G.run.keys;
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(it.x - 22, it.y - 4, 44, 14);
      ctx.fillStyle = '#4a4458'; ctx.fillRect(it.x - 22, it.y - 34, 8, 40); ctx.fillRect(it.x + 14, it.y - 34, 8, 40); ctx.fillRect(it.x - 22, it.y - 40, 44, 8);
      ctx.fillStyle = '#6e6884'; ctx.fillRect(it.x - 22, it.y - 40, 44, 3); ctx.fillRect(it.x - 22, it.y - 34, 2, 40); ctx.fillRect(it.x + 14, it.y - 34, 2, 40);
      if (open) {
        const g = ctx.createLinearGradient(0, it.y - 32, 0, it.y + 6); g.addColorStop(0, '#fff27a'); g.addColorStop(1, '#ff9a3d');
        ctx.fillStyle = g; ctx.globalAlpha = 0.6 + Math.sin(time * 4) * 0.2; ctx.fillRect(it.x - 14, it.y - 32, 28, 38); ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = '#3a2a1a'; ctx.fillRect(it.x - 14, it.y - 32, 28, 38);
        ctx.fillStyle = '#5a3e22'; for (let k = 0; k < 4; k++) ctx.fillRect(it.x - 13 + k * 7, it.y - 32, 5, 38);
        ctx.fillStyle = '#20140a'; ctx.fillRect(it.x - 14, it.y - 14, 28, 2);
        // cerraduras: una por llave
        const total = G.map.totalKeys;
        for (let k = 0; k < total; k++) { const lx = it.x - (total - 1) * 4 + k * 8; ctx.fillStyle = k < total - need ? '#ffd84a' : '#6a5a3a'; ctx.fillRect(lx - 2, it.y - 24, 4, 5); }
      }
      if (hovered) glowRing(it.x, it.y - 14, 30, '#ffd84a', time);
      break;
    }
    case 'stairs': {
      for (let k = 0; k < 4; k++) { ctx.fillStyle = ['#2a2a36', '#1e1e28', '#14141c', '#0a0a10'][k]; ctx.fillRect(it.x - 14 + k * 2, it.y - 10 + k * 5, 28 - k * 4, 5); }
      ctx.strokeStyle = `rgba(255,216,74,${0.5 + Math.sin(time * 4) * 0.3})`; ctx.strokeRect(it.x - 15, it.y - 11, 30, 22);
      break;
    }
    case 'obelisk': {
      shadow(it.x, it.y + 8, 9);
      const rm = G.map.rooms[it.room];
      ctx.fillStyle = '#3a3650'; ctx.fillRect(it.x - 6, it.y - 26, 12, 32); ctx.fillStyle = '#5a5478'; ctx.fillRect(it.x - 6, it.y - 26, 4, 32);
      ctx.fillStyle = '#2a2640'; ctx.fillRect(it.x - 4, it.y - 30, 8, 4);
      ctx.fillStyle = rm.cleared ? '#7ec850' : `rgba(201,160,255,${0.6 + Math.sin(time * 3) * 0.3})`;
      ctx.fillRect(it.x - 1, it.y - 22, 2, 6); ctx.fillRect(it.x - 3, it.y - 12, 6, 2); ctx.fillRect(it.x - 1, it.y - 8, 2, 4);
      if (hovered) glowRing(it.x, it.y - 10, 20, '#c9a0ff', time);
      break;
    }
    case 'lever': {
      ctx.fillStyle = '#3a3a44'; ctx.fillRect(it.x - 6, it.y + 2, 12, 5); ctx.fillStyle = '#8a6038'; ctx.fillRect(it.x - 1, it.y - 8, 2, 11); ctx.fillStyle = '#d6334a'; ctx.fillRect(it.x - 3, it.y - 11, 6, 4);
      if (hovered) glowRing(it.x, it.y, 12, '#ffffff', time);
      break;
    }
  }
}
function glowRing(x, y, r, color, time) { ctx.strokeStyle = color; ctx.globalAlpha = 0.5 + Math.sin(time * 6) * 0.3; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }

function drawPlayer(time) {
  const p = G.player;
  if (p.invul > 0 && p.dodgeT <= 0 && Math.floor(time * 14) % 2 === 0) return;
  const w = p.weapons[p.slot], d = WEAPONS[w.id], st = weaponStats(w);
  shadow(p.x, p.y + 1, 7);
  const alpha = p.invisible > 0 ? 0.35 : 1;
  const hop = p.dodgeT > 0 ? Math.sin((1 - p.dodgeT / 0.2) * Math.PI) * 5 : 0;
  // Animación del arma: barrido, estocada o retroceso.
  let swing = 0, thrust = 0;
  if (d.kind === 'melee' && p.swingT > 0) {
    const k = 1 - p.swingT / 0.2;
    if (st.arc < 1) thrust = Math.sin(k * Math.PI) * 12;
    else swing = (k - 0.5) * st.arc * 1.1 * p.swingDir;
  }
  const behind = Math.sin(p.aim) < -0.35;
  const hx = p.x + Math.cos(p.aim) * 5, hy = p.y - 9 - hop + Math.sin(p.aim) * 3;
  const opts = { swing, thrust, recoil: p.recoil, runes: w.runes, t: time, nocked: (w.id === 'arco' || w.id === 'plata') && p.cd <= 0 };
  ctx.globalAlpha = alpha;
  if (behind) drawWeaponArt(ctx, w.id, hx, hy, p.aim, opts);
  drawHero(ctx, p.hero, p.x, p.y + 1 - hop, { face: p.face, t: time, moving: p.moving && p.dodgeT <= 0, walk: p.walk, alpha });
  ctx.globalAlpha = alpha;
  if (!behind) drawWeaponArt(ctx, w.id, hx, hy, p.aim, opts);
  ctx.globalAlpha = 1;
  if (p.hero === 'ethan') { // libro de runas que flota a su alrededor
    const a = time * 2, bx = p.x + Math.cos(a) * 13, by = p.y - 14 + Math.sin(a) * 4 + Math.sin(time * 5) * 1.5;
    ctx.fillStyle = '#6a2a1a'; ctx.fillRect(bx - 4, by - 3, 8, 6); ctx.fillStyle = '#efe6d0'; ctx.fillRect(bx - 3, by - 2, 6, 4); ctx.fillStyle = '#7fd8ff'; ctx.fillRect(bx - 1, by - 1, 2, 2);
  }
  if (p.shield > 0) { ctx.strokeStyle = `rgba(255,233,160,${0.35 + Math.sin(time * 4) * 0.15})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(p.x, p.y - 10, 12, 16, 0, 0, TAU); ctx.stroke(); }
}

function drawEnemy(e, time) {
  if (e.boss) return drawBoss(e, time);
  const bob = Math.abs(Math.sin(e.walk)) * 1.5;
  shadow(e.x, e.y + e.r - 2, e.r * 0.8);
  let alpha = 1;
  if (e.ai === 'ghost') alpha = e.casting ? 1 : 0.45 + Math.sin(time * 4) * 0.1;
  if (e.slowT > 0) { ctx.fillStyle = 'rgba(160,230,255,.35)'; ctx.beginPath(); ctx.arc(e.x, e.y - 6, e.r + 3, 0, TAU); ctx.fill(); }
  if (e.burnT > 0 && R() < 0.4) G.particles.push({ x: e.x + (R() - 0.5) * 10, y: e.y - 10, vx: 0, vy: -30, color: '#ff7a2f', t: 0, life: 0.4, size: 2 });
  if (e.elite) { ctx.fillStyle = e.elite === 'veloz' ? 'rgba(80,220,255,.35)' : e.elite === 'acorazado' ? 'rgba(255,210,80,.4)' : 'rgba(255,80,60,.4)'; ctx.beginPath(); ctx.arc(e.x, e.y - 6, e.r + 4 + Math.sin(time * 6), 0, TAU); ctx.fill(); }
  if (e.state === 'windup' && e.ai === 'lunge') { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.dashA); ctx.fillStyle = 'rgba(255,70,70,.25)'; ctx.fillRect(0, -e.r, 140, e.r * 2); ctx.restore(); }
  if (e.ai === 'guard') {
    // Escudo frontal visible: indica por dónde NO atacar.
    const sx = e.x + Math.cos(e.facing) * 10, sy = e.y - 6 + Math.sin(e.facing) * 8;
    if (e.state === 'windup') { ctx.fillStyle = 'rgba(255,120,100,.3)'; ctx.beginPath(); ctx.moveTo(e.x, e.y - 6); ctx.arc(e.x, e.y - 6, 40, e.facing - 0.9, e.facing + 0.9); ctx.fill(); }
    if (Math.sin(e.facing) < 0) shieldArt(sx, sy, e);
    drawSprite(sprite(e.sprite, G.biome.tint, e.flash > 0), e.x, e.y - 8 - bob, 24 * (e.r / 9), e.face < 0, alpha);
    if (Math.sin(e.facing) >= 0) shieldArt(sx, sy, e);
  } else drawSprite(sprite(e.sprite, G.biome.tint, e.flash > 0), e.x, e.y - 8 - bob, 24 * (e.r / 9) * (e.state === 'windup' ? 1 + Math.sin(time * 40) * 0.05 : 1), e.face < 0, alpha);
  if (e.hp < e.maxHp) {
    const w = 16; ctx.fillStyle = '#200'; ctx.fillRect(e.x - w / 2, e.y - e.r - 18, w, 2);
    ctx.fillStyle = e.elite ? '#ffd84a' : '#ff4d6a'; ctx.fillRect(e.x - w / 2, e.y - e.r - 18, w * Math.max(0, e.hp / e.maxHp), 2);
  }
}
function shieldArt(x, y, e) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(e.facing);
  ctx.fillStyle = e.state === 'recover' ? '#6a6a6a' : '#c8a040'; ctx.fillRect(-2, -8, 4, 16);
  ctx.fillStyle = e.state === 'recover' ? '#8a8a8a' : '#ffe27a'; ctx.fillRect(-1, -7, 2, 14);
  ctx.restore();
}
function drawBoss(b, time) {
  shadow(b.x, b.y + b.r - 4, b.r * 0.9);
  const bob = Math.abs(Math.sin(b.walk)) * 2;
  if (b.phase === 2) { ctx.fillStyle = `rgba(255,60,60,${0.18 + Math.sin(time * 8) * 0.08})`; ctx.beginPath(); ctx.arc(b.x, b.y - 10, b.r + 8, 0, TAU); ctx.fill(); }
  drawSprite(sprite(b.sprite, b.color, b.flash > 0), b.x, b.y - 16 - bob, b.r * 2.6, b.face < 0, b.phaseOut ? 0.25 : 1);
}

function drawBullet(b, time) {
  const a = Math.atan2(b.vy, b.vx);
  // estela
  for (let i = 0; i < b.trail.length; i++) {
    const [tx, ty] = b.trail[i]; ctx.globalAlpha = (i + 1) / b.trail.length * 0.35;
    ctx.fillStyle = b.shot === 'arrow' || b.shot === 'bolt' || b.shot === 'rock' ? '#ffffff' : b.color; ctx.fillRect(tx - 1, ty - 1, 2, 2);
  }
  ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
  const c = b.color;
  switch (b.shot) {
    case 'arrow': ctx.fillStyle = '#120e18'; ctx.fillRect(-9, -1.5, 15, 3); ctx.fillStyle = '#c8a070'; ctx.fillRect(-8, -0.5, 11, 1); ctx.fillStyle = '#e8eef5'; ctx.fillRect(3, -1.5, 3, 3); ctx.fillStyle = '#7ec850'; ctx.fillRect(-9, -2, 3, 1); ctx.fillRect(-9, 1, 3, 1); break;
    case 'moon': ctx.fillStyle = '#e8f0ff'; ctx.fillRect(-8, -0.5, 12, 1); ctx.fillStyle = '#c9a0ff'; ctx.fillRect(3, -2, 4, 4); ctx.fillStyle = '#fff'; ctx.fillRect(4, -1, 2, 2); break;
    case 'bolt': ctx.fillStyle = '#120e18'; ctx.fillRect(-6, -1.5, 11, 3); ctx.fillStyle = '#8a8f99'; ctx.fillRect(-5, -0.5, 9, 1); ctx.fillStyle = '#fff'; ctx.fillRect(3, -1, 3, 2); break;
    case 'rock': ctx.fillStyle = '#120e18'; ctx.fillRect(-3, -3, 6, 6); ctx.fillStyle = '#9a9aa0'; ctx.fillRect(-2, -2, 4, 4); ctx.fillStyle = '#c8c8d0'; ctx.fillRect(-2, -2, 2, 1); break;
    case 'shard': ctx.fillStyle = '#3fb0e0'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-2, -3); ctx.lineTo(-6, 0); ctx.lineTo(-2, 3); ctx.fill(); ctx.fillStyle = '#e8ffff'; ctx.fillRect(-1, -1, 5, 2); break;
    case 'echo': ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 4 + Math.sin(b.t * 30), 0, TAU); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.fillRect(-1, -1, 2, 2); break;
    case 'wave': ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.globalAlpha = 1 - b.t / b.life; ctx.beginPath(); ctx.arc(-6, 0, 10, -1.1, 1.1); ctx.stroke(); break;
    case 'sun': {
      ctx.rotate(b.t * 6);
      for (let i = 0; i < 8; i++) { ctx.rotate(TAU / 8); ctx.fillStyle = '#ff9a3d'; ctx.fillRect(6, -1, 4, 2); }
      ctx.fillStyle = '#ffb340'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff27a'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill(); break;
    }
    default:
      ctx.fillStyle = c; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.arc(0, 0, b.r + 3, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-1, -1, 2, 2);
  }
  if (b.crit) { ctx.fillStyle = '#ffe14d'; ctx.fillRect(-2, -3, 2, 2); }
  if (b.burn && R() < 0.4) G.particles.push({ x: b.x, y: b.y, vx: 0, vy: -20, color: '#ff7a2f', t: 0, life: 0.3, size: 2 });
  ctx.restore();
}
function drawEnemyBullet(b) {
  if (b.kind === 'arrow') {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vy, b.vx));
    ctx.fillStyle = '#120e18'; ctx.fillRect(-9, -1.5, 15, 3); ctx.fillStyle = '#ffcf5a'; ctx.fillRect(-8, -0.5, 11, 1); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(3, -1.5, 3, 3);
    ctx.restore(); return;
  }
  ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(1, b.r - 1.5), 0, TAU); ctx.fill();
}

function drawEffects(time) {
  for (const f of G.fx) {
    const k = f.t / f.life;
    if (f.kind === 'slash') {
      ctx.save(); ctx.globalAlpha = 1 - k;
      const a0 = f.angle - f.arc / 2, a1 = f.angle + f.arc / 2;
      ctx.fillStyle = f.color; ctx.globalAlpha = (1 - k) * 0.22;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.arc(f.x, f.y, f.range, a0, a1); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.color; ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.range * (0.75 + k * 0.25), a0, a1); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(f.x, f.y, f.range * (0.6 + k * 0.25), a0 + 0.2, a1 - 0.2); ctx.stroke();
      ctx.restore();
    } else if (f.kind === 'boom') {
      ctx.fillStyle = `rgba(255,200,90,${0.7 * (1 - k)})`; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * (0.5 + k * 0.6), 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(255,240,200,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * (0.6 + k * 0.6), 0, TAU); ctx.stroke();
    } else if (f.kind === 'spin') {
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 6 * (1 - k) + 1;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * (0.5 + k * 0.5), k * 12 + i * 2.1, k * 12 + i * 2.1 + 1.4); ctx.stroke(); }
      ctx.restore();
    } else if (f.kind === 'muzzle') {
      ctx.fillStyle = f.color; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(f.x, f.y, 5 * (1 - k) + 1, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    } else if (f.kind === 'echo') {
      ctx.strokeStyle = `rgba(160,240,190,${0.6 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * k, 0, TAU); ctx.stroke();
    } else if (f.kind === 'ghostTrail') {
      ctx.strokeStyle = `rgba(127,216,255,${1 - k})`; ctx.lineWidth = 4 * (1 - k); ctx.beginPath(); ctx.moveTo(f.x, f.y - 8); ctx.lineTo(f.x2, f.y2 - 8); ctx.stroke();
    } else if (f.kind === 'shift') {
      ctx.fillStyle = `rgba(200,184,154,${0.5 * (1 - k)})`; ctx.fillRect(f.x - TILE / 2, f.y - TILE / 2 - (f.closing ? (1 - k) * 10 : 0), TILE, TILE);
    }
  }
  for (const q of G.particles) { ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
  ctx.globalAlpha = 1;
}

// ---------- Vistas previas para la interfaz ----------
export function paintHeroPreview(canvasEl, heroId, time = 0, moving = false) {
  const c = canvasEl.getContext('2d'); c.imageSmoothingEnabled = false;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvasEl.width, canvasEl.height);
  const k = canvasEl.width / 40; c.scale(k, k);
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(20, 41, 9, 3, 0, 0, TAU); c.fill();
  drawHero(c, heroId, 20, 42, { face: 1, t: time, moving, walk: time * 9 });
}
export function paintWeaponIcon(canvasEl, w, time = 0) {
  const c = canvasEl.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.clearRect(0, 0, canvasEl.width, canvasEl.height);
  if (!w) return;
  const vertical = w.id === 'arco' || w.id === 'plata';
  drawWeaponArt(c, w.id, canvasEl.width / 2 - (vertical ? -4 : 10), canvasEl.height / 2 + (vertical ? 0 : 4), vertical ? -Math.PI / 2 + 0.6 : -0.45, { scale: 2, runes: w.runes, t: time });
}
// Mapa completo (descubierto) en un canvas de la interfaz.
export function paintFullMap(canvasEl) {
  const m = G.map; if (!m) return;
  const c = canvasEl.getContext('2d');
  const cell = Math.max(2, Math.floor(Math.min(canvasEl.width / m.w, canvasEl.height / m.h)));
  const ox = (canvasEl.width - m.w * cell) / 2, oy = (canvasEl.height - m.h * cell) / 2;
  c.fillStyle = '#05080a'; c.fillRect(0, 0, canvasEl.width, canvasEl.height);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x; if (!G.seen[i]) continue;
    const t = m.tiles[i];
    c.fillStyle = t === T.WALL || t === T.PILLAR ? G.biome.wallTop : t === T.DOOR ? '#c08a4a' : m.traps.has(i) ? '#7a4a4a' : G.biome.floorA;
    c.fillRect(ox + x * cell, oy + y * cell, cell, cell);
  }
  const dot = (x, y, col, r = cell * 1.2) => { c.fillStyle = col; c.beginPath(); c.arc(ox + x / TILE * cell, oy + y / TILE * cell, r, 0, TAU); c.fill(); };
  const know = it => G.seen[Math.floor(it.y / TILE) * m.w + Math.floor(it.x / TILE)] || G.pings.some(pg => pg.it === it) || (it.kind === 'key' && (G.run.blessings.cartografo));
  for (const it of G.items) {
    if (it.gone || !know(it)) continue;
    if (it.kind === 'key') dot(it.x, it.y, '#ffd84a');
    else if (it.kind === 'relic') dot(it.x, it.y, '#7af0ff', cell * 0.8);
    else if (it.kind === 'gate' || it.kind === 'stairs') dot(it.x, it.y, '#ff9a6a', cell * 1.8);
    else if (it.kind === 'brazier' && it.fuel > 0) dot(it.x, it.y, '#ffb347', cell * 0.9);
    else if (it.kind === 'chest' && !it.opened) dot(it.x, it.y, '#c08a4a');
  }
  dot(G.player.x, G.player.y, '#ffffff', cell * 1.6);
  return { cell, ox, oy };
}
