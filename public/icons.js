// Painted pictures for items, skills, passives and Astral Kin, cut from the sheets in art/icons.
// pic() gives a small element showing one picture, or null when there is none (the caller then shows the emoji).
import { SHEETS, WHERE } from './iconmap.js';

export function pic(kind, id, alt = '') {
  const w = WHERE[kind]?.[id];
  if (!w) return null;
  const [name, cols, rows] = SHEETS[w[0]], cx = w[1] % cols, cy = Math.floor(w[1] / cols);
  const e = document.createElement('span');
  e.className = 'pic pic-' + kind;
  e.style.backgroundImage = `url(art/icons/${name}.webp)`;
  e.style.backgroundSize = `${cols * 100}% ${rows * 100}%`;
  e.style.backgroundPosition = `${cols > 1 ? (cx / (cols - 1)) * 100 : 0}% ${rows > 1 ? (cy / (rows - 1)) * 100 : 0}%`;
  if (alt) { e.setAttribute('role', 'img'); e.setAttribute('aria-label', alt); }
  return e;
}
export const hasPic = (kind, id) => !!WHERE[kind]?.[id];
