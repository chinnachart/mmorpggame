// Astral Kin summoning scene: the screen darkens, a meteor falls whose colour tells the best rarity
// (blue R, purple SR, gold SSR, rainbow UR with a shaking screen). Tap the star: a burst of light,
// then the cards. Tap a card to flip it, or open them all; a tidy result list closes the scene.
import { drawKin } from './art.js';
import { pic } from './icons.js';
import { sfx } from './sound.js';

const COL = { R: '#6fb7ff', SR: '#c27bff', SSR: '#ffd24a', UR: 'rainbow' };
const ORDER = { R: 0, SR: 1, SSR: 2, UR: 3 };
const TH = { R: 'ธรรมดา', SR: 'หายาก', SSR: 'หายากมาก', UR: 'ตำนาน' };
const rainbow = (t) => `hsl(${(t * 220) % 360}, 95%, 66%)`;
const colorOf = (g, t) => (g === 'UR' ? rainbow(t) : COL[g]);

let active = null;
export const summonActive = () => !!active;

// res: [{type, g, new?, st, back?}], kins: S.kins, done(): called when the scene closes
export function playSummon(res, kins, done, again) {
  if (active) active.close(true);
  const best = res.reduce((a, r) => (ORDER[r.g] > ORDER[a] ? r.g : a), 'R');
  const root = document.createElement('div');
  root.id = 'summon';
  root.innerHTML = `<canvas class="smsky"></canvas><div class="smhint"></div><div class="smcards"></div>
    <div class="smbar"><button class="small">✨ เปิดทั้งหมด</button><button class="smok primary">ตกลง</button><button class="smagain">🔁 อัญเชิญอีกครั้ง</button></div>
    <button class="smskip">ข้าม ›</button>`;
  document.body.append(root);
  const cv = root.querySelector('.smsky'), ctx = cv.getContext('2d');
  const hint = root.querySelector('.smhint'), cards = root.querySelector('.smcards'), bar = root.querySelector('.smbar');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 0, H = 0;
  const fit = () => { W = window.innerWidth; H = window.innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px'; };
  fit(); window.addEventListener('resize', fit);
  const stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.4 + 0.3, p: Math.random() * 6 }));
  const sparks = [];
  // phases: fall (meteor) → wait (tap the star) → burst → cards
  const S = { phase: 'fall', t0: performance.now(), burstT: 0, shake: 0, flipped: 0 };
  let raf = 0, closed = false;

  function burst(x, y, g, n = 60) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 7;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 1, g, s: Math.random() * 2.5 + 1 });
    }
  }
  function frame(now) {
    if (closed) return;
    const t = (now - S.t0) / 1000, T = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let sx = 0, sy = 0;
    if (S.shake > 0) { sx = (Math.random() - 0.5) * 14 * S.shake; sy = (Math.random() - 0.5) * 14 * S.shake; S.shake = Math.max(0, S.shake - 0.02); }
    ctx.translate(sx, sy);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#05030f'); sky.addColorStop(1, best === 'UR' ? '#1d0b2e' : best === 'SSR' ? '#1c1405' : '#0a0f24');
    ctx.fillStyle = sky; ctx.fillRect(-20, -20, W + 40, H + 40);
    for (const s of stars) { ctx.globalAlpha = 0.4 + Math.sin(T * 2 + s.p) * 0.35; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    const cx = W / 2, cy = H * 0.46;
    if (S.phase === 'fall') { // the meteor streaks from the top corner to the middle
      const k = Math.min(1, t / 1.5), e = 1 - Math.pow(1 - k, 3);
      const x = W * 0.95 + (cx - W * 0.95) * e, y = -40 + (cy + 40) * e;
      const col = colorOf(best, T);
      for (let i = 14; i > 0; i--) { // tail
        const q = i / 14, tx = x + (W * 0.95 - cx) * 0.12 * q * (1 - e * 0.2), ty = y - (cy + 40) * 0.12 * q;
        ctx.globalAlpha = (1 - q) * 0.7; ctx.fillStyle = best === 'UR' ? rainbow(T + q) : col;
        ctx.beginPath(); ctx.arc(tx, ty, 9 * (1 - q) + 2, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1; glowStar(x, y, 16, col);
      if (k >= 1) {
        S.phase = 'wait'; burst(cx, cy, best, 30); sfx('portal');
        if (best === 'UR') { S.shake = 1; sfx('boss'); }
        hint.textContent = '✨ แตะดาวเพื่อเปิด · Tap the star';
      }
    } else if (S.phase === 'wait') {
      const pulse = 1 + Math.sin(T * 5) * 0.12;
      glowStar(cx, cy, 26 * pulse, colorOf(best, T), true);
    } else if (S.phase === 'burst') {
      const k = Math.min(1, (now - S.burstT) / 600);
      ctx.globalAlpha = 1 - k; ctx.fillStyle = best === 'UR' ? rainbow(T) : COL[best];
      ctx.beginPath(); ctx.arc(cx, cy, 30 + k * Math.max(W, H), 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      if (k >= 1) showCards();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; p.x += p.vx; p.y += p.vy; p.vy += 0.06; p.life -= 0.012;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = p.life; ctx.fillStyle = colorOf(p.g, T + i * 0.01);
      ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  }
  function glowStar(x, y, r, col, big) {
    const g = ctx.createRadialGradient(x, y, 1, x, y, r * (big ? 4 : 3));
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * (big ? 4 : 3), 0, 7); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(performance.now() / 900); ctx.fillStyle = '#fff';
    ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, rr = i % 2 ? r * 0.42 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function open() {
    if (S.phase !== 'wait') return;
    S.phase = 'burst'; S.burstT = performance.now(); hint.textContent = '';
    burst(W / 2, H * 0.46, best, 120); sfx(ORDER[best] >= 2 ? 'lvl' : 'hatch');
    setTimeout(() => { if (!closed && S.phase === 'burst') showCards(); }, 1200); // cards appear even if animation frames stall
  }
  const kinCanvases = [];
  function showCards() {
    if (S.phase === 'cards') return;
    S.phase = 'cards';
    root.classList.add('cardsOn');
    hint.textContent = res.length > 1 ? 'แตะการ์ดเพื่อเปิดทีละใบ' : 'แตะการ์ดเพื่อเปิด';
    cards.classList.toggle('one', res.length === 1);
    res.forEach((r, i) => {
      const k = kins[r.type] || { th: r.type, name: r.type };
      const c = document.createElement('div');
      c.className = `smcard g${r.g}`;
      c.style.animationDelay = i * 0.06 + 's';
      c.innerHTML = `<div class="smin"><div class="smback"><span>★</span></div><div class="smfront"><canvas width="120" height="104"></canvas>
        <b>${r.g}</b><i>${k.th || k.name}</i><small>${r.new ? '✨ ใหม่!' : r.back ? `ซ้ำ ★MAX → 💎${r.back}` : `★${r.st}`}</small></div></div>`;
      c.onclick = () => flip(c, r);
      cards.append(c);
      const art = pic('kin', r.type, k.name), cvs = c.querySelector('canvas');
      if (art) cvs.replaceWith(art); else kinCanvases.push([cvs, r.type]);
    });
    bar.classList.add('on');
    bar.querySelector('.small').classList.toggle('hidden', res.length === 1);
  }
  function flip(c, r) {
    if (c.classList.contains('open')) return;
    c.classList.add('open'); S.flipped++;
    const b = c.getBoundingClientRect();
    if (ORDER[r.g] >= 2) { burst(b.left + b.width / 2, b.top + b.height / 2, r.g, r.g === 'UR' ? 90 : 50); sfx('lvl'); if (r.g === 'UR') S.shake = 0.8; } else sfx('coin');
    if (S.flipped >= res.length) { hint.textContent = summary(); root.classList.add('allOpen'); }
  }
  function summary() {
    const n = {}; for (const r of res) n[r.g] = (n[r.g] || 0) + 1;
    return '🌟 ได้รับ: ' + ['UR', 'SSR', 'SR', 'R'].filter((g) => n[g]).map((g) => `${g} ${TH[g]} ×${n[g]}`).join(' · ');
  }
  function openAll() { [...cards.children].forEach((c, i) => setTimeout(() => flip(c, res[i]), i * 110)); }
  // the Kin on the cards move like the ones in the world
  const kinLoop = (now) => {
    if (closed) return;
    for (const [c, type] of kinCanvases) { const x = c.getContext('2d'); x.clearRect(0, 0, 120, 104); x.save(); x.translate(60, 86); x.scale(2.3, 2.3); drawKin(x, 0, 0, type, now / 1000, 1); x.restore(); }
    requestAnimationFrame(kinLoop);
  };
  requestAnimationFrame(kinLoop);

  function close(silent) {
    if (closed) return;
    closed = true; active = null;
    cancelAnimationFrame(raf); window.removeEventListener('resize', fit);
    root.remove();
    if (!silent) done?.();
  }
  // tapping while the meteor is still falling skips straight to the opening
  root.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    if (S.phase === 'fall') { S.phase = 'wait'; hint.textContent = ''; }
    if (S.phase === 'wait') open();
  });
  root.querySelector('.smskip').onclick = () => { if (S.phase !== 'cards') { S.phase = 'burst'; showCards(); openAll(); } else { openAll(); close(); } };
  bar.querySelector('.small').onclick = openAll;
  bar.querySelector('.smok').onclick = () => close();
  bar.querySelector('.smagain').onclick = () => { close(); again?.(); };
  active = { close };
  raf = requestAnimationFrame(frame);
}
