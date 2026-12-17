// Game sound: effects and background music made with the Web Audio API (no sound files).
// Browsers only allow audio after the player touches or clicks the page, so unlock() is
// called from the first input. Settings are kept in localStorage.

const STORE = 'lto_sound';
const cfg = { sfx: true, music: true, vol: 0.7 };
try { Object.assign(cfg, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* defaults */ }
const saveCfg = () => { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch { /* private mode */ } };

let ac = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;

export function unlock() {
  if (playWhenUnlocked && track?.paused) playWhenUnlocked();
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  musicBus = ac.createGain();
  const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3200; musicBus.connect(soft); soft.connect(master);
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
  trackVol();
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
function noise(dur, { vol = 0.2, at = 0, freq = 1800, q = 1, type = 'bandpass', bus = sfxBus } = {}) {
  if (!ac) return;
  const t = ac.currentTime + at;
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(bus);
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

// ---- background music: short composed songs (made in code, no sound files).
// Each song is 8 bars of eighth notes. Melody tokens are scale degrees: "5" = 5th note,
// "1'" = an octave up, "7," = an octave down, "_" holds the note, "-" is a rest.
const SCALES = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], hmin: [0, 2, 3, 5, 7, 8, 11], lyd: [0, 2, 4, 6, 7, 9, 11] };
const SONGS = {
  // Brightwell Village: warm and calm
  town: { scale: 'maj', bpm: 88, lead: 'triangle', bass: 'half', drums: 0, arp: true, prog: [1, 6, 4, 5, 1, 4, 5, 1], mel: [
    "3 _ 5 _ 6 5 3 _", "1 _ 2 3 2 _ - -", "4 _ 6 _ 1' 6 4 _", "5 _ 4 3 2 _ - -",
    "3 _ 5 _ 6 5 3 _", "4 _ 6 5 4 3 2 1", "2 _ 4 _ 5 _ 7, _", "1 _ _ _ - - - -"] },
  // fields: bouncy, adventurous
  field: { scale: 'maj', bpm: 104, lead: 'square', bass: 'walk', drums: 1, arp: false, prog: [1, 5, 6, 4, 1, 5, 4, 5], mel: [
    "1 3 5 _ 5 6 5 3", "2 _ 7, 2 5 _ - -", "6, 1 3 _ 3 2 1 _", "4 _ 3 _ 2 _ - -",
    "1 3 5 _ 1' _ 7 6", "5 _ 4 3 2 _ 3 4", "4 _ 6 _ 5 4 3 2", "2 _ _ 3 5 _ - -"] },
  // caves: slow and echoing
  cave: { scale: 'min', bpm: 72, lead: 'sine', bass: 'whole', drums: 0, arp: true, prog: [1, 1, 6, 7, 1, 4, 6, 5], mel: [
    "5 _ _ _ - - 3 _", "1 _ 2 3 2 _ _ _", "- - 3 _ 6, _ 1 _", "7, _ _ _ 2 _ _ _",
    "5 _ 6 5 3 _ _ _", "4 _ _ 3 1 _ _ _", "3 _ 1 _ 6, _ _ _", "7, _ 2 _ 5, _ _ _"] },
  // ruins and dungeons: mysterious
  ruins: { scale: 'hmin', bpm: 76, lead: 'triangle', bass: 'half', drums: 1, arp: false, prog: [1, 6, 4, 5, 1, 6, 4, 5], mel: [
    "1 _ 2 3 _ _ 2 1", "7, _ _ _ 5, _ _ _", "6, _ 1 3 _ 2 1 _", "2 _ _ _ - - - -",
    "5 _ 6 5 _ 3 4 _", "3 _ 2 _ 1 _ _ _", "4 _ 3 _ 2 _ 1 _", "7, _ _ _ - - - -"] },
  // high places: airy and wide
  high: { scale: 'lyd', bpm: 94, lead: 'triangle', bass: 'half', drums: 1, arp: true, prog: [1, 2, 1, 2, 6, 4, 5, 5], mel: [
    "5 _ 1' _ 7 5 3 _", "2 _ 3 4 3 _ - -", "5 _ 1' _ 2' 1' 7 _", "6 _ _ _ - - - -",
    "3 _ 4 5 6 _ 5 3", "4 _ 3 2 1 _ - -", "2 _ 3 _ 5 _ 7 _", "6 _ 5 _ _ _ - -"] },
  // hard lands far out: tense
  dark: { scale: 'min', bpm: 84, lead: 'sawtooth', bass: 'pulse', drums: 1, arp: false, prog: [1, 7, 6, 7, 1, 7, 6, 5], mel: [
    "1 _ - 1 3 _ 2 1", "7, _ _ _ 5, _ - -", "6, _ 1 _ 3 _ 4 3", "2 _ _ _ - - - -",
    "5 _ 4 _ 3 _ 1 _", "2 _ 3 _ 2 _ 7, _", "1 _ 3 _ 6 _ 5 4", "5 _ _ _ 7, _ - -"] },
  // boss fights: fast and driving
  boss: { scale: 'hmin', bpm: 138, lead: 'sawtooth', bass: 'pulse', drums: 2, arp: false, prog: [1, 1, 6, 7, 1, 1, 4, 5], mel: [
    "1 _ 1 3 5 _ 3 1", "1 _ 1 3 6 _ 5 3", "6, _ 6, 1 3 _ 1 6,", "7, _ 7, 2 4 _ 2 7,",
    "1' _ 7 _ 5 _ 3 _", "1' _ 7 _ 6 _ 5 _", "4 _ 6 _ 1' _ 6 4", "5 _ 7 _ 2' _ 7 _"] },
};
// each map picks a song and a key (MIDI note of the key's root)
const ZONE = {
  town: ['town', 60], meadow: ['field', 62], cave: ['cave', 57], depths: ['cave', 55], ruins: ['ruins', 55],
  highlands: ['high', 64], cloudpass: ['high', 67], ember: ['dark', 57], frost: ['high', 62], gloom: ['dark', 55], storm: ['dark', 59],
  abyss: ['ruins', 53], astral: ['high', 65], void: ['dark', 53], inferno: ['boss', 52], glacier: ['high', 60],
  elder: ['field', 60], eternity: ['ruins', 58],
};
let song = SONGS.town, key = 60, zoneSong = ['town', 60], bossOn = false, step = 0, nextT = 0, musicTimer = null;
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
function pickSong() {
  const [name, k] = bossOn ? ['boss', zoneSong[1] - 2] : zoneSong;
  if (SONGS[name] !== song || k !== key) { song = SONGS[name]; key = k; step = 0; if (ac) nextT = ac.currentTime + 0.25; }
}
export function setMusicMood(mapId) {
  zoneSong = ZONE[mapId] || (mapId.startsWith('dg:') || mapId.startsWith('ruins') ? ['ruins', 55] : ['field', 62]);
  pickSong();
}
// boss music while a boss is close by
export function setBossMusic(on) { if (bossOn !== !!on) { bossOn = !!on; pickSong(); } }
export const musicNow = () => ({ song: Object.keys(SONGS).find((k) => SONGS[k] === song), key, boss: bossOn });

const parsed = new Map();
function bars(sg) { // tokens -> [{n (semitones above key) | null, len}] per bar, cached
  if (parsed.has(sg)) return parsed.get(sg);
  const sc = SCALES[sg.scale];
  const out = sg.mel.map((line) => {
    const tk = line.trim().split(/\s+/), notes = [];
    tk.forEach((t, i) => {
      const m = /^(\d)('*)(,*)$/.exec(t);
      if (!m) return;
      let len = 1; while (tk[i + len] === '_') len++;
      notes[i] = { n: sc[(+m[1] - 1) % 7] + 12 * (m[2].length - m[3].length), len };
    });
    return notes;
  });
  parsed.set(sg, out); return out;
}
function chordOf(sg, deg) { // triad on a scale degree, as semitones above the key
  const sc = SCALES[sg.scale], d = deg - 1;
  return [0, 2, 4].map((k) => sc[(d + k) % 7] + 12 * Math.floor((d + k) / 7));
}
function hit(kind, at) { // soft drums on the music bus
  if (kind === 'kick') tone(110, 0.18, { type: 'sine', vol: 0.16, at, slide: 0.35, bus: musicBus });
  else if (kind === 'snare') noise(0.12, { vol: 0.09, at, freq: 1800, q: 0.7, bus: musicBus });
  else noise(0.04, { vol: 0.035, at, freq: 7000, q: 1.2, type: 'highpass', bus: musicBus });
}
function startMusic() {
  nextT = ac.currentTime + 0.2;
  musicTimer = setInterval(() => {
    if (!cfg.music || track) { nextT = ac.currentTime + 0.2; return; }
    const beat = 60 / song.bpm / 2; // one eighth note
    if (nextT < ac.currentTime - 1) nextT = ac.currentTime + 0.05; // the tab was asleep
    while (nextT < ac.currentTime + 0.4) {
      const at = Math.max(0, nextT - ac.currentTime), bar = Math.floor(step / 8) % 8, pos = step % 8;
      const ch = chordOf(song, song.prog[bar]), root = key + ch[0];
      if (pos === 0) for (const iv of ch) tone(hz(key - 12 + iv), beat * 8, { type: 'sine', vol: 0.032, at, bus: musicBus, attack: 0.35 });
      const nt = bars(song)[bar][pos];
      if (nt) {
        tone(hz(key + nt.n), beat * nt.len * 0.92, { type: song.lead, vol: song.lead === 'sine' || song.lead === 'triangle' ? 0.075 : 0.032, at, bus: musicBus, attack: 0.015 });
        if (song.lead === 'sine') tone(hz(key + nt.n), beat * nt.len, { type: 'sine', vol: 0.02, at: at + beat * 1.5, bus: musicBus, attack: 0.02 }); // echo
      }
      const b = song.bass;
      if ((b === 'whole' && pos === 0) || (b === 'half' && pos % 4 === 0) || (b === 'walk' && pos % 2 === 0) || b === 'pulse') {
        const n = b === 'walk' && pos === 4 ? root - 24 + 7 : root - 24;
        tone(hz(n), beat * (b === 'whole' ? 7.5 : b === 'half' ? 3.6 : b === 'walk' ? 1.8 : 0.8), { type: b === 'pulse' ? 'triangle' : 'sine', vol: 0.07, at, bus: musicBus, attack: 0.01 });
      }
      if (song.arp && pos % 2 === 1) tone(hz(key + ch[(pos >> 1) % 3] + 12), beat * 1.6, { type: 'sine', vol: 0.022, at, bus: musicBus, attack: 0.01 });
      if (song.drums === 1 && pos % 2 === 0) hit(pos === 4 ? 'snare' : 'hat', at);
      if (song.drums === 2) { if (pos % 4 === 0) hit('kick', at); if (pos % 4 === 2) hit('snare', at); hit('hat', at); }
      nextT += beat; step++;
    }
  }, 120);
}

// a recorded music track (the Training Grounds theme) replaces the composed songs while it is set
let track = null, trackUrl = '';
function trackVol() { if (track) track.volume = Math.min(1, cfg.vol * 0.5); if (track) track.muted = !cfg.music; }
export function setMusicTrack(url) {
  if ((url || '') === trackUrl) return;
  trackUrl = url || '';
  if (track) { track.pause(); track = null; }
  if (!url) return;
  track = new Audio(url); track.loop = true; trackVol();
  const go = () => track && track.play().catch(() => { /* waits for the first tap */ });
  go(); playWhenUnlocked = go;
}
let playWhenUnlocked = null;
export const musicTrackNow = () => trackUrl;

// story voice lines follow the effects switch and the master volume
export function voiceOn() { return { on: cfg.sfx, vol: cfg.vol }; }
