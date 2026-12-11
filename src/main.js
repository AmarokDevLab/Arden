// Arranque y bucle principal (física a paso fijo de 60 Hz, dibujado a la tasa de la pantalla).
import { initInput, pollInput, endFrame, consume, input } from './input.js';
import { initRender, render } from './render.js';
import { initUI, updateHud, menuNavigation, pauseGame } from './ui.js';
import { G, update } from './game.js';
import { tickMusic, setMusic } from './audio.js';

const canvas = document.getElementById('game');
initRender(canvas);
initInput(canvas, document.getElementById('touch'));
initUI();
setMusic('menu');

const STEP = 1 / 60;
let last = performance.now(), acc = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  pollInput();
  if (G.mode === 'play') {
    if (consume('pause')) pauseGame();
    acc += dt;
    while (acc >= STEP) { update(STEP); acc -= STEP; if (G.mode !== 'play') { acc = 0; break; } }
  } else {
    acc = 0;
    menuNavigation();
  }
  render(now / 1000);
  updateHud(dt);
  tickMusic();
  endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Pausa automática al cambiar de pestaña o al desconectar el mando.
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
addEventListener('gamepaddisconnected', () => pauseGame());

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
window.__arden = { G, input }; // ayuda para depurar desde la consola
