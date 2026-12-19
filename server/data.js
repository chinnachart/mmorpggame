// Game data for Lumina Tales Online. All names and designs here are original.
// Maps live in maps.js, quests in quests.js.

import { ZONES, WINGS, ZONE_GEAR, zoneMobStats, DUNGEON_MOBS } from './endgame.js';
import { RUNE_SUBS, RUNE_SUB_ROWS, runeSubs } from '../public/runesub.js';

export const TICK_MS = 100;
export const INV_SLOTS = 40;
// every slot a character wears. Fashion pieces change the look and each adds a small share of ATK, DEF and HP (8% with all five worn).
export const EQ_SLOTS = ['weapon', 'armor', 'acc', 'relic', 'cos', 'fit', 'shoe', 'wing', 'wskin'];
export const FASHION = { slots: ['cos', 'fit', 'shoe', 'wing', 'wskin'], pct: { cos: 0.01, fit: 0.02, shoe: 0.01, wing: 0.02, wskin: 0.02 }, cap: 0.08 };
export const isFashion = (it) => !!it && FASHION.slots.includes(it.slot);
export const fashionBonus = (eq) => Math.min(FASHION.cap, FASHION.slots.reduce((n, k) => n + (eq && eq[k] ? FASHION.pct[k] : 0), 0));
// a Kin's own life and defence (its attack is kinAtk): from its level, then what it has grown into
export const KIN_BODY = { hp: 90, hpGrow: 38, def: 2, defGrow: 1.1, ownerHp: 0.25, rare: { R: 1.15, SR: 1.3, SSR: 1.5, UR: 1.8 }, ko: 30, back: 0.5, regen: 0.03, calm: 5 };
export const STACK_MAX = 99;
export const PARTY_MAX = 4;
export const GUILD_COST = 500;

// st: status points a race is born with (15 in all for every race). They come on top of the points a player
// places, cost nothing, and stay through resets and rebirths. public/art.js RACE_LOOK shows the same numbers.
export const RACES = {
  human:    { name: 'Human',    hp: 1.0,  mp: 1.0,  atk: 1.0,  def: 1.0,  aspd: 1.0,  st: { str: 3, agi: 3, vit: 3, int: 3, dex: 3 } },
  sylvan:   { name: 'Sylvan',   hp: 0.95, mp: 1.2,  atk: 1.0,  def: 0.95, aspd: 0.92, st: { str: 1, agi: 2, vit: 1, int: 6, dex: 5 } },
  nocturne: { name: 'Nocturne', hp: 0.95, mp: 1.05, atk: 1.12, def: 0.9,  aspd: 1.0,  st: { str: 6, agi: 5, vit: 1, int: 1, dex: 2 } },
  automa:   { name: 'Automa',   hp: 1.1,  mp: 0.9,  atk: 1.0,  def: 1.2,  aspd: 1.05, st: { str: 3, agi: 1, vit: 8, int: 2, dex: 1 } },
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
      { id: 'whirl', name: 'Whirlwind', lvl: 4, mp: 14, cd: 5, kind: 'aoeSelf', mult: 2.3, radius: 2.6 },
      { id: 'guard', name: 'Iron Guard', lvl: 8, mp: 12, cd: 20, kind: 'buff', buff: { def: 1.7 }, dur: 10 },
      { id: 'bash', name: 'Shield Bash', lvl: 20, tier: 2, mp: 20, cd: 6, kind: 'hit', mult: 3.4, hits: 1, slow: 0.1, slowDur: 2 },
      { id: 'warcry', name: 'War Cry', lvl: 25, tier: 2, mp: 30, cd: 30, kind: 'pbuff', buff: { atk: 1.3 }, dur: 20, radius: 5 },
      { id: 'judgement', name: 'Judgement', lvl: 40, tier: 3, mp: 50, cd: 12, kind: 'aoeSelf', mult: 6, radius: 3.3, healSelf: 0.2 },
    ],
    pathA: 'สายป้องกัน: ถึก ทำให้ศัตรูช้า บัฟเพื่อน · Guardian: sturdy, slows foes, buffs allies',
    alt: { names: ['Berserker', 'Warlord'], path: 'สายโจมตี: ฟันรัว ดาเมจสูง แต่เกราะบาง · Attacker: fast heavy hits, thinner armor', skills: [
      { id: 'cleave', name: 'Rending Cleave', lvl: 20, tier: 2, mp: 18, cd: 5, kind: 'hit', mult: 2.3, hits: 2 },
      { id: 'frenzy', name: 'Blood Frenzy', lvl: 25, tier: 2, mp: 28, cd: 30, kind: 'buff', buff: { atk: 1.35, aspd: 0.75, def: 0.85 }, dur: 15 },
      { id: 'quake', name: 'Earthsplitter', lvl: 40, tier: 3, mp: 55, cd: 12, kind: 'aoeSelf', mult: 7.2, radius: 3.4 },
    ] },
  },
  archer: {
    names: ['Archer', 'Ranger', 'Starshot'], weapon: 'bow', hp: 85, mp: 40, atk: 11, def: 3, range: 5, aspd: 1.1,
    grow: { hp: 10, mp: 4, atk: 2.6, def: 1.1 },
    skills: [
      { id: 'double', name: 'Double Shot', lvl: 1, mp: 8, cd: 3, kind: 'hit', mult: 1.4, hits: 2 },
      { id: 'rain', name: 'Arrow Rain', lvl: 4, mp: 16, cd: 6, kind: 'aoe', mult: 2.2, radius: 2.6 },
      { id: 'swift', name: 'Swift Wind', lvl: 8, mp: 14, cd: 20, kind: 'buff', buff: { aspd: 0.6 }, dur: 10 },
      { id: 'pierce', name: 'Piercing Arrow', lvl: 20, tier: 2, mp: 22, cd: 5, kind: 'hit', mult: 4.2, hits: 1 },
      { id: 'snare', name: 'Snare Trap', lvl: 25, tier: 2, mp: 26, cd: 9, kind: 'aoe', mult: 3, radius: 2.8, slow: 0.3, slowDur: 5 },
      { id: 'starfall', name: 'Starfall Volley', lvl: 40, tier: 3, mp: 55, cd: 12, kind: 'aoe', mult: 6.8, radius: 3.3 },
    ],
    pathA: 'สายควบคุม: ยิงทะลุ วางกับดัก โจมตีวงกว้าง · Control: piercing shots, traps, area damage',
    alt: { names: ['Stalker', 'Nightshade'], path: 'สายสไนเปอร์: ยิงรัวเป้าเดียว ดาเมจสูงมาก · Sniper: rapid single-target damage', skills: [
      { id: 'volley', name: 'Rapid Volley', lvl: 20, tier: 2, mp: 20, cd: 5, kind: 'hit', mult: 1.25, hits: 4 },
      { id: 'deadeye', name: 'Deadeye', lvl: 25, tier: 2, mp: 26, cd: 30, kind: 'buff', buff: { atk: 1.3, aspd: 0.7 }, dur: 15 },
      { id: 'eclipse', name: 'Eclipse Shot', lvl: 40, tier: 3, mp: 55, cd: 12, kind: 'hit', mult: 9.5, hits: 1 },
    ] },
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
    pathA: 'สายสายฟ้า: ดาเมจระเบิด เพิ่มพลังเวท · Storm: burst damage, power buff',
    alt: { names: ['Frostweaver', 'Glacier Sage'], path: 'สายน้ำแข็ง: ทำให้ศัตรูช้า โจมตีวงกว้าง · Frost: slows everything, wide areas', skills: [
      { id: 'icelance', name: 'Ice Lance', lvl: 20, tier: 2, mp: 24, cd: 4, kind: 'hit', mult: 3.9, hits: 1, slow: 0.4, slowDur: 3 },
      { id: 'blizzard', name: 'Blizzard', lvl: 25, tier: 2, mp: 34, cd: 10, kind: 'aoe', mult: 2.8, radius: 3, slow: 0.5, slowDur: 4 },
      { id: 'zero', name: 'Absolute Zero', lvl: 40, tier: 3, mp: 70, cd: 16, kind: 'aoeSelf', mult: 5.2, radius: 4, slow: 0.2, slowDur: 4 },
    ] },
  },
  // Assassin: the fastest hands in the game. Light hits, very fast swings, high crits, thin armour.
  assassin: {
    names: ['Assassin', 'Shadow', 'Phantom'], weapon: 'mace', hp: 85, mp: 40, atk: 8, def: 3, range: 1.3, aspd: 0.62,
    grow: { hp: 11, mp: 3.5, atk: 1.75, def: 1.15 },
    skills: [
      { id: 'twinfang', name: 'Twin Fang', lvl: 1, mp: 8, cd: 2.5, kind: 'hit', mult: 1.2, hits: 3 },
      { id: 'flurry', name: 'Blade Flurry', lvl: 4, mp: 14, cd: 5, kind: 'aoeSelf', mult: 3, radius: 2.4 },
      { id: 'haste', name: 'Shadow Haste', lvl: 8, mp: 16, cd: 25, kind: 'buff', buff: { aspd: 0.62, atk: 1.1 }, dur: 10 },
      { id: 'venom', name: 'Venom Blade', lvl: 20, tier: 2, mp: 20, cd: 5, kind: 'hit', mult: 1.4, hits: 5, slow: 0.25, slowDur: 3 },
      { id: 'smoke', name: 'Smoke Bomb', lvl: 25, tier: 2, mp: 26, cd: 9, kind: 'aoeSelf', mult: 3.8, radius: 3, slow: 0.35, slowDur: 4 },
      { id: 'lotus', name: 'Death Lotus', lvl: 40, tier: 3, mp: 55, cd: 12, kind: 'aoeSelf', mult: 9.5, radius: 3.3 },
    ],
    pathA: 'สายเงา: พิษ ระเบิดควัน ฟันรอบตัว · Shadow: poison, smoke, spinning blades',
    alt: { names: ['Nightblade', 'Reaper'], path: 'สายสังหาร: แทงเป้าเดียวแรงมาก ตีรัวสุดขีด · Killer: huge single-target hits, frantic speed', skills: [
      { id: 'backstab', name: 'Backstab', lvl: 20, tier: 2, mp: 20, cd: 5, kind: 'hit', mult: 6.5, hits: 1 },
      { id: 'bloodlust', name: 'Bloodlust', lvl: 25, tier: 2, mp: 28, cd: 30, kind: 'buff', buff: { atk: 1.3, aspd: 0.7, def: 0.85 }, dur: 15 },
      { id: 'execute', name: 'Execution', lvl: 40, tier: 3, mp: 55, cd: 12, kind: 'hit', mult: 4.6, hits: 3 },
    ] },
  },
};
// Each job splits into two paths at the first job change: 'a' (the `names`/`skills` above) or 'b' (`alt`).
export const jobName = (job, tier, branch) => {
  const j = JOBS[job], t = Math.max(1, tier || 1);
  return t >= 2 && branch === 'b' ? j.alt.names[t - 2] : j.names[t - 1];
};
export const jobNames = (job, branch) => (branch === 'b' ? [JOBS[job].names[0], ...JOBS[job].alt.names] : JOBS[job].names);
export const skillsOf = (job, branch) => (branch === 'b' ? [...JOBS[job].skills.slice(0, 3), ...JOBS[job].alt.skills] : JOBS[job].skills);

// ---------------------------------------------------------------- elements
// water > fire > plant > water, light <> dark. Advantage deals x1.5, disadvantage x0.75.
export const ELEMENTS = {
  water: { icon: '💧', name: 'Water', th: 'น้ำ', beats: 'fire' }, fire: { icon: '🔥', name: 'Fire', th: 'ไฟ', beats: 'plant' },
  plant: { icon: '🌿', name: 'Plant', th: 'พืช', beats: 'water' }, light: { icon: '✨', name: 'Light', th: 'แสง', beats: 'dark' },
  dark: { icon: '🌙', name: 'Dark', th: 'มืด', beats: 'light' },
};
export function elMult(att, def) {
  if (!att || !def || !ELEMENTS[att] || !ELEMENTS[def]) return 1;
  if (ELEMENTS[att].beats === def) return 1.5;
  if (ELEMENTS[def].beats === att) return 0.75;
  return 1;
}

// ---------------------------------------------------------------- items
// Item types: use (consumable), mat (material), equip (slot weapon/armor/acc/cos),
// furn (furniture for the Sky Isle, `obj` = map object code), seed (plant on the isle).
// Weapon `wtype` must match the job's weapon. `sell` defaults to 40% of price.
export const ITEMS = {
  hp_potion:    { name: 'Honey Potion', type: 'use', icon: '🍯', price: 10, use: { hp: 0.35 }, desc: 'ฟื้นฟู HP 35%' },
  mp_potion:    { name: 'Moon Tea', type: 'use', icon: '🍵', price: 14, use: { mp: 0.4 }, desc: 'ฟื้นฟู MP 40%' },
  hi_hp_potion: { name: 'Royal Honey', type: 'use', icon: '🍮', price: 45, use: { hp: 0.65 }, desc: 'ฟื้นฟู HP 65%' },
  hi_mp_potion: { name: 'Starlight Tea', type: 'use', icon: '🧋', price: 55, use: { mp: 0.65 }, desc: 'ฟื้นฟู MP 65%' },
  return_scroll:{ name: 'Return Feather', type: 'use', icon: '🪶', price: 30, use: { home: true }, desc: 'พากลับหมู่บ้าน Brightwell ทันที' },
  kin_egg:      { name: 'Kin Egg', type: 'use', icon: '🥚', price: 150, use: { kin: true }, desc: 'ฟักออกมาเป็น Kin คู่หูที่ช่วยต่อสู้ข้างกาย' },
  phoenix_feather: { name: 'Phoenix Feather', type: 'mat', icon: '🪶', sell: 0, keep: true, desc: 'ขนฟีนิกซ์ ได้เฉพาะผู้ที่ Ultra Reborn แล้ว จากภารกิจล่าประจำสัปดาห์และหอคอยไร้สิ้นสุด นำไปแลกของกับอาจารย์เคล' },
  astral_shard: { name: 'Astral Shard', type: 'mat', icon: '✴️', sell: 0, desc: 'เศษดาวจาก Astral Kin ที่ซ้ำ ใช้ปลุกพลัง Astral Kin ที่ผู้ดูแล Kin' },
  kin_treat:    { name: 'Kin Treat', type: 'use', icon: '🍪', price: 40, use: { kinExp: 0.5 }, desc: 'ให้ Kin กินแล้วโตขึ้น (ครึ่งเลเวลตอน Kin ยังเล็ก ได้น้อยลงเมื่อ Kin เลเวลสูง) · ใช้ตอนจุติ Kin ด้วย' },
  shop_puppet:  { name: 'Shop Puppet', type: 'use', icon: '🎎', price: 800, use: { vendor: true }, desc: 'ตั้งแผงหุ่นขายของในหมู่บ้าน Brightwell ขายของให้แม้คุณออฟไลน์อยู่' },
  jelly_doll:   { name: 'Jelly Doll', type: 'use', icon: '🫧', sell: 30, use: { doll: 'jellopop' }, desc: 'แปลงร่างเป็น Jellopop 5 นาที · HP +40%, DEF +30%, เดินช้าลง' },
  boar_doll:    { name: 'Boar Doll', type: 'use', icon: '🐗', sell: 60, use: { doll: 'thornboar' }, desc: 'แปลงร่างเป็น Thornboar 5 นาที · ATK +25%, เร็วขึ้น' },
  bat_doll:     { name: 'Bat Doll', type: 'use', icon: '🦇', sell: 80, use: { doll: 'duskwing' }, desc: 'แปลงร่างเป็น Duskwing 5 นาที · ตีไวขึ้น' },
  crystal_doll: { name: 'Crystal Doll', type: 'use', icon: '💠', sell: 300, use: { doll: 'warden' }, desc: 'แปลงร่างเป็น Crystal Warden 5 นาที · ค่าสถานะทั้งหมด +20%' },
  sky_seed:     { name: 'Sky Seed', type: 'seed', icon: '🌱', price: 20, desc: 'ปลูกในแปลงสวนบนเกาะลอยฟ้า โตเป็นสมุนไพรใน 5 นาที' },

  jelly_gel:     { name: 'Jelly Gel', type: 'mat', icon: '💧', sell: 3, desc: 'เจลดุ๊กดิ๊กจาก Jellopop' },
  cap_spore:     { name: 'Cap Spore', type: 'mat', icon: '🍄', sell: 5, desc: 'สปอร์ผงจาก Capling' },
  hop_fluff:     { name: 'Hop Fluff', type: 'mat', icon: '☁️', sell: 8, desc: 'ขนนุ่มจาก Hopkin' },
  boar_tusk:     { name: 'Boar Tusk', type: 'mat', icon: '🦷', sell: 14, desc: 'เขี้ยวแหลมจาก Thornboar' },
  bat_wing:      { name: 'Dusk Wing', type: 'mat', icon: '🪽', sell: 18, desc: 'ปีกหนังจาก Duskwing' },
  crystal_shard: { name: 'Crystal Shard', type: 'mat', icon: '💎', sell: 25, desc: 'เศษคริสตัลเรืองแสงจากถ้ำ' },
  warden_core:   { name: 'Warden Core', type: 'mat', icon: '🔮', sell: 250, desc: 'หัวใจของ Crystal Warden' },
  copper_ore:    { name: 'Copper Ore', type: 'mat', icon: '🟤', sell: 6, desc: 'ขุดได้จากสายแร่ทองแดงในทุ่งหญ้า' },
  silver_ore:    { name: 'Silver Ore', type: 'mat', icon: '⚪', sell: 20, desc: 'ขุดได้จากสายแร่เงินในถ้ำ · ต้องขุดแร่ Lv 5' },
  star_fragment: { name: 'Star Fragment', type: 'mat', icon: '🌠', sell: 60, desc: 'เศษดาวตกจาก Highlands' },
  sunpetal:      { name: 'Sunpetal', type: 'mat', icon: '🌼', sell: 5, desc: 'สมุนไพรสีเหลืองอุ่นๆ' },
  mooncap_herb:  { name: 'Mooncap', type: 'mat', icon: '🌿', sell: 7, desc: 'สมุนไพรสีเงินเย็นๆ' },
  minnow:        { name: 'Minnow', type: 'mat', icon: '🐟', sell: 6, desc: 'ปลาตัวเล็ก Kin ชอบมาก' },
  goldfin:       { name: 'Goldfin', type: 'mat', icon: '🐠', sell: 30, desc: 'ปลาทองหายาก · ต้องตกปลา Lv 4' },
  crab_shell:    { name: 'Ruin Shell', type: 'mat', icon: '🦀', sell: 35, desc: 'เปลือกแข็งจาก Sunken Ruins' },
  tide_pearl:    { name: 'Tide Pearl', type: 'mat', icon: '🦪', sell: 400, desc: 'ดรอปจาก Tidecaller' },
  drake_scale:   { name: 'Drake Scale', type: 'mat', icon: '🐉', sell: 900, desc: 'เกล็ดระยิบระยับของ Starfall Drake' },
  upgrade_stone: { name: 'Upgrade Stone', type: 'mat', icon: '💠', sell: 8, desc: 'ดรอปจากมอนสเตอร์ ช่างกาโร่ ใช้ตีบวกอาวุธและชุดเกราะ (+1 … +10)' },
  glow_dust:     { name: 'Glow Dust', type: 'mat', icon: '🌟', sell: 22, desc: 'ผงระยิบอุ่นๆ จาก Glowmite' },
  geode_heart:   { name: 'Geode Heart', type: 'mat', icon: '🪨', sell: 45, desc: 'แกนที่เต้นตุบๆ ของ Geode Brute' },
  seal_crystal:  { name: 'Seal Crystal', type: 'use', icon: '🔷', price: 60, use: { seal: true }, desc: 'ผลึกผนึก: เลือกมอนสเตอร์เป็นเป้าหมายแล้วใช้ เพื่อจับมาเป็น Kin ยิ่ง HP ต่ำยิ่งติดง่าย · Target a weakened monster and use this to capture it as a Kin.' },
  event_token:   { name: 'Lantern Token', type: 'mat', icon: '🏮', sell: 0, desc: 'เหรียญเทศกาล นำไปแลกกับ แม่ค้าโนริ ช่วงเทศกาล' },

  cloth_tunic:   { name: 'Cloth Tunic',   type: 'equip', slot: 'armor', tier: 1, lvl: 1,  def: 3,  price: 50,  icon: '👕' },
  leather_vest:  { name: 'Leather Vest',  type: 'equip', slot: 'armor', tier: 2, lvl: 5,  def: 8,  hp: 20, price: 260, icon: '🦺' },
  guardian_coat: { name: 'Guardian Coat', type: 'equip', slot: 'armor', tier: 3, lvl: 10, def: 15, hp: 60, price: 900, icon: '🧥' },
  silver_mail:   { name: 'Silver Mail',   type: 'equip', slot: 'armor', tier: 3, lvl: 15, def: 22, hp: 90, price: 1800, sell: 500, icon: '🥋' },
  adept_garb:    { name: "Adept's Garb", type: 'equip', slot: 'armor', tier: 3, lvl: 20, def: 27, hp: 130, sell: 700, icon: '🥻', desc: 'รางวัลจาก อาจารย์เคล เมื่อผ่านบททดสอบอาชีพ' },
  tidal_mail:    { name: 'Tidal Mail',    type: 'equip', slot: 'armor', tier: 4, lvl: 22, def: 30, hp: 140, price: 4000, sell: 900, icon: '🧜' },
  starweave:     { name: 'Starweave Robe',type: 'equip', slot: 'armor', tier: 4, lvl: 30, def: 40, hp: 200, price: 3500, icon: '👘' },
  drake_armor:   { name: 'Drakeguard',    type: 'equip', slot: 'armor', tier: 5, lvl: 40, def: 55, hp: 320, sell: 3000, icon: '🛡️' },

  lucky_charm:   { name: 'Lucky Clover',  type: 'equip', slot: 'acc', tier: 1, lvl: 3,  atk: 2, def: 2, price: 140, icon: '🍀' },
  tusk_amulet:   { name: 'Tusk Amulet',   type: 'equip', slot: 'acc', tier: 2, lvl: 6,  atk: 4, hp: 40, price: 500, sell: 120, icon: '📿' },
  copper_ring:   { name: 'Copper Ring',   type: 'equip', slot: 'acc', tier: 2, lvl: 8,  atk: 5, def: 4, price: 450, sell: 90, icon: '🟠' },
  warden_ring:   { name: 'Warden Ring',   type: 'equip', slot: 'acc', tier: 3, lvl: 12, atk: 8, def: 6, hp: 80, mp: 30, sell: 600, icon: '💍' },
  silver_charm:  { name: 'Silver Charm',  type: 'equip', slot: 'acc', tier: 3, lvl: 18, atk: 10, mp: 60, hp: 60, price: 1800, sell: 450, icon: '🔘' },
  pearl_pendant: { name: 'Pearl Pendant', type: 'equip', slot: 'acc', tier: 4, lvl: 24, atk: 14, def: 10, hp: 120, price: 3800, sell: 900, icon: '🫧' },
  titan_band:    { name: 'Titan Band', type: 'equip', slot: 'acc', tier: 4, lvl: 18, atk: 15, def: 12, hp: 150, mp: 40, sell: 1200, icon: '🌕', desc: 'แหวนหินจันทราจาก Moonfall Titan' },
  star_brooch:   { name: 'Star Brooch',   type: 'equip', slot: 'acc', tier: 4, lvl: 34, atk: 20, def: 14, hp: 160, mp: 60, price: 5000, icon: '⭐' },
  drake_eye:     { name: 'Drake Eye',     type: 'equip', slot: 'acc', tier: 5, lvl: 42, atk: 30, def: 20, hp: 250, mp: 100, sell: 3500, icon: '🧿' },

  cat_ears:      { name: 'Cat Ears',      type: 'equip', slot: 'cos', lvl: 1, price: 300, icon: '🐱', desc: 'ชุดแฟชั่น · เมี๊ยว' },
  flower_crown:  { name: 'Flower Crown',  type: 'equip', slot: 'cos', lvl: 1, sell: 40, icon: '💐', desc: 'ชุดแฟชั่น · ถักจากกลีบ Sunpetal' },
  vesper_mask:   { name: 'Silver Mask',   type: 'equip', slot: 'cos', lvl: 1, sell: 0, icon: '🎭', desc: 'ชุดแฟชั่น · หน้ากากเงินของ Vesper ได้จากการจบเนื้อเรื่องภาคแรก' },
  star_compass:  { name: 'Star Compass',  type: 'story', sell: 0, icon: '🧭', desc: 'ของสะสมเนื้อเรื่อง · ของขวัญจาก ผู้เฝ้าฟ้าเรน ชี้ไปยังผนึกธาตุ' },
  lina_ribbon:   { name: "Lina's Ribbon", type: 'story', sell: 0, icon: '🎀', desc: 'ของสะสมเนื้อเรื่อง · ริบบิ้นเด็กที่ผูกอยู่บนแท่นหินยอดเขาสวรรค์' },
  lantern_hat:   { name: 'Lantern Hat',   type: 'equip', slot: 'cos', lvl: 1, sell: 0, icon: '🏮', desc: 'ชุดแฟชั่น · รางวัลเทศกาลโคมไฟ' },
  star_crown:    { name: 'Star Crown',    type: 'equip', slot: 'cos', lvl: 1, sell: 2000, icon: '👑', desc: 'ชุดแฟชั่น · หลักฐานว่าปราบ Starfall Drake ได้' },
  // ช่างตัดชุดมิระ's fashion: hats go on the head ("cos"), outfits over the whole body ("fit"); looks only, no stats
  santa_hat:     { name: 'Santa Hat',     type: 'equip', slot: 'cos', lvl: 1, price: 800,  icon: '🎅', desc: 'หมวกแฟชั่น · หมวกซานต้าขอบขนนุ่ม' },
  bunny_ears:    { name: 'Bunny Ears',    type: 'equip', slot: 'cos', lvl: 1, price: 600,  icon: '🐰', desc: 'หมวกแฟชั่น · หูกระต่ายที่ขยับได้' },
  witch_hat:     { name: 'Witch Hat',     type: 'equip', slot: 'cos', lvl: 1, price: 1200, icon: '🧙', desc: 'หมวกแฟชั่น · หมวกแม่มดปลายงอ' },
  pirate_hat:    { name: 'Pirate Hat',    type: 'equip', slot: 'cos', lvl: 1, price: 1200, icon: '🏴‍☠️', desc: 'หมวกแฟชั่น · หมวกกัปตันโจรสลัด' },
  sakura_pin:    { name: 'Sakura Pin',    type: 'equip', slot: 'cos', lvl: 1, price: 500,  icon: '🌸', desc: 'หมวกแฟชั่น · ปิ่นดอกซากุระ' },
  angel_halo:    { name: 'Angel Halo',    type: 'equip', slot: 'cos', lvl: 1, dprice: 120, icon: '😇', desc: 'หมวกแฟชั่น · วงแหวนทองลอยเหนือศีรษะ' },
  santa_suit:    { name: 'Santa Suit',    type: 'equip', slot: 'fit', lvl: 1, price: 2500, icon: '🎁', desc: 'ชุดแฟชั่น · ชุดซานต้าพร้อมถุงของขวัญ' },
  snow_parka:    { name: 'Snow Parka',    type: 'equip', slot: 'fit', lvl: 1, price: 1800, icon: '🧥', desc: 'ชุดแฟชั่น · เสื้อโค้ทหิมะขนนุ่ม' },
  thai_silk:     { name: 'Thai Silk Dress', type: 'equip', slot: 'fit', lvl: 1, price: 3000, icon: '🪷', desc: 'ชุดแฟชั่น · ชุดไทยผ้าไหมห่มสไบทอง' },
  sakura_kimono: { name: 'Sakura Kimono', type: 'equip', slot: 'fit', lvl: 1, price: 2500, icon: '👘', desc: 'ชุดแฟชั่น · กิโมโนลายดอกซากุระ' },
  pirate_coat:   { name: 'Pirate Coat',   type: 'equip', slot: 'fit', lvl: 1, price: 2200, icon: '🦜', desc: 'ชุดแฟชั่น · เสื้อคลุมกัปตันกระดุมทอง' },
  school_blazer: { name: 'School Blazer', type: 'equip', slot: 'fit', lvl: 1, price: 1500, icon: '🎒', desc: 'ชุดแฟชั่น · ชุดนักเรียนเบลเซอร์ผูกโบ' },
  fairy_dress:   { name: 'Fairy Dress',   type: 'equip', slot: 'fit', lvl: 1, dprice: 200, icon: '🧚', desc: 'ชุดแฟชั่น · ชุดภูตพร้อมปีกผีเสื้อกระพือได้' },
  angel_robe:    { name: 'Angel Robe',    type: 'equip', slot: 'fit', lvl: 1, dprice: 300, icon: '🪽', desc: 'ชุดแฟชั่น · ชุดนางฟ้าพร้อมปีกขนนก' },
  bat_cloak:     { name: 'Bat Cloak',     type: 'equip', slot: 'fit', lvl: 1, dprice: 300, icon: '🦇', desc: 'ชุดแฟชั่น · ผ้าคลุมแวมไพร์พร้อมปีกค้างคาว' },
  star_gown:     { name: 'Star Gown',     type: 'equip', slot: 'fit', lvl: 1, dprice: 450, icon: '🌌', desc: 'ชุดแฟชั่น · ชุดราตรีห้วงดาวระยิบระยับ' },
  // fashion shoes, wings and weapon skins: a look (drawn in code) and the same small bonus as any piece in that slot
  ribbon_shoes:  { name: 'Ribbon Shoes',  type: 'equip', slot: 'shoe', look: 1, lvl: 1, price: 1500, icon: '🥿', desc: 'รองเท้าแฟชั่น · รองเท้าผูกโบว์สีชมพู' },
  cloud_boots:   { name: 'Cloud Boots',   type: 'equip', slot: 'shoe', look: 2, lvl: 1, price: 4000, icon: '👢', desc: 'รองเท้าแฟชั่น · บูตขาวขอบขนฟูเหมือนก้อนเมฆ' },
  star_sneakers: { name: 'Star Sneakers', type: 'equip', slot: 'shoe', look: 3, lvl: 1, dprice: 80, icon: '👟', desc: 'รองเท้าแฟชั่น · ผ้าใบสีน้ำเงินติดดาวทอง' },
  feather_wings: { name: 'Feather Wings', type: 'equip', slot: 'wing', look: 1, lvl: 1, price: 8000, icon: '🪽', desc: 'ปีกแฟชั่น · ปีกขนนกสีขาวนวล' },
  bat_wings:     { name: 'Bat Wings',     type: 'equip', slot: 'wing', look: 2, lvl: 1, price: 12000, icon: '🦇', desc: 'ปีกแฟชั่น · ปีกค้างคาวสีม่วงเข้ม' },
  fairy_wings:   { name: 'Fairy Wings',   type: 'equip', slot: 'wing', look: 3, lvl: 1, dprice: 150, icon: '🦋', desc: 'ปีกแฟชั่น · ปีกภูตใสระยิบสีรุ้ง' },
  skin_sakura:   { name: 'Sakura Weapon Skin', type: 'equip', slot: 'wskin', look: 1, lvl: 1, price: 6000, icon: '🌸', desc: 'สกินอาวุธ · ย้อมอาวุธเป็นสีชมพูซากุระ (ใช้ได้ทุกอาชีพ)' },
  skin_ember:    { name: 'Ember Weapon Skin',  type: 'equip', slot: 'wskin', look: 2, lvl: 1, price: 10000, icon: '🔥', desc: 'สกินอาวุธ · ย้อมอาวุธเป็นสีเพลิงแดงทอง (ใช้ได้ทุกอาชีพ)' },
  skin_frost:    { name: 'Frost Weapon Skin',  type: 'equip', slot: 'wskin', look: 3, lvl: 1, dprice: 120, icon: '❄️', desc: 'สกินอาวุธ · ย้อมอาวุธเป็นสีน้ำแข็งฟ้าใส (ใช้ได้ทุกอาชีพ)' },

  wood_chair:     { name: 'Wooden Chair',   type: 'furn', obj: 20, icon: '🪑', price: 80, desc: 'เฟอร์นิเจอร์สำหรับเกาะลอยฟ้า' },
  round_table:    { name: 'Round Table',    type: 'furn', obj: 21, icon: '🟫', price: 120, desc: 'เฟอร์นิเจอร์สำหรับเกาะลอยฟ้า' },
  flower_pot:     { name: 'Flower Pot',     type: 'furn', obj: 22, icon: '🪴', price: 60, desc: 'เฟอร์นิเจอร์สำหรับเกาะลอยฟ้า' },
  garden_lantern: { name: 'Garden Lantern', type: 'furn', obj: 23, icon: '🏮', price: 150, desc: 'เฟอร์นิเจอร์สำหรับเกาะลอยฟ้า' },
  cozy_bed:       { name: 'Cozy Bed',       type: 'furn', obj: 24, icon: '🛏️', price: 300, desc: 'เฟอร์นิเจอร์สำหรับเกาะลอยฟ้า' },
  bookshelf:      { name: 'Bookshelf',      type: 'furn', obj: 25, icon: '📚', price: 250, desc: 'เฟอร์นิเจอร์สำหรับเกาะลอยฟ้า' },
  soft_rug:       { name: 'Soft Rug',       type: 'furn', obj: 26, icon: '🟪', price: 100, desc: 'เฟอร์นิเจอร์ที่เดินทับได้' },
  crystal_lamp:   { name: 'Crystal Lamp',   type: 'furn', obj: 27, icon: '💡', sell: 120, desc: 'เฟอร์นิเจอร์คราฟต์ที่เรืองแสงนวลๆ' },
};

// Weapon lines are generated: [suffix per weapon type, tier, level, atk, extra mp for casters, source]
const WEAPON_TYPES = {
  sword: { icon: '🗡️', names: ['Wooden Sword', 'Iron Sword', 'Crystal Blade', 'Silver Saber', 'Tidal Edge', 'Starforged Sword', 'Drakefang Sword'] },
  bow:   { icon: '🏹', names: ['Short Bow', 'Hunter Bow', 'Crystal Bow', 'Silver Longbow', 'Tidal Bow', 'Starforged Bow', 'Drakefang Bow'] },
  staff: { icon: '🪄', names: ['Oak Staff', 'Sage Staff', 'Crystal Staff', 'Silver Rod', 'Tidal Staff', 'Starforged Staff', 'Drakefang Staff'] },
  // 'mace' is the assassin's dagger line (item ids kept from the old cleric maces so saved bags still load)
  mace:  { icon: '🔪', names: ['Wooden Dagger', 'Iron Dagger', 'Crystal Dagger', 'Silver Kris', 'Tidal Dagger', 'Starforged Dagger', 'Drakefang Dagger'] },
};
const WEAPON_LINE = [ // tier, lvl, atk, mp, price|sell
  ['wood', 1, 1, 4, 5, { price: 60 }], ['iron', 2, 5, 11, 20, { price: 300 }], ['crystal', 3, 10, 22, 40, { price: 1200, sell: 400 }],
  ['silver', 3, 15, 28, 55, { price: 2400, sell: 600 }], ['tidal', 4, 22, 36, 70, { price: 4800, sell: 1100 }], ['star', 4, 30, 46, 90, { price: 9000, sell: 1800 }],
  ['drake', 5, 40, 60, 120, { sell: 4000 }],
];
// High-level zones (endgame.js): one weapon tier, armor, accessory and two materials per zone
ZONES.forEach((z, i) => {
  const g = z.gear, Z = ZONE_GEAR, lvl = z.lvl[0];
  ITEMS[g.mat[0]] = { name: g.mat[1], type: 'mat', icon: g.mat[2], sell: 120 + i * 90, desc: `ดรอปจากมอนสเตอร์ใน ${z.name} ช่างกาโร่ ใช้ตีอุปกรณ์ชุด ${g.prefix}` };
  ITEMS[g.bossMat[0]] = { name: g.bossMat[1], type: 'mat', icon: g.bossMat[2], sell: 2500 + i * 2500, keep: true, desc: `ได้จาก ${z.boss[1]} บอสของ ${z.name}` };
  ITEMS[g.armor[0]] = { name: g.armor[1], type: 'equip', slot: 'armor', tier: Z.tier[i], lvl, def: Z.aDef[i], hp: Z.aHp[i], sell: Z.sell[i], icon: g.armor[2] };
  ITEMS[g.acc[0]] = { name: g.acc[1], type: 'equip', slot: 'acc', tier: Z.tier[i], lvl: lvl + 2, atk: Z.cAtk[i], def: Z.cDef[i], hp: Z.cHp[i], mp: Z.cMp[i], sell: Z.sell[i], icon: g.acc[2] };
  for (const [wtype, noun] of [['sword', 'Sword'], ['bow', 'Bow'], ['staff', 'Staff'], ['mace', 'Dagger']]) WEAPON_TYPES[wtype].names.push(`${g.prefix} ${noun}`);
  WEAPON_LINE.push([g.key, Z.tier[i], lvl, Z.wAtk[i], Z.wMp[i], { sell: Z.sell[i] }]);
});
export const WEAPON_IDS = {}; // e.g. WEAPON_IDS.sword.iron = 'iron_sword'
for (const [wtype, w] of Object.entries(WEAPON_TYPES)) {
  WEAPON_IDS[wtype] = {};
  WEAPON_LINE.forEach(([key, tier, lvl, atk, mp, cost], i) => {
    const id = `${key}_${wtype}`;
    WEAPON_IDS[wtype][key] = id;
    const caster = wtype === 'staff';
    // daggers hit about 1.6× as often, so each hit carries less of the weapon's attack
    ITEMS[id] = { name: w.names[i], type: 'equip', slot: 'weapon', wtype, tier, lvl, atk: wtype === 'mace' ? Math.max(1, Math.round(atk * 0.62)) : atk, ...(caster ? { mp } : {}), icon: w.icon, ...cost };
  });
}
for (const it of Object.values(ITEMS)) if (it.sell === undefined) it.sell = Math.floor((it.price || 0) * 0.4);

// look indexes the client draws: weapon line 1 (wood) … 7 (drake), armor look 1 … 7
export const WEAPON_LOOK = {};
for (const ids of Object.values(WEAPON_IDS)) WEAPON_LINE.forEach(([key], i) => { WEAPON_LOOK[ids[key]] = i + 1; });
export const ARMOR_LOOK = Object.fromEntries(['cloth_tunic', 'leather_vest', 'guardian_coat', 'silver_mail', 'tidal_mail', 'starweave', 'drake_armor'].map((id, i) => [id, i + 1]));
ARMOR_LOOK.adept_garb = 4;
ZONES.forEach((z, i) => { ARMOR_LOOK[z.gear.armor[0]] = 8 + i; }); // looks 8 … 13: the drake shapes in the zone's colours
export const WTYPES = Object.keys(WEAPON_TYPES);
const wl = (key) => WTYPES.map((t) => WEAPON_IDS[t][key]);

export const SHOPS = {
  general: ['hp_potion', 'mp_potion', 'hi_hp_potion', 'hi_mp_potion', 'return_scroll', 'seal_crystal', 'kin_egg', 'kin_treat', 'shop_puppet', 'lucky_charm', 'cat_ears'],
  // ช่างตีเหล็กกาโร่: gear for every job, bought with gold from monsters (only your own job's weapons are listed)
  smith: [...wl('wood'), ...wl('iron'), ...wl('crystal'), ...wl('silver'), ...wl('tidal'), ...wl('star'),
    'cloth_tunic', 'leather_vest', 'guardian_coat', 'silver_mail', 'tidal_mail',
    'lucky_charm', 'tusk_amulet', 'copper_ring', 'silver_charm', 'pearl_pendant'],
  sky: ['hi_hp_potion', 'hi_mp_potion', 'return_scroll', 'starweave', 'star_brooch'],
  camp: ['hi_hp_potion', 'hi_mp_potion', 'return_scroll', 'seal_crystal', 'kin_treat'],
  // ช่างตัดชุดมิระ: fashion for gold, and a few special pieces for diamonds
  tailor: ['cat_ears', 'sakura_pin', 'bunny_ears', 'santa_hat', 'witch_hat', 'pirate_hat', 'angel_halo',
    'school_blazer', 'snow_parka', 'pirate_coat', 'santa_suit', 'sakura_kimono', 'thai_silk', 'fairy_dress', 'angel_robe', 'bat_cloak', 'star_gown',
    'ribbon_shoes', 'cloud_boots', 'star_sneakers', 'feather_wings', 'bat_wings', 'fairy_wings', 'skin_sakura', 'skin_ember', 'skin_frost'],
};

// Gear sets: weapon (any job) + armor + accessory. 2 pieces: HP and DEF +8%. 3 pieces: also ATK +10%.
export const SETS = {
  iron:    { name: 'Iron Set',    ids: [...wl('iron'), 'leather_vest', 'tusk_amulet'] },
  crystal: { name: 'Crystal Set', ids: [...wl('crystal'), 'guardian_coat', 'warden_ring'] },
  silver:  { name: 'Silver Set',  ids: [...wl('silver'), 'silver_mail', 'silver_charm'] },
  tidal:   { name: 'Tidal Set',   ids: [...wl('tidal'), 'tidal_mail', 'pearl_pendant'] },
  star:    { name: 'Star Set',    ids: [...wl('star'), 'starweave', 'star_brooch'] },
  drake:   { name: 'Drake Set',   ids: [...wl('drake'), 'drake_armor', 'drake_eye'] },
};
for (const z of ZONES) SETS[z.gear.key] = { name: `${z.gear.prefix} Set`, ids: [...wl(z.gear.key), z.gear.armor[0], z.gear.acc[0]] };
// Mythic sets: two boss-only pieces (armour + accessory), very rare, each with its own strong bonus.
// [set, name, boss, armour id, armour name, accessory id, accessory name, based on (armour, acc), boost, grade, icons]
const MYTHIC = [
  ['moonfall', 'Moonfall Regalia', 'titan', 'moonfall_mantle', 'Moonfall Mantle', 'moonfall_tiara', 'Moonfall Tiara', ['tidal_mail', 'titan_band'], 1.25, 'SSS', ['🌙', '👑']],
  ['ashguard', 'Tyrant Ashguard', 'pyre_tyrant', 'ashguard_mail', 'Ashguard Mail', 'ashguard_sigil', 'Ashguard Sigil', ['ember_plate', 'ember_band'], 1.2, 'SSS', ['🌋', '🔶']],
  ['rime', "Monarch's Rime", 'frost_monarch', 'rime_regalia', 'Rime Regalia', 'rime_diadem', 'Rime Diadem', ['frost_plate', 'frost_band'], 1.2, 'SSS', ['❄️', '💠']],
  ['thornqueen', 'Thornqueen', 'thorn_widow', 'thornqueen_gown', 'Thornqueen Gown', 'thornqueen_brooch', 'Thornqueen Brooch', ['gloom_plate', 'gloom_band'], 1.2, 'SSS', ['🌹', '🥀']],
  ['tempest', 'Tempest Crown', 'stormlord', 'tempest_aegis', 'Tempest Aegis', 'tempest_circlet', 'Tempest Circlet', ['storm_plate', 'storm_band'], 1.2, 'UR', ['🌩️', '⚡']],
  ['aeon', 'Aeon Vestments', 'aeon_drake', 'aeon_vestment', 'Aeon Vestment', 'aeon_hourglass', 'Aeon Hourglass', ['astral_plate', 'astral_band'], 1.2, 'UR', ['⏳', '⌛']],
  ['sovereign', 'Null Sovereign', 'null_sovereign', 'sovereign_shroud', 'Sovereign Shroud', 'sovereign_eye', 'Sovereign Eye', ['void_plate', 'void_band'], 1.2, 'UR', ['🕳️', '👁️']],
  ['timeless', 'Timeless King', 'chronos', 'timeless_robe', 'Timeless Robe', 'timeless_crown', 'Timeless Crown', ['eternity_plate', 'eternity_band'], 1.2, 'UR', ['🕰️', '👑']],
];
export const MYTHIC_DROP = 0.05; // base chance per piece from its boss (before the grade makes it rarer)
for (const [sid, name, boss, aid, an, cid, cn, [ba, bc], k, grade, [ia, ic]] of MYTHIC) {
  const A = ITEMS[ba], C = ITEMS[bc], up = (v) => (v ? Math.round(v * k) : undefined);
  const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  ITEMS[aid] = strip({ name: an, type: 'equip', slot: 'armor', tier: A.tier, lvl: A.lvl + 2, def: up(A.def), hp: up(A.hp), sell: Math.round(A.sell * 2), icon: ia, grade, mythic: boss, desc: `ชุดตำนาน · ดรอปจากบอสเท่านั้น (หายากมาก)` });
  ITEMS[cid] = strip({ name: cn, type: 'equip', slot: 'acc', tier: C.tier, lvl: C.lvl + 2, atk: up(C.atk), def: up(C.def), hp: up(C.hp), mp: up(C.mp), sell: Math.round(C.sell * 2), icon: ic, grade, mythic: boss, desc: `ชุดตำนาน · ดรอปจากบอสเท่านั้น (หายากมาก)` });
  ARMOR_LOOK[aid] = ARMOR_LOOK[ba] || 7;
  SETS[sid] = { name, ids: [aid, cid], pieces: 2, mythic: boss };
}
for (const [sid, st] of Object.entries(SETS)) for (const id of st.ids) ITEMS[id].set = sid;
// What each set gives. two: with 2 pieces · three: added at 3 pieces (mythic sets have 2 pieces and a bigger two).
// keys: hp def atk mp power (+x%), crit (+x chance), aspd speed (x% faster), exp gold drop (+x%)
export const SET_FX = {
  iron:     { th: 'ทนทาน',        two: { def: 0.10 },               three: { hp: 0.10, def: 0.05 } },
  crystal:  { th: 'พลังเวท',      two: { mp: 0.15 },                three: { power: 0.12 } },
  silver:   { th: 'คมกริบ',       two: { crit: 0.04 },              three: { atk: 0.08 } },
  tidal:    { th: 'กระแสน้ำ',     two: { hp: 0.12 },                three: { def: 0.08, mp: 0.08 } },
  star:     { th: 'ดวงดาวนำโชค',  two: { exp: 0.08 },               three: { drop: 0.10, gold: 0.08 } },
  drake:    { th: 'มังกร',        two: { atk: 0.10 },               three: { crit: 0.04, hp: 0.05 } },
  ember:    { th: 'เปลวเพลิง',    two: { atk: 0.12 },               three: { aspd: 0.08 } },
  frost:    { th: 'น้ำแข็ง',       two: { def: 0.14 },               three: { hp: 0.12 } },
  gloom:    { th: 'เงามืด',       two: { crit: 0.06 },              three: { atk: 0.10 } },
  storm:    { th: 'พายุ',         two: { aspd: 0.10 },              three: { aspd: 0.06, atk: 0.05 } },
  abyss:    { th: 'ห้วงลึก',      two: { hp: 0.15 },                three: { atk: 0.08 } },
  astral:   { th: 'ดวงดาว',       two: { power: 0.15 },             three: { mp: 0.15, atk: 0.05 } },
  void:     { th: 'ความว่างเปล่า', two: { atk: 0.12, crit: 0.03 },   three: { aspd: 0.06 } },
  inferno:  { th: 'นรกเพลิง',     two: { atk: 0.15 },               three: { aspd: 0.08, crit: 0.02 } },
  glacier:  { th: 'ธารน้ำแข็ง',   two: { def: 0.16 },               three: { hp: 0.15 } },
  elder:    { th: 'ต้นไม้โบราณ',  two: { gold: 0.15, drop: 0.08 },  three: { exp: 0.10, hp: 0.08 } },
  eternity: { th: 'นิรันดร์',      two: { atk: 0.10, def: 0.10 },    three: { hp: 0.10, crit: 0.05, power: 0.10 } },
  moonfall:   { th: 'จันทราตก',     two: { hp: 0.12, mp: 0.15, aspd: 0.06 } },
  ashguard:   { th: 'ทรราชเถ้า',     two: { atk: 0.16, aspd: 0.08 } },
  rime:       { th: 'ราชันน้ำแข็ง',   two: { def: 0.2, hp: 0.12 } },
  thornqueen: { th: 'ราชินีหนาม',    two: { crit: 0.08, atk: 0.08 } },
  tempest:    { th: 'มงกุฎพายุ',     two: { aspd: 0.2, atk: 0.06 } },
  aeon:       { th: 'กาลเวลา',       two: { power: 0.18, atk: 0.10, hp: 0.10 } },
  sovereign:  { th: 'ราชันว่างเปล่า', two: { atk: 0.15, crit: 0.08 } },
  timeless:   { th: 'ราชาไร้กาล',     two: { atk: 0.15, def: 0.15, hp: 0.15, crit: 0.05 } },
};
const FX_LABEL = { hp: 'HP', def: 'DEF', atk: 'ATK', mp: 'MP', power: 'พลังสกิล', crit: 'คริ', aspd: 'ความเร็วตี', speed: 'ความเร็วเดิน', exp: 'EXP', gold: 'ทอง', drop: 'ดรอป' };
export const fxText = (fx) => Object.entries(fx).map(([k, v]) => `${FX_LABEL[k] || k} +${Math.round(v * 100)}%`).join(' ');
for (const [sid, st] of Object.entries(SETS)) {
  const f = SET_FX[sid] || { th: '', two: { hp: 0.08, def: 0.08 }, three: { atk: 0.1 } };
  st.th = f.th; st.max = st.pieces || 3; st.two = fxText(f.two); st.three = f.three ? fxText(f.three) : '';
}
export function setBonus(eq) {
  const n = {};
  for (const id of [eq.weapon, eq.armor, eq.acc]) { const sid = id && ITEMS[id]?.set; if (sid) n[sid] = (n[sid] || 0) + 1; }
  const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  if (!best) return null;
  const [sid, cnt] = best, st = SETS[sid], f = SET_FX[sid] || { two: {}, three: {} }, fx = {};
  if (cnt >= 2) for (const [k, v] of Object.entries(f.two)) fx[k] = (fx[k] || 0) + v;
  if (cnt >= 3 && f.three) for (const [k, v] of Object.entries(f.three)) fx[k] = (fx[k] || 0) + v;
  // hp, def, atk stay multipliers (what the server always read); the rest are extra shares
  return { id: sid, name: st.name, th: st.th, n: cnt, max: st.max, two: st.two, three: st.three, fx, hp: 1 + (fx.hp || 0), def: 1 + (fx.def || 0), atk: 1 + (fx.atk || 0) };
}
// bag expansion: +10 slots each, bought from แม่ค้าโนริ
export const BAG_STEP = 10;
export const BAG_COSTS = [1000, 3000, 8000, 20000, 40000, 80000];
export const BANK_SLOTS = 80; // storage at แม่ค้าโนริ
// rebirth: back to level 1, every power grows by the same share each time
// gold: what the next rebirth costs when n are already done (free until the 5th; the late ones are a place for late-game gold to go)
export const REBIRTH = { lvl: 60, max: 10, bonus: 0.1, step: 5, cap: 100, gold: (n) => [0, 0, 0, 0, 200000, 500000, 1000000, 2000000, 3500000, 5000000][n] || 0 };
// each rebirth asks for five more levels than the last (60, 65 … 100), so the high zones matter
export const rebirthLvl = (rb) => Math.min(REBIRTH.cap, REBIRTH.lvl + REBIRTH.step * (rb || 0));
// owner's call: from the 5th rebirth on, levels come slower (all EXP ×0.85 at 5 … ×0.60 at 10)
export const rebirthExpMult = (rb) => ((rb || 0) >= 5 ? Math.max(0.6, 1 - 0.05 * ((rb || 0) - 2)) : 1);
// Ultra Reborn 🐦‍🔥: for those with every rebirth done. Back to level 1 once more, a bigger permanent bonus,
// and EXP that comes far slower (the long road is the content). Three rounds at most.
export const ULTRA = { max: 3, bonus: 0.25, lvl: 100, expDiv: 15, dia: 200, gold: (n) => [10000000, 20000000, 30000000][n] || 0 };
// Ultra Reborn characters earn Phoenix Feathers: a weekly hunt (monsters near their own level) and boss floors of the Endless Spire.
export const ULTRA_HUNT = { n: 300, gap: 10, feathers: 5 };
export const ULTRA_SHOP = [['rune_cache', 2, 1], ['blessed_stone', 3, 1], ['astral_shard', 3, 5], ['prism_shard', 8, 1]]; // item, feathers, how many you get
export const ultraMark = (ur) => '🐦‍🔥'.repeat(Math.max(0, Math.min(ULTRA.max, ur || 0)));
// Soul perks: one point per rebirth, spent on small permanent bonuses of your choice
export const SOUL_PERKS = {
  gold: { icon: '💰', name: 'Fortune', th: 'โชคลาภ', max: 5, per: 0.04, desc: 'ทองจากมอนสเตอร์ +4% ต่อระดับ' },
  exp:  { icon: '📘', name: 'Wisdom', th: 'ปัญญา', max: 5, per: 0.03, desc: 'EXP +3% ต่อระดับ' },
  boss: { icon: '👹', name: 'Slayer', th: 'นักล่าบอส', max: 5, per: 0.03, desc: 'ดาเมจใส่บอส +3% ต่อระดับ' },
  crit: { icon: '💥', name: 'Ferocity', th: 'ดุดัน', max: 5, per: 0.06, desc: 'ตัวคูณคริติคอล +0.06 ต่อระดับ' },
};
export const SOUL_RESET_COST = 20000;
// a reborn character below its old peak level earns EXP faster: +50% per rebirth, at most ×3
export const CATCHUP = { per: 0.5, max: 3 };

export const STARTER_WEAPON = { swordsman: 'wood_sword', archer: 'wood_bow', mage: 'wood_staff', assassin: 'wood_mace' };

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
  R('shop_puppet', 1, 8, { copper_ore: 10, crystal_shard: 5, hop_fluff: 5 }),
  R('boar_doll', 1, 9, { boar_tusk: 12, hop_fluff: 4 }),
  ...wl('silver').map((id) => R(id, 1, 10, { silver_ore: 8, crystal_shard: 3 })),
  R('silver_mail', 1, 10, { silver_ore: 12, hop_fluff: 10 }),
  R('bat_doll', 1, 12, { bat_wing: 12, crystal_shard: 3 }),
  R('silver_charm', 1, 12, { silver_ore: 6, crystal_shard: 3, goldfin: 2 }),
  ...wl('star').map((id) => R(id, 1, 18, { star_fragment: 6, silver_ore: 10, warden_core: 1 })),
  R('crystal_doll', 1, 18, { warden_core: 2, crystal_shard: 10 }),
];
for (const z of ZONES) {
  const g = z.gear;
  for (const id of wl(g.key)) RECIPES.push(R(id, 1, 18, { [g.mat[0]]: 40, [g.bossMat[0]]: 1 }));
  RECIPES.push(R(g.armor[0], 1, 18, { [g.mat[0]]: 50, [g.bossMat[0]]: 1 }), R(g.acc[0], 1, 18, { [g.mat[0]]: 30, [g.bossMat[0]]: 2 }));
}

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
  jellopop:  { name: 'Jellopop', el: 'water',  lvl: 1,  hp: 28,  atk: 6,  def: 0,  exp: 6,   gold: [1, 4],   speed: 1.4, aggro: false, aspd: 1.6, range: 1.2,
    drops: [['jelly_gel', 0.5], ['hp_potion', 0.06], ['jelly_doll', 0.004], ['@w:wood', 0.02]] },
  capling:   { name: 'Capling', el: 'plant',   lvl: 3,  hp: 50,  atk: 9,  def: 2,  exp: 12,  gold: [3, 7],   speed: 1.3, aggro: false, aspd: 1.5, range: 1.2,
    drops: [['cap_spore', 0.5], ['mp_potion', 0.08], ['lucky_charm', 0.01], ['@w:wood', 0.03]] },
  hopkin:    { name: 'Hopkin', el: 'light',    lvl: 5,  hp: 75,  atk: 13, def: 3,  exp: 20,  gold: [5, 10],  speed: 2.2, aggro: false, aspd: 1.2, range: 1.2,
    drops: [['hop_fluff', 0.5], ['hp_potion', 0.1], ['@w:wood', 0.03], ['@w:iron', 0.008]] },
  thornboar: { name: 'Thornboar', el: 'plant', lvl: 8,  hp: 140, atk: 20, def: 6,  exp: 40,  gold: [10, 20], speed: 2.0, aggro: true,  aspd: 1.5, range: 1.3,
    drops: [['boar_tusk', 0.45], ['tusk_amulet', 0.03], ['hp_potion', 0.12], ['boar_doll', 0.004], ['@w:iron', 0.02], ['leather_vest', 0.02]] },
  gelatus:   { name: 'King Gelatus', el: 'water', boss: true, lvl: 8, hp: 900, atk: 22, def: 4, exp: 320, gold: [80, 140], speed: 1.2, aggro: false, aspd: 1.5, range: 1.8,
    respawn: 120, scale: 2.2,
    drops: [['jelly_gel', 1], ['@w:iron', 0.6], ['@w:wood', 0.5], ['lucky_charm', 0.3], ['jelly_doll', 0.15], ['hp_potion', 1]] },
  lantern_wisp: { name: 'Lantern Wisp', el: 'fire', lvl: 5, hp: 60, atk: 8, def: 1, exp: 15, gold: [2, 6], speed: 1.6, aggro: false, aspd: 1.6, range: 1.2,
    drops: [['event_token', 1]] },
  duskwing:  { name: 'Duskwing', el: 'dark',  lvl: 10, hp: 170, atk: 23, def: 6,  exp: 60,  gold: [14, 26], speed: 2.6, aggro: true,  aspd: 1.3, range: 1.3, flying: true,
    drops: [['bat_wing', 0.45], ['mp_potion', 0.12], ['bat_doll', 0.003], ['@w:iron', 0.02]] },
  pebblor:   { name: 'Pebblor', el: 'light',   lvl: 12, hp: 320, atk: 32, def: 14, exp: 95,  gold: [20, 35], speed: 1.1, aggro: false, aspd: 1.8, range: 1.4,
    drops: [['crystal_shard', 0.5], ['silver_ore', 0.15], ['@w:crystal', 0.03]] },
  warden:    { name: 'Crystal Warden', el: 'light', boss: true, lvl: 15, hp: 2400, atk: 48, def: 16, exp: 900, gold: [300, 500], speed: 1.4, aggro: true, aspd: 1.6, range: 1.9,
    respawn: 180, scale: 2,
    drops: [['warden_core', 1], ['warden_ring', 0.35], ['crystal_doll', 0.05], ...wl('crystal').map((id) => [id, 0.15])] },
  glowmite:  { name: 'Glowmite', el: 'fire', lvl: 14, hp: 360, atk: 40, def: 12, exp: 115, gold: [22, 38], speed: 1.9, aggro: false, aspd: 1.3, range: 1.3, flying: true,
    drops: [['glow_dust', 0.5], ['mp_potion', 0.12], ['silver_ore', 0.12], ['@w:crystal', 0.02]] },
  geode_brute: { name: 'Geode Brute', el: 'dark', lvl: 16, hp: 470, atk: 48, def: 20, exp: 140, gold: [24, 42], speed: 1.3, aggro: true, aspd: 1.7, range: 1.4,
    drops: [['geode_heart', 0.35], ['crystal_shard', 0.3], ['hi_hp_potion', 0.08], ['@w:silver', 0.012], ['silver_mail', 0.008]] },
  matriarch: { name: 'Hollow Matriarch', el: 'fire', boss: true, lvl: 19, hp: 4200, atk: 78, def: 22, exp: 1800, gold: [450, 700], speed: 1.5, aggro: true, aspd: 1.6, range: 2,
    respawn: 240, scale: 2.1, flying: true,
    drops: [['glow_dust', 1], ['geode_heart', 1], ['silver_charm', 0.3], ['silver_mail', 0.25], ...wl('silver').map((id) => [id, 0.15])] },
  // อาจารย์เคล's job trial: summoned for one player only, never spawns in the wild
  kael_phantom: { name: "Kael's Phantom", el: 'light', trial: true, lvl: 20, hp: 1300, atk: 48, def: 14, exp: 400, gold: [0, 0], speed: 2.0, aggro: true, aspd: 1.5, range: 1.5,
    scale: 1.25, drops: [] },
  // world boss: appears in Whisperleaf Meadow on a timer, everyone who helps is rewarded
  titan: { name: 'Moonfall Titan', el: 'dark', boss: true, world: true, lvl: 24, hp: 42000, atk: 90, def: 24, exp: 5000, gold: [1200, 2000], speed: 1.2, aggro: false, aspd: 1.9, range: 2.4,
    scale: 2.7, drops: [['titan_band', 0.35], ['upgrade_stone', 1], ['seal_crystal', 1], ['hi_hp_potion', 1]] },
  ruin_crab: { name: 'Ruin Crab', el: 'water', lvl: 18, hp: 520, atk: 70, def: 20, exp: 160, gold: [25, 45], speed: 1.4, aggro: false, aspd: 1.5, range: 1.3,
    drops: [['crab_shell', 0.5], ['hi_hp_potion', 0.1], ['silver_ore', 0.25], ['@w:silver', 0.015]] },
  drowned_knight: { name: 'Drowned Knight', el: 'dark', lvl: 22, hp: 800, atk: 90, def: 26, exp: 240, gold: [35, 60], speed: 1.8, aggro: true, aspd: 1.4, range: 1.4,
    drops: [['crab_shell', 0.3], ['hi_mp_potion', 0.1], ['tidal_mail', 0.01], ['@w:tidal', 0.02]] },
  tidecaller: { name: 'Tidecaller', el: 'water', boss: true, lvl: 26, hp: 9000, atk: 140, def: 30, exp: 3500, gold: [800, 1200], speed: 1.5, aggro: true, aspd: 1.7, range: 2.3,
    respawn: 300, scale: 2.2, drops: [['tide_pearl', 1], ['pearl_pendant', 0.3], ['tidal_mail', 0.25], ...wl('tidal').map((id) => [id, 0.15])] },
  star_sprite: { name: 'Star Sprite', el: 'light', lvl: 28, hp: 950, atk: 110, def: 28, exp: 330, gold: [40, 70], speed: 2.0, aggro: false, aspd: 1.3, range: 1.4, flying: true,
    drops: [['star_fragment', 0.35], ['hi_mp_potion', 0.1], ['@w:star', 0.008]] },
  cliff_golem: { name: 'Cliff Golem', el: 'dark', lvl: 32, hp: 1700, atk: 130, def: 38, exp: 480, gold: [55, 90], speed: 1.1, aggro: false, aspd: 1.9, range: 1.5,
    drops: [['star_fragment', 0.5], ['silver_ore', 0.4]] },
  sky_wyvern: { name: 'Sky Wyvern', el: 'fire', lvl: 36, hp: 1500, atk: 150, def: 32, exp: 560, gold: [60, 110], speed: 2.6, aggro: true, aspd: 1.3, range: 1.5, flying: true,
    drops: [['star_fragment', 0.3], ['hi_hp_potion', 0.15]] },
  starfall_drake: { name: 'Starfall Drake', el: 'light', boss: true, lvl: 42, hp: 30000, atk: 240, def: 45, exp: 20000, gold: [3000, 5000], speed: 1.6, aggro: true, aspd: 1.8, range: 2.6,
    respawn: 300, scale: 2.4,
    drops: [['drake_scale', 1], ['drake_armor', 0.3], ['drake_eye', 0.3], ['star_crown', 0.1], ...wl('drake').map((id) => [id, 0.12])] },
};

export const MOB_VARIANTS = {}; // id -> { base, hue, sat, light }: drawn as a recoloured relative of an older monster
// Cloudrift Pass (Lv 37–44): the field between the Highlands and the Emberwaste, so levels 37–44 have their own hunting ground.
// Hand-set stats sit between the Sky Wyvern (Lv 36) and the first Emberwaste monsters (Lv 45). Drawn as recoloured older monsters.
const CLOUD = [
  ['cloud_puff', 'Cloud Puff', 'jellopop', 190, 37, 'water', { sat: 0.45, light: 1.35, hp: 1900, atk: 145, def: 36, exp: 600, gold: [62, 105], aggro: false, speed: 1.8 }],
  ['gale_hopper', 'Gale Hopper', 'hopkin', 95, 39, 'plant', { wash: 120, hp: 2200, atk: 152, def: 38, exp: 650, gold: [66, 112], speed: 2.6 }],
  ['crag_sentinel', 'Crag Sentinel', 'pebblor', 210, 41, 'dark', { hp: 3100, atk: 156, def: 46, exp: 730, gold: [70, 120], speed: 1.1, aspd: 1.9, aggro: false }],
  ['thunder_wing', 'Thunder Wing', 'duskwing', 135, 43, 'light', { hp: 2700, atk: 165, def: 42, exp: 800, gold: [74, 128], speed: 2.8, flying: true }],
];
const CLOUD_CHIEF = ['cloudrift_roc', 'Cloudrift Roc', 'sky_wyvern', 300, 44, 'light', { hp: 15000, atk: 205, def: 50, exp: 4200, gold: [600, 900], speed: 1.6, aspd: 1.6, flying: true, scale: 1.7, range: 1.8 }];
export const CLOUD_MOBS = CLOUD.map((m) => m[0]);
for (const [id, name, base, hue, lvl, el, x] of [...CLOUD, CLOUD_CHIEF]) {
  const chief = id === CLOUD_CHIEF[0];
  MOB_VARIANTS[id] = { base, hue, sat: x.sat ?? 1, light: x.light ?? 1.05, ...(x.wash !== undefined ? { wash: x.wash } : {}) };
  MOBS[id] = {
    name, el, lvl, hp: x.hp, atk: x.atk, def: x.def, exp: x.exp, gold: x.gold, zone: 'cloudpass', speed: x.speed ?? 1.9, aggro: x.aggro ?? true,
    aspd: x.aspd ?? 1.4, range: x.range ?? 1.4, ...(x.flying ? { flying: true } : {}), ...(x.scale ? { scale: x.scale } : {}),
    ...(chief ? { chief: true, respawn: 90 } : {}),
    drops: chief
      ? [['star_fragment', 1], ['star_fragment', 0.6], ['upgrade_stone', 0.6], ['hi_hp_potion', 0.5], ['@w:star', 0.04], ['drake_armor', 0.01]]
      : [['star_fragment', 0.4], ['silver_ore', 0.2], ['hi_hp_potion', 0.08], ['hi_mp_potion', 0.06], ['@w:star', 0.008], ['upgrade_stone', 0.005]],
  };
}

// High-level zones: stats come from one growth formula (endgame.js), drops from the zone's gear
ZONES.forEach((z) => {
  const g = z.gear;
  const add = ([id, name, base, hue, lvl, el, x = {}], boss) => {
    const st = zoneMobStats(lvl, { boss, hpM: x.hpM, atkM: x.atkM, defM: x.defM });
    MOB_VARIANTS[id] = { base, hue, sat: x.sat ?? 1, light: x.light ?? 1, ...(x.wash !== undefined ? { wash: x.wash } : {}) };
    MOBS[id] = {
      name, el, lvl, ...st, zone: z.id, speed: x.speed ?? (boss ? 1.7 : 1.9), aggro: x.aggro ?? true, aspd: x.aspd ?? (boss ? 1.7 : 1.4), range: x.range ?? 1.4,
      ...(x.flying ? { flying: true } : {}), ...(x.scale ? { scale: x.scale } : {}),
      ...(boss ? { boss: true, respawn: 300 } : {}),
      drops: boss
        ? [[g.bossMat[0], 1], [g.mat[0], 1], ['@w:' + g.key, 0.5], [g.armor[0], 0.3], [g.acc[0], 0.3], ['hi_hp_potion', 1]]
        : [[g.mat[0], 0.4], ['hi_hp_potion', 0.08], ['hi_mp_potion', 0.06], ['@w:' + g.key, 0.006], [g.armor[0], 0.004], [g.acc[0], 0.003]],
    };
  };
  for (const row of z.mobs) add(row, false);
  add(z.boss, true);
});

// the wing fields east of each zone: 4 kinds each plus a roaming Chief (elite, not a boss)
for (const w of WINGS) {
  const g = w.gear;
  for (const [id, name, base, hue, lvl, el, x = {}] of [...w.mobs, w.chief]) {
    const ch = !!x.chief, st = zoneMobStats(lvl, { hpM: x.hpM, atkM: x.atkM, defM: x.defM });
    MOB_VARIANTS[id] = { base, hue, sat: x.sat ?? 1, light: x.light ?? 1, ...(x.wash !== undefined ? { wash: x.wash } : {}) };
    MOBS[id] = {
      name, el, lvl, ...st, zone: w.parent, wing: w.id, speed: x.speed ?? 1.9, aggro: x.aggro ?? true, aspd: x.aspd ?? 1.4, range: x.range ?? 1.4,
      ...(x.flying ? { flying: true } : {}), ...(x.scale ? { scale: x.scale } : {}), ...(ch ? { chief: true, respawn: 90 } : {}),
      drops: ch
        ? [[g.mat[0], 1], [g.mat[0], 0.6], ['upgrade_stone', 0.6], ['hi_hp_potion', 0.5], ['@w:' + g.key, 0.03], [g.armor[0], 0.02], [g.acc[0], 0.02], ['prism_shard', 0.01], ['blessed_stone', 0.01]]
        : [[g.mat[0], 0.45], ['hi_hp_potion', 0.08], ['hi_mp_potion', 0.06], ['@w:' + g.key, 0.007], [g.armor[0], 0.005], [g.acc[0], 0.004], ['prism_shard', 0.002], ['blessed_stone', 0.0015]],
    };
  }
}

// rare finds in the high zones: boss form dolls, Blessed Stones, Rune Caches, Prism Shards
export const BOSS_DOLLS = { pyre_tyrant: { atk: 1.3, hp: 1.15 }, frost_monarch: { def: 1.35, hp: 1.3 }, thorn_widow: { atk: 1.2, aspd: 0.8 }, stormlord: { atk: 1.25, speed: 1.25 }, rift_colossus: { atk: 1.25, def: 1.25, hp: 1.25 }, aeon_drake: { atk: 1.4, def: 1.2, hp: 1.2, speed: 1.1 },
  null_sovereign: { atk: 1.35, def: 1.3, hp: 1.3 }, flame_emperor: { atk: 1.5, hp: 1.2 }, winter_wyrm: { def: 1.45, hp: 1.4, atk: 1.15 },
  world_tree: { hp: 1.6, def: 1.3, atk: 1.2 }, chronos: { atk: 1.5, def: 1.3, hp: 1.3, speed: 1.15, aspd: 0.85 } };
for (const z of ZONES) {
  const b = z.boss[0], did = b + '_doll';
  ITEMS[did] = { name: `${z.boss[1]} Doll`, type: 'use', icon: '🎎', sell: 5000, use: { doll: b }, desc: `หายาก · แปลงร่างเป็น ${z.boss[1]} 5 นาที พลังเพิ่มขึ้นมาก · Rare. Become the ${z.boss[1]} for 5 minutes.` };
  MOBS[b].drops.push([did, 0.03], ['blessed_stone', 0.1], ['rune_cache', 0.15]);
  for (const row of z.mobs) MOBS[row[0]].drops.push(['prism_shard', 0.002], ['blessed_stone', 0.0015]);
}

// Dungeon monsters: listed here at level 20 strength; inside a dungeon they are rescaled to the dungeon's level (dungeonStats)
ITEMS.blessed_stone = { name: 'Blessed Stone', type: 'mat', icon: '🪬', sell: 0, desc: 'หายาก · เมื่อตีบวกพลาดที่ +7 ขึ้นไป หินนี้จะแตกแทน (ตั้งแต่ +10 ใช้ 1–5 ก้อนต่อครั้ง) ระดับบวกไม่ลด · Rare. Shatters in place of your gear when a high enhancement fails.' };
ITEMS.rune_cache = { name: 'Rune Cache', type: 'use', icon: '🎁', sell: 0, use: { cache: 'rune' }, desc: 'หายาก · เปิดแล้วได้รูน 3★ ขึ้นไป (4★ 35%, 5★ 9%, 6★ 1%) · Rare. Holds a rune of 3 stars or better.' };
ITEMS.prism_shard = { name: 'Prism Shard', type: 'mat', icon: '🌈', sell: 30000, keep: true, desc: 'หายากมาก · ขายได้ราคาสูง หรือใช้แลกของกับไกด์นำทาง · Very rare. Sells for a fortune.' };
// The Gold Exchange: late-game gold buys useful things, a few each week. item, gold, how many you get, how many buys a week
export const GOLD_SHOP = { lvl: 80, rows: [['blessed_stone', 3000000, 1, 3], ['rune_cache', 2000000, 1, 3], ['prism_shard', 5000000, 1, 2], ['kin_treat', 600000, 50, 5]] };
// selling dear things: a stall sale or a trade that moves a million gold or more loses a tenth of the gold
export const TRADE_TAX = { from: 1000000, rate: 0.1 };
// enhancing past +10: upgrade stones, gold and (to keep the level on a failure) Blessed Stones for each try from +10, +11 … +14
export const ENH_PAST = { stones: [3, 4, 5, 6, 7], gold: [1000000, 2000000, 4000000, 7000000, 10000000], bless: [1, 2, 3, 4, 5] };
// the world boss: rare things go by damage dealt. Base odds are half of what the tables say; rank 1 rolls at 3 times that, ranks 2–3 at twice
export const WB_LOOT = { rare: 0.5, rank: [3, 2, 2], min: 0.01 };
export const SEAL_SHOP = [['rune_cache', 2], ['blessed_stone', 3], ['prism_shard', 6]]; // item, Tyrant Seals
ITEMS.tyrant_seal = { name: 'Tyrant Seal', type: 'mat', icon: '🔱', sell: 0, desc: 'หลักฐานว่าผ่าน Hall of Tyrants นำไปแลกของหายากกับไกด์นำเที่ยว' };
for (const [id, name, base, hue, el, x] of DUNGEON_MOBS) {
  const st = zoneMobStats(20, x);
  MOB_VARIANTS[id] = { base, hue, sat: x.sat ?? 1, light: x.light ?? 1, ...(x.wash !== undefined ? { wash: x.wash } : {}) };
  MOBS[id] = {
    name, el, lvl: 20, ...st, dungeon: true, tune: x, speed: x.speed ?? (x.boss ? 1.7 : 2), aggro: true, aspd: x.boss ? 1.7 : 1.4, range: x.range ?? 1.4,
    ...(x.flying ? { flying: true } : {}), ...(x.scale ? { scale: x.scale } : {}), ...(x.boss ? { boss: true } : {}), drops: [],
  };
  MOBS[id].gold = MOBS[id].gold.map((g) => Math.round(g * (x.goldM || 1)));
  MOBS[id].exp = Math.round(MOBS[id].exp * (x.expM || 1));
}

// Training Grounds mini-boss: a big crowned jelly for a brand-new character. Its real numbers are set where it spawns.
MOB_VARIANTS.jelly_king = { base: 'gelatus', hue: -95, sat: 1.1, light: 1.1 };
MOBS.jelly_king = { name: 'King Jelly', el: 'water', lvl: 1, hp: 150, atk: 5, def: 0, exp: 10, gold: [5, 10], speed: 1.2, aggro: true, aspd: 1.9, range: 1.6,
  scale: 1.8, dungeon: true, training: true, drops: [],
  // Body Slam: winds up with a warning, then takes 70% of max HP from everyone close (step away or drink a potion)
  slam: { first: 4, every: 7, wind: 1.6, pct: 0.7, radius: 2.3 } };

// Every other boss slams too (Kin standing close are caught in it). The stronger the boss, the sooner it slams again and the
// shorter the warning: Lv 8 = every 9 s with a 1.6 s warning, taking 18% of max HP; Lv 150 and above = every 4 s with a 1.1 s
// warning, taking 30%. (The first bosses a new player meets stay gentle.)
export function bossSlam(lvl, range = 2) {
  const k = Math.max(0, Math.min(1, ((lvl || 1) - 8) / 142));
  return { first: 5, every: Math.round((9 - 5 * k) * 10) / 10, wind: Math.round((1.6 - 0.5 * k) * 100) / 100, pct: Math.round((0.18 + 0.12 * k) * 100) / 100, radius: Math.round(Math.max(2.3, range + 0.4) * 10) / 10 };
}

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
// owner's call: every monster twice as tough and twice as hard-hitting as before (HP ×2, ATK ×2).
// Set MOB_POWER on the server (e.g. 1.5) to tune it without a code change; 1 = the old balance.
export const MOB_POWER = Math.max(0.5, Math.min(4, Number(globalThis.process?.env?.MOB_POWER) || 2));
// a dungeon monster's numbers at the dungeon's level (same growth formula as the high zones, DIFFICULTY applied)
export function dungeonStats(type, lvl) {
  const x = MOBS[type].tune || {}, st = zoneMobStats(lvl, x);
  return {
    lvl, hp: Math.round(st.hp * (1 + (DIFFICULTY - 1) * 1.2) * MOB_POWER), atk: Math.round(st.atk * DIFFICULTY * MOB_POWER), def: st.def,
    exp: Math.round(st.exp * (x.expM || 1) * (1 + (DIFFICULTY - 1) * 0.4)), gold: st.gold.map((g) => Math.round(g * (x.goldM || 1))),
  };
}
for (const m of Object.values(MOBS)) {
  // the job-change duel with Kael's Phantom is tuned to a fresh Lv 20 character, so it keeps its old strength
  const pw = m.trial ? 1 : MOB_POWER;
  m.hp = Math.round(m.hp * (1 + (DIFFICULTY - 1) * 1.2) * pw);
  m.atk = Math.round(m.atk * DIFFICULTY * pw);
  m.exp = Math.round(m.exp * (1 + (DIFFICULTY - 1) * 0.4));
}


// Doll Form transformations (stat multipliers while transformed)
export const DOLLS = {
  jellopop: { hp: 1.4, def: 1.3, speed: 0.85 },
  thornboar: { atk: 1.25, speed: 1.1 },
  duskwing: { speed: 1.45, aspd: 0.8 },
  warden: { atk: 1.2, def: 1.2, hp: 1.2 },
  ...BOSS_DOLLS,
};
export const DOLL_TIME = 300;

// ---------------------------------------------------------------- Kin
export const KINS = {
  fluffkin:   { name: 'Fluffkin',   el: 'light', atk: 8, grow: 1.9, range: 1.4, aspd: 1.3, desc: 'แมวเมฆขนฟู สู้ได้สมดุล',
    skill: { name: 'Pounce', kind: 'hit', mult: 3, cd: 8 } },
  emberkit:   { name: 'Emberkit',   el: 'fire', atk: 9, grow: 2.1, range: 3.5, aspd: 1.6, desc: 'จิ้งจอกไฟตัวน้อย พ่นลูกไฟได้',
    skill: { name: 'Flame Burst', kind: 'aoe', mult: 2, radius: 2, cd: 9 } },
  sproutling: { name: 'Sproutling', el: 'plant', atk: 5, grow: 1.3, range: 3.0, aspd: 1.5, heal: 0.12, desc: 'ภูตใบไม้ที่คอยฮีลเมื่อคุณบาดเจ็บ',
    skill: { name: 'Bloom', kind: 'heal', pct: 0.25, cd: 12 } },
};
// Every wild monster can be captured with a Seal Crystal and becomes a Kin of its own kind.
const TAME_CAP = 60; // monster levels above this add nothing: a tamed Kin tops out at ATK 26 / +3.0 a level (boss 30 / +3.3)
const TAME_SKILL = { water: ['Tidal Splash', 'aoe'], fire: ['Flame Burst', 'aoe'], plant: ['Thorn Lash', 'hit'], light: ['Radiant Strike', 'hit'], dark: ['Shadow Bite', 'hit'] };
for (const [id, m] of Object.entries(MOBS)) {
  if (m.trial || m.world || m.dungeon || id === 'lantern_wisp') continue;
  const [sn, kind] = TAME_SKILL[m.el] || ['Strike', 'hit'];
  KINS[id] = {
    name: m.name, el: m.el, mob: true, boss: !!m.boss, atk: Math.round(5 + Math.min(m.lvl, TAME_CAP) * 0.35 + (m.boss ? 4 : 0)), grow: Math.round((1.5 + Math.min(m.lvl, TAME_CAP) * 0.025 + (m.boss ? 0.3 : 0)) * 100) / 100,
    range: m.flying ? 3 : Math.min(2, m.range), aspd: 1.4, desc: `${m.name} ที่ฝึกเชื่องแล้ว (Lv ป่า ${m.lvl})`,
    skill: kind === 'aoe' ? { name: sn, kind: 'aoe', mult: 2, radius: 2, cd: 9 } : { name: sn, kind: 'hit', mult: 3, cd: 8 },
  };
}
export const KIN_BOX = 11; // Kin kept in reserve besides the active one

// ---------------------------------------------------------------- Astral Kin: 20 rare companions called with diamonds
// aura = always on while the Kin is at your side (fractions; crit is added to the critical chance)
// spell = magic the Kin casts on its owner again and again: buffs (atk/def/speed multiply, aspd below 1 is faster), heal / mp (fraction of the maximum)
// Each extra star (a duplicate from the gacha) makes aura and spell 20% stronger, up to 5 stars.
const hitSk = (name) => ({ name, kind: 'hit', mult: 3, cd: 8 }), aoeSk = (name) => ({ name, kind: 'aoe', mult: 2, radius: 2, cd: 9 });
// Super Kin (after 10 rebirths): awaken a Kin into its Super form (ATK ×2, golden aura) and choose one Super Art.
// Arts are strong on purpose, but only one works at a time and only while a Super Kin is out.
export const SUPER_KIN = {
  rb: 10, dia: 300, treats: 10, atk: 2, artCost: 50000,
  arts: {
    reaper:   { icon: '💀', th: 'เคียวยมทูต', name: 'Reaper', about: 'Kin ตีมอนสเตอร์ธรรมดาที่ HP ต่ำกว่า 20% ตายทันที', execute: 0.2 },
    guardian: { icon: '🛡️', th: 'ผู้พิทักษ์', name: 'Guardian', about: 'Kin รับดาเมจแทนคุณ 30%', absorb: 0.3 },
    midas:    { icon: '👑', th: 'มือไมดาส', name: 'Midas', about: 'ทองจากมอนสเตอร์ +50% และโอกาสดรอป +30%', gold: 0.5, drop: 0.3 },
    chrono:   { icon: '⏳', th: 'หยุดเวลา', name: 'Chrono', about: 'คูลดาวน์สกิลของคุณเร็วขึ้น 30%', cdr: 0.3 },
    phoenix:  { icon: '🔥', th: 'ฟีนิกซ์', name: 'Phoenix', about: 'ตายแล้วฟื้นทันทีพร้อม HP 60% (ทุก 5 นาที)', revive: 0.6, every: 300 },
  },
};
export const RARE_KINS = {
  // ---- R
  mossling:     { rare: 'R', name: 'Mossling', th: 'มอสลิง', el: 'plant', look: { base: 'capling', hue: 40, sat: 1.2, light: 1.05 }, skill: hitSk('Leaf Slap'),
    aura: { hp: 0.06 }, spell: { name: 'Verdant Mend', th: 'ฟื้นพลังพฤกษา', heal: 0.1, cd: 24 } },
  pipflare:     { rare: 'R', name: 'Pipflare', th: 'พิพแฟลร์', el: 'fire', look: { base: 'lantern_wisp', hue: -20, sat: 1.3, light: 1.1 }, range: 3, skill: aoeSk('Spark Ring'),
    aura: { atk: 0.04 }, spell: { name: 'Kindle', th: 'จุดไฟนักสู้', mod: { atk: 1.1 }, dur: 12, cd: 30 } },
  brookjelly:   { rare: 'R', name: 'Brookjelly', th: 'บรู๊คเจลลี่', el: 'water', look: { base: 'jellopop', hue: -35, sat: 1.2, light: 1.15 }, skill: aoeSk('Bubble Pop'),
    aura: { mp: 0.08, hp: 0.02 }, spell: { name: 'Clear Spring', th: 'น้ำพุใส', mp: 0.15, cd: 24 } },
  glimhop:      { rare: 'R', name: 'Glimhop', th: 'กลิมฮอป', el: 'light', look: { base: 'hopkin', hue: 150, sat: 1.1, light: 1.1 }, skill: hitSk('Star Kick'),
    aura: { gold: 0.06, crit: 0.01 }, spell: { name: 'Lucky Step', th: 'ก้าวนำโชค', mod: { aspd: 0.9 }, dur: 15, cd: 32 } },
  shellby:      { rare: 'R', name: 'Shellby', th: 'เชลบี้', el: 'water', look: { base: 'ruin_crab', hue: 120, sat: 1.1, light: 1.15 }, skill: hitSk('Pincer'),
    aura: { def: 0.06 }, spell: { name: 'Shell Guard', th: 'เกราะเปลือกหอย', mod: { def: 1.2 }, dur: 12, cd: 30 } },
  duskpip:      { rare: 'R', name: 'Duskpip', th: 'ดัสก์พิพ', el: 'dark', look: { base: 'duskwing', hue: 60, sat: 1.3, light: 1.2 }, range: 3, skill: hitSk('Night Dive'),
    aura: { crit: 0.02 }, spell: { name: 'Night Eye', th: 'เนตรรัตติกาล', mod: { aspd: 0.92 }, dur: 12, cd: 30 } },
  pebblit:      { rare: 'R', name: 'Pebblit', th: 'เพบลิต', el: 'light', look: { base: 'pebblor', hue: 200, sat: 1.4, light: 1.1 }, skill: hitSk('Roll Out'),
    aura: { def: 0.04, hp: 0.03 }, spell: { name: 'Stone Skin', th: 'ผิวศิลา', mod: { def: 1.15 }, dur: 15, cd: 30 } },
  emberboar:    { rare: 'R', name: 'Emberboar', th: 'เอมเบอร์บอร์', el: 'fire', look: { base: 'thornboar', hue: -25, sat: 1.4, light: 1.05 }, skill: hitSk('Blaze Charge'),
    aura: { atk: 0.04 }, spell: { name: 'War Cry', th: 'เสียงคำรามศึก', mod: { atk: 1.08 }, dur: 15, cd: 30 } },
  sparkmite:    { rare: 'R', name: 'Sparkmite', th: 'สปาร์กไมต์', el: 'light', look: { base: 'glowmite', hue: 170, sat: 1.2, light: 1.2 }, range: 3, skill: aoeSk('Static Pop'),
    aura: { exp: 0.05, mp: 0.04 }, spell: { name: 'Bright Idea', th: 'ปิ๊งไอเดีย', mp: 0.1, cd: 22 } },
  thornpup:     { rare: 'R', name: 'Thornpup', th: 'ธอร์นพัพ', el: 'plant', look: { base: 'thornboar', hue: 90, sat: 1.1, light: 1.2 }, skill: hitSk('Bramble Bite'),
    aura: { crit: 0.01, atk: 0.02 }, spell: { name: 'Sap Lick', th: 'เลียยางไม้', heal: 0.07, cd: 20 } },
  // ---- SR
  aurora_fluff: { rare: 'SR', name: 'Aurora Fluff', th: 'ออโรร่าฟลัฟฟ์', el: 'light', look: { base: 'fluffkin', hue: 0, sat: 1, light: 1, wash: 285 }, skill: hitSk('Aurora Pounce'),
    aura: { atk: 0.06, hp: 0.06 }, spell: { name: 'Blessing', th: 'พรแสงเหนือ', mod: { atk: 1.15, def: 1.15 }, dur: 12, cd: 32 } },
  frostveil:    { rare: 'SR', name: 'Frostveil Wyvern', th: 'ไวเวิร์นม่านน้ำแข็ง', el: 'water', look: { base: 'sky_wyvern', hue: 185, sat: 1, light: 1.2 }, range: 3, skill: aoeSk('Frost Breath'),
    aura: { crit: 0.045 }, spell: { name: 'Frost Focus', th: 'สมาธิเยือกแข็ง', mod: { aspd: 0.85 }, dur: 12, cd: 30 } },
  gilded_sprite: { rare: 'SR', name: 'Gilded Sprite', th: 'ภูตทองคำ', el: 'light', look: { base: 'star_sprite', hue: 45, sat: 1.4, light: 1.15 }, range: 3, skill: hitSk('Coin Toss'),
    aura: { gold: 0.12, exp: 0.06 }, spell: { name: 'Fortune Wind', th: 'ลมนำลาภ', mod: { aspd: 0.86 }, dur: 15, cd: 30 } },
  obsidian_knight: { rare: 'SR', name: 'Obsidian Knight', th: 'อัศวินออบซิเดียน', el: 'dark', look: { base: 'drowned_knight', hue: 250, sat: 0.9, light: 0.75 }, skill: hitSk('Black Edge'),
    aura: { def: 0.12, hp: 0.03 }, spell: { name: 'Iron Oath', th: 'คำสัตย์เหล็ก', mod: { def: 1.35 }, dur: 12, cd: 30 } },
  verdant_golem: { rare: 'SR', name: 'Verdant Golem', th: 'โกเลมพฤกษา', el: 'plant', look: { base: 'cliff_golem', hue: 95, sat: 1.3, light: 1.1 }, skill: hitSk('Root Slam'),
    aura: { hp: 0.15 }, spell: { name: 'Life Surge', th: 'คลื่นชีวิต', heal: 0.18, cd: 24 } },
  cinder_fox:   { rare: 'SR', name: 'Cinder Fox', th: 'จิ้งจอกถ่านเพลิง', el: 'fire', look: { base: 'emberkit', hue: -18, sat: 1.3, light: 0.9 }, range: 3.5, skill: aoeSk('Cinder Storm'),
    aura: { atk: 0.09 }, spell: { name: 'Inferno Heart', th: 'หัวใจเพลิง', mod: { atk: 1.22 }, dur: 12, cd: 30 } },
  tide_oracle:  { rare: 'SR', name: 'Tide Oracle', th: 'โหรแห่งกระแสน้ำ', el: 'water', look: { base: 'tidecaller', hue: 30, sat: 1.1, light: 1.15 }, range: 3, skill: aoeSk('Tide Call'),
    aura: { mp: 0.12, atk: 0.055 }, spell: { name: 'Sea Hymn', th: 'บทเพลงสมุทร', mp: 0.25, heal: 0.08, cd: 26 } },
  moon_hare:    { rare: 'SR', name: 'Moonlit Hare', th: 'กระต่ายแสงจันทร์', el: 'light', look: { base: 'hopkin', hue: 215, sat: 0.9, light: 1.25 }, skill: hitSk('Moon Kick'),
    aura: { crit: 0.03, atk: 0.03 }, spell: { name: 'Moon Dance', th: 'ระบำจันทรา', mod: { aspd: 0.85 }, heal: 0.06, dur: 12, cd: 30 } },
  storm_roc:    { rare: 'SR', name: 'Storm Roc', th: 'นกสายฟ้า', el: 'light', look: { base: 'thunder_wing', hue: 40, sat: 1.3, light: 1.1 }, range: 3, skill: aoeSk('Gale Wing'),
    aura: { atk: 0.05, crit: 0.02 }, spell: { name: 'Thunderclap', th: 'อัสนีบาต', nuke: { mult: 4, radius: 3.5, exec: 0 }, cd: 22 } }, // the only SR whose magic hits monsters
  // ---- SSR
  glacier_titan: { rare: 'SSR', name: 'Glacier Titan', th: 'ไททันธารน้ำแข็ง', el: 'water', look: { base: 'geode_brute', hue: 185, sat: 1.1, light: 1.25 }, skill: hitSk('Ice Hammer'),
    aura: { def: 0.12, hp: 0.1, atk: 0.03 }, spell: { name: 'Deep Freeze', th: 'แช่แข็งลึก', stop: { radius: 4, dur: 2 }, word: '❄️ แช่แข็ง!', mod: { def: 1.25 }, dur: 12, cd: 32 } },
  ember_phoenix: { rare: 'SSR', name: 'Ember Phoenix', th: 'วิหคเพลิงนิรันดร์', el: 'fire', look: { base: 'cloudrift_roc', hue: -35, sat: 1.4, light: 1.1 }, range: 3, skill: aoeSk('Ash Wing'),
    aura: { atk: 0.08, hp: 0.04 }, guard: 300, guardHp: 0.5, guardWord: '🔥 วิหคเพลิงชุบชีวิต!', // brings its owner back at half HP once every 5 minutes
    spell: { name: 'Rekindle', th: 'จุดไฟอีกครั้ง', mod: { atk: 1.2 }, dur: 12, cd: 30 } },
  solar_drake:  { rare: 'SSR', name: 'Solar Drake', th: 'มังกรสุริยัน', el: 'light', look: { base: 'starfall_drake', hue: 35, sat: 1.4, light: 1.15 }, range: 3, skill: aoeSk('Sunfire'),
    aura: { atk: 0.1, crit: 0.03 }, spell: { name: 'Solar Flare', th: 'เปลวสุริยะ', mod: { atk: 1.3 }, dur: 14, cd: 32 } },
  void_empress: { rare: 'SSR', name: 'Void Empress', th: 'จักรพรรดินีห้วงว่าง', el: 'dark', look: { base: 'matriarch', hue: 255, sat: 1.1, light: 0.8 }, range: 3, skill: aoeSk('Void Swarm'),
    aura: { atk: 0.11, hp: 0.08 }, spell: { name: 'Eclipse', th: 'สุริยคราส', mod: { aspd: 0.82, atk: 1.12 }, dur: 14, cd: 32 } },
  worldseed:    { rare: 'SSR', name: 'Worldseed Sprite', th: 'ภูตเมล็ดพันธุ์โลก', el: 'plant', look: { base: 'sproutling', hue: 0, sat: 1.2, light: 1.1, wash: 150 }, range: 3, heal: 0.12, skill: { name: 'Great Bloom', kind: 'heal', pct: 0.25, cd: 12 },
    aura: { hp: 0.12, def: 0.07, exp: 0.08 }, spell: { name: 'World Canopy', th: 'ร่มเงาพฤกษาโลก', mod: { def: 1.3 }, heal: 0.2, dur: 14, cd: 30 } },
  // ---- UR: 0.07% each. Every one has a power no other Kin has (ur): see kinSpell / hurtPlayer in server.js
  chrono_wyrm:  { rare: 'UR', name: 'Chrono Wyrm', th: 'มังกรกาลเวลา', el: 'light', look: { base: 'starfall_drake', hue: 280, sat: 1.3, light: 1.25 }, range: 3, skill: aoeSk('Time Rend'),
    aura: { atk: 0.15, crit: 0.06, cdr: 0.12 }, ur: 'time',
    spell: { name: 'Time Stop', th: 'หยุดเวลา', stop: { radius: 6, dur: 4 }, reset: true, cd: 40 } },
  seraph_lumina: { rare: 'UR', name: 'Seraph Lumina', th: 'เซราฟลูมินา', el: 'light', look: { base: 'kael_phantom', hue: 60, sat: 1, light: 1.3 }, range: 3, heal: 0.15,
    skill: { name: 'Halo', kind: 'heal', pct: 0.3, cd: 10 },
    aura: { hp: 0.2, def: 0.15 }, ur: 'angel', guard: 120, // brings its owner back to life (full HP) once every 2 minutes
    spell: { name: 'Holy Requiem', th: 'บทสวดศักดิ์สิทธิ์', heal: 0.45, party: 6, cd: 28 } },
  abyss_leviathan: { rare: 'UR', name: 'Abyss Leviathan', th: 'เลวีอาธานห้วงลึก', el: 'dark', look: { base: 'tidecaller', hue: 60, sat: 1.3, light: 0.9 }, range: 3.5, skill: aoeSk('Undertow'),
    aura: { atk: 0.2, gold: 0.15, exp: 0.1 }, ur: 'devour',
    spell: { name: 'Abyssal Maw', th: 'ปากเหวกลืนกิน', nuke: { mult: 9, radius: 5, exec: 0.25 }, cd: 25 } },
};
// น้องอ้วน: a gift from the Kin Keeper, not in the gacha. A weak fighter on purpose; it is loved for two things:
// its owner walks 10% faster, and once every 5 minutes it jumps in and saves its owner from a fatal blow (HP back to 20%)
RARE_KINS.nong_uan = { rare: 'UR', gift: true, name: 'Nong Uan', th: 'น้องอ้วน', el: 'light', atk: 10, grow: 1.6, look: { base: 'fluffkin', hue: 25, sat: 1.25, light: 1.12, fat: 1.3 }, skill: hitSk('Belly Flop'),
  aura: { speed: 0.1 }, ur: 'chubby', guard: 300, guardHp: 0.2, guardWord: '🐾 น้องอ้วนกระโดดมาช่วย!',
  spell: { name: 'Warm Hug', th: 'กอดอุ่น', heal: 0.05, cd: 30 } };
// Grade balance (owner's rule): R : SR : SSR : UR = 1 : 1.25 : 1.6 : 2 in attack, aura and magic.
// Only SSR and UR carry special abilities (freeze, time stop, the angel, the maw), and those are not scaled.
const RARE_BASE = { R: [14, 2.2], SR: [17.5, 2.75], SSR: [22.5, 3.5], UR: [28, 4.4] }; // attack at Lv 1 and growth a level
// what one point of each aura stat is worth next to a point of ATK, so every Kin of a grade gets the same total
const AURA_WORTH = { atk: 1, crit: 2, cdr: 1.2, def: 0.6, hp: 0.6, exp: 0.6, gold: 0.5, speed: 0.5, mp: 0.4 };
const AURA_BUDGET = { R: 0.072, SR: 0.09, SSR: 0.115, UR: 0.144 };
const R_SPELL = 1.45; // R magic was about half of SR's; this brings it to SR ÷ 1.25
const r3 = (v) => Math.round(v * 1000) / 1000;
for (const k of Object.values(RARE_KINS)) {
  if (k.gift) continue; // gifts keep their own numbers
  const worth = Object.entries(k.aura || {}).reduce((t, [st, v]) => t + v * (AURA_WORTH[st] || 1), 0);
  if (worth > 0) { const f = AURA_BUDGET[k.rare] / worth; for (const st of Object.keys(k.aura)) k.aura[st] = r3(k.aura[st] * f); }
  const sp = k.spell;
  if (k.rare === 'R' && sp) {
    if (sp.heal) sp.heal = r3(sp.heal * R_SPELL);
    if (sp.mp) sp.mp = r3(sp.mp * R_SPELL);
    if (sp.mod) for (const [st, v] of Object.entries(sp.mod)) sp.mod[st] = r3(1 + (v - 1) * R_SPELL); // works for buffs above 1 and attack-speed below 1
  }
}
for (const [id, k] of Object.entries(RARE_KINS)) {
  const [atk, grow] = RARE_BASE[k.rare];
  KINS[id] = { atk, grow, range: 1.6, aspd: 1.3, desc: k.gift ? 'ของขวัญจากผู้ดูแล Kin' : `${k.rare} · Astral Kin`, ...k };
}
// Kin grow to Lv 100, then can be reborn at the Kin Keeper: back to Lv 1 with +10% power for good, up to five times
export const KIN_MAX = 100;
export const KIN_REBIRTH = { max: 5, bonus: 0.1, treats: (n) => 10 * (n + 1), gold: (n) => [50000, 150000, 400000, 1000000, 2000000][n] || 2000000, npcLvl: 10 };
export const kinRbMult = (rb) => 1 + KIN_REBIRTH.bonus * Math.max(0, Math.min(KIN_REBIRTH.max, rb || 0));
// a Kin Treat is worth half a level for a young Kin and less and less for an old one
export const treatShare = (lvl) => 0.5 / Math.max(1, lvl / 20);
// Astral Shards come from gacha duplicates of a Kin that already has five stars. They awaken an Astral Kin:
// each of the five awakenings adds 5% to its aura and magic
export const KIN_AWAKEN = { max: 5, bonus: 0.05, cost: { R: 5, SR: 10, SSR: 20, UR: 40 }, shards: { R: 1, SR: 3, SSR: 10, UR: 30 } };
export const STAR_MAX = 5, STAR_STEP = 0.2;
export const starMult = (st) => 1 + STAR_STEP * (Math.max(1, Math.min(STAR_MAX, st || 1)) - 1);
// Diamonds: earned by playing (bosses, dungeons, daily missions, milestones). They cannot be traded or bought.
// Invite a friend: the new player enters their friend's code (or opens the friend's link) once, before Lv 30
// Drops that are only ever sold (no recipe, no quest): they fall half as often from normal monsters
// so bags fill more slowly. Boss drops are untouched.
export const HALF_DROP = new Set(['hp_potion', 'mp_potion', 'hi_hp_potion', 'hi_mp_potion', 'crab_shell']);
export const REFERRAL = {
  maxLvl: 30, buddyExp: 0.15, // EXP bonus while partied with the friend who invited you (or whom you invited)
  first: { dia: 400 }, // one time only: the inviter's first friend to reach Lv 20 pays this instead of that friend's step rewards
  newbie: { dia: 200, gold: 5000, items: [['kin_treat', 5], ['hp_potion', 20], ['upgrade_stone', 5]] },
  newbie20: { dia: 100 }, // the new player again at Lv 20
  // what the inviter gets for each friend: when they join, reach Lv 20, reach Lv 50
  steps: [
    { k: 'join', lvl: 10, dia: 20, th: 'เพื่อนถึง Lv 10' }, // not at sign-up: an empty second account must not pay diamonds
    { k: 'l20', lvl: 20, dia: 80, th: 'เพื่อนถึง Lv 20' },
    { k: 'l50', lvl: 50, dia: 150, items: [['upgrade_stone', 10]], th: 'เพื่อนถึง Lv 50' },
  ],
  // bonuses by how many invited friends reached Lv 20
  milestones: [
    { n: 1, gold: 10000, items: [['kin_treat', 10]] },
    { n: 3, dia: 300 },
    { n: 5, dia: 500, items: [['blessed_stone', 2]] },
    { n: 10, dia: 1000, items: [['blessed_stone', 5]] },
    { n: 20, dia: 2000, items: [['prism_shard', 3]] },
  ],
};
export const GACHA = {
  cost: 100, cost10: 900, rates: { UR: 0.0021, SSR: 0.03, SR: 0.17, R: 0.7979 }, pity: 60, // UR: 0.07% for each of the three; the 60th call without an SSR is always an SSR
  refund: { R: 20, SR: 60, SSR: 200, UR: 600 }, // (old) diamonds for a duplicate of a 5-star Kin: now it gives Astral Shards instead
  rateUp: 0.5, // half of every SSR call is this week's featured SSR (it changes every Monday)
  points: 200, // every call gives one point; this many points buy one SSR of your choice
};
export const DIAMONDS = {
  start: 100, perTen: 20, rebirth: 100, mission: 5, missionBonus: 15, worldBoss: 15, dex: 15,
  dungeon: { boss: 12, gold: 6, rune: 6 }, mobChance: 0.003, mobMinLvl: 20, gap: 25, // a monster more than 25 levels below you gives none
  boss: (lvl) => 2 + Math.floor(lvl / 20),
};
// Kin Dex groups: catch every kind of a region for a reward
export const DEX_GROUPS = {
  meadow:    { name: 'Whisperleaf Meadow', types: ['jellopop', 'capling', 'hopkin', 'thornboar'], gold: 400, items: [['upgrade_stone', 3], ['seal_crystal', 3]] },
  cave:      { name: 'Crystal Cavern', types: ['duskwing', 'pebblor'], gold: 900, items: [['upgrade_stone', 5], ['seal_crystal', 3]] },
  depths:    { name: 'Glimmer Hollow', types: ['glowmite', 'geode_brute'], gold: 1600, items: [['upgrade_stone', 6], ['kin_treat', 3]] },
  ruins:     { name: 'Sunken Ruins', types: ['ruin_crab', 'drowned_knight'], gold: 2600, items: [['upgrade_stone', 8], ['kin_treat', 4]] },
  highlands: { name: 'Starfall Highlands', types: ['star_sprite', 'cliff_golem', 'sky_wyvern'], gold: 5000, items: [['upgrade_stone', 12], ['kin_treat', 6]] },
  cloudpass: { name: 'Cloudrift Pass', types: ['cloud_puff', 'gale_hopper', 'crag_sentinel', 'thunder_wing', 'cloudrift_roc'], gold: 6500, items: [['upgrade_stone', 12], ['kin_treat', 6]] },
};
WINGS.forEach((w, i) => {
  DEX_GROUPS[w.id] = { name: w.name, types: [...w.mobs.map((m) => m[0]), w.chief[0]], gold: 8000 + 3000 * i, items: [['upgrade_stone', 10 + Math.floor(i / 2)], ['kin_treat', 5]] };
});
ZONES.forEach((z, i) => {
  DEX_GROUPS[z.id] = { name: z.name, types: z.mobs.map((m) => m[0]), gold: 12000 * (i + 1), items: [['upgrade_stone', 15 + i * 5], ['kin_treat', 8]] };
});
export const SHINY_RATE = 1 / 200; // rare star-touched monsters

// ---------------------------------------------------------------- daily missions
// the same three every day (owner's list); finishing all three gives a bonus. dia = diamonds for each
export const MISSIONS = {
  hunt:  { th: 'ล่ามอนสเตอร์ 300 ตัว', en: 'Defeat 300 monsters', n: 300, gold: 600, dia: 30, items: [['upgrade_stone', 3]] },
  quest: { th: 'ทำเควสสำเร็จ 5 ครั้ง', en: 'Complete 5 quests', n: 5, gold: 400, dia: 20, items: [['mp_potion', 5]] },
  boss:  { th: 'ล่าบอส 10 ตัว', en: 'Defeat 10 bosses', n: 10, gold: 800, dia: 20, items: [['upgrade_stone', 3]] },
};
export const MISSION_IDS = ['hunt', 'quest', 'boss'];
export const MISSION_BONUS = { gold: 1000, dia: 30, items: [['seal_crystal', 2], ['upgrade_stone', 2]] };
// นายพรานรุก's daily hunting jobs: defeat 50 of one monster near your level, ten jobs a day (new day at midnight, Thai time)
export const BOUNTY = { n: 50, perDay: 10, dia: 2, exp: 0.12, minLvl: 10 };
export const WORLD_BOSS = { type: 'titan', map: 'meadow', x: 15.5, y: 6.5, every: 1800, stay: 900 };

export const KIN_EVOLVE = 15;
export const KIN_AI_DEFAULT = { mode: 'attack', target: 'owner', skill: 'always', healAt: 70 };
export const kinExpToNext = (lvl) => Math.floor(20 * Math.pow(lvl, 1.5));

export function expToNext(lvl) {
  // past level 45 every level costs 7% more than the last: the high zones are a long climb
  // past level 100 the step drops to 4%, a little below how fast monster EXP grows, so Lv 100–200 stays a steady climb
  return Math.floor(15 * Math.pow(lvl, 1.7) * Math.pow(1.07, Math.max(0, Math.min(lvl, 100) - 45)) * Math.pow(1.04, Math.max(0, lvl - 100))) + 10;
}

// ---------------------------------------------------------------- live events (Phase 4)
export const EVENTS = {
  lantern: {
    name: 'Lantern Festival', desc: 'Lantern Wisp ลอยไปทั่ว Whisperleaf Meadow เก็บเหรียญโคมไฟไปแลกของกับ แม่ค้าโนริ!',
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
// 7-day login calendar: 💎100 every day (claimed with a button), missing a day starts again at day 1.
// Day 7 is the big one: an Astral Kin SR+ ticket (one free call that is SR or better) plus more gold.
export const DAILY = [
  { dia: 100, gold: 50, items: [['hp_potion', 3]] },
  { dia: 100, gold: 80, items: [['mp_potion', 3]] },
  { dia: 100, gold: 120, items: [['kin_treat', 1]] },
  { dia: 100, gold: 150, items: [['hi_hp_potion', 2]] },
  { dia: 100, gold: 200, items: [['return_scroll', 2]] },
  { dia: 100, gold: 250, items: [['hi_mp_potion', 2]] },
  { dia: 100, gold: 1000, items: [['astral_ticket', 1], ['kin_egg', 1]], big: true },
];
ITEMS.astral_ticket = { name: 'Astral Kin SR+ Ticket', type: 'use', icon: '🎫', sell: 0, use: { ticket: 'sr' },
  desc: 'ตั๋วอัญเชิญ Astral Kin ฟรี 1 ครั้ง การันตีระดับ SR ขึ้นไป (มีลุ้น SSR และ UR) · One free call, SR or better' };

// Item ids renamed in Phase 2+ (old saves are converted on load)
export const ITEM_ALIASES = {
  crystal_blade: 'crystal_sword', short_bow: 'wood_bow', hunter_bow: 'iron_bow', oak_staff: 'wood_staff',
  sage_staff: 'iron_staff', light_mace: 'wood_mace', holy_mace: 'iron_mace',
};

// ---------------------------------------------------------------- runes
// Runes drop from monsters with 1 to 6 stars and are set into rune slots on the character. They are never fused:
// stronger monsters drop more stars. From 2 stars up a rune also carries extra lines (see public/runesub.js).
export const RUNE_KINDS = {
  atk:  { name: 'Power Rune',   icon: '🔴', per: 0.04, six: 0.25, label: 'ATK' },
  def:  { name: 'Guard Rune',   icon: '🔵', per: 0.04, six: 0.25, label: 'DEF' },
  hp:   { name: 'Vital Rune',   icon: '🟢', per: 0.05, six: 0.31, label: 'HP' },
  mp:   { name: 'Mind Rune',    icon: '🟣', per: 0.05, six: 0.31, label: 'MP' },
  aspd: { name: 'Swift Rune',   icon: '⚪', per: 0.03, six: 0.18, label: 'ความเร็วโจมตี' },
  gold: { name: 'Fortune Rune', icon: '🟡', per: 0.06, six: 0.36, label: 'ทองจากมอนสเตอร์' },
  exp:  { name: 'Wisdom Rune',  icon: '🟤', per: 0.04, six: 0.25, label: 'EXP' },
};
export const RUNE_MAX = 6, RUNE_SLOT_LVL = [10, 20, 30];
export const runeMain = (k, lv) => (lv >= 6 ? RUNE_KINDS[k].six : RUNE_KINDS[k].per * lv);
// Runes nobody wants are ground into Rune Dust; dust buys a Rune Cache or rolls a rune's extra lines again.
export const RUNE_DUST = { grind: [0, 1, 3, 9, 25, 60, 150], reroll: [0, 0, 5, 12, 30, 80, 200], cache: 120 };
// which star a rune drops with, by the monster's level: [up to this level, chance of 1★ … 6★]
export const RUNE_STAR_TABLE = [
  [20, [100, 0, 0, 0, 0, 0]], [40, [80, 20, 0, 0, 0, 0]], [60, [50, 40, 10, 0, 0, 0]], [80, [0, 50, 40, 10, 0, 0]],
  [99, [0, 20, 50, 27, 3, 0]], [Infinity, [0, 0, 40, 45, 13, 2]],
];
export const RUNE_STAR_BOSS = [0, 0, 0, 50, 40, 10]; // a boss of Lv 100 or more
export const RUNE_STAR_CACHE = [0, 0, 55, 35, 9, 1];
export const pickStar = (w) => { let r = Math.random() * w.reduce((a, b) => a + b, 0); for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i + 1; } return 1; };
export function runeStarFor(lvl, boss) {
  let i = RUNE_STAR_TABLE.findIndex(([top]) => lvl <= top);
  if (boss) { if (lvl >= 100) return pickStar(RUNE_STAR_BOSS); i = Math.min(RUNE_STAR_TABLE.length - 1, i + 1); } // other bosses roll one range higher
  return pickStar(RUNE_STAR_TABLE[i][1]);
}
for (const [k, r] of Object.entries(RUNE_KINDS)) for (let lv = 1; lv <= RUNE_MAX; lv++) {
  ITEMS[`rune_${k}_${lv}`] = { name: `${r.name} ${lv}★`, type: 'rune', icon: r.icon, sell: 0, rune: { k, lv },
    desc: `${r.label} +${Math.round(runeMain(k, lv) * 1000) / 10}% เมื่อใส่ในช่องรูน${RUNE_SUB_ROWS[lv] ? ` · ออฟรอง ${RUNE_SUB_ROWS[lv]} แถว` : ''} · ย่อยได้ผงรูน ${RUNE_DUST.grind[lv]}` };
}
ITEMS.rune_dust = { name: 'Rune Dust', type: 'mat', icon: '✨', sell: 0, desc: 'ผงรูน · ได้จากการย่อยรูนที่ไม่ใช้ ใช้แลก Rune Cache หรือสุ่มออฟรองของรูนใหม่ที่หน้าต่างรูน' };
// a rune a character has set is kept as "item id" or "item id:seed"
export const runeOf = (s) => { if (!s) return null; const [id, seed] = String(s).split(':'), r = ITEMS[id]?.rune; return r ? { id, k: r.k, lv: r.lv, seed: Number(seed) || 0 } : null; };
// total bonus of the runes a character has set: fractions (atk: 0.08), plain numbers (f) and stat points (st)
export function runeBonus(runes) {
  const b = { f: { atk: 0, def: 0, hp: 0, mp: 0 }, st: { str: 0, agi: 0, vit: 0, int: 0, dex: 0 } };
  for (const k of Object.keys(RUNE_KINDS)) b[k] = 0;
  for (const s of runes || []) {
    const r = runeOf(s); if (!r) continue;
    b[r.k] += runeMain(r.k, r.lv);
    for (const [key, v] of runeSubs(r.lv, r.seed)) {
      if (RUNE_SUBS[key].pct) b[key.slice(0, -1)] += v / 100;
      else if (RUNE_SUBS[key].pts) b.st[key] += v;
      else b.f[key.slice(0, -1)] += v;
    }
  }
  return b;
}

// ---------------------------------------------------------------- relics (boss-only, one worn at a time)
// fx: gold/exp = bonus from monsters, guard = survive a fatal hit (cooldown in seconds), leech = heal from damage dealt,
// boss = bonus damage to bosses, power = skill power, mp = max MP, crit = crit chance, critM = crit damage multiplier
export const RELICS = {
  relic_crown: { boss: 'gelatus',        chance: 0.016, name: 'Jelly Crown',      icon: '👑', lvl: 5,  fx: { gold: 0.2, exp: 0.15 },      desc: 'ทอง +20% และ EXP +15% จากมอนสเตอร์ · +20% gold, +10% EXP' },
  relic_heart: { boss: 'warden',         chance: 0.02,  name: "Warden's Heart",   icon: '💎', lvl: 12, fx: { guard: 180 },               desc: 'รอดจากการโจมตีที่ทำให้ตาย 1 ครั้ง (เหลือ HP 30%) ทุก 3 นาที · Survive a fatal hit every 3 min' },
  relic_fang:  { boss: 'matriarch',      chance: 0.024, name: "Matriarch's Fang", icon: '🦷', lvl: 16, fx: { leech: 0.03 },              desc: 'ดูดเลือด 3% ของดาเมจที่ทำกับมอนสเตอร์ · 3% lifesteal' },
  relic_moon:  { boss: 'titan',          chance: 0.06,  name: 'Moonfall Shard',   icon: '🌙', lvl: 20, fx: { boss: 0.2 },                desc: 'ดาเมจใส่บอส +20% · +20% damage to bosses' },
  relic_pearl: { boss: 'tidecaller',     chance: 0.03,  name: 'Tidecaller Pearl', icon: '🫧', lvl: 22, fx: { power: 0.15, mp: 0.2 },     desc: 'พลังสกิล/ฮีล +15% และ MP สูงสุด +20% · +15% skill power, +20% max MP' },
  relic_core:  { boss: 'starfall_drake', chance: 0.04,  name: 'Star Core',        icon: '🌠', lvl: 38, fx: { crit: 0.05, critM: 2.0 },   desc: 'คริติคอล +5% และคริแรง ×2.0 (ปกติ ×1.6) · +5% crit, crits hit ×2.0' },
};
for (const z of ZONES) {
  const [id, name, icon, fx, desc] = z.relic;
  if (RELICS[id] || ITEMS[id]) throw new Error(`zone ${z.id}: relic id ${id} is already used`);
  RELICS[id] = { boss: z.boss[0], chance: 0.02, name, icon, lvl: z.lvl[0], fx, desc };
}
for (const [id, r] of Object.entries(RELICS)) {
  ITEMS[id] = { name: r.name, type: 'equip', slot: 'relic', relic: true, lvl: r.lvl, icon: r.icon, fx: r.fx, desc: `✨ เรลิก · ${r.desc}`, price: 0, sell: 0 };
  MOBS[r.boss].relic = [id, r.chance];
}
export const relicFx = (eq) => ITEMS[eq?.relic]?.fx || {};

// ---------------------------------------------------------------- skill tree
// One skill point every two levels (and 2 more for every rebirth). A point raises a skill one level
// (up to SKILL_MAX) or learns a level of a passive. There are always more levels to buy than points,
// so every character is a choice. Points come back with a reset.
export const skillPoints = (lvl, rb) => Math.floor(Math.max(0, lvl) / 2) + 2 * (rb || 0);
export const SKILL_MAX = 10;
export const SKILL_UP = { power: 0.07, buff: 0.04, dur: 0.05, mp: 0.03 }; // per level above 1
export const SKILL_RESET_COST = 500; // gold, from level 10
export const PASSIVE_MAX = 10;
// fx per passive level: hp/mp/atk/def multiply (+x), crit adds, aspd makes attacks faster, power adds to skills and heals
export const PASSIVES = {
  // rec = the order the "recommend" button fills them in (1 first). Every job gets about the same total worth:
  // fighters lean on defence, the others on speed and critical hits
  swordsman: [
    { id: 'p_body', name: 'Iron Body', th: 'กายเหล็ก', icon: '❤️', lvl: 5, rec: 2, fx: { hp: 0.03 }, about: 'HP +3% ต่อเลเวล' },
    { id: 'p_blade', name: 'Blade Mastery', th: 'ชำนาญดาบ', icon: '⚔️', lvl: 12, rec: 1, fx: { atk: 0.025 }, about: 'ATK +2.5% ต่อเลเวล' },
    { id: 'p_skin', name: 'Steel Skin', th: 'ผิวเหล็กกล้า', icon: '🛡️', lvl: 30, rec: 4, fx: { def: 0.03 }, about: 'DEF +3% ต่อเลเวล' },
  ],
  archer: [
    { id: 'p_eye', name: 'Eagle Eye', th: 'ตาเหยี่ยว', icon: '🎯', lvl: 5, rec: 2, fx: { crit: 0.01 }, about: 'คริติคอล +1% ต่อเลเวล' },
    { id: 'p_draw', name: 'Quick Draw', th: 'ง้างไว', icon: '💨', lvl: 12, rec: 1, fx: { aspd: 0.015 }, about: 'ตีเร็วขึ้น 1.5% ต่อเลเวล' },
    { id: 'p_hunt', name: "Hunter's Mark", th: 'สัญชาตญาณนักล่า', icon: '🏹', lvl: 30, rec: 4, fx: { atk: 0.015, hp: 0.015 }, about: 'ATK และ HP +1.5% ต่อเลเวล' },
  ],
  mage: [
    { id: 'p_well', name: 'Mana Well', th: 'บ่อมานา', icon: '💧', lvl: 5, rec: 2, fx: { mp: 0.04, power: 0.01 }, about: 'MP +4% และพลังสกิล +1% ต่อเลเวล' },
    { id: 'p_mind', name: 'Arcane Mind', th: 'จิตเวท', icon: '🔮', lvl: 12, rec: 1, fx: { power: 0.025 }, about: 'พลังสกิล +2.5% ต่อเลเวล' },
    { id: 'p_ward', name: 'Spell Ward', th: 'ม่านเวท', icon: '🛡️', lvl: 30, rec: 4, fx: { hp: 0.02, def: 0.02 }, about: 'HP และ DEF +2% ต่อเลเวล' },
  ],
  assassin: [
    { id: 'p_twin', name: 'Twin Blades', th: 'สองคมดาบ', icon: '🔪', lvl: 5, rec: 1, fx: { aspd: 0.015 }, about: 'ตีเร็วขึ้น 1.5% ต่อเลเวล' },
    { id: 'p_lethal', name: 'Lethal Edge', th: 'คมมรณะ', icon: '🎯', lvl: 12, rec: 2, fx: { crit: 0.01 }, about: 'คริติคอล +1% ต่อเลเวล' },
    { id: 'p_veil', name: 'Shadow Veil', th: 'ม่านเงา', icon: '🌑', lvl: 30, rec: 4, fx: { hp: 0.02, def: 0.02 }, about: 'HP และ DEF +2% ต่อเลเวล' },
  ],
};
// passives every job can learn. None of them gives EXP, gold or drop chance: farming speed is the same for everyone.
// critM adds to the critical multiplier, boss adds damage against bosses, kHeal heals that share of max HP and MP on each kill,
// echo is the chance a skill costs no MP, combo adds ATK per kill in a chain (5 s window, 5 stacks)
export const REMOVED_PASSIVES = ['p_scholar', 'p_fortune', 'p_treasure']; // taken out: their points come back on the next login
export const COMMON_PASSIVES = [
  { id: 'p_ruthless', name: 'Ruthless Strike', th: 'คมสังหาร', icon: '💥', lvl: 8, rec: 3, fx: { critM: 0.03 }, about: 'ดาเมจคริติคอล +3% ต่อเลเวล' },
  { id: 'p_slayer', name: 'Boss Slayer', th: 'นักล่าบอส', icon: '👑', lvl: 15, rec: 5, fx: { boss: 0.02 }, about: 'ดาเมจใส่บอส +2% ต่อเลเวล' },
  { id: 'p_second', name: 'Second Wind', th: 'ลมหายใจที่สอง', icon: '🍃', lvl: 20, rec: 6, fx: { kHeal: 0.006 }, about: 'ฆ่ามอนสเตอร์แล้วฟื้น HP/MP 0.6% ต่อเลเวล' },
  { id: 'p_echo', name: 'Mana Echo', th: 'เสียงสะท้อนมานา', icon: '🔁', lvl: 40, rec: 9, fx: { echo: 0.015 }, about: 'มีโอกาส 1.5% ต่อเลเวลที่สกิลไม่กิน MP' },
  { id: 'p_combo', name: 'Hunting Spree', th: 'ล่าต่อเนื่อง', icon: '🔥', lvl: 50, rec: 7, fx: { combo: 0.004 }, about: 'ฆ่าต่อเนื่องภายใน 5 วิ ได้ ATK +0.4% ต่อเลเวลต่อสแตก (สูงสุด 5 สแตก)' },
];
export const passivesOf = (job) => [...(PASSIVES[job] || []), ...COMMON_PASSIVES];
// a skill as it is at `lv` (1 = as learned)
export function skillAt(sk, lv) {
  const u = Math.max(0, Math.min(SKILL_MAX, lv) - 1);
  if (!u) return { ...sk, lv: 1 };
  const out = { ...sk, lv: u + 1, mp: Math.round(sk.mp * (1 + SKILL_UP.mp * u)) };
  if (sk.mult) out.mult = +(sk.mult * (1 + SKILL_UP.power * u)).toFixed(3);
  if (sk.pct) out.pct = +(sk.pct * (1 + SKILL_UP.power * u)).toFixed(3);
  if (sk.healSelf) out.healSelf = +(sk.healSelf * (1 + SKILL_UP.power * u)).toFixed(3);
  if (sk.buff) out.buff = Object.fromEntries(Object.entries(sk.buff).map(([k, v]) => [k, +(1 + (v - 1) * (1 + SKILL_UP.buff * u)).toFixed(3)]));
  if (sk.dur) out.dur = +(sk.dur * (1 + SKILL_UP.dur * u)).toFixed(1);
  return out;
}

// ---------------------------------------------------------------- rarity grades
// Every piece of equipment has a grade, from common to legendary. Higher grades drop less often.
export const GRADES = ['C', 'B', 'A', 'S', 'SSS', 'UR'];
export const GRADE_INFO = {
  C:   { th: 'ธรรมดา',   drop: 1,    col: '#c2c8d2' },
  B:   { th: 'ดี',        drop: 0.8,  col: '#7fe08a' },
  A:   { th: 'หายาก',    drop: 0.6,  col: '#6fb8ff' },
  S:   { th: 'ล้ำค่า',    drop: 0.42, col: '#c58bff' },
  SSS: { th: 'ตำนาน',    drop: 0.3,  col: '#ffb040' },
  UR:  { th: 'ในตำนานสูงสุด', drop: 0.22, col: '#ff5d8f' },
};
export function gradeOf(id) {
  const it = ITEMS[id];
  if (!it || it.type !== 'equip') return null;
  if (it.grade) return it.grade;
  if (it.slot === 'relic') return (it.lvl || 0) >= 60 ? 'UR' : 'SSS';
  const shop = SHOP_IDS.has(id);
  if (it.dprice) return 'S';
  if (it.slot === 'cos' || it.slot === 'fit') return shop ? 'B' : 'A';
  const t = it.tier || 1;
  if (t <= 2) return 'C';
  if (t <= 4) return shop ? 'B' : 'A';
  if (t === 5) return 'S';
  return (it.lvl || 0) >= 100 ? 'SSS' : 'S';
}
const SHOP_IDS = new Set(Object.values(SHOPS).flat().map((x) => (typeof x === 'string' ? x : x.id)));
export function applyGrades() { for (const id of Object.keys(ITEMS)) { const g = gradeOf(id); if (g) ITEMS[id].grade = g; } }
applyGrades();
// mythic set pieces drop only from their own boss
for (const [id, it] of Object.entries(ITEMS)) if (it.mythic && MOBS[it.mythic]) MOBS[it.mythic].drops.push([id, MYTHIC_DROP]);
