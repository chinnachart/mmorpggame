// End-to-end smoke test: starts the server, logs in two bots, walks to the
// meadow, fights a monster, chats, and checks persistence of the account.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';

const PORT = 3900 + Math.floor(Math.random() * 90);
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'lto-'));
const srv = spawn(process.execPath, ['server/server.js'], { env: { ...process.env, PORT, DATA_DIR }, stdio: ['ignore', 'pipe', 'inherit'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = false;
const check = (cond, label) => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`); if (!cond) failed = true; };

function bot(name, job) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    const b = { ws, name, snap: null, map: null, chats: [], id: null, send: (m) => ws.send(JSON.stringify(m)) };
    ws.on('open', () => b.send({ t: 'login', name, pass: 'secret1', race: 'sylvan', job }));
    ws.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.t === 'welcome') { b.id = m.id; }
      if (m.t === 'map') { b.map = m.map; if (!b.ready) { b.ready = true; resolve(b); } }
      if (m.t === 's') b.snap = m;
      if (m.t === 'chat') b.chats.push(m);
      if (m.t === 'loginFail') reject(new Error(m.err));
    });
    ws.on('error', reject);
  });
}

try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/health`); break; } catch { await sleep(100); } }
  const html = await (await fetch(`http://localhost:${PORT}/`)).text();
  check(html.includes('Lumina Tales'), 'serves index.html');
  check((await fetch(`http://localhost:${PORT}/../server/server.js`)).status !== 200, 'blocks path traversal');

  const a = await bot('Alice', 'archer');
  const b = await bot('Bob', 'swordsman');
  check(a.map.id === 'town', 'new player spawns in town');
  await sleep(300);
  check(a.snap.p.some((p) => p.n === 'Bob'), 'Alice sees Bob in the same map');

  a.send({ t: 'chat', text: 'hello world' });
  await sleep(300);
  check(b.chats.some((c) => c.from === 'Alice' && c.text === 'hello world'), 'chat is delivered');

  // walk to the east portal
  a.send({ t: 'move', x: 31.5, y: 15.5 });
  for (let i = 0; i < 100 && a.map.id !== 'meadow'; i++) await sleep(100);
  check(a.map.id === 'meadow', 'portal moves player to the meadow');
  await sleep(300);
  check(a.snap.m.length > 0, `meadow has monsters (${a.snap.m.length})`);

  // attack nearest monster until it dies
  const me = () => a.snap.p.find((p) => p.id === a.id);
  const near = a.snap.m.map((m) => ({ m, d: Math.hypot(m.x - me().x, m.y - me().y) })).sort((x, y) => x.d - y.d)[0].m;
  const exp0 = a.snap.me.exp, gold0 = a.snap.me.gold, lvl0 = a.snap.me.lvl;
  a.send({ t: 'atk', id: near.id });
  let killed = false;
  for (let i = 0; i < 300; i++) {
    await sleep(100);
    if (i % 20 === 5) a.send({ t: 'skill' });
    if (!a.snap.m.some((m) => m.id === near.id)) { killed = true; break; }
  }
  await sleep(200);
  check(killed, `killed ${near.k}`);
  check(a.snap.me.exp > exp0 || a.snap.me.lvl > lvl0, 'gained EXP');
  check(a.snap.me.gold > gold0, 'gained gold');

  b.send({ t: 'npc', id: 'n1' });
  let dlg = null;
  b.ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'dialog') dlg = m; });
  for (let i = 0; i < 80 && !dlg; i++) await sleep(100);
  check(dlg && dlg.npc === 'Elder Tomo', 'NPC shop dialog opens');
  const pots0 = b.snap.me.pots;
  b.send({ t: 'opt', id: 'buy1' });
  await sleep(300);
  check(b.snap.me.pots === pots0 + 1, 'bought a potion');

  // wrong password must fail, right password must restore level
  const savedLvl = a.snap.me.lvl;
  a.ws.close(); b.ws.close();
  await sleep(300);
  const bad = await new Promise((res) => {
    const ws = new WebSocket(`ws://localhost:${PORT}/ws`);
    ws.on('open', () => ws.send(JSON.stringify({ t: 'login', name: 'Alice', pass: 'nope1234' })));
    ws.on('message', (raw) => { const m = JSON.parse(raw); if (m.t === 'loginFail' || m.t === 'welcome') { res(m.t); ws.close(); } });
  });
  check(bad === 'loginFail', 'rejects wrong password');
  const a2 = await bot('Alice', 'mage');
  await sleep(300);
  check(a2.snap.me.lvl === savedLvl && a2.snap.p.find((p) => p.id === a2.id).j === 'archer', 'character progress is kept on re-login');
  a2.ws.close();
} catch (e) {
  console.error(e); failed = true;
} finally {
  srv.kill('SIGTERM');
  await sleep(200);
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
  console.log(failed ? '\nSMOKE TEST FAILED' : '\nALL SMOKE TESTS PASSED');
  process.exit(failed ? 1 : 0);
}
