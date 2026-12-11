// Dibujado en canvas: mapa pre-renderizado, sprites con recoloreo, armas, efectos y luz.
import { TILE, TAU, R } from './util.js';
import { CHARACTERS, SPRITE_COLORS } from './sprites.js';
import { WEAPONS, RARITY, HEROES } from './data.js';
import { T } from './dungeon.js';
import { G, view } from './game.js';

let canvas, ctx, mapCanvas = null, mapFor = null;
const spriteCache = new Map();

export function initRender(c) {
  canvas = c; ctx = c.getContext('2d', { alpha: false });
  resize(); addEventListener('resize', resize);
}

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  view.w = innerWidth; view.h = innerHeight;
  canvas.width = Math.round(view.w * dpr); canvas.height = Math.round(view.h * dpr);
  canvas.style.width = view.w + 'px'; canvas.style.height = view.h + 'px';
  view.dpr = dpr;
  // Unas 15 casillas de alto visibles (más en pantallas pequeñas apaisadas).
  view.scale = Math.max(1.4, Math.min(4, view.h / (TILE * 14)));
}

// ---------- Sprites ----------
function sprite(type, palette = null, tint = null, flash = false) {
  const key = type + '|' + (palette ? JSON.stringify(palette) : '') + '|' + (tint || '') + '|' + flash;
  let c = spriteCache.get(key);
  if (c) return c;
  const rows = CHARACTERS[type]; if (!rows) return null;
  c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const s = c.getContext('2d');
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
    const ch = rows[j][i]; if (ch === '.') continue;
    s.fillStyle = flash ? '#ffffff' : (palette?.[ch] || SPRITE_COLORS[ch]); s.fillRect(i, j, 1, 1);
  }
  if (tint && !flash) { s.globalCompositeOperation = 'source-atop'; s.globalAlpha = 0.38; s.fillStyle = tint; s.fillRect(0, 0, 32, 32); }
  spriteCache.set(key, c);
  return c;
}

function drawSprite(img, x, y, size, flip = false, alpha = 1) {
  if (!img) return;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x), Math.round(y));
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

const shadow = (x, y, w) => { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.4, 0, 0, TAU); ctx.fill(); };

// ---------- Mapa ----------
function buildMap() {
  const m = G.map, b = G.biome;
  mapCanvas = document.createElement('canvas');
  mapCanvas.width = m.w * TILE; mapCanvas.height = m.h * TILE;
  const c = mapCanvas.getContext('2d');
  const rnd = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
  const tileAt = (x, y) => (x < 0 || y < 0 || x >= m.w || y >= m.h) ? T.VOID : m.tiles[y * m.w + x];
  const floorish = t => t === T.FLOOR || t === T.DOOR || t === T.CRATE;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = tileAt(x, y), px = x * TILE, py = y * TILE, h = rnd(x, y);
    if (t === T.VOID) continue;
    if (floorish(t) || t === T.PILLAR) {
      c.fillStyle = (x + y) % 2 ? b.floorA : b.floorB; c.fillRect(px, py, TILE, TILE);
      c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(px, py, TILE, 1); c.fillRect(px, py, 1, TILE);
      if (h % 7 === 0) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(px + (h % 17), py + (h % 13) + 4, 3, 2); }
      if (h % 11 === 0) { c.fillStyle = b.accent + '33'; c.fillRect(px + (h % 15) + 3, py + (h % 9) + 6, 2, 2); }
      // sombra de muro encima
      if (tileAt(x, y - 1) === T.WALL) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(px, py, TILE, 6); }
    }
    if (t === T.WALL) {
      const front = floorish(tileAt(x, y + 1)) || tileAt(x, y + 1) === T.PILLAR;
      c.fillStyle = b.wallTop; c.fillRect(px, py, TILE, TILE);
      c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(px, py + TILE - 2, TILE, 2);
      if (h % 5 === 0) { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(px + 4, py + 4, 6, 3); }
      if (front) {
        c.fillStyle = b.wall; c.fillRect(px, py + 10, TILE, TILE - 10);
        c.fillStyle = b.wallDark;
        c.fillRect(px, py + 10, TILE, 2);
        c.fillRect(px + ((y % 2) ? 6 : 16), py + 12, 2, 6); c.fillRect(px, py + 17, TILE, 1); c.fillRect(px + ((y % 2) ? 14 : 2), py + 18, 2, 6);
        // antorchas en algunas paredes frontales
        if (h % 23 === 0) { c.fillStyle = '#5a3a20'; c.fillRect(px + 10, py + 13, 4, 7); }
      }
      // borde con el vacío
      if (tileAt(x, y - 1) === T.VOID) { c.fillStyle = b.wallDark; c.fillRect(px, py, TILE, 3); }
      if (tileAt(x - 1, y) === T.VOID) { c.fillStyle = b.wallDark; c.fillRect(px, py, 3, TILE); }
      if (tileAt(x + 1, y) === T.VOID) { c.fillStyle = b.wallDark; c.fillRect(px + TILE - 3, py, 3, TILE); }
    }
    if (t === T.PILLAR) {
      c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(px + 2, py + 14, TILE - 2, 10);
      c.fillStyle = b.wall; c.fillRect(px + 2, py + 2, TILE - 4, TILE - 6);
      c.fillStyle = b.wallTop; c.fillRect(px + 2, py + 2, TILE - 4, 8);
      c.fillStyle = b.wallDark; c.fillRect(px + 2, py + TILE - 6, TILE - 4, 2);
    }
  }
  mapFor = m;
}

// ---------- Armas (dibujo procedural) ----------
function drawWeapon(id, x, y, angle, scale = 1, swing = 0) {
  const d = WEAPONS[id]; if (!d) return;
  const col = RARITY[d.r].color;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle + swing); if (Math.cos(angle) < 0) ctx.scale(1, -1); ctx.scale(scale, scale);
  const px = (a, b, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(a, b, w, h); };
  switch (d.look) {
    case 'sword': px(2, -1, 14, 3, '#dfe8f2'); px(2, -1, 14, 1, '#ffffff'); px(0, -4, 2, 9, '#d5b86c'); px(-5, -1, 5, 3, '#6b4a2a'); break;
    case 'dagger': px(2, -1, 8, 2, '#dfe8f2'); px(0, -3, 2, 6, '#c03a4a'); px(-3, -1, 3, 2, '#4a2a2a'); break;
    case 'axe': px(-4, -1, 18, 2, '#7a5530'); px(10, -6, 6, 9, '#b8c4d0'); px(14, -6, 2, 9, '#ffffff'); break;
    case 'spear': px(-6, -1, 24, 2, '#8a6038'); px(18, -3, 6, 6, '#dfe8f2'); px(22, -1, 3, 2, '#fff'); break;
    case 'greatsword': px(2, -2, 20, 4, '#c8b8ff'); px(2, -2, 20, 1, '#fff'); px(0, -5, 3, 11, '#a080e0'); px(-6, -1, 6, 3, '#4a2a6a'); px(8, -1, 8, 1, '#7a5cff'); break;
    case 'scythe': px(-6, -1, 22, 2, '#3a2a4a'); px(14, -10, 3, 10, '#ffd08a'); px(8, -12, 9, 3, '#ffe0a8'); px(4, -11, 5, 2, '#fff2d0'); break;
    case 'bow': ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(-2, 0, 10, -1.2, 1.2); ctx.stroke(); ctx.strokeStyle = '#eee'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(1.6, -9.3); ctx.lineTo(1.6, 9.3); ctx.stroke(); px(6, -3, 2, 6, col); break;
    case 'crossbow': px(-4, -1, 16, 3, '#6b4a2a'); px(8, -7, 2, 15, '#8a8f99'); px(10, -1, 4, 2, '#dfe8f2'); break;
    case 'sling': px(-2, -1, 8, 2, '#8a6038'); px(6, -4, 2, 8, '#8a6038'); px(8, -1, 3, 3, '#999'); break;
    case 'wand': px(-2, -1, 14, 2, '#6b4a2a'); px(12, -2, 4, 4, d.color === 'chaos' ? '#fff' : (d.color || col)); px(13, -1, 2, 2, '#fff'); break;
    case 'staff': px(-6, -1, 22, 2, '#7a5530'); px(16, -3, 5, 6, d.color || col); px(17, -2, 2, 2, '#fff'); break;
    case 'orbstaff': px(-6, -1, 18, 2, '#3a2a4a'); ctx.fillStyle = d.color || col; ctx.beginPath(); ctx.arc(16, 0, 5, 0, TAU); ctx.fill(); px(15, -2, 2, 2, '#fff'); break;
    case 'blunder': px(-4, -2, 10, 4, '#6b4a2a'); px(6, -3, 10, 5, '#a0a8b8'); px(14, -4, 3, 7, '#c8d0e0'); break;
    case 'tome': px(-2, -6, 12, 12, '#2a4a8a'); px(0, -5, 9, 10, '#e8e0c8'); px(4, -5, 1, 10, '#2a4a8a'); px(9, -3, 3, 2, '#b8f2ff'); break;
    case 'cannon': px(-4, -4, 20, 8, '#5a4a3a'); px(14, -5, 4, 10, '#ffcf5a'); px(-6, -2, 3, 4, '#3a2a1a'); break;
    default: px(0, -1, 12, 2, col);
  }
  ctx.restore();
}

// ---------- Dibujado principal ----------
export function render(time) {
  const b = G.biome;
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = b.void; ctx.fillRect(0, 0, view.w, view.h);
  if (!G.map || !G.player) return;
  if (mapFor !== G.map) buildMap();

  const s = view.scale;
  const sh = G.cam.shake;
  const camX = G.cam.x + (sh ? (R() - 0.5) * sh : 0), camY = G.cam.y + (sh ? (R() - 0.5) * sh : 0);
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2); ctx.scale(s, s); ctx.translate(-Math.round(camX * s) / s, -Math.round(camY * s) / s);
  const vx0 = camX - view.w / 2 / s - TILE, vy0 = camY - view.h / 2 / s - TILE, vx1 = camX + view.w / 2 / s + TILE, vy1 = camY + view.h / 2 / s + TILE;
  const onScreen = (x, y) => x > vx0 && x < vx1 && y > vy0 && y < vy1;

  // Mapa visible
  const sx = Math.max(0, vx0), sy = Math.max(0, vy0);
  const sw = Math.min(mapCanvas.width, vx1) - sx, shh = Math.min(mapCanvas.height, vy1) - sy;
  if (sw > 0 && shh > 0) ctx.drawImage(mapCanvas, sx, sy, sw, shh, sx, sy, sw, shh);

  const m = G.map;
  // Puertas, cajas y antorchas (dinámico)
  const tx0 = Math.max(0, Math.floor(vx0 / TILE)), ty0 = Math.max(0, Math.floor(vy0 / TILE));
  const tx1 = Math.min(m.w - 1, Math.floor(vx1 / TILE)), ty1 = Math.min(m.h - 1, Math.floor(vy1 / TILE));
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const i = ty * m.w + tx, t = m.tiles[i], px = tx * TILE, py = ty * TILE;
    if (t === T.DOOR) {
      const rm = m.rooms[m.doorRoom[i]];
      if (rm?.locked) {
        ctx.fillStyle = '#20141a'; ctx.fillRect(px, py + 2, TILE, TILE - 2);
        ctx.fillStyle = '#ff6a5a'; for (let k = 3; k < TILE; k += 6) ctx.fillRect(px + k, py + 2, 2, TILE - 4);
        ctx.fillStyle = '#ffb0a0'; ctx.fillRect(px, py + 2, TILE, 2);
      } else { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4); }
    } else if (t === T.CRATE) {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(px + 3, py + 17, TILE - 4, 6);
      ctx.fillStyle = '#8a5a2e'; ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = '#b07840'; ctx.fillRect(px + 3, py + 3, TILE - 6, 5);
      ctx.fillStyle = '#5a3a1e'; ctx.fillRect(px + 3, py + 11, TILE - 6, 2); ctx.fillRect(px + 11, py + 8, 2, TILE - 11);
      const hp = m.crates.get(i) ?? 6; if (hp < 6) { ctx.fillStyle = '#2a1a0e'; ctx.fillRect(px + 6, py + 14, 4, 1); ctx.fillRect(px + 15, py + 7, 1, 4); }
    } else if (t === T.WALL && ((tx * 73856093) ^ (ty * 19349663)) % 23 === 0 && m.tiles[(ty + 1) * m.w + tx] === T.FLOOR) {
      const fl = Math.sin(time * 12 + tx) * 1.5;
      ctx.fillStyle = '#ff9a3d'; ctx.fillRect(px + 9, py + 8 + fl, 6, 6);
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(px + 10, py + 10 + fl, 4, 3);
    }
  }

  // Avisos en el suelo
  for (const t of G.telegraphs) {
    const k = Math.min(1, t.t / t.life);
    if (t.kind === 'slam') {
      ctx.fillStyle = `rgba(255,80,60,${0.15 + k * 0.25})`; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ff6a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(t.x, t.y, t.r * k, 0, TAU); ctx.stroke();
    } else if (t.kind === 'line') {
      ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.a); ctx.fillStyle = `rgba(255,80,60,${0.15 + k * 0.25})`; ctx.fillRect(0, -t.w / 2, t.len, t.w); ctx.restore();
    } else if (t.kind === 'ghost') {
      ctx.strokeStyle = `rgba(185,216,255,${0.4 + k * 0.5})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, t.r * (1.4 - k * 0.4), 0, TAU); ctx.stroke();
    }
  }
  for (const sp of G.spawns) {
    const k = sp.t / sp.delay;
    ctx.strokeStyle = `rgba(255,90,120,${0.4 + k * 0.6})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 12 * (1.4 - k * 0.6), 0, TAU); ctx.stroke();
    ctx.fillStyle = `rgba(255,90,120,${k * 0.4})`; ctx.beginPath(); ctx.arc(sp.x, sp.y, 9 * k, 0, TAU); ctx.fill();
  }

  // Objetos del suelo
  for (const it of G.items) if (!it.gone && onScreen(it.x, it.y)) drawItem(it, time);
  // Recogidas
  for (const k of G.pickups) {
    if (!onScreen(k.x, k.y)) continue;
    const bob = Math.sin(time * 6 + k.t * 3) * 1.5;
    if (k.kind === 'coin') { ctx.fillStyle = '#b8860b'; ctx.fillRect(k.x - 3, k.y - 3 + bob, 6, 6); ctx.fillStyle = '#ffd84a'; ctx.fillRect(k.x - 2, k.y - 3 + bob, 4, 5); ctx.fillStyle = '#fff6c0'; ctx.fillRect(k.x - 1, k.y - 2 + bob, 1, 2); }
    else if (k.kind === 'energy') { ctx.fillStyle = 'rgba(90,160,255,.35)'; ctx.beginPath(); ctx.arc(k.x, k.y + bob, 5, 0, TAU); ctx.fill(); ctx.fillStyle = '#7ab8ff'; ctx.fillRect(k.x - 2, k.y - 2 + bob, 4, 4); ctx.fillStyle = '#e0f0ff'; ctx.fillRect(k.x - 1, k.y - 1 + bob, 2, 2); }
    else if (k.kind === 'heart') heart(k.x, k.y + bob, 1);
  }

  // Entidades ordenadas por Y
  const ents = [];
  for (const e of G.enemies) if (onScreen(e.x, e.y)) ents.push(e);
  for (const a of G.allies) ents.push(a);
  ents.push(G.player);
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) {
    if (e === G.player) drawPlayer(time);
    else if (e.kind === 'pet') drawPet(e, time);
    else if (e.kind === 'turret') drawTurret(e, time);
    else drawEnemy(e, time);
  }

  // Proyectiles
  for (const bl of G.bullets) if (onScreen(bl.x, bl.y)) drawBullet(bl, false);
  for (const bl of G.ebullets) if (onScreen(bl.x, bl.y)) drawBullet(bl, true);

  // Efectos
  for (const f of G.fx) {
    const k = f.t / f.life;
    if (f.kind === 'slash') {
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.color; ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.range * (0.7 + k * 0.3), f.angle - f.arc / 2, f.angle + f.arc / 2); ctx.stroke();
      ctx.globalAlpha = (1 - k) * 0.25; ctx.fillStyle = f.color; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.arc(f.x, f.y, f.range, f.angle - f.arc / 2, f.angle + f.arc / 2); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (f.kind === 'boom') {
      ctx.fillStyle = `rgba(255,200,90,${0.7 * (1 - k)})`; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * (0.5 + k * 0.6), 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(255,240,200,${1 - k})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * (0.6 + k * 0.6), 0, TAU); ctx.stroke();
    } else if (f.kind === 'spin') {
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 6 * (1 - k) + 1;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(f.x, f.y, f.radius * (0.5 + k * 0.5), k * 12 + i * 2.1, k * 12 + i * 2.1 + 1.4); ctx.stroke(); }
      ctx.restore();
    } else if (f.kind === 'muzzle') {
      ctx.fillStyle = `rgba(255,250,220,${1 - k})`; ctx.beginPath(); ctx.arc(f.x, f.y, 4 * (1 - k) + 1, 0, TAU); ctx.fill();
    }
  }
  for (const q of G.particles) { ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size); }
  ctx.globalAlpha = 1;

  // Números flotantes
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const f of G.floaters) {
    const k = f.t / f.life;
    ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
    ctx.font = `${f.size}px "Press Start 2P", monospace`;
    const pop = k < 0.15 ? 1 + (0.15 - k) * 3 : 1;
    ctx.save(); ctx.translate(f.x, f.y); ctx.scale(pop * 0.5, pop * 0.5);
    ctx.fillStyle = '#000'; ctx.fillText(f.text, 2, 2); ctx.fillStyle = f.color; ctx.fillText(f.text, 0, 0); ctx.restore();
  }
  ctx.globalAlpha = 1;

  // Indicador de objetivo del apuntado automático
  const tg = G.player.target;
  if (tg && !tg.dead) {
    ctx.strokeStyle = 'rgba(255,230,120,.8)'; ctx.lineWidth = 1;
    const r = tg.r + 5 + Math.sin(time * 8);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + time; ctx.beginPath(); ctx.arc(tg.x, tg.y, r, a, a + 0.6); ctx.stroke(); }
  }
  ctx.restore();

  // Luz: viñeta alrededor del jugador
  const g = ctx.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.3, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.72);
  g.addColorStop(0, b.fog + '0)'); g.addColorStop(1, b.fog + '.75)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, view.w, view.h);
  if (G.hurtFlash > 0) { ctx.fillStyle = `rgba(255,40,60,${G.hurtFlash * 0.45})`; ctx.fillRect(0, 0, view.w, view.h); }
  const p = G.player;
  if (p.hp === 1 && p.armor === 0) { ctx.fillStyle = `rgba(255,30,50,${0.12 + Math.sin(time * 5) * 0.08})`; ctx.fillRect(0, 0, view.w, view.h); }
}

function heart(x, y, k) {
  ctx.fillStyle = '#ff4d6a'; ctx.fillRect(x - 4, y - 3, 3, 3); ctx.fillRect(x + 1, y - 3, 3, 3); ctx.fillRect(x - 4, y - 1, 8, 2); ctx.fillRect(x - 3, y + 1, 6, 2); ctx.fillRect(x - 1, y + 3, 2, 1);
  ctx.fillStyle = '#ffc0cc'; ctx.fillRect(x - 3, y - 2, 1, 1);
}

function drawItem(it, time) {
  const b = Math.sin(time * 3 + it.x) * 1.5;
  const hovered = G.hover === it;
  if (it.kind === 'chest') {
    shadow(it.x, it.y + 8, 10);
    const open = it.opened, boss = it.loot === 'boss' || it.loot === 'challenge';
    ctx.fillStyle = boss ? '#6a2a8a' : it.loot === 'weapon' ? '#2a5a8a' : '#7a4a20'; ctx.fillRect(it.x - 10, it.y - 6, 20, 13);
    ctx.fillStyle = boss ? '#b07ae4' : it.loot === 'weapon' ? '#5fb3ff' : '#b07840'; ctx.fillRect(it.x - 10, it.y - (open ? 12 : 8), 20, open ? 4 : 6);
    ctx.fillStyle = '#ffd84a'; ctx.fillRect(it.x - 2, it.y - 4, 4, 5);
    if (!open && hovered) glowRing(it.x, it.y, 16, '#ffd84a', time);
    if (!open) { ctx.fillStyle = 'rgba(255,220,120,.6)'; ctx.fillRect(it.x - 1, it.y - 16 + b, 2, 3); }
  } else if (it.kind === 'weapon' || it.kind === 'shop') {
    if (it.kind === 'shop') {
      ctx.fillStyle = '#3a2f4a'; ctx.fillRect(it.x - 12, it.y + 2, 24, 10); ctx.fillStyle = '#5a4a70'; ctx.fillRect(it.x - 12, it.y + 2, 24, 3);
      ctx.font = '8px "Press Start 2P", monospace'; ctx.textAlign = 'center';
      ctx.save(); ctx.translate(it.x, it.y + 20); ctx.scale(0.6, 0.6);
      ctx.fillStyle = G.run.coins >= it.price ? '#ffd84a' : '#ff6a6a'; ctx.fillText(it.price + ' ●', 0, 0); ctx.restore();
    }
    const id = it.kind === 'weapon' ? it.id : it.item.type === 'weapon' ? it.item.id : null;
    if (id) {
      const r = WEAPONS[id].r;
      ctx.fillStyle = RARITY[r].color + '44'; ctx.beginPath(); ctx.ellipse(it.x, it.y + 6, 12, 4, 0, 0, TAU); ctx.fill();
      drawWeapon(id, it.x - 6, it.y - 2 + b, -0.5, 1);
      if (r >= 3) { ctx.fillStyle = RARITY[r].color; ctx.fillRect(it.x - 8 + Math.sin(time * 4) * 8, it.y - 10 + b, 2, 2); }
    } else if (it.item.type === 'heal') { heart(it.x, it.y - 2 + b, 1); }
    else { ctx.fillStyle = '#7ab8ff'; ctx.fillRect(it.x - 3, it.y - 6 + b, 6, 9); ctx.fillStyle = '#dff0ff'; ctx.fillRect(it.x - 1, it.y - 9 + b, 2, 3); }
    if (hovered) glowRing(it.x, it.y, 15, '#ffffff', time);
  } else if (it.kind === 'portal') {
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = `hsla(${(time * 80 + i * 40) % 360},90%,70%,${0.9 - i * 0.18})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(it.x, it.y, 14 - i * 3 + Math.sin(time * 4 + i) * 1.5, 18 - i * 3, 0, 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(200,180,255,.35)'; ctx.beginPath(); ctx.ellipse(it.x, it.y, 10, 14, 0, 0, TAU); ctx.fill();
    if (R() < 0.3) G.particles.push({ x: it.x + (R() - 0.5) * 20, y: it.y + 10, vx: 0, vy: -30, color: '#d0c0ff', t: 0, life: 0.6, size: 2 });
  } else if (it.kind === 'statue') {
    shadow(it.x, it.y + 10, 10);
    ctx.fillStyle = '#6a6a7a'; ctx.fillRect(it.x - 8, it.y - 2, 16, 12); ctx.fillStyle = '#9a9aaa'; ctx.fillRect(it.x - 6, it.y - 18, 12, 16);
    ctx.fillStyle = it.used ? '#555' : '#ffd84a'; ctx.fillRect(it.x - 3, it.y - 13, 2, 2); ctx.fillRect(it.x + 1, it.y - 13, 2, 2);
    if (!it.used && hovered) glowRing(it.x, it.y - 4, 18, '#ffd84a', time);
  } else if (it.kind === 'merchant') {
    shadow(it.x, it.y + 10, 9);
    drawSprite(sprite('kero', { s: '#7a5530', S: '#c08a4a', r: '#3a5a2a', R: '#7ab05a', o: '#2a1a10' }), it.x, it.y + Math.sin(time * 2), 24, true);
  }
}

function glowRing(x, y, r, color, time) {
  ctx.strokeStyle = color; ctx.globalAlpha = 0.5 + Math.sin(time * 6) * 0.3; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
}

function drawPlayer(time) {
  const p = G.player, hero = HEROES.find(h => h.id === p.hero);
  if (p.invul > 0 && p.dodgeT <= 0 && Math.floor(time * 14) % 2 === 0) return;
  const bob = p.moving ? Math.abs(Math.sin(p.walk)) * 2 : Math.sin(time * 3) * 0.5;
  const hop = p.dodgeT > 0 ? Math.sin((1 - p.dodgeT / 0.2) * Math.PI) * 6 : 0;
  shadow(p.x, p.y + 9, 7);
  if (p.dual > 0) { ctx.fillStyle = `rgba(255,120,150,${0.25 + Math.sin(time * 10) * 0.1})`; ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, TAU); ctx.fill(); }
  const behind = Math.sin(p.aim) < -0.3;
  const wid = p.weapons[p.slot];
  const handX = p.x + Math.cos(p.aim) * 7, handY = p.y + 3 - bob - hop + Math.sin(p.aim) * 4;
  const swing = p.swing > 0 ? (p.swing / 0.16 - 0.5) * 2.2 : 0;
  if (behind) drawWeapon(wid, handX, handY, p.aim, 1, swing);
  drawSprite(sprite('kero', hero.tint), p.x, p.y - 4 - bob - hop, 24, p.face < 0);
  if (!behind) drawWeapon(wid, handX, handY, p.aim, 1, swing);
}

function drawPet(a, time) {
  const y = a.y - 6 + Math.sin(a.bob * 5) * 2;
  shadow(a.x, a.y + 4, 5);
  ctx.save(); ctx.translate(Math.round(a.x), Math.round(y)); if (a.face < 0) ctx.scale(-1, 1);
  const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  if (a.pet === 'buho') {
    px(-5, -5, 10, 10, '#7a5530'); px(-4, -4, 8, 6, '#c08a4a'); px(-3, -3, 2, 2, '#ffe066'); px(1, -3, 2, 2, '#ffe066');
    px(-1, -1, 2, 2, '#e0a030'); px(-6, -1 + Math.round(Math.sin(time * 14)), 2, 4, '#5a3a20'); px(4, -1 + Math.round(Math.sin(time * 14)), 2, 4, '#5a3a20');
  } else {
    px(-6, -2, 10, 6, '#e07a2a'); px(2, -6, 6, 6, '#e07a2a'); px(3, -8, 2, 2, '#e07a2a'); px(6, -8, 2, 2, '#e07a2a');
    px(4, -4, 1, 1, '#000'); px(7, -3, 2, 2, '#fff'); px(-9, -3, 4, 3, '#ffd0a0'); px(-5, 4, 2, 2, '#5a2a10'); px(1, 4, 2, 2, '#5a2a10');
  }
  ctx.restore();
}

function drawTurret(a, time) {
  shadow(a.x, a.y + 6, 7);
  ctx.fillStyle = '#4a3a6a'; ctx.fillRect(a.x - 6, a.y - 4, 12, 10);
  ctx.fillStyle = '#b07ae4'; ctx.beginPath(); ctx.arc(a.x, a.y - 8, 5 + Math.sin(time * 8), 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(a.x - 1 + Math.cos(a.aim || 0) * 2, a.y - 9 + Math.sin(a.aim || 0) * 2, 2, 2);
  if (a.life < 2 && Math.floor(time * 8) % 2) { ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(a.x - 6, a.y - 13, 12, 19); }
}

function drawEnemy(e, time) {
  const tint = G.biome.tint;
  if (e.boss) return drawBoss(e, time);
  const bob = Math.abs(Math.sin(e.walk)) * 1.5;
  shadow(e.x, e.y + e.r - 1, e.r * 0.8);
  if (e.slowT > 0) { ctx.fillStyle = 'rgba(160,230,255,.35)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 3, 0, TAU); ctx.fill(); }
  if (e.elite) { ctx.fillStyle = e.elite === 'veloz' ? 'rgba(80,220,255,.35)' : e.elite === 'blindado' ? 'rgba(255,210,80,.4)' : 'rgba(255,80,60,.4)'; ctx.beginPath(); ctx.arc(e.x, e.y - 3, e.r + 4 + Math.sin(time * 6), 0, TAU); ctx.fill(); }
  if (e.ai === 'turret') {
    ctx.fillStyle = e.flash > 0 ? '#fff' : '#5a5060'; ctx.fillRect(e.x - 8, e.y - 14, 16, 22);
    ctx.fillStyle = e.flash > 0 ? '#fff' : '#7a7080'; ctx.fillRect(e.x - 8, e.y - 14, 16, 5);
    ctx.fillStyle = e.volleys > 0 ? '#ffe27a' : '#ff8a3d'; ctx.fillRect(e.x - 3, e.y - 6, 6, 4);
  } else {
    if (e.state === 'windup') { ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.dashA); ctx.fillStyle = 'rgba(255,70,70,.25)'; ctx.fillRect(0, -e.r, 150, e.r * 2); ctx.restore(); }
    const size = 24 * (e.r / 9) * (e.state === 'windup' ? 1 + Math.sin(time * 40) * 0.05 : 1);
    drawSprite(sprite(e.sprite, null, tint, e.flash > 0), e.x, e.y - 4 - bob, size, e.face < 0);
  }
  // barra de vida si está herido
  if (e.hp < e.maxHp) {
    const w = 16; ctx.fillStyle = '#200'; ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w, 2);
    ctx.fillStyle = e.elite ? '#ffd84a' : '#ff4d6a'; ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w * Math.max(0, e.hp / e.maxHp), 2);
  }
}

function drawBoss(b, time) {
  shadow(b.x, b.y + b.r - 2, b.r * 0.9);
  const alpha = b.phaseOut ? 0.25 : 1;
  const bob = Math.abs(Math.sin(b.walk)) * 2;
  if (b.phase === 2) { ctx.fillStyle = `rgba(255,60,60,${0.18 + Math.sin(time * 8) * 0.08})`; ctx.beginPath(); ctx.arc(b.x, b.y - 6, b.r + 8, 0, TAU); ctx.fill(); }
  drawSprite(sprite(b.sprite, null, b.color, b.flash > 0), b.x, b.y - 10 - bob, b.r * 2.6, b.face < 0, alpha);
}

function drawBullet(b, enemy) {
  const a = Math.atan2(b.vy, b.vx);
  if (enemy) {
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 1.5, 0, TAU); ctx.fill();
    return;
  }
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
  const c = b.color === 'chaos' ? '#fff' : b.color;
  switch (b.shot) {
    case 'arrow': ctx.fillStyle = '#c8a070'; ctx.fillRect(-7, -0.5, 10, 1.5); ctx.fillStyle = '#e8eef5'; ctx.fillRect(3, -1.5, 3, 3); ctx.fillStyle = '#fff'; ctx.fillRect(-8, -1.5, 2, 3); break;
    case 'bolt': ctx.fillStyle = '#8a8f99'; ctx.fillRect(-5, -1, 9, 2); ctx.fillStyle = '#fff'; ctx.fillRect(3, -1.5, 3, 3); break;
    case 'rock': ctx.fillStyle = '#9a9aa0'; ctx.fillRect(-2, -2, 4, 4); break;
    case 'pellet': ctx.fillStyle = '#ffd890'; ctx.fillRect(-2, -1.5, 4, 3); break;
    case 'spark': ctx.fillStyle = c; ctx.fillRect(-4, -1, 7, 2); ctx.fillStyle = '#fff'; ctx.fillRect(0, -1, 3, 2); break;
    case 'wave': ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.globalAlpha = 1 - b.t / b.life; ctx.beginPath(); ctx.arc(-6, 0, 10, -1.1, 1.1); ctx.stroke(); break;
    case 'star': ctx.rotate(b.t * 10); ctx.fillStyle = c; ctx.fillRect(-4, -1, 8, 2); ctx.fillRect(-1, -4, 2, 8); ctx.fillStyle = '#fff'; ctx.fillRect(-1, -1, 2, 2); break;
    case 'fire': ctx.fillStyle = '#ff7a2f'; ctx.fillRect(-8, -2, 12, 4); ctx.fillStyle = '#ffe27a'; ctx.fillRect(-2, -1.5, 6, 3); break;
    case 'big': ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(1, -1, 3, 0, TAU); ctx.fill(); break;
    default: ctx.fillStyle = c; ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.arc(0, 0, b.r + 2, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-1, -1, 2, 2);
  }
  if (b.crit) { ctx.fillStyle = '#ffe14d'; ctx.fillRect(-2, -2, 2, 2); }
  ctx.restore();
}

// Vista previa para tarjetas de héroes y armas en la interfaz.
export function paintHeroPreview(canvasEl, heroId) {
  const hero = HEROES.find(h => h.id === heroId);
  const c = canvasEl.getContext('2d'); c.imageSmoothingEnabled = false; c.clearRect(0, 0, canvasEl.width, canvasEl.height);
  const img = sprite('kero', hero.tint); if (img) c.drawImage(img, 0, 0, canvasEl.width, canvasEl.height);
}
export function paintWeaponIcon(canvasEl, id) {
  const c = canvasEl.getContext('2d');
  const prev = ctx; ctx = c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvasEl.width, canvasEl.height); c.imageSmoothingEnabled = false;
  if (id) drawWeapon(id, canvasEl.width / 2 - 14, canvasEl.height / 2 + 4, -0.55, 2.2);
  ctx = prev;
}
