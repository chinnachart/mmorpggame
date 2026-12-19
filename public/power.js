// Screen and battery: keep the screen awake while playing, and a battery saver that dims the picture
// and slows drawing when auto has been running for a minute with nobody touching the game.
const KEY = 'lt.power';
const DEF = { wake: true, saver: true };
let cfg = { ...DEF };
try { cfg = { ...DEF, ...(JSON.parse(localStorage.getItem(KEY) || '{}')) }; } catch { /* private mode */ }
export const getPower = () => ({ ...cfg, wakeOk: 'wakeLock' in navigator });
export function setPower(c) {
  cfg = { ...cfg, ...c };
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* private mode */ }
  if (cfg.wake) keepAwake(); else letSleep();
  if (!cfg.saver) wake();
}

let lock = null;
async function keepAwake() {
  if (!cfg.wake || lock || !('wakeLock' in navigator) || document.hidden) return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; } // low battery or no permission: the phone decides
}
function letSleep() { if (lock) { lock.release().catch(() => {}); lock = null; } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });

const IDLE_MS = 60000; // after this long on auto with no touch the screen goes black and the game stops drawing (auto runs on the server)
let lastTouch = performance.now(), saving = false, dim = null, info = null, infoTimer = 0;
/** The game gives a function that returns the few lines shown on the black screen (level, gold and so on). */
export const setSaverInfo = (fn) => { info = fn; };
function showInfo() { const pre = dim && dim.querySelector('pre'); if (pre && info) { try { pre.textContent = info() || ''; } catch { /* not in the game yet */ } } }
function wake() {
  lastTouch = performance.now();
  if (!saving) return;
  saving = false; clearInterval(infoTimer);
  if (dim) dim.classList.add('hidden');
}
for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { keepAwake(); if (!saving) lastTouch = performance.now(); }, { capture: true, passive: true });
function sleepNow() {
  saving = true;
  if (!dim) {
    dim = document.createElement('div'); dim.id = 'saverDim';
    dim.innerHTML = '<div><b>🔋 โหมดประหยัดแบต</b><span>ออโต้ยังทำงานอยู่ · แตะเพื่อกลับมาเล่น</span><small>Battery saver · tap to return</small><pre></pre></div>';
    // the tap that wakes the game must not also move the character (that would stop auto)
    // The cover stays up until the finger has lifted: if it vanished on the way down, the rest of the same tap
    // landed on whatever was under it (the ground, a door, a button) and could walk the character out of a dungeon.
    const eat = (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); };
    const up = (e) => { eat(e); setTimeout(wake, 80); };
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) dim.addEventListener(ev, eat, { passive: false });
    for (const ev of ['pointerup', 'touchend', 'mouseup', 'click']) dim.addEventListener(ev, up, { passive: false });
    document.body.append(dim);
  }
  dim.classList.remove('hidden');
  showInfo(); clearInterval(infoTimer); infoTimer = setInterval(showInfo, 2000);
}
/** Called every frame. Returns true when this frame should be skipped (battery saver is on and it is too soon). */
let lastDraw = 0;
export function powerFrame(now, autoOn) {
  if (!autoOn || !cfg.saver || document.hidden) { if (saving) wake(); if (!autoOn) lastTouch = now; lastDraw = now; return false; } // the minute starts when auto starts
  if (!saving && now - lastTouch > IDLE_MS) sleepNow();
  if (saving) return true; // the screen is black: draw nothing at all
  lastDraw = now;
  return false;
}
export const saverOn = () => saving;
keepAwake();
