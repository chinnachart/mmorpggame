// Training Grounds: a new character's first stage. Instructor Garrick teaches one thing per wave,
// worded and voiced for the device in hand (touch screen or keyboard and mouse):
// walk → wave 1 attack (3 jellies) → wave 2 skills (3) → wave 3 potions (3) → King Jelly.
import { voiceOn } from './sound.js';

const $ = (id) => document.getElementById(id);
export const touchDevice = () => !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);

// one lesson per wave (index = wave number from the server; 0 = before the first wave)
const LESSONS = [
  {
    v: 'move',
    pc: '🚶 <b>เดิน</b>: กด <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> (หรือลูกศร) หรือคลิกซ้ายที่พื้นตรงที่อยากไป',
    touch: '🚶 <b>เดิน</b>: แตะที่พื้นตรงไหนก็ได้ ตัวละครจะเดินไปที่นั่น',
  },
  {
    v: 'atk',
    pc: '⚔️ <b>ระลอก 1 · โจมตี</b>: คลิกที่มอนสเตอร์ ตัวละครจะเดินไปตีเอง — หรือกด <kbd>Space</kbd> ตีตัวที่ใกล้ที่สุด',
    touch: '⚔️ <b>ระลอก 1 · โจมตี</b>: แตะที่มอนสเตอร์ ตัวละครจะเดินไปตีให้เองจนมันล้ม',
  },
  {
    v: 'skill',
    pc: '✨ <b>ระลอก 2 · สกิล</b>: กด <kbd>1</kbd> (หรือคลิกปุ่มวงกลมใหญ่มุมขวาล่าง) ใช้ MP แต่แรงกว่าตีธรรมดามาก',
    touch: '✨ <b>ระลอก 2 · สกิล</b>: กดปุ่มวงกลมใหญ่มุมขวาล่าง ใช้ MP แต่แรงกว่าตีธรรมดามาก',
  },
  {
    v: 'pot',
    pc: '🍯 <b>ระลอก 3 · ยา</b>: HP น้อยกด <kbd>H</kbd> ดื่มยา HP · MP หมดกด <kbd>J</kbd> ดื่มยา MP',
    touch: '🍯 <b>ระลอก 3 · ยา</b>: HP น้อยแตะปุ่ม 🍯 · MP หมดแตะปุ่ม 🍵 (อยู่ข้างปุ่มสกิล)',
  },
  {
    v: 'boss',
    pc: '👑 <b>ราชาวุ้นตัวโต!</b> เห็น<b>วงแดง</b> = กำลังทุบ! ถอยออกจากวง หรือรีบกดยา <kbd>H</kbd> ตอนเลือดน้อย',
    touch: '👑 <b>ราชาวุ้นตัวโต!</b> เห็น<b>วงแดง</b> = กำลังทุบ! เดินออกจากวง หรือรีบแตะปุ่มยา 🍯 ตอนเลือดน้อย',
  },
];

const T = { on: false, left: 10, total: 10, wave: 0, waves: 4, dia: 10, done: false, walked: false, start: null, dead: false, said: '' };
let send = () => {};
let audio = null, queue = [];

export function trainingActive() { return T.on; }
export function trainingOff() {
  if (!T.on) return;
  T.on = false; $('train').classList.add('hidden');
  stopVoice();
}

function stopVoice() { queue = []; if (audio) { audio.onended = null; audio.pause(); audio = null; } }
// Garrick's voice: a new lesson cuts in; lines in one call play one after another
function say(names) {
  stopVoice();
  queue.push(...names);
  playNext();
}
function playNext() {
  const v = voiceOn(), name = queue.shift();
  if (!name || !v.on) { audio = null; queue = []; return; }
  const a = audio = new Audio(`/art/voice/${name}.mp3`);
  a.volume = Math.min(1, v.vol + 0.2);
  a.onended = () => { if (audio === a) { audio = null; playNext(); } };
  a.play().catch(() => { if (audio === a) { audio = null; queue = []; } });
}
const dev = () => (touchDevice() ? 'touch' : 'pc');

// from the server: {left, total, wave, waves, done, dia}
export function trainingMsg(m, sendFn) {
  send = sendFn;
  const fresh = !T.on;
  if (fresh) Object.assign(T, { on: true, walked: false, start: null, dead: false, said: '' });
  Object.assign(T, { left: m.left, total: m.total, wave: m.wave || 0, waves: m.waves || 4, dia: m.dia, done: !!m.done });
  $('trainSkip').onclick = () => {
    const q = T.dia ? `ข้ามลานประลอง? จะไม่ได้รับ 💎 ${T.dia} · Skip the training (no reward)?` : 'ออกจากลานประลอง? · Leave the training?';
    if (confirm(q)) send({ t: 'train', a: 'skip' });
  };
  $('train').classList.remove('hidden');
  // the voice follows the lesson: welcome + walking first, then one line per wave, a cheer at the end
  const key = T.done ? 'clear' : LESSONS[Math.min(T.wave, LESSONS.length - 1)].v;
  if (key !== T.said) {
    T.said = key;
    if (key === 'clear') { if (T.dia) say(['tr_clear']); else stopVoice(); }
    else if (key === 'move') say(fresh ? ['tr_intro', 'tr_move_' + dev()] : ['tr_move_' + dev()]);
    else if (key === 'boss') say(['tr_boss']);
    else say(['tr_' + key + '_' + dev()]);
  }
  render();
}

function render() {
  const touch = touchDevice();
  const kills = T.total - T.left;
  $('trainBar').style.width = Math.round((kills / T.total) * 100) + '%';
  $('trainCount').textContent = `ปราบแล้ว ${kills}/${T.total} · ` + (T.dia ? `รางวัล 💎 ${T.dia}` : 'ฝึกซ้อม (รับรางวัลแล้ว)');
  $('trainDevice').textContent = touch ? '📱 โหมดมือถือ' : '🖥️ โหมดคอม';
  if (T.done) {
    $('trainText').innerHTML = T.dia
      ? `🏆 <b>ผ่านลานประลองแล้ว!</b> ได้ 💎 ${T.dia} — กำลังพาไปหมู่บ้าน Brightwell...`
      : '🏆 <b>ฝึกครบแล้ว!</b> — กำลังพาไปหมู่บ้าน Brightwell...';
    $('trainSteps').textContent = '';
    $('trainSkip').classList.add('hidden');
    return;
  }
  const ls = LESSONS[Math.min(T.wave, LESSONS.length - 1)];
  const text = T.wave === 0 && T.walked ? '👍 <b>เดินเป็นแล้ว!</b> มอนสเตอร์ระลอกแรกกำลังมา...' : ls[touch ? 'touch' : 'pc'];
  $('trainText').innerHTML = `<span class="tface">🧔</span><span><b class="twho">ครูฝึก Garrick</b>${text}</span>`;
  $('trainSteps').textContent = LESSONS.map((_, i) => (i < T.wave ? '●' : i === T.wave ? '◉' : '○')).join(' ');
  $('trainSkip').textContent = T.dia ? 'ข้ามบทฝึก' : 'ออกจากลาน';
  $('trainSkip').classList.remove('hidden');
}

// called with the latest state several times a second
export function updateTraining(s) {
  if (!T.on || T.done || !s.me) return;
  if (s.pos && !T.start) T.start = { ...s.pos };
  // walking once brings in the first wave
  if (T.wave === 0 && !T.walked && s.pos && T.start && Math.hypot(s.pos.x - T.start.x, s.pos.y - T.start.y) > 1.5) {
    T.walked = true;
    send({ t: 'train', a: 'go' });
    render();
  }
  const dead = s.me.hp <= 0;
  if (dead && !T.dead) say(['tr_down']);
  T.dead = dead;
}
