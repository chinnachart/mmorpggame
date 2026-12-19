// Lumina Tales Online - browser client (desktop + mobile).
import {
  TW, TH, iso, NPC_FACE, RACE_LOOK, JOB_LOOK, ellipse, drawChar, onHeadLoaded, drawBuffFront, drawMob, drawKin, drawShiny, drawTree, drawRock, drawWall, drawLamp,
  drawPortal, drawCrystal, onArtReady, paintedMap, GROUND_TEX, drawHouse, houseBox, drawFountain, drawSign, artImage, drawNode, drawPillar, drawFurn, drawCrop, drawStall, prerenderGround, prerenderEdge, mistPuff, prerenderMini,
  attackPose, ATK_RELEASE, ATK_RELEASE_NL, HAIR_COLS, EYE_COLS, OUTFIT_COLS, setMobVariants, setView, viewRot, setRareKins, kinTop, kinPainted, unIso, depthOf, screenVec, worldDir, viewMatrix,
  charOutline, setCharOutline, charOutlineAuto,
  NEWLOOK,
} from './art.js';
if (NEWLOOK) document.documentElement.classList.add('cream'); // cream storybook UI (cream.css) goes with the new look
import {
  initUI, setGameData, setInv, setMe, setMap, openShop, closeWindows, anyWindowOpen, toggleBag, toggleKin, openWin, closeWin, winKind,
  setQuests, questMarks, setSceneList, onTrade, onWin, openPlayerMenu, showInvite, setBanner, bestPotion, el, onEnhanced, setJob, setKins, setGacha, onJunk, setWb, initAdvice, placeBanner,
} from './ui.js';
import { initTips, updateTips, restartTips } from './guide.js';
import { trainingMsg, trainingOff, trainingActive, updateTraining } from './training.js';
import { actionOf } from './keys.js';
import { SKILL_FX } from './skillfx.js';
import { unlock, sfx, setMusicMood, setBossMusic, musicNow, setMusicTrack } from './sound.js';
import { playScene } from './story.js';
import { initHudEdit, closeTop } from './hudedit.js';
import { powerFrame, setSaverInfo } from './power.js';
// audio may only start after the player interacts with the page
for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
document.addEventListener('click', (e) => { if (e.target.closest('button')) sfx('click'); });

const $ = (id) => document.getElementById(id);
// an invite link (?ref=CODE on the home page or /play) is remembered until a new character is made
const refFromLink = () => { try { return localStorage.getItem('lt.ref') || ''; } catch { return ''; } };
try { const r = new URLSearchParams(location.search).get('ref'); if (r && /^[A-Za-z0-9]{4,12}$/.test(r)) localStorage.setItem('lt.ref', r.toUpperCase()); } catch {}
// which way something faces on screen (1 right, -1 left). The server sends it for the unturned view;
// in the two side views it is worked out from the way the thing actually moves.
// What an animated Kin is doing right now: coming out, casting, attacking, hopping along, or (null) standing
function kinAnim(k, now) {
  if (k.bornT && now - k.bornT < 720) return { a: 'summon', p: (now - k.bornT) / 720 };
  if (k.skT && now - k.skT < 900) return { a: 'skill', p: (now - k.skT) / 900 };
  if (k.atkT && now - k.atkT < 480) return { a: 'attack', p: (now - k.atkT) / 480 };
  if ((k.walkAmt || 0) > 0.4) return { a: 'move', p: (k.walkPh || 0) / (Math.PI * 2) };
  return null;
}
function faceOf(e) {
  const r = viewRot(), d = e.d || 1;
  if (r === 0 && e.id !== myId) return d;
  if (r === 2) return -d;
  if (e.fx0 != null) { const s = screenVec(e.dx - e.fx0, e.dy - e.fy0).x; if (Math.abs(s) > 0.004) e.vd = s > 0 ? 1 : -1; }
  e.fx0 = e.dx; e.fy0 = e.dy;
  return e.vd || d;
}
// how much something faces the camera, from the way it moves on screen (8 directions together with faceOf):
// 1 = front (walking down the screen), 0.5 = front three-quarter, 0 = side, -0.5 = back three-quarter, -1 = back
const FV_OF_SECTOR = { 0: 0, 1: 0.5, 2: 1, 3: 0.5, 4: 0, '-4': 0, '-3': -0.5, '-2': -1, '-1': -0.5 };
function faceV(e) {
  if (e.vx0 != null) {
    const v = screenVec(e.dx - e.vx0, e.dy - e.vy0), sy = v.y * 2; // undo the flattening so the 8 sectors are even
    if (Math.hypot(v.x, sy) > 0.006) e.fv = FV_OF_SECTOR[Math.round(Math.atan2(sy, v.x) / (Math.PI / 4))] ?? 0;
  }
  e.vx0 = e.dx; e.vy0 = e.dy;
  return e.fv ?? 0.5; // a new arrival faces the camera a little
}
let viewTurn = Number(localStorage.getItem('lto_view')) || 0;
// painted images load in the background; redraw the ground once they are in
onArtReady(() => { if (map && (paintedMap(map.id) || GROUND_TEX)) { ground = prerenderGround(map); edge = prerenderEdge(map); } });
function turnView(by) {
  viewTurn = (viewTurn + by + 4) % 4;
  recenter();
  try { localStorage.setItem('lto_view', viewTurn); } catch { /* private mode */ }
  if (!map) return;
  setView(viewTurn, map.w, map.h);
  ground = prerenderGround(map); edge = prerenderEdge(map);
  const mine = players.get(myId);
  if (mine) { const c = iso(mine.dx, mine.dy); camera.x = c.x; camera.y = c.y - 20; }
  if (held.size || pad.size) sendStep();
}

// ------------------------------------------------------------------ state
const canvas = $('game'), ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
let zoom = Math.min(window.innerWidth, window.innerHeight) < 600 ? 0.85 : 1.15;
let ws = null, myId = null, map = null, ground = null, edge = null, mini = null, statics = [];
const players = new Map(), mobs = new Map(), bubbles = new Map();
let effects = [];
// boss down: everyone on the map jumps for joy for a moment (see the 'cheer' effect)
let cheer = null; const CHEER_MS = 2600;
const cheerOf = (seed, now) => { if (!cheer) return null; const c = (now - cheer.t0 - ((seed || 0) * 997 % 250)) / CHEER_MS; return c >= 0 && c < 1 ? c : null; };
let shakeT = 0; // screen shake after your own critical hits
let me = null, mobInfo = {}, items = {}, kinInfo = {};
let clickMark = null, placing = null, cast = null, myRace = 'human', events = [];
let vendors = [], dep = new Set();

let resScale = 1; // lowered by slowWatch when the device cannot keep up
function resize() {
  W = window.innerWidth; H = window.innerHeight;
  // sharper on phones (up to 2.5×), but keep huge screens under about 8 million pixels
  DPR = Math.min(window.devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 2 : 2.5, Math.max(1, Math.sqrt(8e6 / Math.max(1, W * H)))) * resScale;
  canvas.width = W * DPR; canvas.height = H * DPR;
}
window.addEventListener('resize', resize);
resize();

// ------------------------------------------------------------------ login UI
const BUILD = document.querySelector('meta[name="build"]')?.content || '';
// Safari can restore a page from memory after a deploy: load it fresh instead.
window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
let myJobNames = null, elInfo = {};
let race = localStorage.getItem('lt.race') || 'human';
let job = localStorage.getItem('lt.job') || 'swordsman';
if (!JOB_LOOK[job]) job = 'swordsman'; // a job that was taken out (Cleric)
$('lid').value = localStorage.getItem('lt.lid') || '';
// "stay signed in": the server gives this device a token at each login. With it the player can come back
// (after a drop, a server update or closing the tab) without typing the password.
const savedTok = () => { const t = localStorage.getItem('lt.tok'), n = localStorage.getItem('lt.tokName'); return t && n ? { t, n } : null; };
const tokFor = (name) => { const s = savedTok(); return s && s.n.toLowerCase() === name.toLowerCase() ? s.t : null; };
let noAuto = false; // set when the drop was on purpose (log out, signed in elsewhere)
window.__logout = () => { noAuto = true; localStorage.removeItem('lt.tok'); localStorage.removeItem('lt.tokName'); try { ws && ws.close(); } catch {} };
// ---- character select: job cards with portraits, a turning character on a podium, job details
const JOB_CARD = {
  swordsman: { th: 'นักดาบ', weapon: '🗡️ ดาบ · Sword', path: ['Swordsman', 'Knight', 'Paladin'], alt: ['Berserker', 'Warlord'], st: { HP: 110, MP: 30, ATK: 12, DEF: 5, ระยะ: 1 }, desc: 'นักสู้ระยะประชิด เลือดเยอะ ทนทาน เหมาะกับผู้เริ่มต้น' },
  archer: { th: 'นักธนู', weapon: '🏹 ธนู · Bow', path: ['Archer', 'Ranger', 'Starshot'], alt: ['Stalker', 'Nightshade'], st: { HP: 85, MP: 40, ATK: 11, DEF: 3, ระยะ: 5 }, desc: 'ยิงจากระยะไกล โจมตีเร็ว เดินหลบไปยิงไปได้' },
  mage: { th: 'นักเวท', weapon: '🔮 คทา · Staff', path: ['Mage', 'Sorcerer', 'Archmage'], alt: ['Frostweaver', 'Glacier Sage'], st: { HP: 70, MP: 70, ATK: 13, DEF: 2, ระยะ: 4 }, desc: 'เวทไฟทำดาเมจสูงเป็นวงกว้าง แต่ตัวบาง ต้องระวัง' },
  assassin: { th: 'นักฆ่า', weapon: '🔪 มีดสั้นคู่ · Daggers', path: ['Assassin', 'Shadow', 'Phantom'], alt: ['Nightblade', 'Reaper'], st: { HP: 85, MP: 40, ATK: 8, DEF: 3, ระยะ: 1 }, desc: 'ตีเร็วที่สุดในเกม แทงรัวสองมือ คริติคอลแรง แต่ตัวบาง ต้องรู้จักหลบ', code: 1 },
};
// job cards show the character drawn by the game itself, the same as in the world
const portraits = {};
function codePortrait(k) {
  if (portraits[k]) return portraits[k];
  const c = document.createElement('canvas'); c.width = c.height = 220; const x = c.getContext('2d');
  x.translate(110, 196); x.scale(3.1, 3.1);
  const L = { swordsman: [1, 0, 0, 0], archer: [2, 9, 2, 1], mage: [4, 8, 4, 2], assassin: [3, 1, 3, 4] }[k] || [0, 0, 0, 0];
  drawChar(x, 0, 0, { race: 'human', job: k, look: L, dir: 1, face: 0.9, weapon: 3, wl: 3, seed: 2 }, 0.4);
  return (portraits[k] = c.toDataURL());
}
onHeadLoaded(() => { for (const k in portraits) delete portraits[k]; for (const im of document.querySelectorAll('img[data-jp]')) im.src = codePortrait(im.dataset.jp); });
const STAT_MAX = { HP: 110, MP: 70, ATK: 13, DEF: 5, ระยะ: 5 };
// eight facings for the ◀ ▶ buttons: front, front-right, right, back-right, back, back-left, left, front-left
const FACINGS = [[1, 1], [1, 0.5], [1, 0], [1, -0.5], [1, -1], [-1, -0.5], [-1, 0], [-1, 0.5]];
let facing = 1, lastTurn = 0;
function buildPicks() {
  const races = $('races'); races.innerHTML = '';
  for (const [k, v] of Object.entries(RACE_LOOK)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = v.label;
    if (k === race) b.className = 'on';
    b.onclick = () => { race = k; buildPicks(); };
    races.appendChild(b);
  }
  const jobs = $('jobs'); jobs.innerHTML = '';
  for (const [k, v] of Object.entries(JOB_LOOK)) {
    const b = document.createElement('button'); b.type = 'button';
    if (k === job) b.className = 'on';
    const img = document.createElement('img'); img.src = codePortrait(k); img.alt = ''; img.dataset.jp = k;
    const cap = document.createElement('span'); cap.textContent = `${JOB_CARD[k].th}\n${v.label}`;
    b.append(img, cap);
    b.onclick = () => { job = k; buildPicks(); };
    jobs.appendChild(b);
  }
  const c = JOB_CARD[job];
  $('jobTitle').textContent = `${JOB_LOOK[job].icon} ${c.th} · ${JOB_LOOK[job].label}`;
  $('jobInfo').textContent = `${c.desc}\n${c.weapon}\nเผ่า ${RACE_LOOK[race].label}: ${RACE_LOOK[race].info}\nแต้มติดตัวเผ่า: ${Object.entries(RACE_LOOK[race].st).map(([k, v]) => `${k.toUpperCase()} ${v}`).join(' · ')}`;
  const st = $('jobStats'); st.innerHTML = '';
  for (const [n, v] of Object.entries(c.st)) {
    const row = document.createElement('div'); row.className = 'stat';
    const lab = document.createElement('b'); lab.textContent = n;
    const bar = document.createElement('i'); const fill = document.createElement('u'); fill.style.width = Math.round(100 * v / STAT_MAX[n]) + '%';
    bar.append(fill); row.append(lab, bar); st.append(row);
  }
  const jp = $('jobPath'); jp.innerHTML = '';
  const line = (names, lv) => { const d = document.createElement('div'); d.className = 'path'; names.forEach((n, i) => { const s = document.createElement('span'); s.textContent = n; s.title = 'Lv ' + lv[i]; d.append(s); }); return d; };
  jp.append(line(c.path, [1, 20, 50]));
  const alt = document.createElement('div'); alt.className = 'path alt';
  const sp = document.createElement('small'); sp.textContent = 'หรือสายรอง Lv 20 →'; alt.append(sp);
  c.alt.forEach((n) => { const s = document.createElement('span'); s.textContent = n; alt.append(s); });
  jp.append(alt);
}
buildPicks();
// the look of a new character: hair style, hair colour, eye colour, outfit colour (kept on this device)
const HAIR_TH = ['คลาสสิก', 'ผมชี้', 'หางม้า', 'บ๊อบ', 'ผมยาว', ...(NEWLOOK ? ['ทวินเทล'] : [])];
const EYE_TH = ['ตากลม', 'ตาอ่อนโยน'];
let look = [0, 0, 0, 0, 0];
try { const v = JSON.parse(localStorage.getItem('lt.look') || 'null'); if (Array.isArray(v) && v.length >= 4) look = [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.floor(Number(v[i]) || 0))); look[0] %= HAIR_TH.length; look[4] %= EYE_TH.length; } catch {}
function buildLooks() {
  const box = $('looks'); box.innerHTML = '';
  const save = () => { try { localStorage.setItem('lt.look', JSON.stringify(look)); } catch {} buildLooks(); };
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const row = (label, body) => { const r = mk('div', 'lrow'); r.append(mk('b', '', label), body); box.append(r); };
  const step = mk('div', 'step');
  const prev = mk('button', '', '◀'), next = mk('button', '', '▶'); prev.type = next.type = 'button';
  prev.setAttribute('aria-label', 'ทรงผมก่อนหน้า'); next.setAttribute('aria-label', 'ทรงผมถัดไป');
  prev.onclick = () => { look[0] = (look[0] + HAIR_TH.length - 1) % HAIR_TH.length; save(); };
  next.onclick = () => { look[0] = (look[0] + 1) % HAIR_TH.length; save(); };
  step.append(prev, mk('span', '', HAIR_TH[look[0]] || HAIR_TH[0]), next);
  row('💇 ทรงผม', step);
  if (NEWLOOK) { // eye shape
    const es = mk('div', 'sws');
    EYE_TH.forEach((n, k) => { const b = mk('button', look[4] === k ? 'on' : '', n); b.type = 'button'; b.classList.add('txt'); b.onclick = () => { look[4] = k; save(); }; es.append(b); });
    row('👀 แบบตา', es);
  }
  for (const [label, i, cols] of [['🎨 สีผม', 1, HAIR_COLS], ['👁️ สีตา', 2, EYE_COLS], ['👕 สีชุด', 3, OUTFIT_COLS]]) {
    const sws = mk('div', 'sws');
    cols.forEach((c, k) => { const b = mk('button', look[i] === k ? 'on' : ''); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', `${label} ${k + 1}`); b.onclick = () => { look[i] = k; save(); }; sws.append(b); });
    row(label, sws);
  }
  const rnd = mk('button', 'rnd', '🎲 สุ่มหน้าตา'); rnd.type = 'button';
  rnd.onclick = () => { look = [HAIR_TH.length, HAIR_COLS.length, EYE_COLS.length, OUTFIT_COLS.length, NEWLOOK ? EYE_TH.length : 1].map((n) => Math.floor(Math.random() * n)); save(); };
  box.append(rnd);
}
buildLooks();
$('turnL').onclick = () => { facing = (facing + 7) % 8; lastTurn = performance.now(); };
$('turnR').onclick = () => { facing = (facing + 1) % 8; lastTurn = performance.now(); };
const pctx = $('preview').getContext('2d');
{ const pd = Math.min(window.devicePixelRatio || 1, 3); $('preview').width = 320 * pd; $('preview').height = 300 * pd; pctx.setTransform(pd, 0, 0, pd, 0, 0); }
function drawPreview(t) {
  if ($('login').classList.contains('hidden')) return;
  // turns on its own until the player uses ◀ ▶, then waits a while
  if (t - lastTurn > 6000 && Math.floor(t / 1600) !== Math.floor((t - 17) / 1600)) facing = (facing + 1) % 8;
  pctx.clearRect(0, 0, 320, 300);
  const pod = artImage('podium');
  if (pod) { const w = 250, h = w * pod.height / pod.width; pctx.drawImage(pod, 160 - w / 2, 236 - h * 0.42, w, h); }
  else { pctx.fillStyle = 'rgba(255,220,150,.25)'; ellipse(pctx, 160, 240, 90, 24); pctx.fill(); }
  const [dir, face] = FACINGS[facing];
  pctx.save(); pctx.translate(160, 238); pctx.scale(3, 3);
  drawChar(pctx, 0, 0, { race, job, dir, face, moving: false, look }, t / 1000);
  pctx.restore();
  requestAnimationFrame(drawPreview);
}
requestAnimationFrame(drawPreview);

// ---- the 10-second story video: plays once on the first visit, can be skipped, and replays from ▶ ดูเรื่องราว
const INTRO_SUBS = [
  [0, 'กาลครั้งหนึ่ง ต้นไม้แห่งแสง Lumina ส่องสว่างให้ทั้งแผ่นดิน'],
  [3.4, 'แต่วันหนึ่ง แสงของมันเริ่มริบหรี่… เงามืดเริ่มคืบคลานเข้ามา'],
  [6.8, 'นักเดินทางคนหนึ่งมาถึงหมู่บ้าน Brightwell — การผจญภัยของคุณเริ่มต้นที่นี่'],
];
function closeIntro() {
  const v = $('introVid'); v.pause();
  $('intro').classList.add('hidden');
  try { localStorage.setItem('lt.introSeen', '1'); } catch {}
}
function playIntro() {
  const v = $('introVid');
  $('intro').classList.remove('hidden');
  $('introSub').textContent = INTRO_SUBS[0][1];
  try { v.currentTime = 0; } catch {}
  const p = v.play(); if (p && p.catch) p.catch(() => {});
}
$('introVid').addEventListener('timeupdate', () => {
  const t = $('introVid').currentTime; let txt = INTRO_SUBS[0][1];
  for (const [at, s] of INTRO_SUBS) if (t >= at) txt = s;
  if ($('introSub').textContent !== txt) $('introSub').textContent = txt;
});
$('introVid').addEventListener('ended', () => setTimeout(closeIntro, 700));
$('introVid').addEventListener('error', closeIntro);
$('introSkip').onclick = closeIntro;
$('introSound').onclick = () => { const v = $('introVid'); v.muted = !v.muted; $('introSound').textContent = v.muted ? '🔇 เปิดเสียง' : '🔊 ปิดเสียง'; if (v.paused) v.play().catch(() => {}); };
$('btnStory').onclick = playIntro;
let introSeen = false; try { introSeen = localStorage.getItem('lt.introSeen') === '1'; } catch {}
if (!introSeen && !/[?&]nointro\b/.test(location.search)) playIntro();

// ---- signing in. The first screen takes Google, an ID + password, or guest play;
// the character screen (race, job, look, name) comes after it, for a new account only.
// auth = how this visit signs in: { k: 'id', id, pass, reg } | { k: 'g' } | { k: 'guest', name, pass } | { k: 'tok', name }; .char = the character screen is showing
let auth = null, quietClose = false;
const showStage = (s) => { $('gate').classList.toggle('hidden', s !== 'gate'); $('selGrid').classList.toggle('hidden', s !== 'char'); };
const setErr = (t) => { $('loginErr').textContent = t; $('gateErr').textContent = t; };
const gateBusy = (on) => { for (const id of ['play', 'gateLogin', 'gateReg', 'guestBtn', 'contBtn']) $(id).disabled = on; };
function charStage(who, guest) {
  auth.char = true;
  $('charWho').textContent = who;
  $('nameLbl').classList.toggle('hidden', !!guest);
  if (!guest) $('name').value = '';
  showStage('char');
  if (!guest) $('name').focus();
}
$('play').onclick = () => { connect(); };
$('backGate').onclick = () => { auth = null; gCred = null; $('gNote').textContent = ''; setErr(''); showStage('gate'); };
const idAuth = (reg) => {
  const id = $('lid').value.trim(), pass = $('lpass').value;
  if (!id || !pass) { setErr('ใส่ไอดีและรหัสผ่าน หรือกดปุ่ม Google · Enter your ID and password, or use Google.'); return; }
  auth = { k: 'id', id, pass, reg }; guestTry = 0; connect();
};
$('gateLogin').onclick = () => idAuth(false);
$('gateReg').onclick = () => idAuth(true);
$('lpass').addEventListener('keydown', (e) => { if (e.key === 'Enter') idAuth(false); });
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') connect(); });
// Guest play: a name and a long random password made on this device and kept in it.
// The guest can see both in ☰ → 🔑 to log in elsewhere, or link the name to Gmail later.
let guestTry = 0, S_guest = null;
window.__guest = () => S_guest;
const guestRec = () => { try { return JSON.parse(localStorage.getItem('lt.guest') || 'null'); } catch { return null; } };
const newGuest = () => {
  const r = crypto.getRandomValues(new Uint32Array(5));
  const g = { name: 'Guest' + String(r[0] % 100000).padStart(5, '0'), pass: Array.from(r.slice(1), (n) => n.toString(36)).join('').slice(0, 20), fresh: 1 };
  localStorage.setItem('lt.guest', JSON.stringify(g)); return g;
};
const guestWho = (g) => `⚡ เล่นแบบ Guest · ชื่อชั่วคราว ${g.name} (ตั้งชื่อใหม่ได้ในเกมที่ ☰)`;
{ const g = guestRec(); if (g && !g.fresh) $('guestBtn').textContent = `⚡ เล่นต่อแบบ Guest (${g.name})`; }
// this device is remembered: one button goes straight back in
{ const s = savedTok(); if (s) { const b = $('contBtn'); b.textContent = `▶ เล่นต่อ: ${s.n}`; b.classList.remove('hidden'); b.onclick = () => { auth = { k: 'tok', name: s.n }; connect(); }; } }
// back from an automatic reconnect: log straight in with the saved token
if (sessionStorage.getItem('lt.auto') && savedTok()) {
  sessionStorage.removeItem('lt.auto');
  auth = { k: 'tok', name: savedTok().n };
  setTimeout(connect, 60);
}
$('guestBtn').onclick = () => {
  const old = guestRec();
  if (old && !old.fresh) { auth = { k: 'guest', name: old.name, pass: old.pass }; guestTry = 0; connect(); return; } // a guest who played before goes straight in
  const g = old || newGuest();
  auth = { k: 'guest', name: g.name, pass: g.pass }; guestTry = 1;
  charStage(guestWho(g), true);
};

// ---- Sign in with Google (shown only when the server has a Google Client ID)
const GOOGLE_ID = (document.querySelector('meta[name="google-id"]') || {}).content || '';
let gCred = null;
function gSignedIn(resp) {
  if (me && $('login').classList.contains('hidden') && resp && resp.credential) { sendMsg({ t: 'glink', g: resp.credential }); return; } // already playing: link this character to the Gmail
  gCred = resp && resp.credential;
  if (!gCred) return;
  $('gNote').textContent = '✅ ยืนยัน Gmail แล้ว · Google account confirmed';
  auth = { k: 'g' };
  connect();
}
if (/^[\w.-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_ID)) {
  $('gBox').classList.remove('hidden');
  const sc = document.createElement('script');
  sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true;
  sc.onload = () => {
    try {
      google.accounts.id.initialize({ client_id: GOOGLE_ID, callback: gSignedIn, ux_mode: 'popup', auto_select: false });
      google.accounts.id.renderButton($('gBtn'), { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'continue_with', width: 260, locale: 'th' });
    } catch { $('gBox').classList.add('hidden'); }
  };
  sc.onerror = () => $('gBox').classList.add('hidden');
  document.head.appendChild(sc);
}
window.__gLogin = (tok) => gSignedIn({ credential: tok }); // used by automated tests
// the in-game "link Gmail" window draws the same Google button
window.__gButton = (box) => { try { if (!window.google) return false; google.accounts.id.renderButton(box, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'continue_with', width: 240, locale: 'th' }); return true; } catch { return false; } };
window.__gOn = () => /^[\w.-]+\.apps\.googleusercontent\.com$/.test(GOOGLE_ID);

function connect() {
  if (!auth) return;
  const named = auth.char && auth.k !== 'guest';
  const cname = named ? $('name').value.trim() : '';
  setErr('');
  if (named && !cname) { setErr('ตั้งชื่อตัวละครก่อน · Name your character first.'); return; }
  const m = { t: 'login', race, job, look, v: BUILD, ...(refFromLink() ? { ref: refFromLink() } : {}) };
  if (auth.k === 'id') Object.assign(m, { id: auth.id, pass: auth.pass, name: cname }, auth.reg ? { reg: 1 } : {});
  else if (auth.k === 'g') Object.assign(m, { g: gCred, name: cname, pass: '' });
  else if (auth.k === 'guest') Object.assign(m, { name: auth.name, pass: auth.pass });
  else Object.assign(m, { name: auth.name, pass: '', tok: tokFor(auth.name) || 'x' });
  localStorage.setItem('lt.race', race); localStorage.setItem('lt.job', job);
  if (auth.k === 'id') localStorage.setItem('lt.lid', auth.id);
  gateBusy(true); quietClose = false;
  if (ws) ws.close();
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => ws.send(JSON.stringify(m));
  ws.onmessage = (e) => { try { onMsg(JSON.parse(e.data)); } catch (err) { reportErr(err); } };
  ws.onclose = () => {
    gateBusy(false);
    if (myId && !noAuto && savedTok()) { reconnectSoon(); return; }
    if (myId) $('conn').classList.remove('hidden');
    else if (!quietClose && !$('loginErr').textContent) setErr('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
  };
}
// A dropped game reconnects by itself: wait until the server answers again, then reload the page,
// which logs back in with the saved token (and picks up a new version if the drop was an update).
function reconnectSoon() {
  const box = $('conn');
  box.classList.remove('hidden');
  box.textContent = '📶 หลุดการเชื่อมต่อ — กำลังเชื่อมต่อใหม่อัตโนมัติ…';
  let n = 0;
  const tryOnce = () => {
    n++;
    fetch('/health', { cache: 'no-store' }).then((r) => r.ok ? r.text() : Promise.reject()).then(() => {
      sessionStorage.setItem('lt.auto', '1'); location.reload();
    }).catch(() => {
      if (n === 10) box.textContent = '📶 เซิร์ฟเวอร์กำลังเริ่มใหม่ — รอสักครู่ ระบบจะพากลับเข้าเกมเอง…';
      setTimeout(tryOnce, Math.min(8000, 1500 + n * 500));
    });
  };
  setTimeout(tryOnce, 800);
}
// Errors are shown on screen (so a screenshot tells what broke) and sent to the server's /diag list.
const seenErr = new Set();
function reportErr(e) {
  const msg = String((e && e.message) || e).slice(0, 200);
  if (seenErr.has(msg)) return;
  seenErr.add(msg);
  console.error(e);
  sendMsg({ t: 'clientErr', msg, stack: String((e && e.stack) || '').slice(0, 1200) });
  let box = $('errBox');
  if (!box) { box = document.createElement('div'); box.id = 'errBox'; document.body.appendChild(box); box.onclick = () => box.remove(); }
  box.textContent = `⚠️ เกิดข้อผิดพลาด (แคปหน้าจอนี้ส่งให้ผู้พัฒนา · แตะเพื่อปิด): ${msg}`;
}
window.addEventListener('error', (e) => reportErr(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => reportErr(e.reason));
const sendMsg = (m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
initUI(sendMsg, {
  startPlace(i, it) {
    placing = { i, id: S_id(i), it };
    setBanner(`${it.icon} แตะช่องเพื่อ${it.type === 'seed' ? 'ปลูก' : 'วาง'} ${it.name}`, 'ยกเลิก', cancelPlace, 'place');
  },
  cancelPlace,
  myRace: () => myRace,
  whisper: (name) => whisperTo(name),
  mob: (k) => mobInfo[k],
  inDuel: () => duel,
  restartTips,
  captureKey: (fn) => { keyCapture = fn; },
});
let invCache = [];
const S_id = (i) => invCache[i] && invCache[i].id;
function cancelPlace() { placing = null; setBanner(null); }

function buildStatics() {
  statics = [];
  const painted = paintedMap(map.id), used = new Set();
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const o = map.obj[y][x];
    if (!o || used.has(y * map.w + x)) continue;
    if (painted && o === 3) { // a block of wall tiles becomes one painted house
      let w = 0, h = 0;
      while (x + w < map.w && map.obj[y][x + w] === 3 && !used.has(y * map.w + x + w)) w++;
      while (y + h < map.h && map.obj[y + h].slice(x, x + w).every((v) => v === 3)) h++;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((y + j) * map.w + x + i);
      statics.push({ x: x + w / 2, y: y + h / 2, tx: x, ty: y, w, h, o: 'house', kind: statics.filter((s) => s.o === 'house').length % 2 });
      continue;
    }
    statics.push({ x: x + 0.5, y: y + 0.5, tx: x, ty: y, o });
  }
  if (painted && map.id === 'town') { // the fountain stands on the water tiles of the square
    let sx = 0, sy = 0, n = 0;
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (map.ground[y][x] === 2) { sx += x + 0.5; sy += y + 0.5; n++; }
    if (n && n <= 9) statics.push({ x: sx / n, y: sy / n, o: 'fountain' });
  }
}
// depth of a house: just in front of its nearest tile, so whoever stands behind it is drawn first
const houseDepth = (o) => Math.max(depthOf(o.tx + 0.5, o.ty + 0.5), depthOf(o.tx + o.w - 0.5, o.ty + 0.5), depthOf(o.tx + 0.5, o.ty + o.h - 0.5), depthOf(o.tx + o.w - 0.5, o.ty + o.h - 0.5)) + 0.4;

// ------------------------------------------------------------------ network
// ping: a round trip every 3 s, shown next to the gold; the last value goes back so the server can report real lag
let rtt = 0;
setInterval(() => sendMsg({ t: 'ping', c: performance.now(), rtt, md: 1 }), 3000); // md: this page reads "only the monsters that changed"
function showPing() {
  const e = $('sPing'); if (!e) return;
  e.textContent = rtt ? `📶 ${rtt}ms` : '';
  e.className = rtt < 150 ? 'ok' : rtt < 300 ? 'mid' : 'bad';
}
function onMsg(m) {
  switch (m.t) {
    case 'kicked': noAuto = true; break;
    case 'rename':
      if (m.err) { const e = $('renameErr'); if (e) e.textContent = m.err; break; }
      { const g = guestRec(); if (g) { g.name = m.ok; delete g.fresh; localStorage.setItem('lt.guest', JSON.stringify(g)); } }
      localStorage.setItem('lt.tokName', m.ok); localStorage.setItem('lt.name', m.ok);
      break; // the server closes the socket; reconnectSoon() logs in again under the new name
    case 'pong': rtt = Math.round(performance.now() - m.c); showPing(); break;
    case 'loginFail':
      quietClose = true; setErr(m.err || ''); gateBusy(false); ws.close();
      if (m.tokBad) { localStorage.removeItem('lt.tok'); localStorage.removeItem('lt.tokName'); $('contBtn').classList.add('hidden'); auth = null; showStage('gate'); break; }
      if (auth && auth.k === 'guest' && guestTry && guestTry < 4 && guestRec()?.fresh && /Wrong password/.test(m.err)) { guestTry++; const g = newGuest(); auth.name = g.name; auth.pass = g.pass; $('charWho').textContent = guestWho(g); setErr(''); setTimeout(connect, 200); break; } // the random guest name was taken: pick another
      if (m.gRetry) { gCred = null; $('gNote').textContent = ''; auth = null; showStage('gate'); break; }
      // the ID and password (or the Gmail) are fine and the account is new: make the character next
      if ((m.needChar || m.needName) && auth && !auth.char) { charStage(auth.k === 'g' ? '✅ ยืนยัน Gmail แล้ว · เลือกเผ่า อาชีพ รูปลักษณ์ แล้วตั้งชื่อตัวละคร' : `✅ ไอดี ${auth.id} ใช้ได้ · เลือกเผ่า อาชีพ รูปลักษณ์ แล้วตั้งชื่อตัวละคร`); setErr(''); }
      else if (m.needChar || m.needName) $('name').focus();
      if (m.reload && !sessionStorage.getItem('lt.reloaded')) { sessionStorage.setItem('lt.reloaded', '1'); location.reload(); }
      break;
    case 'welcome':
      myJobNames = m.jobNames; elInfo = m.elements || {};
      sessionStorage.removeItem('lt.reloaded');
      if (m.tok) { localStorage.setItem('lt.tok', m.tok); localStorage.setItem('lt.tokName', m.name); localStorage.setItem('lt.name', m.name); }
      if (m.name) $('name').value = m.name;
      myId = m.id; mobInfo = m.mobs; setMobVariants(mobInfo); setRareKins(m.kins); kinInfo = m.kins; items = m.items; events = m.events; myRace = race;
      $('login').classList.add('hidden'); $('hud').classList.remove('hidden');
      setGameData(m); setWb(m.wb);
      initTips($('name').value.trim());
      { const g = guestRec(); if (g && g.name.toLowerCase() === $('name').value.trim().toLowerCase()) { if (g.fresh) { delete g.fresh; localStorage.setItem('lt.guest', JSON.stringify(g)); } S_guest = g; } }
      initAdvice(); initHudEdit();
      setTimeout(() => $('help').classList.add('hidden'), 12000);
      break;
    case 'train': trainingMsg(m, sendMsg); break;
    case 'map':
      if (!String(m.map.id).startsWith('train#')) trainingOff();
      map = m.map; recenter(); setView(viewTurn, map.w, map.h); ground = prerenderGround(map); edge = prerenderEdge(map); mini = prerenderMini(map);
      players.clear(); mobs.clear(); effects = []; clickMark = null; cast = null; $('castBar').classList.add('hidden');
      vendors = map.vendors || []; dep = new Set(map.dep || []);
      buildStatics();
      $('mapName').textContent = map.name + (map.safe ? ' · เขตปลอดภัย' : '') + (map.instance ? ' · ด่านส่วนตัว' : '');
      closeDialog(); closeWindows();
      setMap(map, $('name').value.trim());
      addChat(null, `เข้าสู่ ${map.name}`, true);
      sfx('portal'); setMusicMood(map.id);
      setMusicTrack(String(map.id).startsWith('train#') ? '/art/arena_theme.mp3' : null); // the arena has its own recorded theme
      break;
    case 's': onSnap(m); break;
    case 'chat':
      addChat(m.from, m.text, m.sys, m.ch, m.peer);
      if (m.ch === 'w' && m.peer && !m.from.startsWith('→')) sfx('whisper');
      if (m.sys) {
        if (m.text.startsWith('🎉 ทำเควสสำเร็จ')) sfx('quest');
        else if (m.text.startsWith('🏆')) sfx('boss');
        else if (m.text.startsWith('คุณถูก ')) sfx('death');
      }
      if (m.id && map && m.map === map.id && !m.ch) bubbles.set(m.id, { text: m.text, until: performance.now() + 5000 });
      break;
    case 'dialog': openDialog(m); break;
    case 'scene': playScene(m.scene); setSceneList(null); break;
    case 'scenes': setSceneList(m.list); break;
    case 'openGuide': closeDialog(); openWin('guide'); break;
    case 'shop': closeDialog(); openShop(m); break;
    case 'inv': invCache = m.inv; setInv(m.inv, m.eq, m.eqp, m); break;
    case 'kins': setKins(m); break;
    case 'gacha': setGacha(m); break; // the summoning scene plays its own sounds
    case 'junk': onJunk(m); break;
    case 'wb': setWb(m); break;
    case 'enhanced': sfx(m.ok ? 'quest' : 'fail'); onEnhanced(m); break;
    case 'duel': onDuel(m); break;
    case 'quests': questCount = m.list.length; setQuests(m); break;
    case 'invite': showInvite(m); break;
    case 'trade': onTrade(m); break;
    case 'craft': closeDialog(); openWin('craft'); break;
    case 'runes': closeDialog(); openWin('runes'); break;
    case 'runed': sfx('quest'); break;
    case 'bank': closeDialog(); openWin('bank', m); break;
    case 'bosses': if (winKind() === 'bosses') openWin('bosses', m); break;
    case 'online': if (winKind() === 'online') openWin('online', m); break;
    case 'dcode': if (winKind() === 'discord' || m.msg) openWin('discord', m); break;
    case 'glink': if (winKind() === 'gmail' || m.text) openWin('gmail', m); break;
    case 'feedback':
      if (m.err) { const e = $('fbErr'); if (e) e.textContent = m.err; break; }
      if (winKind() === 'feedback') openWin('feedback', m);
      break;
    case 'ref': if (!m.quiet || winKind() === 'ref') openWin('ref', m); break;
    case 'world': if (winKind() === 'world') openWin('world', m); break;
    case 'vsetup': closeWindows(); openWin('vsetup'); break;
    case 'vshop': closeDialog(); onWin('vshop', m); break;
    case 'rank': if (winKind() === 'rank') openWin('rank', m); break;
    case 'stamps': if (winKind() === 'stamps') openWin('stamps', m); break;
    case 'titles': if (winKind() === 'titles') openWin('titles', m); break;
    case 'exped': if (winKind() === 'exped') openWin('exped', m); break;
    case 'mentor': if (winKind() === 'mentor') openWin('mentor', m); break;
    case 'dgend': openWin('dgend', m); break;
    case 'market': if (winKind() === 'market') openWin('market', m); break;
    case 'bp': if (winKind() === 'bp') openWin('bp', m); break;
    case 'guild': if (winKind() === 'guild' || winKind() === 'menu') openWin('guild', m); else openWin('guild', m); break;
    case 'inspect': openWin('inspect', m); break;
    case 'daily': { // the 7-day calendar: refreshed in place after a claim; at login it never opens over the training arena
      if (m.got !== undefined) { sfx('lvl'); sfx('coin'); openWin('daily', m); break; }
      const show = () => (trainingActive() ? setTimeout(show, 2000) : openWin('daily', m));
      if (m.open) setTimeout(show, 800);
      break;
    }
    case 'job':
      myJobNames = m.names; setJob(m);
      if (!m.quiet) addChat(null, `🎖️ คุณเปลี่ยนอาชีพเป็น ${m.name} แล้ว! สกิลใหม่อยู่ที่แถบสกิล`, true);
      break;
    case 'cast':
      if (m.dur > 0) { cast = { t0: performance.now(), dur: m.dur * 1000 }; $('castLabel').textContent = m.label; $('castBar').classList.remove('hidden'); } else { cast = null; $('castBar').classList.add('hidden'); }
      break;
    case 'dep': dep = new Set(m.list); break;
    case 'tile':
      if (map) { map.obj[m.y][m.x] = m.o; buildStatics(); mini = prerenderMini(map); }
      break;
    case 'vendors': vendors = m.list; break;
    case 'npcs': if (map) map.npcs = m.npcs; break;
    case 'events': events = m.list; break;
  }
}

// ---------------------------------------------------------------- smooth movement
// Every entity keeps the last few server positions with the server's timestamp. We draw them a
// little in the past (INTERP_MS) and interpolate between samples, so motion is even at any frame
// rate instead of jumping 10 times a second.
const INTERP_MS = 110;
// A phone network delivers updates unevenly. netJit is how late the worst recent update came; everything
// but our own character is drawn that much further in the past, so there is always a next position to
// move toward instead of a stall and a jump.
let netJit = 0, interpNow = INTERP_MS;
let clockOff = null; // local performance.now() minus server time, tracking the fastest arrival
function pushSample(e, t, x, y) {
  const buf = (e.buf ||= []);
  const last = buf[buf.length - 1];
  if (last && Math.hypot(last.x - x, last.y - y) > 4) buf.length = 0; // teleport: no sliding across the map
  if (last && t <= last.t) { last.x = x; last.y = y; return; }
  buf.push({ t, x, y });
  if (buf.length > 6) buf.shift();
  if (buf.length === 1) { e.dx = x; e.dy = y; }
}
// Our own character must answer the tap at once. It is drawn almost at the newest server
// position and then led ahead, toward where we told it to go, by about the time the server
// needs to hear us; when the server's path bends round a rock the lead follows its real motion.
const SELF_MS = 35;
let moveIntent = null; // { x, y, t } where we last asked to walk
function setIntent(x, y) { moveIntent = { x, y, t: performance.now() }; }
function predictSelf(e, now, dt) {
  const b = e.buf;
  let vx = 0, vy = 0, v = 0;
  if (b && b.length >= 2) {
    const L = b[b.length - 1], P = b[b.length - 2], st = (L.t - P.t) / 1000;
    if (st > 0.02) { vx = (L.x - P.x) / st; vy = (L.y - P.y) / st; v = Math.hypot(vx, vy); }
    if (v > 0.8 && v < 14) e.vmax = Math.max((e.vmax || 0) * 0.995, v);
  }
  const spd = e.vmax || 4.2;
  const lat = Math.min(0.32, Math.max(0.07, rtt / 2000 + 0.05 + SELF_MS / 1000));
  let wx = 0, wy = 0;
  const it = moveIntent;
  if (it && !e.dead) {
    const tx = it.x - e.dx, ty = it.y - e.dy, dist = Math.hypot(tx, ty);
    const fresh = now - it.t < 200 + lat * 1000;
    let ux = null, uy = 0;
    if (fresh && dist > 0.05) { ux = tx / dist; uy = ty / dist; }
    else if (v > 0.3) { ux = vx / v; uy = vy / v; }
    if (ux !== null) { const len = Math.min(spd * lat, dist); wx = ux * len; wy = uy * len; }
    if (!fresh && v < 0.3) moveIntent = null; // arrived, or the server stopped us
  }
  const k = Math.min(1, dt * 16);
  e.ox = (e.ox || 0) + (wx - (e.ox || 0)) * k; e.oy = (e.oy || 0) + (wy - (e.oy || 0)) * k;
  if (Math.abs(e.ox) + Math.abs(e.oy) > 3) e.ox = e.oy = 0; // never drift far from the truth
  e.dx += e.ox; e.dy += e.oy;
}
// Our own character (and the camera that follows it) must glide even when updates arrive in bursts:
// keep walking at the speed the server last showed and steer gently onto the true position.
function easeSelf(e, dt) {
  const tx = e.dx, ty = e.dy, b = e.buf;
  let vx = 0, vy = 0;
  if (b && b.length >= 2) { const L = b[b.length - 1], P = b[b.length - 2], st = (L.t - P.t) / 1000; if (st > 0.02) { vx = (L.x - P.x) / st; vy = (L.y - P.y) / st; } }
  if (e.sx == null || Math.hypot(tx - e.sx, ty - e.sy) > 2.5 || e.dead) { e.sx = tx; e.sy = ty; e.svx = vx; e.svy = vy; return; }
  const kv = Math.min(1, dt * 10);
  e.svx += (vx - e.svx) * kv; e.svy += (vy - e.svy) * kv;
  const px = e.sx + e.svx * dt, py = e.sy + e.svy * dt, k = 1 - Math.exp(-dt * 9);
  e.sx = px + (tx - px) * k; e.sy = py + (ty - py) * k;
  e.dx = e.sx; e.dy = e.sy;
}
function samplePos(e, rt, lead = 120) {
  const b = e.buf;
  if (!b || !b.length) return;
  if (rt <= b[0].t) { e.dx = b[0].x; e.dy = b[0].y; return; }
  for (let i = b.length - 1; i > 0; i--) {
    if (rt >= b[i - 1].t && rt <= b[i].t) {
      const a = (rt - b[i - 1].t) / ((b[i].t - b[i - 1].t) || 1);
      e.dx = b[i - 1].x + (b[i].x - b[i - 1].x) * a; e.dy = b[i - 1].y + (b[i].y - b[i - 1].y) * a;
      return;
    }
  }
  // newer than the last sample (a late packet): keep moving briefly at the last speed
  const L = b[b.length - 1], P = b[b.length - 2];
  const ex = P ? Math.min(rt - L.t, lead) / ((L.t - P.t) || 1) : 0;
  e.dx = L.x + (P ? (L.x - P.x) * ex : 0); e.dy = L.y + (P ? (L.y - P.y) * ex : 0);
}
function syncEnt(store, list, fields, ts, gone) { // gone: the list holds only what changed, and these ids left
  const seen = new Set();
  for (const d of list) {
    seen.add(d.id);
    let e = store.get(d.id);
    if (!e) { e = { ...d, dx: d.x, dy: d.y, hitT: 0, seed: Math.random() * 40 }; store.set(d.id, e); }
    if (store === players) {
      if (d.hp < e.hp && !d.dead) { e.hurtT = 0.25; if ((e.hp - d.hp) / (d.mh || e.mh || 1) >= 0.12) e.bigT = 0.6; } // a heavy hit staggers
      if (d.dead && !e.dead) e.fallT0 = performance.now();
    }
    for (const f of fields) e[f] = d[f];
    pushSample(e, ts, d.x, d.y);
    if (d.k && typeof d.k === 'object') { // Kin
      if (!e.kin || e.kin.t !== d.k.t) e.kin = { ...d.k, dx: d.k.x, dy: d.k.y, bornT: performance.now() };
      Object.assign(e.kin, { x: d.k.x, y: d.k.y, l: d.k.l, d: d.k.d, e: d.k.e, s: d.k.s, h: d.k.h, ko: d.k.ko || 0 });
      pushSample(e.kin, ts, d.k.x, d.k.y);
    } else if ('k' in d && store === players) e.kin = null;
  }
  if (gone) { // not mentioned = unchanged: it still stands where it stood, which is a position sample like any other
    for (const id of gone) store.delete(id);
    for (const [id, e] of store) if (!seen.has(id)) pushSample(e, ts, e.x, e.y);
    return;
  }
  for (const id of store.keys()) if (!seen.has(id)) store.delete(id);
}

let lastOnline = null;
function onSnap(s) {
  if (typeof s.on === 'number') lastOnline = s.on;
  const nowL = performance.now(), ts = s.ts || nowL;
  // lowest observed (arrival - server time), allowed to creep up slowly so clock drift can't freeze motion
  const est = nowL - ts;
  clockOff = clockOff === null || est < clockOff ? est : clockOff + Math.min(2, (est - clockOff) * 0.02);
  netJit = Math.max(netJit * 0.985, Math.min(250, est - clockOff));
  syncEnt(players, s.p, ['x', 'y', 'd', 'hp', 'mh', 'mv', 'dead', 'l', 'n', 'r', 'j', 'w', 'a', 'b', 'bf', 'tr', 'g', 'cs', 'ft', 'fa', 'dl', 'ln', 'pt', 'ga', 'wl', 'wp', 'al', 'lk', 'du', 'rb'], ts);
  syncEnt(mobs, s.m, ['x', 'y', 'd', 'hp', 'mh', 'k', 'sl', 'fz', 'sh', 'ow', 'l'], ts, s.md ? s.mg || [] : null);
  for (const f of s.fx) onFx(f);
  me = s.me;
  { const fq = document.getElementById('firstQuest'), mp0 = players.get(myId), on = !!(me && me.gd && me.gd.first && !map?.training && !(mp0 && Math.hypot(mp0.x - me.gd.x, mp0.y - me.gd.y) < 4));
    if (fq && fq.classList.contains('hidden') === on) { fq.classList.toggle('hidden', !on); if (on) document.getElementById('firstQuestNpc').textContent = me.gd.t || ''; } }
  updateHud();
  setMe(me);
  const mine = players.get(myId);
  const tipState = { me, pos: mine && { x: mine.x, y: mine.y }, win: winKind(), quests: questCount };
  if (trainingActive()) { updateTraining(tipState); $('tip').classList.add('hidden'); } else updateTips(tipState);
}
let questCount = 0;

// ---------------------------------------------------------------- attack animation
const eo = (v) => 1 - (1 - v) ** 3;
// how far into its swing a character is, 0..1, or null when not attacking. A hit stop holds the
// strike frame for a moment (new look), so the elapsed time skips the frozen part.
function atkProg(p, now) {
  const a = p.atk; if (!a) return null;
  let el = now - a.t0; if (a.stopAt) el -= Math.max(0, Math.min(now - a.stopAt, a.stopMs));
  return el >= 0 && el < a.dur ? el / a.dur : null;
}
const ATK_DUR = { swordsman: 260, archer: 300, mage: 300, cleric: 280, assassin: 170 };
function startAttack(p, f, now) {
  // the critical move plays at most about once a second, so fast attacks don't spam it
  const crit = !!f.c && !(p.lastCritMove && now - p.lastCritMove < 1100);
  const pr = atkProg(p, now), relNow = p.atk ? (NEWLOOK && !p.atk.c ? ATK_RELEASE_NL[p.j] || 0.3 : 0.85) : 0;
  const busy = pr != null && pr < (NEWLOOK && !p.atk.c ? relNow + 0.12 : 0.85); // new look: the recovery frames can be cut by the next swing
  if (busy && !(crit && !p.atk.c)) return; // finish the current swing; a critical interrupts a normal one
  if (crit) p.lastCritMove = now;
  const job = p.j, mine = p.id === myId;
  const n = (p.atk ? p.atk.n : 0) + 1;
  const dur = (ATK_DUR[job] || 260) * (crit ? 1.7 : 1);
  const dir = screenVec(f.tx - p.x, f.ty - p.y).x >= 0 ? 1 : -1;
  p.atk = { t0: now, dur, c: crit, n, dir };
  const rel = crit && job === 'archer' ? 0.6 : NEWLOOK && !crit ? (ATK_RELEASE_NL[job] || 0.3) : (ATK_RELEASE[job] || 0.45);
  const hitAt = now + dur * rel;
  const m = f.mid && mobs.get(f.mid);
  if (NEWLOOK && m && !f.r) { p.atk.stopAt = hitAt; p.atk.stopMs = crit ? 110 : 60; if (mine) setTimeout(() => { shakeT = Math.max(shakeT, crit ? 0.25 : 0.07); }, dur * rel); } // hit stop and a small jolt
  if (m) { const dx = f.tx - p.x, dy = f.ty - p.y, l = Math.hypot(dx, dy) || 1; const sv = screenVec(dx, dy); m.kbx = sv.x / l * 0.7; m.kby = sv.y / l * 0.7; }
  setTimeout(() => sfx(crit ? 'crit' : 'hit', mine), Math.max(0, dur * rel - (f.r ? 0 : 20)));
  if (f.r) { // archer / mage / cleric at range: the projectile leaves at the release frame
    const flight = crit ? 260 : 200;
    const kind = job === 'archer' ? 'archer' : job === 'mage' ? (crit ? 'fire' : 'mage') : 'cleric';
    effects.push({ k: 'proj', from: { x: p.dx, y: p.dy }, to: { x: f.tx, y: f.ty }, job: kind, big: crit, t0: hitAt, life: flight });
    effects.push({ k: 'impact', x: f.tx, y: f.ty, big: crit, seed: Math.random() * 6, t0: hitAt + flight, life: crit ? 420 : 220 });
    if (crit && job === 'mage') effects.push({ k: 'circle', x: p.dx, y: p.dy, t0: now, life: dur * 1.1 }, { k: 'boom', x: f.tx, y: f.ty, t0: hitAt + flight, life: 450 });
    if (crit && job === 'cleric') effects.push({ k: 'pillar', x: f.tx, y: f.ty, t0: hitAt + flight, life: 500 });
  } else if (crit) {
    effects.push({ k: 'xslash', x: f.tx, y: f.ty, t0: hitAt, life: 480 }, { k: 'impact', x: f.tx, y: f.ty, big: 1, seed: Math.random() * 6, t0: hitAt, life: 450 });
    if (job === 'cleric') effects.push({ k: 'ring', x: f.tx, y: f.ty, t0: hitAt, life: 500, color: '255,235,150', big: 1 });
  } else {
    const ang = [0.75, -0.6, 0.08][n % 3] * dir;
    effects.push({ k: 'cut', x: f.tx, y: f.ty, ang, t0: hitAt, life: 200 }, { k: 'impact', x: f.tx, y: f.ty, seed: Math.random() * 6, t0: hitAt, life: 180 });
  }
  if (crit) {
    effects.push({ k: 'banner', x: p.dx, y: p.dy, t0: now, life: 900 });
    if (mine) setTimeout(() => { shakeT = 0.25; }, dur * rel);
  }
}

const FX_ALIAS = {
  cleave: 'slash', frenzy: 'warcry', quake: 'judgement', volley: 'double', deadeye: 'focus', eclipse: 'pierce',
  icelance: 'holy', blizzard: 'rain', zero: 'frost', verdict: 'smite', zeal: 'warcry', wrath: 'judgement',
};
function onFx(f) {
  const now = performance.now();
  if (f.k === 'dmg') {
    if (f.to === 'p' && f.id === myId) sfx('hurt');
    // fast hits on the same target add up in one number instead of piling into a tower
    const prev = effects.find((e) => e.k === 'text' && e.tid === f.id && e.to === f.to && now - e.t0 < 260 && (!f.c || e.big));
    // e: element advantage (▲ x1.5, cyan) or disadvantage (▽ x0.75, grey)
    const mark = f.e === 1 ? '▲' : f.e === -1 ? '▽' : '';
    const col = (big) => (f.to === 'p' ? '#ff6a6a' : f.e === 1 ? '#6ff0ff' : f.e === -1 ? '#aab' : big ? '#ffb43a' : '#fff');
    if (prev) { prev.v += f.v; prev.big ||= f.c; prev.color = col(prev.big); prev.text = prev.v + (prev.big ? '!' : '') + mark; prev.pop = now; }
    else effects.push({ k: 'text', x: f.x, y: f.y, ox: (Math.random() - 0.5) * 22, v: f.v, tid: f.id, to: f.to, text: (f.c ? f.v + '!' : String(f.v)) + mark, color: col(f.c), big: f.c, pop: now, t0: now, life: f.c ? 1100 : 900 });
    const tgt = f.to !== 'p' && f.id && mobs.get(f.id);
    if (tgt) { if (f.c) { tgt.hitT = 0.22; tgt.kbT = 0.2; } else if (tgt.hitT <= 0.02) tgt.hitT = 0.12; }
  } else if (f.k === 'slamwarn') { // King Jelly winds up a Body Slam: red circle fills, then it lands
    effects.push({ k: 'slamwarn', x: f.x, y: f.y, r: f.r, t0: now, life: f.wind * 1000 });
    effects.push({ k: 'text', x: f.x, y: f.y - 1.6, text: '⚠️ ราชาวุ้นกำลังทุบ! ถอยออกมา!', color: '#ff7a6a', t0: now, life: f.wind * 1000 + 300 });
    sfx('bell');
  } else if (f.k === 'slam') {
    effects.push({ k: 'boom', x: f.x, y: f.y, t0: now, life: 700, color: '255,90,70', big: 1 });
    effects.push({ k: 'ring', x: f.x, y: f.y, t0: now + 120, life: 700, color: '255,200,120', big: 1 });
    effects.push({ k: 'text', x: f.x, y: f.y - 1.4, text: '💥 ทุบ!', color: '#ffb36a', t0: now, life: 900 });
    const me = players.get(myId);
    if (me && Math.hypot(me.x - f.x, me.y - f.y) < f.r + 3) shakeT = 0.25;
    sfx('boom');
  } else if (f.k === 'word') {
    effects.push({ k: 'text', x: f.x, y: f.y - 1, text: f.text, color: f.col || '#ffe08a', t0: now, life: 1100 });
  } else if (f.k === 'mana') {
    effects.push({ k: 'text', x: f.x, y: f.y, text: '+' + f.v, color: '#8ac7ff', t0: now, life: 1000 });
  } else if (f.k === 'katk') {
    const p = players.get(f.id);
    if (!p || !p.kin) return;
    p.kin.atkT = now;
    if (f.r) effects.push({ k: 'proj', from: { x: p.kin.dx, y: p.kin.dy + 0.3 }, to: { x: f.tx, y: f.ty }, job: p.kin.t === 'emberkit' ? 'fire' : 'leaf', t0: now, life: 260, small: 1 });
    else effects.push({ k: 'slash', x: f.tx, y: f.ty, t0: now, life: 200 });
  } else if (f.k === 'ksave') { // a guardian Kin jumps in and saves its owner
    const p = players.get(f.id);
    if (p) { p.ksaveT = now; effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 1100, color: '255,236,150' }); }
    if (f.id === myId) sfx('hatch');
  } else if (f.k === 'hatch' || f.k === 'klvl') {
    const p = players.get(f.id);
    if (f.id === myId) sfx('hatch');
    if (p) effects.push({ k: 'ring', x: p.dx - 0.6, y: p.dy + 0.6, t0: now, life: 900, color: '255,200,240' });
    if (p && f.k === 'klvl') effects.push({ k: 'text', x: p.dx - 0.6, y: p.dy + 0.6, text: 'คินเลเวลอัป!', color: '#ffc8f0', t0: now, life: 1400 });
  } else if (f.k === 'heal') {
    const mine = players.get(myId);
    if (mine && Math.hypot(mine.x - f.x, mine.y - f.y) < 3) sfx('heal');
    if (f.v) effects.push({ k: 'text', x: f.x, y: f.y, text: '+' + f.v, color: '#7dff8a', t0: now, life: 1000 });
    effects.push({ k: 'sparkle', x: f.x, y: f.y, t0: now, life: 900 });
  } else if (f.k === 'atk') {
    const p = players.get(f.id);
    if (!p) return;
    startAttack(p, f, now);
  } else if (f.k === 'skill') {
    const p = players.get(f.id);
    if (p && f.tx != null) { // every aimed skill gets a full-body move, even when it only cuts the air
      const dir = screenVec(f.tx - p.x, f.ty - p.y).x >= 0 ? 1 : -1;
      p.atk = { t0: now, dur: 440, c: true, n: (p.atk ? p.atk.n : 0) + 1, dir };
    }
    // every skill has its own drawn effect (skillfx.js); a whiff plays the same move at the aim point
    const SND = FX_ALIAS[f.s] || f.s;
    if (f.id === myId) {
      if (['fireball', 'meteor', 'starfall', 'nova', 'judgement', 'bash', 'smite', 'frost', 'lotus', 'smoke', 'execute'].includes(SND)) sfx('boom');
      else if (['heal', 'sanctuary', 'revive'].includes(SND)) sfx('heal');
      else if (['guard', 'swift', 'bless', 'warcry', 'focus'].includes(SND)) sfx('buff');
      else sfx('skill');
    }
    const def = SKILL_FX[f.s];
    if (p && def) {
      effects.push({ k: 'sk', s: f.s, id: f.id, px: p.dx, py: p.dy, tx: f.tx ?? p.dx, ty: f.ty ?? p.dy, t0: now, life: def.life, seed: Math.random() * 100 });
      if (def.melee) p.swingT = 0.3;
    }
  } else if (f.k === 'chain') {
    const p = players.get(f.id);
    if (p) effects.push({ k: 'bolt', pts: [[p.dx, p.dy], ...f.pts], t0: now, life: 350 });
  } else if (f.k === 'kspell') { // an Astral Kin casts its magic on its owner
    const p = players.get(f.id), sp = p && p.kin && kinInfo[p.kin.t]?.spell;
    if (p && p.kin) p.kin.skT = now;
    if (p) {
      effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 600, color: '190,160,255' });
      if (sp) effects.push({ k: 'text', x: p.dx, y: p.dy, text: `✨ ${sp.th}`, color: '#e6d0ff', t0: now, life: 1500 });
      if (p.id === myId) sfx('buff');
    }
  } else if (f.k === 'kskill') {
    const p = players.get(f.id);
    if (!p) return;
    if (f.s === 'emberkit') effects.push({ k: 'boom', x: f.tx, y: f.ty, t0: now, life: 500, color: '255,140,50' });
    else if (f.s === 'fluffkin') effects.push({ k: 'slash', x: f.tx, y: f.ty, t0: now, life: 300, big: 1 });
    else effects.push({ k: 'sparkle', x: f.tx, y: f.ty, t0: now, life: 900 });
    if (p.kin) p.kin.atkT = now;
    if (p.kin) effects.push({ k: 'text', x: p.kin.dx, y: p.kin.dy, text: '★', color: '#ffc8f0', t0: now, life: 700 });
  } else if (f.k === 'seal') { // a Seal Crystal flies to the monster
    const p = players.get(f.id);
    if (p) effects.push({ k: 'proj', from: { x: p.dx, y: p.dy }, to: { x: f.x, y: f.y }, job: 'mage', t0: now, life: 220 });
    effects.push({ k: 'ring', x: f.x, y: f.y, t0: now + 200, life: 700, color: f.ok ? '120,220,255' : '200,200,210', big: f.ok ? 1 : 0 });
    if (f.ok) effects.push({ k: 'sparkle', x: f.x, y: f.y, t0: now + 250, life: 900 });
    effects.push({ k: 'text', x: f.x, y: f.y, text: f.ok ? '🔷 จับได้!' : '💨 หลุดไปแล้ว', color: f.ok ? '#8fe8ff' : '#ccd', t0: now + 250, life: 1300 });
    if (f.id === myId) sfx(f.ok ? 'quest' : 'fail');
  } else if (f.k === 'puff2') {
    effects.push({ k: 'puff', x: f.x, y: f.y, t0: now, life: 600 });
    effects.push({ k: 'ring', x: f.x, y: f.y, t0: now, life: 600, color: '255,200,240' });
  } else if (f.k === 'link') {
    const p = players.get(f.id), o = players.get(f.from);
    if (p) effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 900, color: '255,140,200', big: 1 });
    if (o && p) effects.push({ k: 'proj', from: { x: o.dx, y: o.dy }, to: { x: p.dx, y: p.dy }, job: 'heart', t0: now, life: 400 });
  } else if (f.k === 'craft') {
    const p = players.get(f.id);
    if (f.id === myId) sfx('craft');
    if (p) { effects.push({ k: 'sparkle', x: p.dx, y: p.dy, t0: now, life: 900 }); effects.push({ k: 'text', x: p.dx, y: p.dy, text: '🔨', color: '#fff', t0: now, life: 900 }); }
  } else if (f.k === 'lvl') {
    const p = players.get(f.id);
    if (f.id === myId) sfx('lvl');
    if (p) {
      effects.push({ k: 'ring', x: p.dx, y: p.dy, t0: now, life: 1200, color: '255,220,100' });
      effects.push({ k: 'text', x: p.dx, y: p.dy, text: 'เลเวลอัป!', color: '#ffe066', big: 1, t0: now, life: 1600 });
    }
  } else if (f.k === 'cheer') {
    cheer = { t0: now };
    sfx('boss');
    effects.push({ k: 'confetti', x: f.x, y: f.y, t0: now, life: 2600, seed: Math.random() * 1000 });
    for (const p of players.values()) if (!p.dead) effects.push({ k: 'text', x: p.dx, y: p.dy, text: ['🎉', '🥳', '✨', '🙌'][Math.abs(p.seed | 0) % 4], color: '#fff', t0: now + 150, life: 1600 });
    effects.push({ k: 'text', x: f.x, y: f.y, text: '🏆 ล้มบอสแล้ว!', color: '#ffe066', big: 1, t0: now, life: 2400 });
  } else if (f.k === 'loot') { // loot pops out of the monster, lies on the ground for 2 s, then flies to whoever won it
    const n = (f.ic || []).length;
    (f.ic || []).forEach((ic, i) => {
      const ang = (i / Math.max(1, n)) * Math.PI * 2 + Math.random() * 0.6, r = 0.45 + Math.random() * 0.35;
      effects.push({ k: 'lootdrop', x: f.x, y: f.y, ox: Math.cos(ang) * r, oy: Math.sin(ang) * r, ic: Array.isArray(ic) ? ic[0] : ic, gr: Array.isArray(ic) ? ic[1] : null, id: f.id, t0: now + i * 60, life: 2700 });
    });
  } else if (f.k === 'die') {
    const m = mobs.get(f.id);
    if (me && me.tg === f.id) { sfx('die'); sfx('coin'); }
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
  { // the level number never shrinks; only the job name gets "…" on a narrow phone
    const lv = `${me.ur ? '🐦‍🔥'.repeat(me.ur) + ' ' : me.rb ? '🌟' + me.rb + ' ' : ''}Lv ${me.lvl}`, jb = (myJobNames && myJobNames[(me.tier || 1) - 1]) || (p ? JOB_LOOK[p.j].label : '');
    const box = $('sLvl');
    if (box.dataset.v !== lv + '|' + jb) {
      box.dataset.v = lv + '|' + jb;
      const a = document.createElement('span'), b = document.createElement('span');
      a.className = 'lvn'; a.textContent = lv; b.className = 'lvj'; b.textContent = jb;
      box.replaceChildren(a, b); box.title = `${lv} ${jb}`;
    }
  }
  $('bHp').style.width = (100 * me.hp / me.mh) + '%'; $('tHp').textContent = `HP ${me.hp}/${me.mh}`;
  $('bMp').style.width = (100 * me.mp / me.mm) + '%'; $('tMp').textContent = `MP ${me.mp}/${me.mm}`;
  $('bXp').style.width = (100 * me.exp / me.need) + '%';
  const short = (n) => n >= 1e9 ? +(n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? +(n / 1e6).toFixed(2) + 'M' : n >= 1e5 ? Math.floor(n / 1e3) + 'K' : String(n);
  $('sGold').textContent = `💰 ${short(me.gold)}`; $('sGold').title = `${me.gold.toLocaleString()} ทอง`;
  if (lastOnline != null) { // the chip gives way when the row is too full (tiny phones, very large gold numbers)
    const on = $('sOn'), row = on.parentElement;
    on.textContent = String(lastOnline); on.classList.remove('hidden');
    if (row.scrollWidth > row.clientWidth + 1) on.classList.add('hidden');
  }
  $('sDia').textContent = `💎 ${short(me.dia || 0)}`; $('sDia').title = `${(me.dia || 0).toLocaleString()} เพชร · diamonds`;
  showPower(me);
  $('sPts').classList.toggle('hidden', !me.sfree);
  if (me.sfree) $("sPts").textContent = `💪${me.sfree}`;
  { const n = (me.lvl >= 3 ? me.spf || 0 : 0) + (me.sfree || 0); $('btnMenu').dataset.n = n > 0 ? (n > 99 ? '99' : String(n)) : ''; } // red count badge: stat and skill points waiting (the menu marks which entries)
  $('sSp').classList.toggle('hidden', !me.spf || me.lvl < 3);
  if (me.spf) $("sSp").textContent = `📘${me.spf}`;
  $('bXp').parentElement.title = `EXP ${me.exp}/${me.need}`;
  $('deadBox').classList.toggle('hidden', !me.dead);
  document.body.classList.toggle('is-dead', !!me.dead); // tips and advice step aside so the death box can be read
  const tg = me.tg && (mobs.get(me.tg) || (!duel && players.get(me.tg))); // the duel bar shows the opponent
  $('targetFrame').classList.toggle('hidden', !tg);
  let seal = false;
  if (tg && tg.k) {
    const mi = mobInfo[tg.k] || {}, ei = elInfo[mi.el], mine = elInfo[me.el];
    const adv = mine && ei ? (mine.beats === mi.el ? ' ▲' : ei.beats === me.el ? ' ▽' : '') : '';
    $('tgName').textContent = `${tg.sh ? '🌟 ' : ''}${ei ? ei.icon + ' ' : ''}${mi.name || tg.k}  Lv ${tg.l || mi.lvl || '?'}${adv}`; $('tgHp').style.width = (100 * tg.hp / tg.mh) + '%';
    const crystals = invCache.filter((x) => x.id === 'seal_crystal').reduce((a, x) => a + x.n, 0);
    if (mi.tame && !tg.ow && crystals) {
      seal = true;
      let c = 0.08 + 0.8 * (1 - Math.max(0, tg.hp) / tg.mh);
      if (mi.boss) c *= 0.05;
      if (tg.sh) c *= 0.6;
      if (mi.lvl > me.lvl) c *= Math.max(0.25, 1 - (mi.lvl - me.lvl) * 0.1);
      else if (!mi.boss) c += Math.min(0.45, (me.lvl - mi.lvl) * 0.03);
      $('tgSeal').textContent = `🔷 จับ ${Math.round(Math.max(0.01, Math.min(0.9, c)) * 100)}% (${crystals})`;
    }
  }
  else if (tg) { $('tgName').textContent = `⚔️ ${tg.n}  Lv ${tg.l}`; $('tgHp').style.width = (100 * tg.hp / tg.mh) + '%'; }
  $('tgSeal').classList.toggle('hidden', !seal);
}
$('tgSeal').onclick = (e) => { e.stopPropagation(); sendMsg({ t: 'use', id: 'seal_crystal' }); };

// chat tabs: chat (what players say, every channel) · system (the game's own lines) · party · guild · whisper.
// System lines have a tab of their own so they never push a friend's message out of sight.
let chatTab = 'all', whisperPeer = '';
const unread = { s: 0, p: 0, g: 0, w: 0 };
const TAB_HINT = { all: 'พิมพ์ข้อความ… (Enter)', s: 'พิมพ์ข้อความ… (Enter)', p: 'แชทปาร์ตี้…', g: 'แชทกิลด์…', w: 'กระซิบ…' };
function setChatTab(tab) {
  chatTab = tab;
  if (unread[tab] !== undefined) unread[tab] = 0;
  $('chatLog').className = 'f-' + tab;
  for (const b of document.querySelectorAll('#chatTabs button[data-tab]')) b.classList.toggle('on', b.dataset.tab === tab);
  $('chatInput').placeholder = tab === 'w' ? (whisperPeer ? `กระซิบถึง ${whisperPeer}…` : 'แตะผู้เล่น → 💬 เพื่อกระซิบ') : TAB_HINT[tab];
  renderUnread();
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
}
function renderUnread() {
  for (const b of document.querySelectorAll('#chatTabs button[data-tab]')) {
    const n = unread[b.dataset.tab] || 0;
    b.querySelector('i').textContent = n ? (b.dataset.tab === 's' ? '•' : n > 9 ? '9+' : n) : '';
  }
  const total = unread.p + unread.g + unread.w;
  $('btnChat').dataset.n = total ? (total > 9 ? '9+' : total) : '';
}
for (const b of document.querySelectorAll('#chatTabs button[data-tab]')) b.onclick = () => setChatTab(b.dataset.tab);
$('chatClose').onclick = () => { $('chatInput').blur(); $('chat').classList.remove('open'); };
function whisperTo(name) {
  whisperPeer = name;
  setChatTab('w');
  $('chat').classList.add('open');
  $('chatInput').focus();
}
function addChat(from, text, sys, ch, peer) {
  const log = $('chatLog');
  const div = document.createElement('div');
  if (sys) { div.className = 'sys'; div.textContent = text; if (chatTab !== 's' && !unread.s) { unread.s = 1; renderUnread(); } } else {
    const b = document.createElement('b'); b.textContent = (ch === 'p' ? '[Party] ' : ch === 'g' ? '[Guild] ' : ch === 'w' ? '[Whisper] ' : '') + from + ': ';
    div.className = 'ch-' + (ch || 'all');
    div.appendChild(b); div.appendChild(document.createTextNode(text));
    if (ch === 'w' && peer) { whisperPeer = peer; if (chatTab === 'w') setChatTab('w'); }
    if (ch && ch !== chatTab && !from.startsWith('→')) { unread[ch] = (unread[ch] || 0) + 1; renderUnread(); }
  }
  log.appendChild(div);
  // each kind keeps its own 60 lines: a burst of system lines can not push chat out, nor the other way round
  const kind = log.querySelectorAll(sys ? ':scope > .sys' : ':scope > :not(.sys)');
  if (kind.length > 60) kind[0].remove();
  log.scrollTop = log.scrollHeight;
}

// ---------------------------------------------------------------- duels
let duel = null; // { id, name, start (ms), end (ms) }
function onDuel(m) {
  if (m.end) {
    duel = null;
    $('duelBar').classList.add('hidden'); document.body.classList.remove('duel-on');
    const won = m.win && m.win === $('name').value.trim();
    if (m.win) {
      sfx(won ? 'quest' : 'death');
      const p = players.get(myId);
      if (p) effects.push({ k: 'text', x: p.dx, y: p.dy, text: won ? '🏆 VICTORY!' : 'DEFEAT', color: won ? '#ffe066' : '#ff8a8a', big: 1, t0: performance.now(), life: 2200 });
    }
    return;
  }
  const now = performance.now();
  duel = { id: m.id, name: m.with, start: now + m.start * 1000, end: now + (m.start + m.time) * 1000 };
  sfx('bell');
  $('duelBar').classList.remove('hidden'); document.body.classList.add('duel-on');
}
function updateDuelBar(now) {
  if (!duel) return;
  const left = duel.start - now;
  const foe = players.get(duel.id);
  const pct = foe ? Math.round((100 * foe.hp) / foe.mh) : 0;
  $('duelText').textContent = left > 0 ? `⚔️ ดวลกับ ${duel.name} — ${Math.ceil(left / 1000)}…` : `⚔️ ${duel.name} ${pct}% · ${Math.max(0, Math.ceil((duel.end - now) / 1000))}s`;
  $('duelHp').style.width = (left > 0 ? 100 : pct) + '%';
}
$('duelGiveUp').onclick = () => sendMsg({ t: 'forfeit' });

function openDialog(m) {
  closeWin();
  $('dlgName').textContent = m.npc; $('dlgText').textContent = m.text;
  drawDlgFace(m.nid);
  $('dlgQuest').textContent = m.quest ? '📜 ' + m.quest : '';
  const box = $('dlgOpts');
  box.innerHTML = '';
  for (const o of m.opts || []) box.append(el('button', { textContent: o.label, onclick: () => sendMsg({ t: 'opt', npc: m.nid, k: o.k }) }));
  $('dialog').classList.remove('hidden');
}
function drawDlgFace(nid) {
  const cv = $('dlgFace'), c = cv.getContext('2d');
  c.clearRect(0, 0, 96, 96);
  const n = (map?.npcs || []).find((x) => x.id === nid);
  if (!n) { cv.classList.add('hidden'); return; }
  cv.classList.remove('hidden');
  c.save();
  if (n.kind === 'sign') { c.translate(48, 92); c.scale(1.2, 1.2); drawSign(c, 0, 0, 0); }
  else { c.translate(48, 128); c.scale(2.4, 2.4); drawChar(c, 0, 0, { race: 'human', job: n.look?.job || 'cleric', hair: n.look?.hair, body: n.look?.body, fc: NPC_FACE[n.id], dir: 1, face: 1, weapon: 2 }, 0); }
  c.restore();
}
function closeDialog() { $('dialog').classList.add('hidden'); }
$('dlgClose').onclick = closeDialog;

$('chatForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('chatInput').value.trim();
  if (v) {
    const pre = v.startsWith('/') ? '' : chatTab === 'p' ? '/p ' : chatTab === 'g' ? '/g ' : chatTab === 'w' && whisperPeer ? `/w ${whisperPeer} ` : '';
    sendMsg({ t: 'chat', text: pre + v });
  }
  $('chatInput').value = '';
  $('chatInput').blur();
  $('chat').classList.remove('open');
};
$('chatInput').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('chatInput').blur(); $('chat').classList.remove('open'); } });
$('btnChat').onclick = () => { $('chat').classList.toggle('open'); if ($('chat').classList.contains('open')) $('chatInput').focus(); };
$('btnTarget').onclick = targetNearest;
$('btnRespawn').onclick = () => sendMsg({ t: 'respawn' });
// ---- the page itself must never zoom on a phone: only the game camera zooms (pinch on the map, or the mouse wheel)
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
// if the browser zoomed in anyway (typing in a text box on iOS), put the page back as soon as typing ends
const vpMeta = document.querySelector('meta[name=viewport]'), VP = vpMeta ? vpMeta.content : '';
function resetPageZoom() {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  if (!vpMeta || typing || !window.visualViewport || window.visualViewport.scale <= 1.01) return;
  vpMeta.content = VP.replace('initial-scale=1,', 'initial-scale=1.0001,'); // a changed value makes the browser apply the scale again
  setTimeout(() => { vpMeta.content = VP; window.scrollTo(0, 0); }, 60);
}
document.addEventListener('focusout', () => setTimeout(resetPageZoom, 120));
window.visualViewport?.addEventListener('resize', () => setTimeout(resetPageZoom, 200));
$('btnRotate').onclick = () => turnView(1);
$('sOn').onclick = () => { sendMsg({ t: 'online' }); openWin('online', { pending: true }); };
$('btnRecenter').onclick = recenter;
$('sSp').onclick = () => openWin('skills');
function openWorld() { sendMsg({ t: 'world' }); openWin('world', { pending: true }); }
$('minimap').addEventListener('click', openWorld);

function targetNearest() {
  const p = players.get(myId);
  if (!p) return;
  let best = null, bd = 12;
  if (duel && performance.now() > duel.start) { const o = players.get(duel.id); if (o) { sendMsg({ t: 'atk', id: o.id }); return; } }
  for (const m of mobs.values()) {
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) sendMsg({ t: 'atk', id: best.id });
}

// keyboard: actions come from keys.js (changeable in ☰ Menu → ⌨️ Key settings)
let keyCapture = null;          // set while the key settings window waits for a key
const held = new Set();         // movement actions currently held
const pad = new Set();          // directions held on the phone walk pad
// screen directions → world (isometric) directions
const MOVE_VEC = { up: [-1, -1], down: [1, 1], left: [-1, 1], right: [1, -1] };
function sendStep() {
  let dx = 0, dy = 0;
  for (const a of held) { dx += MOVE_VEC[a][0]; dy += MOVE_VEC[a][1]; }
  for (const a of pad) { dx += MOVE_VEC[a][0]; dy += MOVE_VEC[a][1]; }
  [dx, dy] = worldDir(dx, dy);
  sendMsg(pad.size && !held.size ? { t: 'step', dx, dy, pad: 1 } : { t: 'step', dx, dy });
  const mine = players.get(myId), n = Math.hypot(dx, dy);
  if (mine && n > 0.01) setIntent(mine.dx + dx / n * 3, mine.dy + dy / n * 3); else moveIntent = null;
}
setInterval(() => { if ((held.size || pad.size) && myId) sendStep(); }, 120);

// ---- phone walk pad: a round stick on the lower left; drag for 8 directions, lift to stop
{
  const joy = $('joy'), knob = joy.firstElementChild;
  let pid = null;
  const SECT = [['right'], ['right', 'down'], ['down'], ['down', 'left'], ['left'], ['left', 'up'], ['up'], ['up', 'right']];
  const setPad = (dirs) => {
    if (dirs.length === pad.size && dirs.every((d) => pad.has(d))) return;
    pad.clear(); for (const d of dirs) pad.add(d);
    if (myId) sendStep();
  };
  const track = (e) => {
    const r = joy.getBoundingClientRect(), R = r.width / 2;
    let x = e.clientX - (r.left + R), y = e.clientY - (r.top + R);
    const d = Math.hypot(x, y), max = R * 0.55;
    if (d > max) { x *= max / d; y *= max / d; }
    knob.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (d < R * 0.22) return setPad([]);
    setPad(SECT[((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8]);
  };
  const drop = (e) => {
    if (e && e.pointerId !== pid) return;
    pid = null; joy.classList.remove('on'); knob.style.transform = '';
    setPad([]);
  };
  joy.addEventListener('pointerdown', (e) => {
    if (pid !== null) return;
    e.preventDefault(); pid = e.pointerId; joy.classList.add('on');
    try { joy.setPointerCapture(pid); } catch {}
    track(e);
  });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === pid) { e.preventDefault(); track(e); } });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) joy.addEventListener(ev, drop);
  joy.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('blur', () => drop());
}
// ---- fight while walking: with one thumb on the walk pad, a second finger on a skill, potion or aim button must
// still work. Phones do not send a click for a tap made while another finger is down, so the tap is read from the
// pointer events here; a real click that does arrive for the same tap is dropped so nothing fires twice.
{
  const acts = $('actions'), down = new Map(), fired = new WeakMap();
  acts.addEventListener('pointerdown', (e) => {
    const btn = e.pointerType === 'touch' && e.target.closest('button');
    if (btn && $('joy').classList.contains('on')) down.set(e.pointerId, btn);
  });
  acts.addEventListener('pointerup', (e) => {
    const btn = down.get(e.pointerId); down.delete(e.pointerId);
    if (!btn || btn.disabled) return;
    const r = btn.getBoundingClientRect();
    if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
    fired.set(btn, performance.now()); btn.dataset.syn = '1'; btn.click(); delete btn.dataset.syn;
  });
  acts.addEventListener('pointercancel', (e) => down.delete(e.pointerId));
  acts.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || btn.dataset.syn || performance.now() - (fired.get(btn) || -1e9) > 700) return;
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);
}
function attackKey() {
  const cur = me && me.tg && mobs.get(me.tg);
  if (cur) sendMsg({ t: 'atk', id: cur.id }); else targetNearest();
}
const RUN = {
  attack: attackKey,
  hp: () => { sfx('potion'); sendMsg({ t: 'use', id: bestPotion('hp') }); },
  mp: () => { sfx('potion'); sendMsg({ t: 'use', id: bestPotion('mp') }); },
  bag: () => toggleBag(), kin: () => toggleKin(),
  rotate: () => turnView(1),
  recenter: () => recenter(),
  world: () => openWorld(), skills: () => openWin('skills'), online: () => { sendMsg({ t: 'online' }); openWin('online', { pending: true }); },
  quest: () => $('btnQuest').click(), menu: () => $('btnMenu').click(), auto: () => $('btnAuto').click(), hunt: () => $('btnHunt').click(),
};
window.addEventListener('keydown', (e) => {
  if (keyCapture) { e.preventDefault(); const fn = keyCapture; keyCapture = null; fn(e.code); return; }
  if (!myId) return;
  const typing = document.activeElement === $('chatInput');
  if (e.key === 'Enter' && !typing) { e.preventDefault(); $('chat').classList.add('open'); $('chatInput').focus(); return; }
  if (e.key === 'Escape') { if (!closeTop()) { closeDialog(); closeWindows(); } cancelPlace(); $('chatInput').blur(); return; } // one panel at a time, the top one first
  if (typing || document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT') return;
  const a = actionOf(e.code);
  if (!a) return;
  e.preventDefault();
  if (MOVE_VEC[a]) { if (!held.has(a)) { held.add(a); sendStep(); } return; }
  if (e.repeat && a !== 'attack' && !a.startsWith('skill')) return;
  if (a.startsWith('skill')) sendMsg({ t: 'skill', i: Number(a.slice(5)) - 1 });
  else RUN[a]?.();
});
window.addEventListener('keyup', (e) => {
  const a = actionOf(e.code);
  if (a && MOVE_VEC[a] && held.delete(a)) sendStep(); // releasing sends the remaining direction, or a stop
});
window.addEventListener('blur', () => { if (held.size) { held.clear(); sendStep(); } });

// ------------------------------------------------------------------ input (mouse + touch + pinch)
const camera = { x: 0, y: 0 };
// right-drag (or middle-drag) moves the view away from the player; 🎯 or C brings it back
const camOff = { x: 0, y: 0 };
function setCamOff(x, y) {
  const lim = 900;
  camOff.x = Math.max(-lim, Math.min(lim, x)); camOff.y = Math.max(-lim, Math.min(lim, y));
  $('btnRecenter').classList.toggle('hidden', Math.hypot(camOff.x, camOff.y) < 4);
}
function recenter() { setCamOff(0, 0); }
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
function screenToIso(sx, sy) { return { x: (sx - W / 2) / zoom + camera.x, y: (sy - H / 2) / zoom + camera.y }; }

const pointers = new Map();
let gesture = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  if (e.pointerType === 'mouse' && (e.button === 2 || e.button === 1)) {
    e.preventDefault();
    gesture = { pan: true, id: e.pointerId, lx: e.clientX, ly: e.clientY };
    canvas.classList.add('panning');
    return;
  }
  if (gesture && gesture.pan) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    gesture = { pinch: true, d0: Math.hypot(a.x - b.x, a.y - b.y), z0: zoom };
  } else if (pointers.size === 1) gesture = { pinch: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (gesture && gesture.pan && e.pointerId === gesture.id) {
    setCamOff(camOff.x - (e.clientX - gesture.lx) / zoom, camOff.y - (e.clientY - gesture.ly) / zoom);
    gesture.lx = e.clientX; gesture.ly = e.clientY;
    return;
  }
  const p = pointers.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX; p.y = e.clientY;
  if (gesture && gesture.pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    zoom = Math.max(0.5, Math.min(2, gesture.z0 * Math.hypot(a.x - b.x, a.y - b.y) / gesture.d0));
  }
});
const endPointer = (e) => {
  if (gesture && gesture.pan) {
    if (e.pointerId === gesture.id) { gesture = null; canvas.classList.remove('panning'); }
    return;
  }
  const p = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if (!p || !gesture) return;
  if (!gesture.pinch && Math.hypot(p.x - p.sx, p.y - p.sy) < 12) onTap(e.clientX, e.clientY);
  if (pointers.size === 0) gesture = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); if (!pointers.size) gesture = null; canvas.classList.remove('panning'); });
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
const NODE_CODES = new Set([6, 7, 8, 9]);
const FURN_CODES = new Set([20, 21, 22, 23, 24, 25, 26, 27]);
function onTap(sx, sy) {
  if (!map || !myId) return;
  if (document.activeElement === $('chatInput')) $('chatInput').blur();
  $('pmenu').classList.add('hidden');
  const ip = screenToIso(sx, sy);
  const w = unIso(ip.x, ip.y);
  const tx = Math.floor(w.x), ty = Math.floor(w.y);
  if (placing) {
    if (tx >= 0 && ty >= 0 && tx < map.w && ty < map.h) sendMsg({ t: 'place', i: invCache.findIndex((s) => s.id === placing.id), x: tx, y: ty });
    if (!invCache.some((s, k) => s.id === placing.id && (s.n > 1 || invCache.filter((z) => z.id === placing.id).length > 1))) cancelPlace();
    return;
  }
  const mob = pick(ip, mobs.values(), 36, (m) => (mobInfo[m.k] || {}).scale || 1) || pick(ip, mobs.values(), 66, (m) => (mobInfo[m.k] || {}).scale || 1, (m) => (mobInfo[m.k] || {}).flying);
  if (mob) { sendMsg({ t: 'atk', id: mob.id }); return; }
  // NPCs, stalls and players: whichever is closest to the tap wins
  const cands = [
    ...map.npcs.map((n) => ({ kind: 'npc', e: n, dx: n.x, dy: n.y })),
    ...vendors.map((v) => ({ kind: 'stall', e: v, dx: v.x, dy: v.y })),
    ...[...players.values()].filter((p) => p.id !== myId && !p.ln).map((p) => ({ kind: 'pl', e: p, dx: p.dx, dy: p.dy })),
  ];
  const hit = pick(ip, cands, 60);
  if (hit && hit.kind === 'npc') { sendMsg({ t: 'npc', id: hit.e.id }); return; }
  if (hit && hit.kind === 'stall') { walkTo(hit.e.x, hit.e.y + 1); pendingVendor = hit.e.id; return; }
  if (hit && hit.kind === 'pl' && duel && hit.e.id === duel.id) { sendMsg({ t: 'atk', id: hit.e.id }); return; }
  if (hit) {
    const mine = players.get(myId) || {};
    openPlayerMenu(hit.e, sx, sy, { guild: me && me.guild, pt: mine.pt, leader: me && me.party && me.party.leader === myId, mentor: !!me && (me.lvl >= 60 || me.rb > 0 || me.ur > 0) });
    return;
  }
  // gathering nodes, crops and furniture: check the tapped tile and the one "behind" it (tall objects)
  for (const [cx, cy] of [[tx, ty], [tx + 1, ty + 1], [tx + 1, ty], [tx, ty + 1]]) {
    const o = map.obj[cy] && map.obj[cy][cx];
    if (NODE_CODES.has(o) || (o === 31 && map.isle)) { sendMsg({ t: 'gather', x: cx, y: cy }); clickMark = { x: cx + 0.5, y: cy + 0.5, t0: performance.now() }; return; }
    if (FURN_CODES.has(o) && map.isle && map.owner === $('name').value.trim().toLowerCase()) { furnMenu(cx, cy, sx, sy); return; }
  }
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return;
  if (map.ground[ty][tx] === 2 && !map.isle) { sendMsg({ t: 'gather', x: tx, y: ty }); clickMark = { x: tx + 0.5, y: ty + 0.5, t0: performance.now() }; return; }
  closeDialog();
  walkTo(w.x, w.y);
}
let pendingVendor = null;
function walkTo(x, y) {
  clickMark = { x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5, t0: performance.now() };
  pendingVendor = null;
  sendMsg({ t: 'move', x, y });
  setIntent(x, y);
}
function furnMenu(x, y, sx, sy) {
  const box = $('pmenu');
  box.innerHTML = '';
  const name = Object.values(items).find((it) => it.obj === map.obj[y][x])?.name || 'เฟอร์นิเจอร์';
  box.append(el('b', { textContent: name }),
    el('button', { textContent: '📦 เก็บขึ้นมา', onclick: () => { sendMsg({ t: 'pickup', x, y }); box.classList.add('hidden'); } }),
    el('button', { textContent: '✕ ปิด', onclick: () => box.classList.add('hidden') }));
  box.style.left = Math.min(window.innerWidth - 210, sx + 10) + 'px'; box.style.top = Math.max(6, sy - 40) + 'px';
  box.classList.remove('hidden');
}

// ------------------------------------------------------------------ render
setSaverInfo(() => (me ? `Lv ${me.lvl} · EXP ${Math.floor(100 * me.exp / (me.need || 1))}%\n💰 ${short(me.gold)} · 💎 ${short(me.dia || 0)}\n❤️ ${Math.max(0, Math.round(100 * me.hp / (me.mh || 1)))}%${map ? ' · ' + map.name : ''}` : ''));
let lastT = performance.now();
function frame(now) {
  if (powerFrame(now, !!(me && me.auto))) { if (effects.length > 300) effects.length = 0; requestAnimationFrame(frame); return; } // battery saver: black screen, nothing is drawn
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const t = now / 1000;
  if (resPending) { resPending = false; resize(); } // at the top of a frame, so the cleared canvas is never shown
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // beyond the land: open sky over the high places, pale mist over bright lands, darkness under ground
  ctx.fillStyle = map && (map.isle || map.id === 'highlands') ? '#8cc8f4' : map && edge && !edge.dark ? '#d3e6ef' : '#1c1628'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  requestAnimationFrame(frame);
  if (map) { try { render(dt, t, now); } catch (e) { reportErr(e); } }
  slowWatch(dt);
}
// the cartoon outline costs a little per character: if the game runs slow for a few seconds and the
// player never chose a setting, turn it off once and say where to turn it back on
let slowEma = 0.016, slowFor = 0, resEma = 0.016, resFor = 0, resPending = false;
function slowWatch(dt) {
  // first the cheap, almost invisible step: draw fewer pixels (down to 60%) while frames stay under ~42 a second
  if (!document.hidden && map) {
    resEma += (dt - resEma) * 0.05;
    resFor = resEma > 0.024 ? resFor + dt : 0;
    if (resFor > 2.5 && resScale > 0.61) { resScale = Math.max(0.6, resScale - 0.2); resFor = 0; resEma = 0.016; resPending = true; }
  }
  if (!charOutline || !charOutlineAuto() || document.hidden || !map) return;
  slowEma += (dt - slowEma) * 0.05;
  slowFor = slowEma > 0.03 ? slowFor + dt : 0;
  if (slowFor > 4) { setCharOutline(false); addChat('', '🎨 เครื่องทำงานหนัก จึงปิดเส้นขอบตัวละครให้อัตโนมัติ (เปิดคืนได้ที่ เมนู › เสียงและภาพ)', true); }
}
requestAnimationFrame(frame);

// Walk cycle driven by the distance actually covered, so feet never slide.
// Returns true on the frame a foot lands (for dust).
function stride(e, dt, perTile) {
  const d = e.px == null ? 0 : Math.hypot(e.dx - e.px, e.dy - e.py);
  e.px = e.dx; e.py = e.dy;
  const moving = d < 2 && d / Math.max(dt, 0.001) > 0.35; // big jumps are teleports, not steps
  e.walkAmt = (e.walkAmt || 0) + ((moving ? 1 : 0) - (e.walkAmt || 0)) * Math.min(1, dt * 12);
  const before = e.walkPh || 0;
  e.walkPh = moving ? before + d * perTile : before + (Math.round(before / Math.PI) * Math.PI - before) * Math.min(1, dt * 10); // settle onto a standing pose
  return moving && e.walkAmt > 0.6 && Math.floor((before + Math.PI / 2) / Math.PI) !== Math.floor((e.walkPh + Math.PI / 2) / Math.PI);
}

function render(dt, t, now) {
  interpNow += (INTERP_MS + Math.min(170, netJit) - interpNow) * Math.min(1, dt * 1.5); // changes slowly, so time never visibly speeds up
  const rt = now - (clockOff || 0) - interpNow; // render time on the server's clock
  for (const e of players.values()) {
    if (e.id === myId) { samplePos(e, now - (clockOff || 0) - SELF_MS, 450); predictSelf(e, now, dt); easeSelf(e, dt); } else samplePos(e, rt); e.swingT = Math.max(0, (e.swingT || 0) - dt); e.hurtT = Math.max(0, (e.hurtT || 0) - dt); e.bigT = Math.max(0, (e.bigT || 0) - dt);
    if (stride(e, dt, 5.2) && !e.dead && !e.ln) effects.push({ k: 'dust', x: e.dx, y: e.dy, t0: now, life: 380, seed: Math.random() });
    if (e.kin) { samplePos(e.kin, rt); stride(e.kin, dt, 7); }
  }
  for (const e of mobs.values()) { samplePos(e, rt); stride(e, dt, 6); e.hitT = Math.max(0, e.hitT - dt); e.lungeT = Math.max(0, (e.lungeT || 0) - dt); e.kbT = Math.max(0, (e.kbT || 0) - dt); }
  const mine = players.get(myId);
  updateDuelBar(now);
  if (cast) { const a = Math.min(1, (now - cast.t0) / cast.dur); $('castFill').style.width = (a * 100) + '%'; if (a >= 1) { cast = null; setTimeout(() => !cast && $('castBar').classList.add('hidden'), 150); } }
  if (pendingVendor && mine) {
    const v = vendors.find((x) => x.id === pendingVendor);
    if (!v) pendingVendor = null;
    else if (Math.hypot(v.x - mine.x, v.y - mine.y) < 3) { sendMsg({ t: 'vopen', owner: v.id }); pendingVendor = null; }
  }
  if (mine) { const c = iso(mine.dx, mine.dy); camera.x += (c.x + camOff.x - camera.x) * Math.min(1, dt * 8); camera.y += (c.y - 20 + camOff.y - camera.y) * Math.min(1, dt * 8); }

  shakeT = Math.max(0, shakeT - dt);
  const shx = shakeT > 0 ? (Math.random() - 0.5) * 9 * shakeT / 0.25 : 0, shy = shakeT > 0 ? (Math.random() - 0.5) * 6 * shakeT / 0.25 : 0;
  ctx.setTransform(DPR * zoom, 0, 0, DPR * zoom, DPR * (W / 2 - (camera.x + shx) * zoom), DPR * (H / 2 - (camera.y + shy) * zoom));
  if (edge) ctx.drawImage(edge.canvas, edge.x, edge.y, edge.canvas.width * edge.scale, edge.canvas.height * edge.scale); // the land runs on past the playfield and melts away
  ctx.drawImage(ground.canvas, -ground.offX, 0);

  // visible bounds in iso px
  const vx0 = camera.x - W / 2 / zoom - 80, vx1 = camera.x + W / 2 / zoom + 80;
  const vy0 = camera.y - H / 2 / zoom - 40, vy1 = camera.y + H / 2 / zoom + 120;
  const vis = (x, y) => { const s = iso(x, y); return s.x > vx0 && s.x < vx1 && s.y > vy0 && s.y < vy1; };

  for (const p of map.portals) { const s = iso(p.x + 0.5, p.y + 0.5); drawPortal(ctx, s.x, s.y, t); }
  for (const o of statics) if (o.o === 26 && vis(o.x, o.y)) { const s = iso(o.x, o.y); drawFurn(ctx, s.x, s.y, 26, t); } // rugs lie flat
  if (placing) { // highlight the hovered tile while placing
    ctx.strokeStyle = 'rgba(140,255,160,.8)'; ctx.lineWidth = 2;
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
      const okSoil = placing.it.type === 'seed' ? map.ground[y][x] === 8 : map.ground[y][x] !== 8 && map.ground[y][x] !== 9;
      if (!okSoil || map.obj[y][x]) continue;
      const a = iso(x, y), b2 = iso(x + 1, y), c = iso(x + 1, y + 1), d = iso(x, y + 1);
      ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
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

  // Lv 1–9 have no auto: a gold ring marks the next story step and an arrow at your feet points to it
  const gd = me && me.gd, meP = players.get(myId), gdMob = gd && gd.id && mobs.get(gd.id);
  if (gd && meP) {
    const st = gdMob ? iso(gdMob.dx, gdMob.dy) : iso(gd.x, gd.y), sp = iso(meP.dx, meP.dy), pulse = 0.5 + Math.sin(t * 4) * 0.5;
    ctx.strokeStyle = `rgba(255,214,90,${0.55 + pulse * 0.4})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(st.x, st.y, 20 + pulse * 6, 10 + pulse * 3, 0, 0, Math.PI * 2); ctx.stroke();
    labelQ = [];
    labelQ.push(() => { // drawn after the world, so the fountain or a house never hides it
    const dx = st.x - sp.x, dy = st.y - sp.y, d = Math.hypot(dx, dy);
    if (d > 70) {
      const ux = dx / d, uy = dy / d, r = 44 + pulse * 6, ax = sp.x + ux * r, ay = sp.y + uy * r * 0.8;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(uy, ux));
      ctx.fillStyle = 'rgba(255,214,90,.95)'; ctx.strokeStyle = 'rgba(90,50,0,.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (gd.t) {
      ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = '#ffe07a';
      const ly = st.y + (gd.npc ? 18 : -16);
      ctx.strokeText('➜ ' + gd.t, st.x, ly); ctx.fillText('➜ ' + gd.t, st.x, ly);
    }
    });
  }

  // depth-sorted drawables (name labels wait in labelQ and are drawn on top afterwards)
  labelQ ||= [];
  const list = [];
  for (const o of statics) if (o.o !== 26 && vis(o.x, o.y)) list.push({ z: o.o === 'house' ? houseDepth(o) : depthOf(o.x, o.y), o });
  for (const v of vendors) if (vis(v.x, v.y)) list.push({ z: depthOf(v.x, v.y), v });
  for (const n of map.npcs) if (vis(n.x, n.y)) list.push({ z: depthOf(n.x, n.y), npc: n });
  for (const m of mobs.values()) if (vis(m.dx, m.dy)) list.push({ z: depthOf(m.dx, m.dy), mob: m });
  for (const p of players.values()) {
    if (vis(p.dx, p.dy)) list.push({ z: depthOf(p.dx, p.dy) + (p.dead ? -0.3 : 0), pl: p });
    if (p.kin && vis(p.kin.dx, p.kin.dy)) list.push({ z: depthOf(p.kin.dx, p.kin.dy), kin: p.kin, owner: p });
  }
  list.sort((a, b) => a.z - b.z);
  // a tree in front of a monster or player turns see-through, so nothing hides behind the leaves
  const behind = [];
  for (const d of list) if (d.mob || d.pl) { const e = d.mob || d.pl; behind.push({ z: d.z, s: iso(e.dx, e.dy) }); }
  const covers = (z, s) => behind.some((b) => b.z < z && Math.abs(b.s.x - s.x) < 28 && b.s.y > s.y - 78 && b.s.y - 34 < s.y);
  for (const d of list) {
    if (d.o) {
      const s = iso(d.o.x, d.o.y);
      if (d.o.o === 'house') {
        let fade = 0; const me = players.get(myId);
        if (me && depthOf(me.dx, me.dy) < d.z) { const b = houseBox(d.o.tx, d.o.ty, d.o.w, d.o.h), ps = iso(me.dx, me.dy); if (ps.x > b.l && ps.x < b.r && ps.y - 30 < b.b && ps.y > b.t) fade = 1; }
        drawHouse(ctx, d.o.tx, d.o.ty, d.o.w, d.o.h, d.o.kind, fade);
      } else if (d.o.o === 'fountain') drawFountain(ctx, s.x, s.y, t);
      else if (d.o.o === 1) {
        const fade = covers(d.z, s);
        if (fade) ctx.globalAlpha = 0.42;
        drawTree(ctx, s.x, s.y + 4, d.o.tx * 3 + d.o.ty, paintedMap(map.id));
        if (fade) ctx.globalAlpha = 1;
      }
      else if (d.o.o === 2) drawRock(ctx, s.x, s.y + 4, paintedMap(map.id));
      else if (d.o.o === 3) drawWall(ctx, d.o.tx, d.o.ty);
      else if (d.o.o === 4) drawLamp(ctx, s.x, s.y, t, paintedMap(map.id));
      else if (d.o.o === 5) drawCrystal(ctx, s.x, s.y + 4, t, d.o.tx + d.o.ty);
      else if (d.o.o >= 6 && d.o.o <= 9) drawNode(ctx, s.x, s.y + 4, d.o.o, dep.has(d.o.ty * map.w + d.o.tx), t);
      else if (d.o.o === 10) drawPillar(ctx, s.x, s.y + 4);
      else if (d.o.o >= 20 && d.o.o <= 27) drawFurn(ctx, s.x, s.y + 4, d.o.o, t);
      else if (d.o.o === 30 || d.o.o === 31) drawCrop(ctx, s.x, s.y + 4, d.o.o === 31, t);
    } else if (d.v) {
      const s = iso(d.v.x, d.v.y);
      drawStall(ctx, s.x, s.y, t + d.v.x);
      label(ctx, s.x, s.y - 54, `🎎 ${d.v.title}`, '#ffd36b');
    } else if (d.kin) {
      const s = iso(d.kin.dx, d.kin.dy);
      if (d.kin.u) { // Super Kin: a golden halo and rising sparks
        const tt = t + d.owner.seed, g = ctx.createRadialGradient(s.x, s.y - 10, 2, s.x, s.y - 10, 26);
        g.addColorStop(0, `rgba(255,220,110,${0.45 + Math.sin(tt * 4) * 0.12})`); g.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y - 10, 26, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 4; i++) { const a = (tt * 0.8 + i / 4) % 1; ctx.fillStyle = `rgba(255,236,150,${1 - a})`; ctx.beginPath(); ctx.arc(s.x + Math.sin(i * 2.3 + tt * 2) * 12, s.y - 4 - a * 30, 1.6, 0, Math.PI * 2); ctx.fill(); }
      }
      const kc = cheerOf((d.owner.seed || 0) + 7, now), kh = kc == null ? 0 : Math.abs(Math.sin(Math.min(1, kc / 0.85) * Math.PI * 4)) * 12 * (kc < 0.85 ? 1 : 0);
      const kj = d.owner.ksaveT && now - d.owner.ksaveT < 900 ? Math.sin(((now - d.owner.ksaveT) / 900) * Math.PI) * 34 : 0; // the life-saving jump
      if (d.kin.ko) ctx.globalAlpha = 0.45; // resting after its life ran out
      drawKin(ctx, s.x, s.y - (d.kin.ko ? 0 : kh + kj), d.kin.t, d.kin.ko ? 0 : t + d.owner.seed, faceOf(d.kin), d.kin.e, d.kin.s, d.kin.ko ? null : kinAnim(d.kin, now));
      ctx.globalAlpha = 1;
      if (d.kin.ko) label(ctx, s.x, s.y - kinTop(d.kin.t) - 12, '💫 พัก', '#ffb0c8');
      else if (d.kin.h != null && d.kin.h < 100) { // its life bar shows once it has been hurt
        const bw = 26, by = s.y - kinTop(d.kin.t) - 16;
        ctx.fillStyle = 'rgba(40,20,10,.65)'; ctx.fillRect(s.x - bw / 2 - 1, by - 1, bw + 2, 5);
        ctx.fillStyle = d.kin.h > 40 ? '#6fd36a' : '#f0843c'; ctx.fillRect(s.x - bw / 2, by, bw * Math.max(0, d.kin.h) / 100, 3);
      }
      if (d.owner.id === myId) label(ctx, s.x, s.y - kinTop(d.kin.t), `${d.kin.u ? '🌟 ' : ''}${d.kin.r ? '✦'.repeat(d.kin.r) + ' ' : ''}Lv${d.kin.l}`, d.kin.u ? '#ffe08a' : '#ffc8f0');
    } else if (d.npc) {
      const n = d.npc, s = iso(n.x, n.y);
      if (n.kind === 'sign') drawSign(ctx, s.x, s.y, t);
      else drawChar(ctx, s.x, s.y, { race: 'human', job: n.look?.job || 'cleric', hair: n.look?.hair, body: n.look?.body, fc: NPC_FACE[n.id], dir: -1, face: 1, weapon: 2, cheer: cheerOf(n.x * 31 + n.y, now), ck: 'n' + n.id, cf: cheerOf(n.x * 31 + n.y, now) ? 0.04 : 0.11 }, t);
      label(ctx, s.x, s.y - 74, n.name, '#ffe48a');
      const bob = Math.sin(t * 3) * 3;
      const mark = questMarks()[n.id];
      ctx.font = `bold ${mark ? 22 : 16}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd36b';
      ctx.fillText(mark === '?' ? '❓' : mark === '!' ? '❗' : NPC_ICON[n.kind] || '💰', s.x, s.y - 88 + bob);
    } else if (d.mob) {
      const m = d.mob; let s = iso(m.dx, m.dy);
      const md = faceOf(m);
      if (m.lungeT > 0) s = { x: s.x + md * 4, y: s.y };
      if (m.kbT > 0) { const k = m.kbT / 0.2; s = { x: s.x + (m.kbx || 0) * 9 * k, y: s.y + (m.kby || 0) * 5 * k - Math.sin(k * Math.PI) * 4 }; }
      const mi = mobInfo[m.k] || {}, sc = mi.scale || 1, top = (mi.flying ? 64 : ['drowned_knight', 'tidecaller', 'starfall_drake', 'kael_phantom', 'titan', 'warden'].includes(mi.base || m.k) ? 60 : 40) * sc;
      const hop = mi.flying ? 0 : Math.abs(Math.sin(m.walkPh || 0)) * 3.2 * (m.walkAmt || 0) * sc;
      if (hop) { ctx.save(); ctx.translate(s.x, s.y - hop); ctx.rotate(Math.sin(m.walkPh) * 0.07 * md); ctx.translate(-s.x, -s.y); }
      drawMob(ctx, s.x, s.y, m.k, t + m.seed, md, m.hitT, sc, m.sl);
      if (m.fz) { // frozen in time (UR Chrono Wyrm): a block of pale ice around the monster
        ctx.save(); ctx.globalAlpha = 0.45 + Math.sin(t * 6) * 0.08; ctx.fillStyle = '#bff4ff'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
        const w = 15 * sc, hh = 26 * sc; ctx.beginPath(); ctx.moveTo(s.x - w, s.y); ctx.lineTo(s.x - w * 0.8, s.y - hh); ctx.lineTo(s.x + w * 0.8, s.y - hh); ctx.lineTo(s.x + w, s.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.globalAlpha = 1; ctx.font = `${Math.round(11 * Math.max(1, sc * 0.8))}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('⏳', s.x, s.y - hh - 2); ctx.restore();
      }
      if (hop) ctx.restore();
      if (m.sh) drawShiny(ctx, s.x, s.y - top * 0.3, t + m.seed, 18 * sc);
      if (m.hp < m.mh || (me && me.tg === m.id) || mi.boss) hpBar(ctx, s.x, s.y - top, m.hp / m.mh, '#ff6a6a', mi.boss ? 2 : 1);
      if ((me && me.tg === m.id) || mi.boss) label(ctx, s.x, s.y - top - 6, `${m.sh ? '🌟 ' : ''}${elInfo[mi.el] ? elInfo[mi.el].icon : ''}${mi.name} Lv${m.l || mi.lvl}`, m.sh ? '#fff3a0' : mi.boss ? '#e0b0ff' : '#ffb0b0');
    } else {
      const p = d.pl, s = iso(p.dx, p.dy), pd = faceOf(p);
      if (p.ln) continue; // Soul Linked: travelling inside the host
      if (NEWLOOK && p.atk && !p.atk.c && (p.walkAmt || 0) > 0.35) { const ap = atkProg(p, now); if (ap != null && ap > (ATK_RELEASE_NL[p.j] || 0.3) + 0.08) p.atk = null; } // walking cuts the recovery frames
      const swing = p.swingT > 0 ? Math.sin((p.swingT / 0.3) * Math.PI) * 1.6 : 0;
      { // standing still for a while: sit down on the ground (stand up at once on any action)
        const busy = (p.walkAmt || 0) > 0.05 || p.dead || p.ga || p.swingT > 0 || (p.atk && now - p.atk.t0 < p.atk.dur + 1500) || (p.hurtT || 0) > 0;
        if (busy || p.idle0 == null) p.idle0 = now;
        const goal = now - p.idle0 > 5000 ? 1 : 0, sdt = Math.min(0.1, (now - (p.sitT || now)) / 1000);
        p.sitT = now; p.sitA = (p.sitA || 0) + (goal - (p.sitA || 0)) * Math.min(1, sdt * (goal ? 3 : 14));
      }
      { // a new kind of buff just started: play the burst
        const bf = p.bf || 0, nb = bf & ~(p.bfPrev || 0);
        if (nb && p.bfPrev != null) { p.burstT = now; p.burstBits = nb; }
        p.bfPrev = bf;
      }
      const burst = p.burstT && now - p.burstT < 700 ? (now - p.burstT) / 700 : null;
      if (p.dl) drawMob(ctx, s.x, s.y, p.dl, t + p.seed, pd, 0, p.dl === 'warden' ? 1.2 : 1);
      else drawChar(ctx, s.x, s.y, { race: p.r, job: p.j, dir: atkProg(p, now) != null ? p.atk.dir : pd, face: atkProg(p, now) != null ? Math.max(-0.5, Math.min(0.5, faceV(p))) : faceV(p), walk: { ph: p.walkPh || 0, amt: p.dead ? 0 : p.walkAmt || 0 }, hurt: (p.hurtT || 0) / 0.25, hurtBig: (p.bigT || 0) / 0.6, low: p.mh ? p.hp / p.mh : null, deadAge: p.fallT0 ? (now - p.fallT0) / 1000 : 9, fall: p.fallT0 ? Math.min(1, (now - p.fallT0) / (NEWLOOK ? 1300 : 420)) : 1, dead: p.dead, swing: swing || (p.ga ? Math.sin(t * 10) * 0.8 : 0),
        atk: atkProg(p, now) != null ? { p: atkProg(p, now), c: p.atk.c, n: p.atk.n } : null, cheer: p.dead ? null : cheerOf(p.seed, now), seed: p.seed, weapon: p.w, armor: p.a, aura: p.b, bf: p.bf, burst, burstBits: p.burstBits, tier: p.tr, cos: p.cs, fit: p.ft, sh: (p.fa || 0) & 15, wg: ((p.fa || 0) >> 4) & 15, ws: (p.fa || 0) >> 8, wl: p.wl, wp: p.wp, al: p.al, look: p.lk, sit: p.sitA > 0.02 ? p.sitA : 0,
        // quiet figures are redrawn 10-22 times a second; anything in action is drawn every frame
        ck: p.id, cf: atkProg(p, now) != null || swing || p.hurtT > 0 || p.bigT > 0 || burst != null || p.ga || (p.sitA > 0.02 && p.sitA < 0.98) || (p.fallT0 && now - p.fallT0 < 1500) || (!p.dead && cheerOf(p.seed, now)) ? 0 : (p.walkAmt || 0) > 0.08 ? 0.045 : 0.1 }, t);
      if (!p.dl && !p.dead) drawBuffFront(ctx, s.x, s.y, p.bf || 0, t, p.seed || 0);
      const mineP = players.get(myId);
      const ally = mineP && p.pt && p.pt === mineP.pt && p.id !== myId;
      label(ctx, s.x, s.y - 74, `${p.ur ? '🐦‍🔥'.repeat(p.ur) + ' ' : p.rb ? '🌟' + p.rb + ' ' : ''}${p.n}  Lv${p.l}`, p.id === myId ? '#9fe0ff' : ally ? '#8aff9a' : '#ffffff');
      if (p.g) label(ctx, s.x, s.y - 86, `«${p.g}»`, '#ffb86b');
      if (p.ti) label(ctx, s.x, s.y - (p.g ? 98 : 86), `〈${p.ti}〉`, '#ffe9a8');
      if (p.ga) { ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✨', s.x + 14, s.y - 52 + Math.sin(t * 8) * 3); }
      if (p.id !== myId) hpBar(ctx, s.x, s.y - 68, p.hp / p.mh, '#7dff8a');
      const b = bubbles.get(p.id);
      if (b && b.until > now) bubble(ctx, s.x, s.y - (p.g ? 98 : 92), b.text); else if (b) bubbles.delete(p.id);
    }
  }
  { const q = labelQ; labelQ = null; for (const f of q) f(); }
  drawEffects(now);
  if (edge) { // mist drifting over the rim of the land, so no straight edge of the map is ever seen
    const puff = mistPuff(edge.dark), vx0 = camera.x - W / 2 / zoom, vx1 = camera.x + W / 2 / zoom, vy0 = camera.y - H / 2 / zoom, vy1 = camera.y + H / 2 / zoom;
    for (const q of edge.puffs) {
      const x = q.x + Math.sin(t * 0.11 + q.ph) * 26, y = q.y + Math.cos(t * 0.08 + q.ph) * 9;
      if (x + q.r < vx0 || x - q.r > vx1 || y + q.r * 0.5 < vy0 || y - q.r * 0.5 > vy1) continue;
      ctx.drawImage(puff, x - q.r, y - q.r * 0.5, q.r * 2, q.r);
    }
  }
  if (map.dark && mine) { // cavern darkness with a light around the player
    const s = iso(mine.dx, mine.dy);
    const r = Math.max(W, H) / zoom;
    const g = ctx.createRadialGradient(s.x, s.y - 20, 60, s.x, s.y - 20, r * 0.7);
    g.addColorStop(0, 'rgba(10,5,25,0)'); g.addColorStop(1, 'rgba(10,5,25,.72)');
    ctx.fillStyle = g; ctx.fillRect(camera.x - r, camera.y - r, r * 2, r * 2);
  }
  drawMinimap();
}

let labelQ = null; // while the world is drawn, labels queue here so no object covers them
function label(ctx, x, y, text, color) {
  if (labelQ) { labelQ.push(() => { labelQ = null; label(ctx, x, y, text, color); }); return; }
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
function hpBar(ctx, x, y, f, col, w = 1) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 16 * w, y, 32 * w, 4);
  ctx.fillStyle = col; ctx.fillRect(x - 16 * w, y, 32 * w * Math.max(0, f), 4);
}
// Thai is written without spaces between words: break lines at word boundaries (Intl.Segmenter)
// and, for a single over-long word, between letters, so a bubble never spills out of its box.
const wordSeg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
const charSeg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;
function wrapText(ctx, text, maxW, maxLines = 4) {
  const pieces = wordSeg ? [...wordSeg.segment(text)].map((x) => x.segment) : text.split(/(\s+)/);
  const lines = [];
  let cur = '';
  const push = () => { if (cur.trim()) lines.push(cur.trim()); cur = ''; };
  for (const w of pieces) {
    if (ctx.measureText(cur + w).width <= maxW) { cur += w; continue; }
    if (ctx.measureText(w).width <= maxW) { push(); cur = w.trimStart(); continue; }
    for (const c of charSeg ? [...charSeg.segment(w)].map((x) => x.segment) : Array.from(w)) {
      if (ctx.measureText(cur + c).width > maxW && cur) push();
      cur += c;
    }
  }
  push();
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/u, '') + '…'; }
  return lines.length ? lines : [''];
}
function bubble(ctx, x, y, text) {
  ctx.font = '13px "Trebuchet MS", "Noto Sans Thai", "Thonburi", "Leelawadee UI", sans-serif';
  const lines = wrapText(ctx, text, 150), LH = 18; // tall enough for Thai vowels and tone marks above and below
  const wdt = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16, h = lines.length * LH + 10;
  const bx = x - wdt / 2, by = y - h;
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  ctx.beginPath(); ctx.roundRect(bx, by, wdt, h, 8); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 6); ctx.fill();
  ctx.fillStyle = '#332'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x, by + 5 + LH / 2 + i * LH + 1));
  ctx.textBaseline = 'alphabetic';
}

function drawEffects(now) {
  effects = effects.filter((f) => now < f.t0 + f.life);
  for (const f of effects) {
    const a = (now - f.t0) / f.life;
    if (a < 0) continue;
    if (f.k === 'text') {
      const s = iso(f.x, f.y);
      ctx.globalAlpha = 1 - a * a;
      const pop = 1 + Math.max(0, 1 - (now - (f.pop || f.t0)) / 120) * (f.big ? 0.8 : 0.35);
      ctx.font = `bold ${Math.round((f.big ? 22 : 15) * pop)}px "Trebuchet MS", sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)';
      const tx = s.x + (f.ox || 0), ty = s.y - 50 - a * 30;
      ctx.lineJoin = 'round'; ctx.strokeText(f.text, tx, ty); ctx.fillStyle = f.color; ctx.fillText(f.text, tx, ty);
      ctx.globalAlpha = 1;
    } else if (f.k === 'proj') {
      const A = iso(f.from.x, f.from.y), B = iso(f.to.x, f.to.y);
      const x = A.x + (B.x - A.x) * a, y = A.y + (B.y - A.y) * a - 24 - Math.sin(a * Math.PI) * 14;
      if (f.job === 'archer') {
        const ang = Math.atan2(B.y - A.y, B.x - A.x);
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        if (f.big) { // charged arrow: glowing trail
          const g = ctx.createLinearGradient(-46, 0, 8, 0);
          g.addColorStop(0, 'rgba(255,210,90,0)'); g.addColorStop(1, 'rgba(255,230,140,.9)');
          ctx.strokeStyle = g; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-46, 0); ctx.lineTo(6, 0); ctx.stroke();
        }
        ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(4, -3); ctx.lineTo(4, 3); ctx.fill();
        ctx.restore();
      } else {
        const col = f.job === 'fire' ? '255,140,50' : f.job === 'cleric' ? '255,240,150' : f.job === 'leaf' ? '140,230,110' : f.job === 'heart' ? '255,140,200' : '150,180,255';
        const r = f.small ? 3.5 : f.job === 'fire' ? 9 : f.big ? 11 : 5;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2);
        g.addColorStop(0, `rgba(255,255,255,1)`); g.addColorStop(0.4, `rgba(${col},.9)`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill();
      }
    } else if (f.k === 'dust') {
      const s = iso(f.x, f.y);
      for (let i = 0; i < 3; i++) ellipse(ctx, s.x + (i - 1) * 5 * (0.4 + a) + (f.seed - 0.5) * 4, s.y - 1 - a * 5 - i % 2, 2.4 + a * 2.5, 1.6 + a * 1.6, `rgba(235,225,200,${0.32 * (1 - a)})`);
    } else if (f.k === 'slash') {
      const s = iso(f.x, f.y);
      ctx.strokeStyle = `rgba(255,255,255,${1 - a})`; ctx.lineWidth = f.big ? 5 : 3;
      ctx.beginPath(); ctx.arc(s.x, s.y - 16, f.big ? 26 : 18, -2.4 + a * 1.5, -0.6 + a * 1.5); ctx.stroke();
    } else if (f.k === 'cut') { // directional blade streak through the target
      const s = iso(f.x, f.y), len = 26 * eo(a);
      ctx.save(); ctx.translate(s.x, s.y - 18); ctx.rotate(f.ang);
      ctx.strokeStyle = `rgba(255,255,255,${0.95 * (1 - a)})`; ctx.lineWidth = 3.5 * (1 - a) + 1; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(len, 0); ctx.stroke();
      ctx.strokeStyle = `rgba(190,220,255,${0.5 * (1 - a)})`; ctx.lineWidth = 7 * (1 - a);
      ctx.beginPath(); ctx.moveTo(-len * 0.7, 2); ctx.lineTo(len * 0.7, 2); ctx.stroke();
      ctx.restore(); ctx.lineCap = 'butt';
    } else if (f.k === 'xslash') { // critical: golden cross
      const s = iso(f.x, f.y), len = 40 * eo(Math.min(1, a * 2.5)), al = 1 - a * a;
      ctx.save(); ctx.translate(s.x, s.y - 22); ctx.lineCap = 'round';
      for (const ang of [0.7, -0.7]) {
        ctx.save(); ctx.rotate(ang);
        ctx.strokeStyle = `rgba(255,200,80,${0.6 * al})`; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(len, 0); ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,235,${al})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(len, 0); ctx.stroke();
        ctx.restore();
      }
      ctx.restore(); ctx.lineCap = 'butt';
    } else if (f.k === 'impact') { // starburst + sparks
      const s = iso(f.x, f.y), r = 8 + eo(a) * (f.big ? 46 : 26), al = 1 - a;
      ctx.save(); ctx.translate(s.x, s.y - 18);
      ctx.fillStyle = `rgba(255,${f.big ? 220 : 255},${f.big ? 120 : 255},${0.55 * al})`;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) { const ang = i / 16 * Math.PI * 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.75); }
      ctx.closePath(); ctx.fill();
      for (let i = 0; i < (f.big ? 10 : 5); i++) {
        const ang = (i / (f.big ? 10 : 5)) * Math.PI * 2 + f.seed, d = eo(a) * (f.big ? 60 : 34);
        ellipse(ctx, Math.cos(ang) * d, Math.sin(ang) * d * 0.6 - a * 10, 2.2 * al + 0.5, 2.2 * al + 0.5, `rgba(255,230,140,${al})`);
      }
      ctx.restore();
    } else if (f.k === 'circle') { // magic circle under a caster
      const s = iso(f.x, f.y), al = Math.sin(Math.min(1, a) * Math.PI), r = 26;
      ctx.save(); ctx.translate(s.x, s.y); ctx.scale(1, 0.5); ctx.rotate(a * 3);
      ctx.strokeStyle = `rgba(255,210,110,${al})`; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); for (let i = 0; i <= 5; i++) { const ang = (i * 2 / 5) * Math.PI * 2; ctx.lineTo(Math.cos(ang) * r * 0.7, Math.sin(ang) * r * 0.7); } ctx.stroke();
      ctx.restore();
    } else if (f.k === 'banner') { // CRITICAL! above your character
      const s = iso(f.x, f.y), al = a < 0.7 ? 1 : 1 - (a - 0.7) / 0.3, sc = 1 + Math.max(0, 1 - a * 6) * 0.6;
      ctx.globalAlpha = al; ctx.font = `italic bold ${Math.round(17 * sc)}px "Trebuchet MS", sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(80,20,0,.9)'; ctx.strokeText('CRITICAL!', s.x, s.y - 96 - a * 12);
      ctx.fillStyle = '#ffd04a'; ctx.fillText('CRITICAL!', s.x, s.y - 96 - a * 12); ctx.globalAlpha = 1;
    } else if (f.k === 'slamwarn') {
      const s = iso(f.x, f.y), rx = f.r * TW / Math.SQRT2, ry = f.r * TH / Math.SQRT2, pulse = 0.5 + 0.5 * Math.sin(now / 70);
      ctx.fillStyle = `rgba(255,60,50,${0.12 + 0.18 * a})`;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,70,50,${0.35})`;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, rx * a, ry * a, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `rgba(255,${120 + 100 * pulse},90,.95)`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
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
    } else if (f.k === 'sk') { // a skill's own effect: self skills stay on the caster as they move
      const d = SKILL_FX[f.s], pl = d && d.self ? players.get(f.id) : null;
      const P = iso(pl ? pl.dx : f.px, pl ? pl.dy : f.py), T = iso(f.tx, f.ty);
      if (d) { ctx.save(); d.draw(ctx, a, P, T, f.seed); ctx.restore(); }
    } else if (f.k === 'lootdrop') {
      if (now < f.t0) continue;
      const t = now - f.t0, gx = f.x + f.ox, gy = f.y + f.oy;
      ctx.globalAlpha = 1; // an earlier effect may have left the canvas faded
      let s = iso(gx, gy), lift = 0, sc = 1;
      if (t < 380) { // pop out in a little arc
        const k = t / 380; const s0 = iso(f.x, f.y);
        s = { x: s0.x + (s.x - s0.x) * k, y: s0.y + (s.y - s0.y) * k }; lift = Math.sin(k * Math.PI) * 26;
      } else if (t < 2200) lift = Math.max(0, Math.sin((t - 380) / 1820 * Math.PI * 3) * 3 * (1 - (t - 380) / 1820)); // settle with a small bounce
      else { // fly to the owner
        const o = players.get(f.id), k = Math.min(1, (t - 2200) / 500);
        if (o) { const so = iso(o.dx, o.dy); s = { x: s.x + (so.x - s.x) * k * k, y: s.y + (so.y - 30 - s.y) * k * k }; }
        sc = 1 - k * 0.6; ctx.globalAlpha = 1 - k * 0.5;
      }
      if (t < 2200) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(s.x, s.y + 2, 9, 4, 0, 0, Math.PI * 2); ctx.fill(); }
      const GC = { S: '#ffd84a', SSS: '#ff7ad9', UR: '#7af0ff', A: '#9be27a', B: '#8ab8ff' };
      if (f.gr && GC[f.gr] && t < 2200) { // graded loot glows on the ground
        ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t / 150); ctx.fillStyle = GC[f.gr];
        ctx.beginPath(); ctx.arc(s.x, s.y - 10 - lift, 13, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.font = `${Math.round(22 * sc)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff'; // emoji take the fill's alpha: the shadow above left it at .28
      ctx.shadowColor = 'rgba(255,255,255,.9)'; ctx.shadowBlur = 6;
      ctx.fillText(f.ic, s.x, s.y - 10 - lift); ctx.shadowBlur = 0; ctx.textBaseline = 'alphabetic';
      ctx.globalAlpha = 1;
      if (t >= 2200 && t < 2260 && f.id === myId && !f.snd) { f.snd = 1; sfx('coin'); }
    } else if (f.k === 'confetti') { // boss down: a burst of paper confetti and stars over the field
      const s = iso(f.x, f.y), cols = ['#ff5d8f', '#ffd166', '#6ee7b7', '#7cc7ff', '#c49bff', '#ffffff'];
      for (let i = 0; i < 70; i++) {
        const r1 = Math.sin(f.seed + i * 12.9898) * 43758.5453, rr = r1 - Math.floor(r1), r2 = Math.sin(f.seed + i * 78.233) * 12345.678, rs = r2 - Math.floor(r2);
        const ang = rr * Math.PI * 2, sp = 70 + rs * 170, tt = a * 2.6;
        const x = s.x + Math.cos(ang) * sp * Math.min(1, tt * 1.6), y = s.y - 40 - Math.sin(ang) * 0.5 * sp * Math.min(1, tt * 1.6) - 70 * Math.min(1, tt * 2) + 90 * tt * tt * 0.35;
        ctx.save(); ctx.globalAlpha = Math.min(1, (1 - a) * 2.5); ctx.translate(x, y); ctx.rotate(tt * 6 + i);
        ctx.fillStyle = cols[i % cols.length];
        if (i % 5 === 0) { ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★', 0, 6); } else ctx.fillRect(-5, -2.5 * Math.abs(Math.cos(tt * 9 + i)) - 0.8, 10, 5 * Math.abs(Math.cos(tt * 9 + i)) + 1.6);
        ctx.restore();
      }
    } else if (f.k === 'sparkle') {
      const s = iso(f.x, f.y);
      for (let i = 0; i < 6; i++) {
        const ang = i / 6 * Math.PI * 2 + a * 2;
        ellipse(ctx, s.x + Math.cos(ang) * 14, s.y - 20 - a * 30 + Math.sin(ang) * 5, 2.2, 2.2, `rgba(150,255,170,${1 - a})`);
      }
    } else if (f.k === 'bolt') {
      ctx.strokeStyle = `rgba(200,230,255,${1 - a})`; ctx.lineWidth = 3;
      ctx.beginPath();
      f.pts.forEach(([x, y], i) => { const s = iso(x, y); const jx = (Math.random() - 0.5) * 8; if (i) ctx.lineTo(s.x + jx, s.y - 20); else ctx.moveTo(s.x, s.y - 30); });
      ctx.stroke();
    } else if (f.k === 'puff') {
      const s = iso(f.x, f.y);
      for (let i = 0; i < 7; i++) {
        const ang = i / 7 * Math.PI * 2;
        ellipse(ctx, s.x + Math.cos(ang) * a * 22, s.y - 10 + Math.sin(ang) * a * 10 - a * 10, 5 * (1 - a) + 1, 5 * (1 - a) + 1, `rgba(255,255,255,${0.8 * (1 - a)})`);
      }
    }
  }
}

const NPC_ICON = { sign: '📋', healer: '💗', shop: '💰', craft: '🔨', isle: '⛵', job: '🎖️', event: '🏮', bounty: '🎯', trainer: '⚔️', story: '📜' };
const mm = $('minimap'), mmx = mm.getContext('2d');
function drawMinimap() {
  if (!mini) return;
  const S = mm.width, a = S / (map.w + map.h);
  mmx.setTransform(1, 0, 0, 1, 0, 0);
  mmx.clearRect(0, 0, S, S);
  // same diamond orientation as the main isometric view
  const vm = viewMatrix(), ox = S * vm.rh / (vm.rw + vm.rh), oy = S / 4; // the same turn as the main view
  mmx.setTransform(a * (vm.r11 - vm.r21), a / 2 * (vm.r11 + vm.r21), a * (vm.r12 - vm.r22), a / 2 * (vm.r12 + vm.r22), a * (vm.t1 - vm.t2) + ox, a / 2 * (vm.t1 + vm.t2) + oy);
  mmx.imageSmoothingEnabled = false;
  mmx.globalAlpha = 0.9; mmx.drawImage(mini, 0, 0); mmx.globalAlpha = 1;
  const dot = (x, y, r, c) => { mmx.fillStyle = c; mmx.fillRect(x - r, y - r, r * 2, r * 2); };
  for (const m of mobs.values()) dot(m.dx, m.dy, 0.7, '#ff5a5a');
  for (const n of map.npcs) dot(n.x, n.y, 0.9, '#ffd36b');
  for (const v of vendors) dot(v.x, v.y, 0.8, '#ff9ac8');
  for (const p of players.values()) if (p.id !== myId && !p.ln) dot(p.dx, p.dy, 1, '#5ad0ff');
  const mine = players.get(myId);
  if (mine) dot(mine.dx, mine.dy, 1.3, '#ffffff');
}

// Test hook for automated playtests (only with ?debug in the URL)
if (location.search.includes('debug')) {
  window.__dbg = {
    send: sendMsg,
    drawn: () => { const p = players.get(myId); return p && { x: p.dx, y: p.dy, fv: p.fv, vd: p.vd }; },
    sit: () => { const p = players.get(myId); return p ? +(p.sitA || 0).toFixed(2) : null; },
    walkTo,
    toScreen(x, y) { const s = iso(x, y); return { x: (s.x - camera.x) * zoom + W / 2, y: (s.y - camera.y) * zoom + H / 2 }; },
    loot: () => effects.filter((f) => f.k === 'lootdrop').length,
    music: () => musicNow(),
    openWin: (w, d) => openWin(w, d),
    mobs: () => [...mobs.values()].map((m) => ({ id: m.id, k: m.k, x: m.x, y: m.y })),
    effects: () => effects.map((f) => ({ k: f.k })),
    trees: () => statics.filter((o) => o.o === 1).map((o) => ({ x: o.x, y: o.y })),
    fountain: () => { const f = statics.find((o) => o.o === 'fountain'); return f && { x: f.x, y: f.y }; },
    players: () => [...players.values()].map((p) => ({ id: p.id, bf: p.bf, n: p.n, x: p.x, y: p.y, wl: p.wl, wp: p.wp, al: p.al, lk: p.lk, du: p.du })),
    state: () => ({ map: map && map.id, isle: map && map.isle, me, pos: players.get(myId) && { x: players.get(myId).x, y: players.get(myId).y }, npcs: map && map.npcs, mobs: [...mobs.values()].map((m) => ({ id: m.id, k: m.k, x: m.x, y: m.y })), vendors, inv: invCache }),
  };
}

// The right-hand button column wraps into a second column when it would run into the skill buttons
function fitSideBtns() {
  const sb = $('sideBtns'), ac = $('actions');
  if (!sb || !ac || $('hud').classList.contains('hidden')) return;
  for (const k of ['display', 'gridAutoFlow', 'gridTemplateRows', 'direction', 'gap', 'right']) sb.style[k] = '';
  if (getComputedStyle(sb).flexDirection !== 'column') return;
  if (innerWidth > innerHeight && innerHeight <= 500) { // landscape phone: a grid to the left of the skill buttons, never on them
    const a = ac.getBoundingClientRect(), top = sb.getBoundingClientRect().top;
    const kids = [...sb.children].filter((c) => c.offsetParent), h = kids[0] ? kids[0].getBoundingClientRect().height : 40, gap = 6;
    const rows = Math.max(1, Math.floor((a.bottom - top + gap) / (h + gap)));
    Object.assign(sb.style, { display: 'grid', gridAutoFlow: 'column', gridTemplateRows: `repeat(${rows}, auto)`, direction: 'rtl', gap: gap + 'px', right: (innerWidth - a.left + 8) + 'px' });
    return;
  }
  const r = sb.getBoundingClientRect(), lim = ac.getBoundingClientRect().top - 8;
  if (r.bottom <= lim) return;
  const kids = [...sb.children].filter((c) => c.offsetParent), h = kids[0] ? kids[0].getBoundingClientRect().height : 44;
  const rows = Math.max(2, Math.floor((lim - r.top + 8) / (h + 8)));
  // a grid that fills columns top to bottom, the first column on the right (next to the screen edge)
  Object.assign(sb.style, { display: 'grid', gridAutoFlow: 'column', gridTemplateRows: `repeat(${rows}, auto)`, direction: 'rtl', gap: '8px' });
}
window.addEventListener('resize', () => { fitSideBtns(); placeBanner(); });
setInterval(fitSideBtns, 1500);

// ---- painted HUD helpers: the status plate keeps its round ring, the minimap gets its frame, the plate shows our face
function layoutHud() {
  const tr = $('tracker'), sb = $('sideBtns');
  if (tr && sb) { // the quest tracker stays left of the side buttons however many columns they use
    const xs = [...sb.children].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().left);
    tr.style.right = xs.length ? Math.max(62, innerWidth - Math.min(...xs) + 8) + 'px' : '';
  }
  const mm = $('minimap'), fr = $('miniFrame');
  if (mm && fr) {
    const r = mm.getBoundingClientRect();
    if (!r.width || $('hud').classList.contains('hidden')) fr.style.display = 'none';
    else { // the frame's opening is 88% wide and 84% high, a little lower than its middle
      const w = r.width / 0.88, h = r.height / 0.836;
      Object.assign(fr.style, { display: 'block', width: w + 'px', height: h + 'px', left: (r.left - w * 0.06) + 'px', top: (r.top - h * 0.082) + 'px' });
    }
  }
}
let faceKey = '';
// Combat Power in the top-left: the live number (buffs, Kin aura, Kin out) counts toward its new value,
// flashes green or red when it moves, and shows how far buffs push it above the steady number
const cpView = { shown: null, from: 0, to: 0, t0: 0, raf: 0 };
function showPower(me) {
  const live = me.cpl ?? me.cp ?? 0, base = me.cp ?? live, sst = $('sStats');
  const full = `⚡ พลังรบ ${live.toLocaleString()} (ปกติ ${base.toLocaleString()}) · ATK ${me.atk} · DEF ${me.def}`;
  if (!sst.firstChild) { sst.innerHTML = '<b class="cpn"></b><i class="cpd"></i><span class="ad"></span>'; }
  sst.title = full;
  sst.querySelector('.ad').textContent = ` · ATK ${me.atk} · DEF ${me.def}`;
  const d = live - base, dd = sst.querySelector('.cpd');
  dd.textContent = d ? `${d > 0 ? '▲' : '▼'}${Math.abs(d).toLocaleString()}` : ''; dd.className = 'cpd ' + (d > 0 ? 'up' : d < 0 ? 'down' : '');
  if (cpView.to === live && cpView.shown != null) return;
  const line = $('sLine');
  if (cpView.shown != null && live !== cpView.to) { line.classList.remove('cpUp', 'cpDown'); void line.offsetWidth; line.classList.add(live > cpView.to ? 'cpUp' : 'cpDown'); }
  cpView.from = cpView.shown ?? live; cpView.to = live; cpView.t0 = performance.now();
  cancelAnimationFrame(cpView.raf);
  const step = () => {
    const k = Math.min(1, (performance.now() - cpView.t0) / 600), e = 1 - (1 - k) ** 3;
    cpView.shown = Math.round(cpView.from + (cpView.to - cpView.from) * e);
    sst.querySelector('.cpn').textContent = `⚡ ${cpView.shown.toLocaleString()}`;
    if (k < 1) cpView.raf = requestAnimationFrame(step);
  };
  step();
}
let kinFaceKey = null;
function drawFace() {
  const mine = players.get(myId), cv = $('sFace');
  if (!mine || !cv) return;
  const kin = me && me.kin, kc = $('sKin');
  if (kc) {
    const kk = kin ? [kin.type, kin.evo, kin.sh, kin.out ? 1 : 0, kin.sup ? 1 : 0, kinPainted(kin.type)].join('|') : ''; // drawn again once the painted sheet has loaded
    if (kk !== kinFaceKey) {
      kinFaceKey = kk; kc.classList.toggle('hidden', !kin); kc.classList.toggle('away', !!kin && !kin.out); kc.classList.toggle('sup', !!kin && !!kin.sup);
      if (kin) {
        const k = kc.getContext('2d'); k.clearRect(0, 0, 64, 64);
        k.save(); k.translate(32, 50); k.scale(1.35, 1.35);
        try { drawKin(k, 0, 0, kin.type, 1.2, 1, !!kin.evo, !!kin.sh); } catch {}
        k.restore();
        kc.title = `Kin · ${kin.type} Lv ${kin.lvl}${kin.out ? '' : ' (อยู่ในกล่อง · resting)'}`;
      }
    }
  }
  const key = [mine.r, mine.j, JSON.stringify(mine.lk || 0), mine.al, mine.cs, mine.ft, mine.a, mine.tr].join('|');
  if (key === faceKey) return;
  faceKey = key;
  const c = cv.getContext('2d'); c.clearRect(0, 0, 96, 96);
  c.save(); c.translate(48, 128); c.scale(2.3, 2.3);
  drawChar(c, 0, 0, { race: mine.r, job: mine.j, dir: 1, face: 1, seed: mine.seed, armor: mine.a, tier: mine.tr, cos: mine.cs, fit: mine.ft, al: mine.al, look: mine.lk }, 0);
  c.restore();
}
// floating notes (#tip, #advice) must never cover a button: when they would, they move under the status panel
// and narrow to the space left of the side buttons
function keepNotesClear() {
  const shown = (e) => e && !e.classList.contains('hidden') && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0;
  const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const blockers = [...document.querySelectorAll('#sideBtns > *, #actions > *, #minimap, #miniFrame, #btnRotate')].filter((e) => shown(e) && (e.id !== 'miniFrame' || e.style.display === 'block')).map((e) => e.getBoundingClientRect());
  for (const id of ['tip', 'advice']) {
    const n = $(id);
    if (!n) continue;
    for (const k of ['left', 'top', 'transform', 'width']) n.style[k] = '';
    if (!shown(n)) continue;
    if (blockers.some((b) => hits(n.getBoundingClientRect(), b))) {
        const st = { bottom: Math.max($('status').getBoundingClientRect().bottom, $('sLine').getBoundingClientRect().bottom) };
      const right = Math.min(...blockers.filter((b) => b.top < innerHeight * 0.6).map((b) => b.left), innerWidth) - 10;
      Object.assign(n.style, { left: '8px', transform: 'none', top: (st.bottom + 8 + (id === 'advice' && shown($('tip')) ? $('tip').getBoundingClientRect().height + 8 : 0)) + 'px', width: Math.max(180, Math.min(440, right - 8)) + 'px' });
    }
    // and never on the quest banner: go below it (the advice also below the tip)
    const bn = $('banner');
    if (shown(bn)) {
      const br = bn.getBoundingClientRect();
      if (hits(n.getBoundingClientRect(), br)) {
        const under = id === 'advice' && shown($('tip')) ? Math.max(br.bottom, $('tip').getBoundingClientRect().bottom) : br.bottom;
        n.style.top = Math.round(under + 8) + 'px';
      }
    }
  }
}
setInterval(keepNotesClear, 700);
// 👁 at the top-left hides the menus (side buttons, minimap, tracker, chat) for a clear view; tap again to bring them back
function setHudMin(on) {
  document.body.classList.toggle('hudMin', on);
  $('btnHud').textContent = on ? '☰' : '👁';
  $('btnHud').title = on ? 'แสดงเมนูกลับมา' : 'ซ่อนเมนู';
  try { localStorage.setItem('lt.hudMin', on ? '1' : '0'); } catch {}
  setTimeout(layoutHud, 0);
}
$('btnHud').onclick = (e) => { e.stopPropagation(); setHudMin(!document.body.classList.contains('hudMin')); };
try { if (localStorage.getItem('lt.hudMin') === '1') setHudMin(true); } catch {}
window.addEventListener('resize', layoutHud);
setInterval(() => { layoutHud(); drawFace(); }, 500);
// boss music while I target a boss, stand right by one, or a hurt (fighting) boss is close
setInterval(() => {
  const p = players.get(myId);
  if (!p || !map) return setBossMusic(false);
  let near = false;
  for (const m of mobs.values()) {
    if (!(mobInfo[m.k] || {}).boss || m.hp <= 0) continue;
    const d = Math.hypot(m.x - p.x, m.y - p.y);
    if ((me && me.tg === m.id) || d < 6 || (m.hp < m.mh && d < 14)) { near = true; break; }
  }
  setBossMusic(near);
}, 1000);
