// End-to-end smoke test: starts a real server with a temporary database and
// drives bots through the core loops of the game.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { buildMaps } from './data.js';

const PORT = 3900 + Math.floor(Math.random() * 90);
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lto-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, label) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failed = true; };

// --- static map checks: every portal and spawn area is reachable from the map's entry
function reachable(map) {
  const seen = new Set(), q = [[Math.floor(map.spawn.x), Math.floor(map.spawn.y)]];
  seen.add(q[0].join());
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (seen.has(k)) continue;
      const portal = map.portals.some((p) => p.x === nx && p.y === ny);
      if (map.blocked(nx, ny) && !portal) continue;
      seen.add(k); if (!portal) q.push([nx, ny]);
    }
  }
  return seen;
}
for (const map of Object.values(buildMaps())) {
  const seen = reachable(map);
  check(map.portals.every((p) => seen.has(`${p.x},${p.y}`)), `${map.id}: all portals reachable`);
  for (const sp of map.spawns) {
    const [ax, ay, aw, ah] = sp.area;
    let ok = false;
    for (let y = ay; y <= ay + ah && !ok; y++) for (let x = ax; x <= ax + aw && !ok; x++) ok = seen.has(`${x},${y}`);
    check(ok, `${map.id}: ${sp.type} spawn area reachable`);
  }
}

// --- Phase 0 save file migration
fs.writeFileSync(path.join(DATA_DIR, 'players.json'), JSON.stringify({
  oldie: { name: 'Oldie', salt: 'aa', hash: (await import('node:crypto')).scryptSync('oldpass', 'aa', 32).toString('hex'),
    char: { race: 'human', job: 'cleric', lvl: 4, exp: 3, gold: 77, pots: 2, map: 'town', x: 16.5, y: 19.5, hp: 50, mp: 20 } },
}));

{
  const { openDb } = await import('./db.js');
  const crypto = await import('node:crypto');
  const db = openDb(DATA_DIR);
  db.createAccount('kira', 'Kira', 'bb', crypto.scryptSync('kirapass', 'bb', 32).toString('hex'));
  db.saveCharacter('kira', { race: 'human', job: 'mage', lvl: 9, exp: 0, gold: 500, map: 'meadow', x: 8.5, y: 19.5, hp: 999, mp: 999,
    inv: [{ id: 'kin_egg', n: 1 }, { id: 'hp_potion', n: 20 }], eq: { weapon: 'sage_staff', armor: 'leather_vest', acc: null }, kin: null });
  db.close();
}
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.js'], { env: { ...process.env, PORT, DATA_DIR }, stdio: ['ignore', 'pipe', 'inherit'] });

function bot(name, job, pass = 'secret1') {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const b = { ws, name, snap: null, map: null, chats: [], dialogs: [], shop: null, inv: null, eq: null, id: null, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('open', () => b.send({ t: 'login', name, pass, race: 'sylvan', job }));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') { b.id = m.id; b.welcome = m; }
      if (m.t === 'map') { b.map = m.map; if (!b.ready) { b.ready = true; setTimeout(() => resolve(b), 250); } }
      if (m.t === 's') b.snap = m;
      if (m.t === 'inv') { b.inv = m.inv; b.eq = m.eq; }
      if (m.t === 'chat') b.chats.push(m);
      if (m.t === 'dialog') b.dialogs.push(m);
      if (m.t === 'shop') b.shop = m;
      if (m.t === 'loginFail') reject(new Error(m.err));
    });
    ws.on('error', reject);
  });
}
const wait = async (cond, ms = 10000) => { for (let i = 0; i < ms / 100 && !cond(); i++) await sleep(100); return cond(); };
const count = (b, id) => b.inv.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
const meOf = (b) => b.snap.p.find((p) => p.id === b.id);

async function killNearest(b, type) {
  const me = meOf(b);
  const list = b.snap.m.filter((m) => !type || m.k === type).map((m) => ({ m, d: Math.hypot(m.x - me.x, m.y - me.y) })).sort((x, y) => x.d - y.d);
  if (!list.length) return null;
  const target = list[0].m;
  b.send({ t: 'atk', id: target.id });
  const ok = await wait(() => !b.snap.m.some((m) => m.id === target.id), 30000);
  return ok ? target : null;
}

try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/health`); break; } catch { await sleep(100); } }
  const html = await (await fetch(`http://localhost:${PORT}/`)).text();
  check(html.includes('Lumina Tales'), 'serves index.html');
  for (const f of ['game.js', 'art.js', 'ui.js', 'style.css']) check((await fetch(`http://localhost:${PORT}/${f}`)).status === 200, `serves ${f}`);

  // migration
  const old = await bot('Oldie', 'mage', 'oldpass');
  check(old.snap.me.lvl === 4 && old.welcome.job === 'cleric' && count(old, 'hp_potion') === 2, 'Phase 0 character migrated (level, job, potions)');
  old.ws.close();

  const a = await bot('Alice', 'archer');
  const b = await bot('Bob', 'swordsman');
  check(a.map.id === 'town', 'new player spawns in town');
  check(a.eq.weapon === 'short_bow' && a.eq.armor === 'cloth_tunic', 'starter equipment is worn');
  check(count(a, 'hp_potion') === 5 && count(a, 'mp_potion') === 3, 'starter potions in bag');
  check(a.welcome.skills.length === 3, 'job has 3 skills');
  check(a.snap.p.some((p) => p.n === 'Bob'), 'Alice sees Bob');

  a.send({ t: 'chat', text: 'hello world' });
  await sleep(300);
  check(b.chats.some((c) => c.from === 'Alice' && c.text === 'hello world'), 'chat is delivered');

  // locked skill (Arrow Rain unlocks at Lv 4)
  const mp0 = a.snap.me.mp;
  a.send({ t: 'skill', i: 1 });
  await sleep(250);
  check(a.snap.me.mp === mp0 && a.snap.me.cds[1] === 0, 'locked skill cannot be used');

  // shops: Bob buys a Kin Egg and hatches it, buys + equips an armour
  b.send({ t: 'npc', id: 'n1' });
  check(await wait(() => b.shop && b.shop.npc === 'Elder Tomo'), 'general shop opens');
  b.send({ t: 'buy', id: 'kin_egg', n: 1 });
  await sleep(250);
  check(count(b, 'kin_egg') === 0 && b.snap.me.gold === 30, 'cannot buy egg without enough gold');
  b.send({ t: 'buy', id: 'hp_potion', n: 2 });
  await wait(() => count(b, 'hp_potion') === 7);
  check(count(b, 'hp_potion') === 7 && b.snap.me.gold === 10, 'bought 2 potions');
  b.send({ t: 'sell', i: b.inv.findIndex((s) => s.id === 'mp_potion'), n: 3 });
  await wait(() => count(b, 'mp_potion') === 0);
  check(count(b, 'mp_potion') === 0 && b.snap.me.gold === 10 + 3 * 5, 'sold 3 Moon Tea');
  b.send({ t: 'buy', id: 'iron_sword', n: 1 });
  await sleep(250);
  check(count(b, 'iron_sword') === 0, 'cannot buy from a shop that does not sell it');

  // walk Alice to the meadow and fight
  a.send({ t: 'move', x: 31.5, y: 15.5 });
  check(await wait(() => a.map.id === 'meadow'), 'portal moves Alice to the meadow');
  await sleep(300);
  const gold0 = a.snap.me.gold;
  let kills = 0;
  for (let i = 0; i < 6; i++) if (await killNearest(a, 'jellopop')) kills++;
  await sleep(200);
  check(kills >= 5, `Alice killed ${kills} Jellopops`);
  check(a.snap.me.gold > gold0, 'gained gold');
  check(a.snap.me.lvl >= 2, `levelled up to ${a.snap.me.lvl}`);
  check(count(a, 'jelly_gel') > 0, `looted Jelly Gel ×${count(a, 'jelly_gel')}`);
  // MP potion
  a.send({ t: 'skill', i: 0 });
  await sleep(300);
  const mpBefore = a.snap.me.mp, tea = count(a, 'mp_potion');
  if (mpBefore < a.snap.me.mm) {
    a.send({ t: 'use', id: 'mp_potion' });
    await wait(() => count(a, 'mp_potion') === tea - 1, 2000);
    check(a.snap.me.mp > mpBefore, 'Moon Tea restores MP');
  }

  // equipment rules
  a.ws.close();
  await sleep(300);
  const c = await bot('Cara', 'mage');
  c.send({ t: 'npc', id: 'n3' });
  check(await wait(() => c.shop && c.shop.npc === 'Smith Garo'), 'smith shop opens');
  c.send({ t: 'unequip', slot: 'weapon' });
  await wait(() => c.eq.weapon === null);
  check(c.eq.weapon === null && count(c, 'oak_staff') === 1, 'unequip moves weapon into the bag');
  const atkBare = c.snap.me.atk;
  c.send({ t: 'equip', i: c.inv.findIndex((s) => s.id === 'oak_staff') });
  await wait(() => c.eq.weapon === 'oak_staff');
  await sleep(200);
  check(c.snap.me.atk === atkBare + 5, 'equipping Oak Staff adds +5 ATK');
  c.ws.close();

  b.ws.close();

  // Kin + high-level content with a seeded Lv 9 character
  const k = await bot('Kira', 'mage', 'kirapass');
  check(k.snap.me.lvl === 9 && count(k, 'kin_egg') === 1, 'seeded Lv 9 character loaded');
  k.send({ t: 'use', id: 'kin_egg' });
  check(await wait(() => k.snap.me.kin), `egg hatched into a ${k.snap.me.kin && k.snap.me.kin.type}`);
  check(!!meOf(k).k, 'Kin is visible in the world snapshot');
  check(count(k, 'kin_egg') === 0, 'egg was consumed');
  k.send({ t: 'kin', a: 'mode' });
  await wait(() => k.snap.me.kin.mode === 'follow');
  check(k.snap.me.kin.mode === 'follow', 'Kin mode can be switched');
  k.send({ t: 'kin', a: 'mode' });
  await sleep(200);
  for (let i = 0; i < 3; i++) await killNearest(k, 'jellopop');
  check(k.snap.me.kin.exp > 0 || k.snap.me.kin.lvl > 1, 'Kin gains growth from kills');
  k.send({ t: 'move', x: 20.5, y: 0.5 });
  check(await wait(() => k.map.id === 'cave', 20000), 'north trail leads to the Crystal Cavern');
  await sleep(300);
  check(k.snap.m.some((m) => m.k === 'warden'), 'Crystal Warden boss is in the cavern');
  check(k.snap.m.some((m) => m.k === 'pebblor') && k.snap.m.some((m) => m.k === 'duskwing'), 'cavern monsters spawned');
  k.send({ t: 'skill', i: 1 }); // Frost Nova needs no target
  await sleep(300);
  check(k.snap.me.cds[1] > 0, 'Lv 4 skill usable at Lv 9');
  k.ws.close();
  await sleep(300);
  const k2 = await bot('Kira', 'mage', 'kirapass');
  check(k2.snap.me.kin && k2.map.id === 'cave', 'Kin and location persist after re-login');
  k2.ws.close();

  // wrong password / persistence
  const bad = await new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'login', name: 'Alice', pass: 'nope1234' })));
    ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'loginFail' || m.t === 'welcome') { res(m.t); ws.close(); } });
  });
  check(bad === 'loginFail', 'rejects wrong password');
  const a2 = await bot('Alice', 'mage');
  check(a2.welcome.job === 'archer' && a2.snap.me.lvl >= 2 && count(a2, 'jelly_gel') > 0 && a2.map.id === 'meadow', 'level, bag and map are kept on re-login');

  // duplicate login keeps progress
  const a3 = await bot('Alice', 'mage');
  await sleep(300);
  check(a3.snap.me.lvl === a2.snap.me.lvl, 'second login from another device keeps progress');
  a3.ws.close();
} catch (e) {
  console.error(e); failed = true;
} finally {
  srv.kill('SIGTERM');
  await sleep(300);
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  console.log(failed ? '\nSMOKE TEST FAILED' : '\nALL SMOKE TESTS PASSED');
  process.exit(failed ? 1 : 0);
}
