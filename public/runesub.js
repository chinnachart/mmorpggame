// The extra lines of a rune ("sub-stats"). They are worked out from the rune's stars and its own seed number,
// the same way on the server and on the screen, so a rune only has to carry that one number.
export const RUNE_SUB_ROWS = [0, 0, 1, 2, 2, 3, 4]; // lines by star (1★ has none)
const PCT = [0, 0, [1, 2], [1, 3], [2, 4], [3, 5], [4, 6]];       // percent lines
const PTS = [0, 0, [1, 2], [2, 3], [3, 5], [4, 7], [6, 10]];      // STR / AGI / VIT / INT / DEX points
const FLAT = [0, 0, [3, 6], [6, 12], [12, 24], [25, 50], [50, 90]]; // plain ATK / DEF; HP ×10, MP ×4
export const RUNE_SUBS = {
  atkP: { label: 'ATK', pct: 1 }, defP: { label: 'DEF', pct: 1 }, hpP: { label: 'HP', pct: 1 }, mpP: { label: 'MP', pct: 1 },
  atkF: { label: 'ATK', m: 1 }, defF: { label: 'DEF', m: 1 }, hpF: { label: 'HP', m: 10 }, mpF: { label: 'MP', m: 4 },
  str: { label: 'STR', pts: 1 }, agi: { label: 'AGI', pts: 1 }, vit: { label: 'VIT', pts: 1 }, int: { label: 'INT', pts: 1 }, dex: { label: 'DEX', pts: 1 },
};
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// [[key, value], ...] — percent lines are whole percents
export function runeSubs(lv, seed) {
  const rows = RUNE_SUB_ROWS[lv] || 0;
  if (!rows || !seed) return [];
  const r = rng(seed), keys = Object.keys(RUNE_SUBS), out = [];
  for (let i = 0; i < rows; i++) {
    const key = keys.splice(Math.floor(r() * keys.length), 1)[0], s = RUNE_SUBS[key];
    const [lo, hi] = (s.pct ? PCT : s.pts ? PTS : FLAT)[lv];
    out.push([key, (lo + Math.floor(r() * (hi - lo + 1))) * (s.m || 1)]);
  }
  return out;
}
export const subText = ([key, v]) => `${RUNE_SUBS[key].label} +${v}${RUNE_SUBS[key].pct ? '%' : ''}`;
export const runeSeed = () => 1 + Math.floor(Math.random() * 2147483646);
