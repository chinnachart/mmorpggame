// High-level zones (Lv 45 – 100+): pure data, turned into maps, monsters and gear by maps.js and data.js.
// Monster strength grows by a fixed percentage per level, so every zone is a real step up from the last.

// stats of a monster of level L (before the DIFFICULTY setting is applied)
export function zoneMobStats(L, { boss = false, hpM = 1, atkM = 1, defM = 1 } = {}) {
  const k = L - 45;
  // tougher but softer-hitting than the first draft (owner's call): HP +40%, ATK -36% and slower ATK growth (3.5% a level instead of 4%)
  // past Lv 104 (the Lv 100–200 zones) growth slows to a pace player gear can follow; those zones add their own
  // hpM/atkM on top, so monsters there hit hard and take long to fall without the curve running away
  const k1 = Math.min(k, 59), k2 = Math.max(0, k - 59);
  const hp = 4500 * Math.pow(1.055, k1) * Math.pow(1.016, k2), atk = 160 * Math.pow(1.035, k1) * Math.pow(1.028, k2), def = 48 * Math.pow(1.033, k1) * Math.pow(1.025, k2);
  const exp = 900 * Math.pow(1.05, k1) * Math.pow(1.045, k2), gold = 60 * Math.pow(1.03, k);
  return {
    hp: Math.round(hp * hpM * (boss ? 14 : 1)), atk: Math.round(atk * atkM * (boss ? 1.3 : 1)), def: Math.round(def * defM * (boss ? 1.2 : 1)),
    exp: Math.round(exp * (boss ? 12 : 1) * Math.sqrt(hpM * atkM)), gold: [Math.round(gold * (boss ? 40 : 1)), Math.round(gold * (boss ? 60 : 1.7))],
  };
}

// monster rows: [id, name, sprite it is drawn from, hue shift, level, element, extra]
// extra: { hpM, atkM, defM, speed, aggro, range, aspd, flying, scale, sat, light, wash (hue given to white parts) }
export const ZONES = [
  {
    id: 'ember', name: 'Emberwaste', th: 'ทุ่งเถ้าเพลิง', minLvl: 40, lvl: [45, 54], seed: 4501, el: 'fire',
    ground: 11, alt: 1, hazard: 6, obstacle: 2, dark: false,
    gear: { key: 'ember', prefix: 'Emberforged', armor: ['ember_plate', 'Emberplate', '🔥'], acc: ['ember_band', 'Cinder Band', '🟧'], mat: ['ember_core', 'Ember Core', '🔥'], bossMat: ['tyrant_horn', "Tyrant's Horn", '🦴'] },
    mobs: [
      ['cinder_jelly', 'Cinder Jelly', 'jellopop', 150, 45, 'fire', { aggro: false }],
      ['ashcap', 'Ashcap', 'capling', 30, 47, 'fire', { aggro: false, hpM: 1.1 }],
      ['scorch_hopper', 'Scorch Hopper', 'hopkin', -30, 49, 'fire', { speed: 2.6, hpM: 0.85, atkM: 1.1, wash: 18 }],
      ['magma_boar', 'Magma Boar', 'thornboar', -20, 50, 'fire', { atkM: 1.15 }],
      ['ember_bat', 'Ember Bat', 'duskwing', 120, 52, 'fire', { flying: true, speed: 2.8, hpM: 0.8, atkM: 1.15 }],
      ['slag_golem', 'Slag Golem', 'pebblor', 150, 54, 'fire', { speed: 1.1, hpM: 1.5, defM: 1.4, aspd: 1.9 }],
    ],
    boss: ['pyre_tyrant', 'Pyre Tyrant', 'starfall_drake', 140, 56, 'fire', { scale: 2.4, range: 2.6 }],
    relic: ['relic_pyre', "Tyrant's Ember", '🔥', { leech: 0.04, crit: 0.03 }, 'ดูดเลือด 4% ของดาเมจที่ทำกับมอนสเตอร์ และคริติคอล +3%'],
  },
  {
    id: 'frost', name: 'Frostveil Tundra', th: 'ทุ่งน้ำแข็งฟรอสต์เวล', minLvl: 52, lvl: [55, 64], seed: 5502, el: 'water',
    ground: 10, alt: 12, hazard: 2, obstacle: 1, dark: false,
    gear: { key: 'frost', prefix: 'Frostbound', armor: ['frost_plate', 'Frostguard', '🧊'], acc: ['frost_band', 'Glacier Ring', '💠'], mat: ['frost_shard', 'Frost Shard', '🧊'], bossMat: ['monarch_crest', "Monarch's Crest", '👑'] },
    mobs: [
      ['snow_wisp', 'Snow Wisp', 'lantern_wisp', 170, 55, 'water', { flying: true, aggro: false, hpM: 0.85 }],
      ['ice_crab', 'Ice Crab', 'ruin_crab', 40, 57, 'water', { defM: 1.4, aggro: false }],
      ['frost_hopper', 'Frost Hopper', 'hopkin', 170, 58, 'water', { speed: 2.6, hpM: 0.85, atkM: 1.1, wash: 195 }],
      ['glacier_brute', 'Glacier Brute', 'geode_brute', 180, 60, 'water', { speed: 1.2, hpM: 1.5, defM: 1.3, aspd: 1.9 }],
      ['rime_knight', 'Rime Knight', 'drowned_knight', 30, 62, 'water', { atkM: 1.15 }],
      ['blizzard_wyvern', 'Blizzard Wyvern', 'sky_wyvern', 180, 64, 'water', { flying: true, speed: 2.6, atkM: 1.2 }],
    ],
    boss: ['frost_monarch', 'Frost Monarch', 'tidecaller', 20, 66, 'water', { scale: 2.4, range: 2.4 }],
    relic: ['relic_frost', "Monarch's Tear", '💧', { mp: 0.3, power: 0.2 }, 'พลังสกิลและฮีล +20%, MP สูงสุด +30%'],
  },
  {
    id: 'gloom', name: 'Gloomwood', th: 'ป่ารัตติกาล', minLvl: 62, lvl: [65, 74], seed: 6503, el: 'dark',
    ground: 13, alt: 8, hazard: 2, obstacle: 1, dark: true,
    gear: { key: 'gloom', prefix: 'Gloomwood', armor: ['gloom_plate', 'Nightshade Mail', '🌑'], acc: ['gloom_band', 'Thorn Locket', '🥀'], mat: ['gloom_bark', 'Gloom Bark', '🪵'], bossMat: ['widow_silk', "Widow's Silk", '🕸️'] },
    mobs: [
      ['gloomcap', 'Gloomcap', 'capling', -110, 65, 'plant', { aggro: false, hpM: 1.1 }],
      ['shade_bat', 'Shade Bat', 'duskwing', -40, 67, 'dark', { flying: true, speed: 2.8, hpM: 0.8, atkM: 1.15 }],
      ['thorn_stalker', 'Thorn Stalker', 'thornboar', 90, 68, 'plant', { atkM: 1.15, speed: 2.3 }],
      ['night_mite', 'Night Mite', 'glowmite', 200, 70, 'dark', { flying: true, hpM: 0.9, atkM: 1.1 }],
      ['grave_sentinel', 'Grave Sentinel', 'drowned_knight', -120, 72, 'dark', { atkM: 1.15, defM: 1.2 }],
      ['dread_golem', 'Dread Golem', 'cliff_golem', -90, 74, 'dark', { speed: 1.1, hpM: 1.6, defM: 1.4, aspd: 1.9 }],
    ],
    boss: ['thorn_widow', 'Widow of Thorns', 'matriarch', 110, 76, 'dark', { scale: 2.3, range: 2.4 }],
    relic: ['relic_thorn', "Widow's Thorn", '🥀', { crit: 0.08, critM: 2.1 }, 'คริติคอล +8% และคริแรง ×2.1 (ปกติ ×1.6)'],
  },
  {
    id: 'storm', name: 'Stormspire Ridge', th: 'สันเขาอัสนี', minLvl: 72, lvl: [75, 84], seed: 7504, el: 'light',
    ground: 14, alt: 3, hazard: 9, obstacle: 2, dark: false,
    gear: { key: 'storm', prefix: 'Stormspire', armor: ['storm_plate', 'Thunderplate', '⚡'], acc: ['storm_band', 'Tempest Loop', '🌀'], mat: ['storm_feather', 'Storm Feather', '🪶'], bossMat: ['storm_heart', 'Storm Heart', '🌩️'] },
    mobs: [
      ['spark_sprite', 'Spark Sprite', 'star_sprite', 30, 75, 'light', { flying: true, hpM: 0.85, atkM: 1.1 }],
      ['thunder_hopper', 'Thunder Hopper', 'hopkin', 60, 77, 'light', { speed: 2.8, hpM: 0.85, atkM: 1.15, wash: 52 }],
      ['gale_wyvern', 'Gale Wyvern', 'sky_wyvern', 100, 78, 'light', { flying: true, speed: 2.8, atkM: 1.15 }],
      ['storm_crab', 'Storm Crab', 'ruin_crab', -150, 80, 'water', { defM: 1.5, hpM: 1.2 }],
      ['volt_golem', 'Volt Golem', 'pebblor', 60, 82, 'light', { speed: 1.2, hpM: 1.6, defM: 1.4, aspd: 1.9 }],
      ['tempest_phantom', 'Tempest Phantom', 'kael_phantom', 60, 84, 'light', { atkM: 1.25, speed: 2.4 }],
    ],
    boss: ['stormlord', 'Stormlord', 'titan', 200, 86, 'light', { scale: 2.2, range: 2.5 }],
    relic: ['relic_storm', "Stormlord's Sigil", '⚡', { boss: 0.3, gold: 0.15 }, 'ดาเมจใส่บอส +30% และทอง +15% จากมอนสเตอร์'],
  },
  {
    id: 'abyss', name: 'Abyssal Rift', th: 'รอยแยกอเวจี', minLvl: 82, lvl: [85, 94], seed: 8505, el: 'dark',
    ground: 15, alt: 5, hazard: 6, obstacle: 5, dark: true,
    gear: { key: 'abyss', prefix: 'Abyssal', armor: ['abyss_plate', 'Voidplate', '🕳️'], acc: ['abyss_band', 'Null Ring', '⚫'], mat: ['void_dust', 'Void Dust', '🌫️'], bossMat: ['rift_core', 'Rift Core', '🔮'] },
    mobs: [
      ['void_jelly', 'Void Jelly', 'jellopop', 60, 85, 'dark', { hpM: 1.1, light: 0.6 }],
      ['abyss_mite', 'Abyss Mite', 'glowmite', -90, 87, 'dark', { flying: true, hpM: 0.9, atkM: 1.15 }],
      ['rift_stalker', 'Rift Stalker', 'thornboar', -130, 88, 'dark', { atkM: 1.2, speed: 2.4, light: 0.7 }],
      ['null_wisp', 'Null Wisp', 'lantern_wisp', -100, 90, 'dark', { flying: true, atkM: 1.2, hpM: 0.85 }],
      ['abyss_knight', 'Abyss Knight', 'drowned_knight', 90, 92, 'dark', { atkM: 1.2, defM: 1.2, light: 0.75 }],
      ['chasm_brute', 'Chasm Brute', 'geode_brute', -60, 94, 'dark', { speed: 1.2, hpM: 1.7, defM: 1.4, aspd: 1.9, light: 0.75 }],
    ],
    boss: ['rift_colossus', 'Rift Colossus', 'warden', 80, 96, 'dark', { scale: 2.6, range: 2.6, light: 0.8 }],
    relic: ['relic_rift', 'Rift Heart', '🕳️', { guard: 120, leech: 0.04 }, 'รอดจากการโจมตีที่ถึงตาย เหลือ HP 30% (ทุก 2 นาที) และดูดเลือด 4%'],
  },
  {
    id: 'astral', name: 'Celestial Summit', th: 'ยอดเขาสรวงสวรรค์', minLvl: 92, lvl: [95, 104], seed: 9506, el: 'light',
    ground: 16, alt: 4, hazard: 9, obstacle: 5, dark: false,
    gear: { key: 'astral', prefix: 'Celestial', armor: ['astral_plate', 'Seraph Mail', '🌟'], acc: ['astral_band', 'Halo Ring', '💫'], mat: ['astral_essence', 'Astral Essence', '✨'], bossMat: ['aeon_scale', 'Aeon Scale', '🐲'] },
    mobs: [
      ['halo_sprite', 'Halo Sprite', 'star_sprite', -30, 95, 'light', { flying: true, hpM: 0.85, atkM: 1.1, light: 1.15 }],
      ['sun_jelly', 'Sun Jelly', 'jellopop', -150, 96, 'fire', { hpM: 1.1, light: 1.15 }],
      ['dawn_wyvern', 'Dawn Wyvern', 'sky_wyvern', 40, 98, 'fire', { flying: true, speed: 2.8, atkM: 1.2 }],
      ['seraph_knight', 'Seraph Knight', 'kael_phantom', -160, 100, 'light', { atkM: 1.25, defM: 1.2, speed: 2.4 }],
      ['aurora_golem', 'Aurora Golem', 'cliff_golem', 150, 102, 'light', { speed: 1.2, hpM: 1.7, defM: 1.4, aspd: 1.9, light: 1.2 }],
      ['zenith_guardian', 'Zenith Guardian', 'warden', -170, 104, 'light', { scale: 1.3, hpM: 1.5, atkM: 1.2, range: 1.8, light: 1.2 }],
    ],
    boss: ['aeon_drake', 'Aeon Drake', 'starfall_drake', -60, 108, 'light', { scale: 2.8, range: 2.8, light: 1.15 }],
    relic: ['relic_aeon', 'Aeon Star', '🌠', { exp: 0.2, gold: 0.3, power: 0.1 }, 'EXP +20%, ทอง +30% จากมอนสเตอร์ และพลังสกิล +10%'],
  },
  // ---------------------------------------------------------------- Lv 100–200: the far reaches
  // every monster here carries hpM/atkM well above 1: slow fights that punish standing still
  {
    id: 'void', name: 'Voidscar Expanse', th: 'แดนรอยแผลแห่งความว่าง', minLvl: 100, lvl: [105, 124], seed: 10507, el: 'dark',
    ground: 15, alt: 5, hazard: 6, obstacle: 5, dark: true, far: true,
    gear: { key: 'void', prefix: 'Voidforged', armor: ['void_plate', 'Voidshroud', '🌑'], acc: ['void_band', 'Null Ring', '⚫'], mat: ['void_dust', 'Void Dust', '🌑'], bossMat: ['null_eye', 'Eye of Nothing', '👁️'] },
    mobs: [
      ['null_jelly', 'Null Jelly', 'jellopop', 260, 105, 'dark', { aggro: false, hpM: 1.5, atkM: 1.3, light: 0.6 }],
      ['shade_hopper', 'Shade Hopper', 'hopkin', 230, 108, 'dark', { speed: 2.7, hpM: 1.3, atkM: 1.45, light: 0.6 }],
      ['void_bat', 'Void Bat', 'duskwing', 250, 112, 'dark', { flying: true, speed: 2.9, hpM: 1.25, atkM: 1.5 }],
      ['rift_crab', 'Rift Crab', 'ruin_crab', 230, 116, 'dark', { hpM: 1.8, defM: 1.5, atkM: 1.35 }],
      ['hollow_knight', 'Hollow Knight', 'kael_phantom', 200, 120, 'dark', { speed: 2.4, hpM: 1.6, atkM: 1.55, defM: 1.3, light: 0.7 }],
      ['void_golem', 'Void Golem', 'cliff_golem', 240, 124, 'dark', { speed: 1.2, hpM: 2.2, atkM: 1.5, defM: 1.6, aspd: 1.9, light: 0.6 }],
    ],
    boss: ['null_sovereign', 'Null Sovereign', 'warden', 230, 128, 'dark', { scale: 2.8, range: 2.8, hpM: 1.6, atkM: 1.4, light: 0.6 }],
    relic: ['relic_null', 'Heart of Nothing', '🖤', { leech: 0.05, boss: 0.15 }, 'ดูดเลือด 5% และดาเมจใส่บอส +15%'],
  },
  {
    id: 'inferno', name: 'Infernal Crown', th: 'มงกุฎนรกเพลิง', minLvl: 120, lvl: [125, 144], seed: 12508, el: 'fire',
    ground: 11, alt: 1, hazard: 6, obstacle: 2, dark: true, far: true,
    gear: { key: 'inferno', prefix: 'Hellfire', armor: ['inferno_plate', 'Hellplate', '♨️'], acc: ['inferno_band', 'Brimstone Ring', '🔴'], mat: ['hellstone', 'Hellstone', '♨️'], bossMat: ['crown_flame', 'Crown Flame', '👑'] },
    mobs: [
      ['magma_jelly', 'Magma Jelly', 'jellopop', 170, 125, 'fire', { aggro: false, hpM: 1.5, atkM: 1.35 }],
      ['hellhound', 'Hellhound', 'thornboar', -30, 128, 'fire', { speed: 2.8, hpM: 1.4, atkM: 1.6 }],
      ['cinder_imp', 'Cinder Imp', 'capling', 20, 132, 'fire', { hpM: 1.4, atkM: 1.55, wash: 10 }],
      ['flame_wyvern', 'Flame Wyvern', 'sky_wyvern', 160, 136, 'fire', { flying: true, speed: 2.9, hpM: 1.5, atkM: 1.65 }],
      ['brimstone_golem', 'Brimstone Golem', 'pebblor', 170, 140, 'fire', { speed: 1.1, hpM: 2.3, defM: 1.6, atkM: 1.5, aspd: 1.9 }],
      ['ash_titan', 'Ash Titan', 'titan', 180, 144, 'fire', { scale: 1.2, hpM: 2, atkM: 1.6, defM: 1.4, range: 1.8 }],
    ],
    boss: ['flame_emperor', 'Flame Emperor', 'starfall_drake', 150, 148, 'fire', { scale: 3, range: 3, hpM: 1.6, atkM: 1.45 }],
    relic: ['relic_flame', 'Emperor Flame', '🔥', { crit: 0.05, critM: 2 }, 'คริติคอล +5% และคริติคอลแรงขึ้นเป็น ×2.0'],
  },
  {
    id: 'glacier', name: 'Everfrost Glacier', th: 'ธารน้ำแข็งนิรันดร์', minLvl: 140, lvl: [145, 164], seed: 14509, el: 'water',
    ground: 12, alt: 10, hazard: 2, obstacle: 1, dark: false, far: true,
    gear: { key: 'glacier', prefix: 'Everfrost', armor: ['glacier_plate', 'Everfrost Mail', '❄️'], acc: ['glacier_band', 'Rime Ring', '🔷'], mat: ['rime_crystal', 'Rime Crystal', '❄️'], bossMat: ['winter_heart', 'Winter Heart', '💙'] },
    mobs: [
      ['frost_jelly', 'Frost Jelly', 'jellopop', 20, 145, 'water', { aggro: false, hpM: 1.6, atkM: 1.35, light: 1.2 }],
      ['ice_wisp', 'Ice Wisp', 'lantern_wisp', 180, 148, 'water', { flying: true, hpM: 1.3, atkM: 1.6, light: 1.2 }],
      ['glacier_crab', 'Glacier Crab', 'ruin_crab', 30, 152, 'water', { hpM: 2, defM: 1.7, atkM: 1.4 }],
      ['rime_wolf', 'Rime Wolf', 'thornboar', 180, 156, 'water', { speed: 2.9, hpM: 1.5, atkM: 1.7, light: 1.2 }],
      ['frost_knight', 'Frost Knight', 'drowned_knight', 10, 160, 'water', { speed: 2.4, hpM: 1.8, atkM: 1.65, defM: 1.4 }],
      ['glacier_titan', 'Glacier Titan', 'cliff_golem', 20, 164, 'water', { speed: 1.2, hpM: 2.5, defM: 1.7, atkM: 1.6, aspd: 1.9, light: 1.2 }],
    ],
    boss: ['winter_wyrm', 'Winter Wyrm', 'tidecaller', 0, 168, 'water', { scale: 2.9, range: 2.8, hpM: 1.7, atkM: 1.45, light: 1.2 }],
    relic: ['relic_winter', 'Winter Heart', '💙', { power: 0.2, mp: 0.3 }, 'พลังสกิลและฮีล +20% และ MP +30%'],
  },
  {
    id: 'elder', name: 'Elderwild', th: 'ป่าดึกดำบรรพ์', minLvl: 160, lvl: [165, 184], seed: 16510, el: 'dark',
    ground: 13, alt: 8, hazard: 2, obstacle: 1, dark: true, far: true,
    gear: { key: 'elder', prefix: 'Elderwood', armor: ['elder_plate', 'Ancient Bark', '🌳'], acc: ['elder_band', 'Root Ring', '🟢'], mat: ['elder_sap', 'Elder Sap', '🌿'], bossMat: ['world_seed', 'World Seed', '🌰'] },
    mobs: [
      ['moss_jelly', 'Moss Jelly', 'jellopop', 100, 165, 'dark', { aggro: false, hpM: 1.7, atkM: 1.4 }],
      ['elder_capling', 'Elder Capling', 'capling', 80, 168, 'dark', { hpM: 1.6, atkM: 1.6 }],
      ['thorn_beast', 'Thorn Beast', 'thornboar', 60, 172, 'dark', { speed: 2.7, hpM: 1.7, atkM: 1.75 }],
      ['grove_widow', 'Grove Widow', 'matriarch', 80, 176, 'dark', { scale: 1.1, hpM: 1.8, atkM: 1.7 }],
      ['ancient_ent', 'Ancient Ent', 'pebblor', 90, 180, 'dark', { speed: 1.1, hpM: 2.7, defM: 1.8, atkM: 1.6, aspd: 1.9 }],
      ['elder_warden', 'Elder Warden', 'warden', 90, 184, 'dark', { scale: 1.3, hpM: 2.3, atkM: 1.75, range: 1.8 }],
    ],
    boss: ['world_tree', 'Heart of the World Tree', 'titan', 90, 188, 'dark', { scale: 3, range: 3, hpM: 1.8, atkM: 1.5 }],
    relic: ['relic_seed', 'World Seed Bloom', '🌸', { exp: 0.25, leech: 0.04 }, 'EXP +25% และดูดเลือด 4%'],
  },
  {
    id: 'eternity', name: 'Throne of Eternity', th: 'บัลลังก์นิรันดร์', minLvl: 180, lvl: [185, 200], seed: 18511, el: 'light',
    ground: 16, alt: 4, hazard: 9, obstacle: 5, dark: false, far: true,
    gear: { key: 'eternity', prefix: 'Eternal', armor: ['eternity_plate', 'Eternal Raiment', '👑'], acc: ['eternity_band', 'Ring of Ages', '💍'], mat: ['time_sand', 'Sand of Ages', '⏳'], bossMat: ['eternity_core', 'Core of Eternity', '🌟'] },
    mobs: [
      ['dawn_jelly', 'Dawn Jelly', 'jellopop', -150, 185, 'light', { aggro: false, hpM: 1.8, atkM: 1.45, light: 1.2 }],
      ['seraph_sprite', 'Seraph Sprite', 'star_sprite', 0, 188, 'light', { flying: true, hpM: 1.6, atkM: 1.8, light: 1.2 }],
      ['sun_wyvern', 'Sun Wyvern', 'sky_wyvern', 20, 191, 'light', { flying: true, speed: 3, hpM: 1.8, atkM: 1.85 }],
      ['eternal_knight', 'Eternal Knight', 'kael_phantom', -140, 194, 'light', { speed: 2.5, hpM: 2.1, atkM: 1.85, defM: 1.5 }],
      ['time_golem', 'Time Golem', 'cliff_golem', 160, 197, 'light', { speed: 1.2, hpM: 2.9, defM: 1.9, atkM: 1.7, aspd: 1.9, light: 1.25 }],
      ['throne_guardian', 'Throne Guardian', 'warden', -160, 200, 'light', { scale: 1.35, hpM: 2.5, atkM: 1.9, range: 1.9, light: 1.25 }],
    ],
    boss: ['chronos', 'Chronos, the Last King', 'starfall_drake', -90, 205, 'light', { scale: 3.2, range: 3.2, hpM: 2, atkM: 1.6, light: 1.2 }],
    relic: ['relic_eternity', 'Crown of Ages', '👑', { exp: 0.2, gold: 0.3, crit: 0.04, power: 0.15 }, 'EXP +20% ทอง +30% คริ +4% พลังสกิล +15%'],
  },
];

// gear numbers per zone (index 0 … 10)
export const ZONE_GEAR = {
  wAtk: [90, 135, 200, 300, 450, 680, 980, 1400, 2000, 2850, 4000], wMp: [160, 220, 300, 400, 520, 680, 860, 1080, 1350, 1700, 2100],
  aDef: [80, 120, 180, 270, 400, 600, 850, 1200, 1700, 2400, 3400], aHp: [600, 1000, 1700, 2800, 4600, 7500, 11000, 16000, 23000, 33000, 47000],
  cAtk: [45, 68, 100, 150, 225, 340, 490, 700, 1000, 1420, 2000], cDef: [30, 45, 68, 100, 150, 225, 320, 450, 640, 900, 1270],
  cHp: [400, 650, 1100, 1800, 3000, 5000, 7300, 10500, 15000, 21500, 30500], cMp: [140, 180, 240, 320, 420, 560, 720, 920, 1170, 1480, 1870],
  sell: [6000, 9000, 14000, 22000, 34000, 52000, 80000, 120000, 180000, 270000, 400000], tier: [5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6],
};

// ---------------------------------------------------------------- dungeons
// Private arenas (one per party) entered from any travel guide. Monsters come in waves and are scaled to the
// level of whoever opens the dungeon, so each one stays worth running from its minimum level to the level cap.
// monster rows: [id, name, sprite it is drawn from, hue shift, element, extra]
export const DUNGEON_MOBS = [
  ['coin_jelly', 'Coin Jelly', 'jellopop', 205, 'light', { hpM: 0.7, atkM: 0.8, goldM: 6, expM: 0.3, wash: 48 }],
  ['gilded_crab', 'Gilded Crab', 'ruin_crab', 35, 'light', { hpM: 1.1, defM: 1.3, atkM: 0.9, goldM: 8, expM: 0.3 }],
  ['treasure_wisp', 'Treasure Wisp', 'lantern_wisp', 20, 'light', { hpM: 0.6, atkM: 1, goldM: 7, expM: 0.3, flying: true, speed: 2.6, light: 1.15 }],
  ['vault_keeper', 'Vault Keeper', 'cliff_golem', 80, 'light', { boss: true, hpM: 0.5, atkM: 0.9, goldM: 3, expM: 0.4, scale: 2.2, range: 2.3, wash: 46 }],
  ['rune_sprite', 'Rune Sprite', 'star_sprite', 220, 'dark', { hpM: 0.9, atkM: 1.05, flying: true }],
  ['glyph_knight', 'Glyph Knight', 'kael_phantom', 180, 'dark', { hpM: 1.2, atkM: 1.15, defM: 1.2, wash: 275 }],
  ['rune_arbiter', 'Rune Arbiter', 'tidecaller', 80, 'dark', { boss: true, hpM: 0.6, scale: 2.3, range: 2.4 }],
  ['ashen_tyrant', 'Ashen Tyrant', 'starfall_drake', 0, 'fire', { boss: true, hpM: 0.4, atkM: 1.1, scale: 2.4, range: 2.6, sat: 0.2, light: 0.6 }],
  ['iron_matriarch', 'Iron Matriarch', 'matriarch', 0, 'dark', { boss: true, hpM: 0.45, atkM: 1.15, scale: 2.4, range: 2.4, sat: 0.25, light: 0.85 }],
  ['titan_revenant', 'Titan Revenant', 'titan', 120, 'dark', { boss: true, hpM: 0.55, atkM: 1.2, scale: 2.3, range: 2.5, light: 0.7 }],
  ['eternal_tyrant', 'The Unbroken', 'titan', 300, 'dark', { boss: true, scale: 3, range: 2.9, light: 0.55, sat: 0.5 }],
];
// Each run climbs 5 floors. The level is fixed by the rank you pick (not by your own level):
// floor 1 is easy, every floor is a step harder, the last floor (a boss) is the hardest.
// Clearing a floor pays out right away; clearing floor 5 adds the big prize.
export const DG_FLOOR_MULT = [0.55, 0.7, 0.85, 1, 1.25]; // HP and ATK of each floor, against a normal monster of that level
export const DUNGEONS = {
  boss: {
    name: 'Hall of Tyrants', th: 'โถงทรราช', icon: '👹', minLvl: 45, daily: 2, ground: 15, alt: 3, dark: true,
    about: 'ไต่ 5 ชั้น ชั้นละบอส ชั้น 5 โหดสุด · five floors of tyrants, the fifth is the worst',
    tiers: [45, 60, 75, 90, 100],
    waves: [[['ashen_tyrant', 1]], [['iron_matriarch', 1]], [['titan_revenant', 1]], [['ashen_tyrant', 1], ['iron_matriarch', 1]], [['titan_revenant', 1]]],
  },
  gold: {
    name: 'Gilded Vault', th: 'คลังทองคำ', icon: '💰', minLvl: 20, daily: 2, time: 420, ground: 7, alt: 3, dark: false,
    about: 'ไต่ 5 ชั้น มอนดรอปทองเยอะ เคลียร์ชั้นไหนได้ทองชั้นนั้น เวลา 7 นาที · gold on every floor, 7 minutes',
    tiers: [20, 35, 50, 65, 80, 95],
    waves: [[['coin_jelly', 6]], [['coin_jelly', 5], ['treasure_wisp', 3]], [['gilded_crab', 5], ['treasure_wisp', 2]], [['gilded_crab', 5], ['coin_jelly', 4]], [['vault_keeper', 1], ['treasure_wisp', 4]]],
  },
  rune: {
    name: 'Rune Sanctum', th: 'วิหารรูน', icon: '🔮', minLvl: 20, daily: 2, size: 18, ground: 3, alt: 15, dark: true,
    about: 'ไต่ 5 ชั้น ชั้น 2 และ 4 ได้รูน ชั้น 5 ได้ 2 เม็ด มีลุ้นรูนระดับสูง · runes on floors 2, 4 and 5',
    tiers: [20, 35, 50, 65, 80, 95],
    waves: [[['rune_sprite', 5]], [['rune_sprite', 7]], [['glyph_knight', 4]], [['glyph_knight', 4], ['rune_sprite', 3]], [['rune_arbiter', 1]]],
  },
};
// the rank names shown in the menu, by position
export const DG_RANKS = ['ธรรมดา · Normal', 'ยาก · Hard', 'ชำนาญ · Expert', 'ปรมาจารย์ · Master', 'ตำนาน · Legend', 'เทพ · Mythic'];
export const DUNGEON_MAX_LVL = 105;

// ---------------------------------------------------------------- the Endless Spire: a solo climb with no top
// Every floor is one level higher and a step tougher than the one below. A run ends when you fall or the floor's
// time runs out. Your best floor of the week goes on the ranking.
export const TOWER = {
  name: 'Endless Spire', th: 'หอคอยไร้สิ้นสุด', icon: '🗼', minLvl: 60, daily: 3, ground: 15, alt: 12, dark: true,
  baseLvl: 60, floorTime: 150, bossEvery: 5,
  hpStep: 1.06, atkStep: 1.035, // on top of the level growth, per floor
  mobs: ['rune_sprite', 'glyph_knight', 'gilded_crab', 'treasure_wisp', 'coin_jelly'],
  bosses: ['rune_arbiter', 'vault_keeper', 'ashen_tyrant', 'iron_matriarch', 'titan_revenant'],
  goldPerFloor: 8, // × the gold of a monster of that floor's level
  dia: 5, // for every boss floor that beats your best of the week
  feather: 1, // Phoenix Feathers on those same floors, for Ultra Reborn characters only
};
// ---------------------------------------------------------------- The Unbroken: a Lv 1000 boss nobody can beat
// One fight a day, three minutes long. It never dies; the damage you deal is your score. The best score of the
// week goes on the ranking, and the week's prizes are paid when the next week begins.
export const ETERNAL = {
  type: 'eternal_tyrant', name: 'The Unbroken', th: 'อสูรนิรันดร์', icon: '☠️', lvl: 1000, minLvl: 30, daily: 1, time: 180, ground: 15, alt: 6, dark: true, size: 22,
  hit: 0.1, rage: 20, rageStep: 0.1, // each blow takes 10% of your max HP, and a tenth more of that every 20 seconds
  defLvl: 100, // its armour is that of a Lv 100 monster for everyone, so scores can be compared
  join: { gold: 20, dust: 5 }, // every run: gold (× a monster's gold at your level) and Rune Dust
  prizes: [[1, 3000000, 300, 100, 3], [2, 2000000, 250, 70, 2], [3, 1500000, 200, 50, 1], [10, 700000, 120, 25, 0], [20, 400000, 80, 15, 0], [50, 250000, 60, 10, 0], [100, 150000, 40, 5, 0], [Infinity, 80000, 20, 2, 0]], // up to this rank: gold, Rune Dust, diamonds, Rune Caches
};
export const eternalPrize = (rank) => ETERNAL.prizes.find(([to]) => rank <= to);
export const towerLvl = (floor) => Math.min(DUNGEON_MAX_LVL, TOWER.baseLvl + floor);

// ---------------------------------------------------------------- wings: 30 more fields chained east of the zones
// Each zone opens east into a chain of wing fields (3 for the first 8 zones, 2 for the last 3 = 30 maps).
// Every wing has 4 new kinds (recoloured cousins of the zone's monsters), a step tougher than the last,
// and a roaming Chief: a big elite (not a boss) that drops more of the zone's materials and gear.
const WING_WORDS = [
  ['Outskirts', 'ชายขอบ', 'Feral'],
  ['Hollows', 'โพรงลึก', 'Dire'],
  ['Heartlands', 'ใจกลาง', 'Elder'],
];
export const WINGS = [];
ZONES.forEach((z, zi) => {
  const n = zi < 8 ? 3 : 2, [a] = z.lvl;
  for (let k = 0; k < n; k++) {
    const [word, th, pre] = WING_WORDS[k], base = a + 3 + k * 4;
    const pick = [0, 1, 2, 3, 4, 5].map((i) => z.mobs[(i + k * 2) % 6]);
    const mobs = pick.slice(0, 4).map(([id, name, sprite, hue, , el, x], i) => [
      `${id}_w${k + 1}`, `${pre} ${name}`, sprite, (hue + 70 * (k + 1) + i * 15) % 360, base + [0, 1, 3, 4][i], el,
      { ...x, hpM: (x.hpM || 1) * (1.08 + k * 0.06), atkM: (x.atkM || 1) * 0.95 },
    ]);
    const [cid, cname, csprite, chue, , cel, cx] = pick[5];
    const chief = [`${cid}_c${k + 1}`, `${cname} Chief`, csprite, (chue + 200 + k * 40) % 360, base + 6, cel,
      { ...cx, hpM: 5, atkM: 1.25, defM: 1.3, scale: 1.7, speed: 1.5, aspd: 1.7, chief: true }];
    WINGS.push({
      id: `${z.id}_w${k + 1}`, name: `${z.name} ${word}`, th: `${z.th} · ${th}`, parent: z.id, k, last: k === n - 1,
      minLvl: Math.max(z.minLvl, base - 4), lvl: [base, base + 6], seed: z.seed * 7 + k * 131, el: z.el,
      ground: z.ground, alt: z.alt, hazard: z.hazard, obstacle: z.obstacle, dark: z.dark, gear: z.gear, mobs, chief,
    });
  }
});
