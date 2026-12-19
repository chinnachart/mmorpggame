// Procedural art: characters, monsters, Kin, world objects and ground.
// Replace these functions with sprite drawing once real art exists.
export const TW = 64, TH = 32;
// The view can be turned in quarter turns around the map. Everything that draws goes through iso(), so it follows.
let VR = 0, VW = 0, VH = 0;
export function setView(rot, w, h) { VR = ((rot % 4) + 4) % 4; VW = w; VH = h; }
export const viewRot = () => VR;

// ------------------------------------------------------------------ painted art (Whisperleaf Meadow)
// Painted images replace the code-drawn shapes where they exist. Until an image has loaded, and anywhere
// it is missing, the code art below is drawn instead, so the game never waits on an image.
const ART = {};
// Painted ground for every map (grass, sand, earth, recoloured in code for each land). On for everyone; ?ground=0 turns it off on that device (remembered), ?ground=1 turns it back on.
export const GROUND_TEX = (() => { try { const q = new URLSearchParams(location.search).get('ground'); if (q != null) localStorage.setItem('groundTex', q); return localStorage.getItem('groundTex') !== '0'; } catch { return true; } })();
const artWaiters = [];
const ART_FILES = {
  // the village still uses the painted grass, dirt, trees and rock
  grass: 'meadow/grass.jpg', dirt: 'meadow/dirt.jpg', tree1: 'meadow/tree1.png', tree2: 'meadow/tree2.png', tree3: 'meadow/tree3.png', rock: 'meadow/rock.png',
  stone: 'town/stone.jpg', house1: 'town/house1.png', house2: 'town/house2.png', fountain: 'town/fountain.png', lamp: 'town/lamp.png', board: 'town/board.png',
  podium: 'ui/podium.png',
  ...(GROUND_TEX ? { gGrass: 'ground/grass.jpg', gSand: 'ground/sand.jpg', gDirt: 'ground/dirt.jpg' } : {}),
};
let artLeft = Object.keys(ART_FILES).length;
if (typeof Image !== 'undefined') for (const [k, f] of Object.entries(ART_FILES)) {
  const im = new Image();
  im.onload = () => { ART[k] = im; if (--artLeft === 0) artWaiters.splice(0).forEach((fn) => fn()); };
  im.onerror = () => { if (--artLeft === 0) artWaiters.splice(0).forEach((fn) => fn()); };
  im.src = 'art/' + f;
}
/** Runs fn once every painted image has loaded (or failed). */
export function onArtReady(fn) { if (artLeft === 0) fn(); else artWaiters.push(fn); }
// Maps that use the painted ground, trees and rocks.
const PAINTED_MAPS = new Set(['town']); // the meadow went back to drawn-in-code art (owner's choice)
export const paintedMap = (id) => PAINTED_MAPS.has(id);
// Height on screen (px) of each painted monster at scale 1; images face right.
const MOB_ART_H = {}; // painted monster sprites (none in use now)
const rotXY = (x, y) => (VR === 0 ? [x, y] : VR === 1 ? [y, VW - x] : VR === 2 ? [VW - x, VH - y] : [VH - y, x]);
export const iso = (x, y) => { const [a, b] = rotXY(x, y); return { x: (a - b) * TW / 2, y: (a + b) * TH / 2 }; };
export const unIso = (sx, sy) => {
  const a = sx / (TW / 2), b = sy / (TH / 2), rx = (a + b) / 2, ry = (b - a) / 2;
  return VR === 0 ? { x: rx, y: ry } : VR === 1 ? { x: VW - ry, y: rx } : VR === 2 ? { x: VW - rx, y: VH - ry } : { x: ry, y: VH - rx };
};
export const depthOf = (x, y) => { const [a, b] = rotXY(x, y); return a + b; }; // larger = nearer the viewer
const rotDir = (dx, dy) => (VR === 0 ? [dx, dy] : VR === 1 ? [dy, -dx] : VR === 2 ? [-dx, -dy] : [-dy, dx]);
// a world step as it looks on screen: x > 0 points right, y > 0 points down
export const screenVec = (dx, dy) => { const [a, b] = rotDir(dx, dy); return { x: a - b, y: (a + b) / 2 }; };
// a step in the unturned view (what the keys mean on screen) as a world step
export const worldDir = (dx, dy) => (VR === 0 ? [dx, dy] : VR === 1 ? [-dy, dx] : VR === 2 ? [-dx, -dy] : [dy, -dx]);
// world -> turned map coordinates as a matrix, for the minimap
export const viewMatrix = () => {
  const m = [[1, 0, 0, 1, 0, 0], [0, 1, -1, 0, 0, VW], [-1, 0, 0, -1, VW, VH], [0, -1, 1, 0, VH, 0]][VR];
  return { r11: m[0], r12: m[1], r21: m[2], r22: m[3], t1: m[4], t2: m[5], rw: VR % 2 ? VH : VW, rh: VR % 2 ? VW : VH };
};

// ------------------------------------------------------------------ looks
// st: the status points a race is born with (the server's RACES in server/data.js holds the same numbers)
export const RACE_LOOK = {
  human:    { skin: '#ffdcc0', hair: '#7a4a2a', label: 'Human',    info: 'สมดุลทุกด้าน', st: { str: 3, agi: 3, vit: 3, int: 3, dex: 3 } },
  sylvan:   { skin: '#fff0dc', hair: '#a8e07a', label: 'Sylvan',   info: 'เผ่ามีปีกแห่งแสง MP มากกว่า โจมตีเร็วกว่า', st: { str: 1, agi: 2, vit: 1, int: 6, dex: 5 } },
  nocturne: { skin: '#eedaf4', hair: '#4a3270', label: 'Nocturne', info: 'เผ่ามีเขาแห่งสนธยา โจมตีแรงกว่า แต่ป้องกันน้อยกว่า', st: { str: 6, agi: 5, vit: 1, int: 1, dex: 2 } },
  automa:   { skin: '#d4dde6', hair: '#4fd0dc', label: 'Automa',   info: 'ชาวกลไก ทนทาน แต่ตีช้าลงเล็กน้อย', st: { str: 3, agi: 1, vit: 8, int: 2, dex: 1 } },
};
export const JOB_LOOK = {
  swordsman: { body: '#c8463f', trim: '#f3c86b', label: 'Swordsman', icon: '⚔️', info: 'นักสู้ระยะประชิด HP สูง · สกิล: Power Slash' },
  archer:    { body: '#4f9a4a', trim: '#d9b27a', label: 'Archer',    icon: '🏹', info: 'โจมตีระยะไกล · สกิล: Double Shot' },
  mage:      { body: '#4b3fa8', trim: '#ffd36b', label: 'Mage',      icon: '🔥', info: 'ตัวบาง แต่ดาเมจสูงมาก · สกิล: Fireball (ระเบิดเป็นวง)' },
  assassin:  { body: '#473c78', trim: '#d0384a', label: 'Assassin',  icon: '🔪', info: 'ตีเร็วที่สุดในเกม คริแรง แต่ตัวบาง · สกิล: Twin Fang (แทงรัว 3 ที)' },
};
export const SKILL_ICON = {
  slash: '⚔️', whirl: '🌀', guard: '🛡️', double: '🏹', rain: '🌧️', swift: '💨',
  fireball: '🔥', frost: '❄️', meteor: '☄️', heal: '✨', holy: '🌟', bless: '🙏',
  bash: '💥', warcry: '📯', judgement: '⚖️', pierce: '🎯', snare: '🕸️', starfall: '🌠',
  chain: '⚡', focus: '🔮', nova: '💫', sanctuary: '⛪', smite: '🔆', revive: '🕊️',
  cleave: '🪓', frenzy: '🩸', quake: '🌋', volley: '🎯', deadeye: '👁️', eclipse: '🌑',
  icelance: '🧊', blizzard: '🌨️', zero: '💠', verdict: '⚡', zeal: '🔥', wrath: '☀️',
  twinfang: '🔪', flurry: '🌪️', haste: '💨', venom: '🐍', smoke: '💣', lotus: '🪷', backstab: '🗡️', bloodlust: '🩸', execute: '💀',
  doll: '🎭', link: '💞',
};
// weapon blade/tip colour by tier (0 = bare hands, 1 starter, 2 steel, 3 crystal)
const TIER_COL = ['#cfcfcf', '#c8a070', '#e8eef5', '#c89aff', '#5ad8e8', '#ff7a5a'];
const ARMOR_COL = [null, null, '#9a6a44', '#8fb8ff', '#5ad8e8', '#ff9a5a'];
const CAPE_COL = [null, null, '#3a5ab0', '#d8a030'];

// ---- recolouring: a drawing context that shifts every colour it is given.
// New monsters and gear reuse older shapes in new colours, so they need no pixel work and cost nothing extra to draw.
const tintMemo = new Map();
function tintColor(c, v) {
  const key = v.key + c;
  let out = tintMemo.get(key);
  if (out !== undefined) return out;
  let r, g, b, a = 1, m;
  if (c[0] === '#') {
    let h = c.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join('');
    r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16);
    if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255;
  } else if ((m = /^rgba?\(([^)]+)\)$/.exec(c))) {
    const q = m[1].split(',').map(Number);
    [r, g, b] = q; if (q.length > 3) a = q[3];
  }
  if (!(r >= 0 && g >= 0 && b >= 0)) { tintMemo.set(key, c); return c; }
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0, l = (mx + mn) / 2, sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + v.hue + 720) % 360; sat = Math.min(1, sat * (v.sat ?? 1));
  if (v.wash !== undefined && sat < 0.2 && l > 0.55) { h = v.wash; sat = 0.5; l *= 0.82; } // white fur takes the zone's colour
  l = Math.min(0.97, l * (v.light ?? 1));
  out = `hsla(${h.toFixed(0)},${(sat * 100).toFixed(0)}%,${(l * 100).toFixed(0)}%,${a})`;
  tintMemo.set(key, out);
  return out;
}
const tintProxies = new WeakMap(); // real context -> Map(variant key -> proxy)
function tintCtx(ctx, v) {
  let per = tintProxies.get(ctx);
  if (!per) tintProxies.set(ctx, per = new Map());
  let px = per.get(v.key);
  if (px) return px;
  const fns = new Map();
  px = new Proxy(ctx, {
    get(t, prop) {
      let f = fns.get(prop);
      if (f) return f;
      const val = t[prop];
      if (typeof val !== 'function') return val;
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') {
        f = (...a) => { const g = t[prop](...a); return { __g: g, addColorStop: (o, c) => g.addColorStop(o, tintColor(c, v)) }; };
      } else f = val.bind(t);
      fns.set(prop, f);
      return f;
    },
    set(t, prop, val) {
      if (prop === 'fillStyle' || prop === 'strokeStyle' || prop === 'shadowColor') {
        if (typeof val === 'string') val = tintColor(val, v);
        else if (val && val.__g) val = val.__g;
      }
      t[prop] = val;
      return true;
    },
  });
  per.set(v.key, px);
  return px;
}
const variant = (hue, sat = 1, light = 1, wash) => ({ hue, sat, light, wash, key: `${hue}|${sat}|${light}|${wash}|` });
// monsters drawn as a recoloured relative: filled from the server's monster list
const MOB_VARIANT = {};
export function setMobVariants(info) {
  for (const [k, m] of Object.entries(info || {})) if (m.base) MOB_VARIANT[k] = { base: m.base, ...variant(m.hue || 0, m.sat ?? 1, m.light ?? 1, m.wash) };
}
export const mobBase = (k) => MOB_VARIANT[k]?.base || k;
// gear looks 8 … 13 (high-level zones) use the drake shapes (look 7) in these colours
// fashion: weapon skins recolour the weapon; shoes and wings are drawn in drawCharRaw
const WSKIN = [null, variant(330, 1.5, 1.25), variant(18, 1.7, 1.15), variant(195, 1.5, 1.35)]; // sakura, ember, frost
const SHOES = [null, { shoe: '#f08ab4', cuff: '#fff0f6', bow: '#ffd0e2' }, { shoe: '#f7f4ec', cuff: '#ffffff', fluff: 1 }, { shoe: '#3a5ec8', cuff: '#f4f6ff', star: '#ffd34a' }];
function drawFashWings(ctx, k, t) {
  const flap = Math.sin(t * 3.2) * 0.12;
  for (const sgn of [-1, 1]) {
    ctx.save(); ctx.translate(sgn * 3, -19); ctx.scale(sgn, 1); ctx.rotate(-0.25 + flap);
    if (k === 1) { // feather wings: three rows of white feathers
      ctx.fillStyle = '#fffdf6'; ctx.strokeStyle = '#d8cdb8'; ctx.lineWidth = 0.6;
      for (const [len, a, w] of [[17, -0.55, 4.6], [14.5, -0.15, 4.2], [11.5, 0.25, 3.8]]) {
        ctx.save(); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(len / 2, 0, len / 2, w / 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      }
    } else if (k === 2) { // bat wings: dark membrane with three points
      ctx.fillStyle = '#5a3a86'; ctx.strokeStyle = '#2e1c4a'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(15, -11); ctx.lineTo(17, -3); ctx.lineTo(12.5, 0.5); ctx.lineTo(14, 5); ctx.lineTo(8.5, 4); ctx.lineTo(8, 9); ctx.lineTo(2.5, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(15, -11); ctx.moveTo(0, 0); ctx.lineTo(12.5, 0.5); ctx.moveTo(0, 0); ctx.lineTo(8.5, 4); ctx.stroke();
    } else { // fairy wings: two clear petals with a rainbow sheen
      const g = ctx.createLinearGradient(0, -12, 16, 8);
      g.addColorStop(0, 'rgba(190,240,255,.85)'); g.addColorStop(0.5, 'rgba(255,200,240,.8)'); g.addColorStop(1, 'rgba(200,255,200,.8)');
      ctx.fillStyle = g; ctx.strokeStyle = 'rgba(120,170,220,.9)'; ctx.lineWidth = 0.6;
      ctx.save(); ctx.rotate(-0.5); ctx.beginPath(); ctx.ellipse(9, 0, 9.5, 4.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.rotate(0.45); ctx.beginPath(); ctx.ellipse(6.5, 0, 6.8, 3.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }
}
const GEAR_TINT = [variant(15, 1.2, 1.05), variant(185, 1, 1.15), variant(265, 0.9, 0.8), variant(45, 1.2, 1.15), variant(240, 1.1, 0.65), variant(40, 0.7, 1.45),
  variant(270, 0.8, 0.45), variant(0, 1.4, 0.95), variant(195, 0.6, 1.5), variant(110, 1.1, 0.75), variant(50, 1.5, 1.35)];

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
export function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}

// ---------------------------------------------------------------- appearance & gear looks
// look = [hairStyle, hairColour, eyeColour, outfitColour]; -1 / missing = the race / job default
export const HAIR_STYLES = ['Classic', 'Spiky', 'Ponytail', 'Bob', 'Long', 'Twin tails'];
// Each NPC gets its own face so they don't all look alike. hs = hair style (0 short … 4 long),
// eyeS 0 big · 1 sleepy · 2 sharp · 3 happy ^^ · 4 small dots, brow 0 none · 1 thick · 2 stern · 3 worried · 4 bushy,
// mouth 0 smile · 1 flat · 2 grin · 3 small o · 4 smirk, beard 1 long · 2 moustache · 3 stubble, glasses 1 round · 2 monocle
export const NPC_FACE = {
  n1:  { hs: 4, eye: '#5a6a8a', eyeS: 1, brow: 4, mouth: 0, beard: 1, wrinkle: 1, blush: 0 },          // ผู้เฒ่าโทโมะ
  n3:  { hs: 1, eye: '#5a3424', eyeS: 4, brow: 1, mouth: 2, beard: 3, scar: 1, skin: '#e6b48c', blush: 0 }, // ช่างตีเหล็กกาโร่
  n8:  { hs: 2, eye: '#3a6ad0', eyeS: 3, brow: 0, mouth: 2, freckles: 1 },                              // แม่ค้าโนริ
  n_garrick: { hs: 0, eye: '#6a4a2a', eyeS: 2, brow: 2, mouth: 1, beard: 2, skin: '#ecbf98', blush: 0 }, // ครูฝึกแกร์ริก
  tr_garrick: { hs: 0, eye: '#6a4a2a', eyeS: 2, brow: 2, mouth: 1, beard: 2, skin: '#ecbf98', blush: 0 },
  n10: { hs: 0, eye: '#2a8a4a', eyeS: 2, brow: 1, mouth: 4, freckles: 1, blush: 0 },                   // นายพรานรุก
  n11: { hs: 4, eye: '#8a3ad0', eyeS: 0, brow: 0, mouth: 3, glasses: 1 },                              // ช่างตัดชุดมิระ
  n6:  { hs: 4, eye: '#c0302a', eyeS: 2, brow: 2, mouth: 1, patch: 1, scar: 1, blush: 0 },              // อาจารย์เคล
  h1:  { hs: 3, eye: '#3a8ad0', eyeS: 1, brow: 3, mouth: 0 },                                         // ผู้เฝ้าฟ้าเรน
  cp1: { hs: 2, eye: '#d0a020', eyeS: 0, brow: 1, mouth: 2, freckles: 1, skin: '#f0c8a0' },             // นักขี่ลมทาวี
  z1:  { hs: 1, eye: '#d06020', eyeS: 2, brow: 2, mouth: 4, scar: 1, skin: '#d8a078', blush: 0 },        // นักเดินเถ้าดารา
  z2:  { hs: 4, eye: '#6a8a9a', eyeS: 1, brow: 4, mouth: 1, beard: 1, wrinkle: 1, glasses: 2, blush: 0 }, // ฤๅษีโซลเวก
  z3:  { hs: 3, eye: '#8a3ad0', eyeS: 2, brow: 0, mouth: 4, patch: 1 },                                // ผู้พิทักษ์นิกซ์
  z4:  { hs: 2, eye: '#2a8a4a', eyeS: 3, brow: 1, mouth: 2, freckles: 1 },                              // นักขี่ควิล
  z5:  { hs: 1, eye: '#40e0ff', eyeS: 4, brow: 0, mouth: 1, skin: '#c8d0d8', blush: 0, visor: 1 },      // หุ่นแกนกลาง 07
  z6:  { hs: 4, eye: '#d0a020', eyeS: 1, brow: 3, mouth: 3, glasses: 1 },                              // นักพยากรณ์เสนา
};
export const HAIR_COLS = ['#7a4a2a', '#2a2228', '#e8c25a', '#d8d8e0', '#c8463f', '#ff9ab8', '#5ab0ff', '#8ad870', '#9a6ae0', '#f08a3a'];
export const EYE_COLS = ['#5a3424', '#3a6ad0', '#2a8a4a', '#a0402a', '#8a3ad0', '#d0a020'];
export const OUTFIT_COLS = ['#c8463f', '#4f9a4a', '#4a5bc0', '#f2ead2', '#2a2a3a', '#e07ab0', '#3ab0b0', '#e8a030', '#7a4ab0', '#6a6a72'];
// weapon line (1 wood … 7 drake) → blade / string / orb / head colours
const WLINE = [null,
  { blade: '#c8935a', edge: '#e8c090', glow: null },        // wood
  { blade: '#c9d2dc', edge: '#ffffff', glow: null },        // iron
  { blade: '#b98cff', edge: '#f0e0ff', glow: '200,150,255' }, // crystal
  { blade: '#e8eef5', edge: '#ffffff', glow: '220,235,255' }, // silver
  { blade: '#4ad0e0', edge: '#d0fbff', glow: '90,220,240' },  // tidal
  { blade: '#ffd86a', edge: '#fff8d0', glow: '255,220,110' }, // star
  { blade: '#e0482a', edge: '#ffb070', glow: '255,110,60' },  // drake
];
// armor look index → outfit drawing
export const ARMOR_LOOK_IDS = ['cloth_tunic', 'leather_vest', 'guardian_coat', 'silver_mail', 'tidal_mail', 'starweave', 'drake_armor',
  'ember_plate', 'frost_plate', 'gloom_plate', 'storm_plate', 'abyss_plate', 'astral_plate',
  'void_plate', 'inferno_plate', 'glacier_plate', 'elder_plate', 'eternity_plate'];
function plusGlow(ctx, plus, t, x, y, r) { // enhancement aura around a weapon
  if (PIXR) return;
  if (!plus || plus < 4) return;
  const col = plus >= 10 ? `hsla(${(t * 120) % 360},90%,65%,` : plus >= 7 ? 'rgba(255,210,90,' : 'rgba(110,180,255,';
  const a = 0.4 + Math.sin(t * 6) * 0.12 + (plus - 4) * 0.05;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col + a + ')'); g.addColorStop(1, col + '0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  if (plus < 7) return;
  // +7 and up: sparkles drift around the weapon (+10: more, rainbow)
  const n = plus >= 10 ? 5 : plus - 5;
  for (let i = 0; i < n; i++) {
    const ph = t * 2.2 + (i * Math.PI * 2) / n, rr = r * (0.55 + 0.25 * Math.sin(t * 3 + i));
    const sx = x + Math.cos(ph) * rr * 0.6, sy = y + Math.sin(ph) * rr, sz = 1.2 + Math.max(0, Math.sin(t * 8 + i * 2)) * 1.6;
    ctx.fillStyle = plus >= 10 ? `hsl(${(t * 120 + i * 70) % 360},100%,75%)` : '#fff3b0';
    ctx.beginPath(); ctx.moveTo(sx, sy - sz * 1.8); ctx.lineTo(sx + sz * 0.5, sy); ctx.lineTo(sx, sy + sz * 1.8); ctx.lineTo(sx - sz * 0.5, sy); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(sx - sz * 1.8, sy); ctx.lineTo(sx, sy + sz * 0.5); ctx.lineTo(sx + sz * 1.8, sy); ctx.lineTo(sx, sy - sz * 0.5); ctx.closePath(); ctx.fill();
  }
}
function drawSword(ctx, line, plus, crit, t) {
  const L = WLINE[line] || WLINE[2];
  const len = [16, 16, 18, 21, 22, 20, 22, 25][line] || 18, wid = ([3, 3, 3, 4.5, 2.6, 4, 4, 5.5][line] || 3) * (NEWLOOK ? 1.2 : 1); // a little thicker with the bold line
  plusGlow(ctx, plus, t, 0, -len / 2 - 2, len * 0.9);
  if (L.glow) { ctx.shadowColor = `rgba(${L.glow},.9)`; ctx.shadowBlur = 6; }
  ctx.fillStyle = crit ? '#fff2c0' : L.blade;
  ctx.beginPath();
  if (line === 4) { ctx.moveTo(-wid / 2, -2); ctx.quadraticCurveTo(-wid, -len * 0.6, 1, -len - 3); ctx.quadraticCurveTo(wid * 0.4, -len * 0.5, wid / 2, -2); } // curved saber
  else if (line === 7) { ctx.moveTo(-wid / 2, -2); ctx.lineTo(-wid / 2 - 1.5, -len * 0.4); ctx.lineTo(-wid / 2, -len * 0.55); ctx.lineTo(-wid / 2 - 1.5, -len * 0.8); ctx.lineTo(0, -len - 4); ctx.lineTo(wid / 2, -len * 0.7); ctx.lineTo(wid / 2, -2); } // jagged fang
  else { ctx.moveTo(-wid / 2, -2); ctx.lineTo(-wid / 2, -len); ctx.lineTo(0, -len - (line === 1 ? 2 : 4)); ctx.lineTo(wid / 2, -len); ctx.lineTo(wid / 2, -2); }
  ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = L.edge; ctx.globalAlpha = 0.7; ctx.fillRect(-0.4, -len + 1, 0.9, len - 4); ctx.globalAlpha = 1;
  if (line === 5) { ctx.strokeStyle = '#d0fbff'; ctx.lineWidth = 0.8; ctx.beginPath(); for (let i = 0; i < 4; i++) ctx.arc(0, -5 - i * 4, 1.5, 0, Math.PI); ctx.stroke(); }
  // guard + grip
  const guardCol = line >= 6 ? '#e8b030' : line === 7 ? '#3a1a1a' : line >= 3 ? '#c0c8e0' : '#b08030';
  ctx.fillStyle = guardCol;
  if (line === 6) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 1.8 : 4; ctx.lineTo(Math.cos(a) * r, -2 + Math.sin(a) * r); } ctx.fill(); }
  else ctx.fillRect(-(line >= 3 ? 5 : 4), -3, line >= 3 ? 10 : 8, line === 7 ? 4 : 3);
  ctx.fillStyle = line === 7 ? '#2a1010' : '#6a4022'; ctx.fillRect(-1.2, 0, 2.4, 5);
  if (line >= 3) ellipse(ctx, 0, 6, 1.8, 1.8, L.blade);
}
// a short dagger pointing up from the hand (0,0)
function drawDagger(ctx, line, crit, small = 1) {
  const L = WLINE[line] || WLINE[2], len = (9 + Math.min(7, line) * 0.7) * small;
  if (L.glow) { ctx.shadowColor = `rgba(${L.glow},.9)`; ctx.shadowBlur = 5; }
  ctx.fillStyle = crit ? '#fff2c0' : L.blade;
  ctx.beginPath(); ctx.moveTo(-1.6 * small, -2); ctx.lineTo(0, -2 - len); ctx.lineTo(1.6 * small, -2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = L.edge; ctx.beginPath(); ctx.moveTo(0, -2.5); ctx.lineTo(0, -1.5 - len); ctx.lineTo(1.2 * small, -2.5); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = line >= 6 ? '#e8b030' : '#5a3a4a'; ctx.fillRect(-3 * small, -2.6, 6 * small, 1.6); // guard
  ctx.fillStyle = '#2a1a2a'; ctx.fillRect(-1 * small, -1, 2 * small, 4.5);                     // grip
}
function drawMaceHead(ctx, line, plus, glowP, t) {
  const L = WLINE[line] || WLINE[1];
  plusGlow(ctx, plus, t, 0, -18, 16);
  ctx.fillStyle = line >= 6 ? '#e8b030' : line === 7 ? '#5a2020' : '#d9a836';
  ctx.fillRect(-1.5, -16, 3, 20);
  if (glowP) { ctx.shadowColor = '#fff0a0'; ctx.shadowBlur = 14 * glowP; }
  const head = line <= 1 ? '#ffe9a0' : L.blade;
  if (line >= 3) { // flanged head
    ctx.fillStyle = head;
    ctx.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 4 : 6.5; ctx.lineTo(Math.cos(a) * r, -18 + Math.sin(a) * r); } ctx.fill();
  } else ellipse(ctx, 0, -18, 5, 5, head);
  ctx.fillStyle = line >= 3 ? '#fff' : '#d9a836'; ctx.fillRect(-0.8, -22, 1.6, 8); ctx.fillRect(-4, -18.8, 8, 1.6);
  ctx.shadowBlur = 0;
}
// New job outfits (owner picks one per job): variant 1 and 2 dress the torso over the base tunic.
// Torso: shoulders y -24 (x ±7) to hips y -6 (x ±9); legs below.
function jobWear(ctx, job, v, body, trim, t, bk) { // bk: seen from behind (front-only details left out)
  const poly = (pts, c) => { ctx.fillStyle = c; ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill(); };
  // the shared cut of the first look (after the reference sheets): tunic, hem, V collar, round shoulder guards, belt
  const tunic = (hem, hemCol, collar, len = -6, flare = 8.8) => {
    poly([[-flare, len], [flare, len], [7, -24], [-7, -24]], body);
    poly([[-flare, len], [flare, len], [flare - 0.2, len - 2.2], [-flare + 0.2, len - 2.2]], hemCol);
    if (!bk) { poly([[-3.4, -24], [3.4, -24], [0, -17.6]], collar); ctx.strokeStyle = hem; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(-3.9, -24); ctx.lineTo(0, -17); ctx.lineTo(3.9, -24); ctx.stroke(); }
    for (const sd of [-1, 1]) { ctx.fillStyle = shade(body, 1.1); ctx.beginPath(); ctx.ellipse(sd * 7.8, -22.2, 4.5, 3.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.ellipse(sd * 7.8 - 1.3, -23.6, 1.7, 0.9, -0.4, 0, Math.PI * 2); ctx.fill(); }
  };
  const belt = (buckle) => { ctx.fillStyle = '#975031'; ctx.fillRect(-8.7, -12.8, 17.4, 2.7);
    if (!bk) { ctx.fillStyle = buckle; ctx.fillRect(-1.8, -13.2, 3.6, 3.5); ctx.fillStyle = '#975031'; ctx.fillRect(-0.7, -12.1, 1.4, 1.3); } };
  const strap = () => { ctx.strokeStyle = '#7a3f2a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(bk ? 6.6 : -6.6, -23.5); ctx.lineTo(bk ? -7.6 : 7.6, -12.5); ctx.stroke(); };
  if (job === 'swordsman' && v === 1) { // squire: red tunic, round shoulder guards, gold V collar, belt and hem
    tunic(trim, trim, '#fff2d3'); belt(trim);
  } else if (job === 'swordsman' && v === 2) { // wanderer: crossed robe, wide sash, split hem
    poly([[-9.5, -4], [9.5, -4], [7.4, -24], [-7.4, -24]], '#f0e8d8');
    poly([[-7.4, -24], [-2, -24], [4, -12], [-1, -12]], shade(body, 0.75)); poly([[7.4, -24], [2, -24], [-1, -15], [3, -15]], body);
    ctx.fillStyle = trim; ctx.fillRect(-9, -13.5, 18, 3.6); ctx.fillStyle = shade(trim, 0.7); ctx.fillRect(4, -13.5, 2, 6);
    poly([[-9.5, -4], [-1, -4], [-1, -10], [-9, -10]], '#3a3448'); poly([[1, -4], [9.5, -4], [9, -10], [1, -10]], '#3a3448');
  } else if (job === 'archer' && v === 1) { // ranger: green tunic, quiver strap, belt, cream collar
    tunic('#f3d9a0', shade(body, 0.7), '#fff2d3'); strap(); belt('#f3d9a0');
  } else if (job === 'archer' && v === 2) { // scout: laced bodice, leaf skirt, bracer
    poly([[-8, -10], [8, -10], [6.6, -24], [-6.6, -24]], '#e8dcc0');
    poly([[-5.6, -21], [5.6, -21], [6.6, -10], [-6.6, -10]], shade(body, 0.85));
    ctx.strokeStyle = '#f0e6c8'; ctx.lineWidth = 0.7; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-2, -19 + i * 2.4); ctx.lineTo(2, -18 + i * 2.4); ctx.moveTo(2, -19 + i * 2.4); ctx.lineTo(-2, -18 + i * 2.4); ctx.stroke(); }
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? body : shade(body, 1.2); ctx.beginPath(); ctx.ellipse(-8 + i * 3.2, -6, 2.2, 4.6, (i - 2.5) * 0.12, 0, Math.PI * 2); ctx.fill(); }
  } else if (job === 'mage' && v === 1) { // apprentice: short flared robe, gold hem and collar, a gold diamond on the skirt
    tunic(trim, trim, shade(body, 0.6), -3.5, 10.2); belt(trim);
    if (!bk) poly([[0, -10], [1.9, -7.6], [0, -5.2], [-1.9, -7.6]], trim);
  } else if (job === 'mage' && v === 2) { // witch dress: high collar capelet, bow, layered skirt
    poly([[-10.5, -3], [10.5, -3], [7, -13], [-7, -13]], shade(body, 0.85)); poly([[-9, -6], [9, -6], [6.4, -13], [-6.4, -13]], body);
    for (let i = 0; i < 7; i++) { ctx.fillStyle = shade(body, 0.7); ctx.beginPath(); ctx.arc(-9 + i * 3, -3, 1.6, 0, Math.PI); ctx.fill(); }
    poly([[-9.5, -17], [9.5, -17], [7.4, -25], [-7.4, -25]], '#2a2440');
    poly([[-4, -25], [4, -25], [3, -28], [-3, -28]], '#2a2440');
    ctx.fillStyle = '#ff6a8a'; ctx.beginPath(); ctx.moveTo(0, -20.5); ctx.lineTo(-4, -23); ctx.lineTo(-4, -18); ctx.closePath(); ctx.moveTo(0, -20.5); ctx.lineTo(4, -23); ctx.lineTo(4, -18); ctx.closePath(); ctx.fill();
    ellipse(ctx, 0, -20.5, 1.3, 1.3, '#ffd0dc');
  } else if (job === 'assassin' && v === 1) { // shadow: dark tunic, chest strap, belt, silver hem
    tunic('#c9d2e4', '#c9d2e4', shade(body, 0.6)); strap(); belt('#c9d2e4');
  } else if (job === 'assassin' && v === 2) { // night thief: short hooded jacket, pouch belt
    poly([[-8.6, -8], [8.6, -8], [7, -24], [-7, -24]], '#4a4258');
    poly([[-1.8, -24], [1.8, -24], [1.2, -8], [-1.2, -8]], '#e8dcc0');
    poly([[-8.2, -22], [8.2, -22], [6, -27.5], [-6, -27.5]], shade('#4a4258', 0.8)); // hood folded down
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(-9, -8.6, 18, 2.4);
    for (const px of [-6.5, 3.5]) { ctx.fillStyle = '#7a5232'; ctx.fillRect(px, -8, 3.6, 3.6); ctx.fillStyle = '#d0a040'; ctx.fillRect(px + 1.4, -7.4, 0.8, 0.8); }
  }
}
function drawOutfit(ctx, al, body, trim, t) {
  // base tunic in the outfit colour
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim; ctx.fillRect(-8, -12, 16, 2);
  if (!al) return;
  if (al === 1) { // cloth tunic: rope belt + collar
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(-6, -24, 12, 3);
    ctx.fillStyle = '#8a6a3a'; ctx.fillRect(-8.5, -12, 17, 2.2); ellipse(ctx, 3, -10, 1.6, 2.2, '#8a6a3a');
  } else if (al === 2) { // leather vest
    ctx.fillStyle = '#8a5a34'; ctx.beginPath(); ctx.moveTo(-8, -7); ctx.lineTo(-1.5, -7); ctx.lineTo(-1, -23); ctx.lineTo(-7, -23); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -7); ctx.lineTo(1.5, -7); ctx.lineTo(1, -23); ctx.lineTo(7, -23); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8a070'; ctx.fillRect(-7, -16, 5, 1); ctx.fillRect(2, -16, 5, 1);
    ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-8.5, -12, 17, 2.5); ctx.fillStyle = '#e8c060'; ctx.fillRect(-1.5, -12.3, 3, 3);
  } else if (al === 3) { // guardian coat: long blue coat with tails and gold buttons
    ctx.fillStyle = '#3a5ab0'; ctx.beginPath(); ctx.moveTo(-10, -1); ctx.lineTo(-1, -5); ctx.lineTo(1, -5); ctx.lineTo(10, -1); ctx.lineTo(8, -24); ctx.lineTo(-8, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8c060'; for (let i = 0; i < 3; i++) ellipse(ctx, 0, -20 + i * 4.5, 1, 1, '#e8c060');
    ctx.fillStyle = '#e8e8f0'; ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(0, -19); ctx.lineTo(4, -24); ctx.fill();
    ellipse(ctx, -7.5, -22, 4.5, 3, '#2a4a90'); ellipse(ctx, 7.5, -22, 4.5, 3, '#2a4a90');
  } else if (al === 4) { // silver mail: plate chest and pauldrons
    const g = ctx.createLinearGradient(-8, -24, 8, -8); g.addColorStop(0, '#f4f8ff'); g.addColorStop(0.5, '#a8b4c8'); g.addColorStop(1, '#e0e8f4');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-8, -9); ctx.lineTo(8, -9); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a8aa0'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(0, -23); ctx.lineTo(0, -10); ctx.stroke();
    ellipse(ctx, -8, -22, 5, 3.5, '#c8d2e0'); ellipse(ctx, 8, -22, 5, 3.5, '#c8d2e0');
    ctx.fillStyle = '#6a7890'; ctx.fillRect(-8.5, -11, 17, 2);
  } else if (al === 5) { // tidal mail: teal scales
    ctx.fillStyle = '#2a9aa8'; ctx.beginPath(); ctx.moveTo(-8.5, -7); ctx.lineTo(8.5, -7); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,255,255,.6)'; ctx.lineWidth = 0.7;
    for (let r = 0; r < 4; r++) for (let c = -2; c <= 2; c++) { ctx.beginPath(); ctx.arc(c * 3 + (r % 2) * 1.5, -21 + r * 3.6, 1.6, 0, Math.PI); ctx.stroke(); }
    ellipse(ctx, -7.5, -22, 4.5, 3, '#5ad8e8'); ellipse(ctx, 7.5, -22, 4.5, 3, '#5ad8e8');
    ctx.fillStyle = '#e8f8ff'; ctx.fillRect(-8.5, -11, 17, 1.6);
  } else if (al === 6) { // starweave robe: night-blue robe with stars, reaches the feet
    ctx.fillStyle = '#28306a'; ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
    for (const [sx, sy] of [[-5, -18], [3, -14], [-2, -6], [6, -4], [-7, -3], [4, -21]]) {
      ctx.fillStyle = `rgba(255,240,160,${0.6 + Math.sin(t * 4 + sx) * 0.35})`; ctx.fillRect(sx - 0.7, sy - 0.7, 1.4, 1.4);
    }
    ctx.fillStyle = '#ffd36b'; ctx.fillRect(-11, -1.5, 22, 1.5); ctx.fillRect(-1, -24, 2, 22);
  } else if (al === 7) { // drakeguard: dark red plate with horns on the shoulders
    ctx.fillStyle = '#6a1a1a'; ctx.beginPath(); ctx.moveTo(-9, -7); ctx.lineTo(9, -7); ctx.lineTo(7.5, -24); ctx.lineTo(-7.5, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a82a20'; ctx.beginPath(); ctx.moveTo(-5, -22); ctx.lineTo(5, -22); ctx.lineTo(0, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a1010'; ctx.beginPath(); ctx.moveTo(-12, -21); ctx.lineTo(-7, -25); ctx.lineTo(-13, -29); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(12, -21); ctx.lineTo(7, -25); ctx.lineTo(13, -29); ctx.closePath(); ctx.fill();
    ellipse(ctx, -8, -22, 4.5, 3.2, '#8a2a20'); ellipse(ctx, 8, -22, 4.5, 3.2, '#8a2a20');
    ctx.fillStyle = `rgba(255,140,60,${0.5 + Math.sin(t * 5) * 0.3})`; ellipse(ctx, 0, -17, 1.6, 1.6, ctx.fillStyle);
  }
}
function drawHair(ctx, style, hair, t) {
  ctx.fillStyle = hair;
  if (style === 1) { // spiky
    ctx.beginPath(); ctx.moveTo(-14, -36);
    for (let i = 0; i <= 7; i++) { const a = Math.PI + (i / 7) * Math.PI, r = i % 2 ? 13 : 19; ctx.lineTo(Math.cos(a) * r, -40 + Math.sin(a) * r * 0.85); }
    ctx.lineTo(14, -36); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-10, -36, 4, 7, 0.3, 0, Math.PI * 2); ctx.fill();
  } else if (style === 2) { // ponytail
    ctx.beginPath(); ctx.ellipse(0, -40, 14, 10, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-10, -36, 4.5, 8, 0.3, 0, Math.PI * 2); ctx.fill();
    const sw = Math.sin(t * 3) * 1.5;
    ctx.beginPath(); ctx.moveTo(-12, -42); ctx.quadraticCurveTo(-24 + sw, -36, -18 + sw, -20); ctx.quadraticCurveTo(-16, -32, -10, -38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff6a8a'; ctx.fillRect(-14, -42, 3, 3);
    ctx.fillStyle = hair;
  } else if (style === 3) { // bob
    ctx.beginPath(); ctx.ellipse(0, -39, 15.5, 12, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-11, -33, 5, 9, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(12, -33, 3, 6, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-10, -46, 22, 5);
  } else if (style === 4) { // long
    ctx.beginPath(); ctx.ellipse(0, -40, 14, 10, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, -40); ctx.quadraticCurveTo(-17, -22, -12, -14); ctx.lineTo(-5, -16); ctx.lineTo(-8, -38); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, -44); ctx.quadraticCurveTo(4, -40, 12, -34); ctx.lineTo(13, -42); ctx.closePath(); ctx.fill();
  } else if (style === 5) { // twin tails with ribbons
    ctx.beginPath(); ctx.ellipse(0, -40, 14.5, 10.5, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-8, -45); ctx.quadraticCurveTo(0, -38, 9, -36); ctx.lineTo(12, -43); ctx.closePath(); ctx.fill();
    const sw = Math.sin(t * 3) * 1.4;
    for (const sd of [-1, 1]) {
      ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(sd * 11, -44); ctx.quadraticCurveTo(sd * (24 + sw), -38, sd * (19 + sw), -18); ctx.quadraticCurveTo(sd * (16 + sw), -26, sd * 12, -38); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5a8a'; ctx.beginPath(); ctx.moveTo(sd * 12, -44); ctx.lineTo(sd * 16, -48); ctx.lineTo(sd * 16, -41); ctx.closePath(); ctx.moveTo(sd * 12, -44); ctx.lineTo(sd * 8, -48.5); ctx.lineTo(sd * 9, -41.5); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = hair;
  } else if (style === 6) { // long waves with a side part
    ctx.beginPath(); ctx.ellipse(0, -40, 14.5, 10.5, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, -47); ctx.quadraticCurveTo(-12, -42, -13, -32); ctx.lineTo(-8, -36); ctx.quadraticCurveTo(-4, -42, 2, -44); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, -47); ctx.quadraticCurveTo(8, -45, 13, -36); ctx.lineTo(9, -40); ctx.closePath(); ctx.fill();
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 13.5, -40);
      for (let i = 1; i <= 4; i++) ctx.quadraticCurveTo(sd * (16 + (i % 2 ? 2.5 : -1)), -40 + i * 6 - 3, sd * (14 + (i % 2 ? 0 : 1.5)), -40 + i * 6);
      ctx.lineTo(sd * 8, -18); ctx.lineTo(sd * 9, -38); ctx.closePath(); ctx.fill(); }
  } else if (style === 7) { // messy shag
    ctx.beginPath(); ctx.ellipse(0, -40, 15, 11, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, -38);
    const tips = [[-12, -31], [-9, -37], [-6, -32], [-3, -38], [0, -33], [3, -38], [6, -32], [9, -37], [12, -31]];
    for (const [px, py] of tips) ctx.lineTo(px, py); ctx.lineTo(14, -38); ctx.lineTo(14, -44); ctx.lineTo(-14, -44); ctx.closePath(); ctx.fill();
    for (const [px, ang] of [[-8, -0.5], [2, 0.2], [9, 0.7]]) { ctx.beginPath(); ctx.ellipse(px, -50, 2.4, 4.5, ang, 0, Math.PI * 2); ctx.fill(); }
  } else if (style === 8) { // top bun with a hairpin
    ctx.beginPath(); ctx.ellipse(0, -40, 14, 10, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-10, -36, 4.5, 8, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, -36, 4, 7, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -52, 6.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d8b050'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-9, -50); ctx.lineTo(8, -56); ctx.stroke(); ellipse(ctx, 8.5, -56.2, 1.3, 1.3, '#ff6a8a');
  } else { // classic: tousled, with a jagged fringe and tufts at the sides
    ctx.beginPath(); ctx.ellipse(0, -40, 14.6, 10.6, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14.6, -41);
    for (const [px, py] of [[-13.6, -33], [-10.6, -39.6], [-7.4, -36.4], [-4, -40.6], [-0.4, -37], [3, -40.8], [6.4, -36.6], [9.8, -39.8], [13.4, -33]]) ctx.lineTo(px, py);
    ctx.lineTo(14.6, -41); ctx.lineTo(12, -46); ctx.lineTo(-12, -46); ctx.closePath(); ctx.fill();
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 12.5, -45.5); ctx.lineTo(sd * 18, -39.5); ctx.lineTo(sd * 14.6, -39.8); ctx.lineTo(sd * 16.8, -34.5); ctx.lineTo(sd * 12.5, -36); ctx.closePath(); ctx.fill(); }
    ctx.strokeStyle = shade(hair, 1.3); ctx.lineWidth = 0.9; ctx.lineCap = 'round'; // lighter strands in the fringe
    ctx.beginPath(); ctx.moveTo(-6, -45.5); ctx.lineTo(-7.6, -40); ctx.moveTo(5, -46); ctx.lineTo(6.6, -40.5); ctx.stroke(); ctx.lineCap = 'butt';
  }
  // a soft shine across the top of the hair, and a darker strand line, for a cleaner anime look
  ctx.strokeStyle = 'rgba(255,255,255,.38)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(-1, -41.5, 8.5, 4.2, 0, Math.PI * 1.12, Math.PI * 1.62); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(-1, -41.5, 8.5, 4.2, 0, Math.PI * 1.7, Math.PI * 1.82); ctx.stroke();
  ctx.strokeStyle = shade(hair, 0.7); ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(2, -48); ctx.quadraticCurveTo(5, -43, 3, -38); ctx.stroke();
  ctx.lineCap = 'butt';
}

// ---------------------------------------------------------------- attack poses
// o.atk = { p: 0..1 progress, c: critical move, n: combo step }. Returns how the body and weapon move.
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const eOut = (v) => 1 - (1 - v) ** 3;
const eIn = (v) => v * v;
const sm = (v) => v * v * (3 - 2 * v); // smoothstep
const eBack = (v) => 1 + 2.4 * (v - 1) ** 3 + 1.4 * (v - 1) ** 2; // overshoots a little, then settles
const lerp = (a, b, v) => a + (b - a) * v;
export const ATK_RELEASE = { archer: 0.55, mage: 0.42, cleric: 0.5, swordsman: 0.45, assassin: 0.4 }; // when the hit / shot lands
// New look: the hit lands within about 0.1 s (an early release) and an attack shows a fixed number
// of key frames, like hand-drawn animation: daggers 5, swords and bows 8, staves 10, criticals 14.
export const ATK_RELEASE_NL = { swordsman: 0.3, archer: 0.33, mage: 0.33, assassin: 0.28, cleric: 0.32 };
const ATK_KEYS = { assassin: 5, swordsman: 8, archer: 8, mage: 10, cleric: 10 };
export function attackPose(job, a) {
  if (a && NEWLOOK && !a.raw) {
    const n = a.c ? 14 : ATK_KEYS[job] || 8;
    let p = Math.min(n - 1, Math.floor(clamp01(a.p) * n)) / (n - 1);
    if (!a.c) { // move the old strike point earlier: wind-up squeezed, recovery stretched
      const o = ATK_RELEASE[job] || 0.45, r = ATK_RELEASE_NL[job] || 0.3;
      p = p < r ? p / r * o : o + (p - r) / (1 - r) * (1 - o);
    }
    a = { ...a, p, raw: 1 };
  }
  const P = { lean: 0, lift: 0, wa: 0, wx: 0, wy: 0, pull: 0, glow: 0, arm: 0, trail: 0, step: 0, sq: 0, spin: 0 };
  if (!a) return P;
  const p = clamp01(a.p), back = sm(seg(p, 0.66, 1)), keep = 1 - back;
  if (job === 'swordsman') {
    if (a.c) { // Rising Cross: leap, full spin of the blade, slam down
      const up = seg(p, 0, 0.45), spin = eOut(seg(p, 0.08, 0.6)), slam = eIn(seg(p, 0.45, 0.62));
      P.lift = Math.sin(up * Math.PI * 0.5) * (NEWLOOK ? 38 : 18) * (1 - slam) * keep;
      if (NEWLOOK) P.spin = -Math.PI * 2 * sm(seg(p, 0.1, 0.44)); // a front flip at the top of the leap
      P.wa = (-1.4 * seg(p, 0, 0.08) + spin * Math.PI * 2 + slam * 1.9) * keep;
      P.lean = (0.12 * spin + 0.18 * slam) * keep; P.wx = 6 * slam * keep; P.trail = 1;
      P.sq = (-0.09 * (1 - sm(seg(p, 0, 0.1))) * seg(p, 0, 0.04) + 0.06 * Math.sin(up * Math.PI) * (1 - slam) - 0.1 * Math.sin(seg(p, 0.6, 0.78) * Math.PI)) * keep; // crouch, stretch in the air, squash on landing
    } else {
      // anticipation (crouch, blade drawn back) → a fast strike that overshoots → a held follow-through → ease home
      const wind = sm(seg(p, 0, 0.3)), hit = eBack(seg(p, 0.3, 0.5)), fol = sm(seg(p, 0.5, 0.66));
      const step = a.n % 3; P.sw = step === 1 ? -1 : 1;
      if (step === 0) { P.wa = lerp(lerp(0, -0.9, wind), 2.3 + 0.15 * fol, hit) * keep; P.wy = (-5 * wind * (1 - hit) + 1.5 * hit) * keep; }
      else if (step === 1) { P.wa = lerp(lerp(0, 2.5, wind), -0.45 - 0.1 * fol, hit) * keep; P.wy = (-2 * wind - 3 * hit) * keep; }
      else { P.wa = lerp(lerp(0, 0.6, wind), 1.6, hit) * keep; P.wx = lerp(-5 * wind, 9, hit) * keep; P.wy = (3 * wind - 1 * hit) * keep; }
      P.wx += (step === 2 ? 0 : 3.5 * hit) * keep;
      P.lean = (-0.1 * wind * (1 - hit) + (step === 2 ? 0.24 : 0.18) * hit - 0.04 * fol) * keep;
      P.step = (-1.5 * wind + 5 * hit) * keep;                 // a lunge into the swing
      P.sq = (-0.07 * wind * (1 - hit) + 0.05 * hit * (1 - fol)) * keep; // squash while winding, stretch on the hit
      P.lift = 1.5 * Math.sin(seg(p, 0.3, 0.6) * Math.PI) * keep;
      P.trail = hit > 0.02 && fol < 0.6 ? 1 : 0;
    }
  } else if (job === 'archer') {
    const rel = a.c ? 0.6 : ATK_RELEASE.archer;
    const draw = eOut(seg(p, 0.05, rel)), after = seg(p, rel, rel + 0.12);
    P.pull = draw * (1 - after) * (a.c ? 1.35 : 1);
    P.wa = -0.12 * draw * keep - (a.n % 2 ? 0.1 : 0) * keep;
    P.lean = (-0.07 * draw + 0.1 * after * (1 - back)) * (a.c ? 1.8 : 1) * (p < rel ? 1 : keep);
    if (a.c) { P.lift = Math.sin(seg(p, 0, 0.5) * Math.PI) * (NEWLOOK ? 26 : 8); P.glow = draw; if (NEWLOOK) { P.spin = Math.PI * 2 * sm(seg(p, 0.02, 0.4)); P.step = -8 * Math.sin(seg(p, 0, 0.55) * Math.PI); } } // a back flip, shot from the air
    P.wx = -3 * after * keep;
    P.sq = (-0.04 * draw * (1 - after) + 0.04 * Math.sin(after * Math.PI)) * (p < rel ? 1 : keep); // brace, then a recoil
    P.step = (-1.2 * draw * (1 - after) - 2.5 * Math.sin(after * Math.PI)) * (p < rel ? 1 : keep);
  } else if (job === 'mage') {
    if (a.c) { // staff raised and twirled over the head, then a forward blast
      const raise = eOut(seg(p, 0, 0.35)), blast = eOut(seg(p, 0.45, 0.6));
      P.wa = (lerp(0, -0.6, raise) + Math.sin(seg(p, 0.1, 0.45) * Math.PI * 2) * 0.5 * raise + blast * 1.9) * keep;
      P.wy = -10 * raise * (1 - blast) * keep; P.lift = (NEWLOOK ? 18 : 6) * raise * keep; P.glow = 2.2 * raise * keep; P.lean = 0.14 * blast * keep;
    } else {
      const wind = sm(seg(p, 0, 0.32)), push = eBack(seg(p, 0.32, ATK_RELEASE.mage + 0.08));
      P.wa = lerp(lerp(0, -0.7, wind), 1.25, push) * keep; P.wx = 7 * push * keep; P.wy = -3 * wind * (1 - push) * keep;
      P.glow = (wind + push) * keep; P.lean = (0.13 * push - 0.07 * wind) * keep;
      P.sq = (0.05 * wind * (1 - push) - 0.03 * push) * keep; P.step = (-1 * wind + 3 * push) * keep; // rise while charging, plant on the cast
    }
  } else if (job === 'assassin') { // quick alternating stabs; on a critical, a dash and a spinning slash
    if (a.c) {
      const dash = eOut(seg(p, 0, 0.3)), spin = eOut(seg(p, 0.25, 0.65));
      P.wx = (10 * dash - 4 * spin) * keep; P.lean = (0.3 * dash * (1 - spin) + 0.1 * spin) * keep; P.lift = (NEWLOOK ? 24 : 5) * Math.sin(spin * Math.PI) * keep; if (NEWLOOK) P.spin = -Math.PI * 2 * spin;
      P.wa = (spin * Math.PI * 2 - 0.4 * dash) * keep; P.trail = spin > 0 && spin < 1 ? 1 : 0; P.glow = dash * keep;
    } else {
      const cock = sm(seg(p, 0, 0.15)), jab = eBack(seg(p, 0.12, ATK_RELEASE.assassin + 0.05)), back = sm(seg(p, ATK_RELEASE.assassin + 0.1, 0.9));
      const side = a.n % 2, out = jab * (1 - back);
      P.wx = ((side ? 4 : 9) * out - 3 * cock * (1 - jab)) * keep; P.wy = (side ? -5 : 1) * out * keep;
      P.wa = ((side ? -0.6 : 1.45) * out - 0.3 * cock * (1 - jab)) * keep; P.lean = (0.16 * out - 0.06 * cock * (1 - jab)) * keep;
      P.step = (4 * out - 1 * cock * (1 - jab)) * keep; P.sq = (-0.05 * cock * (1 - jab) + 0.04 * out) * keep;
      P.off = side; P.trail = jab > 0.3 && back < 0.4 ? 1 : 0;
    }
  } else { // cleric (NPCs only now): mace smash / jumping slam on critical
    if (a.c) {
      const up = eOut(seg(p, 0, 0.4)), slam = eIn(seg(p, 0.4, 0.55));
      P.lift = (20 * up) * (1 - slam) * keep; P.wa = lerp(lerp(0, -2.6, up), 2.1, slam) * keep;
      P.lean = (-0.12 * up * (1 - slam) + 0.24 * slam) * keep; P.wx = 5 * slam * keep; P.glow = up * keep; P.trail = 1;
    } else {
      const wind = eOut(seg(p, 0, 0.32)), hit = eOut(seg(p, 0.32, 0.52));
      const side = a.n % 2;
      P.wa = (side ? lerp(lerp(0, 1.4, wind), -1.2, hit) : lerp(lerp(0, -2.1, wind), 1.9, hit)) * keep;
      P.lean = (0.18 * hit - 0.08 * wind) * keep; P.wx = 3 * hit * keep; P.trail = hit > 0 && hit < 1 ? 1 : 0;
    }
  }
  return P;
}

// Chibi character, feet at (x, y).
// ---------------------------------------------------------------- outlined, cel-shaded characters
// The character is drawn once into a small off-screen canvas, then given a dark-brown outline and a
// soft light-from-the-top-left shading in one go. Every outfit, weapon and hat gets the same clean
// cartoon edge for free, and nothing has to be redrawn piece by piece.
const OUT_W = 136, OUT_H = 116, OUT_X = 68, OUT_Y = 100, OUTLINE = '#3a2418';
let outA = null, outB = null, outC = null, outG = null, outGW = 0;
const outCanvas = () => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(8, 8) : document.createElement('canvas'));
// the plain drawing stays available for slow devices: '0' off, '1' always on, nothing = on until the game runs slow
const outlinePref = () => { try { return localStorage.getItem('lt.outline'); } catch { return null; } };
export let charOutline = outlinePref() !== '0';
export function setCharOutline(on, save = false) { charOutline = !!on; if (save) try { localStorage.setItem('lt.outline', on ? '1' : '0'); } catch {} }
export function charOutlineAuto() { return outlinePref() == null; }
// effects round the figure: sweat and a red flicker near death, landing dust on a critical leap,
// and after a fall a soul wisp that rises and fades
function lifeFx(ctx, x, y, o, t) {
  ctx.save();
  if (o.low != null && !o.dead && o.low < 0.3) {
    const k = 1 - o.low / 0.3;
    for (let i = 0; i < 2; i++) { // sweat drops slide off the head
      const ph = (t * 0.9 + i * 0.5 + (o.seed || 0)) % 1, sd = i ? 1 : -1;
      ctx.globalAlpha = k * (1 - ph) * 0.9; ctx.fillStyle = '#9fdcff';
      ctx.beginPath(); ctx.ellipse(x + sd * (12 + ph * 4), y - 50 + ph * 14, 1.6, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (o.low < 0.12) { ctx.globalAlpha = (0.5 + 0.5 * Math.sin(t * 9)) * 0.8; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💢', x + 13, y - 62); }
  }
  const a = o.atk;
  if (a && a.c) { // a critical leap lands: a shock ring and dust
    const land = { swordsman: 0.6, archer: 0.5, assassin: 0.66, mage: 0.45 }[o.job] ?? 0.6, k = (a.p - land) / 0.3;
    if (k > 0 && k < 1) {
      ctx.globalAlpha = (1 - k) * 0.8; ctx.strokeStyle = o.job === 'swordsman' ? '#ffd56a' : '#ffffff'; ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.ellipse(x, y, 10 + 34 * k, 4 + 13 * k, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(200,180,150,.8)';
      for (let i = 0; i < 6; i++) { const ang = i / 6 * Math.PI * 2 + 0.3, r = 8 + 26 * Math.sqrt(k); ctx.globalAlpha = (1 - k) * 0.6;
        ctx.beginPath(); ctx.arc(x + Math.cos(ang) * r, y + Math.sin(ang) * r * 0.4 - 6 * k, 3 + 4 * k, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  if (o.dead && o.deadAge != null) {
    const da = o.deadAge;
    if (da > 0.95 && da < 1.5) { // dust where the body hits the ground
      const k = (da - 0.95) / 0.55; ctx.fillStyle = 'rgba(190,170,140,.7)';
      for (let i = 0; i < 5; i++) { ctx.globalAlpha = (1 - k) * 0.7; ctx.beginPath(); ctx.arc(x + (i - 2) * 7 * (0.6 + k), y - 2 - 5 * k * (i % 2 + 1), 2.5 + 3 * k, 0, Math.PI * 2); ctx.fill(); }
    }
    if (da > 1.2 && da < 4.2) { // a little soul rises and fades
      const k = (da - 1.2) / 3, sx = x + Math.sin(k * 9) * 4, sy = y - 20 - 46 * k;
      ctx.globalAlpha = Math.min(1, k * 5) * (1 - k);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 10); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(190,225,255,.8)'); g.addColorStop(1, 'rgba(160,200,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(200,230,255,.7)'; ctx.beginPath(); ctx.moveTo(sx - 4, sy + 2); ctx.quadraticCurveTo(sx - Math.sin(t * 6) * 5, sy + 10, sx + Math.sin(t * 6) * 3, sy + 16); ctx.quadraticCurveTo(sx + 2, sy + 8, sx + 4, sy + 2); ctx.fill();
    }
  }
  ctx.restore();
}
// hard light: the figure's own silhouette, nudged, cuts a shadow band and a lit rim out of itself
function celFinish(ctx, x, y, W, H, sc, a, b, c) {
  if (!outD) outD = outCanvas();
  if (outD.width !== W || outD.height !== H) { outD.width = W; outD.height = H; }
  const e = outD.getContext('2d');
  a.setTransform(1, 0, 0, 1, 0, 0);
  const band = (col, dx, dy) => {
    e.globalCompositeOperation = 'copy'; e.drawImage(outA, 0, 0);
    e.globalCompositeOperation = 'source-in'; e.fillStyle = col; e.fillRect(0, 0, W, H);
    e.globalCompositeOperation = 'destination-out'; e.drawImage(outA, dx, dy);
    a.globalCompositeOperation = 'source-atop'; a.drawImage(outD, 0, 0);
  };
  const s = Math.max(2, Math.round(3.2 * sc));
  band('rgba(74,40,30,.24)', -s, -s);                                       // shadow on the far side
  band('rgba(255,248,228,.30)', Math.round(s * 0.6), Math.round(s * 0.6)); // lit rim toward the light
  a.globalCompositeOperation = 'source-over';
  b.globalCompositeOperation = 'copy'; b.drawImage(outA, 0, 0);
  b.globalCompositeOperation = 'source-in'; b.fillStyle = CEL_LINE; b.fillRect(0, 0, W, H);
  const d = Math.max(1, 1.3 * sc), k = d * 0.72; // a clean thin line: the silhouette nudged eight ways
  c.globalCompositeOperation = 'copy'; c.drawImage(outB, -d, 0); c.globalCompositeOperation = 'source-over';
  for (const [dx, dy] of [[d, 0], [0, -d], [0, d], [k, k], [-k, k], [k, -k], [-k, -k]]) c.drawImage(outB, dx, dy);
  c.drawImage(outA, 0, 0);
  ctx.drawImage(outC, x - OUT_X, y - OUT_Y, W / sc, H / sc);
}
const figCache = new Map();
function figTrim(t) { for (const [k, e] of figCache) if (t - e.used > 2 || t < e.used) { e.cv.width = e.cv.height = 0; figCache.delete(k); } if (figCache.size > 70) figCache.clear(); }
export function drawChar(ctx, x, y, o, t) {
  if (!charOutline || typeof document === 'undefined') return drawCharRaw(ctx, x, y, o, t);
  // ground shadow and aura stay on the main canvas, under the outline
  ellipse(ctx, x, y, 13, 5, 'rgba(0,0,0,.25)');
  const bf = o.bf == null ? (o.aura ? 8 : 0) : o.bf;
  if (bf) buffBack(ctx, x, y, bf, t, o.seed || 0);
  if (o.burst != null && o.burst < 1) buffBurst(ctx, x, y, o.burst, o.burstBits || bf);
  if (NEWLOOK && o.low != null && !o.dead && o.low < 0.3) { // nearly out of HP: a red pulse on the ground
    const k = 1 - o.low / 0.3, pu = 0.5 + 0.5 * Math.sin(t * 7);
    ctx.save(); ctx.globalAlpha = (0.25 + 0.35 * pu) * k; ctx.strokeStyle = '#ff3048'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 15 + 4 * pu, 6 + 1.5 * pu, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  // render at the screen's real resolution (capped at 2x: sharper than that costs more than it shows)
  const m = ctx.getTransform(), sc = Math.min(4, Math.max(1, Math.hypot(m.a, m.b))); // big close-ups (podium, cards) stay sharp
  const W = Math.ceil(OUT_W * sc), H = Math.ceil(OUT_H * sc);
  // The outlined figure costs many passes. In the world each character keeps its finished picture and redraws
  // it a limited number of times a second (o.cf = how old it may get, in seconds); between redraws only its
  // place on the screen changes, so walking stays smooth while the drawing work drops several times over.
  const ce = NEWLOOK && o.ck != null && o.cf > 0 ? figCache.get(o.ck) : null;
  if (ce && ce.W === W && ce.H === H && ce.sig === (o.dir > 0 ? 1 : 0) + (o.dead ? 2 : 0) && t - ce.t < o.cf && t >= ce.t) {
    ce.used = t;
    ctx.drawImage(ce.cv, x - OUT_X, y - OUT_Y, W / sc, H / sc);
    if (ce.q.length) { const keep = FXM; FXM = ctx.getTransform().translate(x - OUT_X, y - OUT_Y).scale(1 / sc); for (const f of ce.q) f(ctx); FXM = keep; }
    lifeFx(ctx, x, y, o, t);
    return;
  }
  if (!outA) { outA = outCanvas(); outB = outCanvas(); outC = outCanvas(); }
  for (const c of [outA, outB, outC]) if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const a = outA.getContext('2d'), b = outB.getContext('2d'), c = outC.getContext('2d');
  a.setTransform(1, 0, 0, 1, 0, 0); a.clearRect(0, 0, W, H);
  a.setTransform(sc, 0, 0, sc, OUT_X * sc, OUT_Y * sc);
  if (NEWLOOK) { // glows and motion trails would get the thick line round them: leave them off the figure
    if (!a._noBlur) { Object.defineProperty(a, 'shadowBlur', { get: () => 0, set: () => {} }); a._noBlur = 1; }
    FXQ = []; FXM = ctx.getTransform().translate(x - OUT_X, y - OUT_Y).scale(1 / sc);
    PIXR = true; try { drawCharRaw(a, 0, 0, { ...o, _off: 1 }, t); } finally { PIXR = false; }
  } else drawCharRaw(a, 0, 0, { ...o, _off: 1 }, t);
  if (NEWLOOK) {
    celFinish(ctx, x, y, W, H, sc, a, b, c);
    const q = FXQ; FXQ = null; for (const f of q) f(ctx);
    if (o.ck != null && o.cf > 0) { // keep the finished figure for the next frames
      let e = figCache.get(o.ck);
      if (!e) { if (figCache.size > 70) figTrim(t); e = { cv: outCanvas(), q: [] }; figCache.set(o.ck, e); }
      if (e.cv.width !== W || e.cv.height !== H) { e.cv.width = W; e.cv.height = H; }
      const g = e.cv.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(outC, 0, 0);
      e.W = W; e.H = H; e.t = e.used = t; e.q = q; e.sig = (o.dir > 0 ? 1 : 0) + (o.dead ? 2 : 0);
    }
    lifeFx(ctx, x, y, o, t);
    return;
  }
  // cel shading: a light rim from the top left and a soft shadow toward the bottom right
  a.setTransform(1, 0, 0, 1, 0, 0); a.globalCompositeOperation = 'source-atop';
  if (!outG || outGW !== W) {
    outGW = W; outG = a.createLinearGradient(W * 0.2, H * 0.15, W * 0.75, H * 0.95);
    outG.addColorStop(0, 'rgba(255,250,230,.16)'); outG.addColorStop(0.45, 'rgba(255,250,230,0)'); outG.addColorStop(0.6, 'rgba(70,30,60,0)'); outG.addColorStop(1, 'rgba(70,30,60,.2)');
  }
  a.fillStyle = outG; a.fillRect(0, 0, W, H); a.globalCompositeOperation = 'source-over';
  // silhouette in the outline colour
  b.globalCompositeOperation = 'copy'; b.drawImage(outA, 0, 0);
  b.globalCompositeOperation = 'source-in'; b.fillStyle = OUTLINE; b.fillRect(0, 0, W, H);
  // outline = the silhouette nudged four ways under the character, then one copy onto the screen
  const d = Math.max(1, Math.round(1.1 * sc));
  c.globalCompositeOperation = 'copy'; c.drawImage(outB, -d, 0); c.globalCompositeOperation = 'source-over';
  c.drawImage(outB, d, 0); c.drawImage(outB, 0, -d); c.drawImage(outB, 0, d); c.drawImage(outA, 0, 0);
  ctx.drawImage(outC, x - OUT_X, y - OUT_Y, W / sc, H / sc);
}
// The new look (owner's pick "B"): a bold dark line round the figure and hard two-tone light,
// a lit rim on the top-left edges and a shadow band on the bottom-right. Off on the live site until
// the owner signs off; on with ?newlook=1 (remembered) or on the test sheet.
// In the new look the slash arcs and glows go on the main canvas over the outlined figure, in the
// figure's own coordinates (FXM maps the figure's offscreen canvas onto the screen).
let FXQ = null, FXM = null;
function fxDraw(ctx, fn) {
  if (!FXQ) { ctx.save(); fn(ctx); ctx.restore(); return; }
  const m = ctx.getTransform(); FXQ.push((c) => { c.save(); c.setTransform(FXM.multiply(m)); fn(c); c.restore(); });
}
// a crescent slash: thick in the middle, sharp tips, a bright leading edge
function slashArc(c, r, a0, a1, col, w) {
  const n = 16, pt = (a, rr) => [Math.cos(a) * rr, Math.sin(a) * rr];
  c.beginPath();
  for (let i = 0; i <= n; i++) { const k = i / n, a = a0 + (a1 - a0) * k; c.lineTo(...pt(a, r + w * 0.5 * Math.sin(Math.PI * k ** 0.7))); }
  for (let i = n; i >= 0; i--) { const k = i / n, a = a0 + (a1 - a0) * k; c.lineTo(...pt(a, r - w * 0.5 * Math.sin(Math.PI * k ** 0.7))); }
  c.closePath(); c.fillStyle = col; c.fill();
  c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.1; c.beginPath();
  for (let i = Math.floor(n * 0.35); i <= n; i++) { const k = i / n, a = a0 + (a1 - a0) * k; c.lineTo(...pt(a, r + w * 0.45 * Math.sin(Math.PI * k ** 0.7))); }
  c.stroke();
}
let PIXR = false; // true while the new look draws a figure: glows and motion trails stay off it
export const NEWLOOK = (() => { try { const q = new URLSearchParams(location.search).get('newlook'); if (q != null) localStorage.setItem('newLook', q); return /pixsheet|choices/.test(location.pathname) || localStorage.getItem('newLook') !== '0'; } catch { return true; } })(); // on for everyone (owner approved); ?newlook=0 brings back the old look
// Painted head (trial, owner is looking at it): on with ?head=1 (remembered), off with ?head=0. One sheet of five
// views (front, 3/4 front, side, 3/4 back, back; the other three are mirrors), and under it the hair alone in grey
// so the player's hair colour is tinted in code. Body, clothes and weapon stay drawn from the items.
export const PHEAD = (() => { try { const q = new URLSearchParams(location.search).get('head'); if (q != null) localStorage.setItem('paintHead', q); return localStorage.getItem('paintHead') !== '0'; } catch { return true; } })();
// Painted heads: one sheet per hair style (art/char/head<N>.webp, made by tools/bake-heads.py). Five views in a row
// (front, 3/4 front, side, 3/4 back, back); rows: the head as painted, the hair in grey, the skin in grey, an eye mask.
// Hair, skin and eye colours are laid over the painting once per colour set and kept.
const HEADS = [], HCW = 288, HCH = 256, HEAD_N = 6, headWaiters = [];
export function onHeadLoaded(fn) { headWaiters.push(fn); } // still pictures drawn before a head sheet arrived are drawn again
function headSheet(n) {
  if (!PHEAD || typeof Image === 'undefined' || !(n >= 0 && n < HEAD_N)) return null;
  const H = HEADS[n] || (HEADS[n] = { made: new Map() });
  if (!H.im) { H.im = new Image(); H.im.onload = () => { H.ok = true; figCache.clear(); for (const f of headWaiters) { try { f(n); } catch {} } }; H.im.onerror = () => { setTimeout(() => { if (!H.ok) H.im = null; }, 5000); }; H.im.src = `art/char/head${n}.webp`; }
  return H.ok ? H : null;
}
function headLook(H, hair, skin, eye) {
  if (hair === '#7a4a2a') hair = ''; if (skin === '#ffdcc0') skin = ''; if (eye === '#5a3424') eye = '';
  if (!hair && !skin && !eye) return H.im;
  const key = hair + skin + eye; let c = H.made.get(key); if (c) return c;
  if (H.made.size > 40) H.made.clear();
  const W = HCW * 5, mk = () => { const k = document.createElement('canvas'); k.width = W; k.height = HCH; return k; };
  c = mk(); const g = c.getContext('2d'); g.drawImage(H.im, 0, 0, W, HCH, 0, 0, W, HCH);
  const row = (r, x, op, a = 1) => { x.globalCompositeOperation = op; x.globalAlpha = a; x.drawImage(H.im, 0, HCH * r, W, HCH, 0, 0, W, HCH); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; };
  const grey = (r, col, lift) => { const k = mk(), x = k.getContext('2d'); row(r, x, 'source-over'); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, W, HCH); if (lift) row(r, x, 'lighter', lift); row(r, x, 'destination-in'); g.drawImage(k, 0, 0); };
  if (skin) grey(2, skin, 0);
  if (hair) grey(1, hair, 0.18);
  if (eye) { const k = mk(), x = k.getContext('2d'); row(0, x, 'source-over'); x.globalCompositeOperation = 'color'; x.fillStyle = eye; x.fillRect(0, 0, W, HCH); row(3, x, 'destination-in'); g.drawImage(k, 0, 0); }
  H.made.set(key, c); return c;
}
function drawPaintedHead(ctx, H, yaw, hair, skin, eye, hood, shut) {
  if (hood) { ctx.save(); ctx.beginPath(); ctx.ellipse(0, -36, 13.6, 13.1, 0, 0, Math.PI * 2); ctx.clip(); } // inside a hood only the face shows
  const i = Math.max(0, Math.min(4, Math.round(yaw / (Math.PI / 4)))), k = 0.19, w = HCW * k, h = HCH * k;
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = true;
  ctx.drawImage(headLook(H, hair, skin, eye), i * HCW, 0, HCW, HCH, -w / 2, -23.4 - 208 * k, w, h);
  ctx.imageSmoothingEnabled = sm;
  if (shut && i < 3) for (const [ex, ey, rx] of HEAD_EYES[i]) { // eyes closed: skin over the eye and a lash line
    ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(ex, ey, rx, 4.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a3424'; ctx.lineWidth = 0.9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(ex, ey - 1.2, rx * 0.8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); ctx.lineCap = 'butt';
  }
  if (hood) ctx.restore();
}
// Painted weapons in the hand: the bag's own item pictures stood upright (art/char/weapons.webp, tools/bake-weapons.py).
// 96 x 128 cells, 9 a row: 18 swords, 18 bows, 18 staffs, 18 daggers, in the order of the weapon lines.
const WPN = { at: { swordsman: 0, archer: 18, mage: 36, assassin: 54 } };
function weaponPic(job, line) {
  if (!PHEAD || typeof Image === 'undefined' || WPN.at[job] == null || !(line >= 1)) return null;
  if (!WPN.im) { WPN.im = new Image(); WPN.im.onload = () => { WPN.ok = true; figCache.clear(); for (const f of headWaiters) { try { f(-1); } catch {} } }; WPN.im.onerror = () => { setTimeout(() => { if (!WPN.ok) WPN.im = null; }, 5000); }; WPN.im.src = 'art/char/weapons.webp'; }
  if (!WPN.ok) return null;
  const n = WPN.at[job] + Math.min(18, line) - 1;
  return [(n % 9) * 96, Math.floor(n / 9) * 128];
}
// the cell's point (ax, ay) lands on (x, y); k = game units per sheet pixel
function drawWeaponPic(ctx, c, ax, ay, x, y, k) { const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = true; ctx.drawImage(WPN.im, c[0], c[1], 96, 128, x - ax * k, y - ay * k, 96 * k, 128 * k); ctx.imageSmoothingEnabled = sm; }
const HEAD_EYES = [[[-5.7, -33.8, 3.9], [5.7, -33.3, 3.7]], [[0.6, -34, 4.1], [8.9, -33.7, 2.5]], [[6.8, -34, 2.7]]];
const CEL_LINE = '#4a3020'; // warm dark brown ink, as on the reference sheets (docs/art/char)
let outD = null;
function drawCharRaw(ctx, x, y, o, t) {
  const race = RACE_LOOK[o.race] || RACE_LOOK.human;
  const job = JOB_LOOK[o.job] || JOB_LOOK.swordsman;
  const lk = o.look || [];
  const fc = o.fc || {};
  const skin = fc.skin || race.skin, hair = o.hair || HAIR_COLS[lk[1]] || race.hair, body = o.body || OUTFIT_COLS[lk[3]] || job.body, trim = job.trim;
  const eye = fc.eye || EYE_COLS[lk[2]] || EYE_COLS[0], hs = fc.hs ?? (lk[0] || 0);
  const fit = o.fit && FITS[o.fit]; // a fashion outfit over the whole body
  // gear looks: wl = weapon line 1..7 (falls back to the old tier number), al = armour look 1..7
  const wraw = o.wl || [0, 1, 2, 3, 5, 7][o.weapon || 0] || 0, araw = o.al || 0;
  const wline = Math.min(7, wraw), alook = Math.min(7, araw);
  const wctx = WSKIN[o.ws] ? tintCtx(ctx, WSKIN[o.ws]) : wraw > 7 ? tintCtx(ctx, GEAR_TINT[Math.min(GEAR_TINT.length - 1, wraw - 8)]) : ctx, actx = araw > 7 ? tintCtx(ctx, GEAR_TINT[Math.min(GEAR_TINT.length - 1, araw - 8)]) : ctx;
  const dir = o.dir || 1;
  // 8 directions: dir (left/right) together with fv, how much the character faces the camera:
  // 1 front, 0.5 front three-quarter, 0 side, -0.5 back three-quarter, -1 back
  const fv = o.face ?? 0, back = fv < 0, front = fv > 0.75;
  // locomotion: wk = 0..1 how much the character is walking, ph = stride phase (advances with distance)
  const wk = o.walk ? o.walk.amt : o.moving ? 1 : 0, ph = o.walk ? o.walk.ph : t * 12;
  const stride = Math.sin(ph), breathe = Math.sin(t * 2.5 + (o.seed || 0));
  const sd = NEWLOOK ? Math.max(0, 1 - Math.abs(o.face ?? 0)) : 0; // how far the body is turned side-on: 0 facing us or away, 1 a full profile
  const bob = Math.abs(Math.cos(ph)) * 2.2 * wk + breathe * 0.6 * (1 - wk);
  const hurt = o.hurt || 0; // 1 -> 0 right after being hit
  if (!o._off) { // the outlined path draws these on the main canvas itself
    ellipse(ctx, x, y, 13, 5, 'rgba(0,0,0,.25)');
    const bf = o.bf == null ? (o.aura ? 8 : 0) : o.bf;
    if (bf) buffBack(ctx, x, y, bf, t, o.seed || 0);
    if (o.burst != null && o.burst < 1) buffBurst(ctx, x, y, o.burst, o.burstBits || bf);
  }
  let kneel = 0;
  if (o.dead && NEWLOOK) { // stagger back, drop to the knees, pitch forward, a small bounce, lie still
    const f = o.fall == null ? 1 : o.fall;
    const st = sm(seg(f, 0, 0.22)), kn = sm(seg(f, 0.18, 0.48)), tp = eIn(seg(f, 0.5, 0.78)), bo = seg(f, 0.78, 1);
    const bounce = Math.sin(bo * Math.PI) * (1 - bo) * 3;
    kneel = kn * (1 - tp * 0.6);
    ctx.save(); ctx.translate(x, y - 4);
    ctx.rotate(dir * (-0.28 * st * (1 - kn) + 0.12 * kn * (1 - tp) + Math.PI / 2 * tp));
    ctx.translate(-x - dir * 3 * st * (1 - tp), -y + 4 + 5 * kn * (1 - tp) - bounce);
  } else if (o.dead) { // topple over instead of snapping flat
    const f = o.fall == null ? 1 : o.fall, e = f * f * (3 - 2 * f);
    ctx.save(); if (!PIXR) ctx.globalAlpha = 1 - 0.5 * e; ctx.translate(x, y - 6); ctx.rotate(Math.PI / 2 * dir * e + Math.sin(f * Math.PI) * -0.25 * dir); ctx.translate(-x, -y + 6 - Math.sin(f * Math.PI) * 5);
  }
  const P = attackPose(o.job, o.atk);
  // boss down: three happy hops with both arms (and the weapon) thrown up; o.cheer = 0..1
  const ch = o.cheer != null && o.cheer >= 0 && o.cheer < 1 && !o.atk ? o.cheer : null;
  const chUp = ch == null ? 0 : Math.min(1, ch * 8, (1 - ch) * 6);
  if (ch != null) {
    const hop = Math.abs(Math.sin(Math.min(1, ch / 0.85) * Math.PI * 3));
    P.lift += hop * 20 * (ch < 0.85 ? 1 : 0); P.wy -= 13 * chUp; P.wx -= 2 * chUp; P.wa -= 0.9 * chUp; P.lean += Math.sin(ch * Math.PI * 6) * 0.06;
  }
  // wounds (new look): low = how close to death, big = a heavy hit just landed, crawl when nearly dead and moving
  const low = NEWLOOK && o.low != null && !o.dead ? clamp01(1 - o.low / 0.3) : 0;
  const big = NEWLOOK && !o.dead ? clamp01(o.hurtBig || 0) : 0;
  const crawl = NEWLOOK && !o.dead && !o.atk && o.low != null && o.low < 0.1 && wk > 0.3 ? 1 : 0;
  if (low && !o.atk) { P.lean += 0.13 * low + 0.03 * Math.sin(t * 7) * low; P.sq += -0.04 * low + 0.025 * Math.sin(t * 7) * low; P.wy += 4 * low; P.wa += 0.5 * low; } // hunched, panting, blade drooping
  if (big) { const k = Math.sin(big * Math.PI * 0.5); P.lean -= 0.42 * k; P.step -= 7 * k; P.sq -= 0.09 * k; P.lift += 3 * Math.sin(big * Math.PI); }
  if (crawl) { P.lean += 0.95; P.step -= 10; P.lift -= 2; P.wy += 6; }
  const sit = o.atk || ch != null ? (kneel || 0) : Math.max(o.sit || 0, kneel || 0, big > 0.4 ? (big - 0.4) * 0.6 : 0); // 0 standing … 1 sitting on the ground, legs out in front
  ctx.save();
  ctx.translate(x - hurt * 2.5 * dir, y - bob - P.lift + sit * 6.5);
  ctx.scale(dir, 1);
  if (P.step) ctx.translate(P.step, 0);
  ctx.rotate(P.lean + 0.07 * wk - hurt * 0.22);
  if (P.sq) ctx.scale(1 - P.sq * 0.6, 1 + P.sq); // squash and stretch from the feet
  if (P.spin) { ctx.translate(0, -24); ctx.rotate(P.spin); ctx.translate(0, 24); } // flips turn round the middle of the body
  if (hurt > 0.5) ctx.filter = 'brightness(1.5) saturate(1.4)';
  const drawBackItems = () => {
  if (o.wg) { ctx.save(); drawFashWings(ctx, o.wg, t + (o.seed || 0)); ctx.restore(); return; } // fashion wings replace the cape and an outfit's own wings
  if (fit && fit.back) { ctx.save(); fit.back(ctx, t); ctx.restore(); return; } // wings or a sack replace the cape
  // wings (sylvan)
  if (o.race === 'sylvan') {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    const flap = Math.sin(t * 6) * 3;
    ctx.beginPath(); ctx.moveTo(-4, -22); ctx.quadraticCurveTo(-22, -36 - flap, -16, -14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, -22); ctx.quadraticCurveTo(-12, -38 - flap, -6, -14); ctx.closePath(); ctx.fill();
  }
  // cape for advanced / master jobs (a fashion outfit is shown instead)
  const jc = NEWLOOK && !o.fc && !!JOB_LOOK[o.job]; // player look after the reference sheets
  if ((o.tier >= 2 || jc) && !fit) {
    const sway = Math.sin(t * 3) * 1.5 + wk * (3.5 + stride * 1.5), sh = o.tier >= 2 ? 0 : 6; // the first rank's cape is short
    ctx.fillStyle = jc ? shade(body, 0.74) : CAPE_COL[o.tier];
    if (back) { // seen from behind the cape hangs straight down the back and flutters at the hem
      const f = Math.sin(t * 4) * 1.2 + wk * stride * 1.5;
      ctx.beginPath(); ctx.moveTo(-8, -25); ctx.lineTo(8, -25); ctx.lineTo(10 + f, -3 - sh);
      if (jc && o.tier >= 2) { ctx.lineTo(6.5 + f, -5); ctx.lineTo(3.4 + f, -0.6); ctx.lineTo(0, -4.4); ctx.lineTo(-3.4 + f, -0.6); ctx.lineTo(-6.5 + f, -5); ctx.lineTo(-10 + f, -3); } // pointed hem
      else ctx.quadraticCurveTo(0, -1 - sh - Math.abs(f), -10 + f, -3 - sh);
      ctx.closePath(); ctx.fill();
      if (jc) { ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(0, -18.5); ctx.lineTo(2.3, -15.5); ctx.lineTo(0, -12.5); ctx.lineTo(-2.3, -15.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = shade(body, 0.74); ctx.beginPath(); ctx.moveTo(0, -16.8); ctx.lineTo(1, -15.5); ctx.lineTo(0, -14.2); ctx.lineTo(-1, -15.5); ctx.closePath(); ctx.fill(); }
      if (!jc) { ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(-0.7, -24, 1.4, 20); }
      if (o.tier >= 3) { ctx.fillStyle = jc ? trim : '#fff4c0'; ctx.fillRect(-9 + f, -7.2, 18, 1.3); }
    } else {
      ctx.beginPath(); ctx.moveTo(-7, -24); ctx.lineTo(5, -24); ctx.lineTo(-4 - sway, -2 - sh); if (jc && o.tier >= 2) ctx.lineTo(-8.5 - sway, -5.5); ctx.lineTo(-14 - sway, -4 - sh * 0.8); ctx.closePath(); ctx.fill();
      if (o.tier >= 3) { ctx.fillStyle = jc ? trim : '#fff4c0'; ctx.fillRect(-13 - sway, -7, 9, 1.4); }
    }
  }
  };
  if (!back) drawBackItems();
  // legs
  // legs: swing from the hip, the foot lifts on the forward half of the step
  const legBase = fit ? fit.legs : body, nb = NEWLOOK && !fit, legCol = nb ? '#43415b' : shade(legBase, 0.55), fsh = SHOES[o.sh], shoe = fsh ? fsh.shoe : nb ? '#8a4a2e' : shade(legBase, 0.3);
  for (const [hipX, sgn] of [[-3.5 + 2.5 * sd, -1], [3.5 - 2.5 * sd, 1]]) { // far leg first; side-on the legs stand one behind the other
    // seen from the front or back the legs swing toward the camera: less turn, more lift
    const a = stride * sgn * 0.62 * wk * (1 - Math.abs(fv) * 0.75), lift = Math.max(0, Math.cos(ph) * sgn) * 2.6 * wk * (1 + Math.abs(fv) * 0.6);
    ctx.save(); ctx.translate(hipX + sit * sgn * 0.8, -8.5); ctx.rotate(-a - sit * (1.3 + sgn * 0.12)); // sitting: legs swing forward along the ground
    ctx.fillStyle = sgn < 0 ? (nb ? '#353450' : shade(legBase, 0.45)) : legCol; ctx.fillRect(-2.5, 0, 5, 7.5 - lift);
    ctx.fillStyle = shoe; ctx.fillRect(-2.7, 3.2 - lift * 0.5, 5.4, 4.8 - lift * 0.5); // boot shaft
    ctx.fillStyle = fsh ? fsh.cuff : nb ? trim : shade(legBase, 0.5); ctx.fillRect(-3.1, 2.6 - lift * 0.5, 6.2, fsh && fsh.fluff ? 2.4 : 1.5); // turned-down cuff
    ctx.fillStyle = shoe; ctx.beginPath(); ctx.ellipse(0.8 + 0.9 * sd - 0.8 * (1 - sd) * (NEWLOOK ? 1 : 0), 8 - lift, (nb ? 4.2 : 3.6) - 0.5 * (1 - sd) * (NEWLOOK ? 1 : 0), nb ? 2.3 : 1.9, 0, 0, Math.PI * 2); ctx.fill(); // toes forward side-on, straight at us from the front
    if (fsh && fsh.bow) { ctx.fillStyle = fsh.bow; ctx.beginPath(); ctx.arc(-0.4, 6.6 - lift, 1.1, 0, Math.PI * 2); ctx.arc(2, 6.6 - lift, 1.1, 0, Math.PI * 2); ctx.fill(); }
    if (fsh && fsh.star) { ctx.fillStyle = fsh.star; ctx.beginPath(); ctx.arc(1.4, 7.6 - lift, 0.95, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  // weapon and arms: in front of the body, or behind it when the character walks away from the camera
  const drawArms = (part = 0) => { // 0 everything, 1 the far arm alone, 2 the weapon and the near arm
  // weapon (held in the front hand, which follows it)
  const hx = 9 - (o.atk ? 0 : 2.5 * sd) + P.wx - (o.atk ? 0 : stride * (1.6 + 1.2 * sd) * wk), hy = -14 + P.wy + (o.atk ? 0 : Math.abs(stride) * 0.8 * wk + breathe * 0.4 * (1 - wk));
  const crit = o.atk && o.atk.c;
  const rctx = ctx, wpic = WSKIN[o.ws] || o.fc ? null : weaponPic(o.job, wraw); // the item's own picture, when it has one
  const over = wpic && !back && !o.atk; // a painted weapon is drawn last, over the head, so the big head does not hide it
  if (part === 3 || (part !== 1 && !over)) { const ctx = wctx; // weapons of the high zones are drawn in their zone's colours
  ctx.save();
  ctx.translate(hx, hy);
  if (o.job === 'swordsman') {
    const ang = (o.atk || !NEWLOOK ? -0.5 : wpic ? 0.8 : 0.3) + (o.swing || 0) + P.wa; // at rest the blade stands up beside the body
    if (P.trail && FXQ) { const a1 = ang - Math.PI / 2, a0 = a1 - (crit ? 2.2 : 1.5) * (P.sw || 1);
      fxDraw(ctx, (c) => slashArc(c, crit ? 22 : 19, a0, a1, crit ? 'rgba(255,205,90,.62)' : 'rgba(235,245,255,.5)', crit ? 9 : 6)); }
    else if (P.trail && !PIXR) { // motion blur arc behind the blade
      ctx.strokeStyle = crit ? 'rgba(255,215,110,.55)' : 'rgba(255,255,255,.35)'; ctx.lineWidth = crit ? 7 : 5;
      ctx.beginPath(); ctx.arc(0, 0, 18, ang - Math.PI / 2 - (crit ? 1.4 : 0.9), ang - Math.PI / 2); ctx.stroke();
    }
    ctx.rotate(ang);
    if (wpic) { plusGlow(ctx, o.wp, t, 0, -13, 20); drawWeaponPic(rctx, wpic, 48, 112, 0, 0, 0.27); } else
    drawSword(wctx, wline || 1, o.wp, crit, t);
  } else if (o.job === 'archer') {
    ctx.rotate(P.wa);
    const bowCol = wline >= 3 ? WLINE[wline].blade : wline === 2 ? '#5a3a1a' : '#8a5a2a';
    plusGlow(ctx, o.wp, t, 6, -4, 18);
    if (P.glow && !PIXR) { ctx.shadowColor = '#ffd36b'; ctx.shadowBlur = 12 * P.glow; }
    else if (wline >= 3 && WLINE[wline].glow) { ctx.shadowColor = `rgba(${WLINE[wline].glow},.8)`; ctx.shadowBlur = 5; }
    ctx.strokeStyle = bowCol; ctx.lineWidth = wline >= 4 ? 3.2 : 2.5;
    const br = wline >= 4 ? 12.5 : 11;
    if (wpic) { drawWeaponPic(rctx, wpic, 80, 64, 12, o.atk ? -4 : 1.5, 0.27); ctx.shadowBlur = 0; if (P.pull > 0.05) { const nx = 2.9 - P.pull * 11; ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(2.9, -16); ctx.lineTo(nx, -4); ctx.lineTo(2.9, 8); ctx.stroke(); } }
    else { ctx.beginPath(); ctx.arc(0, -4, br, -1.3, 1.3); ctx.stroke(); }
    if (wpic) { /* the picture has its own tips */ } else
    if (wline >= 3) { ctx.fillStyle = WLINE[wline].edge; ellipse(ctx, Math.cos(-1.3) * br, -4 + Math.sin(-1.3) * br, 1.8, 1.8, ctx.fillStyle); ellipse(ctx, Math.cos(1.3) * br, -4 + Math.sin(1.3) * br, 1.8, 1.8, ctx.fillStyle); }
    if (wline === 7 && !wpic) { ctx.fillStyle = '#2a1010'; ctx.beginPath(); ctx.moveTo(br, -4); ctx.lineTo(br + 4, -6); ctx.lineTo(br + 4, -2); ctx.fill(); }
    const nx = 2.9 - P.pull * 11; // nocking point pulled back
    if (!wpic) { ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(2.9, -14.6); ctx.lineTo(nx, -4); ctx.lineTo(2.9, 6.6); ctx.stroke(); }
    if (P.pull > 0.05) { // arrow on the string
      ctx.strokeStyle = crit ? '#ffd36b' : '#6a4a2a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(nx, -4); ctx.lineTo(nx + 17, -4); ctx.stroke();
      ctx.fillStyle = crit ? '#fff2c0' : '#ddd'; ctx.beginPath(); ctx.moveTo(nx + 20, -4); ctx.lineTo(nx + 16, -6.5); ctx.lineTo(nx + 16, -1.5); ctx.fill();
    }
    ctx.shadowBlur = 0;
  } else if (o.job === 'mage') {
    ctx.rotate(P.wa + (wpic && !o.atk ? 0.7 : 0));
    plusGlow(ctx, o.wp, t, 0, -24, 16);
    if (wpic) drawWeaponPic(rctx, wpic, 48, 100, 0, 0, 0.36); else {
    ctx.fillStyle = wline >= 6 ? '#e8b030' : wline === 7 ? '#3a1a1a' : wline >= 3 ? '#c0c8e0' : '#7a5230'; ctx.fillRect(-1.5, -22, 3, 28);
    if (wline >= 3) { ctx.strokeStyle = wline >= 6 ? '#fff0a0' : '#e8eef5'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, -24, 6.5, Math.PI * 0.15, Math.PI * 0.85, true); ctx.stroke(); }
    }
    const orb = wline >= 3 ? WLINE[wline].blade : wline === 2 ? '#5ad0ff' : '#ff8a3d';
    const r = 3.6 + wline * 0.55;
    if (P.glow && (!PIXR || FXQ)) fxDraw(ctx, (ctx) => {
      const g = ctx.createRadialGradient(0, -24, 0, 0, -24, r * (2 + P.glow * 2));
      g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.35, crit ? 'rgba(255,200,90,.7)' : 'rgba(150,190,255,.6)'); g.addColorStop(1, 'rgba(150,190,255,0)');
      if (FXQ) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45; } ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -24, r * (FXQ ? 1.6 + P.glow : 2 + P.glow * 2), 0, Math.PI * 2); ctx.fill();
    });
    if (!wpic) { ellipse(ctx, 0, -24, r, r, orb); ellipse(ctx, -1, -25, 1.5, 1.5, '#fff'); }
  } else if (o.job === 'assassin') {
    const ang = 0.35 + (o.swing || 0) + P.wa;
    if (P.trail && FXQ) { const a1 = ang - Math.PI / 2; fxDraw(ctx, (c) => slashArc(c, crit ? 17 : 14, a1 - (crit ? 2.6 : 1), a1, crit ? 'rgba(255,80,110,.6)' : 'rgba(215,195,255,.5)', crit ? 7 : 4.5)); }
    else if (P.trail && !PIXR) { ctx.strokeStyle = crit ? 'rgba(255,90,110,.6)' : 'rgba(210,190,255,.45)'; ctx.lineWidth = crit ? 6 : 3.5;
      ctx.beginPath(); ctx.arc(0, 0, 14, ang - Math.PI / 2 - (crit ? 1.6 : 0.7), ang - Math.PI / 2); ctx.stroke(); }
    if (P.glow && !PIXR) { ctx.shadowColor = '#ff4a6a'; ctx.shadowBlur = 10 * P.glow; }
    plusGlow(ctx, o.wp, t, 0, -10, 12);
    ctx.rotate(ang); if (wpic) drawWeaponPic(rctx, wpic, 48, 108, 0, 0, 0.19); else drawDagger(wctx, wline || 1, crit);
  } else {
    const ang = (o.swing || 0) + P.wa;
    if (P.trail && !PIXR) {
      ctx.strokeStyle = crit ? 'rgba(255,240,150,.6)' : 'rgba(255,250,220,.35)'; ctx.lineWidth = crit ? 8 : 5;
      ctx.beginPath(); ctx.arc(0, 0, 17, ang - Math.PI / 2 - 1, ang - Math.PI / 2); ctx.stroke();
    }
    ctx.rotate(ang);
    drawMaceHead(wctx, wline || 1, o.wp, P.glow, t);
  }
  ctx.restore(); }
  // arms: the back arm pulls the bowstring, the front hand grips the weapon
  const armSw = o.atk ? 0 : stride * (3.2 + 2.2 * sd) * wk; // free arm swings against the legs
  const sdA = o.atk || ch != null ? sd * 0.45 : sd, shX = 5.5 - 3.6 * sdA, far = -8 + 5.2 * sdA; // side-on the shoulders close up and the far arm hangs behind the body
  if (o.job === 'assassin' && part !== 2 && part !== 3) { const bx = far + P.wx * 0.3 + armSw - 2 * chUp + (P.off ? 6 * (P.wx / 4) : 0), by = -16 - Math.abs(armSw) * 0.25 - 15 * chUp + 3;
    wctx.save(); wctx.translate(bx, by); wctx.rotate(Math.PI - 0.5 - (P.off ? 0.8 : 0)); if (wpic) drawWeaponPic(rctx, wpic, 48, 108, 0, 0, 0.16); else drawDagger(wctx, wline || 1, crit, 0.85); wctx.restore(); }
  const bhx = (o.job === 'archer' ? far + (hx - 9) - P.pull * 9 : far + P.wx * 0.3 + armSw) - 2 * chUp, bhy = -16 + (o.job === 'archer' ? -P.pull * 2 : 0) - Math.abs(armSw) * 0.25 - 15 * chUp;
  // sleeves join each hand to its shoulder (the hands used to float beside the body)
  const sleeve = (sx, sy, ex, ey, c) => { ctx.strokeStyle = c; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (ex - sx) * 0.82, sy + (ey - sy) * 0.82); ctx.stroke(); ctx.lineCap = 'butt'; };
  const lth = NEWLOOK && !fit && !o.fc && o.job !== 'mage' && !!JOB_LOOK[o.job]; // leather sleeves, as on the sheets
  const sbase = lth ? '#a2573a' : fit && fit.legs ? fit.legs : body, slv = shade(sbase, 0.88);
  if (!NEWLOOK) { ellipse(ctx, bhx, bhy, 3, 4, skin); ellipse(ctx, hx - 1, hy - 1, 3, 4, skin); } else {
  if (part === 3) { ellipse(ctx, hx - 1, hy - 1, 3, 3.6, skin); return; } // the hand closes over the grip
  if (part !== 2) { sleeve(-shX, -21.5, bhx, bhy, shade(sbase, 0.74 - 0.1 * sd)); ellipse(ctx, bhx, bhy, 3, 3.6, sd > 0.4 ? shade(skin, 0.92) : skin); }
  if (part !== 1) { sleeve(shX - 2.4 * sdA, -21.5, hx - 1, hy - 1, slv); ellipse(ctx, hx - 1, hy - 1, 3, 3.6, skin); } }
  };
  const split = sd > 0.4 && !back && NEWLOOK; // side-on the far arm goes behind the body
  if (back) drawArms(); else if (split) drawArms(1);
  // body + armour
  if (sd) { ctx.save(); ctx.scale(1 - 0.24 * sd, 1); } // side-on the chest is narrower than the shoulders seen from the front
  if (fit) { ctx.save(); fit.body(ctx, t); ctx.restore(); }
  else { const al0 = alook || (o.armor >= 2 ? Math.min(7, o.armor + 1) : 0); drawOutfit(actx, al0, body, trim, t); const ov = o.ov ?? (NEWLOOK && !o.fc ? 1 : 0); if (!al0 && ov) jobWear(actx, o.job, ov, body, trim, t, back); }
  if (sd) ctx.restore();
  if (back) { // back of the tunic: a darker seam, and the wings or cape over it
    ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(-0.8, -23, 1.6, 16);
    drawBackItems();
  } else drawArms(split ? 2 : 0);
  // head (lags a little behind the body's bounce, nods when hit)
  ctx.save(); ctx.translate(wk * 0.8, Math.abs(Math.sin(ph)) * 0.9 * wk + hurt * 1.5); ctx.rotate(-0.04 * wk + hurt * 0.12);
  ctx.translate(0, -24); ctx.scale(1.1, 1.1); ctx.translate(0, 24); // chibi: the head is a little bigger than the body asks for
  // The head is a ball that turns: yaw 0 looks at the camera, PI/2 is a profile, PI the back.
  // Face and hair are two halves of that ball, so eyes, mouth and cheeks slide round it together.
  const yaw = (1 - Math.max(-1, Math.min(1, fv))) * Math.PI / 2, HR = 13, HY = -36;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const PH = o.fc ? null : headSheet(hs); // players only: townsfolk keep their own drawn faces
  if (PH) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 0, 0); ctx.clip(); } // the code head below still works out where ears and hats go, but none of it shows
  if (hs === 0) { // classic: short tousled hair behind the head, tufts pointing out
    ctx.fillStyle = shade(hair, 0.88);
    ctx.beginPath(); ctx.ellipse(0, HY - 1, HR + 2.4, 13.6, 0, Math.PI, 0);
    for (const [px, py] of [[HR + 4.2, HY + 3], [HR + 1.4, HY + 3.4], [HR + 2.6, HY + 8], [HR - 2.4, HY + 6.6], [HR - 4.4, HY + 10.4], [-HR + 4.4, HY + 10.4], [-HR + 2.4, HY + 6.6], [-HR - 2.6, HY + 8], [-HR - 1.4, HY + 3.4], [-HR - 4.2, HY + 3]]) ctx.lineTo(px, py);
    ctx.closePath(); ctx.fill();
  } else if (hs !== 1) { // fuller hair behind the head, down to the chin
    ctx.fillStyle = shade(hair, 0.88);
    ctx.beginPath(); ctx.ellipse(0, HY - 1, HR + 2.6, 14, 0, Math.PI, 0);
    ctx.quadraticCurveTo(HR + 3.4, HY + 10, HR - 0.5, HY + 12.5);
    for (let i = 1; i <= 6; i++) ctx.lineTo(HR - 0.5 - i * (2 * HR - 1) / 6, HY + (i % 2 ? 10.2 : 12.8)); // pointed strand tips
    ctx.quadraticCurveTo(-HR - 3.4, HY + 10, -HR - 2.6, HY - 1); ctx.closePath(); ctx.fill();
  }
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, HY, HR, 12.5, 0, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = yaw < 0.05 ? skin : hair; ctx.fillRect(-HR - 1, HY - 14, HR * 2 + 2, 28);
  if (yaw >= 0.05) {
    // the face is an oval that slides toward the side the character looks to and narrows as it turns away
    const w = cy >= 0 ? HR * (0.62 + 0.38 * cy) : HR * 0.62 * Math.max(0, 1 + cy * 1.6);
    if (w > 0.3) { ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse((HR - w) * sy, HY + 0.6, w, 12.4, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  // soft shading on the far side and under the chin
  const sh = ctx.createLinearGradient(-HR, 0, HR, 0);
  sh.addColorStop(0, 'rgba(90,40,60,.16)'); sh.addColorStop(0.45, 'rgba(90,40,60,0)'); sh.addColorStop(1, 'rgba(255,255,255,.08)');
  ctx.fillStyle = sh; ctx.fillRect(-HR, HY - 14, HR * 2, 28);
  ctx.restore();
  ctx.strokeStyle = shade(skin, 0.72); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.ellipse(0, HY, HR, 12.5, 0, 0, Math.PI * 2); ctx.stroke();
  // where a point of the face at angle a (from the nose) shows: its x and how much it faces us
  const onFace = (a, r = 11.2) => ({ x: r * Math.sin(yaw + a), k: Math.cos(yaw + a) });
  const blink = (Math.floor(t * 10 + (o.seed || 0)) % 40) === 0;
  if (cy > -0.35) {
    for (const a of [-0.48, 0.48]) {
      const p = onFace(a, 9.6);
      if (p.k < 0.12) continue; // this eye has turned out of sight
      const w = 2.5 * (0.35 + 0.65 * p.k);
      const es = fc.eyeS ?? o.es ?? (lk[4] === 1 ? 7 : 0);
      if (blink || es === 3) { // closed, or a happy ^^ arc
        ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath();
        if (es === 3) ctx.arc(p.x, -32.6, w * 1.05, 1.15 * Math.PI, 1.85 * Math.PI); else { ctx.moveTo(p.x - w, -34.2); ctx.lineTo(p.x + w, -34.2); }
        ctx.stroke(); ctx.lineCap = 'butt'; continue;
      }
      if (es === 6) { // cat: an almond eye with a slit pupil and a flick at the outer corner
        const out = a < 0 ? -1 : 1, W2 = w * 1.25;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(p.x - W2, -33.4); ctx.quadraticCurveTo(p.x, -38.2, p.x + W2, -34.6); ctx.quadraticCurveTo(p.x, -30.4, p.x - W2, -33.4); ctx.fill();
        ellipse(ctx, p.x, -33.8, W2 * 0.62, 3, eye); ellipse(ctx, p.x, -33.8, 0.55, 2.6, '#1a1020'); ellipse(ctx, p.x - W2 * 0.25, -35, 0.7, 0.8, '#fff');
        ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x - W2 - 0.4, -33.3); ctx.quadraticCurveTo(p.x, -38.6, p.x + W2 + 0.4, -34.8); ctx.lineTo(p.x + out * (W2 + 2), -36.4); ctx.stroke(); ctx.lineCap = 'butt'; continue;
      }
      if (es === 7) { // gentle: round iris under a soft half lid, a lower lash line
        const W2 = w * 1.15; ellipse(ctx, p.x, -33.4, W2, 3.6, '#fff'); ellipse(ctx, p.x, -33, W2 * 0.82, 3.2, shade(eye, 0.8)); ellipse(ctx, p.x, -33.2, W2 * 0.42, 1.6, shade(eye, 0.35)); ellipse(ctx, p.x - W2 * 0.3, -34, 0.8, 0.9, '#fff');
        ctx.fillStyle = skin; ctx.fillRect(p.x - W2 - 0.6, -38.6, W2 * 2 + 1.2, 3.6);
        ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x - W2, -35); ctx.quadraticCurveTo(p.x, -35.8, p.x + W2, -34.6); ctx.stroke();
        ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(p.x - W2 * 0.7, -30.2); ctx.quadraticCurveTo(p.x, -29.6, p.x + W2 * 0.7, -30.2); ctx.stroke(); ctx.lineCap = 'butt'; continue;
      }
      if (es === 4) { ellipse(ctx, p.x, -33.6, w * 0.55, 2.3, shade(eye, 0.45)); ellipse(ctx, p.x - w * 0.2, -34.4, 0.6, 0.7, '#fff'); continue; }
      const W2 = w * 1.18, ix = p.x + 0.25 * sy;
      ellipse(ctx, p.x, -33.9, W2, 4.1, '#fff');
      ellipse(ctx, ix, -33.5, W2 * 0.86, 3.75, shade(eye, 0.62)); // iris, darker at the top
      ellipse(ctx, ix, -32.6, W2 * 0.7, 2.4, eye);                 // and bright toward the bottom
      ellipse(ctx, ix, -32.3, W2 * 0.45, 1.3, shade(eye, 1.25));
      ellipse(ctx, ix, -34.1, W2 * 0.36, 1.7, shade(eye, 0.3));   // pupil
      ellipse(ctx, ix - W2 * 0.32, -35.3, Math.max(0.6, W2 * 0.34), 1.25, '#fff');
      ellipse(ctx, ix + W2 * 0.38, -32, Math.max(0.35, W2 * 0.16), 0.6, 'rgba(255,255,255,.85)');
      ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; // upper lash
      if (es !== 2) { ctx.beginPath(); ctx.ellipse(p.x, -33.9, W2 + 0.3, 4.2, 0, Math.PI * 1.06, Math.PI * 1.94); ctx.stroke(); }
      ctx.lineCap = 'butt';
      if (es === 1) { ctx.fillStyle = shade(skin, 0.93); ctx.fillRect(p.x - W2 - 0.6, -38.4, W2 * 2 + 1.2, 3.9); // heavy lids
        ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(p.x - W2 - 0.3, -34.4); ctx.lineTo(p.x + W2 + 0.3, -34.4); ctx.stroke(); }
      if (es === 5) { // sparkle: long lashes and a star glint
        ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 1; const out = a < 0 ? -1 : 1;
        ctx.beginPath(); ctx.moveTo(p.x + out * W2, -35.4); ctx.lineTo(p.x + out * (W2 + 1.8), -37); ctx.moveTo(p.x + out * W2 * 0.6, -37.4); ctx.lineTo(p.x + out * (W2 * 0.6 + 1), -39.2); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); const sx = ix + W2 * 0.3, sy2 = -32.4; ctx.moveTo(sx, sy2 - 1.6); ctx.lineTo(sx + 0.45, sy2 - 0.45); ctx.lineTo(sx + 1.6, sy2); ctx.lineTo(sx + 0.45, sy2 + 0.45); ctx.lineTo(sx, sy2 + 1.6); ctx.lineTo(sx - 0.45, sy2 + 0.45); ctx.lineTo(sx - 1.6, sy2); ctx.lineTo(sx - 0.45, sy2 - 0.45); ctx.fill();
      }
      if (es === 8) { // star pupils
        ellipse(ctx, ix, -33.5, W2 * 0.8, 3.5, eye); ctx.fillStyle = '#fff6c0'; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.8 : 2; ctx.lineTo(ix + Math.cos(an) * r, -33.6 + Math.sin(an) * r); } ctx.fill();
      }
      if (es === 2) { const inn = a < 0 ? 1 : -1; ctx.fillStyle = skin; // a sharp lid sloping down to the nose
        ctx.beginPath(); ctx.moveTo(p.x - W2 - 0.8, -38.6); ctx.lineTo(p.x + W2 + 0.8, -38.6); ctx.lineTo(p.x + inn * (W2 + 0.8), -33.6); ctx.lineTo(p.x - inn * (W2 + 0.8), -36.4); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#2a1a2a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(p.x - inn * (W2 + 0.6), -36.3); ctx.lineTo(p.x + inn * (W2 + 0.6), -33.7); ctx.stroke(); }
    }
    if (fc.brow) for (const a of [-0.48, 0.48]) { // eyebrows
      const p = onFace(a, 9.6); if (p.k < 0.12) continue;
      const w = 2.6 * (0.35 + 0.65 * p.k), inn = a < 0 ? 1 : -1, b = fc.brow;
      ctx.strokeStyle = b === 4 ? '#f4f0e8' : shade(hair, 0.55); ctx.lineCap = 'round';
      ctx.lineWidth = b === 4 ? 2.4 : b === 1 ? 1.7 : 1.3;
      const yIn = b === 2 ? -38 : b === 3 ? -40.4 : -39.4, yOut = b === 2 ? -40.4 : b === 3 ? -38.6 : -39.6;
      ctx.beginPath(); ctx.moveTo(p.x - inn * w, yOut); ctx.lineTo(p.x + inn * w, yIn); ctx.stroke(); ctx.lineCap = 'butt';
    }
    if (fc.wrinkle) for (const a of [-0.75, 0.75]) { const p = onFace(a, 10.4); if (p.k > 0.2) { ctx.strokeStyle = 'rgba(120,70,60,.45)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(p.x, -31.4, 1.6, 0.3 * Math.PI, 0.9 * Math.PI); ctx.stroke(); } }
    if (fc.freckles) for (const a of [-0.7, 0.7]) { const p = onFace(a, 10); if (p.k > 0.2) for (const [dx, dy] of [[-1.2, 0], [0.4, -0.5], [1.4, 0.4]]) ellipse(ctx, p.x + dx, -30.6 + dy, 0.45, 0.45, 'rgba(150,80,50,.7)'); }
    if (fc.scar) { const p = onFace(0.55, 10); if (p.k > 0.2) { ctx.strokeStyle = 'rgba(160,60,60,.8)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(p.x - 1.5, -37.5); ctx.lineTo(p.x + 1.2, -29.5); ctx.stroke(); } }
    if (fc.patch) { const p = onFace(0.48, 9.6); if (p.k > 0.12) { ctx.strokeStyle = '#2a1a1a'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-HR * cy, -38.5); ctx.lineTo(HR * cy, -36.5); ctx.stroke(); ellipse(ctx, p.x, -33.8, 3.4 * (0.4 + 0.6 * p.k), 3.4, '#2a1a1a'); } }
    if (fc.glasses) {
      ctx.strokeStyle = fc.glasses === 2 ? '#d0a030' : '#5a3a2a'; ctx.lineWidth = 0.9;
      const eyes = (fc.glasses === 2 ? [0.48] : [-0.48, 0.48]).map((a) => onFace(a, 9.6)).filter((p) => p.k > 0.12);
      for (const p of eyes) { ctx.beginPath(); ctx.ellipse(p.x, -33.8, 3.8 * (0.4 + 0.6 * p.k), 3.8, 0, 0, Math.PI * 2); ctx.stroke(); }
      if (eyes.length === 2) { ctx.beginPath(); ctx.moveTo(eyes[0].x + 3.6 * eyes[0].k, -34.4); ctx.lineTo(eyes[1].x - 3.6 * eyes[1].k, -34.4); ctx.stroke(); }
      if (fc.glasses === 2 && eyes[0]) { ctx.beginPath(); ctx.moveTo(eyes[0].x, -30); ctx.quadraticCurveTo(eyes[0].x + 1, -25, eyes[0].x - 1, -22); ctx.stroke(); }
    }
    if (fc.visor) { ctx.fillStyle = 'rgba(60,220,255,.35)'; ctx.fillRect(-HR * cy - 0.5, -36.4, HR * 2 * cy + 1, 4.4); ctx.fillStyle = '#7a8898'; ctx.fillRect(-HR * cy - 0.5, -37.4, HR * 2 * cy + 1, 1); }
    for (const a of [-0.85, 0.85]) { // cheeks
      const p = onFace(a, 9.4);
      if (p.k > 0.15 && fc.blush !== 0) ellipse(ctx, p.x, -29.6, 2.4 * (0.4 + 0.6 * p.k), 1.25, 'rgba(255,120,140,.42)');
    }
    const m = onFace(0, 10.6);
    if (m.k > 0.25) {
      const mo = fc.mouth ?? (o.fc || !NEWLOOK ? 0 : 2); ctx.strokeStyle = 'rgba(130,55,65,.85)'; ctx.lineWidth = 0.9; ctx.beginPath();
      if (mo === 1) { ctx.moveTo(m.x - 1.4 * m.k, -28.6); ctx.lineTo(m.x + 1.4 * m.k, -28.6); ctx.stroke(); }
      else if (mo === 2) { ctx.fillStyle = '#8a3040'; ctx.arc(m.x, -29.4, 2.1 * m.k, 0, Math.PI); ctx.closePath(); ctx.fill(); ellipse(ctx, m.x, -28.1, 1.1 * m.k, 0.5, '#ff8a9a'); }
      else if (mo === 3) { ellipse(ctx, m.x, -28.6, 0.9 * m.k, 1, '#8a3040'); }
      else if (mo === 4) { ctx.moveTo(m.x - 1.4 * m.k, -28.4); ctx.quadraticCurveTo(m.x + 0.4, -28.2, m.x + 1.6 * m.k, -29.6); ctx.stroke(); }
      else { ctx.arc(m.x, -29.6, 1.3 * m.k, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke(); }
    }
    if (fc.beard && cy > -0.2) { // beards follow the chin
      const c = onFace(0, 9.2), bc = fc.beard === 1 ? '#f4f0e8' : shade(hair, 0.85);
      if (fc.beard === 1) { ctx.fillStyle = bc; ctx.beginPath(); ctx.moveTo(c.x - 8 * cy - 1, -30.5); ctx.quadraticCurveTo(c.x - 7, -20, c.x, -14); ctx.quadraticCurveTo(c.x + 7, -20, c.x + 8 * cy + 1, -30.5); ctx.quadraticCurveTo(c.x, -27, c.x - 8 * cy - 1, -30.5); ctx.fill();
        ctx.strokeStyle = 'rgba(160,150,140,.6)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(c.x - 2, -25); ctx.lineTo(c.x - 1, -18); ctx.moveTo(c.x + 2, -25); ctx.lineTo(c.x + 1, -18); ctx.stroke(); }
      if (fc.beard === 1 || fc.beard === 2) { ctx.fillStyle = fc.beard === 2 ? shade(hair, 0.6) : bc; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(c.x + sd * 1.9 * cy, -30.4, 2.1 * cy + 0.4, 0.9, sd * 0.4, 0, Math.PI * 2); ctx.fill(); } }
      if (fc.beard === 3) { ctx.fillStyle = 'rgba(70,50,40,.16)'; ctx.beginPath(); ctx.ellipse(c.x, -27.8, 5.5 * cy + 1, 2.6, 0, 0, Math.PI); ctx.fill(); }
    }
    if (yaw > 1.1 && yaw < 2.1) { ellipse(ctx, HR * sy - 0.4, -32.2, 1.1, 1.3, skin); } // a little nose on the profile
  }
  // ears sit at ±90° from the nose; seen side-on the near one shows in the middle of the head
  const ears = [-Math.PI / 2, Math.PI / 2].map((a) => ({ x: HR * 0.86 * Math.sin(yaw + a), k: Math.cos(yaw + a) }));
  if (o.race !== 'sylvan') for (const e of ears) if (e.k > 0.25 && yaw > 0.5) ellipse(ctx, e.x, -34, 2 * (0.5 + 0.5 * e.k), 2.8, shade(skin, 0.9));
  // hair: the fringe sits on the face, so it turns away with it
  ctx.save();
  if (yaw > 0.05 && cy > -0.6) ctx.translate(sy * 2.5, 0);
  if (cy > 0.3) { ctx.fillStyle = 'rgba(150,70,60,.2)'; ctx.beginPath(); ctx.ellipse(0, HY - 4.2, HR * 0.86, 2.8, 0, 0, Math.PI * 2); ctx.fill(); }
  if (cy > -0.6 || hs === 5 || hs === 8) drawHair(ctx, hs, hair, t); // twin tails and a bun still show from behind
  if (cy > 0.15 && hs !== 1) for (const sd of [-1, 1]) { // locks hanging beside the cheeks
    const p = onFace(sd * 1.12, 12.6); if (p.k < 0.05) continue;
    const lx = p.x - sy * 2.5;
    ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(lx - 2.6, HY - 7);
    const ll = hs === 0 ? 5 : 11.5;
    ctx.quadraticCurveTo(lx - 3, HY + ll - 5.5, lx + sd * 0.4, HY + ll); ctx.quadraticCurveTo(lx + 2.6, HY + ll - 7.5, lx + 2.4, HY - 7); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(hair, 0.6); ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(lx - sd * 1.6, HY - 4); ctx.quadraticCurveTo(lx - sd * 1.8, HY + ll - 6.5, lx + sd * 0.4, HY + ll - 0.5); ctx.stroke();
  }
  else { ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(0, -39, 14, 11, 0, Math.PI, 0); ctx.fill(); ctx.fillStyle = shade(hair, 0.82); ctx.beginPath(); ctx.ellipse(0, -27.5, 9, 3.2, 0, 0, Math.PI); ctx.fill();
    if (NEWLOOK && cy < -0.3) { // the back of the head: parted strands and a shine band
      ctx.strokeStyle = shade(hair, 0.66); ctx.lineWidth = 1.1; ctx.lineCap = 'round'; ctx.beginPath();
      for (const sx of [-7, -2.5, 2.5, 7]) { ctx.moveTo(sx * 0.5, -46); ctx.quadraticCurveTo(sx * 1.05, -38, sx * 1.1, hs !== 1 ? -25 : -29); }
      ctx.stroke(); ctx.lineCap = 'butt';
      ctx.strokeStyle = shade(hair, 1.32); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -36, 9.5, 1.2 * Math.PI, 1.8 * Math.PI); ctx.stroke();
    } }
  if (hs === 0 && !o.cos && !(fit && fit.hat) && !(NEWLOOK && !o.fc && ['mage', 'archer', 'assassin'].includes(o.job))) { const sw = Math.sin(t * 2.6 + (o.seed || 0)) * 0.8; ctx.fillStyle = hair;
    ctx.beginPath(); ctx.moveTo(-1.4, -49.6); ctx.quadraticCurveTo(-4 + sw, -54, 1.8 + sw, -55.6); ctx.quadraticCurveTo(-0.8 + sw, -53, 1.6, -49.6); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  if (PH) ctx.restore();
  if (PH) drawPaintedHead(ctx, PH, yaw, hair, skin, eye, !o.cos && NEWLOOK && (o.job === 'assassin' || o.job === 'archer'), !!o.dead || blink); // the painted head takes the code one's place
  // race features
  if (o.race === 'sylvan') { // pointed ears, pointing away from the head, the far one hidden
    ctx.fillStyle = skin;
    for (const e of ears) {
      if (e.k < -0.3) continue;
      const out = Math.abs(e.x) > 4 ? Math.sign(e.x) : -1, len = 5 + 4 * Math.max(0.35, 1 - Math.abs(e.k));
      ctx.beginPath(); ctx.moveTo(e.x, -36); ctx.lineTo(e.x + out * len, -42); ctx.lineTo(e.x + out * 1, -32); ctx.fill();
    }
  } else if (o.race === 'nocturne') {
    ctx.fillStyle = '#3a2a3a';
    ctx.beginPath(); ctx.moveTo(-8, -46); ctx.lineTo(-11, -56); ctx.lineTo(-4, -48); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5, -48); ctx.lineTo(8, -58); ctx.lineTo(10, -46); ctx.fill();
  } else if (o.race === 'automa') {
    ctx.strokeStyle = '#7a8898'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(2, -56); ctx.stroke();
    ellipse(ctx, 2, -57, 2.5, 2.5, '#ff5a7a');
  }
  // hats (a fashion hat takes the job hat's place)
  if (o.cos) { /* drawn below */ } else if (o.job === 'mage' && !NEWLOOK) {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-15, -44); ctx.lineTo(15, -44); ctx.lineTo(2, -66); ctx.lineTo(-6, -60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-14, -46, 28, 3);
  } else if (o.job === 'mage') {
    // a witch's hat: wide brim, a cone that bends over at the tip, a gold band with a star
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-11, -45); ctx.quadraticCurveTo(-7, -58, 1, -65); ctx.quadraticCurveTo(9, -71, 16, -65); ctx.quadraticCurveTo(9, -64, 6, -58); ctx.quadraticCurveTo(4, -51, 11, -45); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(body, 1.18); ctx.beginPath(); ctx.moveTo(-8, -47); ctx.quadraticCurveTo(-5, -57, 0, -62); ctx.lineTo(1, -60); ctx.quadraticCurveTo(-3, -55, -5, -47); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-10.5, -49.5, 21, 3);
    ctx.fillStyle = shade(body, 0.6); ctx.beginPath(); ctx.moveTo(0, -50.2); ctx.lineTo(1.7, -48); ctx.lineTo(0, -45.8); ctx.lineTo(-1.7, -48); ctx.closePath(); ctx.fill();
    ellipse(ctx, 16.4, -65.2, 2, 2, trim);
    ctx.fillStyle = shade(body, 0.8); ctx.beginPath(); ctx.ellipse(0, -44.5, 17, 3.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, -45.3, 16.4, 3, 0, 0, Math.PI * 2); ctx.fill();
  } else if (NEWLOOK && !o.fc && (o.job === 'assassin' || o.job === 'archer')) {
    // a hood that turns with the head: the face shows through an opening that slides to the side and closes from behind
    const hc = shade(body, 0.92), rim = o.job === 'archer' ? '#f3d9a0' : '#c9d2e4';
    const w = cy >= 0 ? HR * (0.5 + 0.42 * cy) : HR * 0.5 * Math.max(0, 1 + cy * 3), ox = sy * (4.6 - Math.min(0, cy) * 6);
    ctx.fillStyle = hc; ctx.beginPath();
    ctx.moveTo(-HR - 3.4, HY + 9); ctx.quadraticCurveTo(-HR - 4.8, HY - 12, 0, HY - 18.5); ctx.quadraticCurveTo(HR + 4.8, HY - 12, HR + 3.4, HY + 9); ctx.quadraticCurveTo(0, HY + 14.5, -HR - 3.4, HY + 9); ctx.closePath();
    if (w > 1) { ctx.moveTo(ox + w, HY + 1.5); ctx.ellipse(ox, HY + 1.5, w, 11.2, 0, 0, Math.PI * 2, true); }
    ctx.fill('evenodd');
    if (w > 1) { ctx.strokeStyle = rim; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(ox, HY + 1.5, w + 0.5, 11.7, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (cy > 0.2) { ctx.fillStyle = rim; ctx.beginPath(); ctx.moveTo(ox, HY - 12.4); ctx.lineTo(ox + 1.8, HY - 10); ctx.lineTo(ox, HY - 7.8); ctx.lineTo(ox - 1.8, HY - 10); ctx.closePath(); ctx.fill(); }
    else if (cy < -0.1) { ctx.strokeStyle = shade(body, 1.22); ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-sy * 2, HY - 15); ctx.quadraticCurveTo(-sy * 3.4, HY - 6, -sy * 2.4, HY + 3); ctx.stroke(); ctx.lineCap = 'butt'; }
  } else if (o.job === 'assassin') { // a dark bandana with tails that flutter behind
    ctx.fillStyle = '#2a2438'; ctx.beginPath(); ctx.ellipse(0, -44.5, 13.6, 4.2, 0, Math.PI, 0); ctx.lineTo(13.6, -42.6); ctx.lineTo(-13.6, -42.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-13.4, -44, 26.8, 1.6);
    const fl = Math.sin(t * 7) * 1.8;
    ctx.fillStyle = '#2a2438'; ctx.beginPath(); ctx.moveTo(-12, -44); ctx.quadraticCurveTo(-20, -45 + fl, -25, -40 + fl); ctx.lineTo(-22, -38 + fl); ctx.quadraticCurveTo(-18, -41, -12, -42); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-12, -43); ctx.quadraticCurveTo(-18, -38 - fl, -21, -33 - fl); ctx.lineTo(-18, -33 - fl); ctx.quadraticCurveTo(-16, -38, -12, -41.5); ctx.fill();
  } else if (o.job === 'cleric') {
    ctx.fillStyle = '#fff'; ctx.fillRect(-12, -49, 24, 4); ctx.fillStyle = trim; ctx.fillRect(-1, -53, 2, 6);
  } else if (o.job === 'archer' && !NEWLOOK) {
    ctx.fillStyle = '#3d7a3a'; ctx.beginPath(); ctx.moveTo(-14, -44); ctx.lineTo(13, -47); ctx.lineTo(-4, -53); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e04a4a'; ctx.beginPath(); ctx.moveTo(-6, -51); ctx.lineTo(-16, -60); ctx.lineTo(-3, -50); ctx.fill();
  } else if (o.job === 'archer') {
    // a ranger's cap: a soft crown that peaks to the back, a turned-up brim and a long red feather
    const hc = '#3d7a3a';
    ctx.fillStyle = shade(hc, 0.7); ctx.beginPath(); ctx.moveTo(-14.5, -43.5); ctx.quadraticCurveTo(0, -47.5, 14.5, -43.5); ctx.lineTo(13, -46); ctx.quadraticCurveTo(0, -49.5, -13, -46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = hc; ctx.beginPath(); ctx.moveTo(-12.5, -46); ctx.quadraticCurveTo(-11, -55, -2, -57.5); ctx.quadraticCurveTo(8, -58, 15, -52); ctx.quadraticCurveTo(11, -50, 12.5, -46); ctx.quadraticCurveTo(0, -49, -12.5, -46); ctx.fill();
    ctx.fillStyle = shade(hc, 1.25); ctx.beginPath(); ctx.moveTo(-9, -47.5); ctx.quadraticCurveTo(-8, -54, -2, -55.5); ctx.quadraticCurveTo(-6, -52, -6.5, -47.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c89a3a'; ctx.fillRect(-12, -47.6, 24, 1.6);
    ctx.fillStyle = '#e04a4a'; ctx.beginPath(); ctx.moveTo(-7, -49); ctx.quadraticCurveTo(-16, -56, -21, -64); ctx.quadraticCurveTo(-12, -58, -4, -50); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff2c0'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(-6, -49.5); ctx.quadraticCurveTo(-14, -56, -20, -63); ctx.stroke();
  }
  if (!o.cos && NEWLOOK && !o.fc && o.tier >= 2 && !(fit && fit.hat)) {
    const top = o.tier >= 3, bkv = cy < -0.3, sd = bkv ? 1 : -1; // ornaments sit on the far side of the head
    if (o.job === 'swordsman') {
      ctx.fillStyle = '#c8463f'; ctx.beginPath(); ctx.moveTo(sd * 9, -47); ctx.quadraticCurveTo(sd * 15, -58, sd * 22, -55); ctx.quadraticCurveTo(sd * 17, -52, sd * 14.5, -45); ctx.closePath(); ctx.fill(); // plume
      ellipse(ctx, sd * 10.5, -46, 2.2, 2.2, trim);
      if (top) { ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(-8, -47.5); for (const [px, py] of [[-8.6, -54], [-4.6, -50.4], [-2.6, -55.6], [0, -51], [2.6, -55.6], [4.6, -50.4], [8.6, -54], [8, -47.5]]) ctx.lineTo(px, py); ctx.closePath(); ctx.fill(); ellipse(ctx, 0, -49.4, 1.1, 1.1, '#c8463f'); }
    } else if (o.job === 'archer') {
      for (const s2 of top ? [sd, -sd] : [sd]) { ctx.fillStyle = '#fff2d3'; ctx.beginPath(); ctx.moveTo(s2 * 8, -50); ctx.quadraticCurveTo(s2 * 15, -57, s2 * 19.5, -55.5); ctx.quadraticCurveTo(s2 * 16, -50.5, s2 * 10.5, -47.5); ctx.closePath(); ctx.fill(); }
      if (top) ellipse(ctx, 0, -52.6, 1.8, 1.8, '#f3d9a0');
    } else if (o.job === 'mage') {
      ellipse(ctx, -5.6, -48, 2.4, 2.4, trim); ellipse(ctx, -5.6, -48, 1.1, 1.1, shade(body, 0.6)); // brooch on the band
      if (top) { ctx.fillStyle = trim; ctx.beginPath(); ctx.arc(2, -55.5, 3.2, 0.25 * Math.PI, 1.75 * Math.PI); ctx.arc(3.6, -55.5, 2.5, 1.7 * Math.PI, 0.3 * Math.PI, true); ctx.closePath(); ctx.fill(); } // crescent
    } else if (o.job === 'assassin') {
      for (const s2 of top ? [sd, -sd] : [sd]) { ctx.fillStyle = '#c9d2e4'; ctx.beginPath(); ctx.moveTo(s2 * 8.5, -49.5); ctx.lineTo(s2 * 16.5, -59.5); ctx.lineTo(s2 * 13.6, -46.5); ctx.closePath(); ctx.fill(); }
      if (top && !bkv) { ctx.fillStyle = '#c9d2e4'; ctx.beginPath(); ctx.moveTo(-3, -50.5); ctx.lineTo(0, -54.5); ctx.lineTo(3, -50.5); ctx.closePath(); ctx.fill(); }
    }
  }
  if (o.cos) drawHat(ctx, o.cos, t);
  ctx.restore();
  if (!back && !o.atk && !o.fc && !WSKIN[o.ws] && weaponPic(o.job, wraw)) drawArms(3);
  ctx.filter = 'none';
  ctx.restore();
  if (o.dead) ctx.restore();
}

export function drawMob(ctx, x, y, k, t, dir, hitT, scale = 1, slowed = false) {
  ctx.save();
  const real = ctx, mv = MOB_VARIANT[k];
  ellipse(ctx, x, y, 12 * scale, 4.5 * scale, 'rgba(0,0,0,.25)');
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (slowed) { ellipse(ctx, 0, -2, 14, 5, 'rgba(150,210,255,.45)'); }
  ctx.scale(dir || 1, 1);
  if (hitT > 0) ctx.filter = `brightness(${(1 + Math.min(1, hitT / 0.12) * 0.9).toFixed(2)})`; // fades, so fast hits pulse instead of staying white
  const art = !mv && ART[k] && MOB_ART_H[k];
  if (art) { // painted sprite, with the same squash, bob and hit flash as the code art
    const im = ART[k], h = MOB_ART_H[k], w = im.width * h / im.height;
    const hopper = k === 'hopkin', sq = hopper ? 0 : Math.sin(t * (k === 'gelatus' ? 3 : 5)) * 0.06;
    const lift = hopper ? Math.abs(Math.sin(t * 6)) * 5 : k === 'capling' ? Math.abs(Math.sin(t * 4)) * 1.5 : 0;
    ctx.translate(0, -lift);
    ctx.scale(1 + sq, 1 - sq);
    ctx.drawImage(im, -w / 2, -h + 2, w, h);
    ctx.restore();
    return;
  }
  if (mv) { ctx = tintCtx(real, mv); k = mv.base; }
  if (k === 'jellopop') {
    const sq = Math.sin(t * 5) * 0.08;
    ctx.scale(1 + sq, 1 - sq);
    ctx.fillStyle = 'rgba(110,205,255,.9)';
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(-15, -22, 0, -22); ctx.quadraticCurveTo(15, -22, 14, 0); ctx.closePath(); ctx.fill();
    ellipse(ctx, -5, -15, 3, 2, 'rgba(255,255,255,.7)');
    ellipse(ctx, 3, -10, 1.6, 2.4, '#123'); ellipse(ctx, 8, -10, 1.6, 2.4, '#123');
  } else if (k === 'gelatus') { // King Gelatus: boss of the first field
    const sq = Math.sin(t * 3) * 0.07;
    ctx.scale(1 + sq, 1 - sq);
    const glow = ctx.createRadialGradient(0, -12, 2, 0, -12, 26);
    glow.addColorStop(0, 'rgba(255,150,220,.4)'); glow.addColorStop(1, 'rgba(255,150,220,0)');
    ctx.fillStyle = glow; ctx.fillRect(-28, -40, 56, 44);
    ctx.fillStyle = 'rgba(236,120,200,.92)';
    ctx.beginPath(); ctx.moveTo(-15, 0); ctx.quadraticCurveTo(-16, -24, 0, -24); ctx.quadraticCurveTo(16, -24, 15, 0); ctx.closePath(); ctx.fill();
    ellipse(ctx, -5, -17, 3.4, 2.2, 'rgba(255,255,255,.7)');
    ellipse(ctx, 3, -11, 1.7, 2.6, '#301'); ellipse(ctx, 9, -11, 1.7, 2.6, '#301');
    ctx.strokeStyle = '#301'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(1, -15.5); ctx.lineTo(5, -14.5); ctx.moveTo(11, -15.5); ctx.lineTo(7, -14.5); ctx.stroke();
    ctx.fillStyle = '#ffd34d'; // crown
    ctx.beginPath(); ctx.moveTo(-8, -22); ctx.lineTo(-9, -32); ctx.lineTo(-4, -27); ctx.lineTo(0, -34); ctx.lineTo(4, -27); ctx.lineTo(9, -32); ctx.lineTo(8, -22); ctx.closePath(); ctx.fill();
    ellipse(ctx, 0, -26, 1.6, 1.6, '#e33'); ellipse(ctx, -6, -25, 1.1, 1.1, '#3ae'); ellipse(ctx, 6, -25, 1.1, 1.1, '#3ae');
  } else if (k === 'capling') {
    const b = Math.abs(Math.sin(t * 4)) * 2;
    ctx.translate(0, -b);
    ctx.fillStyle = '#f3e6cc'; ctx.fillRect(-6, -14, 12, 14);
    ellipse(ctx, 2, -8, 1.3, 2, '#222'); ellipse(ctx, 5, -8, 1.3, 2, '#222');
    ctx.fillStyle = '#d6453a'; ctx.beginPath(); ctx.ellipse(0, -15, 15, 11, 0, Math.PI, 0); ctx.fill();
    ellipse(ctx, -6, -20, 2.5, 2, '#fff'); ellipse(ctx, 4, -22, 3, 2.3, '#fff'); ellipse(ctx, 9, -17, 2, 1.6, '#fff');
  } else if (k === 'hopkin') {
    const hop = Math.abs(Math.sin(t * 6)) * 6;
    ctx.translate(0, -hop);
    ellipse(ctx, 0, -9, 11, 9, '#f6f1f4');
    ellipse(ctx, 5, -18, 7, 6.5, '#f6f1f4');
    ellipse(ctx, 2, -30, 2.5, 8, '#f6f1f4'); ellipse(ctx, 8, -29, 2.5, 8, '#f6f1f4');
    ellipse(ctx, 2, -30, 1.2, 6, '#f7b5c8'); ellipse(ctx, 8, -29, 1.2, 6, '#f7b5c8');
    ellipse(ctx, 8, -19, 1.3, 1.8, '#c22'); ellipse(ctx, -10, -8, 3, 3, '#fff');
  } else if (k === 'thornboar') {
    const b = Math.sin(t * 8) * 1;
    ctx.translate(0, b);
    ctx.fillStyle = '#5a3a24';
    for (let i = -10; i <= 6; i += 4) { ctx.beginPath(); ctx.moveTo(i - 3, -18); ctx.lineTo(i, -28); ctx.lineTo(i + 3, -18); ctx.fill(); }
    ellipse(ctx, -2, -11, 16, 10, '#8a5a36');
    ellipse(ctx, 12, -10, 7, 6.5, '#9a6a44');
    ellipse(ctx, 18, -8, 3.5, 3, '#e8a0a0');
    ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.moveTo(14, -5); ctx.lineTo(20, -12); ctx.lineTo(16, -4); ctx.fill();
    ellipse(ctx, 12, -13, 1.4, 1.6, '#200');
    ctx.fillStyle = '#5a3a24'; ctx.fillRect(-12, -3, 4, 4); ctx.fillRect(4, -3, 4, 4);
  } else if (k === 'duskwing') {
    const fly = Math.sin(t * 4) * 3, flap = Math.sin(t * 18) * 0.6;
    ctx.translate(0, -26 + fly);
    ctx.fillStyle = '#4a3a6a';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.rotate(flap * 0.5);
      ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(20, -10); ctx.lineTo(17, -2); ctx.lineTo(22, 2); ctx.lineTo(14, 4); ctx.lineTo(10, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ellipse(ctx, 0, 0, 7, 8, '#5a4a7a');
    ctx.fillStyle = '#5a4a7a'; ctx.beginPath(); ctx.moveTo(-6, -5); ctx.lineTo(-4, -12); ctx.lineTo(-1, -6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, -5); ctx.lineTo(4, -12); ctx.lineTo(1, -6); ctx.fill();
    ellipse(ctx, -2.5, -1, 1.6, 1.6, '#ffcc33'); ellipse(ctx, 2.5, -1, 1.6, 1.6, '#ffcc33');
  } else if (k === 'pebblor') {
    const b = Math.abs(Math.sin(t * 3)) * 1.5;
    ctx.translate(0, -b);
    ctx.fillStyle = '#7d7890';
    ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(-17, -16); ctx.lineTo(-8, -28); ctx.lineTo(8, -28); ctx.lineTo(17, -16); ctx.lineTo(15, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a96ae'; ctx.beginPath(); ctx.moveTo(-8, -28); ctx.lineTo(8, -28); ctx.lineTo(4, -18); ctx.lineTo(-6, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fe8ff';
    for (const [cx, cy] of [[-10, -26], [11, -22], [0, -31]]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 3, cy - 8); ctx.lineTo(cx + 5, cy); ctx.fill(); }
    ellipse(ctx, 4, -16, 2, 2, '#7fe8ff'); ellipse(ctx, 10, -16, 2, 2, '#7fe8ff');
  } else if (k === 'warden') {
    const b = Math.sin(t * 2) * 1.5;
    ctx.translate(0, b);
    const glow = ctx.createRadialGradient(0, -24, 2, 0, -24, 34);
    glow.addColorStop(0, 'rgba(200,140,255,.45)'); glow.addColorStop(1, 'rgba(200,140,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(-36, -60, 72, 70);
    ctx.fillStyle = '#5b4f8a';
    ctx.fillRect(-12, -10, 8, 10); ctx.fillRect(4, -10, 8, 10);
    ctx.beginPath(); ctx.moveTo(-16, -8); ctx.lineTo(16, -8); ctx.lineTo(13, -34); ctx.lineTo(-13, -34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c89aff';
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(5, -22); ctx.lineTo(0, -14); ctx.lineTo(-5, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a6aa8'; ctx.fillRect(-23, -32, 7, 18); ctx.fillRect(16, -32, 7, 18);
    ctx.fillStyle = '#6a5e98'; ctx.beginPath(); ctx.moveTo(-10, -34); ctx.lineTo(10, -34); ctx.lineTo(7, -46); ctx.lineTo(-7, -46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8b8ff';
    for (const cx of [-9, 0, 9]) { ctx.beginPath(); ctx.moveTo(cx - 3, -45); ctx.lineTo(cx, -58 + Math.abs(cx) * 0.6); ctx.lineTo(cx + 3, -45); ctx.fill(); }
    ellipse(ctx, 3, -40, 1.8, 1.8, '#fff'); ellipse(ctx, 8, -40, 1.8, 1.8, '#fff');
  } else if (!drawMoreMob(ctx, k, t)) {
    ellipse(ctx, 0, -10, 12, 10, '#aaa');
  }
  real.restore();
}

// ------------------------------------------------------------------ Kin companions
const STARTER_KIN = new Set(['fluffkin', 'emberkit', 'sproutling']);
// star-touched (rare) creatures get a ring of twinkling stars
export function drawShiny(ctx, x, y, t, r = 16) {
  ctx.save();
  ctx.fillStyle = '#fff3a0';
  for (let i = 0; i < 4; i++) {
    const a = t * 1.6 + i * 1.57, tw = 1.2 + Math.sin(t * 6 + i * 2) * 0.9;
    const px = x + Math.cos(a) * r, py = y - 16 + Math.sin(a) * r * 0.45 - (i % 2) * 8;
    ctx.beginPath(); ctx.moveTo(px, py - tw * 2); ctx.lineTo(px + tw * 0.6, py); ctx.lineTo(px, py + tw * 2); ctx.lineTo(px - tw * 0.6, py); ctx.fill();
    ctx.beginPath(); ctx.moveTo(px - tw * 2, py); ctx.lineTo(px, py + tw * 0.6); ctx.lineTo(px + tw * 2, py); ctx.lineTo(px, py - tw * 0.6); ctx.fill();
  }
  ctx.restore();
}
const hsl2rgb = (h) => { // hue (0–360) at full saturation, as 'r,g,b'
  const f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (0.6 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return `${f(0)},${f(8)},${f(4)}`;
};
// Astral Kin (from the diamond gacha): an older creature in new colours, standing in a ring of light of its grade
const ASTRAL = {};
const GRADE_RGB = { R: '120,200,255', SR: '205,150,255', SSR: '255,214,110', UR: '255,255,255' };
export function setRareKins(kins) {
  for (const [id, k] of Object.entries(kins || {})) if (k.rare && k.look) ASTRAL[id] = { base: k.look.base, g: k.rare, fat: k.look.fat || 0, v: variant(k.look.hue || 0, k.look.sat ?? 1, k.look.light ?? 1, k.look.wash) };
}
function drawAstralRing(ctx, x, y, t, g) {
  // UR: the ring cycles through the rainbow
  const c = g === 'UR' ? hsl2rgb((t * 90) % 360) : GRADE_RGB[g], pulse = 0.5 + Math.sin(t * 3) * 0.2;
  ctx.save();
  ctx.strokeStyle = `rgba(${c},${0.55 + pulse * 0.3})`; ctx.lineWidth = g === 'UR' ? 2.6 : g === 'SSR' ? 2 : 1.4;
  ctx.beginPath(); ctx.ellipse(x, y, 13, 5.5, 0, 0, Math.PI * 2); ctx.stroke();
  ellipse(ctx, x, y, 12, 5, `rgba(${c},${0.12 + pulse * 0.1})`);
  const n = g === 'UR' ? 9 : g === 'SSR' ? 5 : g === 'SR' ? 3 : 0;
  for (let i = 0; i < n; i++) {
    const a = (t * 0.7 + i / n) % 1, ang = i * 2.4 + t * 0.6;
    ellipse(ctx, x + Math.cos(ang) * 11, y - a * 30, 1.4, 1.4, `rgba(${c},${1 - a})`);
  }
  ctx.restore();
}
// Painted, animated Kin: one sheet per Kin, 6 frames across, rows = idle, move, attack, skill, summon. Frames face right.
// Painted Astral Kin: one sheet each (6 frames x 5 poses), loaded the first time that Kin is seen. Rarer Kin stand a little taller.
const KIN_SHEETS = { nong_uan: { f: 'kin/nong_uan.webp', c: 176, sc: 0.3, base: 6 } };
for (const [sc, ids] of [
  [0.3, 'mossling pipflare brookjelly glimhop shellby duskpip pebblit emberboar sparkmite thornpup'],
  [0.33, 'aurora_fluff frostveil gilded_sprite obsidian_knight verdant_golem cinder_fox tide_oracle moon_hare storm_roc'],
  [0.38, 'glacier_titan ember_phoenix solar_drake void_empress worldseed'],
  [0.44, 'chrono_wyrm seraph_lumina abyss_leviathan'],
]) for (const id of ids.split(' ')) KIN_SHEETS[id] = { f: `kin/${id}.webp`, c: 176, sc, base: 6 };
const KIN_ROWS = { idle: 0, move: 1, attack: 2, skill: 3, summon: 4 };
/** How far above its feet a Kin's name label sits. */
export const kinTop = (type) => (KIN_SHEETS[type] ? 50 : 30);
function kinSheet(type) {
  const k = KIN_SHEETS[type];
  if (!k || typeof Image === 'undefined') return null;
  if (!k.im) { k.im = new Image(); k.im.onload = () => { k.ok = true; }; k.im.onerror = () => { setTimeout(() => { if (!k.ok) k.im = null; }, 5000); }; k.im.src = 'art/' + k.f; } // a failed load is tried again
  return k.ok ? k : null;
}
/** 0 = this Kin has no painted sheet, 1 = its sheet is still loading, 2 = ready. A picture drawn once should be drawn again when this changes. */
export const kinPainted = (type) => (KIN_SHEETS[type] ? (kinSheet(type) ? 2 : 1) : 0);
/** an = { a: 'move' | 'attack' | 'skill' | 'summon', p: 0..1 } for a one-off or looping action; none = standing and blinking. */
function drawKinSheet(ctx, k, x, y, t, dir, an) {
  let row = 0, fr = 0, sx = 1, sy = 1, ox = 0;
  if (an && KIN_ROWS[an.a]) {
    row = KIN_ROWS[an.a];
    const p = an.a === 'move' ? ((an.p % 1) + 1) % 1 : Math.max(0, Math.min(0.999, an.p));
    fr = Math.floor(p * 6);
    if (an.a === 'attack') ox = Math.sin(Math.min(1, p / 0.8) * Math.PI) * 9; // lunges at the enemy
  } else { // breathes, and blinks about every three seconds
    const b = t % 3.2, w = Math.sin(t * 2.4) * 0.025;
    fr = b > 3.02 ? 2 : b > 2.94 ? 3 : b > 2.86 ? 4 : 0;
    sx = 1 + w; sy = 1 - w;
  }
  const s = k.c * k.sc;
  ctx.save(); ctx.translate(x + ox * dir, y + 1); ctx.scale(dir * sx, sy);
  if (row !== 4) ellipse(ctx, 0, 0, 15, 4.6, 'rgba(60,40,30,.22)');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(k.im, fr * k.c, row * k.c, k.c, k.c, -s / 2, -s + k.base * k.sc + 2, s, s);
  ctx.restore();
}
export function drawKin(ctx, x, y, type, t, dir = 1, evo = false, shiny = false, an = null) {
  const as = ASTRAL[type];
  if (as) {
    drawAstralRing(ctx, x, y, t, as.g);
    const ks = kinSheet(type);
    if (ks) { drawKinSheet(ctx, ks, x, y, t, dir, an); drawShiny(ctx, x, y - 14, t, 20); return; }
    if (as.fat) { // น้องอ้วน: a round, wide little friend that wobbles as it breathes
      const wob = 1 + Math.sin(t * 2.4) * 0.04;
      const fl = Math.sin(t * 3) * 2;
      ctx.save(); ctx.translate(x, y); ctx.scale(as.fat * wob * 1.15, as.fat / wob);
      ellipse(ctx, 0, 0, 10, 3.4, 'rgba(0,0,0,.2)');
      ellipse(ctx, dir * 1, -9 + fl, 12.5, 9.5, '#fff6e2'); // the big round belly
      drawKin(tintCtx(ctx, as.v), 0, 0, as.base, t, dir, evo, shiny);
      ellipse(ctx, dir * 1, -5.5 + fl, 7, 4.2, '#ffe9c4'); // tummy patch
      ellipse(ctx, dir * 0.5, -14 + fl, 2.2, 1.3, 'rgba(255,130,160,.75)'); ellipse(ctx, dir * 9.5, -14 + fl, 2.2, 1.3, 'rgba(255,130,160,.75)'); // rosy cheeks
      ctx.fillStyle = '#f2b93b'; ctx.beginPath(); // a tiny gold crown
      ctx.moveTo(dir * -1, -22 + fl); ctx.lineTo(dir * -1, -26 + fl); ctx.lineTo(dir * 1, -24 + fl); ctx.lineTo(dir * 3, -27 + fl); ctx.lineTo(dir * 5, -24 + fl); ctx.lineTo(dir * 7, -26 + fl); ctx.lineTo(dir * 7, -22 + fl); ctx.closePath(); ctx.fill();
      ctx.restore();
      drawShiny(ctx, x, y - 8, t, 15);
      return;
    }
    if (as.g === 'UR') { // the rarest: drawn larger, floating, with sparkles
      drawMob(tintCtx(ctx, as.v), x, y - 3 - Math.sin(t * 2) * 2, as.base, t, dir, 0, 0.92);
      drawShiny(ctx, x, y - 6, t, 18);
      return;
    }
    return drawKin(tintCtx(ctx, as.v), x, y, as.base, t, dir, evo, shiny);
  }
  if (!STARTER_KIN.has(type)) { // a captured monster: the same creature, smaller
    if (evo) drawKinEvo(ctx, x, y, t);
    drawMob(ctx, x, y, type, t, dir, 0, evo ? 0.78 : 0.62);
    if (shiny) drawShiny(ctx, x, y, t, 13);
    return;
  }
  if (shiny) drawShiny(ctx, x, y, t, 13);
  ctx.save();
  ellipse(ctx, x, y, 8, 3, 'rgba(0,0,0,.22)');
  if (evo) drawKinEvo(ctx, x, y, t);
  ctx.translate(x, y);
  ctx.scale(dir * (evo ? 1.3 : 1), evo ? 1.3 : 1);
  if (type === 'fluffkin') {
    const fl = Math.sin(t * 3) * 2;
    ctx.translate(0, -12 + fl);
    ellipse(ctx, -5, 0, 7, 6, '#fff'); ellipse(ctx, 4, -1, 8, 7, '#fff'); ellipse(ctx, 0, -5, 7, 6, '#fff');
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-3, -9); ctx.lineTo(-1, -15); ctx.lineTo(2, -10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5, -9); ctx.lineTo(8, -14); ctx.lineTo(9, -8); ctx.fill();
    ellipse(ctx, 3, -3, 1.2, 1.6, '#334'); ellipse(ctx, 7, -3, 1.2, 1.6, '#334');
    ellipse(ctx, 5, 0, 1.6, 0.9, 'rgba(255,140,170,.7)');
  } else if (type === 'emberkit') {
    const b = Math.abs(Math.sin(t * 7)) * 2;
    ctx.translate(0, -b);
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(-18, -14, -14, -22); ctx.quadraticCurveTo(-10, -12, -4, -9); ctx.fill();
    ellipse(ctx, -14, -21, 3, 3, '#ffd23a');
    ellipse(ctx, 0, -6, 8, 6, '#ff8a3a');
    ellipse(ctx, 6, -12, 6, 5.5, '#ff8a3a');
    ctx.beginPath(); ctx.moveTo(3, -16); ctx.lineTo(4, -23); ctx.lineTo(7, -17); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -16); ctx.lineTo(11, -22); ctx.lineTo(11, -15); ctx.fill();
    ellipse(ctx, 9, -10, 2.5, 2, '#fff2d0');
    ellipse(ctx, 7, -13, 1, 1.4, '#222');
  } else {
    const sw = Math.sin(t * 2.5) * 0.15;
    ctx.rotate(sw);
    ellipse(ctx, 0, -7, 7, 7, '#8ad66a');
    ellipse(ctx, 2, -8, 1.2, 1.6, '#233'); ellipse(ctx, 5, -8, 1.1, 1.5, '#233');
    ctx.fillStyle = '#5cb84a';
    ctx.beginPath(); ctx.ellipse(-4, -18, 3, 7, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4, -18, 3, 7, 0.6, 0, Math.PI * 2); ctx.fill();
    ellipse(ctx, 0, -14, 1.5, 3, '#4a9a3a');
    ellipse(ctx, 0, -22, 2.2, 2.2, '#ffd6f0');
  }
  ctx.restore();
}

// ------------------------------------------------------------------ world objects
export function drawCrystal(ctx, x, y, t, s) {
  const glow = ctx.createRadialGradient(x, y - 16, 1, x, y - 16, 30);
  glow.addColorStop(0, `rgba(170,120,255,${0.35 + Math.sin(t * 2 + s) * 0.1})`); glow.addColorStop(1, 'rgba(170,120,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(x - 30, y - 46, 60, 60);
  ellipse(ctx, x, y, 12, 4.5, 'rgba(0,0,0,.3)');
  for (const [dx, h, w, c] of [[-7, 22, 5, '#9a7ae8'], [6, 18, 5, '#b89aff'], [0, 32, 7, '#c8aaff']]) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(x + dx - w, y); ctx.lineTo(x + dx - w * 0.6, y - h * 0.75); ctx.lineTo(x + dx, y - h); ctx.lineTo(x + dx + w * 0.6, y - h * 0.75); ctx.lineTo(x + dx + w, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.moveTo(x + dx - w * 0.6, y - h * 0.75); ctx.lineTo(x + dx, y - h); ctx.lineTo(x + dx, y - 2); ctx.closePath(); ctx.fill();
  }
}
export function drawTree(ctx, x, y, s, painted = false) {
  const im = painted && ART['tree' + (1 + (Math.abs(s * 7 + 3) % 3))];
  if (im) { // painted tree that sways gently from the trunk
    const h = 74, w = im.width * h / im.height, sw = Math.sin(performance.now() / 1100 + s) * 0.018;
    ellipse(ctx, x, y, w * 0.3, 7, 'rgba(20,50,20,.28)');
    ctx.save(); ctx.translate(x, y + 2); ctx.transform(1, 0, sw, 1, 0, 0);
    ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore();
    return;
  }
  ellipse(ctx, x, y, 16, 6, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x - 3.5, y - 22, 7, 22);
  const g = ['#2f7d3a', '#3e9a45', '#55b552'];
  const sw = Math.sin(performance.now() / 900 + s) * 1.2;
  ellipse(ctx, x + sw * 0.5, y - 30, 20, 15, g[0]);
  ellipse(ctx, x + sw, y - 42, 16, 13, g[1]);
  ellipse(ctx, x + sw * 1.4, y - 52, 10, 9, g[2]);
  ellipse(ctx, x - 6 + sw, y - 46, 4, 3, 'rgba(255,255,255,.18)');
}
export function drawRock(ctx, x, y, painted = false) {
  const im = painted && ART.rock;
  if (im) { const h = 34, w = im.width * h / im.height; ellipse(ctx, x, y + 1, w * 0.4, 5, 'rgba(0,0,0,.22)'); ctx.drawImage(im, x - w / 2, y - h + 4, w, h); return; }
  ellipse(ctx, x, y + 1, 15, 5, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#8c8a9a';
  ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 10, y - 14); ctx.lineTo(x + 2, y - 19); ctx.lineTo(x + 13, y - 10); ctx.lineTo(x + 14, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9a7b8'; ctx.beginPath(); ctx.moveTo(x - 10, y - 14); ctx.lineTo(x + 2, y - 19); ctx.lineTo(x + 4, y - 9); ctx.lineTo(x - 6, y - 6); ctx.closePath(); ctx.fill();
}
export function drawWall(ctx, tx, ty) {
  const H = 38;
  const cs = [iso(tx, ty), iso(tx + 1, ty), iso(tx + 1, ty + 1), iso(tx, ty + 1)]; // the same four corners from any side
  const p = cs.reduce((a, c) => (c.y < a.y ? c : a)), b = cs.reduce((a, c) => (c.y > a.y ? c : a)), l = cs.reduce((a, c) => (c.x < a.x ? c : a)), r = cs.reduce((a, c) => (c.x > a.x ? c : a));
  ctx.fillStyle = '#e9dcbc'; // left face
  ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x, b.y - H); ctx.lineTo(l.x, l.y - H); ctx.fill();
  ctx.fillStyle = '#cdbb94'; // right face
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(r.x, r.y); ctx.lineTo(r.x, r.y - H); ctx.lineTo(b.x, b.y - H); ctx.fill();
  ctx.fillStyle = '#7a5a40'; ctx.fillRect(b.x - 1, b.y - H, 2, H);
  ctx.fillStyle = '#c4604a'; // roof
  ctx.beginPath(); ctx.moveTo(p.x, p.y - H - 6); ctx.lineTo(r.x, r.y - H - 6); ctx.lineTo(b.x, b.y - H - 6); ctx.lineTo(l.x, l.y - H - 6); ctx.fill();
  ctx.fillStyle = '#a84c3a';
  ctx.beginPath(); ctx.moveTo(l.x, l.y - H - 6); ctx.lineTo(b.x, b.y - H - 6); ctx.lineTo(b.x, b.y - H); ctx.lineTo(l.x, l.y - H); ctx.fill();
  ctx.fillStyle = '#8f3e2f';
  ctx.beginPath(); ctx.moveTo(b.x, b.y - H - 6); ctx.lineTo(r.x, r.y - H - 6); ctx.lineTo(r.x, r.y - H); ctx.lineTo(b.x, b.y - H); ctx.fill();
  if ((tx + ty) % 2 === 0) { // window
    ctx.fillStyle = '#6ab4e8';
    const cx = (l.x + b.x) / 2, cy = (l.y + b.y) / 2 - H / 2;
    ctx.beginPath(); ctx.moveTo(cx - 6, cy - 3 - 5); ctx.lineTo(cx + 6, cy + 3 - 5); ctx.lineTo(cx + 6, cy + 3 + 5); ctx.lineTo(cx - 6, cy - 3 + 5); ctx.fill();
  }
}
export function drawLamp(ctx, x, y, t, painted = false) {
  if (painted && ART.lamp) { // painted lamp post with the same warm glow
    const im = ART.lamp, h = 78, w = im.width * h / im.height;
    ellipse(ctx, x, y, 9, 3.5, 'rgba(0,0,0,.3)');
    ctx.drawImage(im, x - w / 2, y - h + 3, w, h);
    const g = ctx.createRadialGradient(x, y - h + 14, 1, x, y - h + 14, 34);
    g.addColorStop(0, `rgba(255,220,140,${0.45 + Math.sin(t * 3) * 0.08})`); g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 34, y - h - 20, 68, 68);
    return;
  }
  ellipse(ctx, x, y, 6, 2.5, 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#3a3a4a'; ctx.fillRect(x - 2, y - 40, 4, 40);
  const g = ctx.createRadialGradient(x, y - 44, 1, x, y - 44, 20);
  g.addColorStop(0, `rgba(255,230,150,${0.8 + Math.sin(t * 3) * 0.1})`); g.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 20, y - 64, 40, 40);
  ellipse(ctx, x, y - 44, 5, 6, '#ffe9a0');
}
// One painted building over a block of wall tiles (x0, y0, w, h in tiles). fade: see-through while you stand behind it.
export function drawHouse(ctx, x0, y0, w, h, kind, fade = 0) {
  const im = ART[kind === 1 ? 'house2' : 'house1'];
  if (!im) { for (let ty = y0; ty < y0 + h; ty++) for (let tx = x0; tx < x0 + w; tx++) drawWall(ctx, tx, ty); return; }
  const cs = [iso(x0, y0), iso(x0 + w, y0), iso(x0 + w, y0 + h), iso(x0, y0 + h)];
  const l = Math.min(...cs.map((c) => c.x)), r = Math.max(...cs.map((c) => c.x)), b = Math.max(...cs.map((c) => c.y));
  const dw = (r - l) * 1.12, dh = im.height * dw / im.width;
  ellipse(ctx, (l + r) / 2, b - (r - l) * 0.16, (r - l) * 0.5, (r - l) * 0.2, 'rgba(20,40,20,.22)');
  ctx.save(); if (fade) ctx.globalAlpha = 1 - fade * 0.55;
  ctx.drawImage(im, (l + r) / 2 - dw / 2, b - dh + dh * 0.04, dw, dh);
  ctx.restore();
}
/** Screen box of a house block, for the see-through check. */
export function houseBox(x0, y0, w, h) {
  const cs = [iso(x0, y0), iso(x0 + w, y0), iso(x0 + w, y0 + h), iso(x0, y0 + h)];
  const l = Math.min(...cs.map((c) => c.x)), r = Math.max(...cs.map((c) => c.x)), b = Math.max(...cs.map((c) => c.y));
  const dw = (r - l) * 1.12, dh = ART.house1 ? ART.house1.height * dw / ART.house1.width : 60;
  return { l: (l + r) / 2 - dw / 2, r: (l + r) / 2 + dw / 2, t: b - dh, b };
}
export function drawFountain(ctx, x, y, t) {
  const im = ART.fountain; if (!im) return false;
  const w = 168, h = im.height * w / im.width;
  ctx.drawImage(im, x - w / 2, y - h * 0.72, w, h);
  for (let i = 0; i < 5; i++) { // sparkles over the water
    const a = (t * 0.7 + i / 5) % 1;
    ellipse(ctx, x + Math.sin(i * 2.4 + t) * 34, y - 18 - a * 30, 1.6, 1.6, `rgba(255,255,255,${0.8 * (1 - a)})`);
  }
  return true;
}
export function drawSign(ctx, x, y, t) {
  const im = ART.board;
  ellipse(ctx, x, y, 22, 7, 'rgba(0,0,0,.25)');
  if (im) { const h = 84, w = im.width * h / im.height; ctx.drawImage(im, x - w / 2, y - h + 4, w, h); }
  else { ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 3, y - 40, 3, 40); ctx.fillRect(x + 12, y - 40, 3, 40); ctx.fillStyle = '#c8a06a'; ctx.fillRect(x - 10, y - 52, 32, 22); }
  const g = ctx.createRadialGradient(x + 25, y - 51, 1, x + 25, y - 51, 17); // its little lantern
  g.addColorStop(0, `rgba(255,220,140,${0.5 + Math.sin(t * 3) * 0.1})`); g.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = g; ctx.fillRect(x + 6, y - 54, 28, 28);
}
export function artImage(k) { return ART[k] || null; }

export function drawPortal(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = (t * 0.8 + i / 3) % 1;
    ctx.strokeStyle = `rgba(160,220,255,${1 - a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 10 + a * 18, (10 + a * 18) / 2, 0, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const a = (t * 1.3 + i / 4) % 1;
    ellipse(ctx, x + Math.sin(i * 2 + t) * 10, y - a * 40, 2, 2, `rgba(200,240,255,${1 - a})`);
  }
}

// ------------------------------------------------------------------ ground prerender
const GROUND_COL = { 0: ['#79c25a', '#73bb55', '#80c860'], 1: ['#cfa872', '#c8a06a'], 2: ['#4fa3e0', '#58aae4'], 3: ['#bdb8cc', '#b4afc4'], 4: ['#79c25a', '#80c860'], 5: ['#5d5675', '#57506e', '#625b7a'], 6: ['#120e1c', '#140f20'],
  7: ['#e4d29a', '#dccb92', '#e8d8a4'], 8: ['#7a5236', '#6e4a30'], 9: ['#8cc8f4', '#94ccf6'], 10: ['#eef4fa', '#e4ecf6', '#f4f8fc'],
  // high-level zones: ash, ice, gloom grass, storm rock, abyss, astral
  11: ['#6b4a42', '#74504a', '#63433c', '#8a4a34'], 12: ['#bfe4f4', '#b4dcf0', '#cceaf8'], 13: ['#3f6a4c', '#3a6247', '#456f52'], 14: ['#8a90a8', '#8288a0', '#949ab2'],
  15: ['#3a2f55', '#342a4e', '#41355e'], 16: ['#f0e4b8', '#f6ecc8', '#e8dcb0', '#f4e0d0'] };
// which painted texture each kind of ground uses; the texture is recoloured to that ground's own colour
const GROUND_TEX_OF = { 0: 'gGrass', 4: 'gGrass', 13: 'gGrass', 1: 'gDirt', 8: 'gDirt', 11: 'gDirt', 14: 'gDirt', 7: 'gSand', 16: 'gSand', 10: 'gSand', 12: 'gSand' };
const tintedTex = {};
function groundTexture(t) {
  const k = GROUND_TEX_OF[t], im = GROUND_TEX && k && ART[k];
  if (!im) return null;
  if (tintedTex[t]) return tintedTex[t];
  const N = 384, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'); g.drawImage(im, 0, 0, N, N);
  const d = g.getImageData(0, 0, N, N), a = d.data, m = [0, 0, 0], want = [0, 0, 0], cols = GROUND_COL[t];
  for (let i = 0; i < a.length; i += 4) { m[0] += a[i]; m[1] += a[i + 1]; m[2] += a[i + 2]; }
  for (const h of cols) for (let j = 0; j < 3; j++) want[j] += parseInt(h.slice(1 + j * 2, 3 + j * 2), 16) / cols.length;
  const f = want.map((w, j) => w / (m[j] / (a.length / 4)));
  for (let i = 0; i < a.length; i += 4) for (let j = 0; j < 3; j++) a[i + j] = Math.min(255, a[i + j] * f[j]);
  g.putImageData(d, 0, 0);
  return (tintedTex[t] = c);
}
export function prerenderGround(map) {
  const offX = (VR % 2 ? map.w : map.h) * TW / 2;
  const c = document.createElement('canvas');
  c.width = (map.w + map.h) * TW / 2; c.height = (map.w + map.h) * TH / 2 + 2;
  const g = c.getContext('2d');
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // painted textures for grass, path and flowers, laid in one continuous pattern across the whole map
  const pat = {};
  if (paintedMap(map.id)) for (const [t, k] of [[0, 'grass'], [1, 'dirt'], [4, 'grass'], [3, 'stone']]) {
    if (!ART[k]) continue;
    pat[t] = g.createPattern(ART[k], 'repeat');
    pat[t].setTransform(new DOMMatrix().scale(0.5, 0.5));
  }
  else if (GROUND_TEX) for (const t of Object.keys(GROUND_TEX_OF)) { const tx = groundTexture(+t); if (tx) pat[t] = g.createPattern(tx, 'repeat'); }
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const t = map.ground[y][x], cols = GROUND_COL[t];
    if (pat[t]) {
      const p = iso(x + 0.5, y + 0.5), px = p.x + offX, py = p.y - TH / 2;
      g.beginPath(); g.moveTo(px, py - 0.5); g.lineTo(px + TW / 2 + 0.5, py + TH / 2); g.lineTo(px, py + TH + 0.5); g.lineTo(px - TW / 2 - 0.5, py + TH / 2); g.closePath();
      g.fillStyle = pat[t]; g.fill();
      if (t === 4) for (let i = 0; i < 6; i++) { // a few painted-looking wildflowers on the grass
        const fx = px - 13 + rnd() * 26, fy = py + 9 + rnd() * 14;
        g.fillStyle = 'rgba(30,80,30,.25)'; g.beginPath(); g.ellipse(fx, fy + 1.4, 2.6, 1.2, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = ['#fff3a0', '#ffc2dc', '#ffffff', '#d2c2ff'][Math.floor(rnd() * 4)];
        for (let a = 0; a < 5; a++) { g.beginPath(); g.arc(fx + Math.cos(a * 1.26) * 1.5, fy + Math.sin(a * 1.26) * 0.9, 1.1, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#f0b030'; g.beginPath(); g.arc(fx, fy, 0.8, 0, Math.PI * 2); g.fill();
      }
      continue;
    }
    const p = iso(x + 0.5, y + 0.5); // tile centre, so the diamond is right from every side
    const px = p.x + offX, py = p.y - TH / 2;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + TW / 2, py + TH / 2); g.lineTo(px, py + TH); g.lineTo(px - TW / 2, py + TH / 2); g.closePath();
    g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fill();
    if (t === 3) { g.strokeStyle = 'rgba(80,70,100,.25)'; g.lineWidth = 1; g.stroke(); }
    if (t === 0 || t === 4) for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(40,110,40,.35)';
      g.fillRect(px - 14 + rnd() * 28, py + 8 + rnd() * 16, 1.5, 3);
    }
    if (t === 4) for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#ffef7a', '#ff9ac8', '#ffffff', '#b8a0ff'][Math.floor(rnd() * 4)];
      g.beginPath(); g.arc(px - 12 + rnd() * 24, py + 9 + rnd() * 14, 2, 0, Math.PI * 2); g.fill();
    }
    if (t === 5) for (let i = 0; i < 2; i++) { g.fillStyle = 'rgba(30,25,45,.35)'; g.fillRect(px - 12 + rnd() * 24, py + 9 + rnd() * 14, 3, 2); }
    if (t === 6) { g.fillStyle = 'rgba(140,90,220,.12)'; g.fillRect(px - 4, py + 12, 8, 8); }
    if (t === 2) { g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(px - 8, py + 14); g.lineTo(px + 4, py + 14); g.stroke(); }
    if (t === 8) for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(40,20,10,.35)'; g.fillRect(px - 14 + i * 9, py + 10 + i * 4, 10, 1.5); }
    if (t === 9 && rnd() < 0.2) { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(px, py + 16, 12, 4, 0, 0, Math.PI * 2); g.fill(); }
    if (t === 7 && rnd() < 0.3) { g.fillStyle = 'rgba(160,130,80,.35)'; g.fillRect(px - 6 + rnd() * 12, py + 12 + rnd() * 8, 2, 2); }
  }
  // fountain rim in town
  return { canvas: c, offX };
}
// The land beyond the map. The playfield is a straight-edged block; this paints a ring of the same ground around it
// (nobody can walk there), shaped like a rounded island that melts away, and lists where mist should drift.
// Drawn at half size: it is only ever seen through haze.
export function prerenderEdge(map) {
  // the outline is a rounded shape (between a circle and a block) that clears the playfield's corners by about three squares
  const P = 2.4, K = Math.pow(2, 1 / P), ax = (map.w / 2 + 3.2) * K, ay = (map.h / 2 + 3.2) * K;
  const M = Math.ceil(Math.max(ax - map.w / 2, ay - map.h / 2)) + 2, S = 0.4;
  const pts = [iso(-M, -M), iso(map.w + M, -M), iso(map.w + M, map.h + M), iso(-M, map.h + M)];
  const x0 = Math.min(...pts.map((q) => q.x)) - 8, x1 = Math.max(...pts.map((q) => q.x)) + 8;
  const y0 = Math.min(...pts.map((q) => q.y)) - 8, y1 = Math.max(...pts.map((q) => q.y)) + 8;
  const c = document.createElement('canvas');
  c.width = Math.ceil((x1 - x0) * S); c.height = Math.ceil((y1 - y0) * S);
  const g = c.getContext('2d');
  g.setTransform(S, 0, 0, S, -x0 * S, -y0 * S); // from here on, draw in world pixels
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pat = {};
  if (paintedMap(map.id)) for (const [t, k] of [[0, 'grass'], [1, 'dirt'], [4, 'grass'], [3, 'stone']]) {
    if (!ART[k]) continue;
    pat[t] = g.createPattern(ART[k], 'repeat');
    pat[t].setTransform(new DOMMatrix().translate(-(VR % 2 ? map.w : map.h) * TW / 2, 0).scale(0.5, 0.5)); // in step with the map's own ground
  }
  const cl = (v, n) => Math.max(0, Math.min(n - 1, v));
  let lum = 0, cnt = 0;
  for (let y = -M; y < map.h + M; y++) for (let x = -M; x < map.w + M; x++) {
    if (x >= 0 && y >= 0 && x < map.w && y < map.h) continue;
    const t = map.ground[cl(y, map.h)][cl(x, map.w)], cols = GROUND_COL[t] || GROUND_COL[0];
    const q = iso(x + 0.5, y + 0.5), px = q.x, py = q.y - TH / 2;
    g.beginPath(); g.moveTo(px, py - 1); g.lineTo(px + TW / 2 + 1, py + TH / 2); g.lineTo(px, py + TH + 1); g.lineTo(px - TW / 2 - 1, py + TH / 2); g.closePath();
    const col = cols[Math.floor(rnd() * cols.length)];
    g.fillStyle = pat[t] || col; g.fill();
    if (cnt < 400 && col[0] === '#') { lum += parseInt(col.slice(1, 3), 16) * 0.3 + parseInt(col.slice(3, 5), 16) * 0.59 + parseInt(col.slice(5, 7), 16) * 0.11; cnt++; }
  }
  // the island's outline in map squares: a rounded block a little wider than the playfield, with a wobble
  const cx = map.w / 2, cy = map.h / 2;
  const ring = (k, n, grow) => {
    const a = (k / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const wob = 1 + 0.035 * Math.sin(a * 5 + map.w) + 0.025 * Math.sin(a * 9 + map.h * 2);
    const rx = ax * grow * wob, ry = ay * grow * wob;
    return iso(cx + rx * Math.sign(ca) * Math.pow(Math.abs(ca), 2 / P), cy + ry * Math.sign(sa) * Math.pow(Math.abs(sa), 2 / P));
  };
  // keep only what lies inside the outline, with a soft rim. The mask is the blurred shadow of the shape, painted
  // on a canvas of its own (the shape itself sits far off to the left, so only its shadow lands on the picture)
  const far = (x1 - x0) * 2;
  const mc = document.createElement('canvas'); mc.width = c.width; mc.height = c.height;
  const mg = mc.getContext('2d');
  mg.setTransform(S, 0, 0, S, -x0 * S, -y0 * S);
  mg.shadowColor = '#000'; mg.shadowBlur = TW * 1.6 * S; mg.shadowOffsetX = far * S; mg.shadowOffsetY = 0;
  mg.beginPath();
  for (let k = 0; k < 96; k++) { const q = ring(k, 96, 1); if (k) mg.lineTo(q.x - far, q.y); else mg.moveTo(q.x - far, q.y); }
  mg.closePath(); mg.fillStyle = '#000'; mg.fill();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(mc, 0, 0); g.globalCompositeOperation = 'source-over';
  const puffs = [];
  for (let k = 0; k < 72; k++) { const q = ring(k + rnd() * 0.6, 72, 0.99 + rnd() * 0.16); puffs.push({ x: q.x, y: q.y, r: TW * (1.9 + rnd() * 1.7), ph: rnd() * 6.28 }); }
  return { canvas: c, x: x0, y: y0, scale: 1 / S, puffs, dark: !!map.dark || (cnt ? lum / cnt : 200) < 105 };
}
// one soft blob of mist, tinted for bright lands or for dark ones
const PUFF = {};
export function mistPuff(dark) {
  const key = dark ? 'd' : 'l';
  if (PUFF[key]) return PUFF[key];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  const rgb = dark ? '34,26,52' : '238,246,251';
  gr.addColorStop(0, `rgba(${rgb},.8)`); gr.addColorStop(0.55, `rgba(${rgb},.42)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return (PUFF[key] = c);
}
export function prerenderMini(map) {
  const c = document.createElement('canvas'); c.width = map.w; c.height = map.h;
  const g = c.getContext('2d');
  const col = { 0: '#79c25a', 1: '#cfa872', 2: '#4fa3e0', 3: '#bdb8cc', 4: '#79c25a', 5: '#5d5675', 6: '#120e1c', 7: '#e4d29a', 8: '#7a5236', 9: 'rgba(0,0,0,0)', 10: '#eef4fa', 11: '#6b4a42', 12: '#bfe4f4', 13: '#3f6a4c', 14: '#8a90a8', 15: '#3a2f55', 16: '#f0e4b8' };
  const ocol = { 1: '#2f7d3a', 2: '#8c8a9a', 3: '#c4604a', 5: '#b89aff', 6: '#e08a3a', 7: '#f0f4ff', 8: '#ffe866', 9: '#ffe866', 10: '#9aa8a0' };
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    g.fillStyle = ocol[map.obj[y][x]] || col[map.ground[y][x]];
    g.fillRect(x, y, 1, 1);
  }
  for (const p of map.portals) { g.fillStyle = '#a0dcff'; g.fillRect(p.x, p.y, 1, 1); }
  return c;
}

// ------------------------------------------------------------------ fashion outfits (slot "fit")
// Each outfit draws over the body, may hang something on the back (wings, sack), and colours the legs.
// body(ctx, t): in character space, feet at 0, waist about -8, shoulders about -24.
const FEATHER = (ctx, sx, flap, col, edge) => { // one angel wing made of three feather rows
  for (let r = 0; r < 3; r++) {
    ctx.fillStyle = r === 0 ? edge : col;
    ctx.beginPath(); ctx.moveTo(sx * 2, -22);
    ctx.quadraticCurveTo(sx * (16 + r * 3), -40 - flap - r * 2, sx * (24 - r * 2), -26 - flap * 0.6 + r * 5);
    ctx.quadraticCurveTo(sx * (14 - r), -16 + r * 2, sx * 2, -12);
    ctx.closePath(); ctx.fill();
  }
};
const FITS = {
  santa_suit: {
    legs: '#c8282c',
    body(ctx) {
      ctx.fillStyle = '#d0302c'; ctx.beginPath(); ctx.moveTo(-10, -4); ctx.lineTo(10, -4); ctx.lineTo(7.5, -24); ctx.lineTo(-7.5, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fbfbf6'; ctx.fillRect(-10.5, -5.5, 21, 3); ctx.fillRect(-1.6, -24, 3.2, 18.5);
      ellipse(ctx, -7, -23, 4, 2.6, '#fbfbf6'); ellipse(ctx, 7, -23, 4, 2.6, '#fbfbf6');
      ctx.fillStyle = '#1e1a1c'; ctx.fillRect(-9, -13, 18, 3);
      ctx.fillStyle = '#f2c84a'; ctx.fillRect(-2.4, -13.6, 4.8, 4.2); ctx.fillStyle = '#1e1a1c'; ctx.fillRect(-1, -12.3, 2, 1.6);
    },
    back(ctx, t) { // a sack of presents
      ctx.fillStyle = '#8a5a34'; ctx.beginPath(); ctx.ellipse(-9, -16, 7, 9, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6a4224'; ctx.fillRect(-11, -26, 5, 3);
      ellipse(ctx, -12, -27, 2.4, 2.4, `rgba(255,${200 + Math.sin(t * 4) * 40},90,.9)`);
    },
  },
  snow_parka: {
    legs: '#3a5a8a',
    body(ctx, t) {
      ctx.fillStyle = '#8ec8f0';
      for (let i = 0; i < 4; i++) ellipse(ctx, 0, -8 - i * 4.6, 10 - Math.abs(i - 1.5) * 0.8, 3.4, i % 2 ? '#8ec8f0' : '#a6d6f6');
      ctx.fillStyle = '#f4f1ea'; ctx.beginPath(); ctx.ellipse(0, -24, 10, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 7; i++) ellipse(ctx, -9 + i * 3, -24 + Math.sin(i * 2.1) * 1.2, 1.8, 1.8, '#fffdf8');
      ctx.strokeStyle = '#4a7ab0'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, -5); ctx.stroke();
      const a = 0.5 + Math.sin(t * 3) * 0.4; ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(-6, -17, 1.2, 1.2); ctx.fillRect(5, -11, 1.2, 1.2);
    },
  },
  thai_silk: {
    legs: '#7a3a8a',
    body(ctx, t) {
      // pha sin: a long silk skirt to the ankles with a gold hem
      ctx.fillStyle = '#7a3a8a'; ctx.beginPath(); ctx.moveTo(-9, -10); ctx.lineTo(9, -10); ctx.lineTo(10, 1); ctx.lineTo(-10, 1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8b830'; ctx.fillRect(-10, -1.5, 20, 2.2);
      for (let i = -8; i <= 8; i += 4) { ctx.fillStyle = 'rgba(240,200,80,.55)'; ctx.fillRect(i - 0.6, -9, 1.2, 7); }
      // cream top and a gold sabai sash across one shoulder
      ctx.fillStyle = '#f6ead2'; ctx.beginPath(); ctx.moveTo(-8, -10); ctx.lineTo(8, -10); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
      const g = ctx.createLinearGradient(-8, -24, 8, -10); g.addColorStop(0, '#c88a20'); g.addColorStop(0.5, '#ffe27a'); g.addColorStop(1, '#c88a20');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-8, -25); ctx.lineTo(-3, -25); ctx.lineTo(9, -12); ctx.lineTo(8, -9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8b830'; ctx.fillRect(-9, -11, 18, 2);
      ctx.fillStyle = `rgba(255,255,255,${0.4 + Math.sin(t * 4) * 0.4})`; ctx.fillRect(2, -18, 1, 1);
    },
  },
  sakura_kimono: {
    legs: '#f4a6c0',
    body(ctx) {
      ctx.fillStyle = '#ffc6d8'; ctx.beginPath(); ctx.moveTo(-9.5, 0); ctx.lineTo(9.5, 0); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff4f6'; ctx.beginPath(); ctx.moveTo(-5, -24); ctx.lineTo(0, -16); ctx.lineTo(5, -24); ctx.lineTo(3, -24); ctx.lineTo(0, -19); ctx.lineTo(-3, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c0304a'; ctx.fillRect(-8.5, -15, 17, 5); ctx.fillStyle = '#f2c84a'; ctx.fillRect(-8.5, -12.8, 17, 0.9);
      for (const [x, y] of [[-5, -5], [4, -3], [-2, -20], [5, -7], [-6, -21]]) {
        for (let k = 0; k < 5; k++) { const a = k * 1.2566; ellipse(ctx, x + Math.cos(a) * 1.1, y + Math.sin(a) * 1.1, 0.9, 0.9, '#ff7aa0'); }
        ellipse(ctx, x, y, 0.6, 0.6, '#ffe27a');
      }
      ctx.fillStyle = '#c0304a'; ctx.beginPath(); ctx.moveTo(-8, -12); ctx.lineTo(-13, -6); ctx.lineTo(-9, -6); ctx.closePath(); ctx.fill(); // the obi bow behind
    },
  },
  pirate_coat: {
    legs: '#3a2a24',
    body(ctx) {
      ctx.fillStyle = '#f2ead8'; ctx.beginPath(); ctx.moveTo(-7, -8); ctx.lineTo(7, -8); ctx.lineTo(6, -24); ctx.lineTo(-6, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2c2440';
      ctx.beginPath(); ctx.moveTo(-10.5, -1); ctx.lineTo(-2.5, -4); ctx.lineTo(-3, -24); ctx.lineTo(-8, -24); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10.5, -1); ctx.lineTo(2.5, -4); ctx.lineTo(3, -24); ctx.lineTo(8, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b8282c'; ctx.fillRect(-8, -13, 16, 3); ctx.beginPath(); ctx.moveTo(4, -11); ctx.lineTo(7, -4); ctx.lineTo(3, -5); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 3; i++) { ellipse(ctx, -4.2, -21 + i * 4, 0.9, 0.9, '#f2c84a'); ellipse(ctx, 4.2, -21 + i * 4, 0.9, 0.9, '#f2c84a'); }
      ellipse(ctx, -8, -22.5, 4.4, 2.6, '#2c2440'); ellipse(ctx, 8, -22.5, 4.4, 2.6, '#2c2440');
      ctx.fillStyle = '#f2c84a'; ctx.fillRect(-11, -23, 6, 0.8); ctx.fillRect(5, -23, 6, 0.8);
    },
  },
  school_blazer: {
    legs: '#2a3448',
    body(ctx) {
      ctx.fillStyle = '#3a4a78'; ctx.beginPath(); ctx.moveTo(-9, -3); ctx.lineTo(9, -3); ctx.lineTo(10, -8); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.lineTo(-10, -8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a8a9a'; for (let i = -9; i < 9; i += 3) ctx.fillRect(i, -8, 1.5, 5); // pleated skirt / trousers hint
      ctx.fillStyle = '#f8f8f8'; ctx.beginPath(); ctx.moveTo(-4, -24); ctx.lineTo(0, -15); ctx.lineTo(4, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d0303a'; ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(-3.5, -23); ctx.lineTo(-3.5, -19); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(3.5, -23); ctx.lineTo(3.5, -19); ctx.closePath(); ctx.fill();
      ellipse(ctx, 0, -21, 1, 1, '#a01a24');
      ctx.fillStyle = '#f2c84a'; ctx.fillRect(-6.5, -18, 2.5, 2.2);
    },
  },
  angel_robe: {
    legs: '#e8e4f4',
    body(ctx, t) {
      ctx.fillStyle = '#fbfaff'; ctx.beginPath(); ctx.moveTo(-10.5, 0.5); ctx.lineTo(10.5, 0.5); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(150,140,200,.35)'; ctx.lineWidth = 0.8;
      for (const x of [-5, 0, 5]) { ctx.beginPath(); ctx.moveTo(x * 0.6, -12); ctx.lineTo(x * 1.2, 0); ctx.stroke(); }
      ctx.fillStyle = '#f2c84a'; ctx.fillRect(-8.5, -13, 17, 1.8); ctx.fillRect(-10.5, -1, 21, 1.5);
      ctx.fillStyle = `rgba(255,240,170,${0.35 + Math.sin(t * 2) * 0.2})`; ctx.beginPath(); ctx.ellipse(0, -14, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
    },
    back(ctx, t) { const f = Math.sin(t * 3) * 3; FEATHER(ctx, -1, f, '#ffffff', '#e4e8ff'); FEATHER(ctx, 1, f, '#f4f6ff', '#dce2ff'); },
    glow: '255,240,170',
  },
  bat_cloak: {
    legs: '#2a1c34',
    body(ctx, t) {
      ctx.fillStyle = '#3a2448'; ctx.beginPath(); ctx.moveTo(-11, -1); ctx.lineTo(11, -1); ctx.lineTo(8, -24); ctx.lineTo(-8, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b01a3a'; ctx.beginPath(); ctx.moveTo(-3, -1); ctx.lineTo(3, -1); ctx.lineTo(2, -22); ctx.lineTo(-2, -22); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1a1024'; ctx.beginPath(); ctx.moveTo(-10, -26); ctx.lineTo(-7, -21); ctx.lineTo(-3, -24); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10, -26); ctx.lineTo(7, -21); ctx.lineTo(3, -24); ctx.closePath(); ctx.fill();
      ellipse(ctx, 0, -22.5, 1.8, 1.8, `rgba(255,60,90,${0.6 + Math.sin(t * 4) * 0.3})`);
    },
    back(ctx, t) {
      const f = Math.sin(t * 5) * 3;
      for (const sx of [-1, 1]) {
        ctx.fillStyle = sx < 0 ? '#2a1a34' : '#3a2448';
        ctx.beginPath(); ctx.moveTo(sx * 2, -22); ctx.lineTo(sx * 18, -36 - f); ctx.lineTo(sx * 26, -24 - f * 0.5);
        ctx.quadraticCurveTo(sx * 22, -22, sx * 21, -16); ctx.quadraticCurveTo(sx * 16, -19, sx * 14, -13); ctx.quadraticCurveTo(sx * 9, -16, sx * 2, -12); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#1a1024'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(sx * 18, -36 - f); ctx.lineTo(sx * 14, -13); ctx.stroke();
      }
    },
  },
  fairy_dress: {
    legs: '#7ad0b0',
    body(ctx, t) {
      ctx.fillStyle = '#9ae8c8'; ctx.beginPath(); ctx.moveTo(-12, -3); ctx.quadraticCurveTo(0, 1, 12, -3); ctx.lineTo(6, -24); ctx.lineTo(-6, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c8f6e4'; for (let i = -10; i <= 10; i += 5) ellipse(ctx, i, -3, 2.6, 1.8, '#c8f6e4');
      ctx.fillStyle = '#ff9ac8'; ctx.fillRect(-7, -15, 14, 2);
      for (let i = 0; i < 4; i++) { const a = t * 2 + i * 1.6; ctx.fillStyle = `rgba(255,255,210,${0.5 + Math.sin(a * 2) * 0.4})`; ctx.fillRect(Math.cos(a) * 12 - 0.6, -14 + Math.sin(a) * 9, 1.3, 1.3); }
    },
    back(ctx, t) {
      const f = Math.sin(t * 9) * 0.25;
      for (const sx of [-1, 1]) {
        ctx.save(); ctx.translate(sx * 2, -20); ctx.scale(sx * (1 - Math.abs(f)), 1);
        ctx.fillStyle = 'rgba(160,240,255,.6)'; ctx.beginPath(); ctx.ellipse(10, -8, 11, 7, -0.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,180,230,.55)'; ctx.beginPath(); ctx.ellipse(8, 5, 7, 5, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.ellipse(10, -8, 11, 7, -0.6, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    },
  },
  star_gown: {
    legs: '#2a2050',
    body(ctx, t) {
      const g = ctx.createLinearGradient(0, -24, 0, 1); g.addColorStop(0, '#3a2a78'); g.addColorStop(0.6, '#5a3aa8'); g.addColorStop(1, '#a070e0');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-13, 1); ctx.quadraticCurveTo(0, 3, 13, 1); ctx.lineTo(6, -13); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.lineTo(-6, -13); ctx.closePath(); ctx.fill();
      for (let i = 0; i < 9; i++) {
        const x = Math.sin(i * 7.3) * 9, y = -2 - ((i * 3.7) % 20), a = 0.4 + Math.sin(t * 3 + i * 1.7) * 0.5;
        ctx.fillStyle = `rgba(255,245,200,${Math.max(0, a)})`; ctx.fillRect(x - 0.7, y - 0.7, 1.4, 1.4);
      }
      ctx.fillStyle = '#ffe27a'; ctx.fillRect(-6.5, -14, 13, 1.4);
      ctx.save(); ctx.translate(0, -19); ctx.rotate(t * 0.8); ctx.fillStyle = '#fff4b0';
      ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 1 : 2.6, a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.restore();
    },
    back(ctx, t) { // a drifting star-dust trail
      for (let i = 0; i < 5; i++) { const k = (t * 0.6 + i / 5) % 1; ctx.fillStyle = `rgba(200,170,255,${0.7 * (1 - k)})`; ctx.fillRect(-6 - k * 10, -16 + k * 14 + Math.sin(i) * 3, 1.6, 1.6); }
    },
  },
};

// hats for the head slot ("cos")
function moreHats(ctx, id, t) {
  if (id === 'santa_hat') {
    ctx.fillStyle = '#d0302c'; ctx.beginPath(); ctx.moveTo(-12, -46); ctx.quadraticCurveTo(-2, -66, 14, -58); ctx.lineTo(12, -46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fbfbf6'; ctx.fillRect(-13, -48, 26, 4.5); ellipse(ctx, 15, -57, 3.2, 3.2, '#fbfbf6');
    return true;
  }
  if (id === 'bunny_ears') {
    for (const sx of [-1, 1]) {
      ctx.save(); ctx.translate(sx * 5, -46); ctx.rotate(sx * (0.18 + Math.sin(t * 2 + sx) * 0.05));
      ellipse(ctx, 0, -10, 3.6, 10, '#fbfbf6'); ellipse(ctx, 0, -10, 1.8, 7.5, '#ffb6cc'); ctx.restore();
    }
    return true;
  }
  if (id === 'witch_hat') {
    ctx.fillStyle = '#3a2448'; ctx.beginPath(); ctx.ellipse(0, -46, 17, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-9, -47); ctx.lineTo(9, -47); ctx.quadraticCurveTo(4, -60, 12, -70); ctx.quadraticCurveTo(-2, -62, -9, -47); ctx.fill();
    ctx.fillStyle = '#9a5ad8'; ctx.fillRect(-9, -51, 18, 3); ellipse(ctx, 0, -49.5, 1.5, 1.5, '#ffe27a');
    return true;
  }
  if (id === 'angel_halo') {
    ctx.strokeStyle = `rgba(255,230,120,${0.8 + Math.sin(t * 3) * 0.2})`; ctx.lineWidth = 2.4;
    ctx.shadowColor = '#ffe27a'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.ellipse(0, -56 + Math.sin(t * 2) * 1.2, 10, 3, 0, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
    return true;
  }
  if (id === 'pirate_hat') {
    ctx.fillStyle = '#1e1a24'; ctx.beginPath(); ctx.moveTo(-16, -46); ctx.quadraticCurveTo(0, -42, 16, -46); ctx.quadraticCurveTo(12, -60, 0, -58); ctx.quadraticCurveTo(-12, -60, -16, -46); ctx.fill();
    ctx.fillStyle = '#f2c84a'; ctx.fillRect(-14, -48, 28, 1.2);
    ellipse(ctx, 0, -52, 2.6, 2.4, '#fbfbf6'); ctx.fillStyle = '#1e1a24'; ctx.fillRect(-1.6, -52.5, 1, 1); ctx.fillRect(0.6, -52.5, 1, 1);
    return true;
  }
  if (id === 'sakura_pin') {
    for (const [x, y] of [[9, -46], [12, -42]]) {
      for (let k = 0; k < 5; k++) { const a = k * 1.2566 + t * 0.3; ellipse(ctx, x + Math.cos(a) * 2, y + Math.sin(a) * 2, 1.6, 1.6, '#ff9ac0'); }
      ellipse(ctx, x, y, 1, 1, '#ffe27a');
    }
    ctx.strokeStyle = '#c0304a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(7, -44); ctx.lineTo(16, -50); ctx.stroke();
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ cosmetics (drawn in character space)
function drawHat(ctx, id, t) {
  if (moreHats(ctx, id, t)) return;
  if (id === 'cat_ears') {
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#3a2a3a';
      ctx.beginPath(); ctx.moveTo(sx * 4, -46); ctx.lineTo(sx * 12, -58); ctx.lineTo(sx * 13, -43); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffb0c8';
      ctx.beginPath(); ctx.moveTo(sx * 6, -46); ctx.lineTo(sx * 11.5, -54); ctx.lineTo(sx * 11.5, -45); ctx.closePath(); ctx.fill();
    }
  } else if (id === 'flower_crown') {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      ellipse(ctx, Math.cos(a) * 13, -42 + Math.sin(a) * 5, 3, 3, ['#ffef7a', '#ff9ac8', '#ffffff', '#b8a0ff'][i % 4]);
    }
    ctx.strokeStyle = '#4a9a3a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, -42, 13, 5, 0, Math.PI, 0); ctx.stroke();
  } else if (id === 'lantern_hat') {
    ctx.fillStyle = '#d03a3a'; ctx.beginPath(); ctx.ellipse(0, -54, 9, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0c040'; ctx.fillRect(-6, -63, 12, 3); ctx.fillRect(-6, -47, 12, 3);
    ctx.fillStyle = `rgba(255,220,120,${0.5 + Math.sin(t * 4) * 0.3})`; ellipse(ctx, 0, -54, 4, 5, ctx.fillStyle);
    ctx.strokeStyle = '#f0c040'; ctx.beginPath(); ctx.moveTo(0, -63); ctx.lineTo(0, -68); ctx.stroke();
  } else if (id === 'vesper_mask') {
    // Vesper's silver half mask over the eyes, with a violet glint
    ctx.fillStyle = '#d8dde8'; ctx.strokeStyle = '#7a8090'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-9, -40); ctx.quadraticCurveTo(0, -44, 9, -40); ctx.lineTo(8, -34); ctx.quadraticCurveTo(4, -32, 0, -35); ctx.quadraticCurveTo(-4, -32, -8, -34); ctx.closePath(); ctx.fill(); ctx.stroke();
    ellipse(ctx, -4, -37.5, 1.8, 1.2, '#2a1a3a'); ellipse(ctx, 4, -37.5, 1.8, 1.2, '#2a1a3a');
    ctx.fillStyle = `rgba(190,120,255,${0.5 + Math.sin(t * 3) * 0.4})`; ctx.fillRect(6, -40, 1.2, 1.2);
  } else if (id === 'star_crown') {
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath(); ctx.moveTo(-11, -44); ctx.lineTo(-11, -54); ctx.lineTo(-5, -49); ctx.lineTo(0, -58); ctx.lineTo(5, -49); ctx.lineTo(11, -54); ctx.lineTo(11, -44); ctx.closePath(); ctx.fill();
    ellipse(ctx, 0, -48, 2.2, 2.2, '#5ad8e8'); ellipse(ctx, -7, -47, 1.5, 1.5, '#ff7a9a'); ellipse(ctx, 7, -47, 1.5, 1.5, '#ff7a9a');
    ctx.fillStyle = `rgba(255,255,255,${0.5 + Math.sin(t * 5) * 0.5})`; ctx.fillRect(-0.5, -62, 1, 4);
  }
}

// ------------------------------------------------------------------ monsters added in later phases
const MORE_MOBS = {
  glowmite(ctx, t) { // a drifting ember-bug of the Glimmer Hollow
    const fl = Math.sin(t * 4) * 3, w = Math.sin(t * 22) * 0.5;
    ctx.translate(0, -26 + fl);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 20);
    g.addColorStop(0, 'rgba(255,190,90,.55)'); g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.fillRect(-20, -20, 40, 40);
    ctx.fillStyle = 'rgba(255,240,200,.6)';
    ctx.beginPath(); ctx.ellipse(-7, -6, 8, 4, -0.5 + w, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(5, -7, 8, 4, 0.5 - w, 0, Math.PI * 2); ctx.fill();
    ellipse(ctx, -3, 2, 7, 5.5, '#ff9a3a'); ellipse(ctx, -5, 3, 4, 3.5, '#ffe27a');
    ellipse(ctx, 5, 0, 5, 4.5, '#8a4a2a');
    ellipse(ctx, 6, -1, 1.3, 1.6, '#fff6c0'); ellipse(ctx, 9, -1, 1.1, 1.4, '#fff6c0');
  },
  geode_brute(ctx, t) { // a walking boulder with a glowing core
    const b = Math.abs(Math.sin(t * 2.5)) * 1.5;
    ctx.translate(0, -b);
    ctx.fillStyle = '#4b4658'; ctx.fillRect(-13, -8, 9, 8); ctx.fillRect(4, -8, 9, 8);
    ctx.fillStyle = '#5d576e';
    ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-20, -24); ctx.lineTo(-9, -36); ctx.lineTo(10, -36); ctx.lineTo(20, -24); ctx.lineTo(18, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#756f88'; ctx.beginPath(); ctx.moveTo(-9, -36); ctx.lineTo(10, -36); ctx.lineTo(5, -27); ctx.lineTo(-6, -27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4b4658'; ctx.fillRect(-26, -26, 8, 16); ctx.fillRect(18, -26, 8, 16);
    const pulse = 0.6 + Math.sin(t * 4) * 0.25;
    ctx.fillStyle = `rgba(190,110,255,${pulse})`;
    ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(6, -17); ctx.lineTo(0, -9); ctx.lineTo(-6, -17); ctx.closePath(); ctx.fill();
    ellipse(ctx, 3, -30, 2, 1.6, '#e0b0ff'); ellipse(ctx, 9, -30, 2, 1.6, '#e0b0ff');
  },
  matriarch(ctx, t) { // Hollow Matriarch: queen of the Glowmites
    const fl = Math.sin(t * 2.5) * 3, w = Math.sin(t * 16) * 0.35;
    ctx.translate(0, -30 + fl);
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    g.addColorStop(0, 'rgba(255,150,70,.5)'); g.addColorStop(1, 'rgba(255,150,70,0)');
    ctx.fillStyle = g; ctx.fillRect(-34, -34, 68, 68);
    ctx.fillStyle = 'rgba(255,230,190,.55)';
    for (const sg of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sg * 12, -9, 15, 6, sg * (0.5 - w), 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(sg * 10, 0, 11, 4.5, sg * (0.2 - w), 0, Math.PI * 2); ctx.fill(); }
    ellipse(ctx, -5, 6, 11, 9, '#ff8a2a'); ellipse(ctx, -7, 8, 7, 6, '#ffe27a');
    ellipse(ctx, 7, 0, 8, 7, '#7a3a22');
    ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(4, -15); ctx.lineTo(7, -8); ctx.lineTo(10, -16); ctx.lineTo(12, -6); ctx.closePath(); ctx.fill();
    ellipse(ctx, 8, -1, 1.8, 2.2, '#fff6c0'); ellipse(ctx, 12, -1, 1.6, 2, '#fff6c0');
  },
  kael_phantom(ctx, t) { // a pale spirit swordsman
    const fl = Math.sin(t * 2.2) * 2;
    ctx.translate(0, fl - 2);
    ctx.globalAlpha *= 0.82;
    const g = ctx.createRadialGradient(0, -22, 2, 0, -22, 30);
    g.addColorStop(0, 'rgba(190,220,255,.4)'); g.addColorStop(1, 'rgba(190,220,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-30, -54, 60, 60);
    ctx.fillStyle = '#c8dcff';
    ctx.beginPath(); ctx.moveTo(-9, 0); ctx.quadraticCurveTo(-12, -18, -8, -30); ctx.lineTo(8, -30); ctx.quadraticCurveTo(12, -18, 7, 0); ctx.quadraticCurveTo(3, -5, 0, 0); ctx.quadraticCurveTo(-4, -5, -9, 0); ctx.fill();
    ellipse(ctx, 0, -37, 8, 8, '#e6f0ff');
    ctx.fillStyle = '#f0f0ff'; ctx.beginPath(); ctx.moveTo(-8, -40); ctx.quadraticCurveTo(0, -52, 9, -40); ctx.quadraticCurveTo(0, -44, -8, -40); ctx.fill();
    ellipse(ctx, 2, -37, 1.4, 1.8, '#3a5a9a'); ellipse(ctx, 6, -37, 1.2, 1.6, '#3a5a9a');
    ctx.save(); ctx.translate(11, -22); ctx.rotate(-0.5 + Math.sin(t * 3) * 0.15);
    ctx.fillStyle = '#f4f8ff'; ctx.fillRect(-1.5, -24, 3, 24); ctx.fillStyle = '#9ab0e0'; ctx.fillRect(-5, -1, 10, 2.5);
    ctx.restore();
  },
  titan(ctx, t) { // Moonfall Titan: world boss
    const b = Math.sin(t * 1.6) * 1.5;
    ctx.translate(0, b);
    const g = ctx.createRadialGradient(0, -30, 4, 0, -30, 44);
    g.addColorStop(0, 'rgba(160,170,255,.4)'); g.addColorStop(1, 'rgba(160,170,255,0)');
    ctx.fillStyle = g; ctx.fillRect(-46, -76, 92, 86);
    ctx.fillStyle = '#2e2b4a'; ctx.fillRect(-14, -10, 10, 10); ctx.fillRect(4, -10, 10, 10);
    ctx.fillStyle = '#3d3966';
    ctx.beginPath(); ctx.moveTo(-18, -8); ctx.lineTo(18, -8); ctx.lineTo(22, -40); ctx.lineTo(-22, -40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2e2b4a'; ctx.fillRect(-31, -40, 9, 24); ctx.fillRect(22, -40, 9, 24);
    ellipse(ctx, -26, -14, 6, 5, '#4d4980'); ellipse(ctx, 26, -14, 6, 5, '#4d4980');
    ctx.fillStyle = '#f6f2c8'; // crescent on the chest
    ctx.beginPath(); ctx.arc(0, -24, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3d3966'; ctx.beginPath(); ctx.arc(3.5, -26, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4d4980'; ctx.beginPath(); ctx.moveTo(-10, -40); ctx.lineTo(10, -40); ctx.lineTo(8, -54); ctx.lineTo(-8, -54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6f2c8';
    ctx.beginPath(); ctx.moveTo(-8, -52); ctx.lineTo(-15, -66); ctx.lineTo(-4, -54); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -52); ctx.lineTo(15, -66); ctx.lineTo(4, -54); ctx.fill();
    const e = 0.7 + Math.sin(t * 5) * 0.3;
    ellipse(ctx, 2, -47, 2, 1.6, `rgba(255,250,170,${e})`); ellipse(ctx, 7, -47, 2, 1.6, `rgba(255,250,170,${e})`);
  },
  lantern_wisp(ctx, t) {
    const fl = Math.sin(t * 3) * 4;
    ctx.translate(0, -24 + fl);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
    g.addColorStop(0, 'rgba(255,200,100,.7)'); g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g; ctx.fillRect(-22, -22, 44, 44);
    ctx.fillStyle = '#e04a3a'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0c040'; ctx.fillRect(-6, -12, 12, 3); ctx.fillRect(-6, 9, 12, 3);
    ellipse(ctx, -3, -1, 1.5, 2, '#3a1a1a'); ellipse(ctx, 3, -1, 1.5, 2, '#3a1a1a');
    ctx.fillStyle = '#f0c040'; ctx.fillRect(-0.7, 12, 1.4, 6 + Math.sin(t * 6) * 2);
  },
  ruin_crab(ctx, t) {
    const w = Math.sin(t * 6) * 0.2;
    ctx.fillStyle = '#c0503a';
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.fillRect(s * (6 + i * 3), -4, s * 6, 2); }
    ellipse(ctx, 0, -9, 15, 9, '#d8643f');
    ellipse(ctx, -2, -12, 8, 4, '#e88a5a');
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * 14, -14); ctx.rotate(s * w);
      ellipse(ctx, 0, -4, 6, 5, '#d8643f'); ctx.fillStyle = '#7a2a1a'; ctx.fillRect(-1, -8, 2, 5); ctx.restore();
    }
    ellipse(ctx, -3, -19, 2, 2, '#fff'); ellipse(ctx, 3, -19, 2, 2, '#fff'); ellipse(ctx, -3, -19, 1, 1, '#000'); ellipse(ctx, 3, -19, 1, 1, '#000');
  },
  drowned_knight(ctx, t) {
    const b = Math.sin(t * 3) * 1;
    ctx.translate(0, b);
    ctx.fillStyle = '#3a5a6a'; ctx.fillRect(-8, -10, 6, 10); ctx.fillRect(2, -10, 6, 10);
    ctx.fillStyle = '#4a7080'; ctx.beginPath(); ctx.moveTo(-11, -8); ctx.lineTo(11, -8); ctx.lineTo(9, -30); ctx.lineTo(-9, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5ad8c8'; ctx.globalAlpha = 0.6; ctx.fillRect(-9, -22, 18, 2); ctx.globalAlpha = 1;
    ellipse(ctx, 0, -38, 9, 9, '#5a8090');
    ctx.fillStyle = '#1a2a30'; ctx.fillRect(-6, -40, 12, 3);
    ellipse(ctx, -3, -39, 1.4, 1, '#7affe8'); ellipse(ctx, 3, -39, 1.4, 1, '#7affe8');
    ctx.fillStyle = '#9ab0b8'; ctx.fillRect(10, -40, 3, 32); ctx.fillStyle = '#6a5030'; ctx.fillRect(7, -12, 9, 3);
    ctx.fillStyle = '#3a6a5a'; ctx.beginPath(); ctx.moveTo(-9, -46); ctx.lineTo(-5, -52); ctx.lineTo(-3, -46); ctx.fill();
  },
  tidecaller(ctx, t) {
    const b = Math.sin(t * 2) * 2;
    ctx.translate(0, b);
    const g = ctx.createRadialGradient(0, -28, 2, 0, -28, 40);
    g.addColorStop(0, 'rgba(90,220,230,.45)'); g.addColorStop(1, 'rgba(90,220,230,0)');
    ctx.fillStyle = g; ctx.fillRect(-40, -70, 80, 80);
    ctx.fillStyle = '#2a7a8a';
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 5, -8); ctx.quadraticCurveTo(i * 9 + Math.sin(t * 4 + i) * 4, 0, i * 11, 2); ctx.lineTo(i * 5 + 3, -8); ctx.fill(); }
    ctx.fillStyle = '#3aa0b0'; ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(14, -6); ctx.lineTo(10, -36); ctx.lineTo(-10, -36); ctx.closePath(); ctx.fill();
    ellipse(ctx, 0, -44, 11, 10, '#4ab8c8');
    ctx.fillStyle = '#f0e0a0';
    for (const cx of [-7, 0, 7]) { ctx.beginPath(); ctx.moveTo(cx - 3, -52); ctx.lineTo(cx, -62); ctx.lineTo(cx + 3, -52); ctx.fill(); }
    ellipse(ctx, -4, -45, 2, 2, '#fff'); ellipse(ctx, 4, -45, 2, 2, '#fff');
    ctx.fillStyle = '#d8c070'; ctx.fillRect(15, -50, 3, 46); ellipse(ctx, 16.5, -52, 4, 4, '#bff8ff');
  },
  star_sprite(ctx, t) {
    const fl = Math.sin(t * 4) * 4;
    ctx.translate(0, -26 + fl);
    ctx.rotate(Math.sin(t * 2) * 0.2);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
    g.addColorStop(0, 'rgba(255,250,180,.8)'); g.addColorStop(1, 'rgba(255,250,180,0)');
    ctx.fillStyle = g; ctx.fillRect(-18, -18, 36, 36);
    ctx.fillStyle = '#ffe866';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 12, a = (i / 10) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
    ellipse(ctx, -2.5, 0, 1.2, 1.6, '#5a4a20'); ellipse(ctx, 2.5, 0, 1.2, 1.6, '#5a4a20');
  },
  cliff_golem(ctx, t) {
    const b = Math.abs(Math.sin(t * 2)) * 1.5;
    ctx.translate(0, -b);
    ctx.fillStyle = '#6a6458'; ctx.fillRect(-12, -10, 9, 10); ctx.fillRect(3, -10, 9, 10);
    ctx.fillStyle = '#8a8270'; ctx.beginPath(); ctx.moveTo(-17, -8); ctx.lineTo(17, -8); ctx.lineTo(14, -36); ctx.lineTo(-14, -36); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6a8a4a'; ctx.fillRect(-14, -38, 28, 4);
    ctx.fillStyle = '#7a7262'; ctx.fillRect(-24, -34, 8, 22); ctx.fillRect(16, -34, 8, 22);
    ellipse(ctx, 0, -42, 9, 7, '#9a927e');
    ellipse(ctx, -3, -42, 1.8, 1.8, '#ffe866'); ellipse(ctx, 4, -42, 1.8, 1.8, '#ffe866');
    ctx.fillStyle = '#ffe866'; ctx.globalAlpha = 0.6 + Math.sin(t * 3) * 0.3; ctx.fillRect(-2, -26, 4, 4); ctx.globalAlpha = 1;
  },
  sky_wyvern(ctx, t) {
    const fly = Math.sin(t * 3) * 4, flap = Math.sin(t * 9) * 0.5;
    ctx.translate(0, -34 + fly);
    ctx.fillStyle = '#4a7ab0';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.rotate(flap * 0.6);
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(26, -16); ctx.lineTo(22, -4); ctx.lineTo(28, 2); ctx.lineTo(16, 4); ctx.lineTo(8, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ellipse(ctx, 0, 2, 8, 11, '#5a8ac0');
    ctx.fillStyle = '#5a8ac0'; ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(-4, 20, -12, 22); ctx.lineTo(-2, 12); ctx.fill();
    ellipse(ctx, 7, -8, 6, 5, '#6a9ad0');
    ctx.fillStyle = '#e8e0c0'; ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(2, -19); ctx.lineTo(7, -13); ctx.fill();
    ellipse(ctx, 9, -9, 1.4, 1.4, '#ff5a3a');
  },
  starfall_drake(ctx, t) {
    const b = Math.sin(t * 1.6) * 2, flap = Math.sin(t * 3) * 0.25;
    ctx.translate(0, b);
    const g = ctx.createRadialGradient(0, -30, 2, 0, -30, 46);
    g.addColorStop(0, 'rgba(255,200,90,.4)'); g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g; ctx.fillRect(-46, -80, 92, 90);
    ctx.fillStyle = '#3a2a5a';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.translate(4, -30); ctx.rotate(flap - 0.2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, -24); ctx.lineTo(26, -8); ctx.lineTo(34, -2); ctx.lineTo(20, 4); ctx.lineTo(10, 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,120,.8)'; ellipse(ctx, 22, -10, 1.5, 1.5, ctx.fillStyle); ellipse(ctx, 14, -2, 1.2, 1.2, ctx.fillStyle);
      ctx.fillStyle = '#3a2a5a';
      ctx.restore();
    }
    ctx.fillStyle = '#4a3a7a'; ctx.beginPath(); ctx.moveTo(-4, -8); ctx.quadraticCurveTo(-20, -2, -28, -10); ctx.lineTo(-8, -14); ctx.fill();
    ellipse(ctx, 0, -20, 16, 14, '#4a3a7a');
    ctx.fillStyle = '#4a3a7a'; ctx.fillRect(-10, -8, 6, 8); ctx.fillRect(4, -8, 6, 8);
    ellipse(ctx, 0, -18, 9, 9, '#ffd88a');
    ctx.fillStyle = '#4a3a7a'; ctx.beginPath(); ctx.moveTo(6, -28); ctx.quadraticCurveTo(14, -42, 14, -48); ctx.lineTo(20, -44); ctx.lineTo(12, -26); ctx.fill();
    ellipse(ctx, 18, -48, 8, 6, '#5a4a8a');
    ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.moveTo(14, -53); ctx.lineTo(10, -62); ctx.lineTo(17, -54); ctx.fill();
    ctx.beginPath(); ctx.moveTo(20, -53); ctx.lineTo(22, -62); ctx.lineTo(23, -52); ctx.fill();
    ellipse(ctx, 21, -49, 1.6, 1.6, '#ff5a3a');
  },
};
export function drawMoreMob(ctx, k, t) {
  const f = MORE_MOBS[k];
  if (f) { f(ctx, t); return true; }
  return false;
}

// ------------------------------------------------------------------ gathering nodes, ruins, furniture, crops, stalls
export function drawNode(ctx, x, y, code, depleted, t) {
  ctx.save();
  if (depleted) ctx.globalAlpha = 0.45;
  if (code === 8) { // herb bush
    ellipse(ctx, x, y, 13, 5, 'rgba(0,0,0,.22)');
    ellipse(ctx, x - 6, y - 8, 9, 8, '#3e8a3a'); ellipse(ctx, x + 6, y - 9, 9, 8, '#4a9a42'); ellipse(ctx, x, y - 14, 9, 8, '#56aa4a');
    if (!depleted) for (const [dx, dy, c] of [[-6, -14, '#ffe866'], [5, -16, '#e8e8ff'], [0, -9, '#ffe866'], [8, -8, '#e8e8ff']]) ellipse(ctx, x + dx, y + dy, 2.3, 2.3, c);
  } else {
    const fleck = { 6: '#e08a3a', 7: '#f0f4ff', 9: '#ffe866' }[code];
    const body = code === 9 ? '#4a4470' : '#8c8a9a';
    ellipse(ctx, x, y + 1, 15, 5, 'rgba(0,0,0,.25)');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 11, y - 16); ctx.lineTo(x + 1, y - 22); ctx.lineTo(x + 12, y - 13); ctx.lineTo(x + 14, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(code === 9 ? '#4a4470' : '#8c8a9a', 1.2); ctx.beginPath(); ctx.moveTo(x - 11, y - 16); ctx.lineTo(x + 1, y - 22); ctx.lineTo(x + 3, y - 11); ctx.lineTo(x - 6, y - 8); ctx.closePath(); ctx.fill();
    if (!depleted) {
      for (const [dx, dy] of [[-7, -10], [4, -15], [7, -6], [-2, -4]]) {
        ctx.fillStyle = fleck; ctx.beginPath(); ctx.moveTo(x + dx, y + dy - 3); ctx.lineTo(x + dx + 2.5, y + dy); ctx.lineTo(x + dx, y + dy + 3); ctx.lineTo(x + dx - 2.5, y + dy); ctx.fill();
      }
      if (code === 9 || code === 7) {
        const a = 0.4 + Math.sin(t * 3 + x) * 0.3;
        ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(x + 3, y - 20, 1.5, 5); ctx.fillRect(x + 1.25, y - 18.25, 5, 1.5);
      }
    }
  }
  ctx.restore();
}
export function drawPillar(ctx, x, y) {
  ellipse(ctx, x, y, 12, 5, 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#9aa8a0'; ctx.fillRect(x - 8, y - 46, 16, 46);
  ctx.fillStyle = '#b8c4bc'; ctx.fillRect(x - 8, y - 46, 5, 46);
  ctx.fillStyle = '#c8d4cc'; ctx.fillRect(x - 11, y - 52, 22, 7);
  ctx.fillStyle = '#5a9a7a'; ctx.globalAlpha = 0.6; ctx.fillRect(x - 8, y - 18, 16, 3); ctx.fillRect(x + 2, y - 34, 6, 3); ctx.globalAlpha = 1;
}
export function drawFurn(ctx, x, y, code, t) {
  ellipse(ctx, x, y, 12, 4.5, 'rgba(0,0,0,.22)');
  if (code === 20) { // chair
    ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 8, y - 10, 16, 4); ctx.fillRect(x - 8, y - 6, 2, 6); ctx.fillRect(x + 6, y - 6, 2, 6);
    ctx.fillStyle = '#b07a44'; ctx.fillRect(x - 8, y - 26, 16, 16);
    ctx.fillStyle = '#d04a5a'; ctx.fillRect(x - 7, y - 12, 14, 2);
  } else if (code === 21) { // round table
    ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 2, y - 14, 4, 14);
    ellipse(ctx, x, y - 15, 15, 7, '#a8743e'); ellipse(ctx, x, y - 16, 13, 5.5, '#c08a4e');
    ellipse(ctx, x + 4, y - 18, 3, 2, '#fff'); ellipse(ctx, x + 4, y - 19, 2, 1, '#8a5a3a');
  } else if (code === 22) { // flower pot
    ctx.fillStyle = '#c0603a'; ctx.beginPath(); ctx.moveTo(x - 7, y - 12); ctx.lineTo(x + 7, y - 12); ctx.lineTo(x + 5, y); ctx.lineTo(x - 5, y); ctx.fill();
    ellipse(ctx, x - 4, y - 18, 5, 5, '#4a9a42'); ellipse(ctx, x + 4, y - 19, 5, 5, '#56aa4a'); ellipse(ctx, x, y - 24, 5, 5, '#4a9a42');
    for (const [dx, dy] of [[-4, -20], [4, -22], [0, -27]]) ellipse(ctx, x + dx, y + dy, 2.5, 2.5, '#ff9ac8');
  } else if (code === 23 || code === 27) { // lanterns
    const col = code === 27 ? '170,140,255' : '255,220,140';
    ctx.fillStyle = '#3a3a4a'; ctx.fillRect(x - 1.5, y - 30, 3, 30);
    const g = ctx.createRadialGradient(x, y - 34, 1, x, y - 34, 22);
    g.addColorStop(0, `rgba(${col},${0.7 + Math.sin(t * 3) * 0.15})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - 22, y - 56, 44, 44);
    if (code === 27) { ctx.fillStyle = '#b89aff'; ctx.beginPath(); ctx.moveTo(x, y - 44); ctx.lineTo(x + 6, y - 34); ctx.lineTo(x, y - 26); ctx.lineTo(x - 6, y - 34); ctx.fill(); } else { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x - 5, y - 40, 10, 10); ctx.fillStyle = '#3a3a4a'; ctx.fillRect(x - 6, y - 42, 12, 2); }
  } else if (code === 24) { // bed
    ctx.fillStyle = '#8a5a3a'; ctx.beginPath(); ctx.moveTo(x - 20, y - 4); ctx.lineTo(x, y + 6); ctx.lineTo(x + 20, y - 4); ctx.lineTo(x, y - 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7aa0e0'; ctx.beginPath(); ctx.moveTo(x - 18, y - 10); ctx.lineTo(x, y); ctx.lineTo(x + 16, y - 9); ctx.lineTo(x - 2, y - 19); ctx.closePath(); ctx.fill();
    ellipse(ctx, x + 9, y - 14, 6, 3.5, '#fff');
    ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x + 14, y - 24, 5, 18);
  } else if (code === 25) { // bookshelf
    ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x - 12, y - 40, 24, 40);
    const cols = ['#c04a4a', '#4a7ac0', '#5aa04a', '#e0b040', '#9a5ac0'];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { ctx.fillStyle = cols[(i + r) % 5]; ctx.fillRect(x - 10 + i * 4, y - 37 + r * 12, 3, 9); }
  } else if (code === 26) { // rug (walkable, drawn flat)
    ctx.fillStyle = '#9a5ac0'; ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x, y - 13); ctx.lineTo(x + 26, y); ctx.lineTo(x, y + 13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 18, y); ctx.lineTo(x, y - 9); ctx.lineTo(x + 18, y); ctx.lineTo(x, y + 9); ctx.closePath(); ctx.stroke();
  }
}
export function drawCrop(ctx, x, y, ripe, t) {
  ellipse(ctx, x, y, 9, 3.5, 'rgba(60,30,10,.35)');
  const sw = Math.sin(t * 2 + x) * 1.5;
  ctx.strokeStyle = '#4a9a3a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y - 8, x + sw, ripe ? -20 + y : -10 + y); ctx.stroke();
  ellipse(ctx, x - 4 + sw, y - (ripe ? 12 : 7), 4, 2, '#5cb84a'); ellipse(ctx, x + 4 + sw, y - (ripe ? 15 : 8), 4, 2, '#5cb84a');
  if (ripe) { ellipse(ctx, x + sw, y - 22, 4.5, 4.5, '#ffe866'); ellipse(ctx, x + sw, y - 22, 2, 2, '#ff9a3a'); }
}
export function drawStall(ctx, x, y, t) {
  ellipse(ctx, x, y, 20, 7, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 18, y - 14, 36, 14);
  ctx.fillStyle = '#b8844a'; ctx.fillRect(x - 18, y - 16, 36, 3);
  ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x - 17, y - 44, 3, 30); ctx.fillRect(x + 14, y - 44, 3, 30);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#e04a5a'; ctx.fillRect(x - 20 + i * 7, y - 48, 7, 8); }
  // the puppet shopkeeper
  const b = Math.sin(t * 3) * 1.5;
  ellipse(ctx, x, y - 26 + b, 6, 6, '#ffdcc0');
  ctx.fillStyle = '#d04a8a'; ctx.fillRect(x - 5, y - 20 + b, 10, 6);
  ellipse(ctx, x - 2, y - 27 + b, 1, 1.4, '#222'); ellipse(ctx, x + 2, y - 27 + b, 1, 1.4, '#222');
  ctx.fillStyle = '#ffd36b'; ctx.fillRect(x - 7, y - 33 + b, 14, 3);
  for (const [dx, c] of [[-11, '#ff9ac8'], [-4, '#7ad0ff'], [9, '#ffe866']]) ellipse(ctx, x + dx, y - 18, 2.5, 2.5, c);
}
export function drawKinEvo(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + (i * Math.PI * 2) / 3;
    ellipse(ctx, x + Math.cos(a) * 12, y - 16 + Math.sin(a) * 4, 1.6, 1.6, '#ffe866');
  }
}

// ---------------------------------------------------------------- buff effects around a character
// bits: 1 attack (fire), 2 defence (shield dome), 4 speed (wind), 8 other (violet ring), 16 Kin aura (gold motes)
const BUFF_COL = { 1: [255, 110, 60], 2: [110, 190, 255], 4: [120, 255, 170], 8: [185, 162, 255], 16: [255, 214, 107] };
function buffBack(ctx, x, y, bf, t, seed) {
  ctx.save();
  if (bf & 1) { // a ring of flame on the ground
    const g = ctx.createRadialGradient(x, y, 4, x, y, 20);
    g.addColorStop(0, 'rgba(255,140,60,0)'); g.addColorStop(0.7, `rgba(255,90,40,${0.28 + Math.sin(t * 9) * 0.08})`); g.addColorStop(1, 'rgba(255,60,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (bf & 8) {
    ctx.strokeStyle = `rgba(185,162,255,${0.5 + Math.sin(t * 5) * 0.3})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 17, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (bf & 16) {
    ctx.strokeStyle = `rgba(255,214,107,${0.45 + Math.sin(t * 3) * 0.2})`; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]); ctx.lineDashOffset = -t * 12;
    ctx.beginPath(); ctx.ellipse(x, y, 21, 9, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}
export function drawBuffFront(ctx, x, y, bf, t, seed = 0) {
  if (!bf) return;
  ctx.save();
  if (bf & 1) { // embers rising
    for (let i = 0; i < 7; i++) {
      const ph = (t * 0.9 + i / 7 + seed * 0.13) % 1, a = i * 2.4 + seed;
      const ex = x + Math.cos(a) * 13 * (1 - ph * 0.4), ey = y - ph * 42 + Math.sin(a) * 4;
      ctx.fillStyle = `rgba(255,${120 + 100 * (1 - ph) | 0},50,${(1 - ph) * 0.9})`;
      ctx.beginPath(); ctx.arc(ex, ey, 2.2 * (1 - ph) + 0.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (bf & 2) { // a soft shield dome with hex shimmer
    const a = 0.26 + Math.sin(t * 4) * 0.06;
    const g = ctx.createRadialGradient(x, y - 20, 6, x, y - 18, 26);
    g.addColorStop(0, 'rgba(150,210,255,0)'); g.addColorStop(0.85, `rgba(120,190,255,${a})`); g.addColorStop(1, `rgba(200,235,255,${a + 0.25})`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y - 18, 21, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(170,220,255,${0.55 + Math.sin(t * 4) * 0.2})`; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.strokeStyle = `rgba(200,235,255,${0.35 + Math.sin(t * 4 + 1) * 0.15})`; ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) { const ang = t * 0.8 + i * Math.PI / 3; const hx = x + Math.cos(ang) * 14, hy = y - 18 + Math.sin(ang) * 17;
      ctx.beginPath(); for (let k = 0; k < 6; k++) { const q = k * Math.PI / 3; ctx[k ? 'lineTo' : 'moveTo'](hx + Math.cos(q) * 3, hy + Math.sin(q) * 3); } ctx.closePath(); ctx.stroke(); }
  }
  if (bf & 4) { // wind streaks circling the legs
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a0 = t * 6 + i * 2.1;
      ctx.strokeStyle = `rgba(140,255,190,${0.55 - i * 0.12})`;
      ctx.beginPath(); ctx.ellipse(x, y - 8 - i * 6, 16 - i * 2, 6, 0, a0, a0 + 1.6); ctx.stroke();
    }
  }
  if (bf & 16) { // golden motes from the Kin's aura
    for (let i = 0; i < 5; i++) {
      const ph = (t * 0.5 + i / 5 + seed * 0.07) % 1, a = i * 1.3 + t;
      ctx.fillStyle = `rgba(255,224,130,${Math.sin(ph * Math.PI) * 0.9})`;
      const mx = x + Math.cos(a) * 18, my = y - 10 - ph * 30;
      ctx.beginPath(); ctx.moveTo(mx, my - 2.5); ctx.lineTo(mx + 1, my); ctx.lineTo(mx, my + 2.5); ctx.lineTo(mx - 1, my); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}
// the moment a buff starts: a ring bursts outward and a column of light rises
function buffBurst(ctx, x, y, p, bits) {
  const k = [1, 2, 4, 16, 8].find((b) => bits & b) || 8, [r, g, b] = BUFF_COL[k], e = 1 - (1 - p) * (1 - p);
  ctx.save();
  ctx.strokeStyle = `rgba(${r},${g},${b},${1 - p})`; ctx.lineWidth = 3 * (1 - p) + 1;
  ctx.beginPath(); ctx.ellipse(x, y, 10 + 34 * e, 4 + 14 * e, 0, 0, Math.PI * 2); ctx.stroke();
  const col = ctx.createLinearGradient(x, y, x, y - 70);
  col.addColorStop(0, `rgba(${r},${g},${b},${0.55 * (1 - p)})`); col.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = col; ctx.fillRect(x - 12 * (1 - p * 0.5), y - 70, 24 * (1 - p * 0.5), 70);
  ctx.restore();
}
