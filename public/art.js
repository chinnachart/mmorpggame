// Procedural art: characters, monsters, Kin, world objects and ground.
// Replace these functions with sprite drawing once real art exists.
export const TW = 64, TH = 32;
export const iso = (x, y) => ({ x: (x - y) * TW / 2, y: (x + y) * TH / 2 });

// ------------------------------------------------------------------ looks
export const RACE_LOOK = {
  human:    { skin: '#ffdcc0', hair: '#7a4a2a', label: 'Human',    info: 'Balanced in everything.' },
  sylvan:   { skin: '#fff0dc', hair: '#a8e07a', label: 'Sylvan',   info: 'Winged folk of light. More MP, faster attacks.' },
  nocturne: { skin: '#eedaf4', hair: '#4a3270', label: 'Nocturne', info: 'Horned folk of dusk. Stronger attacks, less defence.' },
  automa:   { skin: '#d4dde6', hair: '#4fd0dc', label: 'Automa',   info: 'Clockwork people. Sturdy but a little slow.' },
};
export const JOB_LOOK = {
  swordsman: { body: '#c8463f', trim: '#f3c86b', label: 'Swordsman', icon: '⚔️', info: 'Melee fighter with high HP. Skill: Power Slash.' },
  archer:    { body: '#4f9a4a', trim: '#d9b27a', label: 'Archer',    icon: '🏹', info: 'Long range attacker. Skill: Double Shot.' },
  mage:      { body: '#4a5bc0', trim: '#ffd36b', label: 'Mage',      icon: '🔥', info: 'Fragile, huge damage. Skill: Fireball (area).' },
  cleric:    { body: '#f2ead2', trim: '#d9a836', label: 'Cleric',    icon: '✨', info: 'Support caster. Skill: Bless Heal (heals you and allies).' },
};
export const SKILL_ICON = {
  slash: '⚔️', whirl: '🌀', guard: '🛡️', double: '🏹', rain: '🌧️', swift: '💨',
  fireball: '🔥', frost: '❄️', meteor: '☄️', heal: '✨', holy: '🌟', bless: '🙏',
};
// weapon blade/tip colour by tier (0 = bare hands, 1 starter, 2 steel, 3 crystal)
const TIER_COL = ['#cfcfcf', '#c8a070', '#e8eef5', '#c89aff'];

export function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
export function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}

// Chibi character, feet at (x, y).
export function drawChar(ctx, x, y, o, t) {
  const race = RACE_LOOK[o.race] || RACE_LOOK.human;
  const job = JOB_LOOK[o.job] || JOB_LOOK.swordsman;
  const skin = race.skin, hair = o.hair || race.hair, body = o.body || job.body, trim = job.trim;
  const dir = o.dir || 1;
  const bob = o.moving ? Math.abs(Math.sin(t * 12)) * 2 : Math.sin(t * 2.5) * 0.6;
  const leg = o.moving ? Math.sin(t * 12) * 3 : 0;
  ellipse(ctx, x, y, 13, 5, 'rgba(0,0,0,.25)');
  if (o.aura) {
    ctx.strokeStyle = `rgba(185,162,255,${0.5 + Math.sin(t * 5) * 0.3})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y, 17, 7, 0, 0, Math.PI * 2); ctx.stroke();
  }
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
  if (o.armor >= 2) { // shoulder pads / collar for better armour
    ctx.fillStyle = o.armor >= 3 ? '#8fb8ff' : '#9a6a44';
    ellipse(ctx, -7, -22, 4.5, 3, ctx.fillStyle); ellipse(ctx, 7, -22, 4.5, 3, ctx.fillStyle);
  }
  // weapon
  ctx.save();
  ctx.translate(9, -14);
  if (o.job === 'swordsman') {
    ctx.rotate(-0.5 + (o.swing || 0));
    ctx.fillStyle = TIER_COL[o.weapon || 0]; ctx.fillRect(-1.5, -20 - (o.weapon >= 3 ? 4 : 0), 3, 18 + (o.weapon >= 3 ? 4 : 0));
    ctx.fillStyle = '#b08030'; ctx.fillRect(-4, -3, 8, 3);
  } else if (o.job === 'archer') {
    ctx.strokeStyle = o.weapon >= 3 ? '#b07aff' : o.weapon === 2 ? '#5a3a1a' : '#8a5a2a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, -4, 11, -1.3, 1.3); ctx.stroke();
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(2.9, -14.6); ctx.lineTo(2.9, 6.6); ctx.stroke();
  } else if (o.job === 'mage') {
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-1.5, -22, 3, 28);
    ellipse(ctx, 0, -24, 4 + (o.weapon || 0) * 0.6, 4 + (o.weapon || 0) * 0.6, o.weapon >= 3 ? '#c89aff' : o.weapon === 2 ? '#5ad0ff' : '#ff8a3d'); ellipse(ctx, -1, -25, 1.5, 1.5, '#fff');
  } else {
    ctx.fillStyle = '#d9a836'; ctx.fillRect(-1.5, -16, 3, 20);
    ellipse(ctx, 0, -18, 5, 5, o.weapon >= 3 ? '#e0c0ff' : '#ffe9a0'); ctx.fillStyle = '#d9a836'; ctx.fillRect(-0.8, -22, 1.6, 8); ctx.fillRect(-4, -18.8, 8, 1.6);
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

export function drawMob(ctx, x, y, k, t, dir, hitT, scale = 1, slowed = false) {
  ctx.save();
  ellipse(ctx, x, y, 12 * scale, 4.5 * scale, 'rgba(0,0,0,.25)');
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (slowed) { ellipse(ctx, 0, -2, 14, 5, 'rgba(150,210,255,.45)'); }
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
  } else if (k === 'duskwing') {
    const fly = Math.sin(t * 4) * 3, flap = Math.sin(t * 18) * 0.6;
    ctx.translate(0, -26 + fly);
    ctx.fillStyle = '#4a3a6a';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.rotate(flap * 0.5);
      ctx.beginPath(); ctx.moveTo(3, 0); ctx.lineTo(20, -10); ctx.lineTo(17, -2); ctx.lineTo(22, 2); ctx.lineTo(14, 4); ctx.lineTo(10, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ellipse(ctx, 0, 0, 7, 8, '#5a4a7a');
    ctx.fillStyle = '#5a4a7a'; ctx.beginPath(); ctx.moveTo(-6, -5); ctx.lineTo(-4, -12); ctx.lineTo(-1, -6); ctx.fill();
    ctx.beginPath(); ctx.moveTo(6, -5); ctx.lineTo(4, -12); ctx.lineTo(1, -6); ctx.fill();
    ellipse(ctx, -2.5, -1, 1.6, 1.6, '#ffcc33'); ellipse(ctx, 2.5, -1, 1.6, 1.6, '#ffcc33');
  } else if (k === 'pebblor') {
    const b = Math.abs(Math.sin(t * 3)) * 1.5;
    ctx.translate(0, -b);
    ctx.fillStyle = '#7d7890';
    ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(-17, -16); ctx.lineTo(-8, -28); ctx.lineTo(8, -28); ctx.lineTo(17, -16); ctx.lineTo(15, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9a96ae'; ctx.beginPath(); ctx.moveTo(-8, -28); ctx.lineTo(8, -28); ctx.lineTo(4, -18); ctx.lineTo(-6, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7fe8ff';
    for (const [cx, cy] of [[-10, -26], [11, -22], [0, -31]]) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 3, cy - 8); ctx.lineTo(cx + 5, cy); ctx.fill(); }
    ellipse(ctx, 4, -16, 2, 2, '#7fe8ff'); ellipse(ctx, 10, -16, 2, 2, '#7fe8ff');
  } else if (k === 'warden') {
    const b = Math.sin(t * 2) * 1.5;
    ctx.translate(0, b);
    const glow = ctx.createRadialGradient(0, -24, 2, 0, -24, 34);
    glow.addColorStop(0, 'rgba(200,140,255,.45)'); glow.addColorStop(1, 'rgba(200,140,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(-36, -60, 72, 70);
    ctx.fillStyle = '#5b4f8a';
    ctx.fillRect(-12, -10, 8, 10); ctx.fillRect(4, -10, 8, 10);
    ctx.beginPath(); ctx.moveTo(-16, -8); ctx.lineTo(16, -8); ctx.lineTo(13, -34); ctx.lineTo(-13, -34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c89aff';
    ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(5, -22); ctx.lineTo(0, -14); ctx.lineTo(-5, -22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a6aa8'; ctx.fillRect(-23, -32, 7, 18); ctx.fillRect(16, -32, 7, 18);
    ctx.fillStyle = '#6a5e98'; ctx.beginPath(); ctx.moveTo(-10, -34); ctx.lineTo(10, -34); ctx.lineTo(7, -46); ctx.lineTo(-7, -46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8b8ff';
    for (const cx of [-9, 0, 9]) { ctx.beginPath(); ctx.moveTo(cx - 3, -45); ctx.lineTo(cx, -58 + Math.abs(cx) * 0.6); ctx.lineTo(cx + 3, -45); ctx.fill(); }
    ellipse(ctx, 3, -40, 1.8, 1.8, '#fff'); ellipse(ctx, 8, -40, 1.8, 1.8, '#fff');
  }
  ctx.restore();
}

// ------------------------------------------------------------------ Kin companions
export function drawKin(ctx, x, y, type, t, dir = 1) {
  ctx.save();
  ellipse(ctx, x, y, 8, 3, 'rgba(0,0,0,.22)');
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  if (type === 'fluffkin') {
    const fl = Math.sin(t * 3) * 2;
    ctx.translate(0, -12 + fl);
    ellipse(ctx, -5, 0, 7, 6, '#fff'); ellipse(ctx, 4, -1, 8, 7, '#fff'); ellipse(ctx, 0, -5, 7, 6, '#fff');
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-3, -9); ctx.lineTo(-1, -15); ctx.lineTo(2, -10); ctx.fill();
    ctx.beginPath(); ctx.moveTo(5, -9); ctx.lineTo(8, -14); ctx.lineTo(9, -8); ctx.fill();
    ellipse(ctx, 3, -3, 1.2, 1.6, '#334'); ellipse(ctx, 7, -3, 1.2, 1.6, '#334');
    ellipse(ctx, 5, 0, 1.6, 0.9, 'rgba(255,140,170,.7)');
  } else if (type === 'emberkit') {
    const b = Math.abs(Math.sin(t * 7)) * 2;
    ctx.translate(0, -b);
    ctx.fillStyle = '#ff7a2a';
    ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(-18, -14, -14, -22); ctx.quadraticCurveTo(-10, -12, -4, -9); ctx.fill();
    ellipse(ctx, -14, -21, 3, 3, '#ffd23a');
    ellipse(ctx, 0, -6, 8, 6, '#ff8a3a');
    ellipse(ctx, 6, -12, 6, 5.5, '#ff8a3a');
    ctx.beginPath(); ctx.moveTo(3, -16); ctx.lineTo(4, -23); ctx.lineTo(7, -17); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -16); ctx.lineTo(11, -22); ctx.lineTo(11, -15); ctx.fill();
    ellipse(ctx, 9, -10, 2.5, 2, '#fff2d0');
    ellipse(ctx, 7, -13, 1, 1.4, '#222');
  } else {
    const sw = Math.sin(t * 2.5) * 0.15;
    ctx.rotate(sw);
    ellipse(ctx, 0, -7, 7, 7, '#8ad66a');
    ellipse(ctx, 2, -8, 1.2, 1.6, '#233'); ellipse(ctx, 5, -8, 1.1, 1.5, '#233');
    ctx.fillStyle = '#5cb84a';
    ctx.beginPath(); ctx.ellipse(-4, -18, 3, 7, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(4, -18, 3, 7, 0.6, 0, Math.PI * 2); ctx.fill();
    ellipse(ctx, 0, -14, 1.5, 3, '#4a9a3a');
    ellipse(ctx, 0, -22, 2.2, 2.2, '#ffd6f0');
  }
  ctx.restore();
}

// ------------------------------------------------------------------ world objects
export function drawCrystal(ctx, x, y, t, s) {
  const glow = ctx.createRadialGradient(x, y - 16, 1, x, y - 16, 30);
  glow.addColorStop(0, `rgba(170,120,255,${0.35 + Math.sin(t * 2 + s) * 0.1})`); glow.addColorStop(1, 'rgba(170,120,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(x - 30, y - 46, 60, 60);
  ellipse(ctx, x, y, 12, 4.5, 'rgba(0,0,0,.3)');
  for (const [dx, h, w, c] of [[-7, 22, 5, '#9a7ae8'], [6, 18, 5, '#b89aff'], [0, 32, 7, '#c8aaff']]) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(x + dx - w, y); ctx.lineTo(x + dx - w * 0.6, y - h * 0.75); ctx.lineTo(x + dx, y - h); ctx.lineTo(x + dx + w * 0.6, y - h * 0.75); ctx.lineTo(x + dx + w, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath(); ctx.moveTo(x + dx - w * 0.6, y - h * 0.75); ctx.lineTo(x + dx, y - h); ctx.lineTo(x + dx, y - 2); ctx.closePath(); ctx.fill();
  }
}
export function drawTree(ctx, x, y, s) {
  ellipse(ctx, x, y, 16, 6, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x - 3.5, y - 22, 7, 22);
  const g = ['#2f7d3a', '#3e9a45', '#55b552'];
  const sw = Math.sin(performance.now() / 900 + s) * 1.2;
  ellipse(ctx, x + sw * 0.5, y - 30, 20, 15, g[0]);
  ellipse(ctx, x + sw, y - 42, 16, 13, g[1]);
  ellipse(ctx, x + sw * 1.4, y - 52, 10, 9, g[2]);
  ellipse(ctx, x - 6 + sw, y - 46, 4, 3, 'rgba(255,255,255,.18)');
}
export function drawRock(ctx, x, y) {
  ellipse(ctx, x, y + 1, 15, 5, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#8c8a9a';
  ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 10, y - 14); ctx.lineTo(x + 2, y - 19); ctx.lineTo(x + 13, y - 10); ctx.lineTo(x + 14, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9a7b8'; ctx.beginPath(); ctx.moveTo(x - 10, y - 14); ctx.lineTo(x + 2, y - 19); ctx.lineTo(x + 4, y - 9); ctx.lineTo(x - 6, y - 6); ctx.closePath(); ctx.fill();
}
export function drawWall(ctx, tx, ty) {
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
export function drawLamp(ctx, x, y, t) {
  ellipse(ctx, x, y, 6, 2.5, 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#3a3a4a'; ctx.fillRect(x - 2, y - 40, 4, 40);
  const g = ctx.createRadialGradient(x, y - 44, 1, x, y - 44, 20);
  g.addColorStop(0, `rgba(255,230,150,${0.8 + Math.sin(t * 3) * 0.1})`); g.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 20, y - 64, 40, 40);
  ellipse(ctx, x, y - 44, 5, 6, '#ffe9a0');
}
export function drawPortal(ctx, x, y, t) {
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
const GROUND_COL = { 0: ['#79c25a', '#73bb55', '#80c860'], 1: ['#cfa872', '#c8a06a'], 2: ['#4fa3e0', '#58aae4'], 3: ['#bdb8cc', '#b4afc4'], 4: ['#79c25a', '#80c860'], 5: ['#5d5675', '#57506e', '#625b7a'], 6: ['#120e1c', '#140f20'] };
export function prerenderGround(map) {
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
    if (t === 5) for (let i = 0; i < 2; i++) { g.fillStyle = 'rgba(30,25,45,.35)'; g.fillRect(px - 12 + rnd() * 24, py + 9 + rnd() * 14, 3, 2); }
    if (t === 6) { g.fillStyle = 'rgba(140,90,220,.12)'; g.fillRect(px - 4, py + 12, 8, 8); }
    if (t === 2) { g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(px - 8, py + 14); g.lineTo(px + 4, py + 14); g.stroke(); }
  }
  // fountain rim in town
  return { canvas: c, offX };
}
export function prerenderMini(map) {
  const c = document.createElement('canvas'); c.width = map.w; c.height = map.h;
  const g = c.getContext('2d');
  const col = { 0: '#79c25a', 1: '#cfa872', 2: '#4fa3e0', 3: '#bdb8cc', 4: '#79c25a', 5: '#5d5675', 6: '#120e1c' };
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    g.fillStyle = map.obj[y][x] === 1 ? '#2f7d3a' : map.obj[y][x] === 3 ? '#c4604a' : map.obj[y][x] === 2 ? '#8c8a9a' : map.obj[y][x] === 5 ? '#b89aff' : col[map.ground[y][x]];
    g.fillRect(x, y, 1, 1);
  }
  for (const p of map.portals) { g.fillStyle = '#a0dcff'; g.fillRect(p.x, p.y, 1, 1); }
  return c;
}
