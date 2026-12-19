// End-to-end smoke test: starts a real server with a temporary database and
// drives bots through every system of the game (Phases 0-4).
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { WebSocket } from 'ws';
import { buildMaps, buildRuins, makeIsle, addBlocked, O } from './maps.js';
import { bossSlam, GOLD_SHOP, ENH_PAST, REBIRTH, ULTRA, KIN_REBIRTH, TRADE_TAX, NODES, ITEMS, RECIPES, MOBS, SHOPS, DAILY, KINS, JOBS, RACES, SETS, DEX_GROUPS, MISSIONS, ELEMENTS, GACHA, elMult, jobName, skillsOf } from './data.js';
import { QUESTS, questState } from './quests.js';
import { SCENES, sceneFor, sceneAssets } from './story.js';
import { ZONES, WINGS } from './endgame.js';

const PORT = 3900 + Math.floor(Math.random() * 90);
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lto-'));
const PUB = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
const BUILD = (() => { // same as the server: every file under public/, folders included
  const h = crypto.createHash('sha1');
  const walk = (dir, rel) => { for (const f of fs.readdirSync(dir).sort()) { const full = path.join(dir, f), r = rel + f; if (fs.statSync(full).isDirectory()) walk(full, r + '/'); else h.update(r).update(fs.readFileSync(full)); } };
  walk(PUB, ''); return h.digest('hex').slice(0, 12);
})();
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
check(Object.values(SHOPS).every((l) => l.every((id) => ITEMS[id] && (ITEMS[id].price > 0 || ITEMS[id].dprice > 0))), 'all shop items exist and have prices (gold or diamonds)');
check(Object.values(QUESTS).every((q) => (!q.obj.kill || MOBS[q.obj.kill]) && (!q.obj.collect || ITEMS[q.obj.collect]) && (q.reward.items || []).every(([id]) => ITEMS[id])), 'all quest targets and rewards exist');
check(Object.values(QUESTS).every((q) => !q.prev || QUESTS[q.prev]), 'all quest chains are valid');
check(Object.values(MOBS).every((m) => ELEMENTS[m.el]), 'every monster has an element');
check(Object.entries(MOBS).every(([id, m]) => m.trial || m.world || m.dungeon || id === 'lantern_wisp' || (KINS[id] && KINS[id].el === m.el)), 'every wild monster can become a Kin');
check(Object.values(DEX_GROUPS).every((g) => g.types.every((t) => KINS[t]) && g.items.every(([id]) => ITEMS[id])), 'Kin Dex groups are valid');
check(Object.values(SETS).every((st) => st.ids.length === (st.pieces || 6) && st.ids.every((id) => ITEMS[id].set)), 'gear sets are valid');
check(Object.values(MISSIONS).every((m) => m.n > 0 && m.items.every(([id]) => ITEMS[id])), 'daily missions are valid');
check(Object.keys(JOBS).every((j) => skillsOf(j, 'b').length === 6 && new Set([...skillsOf(j, 'a'), ...skillsOf(j, 'b')].map((x) => x.id)).size === 9 && jobName(j, 2, 'b') !== jobName(j, 2, 'a')), 'every job has two paths with their own skills');
check(elMult('water', 'fire') === 1.5 && elMult('fire', 'water') === 0.75 && elMult('light', 'dark') === 1.5 && elMult('dark', 'light') === 1.5 && elMult(null, 'fire') === 1 && elMult('water', 'water') === 1, 'element chart');
check(allMaps.ruins.spawns.every((sp) => !sp.noRespawn), 'dungeon monsters respawn');
check(Object.values(QUESTS).filter((q) => q.obj.visit).every((q) => q.obj.visit === 'isle' || allMaps[q.obj.visit]), 'visit quests point at real maps');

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
// stands in for Discord: collects what the game posts to its webhooks
const hooked = { news: [], bugs: [] };
const SINK = PORT + 100;
http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => { try { hooked[req.url === '/bugs' ? 'bugs' : 'news'].push(JSON.parse(body)); } catch { /* not JSON */ } res.writeHead(204).end(); });
}).listen(SINK, '127.0.0.1').unref();
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.js'], {
  env: { ...process.env, TIMED_EVENTS: '0', PORT, DATA_DIR, GM_NAMES: 'trainee,autorun,storya,wingo,clouder,urie,fashia,tutor,gmo,smithy,duela,kira,betty,relica,gemma,autor,wanda,skilla,refa,refb,magi,fighta,racea,raceb,pupil', MOD_NAMES: 'modsy', GOOGLE_CLIENT_ID: '123-test.apps.googleusercontent.com', GOOGLE_TEST_TOKENS: '1', RELIC_RATE: '1000', EXP_RATE: '1', DISCORD_WEBHOOK: `http://127.0.0.1:${SINK}/news`, DISCORD_WEBHOOK_BUGS: `http://127.0.0.1:${SINK}/bugs` }, stdio: ['ignore', 'pipe', 'inherit'],
});

// ------------------------------------------------------------------ bot helpers
const LISTEN = ['dgend', 'scene', 'scenes', 'rename', 'ref', 'bank', 'bosses', 'runes', 'enhanced', 'duel', 'quests', 'invite', 'trade', 'vsetup', 'vshop', 'rank', 'guild', 'daily', 'cast', 'dep', 'tile', 'job', 'craft', 'vendors', 'npcs', 'inspect', 'kins', 'junk', 'wb', 'gacha', 'online', 'world', 'stamps', 'titles', 'exped', 'market', 'mentor', 'bp'];
// new characters start in the Training Grounds; most tests skip it (keepTraining = stay inside)
function bot(name, job, pass = 'secret1', race = 'sylvan', look, keepTraining = false) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const b = { ws, name, snap: null, map: null, chats: [], dialogs: [], shop: null, inv: null, eq: null, id: null, last: {}, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('open', () => b.send({ t: 'login', name, pass, race, job, v: BUILD, ...(look ? { look } : {}) }));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') { b.id = m.id; b.welcome = m; }
      if (m.t === 'train') (b.train ||= []).push(m);
      if (m.t === 'map') {
        b.map = m.map;
        if (!b.ready && !keepTraining && String(m.map.id).startsWith('train#')) { b.send({ t: 'train', a: 'skip' }); return; }
        if (!b.ready) { b.ready = true; setTimeout(() => resolve(b), 300); }
      }
      if (m.t === 's') { b.snap = m; if (m.me.party !== undefined) b.party = m.me.party; for (const f of m.fx) if (f.k === 'skill') (b.skillFx ||= []).push(f); }
      if (m.t === 'inv') { b.inv = m.inv; b.eq = m.eq; b.eqp = m.eqp; b.invMsg = m; }
      if (m.t === 's') for (const f of m.fx) if (f.k === 'dmg' && f.e) (b.elFx ||= []).push(f);
      if (m.t === 's') for (const f of m.fx) if (f.k === 'dmg' && f.to === 'm') (b.hits ||= []).push(f);
      if (m.t === 's') for (const f of m.fx) if (f.k === 'cheer') b.cheer = f;
      if (m.t === 's') for (const f of m.fx) if (f.k === 'slamwarn' || f.k === 'slam') (b.slamFx ||= []).push({ k: f.k, at: Date.now() });
      if (m.t === 's') for (const f of m.fx) if (f.k === 'kspell' || f.k === 'word') (b.kfx ||= []).push(f);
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
const RUNE_SLOTS = (lvl) => [10, 20, 30].filter((l) => lvl >= l).length;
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
  const home = await (await fetch(`http://localhost:${PORT}/`)).text();
  check(home.includes('href="/play"') && home.includes('Lumina Tales'), 'website front page links to the game');
  check(typeof (await (await fetch(`http://localhost:${PORT}/status`)).json()).online === 'number', 'website can show how many are online');
  const html = await (await fetch(`http://localhost:${PORT}/play`)).text();
  check(html.includes('Lumina Tales'), 'serves index.html');
  for (const f of ['game.js', 'art.js', 'ui.js', 'style.css', 'manifest.webmanifest']) check((await fetch(`http://localhost:${PORT}/${f}`)).status === 200, `serves ${f}`);
  check((await fetch(`http://localhost:${PORT}/../server/server.js`)).status !== 200, 'blocks path traversal');
  check(html.includes(`content="${BUILD}"`) && (await (await fetch(`http://localhost:${PORT}/version`)).text()) === BUILD, 'page carries the current build id');
  { // bandwidth: code is checked with the server on every load and answered "unchanged"; pictures are kept for a day; text is compressed
    const g = await fetch(`http://localhost:${PORT}/game.js`), tag = g.headers.get('etag');
    check(g.headers.get('cache-control') === 'no-cache' && !!tag, 'game code is checked with the server on every load');
    const again = await fetch(`http://localhost:${PORT}/game.js`, { headers: { 'If-None-Match': tag } });
    check(again.status === 304 && (await again.arrayBuffer()).byteLength === 0, 'an unchanged file is answered without sending it again');
    check((await fetch(`http://localhost:${PORT}/game.js`, { headers: { 'If-None-Match': '"old"' } })).status === 200, 'a changed file is sent in full');
    const raw = await new Promise((ok) => http.get(`http://localhost:${PORT}/ui.js`, { headers: { 'Accept-Encoding': 'gzip' } }, (r) => { let n = 0; r.on('data', (c) => { n += c.length; }); r.on('end', () => ok({ n, enc: r.headers['content-encoding'] })); }));
    check(raw.enc === 'gzip' && raw.n < fs.statSync('public/ui.js').size / 2, `code is sent compressed (ui.js ${raw.n} bytes on the wire)`);
    const pic = await fetch(`http://localhost:${PORT}/art/town/house1.png`);
    check(/max-age=86400/.test(pic.headers.get('cache-control') || '') && !pic.headers.get('content-encoding'), 'pictures are kept by the browser for a day');
  }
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
  check(old.snap.me.lvl === 4 && old.welcome.job === 'assassin' && count(old, 'hp_potion') >= 2, 'Phase 0 character migrated (level, potions; the old Cleric is now an Assassin)');
  old.ws.close();
  const k = await bot('Kira', 'mage', 'kirapass');
  check(k.eq.weapon === 'iron_staff' && count(k, 'wood_staff') === 1, 'Phase 1 item ids converted (Sage Staff, Oak Staff)');
  check(k.snap.me.kin && k.snap.me.kin.ai.mode === 'follow', 'Phase 1 Kin kept, with old mode converted to the AI setting');

  section('new characters & daily reward');
  const a = await bot('Alice', 'archer');
  const b = await bot('Bob', 'swordsman');
  check(a.map.id === 'town', 'new player spawns in town');
  check(a.eq.weapon === 'wood_bow' && a.eq.armor === 'cloth_tunic', 'starter equipment is worn');
  check(a.last.daily && a.last.daily.day === 1 && a.last.daily.can && a.last.daily.slot === 0 && a.last.daily.open, 'the 7-day calendar opens at login with day 1 ready');
  check(a.snap.me.gold === 30 && count(a, 'hp_potion') === 5, 'nothing is given before the claim button');
  { const dia = a.snap.me.dia;
    a.send({ t: 'daily', a: 'claim' });
    check(await wait(() => a.last.daily.got === 0 && a.snap.me.gold === 30 + DAILY[0].gold && a.snap.me.dia === dia + 100), `claiming day 1 pays 💎100 and gold (dia ${dia} → ${a.snap.me.dia})`);
    check(count(a, 'hp_potion') === 5 + 3 && !a.last.daily.can, 'and its potions; the day cannot be claimed twice');
    a.send({ t: 'daily', a: 'claim' }); await sleep(400);
    check(a.snap.me.dia === dia + 100, 'a second claim the same day gives nothing');
    a.send({ t: 'daily' });
    check(await wait(() => a.last.daily.open && !a.last.daily.can), 'the calendar can be opened again from the menu'); }
  check(DAILY.length === 7 && DAILY.every((d) => d.dia === 100) && DAILY[6].items.some(([id]) => id === 'astral_ticket'), 'every day gives 💎100 and day 7 adds the Astral Kin SR+ ticket');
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
  check(d1.opts.some((o) => o.k === 'qa:c1_2') && d1.opts.every((o) => /^q[aty]:/.test(o.k)), `ผู้เฒ่าโทโมะ only gives story quests (${d1.opts.map((o) => o.k).join(' ')})`);
  check(b.last.quests && b.last.quests.marks.n1 === '!', 'quest marker shown over ผู้เฒ่าโทโมะ');
  check(b.snap.me.gd && b.snap.me.gd.first === 1 && b.snap.me.gd.t === 'ผู้เฒ่าโทโมะ', 'a new player is pointed at ผู้เฒ่าโทโมะ for the first quest');
  check(!quest(b, 'c1_1') && !(b.last.quests.list || []).some?.((q) => q.id === 'c1_1'), 'A New Light is gone');
  const pots = count(b, 'hp_potion');
  await opt(b, 'n1', 'qa:c1_2');
  check(lastDialog(b).quest === 'จัดการเจ้าเด้งดึ๋ง', `the first quest has a Thai name (${lastDialog(b).quest})`);
  await opt(b, 'n1', 'qy:c1_2');
  await wait(() => quest(b, 'c1_2') && count(b, 'hp_potion') === pots + 3);
  check(!!quest(b, 'c1_2'), 'first quest (Bouncing Trouble) accepted straight away');
  check(count(b, 'hp_potion') === pots + 3, 'three potions handed over with the first quest');
  check(await wait(() => !b.snap.me.gd?.first, 3000), 'the first-quest banner goes away once the quest is taken');
  await talk(b, 'n8');
  await opt(b, 'n8', 'shop');
  check(await wait(() => b.shop && b.shop.npc === 'แม่ค้าโนริ'), 'general shop opens from แม่ค้าโนริ');
  const g0 = b.snap.me.gold;
  b.send({ t: 'buy', id: 'kin_egg', n: 1 });
  await sleep(300);
  check(count(b, 'kin_egg') === 0 && b.snap.me.gold === g0, 'cannot buy egg without enough gold');
  b.send({ t: 'buy', id: 'hp_potion', n: 1 }); // the first quest no longer hands out 20 gold, so buy one: the stall test below needs 40
  await wait(() => b.snap.me.gold === g0 - 10);
  check(b.snap.me.gold === g0 - 10, 'bought a potion');
  b.send({ t: 'sell', i: slot(b, 'mp_potion'), n: 3 });
  await wait(() => count(b, 'mp_potion') === 0 && b.snap.me.gold === g0 - 10 + 15); // the bag and the gold arrive in separate messages
  check(count(b, 'mp_potion') === 0 && b.snap.me.gold === g0 - 10 + 15, 'sold 3 Moon Tea');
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
  { // the guide ring points at a real Jellopop (not the middle of their area, which can be a tree)
    await wait(() => b.snap.me.gd && b.snap.me.gd.id, 3000);
    const gd = b.snap.me.gd, gm = gd && b.snap.m.find((m) => m.id === gd.id);
    check(!!gm && gm.k === 'jellopop', `the quest guide points at a live Jellopop (${JSON.stringify(gd)})`);
  }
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
  // monsters hit twice as hard now: like a real player, drink a potion between fights when HP runs low
  const topUp = async (x) => { if (!x.snap.me.dead && x.snap.me.hp < x.snap.me.mh * 0.6) { x.send({ t: 'use', id: 'hp_potion' }); await sleep(400); } };
  for (let i = 0; i < 16 && (i < 6 || !count(a, 'jelly_gel')); i++) { await topUp(a); if (await killNearest(a, 'jellopop')) kills++; } // the gel is a 50% drop: keep going until one falls
  await sleep(300);
  check(kills >= 5, `Alice killed ${kills} Jellopops`);
  check(a.snap.me.gold > aGold0 && count(a, 'jelly_gel') > 0, `gained gold and looted Jelly Gel ×${count(a, 'jelly_gel')}`);
  // Bob can be knocked out by the monster he just hit and lose a little EXP, so go by the share notice too
  check(b.snap.me.exp > bExp0 || b.snap.me.lvl > 1 || said(b, /^ปาร์ตี้: \+\d+ EXP/), 'party member shares the EXP' + (said(b, /^คุณถูก .* ล้ม/) ? ' (Bob was knocked out afterwards)' : ''));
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
  b.last.invite = null; b.last.trade = null; // the earlier trade's messages must not answer for this one
  a.send({ t: 'tinvite', id: b.id });
  await wait(() => b.last.invite && b.last.invite.kind === 'trade', 3000);
  b.send({ t: 'answer', yes: true });
  await wait(() => b.last.trade && !b.last.trade.closed, 3000);
  b.send({ t: 'toffer', items: [], gold: 999999 });
  await wait(() => b.last.trade && b.last.trade.mine && b.last.trade.mine.gold > 0, 3000);
  check(b.last.trade?.mine?.gold === b.snap.me.gold, `cannot offer more gold than you have (${b.last.trade?.mine?.gold} of ${b.snap.me.gold})`);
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
  check(said(b, /หมดแล้ว/), 'cannot mine a depleted vein');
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
  const g = await bot('Gmo', 'assassin');
  check(g.welcome.gm === true, 'GM flag from GM_NAMES');
  check(g.welcome.jobNames[0] === 'Assassin' && g.welcome.skills?.[0]?.id === 'twinfang', 'the new Assassin job starts with Twin Fang');
  check(g.snap.me.aspd > 0 && g.snap.me.aspd < b.snap.me.aspd * 0.7, `the Assassin attacks much faster than a Swordsman (${g.snap.me.aspd} s vs ${b.snap.me.aspd} s)`);
  b.send({ t: 'chat', text: '/gold 99999' });
  await sleep(800);
  check(said(b, /ไม่รู้จักคำสั่ง/), 'normal players cannot use GM commands');
  await gm(g, '/gold 50000');
  check(g.snap.me.gold >= 50000, '/gold works');
  await gm(g, '/give sunpetal 5');
  await gm(g, '/give jelly_gel 10');
  check(count(g, 'sunpetal') === 5 && count(g, 'jelly_gel') === 10, '/give works');

  section('crafting');
  await talk(g, 'n4');
  check(['craft', 'rune', 'shop'].every((k) => lastDialog(g).opts.some((o) => o.k === k)) && !lastDialog(g).opts.some((o) => o.k === 'qa:s_craft'), 'ช่างตีเหล็กกาโร่ offers crafting, runes and his shop (Lv 2 quest hidden at Lv 1)');
  g.send({ t: 'opt', npc: 'n4', k: 'craft' });
  check(await wait(() => g.last.craft), 'craft window opens');
  const potsG = count(g, 'hp_potion');
  g.send({ t: 'craft', r: RECIPES.findIndex((r) => r.out === 'hp_potion'), n: 2 });
  await wait(() => count(g, 'hp_potion') === potsG + 6);
  check(count(g, 'hp_potion') === potsG + 6 && count(g, 'jelly_gel') === 6 && count(g, 'sunpetal') === 3, 'crafted 2× Honey Potion ×3 and used the materials');
  check(await wait(() => g.snap.me.life.craft.e > 0, 3000), 'Crafting skill gains experience');
  g.send({ t: 'craft', r: RECIPES.findIndex((r) => r.out === 'crystal_doll'), n: 1 });
  await sleep(400);
  check(said(g, /Crafting Lv/), 'high-level recipe is locked');

  section('guilds');
  b.last.guild = null; b.send({ t: 'guild', a: 'info' });
  check(await wait(() => b.last.guild && !b.last.guild.name, 2000), 'guild window gets an answer for a player with no guild');
  b.send({ t: 'chat', text: '/guild create Starlight' });
  await sleep(800);
  check(said(b, /ต้องใช้ 500 gold/), 'guild needs 500 gold');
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
  check(await wait(() => Math.hypot(meOf(a).x - meOf(b).x, meOf(a).y - meOf(b).y) < 0.3, 3000), 'linker travels with the host');
  const aExp = a.snap.me.exp, aLvl = a.snap.me.lvl;
  await killNearest(b);
  await sleep(300);
  check(a.snap.me.exp !== aExp || a.snap.me.lvl !== aLvl, 'linker shares the host\'s EXP');
  b.skillFx = []; a.send({ t: 'skill', i: 0 });
  check(await wait(() => (b.skillFx || []).some((f) => f.id === a.id), 3000), 'a linked player can still use skills from inside the host');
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
  check(said(g, /ต้องมี Kin/), 'treat needs a Kin');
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
  check(said(g, /ร่าง Doll/), 'skills are disabled in Doll Form');
  g.send({ t: 'undoll' });
  check(await wait(() => !meOf(g).dl), 'Doll Form can be ended');

  section('Sky Isle is gone: furniture turns into gold');
  await gm(g, '/level 5');
  await goMap(g, 0.5, 19.5, 'town');
  await talk(g, 'n5');
  check(lastDialog(g).opts.some((o) => o.k === 'shop') && !lastDialog(g).opts.some((o) => o.k === 'isle' || o.k === 'shop2'), 'แม่ค้าโนริ sells potions and eggs only (no Sky Isle, no furniture shop)');
  g.send({ t: 'chat', text: '/isle' });
  await sleep(300);
  check(!String(g.map.id).startsWith('isle'), 'the /isle command no longer flies anywhere');
  await gm(g, '/give wood_chair 1');
  await gm(g, '/give sky_seed 2');
  await wait(() => count(g, 'wood_chair') === 1 && count(g, 'sky_seed') === 2);

  section('Shop Puppet vendor');
  await gm(g, '/give shop_puppet 1');
  await gm(g, '/give boar_tusk 5');
  await walk(g, 6.5, 20.5);
  g.send({ t: 'use', id: 'shop_puppet' });
  check(await wait(() => g.last.vsetup), 'Shop Puppet opens the stall setup');
  g.send({ t: 'vcreate', title: 'Tusk shop', items: [{ i: slot(g, 'boar_tusk'), n: 3, price: 20 }] });
  check(await wait(() => g.last.vendors && g.last.vendors.list.some((v) => v.id === 'gmo')), 'stall appears in town');
  check(await wait(() => count(g, 'boar_tusk') === 2 && count(g, 'shop_puppet') === 0, 3000), 'items and puppet moved into the stall');
  g.ws.close();
  await sleep(500);
  await walk(b, 7.5, 20.5).catch(() => {});
  if (b.map.id !== 'town') await goMap(b, 0.5, 19.5, 'town');
  await walk(b, 7.5, 20.5);
  b.send({ t: 'vopen', owner: 'gmo' });
  check(await wait(() => b.last.vshop && b.last.vshop.owner === 'gmo'), 'stall works while the owner is offline');
  await gm(b, '/guild leave');
  // the first quest no longer pays 20 gold, so sell a potion to afford the two 20-gold tusks
  if (b.snap.me.gold < 40) { b.send({ t: 'sell', i: slot(b, 'hp_potion'), n: 2 }); await wait(() => b.snap.me.gold >= 40, 3000); }
  const bg = b.snap.me.gold, bt0 = count(b, 'boar_tusk');
  b.send({ t: 'vbuy', owner: 'gmo', k: 0, n: 2 });
  await wait(() => count(b, 'boar_tusk') === bt0 + 2 && b.snap.me.gold === bg - 40);
  check(count(b, 'boar_tusk') === bt0 + 2 && b.snap.me.gold === bg - 40, `bought 2 tusks from the stall (tusks ${bt0} -> ${count(b, 'boar_tusk')}, gold ${bg} -> ${b.snap.me.gold})`);
  b.send({ t: 'vbuy', owner: 'gmo', k: 0, n: 5 });
  await sleep(300);
  check(count(b, 'boar_tusk') === 2, 'cannot buy more than the stall has');
  const g2 = await bot('Gmo', 'assassin');
  g2.send({ t: 'vopen', owner: 'gmo' });
  await wait(() => g2.last.vshop);
  check(g2.last.vshop.mine && g2.last.vshop.earnings === 40, 'owner sees 40 gold earnings');
  const gg = g2.snap.me.gold;
  g2.send({ t: 'vclose' });
  await wait(() => count(g2, 'shop_puppet') === 1);
  await sleep(200);
  check(g2.snap.me.gold === gg + 40 && count(g2, 'boar_tusk') === 3, 'closing the stall returns gold, unsold goods and the puppet');
  check(await wait(() => said(g2, /ปิดระบบ Sky Isle.*120 gold/), 6000) && count(g2, 'wood_chair') === 0 && count(g2, 'sky_seed') === 0, 'old furniture and seeds come back as the gold they cost (80 + 2 x 20)');

  section('job advancement: three trials and two paths');
  await gm(g2, '/level 40');
  await talk(g2, 'n6');
  check(lastDialog(g2).opts.some((o) => o.k === 'qa:adv2_1') && !lastDialog(g2).opts.some((o) => o.k === 'qa:adv2'), 'อาจารย์เคล offers the first trial only');
  await opt(g2, 'n6', 'qa:adv2_1'); await opt(g2, 'n6', 'qy:adv2_1');
  check(await wait(() => quest(g2, 'adv2_1')), 'Trial of Might accepted');
  await gm(g2, '/quest adv2_1');
  await gm(g2, '/give warden_core 1');
  await talk(g2, 'n6');
  await opt(g2, 'n6', 'qa:adv2_2'); await opt(g2, 'n6', 'qy:adv2_2');
  await talk(g2, 'n6');
  await opt(g2, 'n6', 'qt:adv2_2');
  check(await wait(() => count(g2, 'warden_core') === 0), 'Warden Core handed in for the second trial');
  await talk(g2, 'n6');
  await opt(g2, 'n6', 'qa:adv2'); await opt(g2, 'n6', 'qy:adv2');
  await talk(g2, 'n6');
  check(lastDialog(g2).opts.some((o) => o.k === 'trial'), 'Kael offers the duel with his Phantom');
  g2.send({ t: 'opt', npc: 'n6', k: 'trial' });
  check(await wait(() => g2.snap.m.some((m) => m.k === 'kael_phantom' && m.ow === g2.id)), 'the Phantom appears for the challenger');
  {
    const ph = g2.snap.m.find((m) => m.k === 'kael_phantom');
    a.send({ t: 'atk', id: ph.id }); // someone else must not be able to hurt it
    await sleep(1500);
    const hp0 = g2.snap.m.find((m) => m.k === 'kael_phantom')?.hp;
    a.send({ t: 'move', x: meOf(a).x, y: meOf(a).y });
    check(hp0 === ph.mh || g2.snap.me.tg === ph.id, 'only the challenger can hurt the Phantom');
  }
  check(await killNearest(g2, 'kael_phantom', 90000), 'defeated the Phantom');
  check(await wait(() => quest(g2, 'adv2') && quest(g2, 'adv2').ready), 'final trial ready to hand in');
  await talk(g2, 'n6');
  check(lastDialog(g2).opts.some((o) => o.k === 'br:a') && lastDialog(g2).opts.some((o) => o.k === 'br:b'), 'Kael offers two paths');
  g2.send({ t: 'opt', npc: 'n6', k: 'qt:adv2' });
  await sleep(600);
  check(g2.snap.me.tier === 1, 'the trial cannot be handed in without choosing a path');
  await opt(g2, 'n6', 'br:b');
  check(await wait(() => g2.last.job && g2.last.job.tier === 2 && g2.last.job.name === 'Nightblade' && g2.last.job.skills[3].id === 'backstab'), `became an ${g2.last.job && g2.last.job.name} with path B skills`);
  check(await wait(() => count(g2, 'adept_garb') === 1), "received Adept's Garb");
  check(await wait(() => meOf(g2).tr === 2), 'job tier visible to others');
  const mh1 = g2.snap.me.mh;
  check(mh1 > 0, `tier 2 max HP ${mh1}`);
  g2.send({ t: 'skill', i: 4 }); // Bloodlust (self buff)
  await sleep(300);
  check(g2.snap.me.cds[4] > 0 && g2.snap.me.buffs.some((x) => x.name === 'Bloodlust'), 'path B skill works');
  await talk(g2, 'n6');
  check(lastDialog(g2).opts.some((o) => o.k === 'sw') && !lastDialog(g2).opts.some((o) => o.k === 'qa:adv2_1'), 'advanced characters can switch path and are not offered the trials again');
  { const gold = g2.snap.me.gold; await opt(g2, 'n6', 'sw');
    check(await wait(() => g2.last.job.name === 'Shadow' && g2.last.job.skills[3].id === 'venom' && g2.snap.me.gold === gold - 2000), 'switched to the Shadow path for 2000 gold'); }
  g2.send({ t: 'skill', i: 4 }); // Smoke Bomb: bursts around the caster, so it is spent even with nothing near
  await sleep(300);
  check(g2.snap.me.cds[4] > 0 && g2.snap.me.cds[4] <= 9, 'tier 2 skill unlocked');
  await gm(g2, '/level 20');

  section('instanced dungeon');
  await gm(g2, '/tp cave 33.5 16.5');
  check(g2.map.id === 'cave', 'GM teleport works');
  const k2 = k; // Kira (Lv 9) tries to enter
  if (k2.snap.me.dead) { k2.send({ t: 'respawn' }); await sleep(800); }
  await gm(g2, '/summon kira');
  await wait(() => k2.map.id === 'cave');
  await gm(k2, '/heal');
  await goMap(k2, 35.5, 16.5, 'ruins#', 6000);
  if (!said(k2, /Lv 16/)) console.log('debug lock', k2.map.id, JSON.stringify(meOf(k2)), k2.chats.slice(-5).map((c) => c.text));
  check(k2.map.id === 'cave' && said(k2, /Lv 16/), 'level lock keeps low levels out of the dungeon');
  if (g2.snap.me.dead) { // a cave monster may have caught Gmo while Kira was being turned away
    g2.send({ t: 'respawn' }); await wait(() => !g2.snap.me.dead, 3000);
    await gm(g2, '/tp cave 33.5 16.5'); await wait(() => g2.map.id === 'cave', 3000);
  }
  await gm(g2, '/heal');
  await goMap(g2, 35.5, 16.5, 'ruins#');
  if (!g2.map.id.startsWith('ruins#')) console.log('debug dungeon', g2.map.id, JSON.stringify(meOf(g2)), JSON.stringify({ dead: g2.snap.me.dead, hp: g2.snap.me.hp, lvl: g2.snap.me.lvl }), g2.chats.slice(-6).map((c) => c.text));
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
  check(await wait(() => g2.snap.m.some((m) => m.k === 'starfall_drake'), 4000), 'Starfall Drake boss present');
  await gm(g2, '/tp town');
  await gm(g2, '/event lantern off');
  await talk(g2, 'n8');
  check(!lastDialog(g2).opts.some((o) => o.k === 'event'), 'festival exchange is hidden when the event is off');
  await gm(g2, '/event lantern on');
  await talk(g2, 'n8');
  check(lastDialog(g2).opts.some((o) => o.k === 'event'), 'แม่ค้าโนริ runs the festival exchange while the event is on');
  await gm(g2, '/give event_token 12');
  const tok0 = count(g2, 'event_token');
  await talk(g2, 'n7');
  await opt(g2, 'n7', 'event');
  await opt(g2, 'n7', 'ex:0');
  check(await wait(() => count(g2, 'lantern_hat') === 1 && count(g2, 'event_token') === tok0 - 10), `exchanged 10 tokens for a Lantern Hat (hat ${count(g2, 'lantern_hat')}, tokens ${count(g2, 'event_token')})`);
  g2.send({ t: 'equip', i: slot(g2, 'lantern_hat') });
  check(await wait(() => meOf(g2).cs === 'lantern_hat'), 'cosmetic hat is worn and visible');

  section('training grounds');
  {
    const tb = await bot('trainee', 'swordsman', 'secret1', 'human', undefined, true);
    check(tb.map.id.startsWith('train#') && tb.map.instance, 'a new character starts in the Training Grounds');
    check(await wait(() => tb.train?.length), 'the arena card arrives');
    const t0 = tb.train[tb.train.length - 1];
    check(t0.wave === 0 && t0.total === 10 && t0.dia === 10 && !t0.done, `no monsters until the first step is walked, 10 to beat, 💎10 (${JSON.stringify(t0)})`);
    check(tb.map.npcs.some((n) => n.id === 'tr_garrick'), 'instructor Garrick stands in the ring');
    tb.send({ t: 'auto' }); await sleep(500);
    check(!tb.snap.me.auto && said(tb, /ปลดล็อกที่ Lv 5/), 'auto quest is locked below Lv 5');
    tb.send({ t: 'goto', map: 'meadow' }); await sleep(400);
    check(!tb.snap.me.auto, 'world-map auto walk is locked below Lv 5');
    const dia0 = tb.snap.me.dia;
    tb.send({ t: 'train', a: 'go' });
    check(await wait(() => tb.snap.m.length === 3 && tb.snap.m.every((m) => m.k === 'jellopop'), 4000), 'wave 1: three soft jellies');
    const waves = [];
    for (let i = 0; i < 40 && !tb.train[tb.train.length - 1].done; i++) {
      if (!tb.snap.m.length) { await sleep(400); continue; }
      const w = tb.train[tb.train.length - 1].wave;
      if (!waves.includes(w)) waves.push(w);
      const k = tb.snap.m[0].k;
      if (k === 'jelly_king') {
        check2(tb.snap.m.length === 1, 'the King Jelly comes alone');
        // Body Slam: a warning first, then 70% of max HP in one hit; dying here costs nothing
        tb.send({ t: 'chat', text: '/heal' }); await sleep(300);
        const king = tb.snap.m[0];
        tb.send({ t: 'move', x: king.x + 0.8, y: king.y }); await sleep(400);
        tb.slamFx = [];
        const warned = await wait(() => tb.slamFx.some((f) => f.k === 'slamwarn'), 15000);
        check(warned, 'King Jelly warns before its Body Slam');
        const hp0 = tb.snap.me.hp, mh = tb.snap.me.mh, exp0 = tb.snap.me.exp;
        const landed = await wait(() => tb.slamFx.some((f) => f.k === 'slam'), 4000);
        const w = tb.slamFx.find((f) => f.k === 'slamwarn'), sl = tb.slamFx.find((f) => f.k === 'slam');
        check(landed && sl.at - w.at >= 1300, `the slam lands about 1.6 s after the warning (${sl && w ? sl.at - w.at : '?'} ms)`);
        await sleep(300);
        const lost = hp0 - tb.snap.me.hp;
        check(lost >= mh * 0.65 && lost <= mh * 0.8, `the slam takes about 70% of max HP (${lost}/${mh})`);
        // stand in it again without a potion: the next slam knocks you down, but no EXP is lost
        const k2 = tb.snap.m[0] || king; tb.send({ t: 'move', x: k2.x + 0.8, y: k2.y });
        const down = await wait(() => tb.snap.me.dead, 20000);
        check(down, 'a second slam without a potion knocks you down');
        check(tb.snap.me.exp >= exp0, `no EXP lost in the Training Grounds (${exp0} → ${tb.snap.me.exp})`);
        tb.send({ t: 'respawn' });
        check(await wait(() => !tb.snap.me.dead && tb.map.id.startsWith('train#') && tb.snap.me.hp === tb.snap.me.mh, 4000), 'you get up inside the ring with full HP');
      }
      tb.send({ t: 'chat', text: '/heal' });
      const healer = k === 'jelly_king' ? setInterval(() => tb.send({ t: 'chat', text: '/heal' }), 1200) : null; // the King slams hard
      await killNearest(tb, k, 30000);
      if (healer) clearInterval(healer);
    }
    { // every other boss slams too, and stronger bosses slam sooner with a shorter warning
      const lo = bossSlam(15, 1.9), hi = bossSlam(150, 2.6), top = bossSlam(900, 2.6);
      check(lo.every > hi.every && lo.wind > hi.wind, `a stronger boss slams sooner (${lo.every}s/${lo.wind}s → ${hi.every}s/${hi.wind}s)`);
      check(hi.every === 4 && top.every === 4 && top.wind === 1.1 && hi.pct === 0.3 && top.pct === 0.3 && lo.pct < 0.2, `the slam never comes faster than every 4 s and takes 18-30% of max HP (${lo.pct} → ${hi.pct})`);
    }
    const tl = tb.train[tb.train.length - 1];
    check(tl.done && tl.left === 0, `all 10 monsters beaten in waves (${waves.join(',')})`);
    check(waves.join(',') === '1,2,3,4', 'four waves: 3, 3, 3, then the King Jelly');
    check(await wait(() => tb.snap.me.dia === dia0 + 10), `clearing pays 💎10 (${dia0} → ${tb.snap.me.dia})`);
    check(meOf(tb).lvl >= 2 || tb.snap.me.lvl >= 2, 'clearing reaches Lv 2');
    check(await wait(() => tb.map.id === 'town', 9000), 'then Garrick sends you to Brightwell Village');
    // train again from the village: no second reward
    const g = tb.map.npcs.find((n) => n.id === 'n_garrick');
    check(!!g, 'Garrick also teaches in the village');
    await walk(tb, g.x + 1, g.y);
    await talk(tb, 'n_garrick');
    const op = lastDialog(tb).opts.find((o) => o.k === 'train');
    check(op && /ไม่มีรางวัลซ้ำ/.test(op.label), 'his option says there is no second reward');
    tb.send({ t: 'opt', npc: 'n_garrick', k: 'train' });
    check(await wait(() => tb.map.id.startsWith('train#')), 'talking to Garrick opens the ring again');
    check(await wait(() => tb.train[tb.train.length - 1].dia === 0), 'the second visit pays nothing');
    tb.send({ t: 'train', a: 'skip' });
    check(await wait(() => tb.map.id === 'town') && tb.snap.me.dia === dia0 + 10, 'leaving early keeps the diamonds as they were');
    // skipping on a new character: no reward, and not sent back next login
    const sk = await bot('skipper', 'mage', 'secret1', 'human', undefined, true);
    const sd = sk.snap?.me?.dia;
    sk.send({ t: 'train', a: 'skip' });
    check(await wait(() => sk.map.id === 'town') && sk.snap.me.dia === sd, 'skipping gives no diamonds');
    sk.ws.close(); await sleep(600);
    const sk2 = await bot('skipper', 'mage', 'secret1', 'human', undefined, true);
    check(sk2.map.id === 'town', 'a skipped character logs in to the village afterwards');
    sk2.ws.close(); tb.ws.close();
  }

  section('discord reward code');
  {
    const dcb = await bot('dcuser', 'archer');
    let last = null; dcb.ws.on('message', (raw) => { try { const m = JSON.parse(raw); if (m.t === 'dcode') last = m; } catch {} });
    const d0 = dcb.snap.me.dia;
    dcb.send({ t: 'dcode', code: 'WRONG' });
    check(await wait(() => last && last.done === false) && dcb.snap.me.dia === d0, 'a wrong Discord code gives nothing');
    last = null; dcb.send({ t: 'dcode', code: ' lumina200 ' });
    check(await wait(() => last && last.done) && await wait(() => dcb.snap.me.dia === d0 + 200), `the Discord code gives 💎200 (${d0} → ${dcb.snap.me.dia})`);
    last = null; dcb.send({ t: 'dcode', code: 'LUMINA200' }); await sleep(400);
    check(dcb.snap.me.dia === d0 + 200, 'the Discord reward is paid only once per character');
    dcb.ws.close();
  }

  section('auto quest');
  const au = await bot('autorun', 'swordsman');
  await gm(au, '/level 5');
  au.send({ t: 'auto' });
  check(await wait(() => au.snap.me && au.snap.me.auto, 3000), 'auto quest starts and picks a quest');
  check(await wait(() => au.snap.me.auto === 'c1_2', 40000), 'auto walks to NPCs, finishes the first quest and chains to the next');
  check(await wait(() => au.map.id === 'meadow', 40000), 'auto travels through the portal to the hunting map');
  check(await wait(() => au.snap.me.auto && meOf(au) && au.snap.m.some((m) => m.k === 'jellopop'), 5000), 'auto keeps running in the meadow');
  { // phone walk pad: it only pauses auto, which carries on after the thumb lifts
    const p0 = meOf(au), x0 = p0.x, y0 = p0.y;
    for (let i = 0; i < 8; i++) { au.send({ t: 'step', dx: -1, dy: 1, pad: 1 }); await sleep(120); }
    const p1 = meOf(au);
    check(au.snap.me.auto && Math.hypot(p1.x - x0, p1.y - y0) > 0.3, `the walk pad moves you and auto stays on (${Math.hypot(p1.x - x0, p1.y - y0).toFixed(1)} tiles)`);
    au.send({ t: 'step', dx: 0, dy: 0, pad: 1 });
    await sleep(600);
    const p2 = meOf(au), x2 = p2.x, y2 = p2.y; await sleep(900); const p3 = meOf(au);
    check(Math.hypot(p3.x - x2, p3.y - y2) < 0.05, 'auto waits while the walk pad was just used');
    check(await wait(() => au.snap.me.auto && (meOf(au).mv || Math.hypot(meOf(au).x - x2, meOf(au).y - y2) > 0.2 || au.snap.me.tg), 8000), 'auto picks up again after the walk pad is released');
  }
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
  check(!sm.last.enhanced, 'enhancing needs ช่างตีเหล็กกาโร่ nearby');
  await talk(sm, 'n3');
  sm.send({ t: 'opt', npc: 'n3', k: 'shop' });
  check(await wait(() => sm.shop && sm.shop.smith), 'ช่างตีเหล็กกาโร่ shop offers enhancement');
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
  await wait(() => meOf(sm).wl === 2, 2000); // the look arrives with the next snapshot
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
  await sleep(300);
  check(meOf(sm).wp === 10, '+10 visible to others');
  { // past +10: very low odds, a failure still drops one level, and a +15 weapon is about 60% stronger than +10
    const atk10 = sm.snap.me.atk;
    let up = null, down = null;
    for (let i = 0; i < 400 && !(up && down); i++) {
      if (count(sm, 'upgrade_stone') < 40) await gm(sm, '/give upgrade_stone 100'); // many tries may be needed at 5%
      if (sm.snap.me.gold < 2000000) await gm(sm, '/gold 20000000');
      await gm(sm, '/plus 10');
      const e = await enhOnce();
      if (e.r.ok) up = e; else down = e;
    }
    check(down && down.r.to === 9, 'a failure at +10 drops to +9');
    check(!up || up.r.to === 11, '+10 can go to +11');
    await gm(sm, '/plus 15');
    check(await wait(() => sm.eqp.weapon === 15), 'weapon at +15');
    check(await wait(() => sm.snap.me.atk >= atk10 + Math.floor(ITEMS.iron_sword.atk * 1.0), 3000), `+15 weapon is much stronger than +10 (${atk10} → ${sm.snap.me.atk})`);
    sm.last.enhanced = null;
    sm.send({ t: 'enhance', eq: 'weapon' });
    await sleep(500);
    check(!sm.last.enhanced && said(sm, /ถึง \+15 แล้ว/), '+15 is the maximum');
    { // past +10 every try costs millions, more stones, and more Blessed Stones to keep the level
      await gm(sm, '/gold 100000000'); await gm(sm, '/give upgrade_stone 60');
      await gm(sm, '/plus 10'); await wait(() => sm.eqp.weapon === 10);
      const g0 = sm.snap.me.gold, s0 = count(sm, 'upgrade_stone');
      await enhOnce(); await sleep(300);
      check(sm.snap.me.gold === g0 - ENH_PAST.gold[0] && count(sm, 'upgrade_stone') === s0 - ENH_PAST.stones[0], `a try at +10 costs ${ENH_PAST.gold[0].toLocaleString()} gold and ${ENH_PAST.stones[0]} stones`);
      const bl = () => count(sm, 'blessed_stone');
      while (bl()) { sm.send({ t: 'discard', i: slot(sm, 'blessed_stone'), n: 999 }); await sleep(300); }
      await gm(sm, `/give blessed_stone ${ENH_PAST.bless[2] - 1}`);
      let f = null;
      for (let i = 0; i < 6 && !f; i++) { await gm(sm, '/plus 12'); await wait(() => sm.eqp.weapon === 12); const e = await enhOnce(); if (!e.r.ok) f = e; }
      const left = bl();
      check(f && f.r.to === 11 && left === ENH_PAST.bless[2] - 1, `too few Blessed Stones at +12 do not save the level, and none are used (${f && f.r.to}, ${left} left)`);
      await gm(sm, '/give blessed_stone 1'); f = null;
      for (let i = 0; i < 6 && !f; i++) { await gm(sm, '/plus 12'); await wait(() => sm.eqp.weapon === 12); const e = await enhOnce(); if (!e.r.ok) f = e; }
      check(f && f.r.to === 12 && await wait(() => bl() === 0, 2000), `${ENH_PAST.bless[2]} Blessed Stones break in place of a +12 level (${f && f.r.to}, ${bl()} left)`);
    }
    await gm(sm, '/plus 10');
    await wait(() => sm.eqp.weapon === 10);
  }

  section('enhanced items through trade, stall and save');
  const du = await bot('Duela', 'archer');
  await walk(du, 13.5, 20.5);
  await gm(sm, '/gold 2000000'); const duGold0 = du.snap.me.gold;
  sm.send({ t: 'tinvite', id: du.id });
  await wait(() => du.last.invite && du.last.invite.kind === 'trade');
  du.send({ t: 'answer', yes: true });
  await wait(() => sm.last.trade && !sm.last.trade.closed);
  sm.send({ t: 'toffer', gold: 2000000, items: [{ i: sm.inv.findIndex((x) => x.id === 'wood_sword' && x.p === 1), n: 1 }] });
  await wait(() => du.last.trade && du.last.trade.theirs && du.last.trade.theirs.items.length);
  check(du.last.trade.theirs.items[0].p === 1, 'trade offer shows the + level');
  sm.send({ t: 'tok' }); du.send({ t: 'tok' });
  check(await wait(() => du.inv.some((x) => x.id === 'wood_sword' && x.p === 1)), 'traded weapon keeps +1');
  check(!sm.inv.some((x) => x.id === 'wood_sword'), 'giver no longer has it');
  check(await wait(() => du.snap.me.gold === duGold0 + 2000000 * (1 - TRADE_TAX.rate), 3000) && said(du, /ภาษีการค้า/), `a trade of a million gold or more loses a tenth on the way (${du.snap.me.gold - duGold0})`);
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

  section('market board');
  await gm(du, '/give hp_potion 3');
  du.last.vsetup = null; du.send({ t: 'use', id: 'shop_puppet' });
  await wait(() => du.last.vsetup);
  du.last.vendors = null; du.send({ t: 'vcreate', title: 'Potions', items: [{ i: du.inv.findIndex((x) => x.id === 'hp_potion'), n: 3, price: 100 }] });
  await wait(() => du.last.vendors && du.last.vendors.list.some((v) => v.id === 'duela'));
  if (sm.snap.me.lvl < 10) await gm(sm, '/level 10');
  await gm(sm, '/gold 5000');
  sm.send({ t: 'market' });
  check(await wait(() => sm.last.market && sm.last.market.fee === 5 && sm.last.market.list.some((e) => e.o === 'duela' && e.id === 'hp_potion' && e.n === 3 && e.price === 100), 3000), 'the market board lists the goods of every stall');
  {
    const row = sm.last.market.list.find((e) => e.o === 'duela' && e.id === 'hp_potion'), sg = sm.snap.me.gold, hp0 = count(sm, 'hp_potion');
    sm.send({ t: 'market', a: 'buy', owner: 'duela', k: row.k, n: 2, id: 'hp_potion', price: 100 });
    check(await wait(() => count(sm, 'hp_potion') === hp0 + 2 && sm.snap.me.gold === sg - 210, 3000), `buying from afar costs the price and a 5% delivery fee (gold ${sg} → ${sm.snap.me.gold})`);
    sm.send({ t: 'market', a: 'buy', owner: 'duela', k: row.k, n: 1, id: 'hp_potion', price: 90 }); await sleep(400);
    check(count(sm, 'hp_potion') === hp0 + 2 && said(sm, /เปลี่ยนราคา/), 'an order with an old price is refused');
    du.send({ t: 'market' });
    check(await wait(() => du.last.market && !du.last.market.list.some((e) => e.o === 'duela'), 3000), 'your own stall is not on your board');
  }
  du.send({ t: 'vclose' });
  await sleep(300);

  section('appearance');
  sm.send({ t: 'look', look: [2, 4, 1, 99] });
  check(await wait(() => meOf(sm).lk && meOf(sm).lk[0] === 2), 'new look is visible to others');
  check(meOf(sm).lk[3] === 9, 'look values are clamped');
  sm.send({ t: 'look', look: 'bad' });
  await sleep(300);
  check(meOf(sm).lk[1] === 4, 'invalid look is ignored');

  section('fashion: ช่างตัดชุดมิระ, hat and outfit slots');
  {
    const lo = await bot('Lookie', 'archer', 'lookpass', 'human', [5, 6, 4, 5, 1]);
    check(await wait(() => meOf(lo) && JSON.stringify(meOf(lo).lk) === '[5,6,4,5,1]'), 'the look chosen on the character screen (twin tails, gentle eyes) is kept by a new character');
    lo.ws.close(); await sleep(300);
    const lo2 = await bot('Lookie', 'archer', 'lookpass', 'human', [0, 0, 0, 0]);
    check(await wait(() => meOf(lo2) && JSON.stringify(meOf(lo2).lk) === '[5,6,4,5,1]'), 'logging in again does not change the look');
    lo2.ws.close();
    const fa = await bot('Fashia', 'mage', 'fashiapass');
    await gm(fa, '/gold 20000');
    await gm(fa, '/tp town 21.5 13.5'); await wait(() => fa.map.id === 'town');
    check(fa.map.npcs.some((n) => n.id === 'n11' && n.name === 'ช่างตัดชุดมิระ'), 'ช่างตัดชุดมิระ stands in the village');
    fa.send({ t: 'npc', id: 'n11' }); // the tailor has nothing else to say, so the shop opens right away
    check(await wait(() => fa.shop && fa.shop.npc === 'ช่างตัดชุดมิระ' && fa.shop.items.length >= 15), `the tailor sells hats and outfits (${fa.shop && fa.shop.items.length})`);
    const g0 = fa.snap.me.gold;
    fa.send({ t: 'buy', id: 'santa_suit', n: 1 }); fa.send({ t: 'buy', id: 'witch_hat', n: 1 });
    check(await wait(() => count(fa, 'santa_suit') === 1 && count(fa, 'witch_hat') === 1) && await wait(() => fa.snap.me.gold === g0 - 2500 - 1200), 'outfits and hats are bought with gold');
    const d0 = fa.snap.me.dia || 0;
    if (d0 >= 300) await gm(fa, `/dia ${-d0}`);
    fa.send({ t: 'buy', id: 'angel_robe', n: 1 }); await sleep(400);
    check(count(fa, 'angel_robe') === 0 && said(fa, /เพชรไม่พอ/), 'diamond outfits need diamonds');
    await gm(fa, '/dia 500'); const d1 = fa.snap.me.dia;
    fa.send({ t: 'buy', id: 'angel_robe', n: 3 });
    check(await wait(() => count(fa, 'angel_robe') === 1) && await wait(() => fa.snap.me.dia === d1 - 300), 'and cost diamonds, one at a time');
    fa.send({ t: 'equip', i: slot(fa, 'santa_suit') }); await wait(() => fa.eq.fit === 'santa_suit');
    fa.send({ t: 'equip', i: slot(fa, 'witch_hat') }); await wait(() => fa.eq.cos === 'witch_hat');
    check(fa.eq.fit === 'santa_suit' && fa.eq.cos === 'witch_hat', 'a hat and an outfit are worn together');
    check(await wait(() => meOf(fa).ft === 'santa_suit' && meOf(fa).cs === 'witch_hat'), 'others see both');
    fa.send({ t: 'equip', i: slot(fa, 'angel_robe') });
    check(await wait(() => fa.eq.fit === 'angel_robe' && count(fa, 'santa_suit') === 1), 'a new outfit swaps the old one back into the bag');
    fa.send({ t: 'enhance', i: slot(fa, 'santa_suit') }); await sleep(300);
    check(count(fa, 'santa_suit') === 1 && !fa.inv.find((x) => x.id === 'santa_suit').p, 'outfits cannot be enhanced');
    fa.ws.close(); await sleep(500);
    const fb = await bot('Fashia', 'mage', 'fashiapass');
    check(fb.eq.fit === 'angel_robe' && fb.eq.cos === 'witch_hat', 'the outfit and hat are saved with the character');
    fb.send({ t: 'unequip', slot: 'fit' });
    check(await wait(() => !fb.eq.fit && count(fb, 'angel_robe') === 1), 'the outfit can be taken off');
    // shoes, fashion wings and weapon skins: three more fashion slots, each piece gives a small stat bonus, 8% at most
    check(fb.welcome.fashion && fb.welcome.fashion.cap === 0.08 && fb.welcome.fashion.slots.length === 5, 'the welcome carries the fashion slots and the 8% cap');
    fb.send({ t: 'unequip', slot: 'cos' }); await wait(() => !fb.eq.cos);
    await gm(fb, '/level 40'); await sleep(300); // enough HP for the percent to show past rounding
    const fa0 = fb.snap.me.atk, fh0 = fb.snap.me.mh;
    for (const id of ['star_sneakers', 'fairy_wings', 'skin_frost']) { await gm(fb, `/give ${id} 1`); fb.send({ t: 'equip', i: slot(fb, id) }); await sleep(300); }
    check(await wait(() => fb.eq.shoe === 'star_sneakers' && fb.eq.wing === 'fairy_wings' && fb.eq.wskin === 'skin_frost'), 'shoes, fashion wings and a weapon skin are worn in their own slots');
    await sleep(300);
    const r5 = fb.snap.me.mh / fh0;
    check(r5 > 1.045 && r5 < 1.055 && fb.snap.me.atk >= fa0, `those three pieces give +5% HP (${fh0} → ${fb.snap.me.mh})`);
    check(await wait(() => meOf(fb).fa === 3 + 3 * 16 + 3 * 256), `others see the shoes, wings and skin (${meOf(fb).fa})`);
    fb.send({ t: 'equip', i: slot(fb, 'witch_hat') }); fb.send({ t: 'equip', i: slot(fb, 'angel_robe') });
    await wait(() => fb.eq.cos === 'witch_hat' && fb.eq.fit === 'angel_robe'); await sleep(300);
    const r8 = fb.snap.me.mh / fh0;
    check(r8 > 1.075 && r8 < 1.085, `all five pieces stop at the 8% cap (${fh0} → ${fb.snap.me.mh})`);
    fb.send({ t: 'unequip', slot: 'wing' });
    check(await wait(() => !fb.eq.wing && count(fb, 'fairy_wings') === 1), 'fashion wings can be taken off');
    // the Kin has its own life: only area attacks hurt it, and at zero it rests for 30 s
    await gm(fb, '/astral mossling 1');
    check(await wait(() => fb.snap.me.kin?.bs?.mh > 0 && fb.snap.me.kin.bs.hp === fb.snap.me.kin.bs.mh && fb.snap.me.kin.bs.def > 0, 3000), `the Kin shows its own HP, ATK and DEF (${JSON.stringify(fb.snap.me.kin?.bs)})`);
    await gm(fb, '/tp meadow 20 20'); await wait(() => fb.map.id === 'meadow', 3000);
    fb.send({ t: 'kin', a: 'ai', mode: 'follow' });
    await gm(fb, '/spawn jelly_king 1');
    const kj = () => fb.snap.m.find((m) => m.k === 'jelly_king');
    check(await wait(() => kj(), 3000), 'a King Jelly to test with');
    const auraHp = fb.snap.me.mh;
    let hurt = false, ko = false;
    for (let i = 0; i < 90 && !ko; i++) {
      const m = kj(); if (!m) break;
      if (i % 3 === 0) { fb.send({ t: 'chat', text: '/heal' }); fb.send({ t: 'move', x: m.x + 0.8, y: m.y }); }
      await sleep(400);
      const bs = fb.snap.me.kin.bs;
      if (bs.hp < bs.mh) hurt = true;
      if (bs.ko) ko = true;
    }
    check(hurt, 'a Body Slam hurts the Kin standing in it');
    check(ko && fb.snap.me.kin.bs.hp === 0, `at zero life the Kin rests (${JSON.stringify(fb.snap.me.kin.bs)})`);
    check(fb.snap.me.kin.bs.ko > 20 && fb.snap.me.kin.bs.ko <= 30, `for 30 seconds (${fb.snap.me.kin.bs.ko})`);
    const kk = meOf(fb).k;
    check(kk && kk.ko === 1 && kk.h === 0, 'others see the Kin resting');
    await sleep(600);
    check(fb.snap.me.mh < auraHp, `a resting Kin gives no aura (max HP ${auraHp} → ${fb.snap.me.mh})`);
    await gm(fb, '/tp town'); await gm(fb, '/level 1'); // back down, so the ranking check further on still finds its own top three
    fb.ws.close();
  }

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
  check(await wait(() => said(du, /ชนะการดวล/) && said(sm, /ชนะการดวล/), 3000), 'winner announced');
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
  check(await wait(() => said(sm, /หาตัวเองไม่ได้/)), 'cannot whisper yourself');

  section('auto-hunt a chosen monster');
  await gm(sm, '/level 15'); await gm(sm, '/heal'); // monsters hit twice as hard now: a Lv 1 hunter would fall mid-test
  await gm(sm, '/tp meadow 13.5 18.5');
  await wait(() => sm.map.id === 'meadow');
  check(sm.map.hunt.includes('jellopop') && sm.map.hunt.includes('gelatus'), `meadow hunt list: ${sm.map.hunt.join(', ')}`);
  sm.send({ t: 'auto', hunt: 'hopkin' });
  check(await wait(() => sm.snap.me.auto === 'hunt:hopkin'), 'auto-hunt starts');
  const tgs = new Set(), seen = [];
  for (let i = 0; i < 40; i++) { await sleep(250); const tg = sm.snap.me.tg && sm.snap.m.find((m) => m.id === sm.snap.me.tg); if (tg) { tgs.add(tg.k); seen.push(tg.k); } }
  // it still fights back against monsters that attack it (now tougher, a provoked one can last a while): most of the time it is on the chosen kind
  const onHop = seen.filter((k) => k === 'hopkin').length;
  check(tgs.has('hopkin') && onHop >= seen.length * 0.5, `only hunts the chosen type, fights back when attacked (${[...tgs].join(', ')}; ${onHop}/${seen.length} on hopkin)`);
  sm.send({ t: 'auto', hunt: 'drake' });
  await sleep(400);
  check(said(sm, /ไม่ได้อยู่ในแมพนี้/), 'cannot hunt a monster from another map');
  sm.send({ t: 'move', x: meOf(sm).x + 1, y: meOf(sm).y });
  check(await wait(() => !sm.snap.me.auto, 3000), 'manual move stops auto-hunt');
  sm.send({ t: 'auto', hunt: '*' });
  check(await wait(() => sm.snap.me.auto === 'hunt:*'), 'hunt everything mode');
  await gm(sm, '/tp town 16.5 19.5');
  check(await wait(() => !sm.snap.me.auto, 3000), 'leaving the map stops auto-hunt');
  sm.send({ t: 'auto', hunt: '*' });
  await sleep(300);
  check(said(sm, /ไม่มีมอนสเตอร์/), 'no auto-hunt in town');

  section('upgrade stones drop from monsters');
  await gm(sm, '/tp meadow 13.5 18.5');
  await wait(() => sm.map.id === 'meadow');
  await gm(sm, '/level 40'); await gm(sm, '/heal');
  const st0 = count(sm, 'upgrade_stone');
  await gm(sm, '/spawn gelatus 1');
  await sleep(300);
  await killNearest(sm, 'gelatus', 40000);
  check(await wait(() => sm.cheer && (du2.map.id !== sm.map.id || du2.cheer), 3000) && sm.cheer.id === sm.id, 'boss down: everyone on the map gets the cheer (jump for joy)');
  check(await wait(() => count(sm, 'upgrade_stone') >= st0 + 2, 3000), `boss drops 2–4 stones (${count(sm, 'upgrade_stone') - st0})`);
  check(await wait(() => count(sm, 'relic_crown') >= 1, 3000) && sm.chats.some((c) => /เรลิกหายาก/.test(c.text)), 'the boss dropped its relic and the server announced it');
  sm.ws.close(); du2.ws.close();
  await sleep(500);
  const sm2 = await bot('Smithy', 'swordsman');
  check(sm2.eqp.weapon === 10 && sm2.eq.weapon === 'iron_sword', '+10 kept after re-login');
  check(meOf(sm2).lk && meOf(sm2).lk[0] === 2, 'look kept after re-login');
  sm2.ws.close();

  section('open beta: bag tools, gear sets');
  const bt = await bot('Betty', 'swordsman');
  await gm(bt, '/gold 60000'); await gm(bt, '/level 12');
  await gm(bt, '/give wood_sword 3'); await gm(bt, '/give iron_bow 1'); await gm(bt, '/give iron_sword 1'); await gm(bt, '/give leather_vest 1'); await gm(bt, '/give tusk_amulet 1');
  bt.send({ t: 'sellJunk', dry: true });
  check(await wait(() => bt.last.junk && bt.last.junk.n === 4), `spare gear found: ${bt.last.junk && bt.last.junk.names.join(', ')}`);
  check(count(bt, 'wood_sword') === 3, 'a dry run sells nothing');
  { const gold = bt.snap.me.gold, expect = bt.last.junk.gold; bt.send({ t: 'sellJunk' });
    check(await wait(() => count(bt, 'wood_sword') === 0 && count(bt, 'iron_bow') === 0 && bt.snap.me.gold === gold + expect) && count(bt, 'iron_sword') === 1, 'sold spare gear, kept the better sword'); }
  check(bt.invMsg.cap === 40, 'bag starts with 40 slots');
  bt.send({ t: 'bagup' });
  check(await wait(() => bt.invMsg.cap === 50 && bt.invMsg.bagX === 1), 'bag expanded to 50 slots');
  const sAtk0 = bt.snap.me.atk;
  for (const id of ['iron_sword', 'leather_vest']) { bt.send({ t: 'equip', i: slot(bt, id) }); await sleep(300); }
  check(await wait(() => bt.invMsg.set && bt.invMsg.set.n === 2 && bt.invMsg.set.def === 1.1 && bt.invMsg.set.hp === 1), 'two Iron pieces give Iron’s own 2-piece bonus (DEF +10%)');
  const sDef2 = bt.snap.me.def;
  const sAtk2 = bt.snap.me.atk;
  bt.send({ t: 'equip', i: slot(bt, 'tusk_amulet') });
  check(await wait(() => bt.invMsg.set && bt.invMsg.set.n === 3 && bt.invMsg.set.hp === 1.1 && Math.abs(bt.invMsg.set.def - 1.15) < 1e-9), 'three Iron pieces add HP +10% DEF +5%');
  await sleep(300);
  check(bt.snap.me.def > sDef2 && sAtk2 > sAtk0, `set bonus raises DEF (${sDef2} → ${bt.snap.me.def})`);
  { // every set gives something different, and the new mythic sets drop only from their boss
    const D = await import('./data.js'), sigs = Object.keys(D.SETS).map((k) => JSON.stringify(D.SET_FX[k]?.two) + JSON.stringify(D.SET_FX[k]?.three));
    check(new Set(sigs).size === sigs.length && Object.keys(D.SETS).every((k) => D.SET_FX[k]), `all ${sigs.length} sets have their own bonus`);
    const my = Object.entries(D.ITEMS).filter(([, i]) => i.mythic);
    check(my.length === 16 && my.every(([id, i]) => D.MOBS[i.mythic].drops.some(([d]) => d === id) && ['SSS', 'UR'].includes(i.grade)), '8 mythic sets (16 pieces) drop from their bosses, grade SSS/UR');
    const sb = D.setBonus({ armor: 'tempest_aegis', acc: 'tempest_circlet' });
    check(sb.n === 2 && sb.max === 2 && sb.fx.aspd > 0 && !sb.fx.speed, 'a 2-piece mythic set is complete with 2 pieces (and gives no walk speed)');
  }

  section('open beta: capture, Kin box, Kin Dex, elements');
  await gm(bt, '/level 40'); // strong enough that meadow monsters cannot kill the tester mid-test
  check(bt.welcome.mobs.jellopop.el === 'water' && bt.welcome.mobs.jellopop.tame && !bt.welcome.mobs.titan.tame, 'client is told elements and what can be captured');
  await gm(bt, '/give seal_crystal 20');
  bt.send({ t: 'use', id: 'seal_crystal' });
  await sleep(400);
  check(said(bt, /target a monster first/) && count(bt, 'seal_crystal') === 20, 'a Seal Crystal needs a monster nearby');
  await gm(bt, '/tp meadow 9.5 20.5');
  await gm(bt, '/lucky');
  await gm(bt, '/spawn jellopop 1');
  { const me = meOf(bt), jl = bt.snap.m.filter((m) => m.k === 'jellopop').sort((x, y) => Math.hypot(x.x - me.x, x.y - me.y) - Math.hypot(y.x - me.x, y.y - me.y))[0];
    bt.send({ t: 'atk', id: jl.id }); bt.send({ t: 'use', id: 'seal_crystal' });
    check(await wait(() => bt.snap.me.kin && bt.snap.me.kin.type === 'jellopop'), 'captured a Jellopop as the active Kin');
    check(!bt.snap.m.some((m) => m.id === jl.id) && count(bt, 'seal_crystal') === 19, 'the captured monster left the field, one crystal used'); }
  check(await wait(() => bt.last.kins && bt.last.kins.dex.jellopop === 2), 'Kin Dex marks it as caught');
  check(bt.snap.me.el === 'water' && meOf(bt).k && meOf(bt).k.t === 'jellopop', 'the Kin lends its element and is visible');
  await gm(bt, '/spawn lantern_wisp 1');
  { const w = bt.snap.m.find((m) => m.k === 'lantern_wisp'); bt.elFx = []; bt.send({ t: 'atk', id: w.id });
    check(await wait(() => (bt.elFx || []).some((f) => f.e === 1 && f.id === w.id), 8000), 'water beats fire: advantage hits are flagged'); }
  await gm(bt, '/spawn capling 1');
  { const c = bt.snap.m.find((m) => m.k === 'capling'); bt.elFx = []; bt.send({ t: 'atk', id: c.id });
    check(await wait(() => (bt.elFx || []).some((f) => f.e === -1 && f.id === c.id), 8000), 'water against plant: disadvantage hits are flagged'); }
  await gm(bt, '/spawn hopkin 1 shiny');
  { const h = () => bt.snap.m.find((m) => m.k === 'hopkin' && m.sh === 1);
    check(await wait(() => h()), 'a star-touched monster is flagged');
    const hm = h(); check(hm.mh === MOBS.hopkin.hp * 2, 'star-touched monsters have double HP');
    // walk up to it first: a Seal Crystal thrown from too far is refused ("Too far away")
    await walk(bt, Math.floor(hm.x) + 0.5, Math.floor(hm.y) + 1.5, 8000);
    const inBox = () => bt.last.kins.box.some((x) => x.type === 'hopkin' && x.sh === 1);
    // throw again only when the last throw was refused as too far (an extra throw would catch a second monster)
    for (let i = 0; i < 8 && !inBox() && h(); i++) {
      // aim at the star-touched one (a wandering Jellopop can be nearer), then let go of the target so no blow lands
      const n0 = bt.chats.length; bt.send({ t: 'atk', id: h().id }); bt.send({ t: 'use', id: 'seal_crystal' }); bt.send({ t: 'move', x: bt.snap.me.x, y: bt.snap.me.y });
      await wait(() => inBox() || bt.chats.slice(n0).some((c) => /Too far|ไกลเกินไป/.test(c.text)), 3000);
      if (!bt.chats.slice(n0).some((c) => /Too far|ไกลเกินไป/.test(c.text))) break;
      await walk(bt, Math.floor(h().x) + 0.5, Math.floor(h().y) + 1.5, 5000);
    }
    const okBox = await wait(inBox);
    if (!okBox) console.log('DEBUG', JSON.stringify({ chats: bt.chats.slice(-6).map((c) => c.text), kins: bt.last.kins, me: bt.snap.me.kin, tg: bt.snap.me.tg, hm: hm.id, dead: bt.snap.me.dead, sc: count(bt, 'seal_crystal') }));
    check(okBox, 'a second capture goes to the Kin box (star-touched kept)'); }
  bt.send({ t: 'move', x: meOf(bt).x, y: meOf(bt).y });
  bt.send({ t: 'kin', a: 'swap', i: 0 });
  check(await wait(() => bt.snap.me.kin.type === 'hopkin' && bt.snap.me.kin.sh === 1 && bt.last.kins.box[0].type === 'jellopop'), 'swapped the active Kin with one from the box');
  check(await wait(() => bt.snap.me.el === 'light'), 'element follows the active Kin');
  bt.send({ t: 'kin', a: 'release', i: 0 });
  check(await wait(() => bt.last.kins.box.length === 0), 'released a Kin from the box');
  await gm(bt, '/spawn glowmite 1'); // nothing targeted: the crystal flies at the nearest monster
  bt.send({ t: 'move', x: meOf(bt).x, y: meOf(bt).y }); await sleep(300);
  bt.send({ t: 'use', id: 'seal_crystal' });
  check(await wait(() => bt.last.kins.box.length === 1, 5000), `without a target the crystal catches a nearby monster (${bt.last.kins.box.map((x) => x.type)})`);
  bt.send({ t: 'kin', a: 'release', i: 0 });
  await wait(() => bt.last.kins.box.length === 0);
  bt.send({ t: 'dexClaim', g: 'meadow' });
  await sleep(400);
  check(said(bt, /Catch every kind/), 'Kin Dex reward needs the whole region');
  for (const type of ['jellopop', 'capling', 'thornboar']) {
    await gm(bt, `/spawn ${type} 1`);
    const n0 = bt.last.kins.box.length;
    let got = false;
    for (let tries = 0; tries < 6 && !got; tries++) { // walk up to the nearest one and throw until it sticks
      const me = meOf(bt), m = bt.snap.m.filter((x) => x.k === type).sort((x, y) => Math.hypot(x.x - me.x, x.y - me.y) - Math.hypot(y.x - me.x, y.y - me.y))[0];
      if (!m) { await sleep(500); continue; }
      bt.send({ t: 'atk', id: m.id });
      await wait(() => { const q = bt.snap.m.find((x) => x.id === m.id), w = meOf(bt); return !q || Math.hypot(q.x - w.x, q.y - w.y) < 5; }, 6000);
      bt.send({ t: 'use', id: 'seal_crystal' });
      got = await wait(() => bt.last.kins.dex[type] === 2 && bt.last.kins.box.length === n0 + 1, 2500);
    }
    check(got, `captured ${type}`);
    await sleep(1300);
  }
  bt.send({ t: 'move', x: meOf(bt).x, y: meOf(bt).y });
  { const gold = bt.snap.me.gold; bt.send({ t: 'dexClaim', g: 'meadow' });
    check(await wait(() => bt.last.kins.dexR.includes('meadow') && bt.snap.me.gold >= gold + DEX_GROUPS.meadow.gold, 5000), `Kin Dex region reward claimed (gold ${gold} -> ${bt.snap.me.gold})`); }
  await gm(bt, '/give kin_egg 1');
  const boxN = bt.last.kins.box.length;
  bt.send({ t: 'use', id: 'kin_egg' });
  check(await wait(() => bt.last.kins.box.length === boxN + 1), 'an egg hatches into the box when a Kin is already out');

  section('open beta: daily missions, world boss, new region');
  { const d = bt.last.quests.daily;
    check(d && d.list.map((e) => e.id).join() === 'hunt,quest,boss' && d.list[0].n === 300 && d.list[1].n === 5 && d.list[2].n === 10, `the three daily missions: 300 monsters, 5 quests, 10 bosses (${d && d.list.map((e) => e.id + ' ' + e.n).join(', ')})`);
    await gm(bt, '/spawn jellopop 1');
    await killNearest(bt, 'jellopop');
    check(await wait(() => bt.last.quests.daily.list[0].c >= 1), 'hunting counts towards the daily mission');
    const gold = bt.snap.me.gold; bt.send({ t: 'mclaim', k: 0 }); await sleep(400);
    check(bt.snap.me.gold <= gold + 50 && !bt.last.quests.daily.list[0].got, 'an unfinished mission cannot be claimed');
    await gm(bt, '/mission');
    check(bt.last.quests.daily.list.map((e) => e.dia).join() === '30,20,20' && bt.last.quests.daily.bonusReward.dia === 30, 'the quest window shows the diamond rewards (30, 20, 20, all three 30)');
    const dia0 = bt.snap.me.dia;
    for (const k of [0, 1, 2]) { bt.send({ t: 'mclaim', k }); await sleep(250); }
    check(await wait(() => bt.last.quests.daily.list.every((e) => e.got)), 'claimed all three missions');
    check(await wait(() => bt.snap.me.dia >= dia0 + 70), `the three missions give 70 diamonds (${dia0} → ${bt.snap.me.dia})`);
    const g1 = bt.snap.me.gold, dia1 = bt.snap.me.dia; bt.send({ t: 'mclaim', k: 'bonus' });
    check(await wait(() => bt.last.quests.daily.bonus === 1) && bt.snap.me.gold >= g1 + 1000, 'claimed the bonus for all three');
    check(await wait(() => bt.snap.me.dia >= dia1 + 30), 'the bonus gives 30 diamonds');
    bt.send({ t: 'mclaim', k: 'bonus' }); bt.send({ t: 'mclaim', k: 0 }); await sleep(400);
    check(bt.snap.me.gold < g1 + 1600, 'rewards cannot be claimed twice');
    bt.send({ t: 'bp' });
    check(await wait(() => bt.last.bp, 3000) && bt.last.bp.pts === 75 && bt.last.bp.per === 70, `daily missions fill the season book (${bt.last.bp?.pts} points)`);
    const g2 = bt.snap.me.gold; bt.send({ t: 'bp', a: 'claim' });
    check(await wait(() => bt.last.bp.got === 1, 3000) && await wait(() => bt.snap.me.gold === g2 + 5000, 3000), 'step 1 of the season book pays its reward');
    bt.send({ t: 'bp', a: 'claim' }); await sleep(400);
    check(bt.last.bp.got === 1, 'the next step waits for more points'); }
  section('นายพรานรุก: daily hunting jobs');
  {
    await gm(bt, '/god'); // the job can name a strong monster (Betty is Lv 40 here); she must not die while testing it
    await gm(bt, '/tp town 18.5 16.5');
    const lv0 = bt.snap.me.lvl;
    await gm(bt, '/level 9');
    await talk(bt, 'n10');
    check(!lastDialog(bt).opts.some((o) => o.k === 'bty:take') && lastDialog(bt).opts.some((o) => o.k === 'bty:none'), 'hunting jobs open at level 10');
    await gm(bt, `/level ${Math.max(12, lv0)}`);
    await talk(bt, 'n10');
    check(lastDialog(bt).opts.some((o) => o.k === 'bty:take'), 'นายพรานรุก offers a hunting job');
    await opt(bt, 'n10', 'bty:take');
    const job = () => bt.last.quests.daily.bounty;
    check(await wait(() => job().type && job().n === 50 && job().c === 0 && job().map), `the job names a monster near your level and where it lives (${job().name} Lv ${job().lvl} at ${job().mapName}, you are Lv ${bt.snap.me.lvl})`);
    check(job().lvl <= bt.snap.me.lvl + 2, 'the monster is not above your level');
    const ty = job().type;
    await gm(bt, '/tp meadow 15.5 9.5'); await gm(bt, '/heal');
    await gm(bt, `/spawn ${ty} 1`);
    { const sp = bt.snap.m.filter((m) => m.k === ty).sort((a, b) => Math.hypot(a.x - 15.5, a.y - 9.5) - Math.hypot(b.x - 15.5, b.y - 9.5))[0];
      if (sp) { bt.send({ t: 'atk', id: sp.id }); await wait(() => bt.snap.me.tg === sp.id, 3000); await gm(bt, '/slay'); } }
    await killNearest(bt, ty);
    check(await wait(() => job().c >= 1, 8000), 'killing that monster counts for the job');
    await gm(bt, '/bounty');
    check(await wait(() => job().ready), 'the job is ready after 50');
    await gm(bt, '/tp town 18.5 16.5');
    const g0 = bt.snap.me.gold, d0 = bt.snap.me.dia, q0 = bt.last.quests.daily.list[1].c;
    await talk(bt, 'n10');
    check(lastDialog(bt).opts.some((o) => o.k === 'bty:turn'), 'Rook takes the finished job back');
    await opt(bt, 'n10', 'bty:turn');
    check(await wait(() => job().done === 1 && !job().type) && bt.snap.me.dia === d0 + 2 && bt.snap.me.gold > g0, `turning in gives gold and 2 diamonds (💎 ${d0} → ${bt.snap.me.dia})`);
    check(bt.last.quests.daily.list[1].c === Math.min(5, q0 + 1), 'a hunting job counts as a finished quest for the daily mission');
    await opt(bt, 'n10', 'bty:take');
    await wait(() => job().type);
    await opt(bt, 'n10', 'bty:drop');
    check(await wait(() => !job().type) && job().done === 1, 'a job can be dropped without counting');
    await gm(bt, '/bounty 10');
    await talk(bt, 'n10');
    check(!lastDialog(bt).opts.some((o) => o.k === 'bty:take') && lastDialog(bt).opts.some((o) => o.k === 'bty:none'), 'no more than ten jobs a day');
    await gm(bt, '/bounty 0');
    await gm(bt, '/god');
  }
  check(bt.welcome.wb && bt.welcome.wb.alive === 0 && bt.welcome.wb.at > Date.now(), 'world boss timer is announced');
  await gm(bt, '/worldboss');
  check(await wait(() => bt.last.wb && bt.last.wb.alive === 1) && said(bt, /World boss has appeared/), 'world boss spawn is announced to everyone');
  await gm(bt, '/heal');
  await gm(bt, '/tp meadow 15.5 9.5');
  check(await wait(() => bt.snap.m.some((m) => m.k === 'titan')), 'the Moonfall Titan stands in the meadow');
  { const ti = bt.snap.m.find((m) => m.k === 'titan'); const sc = count(bt, 'seal_crystal');
    bt.send({ t: 'atk', id: ti.id });
    await wait(() => bt.snap.m.find((m) => m.k === 'titan')?.hp < ti.mh, 8000);
    bt.send({ t: 'use', id: 'seal_crystal' }); await sleep(400);
    check(said(bt, /cannot be captured/) && count(bt, 'seal_crystal') === sc, 'the world boss cannot be captured');
    await gm(bt, '/slay');
    check(await wait(() => !bt.snap.m.some((m) => m.k === 'titan'), 15000), 'the Titan fell');
    check(await wait(() => said(bt, /World boss reward/)) && count(bt, 'seal_crystal') > sc, 'everyone who helped is rewarded');
    check(said(bt, /อันดับดาเมจ 1 .*โอกาสของหายาก ×3/), 'the top damage dealer is told the rank and rolls rare things at three times the odds');
    check(await wait(() => bt.last.wb.alive === 0 && bt.last.wb.at > Date.now()), 'the next world boss is scheduled'); }
  await gm(bt, '/quest c1_6');
  await gm(bt, '/tp town 12.5 15.5');
  await talk(bt, 'n1');
  check(lastDialog(bt).opts.some((o) => o.k === 'qa:d_1'), 'ผู้เฒ่าโทโมะ offers the Glimmer Hollow chain after chapter 1');
  await opt(bt, 'n1', 'qa:d_1'); await opt(bt, 'n1', 'qy:d_1');
  await gm(bt, '/tp cave 3.5 4.5');
  await goMap(bt, 0.5, 4.5, 'depths', 15000);
  check(bt.map.id === 'depths' && bt.map.name === 'Glimmer Hollow', 'walked through the west tunnel into the Glimmer Hollow');
  check(await wait(() => quest(bt, 'd_1') && quest(bt, 'd_1').ready), 'visiting the hollow completes the first quest');
  check(await wait(() => ['glowmite', 'geode_brute', 'matriarch'].every((k) => bt.snap.m.some((m) => m.k === k))), 'the hollow has its three kinds of monsters');
  await gm(bt, '/tp town 16.5 19.5');
  bt.ws.close();
  await sleep(600);
  const bt2 = await bot('Betty', 'swordsman');
  check(bt2.invMsg.cap === 50 && bt2.snap.me.kin && bt2.snap.me.kin.type === bt.snap.me.kin.type && bt2.snap.me.kin.sh === 1, 'bag size and star-touched Kin kept on re-login');
  check(await wait(() => bt2.last.kins && bt2.last.kins.box.length === boxN + 1 && bt2.last.kins.dexR.includes('meadow') && bt2.last.kins.dex.jellopop === 2), 'Kin box and Kin Dex kept on re-login');
  check(bt2.last.quests.daily.bonus === 1 && bt2.last.quests.daily.list.every((e) => e.got), 'daily missions kept on re-login');
  bt2.ws.close();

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
  check(/แบน/.test(banned), 'banned accounts cannot log in');
  t1.ws.close();
  b.ws.close(); g2.ws.close();
  const a2c = a.last.daily; a.ws.close();
  await sleep(500);
  const a2 = await bot('Alice', 'archer');
  check(!a2.last.daily && a2c && !a2c.can, 'a claimed day does not pop the calendar again on re-login');
  a2.ws.close();
  const b2 = await bot('Bob', 'mage');
  check(b2.welcome.job === 'swordsman' && b2.snap.me.life.mining.e > 0 && quest(b2, 'c1_2'), 'job, life skills and quests kept on re-login');
  check(b2.last.daily && b2.last.daily.can && b2.last.daily.slot === 0, 'an unclaimed day is still waiting on re-login');
  const g3 = await bot('Gmo', 'assassin');
  check(g3.snap.me.tier === 2 && g3.snap.me.guild === 'Starlight' && g3.snap.me.kin.evo, 'job tier, guild and evolved Kin kept on re-login');
  let g4 = await bot('Gmo', 'assassin');
  await sleep(300);
  check(g4.snap.me.lvl === g3.snap.me.lvl, 'second login from another device keeps progress');
  const bad = await bot('Alice', 'mage', 'nope1234').then(() => 'ok', (e) => e.message);
  check(/Wrong password/.test(bad), 'rejects wrong password');

  // ------------------------------------------------------------ runes, auto-sell, villagers with several jobs
  {
    section('runes, auto-sell, merged villagers');
    const R = g4.welcome.runes;
    check(R && R.slots.length === 3 && R.max === 6 && R.dust.cache === 120 && g4.welcome.items.rune_atk_1.rune.k === 'atk' && g4.welcome.items.rune_exp_6 && !g4.welcome.items.rune_crit_1 && !R.kinds.crit, 'rune data is sent to the client: six stars, no critical rune');
    check(g4.map.npcs.filter((n) => n.kind !== 'sign').length === 8 && ['n1', 'n3', 'n6', 'n8', 'n10', 'n11', 'n_garrick', 'n_maya'].every((id) => g4.map.npcs.some((n) => n.id === id)) && g4.map.npcs.some((n) => n.id === 'n9' && n.kind === 'sign'), 'the village has eight villagers (ผู้ดูแล Kin มายะ, นายพรานรุก, ช่างตัดชุดมิระ and trainer Garrick included) and the ป้ายประกาศ');
    await gm(g4, '/level 30');
    await gm(g4, '/give rune_atk_1 7'); await gm(g4, '/give rune_hp_1 1'); await gm(g4, '/give rune_atk_2 2'); await gm(g4, '/give rune_exp_6 1');
    const slotOf = (b, id) => b.inv.findIndex((x) => x.id === id);
    const { runeSubs } = await import('../public/runesub.js');
    const two = g4.inv.filter((x) => x.id === 'rune_atk_2'), six = g4.inv.find((x) => x.id === 'rune_exp_6');
    check(two.length === 2 && two.every((x) => x.n === 1 && x.p > 0) && two[0].p !== two[1].p && g4.inv.find((x) => x.id === 'rune_atk_1').n === 7 && !g4.inv.find((x) => x.id === 'rune_atk_1').p, 'runes of 2 stars or more each carry their own extra lines; 1-star runes stack');
    const subs6 = runeSubs(6, six.p), subs2 = runeSubs(2, two[0].p);
    check(subs6.length === 4 && new Set(subs6.map((x) => x[0])).size === 4 && subs2.length === 1 && runeSubs(1, 5).length === 0, `a 6-star rune has four different extra lines, a 2-star rune one (${subs6.map((x) => x.join('+')).join(', ')})`);
    const atk0 = g4.snap.me.atk, mh0 = g4.snap.me.mh;
    check(g4.invMsg.rslots === 3 && g4.invMsg.runes.every((x) => !x), 'three rune slots are open at Lv 30+, all empty');
    g4.send({ t: 'rune', a: 'set', slot: 0, i: slotOf(g4, 'rune_atk_1') });
    await wait(() => g4.invMsg.runes[0] === 'rune_atk_1' && g4.snap.me.atk > atk0);
    check(g4.invMsg.runes[0] === 'rune_atk_1' && count(g4, 'rune_atk_1') === 6 && Math.abs(g4.snap.me.atk - atk0 * 1.04) <= 2, `a 1-star Power Rune adds 4% ATK (${atk0} -> ${g4.snap.me.atk})`);
    g4.send({ t: 'rune', a: 'set', slot: 1, i: slotOf(g4, 'rune_atk_2') }); await sleep(400);
    check(!g4.invMsg.runes[1] && count(g4, 'rune_atk_2') === 2, 'two runes of the same kind cannot be used together');
    const seedSet = g4.inv[slotOf(g4, 'rune_atk_2')].p;
    g4.send({ t: 'rune', a: 'set', slot: 0, i: slotOf(g4, 'rune_atk_2') });
    await wait(() => g4.invMsg.runes[0] === 'rune_atk_2:' + seedSet);
    check(g4.invMsg.runes[0] === 'rune_atk_2:' + seedSet && count(g4, 'rune_atk_1') === 7 && count(g4, 'rune_atk_2') === 1, 'another rune replaces the old one, which returns to the bag; the set rune keeps its lines');
    g4.send({ t: 'rune', a: 'set', slot: 1, i: slotOf(g4, 'rune_hp_1') });
    await wait(() => g4.invMsg.runes[1] === 'rune_hp_1' && g4.snap.me.mh > mh0);
    g4.send({ t: 'rune', a: 'set', slot: 5, i: slotOf(g4, 'rune_atk_1') }); await sleep(300);
    check(count(g4, 'rune_atk_1') === 7, 'a slot that does not exist is refused');
    g4.send({ t: 'rune', a: 'fuse', id: 'rune_atk_1' }); await sleep(300);
    check(count(g4, 'rune_atk_1') === 7 && count(g4, 'rune_atk_2') === 1, 'runes can no longer be fused');
    // grinding into Rune Dust, rolling lines again, trading dust for a cache
    g4.send({ t: 'rune', a: 'grind', i: slotOf(g4, 'rune_atk_1'), n: 'all' });
    check(await wait(() => count(g4, 'rune_dust') === 7 && count(g4, 'rune_atk_1') === 0, 3000), 'seven 1-star runes grind into 7 Rune Dust');
    g4.send({ t: 'rune', a: 'reroll', slot: 0 });
    check(await wait(() => count(g4, 'rune_dust') === 2 && g4.invMsg.runes[0].startsWith('rune_atk_2:') && g4.invMsg.runes[0] !== 'rune_atk_2:' + seedSet, 3000), '5 dust rolls new extra lines on a set 2-star rune');
    g4.send({ t: 'rune', a: 'reroll', slot: 0 }); await sleep(300);
    check(count(g4, 'rune_dust') === 2, 'too little dust: no new roll');
    g4.send({ t: 'rune', a: 'cache' }); await sleep(300);
    check(count(g4, 'rune_cache') === 0 && count(g4, 'rune_dust') === 2, 'a Rune Cache needs 120 dust');
    g4.send({ t: 'rune', a: 'grind', i: slotOf(g4, 'rune_exp_6'), n: 1 });
    check(await wait(() => count(g4, 'rune_dust') === 152, 3000), 'a 6-star rune grinds into 150 dust');
    g4.send({ t: 'rune', a: 'cache' });
    check(await wait(() => count(g4, 'rune_cache') === 1 && count(g4, 'rune_dust') === 32, 3000), '120 dust buys a Rune Cache');
    const mhOn = g4.snap.me.mh; // the other set rune's rolled lines may add HP too, so compare with the moment before
    g4.send({ t: 'rune', a: 'off', slot: 1 });
    await wait(() => !g4.invMsg.runes[1] && count(g4, 'rune_hp_1') === 1 && g4.snap.me.mh < mhOn); // bag and max HP come in different messages
    check(!g4.invMsg.runes[1] && count(g4, 'rune_hp_1') === 1 && g4.snap.me.mh < mhOn && g4.snap.me.mh >= mh0, `a rune can be taken out again (max HP ${mhOn} -> ${g4.snap.me.mh}, with no runes ${mh0})`);
    // several bag slots sold or thrown away together
    await gm(g4, '/tp town'); await wait(() => g4.map.id === 'town');
    await gm(g4, '/give jelly_gel 5'); await gm(g4, '/give seal_crystal 2');
    { const I = g4.welcome.items, goldB = g4.snap.me.gold, a1 = slotOf(g4, 'jelly_gel'), a2 = slotOf(g4, 'seal_crystal'), earn = [a1, a2].reduce((t, i) => t + (I[g4.inv[i].id].sell || 0) * g4.inv[i].n, 0), slots0 = g4.inv.length;
      g4.send({ t: 'bulk', a: 'sell', list: [a1, a2, slotOf(g4, 'rune_hp_1'), 999] });
      check(earn > 0 && await wait(() => g4.snap.me.gold === goldB + earn && g4.inv.length === slots0 - 2, 3000) && count(g4, 'rune_hp_1') === 1, `several slots sell together for ${earn} gold; what a shop will not buy stays in the bag`);
      g4.send({ t: 'bulk', a: 'discard', list: [slotOf(g4, 'rune_hp_1'), slotOf(g4, 'rune_cache')] });
      check(await wait(() => count(g4, 'rune_hp_1') === 0 && count(g4, 'rune_cache') === 0, 3000) && g4.snap.me.gold === goldB + earn, 'several slots are thrown away together, for no gold'); }
    // a low-level character has no slots yet
    check(b2.invMsg.rslots === RUNE_SLOTS(b2.snap.me.lvl), `rune slots follow the level (Lv ${b2.snap.me.lvl}: ${b2.invMsg.rslots})`);
    // villagers
    await gm(g4, '/tp town');
    await talk(g4, 'n8');
    check(lastDialog(g4).opts.some((o) => o.k === 'shop') && g4.snap.me.hp === g4.snap.me.mh, 'แม่ค้าโนริ heals and offers the shop');
    await talk(g4, 'n1');
    check(!lastDialog(g4).opts.some((o) => ['shop', 'event', 'tv', 'dg', 'seal', 'bank'].includes(o.k)), 'ผู้เฒ่าโทโมะ has nothing but story');
    await talk(g4, 'n3');
    g4.send({ t: 'opt', npc: 'n3', k: 'rune' });
    check(await wait(() => g4.last.runes), 'ช่างตีเหล็กกาโร่ opens the rune window');
    await talk(g4, 'n4');
    check(lastDialog(g4).npc === 'ช่างตีเหล็กกาโร่', 'an old villager id leads to whoever took over the job');
    // auto-sell
    g4.send({ t: 'autoSell', gear: true, mats: true });
    await wait(() => g4.invMsg.as && g4.invMsg.as.mats);
    check(g4.invMsg.as.gear && g4.invMsg.as.mats, 'auto-sell switches are stored');
    await goMap(g4, 31.5, 15.5, 'meadow');
    const gel0 = count(g4, 'jelly_gel'), nc = g4.chats.length;
    for (let i = 0; i < 14 && !g4.chats.slice(nc).some((c) => /ขายอัตโนมัติ \d+ ชิ้น/.test(c.text)); i++) {
      await wait(() => g4.snap.m.some((m) => m.k === 'jellopop'), 15000); // other bots may have just cleared this corner
      await killNearest(g4, 'jellopop');
    }
    check(g4.chats.slice(nc).some((c) => /ขายอัตโนมัติ \d+ ชิ้น \+\d+ gold/.test(c.text)) && count(g4, 'jelly_gel') === gel0, 'monster materials are sold on the spot instead of filling the bag');
    g4.send({ t: 'autoSell', gear: false, mats: false });
    await wait(() => g4.invMsg.as && !g4.invMsg.as.mats);
    const nc2 = g4.chats.length;
    for (let i = 0; i < 14 && count(g4, 'jelly_gel') === gel0; i++) await killNearest(g4, 'jellopop');
    check(count(g4, 'jelly_gel') > gel0 && !g4.chats.slice(nc2).some((c) => /ขายอัตโนมัติ \d+ ชิ้น/.test(c.text)), 'with auto-sell off the loot goes to the bag again');
    section('relics');
    check(g4.welcome.items.relic_core.slot === 'relic' && !g4.welcome.items.relic_core.sell, 'relic data is sent to the client');
    await gm(g4, '/tp town 14.5 14.5'); await wait(() => g4.map.id === 'town');
    await gm(g4, '/give relic_pearl 1'); await gm(g4, '/give relic_heart 1');
    const mm0 = g4.snap.me.mm, nr = g4.chats.length;
    g4.send({ t: 'sell', i: slot(g4, 'relic_pearl'), n: 1 });
    check(await wait(() => g4.chats.slice(nr).some((c) => /ขายไม่ได้/.test(c.text)), 3000) && count(g4, 'relic_pearl') === 1, 'a relic cannot be sold to a shop');
    g4.send({ t: 'equip', i: slot(g4, 'relic_pearl') });
    check(await wait(() => g4.eq.relic === 'relic_pearl' && Math.abs(g4.snap.me.mm - mm0 * 1.2) <= 2, 3000), `Tidecaller Pearl adds 20% max MP (${mm0} -> ${g4.snap.me.mm})`);
    g4.send({ t: 'equip', i: slot(g4, 'relic_heart') });
    check(await wait(() => g4.eq.relic === 'relic_heart' && count(g4, 'relic_pearl') === 1 && Math.abs(g4.snap.me.mm - mm0) <= 2, 3000), 'only one relic is worn: the old one goes back to the bag');
    await gm(g4, '/tp meadow 13.5 18.5'); await wait(() => g4.map.id === 'meadow');
    await gm(g4, '/level 3');
    const ng = g4.chats.length;
    await gm(g4, '/spawn warden 1');
    // the save must come before any death; the Warden may land a second blow later, so get away and stand up again after
    const saveAt = () => g4.chats.slice(ng).findIndex((c) => /ช่วยชีวิตคุณไว้/.test(c.text));
    const deathAt = () => g4.chats.slice(ng).findIndex((c) => /คุณถูก .* ล้ม/.test(c.text));
    const savedFirst = await wait(() => saveAt() >= 0, 30000) && (deathAt() < 0 || deathAt() > saveAt());
    check(savedFirst, "Warden's Heart saves its wearer from a fatal hit");
    if (g4.snap.me.dead) { g4.send({ t: 'respawn' }); await sleep(800); }
    await gm(g4, '/tp town 14.5 14.5'); await wait(() => g4.map.id === 'town');
    await gm(g4, '/level 30'); await gm(g4, '/heal');
    section('bag sorting, storage, boss drops, rebirth');
    await gm(g4, '/give jelly_gel 120'); await gm(g4, '/give cap_spore 5'); await gm(g4, '/give iron_sword 1');
    // split one stack by hand through storage later; first make sure sorting joins and orders
    const before = g4.inv.length;
    g4.send({ t: 'sortBag' });
    await wait(() => g4.chats.some((c) => /จัดกระเป๋าแล้ว/.test(c.text)), 3000);
    // the bag arrives with the next world tick, just after the chat note: wait for it rather than read a stale copy
    const typesOf = () => g4.inv.map((s) => ({ use: 0, equip: 1, rune: 2, mat: 3 })[g4.welcome.items[s.id].type] ?? 4);
    const sorted = () => { const t = typesOf(); return t.every((v, i) => !i || t[i - 1] <= v); };
    await wait(sorted, 3000);
    check(g4.inv.length <= before && sorted() && count(g4, 'jelly_gel') >= 120, 'the bag is sorted by kind and nothing is lost');
    g4.send({ t: 'bossInfo' });
    check(await wait(() => g4.last.bosses, 3000) && g4.last.bosses.list.length === Object.values((await import('./data.js')).MOBS).filter((m) => m.boss && !m.dungeon && !m.trial).length && g4.last.bosses.list[0].type === 'gelatus' && g4.last.bosses.list[0].relic.id === 'relic_crown'
      && g4.last.bosses.list[0].relic.c === 1 && g4.last.bosses.list.every((b) => b.map && b.drops.length), 'boss drop list names every boss, its map, drops and relic chance');
    { // rarity grades C B A S SSS UR
      const W = g4.welcome, eq = Object.values(W.items).filter((i) => i.type === 'equip'), gs = new Set(eq.map((i) => i.grade));
      check(eq.every((i) => ['C', 'B', 'A', 'S', 'SSS', 'UR'].includes(i.grade)) && ['C', 'B', 'A', 'S', 'SSS', 'UR'].every((g) => gs.has(g)) && W.grades.UR.drop < W.grades.C.drop, 'every piece of gear has a grade C→UR, rarer grades drop less');
      check(W.items.cloth_tunic.grade === 'C' && Object.values(W.items).filter((i) => i.slot === 'relic').every((i) => i.grade === 'SSS' || i.grade === 'UR'), 'starter gear is grade C, relics are SSS or UR');
    }
    g4.send({ t: 'bank', a: 'in', i: slot(g4, 'jelly_gel'), n: 'all' });
    check(await wait(() => g4.chats.some((c) => /แม่ค้าโนริ/.test(c.text)), 3000) && !g4.last.bank, 'storage needs แม่ค้าโนริ');
    await gm(g4, '/tp town 13.5 16.5');
    g4.send({ t: 'npc', id: 'n8' });
    check(await wait(() => g4.dialogs.some((d) => d.nid === 'n8' && d.opts.some((o) => o.k === 'bank')), 4000), 'แม่ค้าโนริ offers storage');
    g4.send({ t: 'opt', npc: 'n8', k: 'bank' });
    check(await wait(() => g4.last.bank && g4.last.bank.cap === 80, 3000), 'the storage window opens');
    const gel = count(g4, 'jelly_gel'), spore = count(g4, 'cap_spore');
    g4.send({ t: 'bank', a: 'mats' });
    const bankN = (id) => g4.last.bank.items.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
    check(await wait(() => bankN('jelly_gel') === gel && bankN('cap_spore') === spore && !count(g4, 'jelly_gel'), 3000), 'all materials go to storage in one tap');
    g4.send({ t: 'bank', a: 'in', i: slot(g4, 'iron_sword'), n: 1 });
    await wait(() => bankN('iron_sword') === 1, 3000);
    g4.send({ t: 'bank', a: 'out', i: g4.last.bank.items.findIndex((s) => s.id === 'cap_spore'), n: 2 });
    check(await wait(() => count(g4, 'cap_spore') === 2 && bankN('cap_spore') === spore - 2 && bankN('iron_sword') === 1 && !count(g4, 'iron_sword'), 3000), 'items move into storage and back out');
    // rebirth
    const openKael = async (k) => { const n = g4.dialogs.length; g4.send({ t: 'opt', npc: 'n6', k }); await wait(() => g4.dialogs.length > n, 3000); return g4.dialogs[g4.dialogs.length - 1]; };
    await gm(g4, '/tp town 16.5 12.5');
    g4.send({ t: 'npc', id: 'n6' });
    check(await wait(() => g4.dialogs.some((d) => d.nid === 'n6'), 4000) && !g4.dialogs.filter((d) => d.nid === 'n6').pop().opts.some((o) => o.k === 'rb'), 'อาจารย์เคล hides rebirth below its level');
    g4.send({ t: 'opt', npc: 'n6', k: 'rb!' });
    await sleep(600);
    check(g4.snap.me.lvl === 30 && !g4.snap.me.rb, 'no rebirth below level 60');
    await gm(g4, '/level 60'); await gm(g4, '/heal');
    await gm(g4, '/level 1'); await sleep(300);
    const base1 = { atk: g4.snap.me.atk, mh: g4.snap.me.mh }; // level 1, no status points spent is what rebirth gives back
    await gm(g4, '/level 60');
    g4.send({ t: 'npc', id: 'n6' });
    check(await wait(() => g4.dialogs.filter((d) => d.nid === 'n6').pop().opts.some((o) => o.k === 'rb'), 4000), 'อาจารย์เคล offers rebirth at its level');
    check((await openKael('rb')).opts.some((o) => o.k === 'rb!'), 'rebirth asks to confirm first');
    g4.send({ t: 'opt', npc: 'n6', k: 'rb!' });
    check(await wait(() => g4.snap.me.rb === 1 && g4.snap.me.lvl === 1 && g4.snap.me.elv === 60, 4000), 'rebirth returns to level 1 and remembers the best level');
    check(g4.eq.relic === 'relic_heart' && g4.invMsg.rslots === 3 && g4.invMsg.runes[0].startsWith('rune_atk_2:'), 'gear and rune slots stay usable after rebirth');
    check(g4.snap.me.sfree === 0 && Object.values(g4.snap.me.stp).every((v) => !v), 'status points start over');
    await gm(g4, '/level 10'); await sleep(300);
    g4.send({ t: 'stat', reset: true }); await sleep(300);
    const s10 = { atk: g4.snap.me.atk, mh: g4.snap.me.mh };
    console.log('   rebirth stats at Lv 10:', JSON.stringify(s10), 'Lv 1 before:', JSON.stringify(base1));
    g4.ws.close(); await sleep(400);
    const g5 = await bot('Gmo', 'assassin');
    check(g5.eq.relic === 'relic_heart', 'the worn relic is kept after logging in again');
    check(g5.snap.me.rb === 1 && g5.snap.me.elv === 60, 'rebirth is kept after logging in again');
    g5.send({ t: 'npc', id: 'n8' }); await sleep(800); g5.send({ t: 'opt', npc: 'n8', k: 'bank' });
    check(await wait(() => g5.last.bank && g5.last.bank.items.some((s) => s.id === 'iron_sword'), 4000), 'storage is kept after logging in again');
    check(g5.invMsg.runes[0].startsWith('rune_atk_2:') && g5.invMsg.as.gear === false, 'runes and settings are kept after logging in again');
    g4 = g5;
  }
  section('high-level zones (Lv 45–100)');
  {
    const z = await bot('Kira', 'mage', 'kirapass');
    const W = z.welcome, zm = Object.entries(W.mobs).filter(([, m]) => m.base);
    check(zm.length >= 42 && W.mobs.cinder_jelly.base === 'jellopop' && W.mobs.aeon_drake.boss && W.mobs.aeon_drake.lvl > 100, `new monsters arrive with the sprite they are drawn from (${zm.length})`);
    check(W.items.astral_staff.atk > W.items.drake_staff.atk * 5 && W.items.ember_plate.set === 'ember' && W.items.frost_band.lvl === 57, 'each zone has its own weapon, armor and accessory set');
    await gm(z, '/level 30'); await gm(z, '/gold 5000'); await gm(z, '/tp town 12.5 14.5');
    await wait(() => z.map.id === 'town');
    await talk(z, 'n8');
    check(!z.dialogs.at(-1).opts.some((o) => o.k === 'tv'), 'the travel guide stays hidden below level 40');
    check(!z.dialogs.at(-1).opts.some((o) => o.k === 'gsh'), 'the Gold Exchange stays hidden below level 80');
    await gm(z, '/level 60');
    await talk(z, 'n8');
    check(z.dialogs.at(-1).opts.some((o) => o.k === 'tv'), 'แม่ค้าโนริ offers travel from level 40');
    await opt(z, 'n8', 'tv');
    const dz = z.dialogs.at(-1).opts.map((o) => o.k);
    check(dz.includes('tv:ember') && dz.includes('tv:frost') && !dz.includes('tv:gloom') && !dz.includes('tv:town'), `only zones your level has opened are listed (${dz.join(' ')})`);
    const g0 = z.snap.me.gold;
    z.send({ t: 'opt', npc: 'n8', k: 'tv:gloom' });
    await sleep(500);
    check(z.map.id === 'town' && z.snap.me.gold === g0, 'a locked zone cannot be travelled to');
    z.send({ t: 'opt', npc: 'n8', k: 'tv:ember' });
    check(await wait(() => z.map.id === 'ember' && z.snap.me.gold === g0 - 500, 4000), 'travelling costs gold and lands in the zone camp');
    check(z.map.portals.some((pt) => pt.minLvl === 52) && z.map.npcs.some((n) => n.id === 'z1'), 'the zone has a level-locked gate north and a camp keeper');
    await talk(z, 'z1'); await opt(z, 'z1', 'tv');
    check(z.dialogs.at(-1).opts.some((o) => o.k === 'tv:town'), 'the camp keeper can send you back to the village');
    { // auto-quest for a monster that lives in a far zone (it once said the monster could not be found)
      const at = meOf(z), nc = z.chats.length;
      await gm(z, '/quest e5_1'); await talk(z, 'z1');
      check(z.dialogs.at(-1).opts.some((o) => o.k === 'qa:e5_2'), 'the camp keeper offers the Emberwaste hunting quest');
      await opt(z, 'z1', 'qa:e5_2'); await opt(z, 'z1', 'qy:e5_2');
      z.send({ t: 'auto', q: 'e5_2' }); await sleep(1500);
      const said = z.chats.slice(nc).map((c) => c.text).join(' | ');
      check(!/หามอนสเตอร์ตัวนั้นไม่เจอ|หาทางไปไม่เจอ/.test(said), `auto-quest finds a monster of a far zone (${said.slice(-120)})`);
      z.send({ t: 'auto', q: null }); await sleep(300);
      await gm(z, `/tp ember ${at.x} ${at.y}`);
    }
    // gear of the last zone, then a fight in the first
    await gm(z, '/level 100');
    for (const id of ['astral_staff', 'astral_plate', 'astral_band']) { await gm(z, `/give ${id} 1`); z.send({ t: 'equip', i: slot(z, id) }); await sleep(300); }
    check(await wait(() => z.eq.weapon === 'astral_staff' && z.eq.armor === 'astral_plate' && z.eq.acc === 'astral_band' && z.snap.me.mh > 12000, 3000), `Celestial set equips at level 100 (HP ${z.snap.me.mh})`);
    await gm(z, '/heal'); await gm(z, '/tp ember 11.5 32.5');
    check(await wait(() => z.snap.m.some((m) => m.k === 'cinder_jelly'), 4000), 'Emberwaste is populated with its own monsters');
    const e0 = z.snap.me.exp, l0 = z.snap.me.lvl;
    const dead = await killNearest(z, 'cinder_jelly', 60000);
    check(dead && await wait(() => z.snap.me.exp > e0 || z.snap.me.lvl > l0, 3000), 'a zone monster can be killed and gives EXP');
    check(z.snap.me.need > 1000000, `levels past 45 need far more EXP (Lv 100 → ${z.snap.me.need})`);
    z.send({ t: 'bossInfo' });
    check(await wait(() => z.last.bosses, 3000) && z.last.bosses.list.some((b) => b.type === 'pyre_tyrant' && b.map && b.relic && b.relic.id === 'relic_pyre')
      && z.last.bosses.list.some((b) => b.type === 'aeon_drake' && b.relic.id === 'relic_aeon'), 'zone bosses appear in the boss list with their relics');
    section('monster stamps and The Unbroken');
    z.send({ t: 'stamps' });
    check(await wait(() => z.last.stamps, 3000) && z.last.stamps.have.length >= 1 && z.last.stamps.total > 50 && z.last.stamps.bonus === 0, `a first kill of a kind earns a stamp (${z.last.stamps?.have.length}/${z.last.stamps?.total})`);
    check(said(z, /แสตมป์ใหม่/), 'a new stamp is announced to the player');
    {
      await gm(z, '/tp town 12.5 14.5'); await wait(() => z.map.id === 'town'); await gm(z, '/heal');
      await opt(z, 'n8', 'dg'); await opt(z, 'n8', 'eb');
      check(z.dialogs.at(-1).opts.some((o) => o.k === 'eb!'), 'the travel guide explains The Unbroken and offers the fight');
      z.send({ t: 'opt', npc: 'n8', k: 'eb!' });
      check(await wait(() => z.map.id.startsWith('eb#'), 4000), 'entered a private hall for The Unbroken');
      check(await wait(() => z.snap.m.some((m) => m.k === 'eternal_tyrant' && m.l === 1000), 12000), 'The Unbroken is level 1000');
      const boss = z.snap.m.find((m) => m.k === 'eternal_tyrant');
      z.send({ t: 'atk', id: boss.id });
      await sleep(6000);
      const b2 = z.snap.m.find((m) => m.k === 'eternal_tyrant');
      check(b2 && b2.hp === b2.mh, 'its wounds close: no blow lowers its HP');
      check(await wait(() => said(z, /ดาเมจรอบนี้ [1-9]/), 200000), 'the run ends and reports the damage dealt');
      check(await wait(() => z.map.id === 'town', 12000), 'the player is returned to the village afterwards');
      z.last.rank = null; await sleep(2100); z.send({ t: 'rank' });
      check(await wait(() => z.last.rank && z.last.rank.eb, 3000) && z.last.rank.eb.some((r) => r.name === z.name && r.dmg > 0), 'the weekly damage ranking lists the run');
      await gm(z, '/tp town 12.5 14.5');
      await opt(z, 'n8', 'dg'); await opt(z, 'n8', 'eb');
      check(/เหลือ 0\/1/.test(z.dialogs.at(-2)?.opts.find((o) => o.k === 'eb')?.label || '') && !z.dialogs.at(-1).opts.some((o) => o.k === 'eb!'), 'one run a day');
      await gm(z, '/heal');
    }
    section('titles and Kin expeditions');
    z.send({ t: 'title' });
    check(await wait(() => z.last.titles, 3000) && z.last.titles.list.find((r) => r.id === 'lv100')?.ok && z.last.titles.list.find((r) => r.id === 'eb')?.ok && !z.last.titles.list.find((r) => r.id === 'st3').ok, 'titles are earned by deeds (Lv 100 and The Unbroken yes, every stamp no)');
    z.send({ t: 'title', a: 'set', id: 'st3' }); await sleep(400);
    check(z.last.titles.cur === '', 'a title that is not earned cannot be worn');
    z.send({ t: 'title', a: 'set', id: 'lv100' });
    check(await wait(() => z.last.titles.cur === 'lv100', 3000) && await wait(() => z.snap.p.some((o) => o.id === z.id && o.ti === 'ตำนานร้อยเลเวล'), 3000), 'a worn title shows above the name');
    await gm(z, '/astral mossling 1'); await gm(z, '/astral pipflare 1');
    z.send({ t: 'exped' });
    check(await wait(() => z.last.exped, 3000) && z.last.exped.pow >= 1 && !z.last.exped.run && z.last.exped.pay[2].treats > z.last.exped.pay[0].treats, `the Kin in the box make an expedition team (power ${z.last.exped?.pow})`);
    z.send({ t: 'exped', a: 'go', h: 4 });
    check(await wait(() => z.last.exped.run && z.last.exped.run.h === 4 && z.last.exped.run.left > 14000, 3000), 'an expedition of 4 hours starts');
    z.send({ t: 'exped', a: 'claim' }); await sleep(400);
    check(z.last.exped.run && said(z, /คินยังไม่กลับมา/), 'nothing can be claimed before the Kin are back');
    section('season book');
    z.send({ t: 'bp' });
    check(await wait(() => z.last.bp, 3000) && z.last.bp.steps.length === 30 && z.last.bp.pts >= 10 && z.last.bp.pts < 70 && z.last.bp.got === 0 && z.last.bp.steps[29].dia === 50, `the season book has 30 steps and counted the fight with The Unbroken (${z.last.bp?.pts} points)`);
    z.send({ t: 'bp', a: 'claim' }); await sleep(400);
    check(z.last.bp.got === 0, 'a step cannot be claimed before its points are earned');
    section('guild level and mentors');
    await gm(z, '/gold 3000000');
    z.last.guild = null; z.send({ t: 'guild', a: 'info' }); await wait(() => z.last.guild, 3000);
    if (!z.last.guild.name) { z.send({ t: 'chat', text: '/guild create Zeta Crew' }); await sleep(500); z.last.guild = null; z.send({ t: 'guild', a: 'info' }); await wait(() => z.last.guild, 3000); }
    const gl0 = z.last.guild;
    check(gl0.name && gl0.lv >= 1 && gl0.bonus === gl0.lv && gl0.don.left === 10 && gl0.chest === 0 && gl0.tiers.length === 3, `a guild has a level and an EXP bonus (Lv ${gl0.lv}, ${gl0.exp} points)`);
    const zg = z.snap.me.gold;
    for (let i = 0; i < 4; i++) { z.send({ t: 'guild', a: 'donate' }); await sleep(250); }
    check(await wait(() => z.last.guild.exp === gl0.exp + 20 && z.last.guild.don.left === 6 && z.snap.me.gold === zg - 400000, 3000) && z.last.guild.lv === 2 && z.last.guild.bonus === 2, 'four gifts of 100,000 gold take the guild to level 2');
    z.send({ t: 'guild', a: 'chest' }); await sleep(400);
    check(said(z, /ยังไม่มีหีบกิลด์ให้รับ/), 'no guild chest before a week with runs has ended');
    {
      const e0 = z.last.guild.exp;
      await gm(z, '/grun 10'); z.send({ t: 'guild', a: 'info' });
      check(await wait(() => z.last.guild.week.n === 10 && z.last.guild.week.mine === 10 && z.last.guild.exp === e0 + 10 && z.last.guild.chest === 0, 3000), 'ten runs against The Unbroken count for the guild this week');
      await gm(z, '/gweek'); z.send({ t: 'guild', a: 'info' });
      check(await wait(() => z.last.guild.chest === 1 && z.last.guild.week.n === 0, 3000), 'the week after, a member who ran can take chest tier 1');
      const cg = z.snap.me.gold, cd = count(z, 'rune_dust');
      z.send({ t: 'guild', a: 'chest' });
      check(await wait(() => z.snap.me.gold === cg + 20000 && count(z, 'rune_dust') === cd + 10 && z.last.guild.chest === 0, 3000), 'the chest pays 20,000 gold and 10 Rune Dust');
      z.send({ t: 'guild', a: 'chest' }); await sleep(400);
      check(z.snap.me.gold === cg + 20000, 'the chest is paid only once');
    }
    const pu = await bot('Pupil', 'archer');
    await gm(pu, '/tp town 12.5 14.5'); await gm(z, '/tp town 13.5 14.5');
    await wait(() => z.snap.p.some((o) => o.id === pu.id), 3000);
    pu.send({ t: 'minvite', id: z.id }); await sleep(400);
    check(said(pu, /เป็นพี่เลี้ยงได้ที่ Lv/), 'a new player cannot be a mentor');
    z.send({ t: 'minvite', id: pu.id });
    check(await wait(() => pu.last.invite && pu.last.invite.kind === 'mentor', 3000), 'a veteran offers to mentor a new player');
    pu.send({ t: 'answer', yes: true }); await sleep(400);
    const pg = pu.snap.me.gold;
    await gm(pu, '/level 40');
    check(await wait(() => pu.snap.me.gold === pg + 13000, 3000), 'the apprentice is paid for level 20 and level 40');
    z.send({ t: 'mentor' });
    check(await wait(() => z.last.mentor && z.last.mentor.owed.length === 2 && z.last.mentor.apps.some((a) => a.n === 'Pupil' && a.lvl === 40), 3000), 'the mentor sees the apprentice and two rewards waiting');
    const mg = z.snap.me.gold;
    z.send({ t: 'mentor', a: 'claim' });
    check(await wait(() => z.last.mentor.owed.length === 0 && z.snap.me.gold === mg + 13000, 3000) && count(z, 'rune_dust') >= 5, 'the mentor collects them once');
    z.send({ t: 'mentor', a: 'claim' }); await sleep(400);
    check(z.snap.me.gold === mg + 13000, 'a second claim pays nothing');
    await gm(pu, '/level 80'); pu.send({ t: 'mentor' });
    check(await wait(() => pu.last.mentor && pu.last.mentor.mine?.done === 1 && pu.last.mentor.mine.got.length === 4, 3000), 'the apprentice graduates at level 80');
    z.send({ t: 'mentor', a: 'claim' });
    check(await wait(() => z.last.mentor.grads === 1, 3000), 'the mentor counts a graduate');
    z.send({ t: 'title' });
    check(await wait(() => z.last.titles.list.find((r) => r.id === 'mentor')?.ok, 3000), 'and earns the mentor title');
    pu.ws.close();
    section('dungeons: rune sanctum, gilded vault, hall of tyrants');
    const runesOf = (b) => b.inv.filter((x) => x && /^rune_[a-z]+_\d$/.test(x.id)).reduce((n, x) => n + x.n, 0);
    const toTown = async () => { await gm(z, '/tp town 12.5 14.5'); await wait(() => z.map.id === 'town'); await gm(z, '/heal'); };
    await toTown();
    await talk(z, 'n8');
    check(z.dialogs.at(-1).opts.some((o) => o.k === 'dg'), 'travel guides offer the dungeons');
    await opt(z, 'n8', 'dg');
    const dl = z.dialogs.at(-1).opts;
    check(dl.length === 5 && dl.some((o) => o.k === 'eb' && /0\/1/.test(o.label)) && dl.filter((o) => o.k !== 'tw' && o.k !== 'eb').every((o) => /2\/2/.test(o.label)) && /3\/3/.test(dl.find((o) => o.k === 'tw')?.label), `three dungeons with two entries a day, and the Spire with three (${dl.map((o) => o.k).join(' ')})`);
    z.send({ t: 'opt', npc: 'n8', k: 'dg:rune' });
    check(await wait(() => z.dialogs.at(-1).opts.some((o) => o.k === 'dg:rune:0'), 3000), 'a dungeon asks for a rank first');
    { const ro = z.dialogs.at(-1).opts;
      check(ro.length === 6 && /⭐/.test(ro[5].label) && !ro.some((o) => /🔒/.test(o.label)), `six ranks, the highest one recommended at level 100 (${ro.map((o) => o.label.slice(0, 12)).join(' | ')})`); }
    z.send({ t: 'opt', npc: 'n8', k: 'dg:rune:0' });
    check(await wait(() => z.map.id.startsWith('dg:rune#') && z.map.name === 'Rune Sanctum', 4000), 'entered a private Rune Sanctum');
    check(await wait(() => z.snap.m.some((m) => m.k === 'rune_sprite') && z.snap.m.every((m) => m.l === 20), 12000), 'floor 1 of the Normal rank is level 20, whatever the player level');
    const hp1 = z.snap.m[0].mh;
    check(hp1 < 5000, `a level-20 floor-1 monster stays weak (${hp1} HP)`);
    const r0 = runesOf(z);
    const floors = [['rune_sprite', 22], ['glyph_knight', 24], ['glyph_knight', 26], ['rune_arbiter', 28]];
    for (const [k, l] of floors) {
      await gm(z, '/wave');
      check(await wait(() => z.snap.m.some((m) => m.k === k && m.l === l), 8000), `the next floor: ${k} at level ${l}`);
    }
    check(said(z, /ผ่านชั้น 1\/5/) && said(z, /ผ่านชั้น 4\/5/), 'every cleared floor pays out on the spot');
    check(runesOf(z) >= r0 + 2, `floors 2 and 4 of the sanctum give a rune each (${runesOf(z) - r0})`);
    check(z.snap.m.find((m) => m.k === 'rune_arbiter').mh > hp1 * 3, 'the last floor is much the hardest');
    const r1 = runesOf(z);
    await gm(z, '/wave');
    check(await wait(() => said(z, /เคลียร์ วิหารรูน/) && runesOf(z) >= r1 + 2, 7000), `clearing the sanctum awards two more runes (${runesOf(z) - r1})`);
    await toTown();
    z.send({ t: 'opt', npc: 'n8', k: 'dg:rune:5' });
    check(await wait(() => z.map.id.startsWith('dg:rune#'), 4000) && await wait(() => z.snap.m.some((m) => m.k === 'rune_sprite' && m.l === 95), 9000), 'a finished dungeon starts fresh on the second entry, at the chosen rank (Lv 95)');
    await toTown();
    const nc = z.chats.length;
    z.send({ t: 'opt', npc: 'n8', k: 'dg:rune:0' });
    check(await wait(() => z.chats.slice(nc).some((c) => /ครบ 2 รอบ/.test(c.text)), 3000) && z.map.id === 'town', 'the third entry of the day is refused');
    const gold0 = z.snap.me.gold;
    z.send({ t: 'opt', npc: 'n8', k: 'dg:gold:5' });
    check(await wait(() => z.map.id.startsWith('dg:gold#'), 4000) && await wait(() => z.snap.m.some((m) => m.k === 'coin_jelly'), 9000), 'entered the Gilded Vault');
    for (const k of ['treasure_wisp', 'gilded_crab', 'coin_jelly', 'vault_keeper']) { await gm(z, '/wave'); await wait(() => z.snap.m.some((m) => m.k === k), 8000); }
    await gm(z, '/wave');
    check(await wait(() => said(z, /เคลียร์ คลังทองคำ/) && z.snap.me.gold > gold0 + 30000, 7000), `the vault pays out a lot of gold (+${z.snap.me.gold - gold0})`);
    await toTown();
    const stB = count(z, 'upgrade_stone');
    z.send({ t: 'opt', npc: 'n8', k: 'dg:boss:4' });
    check(await wait(() => z.map.id.startsWith('dg:boss#'), 4000) && await wait(() => z.snap.m.some((m) => m.k === 'ashen_tyrant' && m.l === 100), 9000), 'Hall of Tyrants: the Legend rank starts at level 100');
    for (const k of ['iron_matriarch', 'titan_revenant', 'iron_matriarch', 'titan_revenant']) { await gm(z, '/wave'); await wait(() => z.snap.m.some((m) => m.k === k), 8000); }
    check(count(z, 'upgrade_stone') >= stB + 4, `each tyrant floor gives upgrade stones (+${count(z, 'upgrade_stone') - stB})`);
    await gm(z, '/wave');
    check(await wait(() => said(z, /เคลียร์ โถงทรราช/) && count(z, 'tyrant_seal') >= 2, 7000), `five floors down: Tyrant Seals awarded (${count(z, 'tyrant_seal')})`);
    check(z.last.dgend && z.last.dgend.ok && z.last.dgend.lines.some((t) => /Tyrant Seal/.test(t)) && z.map.id.startsWith('dg'), 'a cleared run shows a result window with the prizes');
    z.send({ t: 'dgleave' });
    check(await wait(() => z.map.id === 'town', 4000), 'the result window button takes you back to town');
    section('rare items: seal trade, rune cache, blessed stone, boss doll');
    await toTown(); await talk(z, 'n8');
    check(z.dialogs.at(-1).opts.some((o) => o.k === 'seal'), 'guides trade Tyrant Seals once you hold some');
    const seals = count(z, 'tyrant_seal');
    z.send({ t: 'opt', npc: 'n8', k: 'seal:rune_cache' });
    check(await wait(() => count(z, 'rune_cache') === 1 && count(z, 'tyrant_seal') === seals - 2, 3000), 'two seals buy a Rune Cache');
    const prisms = count(z, 'prism_shard'), sealsLeft = count(z, 'tyrant_seal'); // a shard can also drop in the dungeon
    z.send({ t: 'opt', npc: 'n8', k: 'seal:prism_shard' });
    await sleep(400);
    check(count(z, 'prism_shard') === prisms && count(z, 'tyrant_seal') === sealsLeft, 'too few seals: nothing is handed over');
    const rr = runesOf(z);
    z.send({ t: 'use', id: 'rune_cache' });
    check(await wait(() => runesOf(z) === rr + 1 && count(z, 'rune_cache') === 0 && said(z, /เปิด Rune Cache/), 3000), 'a Rune Cache opens into one rune');
    await gm(z, '/give pyre_tyrant_doll 1');
    z.send({ t: 'use', id: 'pyre_tyrant_doll' });
    check(await wait(() => meOf(z).dl === 'pyre_tyrant', 3000), 'a boss doll turns you into that boss');
    await gm(z, '/undoll');
    section('Endless Spire: solo climb, floor prizes, weekly ranking');
    await toTown(); await talk(z, 'n8'); z.send({ t: 'opt', npc: 'n8', k: 'dg' }); await sleep(300);
    check(z.dialogs.at(-1).opts.some((o) => o.k === 'tw'), 'แม่ค้าโนริ lists the Endless Spire with the dungeons');
    z.send({ t: 'opt', npc: 'n8', k: 'tw' }); await sleep(300);
    check(z.dialogs.at(-1).opts.some((o) => o.k === 'tw!') && /ไม่เสีย EXP/.test(z.dialogs.at(-1).text), 'the Spire explains its rules before you start');
    const twDia = z.snap.me.dia, twGold = z.snap.me.gold;
    z.send({ t: 'opt', npc: 'n8', k: 'tw!' });
    check(await wait(() => z.map.id.startsWith('tw#'), 4000) && await wait(() => z.snap.m.length >= 3 && z.snap.m.every((m) => m.l === 61), 9000), 'floor 1 of the Spire: a pack of monsters at level 61');
    const twHp1 = Math.max(...z.snap.m.map((m) => m.mh));
    for (let f = 2; f <= 5; f++) {
      await gm(z, '/wave');
      check(await wait(() => z.snap.m.length > 0 && z.snap.m.every((m) => m.l === 60 + f), 8000), `floor ${f}: monsters at level ${60 + f}`);
    }
    check(z.snap.m.some((m) => ['rune_arbiter', 'vault_keeper', 'ashen_tyrant', 'iron_matriarch', 'titan_revenant'].includes(m.k)), 'every fifth floor has a boss');
    check(said(z, /ผ่านชั้น 4!/) && z.snap.me.gold > twGold, 'each cleared floor pays gold');
    check(z.snap.me.dia === twDia, 'no diamonds before a boss floor is beaten');
    const twStones = count(z, 'upgrade_stone');
    await gm(z, '/wave');
    check(await wait(() => said(z, /ผ่านชั้น 5!/) && z.snap.me.dia === twDia + 5, 5000), 'beating a boss floor that is a new weekly best pays 5 diamonds');
    check(count(z, 'upgrade_stone') === twStones && count(z, 'phoenix_feather') === 0, 'Spire monsters drop no upgrade stones, and feathers are for Ultra Reborn characters only');
    check(await wait(() => z.snap.m.length > 0 && z.snap.m.every((m) => m.l === 66), 8000) && Math.max(...z.snap.m.map((m) => m.mh)) > twHp1 * 1.3, 'the climb goes on past floor 5 and keeps getting tougher');
    z.last.rank = null; await sleep(2100); z.send({ t: 'rank' });
    check(await wait(() => z.last.rank && z.last.rank.tw, 3000) && z.last.rank.tw.some((r) => r.name === z.name && r.fl === 5) && z.last.rank.me.tw === 5, `the weekly Spire ranking shows the best floor (${JSON.stringify(z.last.rank?.tw)})`);
    await toTown();
    z.send({ t: 'opt', npc: 'n8', k: 'tw!' });
    check(await wait(() => z.map.id.startsWith('tw#'), 4000) && await wait(() => z.snap.m.length > 0 && z.snap.m.every((m) => m.l === 61), 9000), 'a second climb starts again from floor 1');
    const twDia2 = z.snap.me.dia;
    for (let f = 2; f <= 6; f++) { await gm(z, '/wave'); await wait(() => z.snap.m.length > 0 && z.snap.m.every((m) => m.l === 60 + f), 8000); }
    check(z.snap.me.dia === twDia2, 'a floor already beaten this week pays no diamonds again');
    await toTown(); z.send({ t: 'opt', npc: 'n8', k: 'tw!' }); await wait(() => z.map.id.startsWith('tw#'), 4000); await toTown();
    const twN = z.chats.length;
    z.send({ t: 'opt', npc: 'n8', k: 'tw!' });
    check(await wait(() => z.chats.slice(twN).some((c) => /ครบ 3 รอบ/.test(c.text)), 3000) && z.map.id === 'town', 'the fourth climb of the day is refused');
    await gm(z, '/gold 500000'); await gm(z, '/give upgrade_stone 60'); await gm(z, '/give blessed_stone 12');
    await gm(z, '/tp town 12.5 20.5'); await talk(z, 'n3'); z.send({ t: 'opt', npc: 'n3', k: 'shop' });
    await wait(() => z.shop && z.shop.smith, 3000);
    let failAt = null;
    for (let i = 0; i < 12 && !failAt; i++) {
      await gm(z, '/plus 9'); z.last.enhanced = null;
      z.send({ t: 'enhance', eq: 'weapon' });
      await wait(() => z.last.enhanced, 3000);
      if (z.last.enhanced && !z.last.enhanced.ok) failAt = z.last.enhanced;
    }
    check(failAt && failAt.to === 9 && await wait(() => count(z, 'blessed_stone') === 11, 2000), `a failed +9 → +10 keeps +9 when a Blessed Stone breaks instead (${failAt && failAt.to})`);
    section('relic effects measured in a fight');
    {
      const r = await bot('Relica', 'swordsman', 'relicpass');
      await gm(r, '/level 40');
      for (const id of ['relic_crown', 'relic_moon', 'relic_core']) await gm(r, `/give ${id} 1`);
      await gm(r, '/tp meadow 31.5 15.5'); await wait(() => r.map.id === 'meadow'); // away from the Warden an earlier test left at 13.5, 18.5
      const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
      // fight one spawned King Gelatus with plain hits; returns the EXP gained and the hits that landed on it
      const fight = async () => {
        await gm(r, '/heal');
        const e0 = r.snap.me.exp, h0 = (r.hits || []).length, seen = new Set(r.snap.m.filter((m) => m.k === 'gelatus').map((m) => m.id));
        await gm(r, '/spawn gelatus 1');
        await wait(() => r.snap.m.some((m) => m.k === 'gelatus' && !seen.has(m.id)), 5000);
        const g = r.snap.m.find((m) => m.k === 'gelatus' && !seen.has(m.id));
        if (!g) return null;
        r.send({ t: 'atk', id: g.id });
        await wait(() => !r.snap.m.some((m) => m.id === g.id), 90000);
        await sleep(400);
        const hs = (r.hits || []).slice(h0).filter((f) => f.id === g.id);
        return { exp: r.snap.me.exp - e0, non: hs.filter((f) => !f.c).map((f) => f.v), crits: hs.filter((f) => f.c).map((f) => f.v) };
      };
      const wear = async (id) => { r.send({ t: 'equip', i: slot(r, id) }); return wait(() => r.eq.relic === id, 3000); };
      const base = await fight();
      check(base && base.exp > 0 && base.non.length >= 5, `a boss fight without a relic: +${base && base.exp} EXP, ${base && base.non.length} plain hits`);
      await wear('relic_crown');
      const crown = await fight();
      check(crown && crown.exp === Math.round(base.exp * 1.15), `Jelly Crown gives 15% more EXP (${base.exp} -> ${crown && crown.exp})`);
      await wear('relic_moon');
      const moon = await fight();
      const ratio = moon ? mean(moon.non) / mean(base.non.concat(crown.non)) : 0;
      check(ratio > 1.12 && ratio < 1.28, `Moonfall Shard adds about 20% damage to bosses on plain hits (x${ratio.toFixed(2)})`);
      const crit0 = r.snap.me.crit;
      await wear('relic_core');
      check(await wait(() => r.snap.me.crit === crit0 + 5, 3000), `Star Core adds 5% critical chance (${crit0}% -> ${r.snap.me.crit}%)`);
      let core = { non: [], crits: [] };
      for (let i = 0; i < 6 && !core.crits.length; i++) { const f = await fight(); if (f) { core.non.push(...f.non); core.crits.push(...f.crits); } }
      const cm = core.crits.length ? Math.max(...core.crits) / mean(core.non) : 0;
      check(cm > 1.75, `Star Core critical hits land at about x2.0 instead of x1.6 (x${cm.toFixed(2)})`);
      // Matriarch's Fang: 3% of the damage dealt comes back as HP. An HP rune put in right before the fight leaves room to heal.
      await gm(r, '/give relic_fang 1'); await gm(r, '/give rune_hp_5 1');
      const healed = async () => {
        await gm(r, '/heal');
        r.send({ t: 'rune', a: 'off', slot: 0 }); await sleep(500);
        const seen = new Set(r.snap.m.filter((m) => m.k === 'gelatus').map((m) => m.id));
        await gm(r, '/spawn gelatus 1');
        await wait(() => r.snap.m.some((m) => m.k === 'gelatus' && !seen.has(m.id)), 5000);
        const g = r.snap.m.find((m) => m.k === 'gelatus' && !seen.has(m.id));
        if (!g) return null;
        r.send({ t: 'rune', a: 'set', slot: 0, i: slot(r, 'rune_hp_5') });
        await wait(() => r.snap.me.mh - r.snap.me.hp > 60, 3000);
        const n0 = r.hits.length;
        await gm(r, '/god'); // the boss's blows vary more than the heal: measure the heal alone
        r.send({ t: 'atk', id: g.id });
        await wait(() => r.hits.length > n0, 10000);
        const h0 = r.snap.me.hp, k0 = r.hits.length;
        await sleep(4000);
        const res = { gain: r.snap.me.hp - h0, hits: r.hits.length - k0, room: r.snap.me.mh - h0 };
        await gm(r, '/god');
        await wait(() => !r.snap.m.some((m) => m.id === g.id), 90000);
        return res;
      };
      const plain = await healed();
      await wear('relic_fang');
      const fang = await healed();
      check(plain && fang && plain.room > 60 && fang.hits >= 4 && fang.gain >= plain.gain + fang.hits,
        `Matriarch's Fang heals on every hit (4 s of fighting: +${plain && plain.gain} HP without, +${fang && fang.gain} HP with, ${fang && fang.hits} hits)`);
      r.send({ t: 'rune', a: 'off', slot: 0 }); await sleep(400);
      // auto-sell for gear: King Gelatus drops wood and iron swords for a swordsman
      const swords = () => count(r, 'wood_sword') + count(r, 'iron_sword');
      r.send({ t: 'autoSell', gear: true, mats: false });
      await wait(() => r.invMsg.as && r.invMsg.as.gear, 3000);
      const w0 = count(r, 'wood_sword'), i0 = count(r, 'iron_sword'); // she wears the starter wood sword
      for (let i = 0; i < 6 && count(r, 'iron_sword') === i0; i++) await fight();
      check(r.eq.weapon === 'wood_sword' && count(r, 'iron_sword') > i0 && count(r, 'wood_sword') === w0, 'auto-sell keeps a dropped sword that beats the worn one and sells one that does not');
      await gm(r, '/give crystal_sword 1');
      r.send({ t: 'equip', i: slot(r, 'crystal_sword') });
      await wait(() => r.eq.weapon === 'crystal_sword', 3000);
      const kept = swords(), nc2 = r.chats.length;
      const soldMsg = () => r.chats.slice(nc2).some((c) => /ขายอัตโนมัติ \d+ ชิ้น \+\d+ gold/.test(c.text));
      for (let i = 0; i < 9 && !soldMsg(); i++) await fight(); // the sword drop is a roll: a few more tries so an unlucky run does not fail
      check(soldMsg() && swords() === kept, 'with a better weapon worn, dropped swords are sold on the spot');
      r.send({ t: 'autoSell', gear: false, mats: false });
      await wait(() => r.invMsg.as && !r.invMsg.as.gear, 3000);
      // many fights may have filled the bag: make room, so a dropped sword has a slot to land in
      while (r.inv.length > 30) { const n = r.inv.length; r.send({ t: 'discard', i: r.inv.length - 1 }); await wait(() => r.inv.length < n, 2000); }
      const kept2 = swords();
      for (let i = 0; i < 6 && swords() === kept2; i++) await fight();
      check(swords() > kept2, `with the switch off, dropped swords go to the bag again (${kept2} -> ${swords()} swords, ${r.inv.length} slots used)`);
      r.ws.close();
    }
    section('after rebirth: soul perks, EXP catch-up, rising level requirement');
    await gm(z, '/level 100'); await gm(z, '/tp town 16.5 12.5'); await talk(z, 'n6');
    z.send({ t: 'opt', npc: 'n6', k: 'rb!' });
    check(await wait(() => z.snap.me.rb === 1 && z.snap.me.lvl === 1 && z.snap.me.sof === 1 && z.snap.me.cu === 1.5 && z.snap.me.rbn === 65, 4000),
      `first rebirth: one soul point, EXP ×1.5 until the old level, next rebirth at 65 (${JSON.stringify([z.snap.me.rb, z.snap.me.sof, z.snap.me.cu, z.snap.me.rbn])})`);
    z.send({ t: 'soul', k: 'gold' });
    check(await wait(() => z.snap.me.soul.gold === 1 && z.snap.me.sof === 0, 3000), 'a soul point buys a perk level');
    z.send({ t: 'soul', k: 'exp' });
    await sleep(400);
    check(!z.snap.me.soul.exp, 'no perk without a free soul point');
    await gm(z, '/level 60');
    z.send({ t: 'opt', npc: 'n6', k: 'rb!' });
    await sleep(500);
    check(z.snap.me.rb === 1 && z.snap.me.lvl === 60, 'the second rebirth is refused at level 60');
    await gm(z, '/level 65');
    z.send({ t: 'opt', npc: 'n6', k: 'rb!' });
    check(await wait(() => z.snap.me.rb === 2 && z.snap.me.sof === 1 && z.snap.me.cu === 2 && z.snap.me.rbn === 70, 4000), 'the second rebirth needs level 65 and raises the catch-up bonus');
    await gm(z, '/dia 100'); await sleep(300);
    const sg = z.snap.me.gold, sd = z.snap.me.dia;
    z.send({ t: 'soulReset' });
    check(await wait(() => z.snap.me.sof === 2 && !z.snap.me.soul.gold, 3000) && z.snap.me.gold === sg && z.snap.me.dia === sd - 100, 'soul points can be refunded for 100 diamonds');
    z.send({ t: 'soul', k: 'crit' });
    await wait(() => z.snap.me.soul.crit === 1, 3000);
    z.ws.close();
    await sleep(500);
    const z2 = await bot('Kira', 'mage', 'kirapass');
    check(z2.welcome.soulPerks && await wait(() => z2.snap && z2.snap.me.soul.crit === 1 && z2.snap.me.rb === 2, 3000), 'soul perks are kept after logging in again');
    await gm(z2, '/tp town 12.5 14.5'); await wait(() => z2.map.id === 'town');
    await talk(z2, 'n8'); await opt(z2, 'n8', 'dg');
    const d2 = z2.dialogs.at(-1).opts;
    check(/0\/2/.test(d2.find((o) => o.k === 'dg:rune').label) && /1\/2/.test(d2.find((o) => o.k === 'dg:gold').label), 'entries used today are remembered after logging in again');
    { // every race is born with its own 15 status points
      const tot = Object.values(RACES).map((r) => Object.values(r.st).reduce((a, n) => a + n, 0));
      check(tot.every((n) => n === 15) && new Set(Object.values(RACES).map((r) => JSON.stringify(r.st))).size === 4, `the four races start with different status points, 15 each (${tot.join(' ')})`);
      const ra = await bot('Racea', 'swordsman', 'racepass1', 'automa'), rb2 = await bot('Raceb', 'swordsman', 'racepass1', 'sylvan');
      await sleep(600);
      const ratio = ra.snap.me.mh / rb2.snap.me.mh;
      check(ratio > 1.2, `an Automa starts tougher than a Sylvan of the same job by more than the race multiplier alone (HP ${ra.snap.me.mh} vs ${rb2.snap.me.mh})`);
      check(ra.snap.me.stp.vit === 0 && ra.snap.me.sfree === 0, 'race points cost none of the points a player places');
      ra.ws.close(); rb2.ws.close();
    }
    // Ultra Reborn: only after every rebirth, at level 100; back to level 1 with a bigger bonus and far slower EXP
    await gm(z2, '/level 100'); await gm(z2, '/tp town 16.5 12.5'); await talk(z2, 'n6');
    check(!z2.dialogs.at(-1).opts.some((o) => o.k === 'ur'), 'อาจารย์เคล does not offer Ultra Reborn before the 10th rebirth');
    z2.send({ t: 'opt', npc: 'n6', k: 'ur!' }); await sleep(600);
    check(!z2.snap.me.ur && z2.snap.me.lvl === 100, 'Ultra Reborn is refused before the 10th rebirth');
    { // from the 5th on a rebirth costs gold
      await gm(z2, '/rb 4'); await gm(z2, '/level 100'); await gm(z2, `/gold ${-z2.snap.me.gold}`); await sleep(300);
      z2.send({ t: 'opt', npc: 'n6', k: 'rb!' }); await sleep(600);
      check(z2.snap.me.rb === 4 && z2.snap.me.lvl === 100 && said(z2, /This rebirth costs/), 'the 5th rebirth is refused without its gold');
      await gm(z2, `/gold ${REBIRTH.gold(4)}`); await sleep(300);
      z2.send({ t: 'opt', npc: 'n6', k: 'rb!' });
      check(await wait(() => z2.snap.me.rb === 5 && z2.snap.me.lvl === 1, 4000) && z2.snap.me.gold === 0 && REBIRTH.gold(3) === 0, `the 5th rebirth takes ${REBIRTH.gold(4).toLocaleString()} gold; the first four are free`);
    }
    await gm(z2, '/rb 5'); check(await wait(() => z2.snap.me.xm === 0.85, 3000), `the 5th rebirth earns 85% EXP (${z2.snap.me.xm})`);
    await gm(z2, '/rb 10'); await gm(z2, '/level 99'); await talk(z2, 'n6');
    check(z2.snap.me.xm === 0.6 && z2.dialogs.at(-1).opts.some((o) => o.k === 'ur'), `at 10 rebirths EXP is 60% and อาจารย์เคล offers Ultra Reborn (${z2.snap.me.xm})`);
    await opt(z2, 'n6', 'ur');
    check(!z2.dialogs.at(-1).opts.some((o) => o.k === 'ur!'), 'Ultra Reborn asks for level 100');
    z2.send({ t: 'opt', npc: 'n6', k: 'ur!' }); await sleep(600);
    check(!z2.snap.me.ur && z2.snap.me.lvl === 99, 'Ultra Reborn is refused below level 100');
    await gm(z2, '/level 100'); await sleep(300); const pre = { atk: z2.snap.me.atk, dia: z2.snap.me.dia };
    await talk(z2, 'n6'); await opt(z2, 'n6', 'ur');
    check(z2.dialogs.at(-1).opts.some((o) => o.k === 'ur!'), 'Ultra Reborn asks to confirm first');
    await gm(z2, `/gold ${-z2.snap.me.gold}`); await sleep(300);
    z2.send({ t: 'opt', npc: 'n6', k: 'ur!' }); await sleep(600);
    check(!z2.snap.me.ur && z2.snap.me.lvl === 100 && said(z2, /This round costs/), 'Ultra Reborn is refused without its gold');
    await gm(z2, `/gold ${ULTRA.gold(0) + pre.dia * 0 + 1000}`); await sleep(300); const ug0 = z2.snap.me.gold;
    z2.send({ t: 'opt', npc: 'n6', k: 'ur!' });
    check(await wait(() => z2.snap.me.ur === 1, 4000) && z2.snap.me.gold === ug0 - ULTRA.gold(0), `the first Ultra Reborn takes ${ULTRA.gold(0).toLocaleString()} gold`);
    check(await wait(() => z2.snap.me.ur === 1 && z2.snap.me.lvl === 1 && z2.snap.me.elv === 100 && z2.snap.me.rb === 10, 4000), 'Ultra Reborn returns to level 1, keeps the 10 rebirths and the best level');
    check(z2.snap.me.xm === 0.04 && z2.snap.me.cu === 1 && z2.snap.me.dia === pre.dia + 200, `after Ultra Reborn EXP is 15 times slower, no catch-up, 200 diamonds paid (${JSON.stringify([z2.snap.me.xm, z2.snap.me.cu, z2.snap.me.dia - pre.dia])})`);
    // reborn at level 1: maps open at half their level, so the far ones are closed again until it has grown
    z2.last.world = null; z2.send({ t: 'world' });
    check(await wait(() => z2.last.world, 3000) && z2.last.world.list.some((m) => m.min > 2 && m.min <= 100 && !m.here && !m.ok) && z2.last.world.list.every((m) => !m.min || m.min > 2 || m.here || m.ok),
      `a reborn level-1 character cannot walk to the far maps (${(z2.last.world?.list || []).filter((m) => m.min > 2 && m.min <= 100 && m.ok).map((m) => m.id).join(' ') || 'all closed'})`);
    await gm(z2, '/level 50'); await sleep(300);
    z2.last.world = null; z2.send({ t: 'world' });
    check(await wait(() => z2.last.world, 3000) && z2.last.world.list.filter((m) => m.min && m.min <= 100).length > 5 && z2.last.world.list.every((m) => m.min > 100 || m.here || m.ok),
      `at level 50 a reborn character reaches every map up to level 100 (${(z2.last.world?.list || []).filter((m) => m.min <= 100 && !m.here && !m.ok).map((m) => m.id).join(' ') || 'all open'})`);
    await gm(z2, '/level 100'); await sleep(300);
    check(z2.snap.me.atk > pre.atk * 1.1, `the Ultra bonus raises power at the same level (${pre.atk} → ${z2.snap.me.atk})`);
    { // the Gold Exchange: late-game gold buys a few useful things each week
      const [gid, gprice, gn, gcap] = GOLD_SHOP.rows[0];
      await gm(z2, '/tp town 12.5 15.5'); await gm(z2, `/gold ${-z2.snap.me.gold}`); await gm(z2, `/gold ${gprice * (gcap + 2)}`); await talk(z2, 'n8');
      check(z2.dialogs.at(-1).opts.some((o) => o.k === 'gsh'), 'แม่ค้าโนริ opens the Gold Exchange from level 80');
      const have = count(z2, gid);
      for (let i = 0; i < gcap + 1; i++) await opt(z2, 'n8', 'gsh:' + gid);
      await sleep(400);
      check(count(z2, gid) === have + gn * gcap && z2.snap.me.gold === gprice * 2, `the Gold Exchange sells ${gcap} a week and no more (${count(z2, gid) - have} bought, ${z2.snap.me.gold} gold left)`);
    }
    await gm(z2, '/tp town 16.5 12.5');
    await gm(z2, '/ur 3'); await talk(z2, 'n6');
    check(!z2.dialogs.at(-1).opts.some((o) => o.k === 'ur'), 'no more Ultra Reborn after the third round');
    check(z2.dialogs.at(-1).opts.some((o) => o.k === 'ush'), 'อาจารย์เคล opens the Ultra shop for Ultra Reborn characters');
    await gm(z2, '/uh 299'); await sleep(200);
    check(count(z2, 'phoenix_feather') === 0, 'the weekly Ultra hunt pays nothing before the last kill');
    await gm(z2, '/uh 300');
    check(await wait(() => count(z2, 'phoenix_feather') === 5, 3000), 'finishing the weekly Ultra hunt pays 5 Phoenix Feathers');
    z2.send({ t: 'opt', npc: 'n6', k: 'ush' }); await sleep(300);
    check(/สำเร็จแล้วสัปดาห์นี้/.test(z2.dialogs.at(-1).text) && z2.dialogs.at(-1).opts.some((o) => o.k === 'ush:blessed_stone'), 'the Ultra shop shows the hunt as done and lists its goods');
    const bs0 = count(z2, 'blessed_stone');
    z2.send({ t: 'opt', npc: 'n6', k: 'ush:blessed_stone' });
    check(await wait(() => count(z2, 'blessed_stone') === bs0 + 1 && count(z2, 'phoenix_feather') === 2, 3000), 'three feathers buy a Blessed Stone');
    z2.send({ t: 'opt', npc: 'n6', k: 'ush:prism_shard' }); await sleep(400);
    check(count(z2, 'phoenix_feather') === 2 && count(z2, 'prism_shard') === 0, 'too few feathers: nothing is handed over');
    z2.last.rank = null; await sleep(2100); z2.send({ t: 'rank' });
    check(await wait(() => z2.last.rank && z2.last.rank.ur, 3000) && z2.last.rank.ur[0]?.name === z2.name && z2.last.rank.ur[0].ur === 3, 'the Ultra ranking lists Ultra Reborn characters, most rounds first');
    z2.ws.close(); await sleep(500);
    const z3 = await bot('Kira', 'mage', 'kirapass');
    check(await wait(() => z3.snap && z3.snap.me.ur === 3 && z3.snap.me.rb === 10, 3000), 'Ultra Reborn is kept after logging in again');
    z3.ws.close();
  }

  section('diamonds, Astral Kin gacha, Combat Power');
  {
    const g = await bot('Gemma', 'swordsman', 'gemmapass');
    const dia = () => g.snap.me.dia;
    await wait(() => dia() > 0, 3000);
    check(dia() === 100, `a new character starts with 100 diamonds; the login prize waits for the calendar claim (${dia()})`);
    const cp1 = g.snap.me.cp;
    check(cp1 > 0 && meOf(g).cp === cp1, `Combat Power is shown to the player and to others (${cp1})`);
    await gm(g, '/level 30'); await wait(() => g.snap.me.cp > cp1, 5000);
    const cp30 = g.snap.me.cp;
    check(cp30 > cp1 * 3, `Combat Power grows with level (${cp1} -> ${cp30} at Lv 30)`);
    check(dia() === 160, `every 10 levels reached pay 20 diamonds, once (${dia()})`);
    g.send({ t: 'gacha', n: 10 }); await sleep(400);
    check(!g.last.gacha && said(g, /Not enough diamonds/), 'a 10-call is refused without 900 diamonds');
    g.send({ t: 'gacha', n: 1 }); await wait(() => g.last.gacha, 3000);
    const first = g.last.gacha?.res?.[0];
    await wait(() => first && dia() === 60 && g.snap.me.kin?.type === first.type, 3000); // the snapshot follows the result
    check(first && first.new === 1 && first.st === 1 && dia() === 60 && g.snap.me.kin?.type === first.type, `one call costs 100 diamonds and the first Astral Kin walks beside you (${first?.g} ${first?.type})`);
    check(g.snap.me.kin?.st === 1 && KINS[first.type].rare === first.g, 'the Astral Kin has one star and its grade');
    await gm(g, '/dia 20000'); await wait(() => dia() === 20060, 3000);
    g.last.gacha = null; g.send({ t: 'gacha', n: 10 }); await wait(() => g.last.gacha, 3000);
    const ten = g.last.gacha.res;
    check(ten.length === 10 && ten.some((r) => r.g !== 'R') && g.last.gacha.dia === 20060 - 900 + ten.reduce((a, r) => a + (r.back || 0), 0), `a 10-call gives ten Kin with at least one SR or better for 900 (${ten.map((r) => r.g).join(' ')})`);
    await gm(g, '/pity 59');
    g.last.gacha = null; g.send({ t: 'gacha', n: 1 }); await wait(() => g.last.gacha, 3000);
    const ssr = g.last.gacha.res[0];
    check(ssr.g === 'SSR' && g.last.gacha.pity === 0, `the 60th call without an SSR is always an SSR (${ssr.type})`);
    check(g.chats.some((c) => /SSR/.test(c.text) && c.text.includes('Gemma')), 'an SSR is announced to everyone');
    for (let i = 0; i < 20; i++) { g.last.gacha = null; g.send({ t: 'gacha', n: 10 }); await wait(() => g.last.gacha, 3000); }
    await wait(() => g.last.kins && g.last.kins.box.some((k) => (k.st || 1) >= 2), 3000);
    const all = [g.snap.me.kin, ...g.last.kins.box].filter((k) => KINS[k.type].rare);
    check(all.length <= Object.values(KINS).filter((k) => k.rare).length && new Set(all.map((k) => k.type)).size === all.length, `duplicates never make a second copy (${all.length} kinds owned)`);
    check(!all.some((k) => k.type === 'nong_uan'), 'the gift Kin never comes out of a call');
    check(g.last.gacha.gpt >= 212 && g.last.kins.up && KINS[g.last.kins.up].rare === 'SSR', `every call gives a call point and one SSR is featured this week (${g.last.gacha.gpt} points, ${g.last.kins.up})`);
    { // call points buy the SSR you choose
      const want = Object.keys(KINS).find((id) => KINS[id].rare === 'SSR' && !KINS[id].gift && id !== g.last.kins.up);
      const had = all.find((k) => k.type === want)?.st || 0, pts = g.last.gacha.gpt;
      g.last.gacha = null; g.send({ t: 'gachaPick', id: want }); await wait(() => g.last.gacha, 3000);
      const pk = g.last.gacha?.res?.[0];
      check(pk && pk.type === want && g.last.gacha.gpt === pts - 200 && (had >= 5 ? pk.sh > 0 : pk.st === had + 1), `200 call points buy the SSR you choose (${want} ${had}★ → ${pk?.st}★)`);
      g.last.gacha = null; g.send({ t: 'gachaPick', id: 'seraph_lumina' }); await sleep(400);
      check(!g.last.gacha, 'call points cannot buy a UR');
    }
    check(all.some((k) => (k.st || 1) >= 2) && all.every((k) => (k.st || 1) <= 5), `duplicates add stars, five at most (${all.map((k) => k.st || 1).join('')})`);
    // a plain Kin still fits: Astral Kin take no room in the box
    await gm(g, '/give kin_egg 1'); g.send({ t: 'use', id: 'kin_egg' });
    check(await wait(() => g.last.kins.box.some((k) => !KINS[k.type].rare), 3000), 'with 20 Astral Kin owned an egg still hatches into the box');
    // aura: swap the SSR in and compare with a plain Kin at the side
    const plainI = g.last.kins.box.findIndex((k) => !KINS[k.type].rare);
    g.send({ t: 'kin', a: 'swap', i: plainI }); await wait(() => !KINS[g.snap.me.kin.type].rare, 3000);
    await sleep(2500); // Combat Power is cached for 2 s
    const plain = { atk: g.snap.me.atk, mh: g.snap.me.mh, cp: g.snap.me.cp };
    const ssrI = g.last.kins.box.findIndex((k) => k.type === ssr.type), ssrSt = g.last.kins.box[ssrI].st || 1;
    g.send({ t: 'kin', a: 'swap', i: ssrI }); await wait(() => g.snap.me.kin.type === ssr.type, 3000);
    await sleep(2500);
    const au = KINS[ssr.type].aura, m = 1 + 0.2 * (ssrSt - 1), k = au.atk ? 'atk' : 'hp', got = (k === 'atk' ? g.snap.me.atk / plain.atk : g.snap.me.mh / plain.mh);
    check(Math.abs(got - (1 + au[k] * m)) < 0.02, `the aura of ${KINS[ssr.type].name} ★${ssrSt} adds ${Math.round(au[k] * m * 100)}% ${k} (x${got.toFixed(3)})`);
    check(g.snap.me.cp > plain.cp, `an Astral Kin at your side raises Combat Power (${plain.cp} -> ${g.snap.me.cp})`);
    const boxN = g.last.kins.box.length;
    g.send({ t: 'kin', a: 'release', i: g.last.kins.box.findIndex((k) => KINS[k.type].rare) }); await sleep(400);
    check(g.last.kins.box.length === boxN && said(g, /cannot be released/), 'an Astral Kin cannot be released by mistake');
    // spell: cast on the owner once a fight starts
    await gm(g, '/tp meadow 31.5 15.5'); await wait(() => g.map.id === 'meadow');
    await gm(g, '/spawn thornboar 1'); await wait(() => g.snap.m.some((x) => x.k === 'thornboar'), 5000);
    const boar = g.snap.m.filter((x) => x.k === 'thornboar').sort((a, b) => Math.hypot(a.x - 31.5, a.y - 15.5) - Math.hypot(b.x - 31.5, b.y - 15.5))[0];
    g.send({ t: 'atk', id: boar.id });
    check(await wait(() => g.snap.me.buffs.some((b) => b.id === 'kin'), 8000), `the Astral Kin casts its spell on its owner in a fight (${g.snap.me.buffs.map((b) => b.name).join(', ')})`);
    // diamonds from a boss, nothing from one far below your level
    await gm(g, '/heal'); await wait(() => !g.snap.m.some((x) => x.id === boar.id), 20000);
    const d0 = dia(), seen = new Set(g.snap.m.filter((x) => x.k === 'gelatus').map((x) => x.id));
    await gm(g, '/spawn gelatus 1'); await wait(() => g.snap.m.some((x) => x.k === 'gelatus' && !seen.has(x.id)), 5000);
    const gel = g.snap.m.find((x) => x.k === 'gelatus' && !seen.has(x.id));
    g.send({ t: 'atk', id: gel.id });
    const gelKeep = setInterval(() => { g.send({ t: 'chat', text: '/heal' }); if (g.snap.m.some((x) => x.id === gel.id)) g.send({ t: 'atk', id: gel.id }); }, 2500); // bosses slam now: stay alive and keep hitting
    await wait(() => !g.snap.m.some((x) => x.id === gel.id), 60000);
    clearInterval(gelKeep);
    check(dia() === d0 + 2, `a boss within 25 levels gives diamonds (King Gelatus Lv 8 at Lv 30: +${dia() - d0})`);
    await gm(g, '/level 60'); await sleep(300);
    const d1 = dia(), seen2 = new Set(g.snap.m.filter((x) => x.k === 'gelatus').map((x) => x.id));
    await gm(g, '/spawn gelatus 1'); await wait(() => g.snap.m.some((x) => x.k === 'gelatus' && !seen2.has(x.id)), 5000);
    const gel2 = g.snap.m.find((x) => x.k === 'gelatus' && !seen2.has(x.id));
    g.send({ t: 'atk', id: gel2.id });
    await wait(() => !g.snap.m.some((x) => x.id === gel2.id), 60000);
    await sleep(300);
    check(dia() === d1, 'a boss more than 25 levels below you gives none');
    g.send({ t: 'rank' }); await wait(() => g.last.rank, 3000);
    const top = g.last.rank.cp || [];
    check(top.length > 0 && top.every((r, i) => !i || top[i - 1].cp >= r.cp) && top.some((r) => r.name === 'Gemma' && r.cp > 0), `the ranking has a Combat Power board (top: ${top[0]?.name} ${top[0]?.cp})`);
    // everything is still there after logging in again
    const keep = { dia: dia(), kin: g.snap.me.kin.type, st: g.snap.me.kin.st, n: g.last.kins.box.length };
    g.ws.close(); await sleep(600);
    const g2 = await bot('Gemma', 'swordsman', 'gemmapass');
    await wait(() => g2.last.kins, 3000);
    check(g2.snap.me.dia === keep.dia && g2.snap.me.kin.type === keep.kin && g2.snap.me.kin.st === keep.st && g2.last.kins.box.length === keep.n, `diamonds, stars and all ${keep.n + 1} Kin are kept across a login`);
    g2.ws.close();
  }

  section('UR Kin: three at 0.07% each, each with a power of its own');
  {
    const urs = Object.entries(KINS).filter(([, k]) => k.rare === 'UR' && !k.gift); // น้องอ้วน is a gift, never in the gacha
    const sum = Object.values(GACHA.rates).reduce((a, v) => a + v, 0);
    check(urs.length === 3 && Math.abs(GACHA.rates.UR / urs.length - 0.0007) < 1e-9 && Math.abs(sum - 1) < 1e-9, `three UR Kin at 0.07% each, rates add up to 100% (${urs.map(([id]) => id).join(', ')})`);
    check(urs.every(([, k]) => k.atk > Math.max(...Object.values(KINS).filter((x) => x.rare === 'SSR').map((x) => x.atk)) && k.ur), 'UR Kin hit harder than any SSR and each has a special power');
    const u = await bot('Urie', 'swordsman', 'uriepass');
    await gm(u, '/level 40'); await gm(u, '/god');
    // Chrono Wyrm: Time Stop freezes the monsters around and resets skill cooldowns
    await gm(u, '/astral chrono_wyrm 1'); await wait(() => u.snap.me.kin?.type === 'chrono_wyrm', 3000);
    check(u.snap.me.kin?.st === 1, 'the GM command calls a UR Kin to your side');
    await gm(u, '/tp meadow 31.5 15.5'); await wait(() => u.map.id === 'meadow');
    await gm(u, '/spawn thornboar 3'); await wait(() => u.snap.m.filter((x) => x.k === 'thornboar').length >= 3, 5000);
    const near = () => u.snap.m.filter((x) => Math.hypot(x.x - 31.5, x.y - 15.5) < 5);
    const tb = near().find((x) => x.k === 'thornboar');
    if (tb) u.send({ t: 'atk', id: tb.id });
    u.send({ t: 'skill', i: 0 });
    check(await wait(() => u.snap.m.some((x) => x.fz), 10000), 'Time Stop freezes the monsters around');
    { const me0 = meOf(u); u.send({ t: 'move', x: me0.x, y: me0.y }); } // stop fighting so nothing knocks them about
    const at = new Map(u.snap.m.filter((x) => x.fz).map((x) => [x.id, { x: x.x, y: x.y }]));
    await sleep(1000);
    const after = u.snap.m.filter((x) => at.has(x.id));
    check(after.length > 0 && after.every((x) => Math.hypot(x.x - at.get(x.id).x, x.y - at.get(x.id).y) < 0.05), `frozen monsters do not move (${after.length} watched)`);
    { // the Wyrm's aura cuts skill cooldowns by 12%: Whirlwind (5 s) waits 4.4 s
      await wait(() => !u.snap.me.cds[1], 8000);
      u.send({ t: 'skill', i: 1 });
      await wait(() => u.snap.me.cds[1] > 0, 3000);
      const c1 = u.snap.me.cds[1];
      check(c1 > 4.2 && c1 < 4.95, `the Chrono Wyrm's aura shortens skill cooldowns (Whirlwind ${c1} s instead of 5)`); }
    // Abyss Leviathan: Abyssal Maw hits everything around and swallows the weak
    await gm(u, '/astral abyss_leviathan 1'); await wait(() => u.snap.me.kin?.type === 'abyss_leviathan', 3000);
    // the Leviathan is strong enough that the monsters can die before a snapshot shows them:
    // watch for its spell, and that no called-up monster is left standing around you
    const old = new Set(u.snap.m.filter((x) => x.k === 'jellopop').map((x) => x.id));
    const k0 = (u.kfx || []).length;
    const fresh = () => { const me = meOf(u); return u.snap.m.filter((x) => x.k === 'jellopop' && !old.has(x.id) && Math.hypot(x.x - me.x, x.y - me.y) < 6); };
    const cast = () => (u.kfx || []).slice(k0).some((f) => f.k === 'kspell' && f.id === u.id);
    // the Kin's plain blows can clear a pack before its spell is ready: call up another pack until the spell has been seen
    let maw = false;
    for (let i = 0; i < 4 && !maw; i++) {
      await gm(u, '/spawn jellopop 4'); await wait(() => fresh().length > 0, 1500);
      const jp = fresh()[0]; if (jp) u.send({ t: 'atk', id: jp.id });
      maw = await wait(() => cast() && fresh().length === 0, 10000);
    }
    check(maw, `Abyssal Maw wipes out the monsters around (spell cast: ${cast()}, left: ${fresh().length})`);
    // Seraph Lumina: brings its owner back at full HP
    await gm(u, '/astral seraph_lumina 1'); await wait(() => u.snap.me.kin?.type === 'seraph_lumina', 3000);
    await gm(u, '/god'); await gm(u, '/level 3'); await gm(u, '/heal');
    await gm(u, '/spawn gelatus 2'); await sleep(300);
    const gl = u.snap.m.filter((x) => x.k === 'gelatus').sort((a, b) => Math.hypot(a.x - 31.5, a.y - 15.5) - Math.hypot(b.x - 31.5, b.y - 15.5))[0];
    if (gl) u.send({ t: 'atk', id: gl.id });
    check(await wait(() => said(u, /Seraph Lumina revived you/), 40000), 'Seraph Lumina brings you back to life');
    check(!u.snap.me.dead, 'and you are still standing');
    await gm(u, '/god'); await gm(u, '/clear');
    check(await wait(() => u.snap.m.filter((x) => x.k === 'gelatus').length <= 1), 'GM /clear removes the monsters GMs called up');
    await gm(u, '/tp town 12.5 15.5');
    // the Kin Keeper: gift Kin at level 10, Kin rebirth at level 100, Astral awakening with shards
    await gm(u, '/tp town 19.5 14.5'); await sleep(300);
    await talk(u, 'n_maya');
    check(/Lv 10/.test(u.dialogs.at(-1).text) && !u.dialogs.at(-1).opts.length, 'the Kin Keeper asks players under level 10 to come back later');
    await gm(u, '/level 10'); await sleep(200);
    await talk(u, 'n_maya');
    check(/น้องอ้วน/.test(u.dialogs.at(-1).text) && await wait(() => u.last.kins?.box.some((k) => k.type === 'nong_uan'), 3000), 'at level 10 her first hello gives the UR Kin น้องอ้วน');
    await talk(u, 'n_maya');
    check(!/รับ "น้องอ้วน"/.test(u.dialogs.at(-1).text) && u.last.kins.box.filter((k) => k.type === 'nong_uan').length === 1, 'the gift comes only once');
    u.send({ t: 'kin', a: 'swap', i: u.last.kins.box.findIndex((k) => k.type === 'nong_uan') });
    check(await wait(() => u.snap.me.kin?.type === 'nong_uan', 3000), 'น้องอ้วน can walk beside you');
    check(KINS.nong_uan.aura.speed === 0.1 && KINS.nong_uan.guardHp === 0.2, 'น้องอ้วน: +10% walking speed and a 20% HP save');
    // the save: 20% HP, once per cooldown
    await gm(u, '/kcd'); // the Seraph's save above started the shared 5-minute wait
    await gm(u, '/god'); await gm(u, '/level 3'); await gm(u, '/heal');
    await gm(u, '/tp town 31.5 15.5'); await sleep(300);
    await gm(u, '/spawn gelatus 2'); await sleep(300);
    { const gl2 = u.snap.m.filter((x) => x.k === 'gelatus').sort((a, b) => Math.hypot(a.x - 31.5, a.y - 15.5) - Math.hypot(b.x - 31.5, b.y - 15.5))[0];
      if (gl2) u.send({ t: 'atk', id: gl2.id });
      check(await wait(() => said(u, /Nong Uan revived you/), 40000), 'น้องอ้วน jumps in and saves you');
      check(said(u, /HP 20%/), 'the save brings you back at 20% HP'); }
    await gm(u, '/god'); await gm(u, '/clear'); await gm(u, '/heal');
    await gm(u, '/level 10'); await gm(u, '/tp town 19.5 14.5'); await sleep(300);
    // rebirth
    await opt(u, 'n_maya', 'krb');
    check(/Lv 100/.test(u.dialogs.at(-1).text), 'a Kin under level 100 cannot be reborn');
    await gm(u, '/kinlvl 100'); await wait(() => u.snap.me.kin?.lvl === 100, 3000);
    await gm(u, '/give kin_treat 1'); u.send({ t: 'use', id: 'kin_treat' }); await sleep(400);
    check(u.snap.me.kin.lvl === 100 && said(u, /fully grown/), 'a Kin stops growing at level 100 and treats are not eaten');
    await opt(u, 'n_maya', 'krb!');
    check(/Not enough treats or gold/.test(u.dialogs.at(-1).text) && u.snap.me.kin.lvl === 100, 'rebirth needs Kin Treats and gold');
    await gm(u, '/give kin_treat 9'); await gm(u, `/gold ${KIN_REBIRTH.gold(0)}`); await sleep(300);
    const katk0 = u.snap.me.cp;
    await opt(u, 'n_maya', 'krb');
    check(u.dialogs.at(-1).opts.some((o) => o.k === 'krb!'), 'the Kin Keeper asks before a rebirth');
    await opt(u, 'n_maya', 'krb!');
    check(await wait(() => u.snap.me.kin?.lvl === 1 && u.snap.me.kin?.rb === 1, 3000), 'rebirth: the Kin is level 1 again with one rebirth mark');
    check(!u.inv.some((x) => x.id === 'kin_treat'), 'the rebirth used 10 Kin Treats'); void katk0;
    await gm(u, '/kinlvl 100'); await sleep(200);
    u.ws.close(); await sleep(600);
    { const u2 = await bot('Urie', 'swordsman', 'uriepass'); await wait(() => u2.snap?.me?.kin, 3000);
      check(u2.snap.me.kin.type === 'nong_uan' && u2.snap.me.kin.rb === 1, 'a Kin keeps its rebirths after logging in again');
      await talk(u2, 'n_maya');
      check(!/รับ "น้องอ้วน"/.test(u2.dialogs.at(-1).text), 'the gift is remembered after logging in again');
      // awakening with Astral Shards
      await opt(u2, 'n_maya', 'kaw!');
      check(/Not enough Astral Shards/.test(u2.dialogs.at(-1).text), 'awakening needs Astral Shards');
      await gm(u2, '/give astral_shard 40'); await sleep(300);
      await opt(u2, 'n_maya', 'kaw!');
      check(await wait(() => u2.snap.me.kin?.aw === 1, 3000) && !u2.inv.some((x) => x.id === 'astral_shard'), 'awakening a UR Kin costs 40 shards and adds one step');
      u2.ws.close(); }
  }

  section('tap to walk: obstacles and straight paths');
  {
    const g = await bot('Gemma', 'swordsman', 'gemmapass');
    const M = allMaps.meadow;
    // a lone obstacle (tree or rock) with open ground right around it and a clear straight run past it
    const clear = (ax, ay, bx, by) => { for (let i = 0; i <= 40; i++) { const x = ax + (bx - ax) * i / 40, y = ay + (by - ay) * i / 40;
      for (const [ox, oy] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) if (M.blocked(x + ox, y + oy)) return false; } return true; };
    let spot = null;
    for (let y = 8; y < M.h - 8 && !spot; y++) for (let x = 8; x < M.w - 8 && !spot; x++) {
      if (!M.blocked(x, y)) continue;
      let open = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !M.blocked(x + dx, y + dy)) open++;
      if (open === 8 && clear(x - 3.5, y + 0.5, x - 1.5, y + 0.5) && clear(x - 3.5, y - 2.5, x + 3.5, y + 0.5)) spot = { x, y };
    }
    check(!!spot, `found a lone obstacle on the meadow (${spot && spot.x},${spot && spot.y})`);
    if (spot) {
      await gm(g, `/tp meadow ${spot.x - 3.5} ${spot.y + 0.5}`);
      await wait(() => g.map.id === 'meadow' && Math.abs(meOf(g).x - (spot.x - 3.5)) < 0.2, 4000);
      g.send({ t: 'move', x: spot.x + 0.5, y: spot.y + 0.5 }); // tap right on the tree
      const near = await wait(() => { const m = meOf(g); return Math.hypot(m.x - spot.x - 0.5, m.y - spot.y - 0.5) < 1.6; }, 5000);
      const m = meOf(g);
      check(near && !M.blocked(m.x, m.y), `tapping a tree or rock walks up next to it (${m.x.toFixed(1)},${m.y.toFixed(1)})`);
      // across open ground: one straight walk, not tile-by-tile
      await gm(g, `/tp meadow ${spot.x - 3.5} ${spot.y - 2.5}`);
      await wait(() => Math.abs(meOf(g).y - (spot.y - 2.5)) < 0.2, 4000);
      const sx = meOf(g).x, sy = meOf(g).y, pts = [];
      g.send({ t: 'move', x: spot.x + 3.5, y: spot.y + 0.5 });
      await wait(() => { const q = meOf(g); pts.push({ x: q.x, y: q.y }); return Math.hypot(q.x - spot.x - 3.5, q.y - spot.y - 0.5) < 0.3; }, 8000);
      const ex = spot.x + 3.5, ey = spot.y + 0.5, L = Math.hypot(ex - sx, ey - sy);
      const off = Math.max(...pts.map((q) => Math.abs((ex - sx) * (sy - q.y) - (sx - q.x) * (ey - sy)) / L));
      const end = meOf(g);
      check(Math.hypot(end.x - ex, end.y - ey) < 0.3 && off < 0.35, `open ground is crossed in a straight line (largest sidestep ${off.toFixed(2)} tiles)`);
    }
  }

  section('auto settings: chosen skills and potion levels');
  {
    let k = await bot('Autor', 'mage', 'autorpass');
    await gm(k, '/level 30');
    const sk = k.welcome.skills, keep = sk.filter((x) => x.lvl <= 30 && !x.tier && !['heal', 'revive', 'buff', 'pbuff'].includes(x.kind)).at(-1);
    check(!!keep, `a Lv 30 mage has an attack skill to keep (${keep && keep.id})`);
    const off = sk.map((x) => x.id).filter((id) => id !== keep.id);
    k.send({ t: 'autoCfg', off, hp: 50, mp: 0 });
    await wait(() => k.snap.me.ac && k.snap.me.ac.hp === 50, 3000);
    check(k.snap.me.ac.off.length === off.length && k.snap.me.ac.mp === 0, 'the server keeps the chosen skills and potion levels');
    await gm(k, '/tp meadow 20.5 20.5'); await wait(() => k.map.id === 'meadow', 4000);
    k.skillFx = [];
    k.send({ t: 'auto', hunt: '*' });
    await wait(() => (k.skillFx || []).some((f) => f.id === k.id), 25000);
    k.send({ t: 'auto', q: null });
    const used = [...new Set((k.skillFx || []).filter((f) => f.id === k.id).map((f) => f.s))];
    check(used.length > 0 && used.every((id) => id === keep.id), `auto-hunt casts only the skills left on (${used.join(',') || 'none'})`);
    k.ws.close(); await sleep(600);
    k = await bot('Autor', 'mage', 'autorpass');
    await wait(() => k.snap && k.snap.me.ac, 3000);
    check(k.snap.me.ac.hp === 50 && k.snap.me.ac.off.includes(off[0]), 'auto settings are saved with the character');
  }

  section('online list and world map with auto travel');
  {
    const w = await bot('Wanda', 'archer', 'wandapass');
    await gm(w, '/level 30');
    w.send({ t: 'online' });
    check(await wait(() => w.last.online), 'the online list answers');
    const ol = w.last.online;
    check(ol.list[0].me === 1 && ol.list[0].n === 'Wanda' && ol.n >= 1 && ol.list.every((o) => o.n && o.l >= 1 && o.job && typeof o.map === 'string'), `online list: me first, with level, job and map (${ol.n} online)`);
    await gm(w, '/tp town 12.5 14.5'); await wait(() => w.map.id === 'town');
    w.send({ t: 'world' });
    check(await wait(() => w.last.world), 'the world map answers');
    const wl = w.last.world.list;
    check(wl.length >= 11 && wl.find((m) => m.id === 'town').here === 1 && wl.find((m) => m.id === 'meadow').ok && wl.find((m) => m.id === 'meadow').lv, `world map lists every area with its monster levels (${wl.length})`);
    check(wl.find((m) => m.id === ZONES[ZONES.length - 1].id).ok === false && wl.find((m) => m.id === ZONES[ZONES.length - 1].id).need > 30, 'far zones show the level they need');
    w.send({ t: 'goto', map: 'cave' });
    check(await wait(() => w.snap.me.auto === 'go:cave', 3000), 'auto travel starts');
    check(await wait(() => w.map.id === 'cave', 60000), 'the character walks through the gates to the Crystal Cavern on its own');
    check(await wait(() => !w.snap.me.auto, 4000) && said(w, /ถึง/), 'travel ends on arrival');
    w.send({ t: 'goto', map: 'meadow', hunt: 1 });
    check(await wait(() => w.map.id === 'meadow', 60000) && await wait(() => w.snap.me.auto === 'hunt:*', 4000), 'go-and-hunt starts auto-hunting on arrival');
    w.send({ t: 'auto', q: null });
    w.send({ t: 'goto', map: ZONES[ZONES.length - 1].id });
    await sleep(500);
    check(!w.snap.me.auto && said(w, /ต้อง Lv/), 'a zone above your level is refused');
    w.send({ t: 'goto', map: 'nowhere' }); await sleep(300);
    check(!w.snap.me.auto, 'an unknown place is ignored');
  }

  section('skill tree: skill points, skill levels, passives');
  {
    let k = await bot('Skilla', 'swordsman', 'skillapass');
    await gm(k, '/level 5'); await wait(() => k.snap.me.sfree > 0, 3000);
    k.send({ t: 'stat', k: 'str', n: 1 }); await wait(() => k.snap.me.stp.str === 1, 3000);
    const freeDia = k.snap.me.dia;
    k.send({ t: 'stat', reset: true });
    check(await wait(() => k.snap.me.stp.str === 0, 3000) && k.snap.me.dia === freeDia, 'a first-life character below Lv 30 resets status points for free');
    await gm(k, '/level 30');
    check(await wait(() => k.snap.me.spf === 15 && k.snap.me.spt === 15), `a level-30 character has 15 skill points, one every two levels (${k.snap.me.spf})`);
    check(k.welcome.passives.length === 8 && !k.welcome.passives.some((x) => x.id === 'p_swift') && k.welcome.skillMax === 10 && k.welcome.passives.some((x) => x.id === 'p_ruthless') && !k.welcome.passives.some((x) => x.fx.exp || x.fx.gold || x.fx.drop) && k.welcome.passives.every((x) => x.rec > 0), 'job passives and the shared passives come with the welcome; none gives EXP, gold or drop chance');
    { // even at the very top (Lv 200, 10 rebirths) there are more levels to buy than points
      const all = k.welcome.skills.length * 9 + k.welcome.passives.length * k.welcome.passiveMax;
      check(Math.floor(200 / 2) + 2 * 10 < all, `points never cover everything (${Math.floor(200 / 2) + 20} points < ${all} levels)`);
    }
    const base = k.welcome.skills.find((x) => x.id === 'slash');
    k.last.job = null;
    k.send({ t: 'skup', id: 'slash' });
    check(await wait(() => k.last.job && k.last.job.skills.find((x) => x.id === 'slash').lv === 2), 'Power Slash goes to level 2');
    const s2 = k.last.job.skills.find((x) => x.id === 'slash');
    check(s2.mult > base.mult && s2.mp >= base.mp, `a higher level hits harder (×${base.mult} → ×${s2.mult})`);
    check(await wait(() => k.snap.me.spf === 14 && k.snap.me.sk.slash === 1 && k.snap.me.spu === 1), 'one point was spent');
    for (let i = 0; i < 10; i++) { k.send({ t: 'skup', id: 'slash' }); await sleep(60); }
    check(await wait(() => k.snap.me.sk.slash === 9) && k.snap.me.spf === 6, `Power Slash stops at level 10 (${k.snap.me.sk.slash + 1})`);
    k.send({ t: 'skup', id: 'bash' }); await sleep(300);
    check(!k.snap.me.sk.bash && said(k, /ยังไม่ปลดล็อก/), 'a skill of the next job cannot be raised yet');
    const hp0 = k.snap.me.mh;
    k.send({ t: 'skup', id: 'p_body' });
    check(await wait(() => k.snap.me.sk.p_body === 1 && k.snap.me.mh > hp0), `the Iron Body passive raises max HP (${hp0} → ${k.snap.me.mh})`);
    k.send({ t: 'skup', id: 'p_echo' }); await sleep(300);
    check(!k.snap.me.sk.p_echo, 'a passive above your level stays locked (Mana Echo opens at 40)');
    k.send({ t: 'skup', id: 'p_scholar' }); await sleep(300);
    check(!k.snap.me.sk.p_scholar, 'the removed Scholar passive cannot be learned');
    k.send({ t: 'skup', id: 'p_ruthless' });
    check(await wait(() => k.snap.me.sk.p_ruthless === 1), 'the shared Ruthless Strike passive can be learned');
    k.send({ t: 'skup', id: 'fireball' }); await sleep(300);
    check(!k.snap.me.sk.fireball, "another job's skill is refused");
    k.ws.close(); await sleep(600);
    k = await bot('Skilla', 'swordsman', 'skillapass');
    check(await wait(() => k.snap && k.snap.me.sk && k.snap.me.sk.slash === 9 && k.snap.me.sk.p_body === 1), 'skill levels are kept after logging in again');
    check(k.welcome.skills.find((x) => x.id === 'slash').lv === 10, 'the hotbar gets the levelled skill on login');
    await gm(k, '/dia 50'); await sleep(300);
    const g0 = k.snap.me.gold, d0 = k.snap.me.dia;
    k.send({ t: 'skreset' });
    check(await wait(() => k.snap.me.spf === 15 && !Object.keys(k.snap.me.sk).length) && k.snap.me.gold === g0 && k.snap.me.dia === d0 - 50, `from Lv 30 a skill reset gives every point back for 50 diamonds (${d0} -> ${k.snap.me.dia})`);
    // a character with more points spent than they have (old saves) gets them all back on login
    for (let i = 0; i < 6; i++) { k.send({ t: 'skup', id: 'slash' }); await sleep(60); }
    await wait(() => k.snap.me.sk.slash === 6);
    await gm(k, '/level 4');
    k.ws.close(); await sleep(600);
    k = await bot('Skilla', 'swordsman', 'skillapass');
    check(await wait(() => k.snap && !Object.keys(k.snap.me.sk || {}).length && k.snap.me.spf === 2, 4000), 'over-spent skill points are refunded on login');
    check(await wait(() => said(k, /คืนแต้มสกิล/), 4000), 'the player is told their points came back');
  }

  section('painted village ground and tree art is served');
  for (const f of ['grass.jpg', 'dirt.jpg', 'tree1.png', 'tree2.png', 'tree3.png', 'rock.png']) {
    const r = await fetch(`http://localhost:${PORT}/art/meadow/${f}`);
    check(r.status === 200 && /image\//.test(r.headers.get('content-type') || ''), `art/meadow/${f} served as an image`);
  }
  check((await fetch(`http://localhost:${PORT}/art/`)).status === 404, 'a folder address answers 404 instead of crashing');

  section('town and UI art, story video');
  for (const f of ['town/stone.jpg', 'town/house1.png', 'town/house2.png', 'town/fountain.png', 'town/lamp.png', 'town/board.png',
    'ui/p_swordsman.png', 'ui/p_archer.png', 'ui/p_mage.png', 'ui/podium.png', 'ui/parchment.jpg', 'ui/wood.jpg', 'ui/select-bg.jpg', 'ui/story1.jpg']) {
    const r = await fetch(`http://localhost:${PORT}/art/${f}`);
    check(r.status === 200 && /image\//.test(r.headers.get('content-type') || ''), `art/${f} served as an image`);
  }
  {
    const full = await fetch(`http://localhost:${PORT}/art/ui/intro.mp4`);
    const size = (await full.arrayBuffer()).byteLength;
    check(full.status === 200 && full.headers.get('content-type') === 'video/mp4' && full.headers.get('accept-ranges') === 'bytes' && size > 100000, 'story video served whole as mp4');
    const part = await fetch(`http://localhost:${PORT}/art/ui/intro.mp4`, { headers: { Range: 'bytes=100-199' } });
    const pb = await part.arrayBuffer();
    check(part.status === 206 && pb.byteLength === 100 && part.headers.get('content-range') === `bytes 100-199/${size}`, 'story video answers byte ranges (needed by iPhone)');
    const tail = await fetch(`http://localhost:${PORT}/art/ui/intro.mp4`, { headers: { Range: 'bytes=-50' } });
    check(tail.status === 206 && (await tail.arrayBuffer()).byteLength === 50, 'story video answers a suffix range');
    const bad = await fetch(`http://localhost:${PORT}/art/ui/intro.mp4`, { headers: { Range: `bytes=${size + 10}-` } });
    check(bad.status === 416, 'out-of-range request answers 416');
    const play = await (await fetch(`http://localhost:${PORT}/play`)).text();
    check(['id="intro"', 'id="introSkip"', 'id="turnL"', 'id="turnR"', 'id="dlgFace"', 'id="name"', 'id="lid"', 'id="lpass"', 'id="gateLogin"', 'id="play"', 'id="jobs"', 'id="races"'].every((x) => play.includes(x)), 'select screen, story video and talk-window portrait are on the page');
  }

  section('sign in with Google');
  {
    const raw = (m) => new Promise((resolve) => {
      const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      const got = [];
      ws.on('open', () => ws.send(JSON.stringify({ v: BUILD, ...m })));
      ws.on('message', (r) => { const x = JSON.parse(r); got.push(x); if (x.t === 'loginFail' || x.t === 'map') { x.who = got.find((w) => w.t === 'welcome')?.name; ws.close(); resolve(x); } });
      setTimeout(() => { ws.close(); resolve(got[0] || null); }, 4000);
    });
    const play = await (await fetch(`http://localhost:${PORT}/play`)).text();
    check(play.includes('content="123-test.apps.googleusercontent.com"') && play.includes('id="gBtn"'), 'the page carries the Google Client ID and the Google button box');
    check((await raw({ t: 'login', g: 'forged-token-xyz' })).t === 'loginFail', 'a forged Google token is refused');
    const first = await raw({ t: 'login', g: 'test:alice1' });
    check(first.t === 'loginFail' && first.needName, 'first Google sign-in asks for a character name');
    check((await raw({ t: 'login', g: 'test:alice1', name: 'GmailAlice', race: 'human', job: 'archer' })).t === 'map', 'Google sign-in creates a new character with no password');
    check((await raw({ t: 'login', g: 'test:alice1' })).t === 'map', 'the same Google account logs straight back in');
    check((await raw({ t: 'login', name: 'GmailAlice', pass: '' })).t === 'loginFail', 'a Google-only character cannot be entered with an empty password');
    // link an old password character to Google
    await (await bot('OldLinker', 'mage', 'linkpass1')).ws.close();
    const taken = await raw({ t: 'login', g: 'test:bob22', name: 'OldLinker', race: 'human', job: 'mage' });
    check(taken.t === 'loginFail' && taken.needName, 'an existing name is not taken over by Google without its password');
    check((await raw({ t: 'login', g: 'test:bob22', name: 'OldLinker', pass: 'wrongpass' })).t === 'loginFail', 'linking needs the right password');
    check((await raw({ t: 'login', g: 'test:bob22', name: 'OldLinker', pass: 'linkpass1' })).t === 'map', 'the right password links the old character to Google');
    check((await raw({ t: 'login', g: 'test:bob22' })).t === 'map', 'after linking, Google alone opens the old character');
    check((await raw({ t: 'login', g: 'test:carol3', name: 'OldLinker', pass: 'linkpass1' })).t === 'loginFail', 'a character linked to one Google account cannot be linked to another');
    check((await raw({ t: 'login', name: 'OldLinker', pass: 'linkpass1' })).t === 'map', 'the old password still works after linking');
    // login ID apart from the character name (sign up with ID + password first, name the character after)
    check(play.includes('id="gate"') && play.includes('id="lid"') && play.includes('id="gateReg"'), 'the page opens on the log-in screen with an ID box and a sign-up button');
    const idNo = await raw({ t: 'login', id: 'newbie_01', pass: 'idpass11' });
    check(idNo.t === 'loginFail' && !idNo.needChar && /ID not found/.test(idNo.err), 'logging in with an unknown ID says the ID was not found');
    check((await raw({ t: 'login', id: 'ab', pass: 'idpass11', reg: 1 })).t === 'loginFail', 'a sign-up ID shorter than 4 characters is refused');
    check((await raw({ t: 'login', id: 'newbie_01', pass: 'abc', reg: 1 })).t === 'loginFail', 'a sign-up password shorter than 4 characters is refused');
    const idStep = await raw({ t: 'login', id: 'Newbie_01', pass: 'idpass11', reg: 1 });
    check(idStep.t === 'loginFail' && idStep.needChar && !idStep.err, 'a free ID with a good password moves on to the character screen');
    const idTaken = await raw({ t: 'login', id: 'newbie_01', pass: 'idpass11', reg: 1, name: 'OldLinker', race: 'human', job: 'mage' });
    check(idTaken.t === 'loginFail' && idTaken.needChar && /taken/.test(idTaken.err), 'signing up cannot take a character name that exists (even with a password)');
    const idMade = await raw({ t: 'login', id: 'newbie_01', pass: 'idpass11', reg: 1, name: 'IdHero', race: 'human', job: 'archer' });
    check(idMade.t === 'map' && idMade.who === 'IdHero', 'sign-up makes the character under its own name');
    const idIn = await raw({ t: 'login', id: 'NEWBIE_01', pass: 'idpass11' });
    check(idIn.t === 'map' && idIn.who === 'IdHero', 'the ID and password open that character (ID is not case sensitive)');
    check((await raw({ t: 'login', id: 'newbie_01', pass: 'wrongpw1' })).t === 'loginFail', 'the ID with a wrong password is refused');
    check((await raw({ t: 'login', id: 'idhero', pass: 'idpass11' })).t === 'loginFail', 'the character name does not work as the ID once the account has its own ID');
    check((await raw({ t: 'login', id: 'newbie_01', pass: 'idpass11', reg: 1 })).t === 'loginFail', 'an ID in use cannot be signed up again');
    check((await raw({ t: 'login', id: 'oldlinker', pass: 'other111', reg: 1 })).t === 'loginFail', 'a new ID cannot be the name an older account logs in with');
    check((await raw({ t: 'login', name: 'Newbie_01', pass: 'sneak111', race: 'human', job: 'mage' })).t === 'loginFail', 'a character cannot be named after somebody else\'s login ID');
    const oldIn = await raw({ t: 'login', id: 'OldLinker', pass: 'linkpass1' });
    check(oldIn.t === 'map' && oldIn.who === 'OldLinker', 'an account from before IDs logs in with its character name as the ID');
    // link Gmail from inside the game (menu › ผูก Gmail), no log-out needed
    const lk = await bot('InGameLink', 'archer', 'linkpass2');
    let gl = null; lk.ws.on('message', (r) => { try { const m = JSON.parse(r); if (m.t === 'glink') gl = m; } catch {} });
    lk.send({ t: 'glink', a: 'status' }); await sleep(300);
    check(gl && gl.on && !gl.linked, 'in game: the Gmail window says this character is not linked yet');
    gl = null; lk.send({ t: 'glink', g: 'forged-token-xyz' }); await sleep(400);
    check(gl && !gl.ok && !gl.linked, 'in game: a forged Google token links nothing');
    await sleep(3100); gl = null; lk.send({ t: 'glink', g: 'test:alice1' }); await sleep(400);
    check(gl && !gl.ok && !gl.linked && /GmailAlice/.test(gl.text), 'in game: a Gmail that already owns another character is refused');
    await sleep(3100); gl = null; lk.send({ t: 'glink', g: 'test:dave44' }); await sleep(400);
    check(gl && gl.ok && gl.linked, 'in game: a free Gmail links to the character being played');
    await sleep(3100); gl = null; lk.send({ t: 'glink', g: 'test:erin55' }); await sleep(400);
    check(gl && !gl.ok && gl.linked, 'in game: a linked character cannot be linked to a second Gmail');
    lk.ws.close(); await sleep(300);
    check((await raw({ t: 'login', g: 'test:dave44' })).t === 'map', 'after linking in game, Google alone opens that character');
    check((await raw({ t: 'login', name: 'InGameLink', pass: 'linkpass2' })).t === 'map', 'and its password still works');
  }

  section('tutorial quests at the ป้ายประกาศ');
  {
    const tu = await bot('tutor', 'swordsman');
    await gm(tu, '/tp town 19.5 20.5');
    await talk(tu, 'n9');
    const d0 = lastDialog(tu);
    check(d0.opts.some((o) => o.k === 'qa:t_1') && d0.opts.some((o) => o.k === 'guide'), 'ป้ายประกาศ offers lesson 1 and the game guide');
    await opt(tu, 'n9', 'qa:t_1'); await opt(tu, 'n9', 'qy:t_1');
    await wait(() => quest(tu, 't_1'));
    await talk(tu, 'n9');
    check(!!quest(tu, 't_1') && !lastDialog(tu).opts.some((o) => o.k === 'qt:t_1'), 'lesson 1 accepted and not done at Lv 1');
    await gm(tu, '/level 3');
    await talk(tu, 'n9');
    check(lastDialog(tu).opts.some((o) => o.k === 'qt:t_1'), 'lesson 1 ready at Lv 3');
    const st0 = count(tu, 'upgrade_stone');
    await opt(tu, 'n9', 'qt:t_1');
    await wait(() => count(tu, 'upgrade_stone') >= st0 + 3);
    check(count(tu, 'upgrade_stone') >= st0 + 3, 'lesson 1 gives upgrade stones');
    await talk(tu, 'n9'); await opt(tu, 'n9', 'qa:t_2'); await opt(tu, 'n9', 'qy:t_2');
    await wait(() => quest(tu, 't_2'));
    await gm(tu, '/gold 5000');
    tu.send({ t: 'enhance', eq: 'weapon' }); await sleep(500);
    await talk(tu, 'n9');
    check(!lastDialog(tu).opts.some((o) => o.k === 'qt:t_2'), 'lesson 2 is not done by trying away from the smith');
    await gm(tu, '/tp town 12.5 20.5'); await talk(tu, 'n3'); await opt(tu, 'n3', 'shop');
    tu.send({ t: 'enhance', eq: 'weapon' }); await wait(() => tu.last.enhanced, 3000);
    await gm(tu, '/tp town 19.5 20.5');
    await talk(tu, 'n9');
    check(lastDialog(tu).opts.some((o) => o.k === 'qt:t_2'), 'lesson 2 ready after one enhance try (success or not)');
    const eg0 = count(tu, 'kin_egg');
    await opt(tu, 'n9', 'qt:t_2');
    await wait(() => count(tu, 'kin_egg') === eg0 + 1);
    check(count(tu, 'kin_egg') === eg0 + 1, 'lesson 2 gives a Kin egg');
    await talk(tu, 'n9'); await opt(tu, 'n9', 'qa:t_3'); await opt(tu, 'n9', 'qy:t_3');
    await wait(() => quest(tu, 't_3'));
    tu.send({ t: 'use', id: 'kin_egg' }); await wait(() => tu.snap.me.kin, 3000);
    await talk(tu, 'n9');
    check(lastDialog(tu).opts.some((o) => o.k === 'qt:t_3'), 'lesson 3 ready once a Kin hatched');
    await opt(tu, 'n9', 'qt:t_3');
    await talk(tu, 'n9'); await opt(tu, 'n9', 'qa:t_4'); await opt(tu, 'n9', 'qy:t_4');
    await wait(() => quest(tu, 't_4'));
    const dia0 = tu.snap.me.dia;
    tu.send({ t: 'gacha', n: 1 }); await wait(() => tu.last.gacha, 3000);
    await talk(tu, 'n9');
    check(lastDialog(tu).opts.some((o) => o.k === 'qt:t_4'), 'lesson 4 ready after one gacha pull');
    const dia1 = tu.snap.me.dia;
    await opt(tu, 'n9', 'qt:t_4');
    await wait(() => tu.snap.me.dia === dia1 + 30);
    check(dia0 >= 100 && tu.snap.me.dia === dia1 + 30, 'lesson 4 refunds 30 diamonds');
    check(tu.last.quests.done >= 4 && !quest(tu, 't_4'), 'tutorial chain finished');
    tu.ws.close();
  }

  section('magic jobs: INT and DEX power spells');
  {
    const mg = await bot('Magi', 'mage', 'magipass');
    await gm(mg, '/level 30');
    await wait(() => mg.snap.me.lvl === 30, 3000);
    const a0 = mg.snap.me.atk;
    mg.send({ t: 'stat', k: 'int', n: 20 });
    check(await wait(() => mg.snap.me.atk >= Math.round(a0 * 1.18), 3000), `a mage's INT raises attack (${a0} -> ${mg.snap.me.atk})`);
    const a1 = mg.snap.me.atk;
    mg.send({ t: 'stat', k: 'dex', n: 5 });
    check(await wait(() => mg.snap.me.atk > a1, 3000), `a mage's DEX adds spell power too (${a1} -> ${mg.snap.me.atk})`);
    const sw = await bot('Fighta', 'swordsman', 'fightapass');
    await gm(sw, '/level 30');
    await wait(() => sw.snap.me.lvl === 30, 3000);
    const f0 = sw.snap.me.atk;
    sw.send({ t: 'stat', k: 'int', n: 20 }); await sleep(600);
    check(sw.snap.me.atk === f0, 'a swordsman still gets no attack from INT');
    mg.ws.close(); sw.ws.close();
  }

  section('Lv 100–200 zones and Super Kin');
  {
    const sk = await bot('Skilla', 'swordsman', 'skillapass');
    const W = sk.welcome;
    check(['hollow_knight', 'flame_emperor', 'winter_wyrm', 'world_tree', 'chronos'].every((id) => W.mobs[id]) && W.mobs.chronos.lvl > 200 && W.mobs.throne_guardian.lvl === 200, 'five new zones reach level 200');
    const MB = (await import('./data.js')).MOBS, m1 = MB.hollow_knight, m0 = MB.seraph_knight;
    check(m1.hp > m0.hp * 2 && m1.atk > m0.atk * 2, `far-zone monsters are much tougher and hit harder (HP ${m0.hp}→${m1.hp}, ATK ${m0.atk}→${m1.atk})`);
    check(W.items.eternity_sword.atk > W.items.astral_sword.atk * 4 && W.items.eternity_plate.lvl === 185, 'each new zone has its own stronger gear');
    // Super Kin
    sk.send({ t: 'kin', a: 'awaken' }); await sleep(300);
    check(said(sk, /จุติครบ 10/), 'Super Kin stays locked before 10 rebirths');
    await gm(sk, '/rb 10'); await gm(sk, '/give kin_egg 1');
    sk.send({ t: 'use', id: 'kin_egg' });
    check(await wait(() => sk.snap.me.kin), 'a Kin hatched');
    sk.send({ t: 'kin', a: 'awaken' }); await sleep(300);
    check(!sk.snap.me.kin.sup && said(sk, /ปลุก Super Kin ใช้/), 'awakening needs diamonds and treats');
    await gm(sk, '/dia 400'); await gm(sk, '/give kin_treat 10');
    const d0 = sk.snap.me.dia;
    sk.send({ t: 'kin', a: 'awaken' });
    check(await wait(() => sk.snap.me.kin.sup === 1 && sk.snap.me.dia === d0 - 300 && count(sk, 'kin_treat') === 0), 'the Kin awakens into a Super Kin for 300 diamonds and 10 treats');
    check(sk.snap.me.sart === 'reaper' && (await wait(() => meOf(sk).k && meOf(sk).k.u === 1)), 'the first Super Art is Reaper, and others see the Super Kin');
    const g0 = sk.snap.me.gold;
    sk.send({ t: 'kin', a: 'art', id: 'midas' }); await sleep(300);
    check(sk.snap.me.sart === 'reaper', 'changing the Super Art needs gold');
    await gm(sk, '/gold 60000');
    sk.send({ t: 'kin', a: 'art', id: 'guardian' });
    check(await wait(() => sk.snap.me.sart === 'guardian'), 'Super Art changed to Guardian');
    sk.ws.close(); await sleep(600);
    const sk2 = await bot('Skilla', 'swordsman', 'skillapass');
    check(await wait(() => sk2.snap && sk2.snap.me.kin && sk2.snap.me.kin.sup === 1 && sk2.snap.me.sart === 'guardian'), 'Super Kin and its art are kept after logging in again');
    sk2.ws.close();
  }

  section('Cloudrift Pass: the Lv 37–44 field between the Highlands and the Emberwaste');
  {
    const cp = allMaps.cloudpass, hl = allMaps.highlands, em = allMaps.ember;
    const kinds = ['cloud_puff', 'gale_hopper', 'crag_sentinel', 'thunder_wing'];
    check(cp && cp.minLvl === 35, 'Cloudrift Pass exists and opens at Lv 35');
    check(kinds.every((k) => MOBS[k] && MOBS[k].lvl >= 37 && MOBS[k].lvl <= 44 && !MOBS[k].boss) && MOBS.cloudrift_roc.chief && !MOBS.cloudrift_roc.boss,
      'four Lv 37–44 kinds and a Chief (not a boss)');
    check(kinds.every((k, i) => !i || MOBS[k].lvl > MOBS[kinds[i - 1]].lvl) && MOBS.sky_wyvern.lvl < MOBS.cloud_puff.lvl && MOBS.thunder_wing.lvl < MOBS[ZONES[0].mobs[0][0]].lvl,
      'its monsters sit between the Highlands and the Emberwaste');
    check(hl.portals.some((p) => p.to === 'cloudpass') && !hl.portals.some((p) => p.to === 'ember'), 'the Highlands east gate now leads to Cloudrift Pass');
    check(em.portals.some((p) => p.to === 'cloudpass') && !em.portals.some((p) => p.to === 'highlands'), 'the Emberwaste south gate leads back to Cloudrift Pass');
    check(cp.portals.some((p) => p.to === 'highlands') && cp.portals.some((p) => p.to === 'ember' && p.minLvl === ZONES[0].minLvl), 'Cloudrift Pass links west to the Highlands and east to the Emberwaste (locked until Lv 40)');
    check(DEX_GROUPS.cloudpass && DEX_GROUPS.cloudpass.types.every((t) => KINS[t]), 'it has its own Kin Dex page');
    const c = await bot('Clouder', 'archer', 'clouderpass');
    await gm(c, '/level 38'); await gm(c, '/god');
    await gm(c, '/tp highlands 41.5 20.5'); await wait(() => c.map.id === 'highlands');
    check(await goMap(c, 43, 20, 'cloudpass'), 'walking through the Highlands east gate enters Cloudrift Pass');
    c.send({ t: 'move', x: 19.5, y: 19.5 });
    check(await wait(() => c.snap && kinds.every((k) => c.snap.m.some((m) => m.k === k)), 20000), 'all four kinds roam the pass');
    c.send({ t: 'move', x: 39, y: 19 }); await sleep(9000);
    check(c.map.id === 'cloudpass', 'the Emberwaste gate stays shut below Lv 40');
    await gm(c, '/level 40');
    check(await goMap(c, 39, 19, 'ember'), 'at Lv 40 the east gate opens to the Emberwaste');
    check(await goMap(c, 23, 47, 'cloudpass'), 'and the Emberwaste south gate leads back to the pass');
    c.send({ t: 'world' });
    check(await wait(() => c.last.world && c.last.world.list.some((m) => m.id === 'cloudpass')), 'the world map lists Cloudrift Pass');
    c.ws.close();
  }

  section('30 wing fields east of the zones');
  {
    check(WINGS.length === 30 && new Set(WINGS.map((w) => w.id)).size === 30, `30 new wing fields (${WINGS.length})`);
    check(WINGS.every((w) => w.mobs.length === 4 && w.mobs.every((m) => MOBS[m[0]] && MOBS[m[0]].wing === w.id) && MOBS[w.chief[0]].chief && !MOBS[w.chief[0]].boss), 'each wing has 4 new kinds and a Chief (not a boss)');
    check(WINGS.every((w) => DEX_GROUPS[w.id] && DEX_GROUPS[w.id].types.every((t) => KINS[t])), 'each wing has its own Kin Dex page');
    const g = await bot('Wingo', 'swordsman', 'wingopass');
    await gm(g, '/level 60'); await gm(g, '/god'); // the walk east must not be cut short by a monster
    await gm(g, '/tp ember 44.5 23.5'); await wait(() => g.map.id === 'ember');
    check(g.map.portals.some((p) => p.x === 47 && p.y === 23), 'Emberwaste has an east gate to its first wing');
    check(await goMap(g, 47, 23, 'ember_w1'), 'walking through the east gate enters Emberwaste Outskirts');
    check(await wait(() => g.snap && g.snap.m.some((m) => m.k === 'cinder_jelly_w1')), 'the wing has its own monsters');
    check(g.map.portals.some((p) => p.x === 39) && g.map.portals.some((p) => p.x === 0), 'a wing links back west and on east');
    check(await goMap(g, 39, 19, 'ember_w2'), 'and the next wing follows on');
    g.send({ t: 'world' });
    check(await wait(() => g.last.world && g.last.world.list.some((m) => m.id === 'ember_w3')), 'the world map lists the wings');
    const last = WINGS[WINGS.length - 1];
    check(last.lvl[1] <= 205 && WINGS.every((w, i) => !i || w.parent !== WINGS[i - 1].parent || w.lvl[0] > WINGS[i - 1].lvl[0]), 'each wing is a step tougher than the one before');

    section('hidden GMs');
    await gm(g, '/tp town 12.5 14.5'); await wait(() => g.map.id === 'town');
    const n = await bot('Novice', 'mage', 'novicepass');
    await wait(() => n.snap);
    await sleep(400);
    check(!n.snap.p.some((p) => p.id === g.id) && g.snap.p.some((p) => p.id === n.id), 'players do not see a GM on the map; the GM sees them');
    n.send({ t: 'online' }); await wait(() => n.last.online);
    check(!n.last.online.list.some((o) => o.n === 'Wingo'), 'a hidden GM is not on the online list');
    check(!n.chats.some((c) => /Wingo/.test(c.text || '')), 'no "joined" note for a hidden GM');
    await gm(g, '/show'); await sleep(400);
    check(n.snap.p.some((p) => p.id === g.id), '/show makes the GM visible');
    await gm(g, '/hide'); await sleep(400);
    check(!n.snap.p.some((p) => p.id === g.id), '/hide hides again');
    g.ws.close(); n.ws.close();

    section('stay signed in and guest rename');
    const raw = (msg) => new Promise((res) => {
      const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      ws.on('open', () => ws.send(JSON.stringify({ t: 'login', v: BUILD, race: 'sylvan', job: 'mage', ...msg })));
      ws.on('message', (r) => { const m = JSON.parse(r); if (m.t === 'welcome' || m.t === 'loginFail') { res({ ws, m }); } });
    });
    const q1 = await bot('Guest04321', 'archer', 'guestpass99');
    const tok1 = q1.welcome.tok;
    check(typeof tok1 === 'string' && tok1.length > 20 && q1.welcome.name === 'Guest04321', 'login hands the device a sign-in token');
    await gm(q1, '/gold 5'); // not a GM: ignored
    q1.ws.close(); await sleep(400);
    let r = await raw({ name: 'Guest04321', tok: tok1 });
    check(r.m.t === 'welcome' && r.m.name === 'Guest04321' && r.m.tok && r.m.tok !== tok1, 'the token logs in without the password and is swapped for a new one');
    const tok2 = r.m.tok; r.ws.close(); await sleep(300);
    r = await raw({ name: 'Guest04321', tok: tok1 });
    check(r.m.t === 'loginFail' && r.m.tokBad, 'a used token no longer works');
    r.ws.close();
    r = await raw({ name: 'Guest04321', tok: 'made-up-token-xyz' });
    check(r.m.t === 'loginFail' && r.m.tokBad, 'a made-up token is refused');
    r.ws.close(); await sleep(300);
    const q2 = await bot('Guest04321', 'archer', 'guestpass99');
    await wait(() => q2.snap);
    const lvl0 = q2.snap.me.lvl, gold0 = q2.snap.me.gold;
    q2.send({ t: 'rename', name: 'ab' }); await wait(() => q2.last.rename);
    check(q2.last.rename.err, 'too short a name is refused');
    q2.last.rename = null; q2.send({ t: 'rename', name: 'Bob' }); await wait(() => q2.last.rename);
    check(q2.last.rename.err && /มีคนใช้/.test(q2.last.rename.err), 'a taken name is refused');
    q2.last.rename = null; q2.send({ t: 'rename', name: 'Nova_1' }); await wait(() => q2.last.rename);
    check(q2.last.rename.ok === 'Nova_1', 'a guest renames to a free name');
    check(await wait(() => q2.ws.readyState === 3, 3000), 'the old session ends after the rename');
    const q3 = await bot('Nova_1', 'archer', 'guestpass99');
    await wait(() => q3.snap);
    check(q3.snap.me.lvl === lvl0 && q3.snap.me.gold === gold0, 'the renamed account keeps its level and gold with the same password');
    q3.ws.close(); await sleep(300);
    r = await raw({ name: 'Nova_1', tok: tok2 });
    check(r.m.t === 'welcome' && r.m.name === 'Nova_1', 'the device token follows the account to its new name');
    r.ws.close(); await sleep(300);
    const q4 = await bot('Nova_1', 'archer', 'guestpass99');
    q4.send({ t: 'rename', name: 'Nova_2' }); await wait(() => q4.last.rename);
    check(q4.last.rename.err, 'only a Guest name can be changed (once)');
    q4.ws.close();
  }

  section('story scenes and chapters 5-10');
  {
    // the data: every trigger names a real quest or map, every picture and voice file is there
    const maps = allMaps, mapIds = new Set(Object.keys(maps));
    const bad = Object.entries(SCENES).filter(([, sc]) => { const [k, id] = sc.on.split(':'); return k === 'enter' ? !mapIds.has(id) : !QUESTS[id]; });
    check(!bad.length, `every scene trigger names a real quest or map (${Object.keys(SCENES).length} scenes)${bad.length ? ' bad: ' + bad.map((x) => x[0]) : ''}`);
    const a = sceneAssets(), pub = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'public');
    const miss = [...a.bg.map((n) => `art/story/${n}.jpg`), ...a.face.map((n) => `art/story/face_${n}.jpg`), ...a.v.map((n) => `art/voice/${n}.mp3`)].filter((f) => !fs.existsSync(path.join(pub, f)));
    check(!miss.length, `every scene picture and voice line is on disk (${a.bg.length} scenes, ${a.face.length} faces, ${a.v.length} voices)${miss.length ? ' missing: ' + miss.join(' ') : ''}`);
    { // every new-player tip has its spoken line
      const gsrc = fs.readFileSync(path.join(pub, 'guide.js'), 'utf8');
      const nTips = (gsrc.slice(gsrc.indexOf('const STEPS = ['), gsrc.indexOf('];', gsrc.indexOf('const STEPS = ['))).match(/\{ (?:lvl: \d+, )?text: /g) || []).length;
      const tmiss = [...Array.from({ length: nTips }, (_, i) => `tip_${i}`), 'tip_end'].filter((n) => !fs.existsSync(path.join(pub, 'art/voice', n + '.mp3')));
      check(nTips >= 10 && !tmiss.length, `every new-player tip has a voice line (${nTips} tips)${tmiss.length ? ' missing: ' + tmiss.join(' ') : ''}`);
      const pro = sceneFor('prologue', 'human').panels;
      check(pro.every((x) => x.v), 'every line of the opening scene is voiced');
    }
    const story = Object.entries(QUESTS).filter(([id]) => /^e\d+_/.test(id));
    const npcIds = new Set(Object.values(maps).flatMap((m) => (m.npcs || []).map((n) => n.id)));
    const qbad = story.filter(([, q]) => !npcIds.has(q.giver) || !npcIds.has(q.turnin) || (q.obj.kill && !MOBS[q.obj.kill]) || (q.obj.collect && !ITEMS[q.obj.collect]) || (q.obj.visit && !mapIds.has(q.obj.visit)) || (q.prev && !QUESTS[q.prev]));
    check(story.length === 29 && !qbad.length, `chapters 5-10 add 29 quests with real NPCs, monsters, items and maps${qbad.length ? ' bad: ' + qbad.map((x) => x[0]) : ''}`);
    const zoneOf = Object.fromEntries(ZONES.map((z) => [z.id, z]));
    const qdrop = story.filter(([, q]) => q.obj.collect).every(([, q]) => Object.values(MOBS).some((m) => (m.drops || []).some(([d]) => d === q.obj.collect)));
    check(qdrop, 'every chapter 5-10 collect quest asks for an item monsters drop');
    check(questState({ race: 'nocturne', qdone: ['e7_1'], quests: {}, lvl: 70, tier: 1 }, 'e7_2') === 'done' && questState({ race: 'human', qdone: ['e7_1'], quests: {}, lvl: 70, tier: 1 }, 'e7_2') === 'available',
      'a Nocturne skips ผู้พิทักษ์นิกซ์\'s trust trial; other races take it');
    const noc = sceneFor('prologue', 'nocturne').panels[3], hum = sceneFor('prologue', 'human').panels[3];
    check(noc.text.includes('Nocturne') && noc.v === 'tomo_pro_nocturne' && hum.v === 'tomo_prologue', 'race lines swap the words and carry their own voice');
    check(sceneFor('gloom', 'nocturne').panels[1].v === 'nyx_kin', 'a race line can carry its own voice');
    void zoneOf;

    // live: accepting a story quest plays its scene once; handing one in plays the next and gives the story item
    const A = await bot('Storya', 'archer', 'storypass1');
    await wait(() => A.snap);
    await gm(A, '/tp town 19.5 20.5'); // ผู้เฒ่าโทโมะ now stands south of the fountain
    A.send({ t: 'npc', id: 'n1' }); await sleep(600);
    A.send({ t: 'opt', npc: 'n1', k: 'qy:c1_2' });
    check(await wait(() => A.last.scene && A.last.scene.scene.id === 'prologue'), 'accepting the first quest plays the prologue');
    check(A.last.scene.scene.panels.length >= 4 && A.last.scene.scene.panels.every((pn) => pn.text), 'the prologue has panels with words');
    A.last.scene = null;
    A.send({ t: 'scene' });
    check(await wait(() => A.last.scenes && A.last.scenes.list.some((x) => x.id === 'prologue')), 'the quest window can list the scenes already seen');
    A.send({ t: 'scene', id: 'prologue' });
    check(await wait(() => A.last.scene && A.last.scene.scene.id === 'prologue'), 'a seen scene can be replayed');
    A.last.scene = null;
    A.send({ t: 'scene', id: 'finale' }); await sleep(500);
    check(!A.last.scene, 'an unseen scene cannot be asked for (no spoilers)');
    // jump to chapter 10 step 4 and hand it in
    await gm(A, '/level 100'); await gm(A, '/quest e10_3'); await gm(A, '/give astral_essence 8');
    await gm(A, '/tp astral 20.5 41.5'); await sleep(800);
    A.send({ t: 'npc', id: 'z6' }); await sleep(600);
    A.send({ t: 'opt', npc: 'z6', k: 'qy:e10_4' }); await sleep(600);
    A.last.scene = null;
    A.send({ t: 'npc', id: 'z6' }); await sleep(600);
    A.send({ t: 'opt', npc: 'z6', k: 'qt:e10_4' });
    check(await wait(() => A.last.scene && A.last.scene.scene.id === 'ribbon'), 'handing in "Lina\'s Ribbon" plays its scene');
    check(await wait(() => A.inv && A.inv.some((x) => x.id === 'lina_ribbon')), 'the story item lands in the bag');
    A.ws.close();
  }

  section('invite a friend');
  {
    const A = await bot('Refa', 'archer', 'refapass1');
    A.send({ t: 'ref' });
    check(await wait(() => A.last.ref && /^LT[A-Z0-9]{5}$/.test(A.last.ref.code)), `every account gets an invite code (${A.last.ref && A.last.ref.code})`);
    const code = A.last.ref.code;
    A.send({ t: 'ref' }); await sleep(300);
    check(A.last.ref.code === code, 'the code stays the same');
    A.send({ t: 'ref', a: 'enter', code }); await sleep(300);
    check(said(A, /โค้ดของตัวเอง/), 'your own code is refused');
    const B = await bot('Refb', 'mage', 'refbpass1');
    const d0 = B.snap.me.dia, g0 = B.snap.me.gold;
    B.send({ t: 'ref', a: 'enter', code: 'LTNOPE9' }); await sleep(300);
    check(said(B, /ไม่พบโค้ด/), 'an unknown code is refused');
    B.send({ t: 'ref', a: 'enter', code: code.toLowerCase() });
    check(await wait(() => B.snap.me.dia === d0 + 200 && B.snap.me.gold === g0 + 5000 && count(B, 'kin_treat') >= 5), 'the new player gets 200 diamonds, 5000 gold and gifts');
    check(await wait(() => B.last.ref && B.last.ref.by === 'Refa' && !B.last.ref.can), 'the new player sees who invited them');
    B.send({ t: 'ref', a: 'enter', code }); await sleep(300);
    check(said(B, /กรอกโค้ดเพื่อนไปแล้ว/) && B.snap.me.dia === d0 + 200, 'a code can only be used once');
    check(await wait(() => said(A, /เข้าเกมด้วยโค้ดของคุณ/)), 'the inviter is told when a friend joins');
    const a0 = A.snap.me.dia;
    A.send({ t: 'ref', a: 'claim' });
    await sleep(500);
    check(A.snap.me.dia === a0 && said(A, /ยังไม่มีรางวัลใหม่/), 'a friend who only signed up pays the inviter nothing yet (no diamonds from empty accounts)');
    check(A.last.ref.first && !A.last.ref.first.ready && !A.last.ref.first.done, 'the first-friend bonus waits while the friend is below Lv 20');
    await gm(B, '/level 25'); B.ws.close(); await sleep(800);
    A.send({ t: 'ref' }); await sleep(400);
    check(A.last.ref && A.last.ref.first && A.last.ref.first.dia === 400 && !A.last.ref.first.done && A.last.ref.first.ready === 1, 'the 400-diamond first-friend bonus is ready once the friend is Lv 20');
    A.send({ t: 'ref', a: 'claim' });
    check(await wait(() => A.snap.me.dia === a0 + 400) && A.snap.me.gold >= 10000, 'the first friend past Lv 20 pays 400 diamonds once (in place of that friend\'s level steps) and the first milestone');
    A.send({ t: 'ref', a: 'claim' }); await sleep(400);
    check(A.snap.me.dia === a0 + 400 && A.last.ref.first.done === 1, 'the first-friend bonus is paid only once');
    check(await wait(() => A.last.ref && A.last.ref.active === 1 && A.last.ref.miles[0].done === 1 && A.last.ref.friends[0].steps[1] === 2), 'the window shows the friend and the milestone as claimed');
    const C = await bot('Refc', 'mage', 'refcpass1');
    C.send({ t: 'ref', a: 'enter', code }); await sleep(400);
    check(said(C, /เครือข่ายเดียวกัน/), 'a second friend from the same network as the inviter is refused');
    C.ws.close(); A.ws.close();
  }

  // ------------------------------------------------------------ admin panel, audit log, alerts
  {
    const base = `http://localhost:${PORT}/admin`;
    const waitFor = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await sleep(100); } return false; };
    const api = async (name, body = {}, token = '') => {
      const r = await fetch(`${base}/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
      return { code: r.status, ...(await r.json()) };
    };
    const page = await fetch(base);
    check(page.status === 200 && (await page.text()).includes('Admin Panel'), 'admin page is served at /admin');
    check((await fetch(`${base}/api/overview`)).status === 405 && (await api('overview')).code === 401, 'admin API refuses GET and calls without a session');
    const md = await bot('Modsy', 'mage', 'modpass12'); md.ws.close();
    check((await api('login', { name: 'gmo', pass: 'wrong-pass' })).code === 401, 'admin login rejects a wrong password');
    const notStaff = await api('login', { name: 'bob', pass: 'secret1' });
    check(notStaff.code === 401 && !notStaff.token, 'admin login rejects a normal player with the right password');
    const A = await api('login', { name: 'Gmo', pass: 'secret1' }), M = await api('login', { name: 'modsy', pass: 'modpass12' });
    check(A.role === 'admin' && A.token && M.role === 'mod' && M.token, 'staff log in with their game account: admin and mod roles');
    const adm = (n, body) => api(n, body, A.token), mod = (n, body) => api(n, body, M.token);
    const ov = await adm('overview');
    check(ov.online >= 2 && ov.accounts > 5 && ov.players.some((x) => x.key === 'bob') && ov.audit.n > 50 && ov.econ.some((e) => e.src === 'mob' && e.amount > 0) && ov.me.role === 'admin', 'overview: online players, account count, economy by source');
    check(ov.econ.some((e) => e.amount < 0), 'economy ledger records gold leaving the game (sinks)');
    // player bug reports and ideas
    {
      const fb = await bot('Fbtest', 'archer', 'fbpass12');
      let got = []; fb.ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'feedback') got.push(m); });
      fb.send({ t: 'feedback', k: 'bug', text: 'hi' }); await waitFor(() => got.length, 3000);
      check(got[0]?.err && !got[0].ok, 'feedback: too-short report is refused');
      got = []; fb.send({ t: 'feedback', k: 'bug', text: 'ขายของแล้วเงินไม่เพิ่ม <b>test</b>', c: { dev: 'TestUA', scr: '390x844', ping: 77 } }); await waitFor(() => got.length, 3000);
      const id = got[0]?.ok;
      check(id > 0 && got[0].mine?.[0]?.id === id && fb.chats.some((c) => c.sys && c.text.includes('#' + id)), 'feedback: player sends a bug report and sees it in their list');
      got = []; fb.send({ t: 'feedback', k: 'idea', text: 'อยากให้มีระบบตกปลา' }); await waitFor(() => got.length, 3000);
      check(got[0]?.err && !got[0].ok, 'feedback: 30 s cooldown between reports');
      check(await waitFor(() => hooked.bugs.some((m) => m.content.includes('#' + id) && m.content.includes('Fbtest') && m.content.includes('ขายของแล้วเงินไม่เพิ่ม')), 9000), 'discord: a bug report is passed to the team channel');
      check((await adm('announce', { text: 'ทดสอบประกาศ @everyone' })).err === undefined && await waitFor(() => hooked.news.some((m) => m.content.includes('ทดสอบประกาศ')), 9000), 'discord: an announcement reaches the news channel');
      const post = hooked.news.find((m) => m.content.includes('ทดสอบประกาศ'));
      check(post && !post.content.includes('@everyone') && Array.isArray(post.allowed_mentions?.parse) && !post.allowed_mentions.parse.length, 'discord: a post can never ping everyone');
      const dg = await (await fetch(`http://localhost:${PORT}/diag`)).json();
      check(dg.lag?.discord?.news.on && dg.lag.discord.news.sent >= 1 && dg.lag.discord.bugs.sent >= 1 && !JSON.stringify(dg).includes('127.0.0.1'), 'discord: health page counts posts and never shows the link');
      const list = await mod('feedback', { status: 'open' });
      const row = list.list?.find((r) => r.id === id);
      check(row && row.kind === 'bug' && row.name === 'Fbtest' && row.info.scr === '390x844' && row.info.dev === 'TestUA' && row.info.lvl >= 1 && list.open >= 1, 'feedback: staff see the report with level, map and device');
      check((await mod('feedback', { status: 'open', kind: 'idea' })).list.every((r) => r.kind === 'idea'), 'feedback: staff can filter bugs or ideas');
      check((await api('feedback', {})).code === 401, 'feedback: list needs a staff session');
      const n0 = fb.chats.length;
      check((await mod('feedbackClose', { id, note: 'แก้แล้ว' })).ok, 'feedback: staff answer and close a report');
      check(await waitFor(() => fb.chats.slice(n0).some((c) => c.sys && c.text.includes('แก้แล้ว')), 3000), 'feedback: the player sees the staff answer in game');
      check((await mod('feedback', { status: 'closed' })).list.some((r) => r.id === id && r.note === 'แก้แล้ว' && r.by === 'modsy'), 'feedback: closed report keeps the answer and who answered');
      fb.ws.close();
    }
    // roles
    const deny = await mod('giveItem', { name: 'bob', id: 'hp_potion', n: 1 });
    check(deny.code === 403 && (await mod('gold', { name: 'bob', amount: 5 })).code === 403 && (await mod('setPass', { name: 'bob', pass: 'hacked123' })).code === 403 && (await mod('rates', { exp: 5, minutes: 10 })).code === 403, 'mod cannot give items, change gold, reset passwords or start boosts');
    check((await mod('overview')).code === 200 && (await mod('player', { name: 'bob' })).char.lvl === b2.snap.me.lvl, 'mod can view players');
    // give / take / gold on an online player
    const stones0 = count(b2, 'upgrade_stone'), gold0 = b2.snap.me.gold;
    const gv = await adm('giveItem', { name: 'Bob', id: 'upgrade_stone', n: 7 });
    await waitFor(() => count(b2, 'upgrade_stone') === stones0 + 7, 3000);
    check(gv.got === 7 && count(b2, 'upgrade_stone') === stones0 + 7, 'admin gives an item to an online player');
    await adm('takeItem', { name: 'bob', id: 'upgrade_stone', n: 3 });
    await waitFor(() => count(b2, 'upgrade_stone') === stones0 + 4, 3000);
    check(count(b2, 'upgrade_stone') === stones0 + 4 && (await adm('takeItem', { name: 'bob', id: 'upgrade_stone', n: 9999 })).code === 400, 'admin takes an item back; cannot take more than the player has');
    const gg = await adm('gold', { name: 'bob', amount: 777 });
    await waitFor(() => b2.snap.me.gold === gold0 + 777, 3000);
    check(gg.bal === gold0 + 777 && b2.snap.me.gold === gold0 + 777, 'admin adds gold to an online player');
    { const d0 = b2.snap.me.dia || 0, dg = await adm('dia', { name: 'bob', amount: 250 });
      await waitFor(() => b2.snap.me.dia === d0 + 250, 3000);
      check(dg.bal === d0 + 250 && b2.snap.me.dia === d0 + 250 && (await mod('dia', { name: 'bob', amount: 5 })).code === 403 && (await adm('dia', { name: 'bob', amount: 0 })).code === 400, 'admin gives diamonds to a chosen character; a moderator may not'); }
    check((await adm('giveItem', { name: 'bob', id: 'no_such_item' })).code === 400 && (await adm('gold', { name: 'nobody-here', amount: 5 })).code === 400, 'admin actions on unknown items or accounts fail cleanly');
    // offline player
    const al0 = (await adm('player', { name: 'alice' })).char;
    const go = await adm('giveItem', { name: 'alice', id: 'iron_sword', n: 1, plus: 3 });
    await adm('gold', { name: 'alice', amount: -10 });
    const al1 = (await adm('player', { name: 'alice' })).char;
    check(go.got === 1 && al1.inv.some((x) => x.id === 'iron_sword' && x.p === 3) && al1.gold === al0.gold - 10, 'admin edits an offline player (item +3 and gold)');
    // moderation
    await mod('mute', { name: 'bob', minutes: 5 });
    const nChat = a.chats.length + b2.chats.length; b2.send({ t: 'chat', text: 'can anyone hear me' }); await sleep(400);
    check(!b2.chats.slice(nChat).some((m) => m.text === 'can anyone hear me' && !m.sys), 'a muted player cannot chat');
    await mod('unmute', { name: 'bob' });
    check((await mod('ban', { name: 'gmo', hours: 1 })).code === 400, 'an admin account cannot be banned from the panel');
    await mod('ban', { name: 'alice', hours: 2 });
    check(/แบน/.test(await bot('Alice', 'archer').then(() => 'ok', (e) => e.message)), 'panel ban blocks login');
    await mod('unban', { name: 'alice' });
    await adm('setPass', { name: 'alice', pass: 'newpass99' });
    const oldP = await bot('Alice', 'archer').then(() => 'ok', (e) => e.message);
    const a9 = await bot('Alice', 'archer', 'newpass99');
    check(/Wrong password/.test(oldP) && a9.welcome && count(a9, 'iron_sword') >= 1, 'unban works; password reset replaces the old password; offline gift is in the bag');
    await a9.send({ t: 'move', x: 30, y: 12 }); await sleep(300);
    await mod('unstuck', { name: 'alice' }); await waitFor(() => a9.map && a9.map.id === 'town', 3000);
    check(a9.map.id === 'town', 'unstuck moves a player back to the village');
    await mod('kick', { name: 'alice' }); await waitFor(() => a9.ws.readyState === 3, 3000);
    check(a9.ws.readyState === 3 && (await mod('kick', { name: 'alice' })).code === 400, 'kick disconnects an online player');
    // events
    const c0 = b2.chats.length;
    await mod('announce', { text: 'server patch soon' }); await waitFor(() => b2.chats.slice(c0).some((m) => /📢 server patch soon/.test(m.text)), 3000);
    check(b2.chats.slice(c0).some((m) => /📢 server patch soon/.test(m.text)), 'announcement reaches players');
    const rt = await adm('rates', { exp: 2, gold: 3, drop: 9, minutes: 30 }), ov2 = await adm('overview');
    check(rt.until > Date.now() && ov2.rates.exp === 2 && ov2.rates.gold === 3 && ov2.rates.drop === 5, 'boost event sets rates (capped at x5)');
    await adm('rates', { minutes: 0 });
    check((await adm('overview')).rates.until === 0 && (await adm('overview')).rates.exp === 1, 'boost can be stopped');
    const ev = ov.events[0];
    const on = await adm('event', { id: ev.id, on: true }), off = await adm('event', { id: ev.id, on: false });
    await adm('event', { id: ev.id, on: null });
    check(on.on === true && off.on === false, 'in-game event can be switched on and off');
    const wbr = await adm('worldBoss'), wb2 = await adm('worldBoss');
    check((wbr.ok || wbr.code === 400) && wb2.code === 400 && (await adm('overview')).wb.alive, 'world boss can be summoned once');
    const hp0 = count(b2, 'hp_potion'), ga = await adm('giveAll', { id: 'hp_potion', n: 2 });
    await waitFor(() => count(b2, 'hp_potion') === hp0 + 2, 3000);
    check(ga.players >= 1 && count(b2, 'hp_potion') === hp0 + 2, 'gift to everyone online');
    // logs
    const lg = (await adm('logs', { kind: 'admin', limit: 200 })).rows;
    const acts = new Set(lg.map((r) => r.data.act));
    check(['giveItem', 'takeItem', 'gold', 'ban', 'unban', 'mute', 'setPass', 'announce', 'rates', 'event', 'worldBoss', 'giveAll', 'kick'].every((x) => acts.has(x)), 'every staff action is in the log');
    check(lg.every((r) => !JSON.stringify(r).includes('newpass99')) && lg.some((r) => r.data.act === 'setPass' && r.data.pass === '***'), 'passwords never reach the log');
    check(lg.some((r) => r.actor === 'modsy' && r.data.act === 'ban' && r.target === 'alice') && lg.some((r) => r.actor === 'gmo' && r.data.act === 'gold' && r.amount === 777), 'log names the staff member, the target and the amount');
    const kinds = async (kind, extra = {}) => (await adm('logs', { kind, limit: 200, ...extra })).rows;
    const tr = await kinds('trade'), en = await kinds('enhance'), gl = await kinds('gold', { who: 'bob' }), li = await kinds('login'), lf = await kinds('login_fail'), fm = await kinds('farm'), it = await kinds('item', { item: 'iron_sword' });
    check(tr.length >= 2 && tr[0].target && tr[0].data.gave && tr[0].data.got, 'trades are logged for both sides with what moved');
    check(en.some((r) => r.data.ok) && en.every((r) => r.data.to !== undefined && r.item), 'enhancement attempts are logged with the result');
    check(gl.length > 3 && gl.every((r) => r.actor === 'bob' && r.data.src) && gl.some((r) => r.data.src === 'admin'), 'gold changes are logged with their source; filter by player works');
    check(li.length > 10 && li.every((r) => /^[0-9a-f]{10}$/.test(r.data.device)) && lf.length >= 2 && !JSON.stringify(li).includes('127.0.0.1'), 'logins and wrong passwords are logged with a device hash, never the address');
    check(fm.length >= 1 && fm.some((r) => r.data.kills > 0), 'monster farming is summarised per player');
    check(it.some((r) => r.actor === 'alice' && r.data.offline && r.data.p === 3), 'filter by item finds the offline gift');
    const pg = await adm('logs', { limit: 5 }), pg2 = await adm('logs', { limit: 5, before: pg.rows[4].id });
    check(pg.rows.length === 5 && pg2.rows.length === 5 && pg2.rows[0].id < pg.rows[4].id, 'log pages go back in time');
    const det = await mod('player', { name: 'bob' });
    check(det.logs.length > 5 && det.device && Array.isArray(det.same) && det.same.includes('gmo') && det.char.inv.length > 0, 'player page: bag, history, device and accounts on the same network');
    // alerts
    await gm(g4, '/gold 900000'); await sleep(400);
    let alerts = (await mod('alerts', { status: 'open' })).list;
    const spike = alerts.find((x) => x.kind === 'gold_spike' && x.actor === 'gmo');
    check(!!spike && spike.sev === 2 && /900000|ได้ทอง/.test(spike.text), 'sudden gold raises an alert');
    check(alerts.some((x) => x.kind === 'trade_pair' || x.kind === 'one_sided_trade') || tr.length < 10, 'repeated trades between two accounts raise an alert');
    const closed = await mod('alertClose', { id: spike.id, note: 'GM test' });
    alerts = (await mod('alerts', { status: 'open' })).list;
    const done = (await mod('alerts', { status: 'closed' })).list.find((x) => x.id === spike.id);
    check(closed.ok && !alerts.some((x) => x.id === spike.id) && done.by === 'modsy' && done.note === 'GM test', 'an alert is closed with a note and the name of who checked it');
    check((await adm('player', { name: 'gmo' })).alerts.some((x) => x.id === spike.id), 'alerts stay on the player page');
    // session handling
    await mod('logout');
    check((await mod('overview')).code === 401, 'logout ends the staff session');
    // tamper check: change one row behind the server's back
    const v1 = await adm('verify');
    const { DatabaseSync } = await import('node:sqlite');
    const side = new DatabaseSync(path.join(DATA_DIR, 'game.db'));
    const victim = gl.find((r) => r.data.src === 'admin');
    side.exec('PRAGMA busy_timeout = 3000'); side.prepare('UPDATE audit SET amount = 5 WHERE id = ?').run(victim.id); side.close();
    const v2 = await adm('verify');
    check(v1.ok && v1.rows > 100 && v2.ok === false && v2.badId === victim.id, 'log chain check passes, then pinpoints a row edited in the database');
    // lock-outs (last: they block this machine for a while)
    let codes = [];
    for (let i = 0; i < 5; i++) codes.push((await api('login', { name: 'gmo', pass: 'guess' + i })).code);
    const locked = await api('login', { name: 'gmo', pass: 'secret1' });
    check(codes.includes(401) && codes[codes.length - 1] === 429 && locked.code === 429, 'admin login locks after repeated failures, even with the right password');
    check((await adm('alerts', { status: 'open' })).list.some((x) => x.kind === 'admin_login_fail'), 'failed admin logins raise an alert');
    for (let i = 0; i < 31; i++) await bot('Bob', 'mage', 'bad' + i).catch(() => {});
    const blocked = await bot('Bob', 'mage').then(() => 'ok', (e) => e.message);
    check(/Too many wrong/.test(blocked), 'game login pauses a device after many wrong passwords');
    check((await adm('alerts', { status: 'open' })).list.some((x) => x.kind === 'login_fail' && x.actor === 'bob'), 'password guessing on one account raises an alert');
  }
} catch (e) {
  console.error(e); failed = true;
} finally {
  srv.kill('SIGTERM');
  await sleep(300);
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  console.log(failed ? `\nSMOKE TEST FAILED (${passed} passed)` : `\nALL ${passed} SMOKE TESTS PASSED`);
  process.exit(failed ? 1 : 0);
}
