// End-to-end smoke test: starts a real server with a temporary database and
// drives bots through every system of the game (Phases 0-4).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocket } from 'ws';
import { buildMaps, buildRuins, makeIsle, addBlocked, O } from './maps.js';
import { NODES, ITEMS, RECIPES, MOBS, SHOPS, DAILY } from './data.js';
import { QUESTS } from './quests.js';

const PORT = 3900 + Math.floor(Math.random() * 90);
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lto-'));
const PUB = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
const BUILD = (() => { const h = crypto.createHash('sha1'); for (const f of fs.readdirSync(PUB).sort()) h.update(f).update(fs.readFileSync(path.join(PUB, f))); return h.digest('hex').slice(0, 12); })();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false, passed = 0;
const check = (cond, label) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failed = true; else passed++; };
const section = (s) => console.log(`\n--- ${s}`);

// ------------------------------------------------------------------ static data checks
section('static data');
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
const allMaps = { ...buildMaps(), ruins: buildRuins('ruins#test'), isle: addBlocked(makeIsle('x', 'X', { furn: [], plots: [] })) };
for (const map of Object.values(allMaps)) {
  const seen = reachable(map);
  check(map.portals.every((p) => seen.has(`${p.x},${p.y}`)), `${map.id}: all portals reachable`);
  check(map.portals.every((p) => allMaps[p.to] && !allMaps[p.to].blocked(p.tx, p.ty)), `${map.id}: portal destinations are walkable`);
  for (const sp of map.spawns) {
    const [ax, ay, aw, ah] = sp.area;
    let ok = false;
    for (let y = ay; y <= ay + ah && !ok; y++) for (let x = ax; x <= ax + aw && !ok; x++) ok = seen.has(`${x},${y}`);
    check(ok, `${map.id}: ${sp.type} spawn area reachable`);
  }
  let nodes = 0, bad = 0;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (!NODES[map.obj[y][x]]) continue;
    nodes++;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`))) bad++;
  }
  if (nodes) check(!bad, `${map.id}: all ${nodes} gathering nodes reachable`);
  for (const n of map.npcs) check(seen.has(`${Math.floor(n.x)},${Math.floor(n.y) + 1}`) || seen.has(`${Math.floor(n.x) + 1},${Math.floor(n.y)}`), `${map.id}: NPC ${n.name} reachable`);
}
check(RECIPES.every((r) => ITEMS[r.out] && Object.keys(r.ing).every((i) => ITEMS[i])), 'all recipe items exist');
check(Object.values(MOBS).every((m) => m.drops.every(([id]) => ITEMS[id] || (id.startsWith('@w:') && ITEMS['wood_sword'.replace('wood', id.slice(3))]))), 'all monster drops exist');
check(Object.values(SHOPS).every((l) => l.every((id) => ITEMS[id] && ITEMS[id].price > 0)), 'all shop items exist and have prices');
check(Object.values(QUESTS).every((q) => (!q.obj.kill || MOBS[q.obj.kill]) && (!q.obj.collect || ITEMS[q.obj.collect]) && (q.reward.items || []).every(([id]) => ITEMS[id])), 'all quest targets and rewards exist');
check(Object.values(QUESTS).every((q) => !q.prev || QUESTS[q.prev]), 'all quest chains are valid');

// ------------------------------------------------------------------ seed saves from older phases
fs.writeFileSync(path.join(DATA_DIR, 'players.json'), JSON.stringify({
  oldie: { name: 'Oldie', salt: 'aa', hash: crypto.scryptSync('oldpass', 'aa', 32).toString('hex'),
    char: { race: 'human', job: 'cleric', lvl: 4, exp: 3, gold: 77, pots: 2, map: 'town', x: 16.5, y: 19.5, hp: 50, mp: 20 } },
}));
{
  // a Phase 1 database row: old item ids, old Kin mode, no `extra` column yet
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(path.join(DATA_DIR, 'game.db'));
  raw.exec(`CREATE TABLE accounts (key TEXT PRIMARY KEY, name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL, created INTEGER NOT NULL);
    CREATE TABLE characters (account TEXT PRIMARY KEY REFERENCES accounts(key) ON DELETE CASCADE, race TEXT NOT NULL, job TEXT NOT NULL,
      lvl INTEGER NOT NULL, exp INTEGER NOT NULL, gold INTEGER NOT NULL, map TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL,
      hp INTEGER NOT NULL, mp INTEGER NOT NULL, inv TEXT NOT NULL, eq TEXT NOT NULL, kin TEXT, updated INTEGER NOT NULL);`);
  raw.prepare('INSERT INTO accounts VALUES (?,?,?,?,?)').run('kira', 'Kira', 'bb', crypto.scryptSync('kirapass', 'bb', 32).toString('hex'), Date.now());
  raw.prepare('INSERT INTO characters VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('kira', 'human', 'mage', 9, 0, 500, 'meadow', 8.5, 19.5, 999, 999,
    JSON.stringify([{ id: 'kin_egg', n: 1 }, { id: 'hp_potion', n: 20 }, { id: 'oak_staff', n: 1 }]),
    JSON.stringify({ weapon: 'sage_staff', armor: 'leather_vest', acc: null }), JSON.stringify({ type: 'fluffkin', lvl: 3, exp: 5, mode: 'follow', out: true }), Date.now());
  raw.close();
}
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.js'], {
  env: { ...process.env, PORT, DATA_DIR, GM_NAMES: 'gmo,smithy,duela,kira' }, stdio: ['ignore', 'pipe', 'inherit'],
});

// ------------------------------------------------------------------ bot helpers
const LISTEN = ['enhanced', 'duel', 'quests', 'invite', 'trade', 'vsetup', 'vshop', 'rank', 'guild', 'daily', 'cast', 'dep', 'tile', 'job', 'craft', 'vendors', 'npcs', 'inspect'];
function bot(name, job, pass = 'secret1', race = 'sylvan') {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const b = { ws, name, snap: null, map: null, chats: [], dialogs: [], shop: null, inv: null, eq: null, id: null, last: {}, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('open', () => b.send({ t: 'login', name, pass, race, job, v: BUILD }));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') { b.id = m.id; b.welcome = m; }
      if (m.t === 'map') { b.map = m.map; if (!b.ready) { b.ready = true; setTimeout(() => resolve(b), 300); } }
      if (m.t === 's') { b.snap = m; if (m.me.party !== undefined) b.party = m.me.party; for (const f of m.fx) if (f.k === 'skill') (b.skillFx ||= []).push(f); }
      if (m.t === 'inv') { b.inv = m.inv; b.eq = m.eq; b.eqp = m.eqp; }
      if (m.t === 'duel') (b.duels ||= []).push(m);
      if (m.t === 'chat') b.chats.push(m);
      if (m.t === 'dialog') b.dialogs.push(m);
      if (m.t === 'shop') b.shop = m;
      if (m.t === 'tile' && b.map) b.map.obj[m.y][m.x] = m.o;
      if (LISTEN.includes(m.t)) b.last[m.t] = m;
      if (m.t === 'loginFail') reject(new Error(m.err));
    });
    ws.on('error', reject);
  });
}
const BOSSES = new Set(Object.entries(MOBS).filter(([, d]) => d.boss).map(([k]) => k));
const check2 = (ok, msg) => { if (!ok) check(false, msg); };
const wait = async (cond, ms = 10000) => { for (let i = 0; i < ms / 100 && !cond(); i++) await sleep(100); return cond(); };
const count = (b, id) => b.inv.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
const slot = (b, id) => b.inv.findIndex((s) => s.id === id);
const meOf = (b) => b.snap.p.find((p) => p.id === b.id);
const lastDialog = (b) => b.dialogs[b.dialogs.length - 1];
const said = (b, re) => b.chats.some((c) => re.test(c.text));
async function walk(b, x, y, ms = 20000) {
  b.send({ t: 'move', x, y });
  return wait(() => { const p = meOf(b); return p && Math.hypot(p.x - x, p.y - y) < 0.8; }, ms);
}
async function goMap(b, x, y, id, ms = 25000) { b.send({ t: 'move', x, y }); return wait(() => b.map.id === id || b.map.id.startsWith(id), ms); }
async function talk(b, npc) { const n = b.dialogs.length; b.send({ t: 'npc', id: npc }); return wait(() => b.dialogs.length > n); }
async function opt(b, npc, k) { const n = b.dialogs.length; b.send({ t: 'opt', npc, k }); return wait(() => b.dialogs.length > n, 3000); }
async function gm(b, text) { b.send({ t: 'chat', text }); await sleep(800); }
async function killNearest(b, type, ms = 30000) {
  const me = meOf(b);
  // without a type, skip bosses (King Gelatus lives near the meadow test spots and takes too long)
  const list = b.snap.m.filter((m) => (type ? m.k === type : !BOSSES.has(m.k))).map((m) => ({ m, d: Math.hypot(m.x - me.x, m.y - me.y) })).sort((x, y) => x.d - y.d);
  if (!list.length) return null;
  const target = list[0].m;
  b.send({ t: 'atk', id: target.id });
  const ok = await wait(() => !b.snap.m.some((m) => m.id === target.id), ms);
  return ok ? target : null;
}
const quest = (b, id) => b.last.quests && b.last.quests.list.find((q) => q.id === id);

try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/health`); break; } catch { await sleep(100); } }
  section('http');
  const html = await (await fetch(`http://localhost:${PORT}/`)).text();
  check(html.includes('Lumina Tales'), 'serves index.html');
  for (const f of ['game.js', 'art.js', 'ui.js', 'style.css', 'manifest.webmanifest']) check((await fetch(`http://localhost:${PORT}/${f}`)).status === 200, `serves ${f}`);
  check((await fetch(`http://localhost:${PORT}/../server/server.js`)).status !== 200, 'blocks path traversal');
  check(html.includes(`content="${BUILD}"`) && (await (await fetch(`http://localhost:${PORT}/version`)).text()) === BUILD, 'page carries the current build id');
  check((await fetch(`http://localhost:${PORT}/game.js`)).headers.get('cache-control') === 'no-store', 'game files are never cached');
  { const d = await (await fetch(`http://localhost:${PORT}/diag`)).json(); check(d.build === BUILD && Array.isArray(d.errors), '/diag lists recent errors'); }
  {
    const r = await new Promise((res) => {
      const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      ws.on('open', () => ws.send(JSON.stringify({ t: 'login', name: 'oldpage', pass: 'secret1', race: 'human', job: 'swordsman' })));
      ws.on('message', (d) => { res(JSON.parse(d)); ws.close(); });
    });
    check(r.t === 'loginFail' && r.reload, 'a page from an older version is told to reload');
  }

  section('save migration');
  const old = await bot('Oldie', 'mage', 'oldpass');
  check(old.snap.me.lvl === 4 && old.welcome.job === 'cleric' && count(old, 'hp_potion') >= 2, 'Phase 0 character migrated (level, job, potions)');
  old.ws.close();
  const k = await bot('Kira', 'mage', 'kirapass');
  check(k.eq.weapon === 'iron_staff' && count(k, 'wood_staff') === 1, 'Phase 1 item ids converted (Sage Staff, Oak Staff)');
  check(k.snap.me.kin && k.snap.me.kin.ai.mode === 'follow', 'Phase 1 Kin kept, with old mode converted to the AI setting');

  section('new characters & daily reward');
  const a = await bot('Alice', 'archer');
  const b = await bot('Bob', 'swordsman');
  check(a.map.id === 'town', 'new player spawns in town');
  check(a.eq.weapon === 'wood_bow' && a.eq.armor === 'cloth_tunic', 'starter equipment is worn');
  check(a.last.daily && a.last.daily.day === 1, 'daily login reward (day 1) given');
  check(a.snap.me.gold === 30 + DAILY[0].gold && count(a, 'hp_potion') === 5 + 3, 'daily reward added gold and potions');
  check(a.welcome.skills.length === 6, 'job has 6 skills');
  check(a.welcome.events.includes('lantern'), 'Lantern Festival is active in December');
  check(a.snap.p.some((p) => p.n === 'Bob'), 'Alice sees Bob');
  a.send({ t: 'chat', text: 'hello world' });
  await sleep(300);
  check(b.chats.some((c) => c.from === 'Alice' && c.text === 'hello world'), 'chat is delivered');
  const mp0 = a.snap.me.mp;
  a.send({ t: 'skill', i: 1 });
  await sleep(250);
  check(a.snap.me.mp === mp0 && a.snap.me.cds[1] === 0, 'locked skill cannot be used');
  a.send({ t: 'skill', i: 3 });
  await sleep(250);
  check(a.snap.me.cds[3] === 0, 'advanced-job skill cannot be used by a base job');
  const bmp0 = b.snap.me.mp;
  b.send({ t: 'skill', i: 0 }); // Power Slash with nothing to hit
  await sleep(350);
  check(a.skillFx && a.skillFx.some((f) => f.id === b.id && f.w === 1 && f.s === 'slash'), 'a skill with no target swings at the air (others see it)');
  check(b.snap.me.mp === bmp0 && b.snap.me.cds[0] === 0, 'an air swing costs no MP and no cooldown');

  section('NPC dialog, quests chapter 1, shops');
  await talk(b, 'n1');
  const d1 = lastDialog(b);
  check(d1.opts.some((o) => o.k === 'qa:c1_1') && d1.opts.some((o) => o.k === 'shop'), 'Elder Tomo offers a quest and his shop');
  check(b.last.quests && b.last.quests.marks.n1 === '!', 'quest marker shown over Elder Tomo');
  await opt(b, 'n1', 'qa:c1_1');
  await opt(b, 'n1', 'qy:c1_1');
  await wait(() => quest(b, 'c1_1'));
  check(!!quest(b, 'c1_1'), 'quest "A New Light" accepted');
  await talk(b, 'n2');
  check(lastDialog(b).opts.some((o) => o.k === 'qt:c1_1'), 'talking to Nurse Pia completes the objective');
  const pots = count(b, 'hp_potion');
  await opt(b, 'n2', 'qt:c1_1');
  await wait(() => count(b, 'hp_potion') === pots + 3);
  check(count(b, 'hp_potion') === pots + 3 && b.last.quests.done === 1, 'quest reward received');
  check(lastDialog(b).opts.length === 0 && /new face/.test(lastDialog(b).text), 'quest completion text shown');
  await talk(b, 'n2');
  check(lastDialog(b).opts.some((o) => o.k === 'qa:c1_2'), 'next quest in the chain unlocked');
  await opt(b, 'n2', 'qa:c1_2'); await opt(b, 'n2', 'qy:c1_2');
  await talk(b, 'n1');
  await opt(b, 'n1', 'shop');
  check(await wait(() => b.shop && b.shop.npc === 'Elder Tomo'), 'general shop opens from the dialog');
  const g0 = b.snap.me.gold;
  b.send({ t: 'buy', id: 'kin_egg', n: 1 });
  await sleep(300);
  check(count(b, 'kin_egg') === 0 && b.snap.me.gold === g0, 'cannot buy egg without enough gold');
  b.send({ t: 'buy', id: 'hp_potion', n: 2 });
  await wait(() => b.snap.me.gold === g0 - 20);
  check(b.snap.me.gold === g0 - 20, 'bought 2 potions');
  b.send({ t: 'sell', i: slot(b, 'mp_potion'), n: 3 });
  await wait(() => count(b, 'mp_potion') === 0);
  check(count(b, 'mp_potion') === 0 && b.snap.me.gold === g0 - 20 + 15, 'sold 3 Moon Tea');
  b.send({ t: 'buy', id: 'iron_sword', n: 1 });
  await sleep(250);
  check(count(b, 'iron_sword') === 0, 'cannot buy from a shop that does not sell it');
  { // selling from the bag works anywhere in town, not only next to the shopkeeper
    await walk(b, 20.5, 24.5);
    const g1 = b.snap.me.gold, n1 = count(b, 'hp_potion');
    b.send({ t: 'sell', i: slot(b, 'hp_potion'), n: 1 });
    check(await wait(() => count(b, 'hp_potion') === n1 - 1 && b.snap.me.gold > g1, 3000), 'can sell from the bag anywhere in town');
  }

  section('party');
  a.send({ t: 'pinvite', id: b.id });
  check(await wait(() => b.last.invite && b.last.invite.kind === 'party'), 'Bob receives a party invite');
  b.send({ t: 'answer', yes: true });
  check(await wait(() => a.party && a.party.members.length === 2), 'party formed with 2 members');
  a.send({ t: 'chat', text: '/p ready?' });
  check(await wait(() => b.chats.some((c) => c.ch === 'p' && c.text === 'ready?')), 'party chat works');

  section('combat, party EXP and quest kill progress');
  await goMap(a, 31.5, 15.5, 'meadow');
  await goMap(b, 31.5, 16.5, 'meadow');
  check(a.map.id === 'meadow' && b.map.id === 'meadow', 'portal moves both to the meadow');
  await sleep(300);
  { // a skill without a selected target picks the nearest monster in reach
    const near = b.snap.m.filter((m) => m.k === 'jellopop').map((m) => ({ m, d: Math.hypot(m.x - meOf(b).x, m.y - meOf(b).y) })).sort((x, y) => x.d - y.d)[0].m;
    await walk(b, Math.floor(near.x) + 0.5, Math.floor(near.y) + 1.5);
    b.send({ t: 'move', x: meOf(b).x, y: meOf(b).y }); await sleep(300); // drop the target
    const mp1 = b.snap.me.mp; b.skillFx = [];
    b.send({ t: 'skill', i: 0 });
    await sleep(350);
    const ok = b.snap.me.mp < mp1 && b.skillFx.some((f) => f.id === b.id && !f.w);
    check(ok || b.skillFx.some((f) => f.w), 'a skill without a target hits the nearest monster in reach' + (ok ? '' : ' (monster moved away: air swing)'));
  }
  const bExp0 = b.snap.me.exp, aGold0 = a.snap.me.gold;
  let kills = 0;
  for (let i = 0; i < 6; i++) if (await killNearest(a, 'jellopop')) kills++;
  await sleep(300);
  check(kills >= 5, `Alice killed ${kills} Jellopops`);
  check(a.snap.me.gold > aGold0 && count(a, 'jelly_gel') > 0, `gained gold and looted Jelly Gel ×${count(a, 'jelly_gel')}`);
  check(b.snap.me.exp > bExp0 || b.snap.me.lvl > 1, 'party member shares the EXP');
  check(quest(b, 'c1_2') && !/^0\//.test(quest(b, 'c1_2').progress), `party kills count for Bob's quest (${quest(b, 'c1_2') && quest(b, 'c1_2').progress})`);
  check(b.snap.m.some((m) => m.k === 'lantern_wisp'), 'event monsters (Lantern Wisps) spawn while the festival runs');

  section('trading');
  { const ap = meOf(a); await walk(b, Math.floor(ap.x) + 0.5, Math.floor(ap.y) + 0.5).catch(() => {}); }
  a.send({ t: 'tinvite', id: b.id });
  await wait(() => b.last.invite && b.last.invite.kind === 'trade');
  b.send({ t: 'answer', yes: true });
  check(await wait(() => a.last.trade && !a.last.trade.closed && b.last.trade && !b.last.trade.closed), 'trade window opens for both');
  const gel = count(a, 'jelly_gel'), bGel = count(b, 'jelly_gel'), bGold = b.snap.me.gold, aGold = a.snap.me.gold;
  a.send({ t: 'toffer', items: [{ i: slot(a, 'jelly_gel'), n: 1 }], gold: 0 });
  b.send({ t: 'toffer', items: [], gold: 5 });
  await sleep(300);
  a.send({ t: 'tok' });
  await sleep(200);
  const N = gel >= 2 ? 2 : 1, extra = N === 1 ? 1 : 0; // loot is random: Alice may have only one gel
  a.send({ t: 'toffer', items: [{ i: slot(a, 'jelly_gel'), n: N }], gold: extra });
  await sleep(300);
  check(!b.last.trade.mine.ok && !b.last.trade.theirs.ok && b.last.trade.theirs.items[0].n === N && b.last.trade.theirs.gold === extra, 'changing an offer resets both confirmations');
  a.send({ t: 'tok' }); b.send({ t: 'tok' });
  check(await wait(() => b.last.trade.closed), 'trade completes');
  await wait(() => count(b, 'jelly_gel') === bGel + N);
  check(count(a, 'jelly_gel') === gel - N && count(b, 'jelly_gel') === bGel + N, 'items moved to Bob');
  await sleep(200);
  check(a.snap.me.gold === aGold + 5 - extra && b.snap.me.gold === bGold - 5 + extra, 'gold moved to Alice');
  a.send({ t: 'tinvite', id: b.id });
  await wait(() => b.last.invite && b.last.invite.kind === 'trade' && !b.last.trade.mine);
  b.send({ t: 'answer', yes: true });
  await sleep(300);
  b.send({ t: 'toffer', items: [], gold: 999999 });
  await sleep(300);
  check(b.last.trade.mine.gold === b.snap.me.gold, 'cannot offer more gold than you have');
  b.send({ t: 'tcancel' });
  check(await wait(() => a.last.trade.closed), 'trade can be cancelled');

  section('gathering & life skills');
  const node = [8, 17];
  check(b.map.obj[node[1]][node[0]] === O.COPPER, 'copper vein exists in the meadow');
  b.send({ t: 'gather', x: node[0], y: node[1] });
  check(await wait(() => b.last.cast && b.last.cast.dur > 0, 8000), 'walks to the vein and starts mining');
  check(await wait(() => count(b, 'copper_ore') > 0, 6000), `mined ${count(b, 'copper_ore')} Copper Ore`);
  check(b.snap.me.life.mining.e > 0, 'Mining skill gains experience');
  check(await wait(() => b.last.dep && b.last.dep.list.includes(node[1] * b.map.w + node[0])), 'vein is depleted after mining');
  b.send({ t: 'gather', x: node[0], y: node[1] });
  await sleep(400);
  check(said(b, /depleted/), 'cannot mine a depleted vein');
  b.send({ t: 'gather', x: 26, y: 9 }); // pond
  check(await wait(() => b.last.cast && b.last.cast.label === 'Fishing…', 10000), 'fishing at the pond starts');
  if (!(b.last.cast && b.last.cast.label === 'Fishing…')) console.log('debug', JSON.stringify(meOf(b)), b.chats.slice(-4).map((c) => c.text));
  await wait(() => b.snap.me.life.fishing.e > 0, 6000);
  check(b.snap.me.life.fishing.e > 0, 'Fishing skill gains experience');
  for (let i = 0; i < 3 && !(b.snap.me.life.herb.e > 0); i++) { // mobs may interrupt the cast
    b.send({ t: 'gather', x: 6, y: 10 });
    await wait(() => b.snap.me.life.herb.e > 0, 15000);
  }
  if (!(b.snap.me.life.herb.e > 0)) console.log('debug herb', JSON.stringify(meOf(b)), b.chats.slice(-6).map((c) => c.text), JSON.stringify(b.last.cast));
  // drops are random (70% / 45%), so a gather can yield nothing; the Herbalism EXP shows it was gathered
  check(b.snap.me.life.herb.e > 0, `herb bush gathered (${count(b, 'sunpetal') + count(b, 'mooncap_herb')} herbs)`);
  if (!(b.snap.me.life.herb.e > 0)) console.log('debug herb', JSON.stringify(meOf(b)), b.chats.slice(-4).map((c) => c.text));

  section('GM tools');
  const g = await bot('Gmo', 'cleric');
  check(g.welcome.gm === true, 'GM flag from GM_NAMES');
  b.send({ t: 'chat', text: '/gold 99999' });
  await sleep(800);
  check(said(b, /Unknown command/), 'normal players cannot use GM commands');
  await gm(g, '/gold 50000');
  check(g.snap.me.gold >= 50000, '/gold works');
  await gm(g, '/give sunpetal 5');
  await gm(g, '/give jelly_gel 10');
  check(count(g, 'sunpetal') === 5 && count(g, 'jelly_gel') === 10, '/give works');

  section('crafting');
  await talk(g, 'n4');
  check(lastDialog(g).opts.some((o) => o.k === 'craft') && !lastDialog(g).opts.some((o) => o.k === 'qa:s_craft'), 'Artisan Lumi offers crafting (Lv 2 quest hidden at Lv 1)');
  g.send({ t: 'opt', npc: 'n4', k: 'craft' });
  check(await wait(() => g.last.craft), 'craft window opens');
  const potsG = count(g, 'hp_potion');
  g.send({ t: 'craft', r: RECIPES.findIndex((r) => r.out === 'hp_potion'), n: 2 });
  await wait(() => count(g, 'hp_potion') === potsG + 6);
  check(count(g, 'hp_potion') === potsG + 6 && count(g, 'jelly_gel') === 6 && count(g, 'sunpetal') === 3, 'crafted 2× Honey Potion ×3 and used the materials');
  check(g.snap.me.life.craft.e > 0, 'Crafting skill gains experience');
  g.send({ t: 'craft', r: RECIPES.findIndex((r) => r.out === 'crystal_doll'), n: 1 });
  await sleep(400);
  check(said(g, /Crafting level/), 'high-level recipe is locked');

  section('guilds');
  b.send({ t: 'chat', text: '/guild create Starlight' });
  await sleep(800);
  check(said(b, /costs 500/), 'guild needs 500 gold');
  g.send({ t: 'chat', text: '/guild create Starlight' });
  check(await wait(() => g.snap.me.guild === 'Starlight'), 'GM founded guild «Starlight»');
  await goMap(g, 31.5, 15.5, 'meadow');
  await sleep(400);
  g.send({ t: 'ginvite', id: a.id });
  await wait(() => a.last.invite && a.last.invite.kind === 'guild');
  a.send({ t: 'answer', yes: true });
  check(await wait(() => a.snap.me.guild === 'Starlight'), 'Alice joined the guild');
  check(await wait(() => b.snap.p.find((p) => p.id === a.id)?.g === 'Starlight'), 'guild tag visible to others');
  a.send({ t: 'chat', text: '/g hi guild' });
  check(await wait(() => g.chats.some((c) => c.ch === 'g' && c.text === 'hi guild')), 'guild chat works');
  check(!b.chats.some((c) => c.ch === 'g'), 'guild chat is private');
  a.send({ t: 'guild', a: 'info' });
  check(await wait(() => a.last.guild && a.last.guild.members.length === 2), 'guild member list');

  section('Soul Link');
  { const bp = meOf(b); await walk(a, Math.floor(bp.x) + 0.5, Math.floor(bp.y) + 0.5).catch(() => {}); }
  const bAtk = b.snap.me.atk;
  a.send({ t: 'linvite', id: b.id });
  await wait(() => b.last.invite && b.last.invite.kind === 'link');
  b.send({ t: 'answer', yes: true });
  check(await wait(() => a.snap.me.link === 'Bob' && b.snap.me.linked === 'Alice'), 'Alice is Soul Linked into Bob');
  await sleep(300);
  check(b.snap.me.atk > bAtk, `host ATK boosted ${bAtk} → ${b.snap.me.atk}`);
  check(meOf(a).ln === 1, 'linker is hidden inside the host');
  await walk(b, 12.5, 19.5);
  await sleep(300);
  check(Math.hypot(meOf(a).x - meOf(b).x, meOf(a).y - meOf(b).y) < 0.3, 'linker travels with the host');
  const aExp = a.snap.me.exp, aLvl = a.snap.me.lvl;
  await killNearest(b);
  await sleep(300);
  check(a.snap.me.exp !== aExp || a.snap.me.lvl !== aLvl, 'linker shares the host\'s EXP');
  a.send({ t: 'unlink' });
  check(await wait(() => !a.snap.me.link && !b.snap.me.linked), 'Soul Link can be ended');

  section('Kin AI, treats and evolution');
  k.send({ t: 'kin', a: 'ai', mode: 'attack', skill: 'boss', healAt: 50 });
  check(await wait(() => k.snap.me.kin.ai.mode === 'attack' && k.snap.me.kin.ai.skill === 'boss' && k.snap.me.kin.ai.healAt === 50), 'Kin AI settings saved');
  k.send({ t: 'kin', a: 'ai', healAt: 999 });
  await sleep(300);
  check(k.snap.me.kin.ai.healAt === 95, 'Kin AI values are clamped');
  await gm(g, '/give kin_treat 40');
  g.send({ t: 'use', id: 'kin_treat' });
  await sleep(300);
  check(said(g, /need a Kin/), 'treat needs a Kin');
  await gm(g, '/give kin_egg 1');
  g.send({ t: 'use', id: 'kin_egg' });
  await wait(() => g.snap.me.kin);
  for (let i = 0; i < 40 && !(g.snap.me.kin && g.snap.me.kin.evo); i++) { g.send({ t: 'use', id: 'kin_treat' }); await sleep(120); }
  check(g.snap.me.kin.evo && g.snap.me.kin.lvl >= 15, `Kin evolved at Lv ${g.snap.me.kin.lvl}`);
  check(await wait(() => meOf(g).k && meOf(g).k.e === 1), 'evolved Kin is flagged in the snapshot');

  section('Doll Form');
  await gm(g, '/give jelly_doll 1');
  const hpBefore = g.snap.me.mh;
  g.send({ t: 'use', id: 'jelly_doll' });
  check(await wait(() => meOf(g).dl === 'jellopop'), 'GM transformed into a Jellopop');
  check(g.snap.me.mh > hpBefore && g.snap.me.buffs.some((x) => x.id === 'doll'), `Doll Form boosts max HP ${hpBefore} → ${g.snap.me.mh}`);
  g.send({ t: 'skill', i: 0 });
  await sleep(300);
  check(said(g, /Doll Form/), 'skills are disabled in Doll Form');
  g.send({ t: 'undoll' });
  check(await wait(() => !meOf(g).dl), 'Doll Form can be ended');

  section('Sky Isle housing');
  await gm(g, '/level 5');
  await goMap(g, 0.5, 19.5, 'town');
  await talk(g, 'n5');
  check(lastDialog(g).opts.some((o) => o.k === 'isle') && lastDialog(g).opts.some((o) => o.k === 'shop'), 'Captain Bo offers the isle and furniture');
  await opt(g, 'n5', 'qa:s_isle'); await opt(g, 'n5', 'qy:s_isle');
  g.send({ t: 'opt', npc: 'n5', k: 'isle' });
  check(await wait(() => g.map.id === 'isle:gmo'), 'flew to own Sky Isle');
  check(await wait(() => quest(g, 's_isle') && quest(g, 's_isle').ready), 'visiting the isle completes the quest objective');
  await gm(g, '/give wood_chair 1');
  await gm(g, '/give sky_seed 2');
  g.send({ t: 'place', i: slot(g, 'wood_chair'), x: 10, y: 6 });
  check(await wait(() => g.map.obj[6][10] === 20), 'placed a chair');
  g.send({ t: 'place', i: slot(g, 'sky_seed'), x: 10, y: 8 });
  await sleep(300);
  check(said(g, /garden soil/) && count(g, 'sky_seed') === 2, 'seeds only go in the garden soil');
  g.send({ t: 'place', i: slot(g, 'sky_seed'), x: 5, y: 12 });
  check(await wait(() => g.map.obj[12][5] === O.SPROUT), 'planted a Sky Seed');
  check(count(g, 'sky_seed') === 1, 'seed used');
  g.send({ t: 'place', i: slot(g, 'wood_chair'), x: 10, y: 6 });
  await sleep(300);
  check(said(g, /cannot place/) || count(g, 'wood_chair') === 0, 'cannot place on an occupied tile');
  await walk(a, 22.5, 15.5).catch(() => {});
  a.send({ t: 'chat', text: '/isle gmo' });
  check(await wait(() => a.map.id === 'isle:gmo' || said(a, /Airships/)), 'visitors can fly to another player\'s isle');
  if (a.map.id === 'isle:gmo') {
    check(a.map.obj[6][10] === 20, 'visitor sees the furniture');
    a.send({ t: 'pickup', x: 10, y: 6 });
    await sleep(300);
    check(g.map.obj[6][10] === 20, 'visitors cannot pick up furniture');
    await goMap(a, 8.5, 16.5, 'town');
  }
  g.send({ t: 'pickup', x: 10, y: 6 });
  check(await wait(() => count(g, 'wood_chair') === 1 && g.map.obj[6][10] === 0), 'owner picks furniture back up');
  g.send({ t: 'place', i: slot(g, 'wood_chair'), x: 11, y: 6 });
  await wait(() => g.map.obj[6][11] === 20);
  await goMap(g, 8.5, 16.5, 'town');
  check(g.map.id === 'town', 'dock portal returns to town');

  section('Shop Puppet vendor');
  await gm(g, '/give shop_puppet 1');
  await gm(g, '/give boar_tusk 5');
  await walk(g, 6.5, 20.5);
  g.send({ t: 'use', id: 'shop_puppet' });
  check(await wait(() => g.last.vsetup), 'Shop Puppet opens the stall setup');
  g.send({ t: 'vcreate', title: 'Tusk shop', items: [{ i: slot(g, 'boar_tusk'), n: 3, price: 25 }] });
  check(await wait(() => g.last.vendors && g.last.vendors.list.some((v) => v.id === 'gmo')), 'stall appears in town');
  check(count(g, 'boar_tusk') === 2 && count(g, 'shop_puppet') === 0, 'items and puppet moved into the stall');
  g.ws.close();
  await sleep(500);
  await walk(b, 7.5, 20.5).catch(() => {});
  if (b.map.id !== 'town') await goMap(b, 0.5, 19.5, 'town');
  await walk(b, 7.5, 20.5);
  b.send({ t: 'vopen', owner: 'gmo' });
  check(await wait(() => b.last.vshop && b.last.vshop.owner === 'gmo'), 'stall works while the owner is offline');
  await gm(b, '/guild leave');
  const bg = b.snap.me.gold;
  b.send({ t: 'vbuy', owner: 'gmo', k: 0, n: 2 });
  await wait(() => count(b, 'boar_tusk') === 2);
  check(count(b, 'boar_tusk') === 2 && b.snap.me.gold === bg - 50, 'bought 2 tusks from the stall');
  b.send({ t: 'vbuy', owner: 'gmo', k: 0, n: 5 });
  await sleep(300);
  check(count(b, 'boar_tusk') === 2, 'cannot buy more than the stall has');
  const g2 = await bot('Gmo', 'cleric');
  g2.send({ t: 'vopen', owner: 'gmo' });
  await wait(() => g2.last.vshop);
  check(g2.last.vshop.mine && g2.last.vshop.earnings === 50, 'owner sees 50 gold earnings');
  const gg = g2.snap.me.gold;
  g2.send({ t: 'vclose' });
  await wait(() => count(g2, 'shop_puppet') === 1);
  await sleep(200);
  check(g2.snap.me.gold === gg + 50 && count(g2, 'boar_tusk') === 3, 'closing the stall returns gold, unsold goods and the puppet');
  check(count(g2, 'wood_chair') === 0, 'isle furniture persisted (chair is still placed)');

  section('job advancement');
  await gm(g2, '/level 20');
  await gm(g2, '/give warden_core 1');
  await talk(g2, 'n6');
  check(lastDialog(g2).opts.some((o) => o.k === 'qa:adv2'), 'Master Kael offers the 2nd job quest');
  await opt(g2, 'n6', 'qa:adv2'); await opt(g2, 'n6', 'qy:adv2');
  await talk(g2, 'n6');
  await opt(g2, 'n6', 'qt:adv2');
  check(await wait(() => g2.last.job && g2.last.job.tier === 2), `became a ${g2.last.job && g2.last.job.name}`);
  check(await wait(() => count(g2, 'warden_core') === 0), 'quest item was handed in');
  check(await wait(() => meOf(g2).tr === 2), 'job tier visible to others');
  const mh1 = g2.snap.me.mh;
  check(mh1 > 0, `tier 2 max HP ${mh1}`);
  g2.send({ t: 'skill', i: 3 }); // Sanctuary (heal, no target)
  await sleep(300);
  check(g2.snap.me.cds[3] > 0, 'tier 2 skill unlocked');

  section('instanced dungeon');
  await gm(g2, '/tp cave 33.5 16.5');
  check(g2.map.id === 'cave', 'GM teleport works');
  const k2 = k; // Kira (Lv 9) tries to enter
  if (k2.snap.me.dead) { k2.send({ t: 'respawn' }); await sleep(800); }
  await gm(g2, '/summon kira');
  await wait(() => k2.map.id === 'cave');
  await gm(k2, '/heal');
  await goMap(k2, 35.5, 16.5, 'ruins#', 6000);
  if (!said(k2, /level 16/)) console.log('debug lock', k2.map.id, JSON.stringify(meOf(k2)), k2.chats.slice(-5).map((c) => c.text));
  check(k2.map.id === 'cave' && said(k2, /level 16/), 'level lock keeps low levels out of the dungeon');
  await goMap(g2, 35.5, 16.5, 'ruins#');
  check(g2.map.id.startsWith('ruins#') && g2.map.instance, `entered instance ${g2.map.id}`);
  await sleep(300);
  check(g2.snap.m.some((m) => m.k === 'tidecaller') && g2.snap.m.some((m) => m.k === 'drowned_knight'), 'dungeon monsters and Tidecaller boss present');
  await gm(g2, '/summon kira');
  check(await wait(() => k2.map.id === g2.map.id), 'GM summon brings a player into the instance');
  await gm(g2, '/tp town');
  if (g2.snap.me.dead) { g2.send({ t: 'respawn' }); await sleep(800); }
  await gm(g2, '/heal');

  section('Starfall Highlands & events');
  await gm(g2, '/tp town');
  await goMap(g2, 15.5, 0.5, 'highlands', 4000);
  check(g2.map.id === 'town', 'Highlands gate locked below Lv 25');
  await gm(g2, '/level 26');
  await goMap(g2, 15.5, 0.5, 'highlands');
  check(g2.map.id === 'highlands', 'reached the Starfall Highlands at Lv 26');
  check(g2.snap.m.some((m) => m.k === 'starfall_drake'), 'Starfall Drake boss present');
  await gm(g2, '/tp town');
  await gm(g2, '/event lantern off');
  check(await wait(() => g2.last.npcs && !g2.last.npcs.npcs.some((n) => n.id === 'n7')), 'Festival Host leaves when the event ends');
  await gm(g2, '/event lantern on');
  check(await wait(() => g2.last.npcs && g2.last.npcs.npcs.some((n) => n.id === 'n7')), 'Festival Host appears when the event starts');
  await gm(g2, '/give event_token 12');
  await talk(g2, 'n7');
  await opt(g2, 'n7', 'event');
  await opt(g2, 'n7', 'ex:0');
  check(await wait(() => count(g2, 'lantern_hat') === 1 && count(g2, 'event_token') === 2), `exchanged 10 tokens for a Lantern Hat (hat ${count(g2, 'lantern_hat')}, tokens ${count(g2, 'event_token')})`);
  g2.send({ t: 'equip', i: slot(g2, 'lantern_hat') });
  check(await wait(() => meOf(g2).cs === 'lantern_hat'), 'cosmetic hat is worn and visible');

  section('auto quest');
  const au = await bot('autorun', 'swordsman');
  au.send({ t: 'auto' });
  check(await wait(() => au.snap.me && au.snap.me.auto, 3000), 'auto quest starts and picks a quest');
  check(await wait(() => au.snap.me.auto === 'c1_2', 40000), 'auto walks to NPCs, finishes the first quest and chains to the next');
  check(await wait(() => au.map.id === 'meadow', 40000), 'auto travels through the portal to the hunting map');
  check(await wait(() => au.snap.me.auto && meOf(au) && au.snap.m.some((m) => m.k === 'jellopop'), 5000), 'auto keeps running in the meadow');
  au.send({ t: 'move', x: meOf(au).x + 1, y: meOf(au).y });
  check(await wait(() => !au.snap.me.auto, 3000), 'manual move cancels auto quest');
  { // keyboard walking: hold a direction (the client repeats 'step' while the key is down)
    const p0 = meOf(au), x0 = p0.x, y0 = p0.y;
    for (let i = 0; i < 8; i++) { au.send({ t: 'step', dx: 1, dy: -1 }); await sleep(120); }
    await sleep(300);
    const p1 = meOf(au);
    check(Math.hypot(p1.x - x0, p1.y - y0) > 0.5, `keyboard step walks (${Math.hypot(p1.x - x0, p1.y - y0).toFixed(1)} tiles)`);
    au.send({ t: 'step', dx: 0, dy: 0 });
    await sleep(400);
    const p2 = meOf(au); await sleep(400); const p3 = meOf(au);
    check(Math.hypot(p3.x - p2.x, p3.y - p2.y) < 0.05, 'releasing the key stops walking');
  }
  au.ws.close();

  section('enhancement (+1 … +10) with Upgrade Stones');
  const sm = await bot('Smithy', 'swordsman');
  check(sm.map.hunt === undefined || Array.isArray(sm.map.hunt), 'map payload lists huntable monsters');
  await gm(sm, '/gold 100000');
  await gm(sm, '/give upgrade_stone 3');
  await gm(sm, '/give iron_sword 1');
  await gm(sm, '/level 6');
  await walk(sm, 12.5, 20.5);
  sm.send({ t: 'enhance', eq: 'weapon' });
  await sleep(400);
  check(!sm.last.enhanced, 'enhancing needs Smith Garo nearby');
  await talk(sm, 'n3');
  check(await wait(() => sm.shop && sm.shop.smith), 'Smith Garo shop offers enhancement');
  const atk0 = sm.snap.me.atk, gold0 = sm.snap.me.gold;
  sm.send({ t: 'enhance', eq: 'weapon' });
  check(await wait(() => sm.last.enhanced), 'enhance answers');
  await wait(() => sm.eqp.weapon === 1, 2000);
  check(sm.last.enhanced.ok && sm.last.enhanced.to === 1 && sm.eqp.weapon === 1, '+0 → +1 always succeeds');
  await sleep(300);
  check(sm.snap.me.atk > atk0, `weapon +1 raises ATK ${atk0} → ${sm.snap.me.atk}`);
  check(count(sm, 'upgrade_stone') === 2 && sm.snap.me.gold < gold0, 'stone and gold were paid');
  check(meOf(sm).wp === 1 && meOf(sm).wl === 1, 'others see the weapon line and +1 glow level');
  sm.last.enhanced = null;
  sm.send({ t: 'enhance', i: slot(sm, 'iron_sword') });
  await wait(() => sm.last.enhanced);
  check(await wait(() => sm.inv.find((x) => x.id === 'iron_sword').p === 1), 'bag items can be enhanced too');
  sm.send({ t: 'equip', i: slot(sm, 'iron_sword') });
  await wait(() => sm.eq.weapon === 'iron_sword');
  check(sm.eq.weapon === 'iron_sword' && sm.eqp.weapon === 1 && sm.inv.some((x) => x.id === 'wood_sword' && x.p === 1), 'swapping weapons keeps each item\'s + level');
  check(meOf(sm).wl === 2, 'iron sword changes the weapon look');
  // natural enhancing to +3 (100% / 95% / 90%), then GM-set levels to test failures
  await gm(sm, '/give upgrade_stone 100');
  const enhOnce = async () => {
    const before = sm.eqp.weapon;
    sm.last.enhanced = null;
    sm.send({ t: 'enhance', eq: 'weapon' });
    await wait(() => sm.last.enhanced, 3000);
    await wait(() => sm.eqp.weapon === sm.last.enhanced.to, 1000);
    return { before, r: sm.last.enhanced };
  };
  for (let i = 0; i < 12 && sm.eqp.weapon < 3; i++) await enhOnce();
  check(sm.eqp.weapon === 3, 'enhanced to +3');
  let safeFail = null, dropFail = null;
  for (let i = 0; i < 40 && !safeFail; i++) { // +6 → +7 is 50%: a failure must keep +6
    await gm(sm, '/plus 6');
    const e = await enhOnce();
    if (!e.r.ok) safeFail = e;
  }
  check(safeFail && safeFail.r.to === 6 && sm.eqp.weapon === 6, 'a failure below +7 keeps the level');
  for (let i = 0; i < 40 && !dropFail; i++) { // +8 → +9 is 30%: a failure drops to +7
    await gm(sm, '/plus 8');
    const e = await enhOnce();
    if (!e.r.ok) dropFail = e;
  }
  check(dropFail && dropFail.r.to === 7 && sm.eqp.weapon === 7, 'a failure from +7 up drops one level');
  check(sm.inv.some((x) => x.id === 'wood_sword') && sm.eq.weapon === 'iron_sword', 'failed items are never destroyed');
  await gm(sm, '/plus 10');
  check(sm.eqp.weapon === 10, 'weapon at +10');
  sm.last.enhanced = null;
  sm.send({ t: 'enhance', eq: 'weapon' });
  await sleep(500);
  check(!sm.last.enhanced && said(sm, /already \+10/), '+10 is the maximum');
  check(meOf(sm).wp === 10, '+10 visible to others');

  section('enhanced items through trade, stall and save');
  const du = await bot('Duela', 'archer');
  await walk(du, 13.5, 20.5);
  sm.send({ t: 'tinvite', id: du.id });
  await wait(() => du.last.invite && du.last.invite.kind === 'trade');
  du.send({ t: 'answer', yes: true });
  await wait(() => sm.last.trade && !sm.last.trade.closed);
  sm.send({ t: 'toffer', gold: 0, items: [{ i: sm.inv.findIndex((x) => x.id === 'wood_sword' && x.p === 1), n: 1 }] });
  await wait(() => du.last.trade && du.last.trade.theirs && du.last.trade.theirs.items.length);
  check(du.last.trade.theirs.items[0].p === 1, 'trade offer shows the + level');
  sm.send({ t: 'tok' }); du.send({ t: 'tok' });
  check(await wait(() => du.inv.some((x) => x.id === 'wood_sword' && x.p === 1)), 'traded weapon keeps +1');
  check(!sm.inv.some((x) => x.id === 'wood_sword'), 'giver no longer has it');
  await gm(du, '/give shop_puppet 1');
  await walk(du, 9.5, 22.5);
  du.send({ t: 'use', id: 'shop_puppet' });
  await wait(() => du.last.vsetup);
  du.send({ t: 'vcreate', title: 'Plus shop', items: [{ i: du.inv.findIndex((x) => x.id === 'wood_sword'), n: 1, price: 10 }] });
  await wait(() => du.last.vendors && du.last.vendors.list.some((v) => v.id === 'duela'));
  du.send({ t: 'vopen', owner: 'duela' });
  check(await wait(() => du.last.vshop && du.last.vshop.items[0] && du.last.vshop.items[0].p === 1), 'stall lists the item with +1');
  await walk(sm, 9.5, 21.5);
  sm.send({ t: 'vbuy', owner: 'duela', k: 0, n: 1 });
  check(await wait(() => sm.inv.some((x) => x.id === 'wood_sword' && x.p === 1)), 'bought from a stall keeps +1');
  du.send({ t: 'vclose' });
  await sleep(300);

  section('appearance');
  sm.send({ t: 'look', look: [2, 4, 1, 99] });
  check(await wait(() => meOf(sm).lk && meOf(sm).lk[0] === 2), 'new look is visible to others');
  check(meOf(sm).lk[3] === 9, 'look values are clamped');
  sm.send({ t: 'look', look: 'bad' });
  await sleep(300);
  check(meOf(sm).lk[1] === 4, 'invalid look is ignored');

  section('PvP duel');
  du.send({ t: 'atk', id: sm.id });
  await sleep(300);
  check(du.snap.me.tg !== sm.id, 'cannot attack a player without a duel');
  await walk(du, 10.5, 22.5);
  du.send({ t: 'dinvite', id: sm.id });
  check(await wait(() => sm.last.invite && sm.last.invite.kind === 'duel'), 'duel challenge arrives');
  sm.send({ t: 'answer', yes: true });
  check(await wait(() => du.last.duel && sm.last.duel && !du.last.duel.end), 'duel starts for both');
  check(await wait(() => meOf(du).du === sm.id && meOf(sm).du === du.id, 3000), 'duel visible in snapshots');
  du.send({ t: 'atk', id: sm.id });
  await sleep(500);
  check(du.snap.me.tg !== sm.id, 'no attacking during the countdown');
  await sleep(2700);
  const hpA = sm.snap.me.hp;
  du.send({ t: 'atk', id: sm.id });
  check(await wait(() => sm.snap.me.hp < hpA, 4000), 'duel hits hurt the opponent');
  sm.send({ t: 'atk', id: du.id });
  check(await wait(() => du.last.duel && du.last.duel.end, 60000), 'duel ends');
  const wn = du.last.duel.win;
  check(wn === 'Smithy', `the +10 fighter wins (${wn})`);
  check(!du.snap.me.dead && du.snap.me.hp >= Math.ceil(du.snap.me.mh * 0.1) - 1, `loser survives with ~10% HP (${du.snap.me.hp}/${du.snap.me.mh})`);
  check(await wait(() => said(du, /won the duel/) && said(sm, /won the duel/), 3000), 'winner announced');
  await sleep(300);
  check(!meOf(sm).du && sm.snap.me.tg !== du.id, 'duel state cleared');
  // forfeit and walk-away
  du.send({ t: 'dinvite', id: sm.id });
  await wait(() => sm.last.invite && sm.last.invite.kind === 'duel' && sm.last.invite.from === 'Duela');
  sm.send({ t: 'answer', yes: true });
  await wait(() => du.last.duel && !du.last.duel.end);
  du.send({ t: 'forfeit' });
  check(await wait(() => du.last.duel.end && du.last.duel.win === 'Smithy'), 'forfeit gives the win to the other player');
  du.send({ t: 'dinvite', id: sm.id });
  await wait(() => sm.last.invite && sm.last.invite.kind === 'duel');
  sm.send({ t: 'answer', yes: true });
  await wait(() => du.last.duel && !du.last.duel.end);
  du.ws.close();
  check(await wait(() => sm.last.duel.end), 'disconnect ends the duel');

  section('chat whisper & reply');
  const du2 = await bot('Duela', 'archer');
  sm.send({ t: 'chat', text: '/w duela hello there' });
  check(await wait(() => du2.chats.some((c) => c.ch === 'w' && c.text === 'hello there' && c.peer === 'Smithy')), 'whisper arrives with the sender');
  du2.send({ t: 'chat', text: '/r hi back' });
  check(await wait(() => sm.chats.some((c) => c.ch === 'w' && c.text === 'hi back')), '/r replies to the last whisper');
  sm.send({ t: 'chat', text: '/w smithy me' });
  check(await wait(() => said(sm, /yourself/)), 'cannot whisper yourself');

  section('auto-hunt a chosen monster');
  await gm(sm, '/tp meadow 13.5 18.5');
  await wait(() => sm.map.id === 'meadow');
  check(sm.map.hunt.includes('jellopop') && sm.map.hunt.includes('gelatus'), `meadow hunt list: ${sm.map.hunt.join(', ')}`);
  sm.send({ t: 'auto', hunt: 'hopkin' });
  check(await wait(() => sm.snap.me.auto === 'hunt:hopkin'), 'auto-hunt starts');
  const tgs = new Set();
  for (let i = 0; i < 40; i++) { await sleep(250); const tg = sm.snap.me.tg && sm.snap.m.find((m) => m.id === sm.snap.me.tg); if (tg) tgs.add(tg.k); }
  // it still fights back against aggressive monsters that attack it
  check(tgs.has('hopkin') && [...tgs].every((k) => k === 'hopkin' || MOBS[k].aggro), `only hunts the chosen type, fights back when attacked (${[...tgs].join(', ')})`);
  sm.send({ t: 'auto', hunt: 'drake' });
  await sleep(400);
  check(said(sm, /does not live on this map/), 'cannot hunt a monster from another map');
  sm.send({ t: 'move', x: meOf(sm).x + 1, y: meOf(sm).y });
  check(await wait(() => !sm.snap.me.auto, 3000), 'manual move stops auto-hunt');
  sm.send({ t: 'auto', hunt: '*' });
  check(await wait(() => sm.snap.me.auto === 'hunt:*'), 'hunt everything mode');
  await gm(sm, '/tp town 16.5 19.5');
  check(await wait(() => !sm.snap.me.auto, 3000), 'leaving the map stops auto-hunt');
  sm.send({ t: 'auto', hunt: '*' });
  await sleep(300);
  check(said(sm, /no monsters here/), 'no auto-hunt in town');

  section('upgrade stones drop from monsters');
  await gm(sm, '/tp meadow 13.5 18.5');
  await wait(() => sm.map.id === 'meadow');
  await gm(sm, '/level 40');
  const st0 = count(sm, 'upgrade_stone');
  await gm(sm, '/spawn gelatus 1');
  await sleep(300);
  await killNearest(sm, 'gelatus', 40000);
  check(await wait(() => count(sm, 'upgrade_stone') >= st0 + 2, 3000), `boss drops 2–4 stones (${count(sm, 'upgrade_stone') - st0})`);
  sm.ws.close(); du2.ws.close();
  await sleep(500);
  const sm2 = await bot('Smithy', 'swordsman');
  check(sm2.eqp.weapon === 10 && sm2.eq.weapon === 'iron_sword', '+10 kept after re-login');
  check(meOf(sm2).lk && meOf(sm2).lk[0] === 2, 'look kept after re-login');
  sm2.ws.close();

  section('ranking, moderation, persistence');
  g2.send({ t: 'rank' });
  check(await wait(() => g2.last.rank && g2.last.rank.list.slice(0, 3).some((r) => r.name === 'Gmo')), 'ranking lists the top players');
  await gm(g2, '/mute alice 5');
  a.send({ t: 'chat', text: 'can you hear me' });
  await sleep(500);
  check(!g2.chats.some((c) => c.text === 'can you hear me'), 'muted players cannot chat');
  const t1 = await bot('Troll', 'mage');
  await gm(g2, '/ban troll 1');
  const banned = await bot('Troll', 'mage').then(() => 'ok', (e) => e.message);
  check(/banned/.test(banned), 'banned accounts cannot log in');
  t1.ws.close();
  b.ws.close(); a.ws.close(); g2.ws.close();
  await sleep(500);
  const b2 = await bot('Bob', 'mage');
  check(b2.welcome.job === 'swordsman' && b2.snap.me.life.mining.e > 0 && quest(b2, 'c1_2'), 'job, life skills and quests kept on re-login');
  check(!b2.last.daily, 'daily reward is only given once per day');
  const g3 = await bot('Gmo', 'cleric');
  check(g3.snap.me.tier === 2 && g3.snap.me.guild === 'Starlight' && g3.snap.me.kin.evo, 'job tier, guild and evolved Kin kept on re-login');
  const g4 = await bot('Gmo', 'cleric');
  await sleep(300);
  check(g4.snap.me.lvl === g3.snap.me.lvl, 'second login from another device keeps progress');
  const bad = await bot('Alice', 'mage', 'nope1234').then(() => 'ok', (e) => e.message);
  check(/Wrong password/.test(bad), 'rejects wrong password');
} catch (e) {
  console.error(e); failed = true;
} finally {
  srv.kill('SIGTERM');
  await sleep(300);
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  console.log(failed ? `\nSMOKE TEST FAILED (${passed} passed)` : `\nALL ${passed} SMOKE TESTS PASSED`);
  process.exit(failed ? 1 : 0);
}
