// Lumina Tales Online - game server.
// Server-authoritative: clients only send intents (move, attack, skill, use item, chat...).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  TICK_MS, INV_SLOTS, STACK_MAX, RACES, JOBS, ITEMS, SHOPS, STARTER_WEAPON, MOBS, KINS,
  expToNext, kinExpToNext, buildMaps,
} from './data.js';
import { openDb } from './db.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const PORT = Number(process.env.PORT) || 3000;
const POTION_CD = 1.5;

const db = openDb(DATA_DIR);

// ---------------------------------------------------------------- helpers
const maps = buildMaps();
const players = new Map(); // id -> player
const mobs = new Map();    // id -> mob
let nextId = 1;
const fxByMap = {};
for (const id of Object.keys(maps)) fxByMap[id] = [];
const fx = (mapId, e) => fxByMap[mapId].push(e);

const clock = () => Date.now() / 1000;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const r1 = (v) => Math.round(v * 100) / 100;
const hashPass = (pass, salt) => crypto.scryptSync(pass, salt, 32).toString('hex');

function buffMult(p, key) {
  let m = 1;
  const t = clock();
  for (const b of Object.values(p.buffs)) if (b.until > t && b.mod[key]) m *= b.mod[key];
  return m;
}

function stats(p) {
  const j = JOBS[p.job], r = RACES[p.race], l = p.lvl - 1;
  const e = { atk: 0, def: 0, hp: 0, mp: 0 };
  for (const id of Object.values(p.eq)) {
    const it = id && ITEMS[id];
    if (it) for (const k of Object.keys(e)) e[k] += it[k] || 0;
  }
  return {
    maxHp: Math.round((j.hp + j.grow.hp * l) * r.hp) + e.hp,
    maxMp: Math.round((j.mp + j.grow.mp * l) * r.mp) + e.mp,
    atk: Math.round(((j.atk + j.grow.atk * l) * r.atk + e.atk) * buffMult(p, 'atk')),
    def: Math.round(((j.def + j.grow.def * l) * r.def + e.def) * buffMult(p, 'def')),
    range: j.range,
    aspd: j.aspd * r.aspd * buffMult(p, 'aspd'),
    speed: 3.6 * r.speed * buffMult(p, 'speed'),
  };
}

function clampVitals(p) {
  const s = stats(p);
  p.hp = Math.min(p.hp, s.maxHp);
  p.mp = Math.min(p.mp, s.maxMp);
}

// ---------------------------------------------------------------- inventory
function addItem(p, id, n = 1) {
  const it = ITEMS[id];
  if (!it) return 0;
  let left = n;
  if (it.type !== 'equip') {
    for (const s of p.inv) {
      if (s.id !== id || s.n >= STACK_MAX) continue;
      const k = Math.min(left, STACK_MAX - s.n);
      s.n += k; left -= k;
      if (!left) break;
    }
  }
  while (left > 0 && p.inv.length < INV_SLOTS) {
    const k = it.type === 'equip' ? 1 : Math.min(left, STACK_MAX);
    p.inv.push({ id, n: k }); left -= k;
  }
  if (left !== n) markInv(p);
  return n - left;
}
function takeFromSlot(p, i, n = 1) {
  const s = p.inv[i];
  if (!s || s.n < n) return false;
  s.n -= n;
  if (s.n <= 0) p.inv.splice(i, 1);
  markInv(p);
  return true;
}
function markInv(p) { p.invDirty = true; markSave(p); }

// ---------------------------------------------------------------- persistence
const toSave = new Set();
function markSave(p) { toSave.add(p); }
function charRecord(p) {
  return {
    race: p.race, job: p.job, lvl: p.lvl, exp: p.exp, gold: p.gold, map: p.map, x: p.x, y: p.y, hp: p.hp, mp: p.mp,
    inv: p.inv, eq: p.eq, kin: p.kin ? { type: p.kin.type, lvl: p.kin.lvl, exp: p.kin.exp, mode: p.kin.mode, out: p.kin.out } : null,
  };
}
function flushSaves() {
  if (!toSave.size) return;
  const list = [...toSave].map((p) => [p.key, charRecord(p)]);
  toSave.clear();
  try { db.saveMany(list); } catch (e) { console.error('save failed', e); }
}
setInterval(flushSaves, 20000);

// ---------------------------------------------------------------- mobs
function spawnMob(map, sp) {
  const def = MOBS[sp.type];
  const [ax, ay, aw, ah] = sp.area;
  let x, y, tries = 0;
  do { x = ax + rand(0, aw); y = ay + rand(0, ah); tries++; } while (map.blocked(x, y) && tries < 80);
  if (map.blocked(x, y)) return;
  const m = {
    id: 'm' + nextId++, type: sp.type, map: map.id, x, y, hx: x, hy: y, dir: 1,
    hp: def.hp, maxHp: def.hp, target: null, cd: 0, wander: rand(1, 4), goal: null, sp, slowUntil: 0, slow: 1,
  };
  mobs.set(m.id, m);
}
for (const map of Object.values(maps)) for (const sp of map.spawns) for (let i = 0; i < sp.count; i++) spawnMob(map, sp);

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

// ---------------------------------------------------------------- messaging
function send(p, msg) { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); }
function broadcast(msg, filter = () => true) {
  const s = JSON.stringify(msg);
  for (const p of players.values()) if (filter(p) && p.ws.readyState === 1) p.ws.send(s);
}
const sysMsg = (p, text) => send(p, { t: 'chat', sys: true, text });

function mapPayload(map) {
  return {
    id: map.id, name: map.name, w: map.w, h: map.h, ground: map.ground, obj: map.obj, dark: !!map.dark,
    portals: map.portals.map(({ x, y }) => ({ x, y })),
    npcs: map.npcs.map(({ id, name, kind, x, y, look }) => ({ id, name, kind, x, y, look })), safe: map.safe,
  };
}

function enterMap(p, mapId, x, y) {
  const map = maps[mapId];
  p.map = mapId; p.x = x ?? map.spawn.x; p.y = y ?? map.spawn.y;
  if (x === undefined) {
    const ox = p.x + rand(-1.2, 1.2), oy = p.y + rand(-0.8, 0.8);
    if (!map.blocked(ox, oy)) { p.x = ox; p.y = oy; }
  }
  p.path = []; p.target = null; p.npc = null; p.shop = null;
  if (p.kin) { p.kin.x = p.x - 0.6; p.kin.y = p.y + 0.6; p.kin.target = null; }
  send(p, { t: 'map', map: mapPayload(map) });
  markSave(p);
}

// ---------------------------------------------------------------- progression
function gainExp(p, amount) {
  p.exp += amount;
  let up = false;
  while (p.exp >= expToNext(p.lvl)) { p.exp -= expToNext(p.lvl); p.lvl++; up = true; }
  if (up) {
    const s = stats(p);
    p.hp = s.maxHp; p.mp = s.maxMp;
    fx(p.map, { k: 'lvl', id: p.id });
    broadcast({ t: 'chat', sys: true, text: `✨ ${p.name} reached level ${p.lvl}!` });
    for (const sk of JOBS[p.job].skills) if (sk.lvl === p.lvl) sysMsg(p, `New skill unlocked: ${sk.name}!`);
    markSave(p);
  }
}
function gainKinExp(p, amount) {
  const k = p.kin;
  if (!k || !k.out) return;
  k.exp += amount;
  while (k.exp >= kinExpToNext(k.lvl)) {
    k.exp -= kinExpToNext(k.lvl); k.lvl++;
    fx(p.map, { k: 'klvl', id: p.id });
    sysMsg(p, `Your ${KINS[k.type].name} grew to level ${k.lvl}!`);
  }
}

// ---------------------------------------------------------------- combat
function damageMob(p, m, mult, opts = {}) {
  const def = MOBS[m.type];
  const atk = opts.atk ?? stats(p).atk;
  const crit = Math.random() < 0.08;
  const dmg = Math.max(1, Math.round(atk * mult * rand(0.9, 1.1) * (crit ? 1.6 : 1) - def.def * 0.6));
  m.hp -= dmg;
  if (!m.target) m.target = p.id;
  if (opts.slow) { m.slow = opts.slow; m.slowUntil = clock() + opts.slowDur; }
  fx(m.map, { k: 'dmg', x: r1(m.x), y: r1(m.y), v: dmg, c: crit ? 1 : 0, to: 'm', id: m.id });
  if (m.hp <= 0) killMob(p, m);
}

function killMob(p, m) {
  const def = MOBS[m.type];
  mobs.delete(m.id);
  fx(m.map, { k: 'die', id: m.id });
  const gold = randi(...def.gold);
  p.gold += gold;
  const loot = [`+${def.exp} EXP`, `+${gold} gold`];
  for (const [id, chance] of def.drops) {
    if (Math.random() >= chance) continue;
    if (addItem(p, id, 1)) loot.push(`${ITEMS[id].icon} ${ITEMS[id].name}`);
    else sysMsg(p, `Your bag is full! ${ITEMS[id].name} was lost.`);
  }
  sysMsg(p, `Defeated ${def.name}: ${loot.join(', ')}`);
  if (def.boss) broadcast({ t: 'chat', sys: true, text: `🏆 ${p.name} defeated the ${def.name}!` });
  for (const o of players.values()) {
    if (o !== p && o.map === m.map && !o.dead && dist(o, m) < 8) gainExp(o, Math.ceil(def.exp * 0.3));
  }
  gainExp(p, def.exp);
  if (p.kin && p.kin.out && dist(p.kin, m) < 10) gainKinExp(p, Math.ceil(def.exp * 0.6));
  markSave(p);
  for (const o of players.values()) if (o.target === m.id) o.target = null;
  setTimeout(() => spawnMob(maps[m.map], m.sp), (def.respawn || 12) * 1000);
}

function useSkill(p, i) {
  const sk = JOBS[p.job].skills[i];
  if (!sk || p.dead || p.lvl < sk.lvl || p.skillCds[i] > 0 || p.mp < sk.mp) return;
  const s = stats(p);
  const t = clock();
  const pay = () => { p.mp -= sk.mp; p.skillCds[i] = sk.cd; p.combatT = 4; };
  if (sk.kind === 'heal') {
    pay();
    for (const o of players.values()) {
      if (o.map !== p.map || o.dead || dist(o, p) > sk.radius) continue;
      const amt = Math.round(stats(o).maxHp * sk.pct);
      o.hp = Math.min(stats(o).maxHp, o.hp + amt);
      fx(p.map, { k: 'heal', x: r1(o.x), y: r1(o.y), v: amt });
    }
    fx(p.map, { k: 'skill', s: sk.id, id: p.id });
    return;
  }
  if (sk.kind === 'buff' || sk.kind === 'pbuff') {
    pay();
    const targets = sk.kind === 'buff' ? [p] : [...players.values()].filter((o) => o.map === p.map && !o.dead && dist(o, p) <= sk.radius);
    for (const o of targets) {
      o.buffs[sk.id] = { mod: sk.buff, until: t + sk.dur, name: sk.name };
      if (o !== p) sysMsg(o, `${p.name} cast ${sk.name} on you!`);
    }
    fx(p.map, { k: 'skill', s: sk.id, id: p.id });
    return;
  }
  if (sk.kind === 'aoeSelf') {
    const hit = [...mobs.values()].filter((o) => o.map === p.map && dist(o, p) <= sk.radius);
    pay();
    fx(p.map, { k: 'skill', s: sk.id, id: p.id, tx: r1(p.x), ty: r1(p.y) });
    for (const o of hit) if (mobs.has(o.id)) damageMob(p, o, sk.mult, { atk: s.atk, slow: sk.slow, slowDur: sk.slowDur });
    return;
  }
  const m = mobs.get(p.target);
  if (!m || m.map !== p.map || dist(p, m) > s.range + 0.4) {
    if (m && m.map === p.map) sysMsg(p, 'Target is out of range.');
    return;
  }
  pay();
  p.atkCd = Math.max(p.atkCd, 0.4);
  fx(p.map, { k: 'skill', s: sk.id, id: p.id, tx: r1(m.x), ty: r1(m.y) });
  if (sk.kind === 'hit') {
    for (let h = 0; h < sk.hits && mobs.has(m.id); h++) damageMob(p, m, sk.mult, { atk: s.atk, slow: sk.slow, slowDur: sk.slowDur });
  } else if (sk.kind === 'aoe') {
    const cx = m.x, cy = m.y;
    for (const o of [...mobs.values()]) {
      if (o.map === p.map && Math.hypot(o.x - cx, o.y - cy) <= sk.radius && mobs.has(o.id)) {
        damageMob(p, o, o === m ? sk.mult : sk.mult * 0.7, { atk: s.atk });
      }
    }
  }
}

// ---------------------------------------------------------------- items
function useItem(p, i) {
  const slot = p.inv[i];
  if (!slot || p.dead) return;
  const it = ITEMS[slot.id];
  if (it.type === 'equip') return equip(p, i);
  if (it.type !== 'use') return;
  const s = stats(p);
  if (it.use.kin) {
    if (p.kin) return sysMsg(p, 'You already have a Kin companion.');
    const types = Object.keys(KINS);
    const type = types[Math.floor(Math.random() * types.length)];
    takeFromSlot(p, i);
    p.kin = { type, lvl: 1, exp: 0, mode: 'attack', out: true, x: p.x - 0.6, y: p.y + 0.6, cd: 0, healCd: 0, dir: 1, target: null };
    fx(p.map, { k: 'hatch', id: p.id });
    broadcast({ t: 'chat', sys: true, text: `🥚 ${p.name}'s egg hatched into a ${KINS[type].name}!` });
    markSave(p);
    return;
  }
  if (p.potCd > 0) return;
  const needHp = it.use.hp && p.hp < s.maxHp, needMp = it.use.mp && p.mp < s.maxMp;
  if (!needHp && !needMp) return;
  takeFromSlot(p, i);
  p.potCd = POTION_CD;
  if (it.use.hp) {
    const amt = Math.round(s.maxHp * it.use.hp);
    p.hp = Math.min(s.maxHp, p.hp + amt);
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
  }
  if (it.use.mp) {
    const amt = Math.round(s.maxMp * it.use.mp);
    p.mp = Math.min(s.maxMp, p.mp + amt);
    fx(p.map, { k: 'mana', x: r1(p.x), y: r1(p.y), v: amt });
  }
}

function equip(p, i) {
  const slot = p.inv[i];
  const it = slot && ITEMS[slot.id];
  if (!it || it.type !== 'equip') return;
  if (p.lvl < it.lvl) return sysMsg(p, `You need level ${it.lvl} to equip ${it.name}.`);
  if (it.wtype && it.wtype !== JOBS[p.job].weapon) return sysMsg(p, `A ${JOBS[p.job].name} cannot use ${it.name}.`);
  const old = p.eq[it.slot];
  p.inv.splice(i, 1);
  if (old) p.inv.splice(i, 0, { id: old, n: 1 });
  p.eq[it.slot] = slot.id;
  clampVitals(p);
  markInv(p);
}

function unequip(p, slotName) {
  const id = p.eq[slotName];
  if (!id) return;
  if (p.inv.length >= INV_SLOTS) return sysMsg(p, 'Your bag is full.');
  p.eq[slotName] = null;
  p.inv.push({ id, n: 1 });
  clampVitals(p);
  markInv(p);
}

function shopNpc(p) {
  const npc = p.shop && maps[p.map].npcs.find((n) => n.id === p.shop);
  return npc && dist(p, npc) <= 3.5 ? npc : null;
}
function buy(p, id, n) {
  const npc = shopNpc(p);
  if (!npc || !SHOPS[npc.shop].includes(id)) return;
  n = Math.max(1, Math.min(99, Math.floor(Number(n) || 1)));
  const it = ITEMS[id], cost = it.price * n;
  if (p.gold < cost) return sysMsg(p, 'Not enough gold.');
  const got = addItem(p, id, n);
  if (!got) return sysMsg(p, 'Your bag is full.');
  p.gold -= it.price * got;
  sysMsg(p, `Bought ${got} × ${it.name} for ${it.price * got} gold.`);
  markSave(p);
}
function sell(p, i, n) {
  if (!shopNpc(p)) return;
  const slot = p.inv[i];
  if (!slot) return;
  const it = ITEMS[slot.id];
  n = Math.max(1, Math.min(slot.n, Math.floor(Number(n) || 1)));
  if (!it.sell) return sysMsg(p, `${it.name} cannot be sold.`);
  takeFromSlot(p, i, n);
  p.gold += it.sell * n;
  sysMsg(p, `Sold ${n} × ${it.name} for ${it.sell * n} gold.`);
  markSave(p);
}

// ---------------------------------------------------------------- npcs
function talkNpc(p, npc) {
  const s = stats(p);
  if (npc.kind === 'healer') {
    p.hp = s.maxHp; p.mp = s.maxMp;
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: 0 });
    send(p, { t: 'dialog', npc: npc.name, text: 'May the light keep you safe! I have restored your HP and MP.' });
  } else if (npc.kind === 'shop') {
    p.shop = npc.id;
    send(p, { t: 'shop', npc: npc.name, text: npc.text, items: SHOPS[npc.shop] });
  }
}

// ---------------------------------------------------------------- message handling
function handle(conn, msg) {
  if (!msg || typeof msg.t !== 'string') return;
  if (msg.t === 'login') return login(conn, msg);
  const p = conn.player;
  if (!p) return;
  const map = maps[p.map];
  const idx = (v) => (Number.isInteger(v) ? v : -1);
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
    case 'skill': useSkill(p, idx(msg.i)); break;
    case 'use': {
      const i = typeof msg.id === 'string' ? p.inv.findIndex((s) => s.id === msg.id) : idx(msg.i);
      useItem(p, i);
      break;
    }
    case 'equip': equip(p, idx(msg.i)); break;
    case 'unequip': if (['weapon', 'armor', 'acc'].includes(msg.slot)) unequip(p, msg.slot); break;
    case 'discard': if (p.inv[idx(msg.i)]) takeFromSlot(p, idx(msg.i), p.inv[idx(msg.i)].n); break;
    case 'buy': if (typeof msg.id === 'string') buy(p, msg.id, msg.n); break;
    case 'sell': sell(p, idx(msg.i), msg.n); break;
    case 'kin': {
      if (!p.kin) return;
      if (msg.a === 'mode') p.kin.mode = p.kin.mode === 'attack' ? 'follow' : 'attack';
      if (msg.a === 'out') {
        p.kin.out = !p.kin.out; p.kin.x = p.x - 0.6; p.kin.y = p.y + 0.6; p.kin.target = null;
        fx(p.map, { k: 'hatch', id: p.id });
      }
      markSave(p);
      break;
    }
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

const NAME_RE = /^[\p{L}\p{M}\p{N}_]{3,14}$/u;
function login(conn, msg) {
  if (conn.player) return;
  const name = String(msg.name || '').trim();
  const pass = String(msg.pass || '');
  const fail = (err) => conn.ws.send(JSON.stringify({ t: 'loginFail', err }));
  if (!NAME_RE.test(name)) return fail('Name must be 3-14 letters/numbers.');
  if (pass.length < 4 || pass.length > 64) return fail('Password must be 4-64 characters.');
  const key = name.toLowerCase();
  let acc = db.getAccount(key);
  let c;
  if (acc) {
    if (hashPass(pass, acc.salt) !== acc.hash) return fail('Wrong password for this name.');
    // kick an existing session first and save it, so no progress is lost
    for (const o of players.values()) {
      if (o.key !== key) continue;
      db.saveCharacter(key, charRecord(o));
      toSave.delete(o); o.kicked = true; players.delete(o.id);
      sysMsg(o, 'Logged in from another place.'); o.ws.close();
    }
    c = db.getCharacter(key);
  } else {
    if (!RACES[msg.race] || !JOBS[msg.job]) return fail('Choose a race and a job.');
    const salt = crypto.randomBytes(16).toString('hex');
    db.createAccount(key, name, salt, hashPass(pass, salt));
    acc = db.getAccount(key);
  }
  if (!c) {
    c = {
      race: msg.race, job: msg.job, lvl: 1, exp: 0, gold: 30, map: 'town',
      inv: [{ id: 'hp_potion', n: 5 }, { id: 'mp_potion', n: 3 }], eq: { weapon: STARTER_WEAPON[msg.job], armor: 'cloth_tunic', acc: null }, kin: null,
    };
  }

  const p = {
    id: 'p' + nextId++, key, ws: conn.ws, name: acc.name, race: c.race, job: c.job, lvl: c.lvl, exp: c.exp, gold: c.gold,
    inv: c.inv.filter((s) => ITEMS[s.id]), eq: { weapon: null, armor: null, acc: null, ...c.eq },
    kin: c.kin && KINS[c.kin.type] ? { ...c.kin, x: 0, y: 0, cd: 0, healCd: 0, dir: 1, target: null } : null,
    hp: 0, mp: 0, map: 'town', x: 0, y: 0, dir: 1, path: [], target: null, npc: null, shop: null,
    atkCd: 0, skillCds: JOBS[c.job].skills.map(() => 0), potCd: 0, combatT: 0, regenT: 0, repath: 0,
    dead: false, lastChat: 0, buffs: {}, invDirty: true,
  };
  const s = stats(p);
  p.hp = c.hp > 0 ? Math.min(s.maxHp, c.hp) : s.maxHp;
  p.mp = Math.min(s.maxMp, c.mp ?? s.maxMp);
  conn.player = p;
  players.set(p.id, p);
  db.saveCharacter(key, charRecord(p));
  const okPos = c.map && maps[c.map] && Number.isFinite(c.x) && !maps[c.map].blocked(c.x, c.y);
  send(p, { t: 'welcome', id: p.id, job: p.job, skills: JOBS[p.job].skills, items: ITEMS, kins: KINS, mobs: Object.fromEntries(Object.entries(MOBS).map(([k, v]) => [k, { name: v.name, lvl: v.lvl, boss: !!v.boss, scale: v.scale || 1 }])) });
  enterMap(p, okPos ? c.map : 'town', okPos ? c.x : undefined, okPos ? c.y : undefined);
  broadcast({ t: 'chat', sys: true, text: `${p.name} joined the world.` });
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

function tickKin(p, dt) {
  const k = p.kin;
  if (!k || !k.out || p.dead) return;
  const def = KINS[k.type];
  k.cd = Math.max(0, k.cd - dt);
  k.healCd = Math.max(0, k.healCd - dt);
  if (dist(k, p) > 9) { k.x = p.x - 0.6; k.y = p.y + 0.6; }
  // support heal
  const s = stats(p);
  if (def.heal && k.healCd <= 0 && p.hp < s.maxHp * 0.7) {
    k.healCd = 8;
    const amt = Math.round(s.maxHp * def.heal);
    p.hp = Math.min(s.maxHp, p.hp + amt);
    fx(p.map, { k: 'heal', x: r1(p.x), y: r1(p.y), v: amt });
  }
  // pick a target: the owner's target, or whatever is attacking the owner
  let m = null;
  if (k.mode === 'attack') {
    m = mobs.get(p.target);
    if (!m) for (const o of mobs.values()) if (o.map === p.map && o.target === p.id) { m = o; break; }
    if (m && (m.map !== p.map || dist(m, p) > 8)) m = null;
  }
  if (m) {
    if (dist(k, m) > def.range) steer(k, p.map, m.x, m.y, 4.2, dt);
    else if (k.cd <= 0) {
      k.cd = def.aspd;
      k.dir = m.x - m.y - (k.x - k.y) >= 0 ? 1 : -1;
      const atk = Math.round(def.atk + def.grow * (k.lvl - 1) + s.atk * 0.15);
      fx(p.map, { k: 'katk', id: p.id, tx: r1(m.x), ty: r1(m.y), r: def.range > 2 ? 1 : 0 });
      damageMob(p, m, 1, { atk });
    }
  } else {
    const fxp = p.x - 0.7, fyp = p.y + 0.7;
    if (Math.hypot(k.x - fxp, k.y - fyp) > 1.2) steer(k, p.map, fxp, fyp, 4.4, dt);
  }
}

function tickPlayer(p, dt) {
  const map = maps[p.map], s = stats(p);
  p.atkCd = Math.max(0, p.atkCd - dt);
  for (let i = 0; i < p.skillCds.length; i++) p.skillCds[i] = Math.max(0, p.skillCds[i] - dt);
  p.potCd = Math.max(0, p.potCd - dt);
  p.combatT = Math.max(0, p.combatT - dt);
  const t = clock();
  for (const [id, b] of Object.entries(p.buffs)) if (b.until <= t) { delete p.buffs[id]; clampVitals(p); }
  if (p.dead) return;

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
          damageMob(p, m, 1, { atk: s.atk });
        }
      }
    }
  }
  moveAlong(p, s.speed, dt);
  const tm = p.target && mobs.get(p.target);
  if (tm && dist(p, tm) <= s.range) p.path = [];

  if (p.npc) {
    const npc = map.npcs.find((n) => n.id === p.npc);
    if (npc && dist(p, npc) <= 2.2) { p.path = []; p.npc = null; talkNpc(p, npc); } else if (!p.path.length) p.npc = null;
  }

  const portal = map.portals.find((o) => o.x === Math.floor(p.x) && o.y === Math.floor(p.y));
  if (portal) { enterMap(p, portal.to, portal.tx, portal.ty); return; }

  tickKin(p, dt);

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
  const t = clock();
  const speedMul = m.slowUntil > t ? m.slow : 1;
  m.cd = Math.max(0, m.cd - dt);
  let p = m.target ? players.get(m.target) : null;
  if (p && (p.dead || p.map !== m.map || Math.hypot(m.x - m.hx, m.y - m.hy) > 12)) { m.target = null; p = null; m.goal = { x: m.hx, y: m.hy }; }
  if (!p && def.aggro && !m.goal) {
    for (const o of players.values()) {
      if (o.map === m.map && !o.dead && dist(o, m) < (def.boss ? 6 : 4.5)) { m.target = o.id; p = o; break; }
    }
  }
  if (p) {
    if (dist(m, p) > def.range) steer(m, m.map, p.x, p.y, def.speed * 1.3 * speedMul, dt);
    else if (m.cd <= 0) {
      m.cd = def.aspd;
      const ps = stats(p);
      const dmg = Math.max(1, Math.round(def.atk * rand(0.85, 1.15) - ps.def * 0.5));
      p.hp -= dmg; p.combatT = 4;
      fx(m.map, { k: 'matk', id: m.id });
      fx(m.map, { k: 'dmg', x: r1(p.x), y: r1(p.y), v: dmg, to: 'p' });
      if (p.hp <= 0) {
        p.hp = 0; p.dead = true; p.path = []; p.target = null;
        p.exp = Math.max(0, p.exp - Math.floor(expToNext(p.lvl) * 0.05));
        sysMsg(p, `You were defeated by ${def.name}. You lost a little EXP.`);
        m.target = null;
        markSave(p);
      }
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

const tier = (id) => (id && ITEMS[id] ? ITEMS[id].tier : 0);
let last = Date.now();
function tick() {
  const now = Date.now(), dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  for (const p of players.values()) tickPlayer(p, dt);
  for (const m of mobs.values()) tickMob(m, dt);
  const t = clock();

  for (const mapId of Object.keys(maps)) {
    const ps = [...players.values()].filter((p) => p.map === mapId);
    if (!ps.length) { fxByMap[mapId] = []; continue; }
    const snapP = ps.map((p) => ({
      id: p.id, n: p.name, r: p.race, j: p.job, l: p.lvl, x: r1(p.x), y: r1(p.y), d: p.dir,
      hp: p.hp, mh: stats(p).maxHp, mv: p.path.length ? 1 : 0, dead: p.dead ? 1 : 0,
      w: tier(p.eq.weapon), a: tier(p.eq.armor), b: Object.keys(p.buffs).length ? 1 : 0,
      k: p.kin && p.kin.out ? { t: p.kin.type, x: r1(p.kin.x), y: r1(p.kin.y), l: p.kin.lvl, d: p.kin.dir } : null,
    }));
    const snapM = [...mobs.values()].filter((m) => m.map === mapId).map((m) => ({
      id: m.id, k: m.type, x: r1(m.x), y: r1(m.y), d: m.dir || 1, hp: m.hp, mh: m.maxHp, sl: m.slowUntil > t ? 1 : 0,
    }));
    const base = { t: 's', p: snapP, m: snapM, fx: fxByMap[mapId] };
    fxByMap[mapId] = [];
    for (const p of ps) {
      if (p.invDirty) { p.invDirty = false; send(p, { t: 'inv', inv: p.inv, eq: p.eq }); }
      const s = stats(p);
      send(p, {
        ...base,
        me: {
          hp: p.hp, mh: s.maxHp, mp: p.mp, mm: s.maxMp, lvl: p.lvl, exp: p.exp, need: expToNext(p.lvl), gold: p.gold,
          tg: p.target, cds: p.skillCds.map(r1), pcd: r1(p.potCd), dead: p.dead ? 1 : 0, atk: s.atk, def: s.def,
          buffs: Object.entries(p.buffs).map(([id, b]) => ({ id, name: b.name, left: Math.ceil(b.until - t) })),
          kin: p.kin ? { type: p.kin.type, lvl: p.kin.lvl, exp: p.kin.exp, need: kinExpToNext(p.kin.lvl), mode: p.kin.mode, out: p.kin.out } : null,
        },
      });
    }
  }
}
setInterval(tick, TICK_MS);

// ---------------------------------------------------------------- http + ws
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); return res.end(); }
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
    if (++conn.msgs > 30) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    try { handle(conn, msg); } catch (e) { console.error('handler error', e); }
  });
  ws.on('close', () => {
    const p = conn.player;
    if (!p || p.kicked) return;
    toSave.delete(p);
    try { db.saveCharacter(p.key, charRecord(p)); } catch (e) { console.error('save failed', e); }
    players.delete(p.id);
    for (const m of mobs.values()) if (m.target === p.id) m.target = null;
    broadcast({ t: 'chat', sys: true, text: `${p.name} left the world.` });
  });
});

function shutdown() {
  for (const p of players.values()) markSave(p);
  flushSaves();
  db.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, () => console.log(`Lumina Tales Online running at http://localhost:${PORT}`));
