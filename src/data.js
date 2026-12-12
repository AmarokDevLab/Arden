// Datos de «Arden: El Laberinto Vivo»: héroes, armas, runas, bendiciones, monstruos y biomas.

// Cada héroe tiene una silueta, una habilidad del laberinto y un rasgo pasivo propio.
export const HEROES = [
  { id: 'arden', name: 'Arden', role: 'Carnero caballero', hearts: 4, light: 100, speed: 112, weapon: 'espada', cost: 0,
    skill: { id: 'torbellino', name: 'Torbellino', desc: 'Gira la espada: daña todo alrededor y destruye las balas cercanas.', cd: 7 },
    passive: { id: 'egida', name: 'Égida', desc: 'Empieza cada piso con un escudo.' },
    colors: ['#f4e2bb', '#c62f3d', '#e8b84a'] },
  { id: 'salome', name: 'Salomé', role: 'Nutria exploradora', hearts: 3, light: 110, speed: 124, weapon: 'arco', cost: 40,
    skill: { id: 'eco', name: 'Eco', desc: 'Revela el laberinto alrededor y marca las llaves y reliquias cercanas.', cd: 14 },
    passive: { id: 'vista', name: 'Vista lejana', desc: 'Ve y descubre el mapa desde más lejos.' },
    colors: ['#efe6d2', '#3f78b8', '#e0b04a'] },
  { id: 'ethan', name: 'Ethan', role: 'Búho hechicero', hearts: 3, light: 140, speed: 108, weapon: 'baston', cost: 80,
    skill: { id: 'etereo', name: 'Paso etéreo', desc: 'Atraviesa el muro que tienes delante (o avanza 3 casillas).', cd: 6 },
    passive: { id: 'llama', name: 'Llama interior', desc: 'Su farol se recarga solo poco a poco.' },
    colors: ['#2e2438', '#a060ff', '#ffc23a'] },
  { id: 'hayley', name: 'Hayley', role: 'Ornitorrinco pícara', hearts: 3, light: 100, speed: 134, weapon: 'dagas', cost: 120,
    skill: { id: 'senuelo', name: 'Señuelo', desc: 'Deja una copia que atrae a los monstruos y explota; te vuelves invisible un momento.', cd: 10 },
    passive: { id: 'sombra', name: 'Sombra', desc: 'Esquiva más a menudo y los monstruos la detectan más tarde.' },
    colors: ['#2a2d3a', '#d6334a', '#e8e6f0'] }
];

// Armas: kind melee|ranged. light = luz que gasta cada ataque. tier I–III.
export const WEAPONS = {
  espada:  { name: 'Espada de Arden', tier: 1, kind: 'melee', dmg: 5, rate: 0.34, range: 38, arc: 2.0, light: 0 },
  arco:    { name: 'Arco de Salomé', tier: 1, kind: 'ranged', dmg: 3, rate: 0.3, speed: 390, light: 0, shot: 'arrow' },
  baston:  { name: 'Bastón de Ethan', tier: 1, kind: 'ranged', dmg: 4, rate: 0.36, speed: 300, light: 1, shot: 'orb', color: '#7fd8ff' },
  dagas:   { name: 'Dagas de Hayley', tier: 1, kind: 'melee', dmg: 3, rate: 0.16, range: 28, arc: 1.5, light: 0 },
  honda:   { name: 'Honda del pastor', tier: 1, kind: 'ranged', dmg: 2, rate: 0.36, speed: 310, bullets: 3, spread: 0.3, light: 0, shot: 'rock' },
  lanza:   { name: 'Lanza de la guardia', tier: 2, kind: 'melee', dmg: 7, rate: 0.4, range: 58, arc: 0.7, light: 0 },
  martillo:{ name: 'Martillo de piedra', tier: 2, kind: 'melee', dmg: 11, rate: 0.62, range: 40, arc: 2.4, light: 0, quake: true },
  ballesta:{ name: 'Ballesta del vigía', tier: 2, kind: 'ranged', dmg: 8, rate: 0.5, speed: 480, pierce: 1, light: 1, shot: 'bolt' },
  escarcha:{ name: 'Cetro de escarcha', tier: 2, kind: 'ranged', dmg: 4, rate: 0.34, speed: 320, light: 2, shot: 'shard', color: '#a8f0ff', slow: 1.5 },
  farol:   { name: 'Farol de guerra', tier: 2, kind: 'melee', dmg: 6, rate: 0.42, range: 42, arc: 2.2, light: 0, glow: 2.5 },
  tomo:    { name: 'Tomo de ecos', tier: 3, kind: 'ranged', dmg: 4, rate: 0.2, speed: 340, light: 2, shot: 'echo', color: '#c9a0ff', bounce: 2 },
  solar:   { name: 'Cetro solar', tier: 3, kind: 'ranged', dmg: 14, rate: 0.85, speed: 280, light: 5, shot: 'sun', color: '#ffb340', explode: 56 },
  hoz:     { name: 'Hoz de las sombras', tier: 3, kind: 'melee', dmg: 12, rate: 0.5, range: 52, arc: 3.4, light: 2, wave: true },
  plata:   { name: 'Arco de plata lunar', tier: 3, kind: 'ranged', dmg: 6, rate: 0.26, speed: 520, pierce: 2, bullets: 2, spread: 0.12, light: 1, shot: 'moon' }
};
export const TIER = ['', 'I', 'II', 'III'];

// Runas: se graban en el arma en mano (máximo 3). Se pierden si cambias de arma.
export const RUNES = {
  fuego:    { name: 'Runa de fuego', color: '#ff7a2f', desc: 'Los impactos explotan en llamas.' },
  escarcha: { name: 'Runa de escarcha', color: '#9fe8ff', desc: 'Ralentiza a los monstruos alcanzados.' },
  eco:      { name: 'Runa de eco', color: '#c9a0ff', desc: 'Los proyectiles rebotan; los cortes lanzan una onda.' },
  tormenta: { name: 'Runa de tormenta', color: '#ffe066', desc: '+1 proyectil, o cortes más amplios.' },
  filo:     { name: 'Runa del filo', color: '#ff5a6a', desc: '+35 % de daño.' },
  vigilia:  { name: 'Runa de vigilia', color: '#fff1b0', desc: 'Gasta menos luz y los monstruos sueltan más.' },
  presteza: { name: 'Runa de presteza', color: '#7ef0a0', desc: 'Ataques un 20 % más rápidos.' }
};
export const MAX_RUNES = 3;

// Bendiciones: tras vencer a un guardián (una de tres).
export const BLESSINGS = [
  { id: 'corazon', name: 'Corazón de roble', desc: '+1 corazón máximo y te cura por completo.' },
  { id: 'farol', name: 'Farol eterno', desc: '+40 de luz máxima y la rellena.' },
  { id: 'cartografo', name: 'Cartógrafo', desc: 'Descubres el mapa desde más lejos y ves las llaves en él.' },
  { id: 'pies', name: 'Pies de viento', desc: '+15 % de velocidad y esquiva más rápida.' },
  { id: 'paciencia', name: 'Paciencia', desc: 'La habilidad se recarga un 30 % más rápido.' },
  { id: 'escudo', name: 'Égida de piedra', desc: 'Empiezas cada piso con un escudo más.' }
];

// Monstruos del modo clásico con sus reglas.
export const MONSTERS = {
  cazador:  { name: 'Cazador', sprite: 'hunter', hp: 7, speed: 70, ai: 'chase', r: 8, sight: 7 },
  guardian: { name: 'Guardián', sprite: 'patrol', hp: 12, speed: 44, ai: 'guard', r: 9, sight: 6 },     // escudo frontal
  espectro: { name: 'Espectro', sprite: 'stalker', hp: 8, speed: 40, ai: 'ghost', r: 8, sight: 8 },     // etéreo salvo al atacar
  demonio:  { name: 'Demonio', sprite: 'chaos', hp: 11, speed: 54, ai: 'lunge', r: 9, sight: 7 }        // embiste con aviso
};

export const BOSSES = {
  golem:     { name: 'Gólem de la Tierra', sprite: 'patrol', hp: 360, r: 24, color: '#c08a4a', speed: 40 },
  espectro:  { name: 'Espectro de la Niebla', sprite: 'stalker', hp: 460, r: 22, color: '#b9d8ff', speed: 55 },
  hechicero: { name: 'Hechicero del Abismo', sprite: 'chaos', hp: 600, r: 22, color: '#c084fc', speed: 46 }
};

export const BIOMES = [
  { id: 'bosque', name: 'Laberinto del Bosque', boss: 'golem', floorA: '#2b4531', floorB: '#273f2d', wall: '#46663f', wallTop: '#77995f', wallDark: '#18261a', void: '#060a07', tint: null, accent: '#9fe07a' },
  { id: 'cripta', name: 'Laberinto de la Cripta', boss: 'espectro', floorA: '#2d293e', floorB: '#272338', wall: '#4b4563', wallTop: '#857daa', wallDark: '#171422', void: '#06050a', tint: '#8a7dff', accent: '#c4b5ff' },
  { id: 'volcan', name: 'Laberinto de Ceniza', boss: 'hechicero', floorA: '#3a2420', floorB: '#331f1c', wall: '#683829', wallTop: '#b86547', wallDark: '#230f0d', void: '#0a0403', tint: '#ff6a3d', accent: '#ffb37a' }
];

// Santuario: mejoras permanentes que se pagan con reliquias.
export const TALENTS = [
  { id: 'vida', name: 'Vitalidad', desc: '+1 corazón al empezar.', max: 2, cost: [30, 90] },
  { id: 'luz', name: 'Farol ampliado', desc: '+20 de luz máxima.', max: 3, cost: [20, 50, 100] },
  { id: 'mapa', name: 'Memoria del explorador', desc: 'Descubres el mapa desde 1 casilla más lejos.', max: 2, cost: [35, 90] },
  { id: 'runa', name: 'Runa heredada', desc: 'Tu arma inicial empieza con una runa al azar.', max: 1, cost: [80] }
];

export const FLOORS_PER_WORLD = 5;
export const WORLDS = BIOMES.length;
