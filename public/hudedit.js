// The player arranges their own screen: drag panels by their title, fold the training panel,
// hide or resize button groups, and panels that sit behind another one go faint.
const $ = (id) => document.getElementById(id);
const KEY = 'lt.hud2';
const DEF = { pos: {}, hide: {}, size: {}, fold: {} };
let cfg = load();
function load() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); if (v && typeof v === 'object') return { pos: v.pos || {}, hide: v.hide || {}, size: v.size || {}, fold: v.fold || {} }; } catch {}
  return JSON.parse(JSON.stringify(DEF));
}
const cls = (e, name, on) => { if (e.classList.contains(name) !== !!on) e.classList.toggle(name, !!on); };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch {} };

// ---- things the player can hide, and groups they can resize
export const HUD_HIDE = [
  ['chat', '💬 กล่องแชท'], ['chatBtn', '💬 ปุ่มแชท'], ['skills', '⚔️ ปุ่มสกิล'], ['pots', '🍯 ปุ่มยา HP/MP'], ['target', '🎯 ปุ่มเล็ง'],
  ['side', '🎒 ปุ่มเมนูด้านขวา (เหลือ ☰)'], ['zoom', '＋－ ปุ่มซูม'], ['mini', '🗺️ แผนที่เล็ก'], ['tracker', '📜 รายการเควสบนจอ'], ['advice', '💡 แถบคำแนะนำ'],
];
export const HUD_SIZE = [['actions', '⚔️ ปุ่มสกิลและยา'], ['side', '🎒 ปุ่มเมนูด้านขวา'], ['chat', '💬 กล่องแชท']];
export const SIZES = [['เล็กมาก', 0.7], ['เล็ก', 0.85], ['ปกติ', 1], ['ใหญ่', 1.15], ['ใหญ่มาก', 1.3]];
const SIZE_SEL = { actions: '#actions', side: '#sideBtns', chat: '#chat' };

// small phones get smaller buttons unless the player picked a size
const autoScale = () => Math.max(0.78, Math.min(1, Math.min(innerWidth, innerHeight * 1.5) / 390));
// big sizes need room: phones stop at "normal", tablets and desktops go up to the biggest
export const maxScale = () => Math.max(1, Math.min(1.3, Math.min(innerWidth, innerHeight) / 430));
export const hudCfg = () => cfg;
export function applyHud() {
  const b = document.body;
  for (const [k] of HUD_HIDE) cls(b, 'hh-' + k, cfg.hide[k]);
  const a = autoScale();
  for (const k in SIZE_SEL) {
    const e = document.querySelector(SIZE_SEL[k]); if (!e) continue;
    const z = Math.min(cfg.size[k] || (k === 'chat' ? 1 : a), maxScale());
    e.style.zoom = Math.abs(z - 1) < 0.01 ? '' : z;
  }
  const tr = $('train'); if (tr) cls(tr, 'folded', cfg.fold.train);
  const f = $('trainFold'); if (f) { f.textContent = cfg.fold.train ? '▾' : '▴'; f.title = cfg.fold.train ? 'ขยาย' : 'ย่อ'; }
  dispatchEvent(new Event('resize'));
}
export function setHide(k, on) { cfg.hide[k] = on ? 1 : 0; save(); applyHud(); }
export function setSize(k, z) { if (z) cfg.size[k] = z; else delete cfg.size[k]; save(); applyHud(); }
export function resetHud() {
  cfg = JSON.parse(JSON.stringify(DEF)); save();
  for (const id of DRAG) { const e = $(id); if (e) { e.classList.remove('moved'); for (const p of ['left', 'top', 'right', 'bottom', 'transform']) e.style[p] = ''; } }
  applyHud();
}

// ---- dragging
const DRAG = ['bag', 'shop', 'kinPanel', 'gwin', 'train', 'tip', 'advice', 'dialog'];
const HANDLE = { bag: '.wtitle', shop: '.wtitle', kinPanel: '.wtitle', gwin: '.wtitle', train: '.trow', tip: null, advice: null, dialog: null };
function place(e, x, y) {
  const r = e.getBoundingClientRect(), w = r.width || 200, h = r.height || 80;
  // stays on screen sideways; the title bar stays reachable at the bottom
  x = Math.max(4, Math.min(Math.max(4, innerWidth - w - 4), x));
  y = Math.max(4, Math.min(Math.max(4, innerHeight - Math.min(h, 56)), y));
  cls(e, 'moved', true);
  Object.assign(e.style, { left: x + 'px', top: y + 'px', right: 'auto', bottom: 'auto', transform: 'none' });
  return [Math.round(x), Math.round(y)];
}
function restore(id) {
  const e = $(id), p = cfg.pos[id];
  if (!e || !p || e.classList.contains('hidden')) return;
  place(e, p[0] * innerWidth, p[1] * innerHeight);
}
function draggable(id) {
  const e = $(id); if (!e) return;
  const sel = HANDLE[id];
  let st = null;
  e.addEventListener('pointerdown', (ev) => {
    front(id);
    if (ev.button > 0) return;
    const t = ev.target;
    if (t.closest('button, input, select, textarea, a, canvas, .cell, .eslot, .item, .list, .grid')) return;
    if (sel && !t.closest(sel)) return;
    const r = e.getBoundingClientRect();
    st = { id: ev.pointerId, dx: ev.clientX - r.left, dy: ev.clientY - r.top, x0: ev.clientX, y0: ev.clientY, on: false };
  });
  addEventListener('pointermove', (ev) => {
    if (!st || ev.pointerId !== st.id) return;
    if (!st.on) { if (Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) < 7) return; st.on = true; cls(e, 'dragging', true); try { e.setPointerCapture(st.id); } catch {} }
    ev.preventDefault();
    place(e, ev.clientX - st.dx, ev.clientY - st.dy);
  }, { passive: false });
  const end = (ev) => {
    if (!st || ev.pointerId !== st.id) return;
    if (st.on) { const r = e.getBoundingClientRect(); cfg.pos[id] = [r.left / innerWidth, r.top / innerHeight]; save(); e.classList.remove('dragging'); }
    st = null;
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  let was = e.classList.contains('hidden'); // only when the panel opens
  new MutationObserver(() => { const h = e.classList.contains('hidden'); if (h === was) return; was = h; if (!h) { restore(id); front(id); } }).observe(e, { attributes: true, attributeFilter: ['class'] });
}

// ---- which panel is on top; the ones under it go faint, and Escape closes the top one first
const WINS = ['bag', 'shop', 'kinPanel', 'gwin', 'dialog'];
const FLOAT = ['train', 'tip', 'advice', 'tracker', 'party'];
let order = [];
function front(id) {
  if (!WINS.includes(id)) return;
  order = order.filter((x) => x !== id); order.push(id);
  WINS.forEach((w) => { const e = $(w); if (e) e.style.zIndex = order.includes(w) ? 10 + order.indexOf(w) : ''; });
  fade();
}
const vis = (id) => { const e = $(id); return e && !e.classList.contains('hidden') && e.getClientRects().length ? e : null; };
const hit = (a, b) => a.left < b.right - 6 && b.left < a.right - 6 && a.top < b.bottom - 6 && b.top < a.bottom - 6;
function fade() {
  const open = order.filter(vis), top = open[open.length - 1], tr = top && $(top).getBoundingClientRect();
  for (const w of WINS) { const e = $(w); if (e) cls(e, 'behind', top && w !== top && vis(w) && hit(e.getBoundingClientRect(), tr)); }
  const rects = open.map((w) => $(w).getBoundingClientRect());
  for (const f of FLOAT) { const e = $(f); if (!e) continue; const r = vis(f) && e.getBoundingClientRect(); cls(e, 'behind', r && rects.some((x) => hit(r, x))); }
}
// close the panel on top; true when something closed
export function closeTop() {
  const open = order.filter(vis); let top = open[open.length - 1];
  if (!top) top = WINS.find(vis);
  if (!top) return false;
  const x = top === 'dialog' ? $('dlgClose') : $(top).querySelector('.x');
  if (x) x.click(); else $(top).classList.add('hidden');
  fade();
  return true;
}

export function initHudEdit() {
  const row = $('train') && $('train').querySelector('.trow');
  if (row && !$('trainFold')) {
    const f = document.createElement('button'); f.id = 'trainFold'; f.type = 'button';
    f.onclick = (e) => { e.stopPropagation(); cfg.fold.train = cfg.fold.train ? 0 : 1; save(); applyHud(); };
    row.append(f);
  }
  DRAG.forEach(draggable);
  addEventListener('resize', () => { DRAG.forEach(restore); fade(); });
  setInterval(fade, 500);
  applyHud();
}
