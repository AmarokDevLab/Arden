// Interfaz en DOM: menús, selección de héroe animada, santuario, HUD (corazones, farol, llaves),
// minimapa del laberinto, mapa completo, elección de runas/bendiciones y navegación con mando.
import { HEROES, WEAPONS, RUNES, TIER, TALENTS, MAX_RUNES } from './data.js';
import { G, hooks, meta, saveMeta, savedRun, newRun, continueRun, abandonRun, floorLabel, relicsForRun, weaponStats } from './game.js';
import { paintHeroPreview, paintWeaponIcon, paintFullMap } from './render.js';
import { input, consume } from './input.js';
import { T } from './dungeon.js';
import { sfx, audioPrefs, saveAudio, setMusic, unlockAudio } from './audio.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
let current = 'menu', backTo = { select: 'menu', sanctuary: 'menu', help: 'menu' };
let pendingUnlock = null, selHero = meta.hero;
const previews = []; // lienzos de héroes que se animan

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  current = id;
  $('hud').hidden = !!id && id !== 'choice' && id !== 'mapView';
  $('touch').hidden = !!id || !document.body.classList.contains('touch');
  if (id) {
    const first = document.querySelector(`#${id} .card.selected, #${id} .btn.primary, #${id} .btn, #${id} .card`);
    if (input.device !== 'touch') setTimeout(() => first?.focus({ preventScroll: true }), 30);
  }
}

const runeDots = runes => runes.map(r => `<i class="rune rn-${r}" title="${RUNES[r].name}"></i>`).join("");

// ---------- Menú principal ----------
function refreshMenu() {
  const s = savedRun();
  $('continueBtn').hidden = !s;
  if (s) $('continueBtn').textContent = `↺ CONTINUAR · ${floorLabel(s.run.floorIndex)} · ${HEROES.find(h => h.id === s.run.hero)?.name || ''}`;
  $('metaLine').innerHTML = `◆ ${meta.relics} reliquias · Mejor laberinto: ${meta.bestFloor ? floorLabel(meta.bestFloor - 1) : '—'} · Partidas: ${meta.runs} · Victorias: ${meta.wins}`;
  $('soundBtn').textContent = audioPrefs.on ? '♪' : '✕';
  previews.length = 0;
  const row = $('menuHeroes'); row.replaceChildren();
  for (const h of HEROES) { const cv = el('canvas'); cv.width = 80; cv.height = 96; cv.dataset.hero = h.id; cv.title = h.name; if (!meta.heroes.includes(h.id)) cv.className = 'locked'; row.append(cv); previews.push(cv); }
}

// ---------- Selección de héroe ----------
function buildSelect() {
  const hc = $('heroCards'); hc.replaceChildren(); previews.length = 0;
  for (const h of HEROES) {
    const owned = meta.heroes.includes(h.id);
    const card = el('button', 'card hero-card' + (owned ? '' : ' locked') + (selHero === h.id ? ' selected' : ''));
    card.style.setProperty('--hc', h.colors[1]);
    const cv = el('canvas'); cv.width = 80; cv.height = 96; cv.dataset.hero = h.id; previews.push(cv);
    const wc = el('canvas', 'wpn'); wc.width = 96; wc.height = 40; paintWeaponIcon(wc, { id: h.weapon, runes: [] });
    card.append(cv, el('b', '', h.name), el('span', 'role', h.role));
    card.append(el('span', 'stat', `<span class="c-hp">${'♥'.repeat(h.hearts)}</span><span class="c-li">☀${h.light}</span><span class="c-sp">»${h.speed}</span>`));
    card.append(wc, el('span', 'wname', WEAPONS[h.weapon].name));
    card.append(el('span', 'ability', `<span class="role">✦ ${h.skill.name}</span><br>${h.skill.desc}`));
    card.append(el('span', 'ability', `<span class="pas">◈ ${h.passive.name}</span><br>${h.passive.desc}`));
    if (!owned) card.append(el('span', 'price', pendingUnlock === h.id ? `PULSA OTRA VEZ: ${h.cost} ◆` : `🔒 ${h.cost} ◆`));
    card.onclick = () => {
      sfx('ui');
      if (!owned) {
        if (meta.relics < h.cost) { sfx('deny'); $('selectHint').textContent = `Te faltan ${h.cost - meta.relics} reliquias para ${h.name}.`; return; }
        if (pendingUnlock !== h.id) { pendingUnlock = h.id; buildSelect(); focusCard(h.id); return; }
        meta.relics -= h.cost; meta.heroes.push(h.id); pendingUnlock = null; sfx('buy');
      }
      selHero = h.id; meta.hero = h.id; saveMeta(); buildSelect(); focusCard(h.id);
    };
    card.dataset.id = h.id; hc.append(card);
  }
  $('selectHint').textContent = `Tienes ${meta.relics} ◆. Las reliquias que encuentras en el laberinto despiertan a nuevos héroes.`;
}
function focusCard(id) { if (input.device !== 'touch') $('heroCards').querySelector(`[data-id="${id}"]`)?.focus(); }

// ---------- Santuario ----------
function buildSanctuary() {
  $('sanctRelics').textContent = `◆ ${meta.relics}`;
  const tc = $('talentCards'); tc.replaceChildren();
  for (const t of TALENTS) {
    const lvl = meta.talents[t.id] || 0, maxed = lvl >= t.max, cost = t.cost[lvl];
    const card = el('button', 'card' + (maxed ? ' selected' : ''));
    card.append(el('b', '', t.name), el('span', '', t.desc), el('span', 'upg-lvl', '■'.repeat(lvl) + '□'.repeat(t.max - lvl)));
    card.append(el('span', 'price', maxed ? 'COMPLETO' : `${cost} ◆`));
    card.dataset.id = t.id;
    card.onclick = () => {
      if (maxed) return;
      if (meta.relics < cost) { sfx('deny'); return; }
      meta.relics -= cost; meta.talents[t.id] = lvl + 1; saveMeta(); sfx('buy'); buildSanctuary();
      if (input.device !== 'touch') tc.querySelector(`[data-id="${t.id}"]`)?.focus();
    };
    tc.append(card);
  }
}

// ---------- Acciones de botones ----------
function act(name) {
  unlockAudio(); sfx('ui');
  switch (name) {
    case 'play': pendingUnlock = null; buildSelect(); showScreen('select'); break;
    case 'continue': if (continueRun()) { showScreen(null); hudReset(); } break;
    case 'sanctuary': buildSanctuary(); showScreen('sanctuary'); break;
    case 'help': backTo.help = current === 'pause' ? 'pause' : 'menu'; showScreen('help'); break;
    case 'back': goBack(); break;
    case 'start':
      if (!meta.heroes.includes(selHero)) selHero = 'arden';
      newRun(selHero); showScreen(null); hudReset(); break;
    case 'resume': resume(); break;
    case 'abandon': abandonRun(); break;
    case 'again': buildSelect(); showScreen('select'); break;
    case 'menu': toMenu(); break;
  }
}

function goBack() {
  if (current === 'pause' || current === 'mapView') return resume();
  if (current === 'choice' || current === 'over') return;
  const target = backTo[current] || 'menu';
  if (target === 'menu') toMenu(); else showScreen(target);
}

export function toMenu() { G.mode = 'menu'; refreshMenu(); setMusic('menu'); showScreen('menu'); }
export function pauseGame() {
  if (G.mode !== 'play') return;
  G.mode = 'paused';
  const r = G.run, p = G.player;
  $('pauseInfo').innerHTML = `Laberinto ${floorLabel(r.floorIndex)} · ${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}<br>` +
    `Monstruos: ${r.kills} · Guardianes: ${r.bosses} · Reliquias: ${relicsForRun()}<br>` +
    p.weapons.filter(Boolean).map(w => `${WEAPONS[w.id].name} ${runeDots(w.runes)}`).join(' · ');
  $('volMusic').value = audioPrefs.music; $('volSfx').value = audioPrefs.sfx;
  showScreen('pause');
}
function openMap() {
  if (G.mode !== 'play') return;
  G.mode = 'paused'; sfx('ui');
  const cv = $('bigMap'); cv.width = Math.min(innerWidth - 40, 900); cv.height = Math.min(innerHeight - 120, 640);
  paintFullMap(cv);
  $('mapInfo').textContent = `Llaves ${G.run.keys}/${G.map.totalKeys} · ${G.map.isBoss ? 'Guarida del guardián' : G.biome.name}`;
  showScreen('mapView');
}
function resume() { if (G.mode === 'paused') { G.mode = 'play'; showScreen(null); } }

// ---------- Ganchos del juego ----------
let toastT = 0, bannerT = 0;
hooks.toast = text => { $('toast').textContent = text; $('toast').classList.add('on'); toastT = 2.2; };
hooks.banner = (title, sub) => { $('banner').querySelector('b').textContent = title; $('banner').querySelector('span').textContent = sub; $('banner').classList.add('on'); bannerT = 2.4; };
hooks.minimap = () => { minimapT = 0; };
hooks.map = () => openMap();
hooks.hud = swap => { lastWeapon = null; if (swap) { const w = $('weaponCard'); w.classList.remove('swap'); void w.offsetWidth; w.classList.add('swap'); } };
hooks.choice = (kind, opts, cb, weapon) => {
  const uc = $('choiceCards'); uc.replaceChildren();
  $('choiceTitle').textContent = kind === 'runa' ? 'GRABA UNA RUNA' : 'ELIGE UNA BENDICIÓN';
  const wv = $('choiceWeapon');
  wv.hidden = !weapon;
  if (weapon) {
    paintWeaponIcon($('choiceWIcon'), weapon);
    $('choiceWName').innerHTML = `${WEAPONS[weapon.id].name} ${runeDots(weapon.runes)}`;
    $('choiceHint').textContent = weapon.runes.length >= MAX_RUNES ? `Tu arma ya tiene ${MAX_RUNES} runas: la más antigua se borrará.` : `Se graba en el arma que llevas en la mano (máx. ${MAX_RUNES}).`;
  } else $('choiceHint').textContent = 'El guardián ha caído. Su bendición dura toda la partida.';
  for (const o of opts) {
    const card = el('button', 'card rune-card');
    if (o.color) card.style.setProperty('--hc', o.color);
    card.append(el('span', 'glyph', kind === 'runa' ? '<i class="rune big"></i>' : '✧'), el('b', '', o.name), el('span', '', o.desc));
    if (kind === 'runa' && weapon) { const n = weapon.runes.filter(r => r === o.id).length; if (n) card.append(el('span', 'upg-lvl', `Ya tiene ${n} · se acumula`)); }
    card.onclick = () => { sfx('pickup'); showScreen(null); hudReset(); cb(o.id); };
    uc.append(card);
  }
  showScreen('choice');
};
hooks.over = (won, relics) => {
  const r = G.run;
  $('overTitle').textContent = won ? '¡HAS DOMADO EL LABERINTO!' : 'EL LABERINTO TE ATRAPÓ';
  $('overSummary').innerHTML = `${HEROES.find(h => h.id === r.hero).name} llegó al laberinto <b>${floorLabel(r.floorIndex)}</b> en ${Math.floor(r.time / 60)} min ${Math.floor(r.time % 60)} s<br>` +
    `Monstruos: ${r.kills} · Guardianes: ${r.bosses}<br>` +
    `Armas: ${G.player.weapons.filter(Boolean).map(w => `${WEAPONS[w.id].name} ${runeDots(w.runes)}`).join(' · ')}` +
    `<span class="gems-won">+${relics} ◆</span>Total: ${meta.relics} ◆`;
  setTimeout(() => showScreen('over'), won ? 400 : 900);
};

// ---------- HUD ----------
let lastWeapon = null, lastSecond = undefined, lastHearts = '', minimapT = 0;
function hudReset() { lastWeapon = null; lastSecond = undefined; lastHearts = ''; minimapT = 0; }

export function updateHud(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  if (bannerT > 0 && (bannerT -= dt) <= 0) $('banner').classList.remove('on');
  animatePreviews();
  if (!G.player || G.mode === 'menu' || !G.map) return;
  const p = G.player, r = G.run;
  const hearts = `${p.hearts}/${p.maxHearts}/${p.shield}`;
  if (hearts !== lastHearts) {
    const hit = lastHearts && +lastHearts.split('/')[0] + +lastHearts.split('/')[2] > p.hearts + p.shield;
    lastHearts = hearts;
    $('hearts').innerHTML = Array.from({ length: p.maxHearts }, (_, i) => `<i class="heart${i < p.hearts ? '' : ' empty'}"></i>`).join('') +
      Array.from({ length: p.shield }, () => '<i class="pip"></i>').join('');
    if (hit) { $('hearts').classList.remove('hit'); void $('hearts').offsetWidth; $('hearts').classList.add('hit'); }
  }
  const lf = p.light / p.maxLight;
  $('lightBar').style.setProperty('--v', lf);
  $('lightBar').classList.toggle('low', lf < 0.2);
  $('lightVal').textContent = Math.floor(p.light);
  $('keys').innerHTML = `🗝 <b>${r.keys}</b>/${G.map.totalKeys}`;
  $('keys').classList.toggle('full', r.keys >= G.map.totalKeys);
  $('relics').textContent = `◆ ${r.relics}`;
  $('floorLbl').textContent = floorLabel(r.floorIndex);
  $('biomeLbl').textContent = G.map.isBoss ? 'Guarida del guardián' : G.biome.name;

  const w = p.weapons[p.slot], w2 = p.weapons[1 - p.slot];
  const sig = w.id + w.runes.join(), sig2 = w2 ? w2.id + w2.runes.join() : '';
  if (sig !== lastWeapon || sig2 !== lastSecond) {
    lastWeapon = sig; lastSecond = sig2;
    const d = WEAPONS[w.id], s = weaponStats(w);
    $('wName').innerHTML = `${d.name} <small class="tier">${TIER[d.tier]}</small>`;
    $('wRunes').innerHTML = runeDots(w.runes) || '<span class="norune">sin runas</span>';
    $('wCost').textContent = s.light ? `☀ ${s.light} de luz por ataque` : d.kind === 'melee' ? 'Sin coste · corta balas' : 'Sin coste';
    $('wSecond').hidden = !w2; if (w2) paintWeaponIcon($('wIcon2'), w2);
  }
  paintWeaponIcon($('wIcon'), w, G.time);
  const hero = HEROES.find(h => h.id === p.hero);
  const cdFrac = p.skillCd > 0 ? 1 - p.skillCd / hero.skill.cd : 1;
  $('skillBox').style.setProperty('--p', Math.min(1, cdFrac));
  $('skillBox').classList.toggle('ready', p.skillCd <= 0);
  $('skillName').textContent = hero.skill.name;
  document.querySelector('.t-skill').style.setProperty('--cd', p.skillCd > 0 ? Math.min(1, p.skillCd / hero.skill.cd) : 0);

  const b = G.boss;
  $('bossBar').hidden = !b;
  if (b) { $('bossBar').querySelector('b').textContent = b.name + (b.phase === 2 ? ' · FURIA' : ''); $('bossBar').querySelector('i').style.transform = `scaleX(${Math.max(0, b.hp / b.maxHp)})`; }

  // Tarjeta del objeto cercano
  const h = G.hover, hc = $('hoverCard');
  const grab = input.device === 'touch' ? 'Pulsa ✋' : input.device === 'pad' ? 'Pulsa X' : 'Pulsa E';
  if (h && G.mode === 'play') {
    let html = '', rc = '#fff';
    if (h.kind === 'weapon') {
      const d = WEAPONS[h.w.id], s = weaponStats(h.w); rc = ['#fff', '#e8eef5', '#7ec8ff', '#ffb340'][d.tier];
      html = `<b>${d.name}</b> <span class="tier">${TIER[d.tier]}</span> ${runeDots(h.w.runes)}<br>${d.kind === 'melee' ? 'Cuerpo a cuerpo' : 'A distancia'} · Daño ${Math.round(s.dmg)}${s.bullets > 1 ? '×' + s.bullets : ''} · ${(1 / s.rate).toFixed(1)}/s${s.light ? ' · ☀' + s.light : ''}`;
      const tags = []; if (s.explode) tags.push('explota'); if (s.pierce) tags.push('atraviesa'); if (s.bounce) tags.push('rebota'); if (s.slow) tags.push('ralentiza'); if (d.glow) tags.push('ilumina'); if (d.quake) tags.push('sacude');
      if (tags.length) html += '<br>' + tags.join(' · ');
      html += `<br><span class="act">${grab} para ${p.weapons[1] ? 'cambiar por tu arma' : 'recoger'}</span>`;
    } else if (h.kind === 'chest') html = `<b>Cofre</b><br><span class="act">${grab} para abrir</span>`;
    else if (h.kind === 'gate') {
      const need = G.map.totalKeys - r.keys; rc = '#ffd84a';
      html = `<b>Gran Puerta</b><br>${h.open ? 'Abierta' : need > 0 ? `Faltan ${need} llave${need > 1 ? 's' : ''}` : 'Tienes todas las llaves'}<br><span class="act">${grab} para ${h.open ? 'cruzar' : 'abrir'}</span>`;
    } else if (h.kind === 'obelisk') html = `<b>Obelisco rúnico</b><br>Muestra el orden de las runas del suelo<br><span class="act">${grab} para verlo</span>`;
    else if (h.kind === 'lever') html = `<b>Palanca</b><br><span class="act">${grab} para reiniciar los bloques</span>`;
    else if (h.kind === 'stairs') html = `<b>Escalera</b><br><span class="act">${grab} para bajar</span>`;
    if (hc.innerHTML !== html) hc.innerHTML = html;
    hc.style.setProperty('--rc', rc); hc.hidden = false;
  } else hc.hidden = true;
  const tf = document.querySelector('.t-fire');
  tf.classList.toggle('grab', !!h); tf.textContent = h ? '✋' : '⚔';
  document.querySelector('.t-swap').style.opacity = p.weapons[1] ? 1 : 0.35;

  minimapT -= dt; if (minimapT <= 0) { minimapT = 0.2; drawMinimap(); }
}

function animatePreviews() {
  if (!previews.length || !current) return;
  const t = performance.now() / 1000;
  for (const cv of previews) if (cv.offsetParent) {
    const hovered = cv.closest('.card.selected, .card:hover, .card:focus') || cv.matches(':hover');
    paintHeroPreview(cv, cv.dataset.hero, t, !!hovered);
  }
}

// ---------- Minimapa: el laberinto descubierto alrededor del jugador ----------
function drawMinimap() {
  const m = G.map; if (!m || !G.player) return;
  const cv = $('minimap'), c = cv.getContext('2d'), p = G.player;
  const span = 33, cell = cv.width / span;
  const px = Math.floor(p.x / 24), py = Math.floor(p.y / 24), x0 = px - (span >> 1), y0 = py - (span >> 1);
  c.fillStyle = '#05080a'; c.fillRect(0, 0, cv.width, cv.height);
  for (let j = 0; j < span; j++) for (let i = 0; i < span; i++) {
    const x = x0 + i, y = y0 + j; if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
    const k = y * m.w + x; if (!G.seen[k]) continue;
    const t = m.tiles[k];
    c.fillStyle = t === T.WALL || t === T.PILLAR ? G.biome.wallTop : t === T.DOOR ? (m.rooms[m.doorRoom[k]]?.locked ? '#c84a3a' : '#a07a4a') : m.traps.has(k) ? '#6a3a3a' : G.biome.floorA;
    c.fillRect(i * cell, j * cell, Math.ceil(cell), Math.ceil(cell));
  }
  const dot = (x, y, col, r) => { const sx = (x / 24 - x0) * cell, sy = (y / 24 - y0) * cell; if (sx < 0 || sy < 0 || sx > cv.width || sy > cv.height) return; c.fillStyle = col; c.beginPath(); c.arc(sx, sy, r, 0, 6.29); c.fill(); };
  for (const it of G.items) {
    if (it.gone) continue;
    const seen = G.seen[Math.floor(it.y / 24) * m.w + Math.floor(it.x / 24)] || G.pings.some(pg => pg.it === it);
    if (!seen) continue;
    if (it.kind === 'key') dot(it.x, it.y, '#ffd84a', 3);
    else if (it.kind === 'gate' || it.kind === 'stairs') dot(it.x, it.y, '#ff9a6a', 4);
    else if (it.kind === 'relic') dot(it.x, it.y, '#7af0ff', 2);
    else if (it.kind === 'brazier' && it.fuel > 0) dot(it.x, it.y, '#ffb347', 2);
  }
  for (const e of G.enemies) if (e.alert && !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 220) dot(e.x, e.y, '#ff4a5a', 2);
  dot(p.x, p.y, '#ffffff', 3);
}

// ---------- Navegación de menús con mando / flechas ----------
export function menuNavigation() {
  if (!current) return;
  if (current === 'mapView' && consume('map')) return resume();
  const items = [...document.querySelectorAll(`#${current} button:not([disabled]), #${current} a.btn, #${current} input`)].filter(e => e.offsetParent);
  if (!items.length) return;
  const focused = document.activeElement;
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
  $('mapBtn').onclick = () => openMap();
  $('minimap').onclick = () => openMap();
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
