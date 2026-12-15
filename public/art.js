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
  bash: '💥', warcry: '📯', judgement: '⚖️', pierce: '🎯', snare: '🕸️', starfall: '🌠',
  chain: '⚡', focus: '🔮', nova: '💫', sanctuary: '⛪', smite: '🔆', revive: '🕊️',
  doll: '🎭', link: '💞',
};
// weapon blade/tip colour by tier (0 = bare hands, 1 starter, 2 steel, 3 crystal)
const TIER_COL = ['#cfcfcf', '#c8a070', '#e8eef5', '#c89aff', '#5ad8e8', '#ff7a5a'];
const ARMOR_COL = [null, null, '#9a6a44', '#8fb8ff', '#5ad8e8', '#ff9a5a'];
const CAPE_COL = [null, null, '#3a5ab0', '#d8a030'];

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
  // cape for advanced / master jobs
  if (o.tier >= 2) {
    const sway = Math.sin(t * 3) * 1.5 + (o.moving ? 3 : 0);
    ctx.fillStyle = CAPE_COL[o.tier];
    ctx.beginPath(); ctx.moveTo(-7, -24); ctx.lineTo(5, -24); ctx.lineTo(-4 - sway, -2); ctx.lineTo(-14 - sway, -4); ctx.closePath(); ctx.fill();
    if (o.tier >= 3) { ctx.fillStyle = '#fff4c0'; ctx.fillRect(-13 - sway, -5, 10, 1.5); }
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
    ctx.fillStyle = ARMOR_COL[Math.min(5, o.armor)];
    ellipse(ctx, -7, -22, 4.5, 3, ctx.fillStyle); ellipse(ctx, 7, -22, 4.5, 3, ctx.fillStyle);
  }
  // weapon
  ctx.save();
  ctx.translate(9, -14);
  if (o.job === 'swordsman') {
    ctx.rotate(-0.5 + (o.swing || 0));
    ctx.fillStyle = TIER_COL[o.weapon || 0]; ctx.fillRect(-1.5, -20 - (o.weapon >= 3 ? 4 : 0), 3, 18 + (o.weapon >= 3 ? 4 : 0));
    if (o.weapon >= 4) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(-0.5, -22, 1, 16); }
    ctx.fillStyle = '#b08030'; ctx.fillRect(-4, -3, 8, 3);
  } else if (o.job === 'archer') {
    ctx.strokeStyle = o.weapon >= 3 ? TIER_COL[o.weapon] : o.weapon === 2 ? '#5a3a1a' : '#8a5a2a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, -4, 11, -1.3, 1.3); ctx.stroke();
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(2.9, -14.6); ctx.lineTo(2.9, 6.6); ctx.stroke();
  } else if (o.job === 'mage') {
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-1.5, -22, 3, 28);
    ellipse(ctx, 0, -24, 4 + (o.weapon || 0) * 0.6, 4 + (o.weapon || 0) * 0.6, o.weapon >= 3 ? TIER_COL[o.weapon] : o.weapon === 2 ? '#5ad0ff' : '#ff8a3d'); ellipse(ctx, -1, -25, 1.5, 1.5, '#fff');
  } else {
    ctx.fillStyle = '#d9a836'; ctx.fillRect(-1.5, -16, 3, 20);
    ellipse(ctx, 0, -18, 5, 5, o.weapon >= 3 ? TIER_COL[o.weapon] : '#ffe9a0'); ctx.fillStyle = '#d9a836'; ctx.fillRect(-0.8, -22, 1.6, 8); ctx.fillRect(-4, -18.8, 8, 1.6);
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
  if (o.cos) drawHat(ctx, o.cos, t);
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
  } else if (k === 'gelatus') { // King Gelatus: boss of the first field
    const sq = Math.sin(t * 3) * 0.07;
    ctx.scale(1 + sq, 1 - sq);
    const glow = ctx.createRadialGradient(0, -12, 2, 0, -12, 26);
    glow.addColorStop(0, 'rgba(255,150,220,.4)'); glow.addColorStop(1, 'rgba(255,150,220,0)');
    ctx.fillStyle = glow; ctx.fillRect(-28, -40, 56, 44);
    ctx.fillStyle = 'rgba(236,120,200,.92)';
    ctx.beginPath(); ctx.moveTo(-15, 0); ctx.quadraticCurveTo(-16, -24, 0, -24); ctx.quadraticCurveTo(16, -24, 15, 0); ctx.closePath(); ctx.fill();
    ellipse(ctx, -5, -17, 3.4, 2.2, 'rgba(255,255,255,.7)');
    ellipse(ctx, 3, -11, 1.7, 2.6, '#301'); ellipse(ctx, 9, -11, 1.7, 2.6, '#301');
    ctx.strokeStyle = '#301'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(1, -15.5); ctx.lineTo(5, -14.5); ctx.moveTo(11, -15.5); ctx.lineTo(7, -14.5); ctx.stroke();
    ctx.fillStyle = '#ffd34d'; // crown
    ctx.beginPath(); ctx.moveTo(-8, -22); ctx.lineTo(-9, -32); ctx.lineTo(-4, -27); ctx.lineTo(0, -34); ctx.lineTo(4, -27); ctx.lineTo(9, -32); ctx.lineTo(8, -22); ctx.closePath(); ctx.fill();
    ellipse(ctx, 0, -26, 1.6, 1.6, '#e33'); ellipse(ctx, -6, -25, 1.1, 1.1, '#3ae'); ellipse(ctx, 6, -25, 1.1, 1.1, '#3ae');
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
  } else if (!drawMoreMob(ctx, k, t)) {
    ellipse(ctx, 0, -10, 12, 10, '#aaa');
  }
  ctx.restore();
}

// ------------------------------------------------------------------ Kin companions
export function drawKin(ctx, x, y, type, t, dir = 1, evo = false) {
  ctx.save();
  ellipse(ctx, x, y, 8, 3, 'rgba(0,0,0,.22)');
  if (evo) drawKinEvo(ctx, x, y, t);
  ctx.translate(x, y);
  ctx.scale(dir * (evo ? 1.3 : 1), evo ? 1.3 : 1);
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
const GROUND_COL = { 0: ['#79c25a', '#73bb55', '#80c860'], 1: ['#cfa872', '#c8a06a'], 2: ['#4fa3e0', '#58aae4'], 3: ['#bdb8cc', '#b4afc4'], 4: ['#79c25a', '#80c860'], 5: ['#5d5675', '#57506e', '#625b7a'], 6: ['#120e1c', '#140f20'],
  7: ['#e4d29a', '#dccb92', '#e8d8a4'], 8: ['#7a5236', '#6e4a30'], 9: ['#8cc8f4', '#94ccf6'], 10: ['#eef4fa', '#e4ecf6', '#f4f8fc'] };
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
    if (t === 8) for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(40,20,10,.35)'; g.fillRect(px - 14 + i * 9, py + 10 + i * 4, 10, 1.5); }
    if (t === 9 && rnd() < 0.2) { g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(px, py + 16, 12, 4, 0, 0, Math.PI * 2); g.fill(); }
    if (t === 7 && rnd() < 0.3) { g.fillStyle = 'rgba(160,130,80,.35)'; g.fillRect(px - 6 + rnd() * 12, py + 12 + rnd() * 8, 2, 2); }
  }
  // fountain rim in town
  return { canvas: c, offX };
}
export function prerenderMini(map) {
  const c = document.createElement('canvas'); c.width = map.w; c.height = map.h;
  const g = c.getContext('2d');
  const col = { 0: '#79c25a', 1: '#cfa872', 2: '#4fa3e0', 3: '#bdb8cc', 4: '#79c25a', 5: '#5d5675', 6: '#120e1c', 7: '#e4d29a', 8: '#7a5236', 9: 'rgba(0,0,0,0)', 10: '#eef4fa' };
  const ocol = { 1: '#2f7d3a', 2: '#8c8a9a', 3: '#c4604a', 5: '#b89aff', 6: '#e08a3a', 7: '#f0f4ff', 8: '#ffe866', 9: '#ffe866', 10: '#9aa8a0' };
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    g.fillStyle = ocol[map.obj[y][x]] || col[map.ground[y][x]];
    g.fillRect(x, y, 1, 1);
  }
  for (const p of map.portals) { g.fillStyle = '#a0dcff'; g.fillRect(p.x, p.y, 1, 1); }
  return c;
}

// ------------------------------------------------------------------ cosmetics (drawn in character space)
function drawHat(ctx, id, t) {
  if (id === 'cat_ears') {
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#3a2a3a';
      ctx.beginPath(); ctx.moveTo(sx * 4, -46); ctx.lineTo(sx * 12, -58); ctx.lineTo(sx * 13, -43); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffb0c8';
      ctx.beginPath(); ctx.moveTo(sx * 6, -46); ctx.lineTo(sx * 11.5, -54); ctx.lineTo(sx * 11.5, -45); ctx.closePath(); ctx.fill();
    }
  } else if (id === 'flower_crown') {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      ellipse(ctx, Math.cos(a) * 13, -42 + Math.sin(a) * 5, 3, 3, ['#ffef7a', '#ff9ac8', '#ffffff', '#b8a0ff'][i % 4]);
    }
    ctx.strokeStyle = '#4a9a3a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, -42, 13, 5, 0, Math.PI, 0); ctx.stroke();
  } else if (id === 'lantern_hat') {
    ctx.fillStyle = '#d03a3a'; ctx.beginPath(); ctx.ellipse(0, -54, 9, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0c040'; ctx.fillRect(-6, -63, 12, 3); ctx.fillRect(-6, -47, 12, 3);
    ctx.fillStyle = `rgba(255,220,120,${0.5 + Math.sin(t * 4) * 0.3})`; ellipse(ctx, 0, -54, 4, 5, ctx.fillStyle);
    ctx.strokeStyle = '#f0c040'; ctx.beginPath(); ctx.moveTo(0, -63); ctx.lineTo(0, -68); ctx.stroke();
  } else if (id === 'star_crown') {
    ctx.fillStyle = '#ffd84a';
    ctx.beginPath(); ctx.moveTo(-11, -44); ctx.lineTo(-11, -54); ctx.lineTo(-5, -49); ctx.lineTo(0, -58); ctx.lineTo(5, -49); ctx.lineTo(11, -54); ctx.lineTo(11, -44); ctx.closePath(); ctx.fill();
    ellipse(ctx, 0, -48, 2.2, 2.2, '#5ad8e8'); ellipse(ctx, -7, -47, 1.5, 1.5, '#ff7a9a'); ellipse(ctx, 7, -47, 1.5, 1.5, '#ff7a9a');
    ctx.fillStyle = `rgba(255,255,255,${0.5 + Math.sin(t * 5) * 0.5})`; ctx.fillRect(-0.5, -62, 1, 4);
  }
}

// ------------------------------------------------------------------ monsters added in later phases
const MORE_MOBS = {
  lantern_wisp(ctx, t) {
    const fl = Math.sin(t * 3) * 4;
    ctx.translate(0, -24 + fl);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 22);
    g.addColorStop(0, 'rgba(255,200,100,.7)'); g.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = g; ctx.fillRect(-22, -22, 44, 44);
    ctx.fillStyle = '#e04a3a'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f0c040'; ctx.fillRect(-6, -12, 12, 3); ctx.fillRect(-6, 9, 12, 3);
    ellipse(ctx, -3, -1, 1.5, 2, '#3a1a1a'); ellipse(ctx, 3, -1, 1.5, 2, '#3a1a1a');
    ctx.fillStyle = '#f0c040'; ctx.fillRect(-0.7, 12, 1.4, 6 + Math.sin(t * 6) * 2);
  },
  ruin_crab(ctx, t) {
    const w = Math.sin(t * 6) * 0.2;
    ctx.fillStyle = '#c0503a';
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { ctx.fillRect(s * (6 + i * 3), -4, s * 6, 2); }
    ellipse(ctx, 0, -9, 15, 9, '#d8643f');
    ellipse(ctx, -2, -12, 8, 4, '#e88a5a');
    for (const s of [-1, 1]) {
      ctx.save(); ctx.translate(s * 14, -14); ctx.rotate(s * w);
      ellipse(ctx, 0, -4, 6, 5, '#d8643f'); ctx.fillStyle = '#7a2a1a'; ctx.fillRect(-1, -8, 2, 5); ctx.restore();
    }
    ellipse(ctx, -3, -19, 2, 2, '#fff'); ellipse(ctx, 3, -19, 2, 2, '#fff'); ellipse(ctx, -3, -19, 1, 1, '#000'); ellipse(ctx, 3, -19, 1, 1, '#000');
  },
  drowned_knight(ctx, t) {
    const b = Math.sin(t * 3) * 1;
    ctx.translate(0, b);
    ctx.fillStyle = '#3a5a6a'; ctx.fillRect(-8, -10, 6, 10); ctx.fillRect(2, -10, 6, 10);
    ctx.fillStyle = '#4a7080'; ctx.beginPath(); ctx.moveTo(-11, -8); ctx.lineTo(11, -8); ctx.lineTo(9, -30); ctx.lineTo(-9, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5ad8c8'; ctx.globalAlpha = 0.6; ctx.fillRect(-9, -22, 18, 2); ctx.globalAlpha = 1;
    ellipse(ctx, 0, -38, 9, 9, '#5a8090');
    ctx.fillStyle = '#1a2a30'; ctx.fillRect(-6, -40, 12, 3);
    ellipse(ctx, -3, -39, 1.4, 1, '#7affe8'); ellipse(ctx, 3, -39, 1.4, 1, '#7affe8');
    ctx.fillStyle = '#9ab0b8'; ctx.fillRect(10, -40, 3, 32); ctx.fillStyle = '#6a5030'; ctx.fillRect(7, -12, 9, 3);
    ctx.fillStyle = '#3a6a5a'; ctx.beginPath(); ctx.moveTo(-9, -46); ctx.lineTo(-5, -52); ctx.lineTo(-3, -46); ctx.fill();
  },
  tidecaller(ctx, t) {
    const b = Math.sin(t * 2) * 2;
    ctx.translate(0, b);
    const g = ctx.createRadialGradient(0, -28, 2, 0, -28, 40);
    g.addColorStop(0, 'rgba(90,220,230,.45)'); g.addColorStop(1, 'rgba(90,220,230,0)');
    ctx.fillStyle = g; ctx.fillRect(-40, -70, 80, 80);
    ctx.fillStyle = '#2a7a8a';
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 5, -8); ctx.quadraticCurveTo(i * 9 + Math.sin(t * 4 + i) * 4, 0, i * 11, 2); ctx.lineTo(i * 5 + 3, -8); ctx.fill(); }
    ctx.fillStyle = '#3aa0b0'; ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(14, -6); ctx.lineTo(10, -36); ctx.lineTo(-10, -36); ctx.closePath(); ctx.fill();
    ellipse(ctx, 0, -44, 11, 10, '#4ab8c8');
    ctx.fillStyle = '#f0e0a0';
    for (const cx of [-7, 0, 7]) { ctx.beginPath(); ctx.moveTo(cx - 3, -52); ctx.lineTo(cx, -62); ctx.lineTo(cx + 3, -52); ctx.fill(); }
    ellipse(ctx, -4, -45, 2, 2, '#fff'); ellipse(ctx, 4, -45, 2, 2, '#fff');
    ctx.fillStyle = '#d8c070'; ctx.fillRect(15, -50, 3, 46); ellipse(ctx, 16.5, -52, 4, 4, '#bff8ff');
  },
  star_sprite(ctx, t) {
    const fl = Math.sin(t * 4) * 4;
    ctx.translate(0, -26 + fl);
    ctx.rotate(Math.sin(t * 2) * 0.2);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 18);
    g.addColorStop(0, 'rgba(255,250,180,.8)'); g.addColorStop(1, 'rgba(255,250,180,0)');
    ctx.fillStyle = g; ctx.fillRect(-18, -18, 36, 36);
    ctx.fillStyle = '#ffe866';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 5 : 12, a = (i / 10) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
    ellipse(ctx, -2.5, 0, 1.2, 1.6, '#5a4a20'); ellipse(ctx, 2.5, 0, 1.2, 1.6, '#5a4a20');
  },
  cliff_golem(ctx, t) {
    const b = Math.abs(Math.sin(t * 2)) * 1.5;
    ctx.translate(0, -b);
    ctx.fillStyle = '#6a6458'; ctx.fillRect(-12, -10, 9, 10); ctx.fillRect(3, -10, 9, 10);
    ctx.fillStyle = '#8a8270'; ctx.beginPath(); ctx.moveTo(-17, -8); ctx.lineTo(17, -8); ctx.lineTo(14, -36); ctx.lineTo(-14, -36); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6a8a4a'; ctx.fillRect(-14, -38, 28, 4);
    ctx.fillStyle = '#7a7262'; ctx.fillRect(-24, -34, 8, 22); ctx.fillRect(16, -34, 8, 22);
    ellipse(ctx, 0, -42, 9, 7, '#9a927e');
    ellipse(ctx, -3, -42, 1.8, 1.8, '#ffe866'); ellipse(ctx, 4, -42, 1.8, 1.8, '#ffe866');
    ctx.fillStyle = '#ffe866'; ctx.globalAlpha = 0.6 + Math.sin(t * 3) * 0.3; ctx.fillRect(-2, -26, 4, 4); ctx.globalAlpha = 1;
  },
  sky_wyvern(ctx, t) {
    const fly = Math.sin(t * 3) * 4, flap = Math.sin(t * 9) * 0.5;
    ctx.translate(0, -34 + fly);
    ctx.fillStyle = '#4a7ab0';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.rotate(flap * 0.6);
      ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(26, -16); ctx.lineTo(22, -4); ctx.lineTo(28, 2); ctx.lineTo(16, 4); ctx.lineTo(8, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ellipse(ctx, 0, 2, 8, 11, '#5a8ac0');
    ctx.fillStyle = '#5a8ac0'; ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(-4, 20, -12, 22); ctx.lineTo(-2, 12); ctx.fill();
    ellipse(ctx, 7, -8, 6, 5, '#6a9ad0');
    ctx.fillStyle = '#e8e0c0'; ctx.beginPath(); ctx.moveTo(4, -12); ctx.lineTo(2, -19); ctx.lineTo(7, -13); ctx.fill();
    ellipse(ctx, 9, -9, 1.4, 1.4, '#ff5a3a');
  },
  starfall_drake(ctx, t) {
    const b = Math.sin(t * 1.6) * 2, flap = Math.sin(t * 3) * 0.25;
    ctx.translate(0, b);
    const g = ctx.createRadialGradient(0, -30, 2, 0, -30, 46);
    g.addColorStop(0, 'rgba(255,200,90,.4)'); g.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = g; ctx.fillRect(-46, -80, 92, 90);
    ctx.fillStyle = '#3a2a5a';
    for (const s of [-1, 1]) {
      ctx.save(); ctx.scale(s, 1); ctx.translate(4, -30); ctx.rotate(flap - 0.2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, -24); ctx.lineTo(26, -8); ctx.lineTo(34, -2); ctx.lineTo(20, 4); ctx.lineTo(10, 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,120,.8)'; ellipse(ctx, 22, -10, 1.5, 1.5, ctx.fillStyle); ellipse(ctx, 14, -2, 1.2, 1.2, ctx.fillStyle);
      ctx.fillStyle = '#3a2a5a';
      ctx.restore();
    }
    ctx.fillStyle = '#4a3a7a'; ctx.beginPath(); ctx.moveTo(-4, -8); ctx.quadraticCurveTo(-20, -2, -28, -10); ctx.lineTo(-8, -14); ctx.fill();
    ellipse(ctx, 0, -20, 16, 14, '#4a3a7a');
    ctx.fillStyle = '#4a3a7a'; ctx.fillRect(-10, -8, 6, 8); ctx.fillRect(4, -8, 6, 8);
    ellipse(ctx, 0, -18, 9, 9, '#ffd88a');
    ctx.fillStyle = '#4a3a7a'; ctx.beginPath(); ctx.moveTo(6, -28); ctx.quadraticCurveTo(14, -42, 14, -48); ctx.lineTo(20, -44); ctx.lineTo(12, -26); ctx.fill();
    ellipse(ctx, 18, -48, 8, 6, '#5a4a8a');
    ctx.fillStyle = '#ffe9a0'; ctx.beginPath(); ctx.moveTo(14, -53); ctx.lineTo(10, -62); ctx.lineTo(17, -54); ctx.fill();
    ctx.beginPath(); ctx.moveTo(20, -53); ctx.lineTo(22, -62); ctx.lineTo(23, -52); ctx.fill();
    ellipse(ctx, 21, -49, 1.6, 1.6, '#ff5a3a');
  },
};
export function drawMoreMob(ctx, k, t) {
  const f = MORE_MOBS[k];
  if (f) { f(ctx, t); return true; }
  return false;
}

// ------------------------------------------------------------------ gathering nodes, ruins, furniture, crops, stalls
export function drawNode(ctx, x, y, code, depleted, t) {
  ctx.save();
  if (depleted) ctx.globalAlpha = 0.45;
  if (code === 8) { // herb bush
    ellipse(ctx, x, y, 13, 5, 'rgba(0,0,0,.22)');
    ellipse(ctx, x - 6, y - 8, 9, 8, '#3e8a3a'); ellipse(ctx, x + 6, y - 9, 9, 8, '#4a9a42'); ellipse(ctx, x, y - 14, 9, 8, '#56aa4a');
    if (!depleted) for (const [dx, dy, c] of [[-6, -14, '#ffe866'], [5, -16, '#e8e8ff'], [0, -9, '#ffe866'], [8, -8, '#e8e8ff']]) ellipse(ctx, x + dx, y + dy, 2.3, 2.3, c);
  } else {
    const fleck = { 6: '#e08a3a', 7: '#f0f4ff', 9: '#ffe866' }[code];
    const body = code === 9 ? '#4a4470' : '#8c8a9a';
    ellipse(ctx, x, y + 1, 15, 5, 'rgba(0,0,0,.25)');
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 11, y - 16); ctx.lineTo(x + 1, y - 22); ctx.lineTo(x + 12, y - 13); ctx.lineTo(x + 14, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(code === 9 ? '#4a4470' : '#8c8a9a', 1.2); ctx.beginPath(); ctx.moveTo(x - 11, y - 16); ctx.lineTo(x + 1, y - 22); ctx.lineTo(x + 3, y - 11); ctx.lineTo(x - 6, y - 8); ctx.closePath(); ctx.fill();
    if (!depleted) {
      for (const [dx, dy] of [[-7, -10], [4, -15], [7, -6], [-2, -4]]) {
        ctx.fillStyle = fleck; ctx.beginPath(); ctx.moveTo(x + dx, y + dy - 3); ctx.lineTo(x + dx + 2.5, y + dy); ctx.lineTo(x + dx, y + dy + 3); ctx.lineTo(x + dx - 2.5, y + dy); ctx.fill();
      }
      if (code === 9 || code === 7) {
        const a = 0.4 + Math.sin(t * 3 + x) * 0.3;
        ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(x + 3, y - 20, 1.5, 5); ctx.fillRect(x + 1.25, y - 18.25, 5, 1.5);
      }
    }
  }
  ctx.restore();
}
export function drawPillar(ctx, x, y) {
  ellipse(ctx, x, y, 12, 5, 'rgba(0,0,0,.3)');
  ctx.fillStyle = '#9aa8a0'; ctx.fillRect(x - 8, y - 46, 16, 46);
  ctx.fillStyle = '#b8c4bc'; ctx.fillRect(x - 8, y - 46, 5, 46);
  ctx.fillStyle = '#c8d4cc'; ctx.fillRect(x - 11, y - 52, 22, 7);
  ctx.fillStyle = '#5a9a7a'; ctx.globalAlpha = 0.6; ctx.fillRect(x - 8, y - 18, 16, 3); ctx.fillRect(x + 2, y - 34, 6, 3); ctx.globalAlpha = 1;
}
export function drawFurn(ctx, x, y, code, t) {
  ellipse(ctx, x, y, 12, 4.5, 'rgba(0,0,0,.22)');
  if (code === 20) { // chair
    ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 8, y - 10, 16, 4); ctx.fillRect(x - 8, y - 6, 2, 6); ctx.fillRect(x + 6, y - 6, 2, 6);
    ctx.fillStyle = '#b07a44'; ctx.fillRect(x - 8, y - 26, 16, 16);
    ctx.fillStyle = '#d04a5a'; ctx.fillRect(x - 7, y - 12, 14, 2);
  } else if (code === 21) { // round table
    ctx.fillStyle = '#7a5230'; ctx.fillRect(x - 2, y - 14, 4, 14);
    ellipse(ctx, x, y - 15, 15, 7, '#a8743e'); ellipse(ctx, x, y - 16, 13, 5.5, '#c08a4e');
    ellipse(ctx, x + 4, y - 18, 3, 2, '#fff'); ellipse(ctx, x + 4, y - 19, 2, 1, '#8a5a3a');
  } else if (code === 22) { // flower pot
    ctx.fillStyle = '#c0603a'; ctx.beginPath(); ctx.moveTo(x - 7, y - 12); ctx.lineTo(x + 7, y - 12); ctx.lineTo(x + 5, y); ctx.lineTo(x - 5, y); ctx.fill();
    ellipse(ctx, x - 4, y - 18, 5, 5, '#4a9a42'); ellipse(ctx, x + 4, y - 19, 5, 5, '#56aa4a'); ellipse(ctx, x, y - 24, 5, 5, '#4a9a42');
    for (const [dx, dy] of [[-4, -20], [4, -22], [0, -27]]) ellipse(ctx, x + dx, y + dy, 2.5, 2.5, '#ff9ac8');
  } else if (code === 23 || code === 27) { // lanterns
    const col = code === 27 ? '170,140,255' : '255,220,140';
    ctx.fillStyle = '#3a3a4a'; ctx.fillRect(x - 1.5, y - 30, 3, 30);
    const g = ctx.createRadialGradient(x, y - 34, 1, x, y - 34, 22);
    g.addColorStop(0, `rgba(${col},${0.7 + Math.sin(t * 3) * 0.15})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - 22, y - 56, 44, 44);
    if (code === 27) { ctx.fillStyle = '#b89aff'; ctx.beginPath(); ctx.moveTo(x, y - 44); ctx.lineTo(x + 6, y - 34); ctx.lineTo(x, y - 26); ctx.lineTo(x - 6, y - 34); ctx.fill(); } else { ctx.fillStyle = '#ffe9a0'; ctx.fillRect(x - 5, y - 40, 10, 10); ctx.fillStyle = '#3a3a4a'; ctx.fillRect(x - 6, y - 42, 12, 2); }
  } else if (code === 24) { // bed
    ctx.fillStyle = '#8a5a3a'; ctx.beginPath(); ctx.moveTo(x - 20, y - 4); ctx.lineTo(x, y + 6); ctx.lineTo(x + 20, y - 4); ctx.lineTo(x, y - 14); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7aa0e0'; ctx.beginPath(); ctx.moveTo(x - 18, y - 10); ctx.lineTo(x, y); ctx.lineTo(x + 16, y - 9); ctx.lineTo(x - 2, y - 19); ctx.closePath(); ctx.fill();
    ellipse(ctx, x + 9, y - 14, 6, 3.5, '#fff');
    ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x + 14, y - 24, 5, 18);
  } else if (code === 25) { // bookshelf
    ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x - 12, y - 40, 24, 40);
    const cols = ['#c04a4a', '#4a7ac0', '#5aa04a', '#e0b040', '#9a5ac0'];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { ctx.fillStyle = cols[(i + r) % 5]; ctx.fillRect(x - 10 + i * 4, y - 37 + r * 12, 3, 9); }
  } else if (code === 26) { // rug (walkable, drawn flat)
    ctx.fillStyle = '#9a5ac0'; ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x, y - 13); ctx.lineTo(x + 26, y); ctx.lineTo(x, y + 13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffd36b'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 18, y); ctx.lineTo(x, y - 9); ctx.lineTo(x + 18, y); ctx.lineTo(x, y + 9); ctx.closePath(); ctx.stroke();
  }
}
export function drawCrop(ctx, x, y, ripe, t) {
  ellipse(ctx, x, y, 9, 3.5, 'rgba(60,30,10,.35)');
  const sw = Math.sin(t * 2 + x) * 1.5;
  ctx.strokeStyle = '#4a9a3a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sw, y - 8, x + sw, ripe ? -20 + y : -10 + y); ctx.stroke();
  ellipse(ctx, x - 4 + sw, y - (ripe ? 12 : 7), 4, 2, '#5cb84a'); ellipse(ctx, x + 4 + sw, y - (ripe ? 15 : 8), 4, 2, '#5cb84a');
  if (ripe) { ellipse(ctx, x + sw, y - 22, 4.5, 4.5, '#ffe866'); ellipse(ctx, x + sw, y - 22, 2, 2, '#ff9a3a'); }
}
export function drawStall(ctx, x, y, t) {
  ellipse(ctx, x, y, 20, 7, 'rgba(0,0,0,.25)');
  ctx.fillStyle = '#9a6a3a'; ctx.fillRect(x - 18, y - 14, 36, 14);
  ctx.fillStyle = '#b8844a'; ctx.fillRect(x - 18, y - 16, 36, 3);
  ctx.fillStyle = '#7a4e2c'; ctx.fillRect(x - 17, y - 44, 3, 30); ctx.fillRect(x + 14, y - 44, 3, 30);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#e04a5a'; ctx.fillRect(x - 20 + i * 7, y - 48, 7, 8); }
  // the puppet shopkeeper
  const b = Math.sin(t * 3) * 1.5;
  ellipse(ctx, x, y - 26 + b, 6, 6, '#ffdcc0');
  ctx.fillStyle = '#d04a8a'; ctx.fillRect(x - 5, y - 20 + b, 10, 6);
  ellipse(ctx, x - 2, y - 27 + b, 1, 1.4, '#222'); ellipse(ctx, x + 2, y - 27 + b, 1, 1.4, '#222');
  ctx.fillStyle = '#ffd36b'; ctx.fillRect(x - 7, y - 33 + b, 14, 3);
  for (const [dx, c] of [[-11, '#ff9ac8'], [-4, '#7ad0ff'], [9, '#ffe866']]) ellipse(ctx, x + dx, y - 18, 2.5, 2.5, c);
}
export function drawKinEvo(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + (i * Math.PI * 2) / 3;
    ellipse(ctx, x + Math.cos(a) * 12, y - 16 + Math.sin(a) * 4, 1.6, 1.6, '#ffe866');
  }
}
