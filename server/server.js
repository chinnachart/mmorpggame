// Lumina Tales Online - Phase 0 prototype server.
// Server-authoritative: clients only send intents (move, attack, skill, chat).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { TICK_MS, RACES, JOBS, MOBS, POTION, expToNext, buildMaps } from './data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const SAVE_FILE = path.join(DATA_DIR, 'players.json');
const PORT = Number(process.env.PORT) || 3000;

// ---------------------------------------------------------------- storage
let accounts = {};
try { accounts = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8')); } catch { accounts = {}; }
let dirty = false;
function saveAll() {
  if (!dirty) return;
  dirty = false;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = SAVE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(accounts));
  fs.renameSync(tmp, SAVE_FILE);
}
setInterval(saveAll, 15000);

function hashPass(pass, salt) {
  return crypto.scryptSync(pass, salt, 32).toString('hex');
}

// ---------------------------------------------------------------- world
const maps = buildMaps();
const players = new Map(); // id -> player
const mobs = new Map();    // id -> mob
let nextId = 1;
const fxByMap = {};        // mapId -> [fx]
for (const id of Object.keys(maps)) fxByMap[id] = [];
const fx = (mapId, e) => fxByMap[mapId].push(e);

const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const r1 = (v) => Math.round(v * 100) / 100;

function stats(p) {
  const j = JOBS[p.job], r = RACES[p.race], l = p.lvl - 1;
  return {
    maxHp: Math.round((j.hp + j.grow.hp * l) * r.hp),
    maxMp: Math.round((j.mp + j.grow.mp * l) * r.mp),
    atk: Math.round((j.atk + j.grow.atk * l) * r.atk),
    def: Math.round((j.def + j.grow.def * l) * r.def),
    range: j.range,
    aspd: j.aspd * r.aspd,
    speed: 3.6 * r.speed,
  };
}

function spawnMob(map, sp) {
  const def = MOBS[sp.type];
  const [ax, ay, aw, ah] = sp.area;
  let x, y, tries = 0;
  do { x = ax + rand(0, aw); y = ay + rand(0, ah); tries++; } while (map.blocked(x, y) && tries < 50);
  const m = {
    id: 'm' + nextId++, type: sp.type, map: map.id, x, y, hx: x, hy: y,
    hp: def.hp, maxHp: def.hp, target: null, cd: 0, wander: rand(1, 4), goal: null, sp,
  };
  mobs.set(m.id, m);
}
for (const map of Object.values(maps)) for (const sp of map.spawns) for (let i = 0; i < sp.count; i++) spawnMob(map, sp);

// ---------------------------------------------------------------- pathfinding (A*, 8 directions, no corner cutting)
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

// ---------------------------------------------------------------- players
function send(p, msg) {
  if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg));
}
function broadcast(msg, filter = () => true) {
  const s = JSON.stringify(msg);
  for (const p of players.values()) if (filter(p) && p.ws.readyState === 1) p.ws.send(s);
}
function sysMsg(p, text) { send(p, { t: 'chat', sys: true, text }); }

function mapPayload(map) {
  return {
    id: map.id, name: map.name, w: map.w, h: map.h, ground: map.ground, obj: map.obj,
    portals: map.portals.map(({ x, y }) => ({ x, y })), npcs: map.npcs, safe: map.safe,
  };
}

function enterMap(p, mapId, x, y) {
  const map = maps[mapId];
  p.map = mapId; p.x = x ?? map.spawn.x; p.y = y ?? map.spawn.y;
  if (x === undefined) { // spread arrivals so players do not stack on one spot
    const ox = p.x + rand(-1.2, 1.2), oy = p.y + rand(-0.8, 0.8);
    if (!map.blocked(ox, oy)) { p.x = ox; p.y = oy; }
  }
  p.path = []; p.target = null; p.npc = null;
  send(p, { t: 'map', map: mapPayload(map) });
}

function charRecord(p) {
  return { race: p.race, job: p.job, lvl: p.lvl, exp: p.exp, gold: p.gold, pots: p.pots, map: p.map, x: p.x, y: p.y, hp: p.hp, mp: p.mp };
}
function persist(p) {
  const acc = accounts[p.name.toLowerCase()];
  if (acc) { acc.char = charRecord(p); dirty = true; }
}

function gainExp(p, amount) {
  p.exp += amount;
  let up = false;
  while (p.exp >= expToNext(p.lvl)) { p.exp -= expToNext(p.lvl); p.lvl++; up = true; }
  if (up) {
    const s = stats(p);
    p.hp = s.maxHp; p.mp = s.maxMp;
    fx(p.map, { k: 'lvl', id: p.id });
    broadcast({ t: 'chat', sys: true, text: `✨ ${p.name} reached level ${p.lvl}!` });
    persist(p);
  }
}

function damageMob(p, m, mult) {
  const s = stats(p), def = MOBS[m.type];
  const crit = Math.random() < 0.08;
  let dmg = Math.max(1, Math.round(s.atk * mult * rand(0.9, 1.1) * (crit ? 1.6 : 1) - def.def * 0.6));
  m.hp -= dmg;
  m.target = m.target || p.id;
  fx(m.map, { k: 'dmg', x: r1(m.x), y: r1(m.y), v: dmg, c: crit ? 1 : 0, to: 'm' });
  if (m.hp <= 0) killMob(p, m);
}

function killMob(p, m) {
  const def = MOBS[m.type];
  mobs.delete(m.id);
  fx(m.map, { k: 'die', id: m.id });
  const gold = randi(...def.gold);
  p.gold += gold;
  let loot = `+${def.exp} EXP, +${gold} gold`;
  if (Math.random() < def.potion) { p.pots++; loot += ', +1 Honey Potion'; }
  sysMsg(p, `Defeated ${def.name}: ${loot}`);
  // a little shared EXP for other nearby players (party-lite)
  for (const o of players.values()) {
    if (o !== p && o.map === m.map && !o.dead && dist(o, m) < 8) gainExp(o, Math.ceil(def.exp * 0.3));
  }
  gainExp(p, def.exp);
  if (p.target === m.id) p.target = null;
  setTimeout(() => spawnMob(maps[m.map], m.sp), 12000);
}

function useSkill(p) {
  const s = stats(p), sk = JOBS[p.job].skill;
  if (p.dead || p.skillCd > 0 || p.mp < sk.mp) return;
  if (sk.kind === 'heal') {
    p.mp -= sk.mp; p.skillCd = sk.cd;
    for (const o of players.values()) {
      if (o.map !== p.map || o.dead || dist(o, p) > sk.radius) continue;
      const amt = Math.round(stats(o).maxHp * sk.pct);
      o.hp = Math.min(stats(o).maxHp, o.hp + amt);
      fx(p.map, { k: 'heal', x: r1(o.x), y: r1(o.y), v: amt });
    }
    fx(p.map, { k: 'skill', s: sk.id, id: p.id });
    return;
  }
  const m = mobs.get(p.target);
  if (!m || m.map !== p.map || dist(p, m) > s.range + 0.4) return;
  p.mp -= sk.mp; p.skillCd = sk.cd; p.atkCd = Math.max(p.atkCd, 0.4);
  fx(p.map, { k: 'skill', s: sk.id, id: p.id, tx: r1(m.x), ty: r1(m.y) });
  if (sk.kind === 'hit') {
    for (let i = 0; i < sk.hits && mobs.has(m.id); i++) damageMob(p, m, sk.mult);
  } else if (sk.kind === 'aoe') {
    const cx = m.x, cy = m.y;
    for (const o of [...mobs.values()]) {
      if (o.map === p.map && Math.hypot(o.x - cx, o.y - cy) <= sk.radius) damageMob(p, o, o === m ? sk.mult : sk.mult * 0.6);
    }
  }
}

function usePotion(p) {
  if (p.dead || p.pots <= 0 || p.potCd > 0) return;
  const s = stats(p);
  if (p.hp >= s.maxHp) return;
  p.pots--; p.potCd = POTION.cd;
  const amt = Math.round(s.maxHp * POTION.heal);
  p.hp = Math.min(s.maxHp, p.hp + amt);
  fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
}

function talkNpc(p, npc) {
  const s = stats(p);
  if (npc.kind === 'healer') {
    p.hp = s.maxHp; p.mp = s.maxMp;
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: 0 });
    send(p, { t: 'dialog', npc: npc.name, text: 'May the light keep you safe! I have restored your HP and MP.', opts: [] });
  } else if (npc.kind === 'shop') {
    send(p, {
      t: 'dialog', npc: npc.name,
      text: `Welcome, traveller! The meadow to the east is full of critters. Need potions? ${POTION.price} gold each.`,
      opts: [{ id: 'buy1', label: `Buy 1 potion (${POTION.price}g)` }, { id: 'buy5', label: `Buy 5 potions (${POTION.price * 5}g)` }],
    });
  }
}

function dialogOption(p, opt) {
  const npc = maps[p.map].npcs.find((n) => n.kind === 'shop');
  if (!npc || dist(p, npc) > 3) return;
  const n = opt === 'buy1' ? 1 : opt === 'buy5' ? 5 : 0;
  if (!n) return;
  const cost = n * POTION.price;
  if (p.gold < cost) return sysMsg(p, 'Not enough gold.');
  p.gold -= cost; p.pots += n;
  sysMsg(p, `Bought ${n} Honey Potion${n > 1 ? 's' : ''}.`);
  persist(p);
}

// ---------------------------------------------------------------- messages
function handle(conn, msg) {
  if (!msg || typeof msg.t !== 'string') return;
  if (msg.t === 'login') return login(conn, msg);
  const p = conn.player;
  if (!p) return;
  const map = maps[p.map];
  switch (msg.t) {
    case 'move': {
      if (p.dead) return;
      const x = Number(msg.x), y = Number(msg.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      p.target = null; p.npc = null;
      p.path = findPath(map, p.x, p.y, x, y) || [];
      break;
    }
    case 'atk': {
      const m = mobs.get(msg.id);
      if (m && m.map === p.map && !p.dead) { p.target = m.id; p.npc = null; p.repath = 0; }
      break;
    }
    case 'npc': {
      const npc = map.npcs.find((n) => n.id === msg.id);
      if (!npc || p.dead) return;
      p.target = null; p.npc = npc.id;
      if (dist(p, npc) <= 2.2) { p.path = []; p.npc = null; talkNpc(p, npc); } else {
        p.path = findPath(map, p.x, p.y, npc.x, npc.y + 1) || findPath(map, p.x, p.y, npc.x + 1, npc.y) || [];
      }
      break;
    }
    case 'opt': dialogOption(p, String(msg.id)); break;
    case 'skill': useSkill(p); break;
    case 'potion': usePotion(p); break;
    case 'respawn': {
      if (!p.dead) return;
      const s = stats(p);
      p.dead = false; p.hp = Math.round(s.maxHp * 0.6); p.mp = Math.round(s.maxMp * 0.6);
      enterMap(p, 'town');
      break;
    }
    case 'chat': {
      const now = Date.now();
      if (now - p.lastChat < 700) return;
      p.lastChat = now;
      const text = String(msg.text || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 120);
      if (!text) return;
      broadcast({ t: 'chat', id: p.id, from: p.name, map: p.map, text });
      break;
    }
  }
}

const NAME_RE = /^[\p{L}\p{N}_]{3,14}$/u;
function login(conn, msg) {
  if (conn.player) return;
  const name = String(msg.name || '').trim();
  const pass = String(msg.pass || '');
  const fail = (err) => conn.ws.send(JSON.stringify({ t: 'loginFail', err }));
  if (!NAME_RE.test(name)) return fail('Name must be 3-14 letters/numbers.');
  if (pass.length < 4 || pass.length > 64) return fail('Password must be 4-64 characters.');
  const key = name.toLowerCase();
  let acc = accounts[key];
  if (acc) {
    if (hashPass(pass, acc.salt) !== acc.hash) return fail('Wrong password for this name.');
  } else {
    if (!RACES[msg.race] || !JOBS[msg.job]) return fail('Choose a race and a job.');
    const salt = crypto.randomBytes(16).toString('hex');
    acc = accounts[key] = { name, salt, hash: hashPass(pass, salt), char: null };
    dirty = true;
  }
  for (const o of players.values()) if (o.name.toLowerCase() === key) {
    sysMsg(o, 'Logged in from another place.');
    o.ws.close();
  }
  const c = acc.char || { race: msg.race, job: msg.job, lvl: 1, exp: 0, gold: 20, pots: 5, map: 'town' };
  const p = {
    id: 'p' + nextId++, ws: conn.ws, name: acc.name, race: c.race, job: c.job, lvl: c.lvl, exp: c.exp,
    gold: c.gold, pots: c.pots, hp: 0, mp: 0, map: 'town', x: 0, y: 0, dir: 1, path: [], target: null,
    npc: null, atkCd: 0, skillCd: 0, potCd: 0, combatT: 0, regenT: 0, repath: 0, dead: false, lastChat: 0,
  };
  const s = stats(p);
  p.hp = Math.min(s.maxHp, c.hp ?? s.maxHp) || s.maxHp;
  p.mp = Math.min(s.maxMp, c.mp ?? s.maxMp);
  conn.player = p;
  players.set(p.id, p);
  acc.char = charRecord(p);
  dirty = true;
  const okPos = c.map && maps[c.map] && Number.isFinite(c.x) && !maps[c.map].blocked(c.x, c.y);
  send(p, { t: 'welcome', id: p.id, skill: JOBS[p.job].skill, jobs: JOBS, mobs: MOBS });
  enterMap(p, okPos ? c.map : 'town', okPos ? c.x : undefined, okPos ? c.y : undefined);
  broadcast({ t: 'chat', sys: true, text: `${p.name} joined the world.` });
}

// ---------------------------------------------------------------- simulation
function moveAlong(e, speed, dt) {
  let budget = speed * dt;
  while (budget > 0 && e.path.length) {
    const n = e.path[0];
    const dx = n.x - e.x, dy = n.y - e.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx - dy) > 0.01) e.dir = dx - dy > 0 ? 1 : -1; // screen-space facing
    if (d <= budget) { e.x = n.x; e.y = n.y; e.path.shift(); budget -= d; } else {
      e.x += (dx / d) * budget; e.y += (dy / d) * budget; budget = 0;
    }
  }
}

function steer(m, tx, ty, speed, dt) {
  const map = maps[m.map];
  const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy);
  if (d < 0.05) return true;
  const step = Math.min(d, speed * dt);
  const nx = m.x + (dx / d) * step, ny = m.y + (dy / d) * step;
  if (!map.blocked(nx, ny)) { m.x = nx; m.y = ny; } else if (!map.blocked(nx, m.y)) m.x = nx;
  else if (!map.blocked(m.x, ny)) m.y = ny;
  else return true; // stuck
  if (Math.abs(dx - dy) > 0.01) m.dir = dx - dy > 0 ? 1 : -1;
  return d <= step;
}

function tickPlayer(p, dt) {
  const map = maps[p.map], s = stats(p);
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.skillCd = Math.max(0, p.skillCd - dt);
  p.potCd = Math.max(0, p.potCd - dt);
  p.combatT = Math.max(0, p.combatT - dt);
  if (p.dead) return;

  // chase + auto-attack target
  if (p.target) {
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
        if (p.atkCd <= 0) {
          p.atkCd = s.aspd; p.combatT = 4;
          fx(p.map, { k: 'atk', id: p.id, tx: r1(m.x), ty: r1(m.y), r: s.range > 2 ? 1 : 0 });
          damageMob(p, m, 1);
        }
      }
    }
  }
  moveAlong(p, s.speed, dt);
  if (p.target && mobs.get(p.target) && dist(p, mobs.get(p.target)) <= s.range) p.path = [];

  // NPC approach
  if (p.npc) {
    const npc = map.npcs.find((n) => n.id === p.npc);
    if (npc && dist(p, npc) <= 2.2) { p.path = []; p.npc = null; talkNpc(p, npc); } else if (!p.path.length) p.npc = null;
  }

  // portals
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  const portal = map.portals.find((o) => o.x === tx && o.y === ty);
  if (portal) { enterMap(p, portal.to, portal.tx, portal.ty); persist(p); return; }

  // regen out of combat
  p.regenT += dt;
  if (p.regenT >= 1) {
    p.regenT = 0;
    const rate = p.combatT > 0 ? 0.004 : map.safe ? 0.06 : 0.02;
    p.hp = Math.min(s.maxHp, p.hp + Math.ceil(s.maxHp * rate));
    p.mp = Math.min(s.maxMp, p.mp + Math.ceil(s.maxMp * rate * 1.2));
  }
}

function tickMob(m, dt) {
  const def = MOBS[m.type];
  m.cd = Math.max(0, m.cd - dt);
  let t = m.target ? players.get(m.target) : null;
  if (t && (t.dead || t.map !== m.map || Math.hypot(m.x - m.hx, m.y - m.hy) > 12)) { m.target = null; t = null; m.goal = { x: m.hx, y: m.hy }; }
  if (!t && def.aggro) {
    for (const p of players.values()) {
      if (p.map === m.map && !p.dead && dist(p, m) < 4.5) { m.target = p.id; t = p; break; }
    }
  }
  if (t) {
    if (dist(m, t) > def.range) steer(m, t.x, t.y, def.speed * 1.3, dt);
    else if (m.cd <= 0) {
      m.cd = def.aspd;
      const ps = stats(t);
      const dmg = Math.max(1, Math.round(def.atk * rand(0.85, 1.15) - ps.def * 0.5));
      t.hp -= dmg; t.combatT = 4;
      fx(m.map, { k: 'matk', id: m.id });
      fx(m.map, { k: 'dmg', x: r1(t.x), y: r1(t.y), v: dmg, to: 'p' });
      if (t.hp <= 0) {
        t.hp = 0; t.dead = true; t.path = []; t.target = null;
        t.exp = Math.max(0, t.exp - Math.floor(expToNext(t.lvl) * 0.05));
        sysMsg(t, `You were defeated by ${def.name}. You lost a little EXP.`);
        m.target = null;
      }
    }
    return;
  }
  // wander / return home
  if (m.goal) {
    if (steer(m, m.goal.x, m.goal.y, def.speed, dt)) { m.goal = null; m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.5); }
    return;
  }
  m.wander -= dt;
  if (m.wander <= 0) {
    m.wander = rand(2, 6);
    const gx = m.hx + rand(-3, 3), gy = m.hy + rand(-3, 3);
    if (!maps[m.map].blocked(gx, gy)) m.goal = { x: gx, y: gy };
  }
}

let last = Date.now();
function tick() {
  const now = Date.now(), dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  for (const p of players.values()) tickPlayer(p, dt);
  for (const m of mobs.values()) tickMob(m, dt);

  // per-map snapshots
  for (const mapId of Object.keys(maps)) {
    const ps = [...players.values()].filter((p) => p.map === mapId);
    if (!ps.length) { fxByMap[mapId] = []; continue; }
    const snapP = ps.map((p) => ({
      id: p.id, n: p.name, r: p.race, j: p.job, l: p.lvl, x: r1(p.x), y: r1(p.y), d: p.dir,
      hp: p.hp, mh: stats(p).maxHp, mv: p.path.length ? 1 : 0, dead: p.dead ? 1 : 0,
    }));
    const snapM = [...mobs.values()].filter((m) => m.map === mapId).map((m) => ({
      id: m.id, k: m.type, x: r1(m.x), y: r1(m.y), d: m.dir || 1, hp: m.hp, mh: m.maxHp,
    }));
    const base = { t: 's', p: snapP, m: snapM, fx: fxByMap[mapId] };
    fxByMap[mapId] = [];
    for (const p of ps) {
      const s = stats(p);
      send(p, {
        ...base,
        me: {
          hp: p.hp, mh: s.maxHp, mp: p.mp, mm: s.maxMp, lvl: p.lvl, exp: p.exp, need: expToNext(p.lvl),
          gold: p.gold, pots: p.pots, tg: p.target, scd: r1(p.skillCd), dead: p.dead ? 1 : 0, atk: s.atk, def: s.def,
        },
      });
    }
  }
}
setInterval(tick, TICK_MS);

// ---------------------------------------------------------------- http + ws
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (url === '/') url = '/index.html';
  if (url === '/health') { res.writeHead(200); return res.end('ok'); }
  const file = path.join(PUBLIC, path.normalize(url));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', (ws) => {
  const conn = { ws, player: null, msgs: 0, window: Date.now() };
  ws.on('message', (raw) => {
    const now = Date.now();
    if (now - conn.window > 1000) { conn.window = now; conn.msgs = 0; }
    if (++conn.msgs > 30) return; // rate limit
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    try { handle(conn, msg); } catch (e) { console.error('handler error', e); }
  });
  ws.on('close', () => {
    const p = conn.player;
    if (!p) return;
    persist(p);
    players.delete(p.id);
    broadcast({ t: 'chat', sys: true, text: `${p.name} left the world.` });
  });
});

function shutdown() { dirty = true; for (const p of players.values()) persist(p); saveAll(); process.exit(0); }
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, () => console.log(`Lumina Tales Online running at http://localhost:${PORT}`));
