// One drawn effect per skill. Everything is code-drawn on the world canvas (no image files).
// drawSkillFx(ctx, f, a, P, T): f = the effect, a = 0..1 progress, P = caster on the ground (screen
// coords), T = target on the ground. Up on screen is -y.

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const seg = (a, s, e) => clamp01((a - s) / (e - s));
const eOut = (v) => 1 - (1 - v) ** 3;
const rnd = (seed, i) => { const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
const rgba = (c, al) => `rgba(${c},${Math.max(0, Math.min(1, al)).toFixed(3)})`;

function glow(c, x, y, r, col, al = 1) {
  if (r <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, al)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
}
function ring(c, x, y, rx, col, al, w = 3, ry = rx * 0.5) {
  if (rx <= 0) return;
  c.strokeStyle = rgba(col, al); c.lineWidth = w; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.stroke();
}
function disc(c, x, y, rx, col, al, ry = rx * 0.5) {
  if (rx <= 0) return;
  c.fillStyle = rgba(col, al); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill();
}
function star(c, x, y, r, n, col, al, rot = 0, inner = 0.45) {
  c.fillStyle = rgba(col, al); c.beginPath();
  for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r * inner : r, an = rot + (i * Math.PI) / n; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); }
  c.closePath(); c.fill();
}
// a crescent blade swipe centred on (x, y)
function crescent(c, x, y, r, a0, a1, col, al, w) {
  c.save(); c.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    c.strokeStyle = rgba(k === 0 ? '255,255,255' : col, al * (k === 0 ? 1 : 0.55 - k * 0.15)); c.lineWidth = w * (k === 0 ? 0.45 : 1 + k * 0.6);
    c.beginPath(); c.ellipse(x, y, r, r * 0.55, 0, a0, a1); c.stroke();
  }
  c.restore();
}
function sparks(c, x, y, n, dist, col, al, seed, size = 2, up = 0) {
  for (let i = 0; i < n; i++) {
    const an = rnd(seed, i) * TAU, d = dist * (0.5 + rnd(seed, i + 40) * 0.5);
    disc(c, x + Math.cos(an) * d, y + Math.sin(an) * d * 0.55 - up * rnd(seed, i + 9), size, col, al, size);
  }
}
// a projectile flying P -> T with an arc and a fading trail
function bolt(c, P, T, p, col, size, arc = 14, trail = 5, core = '255,255,255') {
  for (let k = trail; k >= 0; k--) {
    const q = clamp01(p - k * 0.045), x = P.x + (T.x - P.x) * q, y = P.y - 26 + (T.y - P.y) * q - Math.sin(q * Math.PI) * arc;
    glow(c, x, y, size * (1 - k / (trail + 1)) * 1.8, col, 0.6 * (1 - k / (trail + 1)));
  }
  const x = P.x + (T.x - P.x) * p, y = P.y - 26 + (T.y - P.y) * p - Math.sin(p * Math.PI) * arc;
  glow(c, x, y, size * 0.8, core, 1);
  return { x, y };
}
function arrow(c, x0, y0, x1, y1, col, al, len = 18) {
  const an = Math.atan2(y1 - y0, x1 - x0);
  c.save(); c.translate(x1, y1); c.rotate(an);
  c.strokeStyle = rgba(col, al * 0.5); c.lineWidth = 3; c.beginPath(); c.moveTo(-len * 2.2, 0); c.lineTo(-len, 0); c.stroke();
  c.strokeStyle = rgba('120,80,40', al); c.lineWidth = 2; c.beginPath(); c.moveTo(-len, 0); c.lineTo(0, 0); c.stroke();
  c.fillStyle = rgba('230,240,255', al); c.beginPath(); c.moveTo(4, 0); c.lineTo(-4, -3.5); c.lineTo(-4, 3.5); c.closePath(); c.fill();
  c.fillStyle = rgba(col, al); c.fillRect(-len - 2, -3, 5, 6);
  c.restore();
}
function shards(c, x, y, n, dist, col, al, seed, len = 10) {
  for (let i = 0; i < n; i++) {
    const an = rnd(seed, i) * TAU, d = dist * (0.4 + rnd(seed, i + 3) * 0.6), sx = x + Math.cos(an) * d, sy = y + Math.sin(an) * d * 0.55;
    c.save(); c.translate(sx, sy); c.rotate(an + Math.PI / 2);
    c.fillStyle = rgba(col, al); c.beginPath(); c.moveTo(0, -len); c.lineTo(len * 0.3, 0); c.lineTo(0, len * 0.4); c.lineTo(-len * 0.3, 0); c.closePath(); c.fill();
    c.restore();
  }
}
function runeCircle(c, x, y, r, rot, col, al) {
  ring(c, x, y, r, col, al, 2); ring(c, x, y, r * 0.78, col, al * 0.8, 1.5);
  for (let i = 0; i < 6; i++) {
    const an = rot + (i * TAU) / 6, rx = x + Math.cos(an) * r * 0.89, ry = y + Math.sin(an) * r * 0.445;
    star(c, rx, ry, 3.2, 4, col, al, an);
  }
  c.strokeStyle = rgba(col, al * 0.7); c.lineWidth = 1.2; c.beginPath();
  for (let i = 0; i <= 6; i++) { const an = rot * -1 + (i * 2 * TAU) / 6; c.lineTo(x + Math.cos(an) * r * 0.78, y + Math.sin(an) * r * 0.39); }
  c.stroke();
}
function rays(c, x, y, n, r0, r1, col, al, rot = 0, w = 3) {
  c.strokeStyle = rgba(col, al); c.lineWidth = w; c.lineCap = 'round';
  for (let i = 0; i < n; i++) { const an = rot + (i * TAU) / n; c.beginPath(); c.moveTo(x + Math.cos(an) * r0, y + Math.sin(an) * r0 * 0.55); c.lineTo(x + Math.cos(an) * r1, y + Math.sin(an) * r1 * 0.55); c.stroke(); }
}
function pillar(c, x, y, w, h, col, al) {
  const g = c.createLinearGradient(x, y - h, x, y);
  g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.3, rgba(col, al * 0.8)); g.addColorStop(1, rgba(col, al));
  c.fillStyle = g; c.fillRect(x - w / 2, y - h, w, h);
  c.fillStyle = rgba('255,255,255', al * 0.8); c.fillRect(x - w / 6, y - h * 0.9, w / 3, h * 0.9);
}
function plus(c, x, y, s, col, al) { c.fillStyle = rgba(col, al); c.fillRect(x - s, y - s / 3, s * 2, (s * 2) / 3); c.fillRect(x - s / 3, y - s, (s * 2) / 3, s * 2); }
function snowflake(c, x, y, r, al, rot) {
  c.strokeStyle = rgba('235,248,255', al); c.lineWidth = 1.4;
  for (let i = 0; i < 3; i++) { const an = rot + (i * Math.PI) / 3; c.beginPath(); c.moveTo(x - Math.cos(an) * r, y - Math.sin(an) * r); c.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); c.stroke(); }
}
function crack(c, x, y, len, an, seed, col, al, w = 2.5) {
  c.strokeStyle = rgba(col, al); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y);
  let px = x, py = y;
  for (let i = 1; i <= 5; i++) { const d = (len * i) / 5, j = (rnd(seed, i) - 0.5) * 0.6; px = x + Math.cos(an + j) * d; py = y + Math.sin(an + j) * d * 0.55; c.lineTo(px, py); }
  c.stroke();
}
function wing(c, x, y, side, open, col, al) {
  c.save(); c.translate(x, y); c.scale(side, 1);
  for (let i = 0; i < 5; i++) {
    const an = -0.3 - i * 0.28 * open, l = 26 + i * 4;
    c.fillStyle = rgba(col, al * (1 - i * 0.12)); c.beginPath(); c.ellipse(Math.cos(an) * l * 0.55, Math.sin(an) * l * 0.55, l * 0.55, 5, an, 0, TAU); c.fill();
  }
  c.restore();
}

// ---------------------------------------------------------------- the skills
// life: how long the effect plays (ms); self: drawn on the caster (follows them)
export const SKILL_FX = {
  // ---------------- Swordsman
  slash: { life: 420, melee: 1, draw(c, a, P, T, s) { // Power Slash: one wide blue-white crescent and sparks
    const p = eOut(seg(a, 0, 0.5)), al = 1 - seg(a, 0.45, 1);
    crescent(c, T.x, T.y - 26, 34, -2.6 + p * 0.2, -2.6 + p * 3.4, '140,200,255', al, 7);
    sparks(c, T.x, T.y - 26, 10, 26 * p, '200,235,255', al, s, 2);
  } },
  whirl: { life: 520, self: 1, melee: 1, draw(c, a, P, T, s) { // Whirlwind: two spinning blade rings and dust
    const al = 1 - seg(a, 0.6, 1);
    for (let k = 0; k < 2; k++) crescent(c, P.x, P.y - 18 - k * 10, 48 - k * 10, a * 14 + k * 2, a * 14 + k * 2 + 4.2, k ? '255,255,255' : '190,220,255', al, 5);
    for (let i = 0; i < 8; i++) { const an = a * 9 + i; disc(c, P.x + Math.cos(an) * 50, P.y + Math.sin(an) * 18, 5 * (1 - a), '190,170,140', al * 0.5); }
  } },
  guard: { life: 900, self: 1, draw(c, a, P) { // Iron Guard: a steel hexagon shield snaps around the body
    const p = eOut(seg(a, 0, 0.3)), al = 1 - seg(a, 0.6, 1), r = 32 * p;
    c.strokeStyle = rgba('200,215,235', al); c.lineWidth = 4; c.beginPath();
    for (let i = 0; i <= 6; i++) { const an = Math.PI / 6 + (i * TAU) / 6; c.lineTo(P.x + Math.cos(an) * r, P.y - 30 + Math.sin(an) * r * 1.1); } c.stroke();
    c.fillStyle = rgba('170,190,220', al * 0.25); c.fill();
    if (a < 0.35) rays(c, P.x, P.y - 30, 8, r, r + 14, '255,255,255', 1 - a / 0.35, a * 2, 2);
  } },
  bash: { life: 520, melee: 1, draw(c, a, P, T, s) { // Shield Bash: a shield-shaped flash, stars and a shockwave
    const p = eOut(seg(a, 0, 0.4)), al = 1 - seg(a, 0.4, 1), x = T.x, y = T.y - 24;
    c.fillStyle = rgba('255,240,190', al); c.beginPath(); c.moveTo(x - 14 * p, y - 14 * p); c.lineTo(x + 14 * p, y - 14 * p); c.lineTo(x + 12 * p, y + 4 * p); c.lineTo(x, y + 18 * p); c.lineTo(x - 12 * p, y + 4 * p); c.closePath(); c.fill();
    ring(c, T.x, T.y, 50 * p, '255,255,255', al, 4);
    for (let i = 0; i < 3; i++) star(c, x + Math.cos(a * 8 + i * 2.1) * 20, y - 22 + Math.sin(a * 8 + i * 2.1) * 6, 5, 5, '255,230,90', al, a * 5);
  } },
  warcry: { life: 950, self: 1, draw(c, a, P, T, s) { // War Cry: roaring orange sound waves and rising embers
    const al = 1 - seg(a, 0.5, 1);
    for (let k = 0; k < 3; k++) { const q = seg(a, k * 0.12, 0.7 + k * 0.1); ring(c, P.x, P.y - 36, 20 + q * 70, '255,140,60', (1 - q) * al, 4, 12 + q * 34); }
    for (let i = 0; i < 12; i++) disc(c, P.x + (rnd(s, i) - 0.5) * 60, P.y - 10 - ((a * 90 + rnd(s, i + 5) * 60) % 80), 2.2, '255,120,40', al, 2.2);
  } },
  judgement: { life: 900, self: 1, draw(c, a, P, T, s) { // Judgement: a giant golden sword falls, then a cross-shaped blast
    const fall = eOut(seg(a, 0, 0.35)), hit = seg(a, 0.35, 1), al = 1 - hit;
    const y = P.y - 220 + fall * 200;
    if (a < 0.6) { c.fillStyle = rgba('255,225,120', 1 - seg(a, 0.4, 0.6)); c.fillRect(P.x - 5, y - 70, 10, 70); c.fillRect(P.x - 18, y - 70, 36, 7); star(c, P.x, y + 4, 8, 3, '255,250,220', 1, Math.PI / 2, 0.3); }
    if (hit > 0) {
      rays(c, P.x, P.y, 4, 10, 30 + hit * 110, '255,230,120', al, Math.PI / 4, 8);
      ring(c, P.x, P.y, 20 + hit * 100, '255,240,170', al, 5);
      glow(c, P.x, P.y - 10, 60 * (1 - hit), '255,240,180', al);
    }
  } },
  cleave: { life: 480, melee: 1, draw(c, a, P, T, s) { // Rending Cleave: two red crescents crossing into an X
    const p1 = eOut(seg(a, 0, 0.35)), p2 = eOut(seg(a, 0.2, 0.55)), al = 1 - seg(a, 0.5, 1);
    crescent(c, T.x, T.y - 26, 32, -2.4, -2.4 + p1 * 3, '255,80,80', al, 6);
    crescent(c, T.x, T.y - 26, 32, -0.7, -0.7 - p2 * 3, '255,120,80', al, 6);
    sparks(c, T.x, T.y - 26, 8, 30 * p2, '255,90,90', al, s, 2.2);
  } },
  frenzy: { life: 1000, self: 1, draw(c, a, P, T, s) { // Blood Frenzy: crimson flames lick up around the body
    const al = 1 - seg(a, 0.55, 1);
    for (let i = 0; i < 9; i++) {
      const x = P.x + (i - 4) * 7, h = (24 + rnd(s, i) * 26) * eOut(seg(a, 0, 0.3)) * (0.8 + 0.2 * Math.sin(a * 30 + i));
      c.fillStyle = rgba('200,20,40', al * 0.75); c.beginPath(); c.moveTo(x - 6, P.y); c.quadraticCurveTo(x, P.y - h * 1.6, x + 6, P.y); c.fill();
    }
    glow(c, P.x, P.y - 30, 40, '255,40,40', al * 0.35);
  } },
  quake: { life: 1000, self: 1, draw(c, a, P, T, s) { // Earthsplitter: the ground cracks open and rocks fly
    const p = eOut(seg(a, 0, 0.4)), al = 1 - seg(a, 0.6, 1);
    for (let i = 0; i < 9; i++) crack(c, P.x, P.y, 110 * p, (i * TAU) / 9 + rnd(s, i), s + i, '90,55,30', al, 3.2);
    for (let i = 0; i < 10; i++) { const an = rnd(s, i + 20) * TAU, d = 30 + p * 70, h = Math.sin(seg(a, 0.05, 0.8) * Math.PI) * (30 + rnd(s, i) * 30); disc(c, P.x + Math.cos(an) * d, P.y + Math.sin(an) * d * 0.5 - h, 5, '130,100,70', al, 4); }
    ring(c, P.x, P.y, 20 + p * 110, '200,160,110', al * 0.8, 5);
  } },
  // ---------------- Archer
  double: { life: 380, draw(c, a, P, T) { // Double Shot: two green-trailed arrows, one after the other
    for (let k = 0; k < 2; k++) {
      const q = seg(a, k * 0.3, 0.6 + k * 0.3); if (q <= 0 || q >= 1) continue;
      const x0 = P.x, y0 = P.y - 28 - k * 6, x = x0 + (T.x - x0) * q, y = y0 + (T.y - 24 - y0) * q;
      arrow(c, x0, y0, x, y, '120,230,140', 1);
    }
    if (a > 0.85) ring(c, T.x, T.y, 22, '160,255,170', (1 - a) * 6, 3);
  } },
  rain: { life: 650, draw(c, a, P, T, s) { // Arrow Rain: a shower of arrows from the sky
    for (let i = 0; i < 14; i++) {
      const st = rnd(s, i) * 0.45, q = seg(a, st, st + 0.35); if (q <= 0 || q >= 1) continue;
      const x = T.x + (rnd(s, i + 30) - 0.5) * 110, y1 = T.y + (rnd(s, i + 60) - 0.5) * 40;
      arrow(c, x - 30, y1 - 180, x - 30 + 30 * q, y1 - 180 + 180 * q, '200,220,255', 1, 14);
    }
    ring(c, T.x, T.y, 58, '180,220,255', 0.5 * (1 - a), 2);
  } },
  swift: { life: 950, self: 1, draw(c, a, P, T, s) { // Swift Wind: green wind ribbons and leaves swirl up
    const al = 1 - seg(a, 0.6, 1);
    c.lineWidth = 3; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { c.strokeStyle = rgba('140,255,170', al * 0.7); c.beginPath(); c.ellipse(P.x, P.y - 10 - k * 16, 30 - k * 4, 9, 0, a * 12 + k * 2, a * 12 + k * 2 + 3); c.stroke(); }
    for (let i = 0; i < 6; i++) { const an = a * 10 + i; const x = P.x + Math.cos(an) * 28, y = P.y - 10 - ((a * 70 + i * 12) % 70); c.save(); c.translate(x, y); c.rotate(an); disc(c, 0, 0, 5, '90,200,90', al, 2.2); c.restore(); }
  } },
  pierce: { life: 420, draw(c, a, P, T, s) { // Piercing Arrow: a spiralling beam that punches straight through
    const p = eOut(seg(a, 0, 0.35)), al = 1 - seg(a, 0.4, 1);
    const x0 = P.x, y0 = P.y - 28, dx = T.x - x0, dy = T.y - 24 - y0, x1 = x0 + dx * 1.4 * p, y1 = y0 + dy * 1.4 * p;
    c.strokeStyle = rgba('255,255,220', al); c.lineWidth = 4; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = rgba('255,210,90', al * 0.6); c.lineWidth = 11; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    const l = Math.hypot(dx, dy) || 1;
    for (let i = 0; i < 10; i++) { const q = (i / 10) * 1.4 * p, w = Math.sin(i * 1.6 + a * 20) * 8; disc(c, x0 + dx * q - (dy / l) * w, y0 + dy * q + (dx / l) * w, 2.2, '255,240,170', al, 2.2); }
    arrow(c, x0, y0, x1, y1, '255,200,80', al);
  } },
  snare: { life: 1000, draw(c, a, P, T, s) { // Snare Trap: thorny vines snap up in a ring on the ground
    const p = eOut(seg(a, 0, 0.3)), al = 1 - seg(a, 0.7, 1);
    ring(c, T.x, T.y, 64 * p, '80,150,60', al, 4);
    for (let i = 0; i < 12; i++) {
      const an = (i * TAU) / 12, x = T.x + Math.cos(an) * 64 * p, y = T.y + Math.sin(an) * 32 * p, h = 18 * Math.sin(seg(a, 0.1, 0.5) * Math.PI / 2);
      c.strokeStyle = rgba('70,140,50', al); c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 8, y - h / 2, x, y - h); c.stroke();
      star(c, x, y - h, 3, 3, '200,240,120', al, an);
    }
  } },
  starfall: { life: 900, draw(c, a, P, T, s) { // Starfall Volley: golden star-arrows rain down
    for (let i = 0; i < 9; i++) {
      const st = rnd(s, i) * 0.5, q = seg(a, st, st + 0.3), x = T.x + (rnd(s, i + 11) - 0.5) * 120, y = T.y + (rnd(s, i + 22) - 0.5) * 50;
      if (q > 0 && q < 1) { const yy = y - 200 + 200 * eOut(q); c.strokeStyle = rgba('255,230,140', 0.6); c.lineWidth = 3; c.beginPath(); c.moveTo(x, yy - 40); c.lineTo(x, yy); c.stroke(); star(c, x, yy, 7, 5, '255,240,160', 1, a * 6); }
      if (q >= 1) { const b = seg(a, st + 0.3, st + 0.55); ring(c, x, y, 6 + b * 22, '255,230,140', 1 - b, 2); }
    }
  } },
  volley: { life: 420, draw(c, a, P, T, s) { // Rapid Volley: four arrows fanned out in quick succession
    for (let k = 0; k < 4; k++) {
      const q = seg(a, k * 0.12, 0.5 + k * 0.12); if (q <= 0 || q >= 1) continue;
      const off = (k - 1.5) * 9, x0 = P.x, y0 = P.y - 28, x = x0 + (T.x - x0) * q, y = y0 + (T.y - 24 + off - y0) * q - Math.sin(q * Math.PI) * off;
      arrow(c, x0, y0, x, y, '170,140,255', 1, 15);
    }
  } },
  deadeye: { life: 950, self: 1, draw(c, a, P, T, s) { // Deadeye: a red crosshair locks on above the head
    const p = eOut(seg(a, 0, 0.35)), al = 1 - seg(a, 0.65, 1), x = P.x, y = P.y - 92, r = 30 - p * 16;
    c.strokeStyle = rgba('255,70,70', al); c.lineWidth = 2.5;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    for (let i = 0; i < 4; i++) { const an = (i * Math.PI) / 2 + a * 2; c.beginPath(); c.moveTo(x + Math.cos(an) * (r - 6), y + Math.sin(an) * (r - 6)); c.lineTo(x + Math.cos(an) * (r + 8), y + Math.sin(an) * (r + 8)); c.stroke(); }
    disc(c, x, y, 3, '255,60,60', al, 3);
  } },
  eclipse: { life: 750, draw(c, a, P, T, s) { // Eclipse Shot: a black sun with a burning corona swallows the target
    const fly = seg(a, 0, 0.35), hit = seg(a, 0.35, 1);
    if (fly < 1) bolt(c, P, T, fly, '120,60,200', 10, 10, 6, '30,10,40');
    if (hit > 0) {
      const x = T.x, y = T.y - 30, r = 14 + eOut(hit) * 30, al = 1 - seg(hit, 0.6, 1);
      glow(c, x, y, r * 2.2, '255,190,90', al * 0.8);
      rays(c, x, y, 14, r, r + 18 + hit * 20, '255,210,120', al, hit * 2, 2);
      disc(c, x, y, r, '15,5,25', al, r);
      ring(c, x, y, r, '255,240,200', al, 2, r);
    }
  } },
  // ---------------- Mage
  fireball: { life: 800, draw(c, a, P, T, s) { // Fireball: a roaring fire orb, then a blast of flame
    const fly = seg(a, 0, 0.38), hit = seg(a, 0.38, 1);
    if (fly < 1) { const h = bolt(c, P, T, fly, '255,120,30', 12, 18, 7, '255,240,180'); sparks(c, h.x, h.y, 5, 10, '255,180,60', 1, s + Math.floor(a * 30), 1.8); }
    if (hit > 0) {
      const al = 1 - hit;
      glow(c, T.x, T.y - 14, 26 + hit * 40, '255,140,40', al);
      for (let i = 0; i < 9; i++) { const an = (i * TAU) / 9; disc(c, T.x + Math.cos(an) * hit * 44, T.y - 14 + Math.sin(an) * hit * 22 - hit * 14, 8 * al + 1, '255,110,30', al); }
      ring(c, T.x, T.y, 10 + hit * 46, '255,200,120', al, 3);
    }
  } },
  frost: { life: 800, self: 1, draw(c, a, P, T, s) { // Frost Nova: a ring of ice spikes bursts out of the ground
    const p = eOut(seg(a, 0, 0.35)), al = 1 - seg(a, 0.6, 1);
    disc(c, P.x, P.y, 80 * p, '190,230,255', al * 0.25);
    for (let i = 0; i < 14; i++) {
      const an = (i * TAU) / 14, x = P.x + Math.cos(an) * 75 * p, y = P.y + Math.sin(an) * 38 * p, h = 22 + rnd(s, i) * 16;
      c.fillStyle = rgba('210,240,255', al); c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x, y - h * p); c.lineTo(x + 6, y); c.closePath(); c.fill();
      c.fillStyle = rgba('140,200,255', al * 0.7); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - h * p); c.lineTo(x + 6, y); c.closePath(); c.fill();
    }
  } },
  meteor: { life: 1000, draw(c, a, P, T, s) { // Star Meteor: a flaming rock crashes down and leaves a crater
    const fall = seg(a, 0, 0.42), hit = seg(a, 0.42, 1);
    if (fall < 1) {
      const x = T.x - 140 + 140 * fall, y = T.y - 260 + 250 * fall;
      for (let k = 0; k < 8; k++) glow(c, x - k * 12, y - k * 22, 20 - k * 2, '255,130,40', 0.5);
      glow(c, x, y, 22, '255,200,120', 1); disc(c, x, y, 12, '110,70,50', 1, 12);
    }
    if (hit > 0) {
      const al = 1 - hit;
      glow(c, T.x, T.y - 10, 40 + hit * 70, '255,150,60', al);
      ring(c, T.x, T.y, 20 + hit * 100, '255,200,140', al, 6);
      disc(c, T.x, T.y, 46, '60,35,25', al * 0.6);
      for (let i = 0; i < 12; i++) { const an = rnd(s, i) * TAU, d = hit * (60 + rnd(s, i + 7) * 50); disc(c, T.x + Math.cos(an) * d, T.y + Math.sin(an) * d * 0.5 - Math.sin(hit * Math.PI) * 50, 4, '255,170,80', al, 4); }
    }
  } },
  chain: { life: 500, draw(c, a, P, T, s) { // Chain Lightning: the hand crackles before the bolt jumps (the bolt itself is the 'chain' effect)
    const al = 1 - a;
    glow(c, P.x + 10, P.y - 34, 22, '170,210,255', al);
    c.strokeStyle = rgba('230,245,255', al); c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(P.x + 10, P.y - 34); let x = P.x + 10, y = P.y - 34; for (let k = 0; k < 3; k++) { x += (rnd(s + Math.floor(a * 20), i * 3 + k) - 0.5) * 22; y += (rnd(s, i * 7 + k) - 0.5) * 22; c.lineTo(x, y); } c.stroke(); }
  } },
  focus: { life: 1000, self: 1, draw(c, a, P, T, s) { // Arcane Focus: a turning rune circle under the feet and rising glyphs
    const p = eOut(seg(a, 0, 0.3)), al = 1 - seg(a, 0.6, 1);
    runeCircle(c, P.x, P.y, 50 * p, a * 3, '170,140,255', al);
    for (let i = 0; i < 6; i++) { const y = P.y - ((a * 80 + i * 14) % 80), x = P.x + Math.cos(i * 1.7) * 26; star(c, x, y, 4, 4, '210,190,255', al * (1 - (P.y - y) / 80), a * 4); }
  } },
  nova: { life: 900, self: 1, draw(c, a, P, T, s) { // Astral Nova: an eight-pointed violet star bursts outward
    const p = eOut(seg(a, 0, 0.45)), al = 1 - seg(a, 0.5, 1);
    glow(c, P.x, P.y - 24, 50 + p * 70, '190,140,255', al * 0.7);
    star(c, P.x, P.y - 24, 30 + p * 90, 8, '220,190,255', al * 0.8, a * 1.5, 0.22);
    ring(c, P.x, P.y, 30 + p * 120, '200,160,255', al, 5);
    sparks(c, P.x, P.y - 24, 16, 40 + p * 100, '255,240,255', al, s, 2.4);
  } },
  icelance: { life: 600, draw(c, a, P, T, s) { // Ice Lance: a long ice spear, then it shatters into shards
    const fly = seg(a, 0, 0.4), hit = seg(a, 0.4, 1);
    if (fly < 1) {
      const x0 = P.x, y0 = P.y - 30, x = x0 + (T.x - x0) * fly, y = y0 + (T.y - 26 - y0) * fly, an = Math.atan2(T.y - 26 - y0, T.x - x0);
      c.save(); c.translate(x, y); c.rotate(an);
      c.fillStyle = rgba('200,240,255', 1); c.beginPath(); c.moveTo(18, 0); c.lineTo(-22, -5); c.lineTo(-30, 0); c.lineTo(-22, 5); c.closePath(); c.fill();
      c.fillStyle = rgba('120,190,255', 0.5); c.fillRect(-60, -2, 36, 4);
      c.restore();
    }
    if (hit > 0) { shards(c, T.x, T.y - 24, 10, 10 + hit * 40, '200,240,255', 1 - hit, s, 9); glow(c, T.x, T.y - 24, 30 * (1 - hit), '170,220,255', 1 - hit); }
  } },
  blizzard: { life: 1000, draw(c, a, P, T, s) { // Blizzard: a storm of snow whirls over the area
    const p = eOut(seg(a, 0, 0.3)), al = 1 - seg(a, 0.7, 1);
    disc(c, T.x, T.y, 80 * p, '230,245,255', al * 0.3);
    for (let i = 0; i < 22; i++) { const an = a * 8 + rnd(s, i) * TAU, d = rnd(s, i + 9) * 78 * p, y = T.y - 10 - ((a * 120 + rnd(s, i + 3) * 90) % 90); snowflake(c, T.x + Math.cos(an) * d, y + Math.sin(an) * d * 0.4, 4, al, a * 6 + i); }
    c.strokeStyle = rgba('255,255,255', al * 0.5); c.lineWidth = 2;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(T.x, T.y - 20 - k * 14, 70 - k * 10, 18, 0, a * 10 + k, a * 10 + k + 2.4); c.stroke(); }
  } },
  zero: { life: 1100, self: 1, draw(c, a, P, T, s) { // Absolute Zero: the floor freezes into a huge crystal and pillars of ice rise
    const p = eOut(seg(a, 0, 0.4)), al = 1 - seg(a, 0.65, 1);
    disc(c, P.x, P.y, 140 * p, '180,225,255', al * 0.35);
    for (let i = 0; i < 12; i++) crack(c, P.x, P.y, 140 * p, (i * TAU) / 12, s + i, '240,250,255', al, 2);
    for (let i = 0; i < 7; i++) {
      const an = rnd(s, i) * TAU, d = 50 + rnd(s, i + 5) * 70, x = P.x + Math.cos(an) * d * p, y = P.y + Math.sin(an) * d * 0.5 * p, h = 40 * seg(a, 0.2 + i * 0.04, 0.5 + i * 0.04);
      c.fillStyle = rgba('215,245,255', al); c.fillRect(x - 6, y - h, 12, h); c.fillStyle = rgba('140,200,255', al); c.beginPath(); c.moveTo(x - 6, y - h); c.lineTo(x, y - h - 10); c.lineTo(x + 6, y - h); c.fill();
    }
  } },
  // ---------------- Cleric
  heal: { life: 900, self: 1, draw(c, a, P, T, s) { // Bless Heal: soft green light and rising plus signs
    const al = 1 - seg(a, 0.6, 1);
    glow(c, P.x, P.y - 20, 50, '140,255,170', al * 0.45);
    ring(c, P.x, P.y, 30 + eOut(a) * 60, '150,255,170', al, 3);
    for (let i = 0; i < 7; i++) plus(c, P.x + (rnd(s, i) - 0.5) * 60, P.y - 10 - ((a * 80 + rnd(s, i + 4) * 50) % 80), 4.5, '150,255,170', al);
  } },
  holy: { life: 600, draw(c, a, P, T, s) { // Holy Light: a straight beam of light ends in a small pillar
    const p = eOut(seg(a, 0, 0.3)), al = 1 - seg(a, 0.4, 1);
    const x0 = P.x, y0 = P.y - 32, x1 = x0 + (T.x - x0) * p, y1 = y0 + (T.y - 26 - y0) * p;
    c.strokeStyle = rgba('255,245,190', al * 0.5); c.lineWidth = 12; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    c.strokeStyle = rgba('255,255,255', al); c.lineWidth = 4; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    if (a > 0.25) { pillar(c, T.x, T.y, 22, 90, '255,240,170', al); ring(c, T.x, T.y, 18 + eOut(seg(a, 0.25, 0.8)) * 46, '255,240,170', al, 3); } // it now hits a small area
  } },
  bless: { life: 1100, self: 1, draw(c, a, P, T, s) { // Blessing: golden wings open behind the caster, feathers fall
    const open = eOut(seg(a, 0, 0.4)), al = 1 - seg(a, 0.6, 1);
    wing(c, P.x - 6, P.y - 40, -1, open, '255,235,160', al * 0.85); wing(c, P.x + 6, P.y - 40, 1, open, '255,235,160', al * 0.85);
    for (let i = 0; i < 8; i++) { const x = P.x + (rnd(s, i) - 0.5) * 90 + Math.sin(a * 6 + i) * 6, y = P.y - 70 + ((a * 70 + i * 10) % 70); c.save(); c.translate(x, y); c.rotate(Math.sin(a * 5 + i)); disc(c, 0, 0, 6, '255,250,220', al, 2); c.restore(); }
    ring(c, P.x, P.y - 74, 10, '255,230,120', al, 2.5, 4);
  } },
  sanctuary: { life: 1300, self: 1, draw(c, a, P, T, s) { // Sanctuary: a holy dome of light with turning runes on the ground
    const p = eOut(seg(a, 0, 0.35)), al = 1 - seg(a, 0.65, 1), R = 120 * p;
    runeCircle(c, P.x, P.y, R, a * 2, '255,230,140', al);
    c.fillStyle = rgba('255,245,200', al * 0.18); c.beginPath(); c.ellipse(P.x, P.y, R, R * 0.9, 0, Math.PI, TAU); c.fill();
    c.strokeStyle = rgba('255,240,180', al * 0.7); c.lineWidth = 2; c.beginPath(); c.ellipse(P.x, P.y, R, R * 0.9, 0, Math.PI, TAU); c.stroke();
    for (let i = 0; i < 8; i++) plus(c, P.x + (rnd(s, i) - 0.5) * R * 1.6, P.y - ((a * 90 + i * 11) % 90), 3.5, '255,250,200', al);
  } },
  smite: { life: 650, draw(c, a, P, T, s) { // Smite: a hammer of light strikes from above
    const fall = eOut(seg(a, 0, 0.3)), hit = seg(a, 0.3, 1), al = 1 - hit;
    const y = T.y - 160 + fall * 130;
    if (hit === 0) { c.fillStyle = rgba('255,240,170', 1); c.fillRect(T.x - 3, y - 50, 6, 44); c.fillRect(T.x - 16, y - 12, 32, 16); }
    else {
      pillar(c, T.x, T.y, 30, 140, '255,240,170', al);
      ring(c, T.x, T.y, 14 + hit * 50, '255,250,210', al, 4);
      rays(c, T.x, T.y - 20, 10, 10, 20 + hit * 40, '255,240,170', al, 0, 2.5);
    }
  } },
  revive: { life: 1500, self: 1, draw(c, a, P, T, s) { // Miracle: a heavenly column, a halo and feathers
    const p = eOut(seg(a, 0, 0.3)), al = 1 - seg(a, 0.65, 1);
    pillar(c, P.x, P.y, 60 * p, 260, '255,250,215', al * 0.8);
    ring(c, P.x, P.y - 90, 22 * p, '255,230,120', al, 4, 7);
    ring(c, P.x, P.y, 40 + a * 120, '255,245,200', al, 3);
    for (let i = 0; i < 10; i++) { const x = P.x + (rnd(s, i) - 0.5) * 120, y = P.y - 150 + ((a * 150 + i * 15) % 150); disc(c, x, y, 5, '255,255,240', al, 2); }
  } },
  verdict: { life: 700, draw(c, a, P, T, s) { // Verdict: a giant golden cross slams into the target
    const p = eOut(seg(a, 0, 0.35)), al = 1 - seg(a, 0.45, 1), x = T.x, y = T.y - 34, sz = 70 - p * 40;
    c.fillStyle = rgba('255,215,90', al); c.fillRect(x - 5, y - sz, 10, sz * 1.8); c.fillRect(x - sz * 0.6, y - sz * 0.45, sz * 1.2, 10);
    if (p >= 1) { glow(c, x, y, 50, '255,230,140', al); ring(c, T.x, T.y, 50 * seg(a, 0.35, 1), '255,220,120', al, 4); }
  } },
  zeal: { life: 1000, self: 1, draw(c, a, P, T, s) { // Zeal: white-gold holy flames and orbiting sparks
    const al = 1 - seg(a, 0.55, 1);
    for (let i = 0; i < 7; i++) { const x = P.x + (i - 3) * 8, h = (22 + rnd(s, i) * 20) * eOut(seg(a, 0, 0.3)); c.fillStyle = rgba('255,245,200', al * 0.7); c.beginPath(); c.moveTo(x - 6, P.y); c.quadraticCurveTo(x, P.y - h * 1.6, x + 6, P.y); c.fill(); }
    for (let i = 0; i < 5; i++) { const an = a * 12 + (i * TAU) / 5; star(c, P.x + Math.cos(an) * 30, P.y - 30 + Math.sin(an) * 10, 4, 4, '255,230,120', al, an); }
  } },
  wrath: { life: 1100, self: 1, draw(c, a, P, T, s) { // Divine Wrath: rays of judgement rain down all around
    const al = 1 - seg(a, 0.7, 1);
    for (let i = 0; i < 10; i++) {
      const st = rnd(s, i) * 0.45, q = seg(a, st, st + 0.3), an = rnd(s, i + 5) * TAU, d = 30 + rnd(s, i + 8) * 90, x = P.x + Math.cos(an) * d, y = P.y + Math.sin(an) * d * 0.5;
      if (q > 0) pillar(c, x, y, 14, 200 * Math.min(1, q * 2), '255,235,150', al * (1 - q * 0.6));
      if (q > 0.5) ring(c, x, y, 8 + q * 16, '255,240,180', al * (1 - q), 2);
    }
    ring(c, P.x, P.y, 120 * eOut(seg(a, 0, 0.4)), '255,230,130', al * 0.6, 3);
  } },
  // ---------------- Assassin
  twinfang: { life: 420, melee: 1, draw(c, a, P, T, s) { // Twin Fang: three fast violet stab lines that cross on the target
    const al = 1 - seg(a, 0.6, 1);
    for (let i = 0; i < 3; i++) {
      const q = eOut(seg(a, i * 0.14, i * 0.14 + 0.22)), an = [-0.5, 0.45, -0.05][i], l = 34 * q;
      c.strokeStyle = rgba(i === 1 ? '255,255,255' : '200,150,255', al * (1 - seg(a, i * 0.14 + 0.22, i * 0.14 + 0.5))); c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(T.x - Math.cos(an) * l, T.y - 24 - Math.sin(an) * l * 0.6); c.lineTo(T.x + Math.cos(an) * l, T.y - 24 + Math.sin(an) * l * 0.6); c.stroke(); c.lineCap = 'butt';
    }
    sparks(c, T.x, T.y - 24, 9, 22 * eOut(a), '220,180,255', al, s, 1.8);
  } },
  flurry: { life: 560, self: 1, melee: 1, draw(c, a, P, T, s) { // Blade Flurry: a ring of daggers spins out around the body
    const al = 1 - seg(a, 0.6, 1), r = 18 + eOut(seg(a, 0, 0.5)) * 42;
    for (let i = 0; i < 8; i++) {
      const an = a * 12 + (i * TAU) / 8, x = P.x + Math.cos(an) * r, y = P.y - 16 + Math.sin(an) * r * 0.45;
      c.save(); c.translate(x, y); c.rotate(an + Math.PI / 2); c.fillStyle = rgba('230,225,255', al);
      c.beginPath(); c.moveTo(0, -8); c.lineTo(2.5, 2); c.lineTo(-2.5, 2); c.closePath(); c.fill(); c.restore();
    }
    crescent(c, P.x, P.y - 16, r, a * 12, a * 12 + 3.6, '150,110,220', al * 0.7, 4);
  } },
  haste: { life: 950, self: 1, draw(c, a, P, T, s) { // Shadow Haste: dark after-images streak behind and purple speed lines rise
    const al = 1 - seg(a, 0.55, 1);
    for (let k = 1; k <= 3; k++) disc(c, P.x - k * 9, P.y - 26, 9 - k, '60,40,90', al * (0.45 - k * 0.1), 18 - k * 2);
    for (let i = 0; i < 10; i++) { const x = P.x + (rnd(s, i) - 0.5) * 50, y = P.y - ((a * 120 + rnd(s, i + 3) * 70) % 70); c.strokeStyle = rgba('190,140,255', al * 0.8); c.lineWidth = 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 14); c.stroke(); }
    ring(c, P.x, P.y, 26 + a * 20, '170,120,255', al * 0.7, 2.5);
  } },
  venom: { life: 650, melee: 1, draw(c, a, P, T, s) { // Venom Blade: five green slashes and a cloud of poison bubbles
    const al = 1 - seg(a, 0.6, 1);
    for (let i = 0; i < 5; i++) { const q = eOut(seg(a, i * 0.08, i * 0.08 + 0.2)); crescent(c, T.x, T.y - 24, 22 + i * 3, -2.6 + i * 1.1, -2.6 + i * 1.1 + q * 1.4, '120,230,90', al, 3); }
    for (let i = 0; i < 9; i++) { const q = seg(a, 0.2 + rnd(s, i) * 0.3, 1); if (q > 0) ring(c, T.x + (rnd(s, i + 4) - 0.5) * 34, T.y - 14 - q * 34, 2.5 + rnd(s, i) * 2.5, '140,255,110', al * (1 - q), 1.4, 2.5 + rnd(s, i) * 2.5); }
    glow(c, T.x, T.y - 18, 26, '110,220,80', al * 0.35);
  } },
  smoke: { life: 1100, self: 1, draw(c, a, P, T, s) { // Smoke Bomb: a flash, then grey-violet smoke billows outward
    if (a < 0.15) glow(c, P.x, P.y - 10, 40, '255,240,220', 1 - a / 0.15);
    const al = 1 - seg(a, 0.5, 1);
    for (let i = 0; i < 14; i++) {
      const an = rnd(s, i) * TAU, d = eOut(seg(a, 0, 0.6)) * (40 + rnd(s, i + 2) * 60), r = 12 + eOut(a) * 16 * rnd(s, i + 7);
      disc(c, P.x + Math.cos(an) * d, P.y - 8 + Math.sin(an) * d * 0.45 - a * 10, r, i % 3 ? '120,110,140' : '150,130,180', al * 0.55, r * 0.75);
    }
  } },
  lotus: { life: 1000, self: 1, draw(c, a, P, T, s) { // Death Lotus: a blooming lotus of red blades, then a burst of petals
    const p = eOut(seg(a, 0, 0.45)), al = 1 - seg(a, 0.6, 1);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 8; i++) {
      const an = (i * TAU) / 8 + k * 0.4 + a * 3 * (k ? -1 : 1), l = (40 + k * 30) * p;
      c.save(); c.translate(P.x, P.y - 6); c.scale(1, 0.5); c.rotate(an); c.fillStyle = rgba(k ? '255,90,120' : '200,30,70', al * 0.8);
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.5, -10, l, 0); c.quadraticCurveTo(l * 0.5, 10, 0, 0); c.fill(); c.restore();
    }
    if (a > 0.4) sparks(c, P.x, P.y - 20, 16, 120 * seg(a, 0.4, 1), '255,120,150', al, s, 2.4);
  } },
  backstab: { life: 620, melee: 1, draw(c, a, P, T, s) { // Backstab: the caster blinks behind and a single red thrust pierces through
    const p = eOut(seg(a, 0, 0.35)), al = 1 - seg(a, 0.45, 1);
    disc(c, T.x + 22, T.y - 24, 10 * (1 - p), '60,30,80', al * 0.6, 20 * (1 - p));
    c.strokeStyle = rgba('255,60,80', al); c.lineWidth = 5 * (1 - a * 0.5); c.lineCap = 'round';
    c.beginPath(); c.moveTo(T.x + 30, T.y - 24); c.lineTo(T.x + 30 - 70 * p, T.y - 24); c.stroke(); c.lineCap = 'butt';
    rays(c, T.x, T.y - 24, 6, 6, 10 + p * 26, '255,200,200', al, a * 3, 2);
  } },
  bloodlust: { life: 1000, self: 1, draw(c, a, P, T, s) { // Bloodlust: glowing red eyes and a dark crimson aura
    const al = 1 - seg(a, 0.55, 1);
    glow(c, P.x, P.y - 30, 46, '160,0,30', al * 0.45);
    for (let i = 0; i < 12; i++) { const an = rnd(s, i) * TAU, d = 18 + ((a * 60 + rnd(s, i + 1) * 30) % 30); disc(c, P.x + Math.cos(an) * d, P.y - 30 + Math.sin(an) * d * 0.7, 2.2, '255,40,70', al, 2.2); }
    if (a < 0.6) { disc(c, P.x - 3, P.y - 38, 2.2, '255,60,60', 1 - a / 0.6, 1.2); disc(c, P.x + 3, P.y - 38, 2.2, '255,60,60', 1 - a / 0.6, 1.2); }
  } },
  execute: { life: 800, melee: 1, draw(c, a, P, T, s) { // Execution: three heavy black-red slashes and a skull mark
    const al = 1 - seg(a, 0.6, 1);
    for (let i = 0; i < 3; i++) { const q = eOut(seg(a, i * 0.12, i * 0.12 + 0.25)); crescent(c, T.x, T.y - 26, 30 + i * 4, -2.8 + i * 1.6, -2.8 + i * 1.6 + q * 2.6, i === 2 ? '255,255,255' : '180,20,40', al, 5); }
    if (a > 0.35) { const q = seg(a, 0.35, 1); disc(c, T.x, T.y - 62 - q * 10, 7, '240,230,230', al, 7); disc(c, T.x - 2.5, T.y - 63 - q * 10, 1.6, '40,0,10', al, 1.8); disc(c, T.x + 2.5, T.y - 63 - q * 10, 1.6, '40,0,10', al, 1.8); }
  } },
};
// a melee skill cuts the air: show the move's own swing at arm's length
export const MELEE_SKILLS = new Set(Object.keys(SKILL_FX).filter((k) => SKILL_FX[k].melee));
