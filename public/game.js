// Lumina Tales Online - Phase 0 browser client (desktop + mobile).
const TW = 64, TH = 32;
const $ = (id) => document.getElementById(id);
const iso = (x, y) => ({ x: (x - y) * TW / 2, y: (x + y) * TH / 2 });
const unIso = (sx, sy) => {
  const a = sx / (TW / 2), b = sy / (TH / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
};

// ------------------------------------------------------------------ looks
const RACE_LOOK = {
  human:    { skin: '#ffdcc0', hair: '#7a4a2a', label: 'Human',    info: 'Balanced in everything.' },
  sylvan:   { skin: '#fff0dc', hair: '#a8e07a', label: 'Sylvan',   info: 'Winged folk of light. More MP, faster attacks.' },
  nocturne: { skin: '#eedaf4', hair: '#4a3270', label: 'Nocturne', info: 'Horned folk of dusk. Stronger attacks, less defence.' },
  automa:   { skin: '#d4dde6', hair: '#4fd0dc', label: 'Automa',   info: 'Clockwork people. Sturdy but a little slow.' },
};
const JOB_LOOK = {
  swordsman: { body: '#c8463f', trim: '#f3c86b', label: 'Swordsman', icon: '⚔️', info: 'Melee fighter with high HP. Skill: Power Slash.' },
  archer:    { body: '#4f9a4a', trim: '#d9b27a', label: 'Archer',    icon: '🏹', info: 'Long range attacker. Skill: Double Shot.' },
  mage:      { body: '#4a5bc0', trim: '#ffd36b', label: 'Mage',      icon: '🔥', info: 'Fragile, huge damage. Skill: Fireball (area).' },
  cleric:    { body: '#f2ead2', trim: '#d9a836', label: 'Cleric',    icon: '✨', info: 'Support caster. Skill: Bless Heal (heals you and allies).' },
};
const SKILL_ICON = { slash: '⚔️', double: '🏹', fireball: '🔥', heal: '✨' };
const MOB_NAMES = { jellopop: 'Jellopop', capling: 'Capling', hopkin: 'Hopkin', thornboar: 'Thornboar' };

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}

// Chibi character, feet at (x, y).
function drawChar(ctx, x, y, o, t) {
  const race = RACE_LOOK[o.race] || RACE_LOOK.human;
  const job = JOB_LOOK[o.job] || JOB_LOOK.swordsman;
  const skin = race.skin, hair = o.hair || race.hair, body = o.body || job.body, trim = job.trim;
  const dir = o.dir || 1;
  const bob = o.moving ? Math.abs(Math.sin(t * 12)) * 2 : Math.sin(t * 2.5) * 0.6;
  const leg = o.moving ? Math.sin(t * 12) * 3 : 0;
  ellipse(ctx, x, y, 13, 5, 'rgba(0,0,0,.25)');
  if (o.dead) { ctx.save(); ctx.globalAlpha = 0.5; ctx.translate(x, y - 6); ctx.rotate(Math.PI / 2 * dir); ctx.translate(-x, -y + 6); }
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(dir, 1);
  // wings (sylvan)
  if (o.race === 'sylvan') {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    const flap = Math.sin(t * 6) * 3;
    ctx.beginPath(); ctx.moveTo(-4, -22); ctx.quadraticCurveTo(-22, -36 - flap, -16, -14); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, -22); ctx.quadraticCurveTo(-12, -38 - flap, -6, -14); ctx.closePath(); ctx.fill();
  }
  // legs
  ctx.fillStyle = shade(body, 0.55);
  ctx.fillRect(-6 + leg * 0.5, -8, 5, 8);
  ctx.fillRect(1 - leg * 0.5, -8, 5, 8);
  // body
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.moveTo(-9, -6); ctx.lineTo(9, -6); ctx.lineTo(7, -24); ctx.lineTo(-7, -24); ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim; ctx.fillRect(-8, -12, 16, 2);
  // weapon
  ctx.save();
  ctx.translate(9, -14);
  if (o.job === 'swordsman') {
    ctx.rotate(-0.5 + (o.swing || 0));
    ctx.fillStyle = '#e8eef5'; ctx.fillRect(-1.5, -20, 3, 18);
    ctx.fillStyle = '#b08030'; ctx.fillRect(-4, -3, 8, 3);
  } else if (o.job === 'archer') {
    ctx.strokeStyle = '#8a5a2a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, -4, 11, -1.3, 1.3); ctx.stroke();
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(2.9, -14.6); ctx.lineTo(2.9, 6.6); ctx.stroke();
  } else if (o.job === 'mage') {
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-1.5, -22, 3, 28);
    ellipse(ctx, 0, -24, 4, 4, '#ff8a3d'); ellipse(ctx, -1, -25, 1.5, 1.5, '#fff');
  } else {
    ctx.fillStyle = '#d9a836'; ctx.fillRect(-1.5, -16, 3, 20);
    ellipse(ctx, 0, -18, 5, 5, '#ffe9a0'); ctx.fillStyle = '#d9a836'; ctx.fillRect(-0.8, -22, 1.6, 8); ctx.fillRect(-4, -18.8, 8, 1.6);
  }
  ctx.restore();
  // arms
  ellipse(ctx, -8, -16, 3, 4, skin);
  ellipse(ctx, 8, -15, 3, 4, skin);
  // head
  ellipse(ctx, 0, -36, 13, 12.5, skin);
  // hair
  ctx.fillStyle = hair;
  ctx.beginPath(); ctx.ellipse(0, -40, 14, 10, 0, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-10, -36, 5, 9, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, -44); ctx.quadraticCurveTo(4, -40, 12, -34); ctx.lineTo(13, -42); ctx.closePath(); ctx.fill();
  // race features
  if (o.race === 'sylvan') {
    ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(10, -36); ctx.lineTo(19, -42); ctx.lineTo(11, -32); ctx.fill();
  } else if (o.race === 'nocturne') {
    ctx.fillStyle = '#3a2a3a';
    ctx.beginPath(); ctx.moveTo(-8, -46); ctx.lineTo(-11, -56); ctx.lineTo(-4, -48); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5, -48); ctx.lineTo(8, -58); ctx.lineTo(10, -46); ctx.fill();
  } else if (o.race === 'automa') {
    ctx.strokeStyle = '#7a8898'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(2, -56); ctx.stroke();
    ellipse(ctx, 2, -57, 2.5, 2.5, '#ff5a7a');
    ctx.strokeStyle = 'rgba(80,100,120,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(8, -32); ctx.lineTo(12, -30); ctx.stroke();
  }
  // eyes + blush
  const blink = (Math.floor(t * 10 + (o.seed || 0)) % 40) === 0;
  if (blink) { ctx.fillStyle = '#2a1a2a'; ctx.fillRect(1, -35, 5, 1.5); ctx.fillRect(7.5, -35, 4, 1.5); } else {
    ellipse(ctx, 3.5, -34.5, 2, 3, '#2a1a2a'); ellipse(ctx, 9.5, -34.5, 1.8, 3, '#2a1a2a');
    ellipse(ctx, 4, -35.5, 0.8, 1, '#fff'); ellipse(ctx, 10, -35.5, 0.7, 1, '#fff');
  }
  ellipse(ctx, 2, -29.5, 2.5, 1.3, 'rgba(255,120,140,.45)');
  // hats
  if (o.job === 'mage') {
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(-15, -44); ctx.lineTo(15, -44); ctx.lineTo(2, -66); ctx.lineTo(-6, -60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-14, -46, 28, 3);
  } else if (o.job === 'cleric') {
    ctx.fillStyle = '#fff'; ctx.fillRect(-12, -49, 24, 4); ctx.fillStyle = trim; ctx.fillRect(-1, -53, 2, 6);
  } else if (o.job === 'archer') {
    ctx.fillStyle = '#3d7a3a'; ctx.beginPath(); ctx.moveTo(-14, -44); ctx.lineTo(13, -47); ctx.lineTo(-4, -53); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e04a4a'; ctx.beginPath(); ctx.moveTo(-6, -51); ctx.lineTo(-16, -60); ctx.lineTo(-3, -50); ctx.fill();
  }
  ctx.restore();
  if (o.dead) ctx.restore();
}

function drawMob(ctx, x, y, k, t, dir, hitT) {
  ctx.save();
  ellipse(ctx, x, y, 12, 4.5, 'rgba(0,0,0,.25)');
  ctx.translate(x, y);
  ctx.scale(dir || 1, 1);
  if (hitT > 0) ctx.filter = 'brightness(2)';
  if (k === 'jellopop') {
    const sq = Math.sin(t * 5) * 0.08;
    ctx.scale(1 + sq, 1 - sq);
    ctx.fillStyle = 'rgba(110,205,255,.9)';
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(-15, -22, 0, -22); ctx.quadraticCurveTo(15, -22, 14, 0); ctx.closePath(); ctx.fill();
    ellipse(ctx, -5, -15, 3, 2, 'rgba(255,255,255,.7)');
    ellipse(ctx, 3, -10, 1.6, 2.4, '#123'); ellipse(ctx, 8, -10, 1.6, 2.4, '#123');
  } else if (k === 'capling') {
    const b = Math.abs(Math.sin(t * 4)) * 2;
    ctx.translate(0, -b);
    ctx.fillStyle = '#f3e6cc'; ctx.fillRect(-6, -14, 12, 14);
    ellipse(ctx, 2, -8, 1.3, 2, '#222'); ellipse(ctx, 5, -8, 1.3, 2, '#222');
    ctx.fillStyle = '#d6453a'; ctx.beginPath(); ctx.ellipse(0, -15, 15, 11, 0, Math.PI, 0); ctx.fill();
    ellipse(ctx, -6, -20, 2.5, 2, '#fff'); ellipse(ctx, 4, -22, 3, 2.3, '#fff'); ellipse(ctx, 9, -17, 2, 1.6, '#fff');
  } else if (k === 'hopkin') {
    const hop = Math.abs(Math.sin(t * 6)) * 6;
    ctx.translate(0, -hop);
    ellipse(ctx, 0, -9, 11, 9, '#f6f1f4');
    ellipse(ctx, 5, -18, 7, 6.5, '#f6f1f4');
    ellipse(ctx, 2, -30, 2.5, 8, '#f6f1f4'); ellipse(ctx, 8, -29, 2.5, 8, '#f6f1f4');
    ellipse(ctx, 2, -30, 1.2, 6, '#f7b5c8'); ellipse(ctx, 8, -29, 1.2, 6, '#f7b5c8');
    ellipse(ctx, 8, -19, 1.3, 1.8, '#c22'); ellipse(ctx, -10, -8, 3, 3, '#fff');
  } else if (k === 'thornboar') {
    const b = Math.sin(t * 8) * 1;
    ctx.translate(0, b);
    ctx.fillStyle = '#5a3a24';
    for (let i = -10; i <= 6; i += 4) { ctx.beginPath(); ctx.moveTo(i - 3, -18); ctx.lineTo(i, -28); ctx.lineTo(i + 3, -18); ctx.fill(); }
    ellipse(ctx, -2, -11, 16, 10, '#8a5a36');
    ellipse(ctx, 12, -10, 7, 6.5, '#9a6a44');
    ellipse(ctx, 18, -8, 3.5, 3, '#e8a0a0');
    ctx.fillStyle = '#fff8e0'; ctx.beginPath(); ctx.moveTo(14, -5); ctx.lineTo(20, -12); ctx.lineTo(16, -4); ctx.fill();
    ellipse(ctx, 12, -13, 1.4, 1.6, '#200');
    ctx.fillStyle = '#5a3a24'; ctx.fillRect(-12, -3, 4, 4); ctx.fillRect(4, -3, 4, 4);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ world objects
function drawTree(ctx, x, y, s) {
  ellipse(ctx, x, y, 16, 6, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x - 3.5, y - 22, 7, 22);
  const g = ['#2f7d3a', '#3e9a45', '#55b552'];
  const sw = Math.sin(performance.now() / 900 + s) * 1.2;
  ellipse(ctx, x + sw * 0.5, y - 30, 20, 15, g[0]);
  ellipse(ctx, x + sw, y - 42, 16, 13, g[1]);
  ellipse(ctx, x + sw * 1.4, y - 52, 10, 9, g[2]);
  ellipse(ctx, x - 6 + sw, y - 46, 4, 3, 'rgba(255,255,255,.18)');
}
function drawRock(ctx, x, y) {
  ellipse(ctx, x, y + 1, 15, 5, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#8c8a9a';
  ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 10, y - 14); ctx.lineTo(x + 2, y - 19); ctx.lineTo(x + 13, y - 10); ctx.lineTo(x + 14, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9a7b8'; ctx.beginPath(); ctx.moveTo(x - 10, y - 14); ctx.lineTo(x + 2, y - 19); ctx.lineTo(x + 4, y - 9); ctx.lineTo(x - 6, y - 6); ctx.closePath(); ctx.fill();
}
function drawWall(ctx, tx, ty) {
  const H = 38;
  const p = iso(tx, ty), r = iso(tx + 1, ty), b = iso(tx + 1, ty + 1), l = iso(tx, ty + 1);
  ctx.fillStyle = '#e9dcbc'; // left face
  ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x, b.y - H); ctx.lineTo(l.x, l.y - H); ctx.fill();
  ctx.fillStyle = '#cdbb94'; // right face
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(r.x, r.y); ctx.lineTo(r.x, r.y - H); ctx.lineTo(b.x, b.y - H); ctx.fill();
  ctx.fillStyle = '#7a5a40'; ctx.fillRect(b.x - 1, b.y - H, 2, H);
  ctx.fillStyle = '#c4604a'; // roof
  ctx.beginPath(); ctx.moveTo(p.x, p.y - H - 6); ctx.lineTo(r.x, r.y - H - 6); ctx.lineTo(b.x, b.y - H - 6); ctx.lineTo(l.x, l.y - H - 6); ctx.fill();
  ctx.fillStyle = '#a84c3a';
  ctx.beginPath(); ctx.moveTo(l.x, l.y - H - 6); ctx.lineTo(b.x, b.y - H - 6); ctx.lineTo(b.x, b.y - H); ctx.lineTo(l.x, l.y - H); ctx.fill();
  ctx.fillStyle = '#8f3e2f';
  ctx.beginPath(); ctx.moveTo(b.x, b.y - H - 6); ctx.lineTo(r.x, r.y - H - 6); ctx.lineTo(r.x, r.y - H); ctx.lineTo(b.x, b.y - H); ctx.fill();
  if ((tx + ty) % 2 === 0) { // window
    ctx.fillStyle = '#6ab4e8';
    const cx = (l.x + b.x) / 2, cy = (l.y + b.y) / 2 - H / 2;
    ctx.beginPath(); ctx.moveTo(cx - 6, cy - 3 - 5); ctx.lineTo(cx + 6, cy + 3 - 5); ctx.lineTo(cx + 6, cy + 3 + 5); ctx.lineTo(cx - 6, cy - 3 + 5); ctx.fill();
  }
}
function drawLamp(ctx, x, y, t) {
  ellipse(ctx, x, y, 6, 2.5, 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#3a3a4a'; ctx.fillRect(x - 2, y - 40, 4, 40);
  const g = ctx.createRadialGradient(x, y - 44, 1, x, y - 44, 20);
  g.addColorStop(0, `rgba(255,230,150,${0.8 + Math.sin(t * 3) * 0.1})`); g.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 20, y - 64, 40, 40);
  ellipse(ctx, x, y - 44, 5, 6, '#ffe9a0');
}
function drawPortal(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = (t * 0.8 + i / 3) % 1;
    ctx.strokeStyle = `rgba(160,220,255,${1 - a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 10 + a * 18, (10 + a * 18) / 2, 0, 0, Math.PI * 2); ctx.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const a = (t * 1.3 + i / 4) % 1;
    ellipse(ctx, x + Math.sin(i * 2 + t) * 10, y - a * 40, 2, 2, `rgba(200,240,255,${1 - a})`);
  }
}

// ------------------------------------------------------------------ ground prerender
const GROUND_COL = { 0: ['#79c25a', '#73bb55', '#80c860'], 1: ['#cfa872', '#c8a06a'], 2: ['#4fa3e0', '#58aae4'], 3: ['#bdb8cc', '#b4afc4'], 4: ['#79c25a', '#80c860'] };
function prerenderGround(map) {
  const offX = map.h * TW / 2;
  const c = document.createElement('canvas');
  c.width = (map.w + map.h) * TW / 2; c.height = (map.w + map.h) * TH / 2 + 2;
  const g = c.getContext('2d');
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const t = map.ground[y][x], cols = GROUND_COL[t];
    const p = iso(x, y);
    const px = p.x + offX, py = p.y;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px + TW / 2, py + TH / 2); g.lineTo(px, py + TH); g.lineTo(px - TW / 2, py + TH / 2); g.closePath();
    g.fillStyle = cols[Math.floor(rnd() * cols.length)]; g.fill();
    if (t === 3) { g.strokeStyle = 'rgba(80,70,100,.25)'; g.lineWidth = 1; g.stroke(); }
    if (t === 0 || t === 4) for (let i = 0; i < 4; i++) {
      g.fillStyle = 'rgba(40,110,40,.35)';
      g.fillRect(px - 14 + rnd() * 28, py + 8 + rnd() * 16, 1.5, 3);
    }
    if (t === 4) for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#ffef7a', '#ff9ac8', '#ffffff', '#b8a0ff'][Math.floor(rnd() * 4)];
      g.beginPath(); g.arc(px - 12 + rnd() * 24, py + 9 + rnd() * 14, 2, 0, Math.PI * 2); g.fill();
    }
    if (t === 2) { g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(px - 8, py + 14); g.lineTo(px + 4, py + 14); g.stroke(); }
  }
  // fountain rim in town
  return { canvas: c, offX };
}
function prerenderMini(map) {
  const c = document.createElement('canvas'); c.width = map.w; c.height = map.h;
  const g = c.getContext('2d');
  const col = { 0: '#79c25a', 1: '#cfa872', 2: '#4fa3e0', 3: '#bdb8cc', 4: '#79c25a' };
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    g.fillStyle = map.obj[y][x] === 1 ? '#2f7d3a' : map.obj[y][x] === 3 ? '#c4604a' : map.obj[y][x] === 2 ? '#8c8a9a' : col[map.ground[y][x]];
    g.fillRect(x, y, 1, 1);
  }
  for (const p of map.portals) { g.fillStyle = '#a0dcff'; g.fillRect(p.x, p.y, 1, 1); }
  return c;
}

// ------------------------------------------------------------------ state
const canvas = $('game'), ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
let zoom = Math.min(window.innerWidth, window.innerHeight) < 600 ? 0.85 : 1.15;
let ws = null, myId = null, map = null, ground = null, mini = null, statics = [];
const players = new Map(), mobs = new Map(), bubbles = new Map();
let effects = [];
let me = null, mySkill = null;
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

// ------------------------------------------------------------------ network
function onMsg(m) {
  switch (m.t) {
    case 'loginFail': $('loginErr').textContent = m.err; $('play').disabled = false; ws.close(); break;
    case 'welcome':
      myId = m.id; mySkill = m.skill;
      $('login').classList.add('hidden'); $('hud').classList.remove('hidden');
      $('skillIcon').textContent = SKILL_ICON[mySkill.id] || '⭐';
      $('skillName').textContent = mySkill.name;
      setTimeout(() => $('help').classList.add('hidden'), 12000);
      break;
    case 'map':
      map = m.map; ground = prerenderGround(map); mini = prerenderMini(map);
      players.clear(); mobs.clear(); effects = []; clickMark = null;
      statics = [];
      for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.obj[y][x]) statics.push({ x: x + 0.5, y: y + 0.5, tx: x, ty: y, o: map.obj[y][x] });
      $('mapName').textContent = map.name + (map.safe ? ' · Safe zone' : '');
      closeDialog();
      addChat(null, `Entered ${map.name}.`, true);
      break;
    case 's': onSnap(m); break;
    case 'chat':
      addChat(m.from, m.text, m.sys);
      if (m.id && map && m.map === map.id) bubbles.set(m.id, { text: m.text, until: performance.now() + 5000 });
      break;
    case 'dialog': openDialog(m); break;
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
  }
  for (const id of store.keys()) if (!seen.has(id)) store.delete(id);
}

function onSnap(s) {
  syncEnt(players, s.p, ['x', 'y', 'd', 'hp', 'mh', 'mv', 'dead', 'l', 'n', 'r', 'j']);
  syncEnt(mobs, s.m, ['x', 'y', 'd', 'hp', 'mh', 'k']);
  for (const f of s.fx) onFx(f);
  me = s.me;
  updateHud();
}

function onFx(f) {
  const now = performance.now();
  if (f.k === 'dmg') {
    effects.push({ k: 'text', x: f.x, y: f.y, text: String(f.v), color: f.to === 'p' ? '#ff6a6a' : f.c ? '#ffb43a' : '#fff', big: f.c, t0: now, life: 900 });
    const tgt = f.to === 'm' ? [...mobs.values()].find((m) => Math.abs(m.x - f.x) < 0.3 && Math.abs(m.y - f.y) < 0.3) : null;
    if (tgt) tgt.hitT = 0.12;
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
  $('potCount').textContent = me.pots;
  $('btnPotion').classList.toggle('off', me.pots <= 0);
  $('btnSkill').classList.toggle('off', me.mp < mySkill.mp);
  $('skillCd').style.height = (100 * Math.min(1, me.scd / mySkill.cd)) + '%';
  $('deadBox').classList.toggle('hidden', !me.dead);
  const tg = me.tg && mobs.get(me.tg);
  $('targetFrame').classList.toggle('hidden', !tg);
  if (tg) { $('tgName').textContent = MOB_NAMES[tg.k] || tg.k; $('tgHp').style.width = (100 * tg.hp / tg.mh) + '%'; }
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
  const opts = $('dlgOpts'); opts.innerHTML = '';
  for (const o of m.opts) {
    const b = document.createElement('button'); b.textContent = o.label;
    b.onclick = () => sendMsg({ t: 'opt', id: o.id });
    opts.appendChild(b);
  }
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
$('btnSkill').onclick = () => sendMsg({ t: 'skill' });
$('btnPotion').onclick = () => sendMsg({ t: 'potion' });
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
  if (e.key === 'Escape') { closeDialog(); $('chatInput').blur(); return; }
  if (typing) return;
  if (e.key === '1') sendMsg({ t: 'skill' });
  else if (e.key === '2') sendMsg({ t: 'potion' });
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

function pick(ip, list, h) {
  let best = null, bd = Infinity;
  for (const e of list) {
    const s = iso(e.dx, e.dy);
    const dx = ip.x - s.x, dy = ip.y - s.y;
    if (Math.abs(dx) < 20 && dy < 8 && dy > -h) {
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
  const mob = pick(ip, mobs.values(), 36);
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
  for (const e of players.values()) { e.dx += (e.x - e.dx) * k; e.dy += (e.y - e.dy) * k; e.swingT = Math.max(0, (e.swingT || 0) - dt); }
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
  for (const p of players.values()) if (vis(p.dx, p.dy)) list.push({ z: p.dx + p.dy + (p.dead ? -0.3 : 0), pl: p });
  list.sort((a, b) => a.z - b.z);
  for (const d of list) {
    if (d.o) {
      const s = iso(d.o.x, d.o.y);
      if (d.o.o === 1) drawTree(ctx, s.x, s.y + 4, d.o.tx * 3 + d.o.ty);
      else if (d.o.o === 2) drawRock(ctx, s.x, s.y + 4);
      else if (d.o.o === 3) drawWall(ctx, d.o.tx, d.o.ty);
      else if (d.o.o === 4) drawLamp(ctx, s.x, s.y, t);
    } else if (d.npc) {
      const n = d.npc, s = iso(n.x, n.y);
      drawChar(ctx, s.x, s.y, { race: 'human', job: n.kind === 'healer' ? 'cleric' : 'mage', hair: n.look.hair, body: n.look.body, dir: -1 }, t);
      label(ctx, s.x, s.y - 74, n.name, '#ffe48a');
      const bob = Math.sin(t * 3) * 3;
      ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd36b';
      ctx.fillText(n.kind === 'shop' ? '💰' : '💗', s.x, s.y - 88 + bob);
    } else if (d.mob) {
      const m = d.mob; let s = iso(m.dx, m.dy);
      if (m.lungeT > 0) s = { x: s.x + m.d * 4, y: s.y };
      drawMob(ctx, s.x, s.y, m.k, t + m.seed, m.d, m.hitT);
      if (m.hp < m.mh || (me && me.tg === m.id)) hpBar(ctx, s.x, s.y - 40, m.hp / m.mh, '#ff6a6a');
      if (me && me.tg === m.id) label(ctx, s.x, s.y - 46, MOB_NAMES[m.k], '#ffb0b0');
    } else {
      const p = d.pl, s = iso(p.dx, p.dy);
      const swing = p.swingT > 0 ? Math.sin((p.swingT / 0.3) * Math.PI) * 1.6 : 0;
      drawChar(ctx, s.x, s.y, { race: p.r, job: p.j, dir: p.d, moving: p.mv && Math.hypot(p.x - p.dx, p.y - p.dy) > 0.02, dead: p.dead, swing, seed: p.seed }, t);
      label(ctx, s.x, s.y - 74, `${p.n}  Lv${p.l}`, p.id === myId ? '#9fe0ff' : '#ffffff');
      if (p.id !== myId) hpBar(ctx, s.x, s.y - 68, p.hp / p.mh, '#7dff8a');
      const b = bubbles.get(p.id);
      if (b && b.until > now) bubble(ctx, s.x, s.y - 92, b.text); else if (b) bubbles.delete(p.id);
    }
  }
  drawEffects(now);
  drawMinimap();
}

function label(ctx, x, y, text, color) {
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function hpBar(ctx, x, y, f, col) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 16, y, 32, 4);
  ctx.fillStyle = col; ctx.fillRect(x - 16, y, 32 * Math.max(0, f), 4);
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
        const col = f.job === 'fire' ? '255,140,50' : f.job === 'cleric' ? '255,240,150' : '150,180,255';
        const r = f.job === 'fire' ? 9 : 5;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2);
        g.addColorStop(0, `rgba(255,255,255,1)`); g.addColorStop(0.4, `rgba(${col},.9)`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (f.k === 'slash') {
      const s = iso(f.x, f.y);
      ctx.strokeStyle = `rgba(255,255,255,${1 - a})`; ctx.lineWidth = f.big ? 5 : 3;
      ctx.beginPath(); ctx.arc(s.x, s.y - 16, f.big ? 26 : 18, -2.4 + a * 1.5, -0.6 + a * 1.5); ctx.stroke();
    } else if (f.k === 'boom' || f.k === 'ring') {
      const s = iso(f.x, f.y), col = f.color || '255,130,50', r = 10 + a * (f.k === 'boom' ? 50 : 34);
      ctx.strokeStyle = `rgba(${col},${1 - a})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, r, r / 2, 0, 0, Math.PI * 2); ctx.stroke();
      if (f.k === 'boom') { ctx.fillStyle = `rgba(255,200,80,${0.5 * (1 - a)})`; ctx.beginPath(); ctx.ellipse(s.x, s.y - 10, r * 0.7, r * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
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
