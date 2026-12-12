// Arte de personajes y armas.
// Héroes: pixel art procedural con animación (pasos, respiración, capa, trenza, bufanda, sombrero).
// Armas: sprites de píxeles con contorno automático, brillo de runas y animación de ataque.
import { RUNES } from './data.js';

// ---------- Héroes ----------
// Origen: centro de los pies. Todo se dibuja mirando a la derecha y se refleja si face < 0.
export function drawHero(ctx, id, x, y, o = {}) {
  const face = o.face ?? 1, t = o.t ?? 0, moving = !!o.moving, walk = o.walk ?? 0;
  const step = moving ? Math.sin(walk) : 0;
  const bob = moving ? Math.abs(Math.sin(walk)) : (Math.sin(t * 2.4) * 0.5 + 0.5) * 0.6;
  const sway = Math.sin(t * 3 + walk * 0.5) * (moving ? 2 : 1);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y - bob));
  if (face < 0) ctx.scale(-1, 1);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  const p = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
  const legs = (pants, boot, spread = 3) => {
    const a = Math.round(step * 2);
    p(-spread - 1 + a, -5, 3, 5, pants); p(-spread - 1 + a, -2, 4, 2, boot);
    p(spread - 2 - a, -5, 3, 5, pants); p(spread - 2 - a, -2, 4, 2, boot);
  };
  if (id === 'arden') {
    // capa corta
    p(-7 - Math.round(sway * 0.5), -15, 4, 11, '#1d3d6e'); p(-6 - Math.round(sway), -6, 3, 3, '#1d3d6e');
    legs('#7d8899', '#2b3040');
    // torso con armadura y tabardo
    p(-5, -14, 11, 10, '#c9d3df'); p(3, -14, 3, 10, '#8a97a8'); p(-5, -5, 11, 1, '#8a97a8');
    p(-2, -13, 5, 9, '#2f5fa8'); p(-2, -13, 1, 9, '#e0c060'); p(2, -13, 1, 9, '#e0c060');
    p(-5, -7, 11, 2, '#5a3a20'); p(0, -7, 2, 2, '#f0c860');
    // hombreras
    p(-7, -15, 4, 3, '#dfe7f0'); p(4, -15, 4, 3, '#dfe7f0'); p(-7, -13, 4, 1, '#8a97a8'); p(4, -13, 4, 1, '#8a97a8');
    // yelmo
    p(-5, -25, 10, 10, '#b8c4d0'); p(-4, -26, 8, 1, '#b8c4d0'); p(-4, -25, 6, 2, '#eef3f8');
    p(-5, -17, 10, 2, '#8a97a8'); p(0, -21, 6, 2, '#141826'); p(1, -18, 1, 1, '#141826'); p(3, -18, 1, 1, '#141826');
    p(4, -24, 1, 8, '#8a97a8');
    // penacho rojo que se mece
    const pl = Math.round(sway);
    p(-2, -29, 4, 3, '#d94a5a'); p(-5 - pl, -28, 4, 3, '#d94a5a'); p(-8 - pl, -26, 4, 3, '#a8323f'); p(-9 - pl * 2, -24, 3, 2, '#a8323f');
    p(-1, -29, 2, 1, '#ff8a96');
  } else if (id === 'salome') {
    // capa larga verde que se abre al caminar
    const fl = Math.round(sway);
    p(-7 - fl, -16, 5, 15, '#2c5a36'); p(-8 - fl * 2, -6, 4, 5, '#2c5a36'); p(-6 - fl, -16, 2, 14, '#3f7a4a');
    // carcaj con flechas
    p(-7, -21, 3, 11, '#7a4a28'); p(-7, -21, 3, 1, '#a8703a'); p(-7, -24, 1, 3, '#efe6d0'); p(-5, -25, 1, 4, '#efe6d0'); p(-6, -23, 1, 2, '#d6334a');
    legs('#2c4a30', '#5a3a24', 3);
    // túnica
    p(-4, -14, 9, 10, '#c8a070'); p(3, -14, 2, 10, '#a07c50'); p(-4, -7, 9, 2, '#5a3a20'); p(4, -8, 3, 4, '#7a4a28');
    p(-1, -14, 3, 2, '#e7c27a'); // broche de hoja
    // trenza cobriza (se balancea)
    const br = Math.round(Math.sin(t * 3.4 + walk * 0.6) * (moving ? 2.5 : 1));
    p(-6, -19, 3, 3, '#c0603a'); p(-8 + br, -16, 3, 3, '#c0603a'); p(-9 + br, -13, 3, 3, '#a84e2c'); p(-10 + br * 2, -10, 3, 3, '#c0603a'); p(-10 + br * 2, -8, 3, 1, '#e7c27a');
    // capucha y cara
    p(-5, -26, 10, 11, '#3f7a4a'); p(-6, -24, 2, 8, '#2c5a36'); p(-5, -27, 8, 1, '#3f7a4a');
    p(0, -23, 5, 7, '#f1c9a5'); p(0, -23, 5, 2, '#c0603a'); p(3, -20, 1, 2, '#2a1a14'); p(4, -17, 1, 1, '#d98a7a');
    p(-1, -24, 2, 9, '#2c5a36');
  } else if (id === 'ethan') {
    // túnica larga hasta los pies
    const a = Math.round(step * 1.5);
    p(-3 + a, -2, 3, 2, '#2b2440'); p(1 - a, -2, 3, 2, '#2b2440');
    p(-6, -14, 12, 12, '#3a2f8a'); p(-7, -6, 14, 5, '#3a2f8a'); p(3, -14, 3, 13, '#2a2066');
    p(-7, -2, 14, 1, '#e0c060'); p(0, -14, 1, 12, '#e0c060');
    p(-6, -9, 12, 1, '#2a2066');
    // mangas anchas
    p(4, -13, 4, 6, '#4a3fa8'); p(5, -8, 3, 1, '#e0c060');
    // cara, pelo y gafas redondas
    p(-4, -21, 9, 7, '#f1c9a5'); p(-5, -21, 2, 5, '#6b4423'); p(-4, -22, 9, 2, '#6b4423');
    p(1, -19, 3, 3, '#bfe9ff'); p(1, -19, 3, 1, '#e0c060'); p(4, -18, 1, 1, '#e0c060'); p(2, -18, 1, 1, '#22304a');
    p(2, -15, 2, 1, '#c98a6a');
    // sombrero puntiagudo con la punta doblada
    const tip = Math.round(sway * 0.8);
    p(-8, -23, 17, 2, '#2a2066'); p(-6, -24, 13, 1, '#3a2f8a');
    p(-5, -28, 10, 4, '#3a2f8a'); p(-5, -26, 10, 1, '#e0c060'); p(-1, -27, 2, 2, '#fff27a');
    p(-4, -32, 8, 4, '#3a2f8a'); p(-3, -35, 6, 3, '#3a2f8a'); p(-3 - tip, -37, 4, 2, '#3a2f8a'); p(-5 - tip * 2, -38, 3, 2, '#2a2066');
    p(1, -33, 2, 5, '#4a3fa8');
  } else if (id === 'hayley') {
    // bufanda carmesí con dos colas que ondean
    const len = moving ? 6 : 4;
    for (let k = 0; k < len; k++) {
      const wv = Math.round(Math.sin(t * 8 - k * 0.9) * (1 + k * 0.4));
      p(-4 - k * 2, -17 + wv + Math.floor(k / 2), 3, 2, k % 2 ? '#a82236' : '#d6334a');
      if (k < len - 1) p(-4 - k * 2, -14 + Math.round(Math.sin(t * 7 - k) * (0.6 + k * 0.4)) + k, 2, 2, '#a82236');
    }
    legs('#2a2d3a', '#14161e', 2);
    // cuerpo de cuero ajustado
    p(-4, -14, 8, 9, '#2a2d3a'); p(2, -14, 2, 9, '#1c1e28'); p(-4, -7, 8, 1, '#7a4a28'); p(-3, -7, 1, 4, '#9aa8c0');
    p(3, -12, 3, 2, '#454a5e');
    // bufanda en el cuello que tapa la boca
    p(-4, -17, 9, 3, '#d6334a'); p(-4, -15, 9, 1, '#a82236');
    // cara y pelo blanco de punta
    p(-3, -22, 8, 5, '#f1c9a5'); p(2, -20, 2, 1, '#ff5a8a'); p(2, -21, 2, 1, '#1a1220');
    p(-4, -26, 9, 4, '#e8e6f0'); p(-5, -24, 2, 5, '#e8e6f0'); p(3, -23, 3, 2, '#e8e6f0'); p(4, -22, 2, 2, '#b0aec0');
    p(-5, -27, 2, 2, '#e8e6f0'); p(-1, -28, 2, 2, '#e8e6f0'); p(2, -27, 2, 1, '#e8e6f0'); p(-7, -25, 2, 2, '#b0aec0');
  }
  ctx.restore();
}

// ---------- Armas ----------
const PAL = {
  w: '#ffffff', s: '#c8d2de', S: '#7d8899', d: '#4a5262', g: '#f0c860', G: '#a87c2a', b: '#9a6a3a', B: '#5e3c1e',
  l: '#6b3f2a', r: '#d6334a', R: '#8a1f2e', c: '#bff2ff', C: '#3fb0e0', p: '#c9a0ff', P: '#6a3ab8', o: '#ffb340', O: '#e0662a',
  y: '#fff27a', e: '#7ec850', f: '#efe6d0', k: '#3a3f4a', K: '#77808f', m: '#e8f0ff', M: '#9aa8c0'
};
// [filas, pivoteX, pivoteY] — dibujadas apuntando a la derecha.
const ART = {
  espada: [['....g...............', '....gwwwwwwwwwwwww..', 'Glllrssssssssssssssw', '....gSSSSSSSSSSSSS..', '....g...............'], 2, 2],
  dagas: [['...g.........', '...gwwwwww...', 'RrrRsssssssw.', '...gSSSSSS...', '...g.........'], 2, 2],
  arco: [['...g...', 'f..bb..', 'f...bb.', 'f...eb.', 'f....bB', 'f....bB', 'f....bB', 'f....b.', 'f...ll.', 'f...ll.', 'f...ll.', 'f....b.', 'f....bB', 'f....bB', 'f....bB', 'f...eb.', 'f...bb.', 'f..bb..', '...g...'], 4, 9],
  baston: [['.................cc...', '...............gcwcc..', '..............gccwccc.', 'GbbbbbbbbbbbbbbgCccccc', '..............gcccccC.', '...............gcCcc..', '.................cc...'], 4, 3],
  honda: [['........bb..', '.......bB.f.', '......bB..f.', 'lllllbB...kK', 'lllllbB...KK', '......bB..f.', '.......bB.f.', '........bb..'], 2, 3],
  lanza: [['.....................s......', '....................gsww....', 'BbbbbbbbbbbbbbbbbbbgsssssswK', '..................rrgSSS....', '..................rR........'], 6, 2],
  martillo: [['............kKKKKk', '............KKsKKK', '............KKKKKK', '...........gKKKKKK', '...........gKKKKKk', 'BbbbbbbbbbbgKKyKKk', '...........gKKKKKk', '...........gKKKKKK', '............KKKKKK', '............KKsKKk', '............kkkkkk'], 3, 5],
  ballesta: [['............S....', '...........fS....', '..........f.S....', '.........f..S....', '........f...S....', '....bbbbbbbbSswww', 'BBbbbbbbbbbbSbbb.', '..ll.....f..S....', '..ll......f.S....', '...........fS....', '............S....'], 3, 6],
  escarcha: [['...............c....', '..............cwc...', '.............cwcCc..', '............McwcCCc.', 'lllMMMMMMMMMMcccCCCc', '............McCCCc..', '.............cCCc...', '..............cC....', '...............c....'], 3, 4],
  farol: [['...........ddd....', '..........d...d...', '...........ddd....', '..........dGGGd...', '..........dyoyd...', 'Bbbbbbbbbbdoyod...', '..........dyoyd...', '..........dGGGd...', '...........ddd....'], 3, 5],
  tomo: [['..gPPPPPPPPg', '..PffffffffP', '..PfpffffpfP', '..PffppppffP', 'llPffffffffP', 'llPffpffpffP', '..PffppppffP', '..PffffffffP', '..gPPPPPPPPg'], 1, 4],
  solar: [['................y.....', '..............y.ooo.y.', '...............oyyyo..', '..............oyywyyo.', '..............oyyyyyo.', 'BllGGGGGGGGGGgoyywyyoy', '..............oyyyyyo.', '...............oyyyo..', '..............y.ooo.y.', '................y.....'], 3, 5],
  hoz: [['......PPPPPPPP........', '....PPpppppppPPP......', '...Ppp.........PPP....', '..Pp.............PP...', '..P...............dd..', '...................dd.', '...................dd.', '...................dd.', '...................dd.', '..................gdd.', 'BlllBBBBBBBBBBBBBBgGdd'], 3, 10],
  plata: [['..yy...', 'f..mm..', 'f...mm.', 'f....mM', 'f....mM', 'f....mM', 'f....mM', 'f....m.', 'f...pp.', 'f...pp.', 'f...pp.', 'f...pp.', 'f....m.', 'f....mM', 'f....mM', 'f....mM', 'f....mM', 'f...mm.', 'f..mm..', '..yy...'], 4, 10]
};
const cache = new Map();

function weaponCanvas(id, silhouette = null) {
  const key = id + '|' + (silhouette || '');
  if (cache.has(key)) return cache.get(key);
  const [rows] = ART[id] || ART.espada;
  const h = rows.length, w = rows[0].length;
  const c = document.createElement('canvas'); c.width = w + 2; c.height = h + 2;
  const x = c.getContext('2d');
  const solid = (i, j) => j >= 0 && j < h && i >= 0 && i < w && rows[j][i] !== '.' && rows[j][i] !== ' ';
  for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) {
    if (solid(i, j)) { x.fillStyle = silhouette || PAL[rows[j][i]] || '#f0f'; x.fillRect(i + 1, j + 1, 1, 1); }
    else if (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)) { x.fillStyle = silhouette || '#120e18'; x.fillRect(i + 1, j + 1, 1, 1); }
  }
  cache.set(key, c);
  return c;
}

// angle: dirección de apuntado. o.swing: rotación extra del golpe. o.thrust: avance. o.runes: lista de runas.
export function drawWeaponArt(ctx, id, x, y, angle, o = {}) {
  const art = ART[id] || ART.espada, img = weaponCanvas(id);
  const scale = o.scale ?? 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + (o.swing || 0));
  if (Math.cos(angle) < 0) ctx.scale(1, -1);
  ctx.scale(scale, scale);
  ctx.translate((o.thrust || 0) - (o.recoil || 0), 0);
  const px = -art[1] - 1, py = -art[2] - 1;
  if (o.runes?.length) {
    // Aura de runas: contorno de color que late.
    const col = RUNES[o.runes[Math.floor((o.t || 0) * 1.5) % o.runes.length]].color;
    const glow = weaponCanvas(id, col);
    ctx.globalAlpha = 0.55 + Math.sin((o.t || 0) * 6) * 0.25;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.drawImage(glow, px + dx, py + dy);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(img, px, py);
  if (o.nocked) { // flecha preparada en el arco
    ctx.fillStyle = '#c8a070'; ctx.fillRect(px + 1, -1, 12, 1);
    ctx.fillStyle = '#e8eef5'; ctx.fillRect(px + 12, -2, 3, 3);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(px, -2, 2, 3);
  }
  ctx.restore();
}

export function weaponSize(id) { const a = ART[id] || ART.espada; return [a[0][0].length, a[0].length]; }
