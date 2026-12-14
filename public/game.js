// Lumina Tales Online - browser client (desktop + mobile).
import {
  TW, TH, iso, RACE_LOOK, JOB_LOOK, ellipse, drawChar, drawMob, drawKin, drawTree, drawRock, drawWall, drawLamp,
  drawPortal, drawCrystal, prerenderGround, prerenderMini,
} from './art.js';
import { initUI, setGameData, setInv, setMe, openShop, closeWindows, anyWindowOpen, toggleBag, toggleKin } from './ui.js';

const $ = (id) => document.getElementById(id);
const unIso = (sx, sy) => {
  const a = sx / (TW / 2), b = sy / (TH / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
};

// ------------------------------------------------------------------ state
const canvas = $('game'), ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
let zoom = Math.min(window.innerWidth, window.innerHeight) < 600 ? 0.85 : 1.15;
let ws = null, myId = null, map = null, ground = null, mini = null, statics = [];
const players = new Map(), mobs = new Map(), bubbles = new Map();
let effects = [];
let me = null, mobInfo = {};
let clickMark = null;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * DPR; canvas.height = H * DPR;
}
window.addEventListener('resize', resize);
resize();

// ------------------------------------------------------------------ login UI
let race = localStorage.getItem('lt.race') || 'human';
let job = localStorage.getItem('lt.job') || 'swordsman';
$('name').value = localStorage.getItem('lt.name') || '';
function buildPicks() {
  const mk = (el, dict, cur, set) => {
    el.innerHTML = '';
    for (const [k, v] of Object.entries(dict)) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = (v.icon ? v.icon + ' ' : '') + v.label;
      if (k === cur) b.className = 'on';
      b.onclick = () => { set(k); buildPicks(); };
      el.appendChild(b);
    }
  };
  mk($('races'), RACE_LOOK, race, (k) => (race = k));
  mk($('jobs'), JOB_LOOK, job, (k) => (job = k));
  $('jobInfo').textContent = `${RACE_LOOK[race].info} ${JOB_LOOK[job].info}`;
}
buildPicks();
const pctx = $('preview').getContext('2d');
function drawPreview(t) {
  if ($('login').classList.contains('hidden')) return;
  pctx.clearRect(0, 0, 160, 150);
  pctx.save(); pctx.translate(80, 128); pctx.scale(1.7, 1.7);
  drawChar(pctx, 0, 0, { race, job, dir: 1, moving: false }, t / 1000);
  pctx.restore();
  requestAnimationFrame(drawPreview);
}
requestAnimationFrame(drawPreview);

$('play').onclick = connect;
$('pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });

function connect() {
  const name = $('name').value.trim(), pass = $('pass').value;
  $('loginErr').textContent = '';
  if (!name || !pass) { $('loginErr').textContent = 'Enter a name and password.'; return; }
  localStorage.setItem('lt.name', name); localStorage.setItem('lt.race', race); localStorage.setItem('lt.job', job);
  $('play').disabled = true;
  if (ws) ws.close();
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'login', name, pass, race, job }));
  ws.onmessage = (e) => onMsg(JSON.parse(e.data));
  ws.onclose = () => {
    $('play').disabled = false;
    if (myId) $('conn').classList.remove('hidden');
    else if (!$('loginErr').textContent) $('loginErr').textContent = 'Could not connect to the server.';
  };
}
const sendMsg = (m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
initUI(sendMsg);

// ------------------------------------------------------------------ network
function onMsg(m) {
  switch (m.t) {
    case 'loginFail': $('loginErr').textContent = m.err; $('play').disabled = false; ws.close(); break;
    case 'welcome':
      myId = m.id; mobInfo = m.mobs;
      $('login').classList.add('hidden'); $('hud').classList.remove('hidden');
      setGameData(m);
      setTimeout(() => $('help').classList.add('hidden'), 12000);
      break;
    case 'map':
      map = m.map; ground = prerenderGround(map); mini = prerenderMini(map);
      players.clear(); mobs.clear(); effects = []; clickMark = null;
      statics = [];
      for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.obj[y][x]) statics.push({ x: x + 0.5, y: y + 0.5, tx: x, ty: y, o: map.obj[y][x] });
      $('mapName').textContent = map.name + (map.safe ? ' · Safe zone' : '');
      closeDialog(); closeWindows();
      addChat(null, `Entered ${map.name}.`, true);
      break;
    case 's': onSnap(m); break;
    case 'chat':
      addChat(m.from, m.text, m.sys);
      if (m.id && map && m.map === map.id) bubbles.set(m.id, { text: m.text, until: performance.now() + 5000 });
      break;
    case 'dialog': openDialog(m); break;
    case 'shop': closeDialog(); openShop(m); break;
    case 'inv': setInv(m.inv, m.eq); break;
  }
}

function syncEnt(store, list, fields) {
  const seen = new Set();
  for (const d of list) {
    seen.add(d.id);
    let e = store.get(d.id);
    if (!e) { e = { ...d, dx: d.x, dy: d.y, hitT: 0, seed: Math.random() * 40 }; store.set(d.id, e); }
    if (Math.hypot(e.dx - d.x, e.dy - d.y) > 4) { e.dx = d.x; e.dy = d.y; }
    for (const f of fields) e[f] = d[f];
    if (d.k && typeof d.k === 'object') { // Kin
      if (!e.kin || e.kin.t !== d.k.t || Math.hypot(e.kin.dx - d.k.x, e.kin.dy - d.k.y) > 4) e.kin = { ...d.k, dx: d.k.x, dy: d.k.y };
      Object.assign(e.kin, { x: d.k.x, y: d.k.y, l: d.k.l, d: d.k.d });
    } else if ('k' in d && store === players) e.kin = null;
  }
  for (const id of store.keys()) if (!seen.has(id)) store.delete(id);
}

function onSnap(s) {
  syncEnt(players, s.p, ['x', 'y', 'd', 'hp', 'mh', 'mv', 'dead', 'l', 'n', 'r', 'j', 'w', 'a', 'b']);
  syncEnt(mobs, s.m, ['x', 'y', 'd', 'hp', 'mh', 'k', 'sl']);
  for (const f of s.fx) onFx(f);
  me = s.me;
  updateHud();
  setMe(me);
}

function onFx(f) {
  const now = performance.now();
  if (f.k === 'dmg') {
    effects.push({ k: 'text', x: f.x, y: f.y, text: String(f.v), color: f.to === 'p' ? '#ff6a6a' : f.c ? '#ffb43a' : '#fff', big: f.c, t0: now, life: 900 });
    const tgt = f.id && mobs.get(f.id);
    if (tgt) tgt.hitT = 0.12;
  } else if (f.k === 'mana') {
    effects.push({ k: 'text', x: f.x, y: f.y, text: '+' + f.v, color: '#8ac7ff', t0: now, life: 1000 });
  } else if (f.k === 'katk') {
    const p = players.get(f.id);
    if (!p || !p.kin) return;
    if (f.r) effects.push({ k: 'proj', from: { x: p.kin.dx, y: p.kin.dy + 0.3 }, to: { x: f.tx, y: f.ty }, job: p.kin.t === 'emberkit' ? 'fire' : 'leaf', t0: now, life: 260, small: 1 });
    else effects.push({ k: 'slash', x: f.tx, y: f.ty, t0: now, life: 200 });
  } else if (f.k === 'hatch' || f.k === 'klvl') {
    const p = players.get(f.id);
    if (p) effects.push({ k: 'ring', x: p.dx - 0.6, y: p.dy + 0.6, t0: now, life: 900, color: '255,200,240' });
    if (p && f.k === 'klvl') effects.push({ k: 'text', x: p.dx - 0.6, y: p.dy + 0.6, text: 'Kin Lv UP!', color: '#ffc8f0', t0: now, life: 1400 });
  } else if (f.k === 'heal') {
    if (f.v) effects.push({ k: 'text', x: f.x, y: f.y, text: '+' + f.v, color: '#7dff8a', t0: now, life: 1000 });
    effects.push({ k: 'sparkle', x: f.x, y: f.y, t0: now, life: 900 });
  } else if (f.k === 'atk') {
    const p = players.get(f.id);
    if (!p) return;
    if (f.r) effects.push({ k: 'proj', from: { x: p.dx, y: p.dy }, to: { x: f.tx, y: f.ty }, job: p.j, t0: now, life: 220 });
    else { effects.push({ k: 'slash', x: f.tx, y: f.ty, t0: now, life: 220 }); p.swingT = 0.2; }
  } else if (f.k === 'skill') {
    const p = players.get(f.id);
    if (f.s === 'fireball' && p) {
      effects.push({ k: 'proj', from: { x: p.dx, y: p.dy }, to: { x: f.tx, y: f.ty }, job: 'fire', t0: now, life: 300 });
      effects.push({ k: 'boom', x: f.tx, y: f.ty, t0: now + 300, life: 500 });
    } else if (f.s === 'double' && p) {
      effects.push({ k: 'proj', from: { x: p.dx, y: p.dy }, to: { x: f.tx, y: f.ty }, job: 'archer', t0: now, life: 200 });
      effects.push({ k: 'proj', from: { x: p.dx, y: p.dy }, to: { x: f.tx, y: f.ty }, job: 'archer', t0: now + 120, life: 200 });
    } else if (f.s === 'slash' && p) {
      effects.push({ k: 'slash', x: f.tx, y: f.ty, t0: now, life: 350, big: 1 }); p.swingT = 0.3;
    } else if (f.s === 'heal' && p) effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 700, color: '120,255,150' });
    else if (f.s === 'whirl' && p) { effects.push({ k: 'spin', x: p.dx, y: p.dy, t0: now, life: 450 }); p.swingT = 0.3; }
    else if (f.s === 'rain' && p) {
      for (let i = 0; i < 9; i++) effects.push({ k: 'drop', x: f.tx + (Math.random() - 0.5) * 3, y: f.ty + (Math.random() - 0.5) * 3, t0: now + i * 40, life: 300 });
    } else if (f.s === 'frost' && p) effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 600, color: '150,220,255', big: 1 });
    else if (f.s === 'meteor' && p) {
      effects.push({ k: 'meteor', x: f.tx, y: f.ty, t0: now, life: 450 });
      effects.push({ k: 'boom', x: f.tx, y: f.ty, t0: now + 450, life: 700, big: 1 });
    } else if (f.s === 'holy' && p) {
      effects.push({ k: 'proj', from: { x: p.dx, y: p.dy }, to: { x: f.tx, y: f.ty }, job: 'cleric', t0: now, life: 220 });
      effects.push({ k: 'pillar', x: f.tx, y: f.ty, t0: now + 200, life: 500 });
    } else if (['guard', 'swift', 'bless'].includes(f.s) && p) {
      effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 800, color: '185,162,255', big: f.s === 'bless' ? 1 : 0 });
      effects.push({ k: 'sparkle', x: p.dx, y: p.dy, t0: now, life: 800 });
    }
  } else if (f.k === 'lvl') {
    const p = players.get(f.id);
    if (p) {
      effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 1200, color: '255,220,100' });
      effects.push({ k: 'text', x: p.dx, y: p.dy, text: 'LEVEL UP!', color: '#ffe066', big: 1, t0: now, life: 1600 });
    }
  } else if (f.k === 'die') {
    const m = mobs.get(f.id);
    if (m) effects.push({ k: 'puff', x: m.dx, y: m.dy, t0: now, life: 500 });
  } else if (f.k === 'matk') {
    const m = mobs.get(f.id);
    if (m) m.lungeT = 0.2;
  }
}

// ------------------------------------------------------------------ HUD
function updateHud() {
  if (!me) return;
  const p = players.get(myId);
  $('sName').textContent = p ? p.n : '';
  $('sLvl').textContent = `Lv ${me.lvl} ${p ? JOB_LOOK[p.j].label : ''}`;
  $('bHp').style.width = (100 * me.hp / me.mh) + '%'; $('tHp').textContent = `HP ${me.hp}/${me.mh}`;
  $('bMp').style.width = (100 * me.mp / me.mm) + '%'; $('tMp').textContent = `MP ${me.mp}/${me.mm}`;
  $('bXp').style.width = (100 * me.exp / me.need) + '%';
  $('sGold').textContent = `💰 ${me.gold}`;
  $('sStats').textContent = `ATK ${me.atk} · DEF ${me.def}`;
  $('bXp').parentElement.title = `EXP ${me.exp}/${me.need}`;
  $('deadBox').classList.toggle('hidden', !me.dead);
  const tg = me.tg && mobs.get(me.tg);
  $('targetFrame').classList.toggle('hidden', !tg);
  if (tg) { const mi = mobInfo[tg.k] || {}; $('tgName').textContent = `${mi.name || tg.k}  Lv ${mi.lvl || '?'}`; $('tgHp').style.width = (100 * tg.hp / tg.mh) + '%'; }
}

function addChat(from, text, sys) {
  const log = $('chatLog');
  const div = document.createElement('div');
  if (sys) { div.className = 'sys'; div.textContent = text; } else {
    const b = document.createElement('b'); b.textContent = from + ': ';
    div.appendChild(b); div.appendChild(document.createTextNode(text));
  }
  log.appendChild(div);
  while (log.children.length > 60) log.firstChild.remove();
  log.scrollTop = log.scrollHeight;
}

function openDialog(m) {
  $('dlgName').textContent = m.npc; $('dlgText').textContent = m.text;
  $('dialog').classList.remove('hidden');
}
function closeDialog() { $('dialog').classList.add('hidden'); }
$('dlgClose').onclick = closeDialog;

$('chatForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (v) sendMsg({ t: 'chat', text: v });
  $('chatInput').value = '';
  $('chatInput').blur();
  $('chat').classList.remove('open');
};
$('btnChat').onclick = () => { $('chat').classList.toggle('open'); if ($('chat').classList.contains('open')) $('chatInput').focus(); };
$('btnTarget').onclick = targetNearest;
$('btnRespawn').onclick = () => sendMsg({ t: 'respawn' });
$('btnZoomIn').onclick = () => (zoom = Math.min(2, zoom * 1.15));
$('btnZoomOut').onclick = () => (zoom = Math.max(0.5, zoom / 1.15));

function targetNearest() {
  const p = players.get(myId);
  if (!p) return;
  let best = null, bd = 12;
  for (const m of mobs.values()) {
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) sendMsg({ t: 'atk', id: best.id });
}

window.addEventListener('keydown', (e) => {
  if (!myId) return;
  const typing = document.activeElement === $('chatInput');
  if (e.key === 'Enter' && !typing) { e.preventDefault(); $('chat').classList.add('open'); $('chatInput').focus(); return; }
  if (e.key === 'Escape') { closeDialog(); closeWindows(); $('chatInput').blur(); return; }
  if (typing) return;
  if (['1', '2', '3'].includes(e.key)) sendMsg({ t: 'skill', i: Number(e.key) - 1 });
  else if (e.key === '4') sendMsg({ t: 'use', id: 'hp_potion' });
  else if (e.key === '5') sendMsg({ t: 'use', id: 'mp_potion' });
  else if (e.key === 'i' || e.key === 'I') toggleBag();
  else if (e.key === 'k' || e.key === 'K') toggleKin();
  else if (e.key === 'Tab') { e.preventDefault(); targetNearest(); }
});

// ------------------------------------------------------------------ input (mouse + touch + pinch)
const camera = { x: 0, y: 0 };
function screenToIso(sx, sy) { return { x: (sx - W / 2) / zoom + camera.x, y: (sy - H / 2) / zoom + camera.y }; }

const pointers = new Map();
let gesture = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y), z0: zoom };
  } else if (pointers.size === 1) gesture = { pinch: false };
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (gesture && gesture.pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    zoom = Math.max(0.5, Math.min(2, gesture.z0 * Math.hypot(a.x - b.x, a.y - b.y) / gesture.d0));
  }
});
const endPointer = (e) => {
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (!p || !gesture) return;
  if (!gesture.pinch && Math.hypot(p.x - p.sx, p.y - p.sy) < 12) onTap(e.clientX, e.clientY);
  if (pointers.size === 0) gesture = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); if (!pointers.size) gesture = null; });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.5, Math.min(2, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); }, { passive: false });

function pick(ip, list, h, scaleOf = () => 1, only = () => true) {
  let best = null, bd = Infinity;
  for (const e of list) {
    if (!only(e)) continue;
    const s = iso(e.dx, e.dy), sc = scaleOf(e);
    const dx = ip.x - s.x, dy = ip.y - s.y;
    if (Math.abs(dx) < 20 * sc && dy < 8 && dy > -h * sc) {
      const d = Math.hypot(dx, dy + h / 2);
      if (d < bd) { bd = d; best = e; }
    }
  }
  return best;
}
function onTap(sx, sy) {
  if (!map || !myId) return;
  if (document.activeElement === $('chatInput')) $('chatInput').blur();
  const ip = screenToIso(sx, sy);
  const mob = pick(ip, mobs.values(), 36, (m) => (mobInfo[m.k] || {}).scale || 1) || pick(ip, mobs.values(), 60, () => 1, (m) => m.k === 'duskwing');
  if (mob) { sendMsg({ t: 'atk', id: mob.id }); return; }
  const npc = pick(ip, map.npcs.map((n) => ({ ...n, dx: n.x, dy: n.y })), 60);
  if (npc) { sendMsg({ t: 'npc', id: npc.id }); return; }
  const w = unIso(ip.x, ip.y);
  if (w.x < 0 || w.y < 0 || w.x >= map.w || w.y >= map.h) return;
  closeDialog();
  clickMark = { x: Math.floor(w.x) + 0.5, y: Math.floor(w.y) + 0.5, t0: performance.now() };
  sendMsg({ t: 'move', x: w.x, y: w.y });
}

// ------------------------------------------------------------------ render
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#1c1628'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (map) render(dt, t, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function render(dt, t, now) {
  const k = Math.min(1, dt * 10);
  for (const e of players.values()) {
    e.dx += (e.x - e.dx) * k; e.dy += (e.y - e.dy) * k; e.swingT = Math.max(0, (e.swingT || 0) - dt);
    if (e.kin) { e.kin.dx += (e.kin.x - e.kin.dx) * k; e.kin.dy += (e.kin.y - e.kin.dy) * k; }
  }
  for (const e of mobs.values()) { e.dx += (e.x - e.dx) * k; e.dy += (e.y - e.dy) * k; e.hitT = Math.max(0, e.hitT - dt); e.lungeT = Math.max(0, (e.lungeT || 0) - dt); }
  const mine = players.get(myId);
  if (mine) { const c = iso(mine.dx, mine.dy); camera.x += (c.x - camera.x) * Math.min(1, dt * 8); camera.y += (c.y - 20 - camera.y) * Math.min(1, dt * 8); }

  ctx.setTransform(DPR * zoom, 0, 0, DPR * zoom, DPR * (W / 2 - camera.x * zoom), DPR * (H / 2 - camera.y * zoom));
  ctx.drawImage(ground.canvas, -ground.offX, 0);

  // visible bounds in iso px
  const vx0 = camera.x - W / 2 / zoom - 80, vx1 = camera.x + W / 2 / zoom + 80;
  const vy0 = camera.y - H / 2 / zoom - 40, vy1 = camera.y + H / 2 / zoom + 120;
  const vis = (x, y) => { const s = iso(x, y); return s.x > vx0 && s.x < vx1 && s.y > vy0 && s.y < vy1; };

  for (const p of map.portals) { const s = iso(p.x + 0.5, p.y + 0.5); drawPortal(ctx, s.x, s.y, t); }
  if (clickMark && now - clickMark.t0 < 600) {
    const s = iso(clickMark.x, clickMark.y), a = (now - clickMark.t0) / 600;
    ctx.strokeStyle = `rgba(255,255,255,${1 - a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 14 * (1 - a * 0.5), 7 * (1 - a * 0.5), 0, 0, Math.PI * 2); ctx.stroke();
  }
  // target ring
  const tg = me && me.tg && mobs.get(me.tg);
  if (tg) {
    const s = iso(tg.dx, tg.dy);
    ctx.strokeStyle = 'rgba(255,90,90,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 18 + Math.sin(t * 6) * 2, 8, 0, 0, Math.PI * 2); ctx.stroke();
  }

  // depth-sorted drawables
  const list = [];
  for (const o of statics) if (vis(o.x, o.y)) list.push({ z: o.x + o.y, o });
  for (const n of map.npcs) if (vis(n.x, n.y)) list.push({ z: n.x + n.y, npc: n });
  for (const m of mobs.values()) if (vis(m.dx, m.dy)) list.push({ z: m.dx + m.dy, mob: m });
  for (const p of players.values()) {
    if (vis(p.dx, p.dy)) list.push({ z: p.dx + p.dy + (p.dead ? -0.3 : 0), pl: p });
    if (p.kin && vis(p.kin.dx, p.kin.dy)) list.push({ z: p.kin.dx + p.kin.dy, kin: p.kin, owner: p });
  }
  list.sort((a, b) => a.z - b.z);
  for (const d of list) {
    if (d.o) {
      const s = iso(d.o.x, d.o.y);
      if (d.o.o === 1) drawTree(ctx, s.x, s.y + 4, d.o.tx * 3 + d.o.ty);
      else if (d.o.o === 2) drawRock(ctx, s.x, s.y + 4);
      else if (d.o.o === 3) drawWall(ctx, d.o.tx, d.o.ty);
      else if (d.o.o === 4) drawLamp(ctx, s.x, s.y, t);
      else if (d.o.o === 5) drawCrystal(ctx, s.x, s.y + 4, t, d.o.tx + d.o.ty);
    } else if (d.kin) {
      const s = iso(d.kin.dx, d.kin.dy);
      drawKin(ctx, s.x, s.y, d.kin.t, t + d.owner.seed, d.kin.d);
      if (d.owner.id === myId) label(ctx, s.x, s.y - 30, `Lv${d.kin.l}`, '#ffc8f0');
    } else if (d.npc) {
      const n = d.npc, s = iso(n.x, n.y);
      drawChar(ctx, s.x, s.y, { race: 'human', job: n.look.job, hair: n.look.hair, body: n.look.body, dir: -1, weapon: 2 }, t);
      label(ctx, s.x, s.y - 74, n.name, '#ffe48a');
      const bob = Math.sin(t * 3) * 3;
      ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd36b';
      ctx.fillText(n.kind === 'healer' ? '💗' : n.look.job === 'swordsman' ? '⚒️' : '💰', s.x, s.y - 88 + bob);
    } else if (d.mob) {
      const m = d.mob; let s = iso(m.dx, m.dy);
      if (m.lungeT > 0) s = { x: s.x + m.d * 4, y: s.y };
      const mi = mobInfo[m.k] || {}, sc = mi.scale || 1, top = (m.k === 'duskwing' ? 62 : 40) * sc;
      drawMob(ctx, s.x, s.y, m.k, t + m.seed, m.d, m.hitT, sc, m.sl);
      if (m.hp < m.mh || (me && me.tg === m.id) || mi.boss) hpBar(ctx, s.x, s.y - top, m.hp / m.mh, '#ff6a6a', mi.boss ? 2 : 1);
      if ((me && me.tg === m.id) || mi.boss) label(ctx, s.x, s.y - top - 6, `${mi.name} Lv${mi.lvl}`, mi.boss ? '#e0b0ff' : '#ffb0b0');
    } else {
      const p = d.pl, s = iso(p.dx, p.dy);
      const swing = p.swingT > 0 ? Math.sin((p.swingT / 0.3) * Math.PI) * 1.6 : 0;
      drawChar(ctx, s.x, s.y, { race: p.r, job: p.j, dir: p.d, moving: p.mv && Math.hypot(p.x - p.dx, p.y - p.dy) > 0.02, dead: p.dead, swing, seed: p.seed, weapon: p.w, armor: p.a, aura: p.b }, t);
      label(ctx, s.x, s.y - 74, `${p.n}  Lv${p.l}`, p.id === myId ? '#9fe0ff' : '#ffffff');
      if (p.id !== myId) hpBar(ctx, s.x, s.y - 68, p.hp / p.mh, '#7dff8a');
      const b = bubbles.get(p.id);
      if (b && b.until > now) bubble(ctx, s.x, s.y - 92, b.text); else if (b) bubbles.delete(p.id);
    }
  }
  drawEffects(now);
  if (map.dark && mine) { // cavern darkness with a light around the player
    const s = iso(mine.dx, mine.dy);
    const r = Math.max(W, H) / zoom;
    const g = ctx.createRadialGradient(s.x, s.y - 20, 60, s.x, s.y - 20, r * 0.7);
    g.addColorStop(0, 'rgba(10,5,25,0)'); g.addColorStop(1, 'rgba(10,5,25,.72)');
    ctx.fillStyle = g; ctx.fillRect(camera.x - r, camera.y - r, r * 2, r * 2);
  }
  drawMinimap();
}

function label(ctx, x, y, text, color) {
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function hpBar(ctx, x, y, f, col, w = 1) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 16 * w, y, 32 * w, 4);
  ctx.fillStyle = col; ctx.fillRect(x - 16 * w, y, 32 * w * Math.max(0, f), 4);
}
function bubble(ctx, x, y, text) {
  ctx.font = '12px "Trebuchet MS", sans-serif';
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (ctx.measureText(n).width > 150 && cur) { lines.push(cur); cur = w; } else cur = n; }
  lines.push(cur);
  const wdt = Math.min(160, Math.max(...lines.map((l) => ctx.measureText(l).width))) + 14, h = lines.length * 14 + 8;
  const bx = x - wdt / 2, by = y - h;
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  ctx.beginPath(); ctx.roundRect(bx, by, wdt, h, 8); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 6); ctx.fill();
  ctx.fillStyle = '#332'; ctx.textAlign = 'center';
  lines.forEach((l, i) => ctx.fillText(l, x, by + 15 + i * 14));
}

function drawEffects(now) {
  effects = effects.filter((f) => now < f.t0 + f.life);
  for (const f of effects) {
    const a = (now - f.t0) / f.life;
    if (a < 0) continue;
    if (f.k === 'text') {
      const s = iso(f.x, f.y);
      ctx.globalAlpha = 1 - a * a;
      ctx.font = `bold ${f.big ? 20 : 15}px "Trebuchet MS", sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.strokeText(f.text, s.x, s.y - 50 - a * 30); ctx.fillStyle = f.color; ctx.fillText(f.text, s.x, s.y - 50 - a * 30);
      ctx.globalAlpha = 1;
    } else if (f.k === 'proj') {
      const A = iso(f.from.x, f.from.y), B = iso(f.to.x, f.to.y);
      const x = A.x + (B.x - A.x) * a, y = A.y + (B.y - A.y) * a - 24 - Math.sin(a * Math.PI) * 14;
      if (f.job === 'archer') {
        const ang = Math.atan2(B.y - A.y, B.x - A.x);
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(4, -3); ctx.lineTo(4, 3); ctx.fill();
        ctx.restore();
      } else {
        const col = f.job === 'fire' ? '255,140,50' : f.job === 'cleric' ? '255,240,150' : f.job === 'leaf' ? '140,230,110' : '150,180,255';
        const r = f.small ? 3.5 : f.job === 'fire' ? 9 : 5;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2);
        g.addColorStop(0, `rgba(255,255,255,1)`); g.addColorStop(0.4, `rgba(${col},.9)`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (f.k === 'slash') {
      const s = iso(f.x, f.y);
      ctx.strokeStyle = `rgba(255,255,255,${1 - a})`; ctx.lineWidth = f.big ? 5 : 3;
      ctx.beginPath(); ctx.arc(s.x, s.y - 16, f.big ? 26 : 18, -2.4 + a * 1.5, -0.6 + a * 1.5); ctx.stroke();
    } else if (f.k === 'boom' || f.k === 'ring') {
      const s = iso(f.x, f.y), col = f.color || '255,130,50', r = 10 + a * (f.k === 'boom' ? 50 : 34) * (f.big ? 2 : 1);
      ctx.strokeStyle = `rgba(${col},${1 - a})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, r, r / 2, 0, 0, Math.PI * 2); ctx.stroke();
      if (f.k === 'boom') { ctx.fillStyle = `rgba(255,200,80,${0.5 * (1 - a)})`; ctx.beginPath(); ctx.ellipse(s.x, s.y - 10, r * 0.7, r * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
    } else if (f.k === 'spin') {
      const s = iso(f.x, f.y);
      ctx.strokeStyle = `rgba(255,255,255,${1 - a})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(s.x, s.y - 10, 60, 30, 0, a * 10, a * 10 + 4); ctx.stroke();
    } else if (f.k === 'drop') {
      const s = iso(f.x, f.y), yy = s.y - 120 * (1 - a);
      ctx.strokeStyle = 'rgba(230,220,200,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(s.x, yy - 12); ctx.lineTo(s.x, yy); ctx.stroke();
    } else if (f.k === 'meteor') {
      const s = iso(f.x, f.y), mx = s.x - 120 * (1 - a), my = s.y - 220 * (1 - a);
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, 22);
      g.addColorStop(0, '#fff'); g.addColorStop(0.4, 'rgba(255,170,60,.95)'); g.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, 22, 0, Math.PI * 2); ctx.fill();
    } else if (f.k === 'pillar') {
      const s = iso(f.x, f.y);
      ctx.fillStyle = `rgba(255,240,160,${0.6 * (1 - a)})`; ctx.fillRect(s.x - 10, s.y - 90, 20, 90);
    } else if (f.k === 'sparkle') {
      const s = iso(f.x, f.y);
      for (let i = 0; i < 6; i++) {
        const ang = i / 6 * Math.PI * 2 + a * 2;
        ellipse(ctx, s.x + Math.cos(ang) * 14, s.y - 20 - a * 30 + Math.sin(ang) * 5, 2.2, 2.2, `rgba(150,255,170,${1 - a})`);
      }
    } else if (f.k === 'puff') {
      const s = iso(f.x, f.y);
      for (let i = 0; i < 7; i++) {
        const ang = i / 7 * Math.PI * 2;
        ellipse(ctx, s.x + Math.cos(ang) * a * 22, s.y - 10 + Math.sin(ang) * a * 10 - a * 10, 5 * (1 - a) + 1, 5 * (1 - a) + 1, `rgba(255,255,255,${0.8 * (1 - a)})`);
      }
    }
  }
}

const mm = $('minimap'), mmx = mm.getContext('2d');
function drawMinimap() {
  if (!mini) return;
  const S = mm.width, a = S / (map.w + map.h);
  mmx.setTransform(1, 0, 0, 1, 0, 0);
  mmx.clearRect(0, 0, S, S);
  // same diamond orientation as the main isometric view
  mmx.setTransform(a, a / 2, -a, a / 2, S * map.h / (map.w + map.h), S / 4);
  mmx.imageSmoothingEnabled = false;
  mmx.globalAlpha = 0.9; mmx.drawImage(mini, 0, 0); mmx.globalAlpha = 1;
  const dot = (x, y, r, c) => { mmx.fillStyle = c; mmx.fillRect(x - r, y - r, r * 2, r * 2); };
  for (const m of mobs.values()) dot(m.dx, m.dy, 0.7, '#ff5a5a');
  for (const n of map.npcs) dot(n.x, n.y, 0.9, '#ffd36b');
  for (const p of players.values()) if (p.id !== myId) dot(p.dx, p.dy, 1, '#5ad0ff');
  const mine = players.get(myId);
  if (mine) dot(mine.dx, mine.dy, 1.3, '#ffffff');
}
