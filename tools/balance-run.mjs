// Balance check: bots of every job hunt with the game's own auto-hunt (skills + potions)
// in each field zone at a fitting level, and we measure kills per minute, deaths and potions.
//   node --disable-warning=ExperimentalWarning tools/balance-run.mjs [secondsPerCase=90] [gearLag=0] [out.json]
// gearLag: how many levels behind the player's gear is (0 = the best gear their level allows,
// 10 = about one zone behind, like most players who have not crafted the new set yet).
// Each job gets its own throwaway server, so the four jobs never share monsters.
// Bots play like a normal player: stat points spent along the job's main stats, the best
// gear for (their level - gearLag) without relics or UR pieces, no enhancement, 2nd job at Lv 20, 3rd at the Path of Legends level.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { ITEMS, JOBS } from '../server/data.js';
import { QUESTS } from '../server/quests.js';
import { buildMaps } from '../server/maps.js';

const SECS = Number(process.argv[2]) || 90;
const LAG = Number(process.argv[3]) || 0;
const OUT = process.argv[4] || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = async (cond, ms = 8000) => { for (let i = 0; i < ms / 100 && !cond(); i++) await sleep(100); return cond(); };
const MAPS = buildMaps();

// [map, player level]; a map listed twice runs in separate rounds so bots never share it
export const CASES = [
  ['meadow', 3], ['meadow', 7], ['cave', 11], ['depths', 15], ['highlands', 30], ['highlands', 36], ['cloudpass', 40], ['cloudpass', 44],
  ['ember', 45], ['ember', 50], ['frost', 60], ['gloom', 70], ['storm', 80], ['abyss', 90], ['astral', 100],
  ['void', 115], ['inferno', 135], ['glacier', 155], ['elder', 175], ['eternity', 192],
];
// BAL_ONLY=cave,depths runs just those maps
if (process.env.BAL_ONLY) { const only = process.env.BAL_ONLY.split(','); CASES.splice(0, CASES.length, ...CASES.filter((c) => only.includes(c[0]))); }
const BUILD = { // share of status points per stat
  swordsman: { str: 0.5, vit: 0.3, agi: 0.2 },
  archer: { str: 0.45, agi: 0.3, vit: 0.15, dex: 0.1 }, // bows hit with STR like every fighter; DEX only adds crit
  mage: { int: 0.6, dex: 0.2, vit: 0.2 },
  cleric: { int: 0.4, vit: 0.4, dex: 0.2 },
};
const T3 = QUESTS.adv3?.lvl || 40;

function gearFor(job, lvl) {
  const cap = Math.max(1, lvl - LAG), fits = (i) => i.type === 'equip' && (i.lvl || 1) <= cap && i.grade !== 'UR';
  const pick = (ok) => Object.entries(ITEMS).filter(([, i]) => fits(i) && ok(i))
    .sort((a, b) => (b[1].lvl || 1) - (a[1].lvl || 1) || ((b[1].atk || 0) + (b[1].def || 0)) - ((a[1].atk || 0) + (a[1].def || 0)))[0]?.[0];
  const wt = JOBS[job].weapon;
  return [pick((i) => i.slot === 'weapon' && (i.wtype === wt || i.weapon === wt || i.kind === wt || String(i.name).toLowerCase().includes(wt))),
    pick((i) => i.slot === 'armor'), pick((i) => i.slot === 'acc')].filter(Boolean);
}

function startServer(port, names) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lto-bal-'));
  const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.js'], {
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, GM_NAMES: names.join(','), DATABASE_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  srv.log = ''; srv.stdout.on('data', (d) => { srv.log += d; }); srv.stderr.on('data', (d) => { srv.log += d; });
  return srv;
}

function bot(port, name, job) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    const b = { ws, name, snap: null, inv: [], map: null, deadSeen: 0, kills: 0, send: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)) };
    ws.on('open', async () => b.send({ t: 'login', name, pass: 'balance1', race: 'human', job, v: await (await fetch(`http://localhost:${port}/version`)).text() }));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') b.id = m.id;
      if (m.t === 'map') { b.map = m.map.id; if (!b.ready) { b.ready = true; setTimeout(() => resolve(b), 300); } }
      if (m.t === 's') {
        b.snap = m;
        if (b.counting) for (const f of m.fx || []) if (f.k === 'die' && b.mine.has(f.id)) b.kills++;
        // remember what we are fighting so other deaths on the map are not counted
        if (m.me?.tg) b.mine.add(m.me.tg);
      }
      if (m.t === 'inv') { b.inv = m.inv; b.eq = m.eq; }
      if (m.t === 'loginFail') reject(new Error(m.err));
    });
    b.mine = new Set();
    ws.on('error', reject);
  });
}
const gm = async (b, text) => { b.send({ t: 'chat', text }); await sleep(300); };
const potCount = (b) => b.inv.filter((s) => /hp_potion|mp_potion/.test(s.id)).reduce((a, s) => a + (s.n || 1), 0);

async function setUp(b, job, lvl) {
  await gm(b, `/level ${lvl}`);
  await gm(b, `/tier ${lvl >= T3 ? 3 : lvl >= 20 ? 2 : 1} a`);
  b.send({ t: 'stat', reset: true }); await sleep(200);
  const pts = (lvl - 1) * 3; let left = pts;
  const build = Object.entries(BUILD[job]);
  for (const [i, [k, share]] of build.entries()) {
    const n = i === build.length - 1 ? left : Math.round(pts * share);
    left -= n; if (n > 0) b.send({ t: 'stat', k, n });
  }
  await sleep(300);
  for (const id of gearFor(job, lvl)) {
    await gm(b, `/give ${id} 1`);
    await wait(() => b.inv.some((s) => s.id === id), 2000);
    const i = b.inv.findIndex((s) => s.id === id); if (i >= 0) b.send({ t: 'equip', i });
    await sleep(200);
  }
  await gm(b, `/give ${lvl >= 30 ? 'hi_hp_potion' : 'hp_potion'} 40`);
  await gm(b, `/give ${lvl >= 30 ? 'hi_mp_potion' : 'mp_potion'} 30`);
  await gm(b, '/heal');
}

function spotOf(mapId) { // a walkable tile near the middle of the first spawn area
  const m = MAPS[mapId], sp = (m.spawns || [])[0];
  const [ax, ay, aw, ah] = sp?.area || [m.w / 2 - 2, m.h / 2 - 2, 4, 4];
  return [Math.floor(ax + aw / 2) + 0.5, Math.floor(ay + ah / 2) + 0.5];
}

async function runCase(b, job, mapId, lvl) {
  await setUp(b, job, lvl);
  const [x, y] = spotOf(mapId);
  await gm(b, `/tp ${mapId} ${x} ${y}`);
  await wait(() => b.map === mapId, 5000);
  const pots0 = potCount(b);
  b.kills = 0; b.mine.clear(); b.counting = true;
  let deaths = 0, deadT = 0;
  b.send({ t: 'auto', hunt: '*' });
  const t0 = Date.now();
  while (Date.now() - t0 < SECS * 1000) {
    await sleep(500);
    const me = b.snap?.me;
    if (me?.dead) { // stand up, walk back in and hunt again, like a player would
      deaths++; const d0 = Date.now();
      await sleep(1500); b.send({ t: 'respawn' }); await sleep(800);
      await gm(b, `/tp ${mapId} ${x} ${y}`); await wait(() => b.map === mapId, 5000);
      b.send({ t: 'auto', hunt: '*' }); deadT += Date.now() - d0;
    } else if (!b.snap?.me?.auto && Date.now() - t0 > 3000) b.send({ t: 'auto', hunt: '*' });
  }
  b.counting = false;
  b.send({ t: 'auto', q: null });
  const mins = SECS / 60;
  return { map: mapId, lvl, job, kpm: +(b.kills / mins).toFixed(1), deaths, d10: +(deaths / mins * 10).toFixed(1), ppm: +((pots0 - potCount(b)) / mins).toFixed(1) };
}

async function main() {
  const jobs = Object.keys(BUILD);
  const rounds = []; // split cases so no map appears twice in one round
  for (const c of CASES) { let r = rounds.find((rr) => !rr.some((x) => x[0] === c[0])); if (!r) rounds.push(r = []); r.push(c); }
  const base = 4300 + Math.floor(Math.random() * 300);
  const results = [];
  await Promise.all(jobs.map(async (job, ji) => {
    const port = base + ji, names = CASES.map((_, i) => `Bal${job.slice(0, 3)}${i}`);
    const srv = startServer(port, names);
    try {
      for (let i = 0; i < 60; i++) { try { if ((await fetch(`http://localhost:${port}/health`)).ok) break; } catch {} await sleep(500); }
      const bots = [];
      for (const n of names) bots.push(await bot(port, n, job));
      for (const r of rounds) {
        const res = await Promise.all(r.map((c) => runCase(bots[CASES.indexOf(c)], job, c[0], c[1])));
        results.push(...res);
        for (const x of res) console.log(`${x.job.padEnd(9)} ${x.map.padEnd(10)} Lv${String(x.lvl).padEnd(4)} kills/min ${String(x.kpm).padEnd(5)} deaths ${x.deaths} (per 10 min ${x.d10}) potions/min ${x.ppm}`);
      }
      for (const b of bots) b.ws.close();
      if (/Error|TypeError/.test(srv.log)) console.log(`SERVER ERRORS (${job}):\n` + srv.log.split('\n').filter((l) => /Error/.test(l)).slice(0, 10).join('\n'));
    } finally { srv.kill(); }
  }));
  // a table by zone, jobs side by side
  console.log('\nzone        Lv   ' + jobs.map((j) => j.padEnd(20)).join(''));
  for (const [m, l] of CASES) {
    const row = jobs.map((j) => { const x = results.find((r) => r.map === m && r.lvl === l && r.job === j); return x ? `${x.kpm}k ${x.deaths}d ${x.ppm}p`.padEnd(20) : '-'.padEnd(20); });
    console.log(`${m.padEnd(11)} ${String(l).padEnd(4)} ${row.join('')}`);
  }
  console.log('(k = kills per minute, d = deaths in the run, p = potions per minute)');
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ secs: SECS, results }, null, 1));
}
main().catch((e) => { console.error(e); process.exit(1); });
