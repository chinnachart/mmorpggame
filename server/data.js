// Game data for Lumina Tales Online. All names and designs here are original.

export const TICK_MS = 100;
export const INV_SLOTS = 30;
export const STACK_MAX = 99;

export const RACES = {
  human:    { name: 'Human',    hp: 1.0,  mp: 1.0,  atk: 1.0,  def: 1.0,  aspd: 1.0,  speed: 1.0 },
  sylvan:   { name: 'Sylvan',   hp: 0.95, mp: 1.2,  atk: 1.0,  def: 0.95, aspd: 0.92, speed: 1.05 },
  nocturne: { name: 'Nocturne', hp: 0.95, mp: 1.05, atk: 1.12, def: 0.9,  aspd: 1.0,  speed: 1.0 },
  automa:   { name: 'Automa',   hp: 1.1,  mp: 0.9,  atk: 1.0,  def: 1.2,  aspd: 1.05, speed: 0.95 },
};

// Skill kinds:
//   hit      single target, `hits` times `mult` damage
//   aoe      area around the target
//   aoeSelf  area around the caster (needs no target)
//   heal     heals caster and allies in `radius`
//   buff     self buff;  pbuff = party buff to allies in `radius`
// Optional `slow`: monsters hit move at this speed factor for `slowDur` seconds.
export const JOBS = {
  swordsman: {
    name: 'Swordsman', weapon: 'sword', hp: 110, mp: 30, atk: 12, def: 5, range: 1.4, aspd: 1.0,
    grow: { hp: 14, mp: 3, atk: 2.6, def: 1.6 },
    skills: [
      { id: 'slash', name: 'Power Slash', lvl: 1, mp: 8, cd: 3, kind: 'hit', mult: 2.5, hits: 1 },
      { id: 'whirl', name: 'Whirlwind', lvl: 4, mp: 14, cd: 6, kind: 'aoeSelf', mult: 1.7, radius: 2.3 },
      { id: 'guard', name: 'Iron Guard', lvl: 8, mp: 12, cd: 20, kind: 'buff', buff: { def: 1.7 }, dur: 10 },
    ],
  },
  archer: {
    name: 'Archer', weapon: 'bow', hp: 85, mp: 40, atk: 11, def: 3, range: 5, aspd: 1.1,
    grow: { hp: 10, mp: 4, atk: 2.6, def: 1.1 },
    skills: [
      { id: 'double', name: 'Double Shot', lvl: 1, mp: 8, cd: 3, kind: 'hit', mult: 1.4, hits: 2 },
      { id: 'rain', name: 'Arrow Rain', lvl: 4, mp: 16, cd: 7, kind: 'aoe', mult: 1.6, radius: 2.3 },
      { id: 'swift', name: 'Swift Wind', lvl: 8, mp: 14, cd: 20, kind: 'buff', buff: { aspd: 0.6, speed: 1.3 }, dur: 10 },
    ],
  },
  mage: {
    name: 'Mage', weapon: 'staff', hp: 70, mp: 70, atk: 13, def: 2, range: 5, aspd: 1.4,
    grow: { hp: 8, mp: 7, atk: 3, def: 0.9 },
    skills: [
      { id: 'fireball', name: 'Fireball', lvl: 1, mp: 10, cd: 3, kind: 'aoe', mult: 2.6, radius: 1.8 },
      { id: 'frost', name: 'Frost Nova', lvl: 4, mp: 16, cd: 8, kind: 'aoeSelf', mult: 1.4, radius: 2.8, slow: 0.45, slowDur: 4 },
      { id: 'meteor', name: 'Star Meteor', lvl: 8, mp: 30, cd: 12, kind: 'aoe', mult: 4.2, radius: 2.4 },
    ],
  },
  cleric: {
    name: 'Cleric', weapon: 'mace', hp: 90, mp: 60, atk: 9, def: 4, range: 3.5, aspd: 1.2,
    grow: { hp: 11, mp: 6, atk: 2.1, def: 1.3 },
    skills: [
      { id: 'heal', name: 'Bless Heal', lvl: 1, mp: 12, cd: 6, kind: 'heal', pct: 0.4, radius: 4 },
      { id: 'holy', name: 'Holy Light', lvl: 4, mp: 9, cd: 3, kind: 'hit', mult: 2.4, hits: 1, slow: 0.7, slowDur: 2 },
      { id: 'bless', name: 'Blessing', lvl: 8, mp: 20, cd: 25, kind: 'pbuff', buff: { atk: 1.25, def: 1.25 }, dur: 20, radius: 5 },
    ],
  },
};

// Item types: use (consumable), mat (material, sell only), equip (slot weapon/armor/acc).
// Weapon `wtype` must match the job's weapon. `sell` defaults to 40% of price.
export const ITEMS = {
  hp_potion: { name: 'Honey Potion', type: 'use', icon: '🍯', price: 10, use: { hp: 0.35 }, desc: 'Restores 35% HP.' },
  mp_potion: { name: 'Moon Tea', type: 'use', icon: '🍵', price: 14, use: { mp: 0.4 }, desc: 'Restores 40% MP.' },
  kin_egg:   { name: 'Kin Egg', type: 'use', icon: '🥚', price: 150, use: { kin: true }, desc: 'Hatches a Kin companion that fights by your side.' },

  jelly_gel:     { name: 'Jelly Gel', type: 'mat', icon: '💧', sell: 3, desc: 'Wobbly gel from a Jellopop.' },
  cap_spore:     { name: 'Cap Spore', type: 'mat', icon: '🍄', sell: 5, desc: 'Powdery spores from a Capling.' },
  hop_fluff:     { name: 'Hop Fluff', type: 'mat', icon: '☁️', sell: 8, desc: 'Soft fur from a Hopkin.' },
  boar_tusk:     { name: 'Boar Tusk', type: 'mat', icon: '🦷', sell: 14, desc: 'A sharp tusk from a Thornboar.' },
  bat_wing:      { name: 'Dusk Wing', type: 'mat', icon: '🦇', sell: 18, desc: 'A leathery wing from a Duskwing.' },
  crystal_shard: { name: 'Crystal Shard', type: 'mat', icon: '💎', sell: 25, desc: 'Glowing shard from the cavern.' },
  warden_core:   { name: 'Warden Core', type: 'mat', icon: '🔮', sell: 250, desc: 'The heart of a Crystal Warden.' },

  wood_sword:    { name: 'Wooden Sword',  type: 'equip', slot: 'weapon', wtype: 'sword', tier: 1, lvl: 1,  atk: 4,  price: 60,  icon: '🗡️' },
  iron_sword:    { name: 'Iron Sword',    type: 'equip', slot: 'weapon', wtype: 'sword', tier: 2, lvl: 5,  atk: 11, price: 300, icon: '🗡️' },
  crystal_blade: { name: 'Crystal Blade', type: 'equip', slot: 'weapon', wtype: 'sword', tier: 3, lvl: 10, atk: 22, sell: 400, icon: '🗡️' },
  short_bow:     { name: 'Short Bow',     type: 'equip', slot: 'weapon', wtype: 'bow',   tier: 1, lvl: 1,  atk: 4,  price: 60,  icon: '🏹' },
  hunter_bow:    { name: 'Hunter Bow',    type: 'equip', slot: 'weapon', wtype: 'bow',   tier: 2, lvl: 5,  atk: 11, price: 300, icon: '🏹' },
  crystal_bow:   { name: 'Crystal Bow',   type: 'equip', slot: 'weapon', wtype: 'bow',   tier: 3, lvl: 10, atk: 22, sell: 400, icon: '🏹' },
  oak_staff:     { name: 'Oak Staff',     type: 'equip', slot: 'weapon', wtype: 'staff', tier: 1, lvl: 1,  atk: 5,  mp: 10, price: 60,  icon: '🪄' },
  sage_staff:    { name: 'Sage Staff',    type: 'equip', slot: 'weapon', wtype: 'staff', tier: 2, lvl: 5,  atk: 12, mp: 25, price: 300, icon: '🪄' },
  crystal_staff: { name: 'Crystal Staff', type: 'equip', slot: 'weapon', wtype: 'staff', tier: 3, lvl: 10, atk: 24, mp: 50, sell: 400, icon: '🪄' },
  light_mace:    { name: 'Light Mace',    type: 'equip', slot: 'weapon', wtype: 'mace',  tier: 1, lvl: 1,  atk: 4,  mp: 5,  price: 60,  icon: '🔨' },
  holy_mace:     { name: 'Holy Mace',     type: 'equip', slot: 'weapon', wtype: 'mace',  tier: 2, lvl: 5,  atk: 10, mp: 20, price: 300, icon: '🔨' },
  crystal_mace:  { name: 'Crystal Mace',  type: 'equip', slot: 'weapon', wtype: 'mace',  tier: 3, lvl: 10, atk: 20, mp: 40, sell: 400, icon: '🔨' },

  cloth_tunic:   { name: 'Cloth Tunic',   type: 'equip', slot: 'armor', tier: 1, lvl: 1,  def: 3,  price: 50,  icon: '👕' },
  leather_vest:  { name: 'Leather Vest',  type: 'equip', slot: 'armor', tier: 2, lvl: 5,  def: 8,  hp: 20, price: 260, icon: '🦺' },
  guardian_coat: { name: 'Guardian Coat', type: 'equip', slot: 'armor', tier: 3, lvl: 10, def: 15, hp: 60, price: 900, icon: '🧥' },

  lucky_charm:   { name: 'Lucky Clover',  type: 'equip', slot: 'acc', tier: 1, lvl: 3,  atk: 2, def: 2, price: 140, icon: '🍀' },
  tusk_amulet:   { name: 'Tusk Amulet',   type: 'equip', slot: 'acc', tier: 2, lvl: 6,  atk: 4, hp: 40, sell: 120, icon: '📿' },
  warden_ring:   { name: 'Warden Ring',   type: 'equip', slot: 'acc', tier: 3, lvl: 12, atk: 8, def: 6, hp: 80, mp: 30, sell: 600, icon: '💍' },
};
for (const it of Object.values(ITEMS)) if (it.sell === undefined) it.sell = Math.floor((it.price || 0) * 0.4);

export const SHOPS = {
  general: ['hp_potion', 'mp_potion', 'kin_egg', 'lucky_charm'],
  smith: ['wood_sword', 'short_bow', 'oak_staff', 'light_mace', 'cloth_tunic', 'iron_sword', 'hunter_bow', 'sage_staff', 'holy_mace', 'leather_vest', 'guardian_coat'],
};

export const STARTER_WEAPON = { swordsman: 'wood_sword', archer: 'short_bow', mage: 'oak_staff', cleric: 'light_mace' };

// drops: [itemId, chance]
export const MOBS = {
  jellopop:  { name: 'Jellopop',  lvl: 1,  hp: 28,  atk: 6,  def: 0,  exp: 6,   gold: [1, 4],   speed: 1.4, aggro: false, aspd: 1.6, range: 1.2,
    drops: [['jelly_gel', 0.5], ['hp_potion', 0.06]] },
  capling:   { name: 'Capling',   lvl: 3,  hp: 50,  atk: 9,  def: 2,  exp: 12,  gold: [3, 7],   speed: 1.3, aggro: false, aspd: 1.5, range: 1.2,
    drops: [['cap_spore', 0.5], ['mp_potion', 0.08], ['lucky_charm', 0.01]] },
  hopkin:    { name: 'Hopkin',    lvl: 5,  hp: 75,  atk: 13, def: 3,  exp: 20,  gold: [5, 10],  speed: 2.2, aggro: false, aspd: 1.2, range: 1.2,
    drops: [['hop_fluff', 0.5], ['hp_potion', 0.1]] },
  thornboar: { name: 'Thornboar', lvl: 8,  hp: 140, atk: 20, def: 6,  exp: 40,  gold: [10, 20], speed: 2.0, aggro: true,  aspd: 1.5, range: 1.3,
    drops: [['boar_tusk', 0.45], ['tusk_amulet', 0.03], ['hp_potion', 0.12]] },
  duskwing:  { name: 'Duskwing',  lvl: 10, hp: 170, atk: 26, def: 6,  exp: 60,  gold: [14, 26], speed: 2.6, aggro: true,  aspd: 1.1, range: 1.3,
    drops: [['bat_wing', 0.45], ['mp_potion', 0.12]] },
  pebblor:   { name: 'Pebblor',   lvl: 12, hp: 320, atk: 32, def: 14, exp: 95,  gold: [20, 35], speed: 1.1, aggro: false, aspd: 1.8, range: 1.4,
    drops: [['crystal_shard', 0.5], ['crystal_blade', 0.015], ['crystal_bow', 0.015], ['crystal_staff', 0.015], ['crystal_mace', 0.015]] },
  warden:    { name: 'Crystal Warden', boss: true, lvl: 15, hp: 2400, atk: 48, def: 16, exp: 900, gold: [300, 500], speed: 1.4, aggro: true, aspd: 1.6, range: 1.9,
    respawn: 180, scale: 2,
    drops: [['warden_core', 1], ['warden_ring', 0.35], ['crystal_blade', 0.15], ['crystal_bow', 0.15], ['crystal_staff', 0.15], ['crystal_mace', 0.15]] },
};

// Kin companions. Stats grow with the Kin's own level.
export const KINS = {
  fluffkin:  { name: 'Fluffkin',  atk: 5, grow: 1.6, range: 1.4, aspd: 1.3, desc: 'A fluffy cloud-cat. Balanced fighter.' },
  emberkit:  { name: 'Emberkit',  atk: 7, grow: 2.0, range: 3.5, aspd: 1.6, desc: 'A little fire fox that spits embers.' },
  sproutling:{ name: 'Sproutling',atk: 3, grow: 1.0, range: 3.0, aspd: 1.5, heal: 0.12, desc: 'A leafy sprite that heals you when hurt.' },
};
export const kinExpToNext = (lvl) => Math.floor(20 * Math.pow(lvl, 1.5));

export function expToNext(lvl) {
  return Math.floor(15 * Math.pow(lvl, 1.7)) + 10;
}

// ---- Maps -----------------------------------------------------------------
// ground: 0 grass, 1 dirt, 2 water, 3 stone, 4 flowers, 5 cave floor, 6 deep chasm
// obj:    0 none, 1 tree, 2 rock, 3 wall (building), 4 lamp, 5 crystal
export const G = { GRASS: 0, DIRT: 1, WATER: 2, STONE: 3, FLOWER: 4, CAVE: 5, CHASM: 6 };
export const O = { NONE: 0, TREE: 1, ROCK: 2, WALL: 3, LAMP: 4, CRYSTAL: 5 };

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const grid = (w, h, v) => Array.from({ length: h }, () => new Array(w).fill(v));
function rect(g, x, y, w, h, v) {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = v;
}
function border(obj, w, h, gaps, v = O.TREE) {
  for (let i = 0; i < w; i++) { obj[0][i] = v; obj[h - 1][i] = v; }
  for (let j = 0; j < h; j++) { obj[j][0] = v; obj[j][w - 1] = v; }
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
      { id: 'n1', name: 'Elder Tomo', kind: 'shop', shop: 'general', x: 12.5, y: 13.5, look: { job: 'mage', hair: '#d8d8d8', body: '#6b4fa0' },
        text: 'Welcome, traveller! Potions, Moon Tea, and Kin Eggs — a Kin will be your loyal partner out in the wilds.' },
      { id: 'n2', name: 'Nurse Pia', kind: 'healer', x: 19.5, y: 13.5, look: { job: 'cleric', hair: '#ff9ab8', body: '#f4f4f4' } },
      { id: 'n3', name: 'Smith Garo', kind: 'shop', shop: 'smith', x: 12.5, y: 19.5, look: { job: 'swordsman', hair: '#c2602a', body: '#5a4a3a' },
        text: 'Hah! Need a better blade? Or bring me the loot you found — I buy anything.' },
    ],
    spawns: [],
  };
}

function makeMeadow() {
  const w = 40, h = 40, r = rng(42);
  const ground = grid(w, h, G.GRASS), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (r() < 0.09) ground[j][i] = G.FLOWER;
  rect(ground, 0, 19, 14, 2, G.DIRT);
  rect(ground, 20, 0, 2, 19, G.DIRT); // north trail to the cavern
  rect(ground, 14, 19, 8, 2, G.DIRT);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (i - 29) / 5, dy = (j - 9) / 3.5;
    if (dx * dx + dy * dy < 1) ground[j][i] = G.WATER;
  }
  border(obj, w, h, [[0, 19], [0, 20], [20, 0], [21, 0]]);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (ground[j][i] !== G.GRASS && ground[j][i] !== G.FLOWER) continue;
    if (i < 6 && j > 15 && j < 24) continue;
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
      { x: 20, y: 0, to: 'cave', tx: 17.5, ty: 33.5 },
      { x: 21, y: 0, to: 'cave', tx: 18.5, ty: 33.5 },
    ],
    npcs: [],
    spawns: [
      { type: 'jellopop', count: 10, area: [4, 4, 14, 34] },
      { type: 'capling', count: 7, area: [14, 22, 14, 14] },
      { type: 'hopkin', count: 6, area: [23, 14, 10, 10] },
      { type: 'thornboar', count: 5, area: [30, 18, 8, 18] },
    ],
  };
}

function makeCave() {
  const w = 36, h = 36, r = rng(99);
  const ground = grid(w, h, G.CAVE), obj = grid(w, h, O.NONE);
  // chasms
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (i - 8) / 4, b = (j - 10) / 3, c = (i - 27) / 3, d = (j - 22) / 5;
    if (a * a + b * b < 1 || c * c + d * d < 1) ground[j][i] = G.CHASM;
  }
  rect(ground, 17, 26, 2, 10, G.DIRT);
  border(obj, w, h, [[17, 35], [18, 35]], O.ROCK);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (ground[j][i] !== G.CAVE) continue;
    if (j > 27 && i > 13 && i < 22) continue;
    if (Math.hypot(i - 18, j - 7) < 5) continue; // boss arena
    const v = r();
    if (v < 0.04) obj[j][i] = O.CRYSTAL;
    else if (v < 0.08) obj[j][i] = O.ROCK;
  }
  return {
    id: 'cave', name: 'Crystal Cavern', w, h, ground, obj, safe: false, dark: true,
    spawn: { x: 17.5, y: 33.5 },
    portals: [
      { x: 17, y: 35, to: 'meadow', tx: 20.5, ty: 1.5 },
      { x: 18, y: 35, to: 'meadow', tx: 21.5, ty: 1.5 },
    ],
    npcs: [],
    spawns: [
      { type: 'duskwing', count: 7, area: [3, 16, 12, 16] },
      { type: 'duskwing', count: 4, area: [22, 4, 10, 10] },
      { type: 'pebblor', count: 7, area: [20, 14, 12, 18] },
      { type: 'warden', count: 1, area: [17, 6, 2, 2] },
    ],
  };
}

export function buildMaps() {
  const maps = { town: makeTown(), meadow: makeMeadow(), cave: makeCave() };
  for (const m of Object.values(maps)) {
    m.blocked = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y);
      if (i < 0 || j < 0 || i >= m.w || j >= m.h) return true;
      const g = m.ground[j][i];
      if (g === G.WATER || g === G.CHASM) return true;
      return m.obj[j][i] !== O.NONE;
    };
  }
  return maps;
}
