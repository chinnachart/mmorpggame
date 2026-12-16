// Key bindings: every action can have up to two keys. Codes are physical keys
// (KeyboardEvent.code), so they work with any keyboard layout, Thai included.

export const ACTIONS = [
  ['up', '⬆️ เดินขึ้น'], ['down', '⬇️ เดินลง'], ['left', '⬅️ เดินซ้าย'], ['right', '➡️ เดินขวา'],
  ['attack', '⚔️ ตีธรรมดา (ตีตัวที่ใกล้ที่สุด)'],
  ['skill1', '✨ สกิล 1'], ['skill2', '✨ สกิล 2'], ['skill3', '✨ สกิล 3'],
  ['skill4', '✨ สกิล 4'], ['skill5', '✨ สกิล 5'], ['skill6', '✨ สกิล 6'],
  ['hp', '🍯 ยา HP'], ['mp', '🍵 ยา MP'],
  ['bag', '🎒 กระเป๋า'], ['kin', '🐾 Kin'], ['quest', '📜 เควส'], ['auto', '🧭 ออโต้เควส'], ['hunt', '🎯 ออโต้ล่ามอน'], ['rotate', '🔄 หมุนมุมมอง'], ['recenter', '🎯 มุมกล้องกลับที่ตัวละคร'], ['world', '🗺️ แผนที่โลก'], ['skills', '📘 ตารางสกิล'], ['online', '👥 คนออนไลน์'], ['menu', '☰ เมนู'],
];

export const DEFAULTS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  attack: ['Numpad0', 'Space'],
  skill1: ['Numpad1', 'Digit1'], skill2: ['Numpad2', 'Digit2'], skill3: ['Numpad3', 'Digit3'],
  skill4: ['Numpad4', 'Digit4'], skill5: ['Numpad5', 'Digit5'], skill6: ['Numpad6', 'Digit6'],
  hp: ['Numpad7', 'KeyH'], mp: ['Numpad8', 'KeyJ'],
  bag: ['KeyI', null], kin: ['KeyK', null], quest: ['KeyQ', null], auto: ['KeyF', null], hunt: ['KeyG', null], rotate: ['KeyR', null], recenter: ['KeyC', null], world: ['KeyN', null], skills: ['KeyL', null], online: ['KeyO', null], menu: ['KeyM', null],
};

const STORE = 'lto_keys';
let binds = load();

function load() {
  const b = structuredClone(DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
    for (const [a] of ACTIONS) if (Array.isArray(saved[a])) b[a] = [saved[a][0] ?? null, saved[a][1] ?? null];
  } catch { /* corrupt settings: use defaults */ }
  return b;
}
function save() { try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch { /* private mode */ } }

export const getBinds = () => binds;
export function actionOf(code) {
  for (const [a] of ACTIONS) if (binds[a].includes(code)) return a;
  return null;
}
export function setBind(action, slot, code) {
  if (code) for (const [a] of ACTIONS) binds[a] = binds[a].map((c) => (c === code ? null : c)); // one key, one action
  binds[action][slot] = code;
  save();
}
export function resetBinds() { binds = structuredClone(DEFAULTS); save(); }

export function keyLabel(code) {
  if (!code) return '—';
  const names = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Tab: 'Tab',
    NumpadAdd: 'Num +', NumpadSubtract: 'Num −', NumpadMultiply: 'Num ×', NumpadDivide: 'Num ÷',
    NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter', ShiftLeft: 'Shift', ShiftRight: 'R-Shift',
    ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'R-Alt', Backquote: '`',
  };
  if (names[code]) return names[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
