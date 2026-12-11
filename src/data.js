// Datos del juego: héroes, mascotas, armas, mejoras, enemigos, biomas y talentos.

export const RARITY = [
  { name: 'Común', color: '#e8eef5' },
  { name: 'Poco común', color: '#7ee07a' },
  { name: 'Rara', color: '#5fb3ff' },
  { name: 'Épica', color: '#c084fc' },
  { name: 'Legendaria', color: '#ffb340' }
];

// tint: recoloreo del sprite de Arden (pares de color del sprite → nuevo color)
export const HEROES = [
  { id: 'arden', name: 'Arden', role: 'Caballero', hp: 7, armor: 5, energy: 180, speed: 118, weapon: 'espada', cost: 0,
    skill: { id: 'torbellino', name: 'Torbellino', desc: 'Gira la espada: daña a todos alrededor y destruye las balas cercanas.', cd: 7 },
    tint: null },
  { id: 'lyra', name: 'Lyra', role: 'Arquera', hp: 5, armor: 4, energy: 220, speed: 128, weapon: 'arco', cost: 150,
    skill: { id: 'lluvia', name: 'Lluvia de flechas', desc: 'Lanza 18 flechas en todas direcciones.', cd: 6 },
    tint: { s: '#4f7656', S: '#8bb68a', r: '#2f5a33', R: '#7ecf6a', w: '#f3f0c8' } },
  { id: 'orin', name: 'Orin', role: 'Mago', hp: 4, armor: 4, energy: 300, speed: 112, weapon: 'varita', cost: 300,
    skill: { id: 'torreta', name: 'Torreta arcana', desc: 'Invoca una torreta que dispara 9 s al enemigo más cercano.', cd: 11 },
    tint: { s: '#5d3781', S: '#b07ae4', r: '#3b2a8a', R: '#7a8cff', w: '#e9dcff' } },
  { id: 'vex', name: 'Vex', role: 'Pícaro', hp: 5, armor: 3, energy: 200, speed: 135, weapon: 'dagas', cost: 500,
    skill: { id: 'doble', name: 'Doble filo', desc: '5 s disparando con las dos armas a la vez y moviéndote más rápido.', cd: 10 },
    tint: { s: '#465367', S: '#79879c', r: '#7a1f2c', R: '#e0485c', w: '#ffd6dc' } }
];

export const PETS = [
  { id: 'buho', name: 'Búho Chispa', desc: 'Dispara un rayo al enemigo más cercano.', cost: 0 },
  { id: 'zorro', name: 'Zorro Brasa', desc: 'Recoge monedas y energía de toda la sala y muerde a los enemigos.', cost: 200 }
];

// kind: melee | gun. cost = energía por ataque. Las armas cuerpo a cuerpo destruyen balas.
export const WEAPONS = {
  espada:    { name: 'Espada de Arden', r: 0, kind: 'melee', dmg: 5, rate: 0.36, range: 36, arc: 2.0, cost: 0, look: 'sword' },
  dagas:     { name: 'Dagas gemelas', r: 0, kind: 'melee', dmg: 3, rate: 0.17, range: 28, arc: 1.5, cost: 0, look: 'dagger' },
  arco:      { name: 'Arco de abedul', r: 0, kind: 'gun', dmg: 3, rate: 0.3, speed: 380, cost: 0, look: 'bow', shot: 'arrow' },
  varita:    { name: 'Varita de aprendiz', r: 0, kind: 'gun', dmg: 3, rate: 0.28, speed: 300, cost: 0, look: 'wand', shot: 'orb', color: '#9fd0ff' },
  honda:     { name: 'Honda de piedras', r: 0, kind: 'gun', dmg: 2, rate: 0.38, speed: 300, bullets: 3, spread: 0.28, cost: 1, look: 'sling', shot: 'rock' },
  hacha:     { name: 'Hacha del leñador', r: 1, kind: 'melee', dmg: 9, rate: 0.6, range: 40, arc: 2.3, cost: 0, look: 'axe' },
  lanza:     { name: 'Lanza de la guardia', r: 1, kind: 'melee', dmg: 6, rate: 0.38, range: 56, arc: 0.7, cost: 0, look: 'spear' },
  ballesta:  { name: 'Ballesta pesada', r: 1, kind: 'gun', dmg: 8, rate: 0.55, speed: 480, pierce: 1, cost: 1, look: 'crossbow', shot: 'bolt' },
  chispas:   { name: 'Báculo de chispas', r: 1, kind: 'gun', dmg: 2, rate: 0.11, speed: 340, spread: 0.14, cost: 1, look: 'staff', shot: 'spark', color: '#ffe066' },
  semillas:  { name: 'Bastón de semillas', r: 1, kind: 'gun', dmg: 3, rate: 0.28, speed: 320, bullets: 2, spread: 0.16, cost: 1, look: 'staff', shot: 'orb', color: '#8be07a' },
  trabuco:   { name: 'Trabuco mágico', r: 2, kind: 'gun', dmg: 3, rate: 0.6, speed: 340, bullets: 6, spread: 0.55, cost: 3, look: 'blunder', shot: 'pellet' },
  largo:     { name: 'Arco largo élfico', r: 2, kind: 'gun', dmg: 7, rate: 0.34, speed: 500, pierce: 2, cost: 1, look: 'bow', shot: 'arrow' },
  escarcha:  { name: 'Cetro de escarcha', r: 2, kind: 'gun', dmg: 4, rate: 0.36, speed: 320, slow: 1.5, cost: 2, look: 'wand', shot: 'orb', color: '#a8f0ff' },
  fuego:     { name: 'Orbe de fuego', r: 2, kind: 'gun', dmg: 8, rate: 0.7, speed: 260, explode: 42, cost: 3, look: 'orbstaff', shot: 'orb', color: '#ff8a3d' },
  repeticion:{ name: 'Ballesta de repetición', r: 2, kind: 'gun', dmg: 4, rate: 0.15, speed: 440, spread: 0.08, cost: 1, look: 'crossbow', shot: 'bolt' },
  mandoble:  { name: 'Mandoble rúnico', r: 3, kind: 'melee', dmg: 11, rate: 0.52, range: 46, arc: 2.5, cost: 2, wave: true, look: 'greatsword' },
  rayos:     { name: 'Tomo de rayos', r: 3, kind: 'gun', dmg: 3, rate: 0.08, speed: 420, spread: 0.2, cost: 1, look: 'tome', shot: 'spark', color: '#b8f2ff' },
  triple:    { name: 'Arco triple', r: 3, kind: 'gun', dmg: 5, rate: 0.3, speed: 420, bullets: 3, spread: 0.3, cost: 2, look: 'bow', shot: 'arrow' },
  abismo:    { name: 'Báculo del abismo', r: 3, kind: 'gun', dmg: 6, rate: 0.75, speed: 260, bullets: 10, spread: 6.28, cost: 5, look: 'orbstaff', shot: 'orb', color: '#c084fc' },
  runas:     { name: 'Cañón de runas', r: 3, kind: 'gun', dmg: 20, rate: 1.05, speed: 300, explode: 66, cost: 6, look: 'cannon', shot: 'big', color: '#ffcf5a' },
  guadana:   { name: 'Guadaña lunar', r: 4, kind: 'melee', dmg: 14, rate: 0.48, range: 54, arc: 3.6, cost: 3, wave: true, look: 'scythe' },
  estrellas: { name: 'Lluvia de estrellas', r: 4, kind: 'gun', dmg: 6, rate: 0.34, speed: 360, bullets: 5, spread: 0.6, bounce: 2, cost: 4, look: 'wand', shot: 'star', color: '#fff27a' },
  fenix:     { name: 'Arco del fénix', r: 4, kind: 'gun', dmg: 10, rate: 0.25, speed: 520, pierce: 3, explode: 30, cost: 3, look: 'bow', shot: 'fire', color: '#ff7a2f' },
  caos:      { name: 'Varita del caos', r: 4, kind: 'gun', dmg: 7, rate: 0.14, speed: 380, bullets: 2, spread: 0.25, bounce: 1, cost: 2, look: 'wand', shot: 'orb', color: 'chaos' }
};

export const UPGRADES = [
  { id: 'multi', name: 'Proyectil extra', desc: 'Las armas a distancia disparan un proyectil más.', max: 3 },
  { id: 'rebote', name: 'Rebote', desc: 'Tus proyectiles rebotan una vez más en los muros.', max: 2 },
  { id: 'critico', name: 'Ojo certero', desc: '+15 % de probabilidad de crítico.', max: 3 },
  { id: 'fuerza', name: 'Fuerza', desc: '+25 % de daño con todas las armas.', max: 4 },
  { id: 'corazon', name: 'Corazón robusto', desc: '+2 de vida máxima y te cura por completo.', max: 3 },
  { id: 'coraza', name: 'Coraza', desc: '+2 de escudo máximo.', max: 3 },
  { id: 'reserva', name: 'Reserva arcana', desc: '+80 de energía máxima y la rellena.', max: 3 },
  { id: 'iman', name: 'Imán', desc: 'Atraes monedas y energía desde mucho más lejos; +50 % de energía por orbe.', max: 2 },
  { id: 'veloz', name: 'Pies ligeros', desc: '+15 % de velocidad y la esquiva se recarga antes.', max: 2 },
  { id: 'filo', name: 'Filo ancho', desc: 'Ataques cuerpo a cuerpo +35 % de alcance y lanzan una onda.', max: 2 },
  { id: 'enfoque', name: 'Enfoque', desc: 'La habilidad se recarga un 25 % más rápido.', max: 3 },
  { id: 'vampiro', name: 'Sed de batalla', desc: 'Cada 20 enemigos derrotados recuperas 1 de vida.', max: 2 },
  { id: 'escudo', name: 'Escudo veloz', desc: 'El escudo empieza a recargarse antes y más rápido.', max: 2 },
  { id: 'polvora', name: 'Pólvora', desc: 'Tus proyectiles explotan al impactar (daño reducido en área).', max: 1 },
  { id: 'ahorro', name: 'Ahorro', desc: 'Las armas gastan un 30 % menos de energía.', max: 2 }
];

// Enemigos: sprite del modo clásico + comportamiento.
export const ENEMIES = {
  slime:   { sprite: 'hunter', hp: 7, speed: 72, ai: 'chase', r: 9, coins: 1 },
  arquero: { sprite: 'patrol', hp: 6, speed: 48, ai: 'ranged', r: 9, coins: 1, fire: 1.9 },
  brujo:   { sprite: 'stalker', hp: 8, speed: 36, ai: 'caster', r: 9, coins: 2, fire: 2.6 },
  bestia:  { sprite: 'chaos', hp: 11, speed: 52, ai: 'charger', r: 10, coins: 2, fire: 2.4 },
  totem:   { sprite: 'totem', hp: 16, speed: 0, ai: 'turret', r: 10, coins: 2, fire: 3.2 }
};

export const BOSSES = {
  golem:   { name: 'Gólem de la Tierra', sprite: 'patrol', hp: 420, r: 26, color: '#c08a4a', speed: 40 },
  espectro:{ name: 'Espectro de la Niebla', sprite: 'stalker', hp: 560, r: 24, color: '#b9d8ff', speed: 55 },
  hechicero:{ name: 'Hechicero del Abismo', sprite: 'chaos', hp: 720, r: 24, color: '#c084fc', speed: 46 }
};

export const BIOMES = [
  { id: 'bosque', name: 'Bosque Susurrante', boss: 'golem', floorA: '#2d4a32', floorB: '#284230', wall: '#4b6b45', wallTop: '#7fa36c', wallDark: '#1b2c1c', void: '#0b140d', tint: null, accent: '#9fe07a', fog: 'rgba(20,40,20,' },
  { id: 'cripta', name: 'Cripta Olvidada', boss: 'espectro', floorA: '#2e2a3f', floorB: '#28243a', wall: '#4d4766', wallTop: '#8a82b0', wallDark: '#1a1726', void: '#0b0a12', tint: '#8a7dff', accent: '#c4b5ff', fog: 'rgba(25,20,45,' },
  { id: 'volcan', name: 'Forja Volcánica', boss: 'hechicero', floorA: '#3d2622', floorB: '#36211e', wall: '#6b3a2c', wallTop: '#c0694a', wallDark: '#261210', void: '#140806', tint: '#ff6a3d', accent: '#ffb37a', fog: 'rgba(50,15,8,' }
];

export const TALENTS = [
  { id: 'vida', name: 'Vitalidad', desc: '+1 de vida máxima en cada partida.', max: 3, cost: [60, 140, 260] },
  { id: 'energia', name: 'Pozo arcano', desc: '+40 de energía máxima.', max: 3, cost: [50, 120, 220] },
  { id: 'oro', name: 'Bolsa inicial', desc: 'Empiezas con 15 monedas más.', max: 3, cost: [40, 100, 180] },
  { id: 'suerte', name: 'Suerte del explorador', desc: 'Más probabilidad de armas raras en cofres.', max: 2, cost: [120, 300] }
];

export const FLOORS_PER_WORLD = 5;
export const WORLDS = BIOMES.length;
