// Arte de personajes y armas.
// Héroes: animales chibi de píxeles con contorno, animados (pasos, respiración, capa, cola, bufanda).
// Armas: sprites de píxeles con contorno automático, brillo de runas y animación de ataque.
import { RUNES } from './data.js';

// ---------- Héroes ----------
// Estilo del modo clásico: figuras chibi de píxeles con contorno oscuro de 1 px.
// Cada héroe es un animal distinto: Arden carnero, Salomé nutria, Ethan búho y Hayley ornitorrinco.
// Origen: centro de los pies. Todo se dibuja mirando a la derecha y se refleja si face < 0.
const OUTLINE = '#120e18';
let heroBuf = null, heroSil = null, heroOut = null;
const BW = 48, BH = 48, OX = 24, OY = 44;
function heroCanvases() {
  if (!heroBuf) {
    const mk = () => { const c = document.createElement('canvas'); c.width = BW; c.height = BH; return c; };
    heroBuf = mk(); heroSil = mk(); heroOut = mk();
  }
}

export function drawHero(ctx, id, x, y, o = {}) {
  heroCanvases();
  const face = o.face ?? 1, t = o.t ?? 0, moving = !!o.moving, walk = o.walk ?? 0;
  const step = moving ? Math.sin(walk) : 0;
  const bob = moving ? Math.abs(Math.sin(walk)) : (Math.sin(t * 2.4) * 0.5 + 0.5) * 0.6;
  const sway = Math.sin(t * 3 + walk * 0.5) * (moving ? 2 : 1);
  const b = heroBuf.getContext('2d');
  b.setTransform(1, 0, 0, 1, 0, 0); b.clearRect(0, 0, BW, BH);
  b.translate(OX, OY);
  paintHero(b, id, { t, moving, walk, step, sway });
  // Contorno: silueta oscura desplazada 1 px en cada dirección, debajo del dibujo.
  const s = heroSil.getContext('2d');
  s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, BW, BH); s.drawImage(heroBuf, 0, 0);
  s.globalCompositeOperation = 'source-in'; s.fillStyle = OUTLINE; s.fillRect(0, 0, BW, BH);
  s.globalCompositeOperation = 'source-over';
  const out = heroOut.getContext('2d');
  out.clearRect(0, 0, BW, BH);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) out.drawImage(heroSil, dx, dy);
  out.drawImage(heroBuf, 0, 0);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y - bob));
  if (face < 0) ctx.scale(-1, 1);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  ctx.drawImage(heroOut, -OX, -OY);
  ctx.restore();
}

function paintHero(ctx, id, { t, moving, walk, step, sway }) {
  const p = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
  const s1 = Math.round(sway * 0.5), s2 = Math.round(sway);
  const legs = (leg, foot, spread = 3) => {
    const a = Math.round(step * 2);
    p(-spread - 1 + a, -5, 3, 5, leg); p(-spread - 1 + a, -2, 4, 2, foot);
    p(spread - 2 - a, -5, 3, 5, leg); p(spread - 2 - a, -2, 4, 2, foot);
  };

  if (id === 'arden') {
    // Carnero caballero: lana color crema, cara negra, cuernos en espiral, capa roja, escudo con emblema.
    const W = '#f4e2bb', Ws = '#d4b283', Wh = '#fff7e4', F = '#2b2631', H = '#b07a43', Hd = '#71472a', Hl = '#dcaa6c';
    const R = '#c62f3d', Rd = '#8a1f2e', L = '#6b4423', Gd = '#e8b84a', A = '#3b3656';
    p(-8 - s1, -15, 4, 10, Rd); p(-7 - s1, -15, 2, 9, R); p(-9 - s2, -7, 4, 3, Rd);
    legs(F, L, 3);
    p(-5, -13, 10, 9, W); p(-6, -8, 12, 4, W); p(-6, -5, 3, 1, Ws); p(-1, -5, 3, 1, Ws); p(3, -5, 3, 1, Ws);
    p(-4, -13, 8, 4, A); p(-4, -13, 8, 1, '#5a5480');
    p(-5, -9, 10, 2, L); p(-1, -9, 3, 2, Gd); p(0, -9, 1, 1, L);
    p(-7, -13, 3, 4, A); p(-7, -13, 3, 1, Gd);
    // escudo
    p(3, -14, 7, 7, Gd); p(4, -7, 5, 2, Gd); p(5, -5, 3, 1, Gd);
    p(4, -13, 5, 6, '#2e2a44'); p(5, -7, 3, 1, '#2e2a44');
    p(5, -12, 1, 2, Gd); p(7, -12, 1, 2, Gd); p(6, -11, 1, 3, Gd);
    // bufanda
    p(-5, -16, 11, 3, R); p(-5, -14, 11, 1, Rd); p(-8 - s2, -15, 3, 2, R);
    // cabeza de lana
    p(-6, -28, 12, 12, W); p(-7, -26, 14, 8, W); p(-5, -29, 10, 1, W); p(-3, -30, 5, 1, W);
    p(-4, -29, 3, 1, Wh); p(1, -28, 3, 1, Wh); p(-6, -26, 2, 1, Wh);
    p(-6, -17, 12, 1, Ws); p(-7, -19, 2, 2, Ws);
    // cara negra y hocico
    p(1, -24, 7, 7, F); p(2, -25, 5, 1, F); p(7, -22, 2, 4, F); p(8, -21, 1, 1, '#4a4252');
    p(0, -26, 6, 2, W); p(2, -27, 3, 1, Wh);
    p(4, -23, 2, 3, '#5ab8ff'); p(4, -23, 1, 1, '#ffffff'); p(5, -21, 1, 1, '#1a3a6a');
    p(6, -18, 2, 1, '#4a4252');
    // cuerno en espiral
    p(-3, -28, 4, 2, H); p(-3, -28, 3, 1, Hl);
    p(-6, -26, 6, 8, H); p(-7, -24, 1, 4, H); p(-5, -26, 4, 1, Hl); p(-7, -23, 1, 2, Hl);
    p(-4, -24, 2, 4, Hd); p(-3, -23, 1, 2, '#4a2c18'); p(-6, -19, 5, 1, Hd); p(-1, -21, 1, 2, Hd);
  } else if (id === 'salome') {
    // Nutria exploradora: capucha blanca con ribete dorado, hoja y flor, cola larga, carcaj.
    const Fu = '#7a4a2e', Fd = '#53301d', Mz = '#e9d2b0', Ho = '#efe6d2', Hs = '#c9bb9b', Gd = '#e0b04a';
    const Bl = '#3f78b8', Lf = '#4f9a4e';
    // cola
    p(-8, -8, 3, 4, Fu); p(-11 - s1, -7, 4, 3, Fu); p(-14 - s2, -6, 4, 2, Fd); p(-11 - s1, -7, 4, 1, '#94603c');
    // carcaj
    p(-7, -21, 3, 10, '#6b4423'); p(-7, -21, 3, 1, '#8a5a30');
    p(-7, -24, 1, 3, '#efe6d0'); p(-5, -25, 1, 4, '#efe6d0'); p(-6, -23, 1, 2, '#d6334a');
    legs(Fd, '#3a2216', 3);
    // túnica
    p(-5, -14, 10, 10, Ho); p(-6, -7, 12, 3, Ho); p(-6, -7, 2, 3, Hs);
    p(-1, -14, 3, 10, Bl); p(0, -14, 1, 10, '#7fb3e6');
    p(-6, -4, 12, 1, Gd); p(-5, -10, 10, 1, '#6b4423'); p(0, -10, 1, 1, Gd);
    // morral con frasco
    p(-6, -9, 4, 4, '#6b4423'); p(-6, -9, 4, 1, '#8a5a30'); p(-5, -11, 1, 2, '#7fd8ff');
    p(4, -12, 2, 3, Fu);
    // capucha
    p(-6, -28, 12, 13, Ho); p(-7, -26, 2, 10, Hs); p(-5, -29, 9, 1, Ho);
    p(-6, -17, 12, 2, Ho); p(-6, -17, 12, 1, Hs);
    // cara
    p(0, -26, 7, 9, Fu); p(2, -21, 6, 4, Mz); p(7, -21, 1, 2, '#2a1a14');
    p(4, -24, 2, 2, '#2f6fb0'); p(4, -24, 1, 1, '#ffffff'); p(3, -25, 3, 1, Fd);
    p(5, -18, 2, 1, Fd); p(8, -19, 1, 1, Mz);
    // ribete dorado y broche
    p(0, -27, 7, 1, Gd); p(-1, -26, 1, 10, Gd); p(0, -16, 2, 2, Bl);
    // hoja, pluma azul y flor
    p(-6, -28, 3, 2, Lf); p(-7, -27, 2, 2, '#2f6a3a'); p(-8, -25, 2, 3, Bl);
    p(-4, -30, 2, 2, '#fff2d0'); p(-4, -29, 1, 1, Gd);
  } else if (id === 'ethan') {
    // Búho hechicero: capucha morada con luna dorada, penachos de plumas, ojos amarillos, bufanda con gema.
    const Fd = '#3b2f3f', Fm = '#5a4a5e', Fl = '#d9cfc0', Hd = '#2e2438', Hs = '#1f1828', Gd = '#e0b04a';
    const Ey = '#ffc23a', Sc = '#7a2140', Pn = '#6b4ea8';
    // capa de plumas
    p(-9 - s1, -16, 5, 12, Fd); p(-8 - s1, -15, 2, 10, Fm); p(-10 - s2, -6, 3, 3, Fd); p(-8 - s1, -4, 2, 2, Fd);
    legs('#4a3a4e', '#c08a3a', 3);
    // túnica
    p(-5, -14, 11, 11, Hd); p(-6, -6, 13, 4, Hd); p(0, -12, 3, 9, Pn); p(1, -12, 1, 9, '#8a6cd0');
    p(-6, -3, 13, 1, Gd); p(-1, -14, 1, 11, Gd);
    // ala delantera
    p(4, -13, 4, 7, Fm); p(5, -7, 3, 1, Fd); p(4, -13, 1, 6, Fd);
    // bufanda con gema
    p(-5, -17, 11, 3, Sc); p(-5, -15, 11, 1, '#5a1830'); p(0, -16, 2, 2, '#a060ff'); p(0, -16, 1, 1, '#e0c8ff');
    // penachos de plumas
    p(-7, -30, 3, 2, Fd); p(-9, -31, 3, 1, Fd); p(-6, -30, 1, 1, Fm);
    p(4, -30, 3, 2, Fd); p(6, -31, 3, 1, Fd); p(5, -30, 1, 1, Fm);
    // capucha
    p(-6, -28, 12, 12, Hd); p(-7, -26, 14, 9, Hd); p(-7, -26, 3, 9, Hs);
    // disco facial grande, dos ojos redondos y pico
    p(-1, -26, 9, 9, Fl); p(0, -27, 7, 1, Fl); p(0, -17, 7, 1, '#b8ad9c');
    p(0, -24, 3, 3, Ey); p(1, -23, 1, 1, '#2a1a14'); p(4, -24, 3, 3, Ey); p(5, -23, 1, 1, '#2a1a14');
    p(0, -25, 3, 1, Hs); p(4, -25, 3, 1, Hs);
    p(3, -21, 1, 3, '#c08a3a'); p(3, -21, 1, 1, '#e8b860');
    // luna dorada y ribete
    p(-4, -27, 2, 1, Gd); p(-5, -26, 1, 2, Gd); p(-4, -24, 2, 1, Gd);
    p(-1, -28, 9, 1, Gd);
  } else if (id === 'hayley') {
    // Ornitorrinco pícara: capucha negra puntiaguda, pico de pato, cola plana, bufanda roja que ondea.
    const Fu = '#6e4426', Fd = '#4a2c18', Ho = '#26232e', Gd = '#d9a441', Bi = '#3c3e48', Bl = '#5c5f6c';
    const Co = '#5a3820';
    // cola plana con cuadrícula
    const ts = Math.round(Math.sin(t * 2 + walk * 0.5) * (moving ? 1 : 0.5));
    p(-12, -10 + ts, 6, 6, '#5a3420'); p(-11, -11 + ts, 4, 8, '#5a3420');
    p(-11, -9 + ts, 1, 1, '#3e2414'); p(-9, -9 + ts, 1, 1, '#3e2414'); p(-10, -7 + ts, 1, 1, '#3e2414'); p(-8, -7 + ts, 1, 1, '#3e2414'); p(-11, -5 + ts, 1, 1, '#3e2414'); p(-9, -5 + ts, 1, 1, '#3e2414');
    // colas de la bufanda
    const len = moving ? 6 : 4;
    for (let k = 0; k < len; k++) {
      const wv = Math.round(Math.sin(t * 8 - k * 0.9) * (1 + k * 0.4));
      p(-4 - k * 2, -17 + wv + Math.floor(k / 2), 3, 2, k % 2 ? '#a82236' : '#d6334a');
    }
    legs(Fd, '#2a1d16', 2);
    // abrigo de cuero
    p(-5, -14, 10, 10, Co); p(-6, -7, 12, 4, Co); p(2, -14, 3, 10, '#45291a');
    p(-5, -10, 10, 2, '#3a2414'); p(-1, -10, 2, 2, Gd); p(-4, -8, 2, 2, '#7a4e2c'); p(2, -8, 2, 2, '#7a4e2c');
    p(-6, -4, 12, 1, Gd); p(-1, -14, 1, 4, Gd);
    // bufanda en el cuello
    p(-4, -17, 9, 3, '#d6334a'); p(-4, -15, 9, 1, '#a82236');
    // capucha puntiaguda
    p(-6, -27, 11, 11, Ho); p(-5, -29, 8, 2, Ho); p(-4, -31, 5, 2, Ho); p(-5, -32, 3, 1, Ho); p(-7, -24, 2, 6, '#1a1820');
    p(-4, -26, 2, 1, Gd); p(-4, -25, 1, 2, Gd); p(-3, -24, 2, 1, Gd);
    // cara, ojo y pico
    p(0, -25, 6, 8, Fu); p(0, -26, 6, 1, Gd); p(-1, -25, 1, 8, Gd);
    p(3, -23, 2, 2, '#2fc6c0'); p(3, -23, 1, 1, '#ffffff'); p(2, -24, 3, 1, Fd);
    p(5, -21, 6, 3, Bi); p(10, -20, 1, 2, Bi); p(5, -21, 6, 1, Bl); p(8, -21, 1, 1, Ho); p(6, -19, 4, 1, '#2a2c34');
  }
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
