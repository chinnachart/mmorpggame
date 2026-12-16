// Game sound: effects and background music made with the Web Audio API (no sound files).
// Browsers only allow audio after the player touches or clicks the page, so unlock() is
// called from the first input. Settings are kept in localStorage.

const STORE = 'lto_sound';
const cfg = { sfx: true, music: true, vol: 0.7 };
try { Object.assign(cfg, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* defaults */ }
const saveCfg = () => { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch { /* private mode */ } };

let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;

export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyCfg();
  startMusic();
}
function applyCfg() {
  if (!ac) return;
  master.gain.value = cfg.vol;
  sfxBus.gain.value = cfg.sfx ? 0.55 : 0;
  musicBus.gain.value = cfg.music ? 0.16 : 0;
}
export const getSound = () => ({ ...cfg });
export function setSound(patch) { Object.assign(cfg, patch); saveCfg(); applyCfg(); }

// ---- building blocks
function tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, slide = 0, bus = sfxBus, attack = 0.005 } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.2, at = 0, freq = 1800, q = 1, type = 'bandpass' } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(sfxBus);
  src.start(t); src.stop(t + dur + 0.02);
}

// ---- effects (throttled so rapid attacks do not become noise)
const last = {};
const ok = (k, ms) => { const n = performance.now(); if (n - (last[k] || 0) < ms) return false; last[k] = n; return true; };
let swing = 0;
const SFX = {
  hit(mine) { // basic attack
    if (!ok(mine ? 'hit' : 'hitO', mine ? 70 : 160)) return;
    swing = (swing + 1) % 3;
    noise(0.06, { vol: mine ? 0.16 : 0.05, freq: 2400 + swing * 500, q: 2 });
    tone(220 + swing * 30, 0.05, { type: 'triangle', vol: mine ? 0.08 : 0.03, slide: 0.6 });
  },
  crit() { if (ok('crit', 90)) { noise(0.1, { vol: 0.2, freq: 3500, q: 3 }); tone(660, 0.12, { type: 'square', vol: 0.05, slide: 1.5 }); } },
  hurt() { if (ok('hurt', 180)) { tone(150, 0.14, { type: 'sawtooth', vol: 0.1, slide: 0.5 }); noise(0.08, { vol: 0.08, freq: 600 }); } },
  die() { if (ok('die', 60)) { tone(520, 0.12, { vol: 0.12, slide: 0.4 }); noise(0.15, { vol: 0.06, freq: 900, q: 0.7 }); } },
  coin() { if (ok('coin', 120)) { tone(1320, 0.08, { type: 'square', vol: 0.05 }); tone(1760, 0.14, { type: 'square', vol: 0.05, at: 0.07 }); } },
  skill() { if (ok('skill', 120)) { tone(440, 0.25, { type: 'triangle', vol: 0.12, slide: 2 }); noise(0.25, { vol: 0.08, freq: 1200, q: 0.8 }); } },
  boom() { if (ok('boom', 120)) { noise(0.45, { vol: 0.25, freq: 300, q: 0.5, type: 'lowpass' }); tone(90, 0.4, { vol: 0.2, slide: 0.4 }); } },
  heal() { if (ok('heal', 200)) [784, 988, 1175].forEach((f, i) => tone(f, 0.3, { vol: 0.06, at: i * 0.06 })); },
  buff() { if (ok('buff', 200)) [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.07, at: i * 0.05 })); },
  lvl() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.12, at: i * 0.09 })); },
  quest() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.1, at: i * 0.11 })); },
  boss() { [392, 523, 659, 784, 1047].forEach((f, i) => { tone(f, 0.6, { type: 'sawtooth', vol: 0.05, at: i * 0.12 }); tone(f / 2, 0.6, { vol: 0.08, at: i * 0.12 }); }); },
  potion() { if (ok('pot', 150)) { tone(500, 0.15, { vol: 0.08, slide: 1.8 }); tone(900, 0.12, { vol: 0.05, at: 0.08, slide: 1.4 }); } },
  portal() { tone(300, 0.6, { type: 'sine', vol: 0.1, slide: 3, attack: 0.05 }); noise(0.6, { vol: 0.05, freq: 2000, q: 0.5 }); },
  click() { if (ok('click', 50)) tone(900, 0.04, { type: 'square', vol: 0.03 }); },
  craft() { [0, 0.12, 0.24].forEach((at) => { noise(0.06, { vol: 0.15, freq: 3000, q: 4, at }); tone(1200, 0.08, { type: 'square', vol: 0.03, at }); }); },
  hatch() { [660, 880, 1100].forEach((f, i) => tone(f, 0.2, { vol: 0.08, at: i * 0.08 })); },
  fail() { [330, 247].forEach((f, i) => tone(f, 0.3, { type: 'sawtooth', vol: 0.07, at: i * 0.14, slide: 0.8 })); },
  bell() { [0, 0.5, 1].forEach((at) => tone(880, 0.25, { type: 'triangle', vol: 0.1, at })); tone(1320, 0.5, { type: 'triangle', vol: 0.12, at: 1.5 }); },
  whisper() { if (ok('wh', 400)) { tone(1047, 0.12, { vol: 0.05 }); tone(1319, 0.16, { vol: 0.05, at: 0.1 }); } },
  death() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, { type: 'triangle', vol: 0.1, at: i * 0.18 })); },
};
export function sfx(name, arg) { if (ac && cfg.sfx) SFX[name]?.(arg); }

// ---- background music: a small generative tune whose mood follows the map
const MOODS = {
  town:   { root: 60, scale: [0, 2, 4, 7, 9], bpm: 84, wave: 'triangle', pad: [0, 4, 7] },
  field:  { root: 62, scale: [0, 2, 4, 7, 9], bpm: 100, wave: 'triangle', pad: [0, 7, 12] },
  cave:   { root: 57, scale: [0, 3, 5, 7, 10], bpm: 70, wave: 'sine', pad: [0, 3, 7] },
  ruins:  { root: 55, scale: [0, 2, 3, 7, 8], bpm: 72, wave: 'sine', pad: [0, 3, 7] },
  high:   { root: 64, scale: [0, 2, 4, 7, 11], bpm: 92, wave: 'triangle', pad: [0, 4, 11] },
  isle:   { root: 65, scale: [0, 2, 4, 7, 9], bpm: 76, wave: 'sine', pad: [0, 4, 9] },
};
let mood = MOODS.town, step = 0, nextT = 0, musicTimer = null;
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
export function setMusicMood(mapId, opts = {}) {
  const k = opts.isle ? 'isle' : mapId === 'town' ? 'town' : mapId === 'meadow' ? 'field' : mapId === 'cave' ? 'cave'
    : mapId.startsWith('ruins') || mapId.startsWith('dg:') ? 'ruins' : mapId === 'highlands' ? 'high' : 'field';
  mood = MOODS[k];
}
function startMusic() {
  nextT = ac.currentTime + 0.2;
  musicTimer = setInterval(() => {
    if (!cfg.music) { nextT = ac.currentTime + 0.2; return; }
    const beat = 60 / mood.bpm / 2; // eighth notes
    while (nextT < ac.currentTime + 0.4) {
      const at = nextT - ac.currentTime;
      if (step % 16 === 0) { // pad chord every bar, changing root every 2 bars
        const shift = [0, 5, 7, 3][(step / 16) % 4] || 0;
        for (const iv of mood.pad) tone(hz(mood.root - 12 + shift + iv), beat * 16, { type: 'sine', vol: 0.05, at, bus: musicBus, attack: 0.4 });
      }
      if (Math.random() < 0.62) { // melody
        const deg = mood.scale[Math.floor(Math.random() * mood.scale.length)] + (Math.random() < 0.3 ? 12 : 0);
        tone(hz(mood.root + deg), beat * 1.8, { type: mood.wave, vol: 0.07, at, bus: musicBus, attack: 0.02 });
      }
      if (step % 4 === 0) tone(hz(mood.root - 24), beat * 3, { type: 'sine', vol: 0.06, at, bus: musicBus, attack: 0.02 }); // soft bass
      nextT += beat; step++;
    }
  }, 120);
}

// story voice lines follow the effects switch and the master volume
export function voiceOn() { return { on: cfg.sfx, vol: cfg.vol }; }
