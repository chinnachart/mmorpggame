// Map generation for Lumina Tales Online. Every map is generated from a seed,
// so the server and the tests always see the same layout.

// ground codes
export const G = { GRASS: 0, DIRT: 1, WATER: 2, STONE: 3, FLOWER: 4, CAVE: 5, CHASM: 6, SAND: 7, SOIL: 8, VOID: 9, SNOW: 10, ASH: 11, ICE: 12, GLOOM: 13, STORM: 14, ABYSS: 15, ASTRAL: 16 };
// object codes: 1-5 scenery, 6-9 gathering nodes, 10 pillar, 20-27 furniture, 30-31 crops
export const O = {
  NONE: 0, TREE: 1, ROCK: 2, WALL: 3, LAMP: 4, CRYSTAL: 5,
  COPPER: 6, SILVER: 7, HERB: 8, STARSTONE: 9, PILLAR: 10,
  RUG: 26, SPROUT: 30, CROP: 31,
};
import { ZONES, WINGS } from './endgame.js';
export const WALKABLE_OBJ = new Set([O.NONE, O.RUG]);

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
const portal2 = (x, y, dx, dy, to, tx, ty, tdx, tdy, extra = {}) => [
  { x, y, to, tx, ty, ...extra }, { x: x + dx, y: y + dy, to, tx: tx + tdx, ty: ty + tdy, ...extra },
];

function makeTown() {
  const w = 32, h = 32, r = rng(7);
  const ground = grid(w, h, G.GRASS), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (r() < 0.06) ground[j][i] = G.FLOWER;
  rect(ground, 10, 10, 12, 12, G.STONE);
  rect(ground, 22, 15, 10, 2, G.DIRT);
  rect(ground, 15, 22, 2, 6, G.DIRT);
  rect(ground, 15, 0, 2, 10, G.DIRT);
  rect(ground, 15, 15, 2, 2, G.WATER); // fountain
  border(obj, w, h, [[31, 15], [31, 16], [15, 0], [16, 0]]);
  for (const [x, y] of [[4, 4], [24, 4], [4, 24], [24, 23], [8, 3]]) rect(obj, x, y, 4, 3, O.WALL);
  for (const [x, y] of [[10, 10], [21, 10], [10, 21], [21, 21]]) obj[y][x] = O.LAMP;
  for (const [x, y] of [[6, 14], [7, 18], [26, 12], [27, 19], [19, 26], [9, 27]]) obj[y][x] = O.TREE;
  return {
    id: 'town', name: 'Brightwell Village', w, h, ground, obj, safe: true,
    spawn: { x: 16.5, y: 19.5 },
    portals: [
      ...portal2(31, 15, 0, 1, 'meadow', 2.5, 19.5, 0, 1),
      ...portal2(15, 0, 1, 0, 'highlands', 21.5, 41.5, 1, 0, { minLvl: 25 }),
    ],
    npcs: [
      // three villagers do everything: each has several roles and the talk menu lists them
      // ผู้เฒ่าโทโมะ only tells the main story; he stands in front of the fountain where everyone sees him
      { id: 'n1', name: 'ผู้เฒ่าโทโมะ', kind: 'story', roles: ['story'], x: 19.5, y: 19.5,
        look: { job: 'mage', hair: '#d8d8d8', body: '#6b4fa0' },
        text: 'ยินดีต้อนรับ นักเดินทาง! หมู่บ้านของเรากำลังต้องการความช่วยเหลือ ฟังเรื่องราวจากข้าสิ' },
      { id: 'n3', name: 'ช่างตีเหล็กกาโร่', kind: 'shop', roles: ['shop', 'craft', 'rune'], shop: 'smith', x: 12.5, y: 19.5, look: { job: 'swordsman', hair: '#c2602a', body: '#5a4a3a' },
        text: 'ฮ่า! อาวุธ ชุดเกราะ คราฟต์ ตีบวก และรูน — อะไรที่ทำจากโลหะหรือหินต้องผ่านมือข้า ข้ารับซื้อของดรอปด้วย' },
      // แม่ค้าโนริ: potions and Kin eggs, free healing, storage, festival tokens, travel and dungeons
      { id: 'n8', name: 'แม่ค้าโนริ', kind: 'shop', roles: ['shop', 'healer', 'bank', 'event', 'travel'], shop: 'general', fest: 'lantern', x: 12.5, y: 16.5,
        look: { job: 'cleric', hair: '#3a5a8a', body: '#2f6f6a' },
        text: 'ร้านยาและไข่ Kin รักษาฟรี ฝากของ แลกของเทศกาล และพาเดินทาง — มาที่ฉันได้ทุกเรื่องเลยจ้ะ' },
      { id: 'n_garrick', name: 'ครูฝึกแกร์ริก', kind: 'trainer', roles: ['trainer'], x: 9.5, y: 16.5, look: { job: 'swordsman', hair: '#8a5a2a', body: '#6a4a2a' },
        text: 'อยากซ้อมมืออีกรอบไหม? ลานประลองของข้าเปิดให้ฝึกได้ทุกเมื่อ · Want to train again? My ring is always open.' },
      { id: 'n10', name: 'นายพรานรุก', kind: 'bounty', roles: ['bounty'], x: 19.5, y: 16.5, look: { job: 'archer', hair: '#6a4a2a', body: '#3f5a2a' },
        text: 'อยากได้ทองกับเพชรใช่ไหม? รับงานล่ามอนสเตอร์จากข้าไป ล้มให้ครบ 50 ตัวแล้วกลับมาส่ง วันละ 10 งาน' },
      { id: 'n11', name: 'ช่างตัดชุดมิระ', kind: 'shop', roles: ['shop'], shop: 'tailor', x: 22.5, y: 13.5, look: { job: 'cleric', hair: '#ff9ac0', body: '#c05a8a' },
        text: 'ยินดีต้อนรับสู่ร้านแฟชั่น! หมวกใส่บนศีรษะ ชุดใส่ทับทั้งตัว ใส่คู่กันได้ ไม่เพิ่มพลังแต่ทำให้คุณโดดเด่นที่สุดในลูมินา · Fashion for every adventurer.' },
      // ผู้ดูแล Kin มายะ: from level 10 she gives น้องอ้วน, and she handles Kin rebirth and Astral awakening
      { id: 'n_maya', name: 'ผู้ดูแล Kin มายะ', kind: 'kin', roles: ['kin'], x: 19.5, y: 13.5, look: { job: 'mage', hair: '#f2c46a', body: '#7fae5a' },
        text: 'Kin ทุกตัวมีดวงดาวของมันเองจ้ะ พา Kin ที่โตเต็มที่มาหาฉัน ฉันจะช่วยให้มันจุติและแข็งแกร่งขึ้นอีก · Bring me a fully grown Kin and I will help it be reborn.' },
      { id: 'n9', name: 'ป้ายประกาศ', kind: 'sign', roles: ['guide'], x: 12.5, y: 13.5,
        text: '📋 ป้ายบทเรียนนักผจญภัย · Adventurer ป้ายประกาศ — ทำบทเรียนทีละข้อเพื่อรู้จักระบบหลักของเกม พร้อมรับของรางวัล' },
      { id: 'n6', name: 'อาจารย์เคล', kind: 'job', roles: ['job'], x: 16.5, y: 11.5, look: { job: 'swordsman', hair: '#f0f0f0', body: '#7a2a3a' },
        text: 'ความแข็งแกร่งไม่ใช่แค่เลเวล พิสูจน์ตัวเองให้ข้าเห็น แล้วข้าจะนำเจ้าสู่เส้นทางอาชีพขั้นต่อไป' },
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
    // King Gelatus clearing, wider on the camera side, so no tree is drawn over the boss
    if (Math.hypot(i - 11, j - 15) < 4.5 || (i + j - 26 > 0 && i + j - 26 < 8 && Math.abs(i - j + 4) < 6)) continue;
    const v = r();
    if (v < 0.05) obj[j][i] = O.TREE;
    else if (v < 0.07) obj[j][i] = O.ROCK;
  }
  // gathering nodes, placed on free tiles next to the paths
  // Moonfall Titan clearing (world boss)
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (Math.hypot(i - 15, j - 6) < 4.2 || (i + j - 21 > 0 && i + j - 21 < 7 && Math.abs(i - j - 9) < 5)) { if (obj[j][i] === O.TREE || obj[j][i] === O.ROCK) obj[j][i] = O.NONE; }
  }
  for (const [x, y] of [[8, 17], [11, 23], [16, 16], [24, 24], [18, 30]]) { ground[y][x] = G.GRASS; obj[y][x] = O.COPPER; }
  for (const [x, y] of [[6, 10], [12, 7], [9, 30], [25, 17], [33, 28], [23, 7]]) { ground[y][x] = G.FLOWER; obj[y][x] = O.HERB; }
  return {
    id: 'meadow', name: 'Whisperleaf Meadow', w, h, ground, obj, safe: false,
    spawn: { x: 2.5, y: 19.5 },
    portals: [
      ...portal2(0, 19, 0, 1, 'town', 29.5, 15.5, 0, 1),
      ...portal2(20, 0, 1, 0, 'cave', 17.5, 33.5, 1, 0),
    ],
    npcs: [],
    spawns: [
      { type: 'jellopop', count: 10, area: [4, 4, 14, 34] },
      { type: 'capling', count: 7, area: [14, 22, 14, 14] },
      { type: 'hopkin', count: 6, area: [23, 14, 10, 10] },
      { type: 'thornboar', count: 5, area: [30, 18, 8, 18] },
      { type: 'gelatus', count: 1, area: [10, 14, 2, 2] }, // boss of the first field
      { type: 'lantern_wisp', count: 8, area: [4, 22, 20, 14], event: 'lantern' },
    ],
  };
}

function makeCave() {
  const w = 36, h = 36, r = rng(99);
  const ground = grid(w, h, G.CAVE), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (i - 8) / 4, b = (j - 10) / 3, c = (i - 27) / 3, d = (j - 22) / 5;
    if (a * a + b * b < 1 || c * c + d * d < 1) ground[j][i] = G.CHASM;
  }
  rect(ground, 17, 26, 2, 10, G.DIRT);
  rect(ground, 30, 16, 6, 3, G.DIRT); // east tunnel to the Sunken Ruins
  rect(ground, 0, 4, 5, 2, G.DIRT); // west tunnel to the Glimmer Hollow
  border(obj, w, h, [[17, 35], [18, 35], [35, 16], [35, 17], [0, 4], [0, 5]], O.ROCK);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (ground[j][i] !== G.CAVE) continue;
    if (j > 27 && i > 13 && i < 22) continue;
    if (Math.hypot(i - 18, j - 7) < 5) continue; // boss arena
    if (i < 6 && j > 2 && j < 7) { r(); continue; } // west tunnel
    const v = r();
    if (v < 0.04) obj[j][i] = O.CRYSTAL;
    else if (v < 0.08) obj[j][i] = O.ROCK;
  }
  for (const [x, y] of [[14, 30], [22, 29], [12, 20], [25, 12], [29, 30]]) { ground[y][x] = G.CAVE; obj[y][x] = O.SILVER; }
  return {
    id: 'cave', name: 'Crystal Cavern', w, h, ground, obj, safe: false, dark: true,
    spawn: { x: 17.5, y: 33.5 },
    portals: [
      ...portal2(17, 35, 1, 0, 'meadow', 20.5, 1.5, 1, 0),
      ...portal2(35, 16, 0, 1, 'ruins', 2.5, 14.5, 0, 1, { minLvl: 16, instance: true }),
      ...portal2(0, 4, 0, 1, 'depths', 31.5, 16.5, 0, 1, { minLvl: 12 }),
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

// Glimmer Hollow: the deep cave west of the Crystal Cavern (Lv 13-19).
function makeDepths() {
  const w = 34, h = 34, r = rng(4242);
  const ground = grid(w, h, G.CAVE), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = (i - 22) / 4, b = (j - 26) / 3, c = (i - 9) / 3, d = (j - 14) / 4.5;
    if (a * a + b * b < 1 || c * c + d * d < 1) ground[j][i] = G.CHASM;
    else if (r() < 0.05) ground[j][i] = G.STONE;
  }
  rect(ground, 24, 16, 10, 2, G.DIRT);
  border(obj, w, h, [[33, 16], [33, 17]], O.ROCK);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (ground[j][i] === G.CHASM || ground[j][i] === G.DIRT) continue;
    if (Math.hypot(i - 16, j - 6) < 5) continue; // Matriarch's nest
    if (i > 26 && j > 13 && j < 20) continue;    // entrance
    const v = r();
    if (v < 0.06) obj[j][i] = O.CRYSTAL;
    else if (v < 0.09) obj[j][i] = O.ROCK;
  }
  for (const [x, y] of [[28, 22], [20, 12], [5, 24], [12, 28], [27, 8]]) { ground[y][x] = G.CAVE; obj[y][x] = O.SILVER; }
  return {
    id: 'depths', name: 'Glimmer Hollow', w, h, ground, obj, safe: false, dark: true, minLvl: 12,
    spawn: { x: 31.5, y: 16.5 },
    portals: portal2(33, 16, 0, 1, 'cave', 1.5, 4.5, 0, 1),
    npcs: [],
    spawns: [
      { type: 'glowmite', count: 8, area: [16, 12, 14, 12] },
      { type: 'glowmite', count: 3, area: [22, 3, 9, 8] },
      { type: 'geode_brute', count: 7, area: [3, 20, 14, 11] },
      { type: 'geode_brute', count: 3, area: [2, 3, 9, 6] },
      { type: 'matriarch', count: 1, area: [15, 5, 2, 2] },
    ],
  };
}

// Sunken Ruins: an instanced dungeon. Each party gets its own copy.
function makeRuins() {
  const w = 30, h = 30, r = rng(1234);
  const ground = grid(w, h, G.SAND), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (r() < 0.12) ground[j][i] = G.STONE;
    const a = (i - 9) / 3, b = (j - 6) / 2.5, c = (i - 20) / 3.5, d = (j - 23) / 2.5;
    if (a * a + b * b < 1 || c * c + d * d < 1) ground[j][i] = G.WATER;
  }
  rect(ground, 0, 14, 8, 2, G.STONE);
  rect(ground, 19, 3, 8, 8, G.STONE); // boss hall
  border(obj, w, h, [[0, 14], [0, 15]], O.WALL);
  for (let j = 2; j < h - 2; j += 4) for (let i = 4; i < w - 2; i += 5) {
    if (ground[j][i] === G.SAND && !(i > 17 && j < 12) && !(j > 12 && j < 17 && i < 9)) obj[j][i] = O.PILLAR;
  }
  return {
    id: 'ruins', name: 'Sunken Ruins', w, h, ground, obj, safe: false, dark: true, template: true,
    spawn: { x: 2.5, y: 14.5 },
    portals: portal2(0, 14, 0, 1, 'cave', 33.5, 16.5, 0, 1),
    npcs: [],
    spawns: [
      { type: 'ruin_crab', count: 7, area: [6, 17, 14, 10], respawn: 40 },
      { type: 'ruin_crab', count: 4, area: [3, 2, 12, 9], respawn: 40 },
      { type: 'drowned_knight', count: 6, area: [12, 10, 14, 8], respawn: 50 },
      { type: 'tidecaller', count: 1, area: [22, 5, 2, 2] },
    ],
  };
}

function makeHighlands() {
  const w = 44, h = 44, r = rng(2077);
  const ground = grid(w, h, G.GRASS), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const v = r();
    if (j < 14 && v < 0.5) ground[j][i] = G.SNOW;
    else if (v < 0.06) ground[j][i] = G.FLOWER;
    const a = (i - 10) / 4, b = (j - 24) / 5, c = (i - 33) / 5, d = (j - 30) / 3;
    if (a * a + b * b < 1 || c * c + d * d < 1) ground[j][i] = G.VOID; // cliffs into the sky
  }
  rect(ground, 21, 30, 2, 14, G.DIRT);
  rect(ground, 17, 32, 10, 6, G.STONE); // camp
  rect(ground, 21, 12, 2, 18, G.DIRT);
  rect(ground, 23, 20, 21, 2, G.DIRT); // road east to Cloudrift Pass (and on to the Emberwaste)
  border(obj, w, h, [[21, 43], [22, 43], [43, 20], [43, 21]], O.ROCK);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    if (ground[j][i] !== G.GRASS && ground[j][i] !== G.SNOW && ground[j][i] !== G.FLOWER) continue;
    if (i > 15 && i < 28 && j > 30) continue;
    if (Math.hypot(i - 22, j - 7) < 6) continue; // drake nest
    const v = r();
    if (v < 0.04) obj[j][i] = O.TREE;
    else if (v < 0.07) obj[j][i] = O.ROCK;
  }
  for (const [x, y] of [[8, 34], [30, 20], [15, 14], [36, 12], [6, 8]]) { ground[y][x] = G.STONE; obj[y][x] = O.STARSTONE; }
  for (const [x, y] of [[28, 38], [13, 38], [35, 22]]) { ground[y][x] = G.FLOWER; obj[y][x] = O.HERB; }
  return {
    id: 'highlands', name: 'Starfall Highlands', w, h, ground, obj, safe: false, minLvl: 25,
    spawn: { x: 21.5, y: 41.5 },
    portals: [...portal2(21, 43, 1, 0, 'town', 15.5, 1.5, 1, 0), ...portal2(43, 20, 0, 1, 'cloudpass', 1.5, 19.5, 0, 1, { minLvl: CLOUD_MIN })],
    npcs: [
      { id: 'h1', name: 'ผู้เฝ้าฟ้าเรน', kind: 'shop', shop: 'sky', x: 19.5, y: 34.5, look: { job: 'archer', hair: '#e8f0ff', body: '#4a5ab0' },
        text: 'มีไม่กี่คนที่ปีนมาถึงที่นี่ ดาวตกลงมาทุกคืน — และมีบางอย่างกินมันอยู่' },
    ],
    spawns: [
      { type: 'star_sprite', count: 8, area: [4, 28, 14, 12] },
      { type: 'cliff_golem', count: 6, area: [26, 14, 14, 12] },
      { type: 'sky_wyvern', count: 6, area: [4, 4, 14, 12] },
      { type: 'starfall_drake', count: 1, area: [21, 6, 2, 2] },
    ],
  };
}

// Cloudrift Pass (Lv 37–44): a 40×40 field between the Highlands (west gate) and the Emberwaste (east gate).
export const CLOUD_MIN = 35;
function makeCloudpass() {
  const w = 40, h = 40, r = rng(3707);
  const ground = grid(w, h, G.GRASS), obj = grid(w, h, O.NONE);
  const road = (j) => j >= 18 && j <= 21;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const v = r();
    // snow lies in soft drifts (not single tiles), flowers in the grass
    const drift = Math.sin(i * 0.45 + 1.3) + Math.sin(j * 0.38 + 0.4) + Math.sin((i + j) * 0.21);
    if (drift > 1.35 || (drift > 1.05 && v < 0.5)) ground[j][i] = G.SNOW;
    else if (v < 0.05) ground[j][i] = G.FLOWER;
    if (road(j)) continue;
    // cloud gaps you cannot walk over
    for (const [cx, cy, rx, ry] of [[9, 8, 4, 2.5], [30, 9, 3.5, 3], [12, 31, 3, 2.5], [31, 31, 4.5, 2.5]]) {
      const a = (i - cx) / rx, b = (j - cy) / ry; if (a * a + b * b < 1) ground[j][i] = G.VOID;
    }
  }
  rect(ground, 0, 19, w, 2, G.DIRT); // the road east
  rect(ground, 17, 16, 6, 8, G.STONE); // a rest stop halfway
  border(obj, w, h, [[0, 19], [0, 20], [w - 1, 19], [w - 1, 20]], O.ROCK);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const g = ground[j][i];
    if (g === G.VOID || g === G.DIRT || g === G.STONE || road(j) || (i < 4 && j > 15 && j < 24) || (i > 35 && j > 15 && j < 24)) continue;
    const v = r();
    if (v < 0.035) obj[j][i] = O.TREE;
    else if (v < 0.06) obj[j][i] = O.ROCK;
  }
  for (const [x, y] of [[6, 14], [33, 15], [20, 6], [8, 26], [27, 26]]) { ground[y][x] = G.STONE; obj[y][x] = O.STARSTONE; }
  for (const [x, y] of [[15, 12], [25, 28]]) { ground[y][x] = G.FLOWER; obj[y][x] = O.HERB; }
  return {
    id: 'cloudpass', name: 'Cloudrift Pass', w, h, ground, obj, safe: false, minLvl: CLOUD_MIN,
    spawn: { x: 1.5, y: 19.5 },
    portals: [
      ...portal2(0, 19, 0, 1, 'highlands', 41.5, 20.5, 0, 1),
      ...portal2(w - 1, 19, 0, 1, ZONES[0].id, 23.5, 45.5, 1, 0, { minLvl: ZONES[0].minLvl }),
    ],
    npcs: [
      { id: 'cp1', name: 'นักขี่ลมทาวี', kind: 'shop', roles: ['shop', 'travel'], shop: 'camp', x: 19.5, y: 17.5,
        look: { job: 'archer', hair: '#f0e8c8', body: '#5a8ac0' },
        text: 'Cloudrift Pass: มอนสเตอร์ที่นี่ Lv 37–44 · Cloudrift Roc บินวนอยู่แถวกลางทาง ระวังด้วย' },
    ],
    spawns: [
      { type: 'cloud_puff', count: 8, area: [3, 3, 15, 13] },
      { type: 'gale_hopper', count: 7, area: [22, 3, 15, 13] },
      { type: 'crag_sentinel', count: 7, area: [3, 24, 15, 13] },
      { type: 'thunder_wing', count: 7, area: [22, 24, 15, 13] },
      { type: 'cloudrift_roc', count: 1, area: [26, 15, 8, 10] },
    ],
  };
}

// High-level zones (endgame.js): one generated field per zone, chained south → north.
// South gate leads back, north gate leads on (level-locked); six hunting grounds and a boss lair in the north-east.
const ZW = 48, ZH = 48;
function makeZone(z, idx) {
  const w = ZW, h = ZH, r = rng(z.seed);
  const ground = grid(w, h, z.ground), obj = grid(w, h, O.NONE);
  const blobs = Array.from({ length: 4 }, () => [6 + r() * 36, 8 + r() * 30, 2 + r() * 2.5, 1.5 + r() * 2]);
  const lair = [39, 7], road = (i) => i >= 22 && i <= 25;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (r() < 0.12) ground[j][i] = z.alt;
    if (road(i) || Math.hypot(i - lair[0], j - lair[1]) < 7 || (j > 38 && i > 16 && i < 31) || (i >= 26 && i <= 36 && j >= 8 && j <= 16)) continue;
    for (const [bx, by, rx, ry] of blobs) { const a = (i - bx) / rx, b = (j - by) / ry; if (a * a + b * b < 1) ground[j][i] = z.hazard; }
  }
  rect(ground, 23, 0, 2, h, G.DIRT);               // the road north
  rect(ground, 18, 40, 12, 5, G.STONE);            // camp
  rect(ground, 25, 6, 10, 2, G.DIRT);              // path to the lair
  const next = ZONES[idx + 1], wing = WINGS.find((x) => x.parent === z.id && x.k === 0);
  border(obj, w, h, [[23, h - 1], [24, h - 1], ...(next ? [[23, 0], [24, 0]] : []), ...(wing ? [[w - 1, 23], [w - 1, 24]] : [])], z.obstacle === O.TREE ? O.TREE : O.ROCK);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const g = ground[j][i];
    if (g === z.hazard || g === G.DIRT || g === G.STONE && z.alt !== G.STONE) continue;
    if (road(i) || Math.hypot(i - lair[0], j - lair[1]) < 6 || (j > 38 && i > 16 && i < 31)) continue;
    const v = r();
    if (v < 0.045) obj[j][i] = z.obstacle;
    else if (v < 0.06) obj[j][i] = O.ROCK;
  }
  if (wing) { // a cleared road east to the wing fields (drawn after the scenery so the rest of the map stays as it was)
    for (let i = 25; i < w - 1; i++) for (const j of [23, 24]) { ground[j][i] = G.DIRT; obj[j][i] = O.NONE; }
  }
  const prev = idx ? ZONES[idx - 1].id : 'cloudpass';
  const [m1, m2, m3, m4, m5, m6] = z.mobs.map((m) => m[0]);
  return {
    id: z.id, name: z.name, w, h, ground, obj, safe: false, minLvl: z.minLvl, dark: z.dark, zone: idx + 1,
    spawn: { x: 23.5, y: 45.5 },
    portals: [
      ...(idx ? portal2(23, h - 1, 1, 0, prev, 23.5, 1.5, 1, 0) : portal2(23, h - 1, 1, 0, prev, 38.5, 19.5, 0, 1)),
      ...(next ? portal2(23, 0, 1, 0, next.id, 23.5, 45.5, 1, 0, { minLvl: next.minLvl }) : []),
      ...(wing ? portal2(w - 1, 23, 0, 1, wing.id, 1.5, 19.5, 0, 1, { minLvl: wing.minLvl }) : []),
    ],
    npcs: [
      { id: 'z' + (idx + 1), name: ['นักเดินเถ้าดารา', 'ฤๅษีโซลเวก', 'ผู้พิทักษ์นิกซ์', 'นักขี่ควิล', 'หุ่นแกนกลาง 07', 'นักพยากรณ์เสนา'][idx], kind: 'shop', roles: ['shop', 'travel'], shop: 'camp', x: 20.5, y: 42.5,
        look: { job: ['archer', 'mage', 'archer', 'archer', 'swordsman', 'cleric'][idx], hair: ['#d8703a', '#f0f0f0', '#2a2a40', '#e8e0d0', '#8a9aa8', '#e8e0d0'][idx], body: ['#b0522a', '#4a8ab0', '#3a3a5a', '#b09a2a', '#6a7a88', '#c8b070'][idx] },
        text: `${z.name}: มอนสเตอร์ที่นี่ Lv ${z.lvl[0]}–${z.lvl[1]} · ${z.boss[1]} รออยู่ทางตะวันออกเฉียงเหนือ` },
    ],
    spawns: [
      { type: m1, count: 7, area: [3, 28, 17, 9] },
      { type: m2, count: 7, area: [28, 28, 17, 9] },
      { type: m3, count: 6, area: [3, 16, 17, 10] },
      { type: m4, count: 6, area: [28, 16, 17, 10] },
      { type: m5, count: 6, area: [3, 3, 17, 11] },
      { type: m6, count: 5, area: [27, 9, 8, 6] },
      { type: z.boss[0], count: 1, area: [38, 6, 2, 2] },
    ],
  };
}

// A wing field: a 40×40 strip east of its zone. West gate back, east gate on to the next wing.
const WW = 40, WH = 40;
function makeWing(z) {
  const w = WW, h = WH, r = rng(z.seed);
  const ground = grid(w, h, z.ground), obj = grid(w, h, O.NONE);
  const blobs = Array.from({ length: 5 }, () => [4 + r() * 32, 3 + r() * 34, 1.5 + r() * 2.5, 1.5 + r() * 2]);
  const road = (j) => j >= 18 && j <= 21;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (r() < 0.14) ground[j][i] = z.alt;
    if (road(j)) continue;
    for (const [bx, by, rx, ry] of blobs) { const a = (i - bx) / rx, b = (j - by) / ry; if (a * a + b * b < 1) ground[j][i] = z.hazard; }
  }
  rect(ground, 0, 19, w, 2, G.DIRT); // the road east
  const list = WINGS.filter((x) => x.parent === z.parent), next = list[z.k + 1];
  const prevId = z.k ? list[z.k - 1].id : z.parent;
  border(obj, w, h, [[0, 19], [0, 20], ...(next ? [[w - 1, 19], [w - 1, 20]] : [])], z.obstacle === O.TREE ? O.TREE : O.ROCK);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const g = ground[j][i];
    if (g === z.hazard || g === G.DIRT || road(j) || (i < 4 && j > 15 && j < 24)) continue;
    const v = r();
    if (v < 0.05) obj[j][i] = z.obstacle;
    else if (v < 0.065) obj[j][i] = O.ROCK;
  }
  const [m1, m2, m3, m4] = z.mobs.map((m) => m[0]);
  return {
    id: z.id, name: z.name, w, h, ground, obj, safe: false, minLvl: z.minLvl, dark: z.dark, wing: true,
    spawn: { x: 1.5, y: 19.5 },
    portals: [
      ...portal2(0, 19, 0, 1, prevId, z.k ? 38.5 : 46.5, z.k ? 19.5 : 23.5, 0, 1),
      ...(next ? portal2(w - 1, 19, 0, 1, next.id, 1.5, 19.5, 0, 1, { minLvl: next.minLvl }) : []),
    ],
    npcs: [],
    spawns: [
      { type: m1, count: 7, area: [4, 3, 15, 13] },
      { type: m2, count: 7, area: [21, 3, 16, 13] },
      { type: m3, count: 7, area: [4, 24, 15, 13] },
      { type: m4, count: 7, area: [21, 24, 16, 13] },
      { type: z.chief[0], count: 1, area: [26, 8, 6, 24] },
    ],
  };
}

// A personal Sky Isle. `isle` = { furn: [{o, x, y}], plots: [{x, y, until}] }
export const ISLE_W = 18, ISLE_H = 18;
export function makeIsle(ownerKey, ownerName, isle) {
  const w = ISLE_W, h = ISLE_H;
  const ground = grid(w, h, G.VOID), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (i - 8.5) / 7.6, dy = (j - 8.5) / 7.6;
    if (dx * dx + dy * dy < 1) ground[j][i] = (i + j) % 7 === 0 ? G.FLOWER : G.GRASS;
  }
  rect(ground, 4, 11, 4, 3, G.SOIL); // garden
  rect(ground, 8, 14, 2, 3, G.STONE); // dock
  for (const f of isle.furn || []) if (ground[f.y]?.[f.x] !== undefined) obj[f.y][f.x] = f.o;
  for (const pl of isle.plots || []) if (ground[pl.y]?.[pl.x] === G.SOIL) obj[pl.y][pl.x] = pl.until <= Date.now() ? O.CROP : O.SPROUT;
  return {
    id: 'isle:' + ownerKey, name: `${ownerName}'s Sky Isle`, w, h, ground, obj, safe: true, isle: true, owner: ownerKey,
    spawn: { x: 8.5, y: 13.5 },
    portals: [{ x: 8, y: 16, to: 'town', tx: 22.5, ty: 15.5 }, { x: 9, y: 16, to: 'town', tx: 23.5, ty: 15.5 }],
    npcs: [], spawns: [],
  };
}

// A dungeon arena: a walled hall with pillars. Monsters arrive in the north half, the way out is the south door.
export function buildArena(instId, d, exit) {
  const w = d.size || 28, h = w, r = rng(instId.length * 97 + d.ground), cx = w / 2; // d.size: a smaller hall keeps the fight close
  const ground = grid(w, h, d.ground), obj = grid(w, h, O.NONE);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (r() < 0.14) ground[j][i] = d.alt;
  rect(ground, cx - 2, h - 8, 4, 8, G.STONE);
  border(obj, w, h, [[cx - 1, h - 1], [cx, h - 1]], O.WALL);
  const q = Math.round(w * 0.18), mid = Math.round(h * 0.43);
  const pillars = w >= 24 ? [[q, q], [w - 1 - q, q], [q, h - 10], [w - 1 - q, h - 10], [cx - 5, mid], [cx + 4, mid]] : [[q, q], [w - 1 - q, q], [q, h - 8], [w - 1 - q, h - 8]];
  for (const [x, y] of pillars) obj[y][x] = O.PILLAR;
  return addBlocked({
    id: instId, name: d.name, w, h, ground, obj, safe: false, dark: !!d.dark, instance: true,
    spawn: { x: cx, y: h - 3.5 },
    portals: portal2(cx - 1, h - 1, 1, 0, 'town', exit.x, exit.y, 0.6, 0),
    npcs: [], spawns: [],
  });
}

// the first stage for a new character: a small walled training ring with no way out until it is cleared
export function buildTraining(instId) {
  const w = 16, h = 16;
  const ground = grid(w, h, G.SAND), obj = grid(w, h, O.NONE);
  rect(ground, 1, 1, w - 2, 1, G.STONE); rect(ground, 1, h - 2, w - 2, 1, G.STONE);
  rect(ground, 1, 1, 1, h - 2, G.STONE); rect(ground, w - 2, 1, 1, h - 2, G.STONE);
  rect(ground, 6, 6, 4, 4, G.DIRT);
  border(obj, w, h, [], O.WALL);
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) obj[y][x] = O.LAMP;
  for (const [x, y] of [[4, 7], [11, 8]]) obj[y][x] = O.PILLAR;
  return addBlocked({
    id: instId, name: 'ลานประลอง · Training Grounds', w, h, ground, obj, safe: false, instance: true, training: true,
    spawn: { x: 8, y: 12.5 }, portals: [], npcs: [], spawns: [],
  });
}

export function addBlocked(m) {
  m.blocked = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y);
    if (i < 0 || j < 0 || i >= m.w || j >= m.h) return true;
    const g = m.ground[j][i];
    if (g === G.WATER || g === G.CHASM || g === G.VOID) return true;
    return !WALKABLE_OBJ.has(m.obj[j][i]);
  };
  return m;
}

export function buildMaps() {
  const maps = { town: makeTown(), meadow: makeMeadow(), cave: makeCave(), depths: makeDepths(), highlands: makeHighlands(), cloudpass: makeCloudpass() };
  ZONES.forEach((z, i) => { maps[z.id] = makeZone(z, i); });
  for (const wg of WINGS) maps[wg.id] = makeWing(wg);
  for (const m of Object.values(maps)) addBlocked(m);
  return maps;
}
export function buildRuins(instId) {
  const m = addBlocked(makeRuins());
  m.id = instId; m.template = false; m.instance = true;
  return m;
}
