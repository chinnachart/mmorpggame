// Rune pictures: one grey painted sheet (art/ui/runes.png, 8 stones of 128px) tinted in code.
// The kind picks the stone and its colour; the level makes the colour richer, adds a glow and level pips.
const ORDER = ['atk', 'def', 'hp', 'mp', 'crit', 'aspd', 'gold', 'exp'];
const COL = { atk: [226, 62, 52], def: [58, 124, 228], hp: [52, 180, 92], mp: [156, 92, 230], crit: [244, 136, 38], aspd: [70, 200, 222], gold: [240, 190, 40], exp: [186, 120, 62] };
const RICH = [0, 0.62, 0.74, 0.86, 1, 1];
const sheet = new Image();
let ready = false; const waiting = [];
sheet.onload = () => { ready = true; for (const f of waiting.splice(0)) f(); };
sheet.src = 'art/ui/runes.png';
const cache = {};
function paint(k, lv) {
  const key = k + lv; if (cache[key]) return cache[key];
  const S = 128, pad = 12, c = document.createElement('canvas'); c.width = c.height = S + pad * 2;
  const g = c.getContext('2d'), i = Math.max(0, ORDER.indexOf(k)), rich = RICH[lv] ?? 1;
  const [r, gg, b] = COL[k] || [150, 150, 150], mix = (v) => Math.round(176 + (v - 176) * rich), col = `rgb(${mix(r)},${mix(gg)},${mix(b)})`;
  // the tinted stone on its own layer
  const t = document.createElement('canvas'); t.width = t.height = S; const tg = t.getContext('2d');
  tg.drawImage(sheet, i * S, 0, S, S, 0, 0, S, S);
  // keep the painted light and shade, take the hue from the kind; a soft second pass deepens it
  tg.globalCompositeOperation = 'color'; tg.fillStyle = col; tg.fillRect(0, 0, S, S);
  tg.globalCompositeOperation = 'soft-light'; tg.globalAlpha = 0.55; tg.fillRect(0, 0, S, S); tg.globalAlpha = 1;
  tg.globalCompositeOperation = 'destination-in'; tg.drawImage(sheet, i * S, 0, S, S, 0, 0, S, S);
  if (lv >= 3) { g.shadowColor = lv >= 5 ? 'rgba(255,214,90,.95)' : `rgba(${r},${gg},${b},${lv >= 4 ? 0.9 : 0.6})`; g.shadowBlur = lv >= 5 ? 12 : lv >= 4 ? 10 : 6; }
  g.drawImage(t, pad, pad); if (lv >= 5) g.drawImage(t, pad, pad);
  g.shadowBlur = 0; g.shadowColor = 'transparent';
  // level pips along the bottom
  const n = Math.max(1, Math.min(6, lv)), w = n > 5 ? 14 : 17, x0 = c.width / 2 - ((n - 1) * w) / 2, y = c.height - 15;
  for (let j = 0; j < n; j++) {
    g.beginPath(); g.arc(x0 + j * w, y, n > 5 ? 5.5 : 6.5, 0, Math.PI * 2);
    g.fillStyle = lv >= 5 ? '#ffd65a' : '#fff6dc'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#4a3020'; g.stroke();
  }
  return (cache[key] = c.toDataURL());
}
// an <img> for a rune item, or null when the item is not a rune
export function runeIcon(it) {
  if (!it || !it.rune) return null;
  const img = document.createElement('img'); img.className = 'runeic'; img.alt = it.icon || ''; img.draggable = false;
  const set = () => { try { img.src = paint(it.rune.k, it.rune.lv); } catch {} };
  if (ready) set(); else waiting.push(set);
  return img;
}
