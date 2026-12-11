// Sonido sintetizado: efectos y una música sencilla por bioma, con buses de música y efectos.
import { store } from './util.js';

const prefs = store.get('arden-rogue-audio', { music: 0.45, sfx: 0.7, on: true });
let ctx = null, master, musicBus, sfxBus, noiseBuf;
let musicTimer = 0, musicStep = 0, musicNext = 0, musicTheme = null;
const lastPlayed = {};

export const audioPrefs = prefs;
export function saveAudio() { store.set('arden-rogue-audio', prefs); apply(); }

function apply() {
  if (!ctx) return;
  master.gain.value = prefs.on ? 1 : 0;
  musicBus.gain.value = prefs.music * 0.5;
  sfxBus.gain.value = prefs.sfx;
}

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  master = ctx.createGain(); musicBus = ctx.createGain(); sfxBus = ctx.createGain();
  musicBus.connect(master); sfxBus.connect(master); master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  apply();
}

function tone(freq, dur, type = 'square', vol = 0.2, slide = 0, bus = sfxBus, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.2, filter = 1200, when = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = filter;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxBus); s.start(t); s.stop(t + dur);
}

const SFX = {
  shoot: () => tone(620, 0.07, 'square', 0.06, -300),
  arrow: () => { noise(0.06, 0.08, 3000); tone(900, 0.05, 'triangle', 0.05, -400); },
  magic: () => tone(880, 0.12, 'sine', 0.08, 500),
  heavy: () => { noise(0.18, 0.18, 700); tone(160, 0.2, 'sawtooth', 0.1, -90); },
  slash: () => noise(0.1, 0.12, 2400),
  hit: () => tone(220, 0.06, 'square', 0.08, -120),
  crit: () => { tone(1200, 0.08, 'square', 0.08, -600); noise(0.05, 0.1, 4000); },
  kill: () => { tone(330, 0.12, 'square', 0.08, -220); noise(0.12, 0.08, 900); },
  hurt: () => { tone(180, 0.25, 'sawtooth', 0.16, -120); noise(0.15, 0.12, 600); },
  armor: () => tone(500, 0.12, 'triangle', 0.1, -250),
  coin: () => { tone(988, 0.05, 'square', 0.05); tone(1319, 0.08, 'square', 0.05, 0, sfxBus, 0.05); },
  energy: () => tone(700, 0.06, 'sine', 0.06, 400),
  pickup: () => { tone(523, 0.07, 'square', 0.08); tone(784, 0.1, 'square', 0.08, 0, sfxBus, 0.07); },
  door: () => { tone(110, 0.3, 'sawtooth', 0.12, -40); noise(0.25, 0.1, 400); },
  open: () => { tone(392, 0.1, 'triangle', 0.1); tone(523, 0.1, 'triangle', 0.1, 0, sfxBus, 0.1); tone(659, 0.18, 'triangle', 0.1, 0, sfxBus, 0.2); },
  dodge: () => noise(0.14, 0.1, 1800),
  skill: () => { tone(330, 0.25, 'sawtooth', 0.1, 600); noise(0.2, 0.08, 2600); },
  explode: () => { noise(0.4, 0.3, 500); tone(90, 0.35, 'sine', 0.2, -50); },
  spawn: () => tone(200, 0.3, 'sine', 0.08, 300),
  warn: () => { tone(440, 0.1, 'square', 0.06); tone(440, 0.1, 'square', 0.06, 0, sfxBus, 0.15); },
  boss: () => { tone(70, 0.9, 'sawtooth', 0.2, -20); noise(0.8, 0.15, 300); },
  portal: () => { for (let i = 0; i < 5; i++) tone(400 + i * 120, 0.15, 'sine', 0.07, 0, sfxBus, i * 0.06); },
  buy: () => { tone(660, 0.08, 'square', 0.08); tone(990, 0.12, 'square', 0.08, 0, sfxBus, 0.08); },
  deny: () => tone(140, 0.15, 'square', 0.08),
  swap: () => tone(440, 0.05, 'triangle', 0.08, 200),
  ui: () => tone(660, 0.04, 'square', 0.05),
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, 0, sfxBus, i * 0.22)); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'square', 0.08, 0, sfxBus, i * 0.15)); }
};

export function sfx(name) {
  if (!ctx || !prefs.on) return;
  const now = performance.now();
  if (now - (lastPlayed[name] || 0) < 35) return; // evita saturar con ráfagas
  lastPlayed[name] = now;
  SFX[name]?.();
}

// Música: un bajo y un arpegio en escala menor; el tema cambia por bioma y en el jefe.
const THEMES = {
  bosque: { root: 220, scale: [0, 3, 5, 7, 10], tempo: 0.2, wave: 'triangle' },
  cripta: { root: 196, scale: [0, 1, 5, 7, 8], tempo: 0.22, wave: 'sine' },
  volcan: { root: 247, scale: [0, 3, 6, 7, 10], tempo: 0.17, wave: 'square' },
  jefe: { root: 165, scale: [0, 1, 3, 6, 7], tempo: 0.14, wave: 'sawtooth' },
  menu: { root: 262, scale: [0, 4, 7, 9, 12], tempo: 0.28, wave: 'triangle' }
};
const BASS = [0, 0, 3, 0, 4, 0, 3, 2];
const ARP = [0, 2, 4, 2, 1, 3, 4, 3, 0, 4, 2, 4, 1, 2, 3, 1];

export function setMusic(theme) { musicTheme = THEMES[theme] || null; }

export function tickMusic() {
  if (!ctx || !musicTheme || !prefs.on) return;
  while (musicNext < ctx.currentTime + 0.15) {
    if (musicNext < ctx.currentTime) musicNext = ctx.currentTime + 0.02;
    const th = musicTheme, when = musicNext - ctx.currentTime;
    const note = s => th.root * Math.pow(2, th.scale[s % th.scale.length] / 12 + Math.floor(s / th.scale.length));
    if (musicStep % 4 === 0) tone(note(BASS[(musicStep / 4) % 8]) / 2, th.tempo * 3.6, 'triangle', 0.16, 0, musicBus, when);
    if (musicStep % 2 === 0 || th === THEMES.jefe) tone(note(ARP[musicStep % 16]) * 2, th.tempo * 0.9, th.wave, 0.05, 0, musicBus, when);
    musicStep++; musicNext += th.tempo;
  }
  musicTimer++;
}
