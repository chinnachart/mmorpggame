// Story playthrough: a GM bot plays the main story from the first quest to the
// chapter 10 finale on a throwaway server, and checks every scene, story item,
// chapter-end diamond reward and the finale announcement.
//   node --disable-warning=ExperimentalWarning server/story-run.js
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { buildMaps } from './maps.js';
import { QUESTS } from './quests.js';
import { SCENES } from './story.js';
import { ITEMS, MOBS } from './data.js';

const PORT = 4100 + Math.floor(Math.random() * 90);
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lto-story-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0, passed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); ok ? passed++ : failed++; return ok; };
const wait = async (cond, ms = 8000) => { for (let i = 0; i < ms / 100 && !cond(); i++) await sleep(100); return cond(); };

const MAPS = buildMaps();
const NPC = {};
for (const [mid, m] of Object.entries(MAPS)) for (const n of m.npcs || []) NPC[n.id] = { map: mid, x: n.x, y: n.y };

// the main story in play order (side and tutorial quests are left out)
const ORDER = ['c1_2', 'c1_3', 'c1_4', 'c1_5', 'c1_6', 'd_1', 'd_2', 'd_3', 'd_4', 'd_5', 'd_6',
  'adv2_1', 'adv2_2', 'adv2', 'c2_1', 'c2_2', 'c2_3', 'c2_4', 'c2_5', 'adv3',
  ...Object.keys(QUESTS).filter((id) => /^e\d+_/.test(id))];

const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/server.js'], {
  env: { ...process.env, TIMED_EVENTS: '0', PORT: String(PORT), DATA_DIR, GM_NAMES: 'storyrun,storynoc,storyauto', DATABASE_URL: '' }, stdio: ['ignore', 'pipe', 'pipe'],
});
let srvLog = '';
srv.stdout.on('data', (d) => { srvLog += d; });
srv.stderr.on('data', (d) => { srvLog += d; });

function bot(name, race, job) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const b = { ws, name, scenes: [], chats: [], dialogs: [], snap: null, inv: [], map: null, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('open', async () => b.send({ t: 'login', name, pass: 'storypass1', race, job, v: await (await fetch(`http://localhost:${PORT}/version`)).text() }));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') b.id = m.id;
      if (m.t === 'map') { b.map = m.map.id; if (!b.ready) { b.ready = true; setTimeout(() => resolve(b), 300); } }
      if (m.t === 's') b.snap = m;
      if (m.t === 'inv') { b.inv = m.inv; b.eq = m.eq; }
      if (m.t === 'scene') b.scenes.push(m.scene);
      if (m.t === 'chat') b.chats.push(m);
      if (m.t === 'dialog') b.dialogs.push(m);
      if (m.t === 'quests') b.quests = m;
      if (m.t === 'loginFail') reject(new Error(m.err));
    });
    ws.on('error', reject);
  });
}
const me = (b) => b.snap.p.find((p) => p.id === b.id);
const has = (b, id) => b.inv.some((s) => s.id === id) || Object.values(b.eq || {}).includes(id);
const gm = async (b, text) => { b.send({ t: 'chat', text }); await sleep(350); };
const state = (b, id) => b.quests?.list?.find((q) => q.id === id); // only quests in progress are listed
const kills = (b, id) => Number(String(state(b, id)?.progress || '').match(/(\d+)\s*\//)?.[1] || 0);

async function goTo(b, npcId) {
  const n = NPC[npcId];
  await gm(b, `/tp ${n.map} ${n.x} ${n.y + 1}`);
  await wait(() => b.map === n.map && me(b) && Math.hypot(me(b).x - n.x, me(b).y - n.y - 1) < 1.5, 5000);
}
async function opt(b, npc, k) { const n = b.dialogs.length; b.send({ t: 'npc', id: npc }); await sleep(250); b.send({ t: 'opt', npc, k }); await wait(() => b.dialogs.length > n, 3000); await sleep(250); }

async function killFor(b, id) {
  const q = QUESTS[id], type = q.obj.kill;
  if (type === 'kael_phantom') { // the real job trial: อาจารย์เคล summons the phantom next to you
    await goTo(b, q.giver);
    b.send({ t: 'npc', id: q.giver }); await sleep(250); b.send({ t: 'opt', npc: q.giver, k: 'trial' });
  } else {
    const n = NPC[q.turnin];
    if (MAPS[n.map].safe) await gm(b, '/tp meadow 20.5 20.5'); // monsters are spawned outside the village
  }
  // stay well above the monster so the bot does not die between GM heals
  const need = Math.min(200, (MOBS[type]?.lvl || 1) + 20);
  if (b.snap.me.lvl < need) await gm(b, `/level ${need}`);
  for (let round = 0; round < 40; round++) {
    if (state(b, id)?.ready) return true;
    await gm(b, '/heal');
    if (!b.snap.m.some((m) => m.k === type)) await gm(b, `/spawn ${type} ${Math.max(1, Math.min(10, q.obj.n - kills(b, id)))}`);
    const t = b.snap.m.filter((m) => m.k === type).sort((a, c) => Math.hypot(a.x - me(b).x, a.y - me(b).y) - Math.hypot(c.x - me(b).x, c.y - me(b).y))[0];
    if (!t) { await sleep(300); continue; }
    b.send({ t: 'atk', id: t.id }); await sleep(250);
    await gm(b, '/slay');
    await wait(() => !b.snap.m.some((m) => m.id === t.id), 4000);
  }
  return !!state(b, id)?.ready;
}

async function playQuest(b, id, expect) {
  const q = QUESTS[id];
  if (b.snap.me.lvl < q.lvl) { await gm(b, `/level ${q.lvl}`); }
  await gm(b, '/heal');
  if (q.skipRace && b.race === q.skipRace) return true;
  const scenes0 = b.scenes.length;
  await goTo(b, q.giver);
  await opt(b, q.giver, 'qy:' + id);
  if (!check(await wait(() => !!state(b, id), 4000), `${id} "${q.name}" accepted at ${q.giver}`)) return false;
  // the objective
  if (q.obj.collect) {
    // a long story fills the bag with loot: throw away everything but story and quest items first
    const keep = new Set([...ORDER.map((i) => QUESTS[i].obj.collect), 'star_compass', 'lina_ribbon', 'vesper_mask', 'warden_core', 'tide_pearl']);
    for (let i = b.inv.length - 1; i >= 0; i--) if (b.inv[i] && !keep.has(b.inv[i].id) && !ITEMS[b.inv[i].id]?.type?.startsWith?.('story')) b.send({ t: 'discard', i });
    await sleep(400);
    await gm(b, `/give ${q.obj.collect} ${q.obj.n}`);
  }
  else if (q.obj.visit) await gm(b, `/tp ${q.obj.visit}`);
  else if (q.obj.kill && !(await killFor(b, id))) return check(false, `${id} kill ${q.obj.kill} x${q.obj.n}`);
  if (id === 'adv3') { // the Sunken Ruins: walk through the portal in the depths so its scene plays
    await gm(b, '/tp cave 33.5 16.5');
    b.send({ t: 'move', x: 35.5, y: 16.5 });
    await wait(() => (b.map || '').startsWith('ruins'), 8000);
  }
  if (!check(await wait(() => state(b, id)?.ready, 5000), `${id} objective done`)) return false;
  // hand in and watch the diamonds and the scene
  const dia0 = b.snap.me.dia;
  await goTo(b, q.turnin);
  await opt(b, q.turnin, id === 'adv2' ? 'br:a' : 'qt:' + id);
  const done = await wait(() => !state(b, id), 4000);
  check(done, `${id} handed in at ${q.turnin}`);
  if (q.reward?.dia) { await wait(() => b.snap.me.dia >= dia0 + q.reward.dia, 3000); check(b.snap.me.dia - dia0 >= q.reward.dia, `${id} ends a chapter and pays 💎${q.reward.dia} (got ${b.snap.me.dia - dia0})`); }
  if (q.chEnd) check(await wait(() => b.chats.some((c) => c.sys && c.text.includes(q.chEnd)), 3000), `${id} tells everyone "${b.name} จบ${q.chEnd}"`);
  await sleep(300);
  for (const sid of expect.get(id) || []) check(b.scenes.slice(scenes0).some((s) => s.id === sid), `scene "${sid}" plays (${SCENES[sid].title})`);
  return done;
}

try {
  for (let i = 0; i < 80; i++) { try { await fetch(`http://localhost:${PORT}/health`); break; } catch { await sleep(100); } }
  console.log('--- story playthrough, Human swordsman');
  const expect = new Map(); // quest -> scenes that should play while it is accepted / done
  for (const [sid, sc] of Object.entries(SCENES)) {
    const [k, v] = sc.on.split(':');
    const qid = k === 'enter' ? (v === 'ruins' ? 'adv3' : ORDER.find((id) => QUESTS[id].obj.visit === v)) : v;
    if (!qid) { check(false, `scene ${sid} has no quest that leads to it`); continue; }
    if (!expect.has(qid)) expect.set(qid, []);
    expect.get(qid).push(sid);
  }
  const b = await bot('Storyrun', 'human', 'swordsman'); b.race = 'human';
  await wait(() => b.snap && b.quests);
  await gm(b, '/god');
  const t0 = Date.now();
  for (const id of ORDER) { if (!(await playQuest(b, id, expect))) { check(false, `story stopped at ${id}`); break; } }
  const seen = new Set(b.scenes.map((s) => s.id));
  const missing = Object.keys(SCENES).filter((s) => !seen.has(s));
  check(!missing.length, `every one of the ${Object.keys(SCENES).length} scenes played${missing.length ? ' — missing: ' + missing.join(' ') : ''}`);
  for (const it of ['star_compass', 'lina_ribbon', 'vesper_mask']) check(has(b, it), `story item ${ITEMS[it].name} is in the bag`);
  check(b.chats.some((c) => c.sys && /Voidscar Expanse/.test(c.text)), 'the first player to finish wakes the last king (server-wide message)');
  const dia = ORDER.reduce((a, id) => a + (QUESTS[id].reward?.dia || 0), 0);
  console.log(`    story took ${Math.round((Date.now() - t0) / 1000)} s; chapter diamonds in total: 💎${dia}`);

  // replay: every seen scene is in the replay list and plays again
  b.send({ t: 'scene' });
  await sleep(500);
  const n0 = b.scenes.length;
  b.send({ t: 'scene', id: 'finale' });
  check(await wait(() => b.scenes.length > n0 && b.scenes.at(-1).id === 'finale'), 'the finale can be watched again from the quest window');

  // re-login keeps what was seen: no scene plays twice
  b.ws.close(); await sleep(800);
  const b2 = await bot('Storyrun', 'human', 'swordsman');
  await wait(() => b2.snap);
  await gm(b2, '/tp ember'); await sleep(800);
  check(!b2.scenes.length, 'seen scenes are saved and do not play again after re-login');
  check(has(b2, 'vesper_mask') && has(b2, 'lina_ribbon'), 'story items are saved');
  b2.ws.close();

  console.log('\n--- race lines: a Nocturne and an Automa');
  const nb = await bot('Storynoc', 'nocturne', 'mage'); nb.race = 'nocturne';
  await wait(() => nb.snap && nb.quests); await gm(nb, '/god');
  await gm(nb, '/quest e6_5'); await gm(nb, '/level 70'); await sleep(400);
  await playQuest(nb, 'e7_1', new Map([['e7_1', ['gloom']]]));
  const gl = nb.scenes.find((s) => s.id === 'gloom');
  check(gl && gl.panels.some((pn) => pn.v === 'nyx_kin'), 'ผู้พิทักษ์นิกซ์ greets a Nocturne as kin, with her own voice line');
  const q0 = nb.quests.done;
  await goTo(nb, 'z3'); await opt(nb, 'z3', 'qy:e7_3');
  check(await wait(() => !!state(nb, 'e7_3'), 3000) && nb.quests.done === q0, 'a Nocturne skips the trust trial and goes straight to the next quest');
  nb.ws.close();
  const ab = await bot('Storyauto', 'automa', 'archer'); ab.race = 'automa';
  await wait(() => ab.snap && ab.quests); await gm(ab, '/god');
  await gm(ab, '/quest e9_1'); await gm(ab, '/level 86'); await sleep(400);
  await playQuest(ab, 'e9_2', new Map([['e9_2', ['core07']]]));
  const co = ab.scenes.find((s) => s.id === 'core07');
  check(co && co.panels.some((pn) => /Automa|ออโตมา|พี่น้อง|เครื่อง/.test(pn.text || '')), 'หุ่นแกนกลาง 07 speaks to an Automa differently');
  ab.ws.close();
} catch (e) {
  console.log(e.stack);
  failed++;
} finally {
  srv.kill();
  const errs = srvLog.split('\n').filter((l) => /Error|error:|TypeError|ReferenceError/.test(l)).slice(0, 10);
  check(!errs.length, `server logged no errors${errs.length ? ':\n' + errs.join('\n') : ''}`);
  console.log(`\n${failed ? 'STORY RUN FAILED' : 'STORY RUN PASSED'} (${passed} passed, ${failed} failed)`);
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
}
