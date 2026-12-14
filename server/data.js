// Game data for Lumina Tales Online (Phase 0 prototype).
// All names and designs here are original.

export const TICK_MS = 100;

export const RACES = {
  human:    { name: 'Human',    hp: 1.0,  mp: 1.0,  atk: 1.0,  def: 1.0,  aspd: 1.0,  speed: 1.0 },
  sylvan:   { name: 'Sylvan',   hp: 0.95, mp: 1.2,  atk: 1.0,  def: 0.95, aspd: 0.92, speed: 1.05 },
  nocturne: { name: 'Nocturne', hp: 0.95, mp: 1.05, atk: 1.12, def: 0.9,  aspd: 1.0,  speed: 1.0 },
  automa:   { name: 'Automa',   hp: 1.1,  mp: 0.9,  atk: 1.0,  def: 1.2,  aspd: 1.05, speed: 0.95 },
};

// Per-level growth is added for each level above 1.
export const JOBS = {
  swordsman: {
    name: 'Swordsman', hp: 110, mp: 30, atk: 12, def: 5, range: 1.4, aspd: 1.0,
    grow: { hp: 14, mp: 3, atk: 2.6, def: 1.6 },
    skill: { id: 'slash', name: 'Power Slash', mp: 8, cd: 3, kind: 'hit', mult: 2.5, hits: 1 },
  },
  archer: {
    name: 'Archer', hp: 85, mp: 40, atk: 11, def: 3, range: 5, aspd: 1.1,
    grow: { hp: 10, mp: 4, atk: 2.6, def: 1.1 },
    skill: { id: 'double', name: 'Double Shot', mp: 8, cd: 3, kind: 'hit', mult: 1.4, hits: 2 },
  },
  mage: {
    name: 'Mage', hp: 70, mp: 70, atk: 13, def: 2, range: 5, aspd: 1.4,
    grow: { hp: 8, mp: 7, atk: 3, def: 0.9 },
    skill: { id: 'fireball', name: 'Fireball', mp: 10, cd: 3, kind: 'aoe', mult: 2.6, radius: 1.8 },
  },
  cleric: {
    name: 'Cleric', hp: 90, mp: 60, atk: 9, def: 4, range: 3.5, aspd: 1.2,
    grow: { hp: 11, mp: 6, atk: 2.1, def: 1.3 },
    skill: { id: 'heal', name: 'Bless Heal', mp: 12, cd: 6, kind: 'heal', pct: 0.4, radius: 4 },
  },
};

export const MOBS = {
  jellopop:  { name: 'Jellopop',  lvl: 1, hp: 28,  atk: 6,  def: 0, exp: 6,  gold: [1, 4],   speed: 1.4, aggro: false, aspd: 1.6, range: 1.2, potion: 0.06 },
  capling:   { name: 'Capling',   lvl: 3, hp: 50,  atk: 9,  def: 2, exp: 12, gold: [3, 7],   speed: 1.3, aggro: false, aspd: 1.5, range: 1.2, potion: 0.08 },
  hopkin:    { name: 'Hopkin',    lvl: 5, hp: 75,  atk: 13, def: 3, exp: 20, gold: [5, 10],  speed: 2.2, aggro: false, aspd: 1.2, range: 1.2, potion: 0.1 },
  thornboar: { name: 'Thornboar', lvl: 8, hp: 140, atk: 20, def: 6, exp: 40, gold: [10, 20], speed: 2.0, aggro: true,  aspd: 1.5, range: 1.3, potion: 0.15 },
};

export const POTION = { name: 'Honey Potion', heal: 0.35, price: 10, cd: 1.5 };

export function expToNext(lvl) {
  return Math.floor(15 * Math.pow(lvl, 1.7)) + 10;
}

// ---- Maps -----------------------------------------------------------------
// ground: 0 grass, 1 dirt, 2 water, 3 stone, 4 flowers
// obj:    0 none, 1 tree, 2 rock, 3 wall (building), 4 lamp
export const G = { GRASS: 0, DIRT: 1, WATER: 2, STONE: 3, FLOWER: 4 };
export const O = { NONE: 0, TREE: 1, ROCK: 2, WALL: 3, LAMP: 4 };

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function grid(w, h, v) {
  return Array.from({ length: h }, () => new Array(w).fill(v));
}

function rect(g, x, y, w, h, v) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = v;
}

function border(obj, w, h, gaps) {
  for (let i = 0; i < w; i++) { obj[0][i] = O.TREE; obj[h - 1][i] = O.TREE; }
  for (let j = 0; j < h; j++) { obj[j][0] = O.TREE; obj[j][w - 1] = O.TREE; }
  for (const [x, y] of gaps) obj[y][x] = O.NONE;
}

function makeTown() {
  const w = 32, h = 32, r = rng(7);
  const ground = grid(w, h, G.GRASS), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (r() < 0.06) ground[j][i] = G.FLOWER;
  rect(ground, 10, 10, 12, 12, G.STONE);
  rect(ground, 22, 15, 10, 2, G.DIRT);
  rect(ground, 15, 22, 2, 6, G.DIRT);
  rect(ground, 15, 4, 2, 6, G.DIRT);
  rect(ground, 15, 15, 2, 2, G.WATER); // fountain
  border(obj, w, h, [[31, 15], [31, 16]]);
  for (const [x, y] of [[4, 4], [24, 4], [4, 24], [24, 23], [12, 3]]) rect(obj, x, y, 4, 3, O.WALL);
  for (const [x, y] of [[10, 10], [21, 10], [10, 21], [21, 21]]) obj[y][x] = O.LAMP;
  for (const [x, y] of [[6, 14], [7, 18], [26, 12], [27, 19], [19, 26], [9, 27]]) obj[y][x] = O.TREE;
  return {
    id: 'town', name: 'Brightwell Village', w, h, ground, obj, safe: true,
    spawn: { x: 16.5, y: 19.5 },
    portals: [
      { x: 31, y: 15, to: 'meadow', tx: 2.5, ty: 19.5 },
      { x: 31, y: 16, to: 'meadow', tx: 2.5, ty: 20.5 },
    ],
    npcs: [
      { id: 'n1', name: 'Elder Tomo', kind: 'shop', x: 12.5, y: 13.5, look: { hair: '#d8d8d8', body: '#6b4fa0' } },
      { id: 'n2', name: 'Nurse Pia', kind: 'healer', x: 19.5, y: 13.5, look: { hair: '#ff9ab8', body: '#f4f4f4' } },
    ],
    spawns: [],
  };
}

function makeMeadow() {
  const w = 40, h = 40, r = rng(42);
  const ground = grid(w, h, G.GRASS), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (r() < 0.09) ground[j][i] = G.FLOWER;
  rect(ground, 0, 19, 14, 2, G.DIRT);
  // pond
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (i - 27) / 5, dy = (j - 9) / 3.5;
    if (dx * dx + dy * dy < 1) ground[j][i] = G.WATER;
  }
  border(obj, w, h, [[0, 19], [0, 20]]);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (ground[j][i] !== G.GRASS && ground[j][i] !== G.FLOWER) continue;
    if (i < 6 && j > 15 && j < 24) continue; // keep entrance clear
    const v = r();
    if (v < 0.05) obj[j][i] = O.TREE;
    else if (v < 0.07) obj[j][i] = O.ROCK;
  }
  return {
    id: 'meadow', name: 'Whisperleaf Meadow', w, h, ground, obj, safe: false,
    spawn: { x: 2.5, y: 19.5 },
    portals: [
      { x: 0, y: 19, to: 'town', tx: 29.5, ty: 15.5 },
      { x: 0, y: 20, to: 'town', tx: 29.5, ty: 16.5 },
    ],
    npcs: [],
    spawns: [
      { type: 'jellopop', count: 10, area: [4, 4, 16, 34] },
      { type: 'capling', count: 7, area: [14, 22, 14, 14] },
      { type: 'hopkin', count: 6, area: [18, 14, 12, 12] },
      { type: 'thornboar', count: 4, area: [30, 18, 8, 18] },
    ],
  };
}

export function buildMaps() {
  const maps = { town: makeTown(), meadow: makeMeadow() };
  for (const m of Object.values(maps)) {
    m.blocked = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y);
      if (i < 0 || j < 0 || i >= m.w || j >= m.h) return true;
      if (m.ground[j][i] === G.WATER) return true;
      if (m.obj[j][i] !== O.NONE) return true;
      return false;
    };
  }
  return maps;
}
