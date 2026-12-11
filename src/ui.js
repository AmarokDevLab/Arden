// Interfaz en DOM: menús, selección de héroe, forja, HUD, minimapa y navegación con mando.
import { HEROES, PETS, WEAPONS, RARITY, TALENTS, UPGRADES, BIOMES } from './data.js';
import { G, hooks, meta, saveMeta, savedRun, newRun, continueRun, abandonRun, floorLabel, gemsForRun } from './game.js';
import { paintHeroPreview, paintWeaponIcon } from './render.js';
import { input, consume } from './input.js';
import { sfx, audioPrefs, saveAudio, setMusic, unlockAudio } from './audio.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
let current = 'menu', backTo = { select: 'menu', forge: 'menu', help: 'menu' };
let pendingUnlock = null, selHero = meta.hero, selPet = meta.pet;

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  current = id;
  $('hud').hidden = !!id && id !== 'upgrade' ? true : false;
  if (id === 'upgrade') $('hud').hidden = false;
  $('touch').hidden = !!id || !document.body.classList.contains('touch');
  if (id) {
    const first = document.querySelector(`#${id} .card.selected, #${id} .btn.primary, #${id} .btn, #${id} .card`);
    if (input.device !== 'touch') setTimeout(() => first?.focus({ preventScroll: true }), 30);
  }
}

// ---------- Menú principal ----------
function refreshMenu() {
  const s = savedRun();
  $('continueBtn').hidden = !s;
  if (s) $('continueBtn').textContent = `↺ CONTINUAR · PISO ${floorLabel(s.run.floorIndex)} · ${HEROES.find(h => h.id === s.run.hero)?.name || ''}`;
  $('metaLine').innerHTML = `💎 ${meta.gems} gemas · Mejor piso: ${meta.bestFloor ? floorLabel(meta.bestFloor - 1) : '—'} · Partidas: ${meta.runs} · Victorias: ${meta.wins}`;
  $('soundBtn').textContent = audioPrefs.on ? '♪' : '✕';
}

// ---------- Selección ----------
function buildSelect() {
  const hc = $('heroCards'); hc.replaceChildren();
  for (const h of HEROES) {
    const owned = meta.heroes.includes(h.id);
    const card = el('button', 'card' + (owned ? '' : ' locked') + (selHero === h.id ? ' selected' : ''));
    const cv = el('canvas'); cv.width = 32; cv.height = 32; paintHeroPreview(cv, h.id);
    card.append(cv);
    card.append(el('b', '', h.name), el('span', 'role', h.role));
    card.append(el('span', 'stat', `<span class="c-hp">♥${h.hp}</span><span class="c-ar">⛨${h.armor}</span><span class="c-en">◆${h.energy}</span>`));
    card.append(el('span', '', `<span class="r0">Arma:</span> ${WEAPONS[h.weapon].name}`));
    card.append(el('span', '', `<span class="role">✦ ${h.skill.name}</span><br>${h.skill.desc}`));
    if (!owned) card.append(el('span', 'price', pendingUnlock === h.id ? `PULSA OTRA VEZ: ${h.cost} 💎` : `🔒 ${h.cost} 💎`));
    card.onclick = () => {
      sfx('ui');
      if (!owned) {
        if (meta.gems < h.cost) { sfx('deny'); $('selectHint').textContent = `Te faltan ${h.cost - meta.gems} gemas para ${h.name}.`; return; }
        if (pendingUnlock !== h.id) { pendingUnlock = h.id; buildSelect(); focusCard('heroCards', h.id); return; }
        meta.gems -= h.cost; meta.heroes.push(h.id); pendingUnlock = null; sfx('buy');
      }
      selHero = h.id; meta.hero = h.id; saveMeta(); buildSelect(); focusCard('heroCards', h.id);
    };
    card.dataset.id = h.id; hc.append(card);
  }
  const pc = $('petCards'); pc.replaceChildren();
  for (const p of PETS) {
    const owned = meta.pets.includes(p.id);
    const card = el('button', 'card' + (owned ? '' : ' locked') + (selPet === p.id ? ' selected' : ''));
    card.append(el('b', '', p.name), el('span', '', p.desc));
    if (!owned) card.append(el('span', 'price', pendingUnlock === p.id ? `PULSA OTRA VEZ: ${p.cost} 💎` : `🔒 ${p.cost} 💎`));
    card.onclick = () => {
      sfx('ui');
      if (!owned) {
        if (meta.gems < p.cost) { sfx('deny'); $('selectHint').textContent = `Te faltan ${p.cost - meta.gems} gemas para ${p.name}.`; return; }
        if (pendingUnlock !== p.id) { pendingUnlock = p.id; buildSelect(); focusCard('petCards', p.id); return; }
        meta.gems -= p.cost; meta.pets.push(p.id); pendingUnlock = null; sfx('buy');
      }
      selPet = p.id; meta.pet = p.id; saveMeta(); buildSelect(); focusCard('petCards', p.id);
    };
    card.dataset.id = p.id; pc.append(card);
  }
  $('selectHint').textContent = `Tienes ${meta.gems} 💎. Desbloquea héroes y mascotas con las gemas que ganas al jugar.`;
}
function focusCard(container, id) { if (input.device !== 'touch') $(container).querySelector(`[data-id="${id}"]`)?.focus(); }

// ---------- Forja ----------
function buildForge() {
  $('forgeGems').textContent = `💎 ${meta.gems}`;
  const tc = $('talentCards'); tc.replaceChildren();
  for (const t of TALENTS) {
    const lvl = meta.talents[t.id] || 0, maxed = lvl >= t.max, cost = t.cost[lvl];
    const card = el('button', 'card' + (maxed ? ' selected' : ''));
    card.append(el('b', '', t.name), el('span', '', t.desc), el('span', 'upg-lvl', '■'.repeat(lvl) + '□'.repeat(t.max - lvl)));
    card.append(el('span', 'price', maxed ? 'MÁXIMO' : `${cost} 💎`));
    card.dataset.id = t.id;
    card.onclick = () => {
      if (maxed) return;
      if (meta.gems < cost) { sfx('deny'); return; }
      meta.gems -= cost; meta.talents[t.id] = lvl + 1; saveMeta(); sfx('buy'); buildForge();
      if (input.device !== 'touch') tc.querySelector(`[data-id="${t.id}"]`)?.focus();
    };
    tc.append(card);
  }
}

// ---------- Acciones de botones ----------
function act(name) {
  unlockAudio();
  sfx('ui');
  switch (name) {
    case 'play': pendingUnlock = null; buildSelect(); showScreen('select'); break;
    case 'continue': if (continueRun()) { showScreen(null); hudReset(); } break;
    case 'forge': buildForge(); showScreen('forge'); break;
    case 'help': backTo.help = current === 'pause' ? 'pause' : 'menu'; showScreen('help'); break;
    case 'back': goBack(); break;
    case 'start':
      if (!meta.heroes.includes(selHero)) selHero = 'arden';
      if (!meta.pets.includes(selPet)) selPet = 'buho';
      newRun(selHero, selPet); showScreen(null); hudReset(); break;
    case 'resume': resume(); break;
    case 'abandon': abandonRun(); break;
    case 'again': buildSelect(); showScreen('select'); break;
    case 'menu': toMenu(); break;
  }
}

function goBack() {
  if (current === 'pause') return resume();
  if (current === 'upgrade' || current === 'over') return;
  const target = backTo[current] || 'menu';
  if (target === 'menu') toMenu(); else showScreen(target);
}

export function toMenu() { G.mode = 'menu'; refreshMenu(); setMusic('menu'); showScreen('menu'); }
export function pauseGame() {
  if (G.mode !== 'play') return;
  G.mode = 'paused';
  const r = G.run;
  $('pauseInfo').innerHTML = `Piso ${floorLabel(r.floorIndex)} · ${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}<br>` +
    `Enemigos: ${r.kills} · Jefes: ${r.bosses} · Gemas acumuladas: ${gemsForRun()}<br>` +
    (Object.keys(r.upgrades).length ? 'Mejoras: ' + Object.entries(r.upgrades).map(([id, l]) => UPGRADES.find(u => u.id === id).name + (l > 1 ? ' ×' + l : '')).join(', ') : 'Aún sin mejoras');
  $('volMusic').value = audioPrefs.music; $('volSfx').value = audioPrefs.sfx;
  showScreen('pause');
}
function resume() { if (G.mode === 'paused') { G.mode = 'play'; showScreen(null); } }

// ---------- Ganchos del juego ----------
let toastT = 0, bannerT = 0;
hooks.toast = text => { $('toast').textContent = text; $('toast').classList.add('on'); toastT = 1.8; };
hooks.banner = (title, sub) => { $('banner').querySelector('b').textContent = title; $('banner').querySelector('span').textContent = sub; $('banner').classList.add('on'); bannerT = 2.2; };
hooks.minimap = () => drawMinimap();
hooks.hud = swap => { lastWeapon = null; if (swap) { const w = $('weaponCard'); w.classList.remove('swap'); void w.offsetWidth; w.classList.add('swap'); } };
hooks.upgrade = (choices, cb) => {
  const uc = $('upgradeCards'); uc.replaceChildren();
  for (const u of choices) {
    const lvl = G.run.upgrades[u.id] || 0;
    const card = el('button', 'card');
    card.append(el('b', '', u.name), el('span', '', u.desc), el('span', 'upg-lvl', lvl ? `Nivel ${lvl} → ${lvl + 1}` : 'Nueva'));
    card.onclick = () => { sfx('pickup'); showScreen(null); hudReset(); cb(u.id); };
    uc.append(card);
  }
  showScreen('upgrade');
};
hooks.over = (won, gems) => {
  const r = G.run;
  $('overTitle').textContent = won ? '¡LAS MAZMORRAS SON TUYAS!' : 'HAS CAÍDO';
  $('overSummary').innerHTML = `${HEROES.find(h => h.id === r.hero).name} llegó al piso <b>${floorLabel(r.floorIndex)}</b> en ${Math.floor(r.time / 60)} min ${Math.floor(r.time % 60)} s<br>` +
    `Enemigos derrotados: ${r.kills} · Jefes: ${r.bosses} · Monedas: ${r.coins}<br>` +
    `Armas: ${G.player.weapons.filter(Boolean).map(id => `<span class="r${WEAPONS[id].r}">${WEAPONS[id].name}</span>`).join(' · ')}` +
    `<span class="gems-won">+${gems} 💎</span>Total: ${meta.gems} 💎`;
  setTimeout(() => showScreen('over'), won ? 400 : 900);
};

// ---------- HUD ----------
let lastWeapon = null, lastSecond = undefined, lastHp = -1, lastArmor = -1;
function hudReset() { lastWeapon = null; lastSecond = undefined; lastHp = lastArmor = -1; drawMinimap(); }

function setBar(sel, v, max) {
  const b = document.querySelector('.bar.' + sel);
  b.querySelector('i').style.transform = `scaleX(${Math.max(0, v / max)})`;
  b.querySelector('span').textContent = `${Math.ceil(v)}/${max}`;
}

export function updateHud(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').classList.remove('on');
  if (!G.player || G.mode === 'menu') return;
  const p = G.player, r = G.run;
  setBar('hp', p.hp, p.maxHp); setBar('armor', p.armor, p.maxArmor); setBar('energy', p.energy, p.maxEnergy);
  if (p.hp < lastHp) document.querySelector('.bar.hp').classList.add('hit');
  if (p.armor < lastArmor) document.querySelector('.bar.armor').classList.add('hit');
  if (p.hp !== lastHp || p.armor !== lastArmor) setTimeout(() => document.querySelectorAll('.bar.hit').forEach(b => b.classList.remove('hit')), 300);
  lastHp = p.hp; lastArmor = p.armor;
  $('coins').textContent = `● ${r.coins}`;
  $('floorLbl').textContent = floorLabel(r.floorIndex);
  $('biomeLbl').textContent = G.map?.isBoss ? 'Guarida del jefe' : G.biome.name;

  const w = p.weapons[p.slot], w2 = p.weapons[1 - p.slot];
  if (w !== lastWeapon || w2 !== lastSecond) {
    lastWeapon = w; lastSecond = w2;
    const d = WEAPONS[w];
    paintWeaponIcon($('wIcon'), w);
    $('wName').textContent = d.name; $('wName').style.color = RARITY[d.r].color;
    $('wCost').textContent = d.cost ? `◆ ${d.cost} energía · ${RARITY[d.r].name}` : `Sin coste · ${RARITY[d.r].name}`;
    $('wSecond').hidden = !w2; if (w2) paintWeaponIcon($('wIcon2'), w2);
  }
  const hero = HEROES.find(h => h.id === p.hero);
  const cdFrac = p.skillCd > 0 ? 1 - p.skillCd / (hero.skill.cd) : 1;
  $('skillBox').style.setProperty('--p', Math.min(1, cdFrac));
  $('skillBox').classList.toggle('ready', p.skillCd <= 0);
  $('skillName').textContent = hero.skill.name;
  document.querySelector('.t-skill').style.setProperty('--cd', p.skillCd > 0 ? Math.min(1, p.skillCd / hero.skill.cd) : 0);

  // Jefe
  const b = G.boss;
  $('bossBar').hidden = !b;
  if (b) { $('bossBar').querySelector('b').textContent = b.name + (b.phase === 2 ? ' · FURIA' : ''); $('bossBar').querySelector('i').style.transform = `scaleX(${Math.max(0, b.hp / b.maxHp)})`; }

  // Tarjeta del objeto cercano
  const h = G.hover, hc = $('hoverCard');
  const grab = input.device === 'touch' ? 'Pulsa ⚔' : input.device === 'pad' ? 'Pulsa X' : 'Pulsa E';
  if (h && G.mode === 'play') {
    let html = '', rc = '#fff';
    const wid = h.kind === 'weapon' ? h.id : h.kind === 'shop' && h.item.type === 'weapon' ? h.item.id : null;
    if (wid) {
      const d = WEAPONS[wid]; rc = RARITY[d.r].color;
      html = `<b>${d.name}</b><br>${RARITY[d.r].name} · ${d.kind === 'melee' ? 'Cuerpo a cuerpo' : 'A distancia'}<br>Daño ${d.dmg}${d.bullets ? '×' + d.bullets : ''} · Cadencia ${(1 / d.rate).toFixed(1)}/s · ◆${d.cost}`;
      if (d.explode) html += ' · Explota'; if (d.pierce) html += ' · Atraviesa'; if (d.bounce) html += ' · Rebota'; if (d.slow) html += ' · Ralentiza'; if (d.kind === 'melee') html += '<br>Destruye balas';
    }
    if (h.kind === 'shop') {
      if (!wid) html = h.item.type === 'heal' ? '<b>Poción de vida</b><br>Recupera 3 de vida' : '<b>Poción de energía</b><br>Rellena toda la energía';
      html += `<br><span class="act">${grab} para comprar · ${h.price} ●</span>`;
    } else if (h.kind === 'weapon') html += `<br><span class="act">${grab} para ${p.weapons[1] ? 'cambiar por tu arma' : 'recoger'}</span>`;
    else if (h.kind === 'chest') html = `<b>Cofre</b><br><span class="act">${grab} para abrir</span>`;
    else if (h.kind === 'portal') html = `<b>Portal</b><br>${G.map.rooms.some(rm => !rm.cleared && rm.kind === 'combat') ? 'Quedan salas sin explorar' : 'Piso completado'}<br><span class="act">${grab} para bajar al siguiente piso</span>`;
    else if (h.kind === 'statue') html = `<b>Estatua del reto</b><br>Sobrevive 20 s y gana un cofre épico y 10 💎<br><span class="act">${grab} para empezar</span>`;
    if (hc.innerHTML !== html) hc.innerHTML = html;
    hc.style.setProperty('--rc', rc); hc.hidden = false;
  } else hc.hidden = true;
  document.querySelector('.t-fire').classList.toggle('grab', !!h);
  document.querySelector('.t-fire').textContent = h ? '✋' : '⚔';
  document.querySelector('.t-swap').style.opacity = p.weapons[1] ? 1 : 0.35;

  minimapT -= dt; if (minimapT <= 0) { minimapT = 0.25; drawMinimap(); }
}
let minimapT = 0;

// ---------- Minimapa de salas ----------
function drawMinimap() {
  const m = G.map; if (!m || !G.player) return;
  const cv = $('minimap'), c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  let gx0 = 9, gy0 = 9, gx1 = 0, gy1 = 0;
  for (const rm of m.rooms) { gx0 = Math.min(gx0, rm.gx); gy0 = Math.min(gy0, rm.gy); gx1 = Math.max(gx1, rm.gx); gy1 = Math.max(gy1, rm.gy); }
  const cell = Math.min(26, Math.floor((cv.width - 12) / Math.max(gx1 - gx0 + 1, gy1 - gy0 + 1)));
  const ox = (cv.width - (gx1 - gx0 + 1) * cell) / 2, oy = (cv.height - (gy1 - gy0 + 1) * cell) / 2;
  const pos = rm => [ox + (rm.gx - gx0) * cell + cell / 2, oy + (rm.gy - gy0) * cell + cell / 2];
  const known = rm => rm.visited || rm.links.some(l => m.rooms[l].visited);
  c.strokeStyle = '#ffffff55'; c.lineWidth = 2;
  for (const rm of m.rooms) for (const l of rm.links) {
    if (l < rm.id || !(rm.visited || m.rooms[l].visited)) continue;
    const [ax, ay] = pos(rm), [bx, by] = pos(m.rooms[l]); c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
  }
  const here = m.rooms.find(rm => { const tx = G.player.x / 24, ty = G.player.y / 24; return tx >= rm.x0 && tx <= rm.x1 + 1 && ty >= rm.y0 && ty <= rm.y1 + 1; });
  const icons = { portal: '◎', treasure: '▣', shop: '$', challenge: '!', boss: '☠' };
  for (const rm of m.rooms) {
    if (!known(rm)) continue;
    const [x, y] = pos(rm), s = cell * 0.62;
    c.fillStyle = rm === here ? '#ffd84a' : rm.visited ? (rm.cleared ? '#5a8a70' : '#a84a4a') : '#2a3a3a';
    c.fillRect(x - s / 2, y - s / 2, s, s);
    c.strokeStyle = '#000'; c.lineWidth = 1; c.strokeRect(x - s / 2, y - s / 2, s, s);
    if (icons[rm.kind]) { c.fillStyle = rm === here ? '#000' : '#fff'; c.font = `${Math.floor(cell * 0.4)}px monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(icons[rm.kind], x, y + 1); }
  }
}

// ---------- Navegación de menús con mando / flechas ----------
export function menuNavigation() {
  if (!current) return;
  const items = [...document.querySelectorAll(`#${current} button:not([disabled]), #${current} a.btn, #${current} input`)].filter(e => e.offsetParent);
  if (!items.length) return;
  let focused = document.activeElement;
  const dirs = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  for (const [name, [dx, dy]] of Object.entries(dirs)) {
    if (!consume(name)) continue;
    if (focused instanceof HTMLInputElement && dx) { focused.value = Math.min(1, Math.max(0, +focused.value + dx * 0.05)); focused.dispatchEvent(new Event('input')); continue; }
    if (!items.includes(focused)) { items[0].focus(); continue; }
    const a = focused.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2;
    let best = null, bd = Infinity;
    for (const it of items) {
      if (it === focused) continue;
      const b = it.getBoundingClientRect(), bx = b.x + b.width / 2, by = b.y + b.height / 2;
      const along = (bx - ax) * dx + (by - ay) * dy; if (along <= 4) continue;
      const across = Math.abs((bx - ax) * dy) + Math.abs((by - ay) * dx);
      const score = along + across * 2.5; if (score < bd) { bd = score; best = it; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); sfx('ui'); }
  }
  if (consume('accept') && items.includes(document.activeElement) && !(document.activeElement instanceof HTMLInputElement)) document.activeElement.click();
  if (consume('back') || consume('pause')) goBack();
}

// ---------- Inicio ----------
export function initUI() {
  document.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => act(b.dataset.act)));
  $('pauseBtn').onclick = () => pauseGame();
  $('soundBtn').onclick = () => { unlockAudio(); audioPrefs.on = !audioPrefs.on; saveAudio(); refreshMenu(); };
  $('volMusic').oninput = e => { audioPrefs.music = +e.target.value; saveAudio(); };
  $('volSfx').oninput = e => { audioPrefs.sfx = +e.target.value; saveAudio(); sfx('coin'); };
  const markTouch = () => { document.body.classList.add('touch'); if (!current) $('touch').hidden = false; };
  if (matchMedia('(pointer: coarse)').matches) markTouch();
  addEventListener('touchstart', markTouch, { passive: true });
  addEventListener('pointerdown', unlockAudio);
  addEventListener('keydown', unlockAudio);
  refreshMenu();
  showScreen('menu');
}
export { refreshMenu };
