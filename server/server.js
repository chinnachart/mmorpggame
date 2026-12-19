// Lumina Tales Online - game server.
// Server-authoritative: clients only send intents (move, attack, skill, use item, chat...).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { monitorEventLoopDelay, PerformanceObserver } from 'node:perf_hooks';
import { WebSocketServer } from 'ws';
import { runeSubs, runeSeed, subText } from '../public/runesub.js';
import { bossSlam,
  TICK_MS, INV_SLOTS, STACK_MAX, PARTY_MAX, GUILD_COST, RACES, JOBS, jobName, jobNames, skillsOf, TIER_MULT, ITEMS, SHOPS, STARTER_WEAPON, RUNE_KINDS, RUNE_MAX, RUNE_SLOT_LVL, RUNE_DUST, RUNE_STAR_CACHE, pickStar, runeStarFor, runeMain, runeOf, runeBonus, relicFx, BANK_SLOTS, REBIRTH, rebirthLvl, SOUL_PERKS, SOUL_RESET_COST, CATCHUP, SEAL_SHOP, GOLD_SHOP, TRADE_TAX, ENH_PAST, WB_LOOT,
  ELEMENTS, elMult, EQ_SLOTS, FASHION, isFashion, fashionBonus, KIN_BODY, SETS, setBonus, GRADES, GRADE_INFO, BAG_STEP, BAG_COSTS, KIN_BOX, DEX_GROUPS, RARE_KINS, starMult, STAR_MAX, GACHA, DIAMONDS, SHINY_RATE, MISSIONS, MISSION_BONUS, MISSION_IDS, BOUNTY, WORLD_BOSS,
  RECIPES, LIFE, lifeExpToNext, NODES, FISHING, MOBS, DOLLS, DOLL_TIME, KINS, KIN_EVOLVE, KIN_AI_DEFAULT, KIN_MAX, KIN_REBIRTH, KIN_AWAKEN, kinRbMult, treatShare,
  expToNext, kinExpToNext, rebirthExpMult, ULTRA, ultraMark, ULTRA_HUNT, ULTRA_SHOP, MOB_VARIANTS, dungeonStats, EVENTS, DAILY, ITEM_ALIASES, WEAPON_IDS, WEAPON_LOOK, ARMOR_LOOK,
  SKILL_MAX, SKILL_RESET_COST, PASSIVES, PASSIVE_MAX, skillAt, skillPoints, passivesOf, REMOVED_PASSIVES, SUPER_KIN, REFERRAL, HALF_DROP,
} from './data.js';
import { G, O, buildMaps, buildRuins, buildArena, buildTraining, addBlocked } from './maps.js';
import { ZONES, WINGS, DUNGEONS, DG_FLOOR_MULT, DG_RANKS, TOWER, towerLvl, ETERNAL, eternalPrize, DUNGEON_MAX_LVL } from './endgame.js';
import { QUESTS, questState, questReady, questProgress, countItem } from './quests.js';
import { SCENE_ON, SCENES, sceneFor } from './story.js';
import { openDb } from './db.js';
import { createCloud } from './cloud.js';
import { createDiscord } from './discord.js';
import { createAudit, createWatch, createAdmin } from './admin.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT) || 3000;
const GM_NAMES = new Set(String(process.env.GM_NAMES || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
const POTION_CD = 1.5;
const NPC_RANGE = 3.5;
// owner's call: monsters give a third of their listed EXP so quests become the main way to level (quest EXP is unchanged)
const MOB_EXP = Number(process.env.MOB_EXP) > 0 ? Number(process.env.MOB_EXP) : 1 / 3;
const INSTANCE_TTL = 60; // seconds an empty instance / isle is kept

// The old Oregon service only sends visitors to the Singapore server. It must never open the
// game or touch the cloud backup: a second game server there would take the backup over.
const MOVED = { 'lumina-tales-online.onrender.com': 'https://lumina-tales-sg.onrender.com' };
const REDIRECT_TO = String(process.env.REDIRECT_TO || MOVED[process.env.RENDER_EXTERNAL_HOSTNAME] || '').replace(/\/+$/, '');
if (REDIRECT_TO) {
  const srv = http.createServer((req, res) => {
    if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); }
    res.writeHead(301, { location: REDIRECT_TO + (req.url || '/'), 'cache-control': 'public, max-age=3600' });
    res.end();
  });
  srv.on('upgrade', (req, sock) => { sock.end('HTTP/1.1 301 Moved Permanently\r\nLocation: ' + REDIRECT_TO + '/play\r\nConnection: close\r\n\r\n'); });
  srv.listen(PORT, () => console.log(`redirect mode: every visit goes to ${REDIRECT_TO}`));
  await new Promise(() => {}); // nothing below runs on this server
}

// DATABASE_URL (PostgreSQL, e.g. Neon) = keep a cloud backup so data survives redeploys on hosts without a disk
const discord = createDiscord();
const cloud = process.env.DATABASE_URL ? createCloud(process.env.DATABASE_URL, DATA_DIR) : null;
let db = null; // opened in dbReady below; logins wait for it
let audit = null, watch = null, adminApi = null; // history, anomaly alerts and the /admin API (see admin.js)

// ---------------------------------------------------------------- world state
const maps = buildMaps();          // id -> map (static maps + live instances and isles)
// Monster stamps: one stamp for each kind of monster that lives on the world's own maps (no event, trial or dungeon monsters)
const STAMP_MAPS = {}, STAMP_ALL = new Set(), STAMP_TIERS = [[1, 0.1], [0.75, 0.06], [0.5, 0.04], [0.25, 0.02]], STAMP_MAP_DIA = 5;
for (const [id, m] of Object.entries(maps)) {
  if (m.safe || m.training) continue;
  const types = [...new Set((m.spawns || []).filter((sp) => !sp.event && MOBS[sp.type] && !MOBS[sp.type].trial && !MOBS[sp.type].world).map((sp) => sp.type))];
  if (types.length) { STAMP_MAPS[id] = { name: m.name, types }; for (const t of types) STAMP_ALL.add(t); }
}
const stampTier = (n) => (STAMP_TIERS.find(([f]) => n >= Math.ceil(STAMP_ALL.size * f)) || [0, 0])[1];
const stampBonus = (p) => (p.stampB ??= stampTier(Object.keys(p.stamps || {}).length));
const stampMsg = (p) => ({ t: 'stamps', have: Object.keys(p.stamps || {}), done: p.stampR || [], bonus: stampBonus(p), total: STAMP_ALL.size });
function stampMark(p, type) {
  if (!STAMP_ALL.has(type) || (p.stamps ||= {})[type]) return;
  const before = stampBonus(p), hp0 = stats(p).maxHp;
  p.stamps[type] = 1; p.stampB = undefined; markSave(p);
  const n = Object.keys(p.stamps).length, now = stampBonus(p);
  sysMsg(p, `📮 แสตมป์ใหม่: ${MOBS[type].name} (${n}/${STAMP_ALL.size})`);
  for (const [id, g] of Object.entries(STAMP_MAPS)) {
    if ((p.stampR ||= []).includes(id) || !g.types.includes(type) || !g.types.every((t) => p.stamps[t])) continue;
    p.stampR.push(id); addDia(p, STAMP_MAP_DIA, 'stamp');
    sysMsg(p, `📮 เก็บแสตมป์ครบทั้งแผนที่ ${g.name} · รับ 💎${STAMP_MAP_DIA}`);
  }
  if (now > before) {
    const hp1 = stats(p).maxHp; if (hp1 > hp0) p.hp += hp1 - hp0;
    sysMsg(p, `📮 สมุดแสตมป์ถึงขั้นใหม่: สเตตัสทั้งหมด +${Math.round(now * 100)}% ถาวร`);
    fx(p.map, { k: 'word', x: r1(p.x), y: r1(p.y), text: '📮', col: '#ffe9a8' });
  }
}
// Titles: earned by what a character has done, worn above the name. Looks only: no stats.
const TITLES = [
  ['lv10', 'นักผจญภัยฝึกหัด', 'ถึง Lv 10', (p) => bestLvl(p) >= 10],
  ['lv50', 'ผู้กล้าแห่งลูมินา', 'ถึง Lv 50', (p) => bestLvl(p) >= 50],
  ['lv100', 'ตำนานร้อยเลเวล', 'ถึง Lv 100', (p) => bestLvl(p) >= 100],
  ['rb1', 'ผู้จุติ', 'จุติ 1 ครั้ง', (p) => (p.rb || 0) >= 1 || (p.ur || 0) >= 1],
  ['rb5', 'วิญญาณเวียนว่าย', 'จุติ 5 ครั้ง', (p) => (p.rb || 0) >= 5 || (p.ur || 0) >= 1],
  ['ur1', 'ฟีนิกซ์คืนชีพ', 'Ultra Reborn 1 ครั้ง', (p) => (p.ur || 0) >= 1],
  ['st1', 'นักสะสมแสตมป์', 'แสตมป์ครบ 25%', (p) => stampBonus(p) >= 0.02],
  ['st2', 'นักล่าทั่วแผ่นดิน', 'แสตมป์ครบ 75%', (p) => stampBonus(p) >= 0.06],
  ['st3', 'เจ้าแห่งสมุดแสตมป์', 'แสตมป์ครบทุกดวง', (p) => stampBonus(p) >= 0.1],
  ['eb', 'ผู้ท้าอสูรนิรันดร์', 'สู้กับอสูรนิรันดร์ 1 รอบ', (p) => !!p.eb && (p.eb.b > 0 || p.eb.pb > 0)],
  ['tw', 'นักไต่หอคอย', 'ไต่หอคอยถึงชั้น 10', (p) => !!p.tw && Math.max(p.tw.b || 0, p.tw.all || 0) >= 10],
  ['kin', 'เพื่อนรักของคิน', 'มีคิน 10 ตัว', (p) => (p.kins || []).length + (p.kin ? 1 : 0) >= 10],
  ['guild', 'ชาวกิลด์', 'อยู่ในกิลด์', (p) => !!p.guild],
  ['mentor', 'ครูผู้ใจดี', 'มีลูกศิษย์เรียนจบ 1 คน', (p) => (p.mentG || 0) > 0],
  ['rich', 'เศรษฐีลูมินา', 'มีทอง 10 ล้าน', (p) => p.gold >= 10000000],
];
const TITLE_NAME = Object.fromEntries(TITLES.map(([id, name]) => [id, name]));
const titlesMsg = (p) => ({ t: 'titles', cur: p.title || '', list: TITLES.map(([id, name, how, ok]) => ({ id, name, how, ok: !!ok(p) })) });
function setTitle(p, id) {
  const row = TITLES.find((x) => x[0] === id);
  if (id && (!row || !row[3](p))) return sysMsg(p, 'ยังไม่ได้ฉายานี้');
  p.title = id || ''; markSave(p);
  send(p, titlesMsg(p));
}
// Season book: a free monthly pass of 30 steps. Points come from daily missions and The Unbroken; each step is claimed by hand.
const PASS = { per: 70, steps: 30, mission: 15, bonus: 30, eternal: 10 };
const passReward = (i) => (i === PASS.steps ? { dia: 50, items: [['rune_cache', 1]], gold: 0 } : i % 5 === 0 ? { dia: 15, items: [], gold: 0 }
  : { dia: 0, gold: 5000, items: [[['kin_treat', 5], ['upgrade_stone', 8], ['rune_dust', 15], ['hi_hp_potion', 10]][i % 4]] });
const passOf = (p) => { const m = dayStr(new Date()).slice(0, 7); if (!p.bp || p.bp.m !== m) p.bp = { m, pts: 0, got: 0 }; return p.bp; };
const passMsg = (p) => { const b = passOf(p); return { t: 'bp', m: b.m, pts: b.pts, got: b.got, per: PASS.per, earn: { mission: PASS.mission, bonus: PASS.bonus, eternal: PASS.eternal },
  steps: Array.from({ length: PASS.steps }, (_, k) => passReward(k + 1)) }; };
function passAdd(p, n) {
  const b = passOf(p), max = PASS.per * PASS.steps;
  if (b.pts >= max) return;
  const before = Math.floor(b.pts / PASS.per);
  b.pts = Math.min(max, b.pts + n); markSave(p);
  if (Math.floor(b.pts / PASS.per) > before) sysMsg(p, `🎫 สมุดฤดูกาลถึงขั้น ${Math.floor(b.pts / PASS.per)} แล้ว — รับรางวัลที่เมนู 🎫 สมุดฤดูกาล`);
}
function passClaim(p) {
  const b = passOf(p), i = b.got + 1;
  if (i > PASS.steps || b.pts < i * PASS.per) return send(p, passMsg(p));
  const r = passReward(i);
  b.got = i; markSave(p);
  if (r.gold) addGold(p, r.gold, 'pass');
  if (r.dia) addDia(p, r.dia, 'สมุดฤดูกาล', false);
  for (const [id, n] of r.items) giveOrDrop(p, id, n, 'pass');
  sysMsg(p, `🎫 รับรางวัลขั้น ${i}: ${[r.gold ? r.gold.toLocaleString() + ' ทอง' : '', r.dia ? '💎' + r.dia : '', ...r.items.map(([id, n]) => `${ITEMS[id].icon} ${ITEMS[id].name} ×${n}`)].filter(Boolean).join(', ')}`);
  send(p, passMsg(p));
}
// Kin expeditions: the Kin resting in the box go out together for 1, 4 or 8 hours and bring back treats, Rune Dust and a little gold.
const EXPED = { hours: [1, 4, 8], minLvl: 15, treats: 2, dust: 3, gold: 400, powCap: 600, cache8: 0.25 };
const expedPower = (p) => Math.min(EXPED.powCap, (p.kins || []).reduce((a, k) => a + (k.lvl || 1), 0));
const expedMsg = (p) => ({ t: 'exped', pow: expedPower(p), cap: EXPED.powCap, hours: EXPED.hours, minLvl: EXPED.minLvl, run: p.exped ? { h: p.exped.h, left: Math.max(0, Math.ceil((p.exped.until - Date.now()) / 1000)) } : null,
  pay: EXPED.hours.map((h) => expedPay(h, expedPower(p))) });
function expedPay(h, pow) { const m = 1 + pow / 200; return { treats: Math.round(EXPED.treats * h * m), dust: Math.round(EXPED.dust * h * m), gold: Math.round(EXPED.gold * h * m) }; }
function exped(p, a, h) {
  if (a === 'go') {
    if (p.exped) return sysMsg(p, 'คินยังออกสำรวจอยู่');
    if (p.lvl < EXPED.minLvl && bestLvl(p) < EXPED.minLvl) return sysMsg(p, `🔒 ส่งคินไปสำรวจได้ที่ Lv ${EXPED.minLvl}`);
    if (!EXPED.hours.includes(h)) return;
    if (!(p.kins || []).length) return sysMsg(p, 'ต้องมีคินพักอยู่ในกล่องอย่างน้อย 1 ตัว');
    p.exped = { h, until: Date.now() + h * 3600000, pow: expedPower(p) }; markSave(p);
    sysMsg(p, `🧭 คินออกสำรวจ ${h} ชั่วโมงแล้ว กลับมารับของได้เมื่อครบเวลา`);
  } else if (a === 'claim') {
    if (!p.exped) return;
    if (Date.now() < p.exped.until) return sysMsg(p, 'คินยังไม่กลับมา');
    const pay = expedPay(p.exped.h, p.exped.pow), big = p.exped.h >= 8 && Math.random() < EXPED.cache8;
    p.exped = null; markSave(p);
    addGold(p, pay.gold, 'exped'); giveOrDrop(p, 'kin_treat', pay.treats, 'exped'); giveOrDrop(p, 'rune_dust', pay.dust, 'exped');
    if (big) giveOrDrop(p, 'rune_cache', 1, 'exped');
    sysMsg(p, `🧭 คินกลับมาแล้ว! ได้ 🍪×${pay.treats} ผงรูน×${pay.dust} ทอง ${pay.gold.toLocaleString()}${big ? ' และ Rune Cache 1 กล่อง!' : ''}`);
  }
  send(p, expedMsg(p));
}
const players = new Map();         // id -> player
const mobs = new Map();            // id -> mob
const parties = new Map();         // id -> { id, leader, members: [playerId] }
const vendors = new Map();         // owner key -> vendor
const dbReady = (async () => {
  if (cloud) await cloud.restore();
  db = openDb(DATA_DIR);
  audit = createAudit(db.raw);
  watch = createWatch(audit);
  adminApi = createAdmin({ audit, db, admins: GM_NAMES, get mods() { return MOD_NAMES; }, get hashPass() { return hashPass; }, get ops() { return adminOps; } });
  for (const v of db.getVendors()) vendors.set(v.owner, v);
  if (cloud) cloud.start(db.raw, () => flushSaves());
})().catch((e) => { console.error('database start-up failed', e); process.exit(1); });
let nextId = 1;
const fxByMap = {};
const fx = (mapId, e) => (fxByMap[mapId] ||= []).push(e);

const clock = () => Date.now() / 1000;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const r1 = (v) => Math.round(v * 100) / 100;
const hashPass = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString('hex');
const isGm = (p) => GM_NAMES.has(p.key);
// GMs walk the world unseen by players (not on the map, the online list, rankings or join/leave notes).
// A GM types /show to appear and /hide to vanish again. Other GMs always see them.
const gmHidden = (o) => isGm(o) && !o.gmShow;
// how many players the HUD says are online (hidden GMs are not counted); worked out once a second
let onlineN = 0, onlineAt = -1;
function onlineShown() {
  const t = Math.floor(Date.now() / 1000);
  if (t !== onlineAt) { onlineAt = t; onlineN = 0; for (const o of players.values()) if (!gmHidden(o)) onlineN++; }
  return onlineN;
}
const seesAll = (p) => isGm(p);
// Moderators can look, mute, kick and ban from the admin panel but cannot hand out items or gold.
const MOD_NAMES = new Set(String(process.env.MOD_NAMES || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));

// ---------------------------------------------------------------- live events
const eventOverride = {}; // name -> true/false set by a GM; undefined = follow the calendar
function eventActive(name) {
  if (eventOverride[name] !== undefined) return eventOverride[name];
  const ev = EVENTS[name];
  if (!ev) return false;
  const d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate();
  const from = ev.from[0] * 100 + ev.from[1], to = ev.to[0] * 100 + ev.to[1];
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}
const activeEvents = () => Object.keys(EVENTS).filter(eventActive);

// ---------------------------------------------------------------- stats
function buffMult(p, key) {
  let m = 1;
  const t = clock();
  for (const b of Object.values(p.buffs)) if (b.until > t && b.mod[key]) m *= b.mod[key];
  return m;
}
const dollOf = (p) => (p.doll && p.doll.until > clock() ? DOLLS[p.doll.type] : null);

// ---------------------------------------------------------------- enhancement (+1 … +10)
const ENH_MAX = 15, ENH_SAFE = 7; // below +7 a failure keeps the level; from +7 it drops one
// chance to go from +n to +n+1. Past +10 it is very hard on purpose: a +15 is meant to be a server legend
const ENH_RATE = [1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.05, 0.03, 0.02, 0.01, 0.005];
const enhStones = (plus) => (plus < 4 ? 1 : plus < 7 ? 2 : plus < 10 ? 3 : ENH_PAST.stones[plus - 10]);
const enhGold = (it, plus) => (plus >= 10 ? ENH_PAST.gold[plus - 10] : 40 * (plus + 1) * Math.max(1, it.tier || 1));
const enhBless = (plus) => (plus < ENH_SAFE ? 0 : plus < 10 ? 1 : ENH_PAST.bless[plus - 10]); // Blessed Stones that break in place of the level
// each + adds 8% of the item's stat, at least +1. A weapon past +10 grows much faster:
// +11 … +15 add 12 / 17 / 21 / 26 / 32%, so a +15 weapon hits about 60% harder than a +10 one
const ENH_HIGH = [0, 0.12, 0.29, 0.5, 0.76, 1.08];
const plusPct = (plus, wpn) => (wpn && plus > 10 ? 0.8 + ENH_HIGH[Math.min(5, plus - 10)] : 0.08 * plus);
const plusStat = (v, plus, wpn) => (v && plus ? v + Math.max(plus, Math.ceil(v * plusPct(plus, wpn))) : v);

// normal monsters drop weapons and armour at 0.5% at most; runes drop a quarter as often as before
const GEAR_DROP_MAX = 0.005, RUNE_RARE = 0.25, RUNE_BOSS = 0.25;
const clampPlus = (v) => Math.max(0, Math.min(ENH_MAX, Math.floor(Number(v) || 0)));
// Keen (critical) runes were taken out of the game: each one became a Power Rune of the same stars
const noCrit = (id) => (typeof id === 'string' && id.startsWith('rune_crit_') ? 'rune_atk_' + id.slice(10) : id);
function loadRunes(saved) {
  const out = RUNE_SLOT_LVL.map((_, i) => { const r = runeOf(noCrit(saved?.[i])); return r ? (r.lv >= 2 ? `${r.id}:${r.seed || runeSeed()}` : r.id) : null; });
  const spare = [];
  out.forEach((s, i) => { if (s && out.findIndex((o) => o && runeOf(o).k === runeOf(s).k) !== i) { spare.push(s); out[i] = null; } }); // two of a kind after the change: the second goes to the bag
  return { out, spare };
}
function cleanSlot(id, n, plus) {
  const it = ITEMS[id];
  if (it?.rune) { const seed = Math.max(0, Math.floor(Number(plus) || 0)); return seed ? { id, n: 1, p: seed } : { id, n }; } // a rune's p is the seed of its extra lines
  const pl = it?.type === 'equip' ? clampPlus(plus) : 0;
  return pl ? { id, n, p: pl } : { id, n };
}
// appearance: [hair style, hair colour, eye colour, outfit colour] (indexes into the client's palettes)
const LOOK_MAX = [6, 10, 6, 10, 2]; // hair style · hair colour · eye colour · outfit colour · eye shape (0 round, 1 gentle)
function cleanLook(v) {
  if (!Array.isArray(v)) return null;
  return LOOK_MAX.map((m, i) => Math.max(0, Math.min(m - 1, Math.floor(Number(v[i]) || 0))));
}

// ---------------------------------------------------------------- status points
// 3 points per level. STR attack · AGI attack speed · VIT HP/DEF · INT MP/skill power · DEX critical hits
const STAT_KEYS = ['str', 'agi', 'vit', 'int', 'dex'];
const STAT_PER_LVL = 3;
// Resets: free for a first-life character below Lv 30 (room to try things), diamonds after that so a build is a choice.
const RESET_DIA = { free: 30, stat: 50, skill: 50, soul: 100 };
const resetFree = (p) => p.lvl < RESET_DIA.free && !p.rb && !p.ur;
function resetPay(p, kind, th) {
  if (kind !== 'soul' && resetFree(p)) return true;
  const cost = RESET_DIA[kind];
  if ((p.dia || 0) < cost) { sysMsg(p, `💎 ${th}ใช้ ${cost} เพชร (มี ${p.dia || 0}) · This reset costs ${cost} diamonds.`); return false; }
  addDia(p, -cost, kind + '_reset');
  return true;
}
const statTotal = (p) => (p.lvl - 1) * STAT_PER_LVL;
const statSpent = (p) => STAT_KEYS.reduce((a, k) => a + (p.stp[k] || 0), 0);
// a reborn character keeps what its best level had opened: gear, skills, rune slots and roads
// A reborn character opens maps, travel and dungeons at half their level: there twice its level counts, up to its best level
const bestLvl = (p) => Math.max(p.lvl, p.peak || 0);
const effLvl = (p) => bestLvl(p); // skills, passives and features stay as the best level opened them
const mapLvl = (p) => (p.peak ? Math.max(p.lvl, Math.min(p.peak, p.lvl * 2)) : p.lvl); // maps, travel, dungeons, the tower
const statFree = (p) => Math.max(0, statTotal(p) - statSpent(p));
function stats(p, steady = false) { // steady: leave out what comes and goes (buffs, dolls, links), for the Combat Power number
  const j = JOBS[p.job], r = RACES[p.race], l = p.lvl - 1, tm = TIER_MULT[p.tier] || 1;
  const e = { atk: 0, def: 0, hp: 0, mp: 0 };
  for (const [slot, id] of Object.entries(p.eq)) {
    const it = id && ITEMS[id];
    if (!it) continue;
    const pl = p.eqp?.[slot] || 0;
    for (const k of Object.keys(e)) e[k] += plusStat(it[k] || 0, pl, slot === 'weapon');
  }
  const d = (!steady && dollOf(p)) || {};
  const link = !steady && p.linkedBy ? 1.15 : 1;
  const bm = steady ? () => 1 : (k) => buffMult(p, k), au = kinAura(p, steady);
  const sb = setBonus(p.eq) || { hp: 1, def: 1, atk: 1, fx: {} }, sf = sb.fx || {};
  const st = p.stp || {}, rb = runeBonus(p.runes), rf = relicFx(p.eq), rm = (1 + REBIRTH.bonus * (p.rb || 0) + ULTRA.bonus * (p.ur || 0)) * (1 + stampBonus(p));
  const rs = r.st || {}; // what the race is born with
  const str = (st.str || 0) + (rs.str || 0) + rb.st.str, agi = (st.agi || 0) + (rs.agi || 0) + rb.st.agi, vit = (st.vit || 0) + (rs.vit || 0) + rb.st.vit, int = (st.int || 0) + (rs.int || 0) + rb.st.int, dex = (st.dex || 0) + (rs.dex || 0) + rb.st.dex;
  for (const k of ['atk', 'def', 'hp', 'mp']) e[k] += rb.f[k]; // plain numbers from rune lines count like gear
  const pv = passiveFx(p);
  const fb = 1 + fashionBonus(p.eq);
  // mages draw their attack from INT; DEX steadies the spell. Fighters use STR; assassins also a little AGI.
  const mag = j.weapon === 'staff';
  const atkStat = mag ? 1 + 0.01 * int + 0.004 * dex + 0.004 * str : 1 + 0.01 * str + (j.weapon === 'mace' ? 0.003 * agi : 0);
  return {
    maxHp: Math.round(((j.hp + j.grow.hp * l) * r.hp * tm + e.hp) * (d.hp || 1) * (1 + 0.015 * vit) * sb.hp * (1 + rb.hp) * (1 + (au.hp || 0)) * (1 + (pv.hp || 0)) * rm * fb),
    maxMp: Math.round(((j.mp + j.grow.mp * l) * r.mp * tm + e.mp) * (1 + 0.02 * int) * (1 + rb.mp) * (1 + (rf.mp || 0)) * (1 + (au.mp || 0)) * (1 + (pv.mp || 0)) * (1 + (sf.mp || 0)) * rm),
    atk: Math.round(((j.atk + j.grow.atk * l) * r.atk * tm + e.atk) * bm('atk') * (d.atk || 1) * link * atkStat * sb.atk * (1 + rb.atk) * (1 + (au.atk || 0)) * (1 + (pv.atk || 0) + (steady ? 0 : comboAtk(p, pv))) * rm * fb),
    def: Math.round(((j.def + j.grow.def * l) * r.def * tm + e.def) * bm('def') * (d.def || 1) * link * (1 + 0.005 * vit) * sb.def * (1 + rb.def) * (1 + (au.def || 0)) * (1 + (pv.def || 0)) * rm * fb),
    range: j.range,
    aspd: j.aspd * r.aspd * bm('aspd') * (d.aspd || 1) / (1 + 0.015 * agi) / (1 + rb.aspd) / (1 + (pv.aspd || 0)) / (1 + (sf.aspd || 0)),
    speed: 3.6 * Math.min(1, bm('speed')) * (1 + (au.speed || 0)), // น้องอ้วน adds 10%; everyone walks at the same pace; only slowing effects change it (gear may add speed later)
    crit: Math.min(0.6, 0.08 + 0.004 * dex + (rf.crit || 0) + (au.crit || 0) + (pv.crit || 0) + (sf.crit || 0)),
    critM: (rf.critM || 1.6) + (pv.critM || 0) + SOUL_PERKS.crit.per * (p.soul?.crit || 0),
    power: 1 + (mag ? 0.015 * int + 0.003 * dex : 0.01 * int) + (rf.power || 0) + (pv.power || 0) + (sf.power || 0), // skills and heals
  };
}
// what an Astral Kin at your side adds all the time (stronger with every star)
function kinAura(p, steady = false) {
  const k = p.kin, def = k && RARE_KINS[k.type];
  if (!def || (!steady && (!k.out || p.link || kinDown(k)))) return {};
  const m = kinPower(k), a = {};
  for (const [key, v] of Object.entries(def.aura)) a[key] = key === 'speed' ? v : v * m; // walking speed never grows
  return a;
}
// Combat Power: one number for how strong a character is (attack, defence, life, their Kin). Passing buffs do not count.
function combatPower(p, live = false) {
  const s = stats(p, !live);
  const dps = s.atk * (1 + s.crit * (s.critM - 1)) / s.aspd * (0.6 + 0.4 * s.power);
  const k = p.kin, kd = k && (!live || (k.out && !p.link)) && KINS[k.type];
  const kin = kd ? (kd.atk + kd.grow * (k.lvl - 1)) * (k.evo ? 1.3 : 1) * (k.sh ? 1.15 : 1) * kinRbMult(k.rb) / kd.aspd : 0;
  return Math.round(dps * 6 + s.def * 5 + s.maxHp * 0.3 + s.maxMp * 0.1 + kin * 4);
}
// the number in the top-left: goes up and down with buffs, the Kin's aura and whether the Kin is out
function liveCp(p) {
  const t = clock();
  if (p.cplT === undefined || t - p.cplT > 0.4) { p.cplT = t; p.cpl = combatPower(p, true); }
  return p.cpl;
}
// which kinds of buff are on a player, for the effect drawn around them: 1 attack, 2 defence, 4 speed, 8 other, 16 Kin aura
function buffBits(p) {
  let b = 0;
  for (const x of Object.values(p.buffs)) {
    const m = x.mod || {};
    if ((m.atk || 1) > 1 || (m.power || 1) > 1) b |= 1;
    if ((m.def || 1) > 1) b |= 2;
    if ((m.aspd || 1) < 1 || (m.speed || 1) > 1) b |= 4;
    if (!(b & 7)) b |= 8;
  }
  if (p.linkedBy) b |= 8;
  if (Object.keys(kinAura(p)).length) b |= 16;
  return b;
}
function cpOf(p) {
  const t = clock();
  if (p.cpT === undefined || t - p.cpT > 2) { p.cpT = t; const v = combatPower(p); if (v !== p.cp) { p.cp = v; markSave(p); } }
  return p.cp;
}
function clampVitals(p) {
  const s = stats(p);
  p.hp = Math.min(p.hp, s.maxHp);
  p.mp = Math.min(p.mp, s.maxMp);
}
const skillUnlocked = (p, sk) => effLvl(p) >= sk.lvl && (p.tier || 1) >= (sk.tier || 1);
// skills with the levels bought in the skill tree (cached until the tree, job or path changes)
function pSkills(p) {
  const key = `${p.job}|${p.branch}|${p.tier}|${p.skVer || 0}`;
  if (p._skKey !== key) {
    p._skKey = key;
    const base = skillsOf(p.job, p.branch), ok = new Set([...base.map((x) => x.id), ...passivesOf(p.job).map((x) => x.id)]);
    if (p.sk) for (const id of Object.keys(p.sk)) if (!ok.has(id) || !(p.sk[id] > 0)) delete p.sk[id]; // another path's levels are given back
    p._sk = base.map((x) => skillAt(x, 1 + ((p.sk && p.sk[x.id]) || 0)));
  }
  return p._sk;
}
const spTotal = (p) => skillPoints(p.lvl, p.rb);
const spSpent = (p) => { pSkills(p); return Object.values(p.sk || {}).reduce((a, n) => a + n, 0); };
const spFree = (p) => Math.max(0, spTotal(p) - spSpent(p));
// Hunting Spree: kills less than 5 s apart stack up to 5 times
function comboAtk(p, pv) {
  if (!pv.combo || !p.spree || clock() - p.spree.t > 5) return 0;
  return pv.combo * p.spree.n;
}
function passiveFx(p) {
  const fx = {};
  for (const pv of passivesOf(p.job)) {
    const n = (p.sk && p.sk[pv.id]) || 0;
    if (n) for (const [k, v] of Object.entries(pv.fx)) fx[k] = (fx[k] || 0) + v * n;
  }
  return fx;
}
function skillUp(p, id) {
  if (typeof id !== 'string') return;
  if (spFree(p) <= 0) return sysMsg(p, '📘 แต้มสกิลไม่พอ ได้ 1 แต้มทุก 2 เลเวล · No skill points left.');
  const i = pSkills(p).findIndex((x) => x.id === id), pv = passivesOf(p.job).find((x) => x.id === id);
  if (i < 0 && !pv) return;
  const cur = (p.sk && p.sk[id]) || 0;
  if (i >= 0) {
    const sk = pSkills(p)[i];
    if (!skillUnlocked(p, sk)) return sysMsg(p, `📘 ${sk.name} ยังไม่ปลดล็อก · Learn it first.`);
    if (cur + 1 >= SKILL_MAX) return sysMsg(p, `📘 ${sk.name} เลเวลเต็มแล้ว · Already at the top level.`);
  } else {
    if (effLvl(p) < pv.lvl) return sysMsg(p, `📘 ${pv.th} เปิดที่ Lv ${pv.lvl}`);
    if (cur >= PASSIVE_MAX) return sysMsg(p, `📘 ${pv.th} เลเวลเต็มแล้ว`);
  }
  const before = stats(p);
  p.sk = p.sk || {}; p.sk[id] = cur + 1; p.skVer = (p.skVer || 0) + 1;
  const after = stats(p);
  if (after.maxHp > before.maxHp) p.hp += after.maxHp - before.maxHp;
  if (after.maxMp > before.maxMp) p.mp += after.maxMp - before.maxMp;
  send(p, { ...jobMsg(p), quiet: 1 });
  markSave(p);
}
function skillReset(p) {
  if (!spSpent(p)) return;
  if (!resetPay(p, 'skill', 'รีเซ็ตสกิล')) return;
  p.sk = {}; p.skVer = (p.skVer || 0) + 1;
  clampVitals(p); send(p, { ...jobMsg(p), quiet: 1 }); markSave(p);
  sysMsg(p, '📘 คืนแต้มสกิลทั้งหมดแล้ว · Skill points refunded.');
}
const pJob = (p, tier = p.tier) => jobName(p.job, tier, p.branch);
const jobMsg = (p) => ({ t: 'job', tier: p.tier, branch: p.branch, name: pJob(p), names: jobNames(p.job, p.branch), skills: pSkills(p) });
// the element a player attacks with is lent by the Kin at their side
const playerEl = (p) => (p.kin && p.kin.out && KINS[p.kin.type] ? KINS[p.kin.type].el : null);
const bagCap = (p) => INV_SLOTS + BAG_STEP * (p.bagX || 0);
function invCopy(inv) { const c = inv.map((x) => ({ ...x })); c.cap = inv.cap; return c; }

// ---------------------------------------------------------------- inventory (pure helpers work on any inv array)
const plusOf = (s) => s.p || 0;
function invAdd(inv, id, n, plus = 0) {
  const it = ITEMS[id];
  if (!it || n <= 0) return 0;
  let left = n;
  const single = it.type === 'equip' || (it.rune && plus > 0); // gear and runes with their own lines never stack
  if (!single) {
    for (const s of inv) {
      if (s.id !== id || s.p || s.n >= STACK_MAX) continue;
      const k = Math.min(left, STACK_MAX - s.n);
      s.n += k; left -= k;
      if (!left) break;
    }
  }
  while (left > 0 && inv.length < (inv.cap || INV_SLOTS)) {
    const k = single ? 1 : Math.min(left, STACK_MAX);
    inv.push(single && plus > 0 ? { id, n: k, p: plus } : { id, n: k }); left -= k;
  }
  return n - left;
}
function invTake(inv, id, n, plus = 0) {
  const match = (s) => s.id === id && plusOf(s) === (plus || 0);
  if (inv.filter(match).reduce((a, s) => a + s.n, 0) < n) return false;
  for (let i = inv.length - 1; i >= 0 && n > 0; i--) {
    if (!match(inv[i])) continue;
    const k = Math.min(n, inv[i].n);
    inv[i].n -= k; n -= k;
    if (!inv[i].n) inv.splice(i, 1);
  }
  return true;
}
// `src` says where the item came from (for the history); null = the caller records it itself
function addItem(p, id, n = 1, plus = 0, src = 'other') {
  let got = 0;
  if (ITEMS[id]?.rune?.lv >= 2 && !plus) { for (let i = 0; i < n; i++) got += invAdd(p.inv, id, 1, runeSeed()); } // every new rune of 2★ or more rolls its own extra lines
  else got = invAdd(p.inv, id, n, plus);
  if (got) { markInv(p); if (src) noteItem(p, id, got, src, plus); }
  return got;
}
const notable = (id) => ITEMS[id].type === 'equip' || (ITEMS[id].price || 0) >= 300 || id === 'kin_egg';
function noteItem(p, id, n, src, plus = 0) {
  if ((src === 'mob' || src === 'gather') && !notable(id)) { const f = farmOf(p); f.items[id] = (f.items[id] || 0) + n; return; } // common loot is summed up, not one row each
  audit.add('item', p.key, { item: id, amount: n, data: { src, ...(plus ? { p: plus } : {}) } });
}
// Every gold change goes through here: the economy ledger, the history and the anomaly watch all see it.
function addGold(p, amount, src, item = '', extra = {}) {
  amount = Math.round(amount);
  if (!amount) return;
  p.gold = Math.max(0, p.gold + amount);
  audit.econ(src, amount);
  if (src === 'mob') { const f = farmOf(p); f.gold += amount; f.kills++; }
  else if (src === 'autosell') { const f = farmOf(p); f.gold += amount; f.sold = (f.sold || 0) + (extra.n || 1); }
  else audit.add('gold', p.key, { item, amount, data: { src, bal: p.gold, ...extra } });
  watch.gold(p, amount, src);
}
// Diamonds: the rare currency. Every change is written to the history.
function addDia(p, n, src, say = true) {
  n = Math.round(n);
  if (!n) return;
  p.dia = Math.max(0, (p.dia || 0) + n);
  audit.add('dia', p.key, { amount: n, data: { src, bal: p.dia } });
  if (say && n > 0) sysMsg(p, `💎 +${n} เพชร (${src}) · มี ${p.dia} · diamonds`);
  markSave(p);
}
// 20 diamonds for every 10 levels, paid once per character (rebirth does not pay them again)
function diaMilestones(p) {
  if (p.diaLv === undefined) { p.diaLv = 0; addDia(p, DIAMONDS.start, 'ของขวัญต้อนรับ'); }
  const top = Math.floor(effLvl(p) / 10);
  if (top > p.diaLv) { addDia(p, (top - p.diaLv) * DIAMONDS.perTen, `ถึง Lv ${top * 10}`); p.diaLv = top; }
}
const farmOf = (p) => (p.farm ||= { gold: 0, kills: 0, items: {}, t: Date.now() });
function flushFarm(p) {
  const f = p.farm;
  if (!f || (!f.kills && !f.sold && !Object.keys(f.items).length)) return;
  p.farm = null;
  audit.add('farm', p.key, { amount: f.gold, data: { kills: f.kills, items: f.items, ...(f.sold ? { sold: f.sold } : {}), mins: Math.max(1, Math.round((Date.now() - f.t) / 60000)), map: p.map } });
}
// EXP / gold / drop boosts an admin can switch on for a while
const RATES = { exp: 1, gold: 1, drop: 1, until: 0 };
const BASE_EXP = Math.max(0.1, Number(process.env.EXP_RATE ?? 2) || 1); // open beta: EXP ×2 (set EXP_RATE=1 to end it)
// Daily timed events on the Thai clock (UTC+7). TIMED_EVENTS=0 switches them off (the tests do, so their numbers hold at any hour).
const TIMED = process.env.TIMED_EVENTS === '0' ? [] : [
  { id: 'gold', at: [12, 30], mins: 30, shiny: 5, on: '🌟 มอนสเตอร์ทองบุก! 30 นาทีนี้มอนสเตอร์สีทองเกิดบ่อยขึ้น 5 เท่า (ถึง 13:00 น.)', off: '🌟 มอนสเตอร์ทองกลับไปแล้ว พรุ่งนี้ 12:30 น. มาใหม่' },
  { id: 'exp', at: [20, 0], mins: 60, exp: 1.5, on: '⏰ ชั่วโมง EXP เริ่มแล้ว! EXP ×1.5 ทั้งเซิร์ฟเวอร์ถึง 21:00 น.', off: '⏰ ชั่วโมง EXP จบแล้ว พรุ่งนี้ 20:00 น. เจอกันใหม่' },
];
const thaiMin = () => { const d = new Date(Date.now() + 7 * 3600000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const timedOn = (e) => { const s0 = e.at[0] * 60 + e.at[1], m = thaiMin(); return m >= s0 && m < s0 + e.mins; };
const timedMult = (k) => TIMED.reduce((a, e) => a * (e[k] && timedOn(e) ? e[k] : 1), 1);
function timedTick() { // tells everyone when one starts and ends; the start also goes to Discord
  for (const e of TIMED) {
    const on = timedOn(e);
    if (e.was === undefined) { e.was = on; continue; }
    if (on !== e.was) { e.was = on; if (on) announce(e.on); else herald(e.off); }
  }
}
const rate = (k) => (Date.now() < RATES.until ? RATES[k] : 1) * (k === 'exp' ? BASE_EXP * timedMult('exp') : 1);
function takeItem(p, id, n = 1) {
  const ok = invTake(p.inv, id, n);
  if (ok) markInv(p);
  return ok;
}
function takeFromSlot(p, i, n = 1) {
  const s = p.inv[i];
  if (!s || n < 1 || s.n < n) return false;
  s.n -= n;
  if (s.n <= 0) p.inv.splice(i, 1);
  markInv(p);
  return true;
}
function giveOrDrop(p, id, n, src = 'other') {
  const got = addItem(p, id, n, 0, src);
  if (got < n) sysMsg(p, `กระเป๋าเต็ม! ${ITEMS[id].name} ×${n - got} หล่นหายไป`);
  return got;
}
function markInv(p) { p.invDirty = true; p.qDirty = true; markSave(p); }

// ---------------------------------------------------------------- persistence
const toSave = new Set();
function markSave(p) { toSave.add(p); }
function charRecord(p) {
  const onStatic = maps[p.map] && !maps[p.map].instance && !maps[p.map].isle;
  return {
    race: p.race, job: p.job, lvl: p.lvl, exp: p.exp, gold: p.gold,
    map: onStatic ? p.map : 'town', x: onStatic ? p.x : 16.5, y: onStatic ? p.y : 19.5, hp: p.hp, mp: p.mp,
    inv: p.inv, eq: p.eq,
    kin: p.kin ? { type: p.kin.type, lvl: p.kin.lvl, exp: p.kin.exp, out: p.kin.out, evo: p.kin.evo, ai: p.kin.ai, sh: p.kin.sh ? 1 : 0, ...(p.kin.st ? { st: p.kin.st } : {}), ...(p.kin.sup ? { sup: 1 } : {}), ...kinGrown(p.kin) } : null,
    extra: {
      dia: p.dia || 0, diaLv: p.diaLv, pity: p.pity || 0, gpt: p.gpt || 0, gs: p.gs, kgift: p.kgift ? 1 : 0, cp: p.cp || 0,
      branch: p.branch, bagX: p.bagX, kins: p.kins, dex: p.dex, dexR: p.dexR, dm: p.dm,
      tier: p.tier, life: p.life, quests: p.quests, qdone: p.qdone, guild: p.guild, isle: p.isle, bty: p.bty,
      mentor: p.mentor, mentG: p.mentG || 0, gr: p.gr,
      daily: p.daily, muteUntil: p.muteUntil, stp: p.stp, eqp: p.eqp, look: p.look, runes: p.runes, as: p.as, rb: p.rb, ur: p.ur, peak: p.peak, bank: p.bank, dg: p.dg, tw: p.tw, eb: p.eb, uh: p.uh, stamps: Object.keys(p.stamps || {}), stampR: p.stampR || [], title: p.title || '', exped: p.exped || null, bp: p.bp || null, soul: p.soul, ta: p.ta, tp: p.tp, dc: p.dc, autoCfg: p.autoCfg, sart: p.sart, refM: p.refM, ref20: p.ref20, ref400: p.ref400, sk: p.sk, seen: p.seen,
    },
  };
}
function flushSaves() {
  if (!toSave.size || !db) return;
  const list = [...toSave].map((p) => [p.key, charRecord(p)]);
  toSave.clear();
  const t0 = performance.now();
  try { db.saveMany(list); } catch (e) { console.error('save failed', e); }
  perf.saveMs = Math.round(performance.now() - t0); perf.saveN = list.length;
}
setInterval(flushSaves, 20000);
const log = (kind, actor, data) => audit.add(kind, actor, { target: data.with || data.from || data.key || '', item: data.id || '', amount: data.cost || data.to || 0, data });

// ---------------------------------------------------------------- mobs
function spawnMob(map, sp) {
  if (!maps[map.id] || maps[map.id] !== map) return; // instance closed
  if (sp.event && !eventActive(sp.event)) { setTimeout(() => spawnMob(map, sp), 30000); return; }
  const def = MOBS[sp.type];
  const [ax, ay, aw, ah] = sp.area;
  let x, y, tries = 0;
  do { x = ax + rand(0, aw); y = ay + rand(0, ah); tries++; } while (map.blocked(x, y) && tries < 80);
  if (map.blocked(x, y)) return;
  const m = {
    id: 'm' + nextId++, type: sp.type, map: map.id, x, y, hx: x, hy: y, dir: 1,
    hp: def.hp, maxHp: def.hp, target: null, cd: 0, wander: rand(1, 4), goal: null, sp, slowUntil: 0, slow: 1,
  };
  // dungeon monsters carry their own numbers, scaled to the dungeon's level
  if (sp.st) { m.def = Object.assign(Object.create(def), sp.st); m.hp = m.maxHp = sp.st.hp; }
  // star-touched: a rare, tougher, more rewarding monster (and a prize to capture)
  if (sp.shiny || (!def.boss && !sp.event && !sp.st && Math.random() < SHINY_RATE * timedMult('shiny'))) { m.sh = 1; m.hp = m.maxHp = def.hp * 2; }
  mobs.set(m.id, m);
  return m;
}
function spawnAll(map) { for (const sp of map.spawns) for (let i = 0; i < sp.count; i++) spawnMob(map, sp); }
for (const map of Object.values(maps)) spawnAll(map);

// remove event monsters once their event ends
setInterval(() => {
  for (const m of [...mobs.values()]) if (m.sp.event && !eventActive(m.sp.event)) { mobs.delete(m.id); fx(m.map, { k: 'die', id: m.id }); setTimeout(() => spawnMob(maps[m.map], m.sp), 30000); }
}, 10000);

// ---------------------------------------------------------------- pathfinding (A*, 8 dirs, no corner cutting)
function findPath(map, sx, sy, tx, ty, maxNodes = 4000) {
  sx = Math.floor(sx); sy = Math.floor(sy); tx = Math.floor(tx); ty = Math.floor(ty);
  if (map.blocked(tx, ty)) return null;
  const W = map.w, key = (x, y) => y * W + x;
  const open = [[sx, sy]], g = new Map([[key(sx, sy), 0]]), from = new Map(), closed = new Set();
  const hf = (x, y) => Math.hypot(x - tx, y - ty);
  const f = new Map([[key(sx, sy), hf(sx, sy)]]);
  let n = 0;
  while (open.length && n++ < maxNodes) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (f.get(key(...open[i])) < f.get(key(...open[bi]))) bi = i;
    const [cx, cy] = open.splice(bi, 1)[0];
    const ck = key(cx, cy);
    if (cx === tx && cy === ty) {
      const out = [];
      let k = ck;
      while (k !== key(sx, sy)) { out.push({ x: (k % W) + 0.5, y: Math.floor(k / W) + 0.5 }); k = from.get(k); }
      return out.reverse();
    }
    closed.add(ck);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy, nk = key(nx, ny);
      if (closed.has(nk) || map.blocked(nx, ny)) continue;
      if (dx && dy && (map.blocked(cx + dx, cy) || map.blocked(cx, cy + dy))) continue;
      const ng = g.get(ck) + (dx && dy ? 1.414 : 1);
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng); f.set(nk, ng + hf(nx, ny)); from.set(nk, ck);
        if (!open.some(([ox, oy]) => ox === nx && oy === ny)) open.push([nx, ny]);
      }
    }
  }
  return null;
}
// A tap on a tree, rock or wall: walk to the nearest open tile instead of not moving at all.
function openTileNear(map, x, y, fromX, fromY, r = 3) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!map.blocked(tx, ty)) return { x, y };
  let best = null, bd = Infinity;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const nx = tx + dx, ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h || map.blocked(nx, ny)) continue;
    const d = Math.hypot(nx + 0.5 - x, ny + 0.5 - y) + 0.15 * Math.hypot(nx + 0.5 - fromX, ny + 0.5 - fromY);
    if (d < bd) { bd = d; best = { x: nx + 0.5, y: ny + 0.5 }; }
  }
  return best;
}
// clear straight line (with a little body width) between two points?
function lineClear(map, ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 0.2);
  for (let i = 1; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * i) / n;
    if (map.blocked(x - 0.22, y - 0.22) || map.blocked(x + 0.22, y - 0.22) || map.blocked(x - 0.22, y + 0.22) || map.blocked(x + 0.22, y + 0.22)) return false;
  }
  return true;
}
// Drop waypoints that a straight walk can skip, so players glide instead of zig-zagging tile by tile.
function smoothPath(map, sx, sy, path) {
  if (path.length < 2) return path;
  const out = [];
  let ax = sx, ay = sy, i = 0;
  while (i < path.length) {
    let j = path.length - 1;
    while (j > i && !lineClear(map, ax, ay, path[j].x, path[j].y)) j--;
    out.push(path[j]); ax = path[j].x; ay = path[j].y; i = j + 1;
  }
  return out;
}
// path to any free tile next to (tx, ty), nearest first
function pathNextTo(map, p, tx, ty, r = 1) {
  const opts = [];
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    if ((dx || dy) && Math.hypot(dx, dy) <= Math.max(1.5, r) && !map.blocked(tx + dx, ty + dy)) opts.push([tx + dx, ty + dy]);
  }
  opts.sort((a, b) => Math.hypot(a[0] + 0.5 - p.x, a[1] + 0.5 - p.y) - Math.hypot(b[0] + 0.5 - p.x, b[1] + 0.5 - p.y));
  for (const [x, y] of opts.slice(0, 4)) {
    if (Math.floor(p.x) === x && Math.floor(p.y) === y) return [];
    const path = findPath(map, p.x, p.y, x, y, 2500);
    if (path) return path;
  }
  return null;
}

// ---------------------------------------------------------------- messaging
function send(p, msg) { if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
function broadcast(msg, filter = () => true) {
  const s = JSON.stringify(msg);
  for (const p of players.values()) if (filter(p) && p.ws.readyState === 1) p.ws.send(s);
}
const sysMsg = (p, text) => send(p, { t: 'chat', sys: true, text });
// news for everyone in the game and, when a webhook is set, for the Discord channel too (never about a hidden GM)
// news for everyone in the game. Owner's call: Discord gets staff announcements only (game news there was noise),
// so only announce() below posts to the Discord news channel.
function herald(text) { broadcast({ t: 'chat', sys: true, text }); }
function announce(text) { herald(text); discord.say(text); }
const toMap = (mapId, msg) => broadcast(msg, (o) => o.map === mapId);
const findPlayer = (name) => [...players.values()].find((o) => o.key === String(name || '').toLowerCase());

function npcsFor(map) {
  return map.npcs.filter((n) => !n.event || eventActive(n.event));
}
function vendorList() {
  return [...vendors.values()].map((v) => ({ id: v.owner, name: v.name, title: v.title, x: v.x, y: v.y }));
}
function mapPayload(map) {
  return {
    id: map.id, name: map.name, w: map.w, h: map.h, ground: map.ground, obj: map.obj, dark: !!map.dark,
    isle: !!map.isle, owner: map.owner || null, instance: !!map.instance,
    portals: map.portals.map(({ x, y, minLvl }) => ({ x, y, minLvl })),
    npcs: npcsFor(map).map(({ id, name, kind, x, y, look }) => ({ id, name, kind, x, y, look })), safe: map.safe,
    dep: [...(map.dep?.keys() || [])], vendors: map.id === 'town' ? vendorList() : [],
    hunt: map.safe ? [] : huntTypes(map.id),
  };
}

// ---------------------------------------------------------------- maps, instances and isles
function getRuins(p) {
  const party = p.party && parties.get(p.party);
  const id = 'ruins#' + (party ? 'p' + party.id : p.id);
  if (!maps[id]) { maps[id] = buildRuins(id); spawnAll(maps[id]); }
  return maps[id];
}
// ---------------------------------------------------------------- training grounds: a new character's first fight
// a private walled ring with ten soft monsters; clearing it pays diamonds once and opens the village
// waves: 3 + 3 + 3 soft jellies, then the King Jelly (10 monsters). Each wave teaches one thing:
// wave 1 attacking, wave 2 skills, wave 3 potions, then everything together on the mini-boss.
const TRAIN_MOBS = 10, TRAIN_DIA = 10, TRAIN_WAVES = [3, 3, 3, 1];
const TRAIN_SP = { type: 'jellopop', count: 1, area: [4, 3, 8, 5], noRespawn: true, st: { hp: 30, atk: 4, def: 0, aggro: false, drops: [['hp_potion', 0.15]] } };
const TRAIN_BOSS = { type: 'jelly_king', count: 1, area: [7, 4, 2, 2], noRespawn: true, st: { hp: 150, atk: 5, def: 0, aggro: true, drops: [['hp_potion', 1]] } };
const TRAIN_NPC = { id: 'tr_garrick', name: 'ครูฝึกแกร์ริก', kind: 'trainer', roles: [], x: 4.5, y: 12.5, look: { job: 'swordsman', hair: '#8a5a2a', body: '#6a4a2a' },
  text: 'ปราบมอนสเตอร์ให้ครบทุกระลอก แล้วข้าจะพาไปหมู่บ้าน · Clear every wave and I will take you to the village.' };
function enterTraining(p) {
  const id = 'train#' + p.id;
  if (maps[id]) closeDungeon(id);
  const map = maps[id] = buildTraining(id);
  map.npcs.push(TRAIN_NPC);
  map.tr = { left: TRAIN_MOBS, wave: 0, done: false, paid: !!p.tp };
  enterMap(p, id);
  trainSend(p, map);
}
const trainSend = (p, map) => send(p, { t: 'train', left: map.tr.left, total: TRAIN_MOBS, wave: map.tr.wave, waves: TRAIN_WAVES.length, done: map.tr.done, dia: map.tr.paid ? 0 : TRAIN_DIA });
// the player has walked once: the first wave comes in (the client asks, so the lesson keeps its pace)
function trainingWave(p, map) {
  if (!map?.tr || map.tr.done || map.tr.wave >= TRAIN_WAVES.length) return;
  if ([...mobs.values()].some((m) => m.map === map.id)) return; // finish this wave first
  const n = TRAIN_WAVES[map.tr.wave++];
  const boss = map.tr.wave === TRAIN_WAVES.length;
  for (let i = 0; i < n; i++) spawnMob(map, boss ? TRAIN_BOSS : TRAIN_SP);
    trainSend(p, map);
}
function trainingKill(map) {
  if (map.tr.done) return;
  const p = [...players.values()].find((o) => o.map === map.id);
  if (!p) return;
  const alive = [...mobs.values()].filter((m) => m.map === map.id).length;
  map.tr.left = TRAIN_WAVES.slice(map.tr.wave).reduce((a, b) => a + b, 0) + alive;
  if (map.tr.left > 0) {
    trainSend(p, map);
    if (!alive) setTimeout(() => { if (players.get(p.id) === p && p.map === map.id) trainingWave(p, map); }, 2200);
    return;
  }
  map.tr.done = true;
  p.ta = 1;
  if (!p.tp) {
    p.tp = 1;
    addDia(p, TRAIN_DIA, 'ลานประลอง', false);
    if (p.lvl < 2) gainExp(p, Math.max(1, expToNext(p.lvl) - (p.exp || 0)));
    sysMsg(p, `🏆 ผ่านลานประลองแล้ว! ได้ 💎 ${TRAIN_DIA} — กำลังพาไปหมู่บ้าน Brightwell... · Training cleared!`);
    audit.add('training_clear', p.key, { amount: TRAIN_DIA });
  } else sysMsg(p, '🏆 ฝึกครบแล้ว! (รับรางวัลไปแล้วก่อนหน้านี้) · Training done.');
  fx(map.id, { k: 'lvl', id: p.id });
  trainSend(p, map);
  markSave(p);
  setTimeout(() => { if (players.get(p.id) === p && p.map === map.id) leaveTraining(p); }, 6500);
}
function leaveTraining(p, skipped) {
  const id = p.map;
  if (!maps[id]?.training) return;
  if (skipped && !p.ta) { p.ta = 1; markSave(p); sysMsg(p, '⏭️ ข้ามลานประลองแล้ว (ไม่ได้รับรางวัล) · Training skipped.'); }
  enterMap(p, 'town');
  closeDungeon(id);
}

// ---------------------------------------------------------------- dungeons (endgame.js): waves in a private arena
const dgToday = (p) => { const d = dayStr(new Date()); if (!p.dg || p.dg.d !== d) p.dg = { d, n: {} }; return p.dg; };
const dgLeft = (p, kind) => Math.max(0, DUNGEONS[kind].daily - (dgToday(p).n[kind] || 0));
const dgPlayers = (map) => [...players.values()].filter((o) => o.map === map.id);
function dgSay(map, text) { for (const o of dgPlayers(map)) sysMsg(o, text); }
// the end of a run: a result window with one button that takes you back to town
const dgResult = (o, ok, icon, title, lines) => send(o, { t: 'dgend', ok, icon, title, lines });
function dgLeave(p) {
  const m = maps[p.map];
  if (!m || !m.instance || m.training || p.dead || !(m.dg?.done || m.tw?.done || m.eb?.done)) return;
  p.auto = null; p.path = []; p.target = null;
  enterMap(p, 'town');
}
function closeDungeon(id) {
  delete maps[id]; delete fxByMap[id];
  for (const mob of [...mobs.values()]) if (mob.map === id) mobs.delete(mob.id);
}
const DG_STEP = 2; // each floor is this many levels above the one before
const dgRankOpen = (p, d, r) => mapLvl(p) >= Math.max(d.minLvl, d.tiers[r] - 5);
const dgBestRank = (p, d) => { let r = 0; d.tiers.forEach((t, i) => { if (mapLvl(p) >= t) r = i; }); return r; };
function dungeonRanks(p, npc, kind) {
  const d = DUNGEONS[kind];
  if (!d) return;
  const best = dgBestRank(p, d);
  const opts = d.tiers.map((t, r) => ({
    k: `dg:${kind}:${r}`,
    label: `${dgRankOpen(p, d, r) ? '' : '🔒 '}${DG_RANKS[r]} — Lv ${t}–${t + DG_STEP * (d.waves.length - 1)}${r === best ? ' ⭐ แนะนำ' : ''}`,
  }));
  const text = `${d.icon} ${d.th} · ${d.name}\n${d.about}\n\nเลือกระดับความยาก: เลเวลมอนคงที่ตามระดับ ไม่ปรับตามตัวคุณ ชั้น 1 ง่าย ชั้น 5 โหดสุด เคลียร์ชั้นไหนได้รางวัลทันที · Pick a rank. Monster levels are fixed; every floor pays out.\nเหลือ ${dgLeft(p, kind)}/${d.daily} รอบวันนี้`;
  send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts });
}
function enterDungeon(p, kind, rank) {
  const d = DUNGEONS[kind];
  if (!d || p.dead || p.link) return;
  rank = Math.max(0, Math.min(d.tiers.length - 1, Math.floor(Number(rank)) || 0));
  if (mapLvl(p) < d.minLvl) return sysMsg(p, `🔒 ${d.th} เปิดที่ Lv ${d.minLvl} · ${d.name} opens at level ${d.minLvl}.`);
  const party = p.party && parties.get(p.party);
  const id = `dg:${kind}#` + (party ? 'p' + party.id : p.id);
  if (maps[id] && (maps[id].dg.done || !dgPlayers(maps[id]).length)) closeDungeon(id); // a finished or abandoned run: start over
  let map = maps[id];
  if (!map && !dgRankOpen(p, d, rank)) return sysMsg(p, `🔒 ระดับ ${DG_RANKS[rank]} ต้อง Lv ${Math.max(d.minLvl, d.tiers[rank] - 5)} ขึ้นไป · Rank locked.`);
  if (!map || !map.dg.paid.has(p.key)) {
    if (dgLeft(p, kind) <= 0) return sysMsg(p, `วันนี้เข้า ${d.th} ครบ ${d.daily} รอบแล้ว กลับมาใหม่พรุ่งนี้ · No entries left today for ${d.name}.`);
  }
  if (!map) {
    const lvl = d.tiers[rank];
    map = maps[id] = buildArena(id, d, maps.town.spawn);
    map.dg = { kind, rank, lvl, wave: -1, done: false, paid: new Set(), until: d.time ? clock() + d.time : 0 };
    if (d.time) setTimeout(() => { if (maps[id] === map && !map.dg.done) dungeonEnd(map, false); }, d.time * 1000);
    setTimeout(() => { if (maps[id] === map) dungeonWave(map); }, party ? 9000 : 4000); // a party gets a moment to gather
    if (party) for (const mid of party.members) { // call the rest of the party in: one tap and they stand beside you
      const o = players.get(mid);
      if (!o || o === p || o.dead || o.link || o.trade || o.duel || maps[o.map]?.instance || o.invite) continue;
      if (mapLvl(o) < d.minLvl || !dgRankOpen(o, d, rank) || dgLeft(o, kind) <= 0) { sysMsg(o, `${d.icon} ${p.name} เปิด ${d.th} ระดับ ${DG_RANKS[rank]} แต่คุณยังเข้าไม่ได้ (เลเวลไม่ถึงหรือรอบวันนี้หมด) · You cannot join this run.`); continue; }
      o.invite = { from: p.id, kind: 'dg', dg: kind, rank, until: clock() + 30 };
      send(o, { t: 'invite', kind: 'dg', from: p.name, text: `${d.icon} ${p.name} เปิด ${d.th} ระดับ ${DG_RANKS[rank]} — เข้าไปด้วยกันไหม? (ใช้ 1 รอบของวันนี้) · Join the party's dungeon run?` });
    }
  }
  if (!map.dg.paid.has(p.key)) { map.dg.paid.add(p.key); dgToday(p).n[kind] = (p.dg.n[kind] || 0) + 1; markSave(p); }
  const keepAuto = !!p.auto?.hunt;
  enterMap(p, id);
  if (keepAuto) p.auto = { q: null, hunt: '*', map: id, t: 0, wait: 0 };
  sysMsg(p, `${d.icon} ${d.th} · ${d.name} ระดับ ${DG_RANKS[map.dg.rank]} (Lv ${map.dg.lvl}–${map.dg.lvl + DG_STEP * (d.waves.length - 1)}) — ${d.about}. เหลือ ${dgLeft(p, kind)}/${d.daily} รอบวันนี้${d.time ? ` · เวลา ${Math.round(d.time / 60)} นาที` : ''}`);
  audit.add('dungeon', p.key, { item: kind, amount: map.dg.lvl, data: { left: dgLeft(p, kind) } });
}
function dungeonWave(map) {
  const g = map.dg, d = DUNGEONS[g.kind];
  g.wave++;
  const wave = d.waves[g.wave];
  if (!wave) return dungeonEnd(map, true);
  const lvl = dgFloorLvl(g), mult = DG_FLOOR_MULT[g.wave] ?? 1;
  for (const [type, count] of wave) {
    const st = dungeonStats(type, lvl);
    const crowd = 1 + 0.6 * Math.max(0, dgPlayers(map).length - 1);
    st.hp = Math.round(st.hp * mult * crowd); st.atk = Math.round(st.atk * mult);
    const sp = { type, count, area: MOBS[type].boss ? [map.w / 2 - 2, Math.round(map.h / 4), 4, 4] : [4, 3, map.w - 8, Math.round(map.h * 0.46)], noRespawn: true, st };
    for (let i = 0; i < count; i++) spawnMob(map, sp);
  }
  const last = g.wave === d.waves.length - 1;
  dgSay(map, `${d.icon} ชั้น ${g.wave + 1}/${d.waves.length}${last ? ' (ชั้นสุดท้าย โหดสุด!)' : ''} · Lv ${lvl}: ${wave.map(([t, n]) => `${MOBS[t].name}${n > 1 ? ' ×' + n : ''}`).join(', ')}`);
}
function dungeonKill(map) {
  const g = map.dg;
  if (g.done || g.next) return;
  for (const mob of mobs.values()) if (mob.map === map.id) return; // wave still standing
  g.next = true;
  if (g.wave < DUNGEONS[g.kind].waves.length - 1) dungeonFloorReward(map);
  setTimeout(() => { g.next = false; if (maps[map.id] === map && !g.done) dungeonWave(map); }, 2500);
}
// rune level from a cleared Rune Sanctum: II below Lv 45, III above; 15% one level higher, 3% two higher
function sanctumRuneLvl(lvl) {
  const r = Math.random();
  return Math.min(5, (lvl >= 45 ? 3 : 2) + (r < 0.03 ? 2 : r < 0.18 ? 1 : 0));
}
const dgFloorLvl = (g) => g.lvl + DG_STEP * Math.max(0, g.wave);
const dgBase = (lvl) => Math.round(60 * Math.pow(1.03, lvl - 45)); // same gold growth as monsters
// a floor below the last one is cleared: everyone inside gets that floor's prize now
function dungeonFloorReward(map) {
  const g = map.dg, d = DUNGEONS[g.kind], f = g.wave, lvl = dgFloorLvl(g), base = dgBase(lvl);
  for (const o of dgPlayers(map)) {
    const got = [];
    if (g.kind === 'gold') { const gold = Math.round(base * [12, 16, 22, 30][f] * rate('gold')); addGold(o, gold, 'dungeon', 'gold'); got.push(`+${gold} gold`); }
    if (g.kind === 'rune' && (f === 1 || f === 3)) {
      const kinds = Object.keys(RUNE_KINDS), l = Math.max(1, sanctumRuneLvl(lvl) - 1), id = `rune_${kinds[randi(0, kinds.length - 1)]}_${l}`;
      if (giveOrDrop(o, id, 1, 'dungeon')) got.push(`${ITEMS[id].icon} ${ITEMS[id].name}`);
    }
    if (g.kind === 'rune' && !got.length) { const gold = Math.round(base * 6 * rate('gold')); addGold(o, gold, 'dungeon', 'rune'); got.push(`+${gold} gold`); }
    if (g.kind === 'boss') {
      const gold = Math.round(base * 10 * rate('gold')), stones = randi(1, 2);
      addGold(o, gold, 'dungeon', 'boss'); got.push(`+${gold} gold`);
      if (giveOrDrop(o, 'upgrade_stone', stones, 'dungeon')) got.push(`💠 Upgrade Stone ×${stones}`);
    }
    sysMsg(o, `✅ ผ่านชั้น ${f + 1}/${d.waves.length}! รางวัล: ${got.join(', ')} · ชั้นต่อไปยากขึ้น`);
    markSave(o);
  }
}
function dungeonEnd(map, cleared) {
  const g = map.dg, d = DUNGEONS[g.kind];
  if (g.done) return;
  g.done = true;
  for (const mob of [...mobs.values()]) if (mob.map === map.id) { mobs.delete(mob.id); fx(map.id, { k: 'die', id: mob.id }); }
  if (!cleared) { for (const o of dgPlayers(map)) dgResult(o, false, '⌛', `หมดเวลา · ${d.th}`, ['รอบนี้ไม่ผ่าน ลองระดับที่ง่ายลงหรือพาเพื่อนมาด้วย']); return dgSay(map, `⌛ หมดเวลา! ${d.th} ปิดแล้ว ออกทางประตูทิศใต้ · Time is up. Leave through the south door.`); }
  const top = g.lvl + DG_STEP * (d.waves.length - 1), base = dgBase(top);
  for (const o of dgPlayers(map)) {
    const got = [`💎 ${DIAMONDS.dungeon[g.kind]}`];
    addDia(o, DIAMONDS.dungeon[g.kind], d.th, false);
    if (g.kind === 'gold') { const gold = Math.round(base * 70 * rate('gold')); addGold(o, gold, 'dungeon', 'gold'); got.push(`+${gold} gold`); }
    if (g.kind === 'rune') {
      const kinds = Object.keys(RUNE_KINDS);
      for (let i = 0; i < 2; i++) {
        const l = sanctumRuneLvl(top), id = `rune_${kinds[randi(0, kinds.length - 1)]}_${l}`;
        if (giveOrDrop(o, id, 1, 'dungeon')) got.push(`${ITEMS[id].icon} ${ITEMS[id].name}`);
        if (l >= 4) broadcast({ t: 'chat', sys: true, text: `🔮 ${o.name} ได้รูนหายาก ${ITEMS[id].name} จาก ${d.th}!` });
      }
    }
    if (g.kind === 'boss') {
      const gold = Math.round(base * 40 * rate('gold')); addGold(o, gold, 'dungeon', 'boss'); got.push(`+${gold} gold`);
      const seals = 2 + (Math.random() < 0.25 ? 1 : 0), stones = randi(4, 7);
      if (giveOrDrop(o, 'tyrant_seal', seals, 'dungeon')) got.push(`🔱 Tyrant Seal ×${seals}`);
      if (giveOrDrop(o, 'upgrade_stone', stones, 'dungeon')) got.push(`💠 Upgrade Stone ×${stones}`);
    }
    mission(o, 'boss');
    sysMsg(o, `🏆 เคลียร์ ${d.th} แล้ว! รางวัล: ${got.join(', ')} · ออกทางประตูทิศใต้ได้เลย`);
    dgResult(o, true, d.icon, `เคลียร์ ${d.th} แล้ว!`, got);
    audit.add('dungeon_clear', o.key, { item: g.kind, amount: g.lvl });
    markSave(o);
  }
  fx(map.id, { k: 'lvl', id: dgPlayers(map)[0]?.id });
}

// ---------------------------------------------------------------- the Endless Spire (endgame.js): a solo climb, best floor of the week is ranked
const weekNo = () => Math.floor((Date.now() / 86400000 + 3) / 7); // weeks change on Monday 00:00 UTC
const towerWeek = (p) => { const w = weekNo(); if (!p.tw || p.tw.w !== w) p.tw = { w, b: 0, t: 0, all: p.tw?.all || 0 }; return p.tw; };
const towerLeft = (p) => Math.max(0, TOWER.daily - (dgToday(p).n.tower || 0));
function enterTower(p) {
  if (p.dead || p.link) return;
  if (mapLvl(p) < TOWER.minLvl) return sysMsg(p, `🔒 ${TOWER.th} เปิดที่ Lv ${TOWER.minLvl} · ${TOWER.name} opens at level ${TOWER.minLvl}.`);
  const id = 'tw#' + p.id;
  if (towerLeft(p) <= 0) return sysMsg(p, `วันนี้ขึ้น ${TOWER.th} ครบ ${TOWER.daily} รอบแล้ว กลับมาใหม่พรุ่งนี้ · No climbs left today.`);
  if (maps[id]) closeDungeon(id);
  const map = maps[id] = buildArena(id, TOWER, maps.town.spawn);
  map.tw = { floor: 0, done: false, key: p.key, until: 0 };
  dgToday(p).n.tower = (p.dg.n.tower || 0) + 1;
  markSave(p);
  const keepAuto = !!p.auto?.hunt;
  enterMap(p, id);
  if (keepAuto) p.auto = { q: null, hunt: '*', map: id, t: 0, wait: 0 };
  const tw = towerWeek(p);
  sysMsg(p, `${TOWER.icon} ${TOWER.th} · ${TOWER.name} — ไต่ไปเรื่อยๆ จนกว่าจะล้มหรือหมดเวลา (ชั้นละ ${TOWER.floorTime} วินาที) ทุก ${TOWER.bossEvery} ชั้นเจอบอส · สถิติสัปดาห์นี้: ชั้น ${tw.b} · เหลือ ${towerLeft(p)}/${TOWER.daily} รอบวันนี้`);
  audit.add('tower', p.key, { amount: tw.b, data: { left: towerLeft(p) } });
  setTimeout(() => { if (maps[id] === map) towerFloor(map); }, 4000);
}
function towerFloor(map) {
  const g = map.tw;
  if (g.done) return;
  const f = ++g.floor, lvl = towerLvl(f), boss = f % TOWER.bossEvery === 0;
  const hpM = Math.pow(TOWER.hpStep, f - 1), atkM = Math.pow(TOWER.atkStep, f - 1);
  const wave = boss
    ? [[TOWER.bosses[(f / TOWER.bossEvery - 1) % TOWER.bosses.length], 1], [TOWER.mobs[f % TOWER.mobs.length], 2]]
    : [[TOWER.mobs[f % TOWER.mobs.length], 3], [TOWER.mobs[(f * 2 + 1) % TOWER.mobs.length], 2 + Math.min(3, Math.floor(f / 10))]];
  for (const [type, count] of wave) {
    const st = dungeonStats(type, lvl);
    st.hp = Math.round(st.hp * hpM); st.atk = Math.round(st.atk * atkM);
    st.gold = [0, 0]; st.exp = Math.round(st.exp * 0.5); // the floor prize is the pay, not the monsters
    const sp = { type, count, area: MOBS[type].boss ? [12, 7, 4, 4] : [4, 3, 20, 13], noRespawn: true, st, tower: true };
    for (let i = 0; i < count; i++) spawnMob(map, sp);
  }
  g.until = clock() + TOWER.floorTime;
  setTimeout(() => { if (maps[map.id] === map && !g.done && g.floor === f) towerEnd(map, 'time'); }, TOWER.floorTime * 1000);
  dgSay(map, `${TOWER.icon} ชั้น ${f}${boss ? ' 👹 ชั้นบอส!' : ''} · Lv ${lvl}: ${wave.map(([t, n]) => `${MOBS[t].name}${n > 1 ? ' ×' + n : ''}`).join(', ')} · เวลา ${TOWER.floorTime} วินาที`);
}
function towerKill(map) {
  const g = map.tw;
  if (g.done || g.next) return;
  for (const mob of mobs.values()) if (mob.map === map.id) return; // floor still standing
  const p = dgPlayers(map).find((o) => o.key === g.key);
  if (!p || p.dead) return;
  g.next = true;
  const f = g.floor, tw = towerWeek(p), got = [];
  const gold = Math.round(dgBase(towerLvl(f)) * TOWER.goldPerFloor * rate('gold'));
  addGold(p, gold, 'tower'); got.push(`+${gold} gold`);
  if (f > tw.b) {
    tw.b = f; tw.t = Date.now(); tw.all = Math.max(tw.all || 0, f);
    if (f % TOWER.bossEvery === 0) {
      addDia(p, TOWER.dia, TOWER.th, false); got.push(`💎 ${TOWER.dia}`);
      if (p.ur && giveOrDrop(p, 'phoenix_feather', TOWER.feather, 'tower')) got.push(`🪶 Phoenix Feather ×${TOWER.feather}`);
    }
    got.push('🏅 สถิติใหม่ของสัปดาห์');
  }
  sysMsg(p, `✅ ผ่านชั้น ${f}! รางวัล: ${got.join(', ')} · ชั้นต่อไปยากขึ้น`);
  if (f % 10 === 0) herald(`${TOWER.icon} ${p.name} ไต่ ${TOWER.th} ถึงชั้น ${f} แล้ว!`, p);
  markSave(p);
  setTimeout(() => { g.next = false; if (maps[map.id] === map && !g.done) towerFloor(map); }, 2500);
}
function towerEnd(map, why) {
  const g = map.tw;
  if (g.done) return;
  g.done = true;
  for (const mob of [...mobs.values()]) if (mob.map === map.id) { mobs.delete(mob.id); fx(map.id, { k: 'die', id: mob.id }); }
  const cleared = g.floor - 1;
  dgSay(map, `${TOWER.icon} ${why === 'time' ? '⌛ หมดเวลา!' : 'คุณล้มลง'} การไต่รอบนี้จบที่ชั้น ${g.floor} (ผ่านแล้ว ${cleared} ชั้น)${why === 'time' ? ' ออกทางประตูทิศใต้ได้เลย' : ''} · Your climb ends on floor ${g.floor}.`);
  for (const o of dgPlayers(map)) if (!o.dead) dgResult(o, cleared > 0, TOWER.icon, `${TOWER.th} · จบที่ชั้น ${g.floor}`, [`ผ่านแล้ว ${cleared} ชั้น`, 'รางวัลของแต่ละชั้นเข้ากระเป๋าแล้ว']);
  audit.add('tower_end', g.key, { amount: cleared, data: { why } });
}
// ---------------------------------------------------------------- The Unbroken (endgame.js): a Lv 1000 boss that cannot die
// p.eb: w/b/t = this week's number, best damage and when; pw/pb = an earlier week still waiting for its prize
function ebWeek(p) {
  const w = weekNo();
  if (!p.eb) p.eb = { w, b: 0, t: 0, pw: 0, pb: 0 };
  if (p.eb.w !== w) { // a new week: last week's score waits for its prize
    if (p.eb.b > 0) { ebPay(p); p.eb.pw = p.eb.w; p.eb.pb = p.eb.b; }
    p.eb.w = w; p.eb.b = 0; p.eb.t = 0;
  }
  ebPay(p);
  return p.eb;
}
// the prize of a finished week, by how many characters scored higher
function ebPay(p) {
  const e = p.eb;
  if (!e || !e.pw || !e.pb || e.pw >= weekNo()) return;
  const rank = db.eternalAbove(e.pw, e.pb) + 1, [, gold, dust, dia, cache = 0] = eternalPrize(rank);
  e.pw = 0; e.pb = 0;
  addGold(p, gold, 'eternal'); giveOrDrop(p, 'rune_dust', dust, 'eternal'); addDia(p, dia, ETERNAL.th, false);
  if (cache) giveOrDrop(p, 'rune_cache', cache, 'eternal');
  sysMsg(p, `${ETERNAL.icon} รางวัล ${ETERNAL.th} ของสัปดาห์ที่แล้ว: อันดับ ${rank} — +${gold.toLocaleString()} gold, ✨ Rune Dust ×${dust}, 💎 ${dia}${cache ? `, 🎁 Rune Cache ×${cache}` : ''} · Last week's prize for rank ${rank}.`);
  audit.add('eternal_prize', p.key, { amount: rank, data: { gold, dust, dia, cache } });
  markSave(p);
}
const ebLeft = (p) => Math.max(0, ETERNAL.daily - (dgToday(p).n.eternal || 0));
function enterEternal(p) {
  if (p.dead || p.link) return;
  if (mapLvl(p) < ETERNAL.minLvl) return sysMsg(p, `🔒 ${ETERNAL.th} เปิดที่ Lv ${ETERNAL.minLvl} · ${ETERNAL.name} opens at level ${ETERNAL.minLvl}.`);
  if (ebLeft(p) <= 0) return sysMsg(p, `วันนี้ท้า ${ETERNAL.th} ไปแล้ว กลับมาใหม่พรุ่งนี้ · You have already fought ${ETERNAL.name} today.`);
  ebWeek(p);
  const id = 'eb#' + p.id;
  if (maps[id]) closeDungeon(id);
  const map = maps[id] = buildArena(id, ETERNAL, maps.town.spawn);
  map.eb = { key: p.key, dmg: 0, done: false, start: 0, until: 0 };
  dgToday(p).n.eternal = (p.dg.n.eternal || 0) + 1;
  markSave(p);
  const keepAuto = !!p.auto?.hunt;
  enterMap(p, id);
  if (keepAuto) p.auto = { q: null, hunt: '*', map: id, t: 0, wait: 0 };
  sysMsg(p, `${ETERNAL.icon} ${ETERNAL.th} · ${ETERNAL.name} Lv ${ETERNAL.lvl} — ไม่มีใครล้มมันได้ ทำดาเมจให้มากที่สุดใน ${ETERNAL.time} วินาที มันตีแรงขึ้นเรื่อยๆ · It cannot die. Deal as much damage as you can in ${ETERNAL.time} seconds.`);
  audit.add('eternal', p.key, {});
  setTimeout(() => {
    if (maps[id] !== map || map.eb.done) return;
    const st = dungeonStats(ETERNAL.type, ETERNAL.defLvl);
    spawnMob(map, { type: ETERNAL.type, count: 1, area: [map.w / 2 - 1, Math.round(map.h / 3), 2, 2], noRespawn: true,
      st: { lvl: ETERNAL.lvl, hp: 999999999, atk: 1, def: st.def, exp: 0, gold: [0, 0], drops: [], eternal: true, aggro: true, slam: null } });
    map.eb.start = clock(); map.eb.until = map.eb.start + ETERNAL.time;
    dgSay(map, `${ETERNAL.icon} ${ETERNAL.name} ตื่นแล้ว! เวลา ${ETERNAL.time} วินาที`);
    for (const left of [120, 60, 20]) setTimeout(() => { if (maps[id] === map && !map.eb.done) dgSay(map, `${ETERNAL.icon} ดาเมจรวม ${map.eb.dmg.toLocaleString()} · เหลือ ${left} วินาที`); }, (ETERNAL.time - left) * 1000);
    setTimeout(() => { if (maps[id] === map) eternalEnd(map, 'time'); }, ETERNAL.time * 1000);
  }, 4000);
}
function eternalEnd(map, why) {
  const g = map.eb;
  if (g.done) return;
  g.done = true;
  for (const mob of [...mobs.values()]) if (mob.map === map.id) { mobs.delete(mob.id); fx(map.id, { k: 'die', id: mob.id }); }
  const p = [...players.values()].find((o) => o.key === g.key);
  if (!p) return;
  const e = ebWeek(p), dmg = Math.round(g.dmg), best = dmg > e.b;
  if (best) { e.b = dmg; e.t = Date.now(); }
  const gold = Math.round(dgBase(Math.min(DUNGEON_MAX_LVL, p.lvl)) * ETERNAL.join.gold * rate('gold'));
  addGold(p, gold, 'eternal'); giveOrDrop(p, 'rune_dust', ETERNAL.join.dust, 'eternal');
  db.saveCharacter(p.key, charRecord(p)); // the ranking reads the saved record
  const rank = db.eternalAbove(e.w, e.b) + 1;
  sysMsg(p, `${ETERNAL.icon} ${why === 'time' ? '⌛ หมดเวลา!' : 'คุณล้มลง'} ดาเมจรอบนี้ ${dmg.toLocaleString()}${best ? ' 🏅 สถิติใหม่ของสัปดาห์' : ` (ดีที่สุดของสัปดาห์ ${e.b.toLocaleString()})`} · อันดับตอนนี้ ${rank} · รางวัลเข้าร่วม: +${gold.toLocaleString()} gold, ✨ Rune Dust ×${ETERNAL.join.dust} · รางวัลอันดับแจกเมื่อขึ้นสัปดาห์ใหม่`);
  if (best && rank === 1) herald(`${ETERNAL.icon} ${p.name} ขึ้นอันดับ 1 ของ ${ETERNAL.th} ด้วยดาเมจ ${dmg.toLocaleString()}!`, p);
  audit.add('eternal_end', g.key, { amount: dmg, data: { why, rank } });
  passAdd(p, PASS.eternal); guildRun(p, dmg);
  setTimeout(() => { if (players.get(p.id) === p && p.map === map.id) { if (p.dead) { p.dead = false; p.hp = stats(p).maxHp; } enterMap(p, 'town'); closeDungeon(map.id); } }, 7000);
}
// Ultra Reborn characters: a weekly hunt of monsters near their own level pays Phoenix Feathers
const ultraHunt = (p) => { const w = weekNo(); if (!p.uh || p.uh.w !== w) p.uh = { w, n: 0, done: false }; return p.uh; };
function ultraHuntKill(o, def) {
  if (!o.ur || def.dungeon || def.trial || def.lvl < o.lvl - ULTRA_HUNT.gap) return;
  const h = ultraHunt(o);
  if (h.done) return;
  h.n++;
  if (h.n >= ULTRA_HUNT.n) {
    h.done = true;
    giveOrDrop(o, 'phoenix_feather', ULTRA_HUNT.feathers, 'ultrahunt');
    sysMsg(o, `🐦‍🔥 ภารกิจล่า Ultra ประจำสัปดาห์สำเร็จ! ได้ 🪶 Phoenix Feather ×${ULTRA_HUNT.feathers} นำไปแลกของที่อาจารย์เคล · Weekly Ultra hunt done.`);
    audit.add('ultra_hunt', o.key, { amount: ULTRA_HUNT.feathers });
  } else if (h.n % 50 === 0) sysMsg(o, `🐦‍🔥 ภารกิจล่า Ultra: ${h.n}/${ULTRA_HUNT.n}`);
}

// close instances and isles that have been empty for a while
setInterval(() => {
  const t = clock();
  for (const [id, m] of Object.entries(maps)) {
    if (!m.instance && !m.isle) continue;
    if ([...players.values()].some((p) => p.map === id)) { m.emptySince = 0; continue; }
    if (!m.emptySince) { m.emptySince = t; continue; }
    if (t - m.emptySince > INSTANCE_TTL) {
      delete maps[id]; delete fxByMap[id];
      for (const mob of [...mobs.values()]) if (mob.map === id) mobs.delete(mob.id);
    }
  }
}, 10000);

// ---------------------------------------------------------------- story scenes (server/story.js), each shown once
function storyAt(p, key) {
  for (const id of SCENE_ON[key] || []) {
    if (p.seen.includes(id)) continue;
    p.seen.push(id); markSave(p);
    const sc = SCENES[id];
    for (const [iid, n] of sc.give || []) if (!countItem(p, iid) && !Object.values(p.eq).includes(iid)) addItem(p, iid, n, 0, 'story');
    if (sc.announce === 'finale') {
      const first = !db.getLogs('story_finale', 1).length;
      db.log('story_finale', p.key, { name: p.name });
      broadcast({ t: 'chat', sys: true, text: first
        ? `⚠️ ${p.name} ปราบ Aeon Drake เป็นคนแรก! ฟ้าทางตะวันออกฉีกขาด... Voidscar Expanse ปรากฏขึ้น ราชาองค์สุดท้ายตื่นแล้ว`
        : `📖 ${p.name} จบเนื้อเรื่องภาคแรกแล้ว!` });
    }
    send(p, { t: 'scene', scene: sceneFor(id, p.race) });
  }
}

function enterMap(p, mapId, x, y) {
  const map = maps[mapId];
  if (!map) return;
  const prev = p.map;
  p.map = mapId; p.x = x ?? map.spawn.x; p.y = y ?? map.spawn.y;
  if (x === undefined) {
    const ox = p.x + rand(-1.2, 1.2), oy = p.y + rand(-0.8, 0.8);
    if (!map.blocked(ox, oy)) { p.x = ox; p.y = oy; }
  }
  p.lastSafe = { x: p.x, y: p.y };
  p.path = []; p.target = null; p.npc = null; p.shop = null; p.craftAt = null; p.act = null; stopGather(p);
  if (p.trade) cancelTrade(p, 'ยกเลิกการแลกเปลี่ยนแล้ว');
  if (p.kin) { p.kin.x = p.x - 0.6; p.kin.y = p.y + 0.6; p.kin.target = null; }
  send(p, { t: 'map', map: mapPayload(map) });
  // a Soul Linked partner travels inside the host
  if (p.linkedBy) {
    const l = players.get(p.linkedBy);
    if (l && l.map !== mapId) { l.map = mapId; l.x = p.x; l.y = p.y; send(l, { t: 'map', map: mapPayload(map) }); }
  }
  for (const [id, st] of Object.entries(p.quests)) {
    const v = QUESTS[id]?.obj.visit;
    if (v && !st.c && (v === mapId || (v === 'isle' && map.isle))) { st.c = 1; p.qDirty = true; sysMsg(p, `อัปเดตเควส: ${QUESTS[id].name}`); }
  }
  if (prev !== mapId) { markSave(p); storyAt(p, 'enter:' + mapId.split('#')[0]); }
}

// ---------------------------------------------------------------- progression
// late rebirths level slower; an Ultra Reborn character far slower still (never less than 1 EXP)
const expAfter = (p, amount) => Math.round(amount > 0 && (p.ur || (p.rb || 0) >= 5) ? Math.max(1, amount * rebirthExpMult(p.rb) / (p.ur ? ULTRA.expDiv : 1)) : amount);
// everything that adds to the EXP a monster gives this player (runes, relics, set, Kin, soul perk, a referral friend near)
const expBonus = (o, near) => (near && near.some((x) => x !== o && (x.key === o.refBy || x.refBy === o.key)) ? REFERRAL.buddyExp : 0) + (near && o.mentor && !o.mentor.done && near.some((x) => x.key === o.mentor.key) ? MENTOR.exp : 0) + guildExp(o) + (setBonus(o.eq)?.fx?.exp || 0) + runeBonus(o.runes).exp + (passiveFx(o).exp || 0) + (relicFx(o.eq).exp || 0) + (kinAura(o).exp || 0) + SOUL_PERKS.exp.per * (o.soul?.exp || 0);
function gainExp(p, amount) {
  p.exp += expAfter(p, amount);
  let up = false;
  while (p.exp >= expToNext(p.lvl)) { p.exp -= expToNext(p.lvl); p.lvl++; up = true; }
  if (up) {
    const s = stats(p);
    p.hp = s.maxHp; p.mp = s.maxMp;
    p.invDirty = true; // rune slots open with levels
    diaMilestones(p); mentorStep(p);
    if (p.refBy && p.lvl >= 20 && !p.ref20 && !p.rb) { p.ref20 = 1; addDia(p, REFERRAL.newbie20.dia, 'เพื่อนชวนมา: ถึง Lv 20'); }
    if (RUNE_SLOT_LVL.includes(p.lvl)) sysMsg(p, `🔮 ช่องรูนช่องที่ ${RUNE_SLOT_LVL.indexOf(p.lvl) + 1} เปิดแล้ว! เปิด ☰ → 🔮 รูน · A rune slot opened.`);
    fx(p.map, { k: 'lvl', id: p.id }); // owner's call: no chat line for a level up; the glow and the HUD badges say it
    for (const sk of pSkills(p)) if (sk.lvl === p.lvl && skillUnlocked(p, sk)) sysMsg(p, `ปลดล็อกสกิลใหม่: ${sk.name}!`);
    const nextTier = (p.tier || 1) + 1;
    const nextName = nextTier === 2 ? `${jobName(p.job, 2, 'a')} / ${jobName(p.job, 2, 'b')}` : pJob(p, nextTier);
    if (nextTier <= 3 && p.lvl === (nextTier === 2 ? 20 : 40)) sysMsg(p, `🎓 เปลี่ยนอาชีพได้แล้ว! ไปหา อาจารย์เคล ที่ Brightwell Village เพื่อเริ่มบททดสอบเป็น ${nextName} · Visit อาจารย์เคล to begin the trial for ${nextName}.`);
    for (const [id, q] of Object.entries(QUESTS)) if (q.lvl === p.lvl && questState(p, id) === 'available') sysMsg(p, `มีเควสใหม่: ${q.name}`);
    p.qDirty = true;
    markSave(p);
  }
}
function gainKinExp(p, amount) {
  const k = p.kin;
  if (!k || !k.out) return;
  if (k.lvl >= KIN_MAX) { k.exp = 0; return; } // full grown: time for a rebirth at the Kin Keeper
  k.exp += Math.round(amount);
  while (k.lvl < KIN_MAX && k.exp >= kinExpToNext(k.lvl)) {
    k.exp -= kinExpToNext(k.lvl); k.lvl++;
    fx(p.map, { k: 'klvl', id: p.id });
    if (k.lvl >= KIN_EVOLVE && !k.evo) {
      k.evo = true;
      broadcast({ t: 'chat', sys: true, text: `🌟 ${KINS[k.type].name} ของ ${p.name} วิวัฒนาการเป็น Grand ${KINS[k.type].name}!` });
    } else sysMsg(p, `${KINS[k.type].name} ของคุณโตขึ้นเป็น Lv ${k.lvl}!`);
  }
  if (k.lvl >= KIN_MAX) { k.exp = 0; sysMsg(p, `🌟 ${KINS[k.type].th || KINS[k.type].name} โตเต็มที่แล้ว (Lv ${KIN_MAX})! ${(k.rb || 0) < KIN_REBIRTH.max ? 'ไปหา ผู้ดูแล Kin มายะ ในหมู่บ้านเพื่อจุติ Kin ได้พลังถาวร +10%' : 'จุติครบทุกครั้งแล้ว'} · Your Kin is fully grown.`); }
  markSave(p);
}
function gainLife(p, skill, amount) {
  const l = p.life[skill];
  l.e += amount;
  while (l.e >= lifeExpToNext(l.l)) { l.e -= lifeExpToNext(l.l); l.l++; sysMsg(p, `🌟 ${LIFE[skill]} เลเวลอัปเป็น Lv ${l.l}!`); }
  markSave(p);
}

// ---------------------------------------------------------------- combat
// basic attack: very quick, light hits (8x the original swings at 15% damage each)
const BASIC_SPEED = 0.5, BASIC_DMG = 0.6, BASIC_DEF = 1; // one basic hit every ~0.5 s
function damageMob(p, m, mult, opts = {}) {
  const def = m.def || MOBS[m.type];
  const ps = p.stp ? stats(p) : null; // players have stat points; Kins borrow their owner's attack
  const atk = opts.atk ?? ps.atk;
  const crit = Math.random() < (ps ? ps.crit : 0.08);
  if (opts.skill && ps) mult *= ps.power;
  if (m.owner && m.owner !== p.id) return; // a trial opponent can only be fought by its challenger
  const em = elMult(playerEl(p), def.el);
  const rf = ps && !opts.kin ? relicFx(p.eq) : {}; // relics work on the player's own hits, not the Kin's
  const dmg = Math.max(1, Math.round((atk * mult * rand(0.9, 1.1) * (crit ? (ps ? ps.critM : 1.6) : 1) - def.def * 0.6 * (opts.defMult ?? 1)) * em * (def.boss ? 1 + (rf.boss || 0) + (ps && !opts.kin ? (passiveFx(p).boss || 0) : 0) + (ps && !opts.kin ? SOUL_PERKS.boss.per * (p.soul?.boss || 0) : 0) : 1)));
  m.hp -= dmg;
  if (def.eternal) { const g = maps[m.map]?.eb; if (g && !g.done) g.dmg += dmg; m.hp = m.maxHp; } // The Unbroken: the blow is counted, the wound closes
  if (opts.kin && m.hp > 0 && !def.boss && !def.world) { // Super Art Reaper: the Kin finishes off weakened monsters
    const art = superArt(p);
    if (art?.execute && m.hp < m.maxHp * art.execute) { fx(m.map, { k: 'word', x: r1(m.x), y: r1(m.y), text: '💀', col: '#d9b3ff' }); m.hp = 0; }
  }
  if (rf.leech && !p.dead && p.hp < ps.maxHp) p.hp = Math.min(ps.maxHp, p.hp + Math.max(1, Math.round(dmg * rf.leech)));
  // threat: whoever has hurt it most holds its attention; another attacker pulls it away once they pass the current target by 20%
  const thr = (m.thr ||= new Map()); thr.set(p.id, (thr.get(p.id) || 0) + dmg);
  if (!m.target) m.target = p.id;
  else if (m.target !== p.id && !m.owner && !p.link && clock() >= (m.swapAt || 0) && thr.get(p.id) > (thr.get(m.target) || 0) * 1.2) { m.target = p.id; m.swapAt = clock() + 1.5; }
  m.lastCrit = crit;
  if (def.world) { (m.hitters ||= new Set()).add(p.id); (m.dmgBy ||= new Map()).set(p.id, (m.dmgBy.get(p.id) || 0) + dmg); }
  if (opts.slow) { m.slow = opts.slow; m.slowUntil = clock() + opts.slowDur; }
  fx(m.map, { k: 'dmg', x: r1(m.x), y: r1(m.y), v: dmg, c: crit ? 1 : 0, to: 'm', id: m.id, ...(em !== 1 ? { e: em > 1 ? 1 : -1 } : {}) });
  if (m.hp <= 0) killMob(p, m);
}

function partyMembers(p) {
  const party = p.party && parties.get(p.party);
  return party ? party.members.map((id) => players.get(id)).filter(Boolean) : [p];
}

// ---------------------------------------------------------------- after rebirth: soul perks and EXP catch-up
const soulSpent = (p) => Object.keys(SOUL_PERKS).reduce((n, k) => n + (p.soul?.[k] || 0), 0);
const soulFree = (p) => Math.max(0, (p.rb || 0) - soulSpent(p));
const catchUp = (p) => (p.rb && !p.ur && p.lvl < (p.peak || 0) ? Math.min(CATCHUP.max, 1 + CATCHUP.per * p.rb) : 1);
function soulSpend(p, k) {
  const perk = SOUL_PERKS[k];
  if (!perk) return;
  if (soulFree(p) <= 0) return sysMsg(p, 'ไม่มีแต้มวิญญาณเหลือ (ได้ 1 แต้มต่อการจุติ 1 ครั้ง) · No soul points left.');
  p.soul = p.soul || {};
  if ((p.soul[k] || 0) >= perk.max) return sysMsg(p, `${perk.th} เต็มระดับแล้ว · ${perk.name} is at its maximum.`);
  p.soul[k] = (p.soul[k] || 0) + 1;
  sysMsg(p, `${perk.icon} ${perk.th} ระดับ ${p.soul[k]}/${perk.max} · ${perk.name} ${p.soul[k]}`);
  audit.add('soul', p.key, { item: k, amount: p.soul[k] });
  markInv(p);
}
function soulReset(p) {
  if (!soulSpent(p)) return;
  if (!resetPay(p, 'soul', 'คืนแต้มวิญญาณ')) return;
  p.soul = {};
  sysMsg(p, `🔄 คืนแต้มวิญญาณทั้งหมดแล้ว (−${RESET_DIA.soul} 💎) · Soul points refunded.`);
  markInv(p);
}
function killMob(p, m) {
  const def = m.def || MOBS[m.type];
  if (!mobs.has(m.id)) return;
  mobs.delete(m.id);
  fx(m.map, { k: 'die', id: m.id });
  const rich = m.sh ? 3 : 1; // star-touched monsters give triple
  const rb = runeBonus(p.runes);
  const pvk = passiveFx(p), sa = superArt(p) || {}, sfx = setBonus(p.eq)?.fx || {};
  const gold = Math.round(randi(...def.gold) * rich * rate('gold') * (1 + rb.gold + (pvk.gold || 0) + (sa.gold || 0) + (sfx.gold || 0) + (relicFx(p.eq).gold || 0) + (kinAura(p).gold || 0) + SOUL_PERKS.gold.per * (p.soul?.gold || 0)));
  addGold(p, gold, 'mob');
  const loot = [`+${gold} gold`], drops = []; // drops: icons that fall on the ground for a moment before flying into the bag
  let soldN = 0, soldGold = 0;
  for (let [id, chance] of def.drops) {
    if (id.startsWith('@w:')) id = WEAPON_IDS[JOBS[p.job].weapon]?.[id.slice(3)]; // weapon for the killer's job
    if (!ITEMS[id]) continue;
    if (def.world && ITEMS[id].type === 'equip') continue; // the world boss's rare things go by damage dealt (worldBossFell), not by the last blow
    if (!def.boss && ITEMS[id].type === 'equip' && (ITEMS[id].slot === 'weapon' || ITEMS[id].slot === 'armor')) chance = Math.min(chance, GEAR_DROP_MAX); // gear comes from bosses, the smith and crafting
    const gr = ITEMS[id].grade; // rarer grades drop less often
    if (Math.random() >= chance * (HALF_DROP.has(id) && !def.boss ? 0.5 : 1) * (gr ? GRADE_INFO[gr].drop : 1) * rate('drop') * (1 + (pvk.drop || 0) + (sa.drop || 0) + (sfx.drop || 0))) continue;
    if (autoSellable(p, id)) { soldN++; soldGold += ITEMS[id].sell; continue; }
    if (addItem(p, id, 1, 0, 'mob')) {
      loot.push(`${ITEMS[id].icon} ${gr ? `[${gr}] ` : ''}${ITEMS[id].name}`); drops.push(gr ? [ITEMS[id].icon, gr] : ITEMS[id].icon);
      if (gr && GRADES.indexOf(gr) >= GRADES.indexOf('S')) herald(`🌈 ${p.name} ได้ของระดับ [${gr}] ${ITEMS[id].icon} ${ITEMS[id].name} จาก ${def.name}!`, p);
    }
    else sysMsg(p, `กระเป๋าเต็ม! ${ITEMS[id].name} หล่นหายไป`);
  }
  // upgrade stones: ~3% from normal monsters (more from stronger ones, at most 7%), 2–4 guaranteed from bosses
  const stones = m.sp.tower ? 0 : def.boss ? randi(2, 4) : Math.random() < Math.min(0.07, 0.025 + def.lvl * 0.0015) ? 1 : 0;
  if (stones) {
    if (addItem(p, 'upgrade_stone', stones, 0, 'mob')) { loot.push(`💠 Upgrade Stone ×${stones}`); drops.push('💠'); }
    else sysMsg(p, 'กระเป๋าเต็ม! Upgrade Stone หล่นหายไป');
  }
  // runes are rare: a quarter of the old chance from any monster, one boss in four; stronger monsters can drop level II
  if (!def.trial && !m.sp.tower && Math.random() < (def.boss ? RUNE_BOSS : Math.min(0.05, 0.015 + def.lvl * 0.001) * RUNE_RARE) * rate('drop')) {
    const kinds = Object.keys(RUNE_KINDS), id = `rune_${kinds[randi(0, kinds.length - 1)]}_${runeStarFor(def.lvl, def.boss)}`;
    if (addItem(p, id, 1, 0, 'mob')) { loot.push(`${ITEMS[id].icon} ${ITEMS[id].name}`); drops.push(ITEMS[id].icon); if (ITEMS[id].rune.lv >= 6) herald(`🔮 ${p.name} ได้รูน 6 ดาว ${ITEMS[id].name} จาก ${def.name}!`); }
    else sysMsg(p, `กระเป๋าเต็ม! ${ITEMS[id].name} หล่นหายไป`);
  }
  if (gold > 0) drops.unshift('💰');
  fx(m.map, { k: 'loot', x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10, id: p.id, ic: drops.slice(0, 8) });
  if (pvk.kHeal && !p.dead) { const ks = stats(p); p.hp = Math.min(ks.maxHp, p.hp + Math.round(ks.maxHp * pvk.kHeal)); p.mp = Math.min(ks.maxMp, p.mp + Math.round(ks.maxMp * pvk.kHeal)); }
  if (pvk.combo) { const t = clock(); p.spree = p.spree && t - p.spree.t <= 5 ? { n: Math.min(5, p.spree.n + 1), t } : { n: 1, t }; }
  if (soldN) { addGold(p, soldGold, 'autosell', '', { n: soldN }); loot.push(`🧹 ขายอัตโนมัติ ${soldN} ชิ้น +${soldGold} gold`); }
  // EXP is shared by party members nearby (+10% per extra member)
  const near = partyMembers(p).filter((o) => o.map === m.map && !o.dead && (o === p || dist(o, m) < 15));
  const share = Math.ceil((def.exp * MOB_EXP * rich * rate('exp') * (1 + 0.1 * (near.length - 1))) / near.length);
  { // the number shown is what this player really gets, bonuses and all
    const xb = expBonus(p, near);
    sysMsg(p, `ล้ม ${m.sh ? '🌟 Star-touched ' : ''}${def.name}: +${expAfter(p, share * (1 + xb) * catchUp(p))} EXP${xb > 0.0001 ? ` (โบนัส +${Math.round(xb * 100)}%)` : ''}, ${loot.join(', ')}`);
  }
  if (def.boss && !m.sp.tower) broadcast({ t: 'chat', sys: true, text: `🏆 ${p.name} ล้มบอส ${def.name} ได้แล้ว!` });
  if (def.boss) fx(m.map, { k: 'cheer', x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10, id: p.id }); // everyone on the map jumps for joy
  if (def.trial) p.trialMob = null;
  if (def.world) worldBossFell(m, near);
  for (const o of near) {
    gainExp(o, share * (1 + expBonus(o, near)) * catchUp(o));
    if (!def.trial && !def.world && !def.dungeon && def.lvl >= o.lvl - DIAMONDS.gap) {
      if (def.boss) addDia(o, DIAMONDS.boss(def.lvl), def.name);
      else if (def.lvl >= DIAMONDS.mobMinLvl && Math.random() < DIAMONDS.mobChance) addDia(o, 1, def.name);
    }
    if (!def.world) rollRelic(o, def);
    dexMark(o, m.type, 1);
    stampMark(o, m.type);
    mission(o, 'hunt');
    if (def.boss) mission(o, 'boss');
    bountyKill(o, m.type);
    ultraHuntKill(o, def);
    if (o !== p) sysMsg(o, `ปาร์ตี้: +${share} EXP`);
    const l = o.linkedBy && players.get(o.linkedBy);
    if (l) gainExp(l, Math.ceil(share * 0.1)); // a rider earns a little, on top of the host's own EXP
    for (const [id, st] of Object.entries(o.quests)) {
      const q = QUESTS[id];
      if (q.obj.kill === m.type && st.c < q.obj.n) {
        st.c++; o.qDirty = true;
        if (st.c >= q.obj.n) sysMsg(o, `✅ เควสพร้อมส่ง: ${q.name}`);
      }
    }
  }
  // other players nearby still get a small bonus for helping
  for (const o of players.values()) {
    if (!near.includes(o) && o.map === m.map && !o.dead && !o.link && dist(o, m) < 8) gainExp(o, Math.ceil(def.exp * MOB_EXP * 0.3));
  }
  if (p.kin && p.kin.out && dist(p.kin, m) < 10) gainKinExp(p, Math.ceil(def.exp * 0.6));
  markSave(p);
  mobGone(m);
  if (maps[m.map]?.dg) dungeonKill(maps[m.map]);
  if (maps[m.map]?.tw) towerKill(maps[m.map]);
  if (maps[m.map]?.tr) trainingKill(maps[m.map]);
}
// forget a monster that died or was captured, and bring a new one back later
function mobGone(m) {
  const def = m.def || MOBS[m.type];
  for (const o of players.values()) if (o.target === m.id) o.target = null;
  for (const o of players.values()) if (o.kin && o.kin.target === m.id) o.kin.target = null;
  if (!m.sp.noRespawn) setTimeout(() => {
    const map = maps[m.map]; if (!map) return;
    const nm = spawnMob(map, m.sp);
    if (nm && def.boss && !map.instance && !map.isle) broadcast({ t: 'chat', sys: true, text: `👹 บอส ${def.name} (Lv ${def.lvl}) กลับมาเกิดที่ ${map.name} แล้ว! · ${def.name} is back in ${map.name}.` });
  }, (m.sp.respawn || def.respawn || 12) * 1000);
}

// ---------------------------------------------------------------- Kin box, Kin Dex, capture
function sendKins(p) {
  p.kDirty = false;
  send(p, { t: 'kins', gpt: p.gpt || 0, shards: countItem(p, 'astral_shard'), up: gachaUp(), upLeft: gachaUpLeft(), box: p.kins.map((k) => ({ type: k.type, lvl: k.lvl, evo: !!k.evo, sh: k.sh ? 1 : 0, ...(k.st ? { st: k.st } : {}), ...kinGrown(k) })), dex: p.dex, dexR: p.dexR, max: KIN_BOX, dia: p.dia || 0, pity: p.pity || 0 });
}
function dexMark(p, type, v) {
  if (!KINS[type] || (p.dex[type] || 0) >= v) return;
  p.dex[type] = v; p.kDirty = true; markSave(p);
}
// Astral Kin (from the gacha) do not take up room in the box
// rebirths (rb) and astral awakenings (aw) of a Kin, cleaned, for saving and sending
const kinGrown = (k) => { const rb = Math.max(0, Math.min(KIN_REBIRTH.max, Math.floor(k?.rb) || 0)), aw = Math.max(0, Math.min(KIN_AWAKEN.max, Math.floor(k?.aw) || 0)); return { ...(rb ? { rb } : {}), ...(aw ? { aw } : {}) }; };
// how much stronger a Kin's aura and magic are: stars, rebirths and awakenings together
const kinPower = (k) => starMult(k.st) * kinRbMult(k.rb) * (1 + KIN_AWAKEN.bonus * (k.aw || 0));
const boxUsed = (p) => p.kins.filter((k) => !RARE_KINS[k.type]).length;
const kinRoom = (p) => !p.kin || boxUsed(p) < KIN_BOX;
const boxed = (k) => ({ type: k.type, lvl: k.lvl, exp: k.exp, evo: !!k.evo, sh: k.sh ? 1 : 0, ai: k.ai, ...(k.st ? { st: k.st } : {}), ...(k.sup ? { sup: 1 } : {}), ...kinGrown(k) });
// a quest step done by doing something once (enhance, gacha)
function questEvent(p, kind) {
  for (const [id, st] of Object.entries(p.quests)) {
    const q = QUESTS[id];
    if (q && q.obj[kind] && !st.c) { st.c = 1; p.qDirty = true; markSave(p); sysMsg(p, `✅ เควสพร้อมส่ง: ${q.name}`); }
  }
}
function giveKin(p, kin) {
  p.qDirty = true; // a Kin can finish a tutorial step
  if (!p.kin) p.kin = kin;
  else p.kins.push(boxed(kin));
  if (!RARE_KINS[kin.type]) dexMark(p, kin.type, 2);
  p.kDirty = true; markSave(p);
}
function captureChance(p, m) {
  const def = m.def || MOBS[m.type];
  let c = 0.08 + 0.8 * (1 - Math.max(0, m.hp) / m.maxHp);
  if (def.boss) c *= 0.05;
  if (m.sh) c *= 0.6;
  const over = def.lvl - p.lvl;
  if (over > 0) c *= Math.max(0.25, 1 - over * 0.1);
  else if (!def.boss) c += Math.min(0.45, -over * 0.03); // far stronger than it: no need to weaken it first (it would die in one hit)
  return Math.max(0.01, Math.min(0.9, c));
}
function capture(p, i) {
  let m = mobs.get(p.target);
  if (!m || m.map !== p.map) { // no target: throw at the nearest monster that can be caught
    m = null; let best = 6;
    for (const o of mobs.values()) {
      if (o.map !== p.map || o.owner || !KINS[o.type] || MOBS[o.type].boss) continue;
      const d = dist(p, o); if (d < best) { best = d; m = o; }
    }
    if (!m) return sysMsg(p, '🔷 ไม่มีมอนสเตอร์ที่จับได้อยู่ใกล้ๆ เข้าไปใกล้อีกหรือเลือกเป้าหมายก่อน · No monster close enough — target a monster first.');
  }
  const def = m.def || MOBS[m.type];
  if (!KINS[m.type] || m.owner) return sysMsg(p, `🔷 ${def.name} จับไม่ได้ · ${def.name} cannot be captured.`);
  if (dist(p, m) > 7) return sysMsg(p, '🔷 ไกลเกินไป เข้าไปใกล้อีก · Too far away.');
  if (!kinRoom(p)) return sysMsg(p, `🔷 Kin เต็มแล้ว (${KIN_BOX + 1} ตัว) ปล่อยบางตัวก่อนที่หน้าต่าง 🐾 · Your Kin box is full.`);
  if (p.sealCd > 0) return;
  takeFromSlot(p, i);
  p.sealCd = 1.2; p.combatT = 4;
  const chance = captureChance(p, m), ok = p.lucky || Math.random() < chance, pct = Math.round(chance * 100);
  fx(p.map, { k: 'seal', id: p.id, x: r1(m.x), y: r1(m.y), ok: ok ? 1 : 0 });
  if (!ok) {
    if (!m.target) m.target = p.id;
    return sysMsg(p, `🔷 ${def.name} หลุดออกมา! (โอกาส ${pct}%) ตีให้ HP ต่ำลงแล้วลองใหม่ · It broke free (${pct}% chance) — weaken it more.`);
  }
  mobs.delete(m.id);
  fx(m.map, { k: 'die', id: m.id });
  const kin = newKin(m.type, p);
  if (m.sh) kin.sh = 1;
  const first = (p.dex[m.type] || 0) < 2;
  giveKin(p, kin);
  audit.add('capture', p.key, { item: m.type, amount: 1, data: m.sh ? { star: 1 } : {} });
  gainExp(p, Math.ceil(def.exp * 0.5));
  sysMsg(p, `🔷✨ จับ ${m.sh ? '🌟 ' : ''}${def.name} สำเร็จ! ${first ? 'บันทึกลง Kin Dex แล้ว · ' : ''}${p.kin === kin ? 'มันกลายเป็น Kin ของคุณ' : 'เก็บเข้ากล่อง Kin แล้ว (เปิด 🐾 เพื่อสลับตัว)'} · Captured!`);
  if (def.boss || m.sh) broadcast({ t: 'chat', sys: true, text: `🔷 ${p.name} จับ ${m.sh ? '🌟 Star-touched ' : ''}${def.name} ได้แล้ว!` });
  mobGone(m);
}
function dexClaim(p, g) {
  const grp = DEX_GROUPS[g];
  if (!grp || p.dexR.includes(g)) return;
  if (!grp.types.every((t) => p.dex[t] === 2)) return sysMsg(p, 'ยังจับไม่ครบ · Catch every kind in this region first.');
  const test = invCopy(p.inv);
  for (const [id, n] of grp.items) if (invAdd(test, id, n) < n) return sysMsg(p, 'เคลียร์ที่ในกระเป๋าก่อนนะ');
  p.dexR.push(g); addGold(p, grp.gold, 'dex'); addDia(p, DIAMONDS.dex, 'Kin Dex');
  for (const [id, n] of grp.items) addItem(p, id, n, 0, 'dex');
  p.kDirty = true; markSave(p);
  sysMsg(p, `📘 Kin Dex: ${grp.name} ครบแล้ว! +${grp.gold} gold และของรางวัล · region complete!`);
  broadcast({ t: 'chat', sys: true, text: `📘 ${p.name} สะสม Kin Dex หมวด ${grp.name} ครบแล้ว!` });
}

// ---------------------------------------------------------------- daily missions
function missionsFor(p) {
  const today = dayStr(new Date());
  if (!p.dm || p.dm.day !== today || !Array.isArray(p.dm.list)) {
    p.dm = { day: today, list: MISSION_IDS.map((id) => ({ id, c: 0, got: 0 })), bonus: 0 };
    p.qDirty = true; markSave(p);
  } else if (p.dm.list.map((e) => e.id).join() !== MISSION_IDS.join()) {
    // today's list from before the missions changed: keep what was already counted for the same mission
    const old = Object.fromEntries(p.dm.list.map((e) => [e.id, e]));
    p.dm.list = MISSION_IDS.map((id) => ({ id, c: Math.min(MISSIONS[id].n, old[id]?.c || 0), got: old[id]?.got && (old[id].c || 0) >= MISSIONS[id].n ? 1 : 0 }));
    p.dm.bonus = 0;
  }
  return p.dm;
}
function mission(p, id, n = 1) {
  const e = missionsFor(p).list.find((x) => x.id === id), def = MISSIONS[id];
  if (!e || !def || e.c >= def.n) return;
  e.c = Math.min(def.n, e.c + n);
  p.qDirty = true; markSave(p);
  if (e.c >= def.n) sysMsg(p, `📅 ภารกิจรายวันสำเร็จ: ${def.th} — รับรางวัลที่หน้าต่าง 📜 เควส · Daily mission done: ${def.en}`);
}
// ---------------------------------------------------------------- นายพรานรุก's hunting jobs
function bountyState(p) {
  const today = dayStr(new Date());
  if (!p.bty || typeof p.bty !== 'object' || p.bty.day !== today) p.bty = { day: today, done: 0, cur: p.bty?.cur && MOBS[p.bty.cur.type] ? p.bty.cur : null };
  return p.bty;
}
// where a monster lives (a map the player can walk to)
function bountyMapOf(type) { return WORLD_ORDER.find((id) => id !== 'town' && spawnsOf(id).some((sp) => sp.type === type && !sp.event)); }
function bountyPick(p) {
  const seen = new Set(), all = [];
  for (const id of WORLD_ORDER) {
    if (id === 'town') continue;
    const r = routeTo(p, id);
    if (!r || r.blocked) continue;
    for (const sp of spawnsOf(id)) {
      const d = MOBS[sp.type];
      if (!d || d.boss || sp.event || seen.has(sp.type)) continue;
      seen.add(sp.type); all.push({ type: sp.type, lvl: d.lvl });
    }
  }
  // monsters from a few levels below you up to two above; if there are none, the strongest ones you can reach
  let pool = all.filter((m) => m.lvl <= p.lvl + 2 && m.lvl >= p.lvl - 8);
  if (!pool.length) pool = all.filter((m) => m.lvl <= p.lvl + 2).sort((a, b) => b.lvl - a.lvl).slice(0, 3);
  if (!pool.length) pool = all.sort((a, b) => a.lvl - b.lvl).slice(0, 1);
  return pool.length ? pool[Math.floor(Math.random() * pool.length)].type : null;
}
function bountyReward(p, type) {
  const d = MOBS[type];
  return { exp: Math.ceil(expToNext(p.lvl) * BOUNTY.exp), gold: Math.round(((d.gold[0] + d.gold[1]) / 2) * BOUNTY.n * 0.6), dia: BOUNTY.dia };
}
function bountyInfo(p) {
  const b = bountyState(p), c = b.cur;
  const out = { done: b.done, per: BOUNTY.perDay, n: BOUNTY.n };
  if (c) {
    const map = bountyMapOf(c.type);
    Object.assign(out, { type: c.type, name: MOBS[c.type].name, lvl: MOBS[c.type].lvl, c: c.c, ready: c.c >= BOUNTY.n, map: map || null,
      mapName: map ? (map === 'ruins' ? 'Sunken Ruins' : maps[map].name) : '', reward: bountyReward(p, c.type) });
  }
  return out;
}
function bountyKill(p, type) {
  const c = p.bty?.cur;
  if (!c || c.type !== type || c.c >= BOUNTY.n) return;
  c.c++;
  p.qDirty = true; markSave(p);
  if (c.c === BOUNTY.n) sysMsg(p, `📋 งานล่าครบแล้ว: ${MOBS[type].name} ${BOUNTY.n}/${BOUNTY.n} — กลับไปส่งงานที่ นายพรานรุก ใน Brightwell`);
  else if (c.c % 10 === 0) sysMsg(p, `📋 งานล่า ${MOBS[type].name}: ${c.c}/${BOUNTY.n}`);
}
function bountyOpt(p, npc, k) {
  const b = bountyState(p);
  if (k === 'take') {
    if (b.cur) return sysMsg(p, 'คุณมีงานล่าค้างอยู่แล้ว');
    if (p.lvl < BOUNTY.minLvl && !p.rb) return sysMsg(p, `📋 งานล่าเปิดให้ที่ Lv ${BOUNTY.minLvl} — ตอนนี้ทำเควสเนื้อเรื่องก่อนนะ`);
    if (b.done >= BOUNTY.perDay) return sysMsg(p, `📋 วันนี้รับงานครบ ${BOUNTY.perDay} งานแล้ว พรุ่งนี้มาใหม่นะ (เริ่มใหม่ตอนเที่ยงคืน)`);
    const type = bountyPick(p);
    if (!type) return sysMsg(p, 'ตอนนี้ยังไม่มีงานที่เหมาะกับคุณ');
    b.cur = { type, c: 0 };
    p.qDirty = true; markSave(p);
    const i = bountyInfo(p);
    sysMsg(p, `📋 รับงานล่า: ล้ม ${i.name} (Lv ${i.lvl}) ${BOUNTY.n} ตัว ที่ ${i.mapName} · รางวัล +${i.reward.exp} EXP, +${i.reward.gold} gold, 💎${i.reward.dia}`);
    return talkNpc(p, npc);
  }
  if (k === 'go') {
    const c = b.cur, map = c && bountyMapOf(c.type);
    if (!map) return;
    return startGo(p, map, c.type);
  }
  if (k === 'drop') {
    if (!b.cur) return;
    b.cur = null; p.qDirty = true; markSave(p);
    sysMsg(p, '📋 ยกเลิกงานล่าแล้ว (ไม่นับเป็นงานที่ทำวันนี้)');
    return talkNpc(p, npc);
  }
  if (k === 'turn') {
    const c = b.cur;
    if (!c || c.c < BOUNTY.n) return;
    const r = bountyReward(p, c.type);
    b.cur = null; b.done++;
    addGold(p, r.gold, 'bounty');
    addDia(p, r.dia, 'งานล่าของ นายพรานรุก');
    mission(p, 'quest');
    gainExp(p, r.exp);
    sysMsg(p, `🎉 ส่งงานล่าสำเร็จ (${b.done}/${BOUNTY.perDay} วันนี้): +${r.exp} EXP, +${r.gold} gold, 💎${r.dia}`);
    p.qDirty = true; markSave(p);
    return talkNpc(p, npc);
  }
}
function missionClaim(p, k) {
  const dm = missionsFor(p);
  let r, mark;
  if (k === 'bonus') {
    if (dm.bonus || !dm.list.length || !dm.list.every((e) => e.got)) return;
    r = MISSION_BONUS; mark = () => { dm.bonus = 1; };
  } else {
    const e = dm.list[Number(k)];
    if (!e || e.got || e.c < MISSIONS[e.id].n) return;
    r = MISSIONS[e.id]; mark = () => { e.got = 1; };
  }
  const test = invCopy(p.inv);
  for (const [id, n] of r.items) if (invAdd(test, id, n) < n) return sysMsg(p, 'เคลียร์ที่ในกระเป๋าก่อนนะ');
  mark();
  passAdd(p, k === 'bonus' ? PASS.bonus : PASS.mission);
  addGold(p, r.gold, 'mission');
  for (const [id, n] of r.items) addItem(p, id, n, 0, 'mission');
  gainExp(p, Math.ceil(expToNext(p.lvl) * (k === 'bonus' ? 0.25 : 0.08)));
  addDia(p, r.dia || 0, 'ภารกิจรายวัน');
  sysMsg(p, `📅 รับรางวัลแล้ว: +${r.gold} gold, ${r.items.map(([id, n]) => `${ITEMS[id].icon} ${ITEMS[id].name} ×${n}`).join(', ')}`);
  p.qDirty = true; markSave(p);
}

// ---------------------------------------------------------------- world boss
const WB_EVERY = Number(process.env.WORLD_BOSS_EVERY) || WORLD_BOSS.every;
const wb = { mob: null, next: clock() + Math.min(WB_EVERY, 600), until: 0 };
const wbInfo = () => ({ t: 'wb', alive: wb.mob ? 1 : 0, at: Math.round(wb.next * 1000), name: MOBS[WORLD_BOSS.type].name, map: maps[WORLD_BOSS.map].name });
function spawnWorldBoss() {
  const map = maps[WORLD_BOSS.map];
  const m = spawnMob(map, { type: WORLD_BOSS.type, count: 1, area: [WORLD_BOSS.x, WORLD_BOSS.y, 0.1, 0.1], noRespawn: true });
  if (!m) return;
  m.sh = 0; m.hp = m.maxHp = MOBS[m.type].hp;
  wb.mob = m.id; wb.until = clock() + WORLD_BOSS.stay; wb.next = clock() + WB_EVERY;
  herald(`🌕 บอสโลก ${MOBS[m.type].name} (Lv ${MOBS[m.type].lvl}) ปรากฏตัวทางเหนือของ ${map.name}! ทุกคนที่ช่วยตีได้รางวัล · World boss has appeared — everyone who helps is rewarded!`);
  broadcast(wbInfo());
}
const RELIC_RATE = Math.max(0, Number(process.env.RELIC_RATE ?? 1) || 0); // server-wide multiplier, for events and tests
// Relics fall only from bosses, to anyone who shared the kill. Drop-rate events do not raise the chance.
function rollRelic(o, def, mult = 1) {
  if (!def.relic || Math.random() >= def.relic[1] * RELIC_RATE * mult) return;
  const id = def.relic[0], it = ITEMS[id];
  if (!addItem(o, id, 1, 0, 'relic')) return sysMsg(o, `กระเป๋าเต็ม! ${it.icon} ${it.name} หล่นหายไป · Your bag was full — the relic was lost!`);
  sysMsg(o, `✨ คุณได้รับเรลิก ${it.icon} ${it.name}! ${it.desc}`);
  herald(`✨ ${o.name} ได้รับเรลิกหายาก ${it.icon} ${it.name} จาก ${def.name}! · found a rare relic!`, o);
}
function worldBossFell(m, near) {
  wb.mob = null;
  const def = m.def || MOBS[m.type];
  // who dealt the most: the top three are named to everyone, and rare things are rolled by rank
  const total = Math.max(1, m.maxHp);
  const board = [...(m.dmgBy || [])].map(([id, d]) => ({ o: players.get(id), d })).filter((r) => r.o).sort((a, b) => b.d - a.d);
  const medals = ['🥇', '🥈', '🥉'];
  const shown = board.filter((r) => !gmHidden(r.o)).slice(0, 3);
  if (shown.length) herald(`🌕 บอสโลก ${def.name} ล้มแล้ว! ดาเมจสูงสุด: ${shown.map((r, i) => `${medals[i]} ${r.o.name} ${Math.min(100, Math.round(100 * r.d / total))}%`).join(' · ')}`);
  for (const id of m.hitters || []) {
    const o = players.get(id);
    if (!o) continue;
    const rank = board.findIndex((r) => r.o === o), share = (rank >= 0 ? board[rank].d : 0) / total;
    const helped = (rank >= 0 && rank < 3) || share >= WB_LOOT.min; // a real part in the fight: the top three, or 1% of the boss's HP
    const mult = WB_LOOT.rare * (WB_LOOT.rank[rank] || 1);
    const gold = 300 + o.lvl * 20;
    addGold(o, gold, 'worldboss');
    if (!near.includes(o)) gainExp(o, Math.ceil(def.exp * 0.5));
    if (!helped) { sysMsg(o, `🌕 รางวัลบอสโลก: +${gold} gold · ดาเมจของคุณยังไม่ถึง ${Math.round(WB_LOOT.min * 100)}% ของ HP บอส จึงยังไม่ได้ลุ้นของหายาก · World boss reward!`); markSave(o); continue; }
    giveOrDrop(o, 'upgrade_stone', 3, 'worldboss'); giveOrDrop(o, 'seal_crystal', 1, 'worldboss');
    const rare = [];
    for (const [did, chance] of def.drops) {
      const it = ITEMS[did];
      if (!it || it.type !== 'equip' || Math.random() >= chance * mult) continue;
      if (addItem(o, did, 1, 0, 'worldboss')) { rare.push(`${it.icon} ${it.name}`); herald(`🌕 ${o.name} ได้ ${it.icon} ${it.name} จากบอสโลก ${def.name}!`, o); }
      else sysMsg(o, `กระเป๋าเต็ม! ${it.name} หล่นหายไป`);
    }
    rollRelic(o, def, mult);
    addDia(o, DIAMONDS.worldBoss, 'บอสโลก');
    sysMsg(o, `🌕 รางวัลบอสโลก (อันดับดาเมจ ${rank + 1} · ${Math.max(1, Math.round(share * 100))}% · โอกาสของหายาก ×${WB_LOOT.rank[rank] || 1}): +${gold} gold, 💠 Upgrade Stone ×3, 🔷 Seal Crystal ×1${rare.length ? ', ' + rare.join(', ') : ''} · World boss reward!`);
    markInv(o); markSave(o);
  }
  setTimeout(() => broadcast(wbInfo()), 100);
}
setInterval(() => {
  const t = clock();
  if (wb.mob && !mobs.has(wb.mob)) { wb.mob = null; broadcast(wbInfo()); }
  if (wb.mob && t > wb.until) {
    const m = mobs.get(wb.mob);
    mobs.delete(wb.mob); wb.mob = null;
    if (m) { fx(m.map, { k: 'die', id: m.id }); for (const o of players.values()) if (o.target === m.id) o.target = null; }
    broadcast({ t: 'chat', sys: true, text: `🌕 ${MOBS[WORLD_BOSS.type].name} จากไปแล้ว… จะกลับมาอีกครั้ง · The world boss has left.` });
    broadcast(wbInfo());
  }
  if (!wb.mob && t >= wb.next) spawnWorldBoss();
}, 3000);

// ---------------------------------------------------------------- job trial and paths
const BRANCH_COST = 2000;
function startTrial(p, npc) {
  if (!p.quests.adv2 || questReady(p, 'adv2')) return;
  if (p.trialMob && mobs.has(p.trialMob)) return sysMsg(p, 'ร่างเงาของอาจารย์เคล รออยู่แล้ว · The Phantom is already waiting for you.');
  let x = npc.x + 1.5, y = npc.y + 2;
  if (maps[p.map].blocked(x, y)) { x = p.x; y = p.y; }
  const m = spawnMob(maps[p.map], { type: 'kael_phantom', count: 1, area: [x, y, 0.1, 0.1], noRespawn: true });
  if (!m) return;
  m.sh = 0; m.hp = m.maxHp = MOBS[m.type].hp;
  m.owner = p.id; m.target = p.id; m.until = clock() + 150;
  p.trialMob = m.id; p.target = m.id; p.repath = 0;
  fx(p.map, { k: 'puff2', x: r1(x), y: r1(y) });
  sysMsg(p, '⚔️ ร่างเงาของอาจารย์เคล ปรากฏแล้ว! เอาชนะให้ได้ใน 150 วินาที · Defeat the Phantom within 150 seconds!');
}
function setBranch(p, b) {
  p.branch = b;
  p.skillCds = pSkills(p).map(() => 0);
  send(p, jobMsg(p));
  markSave(p);
}
function switchBranch(p, npc) {
  if ((p.tier || 1) < 2) return;
  if (p.gold < BRANCH_COST) return sysMsg(p, `ต้องใช้ ${BRANCH_COST} gold · You need ${BRANCH_COST} gold.`);
  addGold(p, -BRANCH_COST, 'job_switch');
  setBranch(p, p.branch === 'b' ? 'a' : 'b');
  const s = stats(p); p.hp = Math.min(p.hp, s.maxHp);
  fx(p.map, { k: 'lvl', id: p.id });
  sysMsg(p, `🔁 คุณเปลี่ยนสายเป็น ${pJob(p)} แล้ว · You now walk the path of the ${pJob(p)}.`);
  send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `เส้นทางใหม่ของเจ้า ${pJob(p)} จงก้าวเดินให้ดี`, opts: [] });
}

// ---------------------------------------------------------------- bag: expansion and selling spare gear
function bagUp(p) {
  const k = p.bagX || 0;
  if (k >= BAG_COSTS.length) return sysMsg(p, 'กระเป๋าใหญ่สุดแล้ว · Your bag is already at its largest.');
  if (p.gold < BAG_COSTS[k]) return sysMsg(p, `ต้องใช้ ${BAG_COSTS[k]} gold · You need ${BAG_COSTS[k]} gold.`);
  addGold(p, -BAG_COSTS[k], 'bag'); p.bagX = k + 1; p.inv.cap = bagCap(p);
  markInv(p);
  sysMsg(p, `🎒 กระเป๋าขยายเป็น ${bagCap(p)} ช่อง · Your bag now has ${bagCap(p)} slots.`);
}
// tidy the bag: join split stacks, then group by kind
const SORT_ORDER = { use: 0, equip: 1, rune: 2, mat: 3 };
function sortBag(p) {
  if (p.trade || p.dead) return;
  const all = p.inv.map((s) => ({ ...s })), cap = p.inv.cap;
  const out = []; out.cap = 9999;
  for (const s of all) invAdd(out, s.id, s.n, plusOf(s));
  const key = (s) => { const it = ITEMS[s.id]; return [SORT_ORDER[it.type] ?? 4, it.slot || '', it.lvl || 0, s.id, -plusOf(s)]; };
  out.sort((a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1; return 0; });
  const freed = p.inv.length - out.length;
  p.inv.splice(0, p.inv.length, ...out); p.inv.cap = cap;
  markInv(p);
  sysMsg(p, freed > 0 ? `🧺 จัดกระเป๋าแล้ว ได้ช่องว่างคืน ${freed} ช่อง · Bag sorted, ${freed} slots freed.` : '🧺 จัดกระเป๋าแล้ว · Bag sorted.');
}
// ---------------------------------------------------------------- storage (แม่ค้าโนริ)
const bankNpc = (p) => { const n = p.bankAt && nearNpc(p, p.bankAt); return n && does(n, 'bank') ? n : null; };
const sendBank = (p) => send(p, { t: 'bank', items: p.bank, cap: BANK_SLOTS });
function bankAct(p, msg) {
  if (p.trade || p.dead) return;
  if (!bankNpc(p)) return sysMsg(p, 'ไปหา แม่ค้าโนริ ในหมู่บ้านเพื่อใช้คลัง · Talk to แม่ค้าโนริ to use storage.');
  const i = Math.floor(Number(msg.i)), all = msg.n === 'all';
  const put = (idx, want) => { // bag -> storage; returns how many moved
    const s = p.inv[idx];
    if (!s) return 0;
    const got = invAdd(p.bank, s.id, Math.max(1, Math.min(s.n, want)), plusOf(s));
    if (got) takeFromSlot(p, idx, got);
    return got;
  };
  if (msg.a === 'in') {
    const s = p.inv[i];
    if (!s) return;
    if (!put(i, all ? s.n : Math.floor(Number(msg.n)) || 1)) sysMsg(p, 'คลังเต็มแล้ว · Storage is full.');
  } else if (msg.a === 'mats') { // every material in one tap
    let n = 0;
    for (let k = p.inv.length - 1; k >= 0; k--) if (ITEMS[p.inv[k].id].type === 'mat') n += put(k, p.inv[k].n);
    sysMsg(p, n ? `📦 ฝากวัตถุดิบ ${n} ชิ้นเข้าคลัง · Stored ${n} materials.` : 'ไม่มีวัตถุดิบให้ฝาก หรือคลังเต็ม · Nothing to store.');
  } else if (msg.a === 'out') {
    const s = p.bank[i];
    if (!s) return;
    const got = invAdd(p.inv, s.id, Math.max(1, Math.min(s.n, all ? s.n : Math.floor(Number(msg.n)) || 1)), plusOf(s));
    if (!got) return sysMsg(p, 'กระเป๋าเต็ม · Your bag is full.');
    s.n -= got;
    if (s.n <= 0) p.bank.splice(i, 1);
  } else return;
  markInv(p);
  sendBank(p);
}
// ---------------------------------------------------------------- rebirth (อาจารย์เคล)
function rebirth(p, npc) {
  if (p.trade || p.dead || p.duel) return;
  if ((p.rb || 0) >= REBIRTH.max) return sysMsg(p, 'คุณจุติครบทุกครั้งแล้ว · You have been reborn as many times as one can.');
  if (p.lvl < rebirthLvl(p.rb)) return sysMsg(p, `ต้องถึง Lv ${rebirthLvl(p.rb)} ก่อนจึงจะจุติได้ · Reach level ${rebirthLvl(p.rb)} first.`);
  const fee = REBIRTH.gold(p.rb || 0);
  if (p.gold < fee) return sysMsg(p, `จุติครั้งที่ ${(p.rb || 0) + 1} ต้องใช้ ${fee.toLocaleString()} gold (มี ${p.gold.toLocaleString()}) · This rebirth costs ${fee.toLocaleString()} gold.`);
  if (fee) addGold(p, -fee, 'rebirth');
  const from = p.lvl;
  p.peak = bestLvl(p); p.rb = (p.rb || 0) + 1;
  p.lvl = 1; p.exp = 0; p.stp = Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  p.sk = {}; p.skVer = (p.skVer || 0) + 1; send(p, { ...jobMsg(p), quiet: 1 });
  const s = stats(p);
  p.hp = s.maxHp; p.mp = s.maxMp;
  audit.add('rebirth', p.key, { amount: p.rb, data: { from } });
  addDia(p, DIAMONDS.rebirth, 'จุติ');
  fx(p.map, { k: 'lvl', id: p.id });
  markInv(p);
  const pct = Math.round(REBIRTH.bonus * p.rb * 100);
  sysMsg(p, `✨ ได้แต้มวิญญาณ 1 แต้ม — ใช้ได้ในหน้า 🧝 Character · EXP ×${catchUp(p)} จนกว่าจะกลับถึง Lv ${p.peak}`);
  sysMsg(p, `🌟 จุติครั้งที่ ${p.rb} สำเร็จ! กลับไปเริ่มที่ Lv 1 พร้อมพลังทุกอย่าง +${pct}% ถาวร อุปกรณ์ สกิล และช่องรูนยังใช้ได้เหมือนเดิม · Reborn! All powers +${pct}% for good.`);
  if (rebirthExpMult(p.rb) < 1) sysMsg(p, `⏳ ตั้งแต่จุติครั้งที่ 5 เลเวลขึ้นช้าลง: ตอนนี้ได้ EXP ${Math.round(rebirthExpMult(p.rb) * 100)}% ของปกติ`);
  herald(`🌟 ${p.name} จุติเป็นครั้งที่ ${p.rb}! · ${p.name} has been reborn (${p.rb})!`, p);
  send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `ชีวิตใหม่เริ่มต้นแล้ว ${p.name} พลังของเจ้าตอนนี้คือ ${100 + pct}% ของปกติ`, opts: [] });
}
// ---------------------------------------------------------------- Ultra Reborn 🐦‍🔥 (after every rebirth is done)
function ultraReborn(p, npc) {
  if (p.trade || p.dead || p.duel) return;
  if ((p.rb || 0) < REBIRTH.max) return sysMsg(p, `🐦‍🔥 ต้องจุติครบ ${REBIRTH.max} ครั้งก่อน · Finish every rebirth first.`);
  if ((p.ur || 0) >= ULTRA.max) return sysMsg(p, '🐦‍🔥 คุณ Ultra Reborn ครบทุกรอบแล้ว');
  if (p.lvl < ULTRA.lvl) return sysMsg(p, `🐦‍🔥 ต้องถึง Lv ${ULTRA.lvl} ก่อน · Reach level ${ULTRA.lvl} first.`);
  const fee = ULTRA.gold(p.ur || 0);
  if (p.gold < fee) return sysMsg(p, `🐦‍🔥 Ultra Reborn รอบที่ ${(p.ur || 0) + 1} ต้องใช้ ${fee.toLocaleString()} gold (มี ${p.gold.toLocaleString()}) · This round costs ${fee.toLocaleString()} gold.`);
  addGold(p, -fee, 'ultra');
  const from = p.lvl;
  p.peak = bestLvl(p); p.ur = (p.ur || 0) + 1;
  p.lvl = 1; p.exp = 0; p.stp = Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  p.sk = {}; p.skVer = (p.skVer || 0) + 1; send(p, { ...jobMsg(p), quiet: 1 });
  const s = stats(p);
  p.hp = s.maxHp; p.mp = s.maxMp;
  audit.add('ultra', p.key, { amount: p.ur, data: { from } });
  addDia(p, ULTRA.dia, 'Ultra Reborn');
  fx(p.map, { k: 'lvl', id: p.id });
  markInv(p); markSave(p);
  const pct = Math.round((REBIRTH.bonus * p.rb + ULTRA.bonus * p.ur) * 100);
  sysMsg(p, `🐦‍🔥 Ultra Reborn รอบที่ ${p.ur} สำเร็จ! กลับไปเริ่มที่ Lv 1 พร้อมพลังทุกอย่าง +${pct}% ถาวร อุปกรณ์ รูน และ Kin ยังใช้ได้เหมือนเดิม · EXP จากนี้ได้ช้าลง ${ULTRA.expDiv} เท่า`);
  herald(`🐦‍🔥 ${p.name} ได้ Ultra Reborn รอบที่ ${p.ur}! · ${p.name} rose from the ashes (${ultraMark(p.ur)})`, p);
  send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `เจ้าลุกขึ้นจากเถ้าถ่านแล้ว ${p.name} พลังของเจ้าตอนนี้คือ ${100 + pct}% ของปกติ เส้นทางจากนี้ยาวไกล แต่ไม่มีใครเดินมาถึงตรงนี้ได้ง่ายๆ`, opts: [] });
}
// ---------------------------------------------------------------- what bosses drop, with the chances as they are right now
function bossInfo(p) {
  const pct = (c) => Math.min(1, c);
  const list = Object.entries(MOBS).filter(([, d]) => d.boss && !d.trial && !d.dungeon).sort((a, b) => a[1].lvl - b[1].lvl).map(([type, d]) => {
    const where = d.world ? WORLD_BOSS.map : [...Object.keys(maps), 'ruins'].find((id) => !maps[id] ? spawnsOf(id).some((sp) => sp.type === type) : !maps[id].instance && !maps[id].isle && spawnsOf(id).some((sp) => sp.type === type));
    const drops = [];
    for (let [id, c] of d.drops || []) {
      if (id.startsWith('@w:')) id = WEAPON_IDS[JOBS[p.job].weapon]?.[id.slice(3)];
      if (ITEMS[id]) drops.push({ id, c: pct(c * (ITEMS[id].grade ? GRADE_INFO[ITEMS[id].grade].drop : 1) * rate('drop')) });
    }
    return { type, name: d.name, lvl: d.lvl, el: d.el, world: d.world ? 1 : 0, map: maps[where]?.name || (where === 'ruins' ? 'Sunken Ruins (ดันเจี้ยน)' : ''), respawn: d.world ? WORLD_BOSS.every : d.respawn || 0,
      drops, relic: d.relic ? { id: d.relic[0], c: pct(d.relic[1] * RELIC_RATE) } : null, stones: '2–4', rune: d.lvl >= 15 ? 2 : 1 };
  });
  send(p, { t: 'bosses', list, exp: rate('exp'), drop: rate('drop') });
}
// spare gear = not enhanced, and either for another job or no better than what is worn in that slot
// would this fresh drop be thrown away anyway? (the player's own auto-sell switches decide)
function isSpareGear(p, it) {
  if (!it || it.type !== 'equip' || isFashion(it) || !it.sell || it.mythic) return false; // mythic set pieces are never junk
  const cur = ITEMS[p.eq[it.slot]];
  return !!((it.wtype && it.wtype !== JOBS[p.job].weapon) || (cur && (it.lvl || 0) <= (cur.lvl || 0) && (it.tier || 0) <= (cur.tier || 0)));
}
function autoSellable(p, id) {
  const it = ITEMS[id];
  if (!it || !it.sell || it.keep) return false;
  if (it.type === 'equip') return !!p.as.gear && isSpareGear(p, it);
  if (it.type === 'mat') return !!p.as.mats && !Object.keys(p.quests).some((q) => QUESTS[q].obj.collect === id);
  return false;
}
function setAutoSell(p, msg) {
  p.as = { gear: !!msg.gear, mats: !!msg.mats };
  markInv(p);
  sysMsg(p, p.as.gear || p.as.mats ? `🧹 ขายอัตโนมัติ: ${[p.as.gear && 'อุปกรณ์ที่ไม่ดีกว่าของที่ใส่', p.as.mats && 'วัตถุดิบจากมอนสเตอร์'].filter(Boolean).join(' + ')} · Auto-sell is on.` : '🧹 ปิดขายอัตโนมัติแล้ว · Auto-sell is off.');
}
// ---------------------------------------------------------------- runes
const runeSlots = (p) => RUNE_SLOT_LVL.filter((l) => effLvl(p) >= l).length;
function runeAct(p, msg) {
  if (p.trade || p.dead) return;
  const slot = Math.floor(Number(msg.slot));
  const back = (s) => { const r = runeOf(s); return invAdd(p.inv, r.id, 1, r.seed); };
  if (msg.a === 'set') {
    const sl = p.inv[Math.floor(Number(msg.i))], r = sl && ITEMS[sl.id].rune;
    if (!r) return;
    if (!(slot >= 0 && slot < runeSlots(p))) return sysMsg(p, `ช่องรูนนี้ยังไม่เปิด (เปิดที่ Lv ${RUNE_SLOT_LVL.join(' / ')}) · That rune slot is still locked.`);
    if (p.runes.some((s, i) => i !== slot && s && runeOf(s).k === r.k)) return sysMsg(p, 'ใส่รูนชนิดเดียวกันซ้ำไม่ได้ · You already use a rune of that kind.');
    const old = p.runes[slot], id = sl.id, had = sl.p || 0, seed = had || (r.lv >= 2 ? runeSeed() : 0); // an old rune gets its extra lines the first time it is set
    takeFromSlot(p, p.inv.indexOf(sl), 1);
    if (old && !back(old)) { invAdd(p.inv, id, 1, had); return sysMsg(p, 'กระเป๋าเต็ม'); }
    p.runes[slot] = seed ? `${id}:${seed}` : id;
    sysMsg(p, `🔮 ใส่ ${ITEMS[id].name} แล้ว · Rune set.`);
  } else if (msg.a === 'off') {
    const old = p.runes[slot];
    if (!old) return;
    if (!back(old)) return sysMsg(p, 'กระเป๋าเต็ม');
    p.runes[slot] = null;
  } else if (msg.a === 'grind') { // a rune in the bag becomes Rune Dust
    const i = Math.floor(Number(msg.i)), sl = p.inv[i], r = sl && ITEMS[sl.id].rune;
    if (!r) return;
    const n = Math.max(1, Math.min(sl.n, msg.n === 'all' ? sl.n : Math.floor(Number(msg.n)) || 1)), dust = RUNE_DUST.grind[r.lv] * n, id = sl.id, seed = sl.p || 0;
    takeFromSlot(p, i, n);
    if (!addItem(p, 'rune_dust', dust, 0, null)) { invAdd(p.inv, id, n, seed); return sysMsg(p, 'กระเป๋าเต็ม'); }
    audit.add('item', p.key, { item: id, amount: -n, data: { src: 'rune_grind', dust } });
    sysMsg(p, `✨ ย่อย ${ITEMS[id].name} ×${n} ได้ผงรูน ${dust} · Ground into ${dust} Rune Dust.`);
  } else if (msg.a === 'reroll') { // new extra lines for a set rune (slot) or one in the bag (i)
    const inBag = msg.i != null, sl = inBag ? p.inv[Math.floor(Number(msg.i))] : null, r = inBag ? (sl && ITEMS[sl.id].rune ? { ...ITEMS[sl.id].rune, id: sl.id } : null) : runeOf(p.runes[slot]);
    if (!r || r.lv < 2) return;
    if (inBag && sl.n > 1) return sysMsg(p, 'รูนกองนี้ยังไม่มีออฟรอง ใส่หนึ่งครั้งก่อน · Set this rune once first.');
    const cost = RUNE_DUST.reroll[r.lv];
    if (!takeItem(p, 'rune_dust', cost)) return sysMsg(p, `ต้องใช้ผงรูน ${cost} · You need ${cost} Rune Dust.`);
    const seed = runeSeed();
    if (inBag) sl.p = seed; else p.runes[slot] = `${r.id}:${seed}`;
    audit.add('item', p.key, { item: r.id, amount: 0, data: { src: 'rune_reroll', dust: cost } });
    sysMsg(p, `🔮 ออฟรองใหม่: ${runeSubs(r.lv, seed).map(subText).join(' · ')}`);
    send(p, { t: 'runed', id: r.id });
  } else if (msg.a === 'cache') { // Rune Dust buys a Rune Cache
    if (countItem(p, 'rune_dust') < RUNE_DUST.cache) return sysMsg(p, `ต้องใช้ผงรูน ${RUNE_DUST.cache} · You need ${RUNE_DUST.cache} Rune Dust.`);
    takeItem(p, 'rune_dust', RUNE_DUST.cache);
    if (!addItem(p, 'rune_cache', 1, 0, 'rune_dust')) { addItem(p, 'rune_dust', RUNE_DUST.cache, 0, null); return sysMsg(p, 'กระเป๋าเต็ม · Your bag is full.'); }
    sysMsg(p, '🎁 แลกผงรูนเป็น Rune Cache แล้ว · Traded dust for a Rune Cache.');
  } else return;
  clampVitals(p); markInv(p);
}

function junkSlots(p) {
  const wt = JOBS[p.job].weapon, out = [];
  p.inv.forEach((sl, i) => {
    const it = ITEMS[sl.id];
    if (!it || it.type !== 'equip' || isFashion(it) || plusOf(sl) || !it.sell) return;
    const cur = ITEMS[p.eq[it.slot]];
    if ((it.wtype && it.wtype !== wt) || (cur && (it.lvl || 0) <= (cur.lvl || 0) && (it.tier || 0) <= (cur.tier || 0))) out.push(i);
  });
  return out;
}
// several bag slots at once: sell them all (in town or at a shop) or throw them all away
function bulkAct(p, msg) {
  if (p.trade || p.dead || !Array.isArray(msg.list)) return;
  const sellIt = msg.a === 'sell';
  if (!sellIt && msg.a !== 'discard') return;
  if (sellIt && !shopNpc(p) && !maps[p.map].safe) return sysMsg(p, 'ขายของได้เฉพาะในเมืองหรือที่ร้านค้า · You can only sell in town or at a shop.');
  const idx = [...new Set(msg.list.slice(0, 200).map((v) => Math.floor(Number(v))))].filter((i) => p.inv[i] && (!sellIt || ITEMS[p.inv[i].id].sell)).sort((a, b) => b - a);
  if (!idx.length) return sysMsg(p, sellIt ? 'ของที่เลือกขายไม่ได้ · Nothing chosen can be sold.' : 'ยังไม่ได้เลือกของ · Nothing chosen.');
  let gold = 0, count = 0;
  for (const i of idx) {
    const sl = p.inv[i], it = ITEMS[sl.id];
    if (sellIt) gold += it.sell * sl.n;
    else if (notable(sl.id)) audit.add('discard', p.key, { item: sl.id, amount: -sl.n, data: sl.p ? { p: sl.p } : {} });
    count += sl.n; p.inv.splice(i, 1);
  }
  if (sellIt) { addGold(p, gold, 'npc_sell', '', { n: count, bulk: idx.length }); sysMsg(p, `ขายของ ${idx.length} ช่อง (${count} ชิ้น) ได้ ${gold} gold · Sold ${idx.length} slots for ${gold} gold.`); }
  else sysMsg(p, `ทิ้งของ ${idx.length} ช่อง (${count} ชิ้น) แล้ว · Threw away ${idx.length} slots.`);
  markInv(p); markSave(p);
}
function sellJunk(p, dry) {
  if (!shopNpc(p) && !maps[p.map].safe) return sysMsg(p, 'ขายของได้เฉพาะในเมืองหรือที่ร้านค้า · You can only sell in town or at a shop.');
  const idx = junkSlots(p);
  const gold = idx.reduce((a, i) => a + ITEMS[p.inv[i].id].sell, 0);
  if (dry || !idx.length) return send(p, { t: 'junk', n: idx.length, gold, names: idx.slice(0, 12).map((i) => ITEMS[p.inv[i].id].name) });
  for (const i of idx.reverse()) p.inv.splice(i, 1);
  addGold(p, gold, 'npc_sell', '', { n: idx.length, junk: 1 });
  markInv(p);
  sysMsg(p, `🧹 ขายอุปกรณ์ซ้ำ ${idx.length} ชิ้น ได้ ${gold} gold · Sold ${idx.length} spare gear for ${gold} gold.`);
  send(p, { t: 'junk', n: 0, gold: 0, names: [], sold: idx.length });
}

function hurtPlayer(p, dmg, srcName) {
  if (p.dead) return;
  if (p.god && isGm(p)) return; // GM test mode: takes no damage
  // a Soul Linked partner absorbs part of the damage
  const l = p.linkedBy && players.get(p.linkedBy);
  if (l) {
    const share = Math.round(dmg * 0.25);
    dmg -= share; l.hp -= share;
    if (l.hp < 1) { l.hp = 1; breakLink(l, 'วิญญาณของคุณถูกดีดออก — Soul Link ขาดแล้ว!'); }
  }
  const art = superArt(p);
  if (art?.absorb) dmg = Math.max(1, Math.round(dmg * (1 - art.absorb))); // Super Art Guardian: the Kin takes part of the blow
  p.hp -= dmg; p.combatT = 4;
  fx(p.map, { k: 'dmg', x: r1(p.x), y: r1(p.y), v: dmg, to: 'p', id: p.id });
  if (p.hp <= 0 && art?.revive && !p.duel && clock() >= (p.phoenixT || 0)) { // Super Art Phoenix
    p.phoenixT = clock() + art.every;
    p.hp = Math.round(stats(p).maxHp * art.revive);
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: p.hp });
    fx(p.map, { k: 'word', x: r1(p.x), y: r1(p.y), text: '🔥 ฟีนิกซ์ชุบชีวิต!', col: '#ffb45a' });
    sysMsg(p, `🔥 Super Kin ฟีนิกซ์ชุบชีวิตคุณ! ใช้ได้อีกครั้งใน ${Math.round(art.every / 60)} นาที · Phoenix revived you.`);
  }
  const kd = p.hp <= 0 && !p.duel && p.kin?.out && !p.link ? RARE_KINS[p.kin.type] : null;
  if (kd?.guard && clock() >= (p.angelT || 0)) { // a guardian Kin saves its owner: Seraph at full HP, Ember Phoenix at half, น้องอ้วน at 20%
    p.angelT = clock() + Math.round(kd.guard / starMult(p.kin.st));
    p.hp = Math.max(1, Math.round(stats(p).maxHp * (kd.guardHp || 1)));
    p.kin.x = p.x; p.kin.y = p.y; // it jumps onto its owner
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: p.hp });
    fx(p.map, { k: 'ksave', id: p.id });
    fx(p.map, { k: 'word', x: r1(p.x), y: r1(p.y), text: kd.guardWord || '👼 เซราฟชุบชีวิต!', col: '#fff6c0' });
    sysMsg(p, `${kd.th} ช่วยชีวิตคุณไว้${kd.guardHp ? ` (HP ${Math.round(kd.guardHp * 100)}%)` : 'ด้วย HP เต็ม'}! ใช้ได้อีกครั้งใน ${Math.round((p.angelT - clock()) / 60 * 10) / 10} นาที · ${kd.name} revived you`);
  }
  const guard = relicFx(p.eq).guard;
  if (p.hp <= 0 && guard && clock() >= (p.guardT || 0)) {
    p.guardT = clock() + guard;
    p.hp = Math.round(stats(p).maxHp * 0.3);
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: p.hp });
    sysMsg(p, `💎 ${ITEMS[p.eq.relic].name} ช่วยชีวิตคุณไว้! ใช้ได้อีกครั้งใน ${Math.round(guard / 60)} นาที · saved you from a fatal blow!`);
  }
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.path = []; p.target = null; p.act = null; stopGather(p);
    if (p.linkedBy) breakLink(players.get(p.linkedBy), 'ร่างที่คุณสิงล้มลง — Soul Link ขาดแล้ว');
    if (p.duel) endDuel(p, null, `${p.name} ถูก ${srcName} ล้ม`);
    if (maps[p.map]?.training) sysMsg(p, `คุณถูก ${srcName} ล้ม — ในลานประลองไม่เสียอะไร กดฟื้นเพื่อสู้ต่อ · No loss in the Training Grounds.`);
    else if (maps[p.map]?.eb) { sysMsg(p, `คุณถูก ${srcName} ล้ม — ที่นี่ไม่เสีย EXP · No EXP lost here.`); eternalEnd(maps[p.map], 'dead'); }
    else if (maps[p.map]?.tw) { sysMsg(p, `คุณถูก ${srcName} ล้ม — ในหอคอยไม่เสีย EXP · No EXP lost in the Spire.`); towerEnd(maps[p.map], 'dead'); }
    else {
      p.exp = Math.max(0, p.exp - Math.floor(expToNext(p.lvl) * 0.05));
      sysMsg(p, `คุณถูก ${srcName} ล้ม เสีย EXP ไปเล็กน้อย`);
    }
    for (const m of mobs.values()) if (m.target === p.id) m.target = null;
    markSave(p);
  }
}

function useSkill(p, i) {
  const sk = pSkills(p)[i];
  if (!sk || p.dead || !skillUnlocked(p, sk) || p.skillCds[i] > 0 || p.mp < sk.mp) return;
  if (dollOf(p)) return sysMsg(p, 'ใช้สกิลไม่ได้ขณะอยู่ในร่าง Doll');
  const s = stats(p);
  const t = clock();
  const pay = () => {
    const echo = passiveFx(p).echo || 0;
    if (echo && Math.random() < echo) fx(p.map, { k: 'word', x: r1(p.x), y: r1(p.y), text: '🔁 Echo', col: '#9fe0ff' }); else p.mp -= sk.mp;
    p.skillCds[i] = sk.cd * (1 - Math.min(0.5, (superArt(p)?.cdr || 0) + (kinAura(p).cdr || 0))); p.combatT = 4; stopGather(p);
  };
  const near = (r) => [...players.values()].filter((o) => o.map === p.map && !o.link && dist(o, p) <= r);
  if (sk.kind === 'heal') {
    pay();
    for (const o of near(sk.radius)) {
      if (o.dead) continue;
      const os = stats(o), amt = Math.round(os.maxHp * sk.pct * s.power);
      o.hp = Math.min(os.maxHp, o.hp + amt);
      fx(p.map, { k: 'heal', x: r1(o.x), y: r1(o.y), v: amt });
    }
    fx(p.map, { k: 'skill', s: sk.id, id: p.id });
    return;
  }
  if (sk.kind === 'revive') {
    const fallen = near(sk.radius).filter((o) => o.dead);
    if (!fallen.length) return sysMsg(p, 'ไม่มีเพื่อนที่ล้มอยู่ใกล้ๆ');
    pay();
    for (const o of fallen) {
      const os = stats(o);
      o.dead = false; o.hp = Math.round(os.maxHp * 0.5); o.mp = Math.round(os.maxMp * 0.3);
      fx(p.map, { k: 'heal', x: r1(o.x), y: r1(o.y), v: o.hp });
      sysMsg(o, `${p.name} ชุบชีวิตคุณแล้ว!`);
    }
    fx(p.map, { k: 'skill', s: sk.id, id: p.id });
    return;
  }
  if (sk.kind === 'buff' || sk.kind === 'pbuff') {
    pay();
    const targets = sk.kind === 'buff' ? [p] : near(sk.radius).filter((o) => !o.dead);
    for (const o of targets) {
      o.buffs[sk.id] = { mod: sk.buff, until: t + sk.dur, name: sk.name };
      if (o !== p) sysMsg(o, `${p.name} ร่าย ${sk.name} ให้คุณ!`);
    }
    fx(p.map, { k: 'skill', s: sk.id, id: p.id });
    return;
  }
  if (sk.kind === 'aoeSelf') {
    const hit = [...mobs.values()].filter((o) => o.map === p.map && dist(o, p) <= sk.radius);
    pay();
    fx(p.map, { k: 'skill', s: sk.id, id: p.id, tx: r1(p.x), ty: r1(p.y) });
    for (const o of hit) if (mobs.has(o.id)) damageMob(p, o, sk.mult, { atk: s.atk, slow: sk.slow, slowDur: sk.slowDur, skill: true });
    const foe = duelFoe(p);
    if (foe && dist(foe, p) <= sk.radius) damageDuel(p, foe, sk.mult, { skill: true });
    if (sk.healSelf && !p.dead) {
      const amt = Math.round(s.maxHp * sk.healSelf);
      p.hp = Math.min(s.maxHp, p.hp + amt);
      fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
    }
    return;
  }
  const foe = p.target && p.target[0] === 'p' ? duelFoe(p) : null;
  if (foe) {
    if (dist(p, foe) > s.range + 0.4) return sysMsg(p, 'เป้าหมายอยู่ไกลเกินไป');
    pay();
    p.atkCd = Math.max(p.atkCd, 0.4);
    fx(p.map, { k: 'skill', s: sk.id, id: p.id, tx: r1(foe.x), ty: r1(foe.y) });
    const hits = sk.kind === 'hit' ? sk.hits : 1;
    for (let h = 0; h < hits && p.duel; h++) damageDuel(p, foe, sk.mult, { skill: true });
    return;
  }
  let m = mobs.get(p.target);
  if (!m || m.map !== p.map || dist(p, m) > s.range + 0.4) {
    // no usable target: take the nearest monster in reach, otherwise swing at the air
    let best = null, bd = s.range + 0.4;
    for (const o of mobs.values()) { if (o.map !== p.map) continue; const d = dist(p, o); if (d <= bd) { bd = d; best = o; } }
    if (!best) {
      if (p.whiffCd > 0) return;
      p.whiffCd = 0.45; // free, but not spammable; no MP and no cooldown are spent
      const reach = Math.min(s.range, 3);
      let fx_ = p.dir >= 0 ? 0.7 : -0.7, fy_ = -fx_; // straight ahead on screen
      if (p.step) { const l = Math.hypot(p.step.dx, p.step.dy) || 1; fx_ = p.step.dx / l; fy_ = p.step.dy / l; }
      fx(p.map, { k: 'skill', s: sk.id, id: p.id, w: 1, tx: r1(p.x + fx_ * reach), ty: r1(p.y + fy_ * reach) });
      return;
    }
    m = best; p.target = m.id;
  }
  pay();
  p.atkCd = Math.max(p.atkCd, 0.4);
  fx(p.map, { k: 'skill', s: sk.id, id: p.id, tx: r1(m.x), ty: r1(m.y) });
  if (sk.kind === 'hit') {
    for (let h = 0; h < sk.hits && mobs.has(m.id); h++) damageMob(p, m, sk.mult, { atk: s.atk, slow: sk.slow, slowDur: sk.slowDur, skill: true });
  } else if (sk.kind === 'aoe') {
    const cx = m.x, cy = m.y;
    for (const o of [...mobs.values()]) {
      if (o.map === p.map && Math.hypot(o.x - cx, o.y - cy) <= sk.radius && mobs.has(o.id)) {
        damageMob(p, o, o === m ? sk.mult : sk.mult * 0.7, { atk: s.atk, slow: sk.slow, slowDur: sk.slowDur, skill: true });
      }
    }
  } else if (sk.kind === 'chain') {
    const hit = [m];
    let cur = m;
    for (let j = 0; j < sk.jumps; j++) {
      let best = null, bd = 4;
      for (const o of mobs.values()) {
        if (o.map !== p.map || hit.includes(o)) continue;
        const d = dist(o, cur);
        if (d < bd) { bd = d; best = o; }
      }
      if (!best) break;
      hit.push(best); cur = best;
    }
    fx(p.map, { k: 'chain', pts: hit.map((o) => [r1(o.x), r1(o.y)]), id: p.id });
    hit.forEach((o, j) => { if (mobs.has(o.id)) damageMob(p, o, sk.mult * Math.pow(0.8, j), { atk: s.atk, skill: true }); });
  }
}

// ---------------------------------------------------------------- items
const invFull = (p) => p.inv.length >= bagCap(p);
function useItem(p, i) {
  const slot = p.inv[i];
  if (!slot || p.dead || p.link) return;
  const it = ITEMS[slot.id];
  if (it.type === 'equip') return equip(p, i);
  if (it.type !== 'use') return;
  const s = stats(p);
  const u = it.use;
  if (u.seal) return capture(p, i);
  if (u.kin) {
    if (!kinRoom(p)) return sysMsg(p, `Kin เต็มแล้ว ปล่อยบางตัวก่อน · Your Kin box is full (${KIN_BOX + 1}).`);
    const types = Object.keys(KINS).filter((k) => !KINS[k].mob && !KINS[k].rare);
    const type = types[Math.floor(Math.random() * types.length)];
    takeFromSlot(p, i);
    giveKin(p, newKin(type, p));
    fx(p.map, { k: 'hatch', id: p.id });
    broadcast({ t: 'chat', sys: true, text: `🥚 ไข่ของ ${p.name} ฟักออกมาเป็น ${KINS[type].name}!` });
    markSave(p);
    return;
  }
  if (u.kinExp) {
    if (!p.kin) return sysMsg(p, 'ต้องมี Kin ก่อนถึงจะให้ขนมได้');
    if (!p.kin.out) return sysMsg(p, 'เรียก Kin ออกมาก่อน');
    if (p.kin.lvl >= KIN_MAX) return sysMsg(p, `Kin โตเต็มที่แล้ว (Lv ${KIN_MAX}) ให้ขนมเพิ่มไม่ได้ · Your Kin is fully grown.`);
    takeFromSlot(p, i);
    gainKinExp(p, kinExpToNext(p.kin.lvl) * treatShare(p.kin.lvl));
    fx(p.map, { k: 'hatch', id: p.id });
    return;
  }
  if (u.home) {
    if (p.trade) return;
    takeFromSlot(p, i);
    fx(p.map, { k: 'puff2', x: r1(p.x), y: r1(p.y) });
    enterMap(p, 'town');
    return;
  }
  if (u.ticket === 'sr') { // day-7 login prize: a free Astral Kin call, SR or better
    if (p.dead || p.trade || p.link) return;
    takeFromSlot(p, i);
    gacha(p, 1, true);
    return;
  }
  if (u.cache === 'rune') {
    if (invFull(p)) return sysMsg(p, 'กระเป๋าเต็ม · Your bag is full.');
    takeFromSlot(p, i);
    const l = pickStar(RUNE_STAR_CACHE), kinds = Object.keys(RUNE_KINDS), id = `rune_${kinds[randi(0, kinds.length - 1)]}_${l}`;
    giveOrDrop(p, id, 1, 'cache');
    sysMsg(p, `🎁 เปิด Rune Cache ได้ ${ITEMS[id].icon} ${ITEMS[id].name}!`);
    if (l >= 5) broadcast({ t: 'chat', sys: true, text: `🔮 ${p.name} เปิด Rune Cache ได้รูนหายาก ${ITEMS[id].name}!` });
    return;
  }
  if (u.doll) {
    takeFromSlot(p, i);
    p.doll = { type: u.doll, until: clock() + DOLL_TIME };
    p.target = null;
    fx(p.map, { k: 'puff2', x: r1(p.x), y: r1(p.y) });
    sysMsg(p, `คุณแปลงร่างเป็น ${MOBS[u.doll].name}! (พิมพ์ /undoll หรือแตะไอคอนบัฟเพื่อคืนร่าง)`);
    return;
  }
  if (u.vendor) {
    if (p.map !== 'town') return sysMsg(p, 'ตั้ง Shop Puppet ได้ใน Brightwell Village');
    if (vendors.has(p.key)) return sysMsg(p, 'คุณมีแผงร้านอยู่แล้ว ปิดร้านก่อน');
    const err = vendorSpotError(p);
    if (err) return sysMsg(p, err);
    send(p, { t: 'vsetup' });
    return;
  }
  if (p.potCd > 0) return;
  const needHp = u.hp && p.hp < s.maxHp, needMp = u.mp && p.mp < s.maxMp;
  if (!needHp && !needMp) return;
  takeFromSlot(p, i);
  p.potCd = POTION_CD;
  if (u.hp) {
    const amt = Math.round(s.maxHp * u.hp);
    p.hp = Math.min(s.maxHp, p.hp + amt);
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
  }
  if (u.mp) {
    const amt = Math.round(s.maxMp * u.mp);
    p.mp = Math.min(s.maxMp, p.mp + amt);
    fx(p.map, { k: 'mana', x: r1(p.x), y: r1(p.y), v: amt });
  }
}
const cleanStar = (v) => Math.max(1, Math.min(STAR_MAX, Math.floor(Number(v)) || 1));
// ---------------------------------------------------------------- diamond gacha: calls one of the 20 Astral Kin
// this week's featured SSR: it changes every Monday (UTC) and walks through every SSR in turn
const GACHA_SSR = Object.keys(RARE_KINS).filter((id) => RARE_KINS[id].rare === 'SSR' && !RARE_KINS[id].gift);
const gachaWeek = () => Math.floor((Date.now() / 86400000 + 3) / 7);
const gachaUp = () => GACHA_SSR[gachaWeek() % GACHA_SSR.length];
const gachaUpLeft = () => Math.max(0, Math.round((gachaWeek() + 1) * 7 * 86400 - 3 * 86400 - Date.now() / 1000)); // seconds until it changes
let gachaWeekTold = gachaWeek();
setInterval(() => {
  if (gachaWeek() === gachaWeekTold) return;
  gachaWeekTold = gachaWeek();
  const up = RARE_KINS[gachaUp()];
  herald(`⭐ Astral Kin เรตอัพสัปดาห์นี้: ${up.th} (${up.name}) · อันดับหอคอยไร้สิ้นสุดเริ่มนับใหม่แล้ว!`);
}, 600000).unref();
function gachaRoll(p, atLeastSR) {
  p.pity = (p.pity || 0) + 1;
  const r = Math.random();
  const { UR, SSR, SR } = GACHA.rates;
  let grade = r < UR ? 'UR' : p.pity >= GACHA.pity || r < UR + SSR ? 'SSR' : r < UR + SSR + SR || atLeastSR ? 'SR' : 'R';
  if (grade === 'SSR' || grade === 'UR') p.pity = 0;
  if (grade === 'SSR' && Math.random() < GACHA.rateUp) return gachaUp();
  const pool = Object.keys(RARE_KINS).filter((id) => RARE_KINS[id].rare === grade && !RARE_KINS[id].gift); // gift Kin (น้องอ้วน) never come from a call
  return pool[randi(0, pool.length - 1)];
}
// hand out one Astral Kin: a new one, one more star, or Astral Shards when it already has every star
function gachaGive(p, type, how = 'gacha') {
  const def = RARE_KINS[type];
  const own = p.kin?.type === type ? p.kin : p.kins.find((k) => k.type === type);
  const r = { type, g: def.rare };
  if (!own) { giveKin(p, { ...newKin(type, p), st: 1, map: p.map }); r.new = 1; r.st = 1; }
  else if ((own.st || 1) < STAR_MAX) { own.st = (own.st || 1) + 1; r.st = own.st; }
  else { r.st = STAR_MAX; r.sh = KIN_AWAKEN.shards[def.rare]; addItem(p, 'astral_shard', r.sh, 0, 'gacha'); }
  audit.add(how, p.key, { item: type, amount: r.st, data: { g: def.rare, ...(r.sh ? { shards: r.sh } : {}) } });
  return r;
}
function gacha(p, n, ticket = false) {
  if (p.dead || p.trade || p.link) return;
  const cost = ticket ? 0 : n === 10 ? GACHA.cost10 : GACHA.cost;
  if ((p.dia || 0) < cost) return sysMsg(p, `💎 เพชรไม่พอ ต้องใช้ ${cost} (มี ${p.dia || 0}) · Not enough diamonds.`);
  if (cost) addDia(p, -cost, 'gacha');
  const res = [];
  let good = false;
  for (let i = 0; i < n; i++) {
    const type = gachaRoll(p, ticket || (n === 10 && i === 9 && !good)), def = RARE_KINS[type];
    if (def.rare !== 'R') good = true;
    res.push(gachaGive(p, type));
    if (def.rare === 'SSR') herald(`🌠 ${p.name} อัญเชิญ Astral Kin ระดับ SSR: ${def.th} (${def.name})! · called an SSR Astral Kin!`, p);
    if (def.rare === 'UR') herald(`🌈✨ ${p.name} อัญเชิญ Kin ระดับ UR: ${def.th} (${def.name})! โอกาส 0.07%! · called a UR Kin!`, p);
  }
  p.gpt = (p.gpt || 0) + n; // one point for each call; GACHA.points of them buy an SSR of your choice
  p.kDirty = true; p.cpT = undefined; markSave(p); markInv(p);
  questEvent(p, 'gacha');
  send(p, { t: 'gacha', res, dia: p.dia, pity: p.pity, gpt: p.gpt, ...(ticket ? { ticket: 1 } : {}) });
}
// trade call points for one SSR of your choice
function gachaPick(p, id) {
  if (p.dead || p.trade || p.link) return;
  if (!GACHA_SSR.includes(id)) return;
  if ((p.gpt || 0) < GACHA.points) return sysMsg(p, `แต้มอัญเชิญไม่พอ ต้องใช้ ${GACHA.points} แต้ม (มี ${p.gpt || 0}) · Not enough call points.`);
  p.gpt -= GACHA.points;
  const r = gachaGive(p, id, 'gacha-pick'), def = RARE_KINS[id];
  sysMsg(p, `🌠 แลก ${GACHA.points} แต้ม ได้ ${def.th} (${def.name}) ${r.new ? 'ตัวใหม่!' : r.sh ? `ครบ 5 ดาวแล้ว ได้ Astral Shard ×${r.sh}` : `ดาวเพิ่มเป็น ${r.st}★`} · Traded points for an SSR.`);
  p.kDirty = true; p.cpT = undefined; markSave(p); markInv(p);
  send(p, { t: 'gacha', res: [r], dia: p.dia, pity: p.pity, gpt: p.gpt, pick: 1 });
}
// ---- Kin Keeper (ผู้ดูแล Kin มายะ): the gift Kin, Kin rebirth and Astral awakening
const kinLabel = (k) => `${KINS[k.type].th || KINS[k.type].name}`;
function kinKeeperGift(p) {
  if (p.kgift || effLvl(p) < KIN_REBIRTH.npcLvl) return false;
  p.kgift = 1;
  giveKin(p, { ...newKin('nong_uan', p), st: 1, map: p.map });
  fx(p.map, { k: 'hatch', id: p.id });
  p.kDirty = true; markSave(p);
  audit.add('kin-gift', p.key, { item: 'nong_uan' });
  return true;
}
// the Gold Exchange keeps count of this week's buys on the character
function goldShopState(p) {
  const wk = gachaWeek();
  if (!p.gs || p.gs.wk !== wk) p.gs = { wk, n: {} };
  return p.gs;
}
function goldShop(p, npc) {
  const g = goldShopState(p);
  const opts = GOLD_SHOP.rows.map(([id, price, n, cap]) => ({ k: 'gsh:' + id, label: `${ITEMS[id].icon} ${ITEMS[id].name}${n > 1 ? ' ×' + n : ''} — ${price.toLocaleString()} gold (${g.n[id] || 0}/${cap})` }));
  send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `🏛️ ห้องแลกทองคำ สำหรับนักผจญภัย Lv ${GOLD_SHOP.lvl} ขึ้นไป · คุณมี ${p.gold.toLocaleString()} gold\nของแต่ละอย่างซื้อได้จำกัดต่อสัปดาห์ (ตัวเลขในวงเล็บ = ซื้อแล้ว/สัปดาห์นี้)`, opts });
}
function kinRebirth(p, npc) {
  const k = p.kin, say = (text, opts = []) => send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts });
  if (!k) return say('พา Kin ที่อยากจุติออกมาเป็นตัวหลักก่อนนะ · Make the Kin you want reborn your active Kin first.');
  const n = k.rb || 0;
  if (n >= KIN_REBIRTH.max) return say(`${kinLabel(k)} จุติครบ ${KIN_REBIRTH.max} ครั้งแล้ว เก่งที่สุดเท่าที่จะเป็นได้แล้วจ้ะ · Already reborn ${KIN_REBIRTH.max} times.`);
  if (k.lvl < KIN_MAX) return say(`${kinLabel(k)} ยัง Lv ${k.lvl} ต้องโตเต็มที่ถึง Lv ${KIN_MAX} ก่อนจึงจุติได้ · Your Kin must reach level ${KIN_MAX} first.`);
  const treats = KIN_REBIRTH.treats(n), gold = KIN_REBIRTH.gold(n);
  if (countItem(p, 'kin_treat') < treats || p.gold < gold) return say(`จุติครั้งที่ ${n + 1} ต้องใช้ Kin Treat ×${treats} (มี ${countItem(p, 'kin_treat')}) และ ${gold.toLocaleString()} gold (มี ${p.gold.toLocaleString()}) · Not enough treats or gold.`);
  takeItem(p, 'kin_treat', treats); addGold(p, -gold, 'kin_rebirth');
  k.rb = n + 1; k.lvl = 1; k.exp = 0;
  delete p.buffs.kin;
  fx(p.map, { k: 'hatch', id: p.id });
  fx(p.map, { k: 'word', x: r1(p.x), y: r1(p.y), text: `✦ Kin จุติครั้งที่ ${k.rb}!`, col: '#ffe9a0' });
  audit.add('kin-rebirth', p.key, { item: k.type, amount: k.rb });
  p.kDirty = true; p.cpT = undefined; markSave(p); markInv(p);
  return say(`✦ ${kinLabel(k)} จุติครั้งที่ ${k.rb} แล้ว! กลับเป็น Lv 1 พร้อมพลังถาวร +${Math.round(KIN_REBIRTH.bonus * 100 * k.rb)}% (โจมตี ออร่า และเวท) · Reborn! Back to level 1 with +${Math.round(KIN_REBIRTH.bonus * 100 * k.rb)}% power for good.`);
}
function kinAstral(p, npc) {
  const k = p.kin, say = (text, opts = []) => send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts });
  const def = k && RARE_KINS[k.type];
  if (!def) return say('ปลุกพลังได้เฉพาะ Astral Kin ที่เป็นตัวหลักอยู่ · Only your active Astral Kin can be awakened.');
  const n = k.aw || 0, cost = KIN_AWAKEN.cost[def.rare] * (n + 1), have = countItem(p, 'astral_shard');
  if (n >= KIN_AWAKEN.max) return say(`${kinLabel(k)} ปลุกพลังครบ ${KIN_AWAKEN.max} ขั้นแล้ว · Fully awakened.`);
  if (have < cost) return say(`ปลุกพลังขั้นที่ ${n + 1} ของ ${kinLabel(k)} ต้องใช้ Astral Shard ×${cost} (มี ${have}) — Astral Shard ได้จากการอัญเชิญ Astral Kin ที่มีครบ 5 ดาวแล้ว · Not enough Astral Shards.`);
  takeItem(p, 'astral_shard', cost);
  k.aw = n + 1;
  delete p.buffs.kin;
  fx(p.map, { k: 'hatch', id: p.id });
  audit.add('kin-astral', p.key, { item: k.type, amount: k.aw });
  p.kDirty = true; p.cpT = undefined; markSave(p); markInv(p);
  return say(`✴️ ${kinLabel(k)} ปลุกพลังขั้นที่ ${k.aw} แล้ว! ออร่าและเวทแรงขึ้น +${Math.round(KIN_AWAKEN.bonus * 100 * k.aw)}% · Awakened: aura and magic +${Math.round(KIN_AWAKEN.bonus * 100 * k.aw)}%.`);
}
// the magic an Astral Kin casts on its owner
function kinSpell(p, k, def, s) {
  const sp = def.spell, m = kinPower(k);
  k.spCd = sp.cd;
  if (sp.mod) {
    const mod = {};
    for (const [key, v] of Object.entries(sp.mod)) mod[key] = v >= 1 ? 1 + (v - 1) * m : Math.max(0.5, 1 - (1 - v) * m);
    p.buffs.kin = { mod, until: clock() + sp.dur, name: `${sp.th} · ${sp.name}` };
  }
  if (sp.heal && !p.duel) {
    const amt = Math.round(s.maxHp * sp.heal * m);
    p.hp = Math.min(s.maxHp, p.hp + amt);
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
  }
  if (sp.mp) {
    const amt = Math.round(s.maxMp * sp.mp * m);
    p.mp = Math.min(s.maxMp, p.mp + amt);
    fx(p.map, { k: 'mana', x: r1(p.x), y: r1(p.y), v: amt });
  }
  if (sp.party && !p.duel) { // UR Seraph: heals every party member close by too
    for (const o of partyMembers(p)) {
      if (o === p || o.dead || o.map !== p.map || dist(o, p) > sp.party) continue;
      const os = stats(o), amt = Math.round(os.maxHp * sp.heal * m);
      o.hp = Math.min(os.maxHp, o.hp + amt);
      fx(o.map, { k: 'heal', x: r1(o.x), y: r1(o.y), v: amt });
    }
  }
  if (sp.stop) { // UR Chrono Wyrm: monsters around stand still (bosses for half as long)
    const t = clock();
    for (const mo of mobs.values()) {
      if (mo.map !== p.map || mo.hp <= 0 || dist(mo, p) > sp.stop.radius) continue;
      const md = mo.def || MOBS[mo.type];
      mo.frozenUntil = t + sp.stop.dur * (md.boss || md.world ? 0.5 : 1);
    }
    fx(p.map, { k: 'word', x: r1(p.x), y: r1(p.y), text: sp.word || '⏳ หยุดเวลา!', col: '#9ff3ff' });
  }
  if (sp.reset) p.skillCds = p.skillCds.map(() => 0);
  if (sp.nuke) { // UR Abyss Leviathan: hits every monster around, swallows the weak ones whole (not bosses)
    for (const mo of [...mobs.values()]) {
      if (mo.map !== p.map || mo.hp <= 0 || dist(mo, p) > sp.nuke.radius || (mo.owner && mo.owner !== p.id)) continue;
      const md = mo.def || MOBS[mo.type];
      damageMob(p, mo, sp.nuke.mult * m, { kin: true });
      if (mo.hp > 0 && !md.boss && !md.world && mo.hp < mo.maxHp * sp.nuke.exec) {
        fx(mo.map, { k: 'word', x: r1(mo.x), y: r1(mo.y), text: '🌊 กลืนกิน!', col: '#b49aff' });
        mo.hp = 0; killMob(p, mo);
      }
    }
  }
  fx(p.map, { k: 'kspell', id: p.id });
}
function newKin(type, p) {
  return { type, lvl: 1, exp: 0, out: true, evo: false, ai: { ...KIN_AI_DEFAULT }, x: p.x - 0.6, y: p.y + 0.6, cd: 0, skCd: 0, healCd: 0, dir: 1, target: null };
}

function equip(p, i) {
  const slot = p.inv[i];
  const it = slot && ITEMS[slot.id];
  if (!it || it.type !== 'equip') return;
  if (effLvl(p) < it.lvl) return sysMsg(p, `ต้อง Lv ${it.lvl} ถึงจะใส่ ${it.name} ได้`);
  if (it.wtype && it.wtype !== JOBS[p.job].weapon) return sysMsg(p, `${pJob(p)} ใช้ ${it.name} ไม่ได้`);
  const old = p.eq[it.slot], oldP = p.eqp[it.slot] || 0;
  p.inv.splice(i, 1);
  if (old) p.inv.splice(i, 0, oldP ? { id: old, n: 1, p: oldP } : { id: old, n: 1 });
  p.eq[it.slot] = slot.id;
  p.eqp[it.slot] = plusOf(slot);
  clampVitals(p);
  markInv(p);
}
function unequip(p, slotName) {
  const id = p.eq[slotName];
  if (!id) return;
  if (p.inv.length >= bagCap(p)) return sysMsg(p, 'กระเป๋าเต็ม');
  const pl = p.eqp[slotName] || 0;
  p.eq[slotName] = null; p.eqp[slotName] = 0;
  p.inv.push(pl ? { id, n: 1, p: pl } : { id, n: 1 });
  clampVitals(p);
  markInv(p);
}

// ---------------------------------------------------------------- NPCs, shops, quests
// villagers that moved in with someone else: old ids still reach the right person
const NPC_ALIAS = { n2: 'n1', n4: 'n3', n5: 'n8', n7: 'n8' };
const npcById = (p, id) => { const real = NPC_ALIAS[id] || id; return npcsFor(maps[p.map]).find((n) => n.id === real); };
const does = (npc, role) => (npc.roles ? npc.roles.includes(role) : npc.kind === role) && (role !== 'event' || eventActive(npc.fest || npc.event));
function nearNpc(p, id) {
  const npc = npcById(p, id);
  return npc && dist(p, npc) <= NPC_RANGE ? npc : null;
}
function shopNpc(p) { const n = p.shop && nearNpc(p, p.shop); return n && n.shop ? n : null; }
const shopOf = (p, npc) => (p.shopKey === 2 && npc.shop2 ? npc.shop2 : npc.shop);
function buy(p, id, n) {
  const npc = shopNpc(p);
  if (!npc || !SHOPS[shopOf(p, npc)].includes(id)) return;
  n = Math.max(1, Math.min(99, Math.floor(Number(n) || 1)));
  const it = ITEMS[id];
  if (it.dprice) { // fashion bought with diamonds: one at a time
    if ((p.dia || 0) < it.dprice) return sysMsg(p, `💎 เพชรไม่พอ ต้องใช้ ${it.dprice} (มี ${p.dia || 0}) · Not enough diamonds.`);
    if (!addItem(p, id, 1, 0, null)) return sysMsg(p, 'กระเป๋าเต็ม');
    addDia(p, -it.dprice, 'shop:' + id, false);
    sysMsg(p, `ซื้อ ${it.name} ราคา 💎${it.dprice} · เหลือ 💎${p.dia}`);
    return markSave(p);
  }
  const cost = it.price * n;
  if (p.gold < cost) return sysMsg(p, 'gold ไม่พอ');
  const got = addItem(p, id, n, 0, null);
  if (!got) return sysMsg(p, 'กระเป๋าเต็ม');
  addGold(p, -it.price * got, 'npc_buy', id, { n: got });
  sysMsg(p, `ซื้อ ${it.name} ×${got} ราคา ${it.price * got} gold`);
  markSave(p);
}
// ช่างตีเหล็กกาโร่ enhances weapons and armor with Upgrade Stones + gold.
// From +7 a failure drops the item one level; an item is never destroyed.
function enhance(p, msg) {
  const npc = shopNpc(p);
  if (!npc || shopOf(p, npc) !== 'smith' || p.trade || p.dead) return sysMsg(p, 'คุยกับ ช่างตีเหล็กกาโร่ เพื่อตีบวกอุปกรณ์');
  let it, plus, setPlus;
  if (typeof msg.eq === 'string') {
    const slot = msg.eq;
    if (!['weapon', 'armor', 'acc'].includes(slot) || !p.eq[slot]) return;
    it = ITEMS[p.eq[slot]]; plus = p.eqp[slot] || 0;
    setPlus = (v) => { p.eqp[slot] = v; };
  } else {
    const s = p.inv[Number(msg.i)];
    if (!s) return;
    it = ITEMS[s.id]; plus = plusOf(s);
    setPlus = (v) => { if (v) s.p = v; else delete s.p; };
  }
  if (!it || it.type !== 'equip' || isFashion(it) || it.slot === 'relic') return sysMsg(p, 'ตีบวกได้เฉพาะอาวุธ ชุดเกราะ และเครื่องประดับ');
  if (plus >= ENH_MAX) return sysMsg(p, `${it.name} ตีบวกถึง +${ENH_MAX} แล้ว!`);
  const stones = enhStones(plus), gold = enhGold(it, plus);
  if (countItem(p, 'upgrade_stone') < stones) return sysMsg(p, `ต้องใช้ 💠 Upgrade Stone ${stones} ก้อน (ดรอปจากมอนสเตอร์)`);
  if (p.gold < gold) return sysMsg(p, `ต้องใช้ ${gold.toLocaleString()} gold`);
  takeItem(p, 'upgrade_stone', stones);
  addGold(p, -gold, 'enhance');
  const ok = Math.random() < ENH_RATE[plus];
  let res, saved = false;
  if (ok) { setPlus(plus + 1); res = plus + 1; }
  else if (plus >= ENH_SAFE && countItem(p, 'blessed_stone') >= enhBless(plus)) { takeItem(p, 'blessed_stone', enhBless(plus)); res = plus; saved = true; }
  else if (plus >= ENH_SAFE) { setPlus(plus - 1); res = plus - 1; }
  else res = plus;
  clampVitals(p); markInv(p); markSave(p);
  audit.add('enhance', p.key, { item: it.name, amount: res, data: { from: plus, to: res, ok, stones, gold } });
  questEvent(p, 'enhance');
  send(p, { t: 'enhanced', ok, name: it.name, from: plus, to: res });
  sysMsg(p, ok ? `🔨✨ สำเร็จ! ${it.name} เป็น +${res} แล้ว` : saved ? `🔨🪬 พลาด… แต่ Blessed Stone แตกแทน ${it.name} ยังเป็น +${res} · Failed, but the Blessed Stone took the blow.` : plus >= ENH_SAFE ? `🔨💥 ล้มเหลว… ${it.name} ลดลงเหลือ +${res}` : `🔨💨 ล้มเหลว… ${it.name} ยังคงเป็น +${res}`);
  if (ok && res >= 7) broadcast({ t: 'chat', sys: true, text: `🌟 ${p.name} ตีบวก ${it.name} สำเร็จเป็น +${res}!` });
}

function sell(p, i, n) {
  // any shopkeeper nearby, or anywhere inside a town (the bag has a Sell button there)
  if (!shopNpc(p) && !maps[p.map].safe) return sysMsg(p, 'ขายของได้เฉพาะในเมืองหรือที่ร้านค้า · You can only sell in town or at a shop.');
  const slot = p.inv[i];
  if (!slot) return;
  const it = ITEMS[slot.id];
  n = Math.max(1, Math.min(slot.n, Math.floor(Number(n) || 1)));
  if (!it.sell) return sysMsg(p, `${it.name} ขายไม่ได้`);
  takeFromSlot(p, i, n);
  addGold(p, it.sell * n, 'npc_sell', slot.id, { n });
  sysMsg(p, `ขาย ${it.name} ×${n} ได้ ${it.sell * n} gold`);
  markSave(p);
}

function questMarks(p) {
  const marks = {};
  for (const [id, q] of Object.entries(QUESTS)) {
    const st = questState(p, id);
    if (st === 'ready') marks[q.turnin] = '?';
    else if (st === 'available' && !marks[q.giver]) marks[q.giver] = '!';
  }
  return marks;
}
function sendQuests(p) {
  p.qDirty = false;
  const list = Object.keys(p.quests).filter((id) => QUESTS[id]).map((id) => {
    const q = QUESTS[id];
    const npc = Object.values(maps).flatMap((m) => m.npcs || []).find((n) => n.id === q.turnin);
    return { id, name: q.name, ch: q.ch || 0, side: !!q.side, job: !!q.job, text: q.text, progress: questProgress(p, id), ready: questReady(p, id), to: npc ? npc.name : '', obj: q.obj };
  });
  const dm = missionsFor(p);
  const daily = {
    list: dm.list.map((e) => ({ ...MISSIONS[e.id], id: e.id, c: e.c, got: e.got })), bonus: dm.bonus, bonusReward: { ...MISSION_BONUS },
    bounty: bountyInfo(p),
  };
  send(p, { t: 'quests', list, done: p.qdone.length, marks: questMarks(p), daily });
}

function talkNpc(p, npc, quiet = false) {
  p.npc = null;
  // finishing "talk to" objectives
  for (const [id, st] of Object.entries(p.quests)) if (QUESTS[id].obj.talk === npc.id && !st.c) { st.c = 1; p.qDirty = true; }
  const opts = [];
  for (const [id, q] of Object.entries(QUESTS)) {
    const st = questState(p, id);
    if (q.turnin === npc.id && st === 'ready') {
      if (q.choose) opts.push({ k: 'br:a', label: `🎖️ ${jobName(p.job, 2, 'a')} — ${JOBS[p.job].pathA}` }, { k: 'br:b', label: `🎖️ ${jobName(p.job, 2, 'b')} — ${JOBS[p.job].alt.path}` });
      else opts.push({ k: 'qt:' + id, label: `✅ ${q.name}` });
    }
    if (q.giver === npc.id && st === 'available') opts.push({ k: 'qa:' + id, label: `❗ ${q.name}` });
  }
  let text = npc.text || '';
  const s = stats(p);
  if (does(npc, 'healer')) {
    if (p.hp < s.maxHp || p.mp < s.maxMp) { fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: 0 }); text += ' 💚 (รักษาให้แล้ว · I have restored your HP and MP.)'; }
    p.hp = s.maxHp; p.mp = s.maxMp;
  }
  if (quiet) return; // auto quest: progress only, no pop-up windows
  if (npc.shop) opts.push({ k: 'shop', label: npc.shop === 'smith' ? '🛒 ร้านอาวุธ/เกราะ + 🔨 ตีบวก · Gear shop & enhance' : npc.shop === 'general' ? '🛒 ร้านยาและไข่ Kin · Potion shop' : npc.shop === 'tailor' ? '👗 ร้านแฟชั่น · Fashion shop' : '🛒 ร้านค้า · Shop' });
  if (does(npc, 'craft')) opts.push({ k: 'craft', label: '⚒️ คราฟต์ · Craft' });
  if (does(npc, 'rune')) opts.push({ k: 'rune', label: '🔮 รูน · Runes' });
  if (does(npc, 'bounty')) {
    const bi = bountyInfo(p);
    if (bi.type && bi.ready) opts.push({ k: 'bty:turn', label: `✅ ส่งงานล่า: ${bi.name} ${bi.c}/${bi.n} · Turn in` });
    else if (bi.type) {
      opts.push({ k: 'bty:go', label: `🧭 พาไปล่า ${bi.name} ที่ ${bi.mapName} (${bi.c}/${bi.n})` });
      opts.push({ k: 'bty:drop', label: '✖ ยกเลิกงานนี้ · Drop the job' });
    } else if (p.lvl < BOUNTY.minLvl && !p.rb) opts.push({ k: 'bty:none', label: `🔒 งานล่าเปิดที่ Lv ${BOUNTY.minLvl} · Opens at level ${BOUNTY.minLvl}` });
    else if (bi.done < bi.per) opts.push({ k: 'bty:take', label: `📋 รับงานล่ามอนสเตอร์ (วันนี้ทำไป ${bi.done}/${bi.per}) · Take a hunting job` });
    else opts.push({ k: 'bty:none', label: `📋 วันนี้ทำครบ ${bi.per} งานแล้ว · Come back tomorrow` });
  }
  if (does(npc, 'event')) opts.push({ k: 'event', label: '🏮 แลก Lantern Token · Exchange tokens' });
  if (does(npc, 'kin')) {
    if (effLvl(p) < KIN_REBIRTH.npcLvl) text = `สวัสดีจ้ะนักเดินทางตัวน้อย กลับมาหาฉันตอน Lv ${KIN_REBIRTH.npcLvl} นะ ฉันมีเพื่อนตัวกลมรอเธออยู่ · Come back at level ${KIN_REBIRTH.npcLvl}: a round little friend is waiting for you.`;
    else {
      if (kinKeeperGift(p)) text = '🎁 ยินดีที่ได้รู้จักจ้ะ! รับ "น้องอ้วน" (Kin ระดับ UR) ไปดูแลนะ น้องช่วยให้เธอเดินไวขึ้น 10% และถ้าเธอกำลังจะล้ม น้องจะกระโดดมาช่วยให้ HP เด้งกลับ 20% (ทุก 5 นาที) เปิดหน้าต่าง Kin เพื่อเรียกน้องออกมาได้เลย · Meet Nong Uan, your new UR Kin: +10% walking speed, and it jumps in to save you once every 5 minutes.';
      const k = p.kin;
      if (k) opts.push({ k: 'krb', label: (k.rb || 0) >= KIN_REBIRTH.max ? `✦ ${kinLabel(k)} จุติครบแล้ว · Fully reborn` : `✦ จุติ Kin: ${kinLabel(k)} Lv ${k.lvl}/${KIN_MAX} (จุติแล้ว ${k.rb || 0}/${KIN_REBIRTH.max}) · Kin rebirth` });
      if (k && RARE_KINS[k.type]) opts.push({ k: 'kaw', label: `✴️ ปลุกพลัง Astral: ${kinLabel(k)} (ขั้น ${k.aw || 0}/${KIN_AWAKEN.max} · มี Shard ${countItem(p, 'astral_shard')}) · Awaken` });
      opts.push({ k: 'kinfo', label: '❓ Kin จุติและปลุกพลังคืออะไร · How it works' });
    }
  }
  if (does(npc, 'guide')) opts.push({ k: 'guide', label: '📖 คู่มือเกมฉบับเต็ม · Game guide' });
  if (does(npc, 'bank')) opts.push({ k: 'bank', label: '📦 เปิดคลังเก็บของ · Open storage' });
  if (does(npc, 'trainer')) opts.push({ k: 'train', label: p.tp ? '⚔️ เข้าลานประลองฝึกซ้อม (ไม่มีรางวัลซ้ำ) · Train again' : `⚔️ เข้าลานประลอง — ผ่านครั้งแรกได้ 💎 ${TRAIN_DIA} · Training Grounds` });
  if (does(npc, 'travel') && mapLvl(p) >= ZONES[0].minLvl) opts.push({ k: 'tv', label: '🧭 เดินทางไปโซนระดับสูง · Travel' });
  if (does(npc, 'travel') && effLvl(p) >= GOLD_SHOP.lvl) opts.push({ k: 'gsh', label: '🏛️ ห้องแลกทองคำ (Lv 80+) · Gold Exchange' });
  if (does(npc, 'travel') && countItem(p, 'tyrant_seal') > 0) opts.push({ k: 'seal', label: `🔱 แลก Tyrant Seal (มี ${countItem(p, 'tyrant_seal')}) · Trade seals` });
  if (does(npc, 'travel') && mapLvl(p) >= 20) opts.push({ k: 'dg', label: '🏰 ดันเจี้ยน (ล่าบอส / หาเงิน / หารูน) · Dungeons' });
  if (does(npc, 'job')) {
    const next = (p.tier || 1) + 1;
    if (next === 2) text += ` เส้นทางของเจ้า: ${pJob(p)} → ${jobName(p.job, 2, 'a')} หรือ ${jobName(p.job, 2, 'b')} (Lv 20 ผ่านบททดสอบ 3 ด่าน)`;
    else if (next === 3) text += ` เส้นทางของเจ้า: ${pJob(p)} → ${pJob(p, 3)} (Lv 40)`;
    else text = `เจ้าเดินมาครบทุกเส้นทางแล้ว ${pJob(p, 3)} ข้าไม่มีอะไรจะสอนเจ้าอีกแล้ว`;
    if (questState(p, 'adv2') === 'ready') text = 'You have beaten my Phantom. Now choose the path you will walk — เลือกสายอาชีพของคุณ:';
    else if (p.quests.adv2) opts.push({ k: 'trial', label: '⚔️ เริ่มการทดสอบ: สู้กับร่างเงาของอาจารย์เคล · Begin the duel' });
    if ((p.rb || 0) < REBIRTH.max && p.lvl >= rebirthLvl(p.rb)) opts.push({ k: 'rb', label: `🌟 จุติ (ครั้งที่ ${(p.rb || 0) + 1}/${REBIRTH.max}) — ต้อง Lv ${rebirthLvl(p.rb)} · Rebirth` });
    if ((p.rb || 0) >= REBIRTH.max && (p.ur || 0) < ULTRA.max) opts.push({ k: 'ur', label: `🐦‍🔥 Ultra Reborn (รอบที่ ${(p.ur || 0) + 1}/${ULTRA.max}) — ต้อง Lv ${ULTRA.lvl}` });
    if (p.ur) opts.push({ k: 'ush', label: `🪶 ร้าน Ultra และภารกิจล่าประจำสัปดาห์ · Ultra shop` });
    if ((p.tier || 1) >= 2) opts.push({ k: 'sw', label: `🔁 เปลี่ยนสายเป็น ${jobName(p.job, p.tier, p.branch === 'b' ? 'a' : 'b')} (${BRANCH_COST} gold)` });
  }
  // with only a shop and nothing else to say, open the shop right away
  if (npc.shop && opts.length === 1) return openShop(p, npc);
  send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts });
}
function openShop(p, npc, second = false) {
  p.shop = npc.id; p.shopKey = second && npc.shop2 ? 2 : 1;
  const key = shopOf(p, npc);
  const wt = JOBS[p.job].weapon; // weapons are only listed for your own job
  const items = SHOPS[key].filter((id) => !ITEMS[id].wtype || ITEMS[id].wtype === wt);
  send(p, { t: 'shop', npc: npc.name, text: npc.text, items, smith: key === 'smith' });
}

// places a guide can take you: the village and every high-level zone your level has opened
function travelSpots(p) {
  const l = mapLvl(p);
  return [{ id: 'town', name: maps.town.name, icon: '🏠', cost: 200 },
    ...ZONES.map((z, i) => ({ id: z.id, name: `${z.name} (Lv ${z.lvl[0]}–${z.lvl[1]})`, icon: '⚔️', cost: 500 * (i + 1), min: z.minLvl })).filter((d) => l >= d.min)];
}
function npcOption(p, nid, k) {
  const npc = nearNpc(p, nid);
  if (!npc || typeof k !== 'string') return;
  if (k === 'shop' && npc.shop) return openShop(p, npc);
  if (k === 'guide' && does(npc, 'guide')) return send(p, { t: 'openGuide' });
  if (k.startsWith('bty:') && does(npc, 'bounty')) return bountyOpt(p, npc, k.slice(4));
  if (k === 'gsh' && does(npc, 'travel') && effLvl(p) >= GOLD_SHOP.lvl) return goldShop(p, npc);
  if (k.startsWith('gsh:') && does(npc, 'travel') && effLvl(p) >= GOLD_SHOP.lvl) {
    const row = GOLD_SHOP.rows.find(([id]) => id === k.slice(4));
    if (!row) return;
    const [id, price, n, cap] = row, g = goldShopState(p);
    if ((g.n[id] || 0) >= cap) return sysMsg(p, `🏛️ สัปดาห์นี้ซื้อ ${ITEMS[id].name} ครบ ${cap} ครั้งแล้ว · Weekly limit reached.`);
    if (p.gold < price) return sysMsg(p, `ต้องใช้ ${price.toLocaleString()} gold (มี ${p.gold.toLocaleString()})`);
    const test = invCopy(p.inv);
    if (invAdd(test, id, n) < n) return sysMsg(p, 'กระเป๋าเต็ม · Your bag is full.');
    addGold(p, -price, 'gold_shop', id);
    addItem(p, id, n, 0, 'gold_shop');
    g.n[id] = (g.n[id] || 0) + 1;
    markInv(p); markSave(p);
    sysMsg(p, `🏛️ ซื้อ ${ITEMS[id].icon} ${ITEMS[id].name}${n > 1 ? ' ×' + n : ''} ด้วย ${price.toLocaleString()} gold`);
    return goldShop(p, npc);
  }
  if (k === 'seal' && does(npc, 'travel')) {
    const opts = SEAL_SHOP.map(([id, n]) => ({ k: 'seal:' + id, label: `${ITEMS[id].icon} ${ITEMS[id].name} — 🔱 ×${n}` }));
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `คุณมี 🔱 Tyrant Seal ${countItem(p, 'tyrant_seal')} อัน (ได้จากการเคลียร์โถงทรราช)\n` + SEAL_SHOP.map(([id]) => `${ITEMS[id].icon} ${ITEMS[id].name}: ${ITEMS[id].desc}`).join('\n'), opts });
  }
  if (k.startsWith('seal:') && does(npc, 'travel')) {
    const row = SEAL_SHOP.find(([id]) => id === k.slice(5));
    if (!row) return;
    if (countItem(p, 'tyrant_seal') < row[1]) return sysMsg(p, `ต้องใช้ 🔱 Tyrant Seal ${row[1]} อัน · You need ${row[1]} Tyrant Seals.`);
    if (invFull(p)) return sysMsg(p, 'กระเป๋าเต็ม · Your bag is full.');
    takeItem(p, 'tyrant_seal', row[1]);
    giveOrDrop(p, row[0], 1, 'seal');
    sysMsg(p, `🔱 แลกได้ ${ITEMS[row[0]].icon} ${ITEMS[row[0]].name}`);
    return npcOption(p, nid, 'seal');
  }
  if (k === 'dg' && does(npc, 'travel')) {
    const opts = Object.entries(DUNGEONS).map(([id, d]) => ({ k: 'dg:' + id, label: `${d.icon} ${d.th} · ${d.name} — Lv ${d.minLvl}+ · เหลือ ${dgLeft(p, id)}/${d.daily} รอบ` }));
    opts.push({ k: 'tw', label: `${TOWER.icon} ${TOWER.th} · ${TOWER.name} — Lv ${TOWER.minLvl}+ · เหลือ ${towerLeft(p)}/${TOWER.daily} รอบ` });
    opts.push({ k: 'eb', label: `${ETERNAL.icon} ${ETERNAL.th} · ${ETERNAL.name} — Lv ${ETERNAL.lvl} · เหลือ ${ebLeft(p)}/${ETERNAL.daily} รอบ` });
    const text = Object.values(DUNGEONS).map((d) => `${d.icon} ${d.th}: ${d.about}`).join('\n') + '\nเลือกระดับความยากได้ เลเวลมอนคงที่ ไม่ปรับตามตัวคุณ เข้าพร้อมปาร์ตี้ได้ · Monsters match your level. Bring your party.';
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts });
  }
  if (k === 'tw' && does(npc, 'travel')) {
    const tw = towerWeek(p);
    const text = `${TOWER.icon} ${TOWER.th} · ${TOWER.name}\nไต่คนเดียว ไม่มีชั้นสุดท้าย ทุกชั้นมอนเลเวลสูงขึ้นและแรงขึ้น ชั้นละ ${TOWER.floorTime} วินาที ล้มหรือหมดเวลาคือจบรอบ (ไม่เสีย EXP)\nรางวัล: ทองทุกชั้น · ทุก ${TOWER.bossEvery} ชั้นที่ทำลายสถิติของสัปดาห์ได้ 💎 ${TOWER.dia}${p.ur ? ` และ 🪶 Phoenix Feather ×${TOWER.feather}` : ' (ผู้ที่ Ultra Reborn แล้วได้ 🪶 Phoenix Feather เพิ่ม)'}\nสถิติของคุณ: สัปดาห์นี้ชั้น ${tw.b} · สูงสุดตลอดกาลชั้น ${tw.all || 0}\nดูอันดับได้ที่หน้าต่างอันดับ แท็บหอคอย · เหลือ ${towerLeft(p)}/${TOWER.daily} รอบวันนี้`;
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts: [{ k: 'tw!', label: `${TOWER.icon} เริ่มไต่ · Start climbing` }] });
  }
  if (k === 'tw!' && does(npc, 'travel')) return enterTower(p);
  if (k === 'eb' && does(npc, 'travel')) {
    const e = ebWeek(p);
    const text = `${ETERNAL.icon} ${ETERNAL.th} · ${ETERNAL.name} Lv ${ETERNAL.lvl}\nบอสที่ไม่มีใครล้มได้ สู้คนเดียว ${ETERNAL.time} วินาที วันละ ${ETERNAL.daily} รอบ ดาเมจรวมคือคะแนน มันตีแรงขึ้นทุก ${ETERNAL.rage} วินาที ล้มแล้วไม่เสีย EXP\nทุกรอบได้ทองและ ✨ Rune Dust ×${ETERNAL.join.dust}\nรางวัลอันดับประจำสัปดาห์ (แจกวันจันทร์): ${ETERNAL.prizes.map(([to, g, d, dia], i) => `${i === 0 ? 'อันดับ 1' : to === Infinity ? 'ที่เหลือ' : `ถึงอันดับ ${to}`}: ${(g / 1e6).toFixed(1)}M gold, ผงรูน ${d}, 💎 ${dia}`).join(' · ')}\nดีที่สุดของคุณสัปดาห์นี้: ${e.b.toLocaleString()} · It cannot be killed. Your total damage is your score.`;
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts: ebLeft(p) > 0 ? [{ k: 'eb!', label: `${ETERNAL.icon} ท้าสู้ · Fight` }] : [] });
  }
  if (k === 'eb!' && does(npc, 'travel')) return enterEternal(p);
  if (k.startsWith('dg:') && does(npc, 'travel')) {
    const [kind, r] = k.slice(3).split(':');
    const d = DUNGEONS[kind];
    if (!d) return;
    const party = p.party && parties.get(p.party), run = maps[`dg:${kind}#` + (party ? 'p' + party.id : p.id)];
    if (r === undefined && !(run && !run.dg.done && dgPlayers(run).length)) return dungeonRanks(p, npc, kind); // pick a rank first
    return enterDungeon(p, kind, r);
  }
  if (k === 'tv' && does(npc, 'travel')) {
    const opts = travelSpots(p).filter((d) => d.id !== p.map).map((d) => ({ k: 'tv:' + d.id, label: `${d.icon} ${d.name} — ${d.cost} gold` }));
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: 'ไปที่ไหนดี? โซนจะเปิดเมื่อเลเวลถึง · Where to? Zones open as you level up.', opts });
  }
  if (k.startsWith('tv:') && does(npc, 'travel')) {
    const d = travelSpots(p).find((x) => x.id === k.slice(3));
    if (!d || d.id === p.map) return;
    if (p.gold < d.cost) return sysMsg(p, `ทองไม่พอ ต้องใช้ ${d.cost} · Not enough gold.`);
    addGold(p, -d.cost, 'travel');
    sysMsg(p, `🧭 เดินทางไป ${d.name} (−${d.cost} gold)`);
    return enterMap(p, d.id);
  }
  if (k === 'bank' && does(npc, 'bank')) { p.bankAt = npc.id; return sendBank(p); }
  if (k === 'train' && does(npc, 'trainer') && p.map === 'town' && !p.dead) return enterTraining(p); // the diamonds are paid once
  if (k.startsWith('k') && does(npc, 'kin') && effLvl(p) >= KIN_REBIRTH.npcLvl) {
    const say = (text, opts = []) => send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text, opts });
    if (k === 'kinfo') return say(`Kin โตได้ถึง Lv ${KIN_MAX} เมื่อโตเต็มที่แล้วพามาหาฉันเพื่อ "จุติ": Kin กลับเป็น Lv 1 แต่ได้พลังถาวร +${Math.round(KIN_REBIRTH.bonus * 100)}% ต่อครั้ง (โจมตี ออร่า เวท) จุติได้ ${KIN_REBIRTH.max} ครั้ง มีดาว ✦ ขึ้นหน้าชื่อ ใช้ Kin Treat กับทอง · ส่วน "ปลุกพลัง" ใช้ Astral Shard ที่ได้จากการอัญเชิญ Astral Kin ซ้ำเมื่อมีครบ 5 ดาว เพิ่มออร่าและเวท +${Math.round(KIN_AWAKEN.bonus * 100)}% ต่อขั้น สูงสุด ${KIN_AWAKEN.max} ขั้น · A Kin grows to level ${KIN_MAX}, then can be reborn for +10% power each time, up to ${KIN_REBIRTH.max} times.`);
    if (k === 'krb') {
      const kn = p.kin;
      if (!kn || (kn.rb || 0) >= KIN_REBIRTH.max || kn.lvl < KIN_MAX) return kinRebirth(p, npc); // it explains what is missing
      const n = kn.rb || 0;
      return say(`จุติ ${kinLabel(kn)} ครั้งที่ ${n + 1}: กลับเป็น Lv 1 แลกกับพลังถาวร +${Math.round(KIN_REBIRTH.bonus * 100)}% (รวมเป็น +${Math.round(KIN_REBIRTH.bonus * 100 * (n + 1))}%) ใช้ Kin Treat ×${KIN_REBIRTH.treats(n)} และ ${KIN_REBIRTH.gold(n).toLocaleString()} gold ดาว วิวัฒน์ และการปลุกพลังยังอยู่ครบ · Back to level 1 for +10% power for good.`, [{ k: 'krb!', label: '✦ ยืนยันจุติ Kin · Confirm' }]);
    }
    if (k === 'krb!') return kinRebirth(p, npc);
    if (k === 'kaw') {
      const kn = p.kin, def = kn && RARE_KINS[kn.type];
      if (!def || (kn.aw || 0) >= KIN_AWAKEN.max || countItem(p, 'astral_shard') < KIN_AWAKEN.cost[def.rare] * ((kn.aw || 0) + 1)) return kinAstral(p, npc);
      return say(`ปลุกพลัง ${kinLabel(kn)} ขั้นที่ ${(kn.aw || 0) + 1}: ออร่าและเวท +${Math.round(KIN_AWAKEN.bonus * 100)}% ใช้ Astral Shard ×${KIN_AWAKEN.cost[def.rare] * ((kn.aw || 0) + 1)} (มี ${countItem(p, 'astral_shard')}) · Aura and magic +5%.`, [{ k: 'kaw!', label: '✴️ ยืนยันปลุกพลัง · Confirm' }]);
    }
    if (k === 'kaw!') return kinAstral(p, npc);
    return;
  }
  if (k === 'rb' && does(npc, 'job')) {
    if (p.lvl < rebirthLvl(p.rb)) return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `จุติครั้งที่ ${(p.rb || 0) + 1} ทำได้เมื่อถึง Lv ${rebirthLvl(p.rb)} (ตอนนี้ Lv ${p.lvl}) แต่ละครั้งต้องเลเวลสูงขึ้น ${REBIRTH.step} · Come back at level ${rebirthLvl(p.rb)}.`, opts: [] });
    const pct = Math.round(REBIRTH.bonus * 100);
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `จุติ = กลับไปเริ่ม Lv 1 ใหม่ แต้มสเตตัสถูกรีเซ็ต แลกกับ ATK / DEF / HP / MP +${pct}% ถาวรทุกครั้ง (สะสมได้ ${REBIRTH.max} ครั้ง) อาชีพ อุปกรณ์ ทอง สกิล รูน และ Kin อยู่ครบ${REBIRTH.gold(p.rb || 0) ? ` · ครั้งนี้ใช้ ${REBIRTH.gold(p.rb || 0).toLocaleString()} gold (มี ${p.gold.toLocaleString()})` : ''} · Rebirth returns you to level 1 for a lasting +${pct}% to every power.`, opts: [{ k: 'rb!', label: '🌟 ยืนยันจุติ · Yes, be reborn' }] });
  }
  if (k === 'rb!' && does(npc, 'job')) return rebirth(p, npc);
  if (k === 'ur' && does(npc, 'job')) {
    if ((p.rb || 0) < REBIRTH.max || (p.ur || 0) >= ULTRA.max) return;
    const pct = Math.round(ULTRA.bonus * 100);
    if (p.lvl < ULTRA.lvl) return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `🐦‍🔥 Ultra Reborn ทำได้เมื่อจุติครบ ${REBIRTH.max} ครั้งและถึง Lv ${ULTRA.lvl} (ตอนนี้ Lv ${p.lvl}) · Come back at level ${ULTRA.lvl}.`, opts: [] });
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `🐦‍🔥 รอบนี้ใช้ ${ULTRA.gold(p.ur || 0).toLocaleString()} gold (มี ${p.gold.toLocaleString()})\n🐦‍🔥 Ultra Reborn = เกิดใหม่จากเถ้าถ่าน กลับไป Lv 1 อีกครั้ง แต้มสเตตัสและแต้มสกิลถูกรีเซ็ต แลกกับ ATK / DEF / HP / MP +${pct}% ถาวร (มากกว่าจุติปกติ) และสัญลักษณ์ 🐦‍🔥 หน้าชื่อ ทำได้ ${ULTRA.max} รอบ · อาชีพ อุปกรณ์ ทอง รูน และ Kin อยู่ครบ อุปกรณ์เดิมใส่ได้ทันที · ⚠️ หลังจากนี้ EXP จะได้ช้าลง ${ULTRA.expDiv} เท่า (ตั้งใจให้เป็นเส้นทางยาว) และย้อนกลับไม่ได้`, opts: [{ k: 'ur!', label: `🐦‍🔥 ยืนยัน Ultra Reborn รอบที่ ${(p.ur || 0) + 1}` }] });
  }
  if (k === 'ur!' && does(npc, 'job')) return ultraReborn(p, npc);
  if (k === 'ush' && does(npc, 'job') && p.ur) {
    const h = ultraHunt(p);
    const opts = ULTRA_SHOP.map(([id, n, q]) => ({ k: 'ush:' + id, label: `${ITEMS[id].icon} ${ITEMS[id].name}${q > 1 ? ' ×' + q : ''} — 🪶 ×${n}` }));
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `คุณมี 🪶 Phoenix Feather ${countItem(p, 'phoenix_feather')} อัน\n🐦‍🔥 ภารกิจล่าประจำสัปดาห์: ล้มมอนสเตอร์ที่เลเวลไม่ต่ำกว่าคุณเกิน ${ULTRA_HUNT.gap} ให้ครบ ${ULTRA_HUNT.n} ตัว ได้ 🪶 ×${ULTRA_HUNT.feathers} — ${h.done ? 'สำเร็จแล้วสัปดาห์นี้ ✅' : `${h.n}/${ULTRA_HUNT.n}`}\n${TOWER.icon} ${TOWER.th}: ทุก ${TOWER.bossEvery} ชั้นที่ทำลายสถิติของสัปดาห์ได้ 🪶 ×${TOWER.feather} (เข้าได้ที่แม่ค้าโนริ)`, opts });
  }
  if (k.startsWith('ush:') && does(npc, 'job') && p.ur) {
    const row = ULTRA_SHOP.find(([id]) => id === k.slice(4));
    if (!row) return;
    if (countItem(p, 'phoenix_feather') < row[1]) return sysMsg(p, `ต้องใช้ 🪶 Phoenix Feather ${row[1]} อัน · You need ${row[1]} Phoenix Feathers.`);
    if (invFull(p)) return sysMsg(p, 'กระเป๋าเต็ม · Your bag is full.');
    takeItem(p, 'phoenix_feather', row[1]);
    giveOrDrop(p, row[0], row[2], 'ultrashop');
    sysMsg(p, `🪶 แลกได้ ${ITEMS[row[0]].icon} ${ITEMS[row[0]].name}${row[2] > 1 ? ' ×' + row[2] : ''}`);
    return npcOption(p, nid, 'ush');
  }
  if (k === 'craft' && does(npc, 'craft')) { p.craftAt = npc.id; return send(p, { t: 'craft' }); }
  if (k === 'rune' && does(npc, 'rune')) return send(p, { t: 'runes' });
  if (k === 'event' && does(npc, 'event')) {
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: `คุณมี 🏮 Lantern Token ${countItem(p, 'event_token')} อัน`,
      opts: EVENTS[npc.fest || npc.event].exchange.map((e, i) => ({ k: 'ex:' + i, label: `${ITEMS[e.id].icon} ${ITEMS[e.id].name} ×${e.n} — ${e.cost} 🏮` })) });
  }
  if (k.startsWith('ex:') && does(npc, 'event')) {
    const e = EVENTS[npc.fest || npc.event].exchange[Number(k.slice(3))];
    if (!e) return;
    if (countItem(p, 'event_token') < e.cost) return sysMsg(p, 'Lantern Token ไม่พอ');
    const test = invCopy(p.inv);
    invTake(test, 'event_token', e.cost);
    if (invAdd(test, e.id, e.n) < e.n) return sysMsg(p, 'กระเป๋าเต็ม');
    takeItem(p, 'event_token', e.cost); addItem(p, e.id, e.n, 0, 'event');
    sysMsg(p, `แลก ${e.cost} Token ได้ ${ITEMS[e.id].name} ×${e.n}`);
    return npcOption(p, nid, 'event');
  }
  if (k === 'trial' && does(npc, 'job')) return startTrial(p, npc);
  if (k === 'sw' && does(npc, 'job')) return switchBranch(p, npc);
  let chosen = false;
  if (k.startsWith('br:') && does(npc, 'job')) {
    const b = k.slice(3);
    if ((b !== 'a' && b !== 'b') || questState(p, 'adv2') !== 'ready') return;
    p.branch = b; chosen = true; k = 'qt:adv2';
  }
  const [kind, id] = k.split(':');
  const q = QUESTS[id];
  if (!q) return;
  if (kind === 'qa' && q.giver === npc.id && questState(p, id) === 'available') {
    return send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: q.text, quest: q.name, opts: [{ k: 'qy:' + id, label: '👍 รับเควส' }] });
  }
  if (kind === 'qy' && q.giver === npc.id && questState(p, id) === 'available') {
    p.quests[id] = { c: 0 };
    if (q.obj.talk === npc.id) p.quests[id].c = 1;
    if (q.obj.visit && (q.obj.visit === p.map || (q.obj.visit === 'isle' && maps[p.map].isle))) p.quests[id].c = 1;
    p.qDirty = true; markSave(p);
    sysMsg(p, `📜 รับเควส: ${q.name}`);
    if (q.give) for (const [iid, n] of q.give) { addItem(p, iid, n, 0, 'quest'); sysMsg(p, `🎁 ได้รับ ${ITEMS[iid].icon} ${ITEMS[iid].name} ×${n}`); }
    storyAt(p, 'accept:' + id);
    return talkNpc(p, npc, !!p.auto);
  }
  if (kind === 'qt' && q.turnin === npc.id && questState(p, id) === 'ready') {
    if (q.choose && !chosen) return talkNpc(p, npc);
    const r = q.reward || {};
    const test = invCopy(p.inv);
    if (q.obj.collect) invTake(test, q.obj.collect, q.obj.n);
    for (const [iid, n] of r.items || []) if (invAdd(test, iid, n) < n) return sysMsg(p, 'เคลียร์ที่ในกระเป๋าก่อนนะ');
    if (q.obj.collect) takeItem(p, q.obj.collect, q.obj.n);
    delete p.quests[id];
    p.qdone.push(id);
    if (r.gold) addGold(p, r.gold, 'quest', '', { quest: id });
    if (r.dia) addDia(p, r.dia, 'quest');
    for (const [iid, n] of r.items || []) addItem(p, iid, n, 0, 'quest');
    if (q.tier) {
      p.tier = q.tier;
      const s = stats(p); p.hp = s.maxHp; p.mp = s.maxMp;
      fx(p.map, { k: 'lvl', id: p.id });
      broadcast({ t: 'chat', sys: true, text: `🎖️ ${p.name} เปลี่ยนอาชีพเป็น ${pJob(p)}!` });
      setBranch(p, p.branch);
    }
    mission(p, 'quest');
    if (r.exp) gainExp(p, r.exp);
    sysMsg(p, `🎉 ทำเควสสำเร็จ: ${q.name}${r.exp ? ` (+${r.exp} EXP)` : ''}${r.gold ? ` (+${r.gold} gold)` : ''}`);
    if (q.chEnd) broadcast({ t: 'chat', sys: true, text: `📖 ${p.name} จบ${q.chEnd}!${r.dia ? ` (+💎${r.dia})` : ''}` });
    p.qDirty = true; markSave(p);
    send(p, { t: 'dialog', npc: npc.name, nid: npc.id, text: q.done, opts: [] });
    return storyAt(p, 'done:' + id);
  }
}


// ---------------------------------------------------------------- auto quest
// The player picks a quest (or lets the server pick one) and the character walks,
// fights, gathers, accepts and hands in by itself. Any manual action stops it.
const RUINS_SPAWNS = buildRuins('ruins#tpl').spawns;
const baseMap = (id) => String(id).split('#')[0];
function spawnsOf(mapId) { return mapId === 'ruins' ? RUINS_SPAWNS : (maps[mapId]?.spawns || []); }
function npcHome(id) {
  for (const m of Object.values(maps)) if (!m.instance) { const n = m.npcs.find((x) => x.id === id); if (n) return { map: m, npc: n }; }
  return null;
}
// next portal on the shortest route between maps (instance portals lead to "ruins")
function routeTo(p, dest) {
  const start = baseMap(p.map);
  if (start === dest) return { here: true };
  const prev = new Map([[start, null]]), q = [start];
  while (q.length) {
    const cur = q.shift();
    const m = cur === baseMap(p.map) ? maps[p.map] : maps[cur];
    if (!m) continue;
    for (const pt of m.portals) {
      const to = pt.instance ? 'ruins' : pt.to;
      if (!to || prev.has(to)) continue;
      prev.set(to, { from: cur, pt });
      if (to === dest) {
        let step = prev.get(to), need = 0;
        for (let k = step; k; k = prev.get(k.from)) { need = Math.max(need, k.pt.minLvl || 0); if (k.from === start) { step = k; break; } }
        if (need > mapLvl(p)) return { blocked: need }; // a reborn character opens roads at half their level
        return { pt: step.pt };
      }
      q.push(to);
    }
  }
  return null;
}
function autoStop(p, text) {
  if (!p.auto) return;
  p.auto = null;
  if (text) sysMsg(p, text);
}
function pickAutoQuest(p) {
  const ids = Object.keys(QUESTS);
  const rank = (id) => (QUESTS[id].ch ? 0 : QUESTS[id].side ? 1 : 2);
  const active = ids.filter((id) => p.quests[id] && !QUESTS[id].tut).sort((a, b) => rank(a) - rank(b)); // tutorial steps are done by hand
  if (active.length) return active[0];
  const avail = ids.filter((id) => questState(p, id) === 'available' && QUESTS[id].obj.visit !== 'isle' && !QUESTS[id].tut).sort((a, b) => rank(a) - rank(b) || QUESTS[a].lvl - QUESTS[b].lvl);
  return avail[0] || null;
}
// ---------------------------------------------------------------- Lv 1–4: no auto; the gold arrow points to the next story step until Lv 10
const AUTO_LVL = 5, GUIDE_LVL = 10;
function autoLocked(p) {
  if (p.lvl >= AUTO_LVL || p.rb > 0) return false;
  sysMsg(p, `🔒 ระบบออโต้ปลดล็อกที่ Lv ${AUTO_LVL} — ช่วงแรกลองเดินและสู้เองก่อน ลูกศรสีทองจะชี้ทางไปเควสให้ · Auto unlocks at Lv ${AUTO_LVL}.`);
  return true;
}
// a spot on the map the player is on: the target itself, or the exit that leads toward it
function guideSpot(p, mapId, here) {
  if (baseMap(p.map) !== mapId) {
    const r = routeTo(p, mapId);
    return r && r.pt ? { x: r.pt.x + 0.5, y: r.pt.y + 0.5, t: '🚪 ' + (maps[mapId]?.name || 'ทางออก') } : null;
  }
  return here();
}
function guideOf(p) {
  if (p.lvl >= GUIDE_LVL || p.rb > 0 || p.dead || maps[p.map]?.instance) return null;
  const id = pickAutoQuest(p);
  const q = id && QUESTS[id];
  if (!q) return null;
  const st = questState(p, id), o = q.obj;
  const npcAt = (nid) => { const h = npcHome(nid); return h ? guideSpot(p, h.map.id, () => ({ x: h.npc.x, y: h.npc.y, t: h.npc.name, npc: 1 })) : null; };
  const huntAt = (type) => {
    const dest = mapWith((mid) => spawnsOf(mid).some((sp) => sp.type === type && !sp.event));
    if (!dest) return null;
    return guideSpot(p, dest, () => {
      // point at the nearest live monster of that kind (the client follows it by id); else the middle of its spawn area
      let best = null, bd = Infinity;
      for (const m of mobs.values()) {
        if (m.map !== p.map || m.type !== type || m.owner || m.hp <= 0) continue;
        const d = dist(m, p); if (d < bd) { bd = d; best = m; }
      }
      if (best) return { x: best.x, y: best.y, t: MOBS[type].name, id: best.id };
      const sp = spawnsOf(dest).find((x) => x.type === type);
      return sp && sp.area ? { x: sp.area[0] + sp.area[2] / 2, y: sp.area[1] + sp.area[3] / 2, t: MOBS[type].name } : null;
    });
  };
  if (st === 'available') { const g = npcAt(q.giver); if (g && !p.qdone.some((x) => QUESTS[x] && !QUESTS[x].retired)) g.first = 1; return g; }
  if (st === 'ready') return npcAt(q.turnin);
  if (st !== 'active') return null;
  if (o.kill && MOBS[o.kill]?.trial) return npcAt(q.giver);
  if (o.talk) return npcAt(o.talk);
  if (o.kill) return huntAt(o.kill);
  if (o.visit) return guideSpot(p, o.visit, () => null);
  if (o.collect) { const src = itemSource(p, o.collect); if (src?.kill) return huntAt(src.kill); }
  return null;
}

function guideNow(p, t) {
  if (!p.gdT || t - p.gdT > 1) { p.gdT = t; p.gd = guideOf(p); }
  return p.gd;
}
function startAuto(p, id) {
  if (p.dead || p.link || autoLocked(p)) return;
  if (!id) id = pickAutoQuest(p);
  const st = id && questState(p, id);
  if (!id || !QUESTS[id] || st === 'done' || st === 'none') return startTraining(p);
  if (st === 'locked') return sysMsg(p, `🧭 เควส "${QUESTS[id].name}" ต้อง Lv ${QUESTS[id].lvl}`);
  if (QUESTS[id].tut && st !== 'ready' && st !== 'available') return sysMsg(p, '📋 บทเรียนนี้ทำเองตามคำแนะนำนะ (ออโต้ช่วยเก็บเลเวลได้: กด 🧭 อีกครั้ง) · Tutorial steps are done by hand.');
  p.auto = { q: id, t: 0, wait: 0 };
  sysMsg(p, `🧭 ทำเควสอัตโนมัติ: ${QUESTS[id].name} — แตะพื้นหรือกดปุ่มใดก็ได้เพื่อควบคุมเอง`);
}
// nothing to do at this level: hunt fitting monsters until a quest unlocks
function trainingMob(p) {
  let best = null;
  for (const [type, d] of Object.entries(MOBS)) {
    if (d.boss || d.lvl > p.lvl + 1) continue;
    if (!mapWith((id) => spawnsOf(id).some((sp) => sp.type === type && !sp.event))) continue;
    const r = routeTo(p, mapWith((id) => spawnsOf(id).some((sp) => sp.type === type && !sp.event)));
    if (!r || r.blocked) continue;
    if (!best || d.lvl > MOBS[best].lvl) best = type;
  }
  return best;
}
function startTraining(p) {
  const mob = trainingMob(p);
  if (!mob) { if (p.auto) autoStop(p, '🧭 ทำเควสอัตโนมัติเสร็จแล้ว — ตอนนี้ไม่มีอะไรต้องทำ'); else sysMsg(p, '🧭 ตอนนี้ไม่มีอะไรต้องทำ'); return; }
  const was = p.auto && p.auto.train;
  p.auto = { q: null, train: mob, t: 0, wait: 0 };
  if (was !== mob) sysMsg(p, `🧭 ยังไม่มีเควสสำหรับเลเวลนี้ — เก็บเลเวลกับ ${MOBS[mob].name} อัตโนมัติจนกว่าจะมีเควสใหม่`);
}
// how to get the item a collect quest needs
function itemSource(p, item) {
  for (const [code, node] of Object.entries(NODES)) {
    if (node.drops.some(([id]) => id === item) && p.life[node.skill].l >= node.lvl) return { node: Number(code) };
  }
  if (FISHING.drops.some(([id]) => id === item)) return { fish: true };
  const mob = Object.entries(MOBS).filter(([, m]) => m.drops.some(([id]) => id === item)).sort((a, b) => a[1].lvl - b[1].lvl)[0];
  return mob ? { kill: mob[0] } : null;
}
function mapWith(test) {
  // every map of the world, nearest lands first and the village last (it was only the first seven once,
  // so quests for monsters of the far zones said the monster could not be found)
  return WORLD_ORDER.find((id) => id !== 'town' && test(id)) || (test('town') ? 'town' : null);
}
// walk somewhere on another map, or return false when already there
function autoTravel(p, dest) {
  const r = routeTo(p, dest);
  if (!r) { autoStop(p, '🧭 ทำเควสอัตโนมัติ: หาทางไปไม่เจอ'); return true; }
  if (r.blocked) { autoStop(p, `🧭 หยุดทำเควสอัตโนมัติ: เส้นทางนี้ต้อง Lv ${r.blocked}`); return true; }
  if (r.here) return false;
  if (!p.path.length) p.path = findPath(maps[p.map], p.x, p.y, r.pt.x + 0.5, r.pt.y + 0.5, 4000) || [];
  if (!p.path.length) autoStop(p, '🧭 ทำเควสอัตโนมัติ: ไปถึงประตูไม่ได้');
  return true;
}
function autoNpc(p, nid, then) {
  const home = npcHome(nid);
  if (!home) { autoStop(p, '🧭 ทำเควสอัตโนมัติ: ตอนนี้คนนั้นไม่อยู่'); return; }
  if (autoTravel(p, home.map.id)) return;
  const npc = home.npc;
  if (dist(p, npc) <= 2.2) { p.path = []; then(npc); return; }
  if (!p.path.length) p.path = pathNextTo(maps[p.map], p, Math.floor(npc.x), Math.floor(npc.y)) || [];
}
function autoHunt(p, type) {
  const dest = mapWith((id) => spawnsOf(id).some((sp) => sp.type === type && (!sp.event || eventActive(sp.event))));
  if (!dest) { autoStop(p, '🧭 ทำเควสอัตโนมัติ: ตอนนี้หามอนสเตอร์ตัวนั้นไม่เจอ'); return; }
  if (autoTravel(p, dest)) return;
  const cur = p.target && mobs.get(p.target);
  if (cur && cur.map === p.map) return;
  let best = null, bd = Infinity;
  for (const m of mobs.values()) if (m.map === p.map && m.type === type) { const d = dist(p, m); if (d < bd) { bd = d; best = m; } }
  if (best) { p.target = best.id; p.repath = 0; return; }
  // none alive yet: wait in their area
  const sp = spawnsOf(baseMap(p.map)).find((x) => x.type === type);
  if (sp && sp.area && !p.path.length) {
    const [ax, ay, aw, ah] = sp.area;
    p.path = findPath(maps[p.map], p.x, p.y, ax + aw / 2, ay + ah / 2, 4000) || [];
  }
}
// ---------------------------------------------------------------- online list and world map
function sendOnline(p) {
  const list = [...players.values()].filter((o) => o === p || !gmHidden(o) || seesAll(p)).map((o) => ({
    id: o.id, n: o.name, l: o.lvl, rb: o.rb || 0, ur: o.ur || 0, job: jobName(o.job, o.tier, o.branch),
    map: (maps[baseMap(o.map)] || maps[o.map])?.name || '', g: o.guild || '', me: o === p ? 1 : 0, cp: o.cp || 0,
  })).sort((a, b) => b.me - a.me || b.ur - a.ur || b.rb - a.rb || b.l - a.l).slice(0, 200);
  send(p, { t: 'online', list, n: players.size });
}
const WORLD_ORDER = ['town', 'meadow', 'cave', 'depths', 'ruins', 'highlands', 'cloudpass', ...ZONES.flatMap((z) => [z.id, ...WINGS.filter((w) => w.parent === z.id).map((w) => w.id)])];
function sendWorld(p) {
  const here = baseMap(p.map);
  const list = WORLD_ORDER.filter((id) => maps[id] || id === 'ruins').map((id) => {
    const m = maps[id], sp = spawnsOf(id).filter((x) => !x.event);
    const lv = sp.filter((x) => !MOBS[x.type].boss).map((x) => (x.st && x.st.lvl) || MOBS[x.type].lvl);
    const boss = [...new Set(sp.filter((x) => MOBS[x.type].boss).map((x) => MOBS[x.type].name))];
    const r = id === here ? { here: true } : routeTo(p, id);
    return {
      id, name: id === 'ruins' ? 'Sunken Ruins' : m.name, safe: !!(m && m.safe), min: (m && m.minLvl) || (id === 'ruins' ? 16 : 0),
      lv: lv.length ? [Math.min(...lv), Math.max(...lv)] : null, boss, here: id === here ? 1 : 0,
      ok: !!r && !r.blocked, need: r && r.blocked ? r.blocked : 0,
      pop: [...players.values()].filter((o) => baseMap(o.map) === id && !gmHidden(o)).length,
    };
  });
  send(p, { t: 'world', list });
}
function startGo(p, dest, hunt) {
  if (p.dead || p.link || !WORLD_ORDER.includes(dest) || autoLocked(p)) return;
  if (baseMap(p.map) === dest) { if (hunt && !maps[p.map].safe) startHunt(p, typeof hunt === 'string' ? hunt : '*'); else sysMsg(p, '🗺️ คุณอยู่ที่นี่แล้ว · You are already here.'); return; }
  const r = routeTo(p, dest);
  if (!r) return sysMsg(p, '🗺️ หาทางไปไม่เจอ · No way there.');
  if (r.blocked) return sysMsg(p, `🔒 ทางไปต้อง Lv ${r.blocked} · The way needs level ${r.blocked}.`);
  p.auto = { q: null, go: dest, then: hunt ? (typeof hunt === 'string' ? 'hunt:' + hunt : 'hunt') : null, t: 0, wait: 0 };
  p.path = [];
  sysMsg(p, `🗺️ กำลังเดินไป ${dest === 'ruins' ? 'Sunken Ruins' : maps[dest].name}${hunt ? ' แล้วออโต้ล่ามอนต่อ' : ''} · แตะพื้นเพื่อหยุด`);
}

// auto-hunt: keep fighting one chosen monster type on the current map
const huntTypes = (mapId) => [...new Set(spawnsOf(baseMap(mapId)).filter((sp) => !sp.event || eventActive(sp.event)).map((sp) => sp.type))];
function startHunt(p, type) {
  if (p.dead || p.link || autoLocked(p)) return;
  if (maps[p.map].safe) return sysMsg(p, '🎯 ที่นี่ไม่มีมอนสเตอร์ ออกไปที่ทุ่งก่อน');
  const types = huntTypes(p.map);
  if (type === '*') type = null;
  else if (!types.includes(type)) return sysMsg(p, '🎯 มอนสเตอร์ตัวนั้นไม่ได้อยู่ในแมพนี้');
  p.auto = { q: null, hunt: type || '*', map: p.map, t: 0, wait: 0 };
  sysMsg(p, `🎯 ล่าอัตโนมัติ: ${type ? MOBS[type].name : 'ทุกตัว'} ในแมพนี้ — แตะพื้นหรือกดหยุดเพื่อควบคุมเอง`);
}
function autoHuntHere(p, a) {
  if (p.map !== a.map) return autoStop(p, '🎯 หยุดล่าอัตโนมัติ: คุณออกจากแมพแล้ว');
  const cur = p.target && mobs.get(p.target);
  if (cur && cur.map === p.map) return;
  let best = null, bd = Infinity;
  for (const m of mobs.values()) {
    if (m.map !== p.map || (a.hunt !== '*' && m.type !== a.hunt)) continue;
    if (a.hunt === '*' && MOBS[m.type].boss && !maps[p.map].instance) continue; // in a private hall auto takes the bosses too
    const d = dist(p, m);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) { p.target = best.id; p.repath = 0; return; }
  if (a.hunt === '*') return;
  const sp = spawnsOf(baseMap(p.map)).find((x) => x.type === a.hunt);
  if (sp && sp.area && !p.path.length && Math.hypot(sp.area[0] + sp.area[2] / 2 - p.x, sp.area[1] + sp.area[3] / 2 - p.y) > 3) {
    const [ax, ay, aw, ah] = sp.area;
    p.path = findPath(maps[p.map], p.x, p.y, ax + aw / 2, ay + ah / 2, 4000) || [];
  }
}
function autoGatherNode(p, code) {
  const dest = mapWith((id) => maps[id] && maps[id].obj.some((row) => row.includes(code)));
  if (!dest) { autoStop(p, '🧭 ทำเควสอัตโนมัติ: ไม่มีอะไรให้เก็บ'); return; }
  if (autoTravel(p, dest)) return;
  const map = maps[p.map];
  let best = null, bd = Infinity;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (map.obj[y][x] !== code || map.dep?.has(y * map.w + x)) continue;
    const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
    if (d < bd) { bd = d; best = [x, y]; }
  }
  if (best) startGatherAt(p, best[0], best[1]);
}
// Auto settings the player picks: which skills auto may cast (by id, so a job change keeps them)
// and the HP / MP percentages at which it drinks a potion (0 = never).
const AUTO_DEF = { off: [], hp: 35, mp: 20 };
function autoCfgOf(c) {
  c = c && typeof c === 'object' ? c : {};
  const pctOf = (v, d) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(90, Math.round(Number(v) / 5) * 5)) : d);
  return { off: Array.isArray(c.off) ? [...new Set(c.off.filter((k) => typeof k === 'string' && k.length < 40))].slice(0, 40) : [], hp: pctOf(c.hp, AUTO_DEF.hp), mp: pctOf(c.mp, AUTO_DEF.mp) };
}
// a boss other than the one we are fighting inside a splash: auto must not wake it up
const bossNear = (p, c, r, m) => [...mobs.values()].some((o) => o.map === p.map && o !== m && MOBS[o.type].boss && Math.hypot(o.x - c.x, o.y - c.y) <= r + 0.5);
// one skill per auto step: heals and buffs when they help, attacks when the target is in reach
function autoSkill(p, m, s) {
  const cfg = p.autoCfg || AUTO_DEF, list = pSkills(p);
  for (let i = 0; i < list.length; i++) {
    const sk = list[i];
    if (cfg.off.includes(sk.id) || !skillUnlocked(p, sk) || p.skillCds[i] > 0 || p.mp < sk.mp) continue;
    const near = (r) => [...players.values()].filter((o) => o.map === p.map && !o.link && dist(o, p) <= r);
    let go = false;
    if (sk.kind === 'heal') go = near(sk.radius).some((o) => !o.dead && o.hp < stats(o).maxHp * 0.6);
    else if (sk.kind === 'revive') go = near(sk.radius).some((o) => o.dead);
    else if (sk.kind === 'buff') go = !(p.buffs[sk.id] && p.buffs[sk.id].until > clock());
    else if (sk.kind === 'pbuff') go = near(sk.radius).some((o) => !o.dead && !(o.buffs[sk.id] && o.buffs[sk.id].until > clock()));
    else if (sk.kind === 'aoeSelf') go = [...mobs.values()].some((o) => o.map === p.map && dist(o, p) <= sk.radius) && !bossNear(p, p, sk.radius, m);
    else go = !!m && dist(p, m) <= s.range + 0.3 && !(['aoe', 'chain'].includes(sk.kind) && bossNear(p, m, sk.kind === 'chain' ? 4 : sk.radius, m));
    if (go) { useSkill(p, i); return true; }
  }
  return false;
}
function tickAuto(p, dt) {
  const a = p.auto;
  if (!a || p.dead || p.link) return;
  if (p.autoHold) { if (p.step || clock() < p.autoHold) return; p.autoHold = 0; }
  if (p.trade || p.gather || p.act) return;
  a.t -= dt;
  if (a.t > 0) return;
  a.t = 0.4;
  const s = stats(p);
  // drink a potion when low (the player sets the percentages; 0 turns it off)
  const cfg = p.autoCfg || AUTO_DEF;
  const drink = (ids) => { const i = ids.map((id) => p.inv.findIndex((x) => x.id === id)).find((k) => k >= 0); if (i !== undefined) useItem(p, i); };
  if (cfg.hp && p.hp < s.maxHp * cfg.hp / 100 && p.potCd <= 0) drink(['hi_hp_potion', 'hp_potion']);
  else if (cfg.mp && p.mp < s.maxMp * cfg.mp / 100 && p.potCd <= 0) drink(['hi_mp_potion', 'mp_potion']);
  // fight back against anything attacking us
  if (!p.target) {
    for (const m of mobs.values()) if (m.map === p.map && m.target === p.id && dist(p, m) < 6) { p.target = m.id; p.repath = 0; return; }
  } else {
    const m = mobs.get(p.target);
    if (m && m.map === p.map) { autoSkill(p, m, s); return; }
  }
  if (a.hunt) return autoHuntHere(p, a);
  if (a.npc) return autoNpc(p, a.npc, (npc) => { p.auto = null; talkNpc(p, npc); });
  if (a.go) {
    if (autoTravel(p, a.go)) return;
    const then = a.then;
    p.auto = null;
    sysMsg(p, `🗺️ ถึง ${maps[p.map].name} แล้ว · Arrived.`);
    if (then && then.startsWith('hunt') && !maps[p.map].safe) startHunt(p, then.slice(5) || '*');
    return;
  }
  if (!a.q) {
    const nq = pickAutoQuest(p);
    if (nq) { a.q = nq; a.train = null; sysMsg(p, `🧭 ปลดล็อกเควสใหม่: ${QUESTS[nq].name}`); return; }
    const mob = trainingMob(p);
    if (mob && mob !== a.train) { a.train = mob; sysMsg(p, `🧭 เก็บเลเวลกับ ${MOBS[mob].name}`); }
    if (!mob) return autoStop(p, '🧭 ทำเควสอัตโนมัติเสร็จแล้ว — ตอนนี้ไม่มีอะไรต้องทำ');
    return autoHunt(p, mob);
  }
  const id = a.q, q = QUESTS[id], st = questState(p, id);
  if (st === 'done') {
    const next = Object.keys(QUESTS).find((k) => QUESTS[k].prev === id && questState(p, k) === 'available');
    if (next) { a.q = next; sysMsg(p, `🧭 เควสถัดไป: ${QUESTS[next].name}`); return; }
    const other = pickAutoQuest(p);
    if (other && other !== id) { a.q = other; sysMsg(p, `🧭 เควสถัดไป: ${QUESTS[other].name}`); return; }
    return startTraining(p);
  }
  if (st === 'locked') return startTraining(p);
  if (st === 'available') return autoNpc(p, q.giver, (npc) => npcOption(p, npc.id, 'qy:' + id));
  if (st === 'ready') {
    if (q.choose) return autoNpc(p, q.turnin, (npc) => { talkNpc(p, npc); autoStop(p, '🧭 เลือกสายอาชีพของคุณที่ อาจารย์เคล · Choose your path.'); });
    return autoNpc(p, q.turnin, (npc) => npcOption(p, npc.id, 'qt:' + id));
  }
  const o = q.obj;
  if (o.kill && MOBS[o.kill].trial) {
    if (p.trialMob && mobs.has(p.trialMob)) { if (!p.target) { p.target = p.trialMob; p.repath = 0; } return; }
    return autoNpc(p, q.giver, (npc) => npcOption(p, npc.id, 'trial'));
  }
  if (o.talk) return autoNpc(p, o.talk, (npc) => talkNpc(p, npc, true));
  if (o.kill) return autoHunt(p, o.kill);
  if (o.visit) { if (!autoTravel(p, o.visit)) { /* arriving completes it */ } return; }
  if (o.collect) {
    const src = itemSource(p, o.collect);
    if (!src) return autoStop(p, '🧭 ทำเควสอัตโนมัติ: ไม่รู้ว่าจะหาไอเทมนั้นได้ที่ไหน');
    if (src.node) return autoGatherNode(p, src.node);
    if (src.kill) return autoHunt(p, src.kill);
    if (src.fish) { if (!autoTravel(p, 'meadow')) startGatherAt(p, 26, 9); return; }
  }
}

// ---------------------------------------------------------------- crafting & gathering
function craft(p, r, n) {
  const rec = RECIPES[r];
  if (!rec || !p.craftAt || !nearNpc(p, p.craftAt)) return;
  if (p.life.craft.l < rec.lvl) return sysMsg(p, `ต้องมี Crafting Lv ${rec.lvl}`);
  n = Math.max(1, Math.min(20, Math.floor(Number(n) || 1)));
  let made = 0;
  for (let k = 0; k < n; k++) {
    if (Object.entries(rec.ing).some(([id, c]) => countItem(p, id) < c)) break;
    const test = invCopy(p.inv);
    for (const [id, c] of Object.entries(rec.ing)) invTake(test, id, c);
    if (invAdd(test, rec.out, rec.n) < rec.n) { sysMsg(p, 'กระเป๋าเต็ม'); break; }
    for (const [id, c] of Object.entries(rec.ing)) takeItem(p, id, c);
    addItem(p, rec.out, rec.n, 0, 'craft');
    gainLife(p, 'craft', 6 + rec.lvl * 4);
    made++;
  }
  if (!made) return sysMsg(p, 'วัตถุดิบไม่พอ');
  fx(p.map, { k: 'craft', id: p.id });
  sysMsg(p, `🔨 สร้าง ${ITEMS[rec.out].name} ×${rec.n * made} สำเร็จ`);
}

function stopGather(p) {
  if (p.gather) { p.gather = null; send(p, { t: 'cast', dur: 0 }); }
}
function gatherKind(map, x, y) {
  const o = map.obj[y]?.[x];
  if (o === undefined) return null;
  if (NODES[o]) return 'node';
  if (o === O.CROP && map.isle) return 'harvest';
  if (map.ground[y][x] === G.WATER && !map.isle) return 'fish';
  return null;
}
function startGatherAt(p, x, y) {
  const map = maps[p.map];
  x = Math.floor(Number(x)); y = Math.floor(Number(y));
  const kind = gatherKind(map, x, y);
  if (!kind || p.dead || p.link) return;
  if (kind === 'harvest' && map.owner !== p.key) return sysMsg(p, 'เฉพาะเจ้าของเท่านั้นที่เก็บเกี่ยวสวนนี้ได้');
  p.target = null; p.npc = null;
  p.act = { kind, x, y, reach: kind === 'fish' ? 3.6 : 1.8 };
  if (Math.hypot(p.x - (x + 0.5), p.y - (y + 0.5)) <= p.act.reach) { p.path = []; return; }
  const path = pathNextTo(map, p, x, y, kind === 'fish' ? 3 : 1);
  if (!path) { p.act = null; return sysMsg(p, 'ไปถึงตรงนั้นไม่ได้'); }
  p.path = path;
}
function beginGather(p) {
  const a = p.act, map = maps[p.map];
  p.act = null;
  if (gatherKind(map, a.x, a.y) !== a.kind) return;
  const key = a.y * map.w + a.x;
  if (a.kind === 'node') {
    const node = NODES[map.obj[a.y][a.x]];
    if (map.dep?.has(key)) return sysMsg(p, `${node.name} หมดแล้ว อีกสักพักจะงอกใหม่`);
    if (p.life[node.skill].l < node.lvl) return sysMsg(p, `ต้องมี ${LIFE[node.skill]} Lv ${node.lvl}`);
  }
  const dur = a.kind === 'fish' ? 3 : a.kind === 'harvest' ? 1 : 2;
  p.gather = { ...a, until: clock() + dur, dur };
  p.dir = a.x + 0.5 - (a.y + 0.5) - (p.x - p.y) >= 0 ? 1 : -1;
  const label = a.kind === 'fish' ? 'Fishing…' : a.kind === 'harvest' ? 'Harvesting…' : NODES[map.obj[a.y][a.x]].skill === 'herb' ? 'Gathering…' : 'Mining…';
  send(p, { t: 'cast', dur, label });
  fx(p.map, { k: 'gather', id: p.id, g: a.kind === 'node' ? NODES[map.obj[a.y][a.x]].skill : a.kind });
}
function rollDrops(p, drops) {
  const got = [];
  for (const [id, a, b, chance] of drops) {
    if (Math.random() >= chance) continue;
    const n = randi(a, b);
    if (giveOrDrop(p, id, n, 'gather')) got.push(`${ITEMS[id].icon} ${ITEMS[id].name} ×${n}`);
  }
  return got;
}
function finishGather(p) {
  const g = p.gather, map = maps[p.map];
  p.gather = null;
  if (gatherKind(map, g.x, g.y) !== g.kind) return;
  const key = g.y * map.w + g.x;
  let got = [];
  if (g.kind === 'node') {
    if (map.dep?.has(key)) return;
    const node = NODES[map.obj[g.y][g.x]];
    got = rollDrops(p, node.drops);
    gainLife(p, node.skill, node.exp);
    (map.dep ||= new Map()).set(key, clock() + node.respawn);
    toMap(p.map, { t: 'dep', list: [...map.dep.keys()] });
  } else if (g.kind === 'fish') {
    const lvl = p.life.fishing.l;
    if (lvl >= FISHING.rare[1] && Math.random() < FISHING.rare[2]) got = rollDrops(p, [[FISHING.rare[0], 1, 1, 1]]);
    else if (Math.random() < 0.75) got = rollDrops(p, FISHING.drops);
    gainLife(p, 'fishing', FISHING.exp);
    if (!got.length) sysMsg(p, '🎣 ปลาหลุดไปแล้ว…');
  } else if (g.kind === 'harvest') {
    map.obj[g.y][g.x] = O.NONE;
    map.isleData.plots = map.isleData.plots.filter((pl) => !(pl.x === g.x && pl.y === g.y));
    toMap(p.map, { t: 'tile', x: g.x, y: g.y, o: 0 });
    got = rollDrops(p, [['sunpetal', 2, 3, 1], ['mooncap_herb', 1, 3, 0.8], ['sky_seed', 1, 1, 0.5]]);
    gainLife(p, 'herb', 15);
  }
  if (got.length) sysMsg(p, `เก็บได้ ${got.join(', ')}`);
  markSave(p);
}
// regrow gathering nodes and crops
setInterval(() => {
  const t = clock(), now = Date.now();
  for (const map of Object.values(maps)) {
    if (map.dep?.size) {
      let changed = false;
      for (const [k, until] of map.dep) if (until <= t) { map.dep.delete(k); changed = true; }
      if (changed) toMap(map.id, { t: 'dep', list: [...map.dep.keys()] });
    }
    if (map.isle) {
      for (const pl of map.isleData.plots) {
        if (pl.until <= now && map.obj[pl.y][pl.x] === O.SPROUT) { map.obj[pl.y][pl.x] = O.CROP; toMap(map.id, { t: 'tile', x: pl.x, y: pl.y, o: O.CROP }); }
      }
    }
  }
}, 1000);

// ---------------------------------------------------------------- Shop Puppet vendors
function vendorSpotError(p) {
  const map = maps.town;
  if (vendors.size >= 16) return 'ตลาดเต็มแล้วตอนนี้';
  if (map.npcs.some((n) => dist(n, p) < 2.5)) return 'ใกล้ชาวบ้านเกินไป — ขยับออกไปอีกนิด';
  if ([...vendors.values()].some((v) => dist(v, p) < 2)) return 'ใกล้แผงร้านอื่นเกินไป';
  if (map.portals.some((o) => Math.hypot(o.x + 0.5 - p.x, o.y + 0.5 - p.y) < 3)) return 'อย่าตั้งขวางประตู';
  return null;
}
function createVendor(p, msg) {
  if (p.map !== 'town' || vendors.has(p.key) || p.dead || p.trade) return;
  const pi = p.inv.findIndex((s) => s.id === 'shop_puppet');
  if (pi < 0) return;
  const err = vendorSpotError(p);
  if (err) return sysMsg(p, err);
  const title = String(msg.title || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 24) || `${p.name}'s stall`;
  const want = Array.isArray(msg.items) ? msg.items.slice(0, 8) : [];
  const seen = new Set(), list = [];
  for (const e of want) {
    const i = Number(e.i), n = Math.floor(Number(e.n)), price = Math.floor(Number(e.price));
    const s = p.inv[i];
    if (!s || seen.has(i) || s.id === 'shop_puppet' || !(n >= 1 && n <= s.n) || !(price >= 1 && price <= 10000000)) continue;
    seen.add(i); list.push({ i, id: s.id, n, price, p: plusOf(s) });
  }
  if (!list.length) return sysMsg(p, 'เลือกของที่จะขายอย่างน้อย 1 ชิ้น');
  // take items by id so slot shifts cannot confuse us
  for (const e of list) invTake(p.inv, e.id, e.n, e.p);
  invTake(p.inv, 'shop_puppet', 1);
  markInv(p);
  const v = { owner: p.key, name: p.name, title, x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5, items: list.map(({ id, n, price, p: pl }) => (pl ? { id, n, price, p: pl } : { id, n, price })), earnings: 0 };
  vendors.set(p.key, v);
  db.saveVendor(v); markSave(p); flushSaves();
  log('vendor_open', p.key, { items: v.items });
  toMap('town', { t: 'vendors', list: vendorList() });
  sysMsg(p, '🎎 Shop Puppet ของคุณเปิดร้านแล้ว — ขายได้แม้ตอนออฟไลน์!');
}
function vendorView(p, owner) {
  const v = vendors.get(owner);
  if (!v || p.map !== 'town') return;
  if (v.owner !== p.key && dist(v, p) > NPC_RANGE) return;
  send(p, { t: 'vshop', owner: v.owner, name: v.name, title: v.title, items: v.items, mine: v.owner === p.key, earnings: v.owner === p.key ? v.earnings : undefined });
}
// The market board lists every stall's goods and can buy from anywhere for a delivery fee that leaves the world.
const MARKET = { fee: 0.05, minLvl: 10, max: 300 };
const marketMsg = (p) => ({ t: 'market', fee: Math.round(MARKET.fee * 100), minLvl: MARKET.minLvl,
  list: [...vendors.values()].filter((v) => v.owner !== p.key).flatMap((v) => v.items.map((e, k) => ({ o: v.owner, s: v.name, k, id: e.id, n: e.n, p: e.p || 0, price: e.price })))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.price - b.price)).slice(0, MARKET.max) });
function vendorBuy(p, owner, k, n, far = null) {
  const v = vendors.get(owner);
  if (!v || v.owner === p.key || p.dead) return;
  if (far ? bestLvl(p) < MARKET.minLvl : p.map !== 'town' || dist(v, p) > NPC_RANGE) return;
  const e = v.items[Number(k)];
  n = Math.floor(Number(n) || 1);
  if (far && (!e || e.id !== far.id || e.price !== far.price)) { sysMsg(p, 'ของชิ้นนี้ถูกซื้อไปแล้วหรือเปลี่ยนราคา'); return send(p, marketMsg(p)); }
  if (!e || n < 1 || n > e.n) return;
  const cost = e.price * n, fee = far ? Math.ceil(cost * MARKET.fee) : 0;
  if (p.gold < cost + fee) return sysMsg(p, far ? `gold ไม่พอ (ราคา ${cost.toLocaleString()} + ค่าส่ง ${fee.toLocaleString()})` : 'gold ไม่พอ');
  const test = invCopy(p.inv);
  if (invAdd(test, e.id, n, e.p) < n) return sysMsg(p, 'กระเป๋าเต็ม');
  addItem(p, e.id, n, e.p, null);
  addGold(p, -cost, 'vendor_buy', e.id, { n, from: v.owner });
  if (fee) addGold(p, -fee, 'market_fee', e.id);
  e.n -= n;
  if (!e.n) v.items.splice(Number(k), 1);
  const tax = cost >= TRADE_TAX.from ? Math.floor(cost * TRADE_TAX.rate) : 0; // dear sales lose a tenth: gold leaves the world
  v.earnings += cost - tax;
  db.tx(() => { db.saveVendor(v); db.saveCharacter(p.key, charRecord(p)); });
  toSave.delete(p);
  log('vendor_buy', p.key, { from: v.owner, id: e.id, n, cost });
  sysMsg(p, `ซื้อ ${ITEMS[e.id].name} ×${n} ราคา ${cost} gold${fee ? ` + ค่าส่ง ${fee} gold` : ''}`);
  const o = [...players.values()].find((x) => x.key === v.owner);
  if (o) sysMsg(o, `🎎 ร้านของคุณขาย ${ITEMS[e.id].name} ×${n} ได้ ${cost.toLocaleString()} gold!${tax ? ` (หักภาษีการค้า ${Math.round(TRADE_TAX.rate * 100)}% = ${tax.toLocaleString()} เหลือ ${(cost - tax).toLocaleString()})` : ''}`);
  if (far) send(p, marketMsg(p)); else vendorView(p, owner);
}
function vendorClose(p) {
  const v = vendors.get(p.key);
  if (!v) return;
  const test = invCopy(p.inv);
  for (const e of [...v.items, { id: 'shop_puppet', n: 1 }]) if (invAdd(test, e.id, e.n, e.p) < e.n) return sysMsg(p, 'เคลียร์ที่ในกระเป๋าก่อนเก็บของกลับ');
  for (const e of v.items) addItem(p, e.id, e.n, e.p, null);
  addItem(p, 'shop_puppet', 1, 0, null);
  addGold(p, v.earnings, 'vendor_take');
  vendors.delete(p.key);
  db.tx(() => { db.deleteVendor(p.key); db.saveCharacter(p.key, charRecord(p)); });
  toSave.delete(p);
  log('vendor_close', p.key, { earnings: v.earnings });
  sysMsg(p, `🎎 ปิดร้านแล้ว ได้รับ ${v.earnings} gold`);
  toMap('town', { t: 'vendors', list: vendorList() });
  send(p, { t: 'vshop', closed: true });
}

// ---------------------------------------------------------------- parties, guilds, invites
let nextParty = 1;
function partyInfo(p) {
  const party = p.party && parties.get(p.party);
  if (!party) return null;
  return {
    leader: party.leader, members: party.members.map((id) => players.get(id)).filter(Boolean).map((o) => {
      const s = stats(o);
      return { id: o.id, n: o.name, l: o.lvl, j: o.job, hp: o.hp, mh: s.maxHp, mp: o.mp, mm: s.maxMp, map: maps[o.map]?.name || '', same: o.map === p.map, dead: o.dead ? 1 : 0 };
    }),
  };
}
function leaveParty(p, quiet) {
  const party = p.party && parties.get(p.party);
  p.party = null;
  if (!party) return;
  party.members = party.members.filter((id) => id !== p.id);
  if (!quiet) for (const id of party.members) { const o = players.get(id); if (o) sysMsg(o, `${p.name} ออกจากปาร์ตี้`); }
  if (party.members.length <= 1) {
    for (const id of party.members) { const o = players.get(id); if (o) { o.party = null; sysMsg(o, 'ปาร์ตี้ถูกยุบแล้ว'); } }
    parties.delete(party.id);
  } else if (party.leader === p.id) party.leader = party.members[0];
}
function invite(p, target, kind) {
  if (!target || target === p) return;
  if (target.invite && target.invite.until > clock()) return sysMsg(p, `${target.name} ไม่ว่างอยู่`);
  target.invite = { kind, from: p.id, until: clock() + 30 };
  const text = {
    party: `${p.name} ชวนคุณเข้าปาร์ตี้`,
    guild: `${p.name} ชวนคุณเข้ากิลด์ «${p.guild}»`,
    trade: `${p.name} ขอแลกเปลี่ยนของกับคุณ`,
    link: `${p.name} ขอ Soul Link เข้ามาในตัวคุณ วิญญาณของเขาจะเดินทางไปกับคุณและทำให้คุณแข็งแกร่งขึ้น`,
    mentor: `🎓 ${p.name} ขอรับคุณเป็นลูกศิษย์ — เมื่อคุณถึง Lv 20, 40, 60, 80 ทั้งสองคนได้รางวัล และได้ EXP +${Math.round(MENTOR.exp * 100)}% เมื่อพี่เลี้ยงอยู่ใกล้ ๆ`,
    duel: `⚔️ ${p.name} ท้าคุณดวล! (ไม่มีใครตาย — ใครเลือดเหลือ 10% ก่อนแพ้)`,
  }[kind];
  send(target, { t: 'invite', kind, from: p.name, text });
  sysMsg(p, `ส่งคำขอถึง ${target.name} แล้ว`);
}
function answerInvite(p, yes) {
  const inv = p.invite;
  p.invite = null;
  if (!inv || inv.until < clock()) return;
  const from = players.get(inv.from);
  if (!from) return sysMsg(p, 'ผู้เล่นคนนั้นออฟไลน์ไปแล้ว');
  if (!yes) return sysMsg(from, `${p.name} ปฏิเสธ`);
  if (inv.kind === 'dg') {
    if (p.party && p.party === from.party && !maps[p.map]?.instance) enterDungeon(p, inv.dg, inv.rank);
    return;
  }
  if (inv.kind === 'party') {
    if (p.party) leaveParty(p);
    let party = from.party && parties.get(from.party);
    if (!party) { party = { id: nextParty++, leader: from.id, members: [from.id] }; parties.set(party.id, party); from.party = party.id; }
    if (party.members.length >= PARTY_MAX) return sysMsg(p, 'ปาร์ตี้นั้นเต็มแล้ว');
    party.members.push(p.id); p.party = party.id;
    for (const id of party.members) { const o = players.get(id); if (o) sysMsg(o, `🤝 ${p.name} เข้าร่วมปาร์ตี้`); }
  } else if (inv.kind === 'mentor') {
    if (!canLearn(p) || !canMentor(from)) return;
    p.mentor = { key: from.key, name: from.name, got: [], done: 0 }; markSave(p);
    sysMsg(p, `🎓 ${from.name} เป็นพี่เลี้ยงของคุณแล้ว`); sysMsg(from, `🎓 ${p.name} เป็นลูกศิษย์ของคุณแล้ว`);
    mentorStep(p);
  } else if (inv.kind === 'guild') {
    if (p.guild || !from.guild || !db.getGuild(from.guild)) return;
    p.guild = from.guild; markSave(p); flushSaves();
    guildMsg(p.guild, `🏰 ${p.name} เข้าร่วมกิลด์!`);
  } else if (inv.kind === 'trade') {
    if (p.trade || from.trade) return sysMsg(p, 'กำลังแลกเปลี่ยนอยู่แล้ว');
    if (from.map !== p.map || dist(from, p) > 8) return sysMsg(p, 'อยู่ไกลเกินไปที่จะแลกเปลี่ยน');
    const t = { a: from.id, b: p.id, offer: { [from.id]: { items: [], gold: 0, ok: false }, [p.id]: { items: [], gold: 0, ok: false } } };
    from.trade = t; p.trade = t;
    sendTrade(t);
  } else if (inv.kind === 'duel') {
    startDuel(from, p);
  } else if (inv.kind === 'link') {
    // `from` becomes the linker, `p` is the host
    if (from.link || from.linkedBy || p.link || p.linkedBy || from.dead || p.dead) return sysMsg(p, 'ตอนนี้ Soul Link ไม่ได้');
    if (from.map !== p.map || dist(from, p) > 5) return sysMsg(p, 'อยู่ไกลกันเกินไปที่จะ Soul Link');
    from.link = p.id; p.linkedBy = from.id;
    from.path = []; from.target = null; from.act = null; stopGather(from);
    if (from.kin) { from.kinBack = !!from.kin.out; from.kin.out = false; } // the Kin waits and comes back out when the link ends
    fx(p.map, { k: 'link', id: p.id, from: from.id });
    sysMsg(p, `💞 ${from.name} Soul Link กับคุณแล้ว! ATK และ DEF +15%`);
    sysMsg(from, `💞 คุณ Soul Link กับ ${p.name} แล้ว ใช้สกิลได้จากในร่าง ได้ EXP 10% ของเขา และช่วยลดดาเมจที่เขาโดน`);
  }
}
// ---------------------------------------------------------------- duels (friendly PvP: nobody dies, loser stops at 10% HP)
const DUEL_TIME = 120, DUEL_RANGE = 15, DUEL_DMG = 0.5;
function duelFoe(p) {
  if (!p.duel || clock() < p.duel.start) return null;
  const o = players.get(p.duel.with);
  return o && o.duel && o.duel.with === p.id && o.map === p.map && !o.dead ? o : null;
}
function startDuel(a, b) {
  if (a.duel || b.duel) return sysMsg(b, 'มีคนใดคนหนึ่งกำลังดวลอยู่');
  if (a.dead || b.dead || a.link || b.link || a.linkedBy || b.linkedBy || a.trade || b.trade) return sysMsg(b, 'ตอนนี้ดวลไม่ได้');
  if (a.map !== b.map || dist(a, b) > 8) return sysMsg(b, 'อยู่ไกลกันเกินไปที่จะดวล');
  const t = clock();
  for (const [p, o] of [[a, b], [b, a]]) {
    autoStop(p);
    p.duel = { with: o.id, start: t + 3, until: t + 3 + DUEL_TIME };
    p.target = null;
    send(p, { t: 'duel', with: o.name, id: o.id, start: 3, time: DUEL_TIME });
    sysMsg(p, `⚔️ ดวลกับ ${o.name} เริ่มใน 3 วินาที! ใครเลือดเหลือ 10% ก่อนแพ้ ไม่มีใครตาย`);
  }
  fx(a.map, { k: 'duel', a: a.id, b: b.id });
}
function endDuel(p, winner, why) {
  const o = p.duel && players.get(p.duel.with);
  for (const x of [p, o]) {
    if (!x || !x.duel) continue;
    x.duel = null;
    if (x.target && x.target[0] === 'p') x.target = null;
    send(x, { t: 'duel', end: true, win: winner ? winner.name : null, why });
  }
  const names = o ? `${p.name} กับ ${o.name}` : p.name;
  if (winner) {
    const loser = winner === p ? o : p;
    const text = `⚔️ ${winner.name} ชนะการดวลกับ ${loser ? loser.name : '?'}${why ? ` (${why})` : ''}!`;
    toMap(winner.map, { t: 'chat', sys: true, text });
    if (loser && loser.map !== winner.map) sysMsg(loser, text);
    fx(winner.map, { k: 'duelwin', id: winner.id });
  } else for (const x of [p, o]) if (x) sysMsg(x, `⚔️ การดวลระหว่าง ${names} จบลง${why ? `: ${why}` : ''}`);
}
function tickDuel(p) {
  if (!p.duel) return;
  const o = players.get(p.duel.with);
  if (!o || !o.duel || o.duel.with !== p.id) return endDuel(p, p, 'คู่ต่อสู้ออกไปแล้ว');
  if (p.id > o.id) return; // one side checks the shared rules
  const t = clock();
  if (p.map !== o.map) return endDuel(p, null, 'มีคนออกนอกพื้นที่');
  if (dist(p, o) > DUEL_RANGE) return endDuel(p, null, 'อยู่ห่างกันเกินไป');
  if (t > p.duel.until) {
    const ra = p.hp / stats(p).maxHp, rb = o.hp / stats(o).maxHp;
    return endDuel(p, Math.abs(ra - rb) < 0.01 ? null : ra > rb ? p : o, 'หมดเวลา');
  }
}
function damageDuel(p, o, mult, opts = {}) {
  const ps = stats(p), os = stats(o);
  const crit = Math.random() < ps.crit;
  if (opts.skill) mult *= ps.power;
  const dmg = Math.max(1, Math.round((ps.atk * mult * rand(0.9, 1.1) * (crit ? 1.6 : 1) - os.def * 0.5 * (opts.defMult ?? 1)) * DUEL_DMG));
  const floor = Math.ceil(os.maxHp * 0.1);
  o.hp = Math.max(floor, o.hp - dmg); o.combatT = 4; p.combatT = 4;
  fx(o.map, { k: 'dmg', x: r1(o.x), y: r1(o.y), v: dmg, c: crit ? 1 : 0, to: 'p', id: o.id });
  if (o.hp <= floor) endDuel(p, p, null);
  return crit;
}

function breakLink(l, why) {
  if (!l || !l.link) return;
  const host = players.get(l.link);
  l.link = null;
  if (l.kin && l.kinBack) { l.kin.out = true; l.kin.target = null; }
  l.kinBack = false;
  if (host) { host.linkedBy = null; clampVitals(host); if (why) sysMsg(host, `💔 Soul Link กับ ${l.name} สิ้นสุดลง`); }
  if (host) { l.x = host.x + 0.6; l.y = host.y + 0.6; if (maps[l.map].blocked(l.x, l.y)) { l.x = host.x; l.y = host.y; } }
  fx(l.map, { k: 'puff2', x: r1(l.x), y: r1(l.y) });
  if (why) sysMsg(l, why);
}
// guild level (from runs against The Unbroken and gold given to the fund), its EXP bonus, and the weekly activity chest
const GUILD = { lvls: [0, 20, 60, 140, 300, 600, 1000, 1600, 2400, 3500], expPer: 0.01, donate: 100000, donateExp: 5, donateDay: 10, chest: [10, 30, 70], chestGold: 20000, chestDust: 10 };
const guildLv = new Map(); // lower-case guild name -> level
const gLvOf = (exp) => GUILD.lvls.filter((n) => exp >= n).length;
const guildLvl = (name) => { const k = name.toLowerCase(); if (!guildLv.has(k)) guildLv.set(k, gLvOf(Math.floor(db.guildExtra(name).exp) || 0)); return guildLv.get(k); };
const guildExp = (p) => (p.guild ? guildLvl(p.guild) * GUILD.expPer : 0);
// x: exp, w/n/dmg = this week's number, runs and damage; pw/pn = the week before it that had runs
function gx(name) {
  const x = db.guildExtra(name), w = weekNo();
  x.exp = Math.max(0, Math.floor(x.exp) || 0);
  if (x.w !== w) { if (x.n > 0) { x.pw = x.w; x.pn = x.n; } x.w = w; x.n = 0; x.dmg = 0; }
  return x;
}
function gxSave(name, x) { db.setGuildExtra(name, x); guildLv.set(name.toLowerCase(), gLvOf(x.exp)); }
function gAddExp(name, x, n) {
  const was = gLvOf(x.exp); x.exp += n; gxSave(name, x);
  if (gLvOf(x.exp) > was) guildMsg(name, `🏰 กิลด์ «${name}» ขึ้นเป็น Lv ${gLvOf(x.exp)}! สมาชิกได้ EXP จากมอนสเตอร์ +${gLvOf(x.exp)}%`);
}
// p.gr: w/n/g = this week's runs for guild g; lw/ln/lg = the week before; paid = the week whose chest was taken
function grOf(p) {
  const w = weekNo();
  if (!p.gr) p.gr = { w, n: 0, g: '', lw: 0, ln: 0, lg: '', paid: 0 };
  if (p.gr.w !== w) { if (p.gr.n > 0) { p.gr.lw = p.gr.w; p.gr.ln = p.gr.n; p.gr.lg = p.gr.g; } p.gr.w = w; p.gr.n = 0; p.gr.g = ''; }
  return p.gr;
}
function guildRun(p, dmg) {
  if (!p.guild || !db.getGuild(p.guild)) return;
  const x = gx(p.guild), r = grOf(p);
  x.n++; x.dmg = Math.round((x.dmg || 0) + dmg);
  if (r.g.toLowerCase() !== p.guild.toLowerCase()) { r.g = p.guild; r.n = 0; }
  r.n++; markSave(p);
  gAddExp(p.guild, x, 1);
}
const chestTier = (n) => GUILD.chest.filter((c) => n >= c).length;
function guildChest(p) {
  const x = gx(p.guild), r = grOf(p);
  const ok = x.pw && r.lw === x.pw && r.ln > 0 && r.paid !== x.pw && r.lg.toLowerCase() === p.guild.toLowerCase();
  return ok ? chestTier(x.pn || 0) : 0;
}
function guildMsg(name, text) {
  broadcast({ t: 'chat', sys: true, text }, (o) => o.guild && o.guild.toLowerCase() === name.toLowerCase());
}
const GUILD_RE = /^[\p{L}\p{M}\p{N} ]{3,16}$/u;
function guildCommand(p, args) {
  const [sub, ...rest] = args;
  if (sub === 'create') {
    const name = rest.join(' ').trim();
    if (p.guild) return sysMsg(p, 'คุณอยู่ในกิลด์อยู่แล้ว');
    if (!GUILD_RE.test(name)) return sysMsg(p, 'ชื่อกิลด์ต้องยาว 3-16 ตัว (ตัวอักษร ตัวเลข หรือเว้นวรรค)');
    if (db.getGuild(name)) return sysMsg(p, 'ชื่อกิลด์นี้มีคนใช้แล้ว');
    if (p.gold < GUILD_COST) return sysMsg(p, `ตั้งกิลด์ต้องใช้ ${GUILD_COST} gold`);
    addGold(p, -GUILD_COST, 'guild');
    db.createGuild(name, p.key); guildLv.delete(name.toLowerCase());
    p.guild = name; markSave(p); flushSaves();
    log('guild_create', p.key, { name });
    broadcast({ t: 'chat', sys: true, text: `🏰 ${p.name} ก่อตั้งกิลด์ «${name}»!` });
  } else if (sub === 'leave') {
    if (!p.guild) return;
    const g = db.getGuild(p.guild), name = p.guild;
    p.guild = null; markSave(p);
    if (g && g.leader === p.key) {
      db.deleteGuild(g.name); guildLv.delete(name.toLowerCase());
      for (const o of players.values()) if (o.guild && o.guild.toLowerCase() === name.toLowerCase()) { o.guild = null; markSave(o); }
      broadcast({ t: 'chat', sys: true, text: `🏰 กิลด์ «${name}» ถูกยุบแล้ว` });
    } else guildMsg(name, `🏰 ${p.name} ออกจากกิลด์`);
    flushSaves();
    sysMsg(p, `คุณออกจาก «${name}» แล้ว`);
  } else if (sub === 'info' || !sub) {
    if (!p.guild) return sysMsg(p, `คุณยังไม่มีกิลด์ สร้างได้ด้วย: /guild create <ชื่อ> (${GUILD_COST} gold)`);
    flushSaves();
    const g = db.getGuild(p.guild);
    const members = db.guildMembers(p.guild).map((m) => ({ ...m, job: m.job === 'cleric' ? 'assassin' : m.job, online: !!findPlayer(m.name) }));
    const x = gx(p.guild), lv = gLvOf(x.exp);
    send(p, { t: 'guild', name: p.guild, leader: g ? db.getAccount(g.leader)?.name : '', members, lv, exp: x.exp, next: GUILD.lvls[lv] || 0, bonus: Math.round(lv * GUILD.expPer * 100),
      week: { n: x.n, dmg: x.dmg || 0, mine: grOf(p).g.toLowerCase() === p.guild.toLowerCase() ? p.gr.n : 0 }, tiers: GUILD.chest, chest: guildChest(p), chestGold: GUILD.chestGold, chestDust: GUILD.chestDust,
      don: { cost: GUILD.donate, exp: GUILD.donateExp, left: Math.max(0, GUILD.donateDay - (dgToday(p).n.gdon || 0)) } });
  } else if (sub === 'donate') {
    if (!p.guild || !db.getGuild(p.guild)) return;
    if ((dgToday(p).n.gdon || 0) >= GUILD.donateDay) return sysMsg(p, `วันนี้บริจาคครบ ${GUILD.donateDay} ครั้งแล้ว`);
    if (p.gold < GUILD.donate) return sysMsg(p, `ต้องใช้ ${GUILD.donate.toLocaleString()} ทอง`);
    addGold(p, -GUILD.donate, 'guild_fund'); p.dg.n.gdon = (p.dg.n.gdon || 0) + 1; markSave(p);
    gAddExp(p.guild, gx(p.guild), GUILD.donateExp);
    sysMsg(p, `🏰 บริจาค ${GUILD.donate.toLocaleString()} ทอง กิลด์ได้ ${GUILD.donateExp} แต้ม`);
    return guildCommand(p, ['info']);
  } else if (sub === 'chest') {
    if (!p.guild || !db.getGuild(p.guild)) return;
    const t = guildChest(p);
    if (!t) return sysMsg(p, 'ยังไม่มีหีบกิลด์ให้รับ');
    p.gr.paid = gx(p.guild).pw; markSave(p);
    addGold(p, GUILD.chestGold * t, 'guild_chest'); giveOrDrop(p, 'rune_dust', GUILD.chestDust * t, 'guild_chest');
    if (t >= 3) giveOrDrop(p, 'rune_cache', 1, 'guild_chest');
    sysMsg(p, `🎁 หีบกิลด์ขั้น ${t}: ทอง ${(GUILD.chestGold * t).toLocaleString()} · ผงรูน×${GUILD.chestDust * t}${t >= 3 ? ' · Rune Cache 1 กล่อง' : ''}`);
    return guildCommand(p, ['info']);
  }
}

// ---------------------------------------------------------------- mentors
// A veteran takes a new player as an apprentice. The apprentice's level steps pay both; the mentor's share waits in the database until collected.
const MENTOR = { minLvl: 60, maxApp: 30, max: 3, grad: 80, exp: 0.1,
  steps: [[20, { gold: 3000 }, { gold: 3000 }], [40, { gold: 10000 }, { gold: 10000, items: [['rune_dust', 5]] }], [60, { gold: 30000 }, { gold: 30000, dia: 10 }], [80, { gold: 80000 }, { gold: 80000, dia: 25 }]] };
const canMentor = (p) => bestLvl(p) >= MENTOR.minLvl || p.rb > 0 || p.ur > 0;
const canLearn = (p) => !p.mentor && !p.rb && !p.ur && p.lvl <= MENTOR.maxApp;
const myApprentices = (p) => { flushSaves(); return db.apprentices(p.key); };
function mentorInvite(p, o) {
  if (!o || o === p) return;
  if (!canMentor(p)) return sysMsg(p, `🔒 เป็นพี่เลี้ยงได้ที่ Lv ${MENTOR.minLvl} หรือเคยจุติแล้ว`);
  if (!canLearn(o)) return sysMsg(p, `${o.name} รับเป็นลูกศิษย์ไม่ได้ (ต้องไม่เกิน Lv ${MENTOR.maxApp} ยังไม่เคยจุติ และยังไม่มีพี่เลี้ยง)`);
  if (myApprentices(p).filter((a) => a.lvl < MENTOR.grad && !a.rb).length >= MENTOR.max) return sysMsg(p, `มีลูกศิษย์ที่ยังไม่จบครบ ${MENTOR.max} คนแล้ว`);
  invite(p, o, 'mentor');
}
function payReward(p, r, src) {
  if (r.gold) addGold(p, r.gold, src);
  if (r.dia) addDia(p, r.dia, src, false);
  for (const [id, n] of r.items || []) giveOrDrop(p, id, n, src);
}
function mentorStep(p) {
  const m = p.mentor;
  if (!m || m.done || p.rb || p.ur) return;
  for (const [lvl, mine] of MENTOR.steps) {
    if (p.lvl < lvl || m.got.includes(lvl)) continue;
    m.got.push(lvl); payReward(p, mine, 'mentor');
    db.addMentorPay(m.key, p.name, lvl);
    sysMsg(p, `🎓 ถึง Lv ${lvl}! รับ ${rewardText(mine)} · พี่เลี้ยง ${m.name} ก็ได้รางวัลด้วย`);
    const o = [...players.values()].find((x) => x.key === m.key);
    if (o) sysMsg(o, `🎓 ลูกศิษย์ ${p.name} ถึง Lv ${lvl} แล้ว! เปิด ☰ → 🎓 พี่เลี้ยง เพื่อรับรางวัล`);
  }
  if (p.lvl >= MENTOR.grad) { m.done = 1; sysMsg(p, `🎓 เรียนจบแล้ว! ขอบคุณพี่เลี้ยง ${m.name}`); }
  markSave(p);
}
function mentorMsg(p) {
  const owed = db.mentorPays(p.key).filter((r) => !r.paid);
  return { t: 'mentor', can: canMentor(p) ? 1 : 0, minLvl: MENTOR.minLvl, maxApp: MENTOR.maxApp, max: MENTOR.max, grad: MENTOR.grad, exp: Math.round(MENTOR.exp * 100),
    mine: p.mentor ? { name: p.mentor.name, got: p.mentor.got, done: p.mentor.done ? 1 : 0 } : null, grads: p.mentG || 0,
    apps: canMentor(p) ? myApprentices(p).map((a) => ({ n: a.name, lvl: a.lvl, rb: a.rb || 0 })) : [],
    owed: owed.map((r) => ({ n: r.apprentice, lvl: r.lvl })), steps: MENTOR.steps.map(([lvl, a, m]) => ({ lvl, a: rewardText(a), m: rewardText(m) })) };
}
function mentorClaim(p) {
  const owed = db.mentorPays(p.key).filter((r) => !r.paid);
  if (!owed.length) return sysMsg(p, 'ยังไม่มีรางวัลพี่เลี้ยงให้รับ');
  db.payMentor(p.key);
  for (const r of owed) { const st = MENTOR.steps.find((x) => x[0] === r.lvl); if (st) payReward(p, st[2], 'mentor'); if (r.lvl >= MENTOR.grad) p.mentG = (p.mentG || 0) + 1; }
  markSave(p); flushSaves();
  sysMsg(p, `🎓 รับรางวัลพี่เลี้ยง ${owed.length} ขั้นแล้ว`);
  send(p, mentorMsg(p));
}

// ---------------------------------------------------------------- trading
function sendTrade(t) {
  for (const id of [t.a, t.b]) {
    const p = players.get(id), o = players.get(id === t.a ? t.b : t.a);
    if (!p || !o) continue;
    send(p, { t: 'trade', with: o.name, mine: t.offer[id], theirs: t.offer[o.id] });
  }
}
function cancelTrade(p, why) {
  const t = p.trade;
  if (!t) return;
  for (const id of [t.a, t.b]) {
    const o = players.get(id);
    if (!o) continue;
    o.trade = null;
    send(o, { t: 'trade', closed: true });
    if (why) sysMsg(o, why);
  }
}
function tradeOffer(p, msg) {
  const t = p.trade;
  if (!t) return;
  const items = [];
  const used = new Map();
  for (const e of (Array.isArray(msg.items) ? msg.items : []).slice(0, 8)) {
    const s = p.inv[Number(e.i)], n = Math.floor(Number(e.n));
    if (!s || !(n >= 1)) continue;
    const pl = plusOf(s), key = s.id + '|' + pl;
    const have = p.inv.filter((x) => x.id === s.id && plusOf(x) === pl).reduce((a, x) => a + x.n, 0) - (used.get(key) || 0);
    const k = Math.min(n, have);
    if (k < 1) continue;
    used.set(key, (used.get(key) || 0) + k);
    const ex = items.find((x) => x.id === s.id && (x.p || 0) === pl);
    if (ex) ex.n += k; else items.push(pl ? { id: s.id, n: k, p: pl } : { id: s.id, n: k });
  }
  const gold = Math.max(0, Math.min(p.gold, Math.floor(Number(msg.gold) || 0)));
  t.offer[p.id] = { items, gold, ok: false };
  for (const id of [t.a, t.b]) t.offer[id].ok = false;
  sendTrade(t);
}
function tradeConfirm(p) {
  const t = p.trade;
  if (!t) return;
  t.offer[p.id].ok = true;
  sendTrade(t);
  if (!t.offer[t.a].ok || !t.offer[t.b].ok) return;
  const A = players.get(t.a), B = players.get(t.b);
  if (!A || !B) return cancelTrade(p, 'ยกเลิกการแลกเปลี่ยนแล้ว');
  if (A.map !== B.map || dist(A, B) > 8) return cancelTrade(p, 'ยกเลิกการแลกเปลี่ยน: อยู่ห่างกันเกินไป');
  const oa = t.offer[A.id], ob = t.offer[B.id];
  // simulate both inventories first; only commit if everything fits
  const ia = invCopy(A.inv), ib = invCopy(B.inv);
  const okTake = oa.items.every((e) => invTake(ia, e.id, e.n, e.p)) && ob.items.every((e) => invTake(ib, e.id, e.n, e.p));
  if (!okTake || A.gold < oa.gold || B.gold < ob.gold) return cancelTrade(p, 'ยกเลิกการแลกเปลี่ยน: ไอเทมหรือ gold เปลี่ยนไป');
  const okAdd = ob.items.every((e) => invAdd(ia, e.id, e.n, e.p) === e.n) && oa.items.every((e) => invAdd(ib, e.id, e.n, e.p) === e.n);
  if (!okAdd) return cancelTrade(p, 'ยกเลิกการแลกเปลี่ยน: กระเป๋าไม่พอ');
  A.inv = ia; B.inv = ib;
  // a million gold or more changing hands loses a tenth on the way
  const taxA = oa.gold >= TRADE_TAX.from ? Math.floor(oa.gold * TRADE_TAX.rate) : 0, taxB = ob.gold >= TRADE_TAX.from ? Math.floor(ob.gold * TRADE_TAX.rate) : 0;
  addGold(A, ob.gold - taxB - oa.gold, 'trade'); addGold(B, oa.gold - taxA - ob.gold, 'trade');
  if (taxA) sysMsg(B, `🏛️ ภาษีการค้า ${Math.round(TRADE_TAX.rate * 100)}%: ได้รับ ${(oa.gold - taxA).toLocaleString()} จาก ${oa.gold.toLocaleString()} gold`);
  if (taxB) sysMsg(A, `🏛️ ภาษีการค้า ${Math.round(TRADE_TAX.rate * 100)}%: ได้รับ ${(ob.gold - taxB).toLocaleString()} จาก ${ob.gold.toLocaleString()} gold`);
  markInv(A); markInv(B);
  db.tx(() => { db.saveCharacter(A.key, charRecord(A)); db.saveCharacter(B.key, charRecord(B)); });
  toSave.delete(A); toSave.delete(B);
  log('trade', A.key, { with: B.key, gave: oa, got: ob });
  watch.trade(A, B, oa, ob);
  A.trade = null; B.trade = null;
  for (const o of [A, B]) { send(o, { t: 'trade', closed: true }); sysMsg(o, '🤝 แลกเปลี่ยนสำเร็จ!'); }
}

// ---------------------------------------------------------------- chat & commands
function chat(p, raw) {
  const now = Date.now();
  const text = String(raw || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
  if (!text) return;
  if (text.startsWith('/')) return command(p, text); // commands are covered by the per-socket rate limit
  if (now - p.lastChat < 700) return sysMsg(p, 'พิมพ์เร็วเกินไป — รอสักครู่');
  p.lastChat = now;
  if (p.muteUntil > now) return sysMsg(p, 'คุณถูกปิดแชทอยู่');
  broadcast({ t: 'chat', id: p.id, from: p.name, map: p.map, text });
}
function command(p, text) {
  const [cmd, ...args] = text.slice(1).split(/\s+/);
  const rest = text.slice(cmd.length + 2).trim();
  const muted = p.muteUntil > Date.now();
  switch (cmd.toLowerCase()) {
    case 'p': case 'party': {
      if (muted) return sysMsg(p, 'คุณถูกปิดแชทอยู่');
      if (!p.party) return sysMsg(p, 'คุณยังไม่มีปาร์ตี้');
      for (const o of partyMembers(p)) send(o, { t: 'chat', from: p.name, text: rest, ch: 'p' });
      return;
    }
    case 'g': {
      if (muted) return sysMsg(p, 'คุณถูกปิดแชทอยู่');
      if (!p.guild) return sysMsg(p, 'คุณยังไม่มีกิลด์');
      broadcast({ t: 'chat', from: p.name, text: rest, ch: 'g' }, (o) => o.guild && o.guild.toLowerCase() === p.guild.toLowerCase());
      return;
    }
    case 'w': case 'whisper': case 'r': {
      if (muted) return sysMsg(p, 'คุณถูกปิดแชทอยู่');
      const reply = cmd.toLowerCase() === 'r';
      const o = reply ? findPlayer(p.lastWhisper) : findPlayer(args[0]);
      const body = (reply ? args : args.slice(1)).join(' ');
      if (!o || !body) return sysMsg(p, reply ? 'ไม่มีคนให้ตอบกลับ (อีกฝ่ายต้องออนไลน์)' : 'วิธีใช้: /w <ชื่อ> <ข้อความ> (อีกฝ่ายต้องออนไลน์)');
      if (o === p) return sysMsg(p, 'กระซิบหาตัวเองไม่ได้');
      o.lastWhisper = p.key;
      send(o, { t: 'chat', from: p.name, text: body, ch: 'w', peer: p.name });
      send(p, { t: 'chat', from: `→ ${o.name}`, text: body, ch: 'w', peer: o.name });
      return;
    }
    case 'guild': return guildCommand(p, args);
    case 'leave': return leaveParty(p);
    case 'undoll': if (p.doll) { p.doll = null; clampVitals(p); sysMsg(p, 'คืนร่างเดิมแล้ว'); } return;
    case 'unlink': if (p.link) breakLink(p, 'คุณยกเลิก Soul Link แล้ว'); else if (p.linkedBy) breakLink(players.get(p.linkedBy), 'ร่างที่คุณสิงยกเลิก Soul Link แล้ว'); return;
    case 'help':
      return sysMsg(p, 'คำสั่ง: /p แชทปาร์ตี้ · /g แชทกิลด์ · /w ชื่อ ข้อความ (กระซิบ) · /guild create|leave|info · /leave ออกปาร์ตี้ · /undoll คืนร่าง · /unlink เลิก Soul Link');
  }
  if (!isGm(p)) return sysMsg(p, 'ไม่รู้จักคำสั่งนี้ ลองพิมพ์ /help');
  return gmCommand(p, cmd.toLowerCase(), args, rest);
}

function setEvent(name, on) {
  eventOverride[name] = on;
  herald(eventActive(name) ? `🏮 อีเวนต์ ${EVENTS[name].name} เริ่มแล้ว! ${EVENTS[name].desc}` : `อีเวนต์ ${EVENTS[name].name} จบแล้ว`);
  broadcast({ t: 'events', list: activeEvents() });
  for (const o of players.values()) if (o.map === 'town') send(o, { t: 'npcs', npcs: mapPayload(maps.town).npcs });
  if (eventActive(name)) for (const map of Object.values(maps)) for (const sp of map.spawns) if (sp.event === name) {
    const have = [...mobs.values()].filter((m) => m.sp === sp).length;
    for (let i = have; i < sp.count; i++) spawnMob(map, sp);
  }
}

// ---------------------------------------------------------------- admin panel operations (called by admin.js after it checked the role)
const BOOT = Date.now();
const itemLabel = (id) => (ITEMS[id] ? `${ITEMS[id].icon} ${ITEMS[id].name}` : id);
function charView(c) {
  const x = c.extra || {};
  return {
    race: c.race, job: c.job, jobName: jobName(c.job, x.tier || 1, x.branch), lvl: c.lvl, exp: c.exp, gold: c.gold, dia: x.dia || 0, map: c.map, hp: c.hp, mp: c.mp,
    inv: c.inv.map((sl) => ({ id: sl.id, n: sl.n, p: sl.p || 0, name: itemLabel(sl.id) })), bag: INV_SLOTS + BAG_STEP * (x.bagX || 0),
    eq: Object.entries(c.eq || {}).filter(([, id]) => id).map(([slot, id]) => ({ slot, id, name: itemLabel(id), p: (x.eqp || {})[slot] || 0 })),
    kin: c.kin ? { name: KINS[c.kin.type]?.name || c.kin.type, lvl: c.kin.lvl, sh: c.kin.sh ? 1 : 0 } : null, kins: (x.kins || []).length,
    guild: x.guild || '', muteUntil: x.muteUntil || 0, quests: Object.keys(x.qdone || {}).length, updated: c.updated || Date.now(),
  };
}
// change a character that may be online (live object) or offline (saved record)
function editChar(key, online, offline) {
  const o = findPlayer(key);
  if (o) { const r = online(o); markSave(o); return r; }
  const c = db.getCharacter(key);
  if (!c) return { err: 'บัญชีนี้ยังไม่มีตัวละคร' };
  const r = offline(c);
  if (!r || !r.err) db.saveCharacter(key, c);
  return r;
}
// Discord reward: the code is posted in the Discord announcements; 💎200 once per character
const DISCORD_URL = 'https://discord.gg/kMUzPZVReU', DISCORD_DIA = 200;
const discordCodeNow = () => String(process.env.DISCORD_CODE || 'LUMINA200').trim().toUpperCase();
function discordCode(p, msg) {
  if (msg.a === 'info') return send(p, { t: 'dcode', done: !!p.dc, dia: DISCORD_DIA, url: DISCORD_URL });
  if (p.dc) return send(p, { t: 'dcode', done: true, dia: DISCORD_DIA, url: DISCORD_URL, msg: 'รับรางวัล Discord ไปแล้ว' });
  const now = Date.now();
  if ((p.dcTry || 0) >= 5 && now - (p.dcAt || 0) < 60000) return send(p, { t: 'dcode', done: false, dia: DISCORD_DIA, url: DISCORD_URL, msg: 'ลองผิดหลายครั้ง รอ 1 นาทีแล้วลองใหม่' });
  if (now - (p.dcAt || 0) >= 60000) p.dcTry = 0;
  p.dcAt = now;
  const code = String(msg.code || '').trim().toUpperCase().slice(0, 40);
  if (!code || code !== discordCodeNow()) { p.dcTry = (p.dcTry || 0) + 1; return send(p, { t: 'dcode', done: false, dia: DISCORD_DIA, url: DISCORD_URL, msg: 'โค้ดไม่ถูกต้อง ดูโค้ดได้ในห้อง 📣-ประกาศ ของ Discord' }); }
  p.dc = 1;
  addDia(p, DISCORD_DIA, 'เข้าร่วม Discord');
  markSave(p);
  send(p, { t: 'dcode', done: true, dia: DISCORD_DIA, url: DISCORD_URL, msg: `🎉 ได้รับ 💎${DISCORD_DIA} ขอบคุณที่เข้าร่วม Discord!` });
}
// Players send bug reports and ideas; staff read them in /admin (Feedback tab)
const fbLast = new Map();
function feedback(p, msg) {
  const kind = msg.k === 'idea' ? 'idea' : 'bug';
  const text = String(msg.text || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 600);
  const no = (m) => send(p, { t: 'feedback', err: m });
  if (text.length < 5) return no('เขียนรายละเอียดอีกนิดนะ (อย่างน้อย 5 ตัวอักษร)');
  if (Date.now() - (fbLast.get(p.key) || 0) < 30000) return no('ส่งได้ทุก 30 วินาที รอแป๊บนะ');
  if (audit.fbToday(p.key) >= 15) return no('วันนี้ส่งครบ 15 เรื่องแล้ว ขอบคุณมาก! พรุ่งนี้ส่งต่อได้');
  fbLast.set(p.key, Date.now());
  const c = msg.c && typeof msg.c === 'object' ? msg.c : {};
  const info = { lvl: p.lvl, rb: p.rb || 0, job: pJob(p), map: p.map, mapName: maps[p.map]?.name || p.map, x: Math.round(p.x), y: Math.round(p.y), build: BUILD,
    dev: String(c.dev || '').slice(0, 160), scr: String(c.scr || '').slice(0, 20), ping: Number(c.ping) || 0 };
  const id = audit.fbAdd(kind, p.key, p.name, text, info);
  discord.bug(`${kind === 'bug' ? '🐞 บัค' : '💡 ไอเดีย'} #${id} จาก ${p.name} (Lv ${p.lvl} ${info.job}, ${info.mapName}, build ${BUILD}${info.dev ? ', ' + info.dev.slice(0, 60) : ''})\n> ${text.replace(/\n+/g, ' ')}`);
  send(p, { t: 'feedback', ok: id, mine: audit.fbMine(p.key) });
  sysMsg(p, kind === 'bug' ? `🐞 ส่งแจ้งบัค #${id} ถึงทีมงานแล้ว ขอบคุณมาก!` : `💡 ส่งไอเดีย #${id} ถึงทีมงานแล้ว ขอบคุณมาก!`);
  for (const o of players.values()) if (o !== p && (isGm(o) || MOD_NAMES.has(o.key))) sysMsg(o, `${kind === 'bug' ? '🐞' : '💡'} #${id} จาก ${p.name}: ${text.slice(0, 80)}${text.length > 80 ? '…' : ''} (อ่านที่ /admin)`);
}

const adminOps = {
  feedbackDone: (r) => {
    if (!r) return;
    const o = findPlayer(r.actor);
    if (o) sysMsg(o, `✅ ทีมงานตอบเรื่อง #${r.id}${r.note ? ': ' + r.note : ' แล้ว'} ขอบคุณที่ช่วยกันนะ!`);
  },
  overview: () => ({
    build: BUILD, uptime: Math.round((Date.now() - BOOT) / 1000), online: players.size, ...db.counts(), errors: recentErrors.map(({ key, ...r }) => r).slice(0, 10),
    players: [...players.values()].map((o) => ({ key: o.key, name: o.name, lvl: o.lvl, job: pJob(o), map: maps[o.map]?.name || o.map, gold: o.gold, device: o.iph || '' })),
    wb: wbInfo(), events: Object.keys(EVENTS).map((k) => ({ id: k, name: EVENTS[k].name, on: eventActive(k), forced: eventOverride[k] })),
    rates: { exp: rate('exp'), gold: rate('gold'), drop: rate('drop'), until: Date.now() < RATES.until ? RATES.until : 0 },
    funnel: { d1: db.funnel(Date.now() - 86400000), d7: db.funnel(Date.now() - 7 * 86400000), d30: db.funnel(Date.now() - 30 * 86400000) },
    richest: db.richest(10), cloud: !!cloud, roles: { admins: [...GM_NAMES], mods: [...MOD_NAMES] },
  }),
  search: (q) => db.searchAccounts(q, 60).map((r) => ({ ...r, online: !!findPlayer(r.key) })),
  detail(key) {
    const acc = db.getAccount(key);
    if (!acc) return null;
    const o = findPlayer(key), c = o ? charRecord(o) : db.getCharacter(key);
    const device = o?.iph || audit.lastDevice(key);
    return {
      key, name: acc.name, created: acc.created, banned_until: acc.banned_until, online: !!o, device,
      same: device ? audit.sameDevice(device).filter((k) => k !== key) : [], role: GM_NAMES.has(key) ? 'admin' : MOD_NAMES.has(key) ? 'mod' : '',
      char: c ? charView(c) : null,
    };
  },
  items: () => Object.entries(ITEMS).map(([id, it]) => ({ id, name: it.name, icon: it.icon, type: it.type })),
  kick(b, key) { const o = findPlayer(key); if (!o) return { err: 'ผู้เล่นไม่ได้ออนไลน์' }; sysMsg(o, 'คุณถูกเชิญออกจากเกมโดยผู้ดูแล · You were kicked by a GM.'); o.ws.close(); },
  mute(b, key) {
    const mins = Math.max(1, Math.min(10080, Math.round(Number(b.minutes) || 10)));
    return editChar(key, (o) => { o.muteUntil = Date.now() + mins * 60000; sysMsg(o, `คุณถูกปิดแชต ${mins} นาที · You were muted for ${mins} minutes.`); },
      (c) => { c.extra.muteUntil = Date.now() + mins * 60000; });
  },
  unmute: (b, key) => editChar(key, (o) => { o.muteUntil = 0; }, (c) => { c.extra.muteUntil = 0; }),
  ban(b, key) {
    if (!db.getAccount(key)) return { err: 'ไม่พบบัญชีนี้' };
    if (GM_NAMES.has(key)) return { err: 'แบนบัญชี Admin ไม่ได้' };
    const hours = Math.max(0, Number(b.hours) || 0);
    db.ban(key, Date.now() + (hours ? hours * 3600000 : 100 * 365 * 86400000)); // 0 hours = permanent
    const o = findPlayer(key); if (o) { sysMsg(o, 'บัญชีนี้ถูกระงับ · This account was banned.'); o.ws.close(); }
  },
  unban(b, key) { if (!db.getAccount(key)) return { err: 'ไม่พบบัญชีนี้' }; db.ban(key, 0); },
  unstuck: (b, key) => editChar(key, (o) => { if (o.link) breakLink(o); enterMap(o, 'town'); sysMsg(o, 'ผู้ดูแลย้ายคุณกลับหมู่บ้าน · A GM moved you back to the village.'); },
    (c) => { c.map = 'town'; c.x = 16.5; c.y = 19.5; }),
  announce(b) { const text = String(b.text || '').trim().slice(0, 200); if (!text) return { err: 'ใส่ข้อความก่อน' }; announce(`📢 ${text}`); },
  giveItem(b, key) {
    const id = String(b.id || ''), it = ITEMS[id];
    if (!it) return { err: 'ไม่พบไอเทมนี้' };
    const n = Math.max(1, Math.min(999, Math.round(Number(b.n) || 1))), plus = it.type === 'equip' ? Math.max(0, Math.min(ENH_MAX, Math.round(Number(b.plus) || 0))) : 0;
    let got = 0;
    const r = editChar(key, (o) => { got = addItem(o, id, n, plus, 'admin'); if (got) sysMsg(o, `🎁 ผู้ดูแลมอบ ${it.icon} ${it.name} ×${got} ให้คุณ · A GM gave you an item.`); },
      (c) => { c.inv.cap = INV_SLOTS + BAG_STEP * (c.extra.bagX || 0); got = invAdd(c.inv, id, n, plus); if (got) audit.add('item', key, { item: id, amount: got, data: { src: 'admin', offline: 1, ...(plus ? { p: plus } : {}) } }); });
    if (r && r.err) return r;
    return got ? { got, full: got < n } : { err: 'กระเป๋าของผู้เล่นเต็ม' };
  },
  takeItem(b, key) {
    const id = String(b.id || ''), n = Math.max(1, Math.min(9999, Math.round(Number(b.n) || 1))), plus = Math.max(0, Math.round(Number(b.plus) || 0));
    if (!ITEMS[id]) return { err: 'ไม่พบไอเทมนี้' };
    let ok = false;
    const r = editChar(key, (o) => { if (o.trade) return; ok = invTake(o.inv, id, n, plus); if (ok) { markInv(o); sysMsg(o, `ผู้ดูแลนำ ${ITEMS[id].name} ×${n} ออกจากกระเป๋าของคุณ · A GM removed an item from your bag.`); } },
      (c) => { ok = invTake(c.inv, id, n, plus); });
    if (r && r.err) return r;
    if (!ok) return { err: 'ผู้เล่นมีไอเทมนี้ไม่พอ (เฉพาะของในกระเป๋า ไม่รวมที่สวมอยู่)' };
    audit.add('item', key, { item: id, amount: -n, data: { src: 'admin_take', ...(plus ? { p: plus } : {}) } });
  },
  gold(b, key) {
    const amount = Math.max(-1e9, Math.min(1e9, Math.round(Number(b.amount) || 0)));
    if (!amount) return { err: 'ใส่จำนวนทอง (ติดลบ = หักออก)' };
    let bal = 0;
    const r = editChar(key, (o) => { addGold(o, amount, 'admin'); bal = o.gold; sysMsg(o, amount > 0 ? `🎁 ผู้ดูแลมอบ ${amount} gold ให้คุณ` : `ผู้ดูแลหัก ${-amount} gold จากคุณ`); },
      (c) => { c.gold = Math.max(0, c.gold + amount); bal = c.gold; audit.econ('admin', amount); audit.add('gold', key, { amount, data: { src: 'admin', bal, offline: 1 } }); });
    return r && r.err ? r : { bal };
  },
  // diamonds for one character (online or not); a minus amount takes them away
  dia(b, key) {
    const amount = Math.max(-1e6, Math.min(1e6, Math.round(Number(b.amount) || 0)));
    if (!amount) return { err: 'ใส่จำนวนเพชร (ติดลบ = หักออก)' };
    let bal = 0;
    const r = editChar(key, (o) => { addDia(o, amount, 'admin', false); bal = o.dia || 0; sysMsg(o, amount > 0 ? `🎁 ผู้ดูแลมอบ 💎 ${amount} เพชรให้คุณ · มี ${bal}` : `ผู้ดูแลหัก 💎 ${-amount} เพชรจากคุณ · เหลือ ${bal}`); },
      (c) => { c.extra.dia = Math.max(0, (c.extra.dia || 0) + amount); bal = c.extra.dia; audit.add('dia', key, { amount, data: { src: 'admin', bal, offline: 1 } }); });
    return r && r.err ? r : { bal };
  },
  setPass(b, key) {
    const pass = String(b.pass || '');
    if (pass.length < 6 || pass.length > 64) return { err: 'รหัสผ่านใหม่ต้องยาว 6-64 ตัวอักษร' };
    if (!db.getAccount(key)) return { err: 'ไม่พบบัญชีนี้' };
    const salt = crypto.randomBytes(16).toString('hex');
    db.setPass(key, salt, hashPass(pass, salt));
    const o = findPlayer(key); if (o) { sysMsg(o, 'รหัสผ่านถูกเปลี่ยนโดยผู้ดูแล กรุณาเข้าสู่ระบบใหม่ · Your password was reset.'); o.ws.close(); }
  },
  event(b) { const name = String(b.id || ''); if (!EVENTS[name]) return { err: 'ไม่พบอีเวนต์นี้' }; setEvent(name, b.on === true ? true : b.on === false ? false : undefined); return { on: eventActive(name) }; },
  worldBoss() { if (wb.mob) return { err: 'บอสโลกยังอยู่ในแผนที่' }; spawnWorldBoss(); },
  rates(b) {
    const f = (v) => Math.max(1, Math.min(5, Number(v) || 1)), mins = Math.max(0, Math.min(1440, Math.round(Number(b.minutes) || 0)));
    Object.assign(RATES, { exp: f(b.exp), gold: f(b.gold), drop: f(b.drop), until: mins ? Date.now() + mins * 60000 : 0 });
    RATES.told = !mins;
    herald(mins ? `🎉 กิจกรรมพิเศษ ${mins} นาที: EXP ×${RATES.exp} · ทอง ×${RATES.gold} · ดรอป ×${RATES.drop}` : '🎉 กิจกรรมโบนัสสิ้นสุดแล้ว');
    return { until: RATES.until };
  },
  giveAll(b) {
    const id = String(b.id || ''), it = ITEMS[id];
    if (!it) return { err: 'ไม่พบไอเทมนี้' };
    const n = Math.max(1, Math.min(99, Math.round(Number(b.n) || 1)));
    let got = 0;
    for (const o of players.values()) if (addItem(o, id, n, 0, 'admin_all')) { got++; sysMsg(o, `🎁 ของขวัญจากทีมงาน: ${it.icon} ${it.name} ×${n}`); markSave(o); }
    return { players: got };
  },
};
// once a minute: write the economy ledger, close farming summaries, look for anomalies, end boosts
setInterval(() => {
  if (!audit) return;
  guard('audit tick', null, () => {
    for (const p of players.values()) if (p.farm && Date.now() - p.farm.t > 5 * 60000) flushFarm(p);
    audit.flush();
    watch.tick([...players.values()], countItem);
    timedTick();
    if (RATES.until && Date.now() >= RATES.until && !RATES.told) { RATES.told = true; broadcast({ t: 'chat', sys: true, text: '🎉 กิจกรรมโบนัสสิ้นสุดแล้ว' }); }
  });
}, 60000);

function gmCommand(p, cmd, args, rest) {
  log('gm', p.key, { cmd, args });
  const target = () => findPlayer(args[0]);
  switch (cmd) {
    case 'show': p.gmShow = true; return sysMsg(p, '👁️ ผู้เล่นมองเห็นคุณแล้ว (/hide เพื่อซ่อน)');
    case 'scene': { // /scene id: preview a story scene (not marked seen); /scene alone lists them
      if (!SCENES[args[0]]) return sysMsg(p, 'ฉาก: ' + Object.keys(SCENES).join(' '));
      return send(p, { t: 'scene', scene: sceneFor(args[0], args[1] || p.race) });
    }
    case 'hide': p.gmShow = false; return sysMsg(p, '🫥 ซ่อนตัวแล้ว ผู้เล่นมองไม่เห็นคุณ (/show เพื่อปรากฏตัว)');
    case 'give': {
      const id = args[0], n = Math.max(1, Math.min(999, Number(args[1]) || 1));
      if (!ITEMS[id]) return sysMsg(p, 'ไม่รู้จักไอเทมนี้');
      return sysMsg(p, `ให้ ${ITEMS[id].name} ×${giveOrDrop(p, id, n, 'gm')}`);
    }
    case 'gold': addGold(p, Math.round(Number(args[0]) || 0), 'gm'); markSave(p); return;
    // for tests of the guild chest: /grun n counts n runs against The Unbroken for the guild, /gweek moves the guild and you one week back
    case 'grun': for (let i = 0; i < Math.min(100, Math.floor(Number(args[0])) || 1); i++) guildRun(p, 1000); return;
    case 'gweek': if (p.guild && db.getGuild(p.guild)) { const x = gx(p.guild); x.w -= 1; db.setGuildExtra(p.guild, x); grOf(p).w -= 1; markSave(p); } return;
    case 'dia': addDia(p, Math.round(Number(args[0]) || 0), 'gm'); return;
    case 'pity': p.pity = Math.max(0, Math.round(Number(args[0]) || 0)); return;
    case 'kcd': p.angelT = 0; return; // the guardian Kin's save is ready again (testing)
    case 'gpt': p.gpt = Math.max(0, Math.round(Number(args[0]) || 0)); sendKins(p); return; // call points (testing)
    case 'kinlvl': if (p.kin) { p.kin.lvl = Math.max(1, Math.min(KIN_MAX, Math.round(Number(args[0]) || 1))); p.kin.exp = 0; p.cpT = undefined; markSave(p); } return; // (testing)
    case 'astral': { // /astral id [stars] : call one Astral Kin to your side (testing)
      const id = args[0], def = RARE_KINS[id];
      if (!def) return sysMsg(p, 'ไม่มี Astral Kin นี้');
      const st = cleanStar(args[1]);
      if (p.kin) p.kins.push(boxed(p.kin));
      const bi = p.kins.findIndex((k) => k.type === id); if (bi >= 0) p.kins.splice(bi, 1);
      p.kin = { ...newKin(id, p), st, map: p.map }; delete p.buffs.kin;
      p.kDirty = true; p.cpT = undefined; markSave(p); return;
    }
    case 'level': {
      const l = Math.max(1, Math.min(200, Number(args[0]) || 1));
      p.lvl = l; p.exp = 0; const s = stats(p); p.hp = s.maxHp; p.mp = s.maxMp; p.qDirty = true; markSave(p); diaMilestones(p); mentorStep(p);
      return sysMsg(p, `ตั้งเลเวลเป็น ${l}`);
    }
    case 'tier': p.tier = Math.max(1, Math.min(3, Number(args[0]) || 1)); if (args[1] === 'a' || args[1] === 'b') p.branch = args[1]; setBranch(p, p.branch); return;
    case 'ur': p.ur = (p.rb || 0) >= REBIRTH.max ? Math.max(0, Math.min(ULTRA.max, Number(args[0]) || 0)) : 0; markInv(p); markSave(p); return sysMsg(p, `ตั้ง Ultra Reborn เป็น ${p.ur}`);
    case 'uh': { if (!p.ur) return sysMsg(p, 'Ultra Reborn first'); const h = ultraHunt(p); h.done = false; h.n = Math.max(0, (Number(args[0]) || 1) - 1); ultraHuntKill(p, { lvl: p.lvl }); markSave(p); return sysMsg(p, `Ultra hunt ${h.n}/${ULTRA_HUNT.n}`); } // test helper: counts one kill up to the given total
    case 'rb': p.rb = Math.max(0, Math.min(REBIRTH.max, Number(args[0]) || 0)); markInv(p); markSave(p); return sysMsg(p, `ตั้งจำนวนจุติเป็น ${p.rb}`);
    case 'worldboss': if (!wb.mob) spawnWorldBoss(); return;
    case 'lucky': p.lucky = !p.lucky; return sysMsg(p, `จับ Kin ติดแน่นอน: ${p.lucky ? 'เปิด' : 'ปิด'}`); // every Seal Crystal succeeds
    case 'mission': for (const e of missionsFor(p).list) e.c = MISSIONS[e.id].n; p.qDirty = true; return;
    case 'bounty': { // GM test: finish the current hunting job, or /bounty N sets how many were done today
      const b = bountyState(p);
      if (args[0] !== undefined) b.done = Math.max(0, Math.min(BOUNTY.perDay, Math.floor(Number(args[0])) || 0)); else if (b.cur) b.cur.c = BOUNTY.n;
      p.qDirty = true; return;
    }
    case 'wave': { if (maps[p.map]?.dg || maps[p.map]?.tw) for (const m of [...mobs.values()]) if (m.map === p.map) killMob(p, m); return; } // clear the current dungeon wave
    case 'slay': { const m = mobs.get(p.target); if (m) m.hp = 1; return; } // leave the target at 1 HP
    case 'quest': { // /quest id : mark a quest (and what leads to it) as done
      for (let id = args[0]; QUESTS[id] && !p.qdone.includes(id); id = QUESTS[id].prev) { p.qdone.push(id); delete p.quests[id]; }
      p.qDirty = true; markSave(p); return;
    }
    case 'god': p.god = !p.god; return sysMsg(p, `🛡️ โหมดอมตะ (ทดสอบ): ${p.god ? 'เปิด' : 'ปิด'}`);
    case 'heal': { const s = stats(p); p.hp = s.maxHp; p.mp = s.maxMp; return; }
    case 'plus': { // set the equipped weapon's enhancement level (testing)
      if (!p.eq.weapon) return;
      p.eqp.weapon = clampPlus(args[0]); clampVitals(p); markInv(p);
      return sysMsg(p, `อาวุธเป็น +${p.eqp.weapon} แล้ว`);
    }
    case 'tp': {
      const m = maps[args[0]];
      if (!m || m.instance) return sysMsg(p, 'Maps: ' + Object.keys(maps).filter((k) => !maps[k].instance).join(', '));
      const x = Number(args[1]), y = Number(args[2]);
      return Number.isFinite(x) && Number.isFinite(y) && !m.blocked(x, y) ? enterMap(p, m.id, x, y) : enterMap(p, m.id);
    }
    case 'summon': { const o = target(); if (o) { if (o.link) breakLink(o); enterMap(o, p.map, p.x, p.y); } return; }
    case 'announce': return announce(`📢 ${args.join(' ')}`);
    case 'kick': { const o = target(); if (o) { sysMsg(o, 'คุณถูก GM เตะออกจากเกม'); o.ws.close(); } return; }
    case 'ban': {
      const key = String(args[0] || '').toLowerCase();
      if (!db.getAccount(key)) return sysMsg(p, 'ไม่พบบัญชีนี้');
      const hours = Math.max(0, Number(args[1]) || 24);
      db.ban(key, Date.now() + hours * 3600 * 1000);
      log('ban', p.key, { key, hours });
      const o = findPlayer(key); if (o) { sysMsg(o, 'คุณถูกแบน'); o.ws.close(); }
      return sysMsg(p, `แบน ${key} ${hours} ชั่วโมงแล้ว`);
    }
    case 'unban': db.ban(String(args[0] || '').toLowerCase(), 0); return sysMsg(p, 'ปลดแบนแล้ว');
    case 'mute': {
      const o = target(); if (!o) return;
      o.muteUntil = Date.now() + Math.max(1, Number(args[1]) || 10) * 60000; markSave(o);
      sysMsg(o, 'คุณถูก GM ปิดแชท'); return sysMsg(p, `ปิดแชท ${o.name} แล้ว`);
    }
    case 'unmute': { const o = target(); if (o) { o.muteUntil = 0; markSave(o); } return; }
    case 'clear': { // remove the monsters GMs spawned on this map
      let n = 0;
      for (const m of [...mobs.values()]) if (m.map === p.map && m.sp.gm) { mobs.delete(m.id); fx(m.map, { k: 'die', id: m.id }); n++; }
      return sysMsg(p, `ลบมอนสเตอร์ที่เรียกมา ${n} ตัว`);
    }
    case 'spawn': {
      const type = args[0];
      if (!MOBS[type]) return sysMsg(p, 'ไม่รู้จักมอนสเตอร์นี้');
      const n = Math.max(1, Math.min(10, Number(args[1]) || 1));
      for (let i = 0; i < n; i++) spawnMob(maps[p.map], { type, count: 1, area: [p.x - 2, p.y - 2, 4, 4], noRespawn: true, gm: true, shiny: args[2] === 'shiny' });
      return;
    }
    case 'event': {
      if (!EVENTS[args[0]]) return sysMsg(p, 'Events: ' + Object.keys(EVENTS).join(', '));
      return setEvent(args[0], args[1] === 'on' ? true : args[1] === 'off' ? false : undefined);
    }
    case 'logs': return send(p, { t: 'chat', sys: true, text: JSON.stringify(audit.query({ kind: args[0] || 'trade', limit: 5 }).map((r) => ({ kind: r.kind, actor: r.actor, data: r.data }))) });
    case 'who': return sysMsg(p, [...players.values()].map((o) => `${o.name}(${o.map})`).join(', '));
  }
  sysMsg(p, 'GM: /show · /hide (ผู้เล่นมองเห็น/ไม่เห็นคุณ) · /give id n · /gold n · /level n · /tier n · /heal · /god · /tp map [x y] · /summon name · /announce text · /kick name · /ban name hours · /unban name · /mute name min · /unmute name · /spawn mob n · /clear (ลบมอนที่เรียกมา) · /astral kin [ดาว] · /event name on|off|auto · /logs kind · /who');
}

// ---------------------------------------------------------------- message handling
function handle(conn, msg) {
  if (!msg || typeof msg.t !== 'string') return;
  if (msg.t === 'login') return login(conn, msg);
  if (msg.t === 'ping') { // the client measures its round trip; it reports the last one so /diag can show real players' lag
    conn.ws.send(JSON.stringify({ t: 'pong', c: msg.c }));
    const r = Number(msg.rtt);
    if (conn.player && Number.isFinite(r) && r > 0 && r < 30000) conn.player.rtt = Math.round(r);
    if (conn.player && msg.md) conn.player.mdWs = conn.ws; // this page understands "only the monsters that changed"
    return;
  }
  const p = conn.player;
  if (!p) return;
  const map = maps[p.map];
  const idx = (v) => (Number.isInteger(v) ? v : -1);
  const other = () => { const o = players.get(msg.id); return o && o !== p && o.map === p.map && !o.link ? o : null; };
  if (msg.t === 'clientErr') { if ((p.clientErrs = (p.clientErrs || 0) + 1) <= 5) noteError('client', { message: String(msg.msg || '').slice(0, 300), stack: String(msg.stack || '').slice(0, 1500) }, p.name); return; }
  if (p.link && !['chat', 'unlink', 'answer', 'rank', 'quests', 'kin', 'equip', 'unequip', 'discard', 'skill', 'use', 'slots'].includes(msg.t)) return;
  switch (msg.t) {
    case 'move': {
      if (p.dead) return;
      autoStop(p);
      const x = Number(msg.x), y = Number(msg.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      p.target = null; p.npc = null; p.act = null; stopGather(p);
      const to = openTileNear(map, x, y, p.x, p.y);
      const path = to && findPath(map, p.x, p.y, to.x, to.y, 6000);
      if (path && path.length) path[path.length - 1] = { x: Math.max(0.3, Math.min(map.w - 0.3, to.x)), y: Math.max(0.3, Math.min(map.h - 0.3, to.y)) };
      p.path = path ? smoothPath(map, p.x, p.y, path) : [];
      break;
    }
    case 'stat': { // spend status points: { k: 'str', n: 1 } · reset: { reset: true }
      if (msg.reset) {
        if (!statSpent(p)) return;
        if (!resetPay(p, 'stat', 'รีเซ็ตสเตตัส')) return;
        for (const k of STAT_KEYS) p.stp[k] = 0;
        clampVitals(p); markSave(p);
        return sysMsg(p, '💪 รีเซ็ตแต้มสเตตัสแล้ว');
      }
      const k = String(msg.k), n = Math.min(Math.floor(Number(msg.n) || 1), statFree(p));
      if (!STAT_KEYS.includes(k) || n <= 0) return;
      const before = stats(p);
      p.stp[k] += n;
      const after = stats(p);
      if (after.maxHp > before.maxHp) p.hp += after.maxHp - before.maxHp;
      if (after.maxMp > before.maxMp) p.mp += after.maxMp - before.maxMp;
      markSave(p);
      return;
    }
    case 'step': { // held movement key; the client repeats it while the key is down
      if (p.dead) return;
      let dx = Number(msg.dx), dy = Number(msg.dy);
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
      const d = Math.hypot(dx, dy);
      if (d < 0.01) { p.step = null; return; }
      dx /= d; dy /= d;
      if (msg.pad && p.auto) p.autoHold = clock() + 2; // the phone walk pad only pauses auto; it picks up again 2 s after the thumb lifts
      else autoStop(p);
      p.path = []; p.target = null; p.npc = null; p.act = null; stopGather(p);
      p.step = { dx, dy, until: clock() + 0.3 };
      break;
    }
    case 'atk': {
      autoStop(p);
      if (typeof msg.id === 'string' && msg.id[0] === 'p') {
        const o = duelFoe(p);
        if (o && o.id === msg.id && !p.dead) { p.target = o.id; p.npc = null; p.act = null; stopGather(p); p.repath = 0; }
        else if (p.duel && clock() < p.duel.start) sysMsg(p, 'รอนับถอยหลังก่อน!');
        return;
      }
      const m = mobs.get(msg.id);
      if (m && m.map === p.map && !p.dead) { p.target = m.id; p.npc = null; p.act = null; stopGather(p); p.repath = 0; }
      break;
    }
    case 'npc': {
      autoStop(p);
      const npc = npcById(p, msg.id);
      if (!npc || p.dead) return;
      p.target = null; p.npc = npc.id; p.act = null; stopGather(p);
      if (dist(p, npc) <= 2.2) { p.path = []; talkNpc(p, npc); } else {
        p.path = pathNextTo(map, p, Math.floor(npc.x), Math.floor(npc.y)) || [];
      }
      break;
    }
    case 'opt': npcOption(p, msg.npc, msg.k); break;
    case 'skill': useSkill(p, idx(msg.i)); break;
    case 'use': {
      const i = typeof msg.id === 'string' ? p.inv.findIndex((s) => s.id === msg.id) : idx(msg.i);
      useItem(p, i);
      break;
    }
    case 'equip': equip(p, idx(msg.i)); break;
    case 'unequip': if (EQ_SLOTS.includes(msg.slot)) unequip(p, msg.slot); break;
    case 'discard': if (p.inv[idx(msg.i)] && !p.trade) { const sl = p.inv[idx(msg.i)]; if (notable(sl.id)) audit.add('discard', p.key, { item: sl.id, amount: -sl.n, data: sl.p ? { p: sl.p } : {} }); takeFromSlot(p, idx(msg.i), sl.n); } break;
    case 'buy': if (typeof msg.id === 'string') buy(p, msg.id, msg.n); break;
    case 'sell': if (!p.trade) sell(p, idx(msg.i), msg.n); break;
    case 'bulk': bulkAct(p, msg); break;
    case 'craft': if (!p.trade) craft(p, idx(msg.r), msg.n); break;
    case 'gather': autoStop(p); startGatherAt(p, msg.x, msg.y); break;
    case 'autoCfg': p.autoCfg = autoCfgOf(msg); markSave(p); return;
    case 'skup': skillUp(p, msg.id); return;
    case 'skreset': skillReset(p); return;
    case 'dgleave': dgLeave(p); return;
    case 'auto':
      if (typeof msg.hunt === 'string') startHunt(p, msg.hunt);
      else if (msg.q === null || msg.q === false) autoStop(p, p.auto?.hunt ? '🎯 ปิดล่าอัตโนมัติ' : '🧭 ปิดทำเควสอัตโนมัติ');
      else if (maps[p.map]?.instance && !maps[p.map].safe && !maps[p.map].training && typeof msg.q !== 'string') startHunt(p, '*'); // inside a dungeon the auto button fights the run
      else startAuto(p, typeof msg.q === 'string' ? msg.q : null);
      break;
    case 'bounty': // from the quest window: walk to นายพรานรุก, or to where the job's monster lives
      if (p.dead || p.link || autoLocked(p)) break;
      if (msg.a === 'go') bountyOpt(p, null, 'go');
      else if (msg.a === 'npc') { p.auto = { q: null, npc: 'n10', t: 0, wait: 0 }; p.path = []; }
      break;
    case 'enhance': enhance(p, msg); break;
    case 'look': {
      const lk = cleanLook(msg.look);
      if (lk) { p.look = lk; markSave(p); sysMsg(p, '👗 บันทึกลุคใหม่แล้ว!'); }
      break;
    }
    case 'bagup': bagUp(p); break;
    case 'sellJunk': if (!p.trade) sellJunk(p, !!msg.dry); break;
    case 'autoSell': setAutoSell(p, msg); break;
    case 'rune': runeAct(p, msg); break;
    case 'sortBag': sortBag(p); break;
    case 'soul': soulSpend(p, String(msg.k)); break;
    case 'soulReset': soulReset(p); break;
    case 'bank': bankAct(p, msg); break;
    case 'bossInfo': bossInfo(p); break;
    case 'train':
      if (msg.a === 'skip') leaveTraining(p, true);
      else if (msg.a === 'go' && maps[p.map]?.tr && maps[p.map].tr.wave === 0) trainingWave(p, maps[p.map]);
      break;
    case 'online': sendOnline(p); break;
    case 'ref': if (msg.a === 'enter') refEnter(p, msg.code); else if (msg.a === 'claim') refClaim(p); else sendRef(p); break;
    case 'world': sendWorld(p); break;
    case 'rename': guestRename(p, msg); break;
    case 'scene': { // replay a scene already seen, or list them
      if (typeof msg.id === 'string' && p.seen.includes(msg.id)) send(p, { t: 'scene', scene: sceneFor(msg.id, p.race) });
      else send(p, { t: 'scenes', list: p.seen.map((id) => ({ id, title: SCENES[id].title })) });
      break;
    }
    case 'dcode': discordCode(p, msg); break;
    case 'glink': googleLink(p, msg); break;
    case 'feedback': if (msg.a === 'list') send(p, { t: 'feedback', mine: audit.fbMine(p.key) }); else feedback(p, msg); break;
    case 'goto': if (typeof msg.map === 'string') startGo(p, msg.map, !!msg.hunt); break;
    case 'gachaPick': gachaPick(p, String(msg.id)); break;
    case 'gacha': gacha(p, msg.n === 10 ? 10 : 1); break;
    case 'daily': if (msg.a === 'claim') dailyClaim(p); else dailySend(p, true); break;
    case 'mclaim': missionClaim(p, msg.k); break;
    case 'dexClaim': if (typeof msg.g === 'string') dexClaim(p, msg.g); break;
    case 'kin': {
      if (msg.a === 'swap' || msg.a === 'release') {
        const bi = Math.floor(Number(msg.i)), b = p.kins[bi];
        if (!b || p.link) return;
        if (msg.a === 'release' && RARE_KINS[b.type]) return sysMsg(p, 'Astral Kin ปล่อยไม่ได้ · An Astral Kin cannot be released.');
        if (msg.a === 'release') { p.kins.splice(bi, 1); sysMsg(p, `🕊️ ปล่อย ${KINS[b.type].name} กลับสู่ธรรมชาติ · Released.`); } else {
          const cur = p.kin;
          p.kins.splice(bi, 1);
          if (cur) p.kins.push(boxed(cur));
          delete p.buffs.kin;
          p.kin = { ...newKin(b.type, p), lvl: b.lvl, exp: b.exp, evo: !!b.evo, sh: b.sh ? 1 : 0, ...(b.st ? { st: b.st } : {}), ...(b.sup ? { sup: 1 } : {}), ...kinGrown(b), ai: { ...KIN_AI_DEFAULT, ...(b.ai || {}) }, map: p.map };
          fx(p.map, { k: 'hatch', id: p.id });
        }
        p.kDirty = true; markSave(p);
        break;
      }
      if (msg.a === 'art') { setSuperArt(p, String(msg.id)); markInv(p); break; }
      if (msg.a === 'awaken') { kinAwaken(p); break; }
      if (!p.kin) return;
      if (msg.a === 'out') {
        if (p.link) return;
        p.kin.out = !p.kin.out; p.kin.x = p.x - 0.6; p.kin.y = p.y + 0.6; p.kin.target = null;
        fx(p.map, { k: 'hatch', id: p.id });
      }
      if (msg.a === 'ai') {
        const ai = p.kin.ai;
        if (['attack', 'assist', 'follow'].includes(msg.mode)) ai.mode = msg.mode;
        if (['always', 'boss', 'never'].includes(msg.skill)) ai.skill = msg.skill;
        if (Number.isFinite(msg.healAt)) ai.healAt = Math.max(10, Math.min(95, Math.round(msg.healAt)));
      }
      markSave(p);
      break;
    }
    case 'respawn': {
      if (!p.dead) return;
      const s = stats(p);
      p.dead = false; p.hp = Math.round(s.maxHp * 0.6); p.mp = Math.round(s.maxMp * 0.6);
      if (maps[p.map]?.training) { p.hp = s.maxHp; p.mp = s.maxMp; enterMap(p, p.map); trainSend(p, maps[p.map]); break; } // the training ring keeps you in
      enterMap(p, 'town');
      break;
    }
    case 'chat': chat(p, msg.text); break;
    // social
    case 'pinvite': {
      const o = other();
      if (!o) return;
      const party = p.party && parties.get(p.party);
      if (party && party.leader !== p.id) return sysMsg(p, 'เฉพาะหัวหน้าปาร์ตี้ที่ชวนคนได้');
      if (party && party.members.length >= PARTY_MAX) return sysMsg(p, 'ปาร์ตี้ของคุณเต็มแล้ว');
      if (o.party && o.party === p.party) return;
      invite(p, o, 'party');
      break;
    }
    case 'pleave': leaveParty(p); break;
    case 'pkick': {
      const party = p.party && parties.get(p.party);
      const o = players.get(msg.id);
      if (party && party.leader === p.id && o && o.party === party.id && o !== p) { sysMsg(o, 'คุณถูกเชิญออกจากปาร์ตี้'); leaveParty(o); }
      break;
    }
    case 'minvite': mentorInvite(p, other()); break;
    case 'mentor': if (msg.a === 'claim') mentorClaim(p); else send(p, mentorMsg(p)); break;
    case 'ginvite': {
      const o = other();
      if (!o || !p.guild) return;
      if (o.guild) return sysMsg(p, `${o.name} มีกิลด์อยู่แล้ว`);
      invite(p, o, 'guild');
      break;
    }
    case 'dinvite': {
      const o = other();
      if (!o || p.dead || o.dead) return;
      if (p.duel) return sysMsg(p, 'คุณกำลังดวลอยู่');
      if (o.duel) return sysMsg(p, `${o.name} กำลังดวลอยู่`);
      if (dist(o, p) > 8) return sysMsg(p, 'เข้าไปใกล้กว่านี้ก่อนท้าดวล');
      invite(p, o, 'duel');
      break;
    }
    case 'forfeit': if (p.duel) { const o = players.get(p.duel.with); endDuel(p, o || null, `${p.name} ยอมแพ้`); } break;
    case 'tinvite': { const o = other(); if (o && !p.trade && !p.dead) { if (dist(o, p) > 8) return sysMsg(p, 'เข้าไปใกล้กว่านี้ก่อนแลกเปลี่ยน'); invite(p, o, 'trade'); } break; }
    case 'linvite': {
      const o = other();
      if (!o || p.dead || o.dead) return;
      if (p.link || p.linkedBy || o.link || o.linkedBy) return sysMsg(p, 'มีคนใดคนหนึ่ง Soul Link อยู่แล้ว');
      if (dist(o, p) > 5) return sysMsg(p, 'เข้าไปใกล้กว่านี้ก่อน Soul Link');
      invite(p, o, 'link');
      break;
    }
    case 'unlink': if (p.link) breakLink(p, 'คุณยกเลิก Soul Link แล้ว'); else if (p.linkedBy) breakLink(players.get(p.linkedBy), 'ร่างที่คุณสิงยกเลิก Soul Link แล้ว'); break;
    case 'answer': answerInvite(p, !!msg.yes); break;
    case 'toffer': tradeOffer(p, msg); break;
    case 'tok': tradeConfirm(p); break;
    case 'tcancel': cancelTrade(p, 'ยกเลิกการแลกเปลี่ยนแล้ว'); break;
    case 'inspect': {
      const o = players.get(msg.id);
      if (!o || o.map !== p.map) return;
      send(p, { t: 'inspect', id: o.id, n: o.name, l: o.lvl, race: o.race, job: o.job, tier: o.tier, jobName: pJob(o), guild: o.guild, eq: o.eq, eqp: o.eqp, cp: cpOf(o) });
      break;
    }
    case 'guild': if (msg.a === 'info' && !p.guild) send(p, { t: 'guild' }); else guildCommand(p, [msg.a]); break; // no guild yet: still answer, so the window can show its create form
    // vendors
    case 'vcreate': createVendor(p, msg); break;
    case 'vopen': if (typeof msg.owner === 'string') vendorView(p, msg.owner); break;
    case 'vbuy': if (typeof msg.owner === 'string') vendorBuy(p, msg.owner, msg.k, msg.n); break;
    case 'market': if (msg.a === 'buy' && typeof msg.owner === 'string') vendorBuy(p, msg.owner, msg.k, msg.n, { id: String(msg.id || ''), price: Number(msg.price) }); else send(p, marketMsg(p)); break;
    case 'vclose': vendorClose(p); break;
    case 'undoll': command(p, '/undoll'); break;
    case 'stamps': send(p, stampMsg(p)); break;
    case 'title': if (msg.a === 'set') setTitle(p, String(msg.id || '')); else send(p, titlesMsg(p)); break;
    case 'exped': exped(p, msg.a, Number(msg.h)); break;
    case 'bp': if (msg.a === 'claim') passClaim(p); else send(p, passMsg(p)); break;
    case 'rank': {
      if (clock() - (p.rankT || 0) < 2) return;
      p.rankT = clock();
      flushSaves();
      { const pub = (r) => seesAll(p) || !GM_NAMES.has(String(r.name).toLowerCase());
        send(p, { t: 'rank', list: db.ranking(20 + GM_NAMES.size).filter(pub).slice(0, 20), cp: db.rankingCp(20 + GM_NAMES.size).filter(pub).slice(0, 20),
          tw: db.rankingTower(weekNo(), 20 + GM_NAMES.size).filter(pub).slice(0, 20), ur: db.rankingUltra(20 + GM_NAMES.size).filter(pub).slice(0, 20), eb: db.rankingEternal(weekNo(), 20 + GM_NAMES.size).filter(pub).slice(0, 20), me: { tw: towerWeek(p).b, twAll: p.tw.all || 0, eb: ebWeek(p).b } }); }
      break;
    }
  }
}

// Wrong-password limits per 10 minutes. Phone networks share one address between many people, so the per-network limit is loose.
const LOGIN_FAILS_DEVICE = 30, LOGIN_FAILS_ACCOUNT = 50;
// behind Render / Cloudflare the socket address is the proxy: take the address the proxy reports
const clientIp = (req) => String(req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress || '').trim();
const NAME_RE = /^[\p{L}\p{M}\p{N}_]{3,14}$/u;
const ID_RE = /^[a-z0-9_]{4,20}$/; // a new login ID (kept apart from the character's name)
// the game's day is Thai time (UTC+7): daily rewards, missions and hunting jobs start over at midnight in Thailand
const dayStr = (d) => { const t = new Date(d.getTime() + 7 * 3600 * 1000); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`; };
const fixId = (id) => (id && ITEM_ALIASES[id]) || id;

// ---- Sign in with Google: the page gets an ID token from Google; we ask Google whether it is real,
// made for this game (aud) and not expired, and use the Google account id (sub) to find the player.
const GOOGLE_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
const GOOGLE_TEST = process.env.GOOGLE_TEST_TOKENS === '1'; // automated tests only: "test:<id>" stands in for Google
async function verifyGoogle(tok) {
  tok = String(tok || '');
  if (!GOOGLE_ID || tok.length < 8 || tok.length > 4096) return null;
  if (GOOGLE_TEST && tok.startsWith('test:')) return /^test:[\w-]{3,40}$/.test(tok) ? 'test-' + tok.slice(5) : null;
  try {
    const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(tok), { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    const okIss = j.iss === 'accounts.google.com' || j.iss === 'https://accounts.google.com';
    if (j.aud !== GOOGLE_ID || !okIss || Number(j.exp) * 1000 < Date.now() || !j.sub) return null;
    return String(j.sub);
  } catch { return null; }
}
const tokHash = (t) => crypto.createHash('sha256').update(String(t).slice(0, 100)).digest('hex');
const SESSION_DAYS = 30;
function newSession(key, old) {
  if (old) db.dropSession(tokHash(old));
  const tok = crypto.randomBytes(24).toString('base64url');
  db.addSession(key, tokHash(tok), Date.now() + SESSION_DAYS * 864e5);
  return tok;
}
function login(conn, msg, gsub = null) {
  if (conn.player) return;
  if (!db) { dbReady.then(() => login(conn, msg, gsub)); return; }
  const fail = (err, extra) => conn.ws.send(JSON.stringify({ t: 'loginFail', err, ...extra }));
  if (msg.g && !gsub) {
    if (msg.v !== BUILD) return fail('เกมมีอัปเดตใหม่ — กรุณารีโหลดหน้าเว็บ · Game updated, please reload.', { reload: true });
    if (!GOOGLE_ID) return fail('ยังไม่ได้เปิดการเข้าด้วย Gmail · Google sign-in is not set up yet.');
    if (conn.gBusy) return; conn.gBusy = true;
    verifyGoogle(msg.g).then((sub) => { conn.gBusy = false; if (conn.ws.readyState !== 1) return; if (sub) login(conn, msg, sub); else fail('ยืนยัน Gmail ไม่สำเร็จ กรุณากดปุ่ม Google ใหม่อีกครั้ง · Google sign-in failed, try again.', { gRetry: true }); });
    return;
  }
  // a saved device token stands in for the password (auto re-login after a drop or a server update)
  let tAcc = null;
  if (msg.tok && !gsub) {
    tAcc = db.sessionAccount(tokHash(msg.tok));
    if (!tAcc) return fail('เซสชันหมดอายุ กรุณาใส่รหัสผ่านอีกครั้ง · Please enter your password again.', { tokBad: true });
  }
  const gAcc = gsub ? db.getAccountByGoogle(gsub) : tAcc;
  const pass = String(msg.pass || '');
  // Login ID + password. The ID is not the character's name: nobody else sees it. An account made before IDs
  // existed has none, so its character name works as the ID.
  const lid = !gsub && !tAcc ? String(msg.id || '').trim().toLowerCase().slice(0, 40) : '';
  let idAcc = null;
  if (lid) {
    if (msg.v !== BUILD) return fail('เกมมีอัปเดตใหม่ — กรุณารีโหลดหน้าเว็บ · Game updated, please reload.', { reload: true });
    if (pass.length < 4 || pass.length > 64) return fail('รหัสผ่านต้องยาว 4-64 ตัวอักษร · Password: 4-64 characters');
    idAcc = db.getAccountByLogin(lid);
    if (!idAcc) { const a = db.getAccount(lid); if (a && !a.login) idAcc = a; }
    if (msg.reg) {
      if (!ID_RE.test(lid)) return fail('ไอดีต้องยาว 4-20 ตัว ใช้ได้เฉพาะ a-z 0-9 และ _ · ID: 4-20 letters, digits or _');
      if (idAcc || db.getAccount(lid) || GUEST_RE.test(lid)) return fail('ไอดีนี้มีคนใช้แล้ว ลองไอดีอื่น (ถ้าเป็นของคุณ กด "เข้าเกม") · This ID is taken.');
      const cn = String(msg.name || '').trim();
      if (!cn) return fail('', { needChar: true }); // ID and password are fine: now make the character
      if (!NAME_RE.test(cn)) return fail('ชื่อตัวละครต้องยาว 3-14 ตัว (ตัวอักษร ตัวเลข หรือ _)', { needChar: true });
      if (db.getAccount(cn.toLowerCase()) || GUEST_RE.test(cn.toLowerCase())) return fail('ชื่อตัวละครนี้มีคนใช้แล้ว ลองชื่ออื่น · This character name is taken.', { needChar: true });
    } else if (!idAcc) return fail('ไม่พบไอดีนี้ — ตรวจตัวสะกด หรือกด "สมัครไอดีใหม่" · ID not found.');
  }
  const name = gAcc ? gAcc.name : idAcc ? idAcc.name : String(msg.name || '').trim();
  if (gsub && !gAcc && !name) return fail('เข้าด้วย Gmail ครั้งแรก: ตั้งชื่อตัวละคร เลือกเผ่าและอาชีพ แล้วกด "เข้าสู่โลก" · First time with Gmail: pick a name, race and job, then press Enter World.', { needName: true });
  // A page left open from an older version would break on new data: make it reload.
  if (msg.v !== BUILD) return fail('เกมมีอัปเดตใหม่ — กรุณารีโหลดหน้าเว็บ (ปิดแท็บแล้วเปิดใหม่) · Game updated, please reload the page.', { reload: true });
  if (!NAME_RE.test(name)) return fail('ชื่อต้องยาว 3-14 ตัว (ตัวอักษรหรือตัวเลข)', gsub ? { needName: true } : undefined);
  if (!gsub && !tAcc && (pass.length < 4 || pass.length > 64)) return fail('รหัสผ่านต้องยาว 4-64 ตัวอักษร');
  const key = name.toLowerCase();
  const dev = audit.iph(conn.ip);
  let acc = db.getAccount(key);
  let c;
  if (acc && !gAcc) {
    if (gsub && acc.google) return fail('ชื่อนี้ผูกกับ Gmail บัญชีอื่นแล้ว · This name belongs to another Google account.', { needName: true });
    if (gsub && !pass) return fail('ชื่อตัวละครนี้มีคนใช้แล้ว ลองชื่ออื่น (ถ้าเป็นตัวละครเดิมของคุณ เข้าเกมด้วยไอดีเดิมก่อน แล้วผูก Gmail ที่เมนู ☰) · This character name is taken.', { needName: true });
  }
  if (acc) {
    const rf = watch.recentFails(key, dev);
    if (rf.d >= LOGIN_FAILS_DEVICE || rf.a >= LOGIN_FAILS_ACCOUNT) return fail('ใส่รหัสผ่านผิดหลายครั้งเกินไป กรุณารอ 10 นาทีแล้วลองใหม่ · Too many wrong passwords, wait 10 minutes.');
    if (!gAcc && hashPass(pass, acc.salt) !== acc.hash) {
      audit.add('login_fail', key, { data: { device: dev } });
      watch.loginFail(key, dev);
      return fail('รหัสผ่านไม่ถูกต้องสำหรับชื่อนี้ · Wrong password');
    }
    if (acc.banned_until > Date.now()) return fail(`บัญชีนี้ถูกแบนถึง ${new Date(acc.banned_until).toLocaleString('th-TH')}`);
    if (gsub && !gAcc) { db.setGoogle(key, gsub); audit.add('google_link', key, { data: { device: dev } }); }
    // kick an existing session first and save it, so no progress is lost
    for (const o of players.values()) {
      if (o.key !== key) continue;
      cleanupPlayer(o);
      db.saveCharacter(key, charRecord(o));
      toSave.delete(o); o.kicked = true; players.delete(o.id);
      send(o, { t: 'kicked' }); sysMsg(o, 'มีการล็อกอินบัญชีนี้จากที่อื่น'); o.ws.close();
    }
    c = db.getCharacter(key);
  } else {
    if (!RACES[msg.race] || !JOBS[msg.job]) return fail('เลือกเผ่าและอาชีพก่อน');
    { const o = db.getAccountByLogin(key); if (o && o.login !== lid) return fail('ชื่อตัวละครนี้ใช้ไม่ได้ ลองชื่ออื่น · This character name cannot be used.', lid ? { needChar: true } : gsub ? { needName: true } : undefined); } // it is somebody's login ID
    if (!gsub && pass.length < 4) return fail('รหัสผ่านต้องยาว 4-64 ตัวอักษร');
    const salt = crypto.randomBytes(16).toString('hex');
    // a Gmail-only account gets a long random password nobody knows; Google is its key
    db.createAccount(key, name, salt, hashPass(gsub && pass.length < 4 ? crypto.randomBytes(24).toString('hex') : pass, salt));
    if (gsub) db.setGoogle(key, gsub);
    if (lid) db.setLogin(key, lid);
    acc = db.getAccount(key);
    audit.add('register', key, { data: { device: dev, race: msg.race, job: msg.job } });
  }
  const isNew = !c;
  if (!c) {
    c = {
      race: msg.race, job: msg.job, lvl: 1, exp: 0, gold: 30, map: 'town',
      inv: [{ id: 'hp_potion', n: 5 }, { id: 'mp_potion', n: 3 }], eq: { weapon: STARTER_WEAPON[msg.job], armor: 'cloth_tunic', acc: null, cos: null, fit: null, relic: null, shoe: null, wing: null, wskin: null }, kin: null,
      extra: { ta: 0, ...(cleanLook(msg.look) ? { look: cleanLook(msg.look) } : {}) }, // the look chosen on the character screen; ta 0 = training grounds not done
    };
  }
  const x = c.extra || {};
  const eq = Object.fromEntries(EQ_SLOTS.map((k) => [k, null]));
  for (const [k, v] of Object.entries(c.eq || {})) if (k in eq && ITEMS[fixId(v)]) eq[k] = fixId(v);
  const wasCleric = c.job === 'cleric'; // the Cleric job became the Assassin: skill points come back
  if (wasCleric) c.job = 'assassin';
  let kin = null;
  if (c.kin && KINS[c.kin.type]) {
    const oldMode = c.kin.mode === 'follow' ? 'follow' : 'assist';
    kin = { ...newKin(c.kin.type, { x: 0, y: 0 }), lvl: c.kin.lvl, exp: c.kin.exp, out: c.kin.out !== false, evo: !!c.kin.evo || c.kin.lvl >= KIN_EVOLVE, sh: c.kin.sh ? 1 : 0, ...(RARE_KINS[c.kin.type] ? { st: cleanStar(c.kin.st) } : {}), ...(c.kin.sup ? { sup: 1 } : {}), ...kinGrown(c.kin), ai: { ...KIN_AI_DEFAULT, ...(c.kin.ai || { mode: oldMode }) } };
  }
  let plainN = 0;
  const kins = (Array.isArray(x.kins) ? x.kins : []).filter((k) => k && KINS[k.type] && (RARE_KINS[k.type] || plainN++ < KIN_BOX))
    .map((k) => ({ type: k.type, lvl: Math.max(1, Math.floor(k.lvl) || 1), exp: Math.max(0, Number(k.exp) || 0), evo: !!k.evo, sh: k.sh ? 1 : 0, ...(RARE_KINS[k.type] ? { st: cleanStar(k.st) } : {}), ...(k.sup ? { sup: 1 } : {}), ...kinGrown(k), ai: { ...KIN_AI_DEFAULT, ...(k.ai || {}) } }));
  const dex = {};
  for (const [k, v] of Object.entries(x.dex || {})) if (KINS[k]) dex[k] = v === 2 ? 2 : 1;
  for (const k of [kin, ...kins]) if (k && !RARE_KINS[k.type]) dex[k.type] = 2;
  for (const k of Object.keys(dex)) if (RARE_KINS[k]) delete dex[k];
  const life = {};
  for (const k of Object.keys(LIFE)) life[k] = { l: x.life?.[k]?.l || 1, e: x.life?.[k]?.e || 0 };
  const p = {
    id: 'p' + nextId++, key, ws: conn.ws, name: acc.name, race: c.race, job: c.job, tier: x.tier || 1, branch: x.branch === 'b' ? 'b' : 'a', lvl: c.lvl,
    bagX: Math.max(0, Math.min(BAG_COSTS.length, Math.floor(x.bagX) || 0)), kins, dex, dexR: (Array.isArray(x.dexR) ? x.dexR : []).filter((g) => DEX_GROUPS[g]),
    dm: x.dm && typeof x.dm === 'object' ? x.dm : null, kDirty: true, dia: Math.max(0, Math.floor(x.dia) || 0), diaLv: Number.isInteger(x.diaLv) ? x.diaLv : undefined, pity: Math.max(0, Math.floor(x.pity) || 0), gpt: Math.max(0, Math.floor(x.gpt) || 0), gs: x.gs && typeof x.gs === 'object' && x.gs.n && typeof x.gs.n === 'object' ? { wk: Number(x.gs.wk) || 0, n: x.gs.n } : undefined, kgift: x.kgift ? 1 : 0, cp: x.cp || 0, sealCd: 0, trialMob: null, exp: c.exp, gold: c.gold,
    inv: (c.inv || []).map((s) => cleanSlot(noCrit(fixId(s.id)), s.n, s.p)).filter((s) => ITEMS[s.id] && s.n > 0), eq, kin,
    eqp: Object.fromEntries(EQ_SLOTS.map((k) => [k, eq[k] ? clampPlus(x.eqp?.[k]) : 0])), look: cleanLook(x.look),
    life, quests: Object.fromEntries(Object.entries(x.quests || {}).filter(([id]) => QUESTS[id] && !QUESTS[id].retired)), qdone: x.qdone || [], seen: (Array.isArray(x.seen) ? x.seen : []).filter((id) => SCENES[id]), guild: x.guild || null, isle: x.isle || { furn: [], plots: [] },
    daily: x.daily || { last: '', streak: 0 }, muteUntil: x.muteUntil || 0,
    runes: loadRunes(x.runes), as: { gear: !!x.as?.gear, mats: !!x.as?.mats },
    stp: Object.fromEntries(STAT_KEYS.map((k) => [k, Math.max(0, Math.floor(x.stp?.[k] || 0))])),
    hp: 0, mp: 0, map: 'town', x: 0, y: 0, dir: 1, path: [], target: null, npc: null, shop: null, craftAt: null, act: null, gather: null,
    atkCd: 0, skillCds: JOBS[c.job].skills.map(() => 0), potCd: 0, combatT: 0, regenT: 0, repath: 0,
    dead: false, lastChat: 0, buffs: {}, invDirty: true, duel: null, qDirty: true, party: null, trade: null, invite: null, link: null, linkedBy: null, doll: null,
  };
  for (const id of Object.keys(p.quests)) if (!QUESTS[id]) delete p.quests[id];
  p.inv.cap = bagCap(p);
  p.bty = x.bty && typeof x.bty === 'object' ? { day: String(x.bty.day || ''), done: Math.max(0, Math.floor(x.bty.done) || 0), cur: x.bty.cur && MOBS[x.bty.cur.type] ? { type: x.bty.cur.type, c: Math.max(0, Math.min(BOUNTY.n, Math.floor(x.bty.cur.c) || 0)) } : null } : null;
  if (BASE_EXP !== 1) setTimeout(() => { if (players.has(p.id)) sysMsg(p, `🎉 Open Beta: EXP ×${BASE_EXP} ตลอดช่วงเบต้า!`); }, 2500);
  p.rb = Math.max(0, Math.min(REBIRTH.max, Math.floor(x.rb) || 0)); p.ur = p.rb >= REBIRTH.max ? Math.max(0, Math.min(ULTRA.max, Math.floor(x.ur) || 0)) : 0; p.peak = Math.max(0, Math.floor(x.peak) || 0);
  p.autoCfg = autoCfgOf(x.autoCfg);
  p.ta = x.ta === 0 ? 0 : 1; // only characters made since the training grounds start there
  p.dc = x.dc ? 1 : 0; // the Discord code reward was claimed (once per character)
  p.tp = x.tp ? 1 : 0; // the training diamonds were paid (once per character, also for older characters who train later)
  p.sk = {};
  if (x.sk && typeof x.sk === 'object') for (const [id, n] of Object.entries(x.sk)) { const v = Math.floor(Number(n)); if (v > 0 && /^[a-z_]{1,24}$/.test(id)) p.sk[id] = Math.min(SKILL_MAX, v); }
  if (wasCleric) { p.sk = {}; p.skVer = (p.skVer || 0) + 1; setTimeout(() => { if (players.has(p.id)) sysMsg(p, '🔪 อาชีพนักบวชเปลี่ยนเป็น นักฆ่า (Assassin) แล้ว: ตีเร็วมาก คริแรง คืนแต้มสกิลและแต้มพาสซีฟให้ทั้งหมด เลือกใหม่ได้เลย · Cleric is now Assassin: all skill points refunded'); }, 3000); }
  delete p.sk.p_swift; // Swift Step (walk speed) was taken out: its points come back
  { let back = 0; for (const id of REMOVED_PASSIVES) if (p.sk[id]) { back += p.sk[id]; delete p.sk[id]; }
    if (back) { p.skVer = (p.skVer || 0) + 1; setTimeout(() => { if (players.has(p.id)) sysMsg(p, `📘 สกิลติดตัวที่เพิ่ม EXP ทอง และโอกาสดรอป ถูกนำออกจากเกม: คืนแต้มสกิลให้ ${back} แต้ม เปิด 📘 ตารางสกิล เพื่อเลือกใหม่ · The EXP, gold and drop passives were removed: ${back} skill points are back.`); }, 3000); } }
  p.sart = SUPER_KIN.arts[x.sart] ? x.sart : null;
  p.refM = Array.isArray(x.refM) ? x.refM.filter((n) => REFERRAL.milestones.some((m) => m.n === n)) : []; p.ref20 = x.ref20 ? 1 : 0; p.ref400 = x.ref400 ? 1 : 0;
  p.refBy = db.getReferral(key)?.inviter || null;
  db.setDevice(key, dev);
  p.soul = Object.fromEntries(Object.entries(SOUL_PERKS).map(([k, perk]) => [k, Math.max(0, Math.min(perk.max, Math.floor(x.soul?.[k]) || 0))]));
  p.dg = x.dg && typeof x.dg.d === 'string' && x.dg.n && typeof x.dg.n === 'object' ? { d: x.dg.d, n: Object.fromEntries([...Object.keys(DUNGEONS), 'tower', 'eternal'].map((k) => [k, Math.max(0, Math.floor(x.dg.n[k]) || 0)])) } : null;
  p.tw = x.tw && typeof x.tw === 'object' ? { w: Math.floor(x.tw.w) || 0, b: Math.max(0, Math.floor(x.tw.b) || 0), t: Math.floor(x.tw.t) || 0, all: Math.max(0, Math.floor(x.tw.all) || 0) } : null;
  p.stamps = Object.fromEntries((Array.isArray(x.stamps) ? x.stamps : []).filter((t) => STAMP_ALL.has(t)).map((t) => [t, 1]));
  p.stampR = (Array.isArray(x.stampR) ? x.stampR : []).filter((g) => STAMP_MAPS[g]);
  p.title = TITLE_NAME[x.title] ? x.title : '';
  p.mentor = x.mentor && typeof x.mentor.key === 'string' ? { key: x.mentor.key, name: String(x.mentor.name || ''), got: (Array.isArray(x.mentor.got) ? x.mentor.got : []).filter((n) => MENTOR.steps.some((st) => st[0] === n)), done: x.mentor.done ? 1 : 0 } : null;
  p.mentG = Math.max(0, Math.floor(x.mentG) || 0);
  p.gr = x.gr && typeof x.gr === 'object' ? { w: Math.floor(x.gr.w) || 0, n: Math.max(0, Math.floor(x.gr.n) || 0), g: String(x.gr.g || ''), lw: Math.floor(x.gr.lw) || 0, ln: Math.max(0, Math.floor(x.gr.ln) || 0), lg: String(x.gr.lg || ''), paid: Math.floor(x.gr.paid) || 0 } : null;
  p.bp = x.bp && typeof x.bp.m === 'string' ? { m: x.bp.m, pts: Math.max(0, Math.min(PASS.per * PASS.steps, Math.floor(x.bp.pts) || 0)), got: Math.max(0, Math.min(PASS.steps, Math.floor(x.bp.got) || 0)) } : null;
  p.exped = x.exped && EXPED.hours.includes(x.exped.h) && Number.isFinite(x.exped.until) ? { h: x.exped.h, until: x.exped.until, pow: Math.max(0, Math.min(EXPED.powCap, Math.floor(x.exped.pow) || 0)) } : null;
  p.eb = x.eb && typeof x.eb === 'object' ? { w: Math.floor(x.eb.w) || 0, b: Math.max(0, Math.floor(x.eb.b) || 0), t: Math.floor(x.eb.t) || 0, pw: Math.floor(x.eb.pw) || 0, pb: Math.max(0, Math.floor(x.eb.pb) || 0) } : null;
  p.uh = x.uh && typeof x.uh === 'object' ? { w: Math.floor(x.uh.w) || 0, n: Math.max(0, Math.floor(x.uh.n) || 0), done: !!x.uh.done } : null;
  { const lr = p.runes; p.runes = lr.out; for (const sp of lr.spare) { const r = runeOf(sp); p.inv.push({ id: r.id, n: 1, p: r.seed }); } }
  p.bank = (Array.isArray(x.bank) ? x.bank : []).map((s) => cleanSlot(noCrit(fixId(s.id)), s.n, s.p)).filter((s) => ITEMS[s.id] && s.n > 0).slice(0, BANK_SLOTS); p.bank.cap = BANK_SLOTS;
  // the old single-step job quest became the second of three trials
  if (p.quests.adv2 && !p.qdone.includes('adv2_2')) {
    delete p.quests.adv2;
    if (p.tier < 2) { if (!p.qdone.includes('adv2_1')) p.qdone.push('adv2_1'); p.quests.adv2_2 = { c: 0 }; }
  }
  if (p.guild && !db.getGuild(p.guild)) p.guild = null;
  // Sky Isle was taken out of the game: furniture and seeds (bag, storage, placed on the isle) turn into the gold they cost
  {
    const worth = (id) => { const it = ITEMS[id]; return it && (it.type === 'furn' || it.type === 'seed') ? (it.price || it.sell || 0) : -1; };
    let refund = 0, n = 0;
    for (const list of [p.inv, p.bank]) for (let i = list.length - 1; i >= 0; i--) { const v = worth(list[i].id); if (v >= 0) { refund += v * list[i].n; n += list[i].n; list.splice(i, 1); } }
    for (const f of Array.isArray(x.isle?.furn) ? x.isle.furn : []) { const id = Object.keys(ITEMS).find((k) => ITEMS[k].type === 'furn' && ITEMS[k].obj === f.o); if (id) { refund += worth(id); n++; } }
    p.isle = { furn: [], plots: [] };
    if (n) {
      addGold(p, refund, 'isle_refund');
      setTimeout(() => { if (players.has(p.id)) sysMsg(p, `🏝️ ปิดระบบ Sky Isle แล้ว: เฟอร์นิเจอร์และเมล็ดพันธุ์ ${n} ชิ้นแลกคืนเป็น 💰 ${refund} gold`); }, 3000);
    }
  }
  const s = stats(p);
  p.hp = c.hp > 0 ? Math.min(s.maxHp, c.hp) : s.maxHp;
  p.mp = Math.min(s.maxMp, c.mp ?? s.maxMp);
  conn.player = p;
  p.iph = dev;
  audit.add('login', key, { data: { device: dev, lvl: p.lvl } });
  players.set(p.id, p);
  db.saveCharacter(key, charRecord(p));
  if (isNew && msg.ref) setTimeout(() => { if (players.get(p.id) === p) refEnter(p, msg.ref, true); }, 1500); // came from a friend's invite link
  if (spSpent(p) > spTotal(p)) { p.sk = {}; p.skVer = (p.skVer || 0) + 1; setTimeout(() => sysMsg(p, '📘 ระบบแต้มสกิลเปลี่ยนแล้ว: คืนแต้มสกิลให้ทั้งหมด เลือกใหม่ได้ฟรีที่ 📘 ตารางสกิล · Skill points were refunded.'), 2500); }
  const okPos = c.map && maps[c.map] && !maps[c.map].instance && !maps[c.map].isle && Number.isFinite(c.x) && !maps[c.map].blocked(c.x, c.y);
  send(p, {
    t: 'welcome', tok: newSession(key, msg.tok), name: p.name, id: p.id, job: p.job, tier: p.tier, branch: p.branch, passives: passivesOf(p.job), skillMax: SKILL_MAX, passiveMax: PASSIVE_MAX, skillReset: SKILL_RESET_COST, jobNames: jobNames(p.job, p.branch), skills: pSkills(p), items: ITEMS, kins: KINS,
    fashion: FASHION, rebirth: REBIRTH, ultra: ULTRA, soulPerks: SOUL_PERKS, soulReset: SOUL_RESET_COST, resetDia: RESET_DIA, expRate: BASE_EXP, elements: ELEMENTS, sets: SETS, grades: GRADE_INFO, bagCosts: BAG_COSTS, bagStep: BAG_STEP, dexGroups: DEX_GROUPS, stampMaps: STAMP_MAPS, stampTiers: STAMP_TIERS, wb: wbInfo(),
    recipes: RECIPES, life: LIFE, events: activeEvents(), gm: isGm(p), kinEvolve: KIN_EVOLVE, kinMaxLvl: KIN_MAX, kinRb: { max: KIN_REBIRTH.max, bonus: KIN_REBIRTH.bonus }, kinAw: { max: KIN_AWAKEN.max, bonus: KIN_AWAKEN.bonus }, superKin: SUPER_KIN, gacha: GACHA, starMax: STAR_MAX,
    runes: { kinds: RUNE_KINDS, slots: RUNE_SLOT_LVL, max: RUNE_MAX, dust: RUNE_DUST },
    mobs: Object.fromEntries(Object.entries(MOBS).map(([k, v]) => [k, { name: v.name, lvl: v.lvl, boss: !!v.boss, scale: v.scale || 1, flying: !!v.flying, el: v.el || null, tame: !!KINS[k], ...(MOB_VARIANTS[k] || {}) }])),
  });
  if (!p.ta) enterTraining(p);
  else enterMap(p, okPos ? c.map : 'town', okPos ? c.x : undefined, okPos ? c.y : undefined);
  if (p.eb) ebWeek(p); // pays last week's prize of The Unbroken, if one is waiting
  if (!gmHidden(p)) broadcast({ t: 'chat', sys: true, text: `${p.name} เข้าสู่โลกแล้ว` });
  for (const ev of activeEvents()) sysMsg(p, `🏮 ${EVENTS[ev].name}: ${EVENTS[ev].desc}`);
  for (const e of TIMED) if (timedOn(e)) sysMsg(p, e.on);
  dailyReward(p);
  diaMilestones(p);
  if (p.guild) guildMsg(p.guild, `🏰 ${p.name} ออนไลน์แล้ว`);
}

// 7-day login calendar. Logging in makes today's reward ready; the player claims it with a button.
// p.daily.last = the last day claimed, p.daily.streak = days claimed in a row (a missed day starts again at 1).
function dailyState(p) {
  const now = new Date(), today = dayStr(now);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  const can = p.daily.last !== today;
  const next = can ? (p.daily.last === dayStr(y) ? (p.daily.streak || 0) + 1 : 1) : p.daily.streak || 1;
  const slot = (next - 1) % DAILY.length; // today's square (0-6)
  return { can, next, slot };
}
function dailySend(p, open) {
  const d = dailyState(p);
  send(p, { t: 'daily', can: d.can, slot: d.slot, day: d.next, week: DAILY, open: !!open });
}
function dailyReward(p) { if (dailyState(p).can) dailySend(p, true); } // at login: show the calendar if today is not claimed yet
function dailyClaim(p) {
  const d = dailyState(p);
  if (!d.can) return dailySend(p);
  const r = DAILY[d.slot];
  p.daily.streak = d.next; p.daily.last = dayStr(new Date());
  addDia(p, r.dia, 'ล็อกอินรายวัน', false);
  addGold(p, r.gold, 'login_reward');
  for (const [id, n] of r.items) giveOrDrop(p, id, n, 'login_reward');
  markSave(p);
  send(p, { t: 'daily', can: false, slot: d.slot, day: d.next, week: DAILY, got: d.slot });
  if (r.big) broadcast({ t: 'chat', sys: true, text: `🎫 ${p.name} ล็อกอินครบ 7 วัน ได้ตั๋ว Astral Kin SR+! · claimed the 7-day login prize!` });
}

// tidy up all the social state a player holds (disconnect or kick)
// A guest (GuestNNNNN) may pick a real name once. The account moves to the new name with its password,
// the session ends, and the page logs straight back in under the new name.
const GUEST_RE = /^guest\d{5}$/;
// ---- link Gmail while playing: the player is already inside their character, so its password is not asked again
function googleLink(p, msg) {
  const acc = () => db.getAccount(p.key) || {};
  const say = (ok, text) => send(p, { t: 'glink', ok, text, linked: !!acc().google, on: !!GOOGLE_ID });
  if (msg.a === 'status' || typeof msg.g !== 'string') return say(true, '');
  if (!GOOGLE_ID) return say(false, 'ยังไม่ได้เปิดการเข้าด้วย Gmail');
  if (acc().google) return say(false, 'ตัวละครนี้ผูกกับ Gmail อยู่แล้ว');
  const now = Date.now();
  if (p.gBusy || now - (p.gTry || 0) < 3000) return say(false, 'รอสักครู่แล้วลองใหม่');
  p.gBusy = true; p.gTry = now;
  const key = p.key;
  verifyGoogle(msg.g).then((sub) => {
    p.gBusy = false;
    if (p.key !== key || !players.has(p.id)) return;
    if (!sub) return say(false, 'ยืนยัน Gmail ไม่สำเร็จ กดปุ่ม Google ใหม่อีกครั้ง');
    const other = db.getAccountByGoogle(sub);
    if (other && other.key !== key) return say(false, `Gmail นี้ผูกกับตัวละคร ${other.name} อยู่แล้ว (Gmail หนึ่งบัญชีผูกได้หนึ่งตัวละคร)`);
    if (acc().google) return say(false, 'ตัวละครนี้ผูกกับ Gmail อยู่แล้ว');
    db.setGoogle(key, sub); audit.add('google_link', key, { data: { ingame: 1 } });
    say(true, '✅ ผูก Gmail สำเร็จ ครั้งหน้ากดปุ่ม Google เพื่อเข้าตัวละครนี้ได้เลย รหัสผ่านเดิมยังใช้ได้');
  }).catch(() => { p.gBusy = false; });
}
function guestRename(p, msg) {
  const name = String(msg.name || '').trim(), key = name.toLowerCase();
  const no = (text) => send(p, { t: 'rename', err: text });
  if (!GUEST_RE.test(p.key)) return no('เปลี่ยนชื่อได้เฉพาะบัญชี Guest เท่านั้น');
  if (!NAME_RE.test(name)) return no('ชื่อต้องยาว 3-14 ตัว (ตัวอักษร ตัวเลข หรือ _)');
  if (GUEST_RE.test(key)) return no('ตั้งชื่อใหม่ที่ไม่ใช่ Guest');
  if (GM_NAMES.has(key) || MOD_NAMES.has(key) || /^(gm|admin|mod|system|lumina)/i.test(name)) return no('ใช้ชื่อนี้ไม่ได้');
  if (db.getAccount(key) || db.getAccountByLogin(key)) return no('ชื่อนี้มีคนใช้แล้ว ลองชื่ออื่น');
  if (p.trade || p.duel || vendors.has(p.key)) return no('ปิดการแลกเปลี่ยน ดวล หรือแผงร้านก่อน แล้วค่อยเปลี่ยนชื่อ');
  const old = p.key;
  cleanupPlayer(p);
  db.saveCharacter(old, charRecord(p));
  toSave.delete(p); p.kicked = true; players.delete(p.id);
  if (!db.renameAccount(old, key, name)) { p.kicked = false; players.set(p.id, p); return no('เปลี่ยนชื่อไม่สำเร็จ ลองใหม่อีกครั้ง'); }
  audit.add('rename', key, { data: { from: old } });
  send(p, { t: 'rename', ok: name });
  setTimeout(() => { try { p.ws.close(); } catch {} }, 150);
}
function cleanupPlayer(p) {
  flushFarm(p);
  audit.add('logout', p.key, { data: { lvl: p.lvl, gold: p.gold } });
  if (p.duel) { const o = players.get(p.duel.with); endDuel(p, o || null, 'คู่ต่อสู้ออกไปแล้ว'); }
  if (p.trade) cancelTrade(p, 'ยกเลิกการแลกเปลี่ยน: อีกฝ่ายออกไปแล้ว');
  if (p.link) breakLink(p);
  if (p.linkedBy) breakLink(players.get(p.linkedBy), 'ร่างที่คุณสิงออกจากเกม — Soul Link สิ้นสุดลง');
  leaveParty(p);
}

// ---------------------------------------------------------------- simulation
function moveAlong(e, speed, dt) {
  let budget = speed * dt;
  while (budget > 0 && e.path.length) {
    const n = e.path[0];
    const dx = n.x - e.x, dy = n.y - e.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx - dy) > 0.01) e.dir = dx - dy > 0 ? 1 : -1;
    if (d <= budget) { e.x = n.x; e.y = n.y; e.path.shift(); budget -= d; } else {
      e.x += (dx / d) * budget; e.y += (dy / d) * budget; budget = 0;
    }
  }
}
function steer(e, mapId, tx, ty, speed, dt) {
  const map = maps[mapId];
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d < 0.05) return true;
  const step = Math.min(d, speed * dt);
  const nx = e.x + (dx / d) * step, ny = e.y + (dy / d) * step;
  if (!map.blocked(nx, ny)) { e.x = nx; e.y = ny; } else if (!map.blocked(nx, e.y)) e.x = nx;
  else if (!map.blocked(e.x, ny)) e.y = ny;
  else return true;
  if (Math.abs(dx - dy) > 0.01) e.dir = dx - dy > 0 ? 1 : -1;
  return d <= step;
}

// ---- a Kin has a life of its own: monster area attacks hurt it, and at 0 it rests before coming back
const kinDown = (k) => !!k && (k.ko || 0) > clock();
const kinStatCache = new WeakMap(); // per Kin, half a second: the snapshot asks for this several times a tick
function kinStats(p) {
  const k = p.kin, t = clock(), c = kinStatCache.get(k);
  if (c && t - c.t < 0.5) return c.v;
  const v = kinStatsNow(p); kinStatCache.set(k, { t, v }); return v;
}
function kinStatsNow(p) {
  const k = p.kin, B = KIN_BODY;
  const m = (k.evo ? 1.3 : 1) * (k.sh ? 1.15 : 1) * (k.sup ? SUPER_KIN.atk : 1) * kinPower(k) * (B.rare[RARE_KINS[k.type]?.rare] || 1);
  return { maxHp: Math.round((B.hp + B.hpGrow * (k.lvl - 1)) * m + stats(p, true).maxHp * B.ownerHp), atk: kinAtk(p), def: Math.round((B.def + B.defGrow * (k.lvl - 1)) * m) };
}
const kinHp = (p) => { const k = p.kin, mh = kinStats(p).maxHp; if (k.hp == null || k.hp > mh) k.hp = mh; return k.hp; };
function hurtKin(p, dmg) {
  const k = p.kin;
  if (!k || !k.out || p.link || p.dead || kinDown(k) || (p.god && isGm(p))) return;
  const ks = kinStats(p);
  dmg = Math.max(1, Math.round(dmg * 100 / (100 + ks.def)));
  k.hp = kinHp(p) - dmg; k.hitT = clock();
  fx(p.map, { k: 'dmg', x: r1(k.x), y: r1(k.y), v: dmg, to: 'p' });
  if (k.hp <= 0) {
    k.hp = 0; k.ko = clock() + KIN_BODY.ko; k.target = null;
    fx(p.map, { k: 'word', x: r1(k.x), y: r1(k.y), text: '💫 Kin หมดแรง!', col: '#ffb0c8' });
    sysMsg(p, `💫 Kin ของคุณหมดแรง พัก ${KIN_BODY.ko} วินาที (ระหว่างนี้ไม่โจมตีและไม่มีออร่า)`);
  }
}
// called every tick for a Kin that is out: wake after the rest, mend slowly when nothing has hit it for a while
function kinMend(p, dt) {
  const k = p.kin, t = clock();
  if (k.ko) {
    if (t < k.ko) return false;
    k.ko = 0; k.hp = Math.round(kinStats(p).maxHp * KIN_BODY.back);
    sysMsg(p, '🐾 Kin ของคุณฟื้นแล้ว กลับมาช่วยสู้ต่อ');
  }
  if (k.hp != null && t - (k.hitT || 0) > KIN_BODY.calm) { const mh = kinStats(p).maxHp; if (k.hp < mh) k.hp = Math.min(mh, k.hp + mh * KIN_BODY.regen * dt); }
  return true;
}
function kinAtk(p) {
  const k = p.kin, def = KINS[k.type];
  return Math.round((def.atk + def.grow * (k.lvl - 1) + stats(p).atk * 0.15) * (k.evo ? 1.3 : 1) * (k.sh ? 1.15 : 1) * (k.sup ? SUPER_KIN.atk : 1) * kinRbMult(k.rb));
}
// the Super Art that works right now: only with an awakened Kin out at your side
function superArt(p) {
  const k = p.kin;
  if (!p.sart || !k || !k.sup || !k.out || p.link || (p.rb || 0) < SUPER_KIN.rb) return null;
  return SUPER_KIN.arts[p.sart];
}
// ---------------------------------------------------------------- invite a friend
const REF_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L to misread
function refCode(p) {
  const acc = db.getAccount(p.key);
  if (acc?.ref) return acc.ref;
  for (let i = 0; i < 20; i++) {
    const code = 'LT' + Array.from(crypto.randomBytes(5), (b) => REF_ABC[b % REF_ABC.length]).join('');
    if (db.getAccountByRef(code)) continue;
    db.setRef(p.key, code); return code;
  }
  return null;
}
const refGive = (p, r, src) => {
  if (r.dia) addDia(p, r.dia, src);
  if (r.gold) addGold(p, r.gold, src);
  for (const [id, n] of r.items || []) giveOrDrop(p, id, n, src);
};
const rewardText = (r) => [r.dia ? `💎 ${r.dia}` : '', r.gold ? `💰 ${r.gold.toLocaleString()}` : '', ...(r.items || []).map(([id, n]) => `${ITEMS[id]?.icon || ''} ${ITEMS[id]?.name || id} ×${n}`)].filter(Boolean).join(' · ');
// the friend's best level counts, so a friend who has been reborn still counts as past Lv 20 and 50
const refBest = (r) => (r.rb > 0 ? 999 : Math.max(r.lvl || 0, r.peak || 0));
function refEnter(p, raw, quiet = false) {
  const code = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  const no = (m) => { if (!quiet) sysMsg(p, `🤝 ${m}`); sendRef(p); };
  if (!code) return no('ใส่โค้ดเพื่อนก่อน · Enter a code.');
  if (p.refBy || db.getReferral(p.key)) return no('คุณกรอกโค้ดเพื่อนไปแล้ว · You already used a friend code.');
  if (p.rb || p.lvl > REFERRAL.maxLvl) return no(`กรอกโค้ดได้ถึง Lv ${REFERRAL.maxLvl} เท่านั้น · Codes are for new players (up to Lv ${REFERRAL.maxLvl}).`);
  const inv = db.getAccountByRef(code);
  if (!inv) return no('ไม่พบโค้ดนี้ · That code does not exist.');
  if (inv.key === p.key) return no('ใช้โค้ดของตัวเองไม่ได้ · You cannot use your own code.');
  // one friend from the inviter's own network (a housemate) is fine; more looks like alt accounts
  const myDev = db.getAccount(p.key)?.dev || p.iph;
  if (inv.dev && inv.dev === myDev && db.referralsBy(inv.key).filter((r) => r.dev === myDev).length >= 1) return no('ใช้โค้ดจากเครือข่ายเดียวกันได้แค่ 1 คน · Only one friend per network.');
  db.addReferral(p.key, inv.key);
  p.refBy = inv.key;
  audit.add('referral', p.key, { data: { inviter: inv.key, code } });
  refGive(p, REFERRAL.newbie, 'ชวนเพื่อน');
  sysMsg(p, `🤝 ใช้โค้ดของ ${inv.name} สำเร็จ! ได้รับ ${rewardText(REFERRAL.newbie)} · ถึง Lv 20 รับอีก 💎 ${REFERRAL.newbie20.dia} · ปาร์ตี้กับ ${inv.name} ได้ EXP +${REFERRAL.buddyExp * 100}%`);
  const o = [...players.values()].find((x) => x.key === inv.key);
  if (o) { sysMsg(o, `🤝 ${p.name} เข้าเกมด้วยโค้ดของคุณ! เปิด ☰ → 🤝 ชวนเพื่อน เพื่อรับรางวัล`); sendRef(o, true); }
  markSave(p); sendRef(p);
}
// rewards for the inviter: each friend's steps, then the milestones
function refClaim(p) {
  const rows = db.referralsBy(p.key), got = [];
  // one time only: the first friend to reach Lv 20 pays the big bonus, in place of that friend's step rewards
  if (!p.ref400) {
    const r = rows.find((x) => refBest(x) >= 20);
    if (r) {
      p.ref400 = 1; refGive(p, REFERRAL.first, `ชวนเพื่อนคนแรก: ${r.name}`); got.push(`${r.name} เพื่อนคนแรกถึง Lv 20 (💎 ${REFERRAL.first.dia})`);
      for (const st of REFERRAL.steps) r.paid[st.k] = 1;
      db.setReferralPaid(r.invitee, r.paid);
    }
  }
  for (const r of rows) {
    const best = refBest(r);
    let changed = false;
    for (const st of REFERRAL.steps) {
      if (r.paid[st.k] || best < st.lvl) continue;
      r.paid[st.k] = 1; changed = true;
      refGive(p, st, `ชวนเพื่อน: ${r.name}`); got.push(`${r.name} ${st.th}`);
    }
    if (changed) db.setReferralPaid(r.invitee, r.paid);
  }
  const active = rows.filter((r) => refBest(r) >= 20).length;
  p.refM = p.refM || [];
  for (const m of REFERRAL.milestones) {
    if (active < m.n || p.refM.includes(m.n)) continue;
    p.refM.push(m.n); refGive(p, m, `ชวนเพื่อนครบ ${m.n} คน`); got.push(`ครบ ${m.n} คน`);
  }
  sysMsg(p, got.length ? `🤝 รับรางวัลชวนเพื่อนแล้ว: ${got.join(', ')}` : '🤝 ยังไม่มีรางวัลใหม่ · Nothing new to claim yet.');
  markSave(p); sendRef(p);
}
function sendRef(p, quiet = false) {
  const rows = db.referralsBy(p.key);
  const friends = rows.map((r) => {
    const best = refBest(r);
    return { n: r.name, lvl: r.rb > 0 ? `🌟${r.rb}` : r.lvl || 1, steps: REFERRAL.steps.map((st) => (r.paid[st.k] ? 2 : best >= st.lvl ? 1 : 0)) };
  });
  const active = rows.filter((r) => refBest(r) >= 20).length;
  const by = p.refBy ? db.getAccount(p.refBy)?.name : null;
  send(p, { t: 'ref', quiet: quiet ? 1 : 0, code: refCode(p), by, can: !p.refBy && !p.rb && p.lvl <= REFERRAL.maxLvl, maxLvl: REFERRAL.maxLvl, buddy: REFERRAL.buddyExp,
    first: { dia: REFERRAL.first.dia, done: p.ref400 ? 1 : 0, ready: !p.ref400 && rows.some((r) => refBest(r) >= 20) ? 1 : 0 },
    newbie: rewardText(REFERRAL.newbie), newbie20: REFERRAL.newbie20.dia, steps: REFERRAL.steps.map((st) => ({ th: st.th, r: rewardText(st) })),
    friends, active, miles: REFERRAL.milestones.map((m) => ({ n: m.n, r: rewardText(m), done: (p.refM || []).includes(m.n) ? 1 : 0 })),
    claim: (!p.ref400 && rows.some((r) => refBest(r) >= 20)) || friends.some((f) => f.steps.includes(1)) || REFERRAL.milestones.some((m) => active >= m.n && !(p.refM || []).includes(m.n)) });
}
function kinAwaken(p) {
  const k = p.kin, S = SUPER_KIN;
  if ((p.rb || 0) < S.rb) return sysMsg(p, `🌟 Super Kin ปลดล็อกเมื่อจุติครบ ${S.rb} ครั้ง · Unlocks after ${S.rb} rebirths.`);
  if (!k) return sysMsg(p, 'ต้องมี Kin ข้างตัวก่อน · Bring out a Kin first.');
  if (k.sup) return sysMsg(p, 'Kin ตัวนี้ตื่นแล้ว · Already awakened.');
  const treats = p.inv.filter((x) => x.id === 'kin_treat').reduce((a, x) => a + x.n, 0);
  if ((p.dia || 0) < S.dia || treats < S.treats) return sysMsg(p, `🌟 ปลุก Super Kin ใช้ 💎 ${S.dia} และ 🍪 Kin Treat ×${S.treats}`);
  if (!takeItem(p, 'kin_treat', S.treats)) return;
  addDia(p, -S.dia, 'super_kin', false);
  k.sup = 1; if (!p.sart) p.sart = 'reaper';
  fx(p.map, { k: 'hatch', id: p.id });
  herald(`🌟 ${p.name} ปลุก Super Kin ${KINS[k.type].name} สำเร็จ! · awakened a Super Kin!`, p);
  p.kDirty = true; markSave(p);
}
function setSuperArt(p, id) {
  const S = SUPER_KIN;
  if (!S.arts[id] || (p.rb || 0) < S.rb || p.sart === id) return;
  const first = !p.sart;
  if (!first && p.gold < S.artCost) return sysMsg(p, `เปลี่ยนท่าพิเศษใช้ ${S.artCost} gold · Changing the Super Art costs ${S.artCost} gold.`);
  if (!first) addGold(p, -S.artCost, 'super_art');
  p.sart = id; markSave(p);
  sysMsg(p, `${S.arts[id].icon} ท่าพิเศษ Super Kin: ${S.arts[id].th} · ${S.arts[id].about}`);
}
function tickKin(p, dt) {
  const k = p.kin;
  if (!k || !k.out || p.dead || p.link) return;
  if (dist(k, p) > 9 || k.map !== p.map) { k.x = p.x - 0.6; k.y = p.y + 0.6; k.map = p.map; }
  if (!kinMend(p, dt)) return; // resting after its life ran out
  const def = KINS[k.type], ai = k.ai;
  k.cd = Math.max(0, k.cd - dt);
  k.skCd = Math.max(0, k.skCd - dt);
  k.healCd = Math.max(0, k.healCd - dt);
  if (dist(k, p) > 9 || k.map !== p.map) { k.x = p.x - 0.6; k.y = p.y + 0.6; k.map = p.map; }
  const s = stats(p);
  const hurt = p.hp < (s.maxHp * ai.healAt) / 100;
  // Astral Kin: cast their spell whenever it is ready (buffs only while there is a fight; heals when hurt; mana when low)
  if (def.spell) {
    k.spCd = Math.max(0, (k.spCd ?? 3) - dt);
    const sp = def.spell, fighting = p.target || p.combatT > 0;
    const near = (r) => [...mobs.values()].some((mo) => mo.map === p.map && mo.hp > 0 && dist(mo, p) <= r);
    const want = sp.stop || sp.nuke ? fighting && near((sp.stop || sp.nuke).radius) : sp.mod ? fighting : sp.heal ? p.hp < s.maxHp * 0.7 : p.mp < s.maxMp * 0.6;
    if (k.spCd <= 0 && want) kinSpell(p, k, def, s);
  }
  // healer Kin: passive heal and Bloom skill when the owner drops below the AI threshold
  if (def.heal && k.healCd <= 0 && hurt) {
    k.healCd = 8;
    const amt = Math.round(s.maxHp * def.heal * (k.evo ? 1.3 : 1));
    p.hp = Math.min(s.maxHp, p.hp + amt);
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
  }
  if (def.skill.kind === 'heal' && ai.skill !== 'never' && k.skCd <= 0 && hurt) {
    k.skCd = def.skill.cd;
    const amt = Math.round(s.maxHp * def.skill.pct);
    p.hp = Math.min(s.maxHp, p.hp + amt);
    fx(p.map, { k: 'kskill', id: p.id, s: k.type, tx: r1(p.x), ty: r1(p.y) });
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
  }
  // pick a target based on the AI mode
  let m = null;
  if (ai.mode !== 'follow') {
    m = mobs.get(p.target);
    if (!m) for (const o of mobs.values()) if (o.map === p.map && o.target === p.id) { m = o; break; }
    if (!m && ai.mode === 'attack') {
      m = mobs.get(k.target);
      if (!m) {
        let bd = 5;
        for (const o of mobs.values()) if (o.map === p.map && dist(o, p) < bd) { bd = dist(o, p); m = o; }
      }
    }
    if (m && (m.map !== p.map || dist(m, p) > 9)) m = null;
  }
  k.target = m ? m.id : null;
  if (m) {
    if (dist(k, m) > def.range) steer(k, p.map, m.x, m.y, 4.2, dt);
    else {
      k.dir = m.x - m.y - (k.x - k.y) >= 0 ? 1 : -1;
      const useSk = def.skill.kind !== 'heal' && k.skCd <= 0 && (ai.skill === 'always' || (ai.skill === 'boss' && MOBS[m.type].boss));
      if (useSk) {
        k.skCd = def.skill.cd; k.cd = def.aspd;
        fx(p.map, { k: 'kskill', id: p.id, s: k.type, tx: r1(m.x), ty: r1(m.y) });
        const atk = kinAtk(p);
        if (def.skill.kind === 'aoe') {
          for (const o of [...mobs.values()]) if (o.map === p.map && dist(o, m) <= def.skill.radius && mobs.has(o.id)) damageMob(p, o, def.skill.mult, { atk, kin: true });
        } else damageMob(p, m, def.skill.mult, { atk, kin: true });
      } else if (k.cd <= 0) {
        k.cd = def.aspd;
        fx(p.map, { k: 'katk', id: p.id, tx: r1(m.x), ty: r1(m.y), r: def.range > 2 ? 1 : 0 });
        damageMob(p, m, 1, { atk: kinAtk(p), kin: true });
      }
    }
  } else {
    const fxp = p.x - 0.7, fyp = p.y + 0.7;
    if (Math.hypot(k.x - fxp, k.y - fyp) > 1.2) steer(k, p.map, fxp, fyp, 4.4, dt);
  }
}

function tickPlayer(p, dt) {
  const map = maps[p.map];
  if (!map) { enterMap(p, 'town'); return; }
  const s = stats(p);
  p.atkCd = Math.max(-0.1, p.atkCd - dt); // keep the leftover of one tick only
  for (let i = 0; i < p.skillCds.length; i++) p.skillCds[i] = Math.max(0, p.skillCds[i] - dt);
  p.potCd = Math.max(0, p.potCd - dt);
  p.whiffCd = Math.max(0, (p.whiffCd || 0) - dt);
  p.sealCd = Math.max(0, (p.sealCd || 0) - dt);
  p.combatT = Math.max(0, p.combatT - dt);
  const t = clock();
  for (const [id, b] of Object.entries(p.buffs)) if (b.until <= t) { delete p.buffs[id]; clampVitals(p); }
  if (p.doll && p.doll.until <= t) { p.doll = null; clampVitals(p); sysMsg(p, 'ร่าง Doll หมดเวลาแล้ว'); }
  if (p.invite && p.invite.until < t) p.invite = null;
  if (p.dead) return;

  // Soul Linked: ride along inside the host
  if (p.link) {
    const h = players.get(p.link);
    if (!h || h.dead) { breakLink(p, 'Soul Link สิ้นสุดลง'); return; }
    p.x = h.x; p.y = h.y; p.dir = h.dir;
    regen(p, s, map, dt);
    return;
  }

  tickDuel(p);
  if (p.target && p.target[0] === 'p') {
    const o = duelFoe(p);
    if (!o || o.id !== p.target) p.target = null;
    else {
      const d = dist(p, o);
      if (d > s.range) {
        p.repath -= dt;
        if (p.repath <= 0 || !p.path.length) { p.path = findPath(map, p.x, p.y, o.x, o.y, 1500) || []; p.repath = 0.4; }
      } else {
        p.path = [];
        p.dir = o.x - o.y - (p.x - p.y) >= 0 ? 1 : -1;
        let swings = 0, crit = false;
        const tx = r1(o.x), ty = r1(o.y);
        for (; p.atkCd <= 0 && swings < 4 && p.duel; swings++) {
          p.atkCd += s.aspd * BASIC_SPEED;
          crit = damageDuel(p, o, BASIC_DMG, { defMult: BASIC_DEF }) || crit;
        }
        if (swings) fx(p.map, { k: 'atk', id: p.id, tx, ty, r: s.range > 2 ? 1 : 0, c: crit ? 1 : 0, mid: o.id });
        if (p.atkCd < 0) p.atkCd = 0;
      }
    }
  } else if (p.target) {
    const m = mobs.get(p.target);
    if (!m || m.map !== p.map) p.target = null;
    else {
      const d = dist(p, m);
      if (d > s.range) {
        p.repath -= dt;
        if (p.repath <= 0 || !p.path.length) { p.path = findPath(map, p.x, p.y, m.x, m.y, 1500) || []; p.repath = 0.5; }
      } else {
        p.path = [];
        p.dir = m.x - m.y - (p.x - p.y) >= 0 ? 1 : -1;
        // several swings can land in one 100 ms tick
        let swings = 0, crit = false;
        const tx = r1(m.x), ty = r1(m.y);
        for (; p.atkCd <= 0 && swings < 4 && mobs.has(m.id); swings++) {
          p.atkCd += s.aspd * BASIC_SPEED; p.combatT = 4;
          damageMob(p, m, BASIC_DMG, { atk: s.atk, defMult: BASIC_DEF });
          crit ||= m.lastCrit;
        }
        // one animation cue per tick; c = a critical hit landed (clients play the critical move)
        if (swings) fx(p.map, { k: 'atk', id: p.id, tx, ty, r: s.range > 2 ? 1 : 0, c: crit ? 1 : 0, mid: m.id });
        if (p.atkCd < 0) p.atkCd = 0;
      }
    }
  }
  tickAuto(p, dt);
  moveAlong(p, s.speed, dt);
  if (p.step) { // keyboard walking (WASD / arrows): slide along walls
    if (t > p.step.until || p.dead) p.step = null;
    else {
      const st = s.speed * dt, nx = p.x + p.step.dx * st, ny = p.y + p.step.dy * st;
      if (!map.blocked(nx, ny)) { p.x = nx; p.y = ny; } else if (p.step.dx && !map.blocked(nx, p.y)) p.x = nx;
      else if (p.step.dy && !map.blocked(p.x, ny)) p.y = ny;
      if (Math.abs(p.step.dx - p.step.dy) > 0.01) p.dir = p.step.dx - p.step.dy > 0 ? 1 : -1;
    }
  }
  const tm = p.target && (mobs.get(p.target) || (p.target[0] === 'p' && duelFoe(p)));
  if (tm && dist(p, tm) <= s.range) p.path = [];

  if (p.npc) {
    const npc = npcById(p, p.npc);
    if (npc && dist(p, npc) <= 2.2) { p.path = []; talkNpc(p, npc); } else if (!npc || !p.path.length) p.npc = null;
  }
  if (p.act && !p.path.length) {
    if (Math.hypot(p.x - (p.act.x + 0.5), p.y - (p.act.y + 0.5)) <= p.act.reach) beginGather(p); else p.act = null;
  }
  if (p.gather && p.gather.until <= t) finishGather(p);

  const portal = map.portals.find((o) => o.x === Math.floor(p.x) && o.y === Math.floor(p.y));
  if (portal) {
    if (portal.minLvl && mapLvl(p) < portal.minLvl) {
      p.x = p.lastSafe.x; p.y = p.lastSafe.y; p.path = [];
      if (t - (p.portalMsgT || 0) > 3) { p.portalMsgT = t; sysMsg(p, `🔒 ต้อง Lv ${portal.minLvl} ถึงจะไปทางนี้ได้`); }
    } else if (p.trade) {
      p.x = p.lastSafe.x; p.y = p.lastSafe.y; p.path = [];
    } else {
      const dest = portal.instance ? getRuins(p).id : portal.to;
      enterMap(p, dest, portal.tx, portal.ty);
      return;
    }
  } else p.lastSafe = { x: p.x, y: p.y };

  tickKin(p, dt);
  regen(p, s, map, dt);
}
function regen(p, s, map, dt) {
  p.regenT += dt;
  if (p.regenT >= 1) {
    p.regenT = 0;
    const rate = p.combatT > 0 ? 0.004 : map.safe ? 0.06 : 0.02;
    p.hp = Math.min(s.maxHp, p.hp + Math.ceil(s.maxHp * rate));
    p.mp = Math.min(s.maxMp, p.mp + Math.ceil(s.maxMp * rate * 1.2));
  }
}

function tickMob(m, dt) {
  const def = m.def || MOBS[m.type];
  if (!maps[m.map]) { mobs.delete(m.id); return; }
  const t = clock();
  if (m.owner) { // job trial opponent: exists only for its challenger
    const o = players.get(m.owner);
    if (!o || o.dead || o.map !== m.map || t > m.until) {
      mobs.delete(m.id); fx(m.map, { k: 'die', id: m.id });
      if (o) { o.trialMob = null; if (o.target === m.id) o.target = null; sysMsg(o, 'ร่างเงาของอาจารย์เคล หายไป — คุยกับ อาจารย์เคล เพื่อลองใหม่ได้ทุกเมื่อ · The Phantom faded. Talk to อาจารย์เคล to try again.'); }
      return;
    }
    m.target = o.id; m.hx = m.x; m.hy = m.y;
  }
  if (m.frozenUntil > t) return; // UR Chrono Wyrm's Time Stop
  const speedMul = m.slowUntil > t ? m.slow : 1;
  m.cd = Math.max(0, m.cd - dt);
  let p = m.target ? players.get(m.target) : null;
  if (p && (p.dead || p.link || p.map !== m.map || Math.hypot(m.x - m.hx, m.y - m.hy) > (def.boss ? 16 : 12))) {
    if (m.thr) m.thr.delete(m.target);
    m.target = null; p = null;
    // the next most threatening attacker still in reach takes over before it walks home
    let nb = null, nv = 0;
    if (m.thr) for (const [id, v] of m.thr) { const o = players.get(id); if (o && !o.dead && !o.link && o.map === m.map && dist(o, m) < 9 && v > nv) { nb = o; nv = v; } }
    if (nb && Math.hypot(m.x - m.hx, m.y - m.hy) <= (def.boss ? 16 : 12)) { m.target = nb.id; p = nb; }
    else { m.thr = null; m.goal = { x: m.hx, y: m.hy }; }
  }
  if (!p && def.aggro && !m.goal) {
    for (const o of players.values()) {
      // Doll Form disguises you from non-boss monsters
      if (o.map === m.map && !o.dead && !o.link && !(dollOf(o) && !def.boss) && dist(o, m) < (def.boss ? 6.5 : 5.5)) { m.target = o.id; p = o; break; }
    }
  }
  // King Jelly has its own slam; every other boss gets one that comes faster the higher its level (slam: null = never)
  const sl = def.slam !== undefined ? def.slam : def.boss && !def.training && !def.trial ? bossSlam(def.lvl, def.range) : null;
  if (sl && m.slamAt) { // winding up a Body Slam: stand still, then hit everyone close
    if (t < m.slamAt) return;
    m.slamAt = 0; m.slamCd = t + sl.every; m.cd = def.aspd;
    fx(m.map, { k: 'slam', x: m.x, y: m.y, r: sl.radius });
    for (const o of [...players.values()]) {
      if (o.map !== m.map || o.dead || dist(o, m) > sl.radius) continue;
      hurtPlayer(o, Math.max(1, Math.round(stats(o).maxHp * sl.pct)), def.name);
      if (!o.dead && o.hp < stats(o).maxHp * 0.45) sysMsg(o, '💥 โดนท่าทุบ! เลือดเหลือน้อย — รีบกดยา (H) · Slammed! Drink a potion (H).');
    }
    for (const o of players.values()) { // Kin caught in the blast are hurt too
      const k = o.kin;
      if (o.map === m.map && k && k.out && !o.link && !o.dead && dist(k, m) <= sl.radius) hurtKin(o, kinStats(o).maxHp * sl.pct);
    }
    return;
  }
  if (p && sl) {
    if (!m.slamCd) m.slamCd = t + sl.first;
    if (t >= m.slamCd && dist(m, p) <= sl.radius) {
      m.slamAt = t + sl.wind;
      fx(m.map, { k: 'slamwarn', x: m.x, y: m.y, r: sl.radius, wind: sl.wind });
      return;
    }
  }
  if (p) {
    if (dist(m, p) > def.range) steer(m, m.map, p.x, p.y, def.speed * 1.3 * speedMul, dt);
    else if (m.cd <= 0) {
      m.cd = def.aspd;
      const ps = stats(p);
      const dmg = def.eternal
        ? Math.round(ps.maxHp * ETERNAL.hit * (1 + ETERNAL.rageStep * Math.floor((t - (maps[m.map]?.eb?.start || t)) / ETERNAL.rage))) // a share of your HP that grows as it rages
        : Math.max(1, Math.round(def.atk * rand(0.85, 1.15) - ps.def * 0.5));
      fx(m.map, { k: 'matk', id: m.id });
      hurtPlayer(p, dmg, def.name);
      if (p.gather) stopGather(p);
    }
    return;
  }
  if (m.goal) {
    if (steer(m, m.map, m.goal.x, m.goal.y, def.speed * speedMul, dt)) { m.goal = null; m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.5); }
    return;
  }
  m.wander -= dt;
  if (m.wander <= 0) {
    m.wander = rand(2, 6);
    const gx = m.hx + rand(-3, 3), gy = m.hy + rand(-3, 3);
    if (!maps[m.map].blocked(gx, gy)) m.goal = { x: gx, y: gy };
  }
}

const tier = (id) => (id && ITEMS[id] ? ITEMS[id].tier || 0 : 0);
let last = Date.now(), partyT = 0, snapN = 0;
// Monsters were three quarters of every snapshot, and most of them stand still most of the time. A page that says
// it understands (md on its ping) gets only the monsters that changed since the last tick plus the ids that left;
// every MOB_KEY-th tick, and the first one after it enters a map or reconnects, it gets the whole list.
const MOB_KEY = 10, mobSent = {}; // mapId -> Map(monster id -> what the last tick said about it)
// One broken character or monster must never freeze the whole world: errors are
// caught per entity, logged, and kept for /diag so they can be looked at later.
const recentErrors = [];
function noteError(where, e, who) {
  const key = `${where}|${e && e.message}`;
  const old = recentErrors.find((r) => r.key === key);
  if (old) { old.n++; old.last = new Date().toISOString(); if (who && !old.who.includes(who)) old.who.push(who); return; }
  console.error(`[${where}]`, who || '', e);
  recentErrors.push({ key, where, msg: String(e && e.message || e).slice(0, 300), stack: String(e && e.stack || '').slice(0, 1500), who: who ? [who] : [], n: 1, first: new Date().toISOString(), last: new Date().toISOString() });
  if (recentErrors.length > 30) recentErrors.shift();
}
function guard(where, who, fn) { try { return fn(); } catch (e) { noteError(where, e, who); return undefined; } }

// ---- lag watch: how long each tick takes, how late timers fire (event loop delay) and CPU use
const perf = { ticks: [], late: [], loop: monitorEventLoopDelay({ resolution: 20 }), cpu0: process.cpuUsage(), t0: Date.now(), cpu: 0, since: Date.now() };
perf.loop.enable();
// garbage-collection pauses, so /diag can tell them apart from slow game code
try { new PerformanceObserver((list) => { for (const e of list.getEntries()) { perf.gcAt = e.startTime + e.duration; if (e.duration > 20) { (perf.gc ||= []).push({ ms: Math.round(e.duration), at: new Date().toISOString().slice(11, 19), kind: e.detail?.kind }); if (perf.gc.length > 12) perf.gc.shift(); } } }).observe({ entryTypes: ['gc'] }); } catch {}
setInterval(() => { // CPU share over the last 10 s
  const c = process.cpuUsage(perf.cpu0), ms = Date.now() - perf.t0;
  perf.cpu = Math.round(((c.user + c.system) / 1000 / ms) * 1000) / 10; perf.cpu0 = process.cpuUsage(); perf.t0 = Date.now();
}, 10000).unref();
const pct = (a, q) => { if (!a.length) return 0; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * q))]; };
function lagReport() {
  const r = (v) => Math.round(v * 10) / 10, online = [...players.values()];
  const rtts = online.map((p) => p.rtt).filter(Boolean);
  return {
    tick_ms: { avg: r(perf.ticks.reduce((a, b) => a + b, 0) / (perf.ticks.length || 1)), p95: r(pct(perf.ticks, 0.95)), max: r(Math.max(0, ...perf.ticks)) },
    tick_late_ms: { p95: r(pct(perf.late, 0.95)), max: r(Math.max(0, ...perf.late)) },
    event_loop_delay_ms: { p99: r(perf.loop.percentile(99) / 1e6), max: r(perf.loop.max / 1e6) },
    cpu_percent: perf.cpu, rss_mb: Math.round(process.memoryUsage().rss / 1048576),
    players_ping_ms: rtts.length ? { avg: Math.round(rtts.reduce((a, b) => a + b, 0) / rtts.length), max: Math.max(...rtts), n: rtts.length } : null,
    slow_ticks: perf.slow || [], gc_pauses: perf.gc || [], save_ms: perf.saveMs ?? null, save_n: perf.saveN ?? 0, backup: cloud ? cloud.stat : null, discord: discord.stat(),
    region: process.env.RENDER_REGION || null, window_s: Math.round(perf.ticks.length * TICK_MS / 1000), uptime_s: Math.round(process.uptime()),
  };
}
let tickAt = 0;
function tick() {
  const t0 = performance.now();
  if (tickAt) { perf.late.push(Math.max(0, t0 - tickAt - TICK_MS)); if (perf.late.length > 600) perf.late.shift(); }
  tickAt = t0;
  perf.part = {};
  try { tickInner(); } finally {
    const ms = performance.now() - t0;
    perf.ticks.push(ms); if (perf.ticks.length > 600) perf.ticks.shift();
    if (ms > 40) { (perf.slow ||= []).push({ ms: Math.round(ms), at: new Date().toISOString().slice(11, 19), ...perf.part, mobs: mobs.size, gcAgo: perf.gcAt ? Math.round(performance.now() - perf.gcAt) : null }); if (perf.slow.length > 12) perf.slow.shift(); }
    if (Date.now() - perf.since > 60000) { perf.loop.reset(); perf.since = Date.now(); }
  }
}
function tickInner() {
  const now = Date.now(), dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  let tp = performance.now();
  for (const p of [...players.values()]) guard('tickPlayer', p.name, () => tickPlayer(p, dt));
  perf.part.players = Math.round(performance.now() - tp); tp = performance.now();
  // monsters only think on maps someone is on: an empty map's monsters wait where they are
  // (1,400+ monsters ticking for nobody was most of the work and the garbage behind the lag spikes)
  const liveMaps = new Set(); for (const p of players.values()) liveMaps.add(p.map);
  for (const m of mobs.values()) if (!maps[m.map] || liveMaps.has(m.map)) guard('tickMob', m.type, () => tickMob(m, dt));
  perf.part.mobAi = Math.round(performance.now() - tp); tp = performance.now();
  const t = clock();
  partyT += dt;
  const sendParty = partyT >= 0.5;
  if (sendParty) partyT = 0;

  const byMap = {};
  for (const p of players.values()) (byMap[p.map] ||= []).push(p);
  const mobsByMap = {};
  for (const m of mobs.values()) (mobsByMap[m.map] ||= []).push(m);
  for (const mapId of Object.keys(maps)) {
    const ps = byMap[mapId];
    if (!ps) { fxByMap[mapId] = []; delete mobSent[mapId]; continue; }
    const snapP = ps.map((p) => guard('snapPlayer', p.name, () => ({
      id: p.id, n: p.name, r: p.race, j: p.job, tr: p.tier, br: p.branch === 'b' ? 1 : 0, l: p.lvl, x: r1(p.x), y: r1(p.y), d: p.dir,
      hp: p.hp, mh: stats(p).maxHp, mv: p.path.length || p.step ? 1 : 0, dead: p.dead ? 1 : 0,
      w: tier(p.eq.weapon), a: tier(p.eq.armor), b: Object.keys(p.buffs).length || p.linkedBy ? 1 : 0, bf: buffBits(p),
      g: p.guild || 0, cs: p.eq.cos || 0, ft: p.eq.fit || 0, fa: (ITEMS[p.eq.shoe]?.look || 0) + (ITEMS[p.eq.wing]?.look || 0) * 16 + (ITEMS[p.eq.wskin]?.look || 0) * 256, dl: dollOf(p) ? p.doll.type : 0, ln: p.link ? 1 : 0, pt: p.party || 0,
      ga: p.gather ? 1 : 0, wl: WEAPON_LOOK[p.eq.weapon] || 0, wp: p.eqp.weapon || 0, al: ARMOR_LOOK[p.eq.armor] || 0, lk: p.look || 0,
      du: p.duel ? p.duel.with : 0, rb: p.rb || 0, ur: p.ur || 0, ...(p.title ? { ti: TITLE_NAME[p.title] } : {}),
      k: p.kin && p.kin.out && !p.link ? { t: p.kin.type, x: r1(p.kin.x), y: r1(p.kin.y), l: p.kin.lvl, d: p.kin.dir, e: p.kin.evo ? 1 : 0, s: p.kin.sh ? 1 : 0, ...(p.kin.sup ? { u: 1 } : {}), ...(p.kin.rb ? { r: p.kin.rb } : {}), h: Math.round(100 * kinHp(p) / kinStats(p).maxHp), ...(kinDown(p.kin) ? { ko: 1 } : {}) } : null,
      cp: cpOf(p),
    }))).filter(Boolean);
    const snapM = (mobsByMap[mapId] || []).map((m) => ({
      id: m.id, k: m.type, ...(m.def ? { l: m.def.lvl } : {}), x: r1(m.x), y: r1(m.y), d: m.dir || 1, hp: m.hp, mh: m.maxHp, sl: m.slowUntil > t || m.frozenUntil > t ? 1 : 0, ...(m.frozenUntil > t ? { fz: 1 } : {}),
      ...(m.sh ? { sh: 1 } : {}), ...(m.owner ? { ow: m.owner } : {}),
    }));
    const mPrev = mobSent[mapId], mNow = mobSent[mapId] = new Map(), mChanged = [];
    for (const e of snapM) {
      const sig = `${e.x},${e.y},${e.d},${e.hp},${e.mh},${e.sl}${e.fz || 0}${e.sh || 0},${e.ow || 0}`;
      mNow.set(e.id, sig);
      if (!mPrev || mPrev.get(e.id) !== sig) mChanged.push(e);
    }
    const mGone = []; if (mPrev) for (const id of mPrev.keys()) if (!mNow.has(id)) mGone.push(id);
    const mKey = snapN % MOB_KEY === 0;
    const base = { t: 's', ts: now, on: onlineShown(), p: snapP, m: snapM, fx: fxByMap[mapId] || [] };
    const hidden = new Set(ps.filter(gmHidden).map((o) => o.id));
    const basePub = hidden.size ? { ...base, p: snapP.filter((e) => !hidden.has(e.id)) } : base;
    fxByMap[mapId] = [];
    for (const p of ps) guard('snapSelf', p.name, () => {
      if (p.invDirty) { p.invDirty = false; send(p, { t: 'inv', inv: p.inv, eq: p.eq, eqp: p.eqp, cap: bagCap(p), bagX: p.bagX || 0, set: setBonus(p.eq), runes: p.runes, rslots: runeSlots(p), as: p.as }); }
      if (p.kDirty) sendKins(p);
      if (p.qDirty) sendQuests(p);
      const s = stats(p);
      const buffs = Object.entries(p.buffs).map(([id, b]) => ({ id, name: b.name, left: Math.ceil(b.until - t) }));
      if (dollOf(p)) buffs.push({ id: 'doll', name: `ร่าง ${MOBS[p.doll.type].name}`, left: Math.ceil(p.doll.until - t) });
      if (p.linkedBy) buffs.push({ id: 'link', name: 'Soul Link', left: 0 });
      const mFull = mKey || p.mdWs !== p.ws || p.mMap !== mapId || p.mWs !== p.ws;
      p.mMap = mapId; p.mWs = p.ws;
      send(p, {
        ...(seesAll(p) ? base : basePub),
        ...(mFull ? {} : { m: mChanged, md: 1, ...(mGone.length ? { mg: mGone } : {}) }),
        me: {
          hp: p.hp, mh: s.maxHp, mp: p.mp, mm: s.maxMp, lvl: p.lvl, exp: p.exp, need: expToNext(p.lvl), gold: p.gold, tier: p.tier,
          rb: p.rb || 0, ur: p.ur || 0, xm: +(rebirthExpMult(p.rb) / (p.ur ? ULTRA.expDiv : 1)).toFixed(3), ac: p.autoCfg, elv: effLvl(p), soul: p.soul || {}, sof: soulFree(p), rbn: rebirthLvl(p.rb), cu: catchUp(p), stp: p.stp, sfree: statFree(p), sk: p.sk, spf: spFree(p), spu: spSpent(p), spt: spTotal(p), crit: Math.round(s.crit * 100), aspd: r1(s.aspd * BASIC_SPEED), tg: p.target, auto: p.auto ? (p.auto.hunt ? 'hunt:' + p.auto.hunt : p.auto.go ? 'go:' + p.auto.go : p.auto.npc ? 'npc:' + p.auto.npc : p.auto.q || 'train') : null, look: p.look, cds: p.skillCds.map(r1), pcd: r1(p.potCd), dead: p.dead ? 1 : 0, atk: s.atk, def: s.def, buffs,
          kin: p.kin ? { type: p.kin.type, lvl: p.kin.lvl, exp: p.kin.exp, need: kinExpToNext(p.kin.lvl), out: p.kin.out, evo: p.kin.evo, ai: p.kin.ai, sh: p.kin.sh ? 1 : 0, ...(p.kin.st ? { st: p.kin.st } : {}), ...(p.kin.sup ? { sup: 1 } : {}), ...kinGrown(p.kin), bs: (() => { const ks = kinStats(p); return { hp: Math.round(kinHp(p)), mh: ks.maxHp, atk: ks.atk, def: ks.def, ko: kinDown(p.kin) ? Math.ceil(p.kin.ko - clock()) : 0 }; })() } : null, sart: p.sart || null,
          el: playerEl(p), dia: p.dia || 0, cp: cpOf(p), cpl: liveCp(p), gd: guideNow(p, t),
          life: p.life, guild: p.guild, link: p.link ? players.get(p.link)?.name : null, linked: p.linkedBy ? players.get(p.linkedBy)?.name : null,
          party: sendParty ? partyInfo(p) : undefined, gm: isGm(p) ? 1 : 0, vendor: vendors.has(p.key) ? 1 : 0,
        },
      });
    });
  }
  snapN++;
  perf.part.send = Math.round(performance.now() - tp);
}
setInterval(tick, TICK_MS);

// ---------------------------------------------------------------- http + ws
const MIME = { '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp4': 'video/mp4' };
// Build id = hash of the client files, so a page from an older deploy can tell it is stale.
const BUILD = (() => {
  const h = crypto.createHash('sha1');
  const walk = (dir, rel) => { // folders too (public/art/...), so new art also changes the build id
    for (const f of fs.readdirSync(dir).sort()) {
      const full = path.join(dir, f), r = rel + f;
      if (fs.statSync(full).isDirectory()) walk(full, r + '/'); else h.update(r).update(fs.readFileSync(full));
    }
  };
  walk(PUBLIC, '');
  return h.digest('hex').slice(0, 12);
})();
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  // visits by day, for the new-player numbers in /admin (people, not crawlers)
  if (req.method === 'GET' && (url === '/' || url === '/play' || url === '/play/') && !/bot|crawl|spider|preview|monitor|uptime|curl|wget|python|headless/i.test(String(req.headers['user-agent'] || ''))) {
    audit?.econ(url === '/' ? 'v:home' : 'v:play', 0);
    if (/[?&]ref=\w/.test(req.url || '')) audit?.econ('v:ref', 0);
  }
  if (url === '/') url = '/home.html';          // the game's website
  if (url === '/play' || url === '/play/') url = '/index.html'; // the game itself
  if (url === '/admin' || url === '/admin/') url = '/admin.html';
  if (url === '/privacy' || url === '/privacy/') url = '/privacy.html';
  if (url === '/terms' || url === '/terms/') url = '/terms.html';
  if (url.startsWith('/admin/api/')) { if (!adminApi) { res.writeHead(503); return res.end(); } adminApi(req, res, url, clientIp(req)); return; }
  if (url === '/status') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ online: players.size })); }
  if (url === '/health') { res.writeHead(200); return res.end('ok'); }
  if (url === '/diag') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ build: BUILD, online: players.size, lag: lagReport(), errors: recentErrors.map(({ key, ...r }) => r) }, null, 1)); }
  if (url === '/version') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); return res.end(BUILD); }
  const file = path.join(PUBLIC, path.normalize(url));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('ไม่พบหน้านี้'); }
    const ext = path.extname(file);
    if (ext === '.html') {
      // link previews need full addresses: point them at whatever host served the page (new region, custom domain)
      const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      let html = data.toString('utf8').replaceAll('__BUILD__', BUILD).replaceAll('__GOOGLE_ID__', GOOGLE_ID.replace(/[^\w.-]/g, ''));
      if (/^[a-z0-9.-]+(:\d+)?$/i.test(host) && !/^(localhost|127\.)/.test(host)) html = html.replaceAll('https://lumina-tales-online.onrender.com', 'https://' + host);
      data = Buffer.from(html);
    }
    // video: iPhones only play it when the server answers byte ranges (206)
    const range = ext === '.mp4' && /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (range) {
      const size = data.length;
      let a = range[1] === '' ? size - Number(range[2] || 0) : Number(range[1]);
      let b = range[1] !== '' && range[2] !== '' ? Number(range[2]) : size - 1;
      a = Math.max(0, a); b = Math.min(size - 1, b);
      if (!(a <= b)) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1, 'Cache-Control': 'public, max-age=86400' });
      return res.end(data.subarray(a, b + 1));
    }
    if (ext === '.mp4') res.setHeader('Accept-Ranges', 'bytes');
    // Bandwidth: a browser that already holds the file gets a short "unchanged" answer, and text is sent compressed.
    // Pages and code are checked with the server on every load (phones must never run an old copy against a newer
    // server); pictures and sound are kept by the browser for a day before it asks again.
    const code = ['.html', '.js', '.css'].includes(ext);
    const etag = '"' + crypto.createHash('sha1').update(data).digest('base64url').slice(0, 20) + '"';
    const head = { 'Content-Type': MIME[ext] || 'application/octet-stream', ETag: etag, 'Cache-Control': code ? 'no-cache' : 'public, max-age=86400, stale-while-revalidate=604800' };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
    if (ZIP_EXT.has(ext) && data.length > 1024 && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) {
      let z = zipCache.get(file);
      if (!z || z.etag !== etag) { z = { etag, buf: zlib.gzipSync(data, { level: 6 }) }; zipCache.set(file, z); }
      head['Content-Encoding'] = 'gzip'; head.Vary = 'Accept-Encoding'; data = z.buf;
    }
    head['Content-Length'] = data.length;
    res.writeHead(200, head);
    res.end(data);
  });
});

// Snapshots are JSON with the same keys ten times a second: compressing them cuts what each
// player downloads several times over (browsers negotiate this on their own).
const ZIP_EXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.xml', '.webmanifest']), zipCache = new Map();
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192,
  perMessageDeflate: { threshold: 256, zlibDeflateOptions: { level: 3, memLevel: 7 }, serverMaxWindowBits: 13, concurrencyLimit: 16 } });
wss.on('connection', (ws, req) => {
  const conn = { ws, player: null, msgs: 0, window: Date.now(), ip: clientIp(req) };
  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - conn.window > 1000) { conn.window = now; conn.msgs = 0; }
    if (++conn.msgs > 30) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    try { handle(conn, msg); } catch (e) { console.error('handler error', e); }
  });
  ws.on('close', () => {
    const p = conn.player;
    if (!p || p.kicked) return;
    try { cleanupPlayer(p); } catch (e) { console.error('cleanup failed', e); }
    toSave.delete(p);
    try { db.saveCharacter(p.key, charRecord(p)); } catch (e) { console.error('save failed', e); }
    players.delete(p.id);
    for (const m of mobs.values()) if (m.target === p.id) m.target = null;
    if (!gmHidden(p)) broadcast({ t: 'chat', sys: true, text: `${p.name} ออกจากโลกแล้ว` });
  });
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (db) {
    for (const p of players.values()) { markSave(p); flushFarm(p); }
    flushSaves();
    audit.flush();
    if (cloud) await cloud.finish(db.raw); // final backup + hand over to the next server
    db.close();
  }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, () => console.log(`Lumina Tales Online running at http://localhost:${PORT}`));
