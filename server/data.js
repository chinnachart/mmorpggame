// Game data for Lumina Tales Online. All names and designs here are original.
// Maps live in maps.js, quests in quests.js.

export const TICK_MS = 100;
export const INV_SLOTS = 40;
export const STACK_MAX = 99;
export const PARTY_MAX = 4;
export const GUILD_COST = 500;

export const RACES = {
  human:    { name: 'Human',    hp: 1.0,  mp: 1.0,  atk: 1.0,  def: 1.0,  aspd: 1.0,  speed: 1.0 },
  sylvan:   { name: 'Sylvan',   hp: 0.95, mp: 1.2,  atk: 1.0,  def: 0.95, aspd: 0.92, speed: 1.05 },
  nocturne: { name: 'Nocturne', hp: 0.95, mp: 1.05, atk: 1.12, def: 0.9,  aspd: 1.0,  speed: 1.0 },
  automa:   { name: 'Automa',   hp: 1.1,  mp: 0.9,  atk: 1.0,  def: 1.2,  aspd: 1.05, speed: 0.95 },
};

// Job tiers: 1 = base job, 2 = advanced (Lv 20 + quest), 3 = master (Lv 40 + quest).
export const TIER_MULT = [1, 1, 1.15, 1.3];
export const TIER_LEVEL = [0, 1, 20, 40];

// Skill kinds:
//   hit      single target, `hits` times `mult` damage
//   aoe      area around the target
//   aoeSelf  area around the caster (needs no target); optional healSelf
//   chain    hits the target and up to `jumps` monsters near it
//   heal     heals caster and allies in `radius` (`pct` of max HP)
//   buff     self buff;  pbuff = party buff to allies in `radius`
//   revive   revives fallen players in `radius`
// Optional `slow`: monsters hit move at this speed factor for `slowDur` seconds.
export const JOBS = {
  swordsman: {
    names: ['Swordsman', 'Knight', 'Paladin'], weapon: 'sword', hp: 110, mp: 30, atk: 12, def: 5, range: 1.4, aspd: 1.0,
    grow: { hp: 14, mp: 3, atk: 2.6, def: 1.6 },
    skills: [
      { id: 'slash', name: 'Power Slash', lvl: 1, mp: 8, cd: 3, kind: 'hit', mult: 2.5, hits: 1 },
      { id: 'whirl', name: 'Whirlwind', lvl: 4, mp: 14, cd: 6, kind: 'aoeSelf', mult: 1.7, radius: 2.3 },
      { id: 'guard', name: 'Iron Guard', lvl: 8, mp: 12, cd: 20, kind: 'buff', buff: { def: 1.7 }, dur: 10 },
      { id: 'bash', name: 'Shield Bash', lvl: 20, tier: 2, mp: 20, cd: 6, kind: 'hit', mult: 3.4, hits: 1, slow: 0.1, slowDur: 2 },
      { id: 'warcry', name: 'War Cry', lvl: 25, tier: 2, mp: 30, cd: 30, kind: 'pbuff', buff: { atk: 1.3 }, dur: 20, radius: 5 },
      { id: 'judgement', name: 'Judgement', lvl: 40, tier: 3, mp: 50, cd: 14, kind: 'aoeSelf', mult: 4.5, radius: 3, healSelf: 0.2 },
    ],
  },
  archer: {
    names: ['Archer', 'Ranger', 'Starshot'], weapon: 'bow', hp: 85, mp: 40, atk: 11, def: 3, range: 5, aspd: 1.1,
    grow: { hp: 10, mp: 4, atk: 2.6, def: 1.1 },
    skills: [
      { id: 'double', name: 'Double Shot', lvl: 1, mp: 8, cd: 3, kind: 'hit', mult: 1.4, hits: 2 },
      { id: 'rain', name: 'Arrow Rain', lvl: 4, mp: 16, cd: 7, kind: 'aoe', mult: 1.6, radius: 2.3 },
      { id: 'swift', name: 'Swift Wind', lvl: 8, mp: 14, cd: 20, kind: 'buff', buff: { aspd: 0.6, speed: 1.3 }, dur: 10 },
      { id: 'pierce', name: 'Piercing Arrow', lvl: 20, tier: 2, mp: 22, cd: 5, kind: 'hit', mult: 4.2, hits: 1 },
      { id: 'snare', name: 'Snare Trap', lvl: 25, tier: 2, mp: 26, cd: 10, kind: 'aoe', mult: 2.2, radius: 2.5, slow: 0.3, slowDur: 5 },
      { id: 'starfall', name: 'Starfall Volley', lvl: 40, tier: 3, mp: 55, cd: 14, kind: 'aoe', mult: 5.2, radius: 3 },
    ],
  },
  mage: {
    names: ['Mage', 'Sorcerer', 'Archmage'], weapon: 'staff', hp: 70, mp: 70, atk: 13, def: 2, range: 5, aspd: 1.4,
    grow: { hp: 8, mp: 7, atk: 3, def: 0.9 },
    skills: [
      { id: 'fireball', name: 'Fireball', lvl: 1, mp: 10, cd: 3, kind: 'aoe', mult: 2.6, radius: 1.8 },
      { id: 'frost', name: 'Frost Nova', lvl: 4, mp: 16, cd: 8, kind: 'aoeSelf', mult: 1.4, radius: 2.8, slow: 0.45, slowDur: 4 },
      { id: 'meteor', name: 'Star Meteor', lvl: 8, mp: 30, cd: 12, kind: 'aoe', mult: 4.2, radius: 2.4 },
      { id: 'chain', name: 'Chain Lightning', lvl: 20, tier: 2, mp: 28, cd: 5, kind: 'chain', mult: 3.2, jumps: 3 },
      { id: 'focus', name: 'Arcane Focus', lvl: 25, tier: 2, mp: 30, cd: 30, kind: 'buff', buff: { atk: 1.4 }, dur: 15 },
      { id: 'nova', name: 'Astral Nova', lvl: 40, tier: 3, mp: 70, cd: 15, kind: 'aoeSelf', mult: 6, radius: 3.6 },
    ],
  },
  cleric: {
    names: ['Cleric', 'Priest', 'Saint'], weapon: 'mace', hp: 90, mp: 60, atk: 9, def: 4, range: 3.5, aspd: 1.2,
    grow: { hp: 11, mp: 6, atk: 2.1, def: 1.3 },
    skills: [
      { id: 'heal', name: 'Bless Heal', lvl: 1, mp: 12, cd: 6, kind: 'heal', pct: 0.4, radius: 4 },
      { id: 'holy', name: 'Holy Light', lvl: 4, mp: 9, cd: 3, kind: 'hit', mult: 2.4, hits: 1, slow: 0.7, slowDur: 2 },
      { id: 'bless', name: 'Blessing', lvl: 8, mp: 20, cd: 25, kind: 'pbuff', buff: { atk: 1.25, def: 1.25 }, dur: 20, radius: 5 },
      { id: 'sanctuary', name: 'Sanctuary', lvl: 20, tier: 2, mp: 35, cd: 12, kind: 'heal', pct: 0.6, radius: 6 },
      { id: 'smite', name: 'Smite', lvl: 25, tier: 2, mp: 20, cd: 4, kind: 'hit', mult: 3.6, hits: 1 },
      { id: 'revive', name: 'Miracle', lvl: 40, tier: 3, mp: 60, cd: 60, kind: 'revive', radius: 6 },
    ],
  },
};
export const jobName = (job, tier) => JOBS[job].names[Math.max(0, (tier || 1) - 1)];

// ---------------------------------------------------------------- items
// Item types: use (consumable), mat (material), equip (slot weapon/armor/acc/cos),
// furn (furniture for the Sky Isle, `obj` = map object code), seed (plant on the isle).
// Weapon `wtype` must match the job's weapon. `sell` defaults to 40% of price.
export const ITEMS = {
  hp_potion:    { name: 'Honey Potion', type: 'use', icon: '🍯', price: 10, use: { hp: 0.35 }, desc: 'Restores 35% HP.' },
  mp_potion:    { name: 'Moon Tea', type: 'use', icon: '🍵', price: 14, use: { mp: 0.4 }, desc: 'Restores 40% MP.' },
  hi_hp_potion: { name: 'Royal Honey', type: 'use', icon: '🍮', price: 45, use: { hp: 0.65 }, desc: 'Restores 65% HP.' },
  hi_mp_potion: { name: 'Starlight Tea', type: 'use', icon: '🧋', price: 55, use: { mp: 0.65 }, desc: 'Restores 65% MP.' },
  return_scroll:{ name: 'Return Feather', type: 'use', icon: '🪶', price: 30, use: { home: true }, desc: 'Flies you back to Brightwell Village.' },
  kin_egg:      { name: 'Kin Egg', type: 'use', icon: '🥚', price: 150, use: { kin: true }, desc: 'Hatches a Kin companion that fights by your side.' },
  kin_treat:    { name: 'Kin Treat', type: 'use', icon: '🍪', price: 40, use: { kinExp: 0.5 }, desc: 'Your Kin gains half a level of growth.' },
  shop_puppet:  { name: 'Shop Puppet', type: 'use', icon: '🎎', price: 800, use: { vendor: true }, desc: 'Sets up a puppet stall in Brightwell that sells your goods, even while you are offline.' },
  jelly_doll:   { name: 'Jelly Doll', type: 'use', icon: '🫧', sell: 30, use: { doll: 'jellopop' }, desc: 'Become a bouncy Jellopop for 5 minutes. HP +40%, DEF +30%, slower.' },
  boar_doll:    { name: 'Boar Doll', type: 'use', icon: '🐗', sell: 60, use: { doll: 'thornboar' }, desc: 'Become a Thornboar for 5 minutes. ATK +25%, faster.' },
  bat_doll:     { name: 'Bat Doll', type: 'use', icon: '🦇', sell: 80, use: { doll: 'duskwing' }, desc: 'Become a Duskwing for 5 minutes. Much faster, quicker attacks.' },
  crystal_doll: { name: 'Crystal Doll', type: 'use', icon: '💠', sell: 300, use: { doll: 'warden' }, desc: 'Become a Crystal Warden for 5 minutes. All stats +20%.' },
  sky_seed:     { name: 'Sky Seed', type: 'seed', icon: '🌱', price: 20, desc: 'Plant it in a garden plot on your Sky Isle. Grows into herbs in 5 minutes.' },

  jelly_gel:     { name: 'Jelly Gel', type: 'mat', icon: '💧', sell: 3, desc: 'Wobbly gel from a Jellopop.' },
  cap_spore:     { name: 'Cap Spore', type: 'mat', icon: '🍄', sell: 5, desc: 'Powdery spores from a Capling.' },
  hop_fluff:     { name: 'Hop Fluff', type: 'mat', icon: '☁️', sell: 8, desc: 'Soft fur from a Hopkin.' },
  boar_tusk:     { name: 'Boar Tusk', type: 'mat', icon: '🦷', sell: 14, desc: 'A sharp tusk from a Thornboar.' },
  bat_wing:      { name: 'Dusk Wing', type: 'mat', icon: '🪽', sell: 18, desc: 'A leathery wing from a Duskwing.' },
  crystal_shard: { name: 'Crystal Shard', type: 'mat', icon: '💎', sell: 25, desc: 'Glowing shard from the cavern.' },
  warden_core:   { name: 'Warden Core', type: 'mat', icon: '🔮', sell: 250, desc: 'The heart of a Crystal Warden.' },
  copper_ore:    { name: 'Copper Ore', type: 'mat', icon: '🟤', sell: 6, desc: 'Mined from copper veins in the meadow.' },
  silver_ore:    { name: 'Silver Ore', type: 'mat', icon: '⚪', sell: 20, desc: 'Mined from silver veins in the cavern. Mining Lv 5.' },
  star_fragment: { name: 'Star Fragment', type: 'mat', icon: '🌠', sell: 60, desc: 'A piece of a fallen star from the Highlands.' },
  sunpetal:      { name: 'Sunpetal', type: 'mat', icon: '🌼', sell: 5, desc: 'A warm yellow herb.' },
  mooncap_herb:  { name: 'Mooncap', type: 'mat', icon: '🌿', sell: 7, desc: 'A cool silvery herb.' },
  minnow:        { name: 'Minnow', type: 'mat', icon: '🐟', sell: 6, desc: 'A small fish. Kin love them.' },
  goldfin:       { name: 'Goldfin', type: 'mat', icon: '🐠', sell: 30, desc: 'A rare golden fish. Fishing Lv 4.' },
  crab_shell:    { name: 'Ruin Shell', type: 'mat', icon: '🦀', sell: 35, desc: 'A hard shell from the Sunken Ruins.' },
  tide_pearl:    { name: 'Tide Pearl', type: 'mat', icon: '🦪', sell: 400, desc: 'Dropped by the Tidecaller.' },
  drake_scale:   { name: 'Drake Scale', type: 'mat', icon: '🐉', sell: 900, desc: 'A shimmering scale of the Starfall Drake.' },
  upgrade_stone: { name: 'Upgrade Stone', type: 'mat', icon: '💠', sell: 8, desc: 'Dropped by monsters. Smith Garo uses it to enhance weapons and armor (+1 … +10).' },
  event_token:   { name: 'Lantern Token', type: 'mat', icon: '🏮', sell: 0, desc: 'Festival token. Trade with Festival Host Mimi.' },

  cloth_tunic:   { name: 'Cloth Tunic',   type: 'equip', slot: 'armor', tier: 1, lvl: 1,  def: 3,  price: 50,  icon: '👕' },
  leather_vest:  { name: 'Leather Vest',  type: 'equip', slot: 'armor', tier: 2, lvl: 5,  def: 8,  hp: 20, price: 260, icon: '🦺' },
  guardian_coat: { name: 'Guardian Coat', type: 'equip', slot: 'armor', tier: 3, lvl: 10, def: 15, hp: 60, price: 900, icon: '🧥' },
  silver_mail:   { name: 'Silver Mail',   type: 'equip', slot: 'armor', tier: 3, lvl: 15, def: 22, hp: 90, price: 1800, sell: 500, icon: '🥋' },
  tidal_mail:    { name: 'Tidal Mail',    type: 'equip', slot: 'armor', tier: 4, lvl: 22, def: 30, hp: 140, price: 4000, sell: 900, icon: '🧜' },
  starweave:     { name: 'Starweave Robe',type: 'equip', slot: 'armor', tier: 4, lvl: 30, def: 40, hp: 200, price: 3500, icon: '👘' },
  drake_armor:   { name: 'Drakeguard',    type: 'equip', slot: 'armor', tier: 5, lvl: 40, def: 55, hp: 320, sell: 3000, icon: '🛡️' },

  lucky_charm:   { name: 'Lucky Clover',  type: 'equip', slot: 'acc', tier: 1, lvl: 3,  atk: 2, def: 2, price: 140, icon: '🍀' },
  tusk_amulet:   { name: 'Tusk Amulet',   type: 'equip', slot: 'acc', tier: 2, lvl: 6,  atk: 4, hp: 40, price: 500, sell: 120, icon: '📿' },
  copper_ring:   { name: 'Copper Ring',   type: 'equip', slot: 'acc', tier: 2, lvl: 8,  atk: 5, def: 4, price: 450, sell: 90, icon: '🟠' },
  warden_ring:   { name: 'Warden Ring',   type: 'equip', slot: 'acc', tier: 3, lvl: 12, atk: 8, def: 6, hp: 80, mp: 30, sell: 600, icon: '💍' },
  silver_charm:  { name: 'Silver Charm',  type: 'equip', slot: 'acc', tier: 3, lvl: 18, atk: 10, mp: 60, hp: 60, price: 1800, sell: 450, icon: '🔘' },
  pearl_pendant: { name: 'Pearl Pendant', type: 'equip', slot: 'acc', tier: 4, lvl: 24, atk: 14, def: 10, hp: 120, price: 3800, sell: 900, icon: '🫧' },
  star_brooch:   { name: 'Star Brooch',   type: 'equip', slot: 'acc', tier: 4, lvl: 34, atk: 20, def: 14, hp: 160, mp: 60, price: 5000, icon: '⭐' },
  drake_eye:     { name: 'Drake Eye',     type: 'equip', slot: 'acc', tier: 5, lvl: 42, atk: 30, def: 20, hp: 250, mp: 100, sell: 3500, icon: '🧿' },

  cat_ears:      { name: 'Cat Ears',      type: 'equip', slot: 'cos', lvl: 1, price: 300, icon: '🐱', desc: 'Cosmetic. Purr.' },
  flower_crown:  { name: 'Flower Crown',  type: 'equip', slot: 'cos', lvl: 1, sell: 40, icon: '💐', desc: 'Cosmetic. Woven from Sunpetals.' },
  lantern_hat:   { name: 'Lantern Hat',   type: 'equip', slot: 'cos', lvl: 1, sell: 0, icon: '🏮', desc: 'Cosmetic. Lantern Festival prize.' },
  star_crown:    { name: 'Star Crown',    type: 'equip', slot: 'cos', lvl: 1, sell: 2000, icon: '👑', desc: 'Cosmetic. Proof of slaying the Starfall Drake.' },

  wood_chair:     { name: 'Wooden Chair',   type: 'furn', obj: 20, icon: '🪑', price: 80, desc: 'Furniture for your Sky Isle.' },
  round_table:    { name: 'Round Table',    type: 'furn', obj: 21, icon: '🟫', price: 120, desc: 'Furniture for your Sky Isle.' },
  flower_pot:     { name: 'Flower Pot',     type: 'furn', obj: 22, icon: '🪴', price: 60, desc: 'Furniture for your Sky Isle.' },
  garden_lantern: { name: 'Garden Lantern', type: 'furn', obj: 23, icon: '🏮', price: 150, desc: 'Furniture for your Sky Isle.' },
  cozy_bed:       { name: 'Cozy Bed',       type: 'furn', obj: 24, icon: '🛏️', price: 300, desc: 'Furniture for your Sky Isle.' },
  bookshelf:      { name: 'Bookshelf',      type: 'furn', obj: 25, icon: '📚', price: 250, desc: 'Furniture for your Sky Isle.' },
  soft_rug:       { name: 'Soft Rug',       type: 'furn', obj: 26, icon: '🟪', price: 100, desc: 'Furniture you can walk on.' },
  crystal_lamp:   { name: 'Crystal Lamp',   type: 'furn', obj: 27, icon: '💡', sell: 120, desc: 'Crafted furniture that glows softly.' },
};

// Weapon lines are generated: [suffix per weapon type, tier, level, atk, extra mp for casters, source]
const WEAPON_TYPES = {
  sword: { icon: '🗡️', names: ['Wooden Sword', 'Iron Sword', 'Crystal Blade', 'Silver Saber', 'Tidal Edge', 'Starforged Sword', 'Drakefang Sword'] },
  bow:   { icon: '🏹', names: ['Short Bow', 'Hunter Bow', 'Crystal Bow', 'Silver Longbow', 'Tidal Bow', 'Starforged Bow', 'Drakefang Bow'] },
  staff: { icon: '🪄', names: ['Oak Staff', 'Sage Staff', 'Crystal Staff', 'Silver Rod', 'Tidal Staff', 'Starforged Staff', 'Drakefang Staff'] },
  mace:  { icon: '🔨', names: ['Light Mace', 'Holy Mace', 'Crystal Mace', 'Silver Mace', 'Tidal Mace', 'Starforged Mace', 'Drakefang Mace'] },
};
const WEAPON_LINE = [ // tier, lvl, atk, mp, price|sell
  ['wood', 1, 1, 4, 5, { price: 60 }], ['iron', 2, 5, 11, 20, { price: 300 }], ['crystal', 3, 10, 22, 40, { price: 1200, sell: 400 }],
  ['silver', 3, 15, 28, 55, { price: 2400, sell: 600 }], ['tidal', 4, 22, 36, 70, { price: 4800, sell: 1100 }], ['star', 4, 30, 46, 90, { price: 9000, sell: 1800 }],
  ['drake', 5, 40, 60, 120, { sell: 4000 }],
];
export const WEAPON_IDS = {}; // e.g. WEAPON_IDS.sword.iron = 'iron_sword'
for (const [wtype, w] of Object.entries(WEAPON_TYPES)) {
  WEAPON_IDS[wtype] = {};
  WEAPON_LINE.forEach(([key, tier, lvl, atk, mp, cost], i) => {
    const id = `${key}_${wtype}`;
    WEAPON_IDS[wtype][key] = id;
    const caster = wtype === 'staff' || wtype === 'mace';
    ITEMS[id] = { name: w.names[i], type: 'equip', slot: 'weapon', wtype, tier, lvl, atk: wtype === 'mace' ? Math.round(atk * 0.9) : atk, ...(caster ? { mp: wtype === 'staff' ? mp : Math.round(mp * 0.8) } : {}), icon: w.icon, ...cost };
  });
}
for (const it of Object.values(ITEMS)) if (it.sell === undefined) it.sell = Math.floor((it.price || 0) * 0.4);

// look indexes the client draws: weapon line 1 (wood) … 7 (drake), armor look 1 … 7
export const WEAPON_LOOK = {};
for (const ids of Object.values(WEAPON_IDS)) WEAPON_LINE.forEach(([key], i) => { WEAPON_LOOK[ids[key]] = i + 1; });
export const ARMOR_LOOK = Object.fromEntries(['cloth_tunic', 'leather_vest', 'guardian_coat', 'silver_mail', 'tidal_mail', 'starweave', 'drake_armor'].map((id, i) => [id, i + 1]));
export const WTYPES = Object.keys(WEAPON_TYPES);
const wl = (key) => WTYPES.map((t) => WEAPON_IDS[t][key]);

export const SHOPS = {
  general: ['hp_potion', 'mp_potion', 'hi_hp_potion', 'hi_mp_potion', 'return_scroll', 'kin_egg', 'kin_treat', 'shop_puppet', 'lucky_charm', 'cat_ears'],
  // Smith Garo: gear for every job, bought with gold from monsters (only your own job's weapons are listed)
  smith: [...wl('wood'), ...wl('iron'), ...wl('crystal'), ...wl('silver'), ...wl('tidal'), ...wl('star'),
    'cloth_tunic', 'leather_vest', 'guardian_coat', 'silver_mail', 'tidal_mail',
    'lucky_charm', 'tusk_amulet', 'copper_ring', 'silver_charm', 'pearl_pendant'],
  furniture: ['sky_seed', 'wood_chair', 'round_table', 'flower_pot', 'garden_lantern', 'cozy_bed', 'bookshelf', 'soft_rug'],
  sky: ['hi_hp_potion', 'hi_mp_potion', 'return_scroll', 'starweave', 'star_brooch'],
};

export const STARTER_WEAPON = { swordsman: 'wood_sword', archer: 'wood_bow', mage: 'wood_staff', cleric: 'wood_mace' };

// ---------------------------------------------------------------- crafting
// [result, count, craft level, ingredients]
const R = (out, n, lvl, ing) => ({ out, n, lvl, ing });
export const RECIPES = [
  R('hp_potion', 3, 1, { jelly_gel: 2, sunpetal: 1 }),
  R('mp_potion', 3, 1, { cap_spore: 2, mooncap_herb: 1 }),
  R('kin_treat', 2, 2, { minnow: 2, hop_fluff: 1 }),
  R('return_scroll', 2, 2, { cap_spore: 3, sunpetal: 2 }),
  R('flower_pot', 1, 2, { sunpetal: 3, copper_ore: 2 }),
  R('copper_ring', 1, 4, { copper_ore: 6, boar_tusk: 2 }),
  R('hi_hp_potion', 2, 5, { hp_potion: 2, sunpetal: 2, goldfin: 1 }),
  R('flower_crown', 1, 5, { sunpetal: 10, mooncap_herb: 5 }),
  R('hi_mp_potion', 2, 6, { mp_potion: 2, mooncap_herb: 2, bat_wing: 1 }),
  R('jelly_doll', 1, 6, { jelly_gel: 20, hop_fluff: 5 }),
  R('crystal_lamp', 1, 7, { crystal_shard: 4, copper_ore: 4 }),
  R('shop_puppet', 1, 8, { copper_ore: 10, crystal_shard: 5, hop_fluff: 5 }),
  R('boar_doll', 1, 9, { boar_tusk: 12, hop_fluff: 4 }),
  ...wl('silver').map((id) => R(id, 1, 10, { silver_ore: 8, crystal_shard: 3 })),
  R('silver_mail', 1, 10, { silver_ore: 12, hop_fluff: 10 }),
  R('bat_doll', 1, 12, { bat_wing: 12, crystal_shard: 3 }),
  R('silver_charm', 1, 12, { silver_ore: 6, crystal_shard: 3, goldfin: 2 }),
  ...wl('star').map((id) => R(id, 1, 18, { star_fragment: 6, silver_ore: 10, warden_core: 1 })),
  R('crystal_doll', 1, 18, { warden_core: 2, crystal_shard: 10 }),
];

// ---------------------------------------------------------------- life skills
export const LIFE = { mining: 'Mining', herb: 'Herbalism', fishing: 'Fishing', craft: 'Crafting' };
export const lifeExpToNext = (lvl) => Math.floor(30 * Math.pow(lvl, 1.5));
// gathering nodes by map object code
export const NODES = {
  6: { name: 'Copper Vein', skill: 'mining', lvl: 1, drops: [['copper_ore', 1, 2, 1]], exp: 8, respawn: 40 },
  7: { name: 'Silver Vein', skill: 'mining', lvl: 5, drops: [['silver_ore', 1, 2, 1], ['crystal_shard', 1, 1, 0.15]], exp: 18, respawn: 60 },
  8: { name: 'Herb Bush', skill: 'herb', lvl: 1, drops: [['sunpetal', 1, 2, 0.7], ['mooncap_herb', 1, 2, 0.45]], exp: 8, respawn: 35 },
  9: { name: 'Starstone', skill: 'mining', lvl: 15, drops: [['star_fragment', 1, 1, 1], ['silver_ore', 1, 2, 0.5]], exp: 40, respawn: 90 },
};
export const FISHING = { lvl: 1, exp: 10, drops: [['minnow', 1, 1, 1]], rare: ['goldfin', 4, 0.3] };

// ---------------------------------------------------------------- monsters
// drops: [itemId, chance]. '@w:iron' = an iron weapon for the killer's job (sword, bow, staff or mace)
export const MOBS = {
  jellopop:  { name: 'Jellopop',  lvl: 1,  hp: 28,  atk: 6,  def: 0,  exp: 6,   gold: [1, 4],   speed: 1.4, aggro: false, aspd: 1.6, range: 1.2,
    drops: [['jelly_gel', 0.5], ['hp_potion', 0.06], ['jelly_doll', 0.004], ['@w:wood', 0.02]] },
  capling:   { name: 'Capling',   lvl: 3,  hp: 50,  atk: 9,  def: 2,  exp: 12,  gold: [3, 7],   speed: 1.3, aggro: false, aspd: 1.5, range: 1.2,
    drops: [['cap_spore', 0.5], ['mp_potion', 0.08], ['lucky_charm', 0.01], ['@w:wood', 0.03]] },
  hopkin:    { name: 'Hopkin',    lvl: 5,  hp: 75,  atk: 13, def: 3,  exp: 20,  gold: [5, 10],  speed: 2.2, aggro: false, aspd: 1.2, range: 1.2,
    drops: [['hop_fluff', 0.5], ['hp_potion', 0.1], ['@w:wood', 0.03], ['@w:iron', 0.008]] },
  thornboar: { name: 'Thornboar', lvl: 8,  hp: 140, atk: 20, def: 6,  exp: 40,  gold: [10, 20], speed: 2.0, aggro: true,  aspd: 1.5, range: 1.3,
    drops: [['boar_tusk', 0.45], ['tusk_amulet', 0.03], ['hp_potion', 0.12], ['boar_doll', 0.004], ['@w:iron', 0.02], ['leather_vest', 0.02]] },
  gelatus:   { name: 'King Gelatus', boss: true, lvl: 8, hp: 900, atk: 22, def: 4, exp: 320, gold: [80, 140], speed: 1.2, aggro: false, aspd: 1.5, range: 1.8,
    respawn: 120, scale: 2.2,
    drops: [['jelly_gel', 1], ['@w:iron', 0.6], ['@w:wood', 0.5], ['lucky_charm', 0.3], ['jelly_doll', 0.15], ['hp_potion', 1]] },
  lantern_wisp: { name: 'Lantern Wisp', lvl: 5, hp: 60, atk: 8, def: 1, exp: 15, gold: [2, 6], speed: 1.6, aggro: false, aspd: 1.6, range: 1.2,
    drops: [['event_token', 1]] },
  duskwing:  { name: 'Duskwing',  lvl: 10, hp: 170, atk: 26, def: 6,  exp: 60,  gold: [14, 26], speed: 2.6, aggro: true,  aspd: 1.1, range: 1.3, flying: true,
    drops: [['bat_wing', 0.45], ['mp_potion', 0.12], ['bat_doll', 0.003], ['@w:iron', 0.02]] },
  pebblor:   { name: 'Pebblor',   lvl: 12, hp: 320, atk: 32, def: 14, exp: 95,  gold: [20, 35], speed: 1.1, aggro: false, aspd: 1.8, range: 1.4,
    drops: [['crystal_shard', 0.5], ['silver_ore', 0.15], ['@w:crystal', 0.03]] },
  warden:    { name: 'Crystal Warden', boss: true, lvl: 15, hp: 2400, atk: 48, def: 16, exp: 900, gold: [300, 500], speed: 1.4, aggro: true, aspd: 1.6, range: 1.9,
    respawn: 180, scale: 2,
    drops: [['warden_core', 1], ['warden_ring', 0.35], ['crystal_doll', 0.05], ...wl('crystal').map((id) => [id, 0.15])] },
  ruin_crab: { name: 'Ruin Crab', lvl: 18, hp: 520, atk: 70, def: 20, exp: 160, gold: [25, 45], speed: 1.4, aggro: false, aspd: 1.5, range: 1.3,
    drops: [['crab_shell', 0.5], ['hi_hp_potion', 0.1], ['silver_ore', 0.25], ['@w:silver', 0.015]] },
  drowned_knight: { name: 'Drowned Knight', lvl: 22, hp: 800, atk: 90, def: 26, exp: 240, gold: [35, 60], speed: 1.8, aggro: true, aspd: 1.4, range: 1.4,
    drops: [['crab_shell', 0.3], ['hi_mp_potion', 0.1], ['tidal_mail', 0.01], ['@w:tidal', 0.02]] },
  tidecaller: { name: 'Tidecaller', boss: true, lvl: 26, hp: 9000, atk: 140, def: 30, exp: 3500, gold: [800, 1200], speed: 1.5, aggro: true, aspd: 1.7, range: 2.3,
    scale: 2.2, drops: [['tide_pearl', 1], ['pearl_pendant', 0.3], ['tidal_mail', 0.25], ...wl('tidal').map((id) => [id, 0.15])] },
  star_sprite: { name: 'Star Sprite', lvl: 28, hp: 950, atk: 110, def: 28, exp: 330, gold: [40, 70], speed: 2.0, aggro: false, aspd: 1.3, range: 1.4, flying: true,
    drops: [['star_fragment', 0.35], ['hi_mp_potion', 0.1], ['@w:star', 0.008]] },
  cliff_golem: { name: 'Cliff Golem', lvl: 32, hp: 1700, atk: 130, def: 38, exp: 480, gold: [55, 90], speed: 1.1, aggro: false, aspd: 1.9, range: 1.5,
    drops: [['star_fragment', 0.5], ['silver_ore', 0.4]] },
  sky_wyvern: { name: 'Sky Wyvern', lvl: 36, hp: 1500, atk: 150, def: 32, exp: 560, gold: [60, 110], speed: 2.6, aggro: true, aspd: 1.3, range: 1.5, flying: true,
    drops: [['star_fragment', 0.3], ['hi_hp_potion', 0.15]] },
  starfall_drake: { name: 'Starfall Drake', boss: true, lvl: 42, hp: 30000, atk: 240, def: 45, exp: 20000, gold: [3000, 5000], speed: 1.6, aggro: true, aspd: 1.8, range: 2.6,
    respawn: 300, scale: 2.4,
    drops: [['drake_scale', 1], ['drake_armor', 0.3], ['drake_eye', 0.3], ['star_crown', 0.1], ...wl('drake').map((id) => [id, 0.12])] },
};

// Manual balance overrides: server/monsters.json (made from docs/monsters.xlsx by tools/monsters_xlsx.py import)
// Each entry may replace any base stat, and its drop list. Values are BEFORE the difficulty scaling below.
try {
  const fs = await import('node:fs');
  const file = new URL('./monsters.json', import.meta.url);
  if (!globalThis.process?.env?.LTO_NO_OVERRIDES && fs.existsSync(file)) {
    const over = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const [id, o] of Object.entries(over)) {
      const m = MOBS[id];
      if (!m) { console.warn(`monsters.json: unknown monster "${id}" ignored`); continue; }
      for (const k of ['name', 'lvl', 'hp', 'atk', 'def', 'exp', 'speed', 'aggro', 'aspd', 'range', 'respawn']) {
        if (o[k] !== undefined && o[k] !== null && o[k] !== '') m[k] = o[k];
      }
      if (Array.isArray(o.gold) && o.gold.length === 2) m.gold = [Math.min(...o.gold), Math.max(...o.gold)];
      if (Array.isArray(o.drops)) m.drops = o.drops.filter((d) => Array.isArray(d) && d.length === 2 && d[1] > 0);
    }
  }
} catch (e) { console.error('monsters.json could not be read, using built-in monster stats:', e.message); }

// Difficulty: monsters get tougher (HP) and hit harder (ATK); a little more EXP to compensate.
// DIFFICULTY=1 restores the original balance, higher values make the game harder.
export const DIFFICULTY = Math.max(0.5, Math.min(3, Number(globalThis.process?.env?.DIFFICULTY) || 1.25));
for (const m of Object.values(MOBS)) {
  m.hp = Math.round(m.hp * (1 + (DIFFICULTY - 1) * 1.2));
  m.atk = Math.round(m.atk * DIFFICULTY);
  m.exp = Math.round(m.exp * (1 + (DIFFICULTY - 1) * 0.4));
}


// Doll Form transformations (stat multipliers while transformed)
export const DOLLS = {
  jellopop: { hp: 1.4, def: 1.3, speed: 0.85 },
  thornboar: { atk: 1.25, speed: 1.1 },
  duskwing: { speed: 1.45, aspd: 0.8 },
  warden: { atk: 1.2, def: 1.2, hp: 1.2 },
};
export const DOLL_TIME = 300;

// ---------------------------------------------------------------- Kin
export const KINS = {
  fluffkin:   { name: 'Fluffkin',   atk: 5, grow: 1.6, range: 1.4, aspd: 1.3, desc: 'A fluffy cloud-cat. Balanced fighter.',
    skill: { name: 'Pounce', kind: 'hit', mult: 3, cd: 8 } },
  emberkit:   { name: 'Emberkit',   atk: 7, grow: 2.0, range: 3.5, aspd: 1.6, desc: 'A little fire fox that spits embers.',
    skill: { name: 'Flame Burst', kind: 'aoe', mult: 2, radius: 2, cd: 9 } },
  sproutling: { name: 'Sproutling', atk: 3, grow: 1.0, range: 3.0, aspd: 1.5, heal: 0.12, desc: 'A leafy sprite that heals you when hurt.',
    skill: { name: 'Bloom', kind: 'heal', pct: 0.25, cd: 12 } },
};
export const KIN_EVOLVE = 15;
export const KIN_AI_DEFAULT = { mode: 'attack', target: 'owner', skill: 'always', healAt: 70 };
export const kinExpToNext = (lvl) => Math.floor(20 * Math.pow(lvl, 1.5));

export function expToNext(lvl) {
  return Math.floor(15 * Math.pow(lvl, 1.7)) + 10;
}

// ---------------------------------------------------------------- live events (Phase 4)
export const EVENTS = {
  lantern: {
    name: 'Lantern Festival', desc: 'Lantern Wisps drift through Whisperleaf Meadow. Collect Lantern Tokens and trade them with Festival Host Mimi!',
    // active automatically every year from Dec 10 to Jan 10, or toggled by a GM
    from: [12, 10], to: [1, 10],
    exchange: [
      { id: 'lantern_hat', n: 1, cost: 10 },
      { id: 'kin_treat', n: 3, cost: 5 },
      { id: 'hi_hp_potion', n: 5, cost: 4 },
      { id: 'jelly_doll', n: 1, cost: 15 },
    ],
  },
};

// daily login rewards by streak day (1..7, then repeats)
export const DAILY = [
  { gold: 50, items: [['hp_potion', 3]] },
  { gold: 80, items: [['mp_potion', 3]] },
  { gold: 120, items: [['kin_treat', 1]] },
  { gold: 150, items: [['hi_hp_potion', 2]] },
  { gold: 200, items: [['return_scroll', 2]] },
  { gold: 250, items: [['hi_mp_potion', 2]] },
  { gold: 500, items: [['kin_egg', 1]] },
];

// Item ids renamed in Phase 2+ (old saves are converted on load)
export const ITEM_ALIASES = {
  crystal_blade: 'crystal_sword', short_bow: 'wood_bow', hunter_bow: 'iron_bow', oak_staff: 'wood_staff',
  sage_staff: 'iron_staff', light_mace: 'wood_mace', holy_mace: 'iron_mace',
};
