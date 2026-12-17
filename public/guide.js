// New-player tips: a short step-by-step tutorial shown as a card at the top of the screen.
// Each step finishes by itself when the player does the thing; progress is kept per character.
const $ = (id) => document.getElementById(id);
const visible = (id) => { const e = $(id); return e && !e.classList.contains('hidden'); };

const STEPS = [
  { text: '👆 แตะที่พื้นเพื่อเดิน', done: (s, b) => s.pos && b.pos && Math.hypot(s.pos.x - b.pos.x, s.pos.y - b.pos.y) > 1.5 },
  { text: '❗ แตะ NPC ที่มีเครื่องหมาย ❗ เหนือหัวเพื่อคุยและรับเควส (เริ่มที่ผู้เฒ่าโทโมะ ข้างล่างน้ำพุ)', done: (s) => visible('dialog') || s.quests > 0 },
  { text: '➜ ลูกศรสีทองที่เท้าตัวละครชี้ไปยังเควสถัดไปเสมอ เดินตามไปได้เลย', done: (s, b, t) => t > 6 },
  { text: '📜 กดปุ่ม 📜 ทางขวาเพื่อดูเควส — แท็บ "เควสเนื้อเรื่อง" คือเรื่องหลักที่ให้ EXP มากที่สุด', done: (s) => s.win === 'quests' },
  { text: '⚔️ แตะมอนสเตอร์เพื่อโจมตี ฆ่าแล้วได้ EXP ทอง และของดรอป', done: (s, b) => s.me.lvl > b.lvl || s.me.exp > b.exp },
  { text: '✨ ลองใช้สกิล: กดปุ่มวงกลมใหญ่มุมขวาล่าง (หรือปุ่ม 1) แรงกว่าตีธรรมดา', done: (s) => s.me.cds.some((c) => c > 0) },
  { text: '🍯 HP เหลือน้อยให้กดยา 🍯 หรือกลับไปคุยกับ แม่ค้าโนริ ให้รักษาฟรี', done: (s, b, t) => s.me.pcd > 0 || t > 15 },
  { text: '🎒 กด 🎒 เพื่อเปิดกระเป๋า แตะอาวุธหรือเกราะเพื่อสวมใส่', done: () => visible('bag') },
  { lvl: 2, text: '💪 เลเวลอัปแล้วได้แต้มสเตตัส! กดป้าย 💪 ข้างรูปตัวละครเพื่ออัป (มีปุ่มแจกแต้มตามสายอาชีพให้)', done: (s) => s.win === 'char' || !s.me.sfree },
  { lvl: 10, text: '🧭 Lv 10 ปลดล็อกปุ่ม 🧭 ทำเควสอัตโนมัติ! กดแล้วตัวละครจะเดินไปทำเควสเอง (แตะพื้นเมื่อไหร่ก็หยุดได้)', done: (s) => !!s.me.auto },
  { lvl: 10, text: '📅 Lv 10 ปลดล็อกเควสประจำวัน! เปิด 📜 → แท็บ "เควสประจำวัน" แล้วรับงานล่าจาก นายพรานรุก ได้ 💎 เพชร', done: (s) => s.win === 'quests' },
  { lvl: 10, text: '🐾 เก็บเงินให้ถึง 150 ทอง แล้วซื้อ 🥚 ไข่ Kin จาก แม่ค้าโนริ มาฟักเป็นคู่หู', done: (s) => !!s.me.kin },
  { lvl: 10, text: '🤝 เจอเพื่อนเมื่อไหร่ แตะตัวเพื่อนแล้วเลือก Party เพื่อเล่นด้วยกันและได้ EXP เพิ่ม', done: (s, b, t) => !!s.me.party || t > 40 },
];

const T = { key: '', step: 0, off: false, base: null, t0: 0, finishedAt: 0 };

function save() { try { localStorage.setItem(T.key, JSON.stringify({ step: T.step, off: T.off })); } catch { /* private mode */ } }
function show(text) {
  $('tipText').textContent = text;
  $('tip').classList.remove('hidden');
}
function hide() { $('tip').classList.add('hidden'); }

export function initTips(name) {
  T.key = 'lto_tips_' + String(name).toLowerCase();
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(T.key) || '{}'); } catch { saved = {}; }
  T.step = saved.step || 0; T.off = !!saved.off; T.base = null; T.finishedAt = 0;
  $('tipSkip').onclick = () => next();
  $('tipOff').onclick = () => { T.off = true; save(); hide(); };
  if (T.off || T.step >= STEPS.length) hide();
}
export function restartTips() { T.step = 0; T.off = false; T.base = null; T.finishedAt = 0; save(); }

function next() {
  T.step++; T.base = null; save();
  if (T.step >= STEPS.length) { T.finishedAt = performance.now(); show('🎉 จบคำแนะนำแล้ว! ดูคู่มือเต็มได้ที่ ☰ → 📖 คู่มือเกม'); }
}

// called with the latest state several times a second
export function updateTips(s) {
  if (T.off || !s.me) return;
  if (T.step >= STEPS.length) {
    if (T.finishedAt && performance.now() - T.finishedAt > 8000) { T.finishedAt = 0; hide(); }
    return;
  }
  const now = performance.now();
  if (!T.base) { T.base = { pos: s.pos && { ...s.pos }, lvl: s.me.lvl, exp: s.me.exp }; T.t0 = now; }
  const step = STEPS[T.step];
  if (step.lvl && s.me.lvl < step.lvl && !s.me.rb) { hide(); T.base = null; return; } // this tip waits for its level
  show(step.text);
  if (now - T.t0 > 600 && step.done(s, T.base, (now - T.t0) / 1000)) next();
}
