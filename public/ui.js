// HUD windows: hotbar, bag/equipment, shop, Kin, quests, crafting, social, trading, vendors, ranking.
import { playSummon } from './summon.js';
import { drawKin, drawChar, charOutline, setCharOutline, SKILL_ICON, JOB_LOOK, RACE_LOOK, HAIR_STYLES, HAIR_COLS, EYE_COLS, OUTFIT_COLS, ARMOR_LOOK_IDS } from './art.js';
import { ACTIONS, getBinds, setBind, resetBinds, keyLabel } from './keys.js';
import { getSound, setSound } from './sound.js';
import { getPower, setPower } from './power.js';
import { runeIcon } from './runeart.js';
import { runeSubs, subText } from './runesub.js';
import { pic } from './icons.js';
import { hudCfg, setHide, setSize, resetHud, HUD_HIDE, HUD_SIZE, SIZES, maxScale } from './hudedit.js';

const $ = (id) => document.getElementById(id);
const WEAPON_JOB = { sword: 'นักดาบ', bow: 'นักธนู', staff: 'นักเวท', mace: 'นักฆ่า' };
const JOB_WEAPON = { swordsman: 'sword', archer: 'bow', mage: 'staff', assassin: 'mace' };
const SLOT_SHORT = { weapon: 'อาวุธ', armor: 'เกราะ', acc: 'ประดับ', cos: 'หมวก', fit: 'ชุด', relic: 'เรลิก', shoe: 'รองเท้า', wing: 'ปีก', wskin: 'สกิน' }; // fits the small slot boxes
const SLOT_NAME = { weapon: 'อาวุธ', armor: 'ชุดเกราะ', acc: 'เครื่องประดับ', cos: 'หมวกแฟชั่น', fit: 'ชุดแฟชั่น', relic: 'เรลิก', shoe: 'รองเท้าแฟชั่น', wing: 'ปีกแฟชั่น', wskin: 'สกินอาวุธ' };
const FASH = () => S.fashion || { slots: ['cos', 'fit', 'shoe', 'wing', 'wskin'], pct: { cos: 0.01, fit: 0.02, shoe: 0.01, wing: 0.02, wskin: 0.02 }, cap: 0.08 };
const isFash = (it) => !!it && FASH().slots.includes(it.slot);
const fashNow = () => Math.min(FASH().cap, FASH().slots.reduce((n, k) => n + (S.eq[k] ? FASH().pct[k] : 0), 0));
const INV_SLOTS = 40;
const EL_TH = { water: 'น้ำ', fire: 'ไฟ', plant: 'พืช', light: 'แสง', dark: 'มืด' };

const S = {
  send: () => {}, hooks: {}, items: {}, kins: {}, skills: [], job: null, jobNames: [], recipes: [], life: {}, kinEvolve: 15,
  inv: [], eq: {}, eqp: {}, me: null, enh: null, shop: null, tab: 'buy', sel: null, confirmDiscard: false,
  win: null, quests: { list: [], marks: {} }, map: null, myName: '',
};

export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e[k] = v;
  }
  for (const k of kids) if (k != null && k !== false) e.append(k);
  return e;
}
const btn = (text, onclick, cls = '') => el('button', { textContent: text, onclick, class: cls });
// a burst of coins and diamonds flying up from a window (claiming a reward)
function coinBurst(host) {
  const box = el('div', { class: 'coinfx' });
  for (let k = 0; k < 18; k++) {
    const c = el('i', { textContent: k % 3 ? '💰' : '💎' });
    c.style.left = 20 + Math.random() * 60 + '%';
    c.style.setProperty('--dx', (Math.random() * 160 - 80).toFixed(0) + 'px');
    c.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
    box.append(c);
  }
  host.append(box);
  setTimeout(() => box.remove(), 1600);
}

// enhancement: each + adds 8% of the item's stat (at least +1); mirrors the server
const ENH_HIGH = [0, 0.12, 0.29, 0.5, 0.76, 1.08];
const plusPct = (plus, wpn) => (wpn && plus > 10 ? 0.8 + ENH_HIGH[Math.min(5, plus - 10)] : 0.08 * plus);
const plusStat = (v, plus, wpn) => (v && plus ? v + Math.max(plus, Math.ceil(v * plusPct(plus, wpn))) : v);
const ENH_MAX = 15, ENH_RATE = [100, 95, 90, 80, 70, 60, 50, 40, 30, 20, 5, 3, 2, 1, 0.5];
// the same numbers as the server (server/data.js ENH_PAST): past +10 every try costs far more
const enhStones = (plus) => (plus < 4 ? 1 : plus < 7 ? 2 : plus < 10 ? 3 : [3, 4, 5, 6, 7][plus - 10]);
const enhGold = (it, plus) => (plus >= 10 ? [1000000, 2000000, 4000000, 7000000, 10000000][plus - 10] : 40 * (plus + 1) * Math.max(1, it.tier || 1));
const enhBless = (plus) => (plus < 7 ? 0 : plus < 10 ? 1 : plus - 9);
const MAGIC_JOB = () => S.job === 'mage';
const plusName = (it, plus) => `${it.name}${plus && !it.rune ? ` +${plus}` : ''}`; // a rune's number is the seed of its extra lines, not a +
function statText(it, plus = 0) {
  if (isFash(it)) return `ATK · DEF · HP +${Math.round(FASH().pct[it.slot] * 100)}%`;
  const parts = [];
  for (const [k, lab] of [['atk', 'ATK'], ['def', 'DEF'], ['hp', 'HP'], ['mp', 'MP']]) if (it[k]) parts.push(`${lab} +${plusStat(it[k], plus, it.slot === 'weapon')}`);
  return parts.join(' · ');
}
// weapon line / armour look for drawing a character preview with your gear
const WEAPON_LINES = ['wood', 'iron', 'crystal', 'silver', 'tidal', 'star', 'drake', 'ember', 'frost', 'gloom', 'storm', 'abyss', 'astral', 'void', 'inferno', 'glacier', 'elder', 'eternity'];
const gearLook = () => ({
  wl: S.eq.weapon ? WEAPON_LINES.indexOf(S.eq.weapon.split('_')[0]) + 1 : 0,
  wp: S.eqp.weapon || 0,
  al: ARMOR_LOOK_IDS.indexOf(S.eq.armor) + 1,
  sh: S.items[S.eq.shoe]?.look || 0, wg: S.items[S.eq.wing]?.look || 0, ws: S.items[S.eq.wskin]?.look || 0,
});
function reqText(it) {
  const me = S.me;
  const out = [];
  if (it.lvl) out.push(el('span', { class: me && myLvl() < it.lvl ? 'bad' : '', textContent: `Lv ${it.lvl}` }));
  if (it.wtype) out.push(el('span', { class: JOB_WEAPON[S.job] !== it.wtype ? 'bad' : '', textContent: ` · เฉพาะ${WEAPON_JOB[it.wtype]}` }));
  return out;
}
const setNote = (it) => { const st = it.set && S.sets[it.set]; return st ? ` 🧩 ${st.name}${st.th ? ' (' + st.th + ')' : ''} · 2 ชิ้น: ${st.two}${st.three ? ' · 3 ชิ้น: +' + st.three : ''}` : ''; };
// the set worn now and what it gives
const setNow = (st) => `🧩 ${st.name} ${st.n}/${st.max || 3}${st.n >= 2 ? ' · ' + st.two : ''}${st.n >= 3 && st.three ? ' · ' + st.three : ''}${st.n < (st.max || 3) ? ` (ใส่ครบ ${st.n < 2 ? 2 : st.max} ชิ้นได้ ${st.n < 2 ? st.two : st.three})` : ''}`;
function describe(it, plus = 0) {
  if (it.type === 'equip') return el('span', {}, `${SLOT_NAME[it.slot]}${statText(it, plus) ? ' · ' + statText(it, plus) : ''} · `, ...reqText(it), setNote(it), it.desc ? ` · ${it.desc}` : '');
  if (it.rune) return runeText(it, plus);
  return it.desc || '';
}
// how this piece compares with the one worn in the same slot: green ▲ better, red ▼ worse
function compareRow(it, plus = 0) {
  if (!it || it.type !== 'equip' || isFash(it)) return '';
  const curId = S.eq[it.slot], cur = S.items[curId], cp = S.eqp[it.slot] || 0;
  const row = el('div', { class: 'cmp' }, el('i', { textContent: cur ? `เทียบกับที่ใส่อยู่ (${plusName(cur, cp)}):` : 'ช่องนี้ยังว่าง:' }));
  let n = 0;
  for (const [k, lab] of [['atk', 'ATK'], ['def', 'DEF'], ['hp', 'HP'], ['mp', 'MP']]) {
    const a = it[k] ? plusStat(it[k], plus, it.slot === 'weapon') : 0, b = cur && cur[k] ? plusStat(cur[k], cp, cur.slot === 'weapon') : 0, d = a - b;
    if (!a && !b) continue;
    n++;
    row.append(el('b', { class: d > 0 ? 'up' : d < 0 ? 'down' : 'same', textContent: `${lab} ${a} ${d > 0 ? '▲' + d : d < 0 ? '▼' + -d : '='}` }));
  }
  return n ? row : '';
}
// what to show for an item: its painted picture when it has one, else its emoji
const iconOf = (it) => runeIcon(it) || pic('item', it.id, it.name) || it.icon;
const skIcon = (id) => pic('skill', id) || SKILL_ICON[id] || '⭐';
const tierClass = (it) => (it.tier ? 't' + Math.min(6, it.tier) : '');
// rarity grade badge: C B A S SSS UR
const gradeBadge = (it) => (it && it.grade ? el('i', { class: 'grade g' + it.grade, textContent: it.grade, title: S.grades[it.grade]?.th || '' }) : '');
const gradeCol = (it) => (it && it.grade && S.grades[it.grade] ? S.grades[it.grade].col : '');
const count = (id) => S.inv.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
// an item "kind" in the bag: same id and same enhancement level
const kindKey = (s) => s.id + '|' + (s.p || 0);
const countKind = (key) => S.inv.filter((s) => kindKey(s) === key).reduce((a, s) => a + s.n, 0);
const slotOfKind = (key) => S.inv.findIndex((s) => kindKey(s) === key);
const myLvl = () => (S.me ? S.me.elv || S.me.lvl : 1); // a reborn character keeps what its best level opened
const pct = (c) => (c >= 0.1 ? Math.round(c * 100) : Math.round(c * 1000) / 10) + '%';
const jobTitle = () => S.jobNames[Math.max(0, ((S.me && S.me.tier) || 1) - 1)] || '';

// ------------------------------------------------------------------ setup
export function initUI(send, hooks) {
  S.send = send; S.hooks = hooks;
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => hide(b.dataset.close)));
  $('btnBag').onclick = toggleBag;
  $('btnKin').onclick = toggleKin;
  $('btnQuest').onclick = () => toggleWin('quests');
  $('btnMenu').onclick = () => toggleWin('menu');
  $('sPts').onclick = () => openWin('char');
  $('btnHudEdit').onclick = (e) => { e.stopPropagation(); toggleWin('hud'); };
  $('btnAuto').onclick = () => send(S.me && S.me.auto ? { t: 'auto', q: null } : { t: 'auto' });
  $('btnHunt').onclick = () => (S.me && S.me.auto && S.me.auto.startsWith('hunt:') ? send({ t: 'auto', q: null }) : toggleWin('hunt'));
  for (const [bid, kind] of [['btnHp', 'hp'], ['btnMp', 'mp']]) { // tap drinks; press and hold swaps small / strong
    const b = $(bid); let hold = 0, swapped = false;
    b.onclick = () => { if (swapped) { swapped = false; return; } send({ t: 'use', id: bestPotion(kind) }); };
    b.addEventListener('pointerdown', () => { swapped = false; clearTimeout(hold); hold = setTimeout(() => { if (potSwap(kind)) swapped = true; }, 550); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => clearTimeout(hold));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  for (let i = 0; i < 6; i++) $('btnSkill' + i).onclick = () => send({ t: 'skill', i });
  $('tabBuy').onclick = () => { S.tab = 'buy'; renderShop(); };
  $('tabSell').onclick = () => { S.tab = 'sell'; renderShop(); };
  $('tabEnh').onclick = () => { S.tab = 'enh'; S.enh = null; renderShop(); };
  $('gwClose').onclick = closeWin;
  $('inviteYes').onclick = () => { send({ t: 'answer', yes: true }); hide('inviteBox'); };
  $('inviteNo').onclick = () => { send({ t: 'answer', yes: false }); hide('inviteBox'); };
}
// the potion buttons show the same painted picture as the bag (the emoji only until the item list has arrived)
function potIcon(b, id) {
  let sp = b.querySelector('.pico');
  if (!sp) { sp = el('span', { class: 'pico' }); b.firstChild.replaceWith(sp); }
  const it = S.items && S.items[id];
  if (sp.dataset.id === id + (it ? '' : '?')) return;
  sp.dataset.id = id + (it ? '' : '?');
  sp.replaceChildren(it ? iconOf({ ...it, id }) : (id.includes('hp') ? '🍯' : '🍵'));
}
// The potion a quick button drinks: the one the player chose (kept on this device), else the small one;
// when that one runs out, the other.
const POT_IDS = { hp: ['hp_potion', 'hi_hp_potion'], mp: ['mp_potion', 'hi_mp_potion'] };
const potPref = (() => { try { return JSON.parse(localStorage.getItem('lto_pot') || '{}') || {}; } catch { return {}; } })();
export const potKind = (id) => (POT_IDS.hp.includes(id) ? 'hp' : POT_IDS.mp.includes(id) ? 'mp' : null);
export function bestPotion(kind) {
  const ids = POT_IDS[kind], pref = ids.includes(potPref[kind]) ? potPref[kind] : ids[0];
  return count(pref) > 0 ? pref : ids.find((id) => count(id) > 0) || pref;
}
export function setPotion(id) {
  const kind = potKind(id); if (!kind) return;
  potPref[kind] = id;
  try { localStorage.setItem('lto_pot', JSON.stringify(potPref)); } catch { /* private mode: lasts this visit */ }
  refreshPots();
}
function potSwap(kind) { // only when both are in the bag: otherwise there is nothing to choose
  const ids = POT_IDS[kind]; if (!ids.every((id) => count(id) > 0)) return false;
  setPotion(ids.find((id) => id !== bestPotion(kind)));
  const b = $(kind === 'hp' ? 'btnHp' : 'btnMp'); b.classList.remove('swapped'); void b.offsetWidth; b.classList.add('swapped');
  return true;
}
function refreshPots() {
  for (const [bid, cid, kind] of [['btnHp', 'hpCount', 'hp'], ['btnMp', 'mpCount', 'mp']]) {
    const b = $(bid), id = bestPotion(kind), both = POT_IDS[kind].every((x) => count(x) > 0), it = S.items && S.items[id];
    $(cid).textContent = count(id); // of the potion the button will drink, so the number matches the picture
    potIcon(b, id);
    b.classList.toggle('off', !count(id));
    b.classList.toggle('two', both);
    b.title = `${it ? it.name : kind === 'hp' ? 'Honey Potion' : 'Moon Tea'} (${kind === 'hp' ? 'H' : 'J'})` + (both ? ' · กดค้างเพื่อสลับยา' : '');
  }
}

export function setGameData(w) {
  S.items = w.items; for (const [id, it] of Object.entries(S.items)) it.id ??= id;
  S.kins = w.kins; S.superKin = w.superKin; S.skills = w.skills; S.job = w.job; S.jobNames = w.jobNames; S.recipes = w.recipes; S.life = w.life; S.kinMaxLvl = w.kinMaxLvl || 100; S.kinRb = w.kinRb; S.kinAw = w.kinAw; S.kinEvolve = w.kinEvolve; S.gacha = w.gacha; S.starMax = w.starMax || 5;
  S.elements = w.elements || {}; S.sets = w.sets || {}; S.grades = w.grades || {}; S.bagCosts = w.bagCosts || []; S.bagStep = w.bagStep || 10; S.dexGroups = w.dexGroups || {}; S.stampMaps = w.stampMaps || {}; S.stampTiers = w.stampTiers || [];
  S.passives = w.passives || []; S.skillMax = w.skillMax || 10; S.passiveMax = w.passiveMax || 10; S.skillReset = w.skillReset || 500; S.fashion = w.fashion || null; S.resetDia = w.resetDia || { free: 30, stat: 50, skill: 50, soul: 100 };
  S.soulPerks = w.soulPerks || {}; S.soulReset = w.soulReset || 0; S.rebirth = w.rebirth || { max: 10 }; S.ultra = w.ultra || null;
  S.runeInfo = w.runes || { kinds: {}, slots: [], max: 6, dust: { grind: [], reroll: [], cache: 0 } };
  setupSkills();
}
// job change or path change: new names and new skills on the hotbar
export function setJob(m) {
  S.jobNames = m.names; S.skills = m.skills;
  setupSkills();
  if (S.win && (S.win.kind === 'char' || S.win.kind === 'skills')) renderWin();
}
export function setGacha(m) {
  S.pity = m.pity || 0; if (m.gpt !== undefined) S.gpt = m.gpt;
  if (S.me) S.me.dia = m.dia;
  if (m.pick) { if (S.win && S.win.kind === 'gacha') { S.win.data = { res: m.res }; renderWin(); } return; }
  // the meteor scene first; the gacha window with the result list follows when it closes
  const show = () => { if (S.win && S.win.kind === 'gacha') { S.win.data = { res: m.res }; renderWin(); } else openWin('gacha', { res: m.res }); };
  closeWin();
  playSummon(m.res, S.kins, show, m.ticket ? null : () => S.send({ t: 'gacha', n: m.res.length === 10 ? 10 : 1 }));
}
// Astral Kin: what the aura and the spell do, in words (stronger with every star)
const starMult0 = (st) => 1 + 0.2 * (Math.max(1, st || 1) - 1);
// stars alone (a number) or a whole Kin: stars, rebirths and awakenings together
const starMult = (k) => (k && typeof k === 'object' ? starMult0(k.st) * (1 + (S.kinRb?.bonus || 0.1) * (k.rb || 0)) * (1 + (S.kinAw?.bonus || 0.05) * (k.aw || 0)) : starMult0(k));
const rbMark = (k) => (k?.rb ? '✦'.repeat(k.rb) + ' ' : '') + (k?.aw ? `✴️${k.aw} ` : '');
const AURA_TH = { speed: 'เดินเร็ว', atk: 'โจมตี', def: 'ป้องกัน', hp: 'HP', mp: 'MP', crit: 'คริติคอล', exp: 'EXP', gold: 'ทอง', cdr: 'คูลดาวน์สกิลลดลง' };
const pct1 = (v) => Math.round(v * 1000) / 10;
function auraText(def, st) {
  return Object.entries(def.aura || {}).map(([k, v]) => `${AURA_TH[k] || k} +${pct1(k === 'speed' ? v : v * starMult(st))}%`).join(' · ');
}
function spellText(def, st) {
  const sp = def.spell, m = starMult(st), out = [];
  if (!sp) return '';
  for (const [k, v] of Object.entries(sp.mod || {})) {
    if (k === 'aspd') out.push(`ตีเร็วขึ้น ${pct1(Math.min(0.5, (1 - v) * m))}%`);
    else out.push(`${k === 'speed' ? 'เดินเร็ว' : AURA_TH[k] || k} +${pct1((v - 1) * m)}%`);
  }
  if (sp.heal) out.push(`ฟื้น HP ${pct1(sp.heal * m)}%`);
  if (sp.mp) out.push(`ฟื้น MP ${pct1(sp.mp * m)}%`);
  if (sp.party) out.push('ฮีลเพื่อนในปาร์ตี้ใกล้ ๆ ด้วย');
  if (sp.stop) out.push(`มอนสเตอร์รอบตัว ${sp.stop.radius} ช่องหยุดนิ่ง ${sp.stop.dur} วิ (บอสครึ่งเดียว)`);
  if (sp.reset) out.push('รีเซ็ตคูลดาวน์สกิลทั้งหมด');
  if (sp.nuke) out.push(`โจมตีมอนสเตอร์รอบตัว ${sp.nuke.radius} ช่องแรง ${pct1(sp.nuke.mult * m)}% · กลืนมอนที่เลือดเหลือต่ำกว่า ${pct1(sp.nuke.exec)}% ทันที (ยกเว้นบอส)`);
  const urTxt = def.guard ? ` · ${def.gift ? '🐾 พิเศษ: กระโดดมาช่วยตอนกำลังจะล้ม' : '👼 พิเศษ: ตายแล้วฟื้น'} HP ${def.guardHp ? `${Math.round(def.guardHp * 100)}%` : 'เต็ม'} (ทุก ${Math.round(def.guard / starMult0(typeof st === 'object' ? st.st : st))} วิ)` : '';
  return `${sp.th}: ${out.join(' · ')}${sp.dur ? ` นาน ${sp.dur} วิ` : ''} (ทุก ${sp.cd} วิ)${urTxt}`;
}
const stars = (st) => '★'.repeat(st || 1) + '☆'.repeat(Math.max(0, (S.starMax || 5) - (st || 1)));
const gachaBtn = () => btn('💎 อัญเชิญ Astral Kin', () => openWin('gacha'));
const expedBtn = () => btn('🧭 ส่งคินไปสำรวจ', () => { S.send({ t: 'exped' }); openWin('exped', { pending: true }); });
export function setKins(m) {
  S.kinBox = m.box || []; S.dex = m.dex || {}; S.dexR = m.dexR || []; S.kinMax = m.max || 11; S.pity = m.pity || 0; S.gpt = m.gpt || 0; S.shards = m.shards || 0; S.gUp = m.up; S.gUpAt = Date.now() + (m.upLeft || 0) * 1000;
  if (isOpen('kinPanel')) renderKin(true);
  if (S.win && (S.win.kind === 'dex' || S.win.kind === 'gacha')) renderWin();
}
export function onJunk(m) {
  S.junk = m.sold ? null : m;
  if (!m.sold && !m.n) { S.junk = null; S.junkNote = 'ไม่มีอุปกรณ์ซ้ำให้ขาย · No spare gear to sell.'; } else S.junkNote = m.sold ? `ขายแล้ว ${m.sold} ชิ้น` : '';
  if (isOpen('bag')) renderBag();
}
export function setWb(m) {
  if (!m) return;
  S.wb = m;
  if (S.win && S.win.kind === 'quests') renderWin();
}
function setupSkills() {
  S.skills.forEach((sk, i) => {
    const b = $('btnSkill' + i);
    b.querySelector('.ic').replaceChildren(skIcon(sk.id));
    b.querySelector('small').textContent = sk.name;
    b.classList.toggle('tier', !!sk.tier);
    b.title = `${sk.name} (${i + 1}) · ${sk.mp} MP · ปลดล็อก Lv ${sk.lvl}${sk.tier ? ` (อาชีพ ${S.jobNames[sk.tier - 1]})` : ''}`;
  });
}
// Auto settings (used by auto-hunt and auto quest): which skills to cast and when to drink potions
function autoCfgBox() {
  const cfg = { off: [], hp: 35, mp: 20, ...((S.me && S.me.ac) || {}) };
  cfg.off = [...cfg.off];
  const save = () => { S.send({ t: 'autoCfg', ...cfg }); if (S.me) S.me.ac = { ...cfg, off: [...cfg.off] }; };
  const box = el('details', { class: 'autocfg', open: true });
  box.append(el('summary', { textContent: '⚙️ ตั้งค่าออโต้ · เลือกสกิลและการกินยา' }));
  box.append(el('p', { class: 'muted', textContent: 'แตะสกิลเพื่อเปิด/ปิด ออโต้จะใช้สกิลที่เปิดไว้ตามลำดับ (ฮีลเมื่อ HP ต่ำกว่า 60% · บัฟเมื่อหมดเวลา · สกิลโจมตีเมื่อเป้าหมายอยู่ในระยะ)' }));
  const grid = el('div', { class: 'acgrid' });
  const lvl = S.me ? S.me.lvl : 1, tier = (S.me && S.me.tier) || 1;
  S.skills.forEach((sk) => {
    const needJob = (sk.tier || 1) > tier, locked = sk.lvl > lvl || needJob;
    const b = el('button', { class: 'acsk' + (cfg.off.includes(sk.id) ? '' : ' on') + (locked ? ' locked' : '') });
    const paint = () => { const on = !cfg.off.includes(sk.id); b.classList.toggle('on', on); b.querySelector('.st').textContent = needJob ? 'ต้องเปลี่ยนอาชีพ' : locked ? `Lv ${sk.lvl}` : on ? 'ใช้' : 'ไม่ใช้'; };
    b.append(el('span', { class: 'ic' }, skIcon(sk.id)), el('span', { class: 'nm', textContent: sk.name }), el('span', { class: 'st' }));
    b.onclick = () => { const i = cfg.off.indexOf(sk.id); if (i >= 0) cfg.off.splice(i, 1); else cfg.off.push(sk.id); paint(); save(); };
    paint(); grid.append(b);
  });
  box.append(grid);
  const slider = (k, label) => {
    const out = el('b'), inp = el('input', { type: 'range', min: 0, max: 90, step: 5, value: cfg[k] });
    const show = () => { out.textContent = Number(inp.value) ? `ต่ำกว่า ${inp.value}%` : 'ไม่กิน'; };
    inp.oninput = show; inp.onchange = () => { cfg[k] = Number(inp.value); save(); };
    show();
    return el('label', { class: 'acrow' }, el('span', { textContent: label }), inp, out);
  };
  box.append(slider('hp', '❤️ กินยา HP เมื่อ'), slider('mp', '💧 กินยา MP เมื่อ'));
  return box;
}
export function setMap(map, myName) { S.map = map; S.myName = myName; S.hooks.cancelPlace?.(); }

const hide = (id) => $(id).classList.add('hidden');
const show = (id) => $(id).classList.remove('hidden');
const isOpen = (id) => !$(id).classList.contains('hidden');
export function closeWindows() { for (const id of ['bag', 'shop', 'kinPanel', 'pmenu']) hide(id); S.shop = null; closeWin(); }
export function anyWindowOpen() { return ['bag', 'shop', 'kinPanel', 'gwin'].some(isOpen); }

export function toggleBag() {
  if (isOpen('bag')) return hide('bag');
  hide('kinPanel');
  if (S.win && !['trade', 'vsetup'].includes(S.win.kind)) closeWin();
  show('bag');
  S.sel = null; S.bulk = null; renderBag(); // opening the bag always starts outside multi-select
}
export function toggleKin() {
  if (isOpen('kinPanel')) return hide('kinPanel');
  hide('bag'); hide('shop'); closeWin();
  show('kinPanel');
  renderKin(true);
}

// ------------------------------------------------------------------ data updates
export function setInv(inv, eq, eqp, m = {}) {
  S.inv = inv; S.eq = eq; S.eqp = eqp || {};
  S.cap = m.cap || INV_SLOTS; S.bagX = m.bagX || 0; S.set = m.set || null; S.junk = null;
  S.runes = m.runes || []; S.rslots = m.rslots || 0; S.as = m.as || {};
  if (S.bulk) S.bulk.clear(); // slots moved: choose again
  if (S.sel !== null && S.sel.i !== undefined && !inv[S.sel.i]) S.sel = null;
  refreshPots();
  if (isOpen('bag')) renderBag();
  if (isOpen('shop') && S.tab !== 'buy') renderShop();
  if (S.win && ['craft', 'trade', 'vsetup', 'char', 'look', 'runes', 'bank'].includes(S.win.kind)) renderWin();
  updateAdvice(true);
}

let lastKinKey = '', lastPartyKey = '', lastHotbar = '';
export function setMe(me) {
  const prev = S.me;
  S.me = me;
  updateAdvice();
  const tier = me.tier || 1;
  const hb = `${tier}`;
  if (hb !== lastHotbar) {
    lastHotbar = hb;
    $('actions').classList.toggle('base', tier < 2);
    $('actions').classList.toggle('t2', tier === 2);
  }
  S.skills.forEach((sk, i) => {
    const b = $('btnSkill' + i);
    const locked = myLvl() < sk.lvl || tier < (sk.tier || 1);
    b.classList.toggle('locked', locked);
    b.classList.toggle('off', !locked && me.mp < sk.mp);
    b.querySelector('small').textContent = locked ? `Lv ${sk.lvl}` : sk.name;
    b.querySelector('.cd').style.height = locked ? '0' : (100 * Math.min(1, me.cds[i] / sk.cd)) + '%';
  });
  const pcd = (100 * Math.min(1, me.pcd / 1.5)) + '%';
  $('btnHp').querySelector('.cd').style.height = pcd;
  $('btnMp').querySelector('.cd').style.height = pcd;
  const bf = $('buffs');
  const html = me.buffs.map((b) => `${b.id} ${b.left}`).join('|');
  if (bf.dataset.v !== html) {
    bf.dataset.v = html; bf.innerHTML = '';
    for (const b of me.buffs) {
      const span = el('span', {}, skIcon(b.id), ` ${b.name}${b.left ? ' ' + b.left + 's' : ''}`);
      if (b.id === 'doll') { span.className = 'click'; span.title = 'แตะเพื่อยกเลิก'; span.onclick = () => S.send({ t: 'undoll' }); }
      if (b.id === 'link') { span.className = 'click'; span.title = 'แตะเพื่อยกเลิก'; span.onclick = () => S.send({ t: 'unlink' }); }
      bf.append(span);
    }
    document.body.style.setProperty('--buffH', me.buffs.length ? bf.offsetHeight + 'px' : '0px'); // phones: the mini chat moves up by this much
  }
  $('bagGold').textContent = `💰 ${me.gold}`;
  $('shopGold').textContent = `💰 ${me.gold}`;
  if (isOpen('bag') && prev && (prev.lvl !== me.lvl || prev.atk !== me.atk || prev.def !== me.def || prev.mh !== me.mh)) renderBag();
  const kk = JSON.stringify([me.kin && { ...me.kin, bs: 0 }, me.sart, me.rb]); // life changes every second: patch that block alone
  if (isOpen('kinPanel') && kk !== lastKinKey) { lastKinKey = kk; renderKin(); }
  else if (isOpen('kinPanel') && me.kin?.bs) kinBsFill(document.querySelector('#kinPanel .kinbs'), me.kin.bs);
  if (me.party !== undefined) {
    const pk = JSON.stringify(me.party);
    if (pk !== lastPartyKey) { lastPartyKey = pk; renderParty(me.party); }
  }
  if (document.body.classList.contains('newbie') !== newbie()) { document.body.classList.toggle('newbie', newbie()); setTimeout(() => dispatchEvent(new Event('resize')), 0); }
  if (document.body.classList.contains('noauto') !== noAuto()) document.body.classList.toggle('noauto', noAuto());
  if (newbie()) questIntro();
  if (prev && prev.lvl < AUTO_LVL && me.lvl >= AUTO_LVL && !me.rb) openWin('autoUnlock');
  if (prev && prev.lvl < NEWBIE_LVL && me.lvl >= NEWBIE_LVL && !me.rb) openWin('unlock');
  const hunting = !!(me.auto && me.auto.startsWith('hunt:'));
  $('btnAuto').classList.toggle('on', !!me.auto && !hunting);
  $('btnHunt').classList.toggle('on', hunting);
  if (me.link) setBanner(`💞 กำลังสิงร่าง ${me.link}`, 'ออกจากร่าง', () => S.send({ t: 'unlink' }));
  else if (S.bannerKind === 'link') setBanner(null);
  else if (me.auto && S.bannerKind !== 'place') {
    const q = S.quests.list.find((x) => x.id === me.auto);
    const hk = hunting && me.auto.slice(5), hm = hk && hk !== '*' && S.hooks.mob(hk);
    const goTo = me.auto.startsWith('go:') && me.auto.slice(3), gw = goTo && S.world && S.world.find((x) => x.id === goTo);
    setBanner(hunting ? `🎯 ออโต้ล่า: ${hk === '*' ? 'ทุกตัวในแผนที่' : hm ? hm.name : hk}` : me.auto.startsWith('npc:') ? '🧭 กำลังเดินไปหา นายพรานรุก' : goTo ? `🗺️ กำลังเดินไป ${gw ? gw.name : goTo}` : me.auto === 'train' ? '🧭 ออโต้: ฝึกเลเวล' : `🧭 ออโต้: ${q ? q.name : 'เควส'}`, 'หยุด', () => S.send({ t: 'auto', q: null }), 'auto');
  } else if (!me.auto && S.bannerKind === 'auto') setBanner(null);
  if (S.win && S.win.kind === 'skills' && prev && (prev.spf !== me.spf || prev.lvl !== me.lvl)) renderWin();
  if (S.win && S.win.kind === 'char' && prev && (prev.lvl !== me.lvl || JSON.stringify(prev.life) !== JSON.stringify(me.life))) renderWin();
}

export function setBanner(text, label, onclick, kind = 'link') {
  const b = $('banner');
  document.body.classList.toggle('banner-on', !!text);
  if (!text) { hide('banner'); S.bannerKind = null; return; }
  if (S.bannerKind === kind && b.dataset.t === text) return;
  S.bannerKind = kind; b.dataset.t = text;
  b.innerHTML = '';
  b.append(text, label ? btn(label, onclick) : '');
  show('banner');
  placeBanner();
}
// keep the banner clear of the top-left status box (its power row grew taller than the CSS spot allows)
// the quest banner sits under the status/power row (game.js keepNotesClear puts the tips under the banner)
// new players (Lv 1–9) see only the story-quest essentials; everything else opens at Lv 10
export const NEWBIE_LVL = 10;
export const newbie = () => !!(S.me && S.me.lvl < NEWBIE_LVL && !S.me.rb);
// the auto systems (🧭 auto quest, 🎯 auto hunt, 🗺️ auto walk) open earlier, at Lv 5
export const AUTO_LVL = 5;
export const noAuto = () => !!(S.me && S.me.lvl < AUTO_LVL && !S.me.rb);
// shown once per character, the first time a new player is in the game
const inTraining = () => !!(S.map && String(S.map.id).startsWith('train#'));
function questIntro() {
  if (S.win || !S.myName || inTraining()) return; // the training ring has its own lesson card
  const k = 'lt.qintro.' + S.myName.toLowerCase();
  try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch { return; }
  setTimeout(() => { if (!S.win && !inTraining()) openWin('qintro'); }, 2500);
}
export function placeBanner() {
  const above = ['status', 'sStats'];
  for (const id of ['banner']) {
    const b = $(id);
    if (!b || b.classList.contains('hidden')) continue;
    b.style.top = '';
    const r = b.getBoundingClientRect();
    let bottom = 0;
    for (const o of above) {
      const e = $(o); if (!e || e.classList.contains('hidden')) continue;
      const s = e.getBoundingClientRect();
      if (s.width && s.right > r.left && s.left < r.right && s.top < r.bottom + 60) bottom = Math.max(bottom, s.bottom);
    }
    if (bottom && r.top < bottom + 4) b.style.top = `${Math.round(bottom + 4)}px`;
    above.push(id);
  }
}

// ------------------------------------------------------------------ party frame & quest tracker
function renderParty(party) {
  const box = $('party');
  if (!party) { hide('party'); return; }
  box.innerHTML = '';
  box.append(el('b', { textContent: '🤝 ปาร์ตี้' }));
  for (const m of party.members) {
    box.append(el('div', { class: 'pm' + (m.same ? '' : ' far') },
      el('b', { textContent: `${m.id === party.leader ? '👑' : ''}${m.n} Lv${m.l}${m.dead ? ' 💀' : ''}` }),
      m.same ? '' : el('small', { textContent: ` · ${m.map}` }),
      el('div', { class: 'bar hp' }, el('i', { style: `width:${(100 * m.hp) / m.mh}%` })),
      el('div', { class: 'bar mp' }, el('i', { style: `width:${(100 * m.mp) / m.mm}%` }))));
  }
  box.append(btn('ออกจากปาร์ตี้', () => S.send({ t: 'pleave' })));
  show('party');
}
export function setQuests(q) {
  S.quests = q;
  const tr = $('tracker');
  tr.innerHTML = '';
  for (const x of q.list.slice(0, 4)) {
    tr.append(el('div', { class: x.ready ? 'ready' : '' }, el('b', { textContent: x.name }), el('br'), x.ready ? `✅ กลับไปส่งที่ ${x.to}` : objText(x)));
  }
  tr.classList.toggle('hidden', !q.list.length);
  if (S.win && S.win.kind === 'quests') renderWin();
}
function objText(q) {
  const o = q.obj, it = (id) => (S.items[id] ? S.items[id].name : id);
  if (o.kill) return `ปราบ ${o.kill.replace(/_/g, ' ')} ${q.progress}`;
  if (o.collect) return `เก็บ ${it(o.collect)} ${q.progress}`;
  if (o.visit) return `เดินทางไป ${o.visit === 'isle' ? 'เกาะลอยฟ้าของคุณ' : o.visit}`;
  if (o.talk) return `คุยกับ ${q.to}`;
  if (o.level) return `เก็บเลเวล · Reach ${q.progress}`;
  if (o.enhance) return '🔨 ตีบวกอุปกรณ์ที่ ช่างตีเหล็กกาโร่ 1 ครั้ง';
  if (o.kin) return '🐾 มี Kin คู่หู 1 ตัว (ฟักไข่ 🥚 ในกระเป๋า)';
  if (o.gacha) return '💎 อัญเชิญ Astral Kin 1 ครั้ง (☰ → 💎 กาชา)';
  return q.progress;
}
export const questMarks = () => S.quests.marks || {};
export function setSceneList(list) { S.sceneList = list; if (S.win && S.win.kind === 'quests') renderWin(); }

// ------------------------------------------------------------------ bag
function renderBag() {
  const me = S.me;
  if (S.win && S.win.kind === 'char') renderWin(); // worn gear lives on the character page
  if (me) {
    const st = S.set;
    const setLine = st ? `<br><span class="setline${st.n >= 2 ? ' on' : ''}">${setNow(st)}</span>` : '';
    $('charStats').innerHTML = `<b>${jobTitle()}</b> · ATK <b>${me.atk}</b> · DEF <b>${me.def}</b> · HP ${me.mh} · MP ${me.mm}${setLine}`;
    $('bagChar').onclick = () => { S.sel = null; hide('bag'); openWin('char'); };
  }
  const grid = $('bagGrid');
  grid.innerHTML = '';
  for (let i = 0; i < (S.cap || INV_SLOTS); i++) {
    const s = S.inv[i], it = s && S.items[s.id];
    const c = el('div', { class: 'cell' + (it ? ' ' + tierClass(it) : '') + (S.sel && S.sel.i === i ? ' sel' : '') });
    if (it) {
      c.append(iconOf(it), gradeBadge(it));
      if (it.grade) c.classList.add('gr' + it.grade);
      if (s.n > 1) c.append(el('b', { textContent: s.n }));
      if (s.p && !it.rune) c.append(el('span', { class: 'plus', textContent: '+' + s.p }));
      c.title = plusName(it, s.p);
      if (S.bulk && S.bulk.has(i)) c.classList.add('picked');
      c.onclick = () => { if (S.bulk) { S.bulk.has(i) ? S.bulk.delete(i) : S.bulk.add(i); S.confirmDiscard = false; renderBag(); return; } S.sel = { i }; S.confirmDiscard = false; renderBag(); };
    }
    grid.append(c);
  }
  renderItemInfo();
}

// the bag's own buttons: they stay under the item details too
function bagTools(box) {
  const town = S.map && S.map.safe, cost = S.bagCosts[S.bagX];
    const row = el('div', { class: 'btns' });
    row.append(el('button', { id: 'btnJunk', textContent: '🧹 ขายอุปกรณ์ซ้ำ', disabled: !town, title: 'ขายอาวุธ/เกราะที่ไม่ได้ตีบวก และไม่ดีกว่าของที่ใส่อยู่ (ทำได้ในเมือง)', onclick: () => { S.junkNote = ''; S.send({ t: 'sellJunk', dry: true }); } }));
    if (cost) row.append(el('button', { id: 'btnBagUp', textContent: `🎒 +${S.bagStep} ช่อง (${cost}g)`, disabled: !S.me || S.me.gold < cost, title: 'ขยายกระเป๋า', onclick: () => S.send({ t: 'bagup' }) }));
    row.append(btn('🧺 จัดเรียง', () => S.send({ t: 'sortBag' })), btn('🔮 รูน', () => openWin('runes')), el('button', { id: 'btnBulk', textContent: '☑️ เลือกหลายชิ้น', title: 'เลือกหลายช่องเพื่อขายหรือทิ้งพร้อมกัน', onclick: () => { S.bulk = new Set(); S.sel = null; S.confirmDiscard = false; renderBag(); } }));
    box.append(row);
}
// choosing several slots to sell or throw away together
function renderBulk(box) {
  const town = S.map && S.map.safe, picks = [...S.bulk].filter((i) => S.inv[i]);
  const gold = picks.reduce((a, i) => a + (S.items[S.inv[i].id].sell || 0) * S.inv[i].n, 0), sellable = picks.filter((i) => S.items[S.inv[i].id].sell).length;
  box.append(el('div', { textContent: `☑️ แตะไอเทมเพื่อเลือก · เลือกแล้ว ${picks.length} ช่อง` }));
  const done = () => { S.bulk = null; S.confirmDiscard = false; renderBag(); };
  box.append(el('div', { class: 'btns' },
    el('button', { id: 'btnBulkSell', class: 'primary', textContent: `ขายที่เลือก (${gold}g)`, disabled: !town || !sellable, title: town ? '' : 'ขายของได้ในเมือง', onclick: () => { S.send({ t: 'bulk', a: 'sell', list: picks }); done(); } }),
    el('button', { id: 'btnBulkDrop', class: 'danger', textContent: S.confirmDiscard ? `ทิ้ง ${picks.length} ช่องจริงไหม?` : 'ทิ้งที่เลือก', disabled: !picks.length,
      onclick: () => { if (!S.confirmDiscard) { S.confirmDiscard = true; renderItemInfo(); return; } S.send({ t: 'bulk', a: 'discard', list: picks }); done(); } }),
    btn('เลือกทั้งหมด', () => { S.inv.forEach((_, i) => S.bulk.add(i)); S.confirmDiscard = false; renderBag(); }), btn('ยกเลิก', done)));
  if (picks.length > sellable && sellable) box.append(el('div', { class: 'muted', style: 'font-size:11px', textContent: `${picks.length - sellable} ช่องขายให้ร้านไม่ได้ จะยังอยู่ในกระเป๋า` }));
  if (!town) box.append(el('div', { class: 'muted', style: 'font-size:11px', textContent: 'ขายของได้ในเมือง · นอกเมืองทิ้งได้อย่างเดียว' }));
}
function renderItemInfo() {
  const box = $('itemInfo');
  box.innerHTML = '';
  if (S.bulk) return renderBulk(box);
  if (!S.sel) {
    const cap = S.cap || INV_SLOTS, town = S.map && S.map.safe;
    box.append(el('div', { textContent: `แตะไอเทมเพื่อดูรายละเอียด · Tap an item. (${S.inv.length}/${cap})` }));
    if (S.junk && S.junk.n) {
      box.append(el('div', { class: 'junk', textContent: `🧹 ขายอุปกรณ์ซ้ำ ${S.junk.n} ชิ้น ได้ ${S.junk.gold} gold: ${S.junk.names.join(', ')}${S.junk.n > S.junk.names.length ? ' …' : ''}` }),
        el('div', { class: 'btns' }, btn('✅ ยืนยันขาย', () => { S.send({ t: 'sellJunk' }); S.junk = null; }, 'primary'), btn('ยกเลิก', () => { S.junk = null; renderItemInfo(); })));
      return;
    }
    if (S.junkNote) box.append(el('div', { class: 'muted', textContent: S.junkNote }));
    bagTools(box);
    const as = S.as || {}, sw = (k, label) => el('div', { class: 'toggle' }, el('button', { id: 'as_' + k, class: as[k] ? 'on' : '', textContent: as[k] ? 'เปิด' : 'ปิด',
      onclick: () => S.send({ t: 'autoSell', gear: k === 'gear' ? !as.gear : !!as.gear, mats: k === 'mats' ? !as.mats : !!as.mats }) }), label);
    box.append(el('div', { class: 'muted', style: 'margin-top:6px', textContent: '🧹 ขายอัตโนมัติตอนมอนสเตอร์ดรอป (ได้ทองทันที ไม่กินช่องกระเป๋า):' }),
      sw('gear', 'อุปกรณ์ที่ไม่ดีกว่าของที่ใส่อยู่ หรืออาชีพอื่น'), sw('mats', 'วัตถุดิบจากมอนสเตอร์ (ยกเว้นของที่เควสต้องใช้)'));
    if (!town) box.append(el('div', { class: 'muted', style: 'font-size:11px', textContent: 'ขายของได้ในเมือง · ฝากของได้ที่ แม่ค้าโนริ' }));
    return;
  }
  if (S.sel.slot) {
    const it = S.items[S.eq[S.sel.slot]], pl = S.eqp[S.sel.slot] || 0;
    if (!it) return;
    box.append(el('b', { style: gradeCol(it) ? `color:${gradeCol(it)}` : '' }, iconOf(it), ` ${plusName(it, pl)} `, gradeBadge(it)), it.grade ? el('div', { class: 'muted', textContent: `ระดับ ${it.grade} · ${S.grades[it.grade]?.th || ''}` }) : '', el('div', {}, describe(it, pl)),
      el('div', { class: 'btns' }, btn('ถอด', () => { S.send({ t: 'unequip', slot: S.sel.slot }); S.sel = null; })));
    bagTools(box);
    return;
  }
  const i = S.sel.i, s = S.inv[i], it = s && S.items[s.id];
  if (!it) return;
  const btns = el('div', { class: 'btns' });
  if (it.type === 'equip') btns.append(btn('สวมใส่', () => { S.send({ t: 'equip', i }); S.sel = null; }));
  if (it.type === 'rune') btns.append(btn('🔮 ใส่/ย่อยรูน', () => openWin('runes')));
  if (it.type === 'use') btns.append(btn(it.use.kin ? 'ฟักไข่' : it.use.vendor ? 'ตั้งร้าน' : 'ใช้', () => S.send({ t: 'use', i })));
  if (potKind(s.id)) { // which potion the quick button drinks is the player's choice
    const on = bestPotion(potKind(s.id)) === s.id;
    btns.append(el('button', { textContent: on ? '✓ ปุ่มลัดใช้ยานี้' : 'ตั้งเป็นยาปุ่มลัด', disabled: on, onclick: () => { setPotion(s.id); renderBag(); } }));
  }
  if ((S.shop || (S.map && S.map.safe)) && it.sell) btns.append(btn(`ขาย (${it.sell * s.n}g)`, () => S.send({ t: 'sell', i, n: s.n })));
  btns.append(el('button', {
    class: 'danger', textContent: S.confirmDiscard ? 'ทิ้งจริงไหม?' : 'ทิ้ง',
    onclick: () => {
      if (!S.confirmDiscard) { S.confirmDiscard = true; renderItemInfo(); return; }
      S.send({ t: 'discard', i }); S.sel = null; S.confirmDiscard = false;
    },
  }));
  box.append(it.rune ? el('span', { class: 'runebig' }, iconOf(it)) : '', el('b', { style: gradeCol(it) ? `color:${gradeCol(it)}` : '' }, it.rune ? '' : iconOf(it), `${it.rune ? '' : ' '}${plusName(it, s.p)}${s.n > 1 ? ' ×' + s.n : ''} `, gradeBadge(it)), it.grade ? el('div', { class: 'muted', textContent: `ระดับ ${it.grade} · ${S.grades[it.grade]?.th || ''}` }) : '', el('div', {}, describe(it, s.p)), compareRow(it, s.p),
    el('div', { textContent: it.sell ? `ขายได้ ${it.sell} ทอง` : 'ขายให้ร้านค้าไม่ได้', style: 'opacity:.6;font-size:11px' }), btns);
  bagTools(box);
}

// ------------------------------------------------------------------ shop
export function openShop(m) {
  S.shop = m; S.tab = 'buy'; S.enhRes = null;
  hide('kinPanel'); closeWin();
  $('shopName').textContent = m.npc;
  $('shopText').textContent = m.text;
  show('shop');
  renderShop();
}
function renderShop() {
  if (!S.shop) return;
  $('tabBuy').classList.toggle('on', S.tab === 'buy');
  $('tabSell').classList.toggle('on', S.tab === 'sell');
  $('tabEnh').classList.toggle('on', S.tab === 'enh');
  $('tabEnh').classList.toggle('hidden', !S.shop.smith);
  const list = $('shopList');
  list.innerHTML = '';
  if (S.tab === 'enh') return renderEnhance(list);
  if (S.tab === 'buy') {
    for (const id of S.shop.items) {
      const it = S.items[id];
      const btns = [btn(it.dprice ? `💎${it.dprice}` : `${it.price}g`, () => S.send({ t: 'buy', id, n: 1 }))];
      if ((it.type === 'use' && !it.use.kin && !it.use.vendor) || it.type === 'seed') btns.push(btn('×5', () => S.send({ t: 'buy', id, n: 5 })));
      list.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, iconOf(it)),
        el('span', { class: 'nm' }, it.name, el('small', {}, describe(it)), compareRow(it)), ...btns));
    }
  } else {
    if (!S.inv.length) list.append(el('p', { textContent: 'กระเป๋าว่างเปล่า' }));
    S.inv.forEach((s, i) => {
      const it = S.items[s.id];
      if (!it.sell) return;
      const btns = [btn(`ขาย ${it.sell}g`, () => S.send({ t: 'sell', i, n: 1 }))];
      if (s.n > 1) btns.push(btn(`ขายหมด ${it.sell * s.n}g`, () => S.send({ t: 'sell', i, n: s.n })));
      list.append(el('div', { class: 'item' }, el('span', { class: 'ic' }, iconOf(it)),
        el('span', { class: 'nm' }, `${plusName(it, s.p)}${s.n > 1 ? ' ×' + s.n : ''}`, el('small', {}, it.type === 'equip' ? statText(it, s.p) || it.desc || '' : it.desc || '')), ...btns));
    });
  }
}

// ช่างตีเหล็กกาโร่: enhance (+1 … +15) with Upgrade Stones dropped by monsters
function renderEnhance(list) {
  const stones = count('upgrade_stone');
  const bless = count('blessed_stone');
  if (S.enhRes) {
    const r = S.enhRes;
    list.append(el('div', { class: 'enh-res ' + (r.ok ? 'ok' : 'bad'), textContent: r.ok ? `✨ สำเร็จ! ${r.name} +${r.to}` : r.to < r.from ? `💥 ล้มเหลว… ${r.name} ลดเหลือ +${r.to}` : `💨 ล้มเหลว… ${r.name} ยังเป็น +${r.to}` }));
  }
  list.append(el('p', { class: 'muted', textContent: `💠 หินตีบวก: ${stones} ก้อน (ดรอปจากมอนสเตอร์ทุกตัว บอสดรอป 2–4 ก้อน) · 💰 ${S.me ? S.me.gold : 0}` }),
    el('p', { class: 'muted', style: 'font-size:11px', textContent: 'ตีบวก +1 ถึง +6 ล้มเหลวก็ไม่ลด · ตั้งแต่ +7 ถ้าล้มเหลวจะลดลง 1 ขั้น · ของไม่มีวันแตก · ทุก + เพิ่มค่าพลัง 8% · +11 ถึง +15 สำเร็จยากมาก (5% ลงไปถึง 0.5%) แต่อาวุธจะแรงขึ้นทีละมาก: +15 แรงกว่า +10 ราว 60%' }));
  const rows = [];
  for (const slot of ['weapon', 'armor', 'acc']) if (S.eq[slot]) rows.push({ it: S.items[S.eq[slot]], plus: S.eqp[slot] || 0, msg: { eq: slot }, where: '(สวมอยู่)' });
  S.inv.forEach((s, i) => { const it = S.items[s.id]; if (it && it.type === 'equip' && !isFash(it) && it.slot !== 'relic') rows.push({ it, plus: s.p || 0, msg: { i }, where: '' }); });
  if (!rows.length) list.append(el('p', { textContent: 'ไม่มีอาวุธหรือเกราะให้ตีบวก' }));
  for (const r of rows) {
    const { it, plus } = r;
    const max = plus >= ENH_MAX;
    const need = enhStones(plus), gold = enhGold(it, plus);
    const can = !max && stones >= need && S.me && S.me.gold >= gold;
    const info = max ? `สูงสุดแล้ว +${ENH_MAX} 🌈` : `→ +${plus + 1} · โอกาส ${ENH_RATE[plus]}% · 💠×${need} · ${gold.toLocaleString()}g${plus >= 7 ? ` · ⚠️ ล้มเหลวลด 1 ขั้น · 🪬 กันแตกใช้ ×${enhBless(plus)} (มี ${bless})${bless >= enhBless(plus) ? ' ✅' : ''}` : ''}${plus >= 10 ? ' · ยากมาก' : ''}`;
    list.append(el('div', { class: 'item ' + tierClass(it) }, el('span', { class: 'ic' }, iconOf(it)),
      el('span', { class: 'nm' }, `${plusName(it, plus)} ${r.where}`, el('small', {}, `${statText(it, plus)}${max ? '' : ` → ${statText(it, plus + 1)}`}`), el('small', {}, info)),
      btn(max ? 'MAX' : '🔨 ตีบวก', () => { S.enhRes = null; S.send({ t: 'enhance', ...r.msg }); }, can ? 'primary' : 'off')));
  }
}
export function onEnhanced(m) {
  S.enhRes = m;
  if (isOpen('shop') && S.tab === 'enh') renderShop();
}

// ------------------------------------------------------------------ Kin
let kinAnim = 0;
function kinBsFill(n, bs) {
  if (!n) return n;
  n.querySelector('i').style.width = `${Math.max(0, Math.min(100, 100 * bs.hp / bs.mh))}%`;
  n.querySelector('.kbt').textContent = bs.ko ? `💫 หมดแรง พักอีก ${bs.ko} วินาที` : `HP ${bs.hp.toLocaleString()}/${bs.mh.toLocaleString()} · ATK ${bs.atk.toLocaleString()} · DEF ${bs.def.toLocaleString()}`;
  return n;
}
function renderKin(force) {
  const body = $('kinBody');
  const k = S.me && S.me.kin;
  if (force) lastKinKey = JSON.stringify([k, S.me && S.me.sart, S.me && S.me.rb]);
  body.innerHTML = '';
  const sealBtn = () => { const n = count('seal_crystal'); return n ? btn(`🔷 โยนผลึกใส่ตัวใกล้สุด (${n})`, () => { S.send({ t: 'use', id: 'seal_crystal' }); hide('kinPanel'); }) : ''; };
  const dexBtn = () => btn(`📘 สมุดคิน (${Object.values(S.dex || {}).filter((v) => v === 2).length}/${Object.values(S.kins).filter((x) => !x.rare).length})`, () => openWin('dex'));
  if (!k) {
    body.append(el('p', { textContent: 'คุณยังไม่มี Kin · You do not have a Kin yet.' }),
      el('p', { textContent: 'ซื้อ 🥚 ไข่ Kin จาก แม่ค้าโนริ แล้วฟักจากกระเป๋า หรือซื้อ 🔷 ผลึกผนึก (Seal Crystal) แล้วจับมอนสเตอร์ในทุ่ง: ตีให้ HP ต่ำ เลือกเป็นเป้าหมาย แล้วกดปุ่ม 🔷 จับ (ถ้าเลเวลสูงกว่ามันมาก ไม่ต้องตีก่อน กดปุ่ม 🔷 ด้านล่างได้เลย)' }),
      el('div', { class: 'btns' }, dexBtn(), sealBtn(), gachaBtn(), expedBtn()));
    return;
  }
  const def = S.kins[k.type];
  const elOf = (type) => { const e = S.elements[S.kins[type]?.el]; return e ? `${e.icon} ${EL_TH[S.kins[type].el] || e.name}` : ''; };
  const kinArt = pic('kin', k.type, S.kins[k.type]?.name), cv = kinArt || el('canvas', { width: 90, height: 80 });
  const pct = Math.floor((100 * k.exp) / k.need);
  const ai = k.ai;
  const sel = (key, val, opts) => {
    const s = el('select', { onchange: (e) => S.send({ t: 'kin', a: 'ai', [key]: key === 'healAt' ? Number(e.target.value) : e.target.value }) });
    for (const [v, label] of opts) s.append(el('option', { value: v, textContent: label, selected: String(v) === String(val) }));
    return s;
  };
  body.append(
    el('div', { class: 'kinhead' }, cv, el('div', {},
      el('b', { textContent: `${rbMark(k)}${k.sh ? '🌟 ' : ''}${k.evo ? 'ร่างโต ' : ''}${def.rare ? `${def.th} (${def.name})` : def.name}  Lv ${k.lvl}/${S.kinMaxLvl}` }),
      k.rb || k.aw ? el('div', { style: 'font-size:12px;color:#c98a1e;font-weight:600', textContent: `${k.rb ? `✦ จุติแล้ว ${k.rb}/${S.kinRb?.max || 5} ครั้ง (พลัง +${Math.round((S.kinRb?.bonus || 0.1) * 100 * k.rb)}%)` : ''}${k.rb && k.aw ? ' · ' : ''}${k.aw ? `✴️ ปลุกพลังขั้น ${k.aw}/${S.kinAw?.max || 5} (ออร่าและเวท +${Math.round((S.kinAw?.bonus || 0.05) * 100 * k.aw)}%)` : ''}` }) : '',
      k.lvl >= S.kinMaxLvl ? el('div', { style: 'font-size:12px;color:#2f7a3a;font-weight:600', textContent: (k.rb || 0) >= (S.kinRb?.max || 5) ? '🌟 โตเต็มที่และจุติครบแล้ว' : '🌟 โตเต็มที่แล้ว! ไปหา ผู้ดูแล Kin มายะ ในหมู่บ้านเพื่อจุติ (พลังถาวร +10%)' }) : '',
      def.rare ? el('div', { style: 'color:#b8860b;font-size:12px;font-weight:600', textContent: `${def.rare} ${stars(k.st)}` }) : '',
      def.rare ? el('div', { style: 'font-size:12px;color:#1f6f9a', textContent: `ออร่า: ${auraText(def, k)}` }) : '',
      def.rare ? el('div', { style: 'font-size:12px;color:#6a3fa0', textContent: `เวท: ${spellText(def, k)}` }) : '',
      k.bs ? kinBsFill(el('div', { class: 'kinbs' }, el('div', { class: 'bar hp' }, el('i')), el('div', { class: 'kbt' }),
        el('small', { class: 'muted', textContent: 'Kin โดนท่าโจมตีหมู่ของมอนสเตอร์ได้ · เลือดหมดจะพัก 30 วินาที (ไม่ตี ไม่มีออร่า) แล้วกลับมาเอง' })), k.bs) : '',
      el('div', { textContent: def.desc, style: 'font-size:12px;opacity:.85;margin-top:3px' }),
      el('div', { class: 'kinel', textContent: `ธาตุ ${elOf(k.type)} — ขณะ Kin อยู่ข้างตัว การโจมตีของคุณเป็นธาตุนี้ (ชนะทาง ×1.5 · แพ้ทาง ×0.75)` }),
      el('div', { class: 'bar xp', style: 'margin-top:6px' }, el('i', { style: `width:${pct}%` })),
      el('div', { textContent: `การเติบโต ${pct}% · สกิล: ${def.skill.name} · ${k.out ? 'ออกมาแล้ว' : 'พักอยู่'}${k.evo ? ' · 🌟 วิวัฒนาการแล้ว' : ` · วิวัฒนาการที่ Lv ${S.kinEvolve}`}`, style: 'font-size:11px;margin-top:3px;opacity:.8' }))),
    el('h4', { textContent: '🧠 ตั้งค่าคิน (AI)', style: 'margin:10px 0 4px;color:#ffe48a' }),
    el('div', { class: 'row2', style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px' },
      'พฤติกรรม', sel('mode', ai.mode, [['attack', '⚔️ โจมตีทุกตัวใกล้ๆ'], ['assist', '🤝 ช่วยเราตีเท่านั้น'], ['follow', '🕊️ เดินตามอย่างเดียว']]),
      'สกิล', sel('skill', ai.skill, [['always', 'ใช้ตลอด'], ['boss', 'เฉพาะบอส'], ['never', 'ไม่ใช้']]),
      'ฮีลเราเมื่อ HP ต่ำกว่า', sel('healAt', ai.healAt, [[30, '30% HP'], [50, '50% HP'], [70, '70% HP'], [90, '90% HP']])),
    el('div', { class: 'btns' },
      btn(k.out ? 'เก็บคิน' : 'เรียกคิน', () => S.send({ t: 'kin', a: 'out' })),
      count('kin_treat') && k.lvl < S.kinMaxLvl ? btn(`🍪 ให้ขนม (${count('kin_treat')})`, () => S.send({ t: 'use', id: 'kin_treat' })) : '',
      dexBtn(), sealBtn(), gachaBtn(), expedBtn()));
  // Super Kin: unlocked by 10 rebirths
  const SK = S.superKin;
  if (SK) {
    const rb = S.me.rb || 0, sec = el('div', { class: 'superkin' });
    sec.append(el('h4', { textContent: `🌟 Super Kin${k.sup ? ' · ตื่นแล้ว' : ''}`, style: 'margin:10px 0 4px;color:#ffd66e' }));
    if (rb < SK.rb) sec.append(el('p', { class: 'muted', style: 'font-size:12px', textContent: `🔒 ปลดล็อกเมื่อจุติครบ ${SK.rb} ครั้ง (ตอนนี้ ${rb}) · ปลุก Kin ให้แรงขึ้น ×${SK.atk} และได้ท่าพิเศษสุดโกง 1 ท่า` }));
    else {
      if (!k.sup) sec.append(el('div', { class: 'btns' }, btn(`🌟 ปลุก Super Kin (💎 ${SK.dia} + 🍪 ×${SK.treats})`, () => S.send({ t: 'kin', a: 'awaken' }), 'primary')));
      sec.append(el('p', { style: 'font-size:12px;opacity:.85', textContent: `ท่าพิเศษทำงานเมื่อ Super Kin อยู่ข้างตัว เลือกได้ 1 ท่า${S.me.sart ? ` · เปลี่ยนท่าใช้ ${SK.artCost.toLocaleString()} gold` : ' (ครั้งแรกฟรี)'}` }));
      const arts = el('div', { class: 'sarts' });
      for (const [id, a] of Object.entries(SK.arts)) {
        const on = S.me.sart === id;
        arts.append(el('button', { class: 'sart' + (on ? ' on' : ''), onclick: () => { if (!on) S.send({ t: 'kin', a: 'art', id }); } },
          el('b', { textContent: `${a.icon} ${a.th}` }), el('small', { textContent: a.about })));
      }
      sec.append(arts);
    }
    body.append(sec);
  }
  // the Kin box: captured and hatched Kin in reserve
  const box = S.kinBox || [];
  body.append(el('h4', { textContent: `📦 กล่อง Kin (${box.filter((b) => !S.kins[b.type]?.rare).length}/${S.kinMax || 11}) · Astral Kin ไม่กินที่`, style: 'margin:10px 0 4px;color:#ffe48a' }));
  if (!box.length) body.append(el('p', { class: 'muted', style: 'font-size:12px', textContent: 'ยังว่าง — จับมอนสเตอร์ด้วย 🔷 ผลึกผนึก (ซื้อที่ แม่ค้าโนริ 60g) เพื่อสะสมและสลับใช้ตามธาตุ' }));
  const list = el('div', { class: 'kinbox' });
  box.forEach((b, i) => {
    const d2 = S.kins[b.type] || { name: b.type };
    list.append(el('div', { class: 'kb' },
      el('span', { textContent: `${rbMark(b)}${b.sh ? '🌟 ' : ''}${b.evo ? 'ร่างโต ' : ''}${d2.rare ? `[${d2.rare}${'★'.repeat(b.st || 1)}] ${d2.th}` : d2.name} Lv ${b.lvl} · ${elOf(b.type)}` }),
      btn('สลับ', () => S.send({ t: 'kin', a: 'swap', i })),
      d2.rare ? '' : el('button', { class: 'danger', textContent: S.relAsk === i ? 'ปล่อยจริง?' : 'ปล่อย', onclick: () => { if (S.relAsk !== i) { S.relAsk = i; renderKin(true); return; } S.relAsk = null; S.send({ t: 'kin', a: 'release', i }); } })));
  });
  body.append(list);
  const g = kinArt ? null : cv.getContext('2d');
  const id = ++kinAnim;
  const loop = (t) => {
    if (id !== kinAnim || !isOpen('kinPanel')) return;
    if (kinArt) return;
    g.clearRect(0, 0, 90, 80);
    g.save(); g.translate(45, 66); g.scale(2, 2); drawKin(g, 0, 0, k.type, t / 1000, 1, k.evo, k.sh); g.restore();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------------ generic window
export function openWin(kind, data) {
  hide('shop'); hide('kinPanel'); hide('pmenu');
  if (!['trade', 'vsetup'].includes(kind)) hide('bag');
  S.win = { kind, data: data || {} };
  show('gwin');
  renderWin();
}
export function closeWin() {
  if (S.win && S.win.kind === 'trade' && S.win.data && !S.win.data.closed) S.send({ t: 'tcancel' });
  if (S.win && S.win.kind === 'skills') S.skPend = {}; // closing without confirming keeps the points
  S.win = null; hide('gwin');
}
function toggleWin(kind) {
  if (S.win && S.win.kind === kind) return closeWin();
  openWin(kind);
}
export const winKind = () => S.win && S.win.kind;

function renderWin() {
  const w = S.win;
  if (!w) return;
  const body = $('gwBody');
  const keepScroll = $('gwin').scrollTop;
  body.innerHTML = '';
  const title = (t) => ($('gwTitle').textContent = t);
  const R = RENDER[w.kind];
  if (R) R(body, w.data, title);
  $('gwin').scrollTop = keepScroll;
}

const GUIDE = [
  ['👋 เริ่มต้น', [
    'แตะพื้นเพื่อเดิน แตะมอนสเตอร์เพื่อโจมตี แตะ NPC เพื่อคุย แตะผู้เล่นคนอื่นเพื่อชวนเล่นด้วยกัน',
    'NPC ที่มี ❗ มีเควสให้รับ ส่วน ❓ คือเควสพร้อมส่ง เริ่มจาก ผู้เฒ่าโทโมะ กลางหมู่บ้าน',
    'กด 🧭 ให้ตัวละครเดินทำเควสเอง: เดินไปหา NPC รับ/ส่งเควส ตีมอนสเตอร์ เก็บของ และดื่มยาเมื่อ HP ต่ำ แตะพื้นเมื่อไหร่ก็หยุด',
  ]],
  ['⚔️ การต่อสู้', [
    'คีย์บอร์ด: เดินด้วย W A S D หรือลูกศร · ตีธรรมดา Numpad 0 หรือ Space (ตีเร็วแต่เบา) · สกิล Numpad 1–6 หรือ 1–6 · เปลี่ยนปุ่มได้ที่ ☰ → ⌨️ ตั้งค่าปุ่ม',
    'ปุ่มวงกลมใหญ่ขวาล่างคือสกิล ใช้ MP และมีคูลดาวน์ แรงกว่าตีธรรมดามาก สกิลใหม่ปลดล็อกที่ Lv 4 และ 8',
    '🍯 ยา HP และ 🍵 ยา MP (คีย์ Numpad 7 / 8 หรือ H / J) ซื้อได้ที่ แม่ค้าโนริ ไปหา แม่ค้าโนริ เพื่อรักษาฟรี',
    'มอนสเตอร์บางตัว (เช่น Thornboar, Duskwing) จะเข้ามาตีเองเมื่อเดินใกล้ ระวังโดนรุม!',
    'ตายแล้วจะฟื้นที่หมู่บ้าน ไม่เสียของ',
  ]],
  ['💪 อัปสเตตัส', [
    'ได้ 3 แต้มทุกเลเวล กดปุ่ม 💪 ข้างทอง (หรือ 🧝 Character) เพื่อเพิ่มแต้ม',
    'STR = พลังโจมตี (สายนักรบ) · INT = พลังเวท MP และสกิล/ฮีล (นักเวทใช้ INT แทน STR) · AGI = ตีเร็ว (นักฆ่าได้ ATK เพิ่มด้วย) · VIT = HP และ DEF · DEX = คริติคอล (สายเวทได้พลังเวทด้วย)',
    'รีเซ็ตแต้มฟรีก่อน Lv 30 (ชีวิตแรก) หลังจากนั้น 50 เพชร',
  ]],
  ['🗺️ แผนที่', [
    'Brightwell Village: เมืองปลอดภัย มีร้านค้าและ NPC ทั้งหมด',
    'Whisperleaf Meadow (Lv 1–8): ออกประตูวาร์ปฝั่งตะวันออกของเมือง มีบอส 👑 King Gelatus (Lv 8) ทางเหนือของทุ่ง',
    'Crystal Cavern (Lv 10–15): ทางเหนือของทุ่ง มีบอส Crystal Warden',
    'Glimmer Hollow (Lv 13–19): อุโมงค์ฝั่งตะวันตกของ Crystal Cavern มีบอส Hollow Matriarch',
    'Sunken Ruins (Lv 18+): ดันเจี้ยนในถ้ำ แยกห้องตามปาร์ตี้ มอนสเตอร์เกิดใหม่ · Starfall Highlands (Lv 25+): ประตูเหนือของเมือง',
    'โซนระดับสูง (Lv 45–100+): Emberwaste → Frostveil Tundra → Gloomwood → Stormspire Ridge → Abyssal Rift → Celestial Summit เดินจากประตูตะวันออกของ Starfall Highlands หรือคุย ผู้เฒ่าโทโมะ → 🧭 เดินทาง (Lv 40+) มอนสเตอร์แข็งขึ้นทุกเลเวล แต่ละโซนมีบอส อุปกรณ์ชุดใหม่ และเรลิกของตัวเอง',
    '🏰 ดันเจี้ยน (คุย แม่ค้าโนริ หรือไกด์ประจำแคมป์): 👹 โถงทรราช ล่าบอส 3 ตัว (Lv 45+) · 💰 คลังทองคำ หาเงิน (Lv 20+) · 🔮 วิหารรูน จบแล้วลุ้นรูนหายาก (Lv 20+) เข้าได้อย่างละ 2 รอบต่อวัน มอนสเตอร์ปรับเลเวลตามคุณ',
    '🌟 หลังจุติ: ได้แต้มวิญญาณ 1 แต้มต่อครั้ง ใช้ในหน้า 🧝 Character · ได้ EXP เร็วขึ้นจนกว่าจะกลับถึงเลเวลเดิม · จุติครั้งถัดไปต้องเลเวลสูงขึ้นครั้งละ 5',
  ]],
  ['🎒 ไอเทมและอุปกรณ์', [
    'กด 🎒 แล้วแตะอาวุธ/เกราะเพื่อสวมใส่',
    'ช่างตีเหล็กกาโร่ ขายอาวุธของอาชีพคุณทุกระดับ เกราะ และเครื่องประดับ — ตีมอนสเตอร์เก็บเงินแล้วไปซื้อได้เลย',
    'มอนสเตอร์ทุกตัวมีโอกาสดรอปอาวุธของอาชีพคุณ บอสดรอปบ่อยมาก',
    'ขายของที่ไม่ใช้กับร้านไหนก็ได้ (แท็บ Sell)',
  ]],
  ['🔨 ตีบวกอาวุธ/เกราะ (+1 ถึง +15)', [
    'มอนสเตอร์ทุกตัวมีโอกาสดรอป 💠 หินตีบวก (ตัวเลเวลสูงดรอปบ่อยขึ้น) บอสดรอปทีละ 2–4 ก้อน',
    'คุยกับ ช่างตีเหล็กกาโร่ แล้วกดแท็บ 🔨 ตีบวก เลือกอาวุธ เกราะ หรือเครื่องประดับ ใช้หิน + ทอง',
    'ทุก + เพิ่มค่าพลังของไอเทม 8% · +1 ถึง +6 ล้มเหลวก็ไม่ลด · ตั้งแต่ +7 ถ้าล้มเหลวลด 1 ขั้น · ของไม่มีวันแตก',
    '+11 ถึง +15 สำเร็จยากมาก (5% · 3% · 2% · 1% · 0.5%) ใช้หิน 5 ก้อนต่อครั้ง แต่อาวุธ +15 แรงกว่า +10 ราว 60% · Blessed Stone กันระดับลดได้',
    'อาวุธ +4 เรืองแสงฟ้า · +7 แสงทองมีประกาย · +10 แสงรุ้ง ทุกคนมองเห็น',
  ]],
  ['👗 แต่งตัว', [
    '☰ → 👗 แต่งตัว เลือกทรงผม สีผม สีตา สีชุด แล้วกดบันทึก ผู้เล่นคนอื่นเห็นทันที',
    'อาวุธและเกราะที่สวมเปลี่ยนรูปร่างตามจริง เช่น ดาบไม้ ดาบเหล็ก ดาบคริสตัล ดาบเงินโค้ง ไปจนถึงดาบเขี้ยวมังกร',
  ]],
  ['🎯 ออโต้ล่ามอน', [
    'ในทุ่งหรือดันเจี้ยน กด 🎯 (คีย์ G) แล้วเลือกมอนสเตอร์ที่อยากตี ตัวละครจะตีเฉพาะชนิดนั้นในแผนที่นี้',
    'ยังสู้กลับถ้ามีตัวอื่นมาตี และดื่มยาเองเมื่อ HP ต่ำ · แตะพื้นหรือกด 🎯 อีกครั้งเพื่อหยุด',
  ]],
  ['⚔️ ดวล PvP', [
    'แตะผู้เล่นคนอื่น → ⚔️ ท้าดวล อีกฝ่ายกดรับแล้วนับถอยหลัง 3 วินาที',
    'ตีกันด้วยตีธรรมดาและสกิล ใครเหลือ HP 10% ก่อนแพ้ ไม่มีใครตาย ไม่เสีย EXP หรือของ',
    'จบเมื่อหมดเวลา 2 นาที, กดยอมแพ้, เดินห่างกันเกิน 15 ช่อง หรือออกจากเกม',
  ]],
  ['🐾 คู่หู Kin และการจับมอนสเตอร์', [
    'ซื้อ 🥚 ไข่ Kin (150 ทอง) จาก แม่ค้าโนริ แล้วกดใช้ในกระเป๋าเพื่อฟัก',
    'Kin ช่วยสู้ มีสกิลของตัวเอง ตั้ง AI ได้ในหน้าต่าง 🐾 และวิวัฒนาการที่ Lv 15',
    '🔷 จับมอนสเตอร์: ซื้อผลึกผนึก (Seal Crystal 60 ทอง) จาก แม่ค้าโนริ → ตีมอนสเตอร์ให้ HP ต่ำ → กดปุ่ม "🔷 จับ" ใต้ชื่อเป้าหมาย ยิ่ง HP ต่ำยิ่งติดง่าย บอสจับยากมาก',
    'มอนสเตอร์ที่จับได้กลายเป็น Kin เก็บได้สูงสุด 12 ตัว สลับตัวที่ใช้ได้ในหน้าต่าง 🐾 · 📘 Kin Dex บันทึกตัวที่เจอและจับแล้ว จับครบแต่ละแผนที่รับรางวัล',
    'ธาตุ: 💧น้ำ > 🔥ไฟ > 🌿พืช > 💧น้ำ และ ✨แสง ⇄ 🌙มืด · การโจมตีของคุณใช้ธาตุของ Kin ที่อยู่ข้างตัว ชนะทางดาเมจ ×1.5 (ตัวเลขสีฟ้า ▲) แพ้ทาง ×0.75 (▽)',
    '🌟 มอนสเตอร์ดาวประกาย: โอกาสเจอ 1 ใน 200 เลือดเยอะกว่า ให้ EXP/ทอง 3 เท่า ถ้าจับได้จะเป็น Kin ที่แรงกว่าปกติ 15%',
  ]],
  ['📅 ภารกิจรายวัน บอสโลก และชุดเซ็ต', [
    'เปิด 📜 เควส จะเห็นภารกิจรายวัน 3 อย่าง ทำเสร็จกดรับรางวัล ครบ 3 อย่างรับโบนัสเพิ่ม เปลี่ยนใหม่ทุกวัน',
    '🌕 บอสโลก Moonfall Titan ปรากฏทางเหนือของ Whisperleaf Meadow ทุก 30 นาที อยู่ 15 นาที ทุกคนที่ช่วยตีได้ทอง หินตีบวก และผลึกผนึก',
    '🧩 ชุดเซ็ต: ใส่อาวุธ + เกราะ + เครื่องประดับชุดเดียวกัน (Iron, Crystal, Silver, Tidal, Star, Drake) 2 ชิ้น HP/DEF +8% · 3 ชิ้น ATK +10% เพิ่ม',
    '🎒 กระเป๋า: ปุ่ม "ขายอุปกรณ์ซ้ำ" ขายอาวุธ/เกราะที่ไม่ดีกว่าของที่ใส่อยู่ทีเดียว และขยายกระเป๋าได้ครั้งละ 10 ช่อง (ทำในเมือง)',
  ]],
  ['⛏️ อาชีพสายชีวิต', [
    'แตะสายแร่เพื่อขุด แตะพุ่มสมุนไพรเพื่อเก็บ แตะน้ำในบ่อเพื่อตกปลา',
    'นำวัตถุดิบไปคราฟต์ยาและอุปกรณ์กับ ช่างตีเหล็กกาโร่',
  ]],
  ['👥 เล่นกับเพื่อน', [
    'แตะผู้เล่นคนอื่น: 🤝 ปาร์ตี้ (ได้ EXP เพิ่ม), 💱 เทรด, 🏰 กิลด์, 💞 Soul Link (เข้าไปอยู่ในตัวเพื่อนเพื่อเพิ่มพลังให้)',
    'แชต: แท็บ ทั้งหมด / ปาร์ตี้ / กิลด์ / กระซิบ — พิมพ์ในแท็บไหนก็ส่งไปห้องนั้น ตัวเลขแดงบอกข้อความที่ยังไม่อ่าน',
    'กระซิบ: แตะผู้เล่น → 💬 ส่งข้อความ หรือพิมพ์ /w ชื่อ ข้อความ · /r ตอบคนที่กระซิบมาล่าสุด',
  ]],
  ['✨ ระบบพิเศษ', [
    '🎎 Shop Puppet: เปิดแผงขายของในเมือง ขายต่อแม้ออฟไลน์',
    '🪆 Doll: ไอเทมแปลงร่างเป็นมอนสเตอร์ มอนสเตอร์ทั่วไปจะไม่สนใจคุณ',
    '🎖️ Lv 20: บททดสอบ 3 ขั้นของ อาจารย์เคล (ล่า Pebblor → Warden Core → สู้ร่างเงาของอาจารย์เคล ตัวต่อตัว) แล้วเลือกสายอาชีพ 1 ใน 2 สาย สกิลต่างกัน เปลี่ยนสายภายหลังได้ 2,000 ทอง · Lv 40 เลื่อนขั้นสุดท้าย',
    '🕳️ Glimmer Hollow (Lv 13–19): อุโมงค์ฝั่งตะวันตกของ Crystal Cavern มีเควสต่อเนื่อง 6 เควสจาก ผู้เฒ่าโทโมะ และบอส Hollow Matriarch',
    '🏮 อีเวนต์ตามฤดูกาล และ 🎁 รางวัลล็อกอินทุกวัน',
  ]],
];

let lookAnim = 0;
const runeMainText = (it) => { const k = S.runeInfo.kinds[it.rune.k]; return k ? `${RUNE_TH[it.rune.k] || k.label} +${Math.round((it.rune.lv >= 6 ? k.six : k.per * it.rune.lv) * 1000) / 10}%` : ''; };
const runeSubText = (it, seed) => runeSubs(it.rune.lv, seed).map(subText).join(' · ');
const runeText = (it, seed) => { const sub = seed ? runeSubText(it, seed) : ''; return runeMainText(it) + (sub ? ` · ${sub}` : it.rune.lv >= 2 && !seed ? ' · ออฟรองจะสุ่มเมื่อใส่' : ''); };
// a rune the character has set: "item id" or "item id:seed"
const setRune = (str) => { if (!str) return null; const [id, seed] = String(str).split(':'), it = S.items[id]; return it && it.rune ? { id, it, seed: Number(seed) || 0 } : null; };
const RUNE_TH = { atk: 'พลังโจมตี', def: 'พลังป้องกัน', hp: 'HP', mp: 'MP', crit: 'คริติคอล', aspd: 'ความเร็วโจมตี', gold: 'ทองจากมอนสเตอร์', exp: 'EXP' };
function runeSummary() {
  return (S.runes || []).map(setRune).filter(Boolean).map((r) => runeMainText(r.it)).join(' · ');
}

// ------------------------------------------------------------------ advice: one line that says what to do next
const HUNT_SPOTS = [[1, 'Whisperleaf Meadow (ออกประตูตะวันออกของหมู่บ้าน)'], [9, 'Crystal Cavern (ทางเหนือของทุ่ง)'], [12, 'Glimmer Hollow (อุโมงค์ตะวันตกในถ้ำ)'], [18, 'Sunken Ruins (ดันเจี้ยน)'], [25, 'Starfall Highlands (ประตูเหนือของหมู่บ้าน)'],
  [45, 'Emberwaste (ประตูตะวันออกของ Starfall Highlands หรือคุย แม่ค้าโนริ → 🧭 เดินทาง)'], [55, 'Frostveil Tundra (เหนือ Emberwaste)'], [65, 'Gloomwood (เหนือ Frostveil)'],
  [75, 'Stormspire Ridge (เหนือ Gloomwood)'], [85, 'Abyssal Rift (เหนือ Stormspire)'], [95, 'Celestial Summit (เหนือ Abyssal Rift)']];
const adviceOff = {};
let adviceAt = 0, adviceCur = null;
function findAdvice() {
  const me = S.me;
  if (!me || !S.inv) return null;
  const jw = JOB_WEAPON[S.job], out = [];
  const add = (key, text, go, label) => out.push({ key, text, go, label });
  if (me.spf > 0 && me.lvl >= 3) add('skill', `📘 มีแต้มสกิลเหลือ ${me.spf} แต้ม`, () => openWin('skills'), 'อัปสกิล');
  if (me.sfree > 0) add('stat', `💪 มีแต้มสเตตัสเหลือ ${me.sfree} แต้ม`, () => openWin('char'), 'อัปเลย');
  // better gear lying in the bag
  let best = null;
  S.inv.forEach((sl, i) => {
    const it = S.items[sl.id];
    if (!it || it.type !== 'equip' || isFash(it) || (it.lvl || 0) > myLvl() || (it.wtype && it.wtype !== jw)) return;
    const cur = S.items[S.eq[it.slot]];
    if ((!cur || (it.tier || 0) > (cur.tier || 0)) && (!best || (it.tier || 0) > (S.items[S.inv[best].id].tier || 0))) best = i;
  });
  if (best !== null) { const it = S.items[S.inv[best].id]; add('gear:' + S.inv[best].id, `🗡️ มี ${it.name} ที่ดีกว่าของที่ใส่อยู่ในกระเป๋า`, () => S.send({ t: 'equip', i: S.inv.findIndex((x) => x.id === it.id) }), 'สวมใส่'); }
  // runes
  const runes = S.inv.filter((x) => S.items[x.id]?.type === 'rune');
  const used = new Set((S.runes || []).map(setRune).filter(Boolean).map((r) => r.it.rune.k));
  if (runes.some((x) => !used.has(S.items[x.id].rune.k)) && (S.runes || []).some((x, i) => i < S.rslots && !x)) add('rune', '🔮 มีช่องรูนว่างและมีรูนในกระเป๋า', () => openWin('runes'), 'ใส่รูน');
  else if (count('rune_dust') >= (S.runeInfo.dust.cache || Infinity)) add('dust', '✨ ผงรูนพอแลก Rune Cache แล้ว', () => openWin('runes'), 'แลก');
  const q = S.quests && S.quests.list ? S.quests.list : [];
  const ready = q.find((x) => x.ready);
  if (ready) add('qready:' + ready.id, newbie() ? `✅ เควส "${ready.name}" พร้อมส่ง — เดินตามลูกศรสีทองไปส่งได้เลย` : `✅ เควส "${ready.name}" พร้อมส่งแล้ว`, newbie() ? null : () => S.send({ t: 'auto' }), 'ไปส่งเควส');
  if (me.lvl >= 20 && (me.tier || 1) < 2 && !q.some((x) => x.job)) add('job', '🎖️ Lv 20 แล้ว! ไปหา อาจารย์เคล ในหมู่บ้านเพื่อเปลี่ยนอาชีพ', S.map && S.map.id === 'town' ? () => S.send({ t: 'npc', id: 'n6' }) : null, 'พาไป');
  const cap = S.cap || 30;
  if (S.inv.length >= cap - 3) add('bag', S.as && (S.as.gear || S.as.mats) ? `🎒 กระเป๋าใกล้เต็ม (${S.inv.length}/${cap})` : `🎒 กระเป๋าใกล้เต็ม (${S.inv.length}/${cap}) เปิด "ขายอัตโนมัติ" ในกระเป๋าได้`, () => toggleBag(), 'เปิดกระเป๋า');
  if (!me.kin && me.gold >= 150 && me.lvl >= 2) add('kin', '🥚 มีทองพอซื้อไข่ Kin (150) จาก แม่ค้าโนริ แล้ว คู่หูจะช่วยตี', null);
  const dl = S.quests && S.quests.daily;
  if (dl && dl.list && dl.list.some((m) => m.c >= m.n && !m.got)) add('daily', '🎁 ภารกิจรายวันสำเร็จแล้ว กดรับรางวัล', () => openWin('quests'), 'รับรางวัล');
  const marks = S.quests && S.quests.marks ? Object.values(S.quests.marks) : [];
  if (!q.length && marks.includes('!')) add('qnew', newbie() ? '❗ มีเควสใหม่ให้รับ — เดินตามลูกศรสีทองไปหา NPC ที่มี ❗' : '❗ มีเควสใหม่ให้รับ กด 🧭 ให้ตัวละครเดินไปเอง', newbie() ? null : () => S.send({ t: 'auto' }), 'พาไป');
  if (!q.length && !marks.includes('!') && S.map && S.map.safe) { const spot = [...HUNT_SPOTS].reverse().find(([l]) => me.lvl >= l); add('hunt:' + spot[0], `⚔️ ที่เก็บเลเวลแนะนำสำหรับ Lv ${me.lvl}: ${spot[1]}`, null); }
  const now = Date.now();
  // Lv 1–9: only advice about the story quests (and a full bag, which would lose quest items)
  const keep = newbie() ? (a) => /^(qready:|qnew|hunt:|bag)/.test(a.key) : () => true;
  return out.filter(keep).find((a) => !(adviceOff[a.key] > now)) || null;
}
function updateAdvice(force) {
  const now = Date.now(), box = $('advice');
  if (!box || (!force && now - adviceAt < 600)) return;
  adviceAt = now;
  const tipOn = !$('tip').classList.contains('hidden') || !$('train').classList.contains('hidden'), busy = ['duelBar', 'dialog', 'bag', 'shop', 'gwin', 'kinPanel', 'summon'].some((id) => $(id) && !$(id).classList.contains('hidden')) || (S.me && S.me.dead);
  const a = tipOn || busy ? null : findAdvice();
  adviceCur = a;
  if (!a) return box.classList.add('hidden');
  $('adviceText').textContent = a.text;
  $('adviceGo').classList.toggle('hidden', !a.go);
  $('adviceGo').textContent = (a.label || 'ไปเลย') + ' ›';
  box.classList.remove('hidden');
}
export function initAdvice() {
  $('adviceGo').onclick = () => { const a = adviceCur; if (a && a.go) { a.go(); adviceOff[a.key] = Date.now() + 20000; updateAdvice(true); } };
  $('adviceX').onclick = () => { if (adviceCur) adviceOff[adviceCur.key] = Date.now() + 15 * 60000; updateAdvice(true); };
}

const RENDER = {
  look(body, d, title) {
    title('👗 แต่งตัวละคร');
    const me = S.me || {};
    const cur = (S.lookDraft ||= (me.look ? [...me.look] : [0, 0, 0, 0]));
    const cv = el('canvas', { width: 120, height: 130 });
    body.append(el('div', { style: 'display:flex;justify-content:center' }, cv),
      el('p', { class: 'muted', style: 'text-align:center;font-size:11px', textContent: 'อาวุธและชุดที่สวมใส่จะเปลี่ยนหน้าตาตัวละครด้วย · ตีบวก +4 ขึ้นไปอาวุธจะเรืองแสง' }));
    const row = (label, i, opts, swatch) => {
      const g = el('div', { class: 'lookgrid' });
      opts.forEach((o, k) => g.append(el('button', {
        class: (swatch ? 'sw ' : '') + (cur[i] === k ? 'on' : ''), textContent: swatch ? '' : o, style: swatch ? `background:${o};--sw:${o}` : '',
        onclick: () => { cur[i] = k; renderWin(); },
      })));
      body.append(el('h4', { textContent: label }), g);
    };
    row('💇 ทรงผม', 0, ['คลาสสิก', 'ผมชี้', 'หางม้า', 'บ๊อบ', 'ผมยาว']);
    row('🎨 สีผม', 1, HAIR_COLS, true);
    row('👁️ สีตา', 2, EYE_COLS, true);
    row('👕 สีชุด', 3, OUTFIT_COLS, true);
    body.append(el('div', { class: 'btns' },
      btn('💾 บันทึก', () => { S.send({ t: 'look', look: cur }); S.lookDraft = null; closeWin(); }, 'primary'),
      btn('↺ ยกเลิก', () => { S.lookDraft = null; renderWin(); })));
    const g = cv.getContext('2d');
    const id = ++lookAnim;
    const loop = (t) => {
      if (id !== lookAnim || !S.win || S.win.kind !== 'look') return;
      g.clearRect(0, 0, 120, 130);
      g.save(); g.translate(60, 118); g.scale(2, 2);
      drawChar(g, 0, 0, { race: S.hooks.myRace(), job: S.job, dir: Math.sin(t / 1600) > 0 ? 1 : -1, tier: me.tier, cos: S.eq.cos, fit: S.eq.fit, look: cur, ...gearLook() }, t / 1000);
      g.restore();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },
  hunt(body, d, title) {
    title('🎯 ออโต้ล่ามอนสเตอร์');
    body.append(autoCfgBox());
    const types = (S.map && S.map.hunt) || [];
    if (S.map && S.map.instance && !S.map.safe) { // dungeons, the tower and other private halls: one button fights everything, floor after floor
      body.append(el('p', { class: 'muted', textContent: 'ในด่านส่วนตัว ออโต้จะตีทุกตัวรวมบอส และตีต่อเองทุกชั้นจนจบด่าน แตะพื้นเมื่ออยากคุมเอง · Auto fights everything here, bosses too, floor after floor.' }));
      body.append(el('div', { class: 'btns' }, btn('🌀 ออโต้ตลอดด่าน (รวมบอส)', () => { S.send({ t: 'auto', hunt: '*' }); closeWin(); }, 'primary')));
      return;
    }
    if (!types.length) { body.append(el('p', { textContent: 'แผนที่นี้ไม่มีมอนสเตอร์ ออกไปที่ทุ่งหรือดันเจี้ยนก่อน แล้วค่อยเปิดหน้าต่างนี้' })); return; }
    body.append(el('p', { class: 'muted', textContent: 'เลือกมอนสเตอร์ที่อยากให้ตีอัตโนมัติในแผนที่นี้ ตัวละครจะเดินหาและตีเฉพาะตัวนั้น สู้กลับเมื่อโดนตี และดื่มยาเมื่อ HP ต่ำ · แตะพื้นหรือกด 🎯 อีกครั้งเพื่อหยุด' }));
    const lvl = S.me ? S.me.lvl : 1;
    for (const k of types) {
      const mi = S.hooks.mob(k) || { name: k, lvl: '?' };
      const hard = mi.lvl > lvl + 3;
      body.append(el('div', { class: 'item' }, el('span', { class: 'ic', textContent: mi.boss ? '👑' : '👾' }),
        el('span', { class: 'nm' }, mi.name, el('small', { class: hard ? 'bad' : '', textContent: `Lv ${mi.lvl}${mi.boss ? ' · บอส' : ''}${hard ? ' · ⚠️ แรงกว่าคุณมาก' : ''}` })),
        btn('ตีตัวนี้', () => { S.send({ t: 'auto', hunt: k }); closeWin(); }, 'primary')));
    }
    body.append(el('div', { class: 'btns' }, btn('🌀 ตีทุกตัวในแผนที่ (ยกเว้นบอส)', () => { S.send({ t: 'auto', hunt: '*' }); closeWin(); })));
  },
  // first time in the game: the story quests come first
  qintro(body, d, title) {
    title('🌟 เริ่มการผจญภัย');
    body.append(el('div', { class: 'qintro' },
      el('p', { textContent: 'ยินดีต้อนรับสู่ Lumina! ช่วงแรกให้ทำ "เควสเนื้อเรื่อง" ก่อน — ได้ EXP เยอะที่สุด ได้ของ และพาไปรู้จักทุกระบบ' }),
      el('ol', {},
        el('li', { textContent: 'คุยกับ NPC ที่มี ❗ เหนือหัว (เริ่มที่ ผู้เฒ่าโทโมะ) เพื่อรับเควส' }),
        el('li', { textContent: 'เดินตาม ➜ ลูกศรสีทองที่เท้าตัวละคร มันชี้ไปยังเควสถัดไปเสมอ (กด 📜 ดูรายละเอียด)' }),
        el('li', { textContent: 'ทำเสร็จแล้วกลับไปส่งที่ NPC ที่มี ❓ เหนือหัว' })),
      el('p', { class: 'muted', textContent: `🔒 เมนูอื่น (กาชา Kin, กิลด์, อันดับ, งานล่ารายวัน ฯลฯ) จะเปิดเมื่อถึง Lv ${NEWBIE_LVL}` })),
      el('div', { class: 'btns' }, btn('👍 เข้าใจแล้ว ไปกันเลย', () => closeWin(), 'primary'), btn('📜 ดูเควส', () => openWin('quests'))));
  },
  autoUnlock(body, d, title) {
    title(`🎉 ถึง Lv ${AUTO_LVL} แล้ว! ปลดล็อกระบบออโต้`);
    body.append(el('ul', { class: 'unlock' },
      el('li', { textContent: '🧭 ออโต้เควส: กดแล้วตัวละครเดินไปทำเควสเนื้อเรื่องเอง' }),
      el('li', { textContent: '🎯 ออโต้ล่ามอน: เลือกมอนแล้วตีให้อัตโนมัติ' }),
      el('li', { textContent: '🗺️ แผนที่โลก: กดเดินไปแผนที่ไหนก็ได้อัตโนมัติ' })),
      el('p', { class: 'muted', textContent: 'แตะพื้นเมื่อไหร่ก็หยุดออโต้ได้ · ระบบอื่น (กาชา กิลด์ เควสประจำวัน) เปิดที่ Lv 10' }),
      el('div', { class: 'btns' }, btn('🧭 ลองออโต้เควส', () => { S.send({ t: 'auto' }); closeWin(); }, 'primary'), btn('ปิด', () => closeWin())));
  },
  unlock(body, d, title) {
    title(`🎉 ถึง Lv ${NEWBIE_LVL} แล้ว! ปลดล็อกระบบใหม่`);
    body.append(el('ul', { class: 'unlock' },
      el('li', { textContent: '📅 เควสประจำวัน: ภารกิจรายวัน + งานล่าจาก นายพรานรุก (วันละ 10 งาน ได้ 💎)' }),
      el('li', { textContent: '🐾 Kin คู่หู และ 💎 กาชา Astral Kin' }),
      el('li', { textContent: '🔮 รูน · 👑 บอส & ดรอป' }),
      el('li', { textContent: '🏰 กิลด์ · 🏆 อันดับ · 👥 คนออนไลน์ · 🤝 ชวนเพื่อน' })),
      el('p', { class: 'muted', textContent: 'เควสเนื้อเรื่องยังเป็นทางเก็บเลเวลที่ดีที่สุด เล่นต่อได้เลย!' }),
      el('div', { class: 'btns' }, btn('📅 ดูเควสประจำวัน', () => { S.qTab = 'daily'; openWin('quests'); }, 'primary'), btn('ปิด', () => closeWin())));
  },
  menu(body, d, title) {
    title('☰ เมนู');
    const go = (k) => () => openWin(k);
    // the red badge on ☰ means points are waiting: mark the entries that hold them, so the player sees where to go
    const need = (b, n, what) => { if (n > 0) { b.classList.add('need'); b.dataset.n = `${n > 99 ? '99+' : n} ${what}`; } return b; };
    // Lv 1–9: only what the story quests need; the rest opens at Lv 10
    const lock = newbie(), L = (x) => (lock ? '' : x), A = (x) => (noAuto() ? '' : x);
    if (lock) body.append(el('p', { class: 'muted newbie-note', textContent: `🔒 เมนูอื่นๆ (กาชา กิลด์ อันดับ รูน ฯลฯ) จะเปิดที่ Lv ${NEWBIE_LVL} — ตอนนี้ทำเควสเนื้อเรื่องก่อนนะ` }));
    body.append(el('div', { class: 'menu' },
      btn('📜 เควส', go('quests')), btn('📅 ล็อกอิน 7 วัน', () => S.send({ t: 'daily' })), need(btn('🧝 ตัวละคร', go('char')), S.me.sfree, 'แต้มสเตตัส'), btn('👗 แต่งตัว', go('look')), A(btn('🎯 ออโต้ล่ามอน', go('hunt'))), L(btn('🔮 รูน', go('runes'))),
      need(btn('📘 ตารางสกิล', go('skills')), S.me.lvl >= 3 ? S.me.spf : 0, 'แต้มสกิล'),
      L(btn('👑 บอส & ดรอป', () => { S.send({ t: 'bossInfo' }); openWin('bosses', { pending: true }); })),
      A(btn('🗺️ แผนที่โลก', () => { S.send({ t: 'world' }); openWin('world', { pending: true }); })),
      L(btn('👥 คนออนไลน์', () => { S.send({ t: 'online' }); openWin('online', { pending: true }); })),
      window.__guest?.() ? btn('🔑 บัญชี Guest ของฉัน', go('guest')) : '',
      btn('📧 ผูก Gmail กันบัญชีหาย', () => { S.send({ t: 'glink', a: 'status' }); openWin('gmail', { pending: true }); }),
      btn('💬 Discord รับ 💎200', () => { S.send({ t: 'dcode', a: 'info' }); openWin('discord', { pending: true }); }, 'primary'),
      btn('🐞 แจ้งบัค / 💡 เสนอไอเดีย', () => { S.send({ t: 'feedback', a: 'list' }); openWin('feedback', {}); }, 'primary'),
      L(btn('🤝 ชวนเพื่อน รับเพชร', () => { S.send({ t: 'ref' }); openWin('ref', { pending: true }); }, 'primary')),
      L(btn('💎 กาชา Astral Kin', go('gacha'))),
      btn('🎒 กระเป๋า', () => { closeWin(); toggleBag(); }), L(btn('🐾 คิน', () => { closeWin(); toggleKin(); })),
      L(btn('🏰 กิลด์', () => { S.send({ t: 'guild', a: 'info' }); openWin('guild', { pending: true }); })),
      L(btn('🏪 ตลาดกลาง', () => { S.send({ t: 'market' }); openWin('market', { pending: true }); })),
      L(btn('🏆 อันดับ', () => { S.send({ t: 'rank' }); openWin('rank', { pending: true }); })),
      L(btn('📮 สมุดแสตมป์', () => { S.send({ t: 'stamps' }); openWin('stamps', { pending: true }); })),
      L(btn('🎓 พี่เลี้ยง', () => { S.send({ t: 'mentor' }); openWin('mentor', { pending: true }); })),
      L(btn('🎖️ ฉายา', () => { S.send({ t: 'title' }); openWin('titles', { pending: true }); })),
      L(btn('🎫 สมุดฤดูกาล', () => { S.send({ t: 'bp' }); openWin('bp', { pending: true }); }, 'primary')),
      btn('📖 คู่มือเกม', go('guide')), btn('⌨️ ตั้งค่าปุ่ม', go('keys')), btn('🔊 เสียงและภาพ', go('sound')), btn('🎛 ปรับปุ่มและหน้าจอ', go('hud')), btn('💡 เริ่มคำแนะนำใหม่', () => { closeWin(); S.hooks.restartTips?.(); }),
      btn('❓ วิธีเล่น', go('help')),
      btn('🚪 ออกจากระบบ · Log out', () => { if (confirm('ออกจากระบบ? · Log out?')) { try { window.google?.accounts?.id?.disableAutoSelect(); } catch {} window.__logout?.(); location.replace('/play?nointro'); } })));
  },
  discord(body, d, title) {
    title('💬 Discord ชุมชน Lumina Tales');
    if (d.pending) return body.append(el('p', { class: 'muted', textContent: 'กำลังโหลด…' }));
    const url = d.url || 'https://discord.gg/kMUzPZVReU';
    body.append(el('p', { textContent: 'เข้าร่วม Discord เพื่อคุยกับผู้เล่นคนอื่น หาปาร์ตี้ หากิลด์ และติดตามข่าวอัปเดต' }));
    body.append(el('div', { class: 'btns' }, btn('💬 เปิด Discord', () => window.open(url, '_blank', 'noopener'), 'primary')));
    if (d.done) body.append(el('p', { textContent: d.msg || `✅ รับรางวัล 💎${d.dia || 200} แล้ว ขอบคุณที่เข้าร่วม!` }));
    else {
      body.append(el('p', { textContent: `🎁 รางวัลเข้า Discord: 💎${d.dia || 200} (ครั้งเดียวต่อตัวละคร) — ดูโค้ดลับในห้อง 📣-ประกาศ แล้วนำมาใส่ที่นี่` }));
      const inp = el('input', { type: 'text', maxLength: 40, placeholder: 'ใส่โค้ดจาก Discord', style: 'width:100%;padding:6px;font-size:16px' });
      const claim = () => { const c = inp.value.trim(); if (c) S.send({ t: 'dcode', code: c }); };
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') claim(); });
      body.append(inp, el('div', { class: 'btns' }, btn('🎁 รับรางวัล', claim, 'primary')));
    }
    if (d.msg && !d.done) body.append(el('p', { class: 'muted', textContent: d.msg }));
  },
  feedback(body, d, title) {
    title('🐞 แจ้งบัค / 💡 เสนอไอเดีย');
    const fb = S.fb || (S.fb = { k: 'bug', text: '' });
    if (d.ok && fb.sent !== d.ok) { fb.sent = d.ok; fb.text = ''; }
    const tabs = el('div', { class: 'btns fbkind' });
    const drawTabs = () => tabs.replaceChildren(
      btn('🐞 แจ้งบัค', () => { fb.k = 'bug'; drawTabs(); hint(); }, fb.k === 'bug' ? 'primary' : ''),
      btn('💡 เสนอไอเดีย', () => { fb.k = 'idea'; drawTabs(); hint(); }, fb.k === 'idea' ? 'primary' : ''));
    const ta = el('textarea', { id: 'fbText', maxLength: 600, rows: 5, style: 'width:100%;box-sizing:border-box;font:inherit;padding:8px;border-radius:8px' });
    ta.value = fb.text;
    const count = el('small', { class: 'muted' });
    const upd = () => { fb.text = ta.value; count.textContent = `${ta.value.length}/600`; };
    ta.oninput = upd; upd();
    const hint = () => { ta.placeholder = fb.k === 'bug'
      ? 'เกิดอะไรขึ้น? ทำอะไรอยู่ตอนนั้น? เช่น "กดขายของในร้าน ช่างตีเหล็กกาโร่ แล้วเงินไม่เพิ่ม"'
      : 'อยากให้เกมมีอะไรเพิ่ม? เช่น "อยากให้มีระบบตกปลา"'; };
    hint(); drawTabs();
    const err = el('p', { id: 'fbErr', class: 'bad' });
    const ok = d.ok ? el('p', { class: 'good', textContent: `✅ ส่งเรื่อง #${d.ok} แล้ว ทีมงานจะอ่านทุกเรื่อง ขอบคุณมาก!` }) : '';
    const send = btn('📨 ส่งถึงทีมงาน', () => {
      err.textContent = '';
      if (ta.value.trim().length < 5) { err.textContent = 'เขียนรายละเอียดอีกนิดนะ'; return; }
      S.send({ t: 'feedback', k: fb.k, text: ta.value, c: { dev: navigator.userAgent, scr: `${innerWidth}x${innerHeight}`, ping: parseInt(($('sPing')?.textContent || '').replace(/\D/g, '')) || 0 } });
    }, 'primary');
    body.append(el('p', { class: 'muted', textContent: 'ทีมงานอ่านทุกเรื่อง · ระบบแนบเลเวล แผนที่ ตำแหน่ง และรุ่นเครื่องให้อัตโนมัติ' }),
      tabs, ta, el('div', { class: 'row', style: 'justify-content:space-between' }, count), err, ok, el('div', { class: 'btns' }, send));
    const mine = d.mine || [];
    body.append(el('h4', { textContent: `📮 เรื่องที่คุณส่ง (${mine.length})` }));
    if (!mine.length) body.append(el('p', { class: 'muted', textContent: 'ยังไม่มี' }));
    for (const r of mine) body.append(el('div', { class: 'onrow' },
      el('b', { textContent: `${r.kind === 'idea' ? '💡' : '🐞'} #${r.id}` }),
      el('small', { textContent: r.text.length > 70 ? r.text.slice(0, 70) + '…' : r.text }),
      el('small', { class: 'where', textContent: r.status === 'closed' ? `✅ ตอบแล้ว${r.note ? ': ' + r.note : ''}` : '⏳ รอทีมงานอ่าน' })));
  },
  help(body, d, title) {
    title('❓ วิธีเล่น');
    const lines = [
      '👆 แตะพื้นเพื่อเดิน แตะมอนสเตอร์เพื่อโจมตี แตะ NPC เพื่อคุย',
      '👥 แตะผู้เล่นคนอื่นเพื่อชวนปาร์ตี้ แลกของ ชวนเข้ากิลด์ สิงร่าง และอื่นๆ',
      '⛏️ แตะสายแร่ พุ่มสมุนไพร หรือแหล่งน้ำเพื่อเก็บของ แล้วไปคราฟต์กับ ช่างตีเหล็กกาโร่',
      '📜 ❗ สีเหลือง = NPC มีเควสให้รับ · ❓ = เควสพร้อมส่ง',
      '🎎 ใช้ตุ๊กตาร้านค้าในหมู่บ้านเพื่อเปิดแผงขายของ ขายได้แม้ออฟไลน์',
      '🎖️ ที่ Lv 20 และ Lv 40 คุยกับ อาจารย์เคล เพื่อเปลี่ยนอาชีพขั้นต่อไปและรับสกิลใหม่',
      '⌨️ WASD / ลูกศร เดิน · Num 0 หรือ Space โจมตี · Num 1-6 หรือ 1-6 สกิล · Num 7/8 หรือ H/J ยา · F เควสอัตโนมัติ · I กระเป๋า · K คิน · Q เควส · M เมนู · Enter แชท — เปลี่ยนปุ่มได้ที่ ☰ → ⌨️',
      '💬 แท็บแชท: ทั้งหมด · ปาร์ตี้ · กิลด์ · กระซิบ · /p ปาร์ตี้ · /g กิลด์ · /w ชื่อ ข้อความ = กระซิบ · /r ตอบกลับ · /guild create ชื่อ = ตั้งกิลด์ · /isle ชื่อ = ไปเกาะเพื่อน · /leave ออกปาร์ตี้',
      '🔨 ช่างตีเหล็กกาโร่ ตีบวกอุปกรณ์ด้วย 💠 หินตีบวก · 👗 ☰ → แต่งตัว · 🎯 G ออโต้ล่ามอนที่เลือก · ⚔️ แตะผู้เล่นเพื่อท้าดวล',
    ];
    for (const l of lines) body.append(el('p', { textContent: l }));
  },
  hud(body, d, title) {
    title('🎛 ปรับปุ่มและหน้าจอ');
    const c = hudCfg();
    body.append(el('p', { class: 'muted', textContent: 'ลากหน้าต่างได้ที่แถบชื่อด้านบน (กระเป๋า ร้านค้า เมนู ลานประลอง คำแนะนำ) หน้าต่างที่ถูกบังจะจางลง กดปิดได้ทีละอัน' }));
    body.append(el('h4', { textContent: 'แสดง / ซ่อน' }));
    for (const [k, lab] of HUD_HIDE) body.append(el('div', { class: 'toggle' }, el('button', { id: 'hh_' + k, class: c.hide[k] ? '' : 'on', textContent: c.hide[k] ? 'ซ่อน' : 'แสดง', onclick: () => { setHide(k, !c.hide[k]); renderWin(); } }), lab));
    body.append(el('h4', { textContent: 'ขนาด' }));
    const cap = maxScale();
    if (cap < 1.29) body.append(el('p', { class: 'muted', style: 'font-size:11px', textContent: 'จอมือถือใช้ได้ถึงขนาดที่ปุ่มไม่ทับกัน ขนาดที่ใหญ่กว่านั้นใช้ได้บนแท็บเล็ตและคอมพิวเตอร์' }));
    for (const [k, lab] of HUD_SIZE) {
      const row = el('div', { class: 'sizes' }, el('span', { textContent: lab }));
      row.append(el('button', { class: c.size[k] ? '' : 'on', textContent: 'อัตโนมัติ', onclick: () => { setSize(k, 0); renderWin(); } }));
      for (const [name, z] of SIZES) { const big = z > cap + 0.01; row.append(el('button', { class: c.size[k] === z && !big ? 'on' : '', disabled: big, title: big ? 'จอนี้เล็กเกินไปสำหรับขนาดนี้' : '', textContent: name, onclick: () => { setSize(k, z); renderWin(); } })); }
      body.append(row);
    }
    body.append(el('div', { class: 'btns', style: 'margin-top:10px' }, btn('↺ คืนค่าเริ่มต้นทั้งหมด', () => { resetHud(); renderWin(); })));
    body.append(el('p', { class: 'muted', style: 'font-size:11px', textContent: 'ซ่อนปุ่มสกิลแล้วยังแตะมอนสเตอร์เพื่อโจมตีได้ และกดปุ่ม 🎛 ใต้ชื่อตัวละครเพื่อกลับมาหน้านี้ได้เสมอ' }));
  },
  sound(body, d, title) {
    title('🔊 เสียงและภาพ');
    const c = getSound();
    const toggle = (k, label) => el('label', { class: 'srow2' },
      el('input', { type: 'checkbox', checked: c[k], onchange: (e) => setSound({ [k]: e.target.checked }) }), ' ' + label);
    const vol = el('input', { type: 'range', min: 0, max: 100, value: Math.round(c.vol * 100), style: 'width:100%' });
    vol.oninput = () => setSound({ vol: vol.value / 100 });
    body.append(toggle('sfx', '🔔 เสียงเอฟเฟกต์ (ตี สกิล เลเวลอัป)'), toggle('music', '🎵 เพลงประกอบ (เปลี่ยนตามแผนที่)'),
      el('p', { textContent: '🔉 ความดัง' }), vol,
      el('h4', { textContent: '🎨 ภาพ' }),
      el('label', { class: 'srow2' }, el('input', { type: 'checkbox', checked: charOutline, onchange: (e) => setCharOutline(e.target.checked, true) }),
        ' ✏️ เส้นขอบตัวละครแบบการ์ตูน (ปิดได้ถ้าเครื่องกระตุก)'),
      el('h4', { textContent: '🔋 หน้าจอและแบต' }),
      el('label', { class: 'srow2' }, el('input', { type: 'checkbox', checked: getPower().wake, onchange: (e) => setPower({ wake: e.target.checked }) }),
        ' 💡 ไม่ให้จอดับเองระหว่างเล่น' + (getPower().wakeOk ? '' : ' (เบราว์เซอร์นี้ไม่รองรับ — ตั้งเวลาปิดจอในเครื่องแทน)')),
      el('label', { class: 'srow2' }, el('input', { type: 'checkbox', checked: getPower().saver, onchange: (e) => setPower({ saver: e.target.checked }) }),
        ' 🔋 โหมดประหยัดแบตตอนออโต้ (ไม่แตะจอ 1 นาที จอจะดำและหยุดวาดภาพ ออโต้ยังทำงาน แตะเพื่อกลับ)'),
      el('p', { class: 'muted', textContent: 'มือถือ: ถ้าไม่มีเสียง ให้ปิดโหมดเงียบ (สวิตช์ข้างเครื่อง) แล้วแตะหน้าจอหนึ่งครั้ง' }));
  },
  keys(body, d, title) {
    title('⌨️ ตั้งค่าปุ่ม');
    body.append(el('p', { class: 'muted', textContent: 'กดช่องปุ่มแล้วกดปุ่มบนคีย์บอร์ดที่ต้องการ · Esc = ยกเลิก · Backspace = ลบปุ่ม' }));
    const grid = el('div', { class: 'keys' });
    const binds = getBinds();
    for (const [a, label] of ACTIONS) {
      const row = el('div', { class: 'krow' }, el('span', { textContent: label }));
      for (const slot of [0, 1]) {
        const b = el('button', { class: 'kslot', textContent: keyLabel(binds[a][slot]) });
        b.onclick = () => {
          for (const x of grid.querySelectorAll('.kslot.wait')) x.classList.remove('wait');
          b.classList.add('wait'); b.textContent = 'กดปุ่ม…';
          S.hooks.captureKey((code) => {
            if (code === 'Escape') return openWin('keys');
            if (code === 'Enter' || code === 'NumpadEnter') return openWin('keys'); // Enter always opens chat
            setBind(a, slot, code === 'Backspace' || code === 'Delete' ? null : code);
            openWin('keys');
          });
        };
        row.append(b);
      }
      grid.append(row);
    }
    body.append(grid, btn('↺ คืนค่าเริ่มต้น', () => { resetBinds(); openWin('keys'); }));
  },
  guide(body, d, title) {
    title('📖 คู่มือเกม');
    const box = el('div', { class: 'guide' });
    for (const [h, lines] of GUIDE) { box.append(el('h4', { textContent: h })); for (const l of lines) box.append(el('p', { textContent: l })); }
    body.append(box);
  },
  quests(body, d, title) {
    title('📜 เควส');
    const q = S.quests, dl = q.daily;
    // two clear tabs: the story (main, job and side quests) and the daily things that start over at midnight
    const claim = dl && dl.list && (dl.list.some((e) => e.c >= e.n && !e.got) || (dl.list.every((e) => e.got) && !dl.bonus) || (dl.bounty && dl.bounty.ready));
    const tab = S.qTab === 'daily' ? 'daily' : 'story';
    body.append(el('div', { class: 'tabs qtabs' },
      btn('📖 เควสเนื้อเรื่อง', () => { S.qTab = 'story'; renderWin(); }, tab === 'story' ? 'on' : ''),
      btn(`📅 เควสประจำวัน${claim ? ' 🎁' : ''}`, () => { S.qTab = 'daily'; renderWin(); }, tab === 'daily' ? 'on' : '')));
    if (tab === 'story') {
      body.append(el('p', { class: 'muted', textContent: newbie() ? 'เควสเนื้อเรื่องพาคุณเดินเรื่องและให้ EXP มากที่สุด เดินตาม ➜ ลูกศรสีทองที่เท้าตัวละครได้เลย' : 'เควสเนื้อเรื่องพาคุณเดินเรื่องและให้ EXP มากที่สุด กด 🧭 ทำเควสอัตโนมัติ แล้วตัวละครจะเดินไปทำเอง' }));
      if (!q.list.length) body.append(el('p', { textContent: newbie() ? 'ยังไม่มีเควส มองหา NPC ที่มี ❗ สีเหลืองบนหัว (ลูกศรสีทองชี้ทางให้)' : 'ยังไม่มีเควส มองหา NPC ที่มี ❗ สีเหลืองบนหัว หรือกด 🧭 ให้ตัวละครเดินไปรับเอง' }),
        noAuto() ? '' : btn('🧭 หาเควสให้หน่อย', () => { S.send({ t: 'auto' }); closeWin(); }));
      const card = (x) => el('div', { class: 'q' },
        el('b', { textContent: `${x.ch ? `Ch.${x.ch} · ` : x.job ? '🎖️ ' : '⭐ '}${x.name}` }),
        el('div', { class: x.ready ? 'ok' : '', textContent: x.ready ? `✅ เสร็จแล้ว! กลับไปส่งที่ ${x.to}` : objText(x) }),
        el('small', { textContent: x.text }),
        noAuto() ? el('div', { class: 'muted', textContent: `➜ เดินตามลูกศรสีทอง · 🧭 ออโต้เปิดที่ Lv ${AUTO_LVL}` }) : el('div', {}, el('button', { class: 'auto', textContent: S.me && S.me.auto === x.id ? '⏹ หยุดออโต้' : '🧭 ทำเควสอัตโนมัติ',
          onclick: () => { S.send(S.me && S.me.auto === x.id ? { t: 'auto', q: null } : { t: 'auto', q: x.id }); closeWin(); } })));
      const groups = [['📖 เนื้อเรื่องหลัก', q.list.filter((x) => x.ch)], ['🎖️ เปลี่ยนอาชีพ', q.list.filter((x) => !x.ch && x.job)], ['⭐ เควสเสริม', q.list.filter((x) => !x.ch && !x.job)]];
      for (const [h, xs] of groups) if (xs.length) { body.append(el('h4', { textContent: h })); for (const x of xs) body.append(card(x)); }
      body.append(el('p', { textContent: `เควสที่ทำสำเร็จ: ${q.done}`, style: 'opacity:.7;font-size:12px' }));
      // story replay: the scenes this character has seen
      body.append(el('h4', { textContent: '🎬 ดูเนื้อเรื่องย้อนหลัง' }));
      if (!S.sceneList) { S.sceneList = []; S.send({ t: 'scene' }); }
      if (!S.sceneList.length) body.append(el('p', { class: 'muted', textContent: 'ฉากเนื้อเรื่องจะปรากฏเมื่อรับหรือส่งเควสหลัก แล้วดูย้อนหลังได้ที่นี่' }));
      else body.append(el('div', { class: 'scenelist' }, ...S.sceneList.map((x) => btn('▶ ' + x.title, () => { S.send({ t: 'scene', id: x.id }); closeWin(); }))));
      return;
    }
    body.append(el('p', { class: 'muted', textContent: '📅 ทุกอย่างในหน้านี้เริ่มใหม่ทุกวันตอนเที่ยงคืน (เวลาไทย) ทำให้ครบเพื่อรับ 💎 เพชร' }));
    // นายพรานรุก's hunting job
    const bt = dl && dl.bounty;
    if (bt) {
      body.append(el('h4', { textContent: `📋 งานล่าจาก นายพรานรุก (วันนี้ ${bt.done}/${bt.per})` }));
      if (bt.type) {
        const r = bt.reward;
        body.append(el('div', { class: 'q daily' },
          el('b', { textContent: `${bt.ready ? '🎁' : '🎯'} ล้ม ${bt.name} (Lv ${bt.lvl}) ${Math.min(bt.c, bt.n)}/${bt.n}` }),
          el('small', { textContent: ` ที่ ${bt.mapName} · รางวัล +${r.exp} EXP +${r.gold}g 💎${r.dia}` }),
          el('div', {}, bt.ready ? el('button', { class: 'auto claim', textContent: '🧭 กลับไปส่งงาน', onclick: () => { S.send({ t: 'bounty', a: 'npc' }); closeWin(); } })
            : el('button', { class: 'auto', textContent: '🧭 พาไปล่าอัตโนมัติ', onclick: () => { S.send({ t: 'bounty', a: 'go' }); closeWin(); } }))));
      } else if (bt.done < bt.per) {
        body.append(el('div', { class: 'q daily' },
          el('b', { textContent: '📋 ยังไม่ได้รับงาน' }), el('small', { textContent: ` รับงานล่า ${bt.n} ตัวจาก นายพรานรุก ในหมู่บ้าน ได้ EXP ทอง และ 💎2 ต่องาน` }),
          el('div', {}, el('button', { class: 'auto', textContent: '🧭 เดินไปหา นายพรานรุก', onclick: () => { S.send({ t: 'bounty', a: 'npc' }); closeWin(); } }))));
      } else body.append(el('p', { class: 'ok', textContent: `✅ วันนี้ทำงานล่าครบ ${bt.per} งานแล้ว พรุ่งนี้มาใหม่นะ` }));
    }
    if (dl && dl.list) {
      const rw = (r) => `+${r.gold}g${r.dia ? ` 💎${r.dia}` : ''} ${r.items.map(([id, n]) => `${S.items[id]?.icon || ''}×${n}`).join(' ')}`;
      body.append(el('h4', { textContent: '🏅 ภารกิจรายวัน · Daily missions' }));
      dl.list.forEach((e, i) => {
        const done = e.c >= e.n;
        body.append(el('div', { class: 'q daily' + (e.got ? ' got' : '') },
          el('b', { textContent: `${e.got ? '✅' : done ? '🎁' : '▫️'} ${e.th}` }), el('small', { textContent: ` ${Math.min(e.c, e.n)}/${e.n} · ${rw(e)}` }),
          done && !e.got ? el('button', { class: 'auto claim', textContent: 'รับรางวัล', onclick: () => S.send({ t: 'mclaim', k: i }) }) : ''));
      });
      const all = dl.list.length && dl.list.every((e) => e.got);
      body.append(el('div', { class: 'q daily' + (dl.bonus ? ' got' : '') },
        el('b', { textContent: `${dl.bonus ? '✅' : all ? '🎁' : '🏅'} ทำครบทุกภารกิจ` }), el('small', { textContent: ` ${rw(dl.bonusReward)}` }),
        all && !dl.bonus ? el('button', { class: 'auto claim', textContent: 'รับโบนัส', onclick: () => S.send({ t: 'mclaim', k: 'bonus' }) }) : ''));
    }
    if (S.wb) {
      const left = Math.max(0, Math.round((S.wb.at - Date.now()) / 60000));
      body.append(el('h4', { textContent: '🌕 บอสโลก · World boss' }),
        el('p', { class: S.wb.alive ? 'ok' : '', textContent: S.wb.alive ? `${S.wb.name} อยู่ทางเหนือของ ${S.wb.map} ตอนนี้! ทุกคนที่ช่วยตีได้รางวัล` : `${S.wb.name} จะปรากฏที่ ${S.wb.map} ในอีกประมาณ ${left} นาที (ทุก 30 นาที)` }));
    }
  },
  dex(body, d, title) {
    title('📘 สมุดคิน · Kin Dex');
    const dex = S.dex || {};
    body.append(el('p', { class: 'muted', textContent: 'มอนสเตอร์ที่เคยปราบจะถูกบันทึกว่า "เคยเจอ" · จับด้วย 🔷 ผลึกผนึกเพื่อบันทึกว่า "จับแล้ว" · จับครบทั้งแผนที่รับรางวัล' }),
      el('p', { class: 'muted', textContent: 'ธาตุ: 💧น้ำ ชนะ 🔥ไฟ · 🔥ไฟ ชนะ 🌿พืช · 🌿พืช ชนะ 💧น้ำ · ✨แสง กับ 🌙มืด ชนะทางกันและกัน (ชนะ ×1.5 แพ้ ×0.75)' }));
    const row = (type) => {
      const k = S.kins[type], st = dex[type] || 0, e = S.elements[k.el];
      return el('div', { class: 'dexrow s' + st }, el('span', { textContent: st === 2 ? '🔷' : st === 1 ? '👁️' : '❔' }),
        el('b', { textContent: st ? k.name : '???' }), el('small', { textContent: st ? `${e ? e.icon : ''} ${S.hooks.mob(type) ? 'Lv ' + S.hooks.mob(type).lvl : 'ฟักจากไข่'}${k.boss ? ' · บอส' : ''}` : '' }));
    };
    const grouped = new Set();
    for (const [gid, g] of Object.entries(S.dexGroups)) {
      const n = g.types.filter((t) => dex[t] === 2).length, claimed = (S.dexR || []).includes(gid);
      body.append(el('h4', { textContent: `${g.name} — ${n}/${g.types.length}` }));
      for (const t of g.types) { grouped.add(t); if (S.kins[t]) body.append(row(t)); }
      body.append(el('div', { class: 'btns' }, el('button', { textContent: claimed ? '✅ รับรางวัลแล้ว' : `🎁 รางวัล: ${g.gold}g ${g.items.map(([id, c]) => `${S.items[id]?.icon || ''}×${c}`).join(' ')}`, disabled: claimed || n < g.types.length, onclick: () => S.send({ t: 'dexClaim', g: gid }) })));
    }
    body.append(el('h4', { textContent: 'อื่น ๆ · ไข่และบอส' }));
    for (const t of Object.keys(S.kins)) if (!grouped.has(t) && !S.kins[t].rare) body.append(row(t));
  },
  char(body, d, title) {
    const me = S.me;
    title('🧝 ตัวละคร');
    { // paper doll: the character in the middle, gear on the left, fashion on the right
      const pick = S.dollSel || null;
      const box = (slot) => {
        const id = S.eq[slot], it = id && S.items[id], e = el('div', { class: `eslot${it ? ' full' : ''}${FASH().slots.includes(slot) ? ' fash' : ''}${pick === slot ? ' sel' : ''}` });
        e.dataset.slot = slot;
        if (it && gradeCol(it)) { e.style.borderColor = gradeCol(it); e.style.boxShadow = `0 0 0 2px ${gradeCol(it)}33 inset`; }
        e.append(it ? iconOf(it) : '', it ? gradeBadge(it) : '', el('i', { class: 'sl', textContent: SLOT_SHORT[slot] }), it && S.eqp[slot] ? el('span', { class: 'plus', textContent: '+' + S.eqp[slot] }) : '');
        e.onclick = () => { S.dollSel = pick === slot ? null : slot; renderWin(); };
        return e;
      };
      const dc = el('canvas', { width: 140, height: 164, class: 'dollcv' });
      body.append(el('div', { class: 'doll' },
        el('div', { class: 'dcol' }, el('small', { textContent: 'อุปกรณ์' }), ...['weapon', 'armor', 'acc', 'relic'].map(box)),
        el('div', { class: 'dmid' }, dc, el('b', { textContent: S.myName }), el('small', { textContent: `Lv ${me.lvl} · ${jobTitle()}` })),
        el('div', { class: 'dcol' }, el('small', { textContent: 'แฟชั่น' }), ...FASH().slots.map(box))));
      const dg = dc.getContext('2d');
      dg.save(); dg.translate(70, 142); dg.scale(2, 2);
      try { drawChar(dg, 0, 0, { race: S.hooks.myRace(), job: S.job, dir: 1, face: 0.5, tier: me.tier, weapon: S.items[S.eq.weapon]?.tier || 0, armor: S.items[S.eq.armor]?.tier || 0, cos: S.eq.cos, fit: S.eq.fit, look: me.look, ...gearLook() }, 1.3); } catch {}
      dg.restore();
      if (pick) {
        const it = S.items[S.eq[pick]], pl = S.eqp[pick] || 0, info = el('div', { class: 'iteminfo dinfo' });
        if (it) info.append(el('b', { style: gradeCol(it) ? `color:${gradeCol(it)}` : '' }, iconOf(it), ` ${plusName(it, pl)} `, gradeBadge(it)), el('div', {}, describe(it, pl)),
          el('div', { class: 'btns' }, btn('ถอด', () => { S.send({ t: 'unequip', slot: pick }); S.dollSel = null; })));
        else info.append(el('b', { textContent: `ช่อง${SLOT_NAME[pick]} ว่างอยู่` }),
          el('div', { class: 'muted', textContent: FASH().slots.includes(pick) ? 'ซื้อแฟชั่นได้ที่ ช่างตัดชุดมิระ ในหมู่บ้าน แล้วกด "สวมใส่" จากกระเป๋า' : 'กด "สวมใส่" ที่ของในกระเป๋าเพื่อใส่ช่องนี้' }),
          el('div', { class: 'btns' }, btn('🎒 เปิดกระเป๋า', () => { closeWin(); toggleBag(); })));
        body.append(info);
      } else body.append(el('div', { class: 'btns' }, btn('🎒 เปิดกระเป๋า', () => { closeWin(); toggleBag(); })));
      const fb = Math.round(fashNow() * 100);
      body.append(el('div', { class: 'dstat' },
        el('span', {}, 'ATK ', el('b', { textContent: me.atk })), el('span', {}, 'DEF ', el('b', { textContent: me.def })), el('span', {}, 'HP ', el('b', { textContent: me.mh })), el('span', {}, 'MP ', el('b', { textContent: me.mm })),
        el('span', {}, '⚡ ', el('b', { textContent: (me.cp || 0).toLocaleString() }))),
        el('p', { class: 'muted dfash', textContent: `👗 โบนัสแฟชั่นตอนนี้ ATK · DEF · HP +${fb}% (ใส่ครบ 5 ช่องได้สูงสุด +${Math.round(FASH().cap * 100)}%)` }));
    }
    const cv = el('canvas', { width: 90, height: 100 });
    body.append(el('div', { class: 'kinhead', style: 'display:flex;gap:10px;align-items:center' }, cv,
      el('div', {}, el('b', { textContent: `${S.myName} · ${jobTitle()}` }), el('br'),
        `เลเวล ${me.lvl}${me.rb ? ` · 🌟 จุติ ${me.rb} ครั้ง${me.ur ? ` · ${'🐦‍🔥'.repeat(me.ur)} Ultra ${me.ur}` : ''} (พลังทุกอย่าง +${Math.round(me.rb * 10 + (me.ur || 0) * (S.ultra ? S.ultra.bonus * 100 : 25))}%)` : ''} · EXP ${me.exp}/${me.need}`, el('br'), `⚡ พลังรบ ${(me.cp || 0).toLocaleString()}`, el('br'), `ATK ${me.atk} · DEF ${me.def} · HP ${me.mh} · MP ${me.mm}`, el('br'),
        `💰 ${me.gold}${me.guild ? ` · 🏰 ${me.guild}` : ''}`, el('br'),
        el('small', { textContent: `เส้นทางอาชีพ: ${S.jobNames.join(' → ')}`, style: 'opacity:.7' }), el('br'),
        el('small', { textContent: me.el && S.elements[me.el] ? `ธาตุโจมตี: ${S.elements[me.el].icon} ${EL_TH[me.el]} (จาก Kin)` : 'ธาตุโจมตี: ไม่มี (เรียก Kin ออกมาเพื่อรับธาตุ)', style: 'opacity:.7' }),
        S.set && S.set.n >= 2 ? el('div', { class: 'setline on', textContent: setNow(S.set) }) : '')));
    const g = cv.getContext('2d');
    g.save(); g.translate(45, 92); g.scale(1.3, 1.3);
    drawChar(g, 0, 0, { race: S.hooks.myRace(), job: S.job, dir: 1, tier: me.tier, weapon: S.items[S.eq.weapon]?.tier || 0, armor: S.items[S.eq.armor]?.tier || 0, cos: S.eq.cos, fit: S.eq.fit, look: me.look, ...gearLook() }, 0);
    g.restore();
    // status points
    const STATS = [
      ['str', 'STR', MAGIC_JOB() ? 'พลังโจมตี +0.4% (สายเวทใช้ INT เป็นหลัก)' : 'พลังโจมตี +1%'], ['agi', 'AGI', S.job === 'assassin' ? 'ตีเร็วขึ้น +1.5% · ATK +0.3%' : 'ตีเร็วขึ้น +1.5%'], ['vit', 'VIT', 'HP +1.5% · DEF +0.5%'],
      ['int', 'INT', MAGIC_JOB() ? 'พลังเวท (โจมตี) +1% · สกิล/ฮีล +1.5% · MP +2%' : 'MP +2% · สกิล/ฮีลแรงขึ้น +1%'], ['dex', 'DEX', MAGIC_JOB() ? 'คริติคอล +0.4% · พลังเวท +0.4% · สกิล +0.3%' : 'โอกาสคริติคอล +0.4%'],
    ];
    // points are placed here first and only spent when the player confirms: nothing is sent (or waited for) per tap
    const pend = (S.statPend ||= {});
    const pendN = Object.values(pend).reduce((x, y) => x + y, 0), left = Math.max(0, me.sfree - pendN);
    body.append(el('h4', { textContent: `💪 Status — เหลือ ${left} แต้ม${pendN ? ` (เลือกไว้ ${pendN} รอยืนยัน)` : ''} · ได้ 3 แต้มต่อเลเวล` }));
    // a suggested build for the job, and one tap to spread the free points along it (still confirmed below)
    const REC = { swordsman: { str: 0.5, vit: 0.3, agi: 0.2 }, archer: { str: 0.45, agi: 0.3, vit: 0.15, dex: 0.1 },
      mage: { int: 0.6, dex: 0.2, vit: 0.2 }, assassin: { agi: 0.4, str: 0.35, dex: 0.15, vit: 0.1 } }[S.job];
    if (REC) {
      const recText = Object.entries(REC).map(([k, v]) => `${k.toUpperCase()} ${Math.round(v * 100)}%`).join(' · ');
      const spread = () => {
        const add = {}; let given = 0;
        for (const [k, v] of Object.entries(REC)) { add[k] = Math.floor(left * v); given += add[k]; }
        add[Object.keys(REC)[0]] += left - given; // what rounding left over goes to the main stat
        for (const [k, n] of Object.entries(add)) if (n > 0) pend[k] = (pend[k] || 0) + n;
        renderWin();
      };
      const rec = el('div', { class: 'srec' }, el('span', { textContent: `💡 แนะนำ${jobTitle() ? ' ' + jobTitle() : ''}: ${recText}` }));
      if (left > 0) rec.append(el('button', { class: 'plus', textContent: `✨ แจก ${left} แต้มตามนี้`, onclick: spread }));
      body.append(rec);
      // fighters hit with STR; DEX only adds crit for them, which is easy to get wrong
      if (!MAGIC_JOB() && (me.stp.dex || 0) > (me.stp.str || 0) && (me.stp.dex || 0) >= 10)
        body.append(el('p', { class: 'bad', textContent: '⚠️ สายนี้ตีแรงขึ้นจาก STR · DEX เพิ่มแค่โอกาสคริติคอล ลอง ↺ รีเซ็ตแต้มแล้วลง STR' }));
    }
    const RACE_ST = RACE_LOOK[S.hooks.myRace()]?.st || {};
    const box = el('div', { class: 'stats' });
    for (const [k, label, desc] of STATS) {
      const step = (n, text, cls) => el('button', { class: cls, textContent: text, disabled: n > 0 ? left < 1 : !pend[k],
        onclick: () => { pend[k] = Math.max(0, (pend[k] || 0) + (n > 0 ? Math.min(n, left) : n)); if (!pend[k]) delete pend[k]; renderWin(); } });
      box.append(el('div', { class: 'srow' }, el('b', { textContent: label }),
        el('span', { class: 'sval' }, String(me.stp[k]), RACE_ST[k] ? el('i', { class: 'srace', title: 'แต้มติดตัวเผ่า', textContent: ` +${RACE_ST[k]}` }) : '', pend[k] ? el('i', { class: 'spend', textContent: ` +${pend[k]}` }) : ''),
        el('small', { textContent: desc }), step(-1, '−', 'plus minus'), step(1, '+1', 'plus'), step(5, '+5', 'plus')));
    }
    body.append(box);
    if (pendN) body.append(el('div', { class: 'btns sconfirm skconfirm' },
      el('button', { class: 'ok', textContent: `✅ ยืนยันอัป ${pendN} แต้ม`, onclick: () => {
        const cur = S.me; // the newest state: updates keep arriving while the window is open
        for (const [k, n] of Object.entries(pend)) { S.send({ t: 'stat', k, n }); cur.stp[k] = (cur.stp[k] || 0) + n; } // shown at once; the server's next update confirms it
        cur.sfree = Math.max(0, cur.sfree - pendN); S.statPend = {}; renderWin();
      } }),
      btn('ยกเลิก', () => { S.statPend = {}; renderWin(); })));
    body.append(el('p', { class: 'muted', textContent: `คริติคอล ${me.crit}% · ตีธรรมดาทุก ${me.aspd} วินาที` }),
      btn(me.lvl >= S.resetDia.free || me.rb || me.ur ? `↺ รีเซ็ตแต้ม (💎 ${S.resetDia.stat})` : `↺ รีเซ็ตแต้ม (ฟรีก่อน Lv ${S.resetDia.free})`, () => { S.statPend = {}; S.send({ t: 'stat', reset: true }); setTimeout(() => openWin('char'), 250); }));
    body.append(el('h4', { textContent: '🔮 รูน' }), el('p', { class: 'muted', textContent: runeSummary() || 'ยังไม่ได้ใส่รูน' }), btn('🔮 เปิดหน้ารูน', () => openWin('runes')));
    // rebirth: next requirement, catch-up bonus and soul perks
    body.append(el('h4', { textContent: `🌟 จุติ ${me.rb || 0}/${S.rebirth.max}${me.rb ? ` — แต้มวิญญาณเหลือ ${me.sof}` : ''}` }));
    body.append(el('p', { class: 'muted', textContent: (me.rb || 0) >= S.rebirth.max ? 'จุติครบทุกครั้งแล้ว' : `จุติครั้งถัดไปที่ Lv ${me.rbn} (คุยกับ อาจารย์เคล) · ได้พลังทุกอย่าง +10% และแต้มวิญญาณ 1 แต้ม${me.cu > 1 ? ` · ตอนนี้ได้ EXP ×${me.cu} จนกว่าจะกลับถึงเลเวลเดิม` : ''}` }));
    if (me.xm && me.xm < 1 && !me.ur) body.append(el('p', { class: 'muted', textContent: `⏳ ตั้งแต่จุติครั้งที่ 5 เลเวลขึ้นช้าลง: ตอนนี้ได้ EXP ${Math.round(me.xm * 100)}% ของปกติ` }));
    // Ultra Reborn: shown once every rebirth is done
    if (S.ultra && (me.rb || 0) >= S.rebirth.max) {
      const U = S.ultra, ur = me.ur || 0;
      body.append(el('h4', { textContent: `🐦‍🔥 Ultra Reborn ${ur}/${U.max}` }));
      body.append(el('p', { class: 'muted', textContent: ur >= U.max ? `Ultra Reborn ครบทุกรอบแล้ว · พลัง Ultra +${Math.round(U.bonus * ur * 100)}%`
        : `ถึง Lv ${U.lvl} แล้วคุยกับ อาจารย์เคล เพื่อเกิดใหม่จากเถ้าถ่าน: กลับ Lv 1 ได้พลังทุกอย่าง +${Math.round(U.bonus * 100)}% ถาวรต่อรอบ และสัญลักษณ์ 🐦‍🔥 หน้าชื่อ · อุปกรณ์เดิมใส่ได้ทันที · หลังจากนั้น EXP ได้ช้าลง ${U.expDiv} เท่า${ur ? ` · ตอนนี้พลัง Ultra +${Math.round(U.bonus * ur * 100)}%` : ''}` }));
    }
    if (me.rb) {
      const sbox = el('div', { class: 'stats' });
      for (const [k, pk] of Object.entries(S.soulPerks)) {
        const lv = (me.soul && me.soul[k]) || 0;
        sbox.append(el('div', { class: 'srow' }, el('b', {}, pic('passive', pk.id) || pk.icon), el('span', { class: 'sval', textContent: `${lv}/${pk.max}` }),
          el('small', { textContent: `${pk.th} · ${pk.desc}` }),
          el('button', { class: 'plus', textContent: '+1', disabled: me.sof < 1 || lv >= pk.max, onclick: () => { S.send({ t: 'soul', k }); setTimeout(() => openWin('char'), 250); } })));
      }
      body.append(sbox, btn(`↺ คืนแต้มวิญญาณ (💎 ${S.resetDia.soul})`, () => { S.send({ t: 'soulReset' }); setTimeout(() => openWin('char'), 250); }));
    }
    body.append(el('h4', { textContent: '🌿 สกิลอาชีพเสริม' }));
    const life = el('div', { class: 'life' });
    const icons = { mining: '⛏️', herb: '🌿', fishing: '🎣', craft: '🔨' };
    for (const [k, name] of Object.entries(S.life)) {
      const l = me.life[k], need = Math.floor(30 * Math.pow(l.l, 1.5));
      life.append(el('div', {}, `${icons[k]} ${name} Lv ${l.l}`, el('div', { class: 'bar xp' }, el('i', { style: `width:${(100 * l.e) / need}%` }))));
    }
    body.append(life);
    body.append(el('h4', { textContent: '✨ สกิล' }));
    for (const sk of S.skills) {
      const locked = myLvl() < sk.lvl || (me.tier || 1) < (sk.tier || 1);
      body.append(el('p', { class: locked ? 'bad' : '' }, skIcon(sk.id), ` ${sk.name} — ${sk.mp} MP, ${sk.cd}s${locked ? ` (Lv ${sk.lvl}${sk.tier ? ', ' + S.jobNames[sk.tier - 1] : ''})` : ''}`));
    }
  },
  runes(body, d, title) {
    title('🔮 รูน · Runes');
    const R = S.runeInfo, D = R.dust, dust = count('rune_dust');
    body.append(el('p', { class: 'muted', textContent: 'รูนมี 1 ถึง 6 ดาว ยิ่งมอนสเตอร์เลเวลสูงยิ่งได้ดาวสูง รูน 2 ดาวขึ้นไปมีออฟรองสุ่ม ใส่ได้ชนิดละ 1 ชิ้น รูนที่ไม่ใช้ย่อยเป็นผงรูนได้' }));
    const slots = el('div', { class: 'runeslots' });
    R.slots.forEach((lv, i) => {
      const r = setRune(S.runes[i]), it = r && r.it, open = i < S.rslots, cost = it ? D.reroll[it.rune.lv] : 0;
      slots.append(el('div', { class: 'runeslot' + (it ? ' on' : '') + (open ? '' : ' lock') },
        el('span', { class: 'ic' }, it ? iconOf(it) : open ? '➕' : '🔒'),
        it ? el('b', { textContent: it.name }) : el('span', { textContent: open ? 'ช่องว่าง' : `เปิดที่ Lv ${lv}` }),
        it ? el('div', {}, el('small', { textContent: runeMainText(it) }), ...runeSubs(it.rune.lv, r.seed).map((x) => el('small', { class: 'rsub', textContent: subText(x) }))) : '',
        it ? btn('ถอด', () => S.send({ t: 'rune', a: 'off', slot: i })) : '',
        it && cost ? el('button', { class: 'ghost', textContent: `สุ่มออฟรอง ✨${cost}`, disabled: dust < cost, onclick: () => S.send({ t: 'rune', a: 'reroll', slot: i }) }) : ''));
    });
    body.append(slots, el('p', { textContent: runeSummary() ? `ค่าหลักรวม: ${runeSummary()}` : 'ยังไม่มีโบนัสจากรูน', class: 'runesum' }));
    body.append(el('div', { class: 'runerow' }, el('span', { class: 'ic' }, '✨'), el('span', { class: 'nm' }, `ผงรูน ${dust}`, el('small', { textContent: `ผงรูน ${D.cache} แลก Rune Cache 1 กล่อง (รูน 3 ดาวขึ้นไป)` })),
      el('button', { id: 'btnDustCache', textContent: `แลก ✨${D.cache}`, disabled: dust < D.cache, onclick: () => S.send({ t: 'rune', a: 'cache' }) })));
    body.append(el('h4', { textContent: 'รูนในกระเป๋า' }));
    const list = S.inv.map((s, i) => ({ s, i, it: S.items[s.id] })).filter((x) => x.it && x.it.type === 'rune').sort((x, y) => y.it.rune.lv - x.it.rune.lv || (x.s.id < y.s.id ? -1 : 1));
    if (!list.length) body.append(el('p', { class: 'muted', textContent: 'ยังไม่มีรูน ออกไปล่ามอนสเตอร์ดูสิ!' }));
    const worn = S.runes.map(setRune);
    for (const { s, i, it } of list) {
      const r = it.rune, same = worn.findIndex((x) => x && x.it.rune.k === r.k), free = S.runes.findIndex((x, j) => j < S.rslots && !x), slot = same >= 0 ? same : free;
      body.append(el('div', { class: 'runerow rfuse' }, el('span', { class: 'ic' }, iconOf(it)),
        el('span', { class: 'nm' }, `${it.name}${s.n > 1 ? ' ×' + s.n : ''}`, el('small', { textContent: runeText(it, s.p) })),
        el('button', { textContent: same >= 0 ? 'ใส่แทน' : 'ใส่', disabled: slot < 0, title: slot < 0 ? 'ไม่มีช่องว่าง' : '', onclick: () => S.send({ t: 'rune', a: 'set', slot, i }) }),
        el('button', { class: 'ghost', textContent: `ย่อย ✨${D.grind[r.lv] * s.n}`, onclick: () => S.send({ t: 'rune', a: 'grind', i, n: 'all' }) })));
    }
  },
  bank(body, d, title) {
    title('📦 คลังเก็บของ · Storage');
    const items = d.items || [], cap = d.cap || 0;
    const row = (s, label, msg) => { const it = S.items[s.id]; return el('div', { class: 'runerow' }, el('span', {}, iconOf(it)),
      el('span', { class: 'nm' }, `${plusName(it, s.p)}${s.n > 1 ? ' ×' + s.n : ''}`, el('small', { textContent: it.type === 'equip' ? statText(it, s.p) || 'เรลิก' : it.type === 'rune' ? runeText(it, s.p) : '' })),
      s.n > 1 ? el('button', { class: 'ghost', textContent: label + ' 1', onclick: () => S.send({ ...msg, n: 1 }) }) : '', el('button', { textContent: s.n > 1 ? label + 'หมด' : label, onclick: () => S.send({ ...msg, n: 'all' }) })); };
    body.append(el('p', { class: 'muted', textContent: `ของในคลังไม่หายเมื่อตายหรือจุติ และใช้ร่วมกับกระเป๋าได้ทุกเมื่อที่มาหา แม่ค้าโนริ · คลัง ${items.length}/${cap} ช่อง · กระเป๋า ${S.inv.length}/${S.cap}` }),
      el('div', { class: 'btns' }, btn('📦 ฝากวัตถุดิบทั้งหมด', () => S.send({ t: 'bank', a: 'mats' })), btn('🧺 จัดเรียงกระเป๋า', () => S.send({ t: 'sortBag' }))));
    body.append(el('h4', { textContent: `ในคลัง (${items.length})` }));
    if (!items.length) body.append(el('p', { class: 'muted', textContent: 'คลังยังว่าง แตะ "ฝาก" ที่ของในกระเป๋าด้านล่าง' }));
    items.forEach((s, i) => body.append(row(s, 'ถอน', { t: 'bank', a: 'out', i })));
    body.append(el('h4', { textContent: `ในกระเป๋า (${S.inv.length})` }));
    S.inv.forEach((s, i) => { if (S.items[s.id]) body.append(row(s, 'ฝาก', { t: 'bank', a: 'in', i })); });
  },
  skills(body, d, title) {
    title('📘 ตารางสกิล · Skills');
    const me = S.me || {}, sk = me.sk || {}, lvl = me.lvl || 1, tier = me.tier || 1;
    // points are chosen first (+1 / −) and only sent when the player presses confirm, like the status points
    const pend = S.skPend || (S.skPend = {}), pendN = Object.values(pend).reduce((a, b) => a + b, 0);
    const free = Math.max(0, (me.spf || 0) - pendN);
    const pick = (id, maxLv, curLv) => el('span', { class: 'skpick' },
      pend[id] ? btn('−', () => { pend[id]--; if (!pend[id]) delete pend[id]; renderWin(); }, 'minus') : '',
      pend[id] ? el('i', { class: 'spend', textContent: `+${pend[id]}` }) : '',
      curLv + (pend[id] || 0) >= maxLv ? '' : btn('+1', () => { if (free > 0) { pend[id] = (pend[id] || 0) + 1; renderWin(); } }, free ? 'primary' : ''));
    body.append(el('div', { class: 'sphead' },
      el('b', { class: free ? 'ok' : '', textContent: `แต้มสกิล ${free}${pendN ? ` (เลือกไว้ ${pendN} รอยืนยัน)` : ''}` }),
      el('small', { textContent: `ได้ 1 แต้มทุก 2 เลเวล (+2 ต่อการจุติ) · แต้มมีไม่พออัปทุกอย่าง เลือกสายที่ชอบ · ใช้ไป ${me.spu ?? '?'} / ${me.spt ?? '?'}` })));
    const pct = (x) => `${Math.round(x * 100)}%`;
    const what = (x) => x.kind === 'heal' ? `ฟื้น ${pct(x.pct)} HP` : x.kind === 'revive' ? 'ชุบชีวิตเพื่อน'
      : x.buff ? Object.entries(x.buff).map(([k, v]) => `${k.toUpperCase()} ${k === 'aspd' ? '−' + pct(1 - v) + ' ดีเลย์' : (v >= 1 ? '+' : '−') + pct(Math.abs(v - 1))}`).join(' ') + ` ${x.dur}s`
      : `ดาเมจ ×${+x.mult.toFixed(2)}${x.hits > 1 ? ' ×' + x.hits + ' ครั้ง' : ''}`;
    body.append(el('h4', { textContent: '⚔️ สกิลกดใช้ · ทุกเลเวล: พลัง +7% บัฟ +4% นานขึ้น 5% (MP +3%)' }));
    S.skills.forEach((x) => {
      const needJob = (x.tier || 1) > tier, locked = x.lvl > lvl || needJob, lv = x.lv || 1, max = lv >= S.skillMax;
      body.append(el('div', { class: 'skrow' + (locked ? ' locked' : '') },
        el('span', { class: 'ic' }, skIcon(x.id)),
        el('div', { class: 'sknm' }, el('b', { textContent: `${x.name} ` }), el('span', { class: 'sklv', textContent: `Lv ${lv}/${S.skillMax}` }),
          el('small', { textContent: locked ? (needJob ? `เปิดเมื่อเปลี่ยนอาชีพเป็น ${S.jobNames[(x.tier || 1) - 1]}` : `เปิดที่ Lv ${x.lvl}`) : `${what(x)} · ${x.mp} MP · คูลดาวน์ ${x.cd}s` })),
        locked || max ? el('span', { class: 'skmax', textContent: max ? 'MAX' : '🔒' }) : pick(x.id, S.skillMax, lv)));
    });
    // "recommend": spreads the free points over the open passives, best ones for this job first, one level at a time
    const recommend = () => {
      let left = free;
      const open = S.passives.filter((pv) => (me.elv || lvl) >= pv.lvl).sort((x, y) => (x.rec || 9) - (y.rec || 9));
      const at = (pv) => (sk[pv.id] || 0) + (pend[pv.id] || 0);
      while (left > 0) {
        // the best passive first, but never more than 3 levels ahead of the next one
        const pv = open.find((x, i) => at(x) < S.passiveMax && (i === 0 || open.slice(0, i).every((y) => at(y) >= S.passiveMax || at(y) >= at(x) + 3))) || open.find((x) => at(x) < S.passiveMax);
        if (!pv) break;
        pend[pv.id] = (pend[pv.id] || 0) + 1; left--;
      }
      renderWin();
    };
    body.append(el('h4', { textContent: '🌿 สกิลติดตัว (Passive) · ทำงานตลอดเวลา' }));
    if (free > 0 && S.passives.some((pv) => (me.elv || lvl) >= pv.lvl && (sk[pv.id] || 0) + (pend[pv.id] || 0) < S.passiveMax)) body.append(el('div', { class: 'btns' },
      btn(`แนะนำ: ลงแต้มที่เหลือ ${free} แต้มให้`, recommend, 'primary'), el('small', { class: 'muted', textContent: 'เลือกให้ตามอาชีพของคุณ ยังแก้ได้ก่อนกดยืนยัน' })));
    for (const pv of S.passives) {
      const n = sk[pv.id] || 0, locked = (me.elv || lvl) < pv.lvl, max = n >= S.passiveMax;
      body.append(el('div', { class: 'skrow' + (locked ? ' locked' : '') },
        el('span', { class: 'ic' }, pic('passive', pv.id) || pv.icon),
        el('div', { class: 'sknm' }, el('b', { textContent: `${pv.th} · ${pv.name} ` }), el('span', { class: 'sklv', textContent: `Lv ${n}/${S.passiveMax}` }),
          el('small', { textContent: locked ? `เปิดที่ Lv ${pv.lvl} · ${pv.about}` : pv.about })),
        locked || max ? el('span', { class: 'skmax', textContent: max ? 'MAX' : '🔒' }) : pick(pv.id, S.passiveMax, n)));
    }
    if (pendN) body.append(el('div', { class: 'btns sconfirm skconfirm' },
      el('button', { class: 'ok', textContent: `✅ ยืนยันอัปสกิล ${pendN} แต้ม`, onclick: () => {
        for (const [id, n] of Object.entries(pend)) for (let i = 0; i < n; i++) S.send({ t: 'skup', id });
        S.skPend = {}; renderWin();
      } }),
      btn('ยกเลิก', () => { S.skPend = {}; renderWin(); })));
    const spent = S.skills.reduce((a, x) => a + ((x.lv || 1) - 1), 0) + S.passives.reduce((a, pv) => a + (sk[pv.id] || 0), 0);
    if (spent) body.append(el('div', { class: 'btns' }, btn(`↩️ คืนแต้มทั้งหมด${lvl >= S.resetDia.free || S.me?.rb || S.me?.ur ? ` (💎 ${S.resetDia.skill})` : ` (ฟรีก่อน Lv ${S.resetDia.free})`}`, () => {
      if (confirm('คืนแต้มสกิลทั้งหมดแล้วเลือกใหม่?')) { S.skPend = {}; S.send({ t: 'skreset' }); }
    })));
  },
  gmail(body, d, title) {
    title('📧 ผูก Gmail');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    if (d.text) body.append(el('p', { class: d.ok ? 'good' : 'err', id: 'glMsg', textContent: d.text }));
    if (d.linked) {
      body.append(el('p', { id: 'glState', textContent: '✅ ตัวละครนี้ผูกกับ Gmail แล้ว' }),
        el('p', { class: 'muted', textContent: 'เข้าเล่นจากเครื่องไหนก็ได้: ที่หน้าเข้าเกมกดปุ่ม Google แล้วเข้าตัวละครนี้ได้ทันที ไม่ต้องจำรหัสผ่าน (รหัสผ่านเดิมยังใช้ได้)' }));
      // a guest who has just secured the character can give it a real name now
      if (/^Guest\d{5}$/.test(window.__guest?.()?.name || '')) body.append(el('div', { class: 'btns' }, btn('✏️ ตั้งชื่อตัวละครใหม่', () => openWin('guest', {}), 'primary')));
      return;
    }
    body.append(el('p', { id: 'glState', textContent: 'ตัวละครนี้ยังไม่ได้ผูก Gmail' }),
      el('p', { class: 'muted', textContent: 'ผูกแล้วจะไม่เสียตัวละครเมื่อลืมรหัสผ่าน เปลี่ยนเครื่อง หรือล้างข้อมูลเบราว์เซอร์ · Gmail หนึ่งบัญชีผูกได้หนึ่งตัวละคร · เกมไม่เห็นรหัสผ่าน Gmail ของคุณ' }));
    const box = el('div', { id: 'glBtn', style: 'min-height:44px;margin:8px 0' });
    body.append(box);
    if (!d.on || !window.__gOn?.()) box.append(el('p', { class: 'muted', id: 'glOff', textContent: 'ระบบ Gmail ยังไม่เปิดใช้ในตอนนี้ จดชื่อและรหัสผ่านไว้ก่อน แล้วกลับมาผูกได้ที่เมนูนี้' }));
    else if (!window.__gButton?.(box)) box.append(el('p', { class: 'muted', textContent: 'โหลดปุ่ม Google ไม่ได้ ลองปิดตัวบล็อกโฆษณาแล้วรีโหลดหน้าเว็บ' }));
  },
  guest(body, d, title) {
    title('🔑 บัญชี Guest');
    const g = window.__guest?.();
    if (!g) return;
    if (/^Guest\d{5}$/.test(g.name)) {
      const inp = el('input', { type: 'text', maxLength: 14, placeholder: 'ชื่อใหม่ 3-14 ตัว', id: 'renameIn' });
      body.append(el('h4', { textContent: '✏️ ตั้งชื่อตัวละครใหม่ (ทำได้ 1 ครั้ง)' }), inp,
        el('p', { class: 'err', id: 'renameErr' }),
        el('div', { class: 'btns' }, btn('✏️ เปลี่ยนชื่อ', () => {
          const n = inp.value.trim();
          if (!/^[\p{L}\p{M}\p{N}_]{3,14}$/u.test(n)) { $('renameErr').textContent = 'ชื่อต้องยาว 3-14 ตัว (ตัวอักษร ตัวเลข หรือ _)'; return; }
          if (confirm(`เปลี่ยนชื่อเป็น "${n}"? เกมจะเชื่อมต่อใหม่ครู่หนึ่ง · ของและเลเวลอยู่ครบ`)) S.send({ t: 'rename', name: n });
        }, 'primary')));
    }
    body.append(el('p', { textContent: 'ตอนนี้คุณเล่นแบบ Guest ข้อมูลเข้าใช้เก็บไว้ในเครื่องนี้ ถ้าล้างข้อมูลเบราว์เซอร์จะเข้าไม่ได้ จดชื่อกับรหัสนี้ไว้ เพื่อเข้าเล่นจากเครื่องอื่น' }),
      el('div', { class: 'refcode' }, el('small', { textContent: 'ชื่อ · Name' }), el('b', { textContent: g.name, style: 'font-size:20px' })),
      el('div', { class: 'refcode' }, el('small', { textContent: 'รหัสผ่าน · Password' }), el('b', { textContent: g.pass, style: 'font-size:16px;letter-spacing:1px;overflow-wrap:anywhere' })),
      el('div', { class: 'btns' }, btn('📋 คัดลอกชื่อ + รหัส', async (e) => { try { await navigator.clipboard.writeText(`${g.name} / ${g.pass}`); e.currentTarget.textContent = '✅ คัดลอกแล้ว'; } catch { prompt('คัดลอก', `${g.name} / ${g.pass}`); } })),
      el('p', { class: 'muted', textContent: 'อยากผูกกับ Gmail: เปิด ☰ เมนู › 📧 ผูก Gmail กันบัญชีหาย แล้วกดปุ่ม Google ได้เลย ไม่ต้องออกจากระบบ' }));
  },
  ref(body, d, title) {
    title('🤝 ชวนเพื่อน · Invite friends');
    if (d.pending || !d.code) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    const link = `${location.origin}/?ref=${d.code}`;
    const msg = `มาเล่น Lumina Tales Online ด้วยกัน! ใส่โค้ด ${d.code} หรือกดลิงก์นี้ รับ ${d.newbie} ฟรี 👉 ${link}`;
    const copy = async (text, b) => { try { await navigator.clipboard.writeText(text); b.textContent = '✅ คัดลอกแล้ว'; } catch { prompt('คัดลอกข้อความนี้', text); } };
    const cBtn = btn('📋 คัดลอกลิงก์ชวน', (e) => copy(msg, e.currentTarget), 'primary');
    body.append(el('div', { class: 'refcode' }, el('small', { textContent: 'โค้ดชวนเพื่อนของคุณ' }), el('b', { textContent: d.code })),
      el('div', { class: 'btns' }, cBtn, navigator.share ? btn('📤 แชร์', () => navigator.share({ title: 'Lumina Tales Online', text: msg, url: link }).catch(() => {})) : ''),
      el('p', { class: 'muted', textContent: `เพื่อนใหม่ได้ ${d.newbie} ทันที และ 💎 ${d.newbie20} เมื่อถึง Lv 20 · เล่นปาร์ตี้ด้วยกันได้ EXP +${Math.round(d.buddy * 100)}% ทั้งคู่` }));
    if (d.first) body.append(el('div', { class: 'refmile' + (d.first.done ? ' done' : d.first.ready ? ' ready' : '') },
      el('b', { textContent: `${d.first.done ? '✅' : d.first.ready ? '🎁' : '⭐'} เพื่อนคนแรกถึง Lv 20` }), el('small', { textContent: `💎 ${d.first.dia} (ครั้งเดียว)` })));
    body.append(el('h4', { textContent: d.first && !d.first.done ? '🎁 เพื่อนคนถัดไป ได้ต่อ 1 คน' : '🎁 คุณได้ต่อเพื่อน 1 คน' }));
    body.append(el('div', { class: 'refsteps' }, ...d.steps.map((st) => el('div', {}, el('b', { textContent: st.th }), el('small', { textContent: st.r })))));
    body.append(el('h4', { textContent: `🏆 รางวัลสะสม (เพื่อนถึง Lv 20 แล้ว ${d.active} คน)` }));
    for (const m of d.miles) body.append(el('div', { class: 'refmile' + (m.done ? ' done' : d.active >= m.n ? ' ready' : '') },
      el('b', { textContent: `${m.done ? '✅' : d.active >= m.n ? '🎁' : '🔒'} ${m.n} คน` }), el('small', { textContent: m.r })));
    if (d.claim) body.append(el('div', { class: 'btns' }, btn('🎁 รับรางวัลทั้งหมด', () => S.send({ t: 'ref', a: 'claim' }), 'primary')));
    body.append(el('h4', { textContent: `👥 เพื่อนที่คุณชวน (${d.friends.length})` }));
    if (!d.friends.length) body.append(el('p', { class: 'muted', textContent: 'ยังไม่มี ส่งลิงก์ให้เพื่อนเลย!' }));
    for (const f of d.friends) body.append(el('div', { class: 'onrow' }, el('b', { textContent: f.n }), el('small', { textContent: `Lv ${f.lvl}` }),
      el('small', { class: 'where', textContent: f.steps.map((v, i) => `${v === 2 ? '✅' : v === 1 ? '🎁' : '⬜'} ${d.steps[i].th}`).join(' · ') })));
    if (d.by) body.append(el('p', { class: 'muted', textContent: `🤝 คุณมาจากคำชวนของ ${d.by}` }));
    else if (d.can) {
      const inp = el('input', { placeholder: 'โค้ดเพื่อน เช่น LTAB12C', maxLength: 12, style: 'text-transform:uppercase' });
      body.append(el('h4', { textContent: '✍️ มีโค้ดเพื่อน? (กรอกได้ถึง Lv ' + d.maxLvl + ')' }),
        el('div', { class: 'btns refin' }, inp, btn('ยืนยันโค้ด', () => S.send({ t: 'ref', a: 'enter', code: inp.value }), 'primary')));
    }
  },
  online(body, d, title) {
    title('👥 ผู้เล่นออนไลน์');
    if (d.pending || !d.list) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    body.append(el('div', { class: 'btns' }, el('span', { textContent: `ออนไลน์ตอนนี้ ${d.n} คน` }), btn('🔄 รีเฟรช', () => S.send({ t: 'online' }))));
    for (const o of d.list) {
      body.append(el('div', { class: 'onrow' + (o.me ? ' me' : '') },
        el('b', { textContent: `${o.ur ? '🐦‍🔥'.repeat(o.ur) + ' ' : o.rb ? '🌟' + o.rb + ' ' : ''}${o.n}${o.me ? ' (คุณ)' : ''}` }),
        el('small', { textContent: `Lv ${o.l} ${o.job}${o.g ? ' · 🏰 ' + o.g : ''} · ⚡${o.cp}` }),
        el('small', { class: 'where', textContent: `📍 ${o.map}` }),
        o.me ? '' : btn('💬', () => { closeWin(); S.hooks.whisper && S.hooks.whisper(o.n); })));
    }
  },
  world(body, d, title) {
    title('🗺️ แผนที่โลก · World map');
    if (d.pending || !d.list) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    S.world = d.list;
    body.append(el('p', { class: 'muted', textContent: 'กด "เดินไป" แล้วตัวละครจะเดินผ่านประตูไปเอง หรือ "ไปล่า" ให้ออโต้ล่ามอนต่อเมื่อถึง แตะพื้นเพื่อหยุด' }));
    const lvl = S.me ? S.me.lvl : 1;
    for (const m of d.list) {
      const fit = m.lv && lvl >= m.lv[0] - 2 && lvl <= m.lv[1] + 3;
      body.append(el('div', { class: 'wmrow' + (m.here ? ' here' : '') + (m.ok || m.here ? '' : ' lock') + (fit ? ' fit' : '') },
        el('div', { class: 'wmname' },
          el('b', { textContent: `${m.safe ? '🏠' : m.ok || m.here ? '⚔️' : '🔒'} ${m.name}${m.here ? ' · 📍 คุณอยู่ที่นี่' : ''}` }),
          el('small', { textContent: [m.lv ? `มอน Lv ${m.lv[0]}–${m.lv[1]}` : 'เขตปลอดภัย', m.boss.length ? '👑 ' + m.boss.join(', ') : '', m.pop ? `👥 ${m.pop}` : '', fit ? '⭐ เหมาะกับคุณ' : '', m.need ? `ต้อง Lv ${m.need}` : ''].filter(Boolean).join(' · ') })),
        el('div', { class: 'wmbtns' },
          noAuto() ? (m.here ? '' : el('small', { class: 'muted', textContent: `🔒 เดินอัตโนมัติเปิดที่ Lv ${AUTO_LVL}` })) : m.here || !m.ok ? '' : btn('🚶 เดินไป', () => { S.send({ t: 'goto', map: m.id }); closeWin(); }),
          !noAuto() && (m.ok || m.here) && !m.safe ? btn('🎯 ไปล่า', () => { S.send({ t: 'goto', map: m.id, hunt: 1 }); closeWin(); }, 'primary') : '')));
    }
  },
  bosses(body, d, title) {
    title('👑 บอส & โอกาสดรอป');
    if (d.pending || !d.list) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    body.append(el('p', { class: 'muted', textContent: `โอกาสต่อการล้มบอส 1 ครั้ง (รวมโบนัสกิจกรรมตอนนี้แล้ว) · EXP ตอนนี้ ×${d.exp}${d.drop !== 1 ? ` · ดรอป ×${d.drop}` : ''} · อาวุธแสดงตามอาชีพของคุณ` }));
    for (const b of d.list) {
      const mins = Math.round(b.respawn / 60);
      const box = el('div', { class: 'bossbox' }, el('b', { textContent: `${S.elements?.[b.el]?.icon || ''} ${b.name} · Lv ${b.lvl}` }),
        el('small', { textContent: ` ${b.map}${b.world ? ' · บอสโลก มาทุก ' + mins + ' นาที' : ' · เกิดใหม่ทุก ' + mins + ' นาที'}` }));
      if (b.relic && S.items[b.relic.id]) { const it = S.items[b.relic.id]; box.append(el('div', { class: 'droprow relic' }, el('span', {}, iconOf(it), ` ${it.name} `, gradeBadge(it)), el('b', { textContent: pct(b.relic.c) }), el('small', { textContent: it.desc })));
      }
      for (const dr of [...b.drops].sort((x, y) => x.c - y.c)) { const it = S.items[dr.id]; if (it) box.append(el('div', { class: 'droprow' }, el('span', { style: gradeCol(it) ? `color:${gradeCol(it)}` : '' }, iconOf(it), ` ${it.name} `, gradeBadge(it)), el('b', { textContent: pct(dr.c) }))); }
      box.append(el('div', { class: 'droprow' }, el('span', { textContent: '💠 หินตีบวก ×' + b.stones }), el('b', { textContent: '100%' })),
        el('div', { class: 'droprow' }, el('span', { textContent: '🔮 รูนสุ่มชนิด (ดาวตามเลเวลบอส)' }), el('b', { textContent: '25%' })));
      body.append(box);
    }
  },
  craft(body, d, title) {
    title('⚒️ คราฟต์กับ ช่างตีเหล็กกาโร่');
    const lvl = S.me.life.craft.l;
    body.append(el('p', { textContent: `เลเวลคราฟต์ ${lvl} · วัตถุดิบได้จากมอนสเตอร์ สายแร่ พุ่มสมุนไพร และการตกปลา`, style: 'opacity:.8' }));
    S.recipes.forEach((r, i) => {
      const out = S.items[r.out];
      const can = lvl >= r.lvl && Object.entries(r.ing).every(([id, n]) => count(id) >= n);
      const ing = Object.entries(r.ing).map(([id, n]) => el('span', { class: count(id) >= n ? 'ok' : 'bad' }, iconOf(S.items[id]), `${S.items[id].name} ${count(id)}/${n}  `));
      body.append(el('div', { class: 'item crow' },
        el('span', { style: 'font-size:24px' }, iconOf(out)),
        el('span', { class: 'cnm' }, el('b', { textContent: `${out.name} ×${r.n}` }), lvl < r.lvl ? el('span', { class: 'bad', textContent: ` (ต้องการคราฟต์ Lv ${r.lvl})` }) : '', el('br'), ...ing),
        el('button', { class: 'cbtn', textContent: 'คราฟต์', disabled: !can, onclick: () => S.send({ t: 'craft', r: i, n: 1 }) }),
        el('button', { textContent: '×5', disabled: !can, class: 'ghost', onclick: () => S.send({ t: 'craft', r: i, n: 5 }) })));
    });
  },
  guild(body, d, title) {
    title('🏰 กิลด์');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    if (!d.name) {
      const inp = el('input', { placeholder: 'ชื่อกิลด์', maxLength: 16 });
      body.append(el('p', { textContent: 'คุณยังไม่มีกิลด์ ตั้งกิลด์ใหม่ได้ด้วย 500 ทอง หรือให้สมาชิกกิลด์ชวนคุณ (แตะที่ตัวเขา)' }),
        el('div', { class: 'row2' }, inp, btn('ตั้งกิลด์', () => { S.send({ t: 'chat', text: '/guild create ' + inp.value }); setTimeout(() => S.send({ t: 'guild', a: 'info' }), 600); })));
      return;
    }
    body.append(el('p', {}, el('b', { textContent: `«${d.name}»` }), ` · หัวหน้า: ${d.leader}`));
    const tb = el('table', {}, el('tr', {}, el('th', { textContent: 'สมาชิก' }), el('th', { textContent: 'Lv' }), el('th', { textContent: 'อาชีพ' }), el('th', { textContent: '' })));
    for (const m of d.members) tb.append(el('tr', {}, el('td', { textContent: m.name }), el('td', { textContent: m.lvl }), el('td', { textContent: JOB_LOOK[m.job]?.label || m.job }), el('td', { textContent: m.online ? '🟢' : '⚪' })));
    if (d.lv) {
      const w = d.week || {}, don = d.don || {};
      body.append(el('p', {}, el('b', { textContent: `กิลด์ Lv ${d.lv}` }), ` · แต้ม ${d.exp}${d.next ? ` / ${d.next}` : ' (สูงสุด)'} · สมาชิกได้ EXP จากมอนสเตอร์ +${d.bonus}%`),
        el('p', { style: 'font-size:12px;opacity:.8', textContent: `แต้มกิลด์: สมาชิกท้าอสูรนิรันดร์ 1 รอบ = 1 แต้ม · บริจาค ${(don.cost || 0).toLocaleString()} ทอง = ${don.exp} แต้ม` }),
        el('div', { class: 'btns' }, btn(`💰 บริจาค ${(don.cost || 0).toLocaleString()} ทอง (เหลือ ${don.left} ครั้งวันนี้)`, () => S.send({ t: 'guild', a: 'donate' }), don.left > 0 ? 'primary' : '')),
        el('p', {}, el('b', { textContent: '🎁 หีบกิลด์รายสัปดาห์' }), ` · สัปดาห์นี้กิลด์ท้าอสูรนิรันดร์ ${w.n || 0} รอบ (ของคุณ ${w.mine || 0}) · ดาเมจรวม ${(w.dmg || 0).toLocaleString()}`),
        el('p', { style: 'font-size:12px;opacity:.8', textContent: `ครบ ${(d.tiers || []).join(' / ')} รอบ = หีบขั้น 1 / 2 / 3 (ขั้นละ ${(d.chestGold || 0).toLocaleString()} ทอง + ผงรูน ${d.chestDust}, ขั้น 3 แถม Rune Cache) · รับได้ในสัปดาห์ถัดไป เฉพาะคนที่ร่วมท้าอย่างน้อย 1 รอบ` }),
        el('div', { class: 'btns' }, btn(d.chest ? `🎁 รับหีบขั้น ${d.chest} ของสัปดาห์ก่อน` : '⏳ ยังไม่มีหีบให้รับ', () => S.send({ t: 'guild', a: 'chest' }), d.chest ? 'primary' : '')));
    }
    body.append(tb, el('p', { textContent: 'แชทกิลด์: พิมพ์ /g นำหน้าข้อความ', style: 'opacity:.7;font-size:12px' }),
      btn('ออกจากกิลด์', () => { S.send({ t: 'chat', text: '/guild leave' }); closeWin(); }, 'danger'));
  },
  // a dungeon, Spire or Unbroken run has ended: what you got, and one button back to town
  dgend(body, d, title) {
    title(d.ok ? '🏆 สำเร็จ!' : '⌛ จบรอบ');
    body.append(el('div', { class: 'dgend' + (d.ok ? ' ok' : '') },
      el('div', { class: 'dgIcon', textContent: d.icon || '🏆' }),
      el('b', { textContent: d.title || '' }),
      el('div', { class: 'dgLines' }, ...(d.lines || []).map((t) => el('span', { textContent: t })))),
      el('div', { class: 'btns' }, el('button', { class: 'ok', id: 'dgHome', textContent: d.ok ? '🎁 รับรางวัลและกลับเมือง' : '🏠 กลับเมือง', onclick: () => { S.send({ t: 'dgleave' }); closeWin(); } })));
  },
  mentor(body, d, title) {
    title('🎓 พี่เลี้ยงและลูกศิษย์');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    body.append(el('p', { style: 'font-size:13px', textContent: `ผู้เล่น Lv ${d.minLvl}+ หรือเคยจุติ รับผู้เล่นใหม่ (ไม่เกิน Lv ${d.maxApp}) เป็นลูกศิษย์ได้ ${d.max} คน: แตะที่ตัวเขาแล้วเลือก "รับเป็นลูกศิษย์" · ลูกศิษย์ได้ EXP +${d.exp}% เมื่อพี่เลี้ยงอยู่ใกล้ ๆ และเรียนจบที่ Lv ${d.grad}` }));
    const tb = el('table', {}, el('tr', {}, el('th', { textContent: 'ถึง Lv' }), el('th', { textContent: 'ลูกศิษย์ได้' }), el('th', { textContent: 'พี่เลี้ยงได้' })));
    for (const st of d.steps || []) tb.append(el('tr', {}, el('td', { textContent: st.lvl }), el('td', { style: 'white-space:nowrap', textContent: st.a }), el('td', { textContent: st.m })));
    body.append(tb);
    if (d.mine) body.append(el('p', {}, '🎓 พี่เลี้ยงของคุณ: ', el('b', { textContent: d.mine.name }), d.mine.done ? ' · เรียนจบแล้ว' : ` · รับแล้ว ${d.mine.got.length}/${(d.steps || []).length} ขั้น`));
    if (d.can) {
      body.append(el('p', {}, el('b', { textContent: `ลูกศิษย์ของคุณ (${(d.apps || []).length})` }), ` · เรียนจบแล้ว ${d.grads} คน`));
      for (const a of d.apps || []) body.append(el('p', { style: 'margin:2px 0', textContent: `• ${a.n} — ${a.rb ? 'จุติแล้ว' : 'Lv ' + a.lvl}` }));
      if (!(d.apps || []).length) body.append(el('p', { style: 'opacity:.7', textContent: 'ยังไม่มีลูกศิษย์' }));
      const n = (d.owed || []).length;
      body.append(el('div', { class: 'btns' }, btn(n ? `🎁 รับรางวัลพี่เลี้ยง ${n} ขั้น` : '⏳ ยังไม่มีรางวัลให้รับ', () => S.send({ t: 'mentor', a: 'claim' }), n ? 'primary' : '')));
    } else if (!d.mine) body.append(el('p', { style: 'opacity:.7', textContent: 'คุณยังไม่มีพี่เลี้ยง ให้ผู้เล่นเลเวลสูงแตะที่ตัวคุณแล้วเลือก "รับเป็นลูกศิษย์"' }));
  },
  bp(body, d, title) {
    title('🎫 สมุดฤดูกาล');
    if (d.pending || !d.steps) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    const lv = Math.floor(d.pts / d.per), can = d.got < d.steps.length && lv > d.got;
    body.append(el('p', { class: 'muted', textContent: `ฟรีสำหรับทุกคน เริ่มใหม่ทุกเดือน · ได้แต้มจากภารกิจรายวัน (+${d.earn.mission} ต่อภารกิจ, ครบทุกข้อ +${d.earn.bonus}) และการท้าอสูรนิรันดร์ (+${d.earn.eternal})` }),
      el('p', { innerHTML: `เดือน ${d.m} · แต้ม <b>${d.pts}</b> · ขั้น <b>${lv}/${d.steps.length}</b>${lv < d.steps.length ? ` · อีก ${d.per - (d.pts % d.per)} แต้มถึงขั้นถัดไป` : ''}` }),
      el('div', { class: 'btns' }, btn(can ? `🎁 รับรางวัลขั้น ${d.got + 1}` : d.got >= d.steps.length ? '✅ รับครบแล้ว' : '⏳ ยังไม่ถึงขั้นถัดไป', () => { if (can) S.send({ t: 'bp', a: 'claim' }); }, can ? 'primary' : '')));
    d.steps.forEach((r, k) => { const i = k + 1, st = i <= d.got ? 2 : i <= lv ? 1 : 0;
      body.append(el('div', { class: 'dexrow s' + (st ? 2 : 0) }, el('span', { textContent: st === 2 ? '✅' : st === 1 ? '🎁' : '🔒' }), el('b', { textContent: 'ขั้น ' + i }),
        el('span', { class: 'muted', textContent: [r.gold ? r.gold.toLocaleString() + ' ทอง' : '', r.dia ? '💎' + r.dia : '', ...r.items.map(([id, n]) => `${S.items[id]?.icon || ''} ${S.items[id]?.name || id} ×${n}`)].filter(Boolean).join(' · ') }))); });
  },
  titles(body, d, title) {
    title('🎖️ ฉายา');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    body.append(el('p', { class: 'muted', textContent: 'ฉายาแสดงเหนือชื่อตัวละครให้ทุกคนเห็น · เป็นของประดับ ไม่เพิ่มสเตตัส' }));
    for (const r of d.list || []) {
      const on = d.cur === r.id;
      body.append(el('div', { class: 'dexrow s' + (r.ok ? 2 : 0) }, el('span', { textContent: r.ok ? '🎖️' : '🔒' }), el('b', { textContent: r.name }), el('span', { class: 'muted', textContent: r.how }),
        r.ok ? el('button', { textContent: on ? '✅ ใช้อยู่' : 'ใช้', style: 'margin-left:auto', onclick: () => S.send({ t: 'title', a: 'set', id: on ? '' : r.id }) }) : ''));
    }
  },
  exped(body, d, title) {
    title('🧭 ส่งคินไปสำรวจ');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    body.append(el('p', { class: 'muted', textContent: 'คินที่พักอยู่ในกล่องจะออกไปด้วยกันทั้งทีม แล้วนำ 🍪 Kin Treat ผงรูน และทองกลับมา · คินที่เดินตามคุณยังสู้ได้ตามปกติ' }),
      el('p', { innerHTML: `พลังทีมสำรวจ <b>${d.pow}</b> / ${d.cap} (รวมเลเวลของคินในกล่อง)` }));
    if (d.run) {
      const left = d.run.left, hh = Math.floor(left / 3600), mm = Math.ceil((left % 3600) / 60);
      body.append(el('p', { innerHTML: left > 0 ? `กำลังสำรวจ ${d.run.h} ชั่วโมง · เหลืออีก <b>${hh ? hh + ' ชม. ' : ''}${mm} นาที</b>` : '<b>คินกลับมาแล้ว!</b>' }),
        el('div', { class: 'btns' }, btn(left > 0 ? '⏳ ยังไม่กลับ' : '🎁 รับของ', () => S.send({ t: 'exped', a: 'claim' }), left > 0 ? '' : 'primary')));
      return;
    }
    (d.hours || []).forEach((h, i) => { const pay = d.pay[i];
      body.append(el('div', { class: 'btns' }, btn(`🧭 ${h} ชั่วโมง — 🍪×${pay.treats} · ผงรูน×${pay.dust} · ${pay.gold.toLocaleString()}g${h >= 8 ? ' · ลุ้น Rune Cache' : ''}`, () => S.send({ t: 'exped', a: 'go', h })))); });
  },
  stamps(body, d, title) {
    title('📮 สมุดแสตมป์มอนสเตอร์');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    const have = new Set(d.have || []), n = have.size, tot = d.total || 1;
    body.append(el('p', { class: 'muted', textContent: 'ปราบมอนสเตอร์แต่ละชนิดครั้งแรกจะได้แสตมป์ 1 ดวง · สะสมถึงขั้นจะได้สเตตัสทั้งหมดเพิ่มถาวร และเก็บครบทั้งแผนที่รับ 💎5' }),
      el('p', { innerHTML: `สะสมแล้ว <b>${n}/${tot}</b> · โบนัสตอนนี้ <b>+${Math.round((d.bonus || 0) * 100)}%</b>` }),
      el('p', { class: 'muted', textContent: [...S.stampTiers].reverse().map(([f, b]) => `${n >= Math.ceil(tot * f) ? '✅' : '⬜'} ${Math.ceil(tot * f)} ดวง +${Math.round(b * 100)}%`).join(' · ') }));
    for (const [id, g] of Object.entries(S.stampMaps)) {
      const got = g.types.filter((t) => have.has(t)).length;
      body.append(el('h4', { textContent: `${(d.done || []).includes(id) ? '✅ ' : ''}${g.name} (${got}/${g.types.length})` }));
      for (const t of g.types) {
        const mi = S.hooks.mob(t) || {}, ok = have.has(t);
        body.append(el('div', { class: 'dexrow s' + (ok ? 2 : 0) }, el('span', { textContent: ok ? '📮' : '❔' }), el('b', { textContent: ok ? (mi.name || t) : '???' }), el('span', { class: 'muted', textContent: mi.lvl ? `Lv ${mi.lvl}${mi.boss ? ' · บอส' : ''}` : '' })));
      }
    }
  },
  rank(body, d, title) {
    title('🏆 อันดับ');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    const tab = ['cp', 'tw', 'ur', 'eb'].includes(S.rankTab) && d[S.rankTab] ? S.rankTab : 'lvl';
    const T = {
      lvl: ['เลเวล', 'Lv', d.list, (r) => r.lvl],
      cp: ['⚡ พลังรบ', '⚡ พลังรบ', d.cp, (r) => (r.cp || 0).toLocaleString()],
      tw: ['🗼 หอคอย', 'ชั้น', d.tw, (r) => r.fl],
      ur: ['🐦‍🔥 Ultra', 'Ultra', d.ur, (r) => `${'🐦‍🔥'.repeat(r.ur)} Lv ${r.lvl}`],
      eb: ['☠️ อสูรนิรันดร์', 'ดาเมจ', d.eb, (r) => (r.dmg || 0).toLocaleString()],
    };
    body.append(el('div', { class: 'tabs' }, ...Object.entries(T).filter(([, t]) => t[2]).map(([k, t]) => btn(t[0], () => { S.rankTab = k; renderWin(); }, k === tab ? 'on' : ''))));
    const [, head, rows, val] = T[tab];
    if (tab === 'tw') body.append(el('p', { class: 'rnote', textContent: `อันดับหอคอยไร้สิ้นสุดของสัปดาห์นี้ (เริ่มใหม่ทุกวันจันทร์) · ของคุณ: ชั้น ${d.me?.tw || 0} · สูงสุดตลอดกาล ชั้น ${d.me?.twAll || 0} · เข้าได้ที่แม่ค้าโนริ` }));
    if (tab === 'eb') body.append(el('p', { class: 'rnote', textContent: `ดาเมจสูงสุดต่อ 1 รอบกับ อสูรนิรันดร์ Lv 1000 ของสัปดาห์นี้ (เริ่มใหม่ทุกวันจันทร์ รางวัลแจกตอนขึ้นสัปดาห์ใหม่) · ของคุณ: ${(d.me?.eb || 0).toLocaleString()} · ท้าได้ที่ไกด์นำทาง › ดันเจี้ยน` }));
    if (tab === 'ur') body.append(el('p', { class: 'rnote', textContent: 'ผู้ที่ Ultra Reborn แล้ว เรียงตามจำนวนรอบ แล้วตามเลเวล' }));
    const tb = el('table', {}, el('tr', {}, el('th', { textContent: '#' }), el('th', { textContent: 'ชื่อ' }), el('th', { textContent: head }), el('th', { textContent: 'อาชีพ' })));
    rows.forEach((r, i) => tb.append(el('tr', {}, el('td', { textContent: ['🥇', '🥈', '🥉'][i] || i + 1 }), el('td', { textContent: r.name }), el('td', { textContent: val(r) }), el('td', { textContent: `${JOB_LOOK[r.job]?.icon || ''} ${JOB_LOOK[r.job]?.label || r.job}${r.tier > 1 ? ` (T${r.tier})` : ''}${tab === 'lvl' || tab === 'ur' ? '' : ` Lv ${r.lvl}`}` }))));
    if (!rows.length) body.append(el('p', { textContent: tab === 'tw' ? 'สัปดาห์นี้ยังไม่มีใครขึ้นหอคอย เป็นคนแรกเลย!' : 'ยังไม่มีข้อมูล' }));
    body.append(tb);
  },
  gacha(body, d, title) {
    title('💎 อัญเชิญ Astral Kin');
    const g = S.gacha, dia = S.me?.dia || 0;
    const owned = {};
    if (S.me?.kin && S.kins[S.me.kin.type]?.rare) owned[S.me.kin.type] = S.me.kin.st || 1;
    for (const b of S.kinBox || []) if (S.kins[b.type]?.rare) owned[b.type] = b.st || 1;
    const rare = Object.entries(S.kins).filter(([, k]) => k.rare);
    const up = S.kins[S.gUp], left = Math.max(0, (S.gUpAt || 0) - Date.now()), pts = S.gpt || 0, need = g.points || 200;
    if (up) body.append(el('div', { class: 'gup' },
      el('b', { textContent: `⭐ เรตอัพสัปดาห์นี้: ${up.th} (${up.name})` }),
      el('small', { textContent: `เมื่อได้ SSR มีโอกาส ${Math.round((g.rateUp || 0.5) * 100)}% เป็นตัวนี้ · เปลี่ยนในอีก ${Math.floor(left / 86400000)} วัน ${Math.floor((left % 86400000) / 3600000)} ชม.` }),
      el('small', { textContent: `ออร่า: ${auraText(up, owned[S.gUp])} · เวท: ${spellText(up, owned[S.gUp])}` })));
    body.append(
      el('div', { class: 'gbal', textContent: `💎 ${dia} เพชร · สะสมแล้ว ${Object.keys(owned).length}/${rare.length} ตัว` }),
      el('div', { class: 'btns' },
        el('button', { textContent: `อัญเชิญ 1 ครั้ง (💎${g.cost})`, disabled: dia < g.cost, onclick: () => S.send({ t: 'gacha', n: 1 }) }),
        el('button', { textContent: `อัญเชิญ 10 ครั้ง (💎${g.cost10})`, disabled: dia < g.cost10, onclick: () => S.send({ t: 'gacha', n: 10 }) })),
      el('p', { class: 'muted', style: 'font-size:12px', textContent: `โอกาส: UR ${+(g.rates.UR * 100).toFixed(2)}% (ตัวละ 0.07%) · SSR ${g.rates.SSR * 100}% · SR ${g.rates.SR * 100}% · R ${+(g.rates.R * 100).toFixed(2)}% · 10 ครั้งการันตี SR ขึ้นไป 1 ตัว · อีก ${Math.max(1, g.pity - (S.pity || 0))} ครั้งการันตี SSR` }));
    {
      const box = el('div', { class: 'gpts' }, el('b', { textContent: `🎟️ แต้มอัญเชิญ ${pts}/${need}` }),
        el('div', { class: 'bar xp' }, el('i', { style: `width:${Math.min(100, Math.round((100 * pts) / need))}%` })),
        el('small', { textContent: `อัญเชิญ 1 ครั้งได้ 1 แต้ม ครบ ${need} แต้มเลือก SSR ได้ 1 ตัว · Astral Shard ✴️ ${count('astral_shard')} (ได้จากตัวซ้ำที่ครบ 5 ดาว ใช้ปลุกพลังที่ ผู้ดูแล Kin มายะ)` }));
      if (pts >= need) {
        const pick = el('div', { class: 'btns' });
        for (const [id, k] of rare) if (k.rare === 'SSR' && !k.gift) pick.append(el('button', { textContent: `${k.th}${owned[id] ? ` ★${owned[id]}` : ' (ใหม่)'}`, onclick: () => { if (S.pickAsk !== id) { S.pickAsk = id; renderWin(); return; } S.pickAsk = null; S.send({ t: 'gachaPick', id }); }, class: S.pickAsk === id ? 'primary' : '' }));
        box.append(el('small', { textContent: S.pickAsk ? 'กดอีกครั้งเพื่อยืนยัน' : 'เลือก SSR ที่ต้องการ:' }), pick);
      }
      body.append(box);
    }
    if (d.res) {
      const grid = el('div', { class: 'gres' });
      const cvs = [];
      for (const r of d.res) {
        const k = S.kins[r.type], art = pic('kin', r.type, k.name), cv = art || el('canvas', { width: 104, height: 96 });
        if (!art) cvs.push([cv, r.type]);
        grid.append(el('div', { class: 'gcard ' + r.g }, cv, el('b', { textContent: `${r.g} ${k.th}` }), el('span', { textContent: r.new ? '✨ ใหม่!' : r.sh ? `ซ้ำ → ✴️×${r.sh}` : `★${r.st}` })));
      }
      body.append(el('h4', { textContent: 'ผลการอัญเชิญ' }), grid);
      const id = ++kinAnim;
      const loop = (t) => {
        if (id !== kinAnim || !S.win || S.win.kind !== 'gacha') return;
        for (const [cv, type] of cvs) { const c = cv.getContext('2d'); c.clearRect(0, 0, 104, 96); c.save(); c.translate(52, 78); c.scale(2.2, 2.2); drawKin(c, 0, 0, type, t / 1000, 1); c.restore(); }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    body.append(el('h4', { textContent: `Astral Kin ทั้ง ${rare.length} ตัว` }),
      el('p', { class: 'muted', style: 'font-size:12px', textContent: 'ออร่าทำงานตลอดที่ Kin อยู่ข้างตัว · เวทร่ายให้เองระหว่างสู้ · ได้ตัวซ้ำ = เพิ่มดาว (แรงขึ้น 20% ต่อดาว สูงสุด 5 ดาว) · ตัวเลขด้านล่างคือของดาวที่คุณมี' }));
    for (const gr of ['UR', 'SSR', 'SR', 'R']) for (const [id, k] of rare) {
      if (k.rare !== gr) continue;
      const st = owned[id], e = S.elements[k.el];
      body.append(el('div', { class: 'grow' + (st ? '' : ' no') }, pic('kin', id, k.name) || '', el('span', { class: 'gg ' + gr, textContent: gr }),
        el('div', {}, el('b', { textContent: `${e ? e.icon : ''} ${k.th} (${k.name}) ${st ? stars(st) : k.gift ? '— ของขวัญจาก ผู้ดูแล Kin มายะ (Lv 10)' : '— ยังไม่มี'}${id === S.gUp ? ' ⭐ เรตอัพ' : ''}` }),
          el('small', { textContent: `ออร่า: ${auraText(k, st)}` }), el('small', { textContent: `เวท: ${spellText(k, st)}` }))));
    }
    body.append(el('h4', { textContent: '💎 หาเพชรได้จาก' }),
      el('p', { class: 'muted', style: 'font-size:12px', textContent: 'ล็อกอินรายวัน +5 · ภารกิจรายวัน +3 ต่อข้อ (ครบทุกข้อ +10) · ปราบบอส (ยิ่งเลเวลสูงยิ่งได้มาก) · ผ่านดันเจี้ยน +6 ถึง +12 · บอสโลก +15 · ทุก 10 เลเวล +20 · จุติ +100 · Kin Dex ครบโซน +15 · มอนสเตอร์ Lv 20+ มีโอกาสดรอปเล็กน้อย (บอสและมอนที่เลเวลต่ำกว่าคุณเกิน 25 ไม่ให้เพชร)' }));
  },
  inspect(body, d, title) {
    title(`👤 ${d.n}`);
    body.append(el('p', { textContent: `Lv ${d.l} ${d.jobName || JOB_LOOK[d.job]?.label || ''}${d.guild ? ` · 🏰 ${d.guild}` : ''}` }), el('p', { style: 'color:#ffe48a', textContent: `⚡ พลังรบ ${(d.cp || 0).toLocaleString()}` }));
    for (const [slot, id] of Object.entries(d.eq)) if (id && S.items[id]) body.append(el('p', {}, `${SLOT_NAME[slot]}: `, iconOf(S.items[id]), ` ${plusName(S.items[id], d.eqp?.[slot])}`));
  },
  daily(body, d, title) {
    title('📅 รางวัลล็อกอิน 7 วัน');
    const rIcons = (r) => [`💎${r.dia}`, ...r.items.map(([id]) => S.items[id]?.icon || '🎁')];
    body.append(el('p', { style: 'margin:0 0 6px', textContent: d.can
      ? `วันนี้เป็นวันที่ ${d.slot + 1} ของสัปดาห์ — กดรับรางวัลได้เลย!`
      : `รับรางวัลวันที่ ${d.slot + 1} แล้ว · กลับมาพรุ่งนี้เพื่อรับวันที่ ${d.slot === 6 ? 1 : d.slot + 2}` }));
    const grid = el('div', { class: 'dcal' });
    d.week.forEach((r, i) => {
      const got = i < d.slot || (i === d.slot && !d.can);
      const today = i === d.slot && d.can;
      grid.append(el('div', { class: `dday${got ? ' got' : ''}${today ? ' today' : ''}${r.big ? ' big' : ''}${d.got === i ? ' pop' : ''}` },
        el('b', { textContent: r.big ? '🌟 วันที่ 7' : `วันที่ ${i + 1}` }),
        el('div', { class: 'dico', textContent: r.big ? '🎫' : '💎' }),
        el('div', { class: 'dtxt', textContent: rIcons(r).join(' ') }),
        el('div', { class: 'dtxt', textContent: `💰 ${r.gold}` }),
        got ? el('i', { class: 'dok', textContent: '✔' }) : ''));
    });
    body.append(grid);
    const big = d.week[6];
    body.append(el('p', { class: 'dnote', textContent: `วันที่ 7: ตั๋ว Astral Kin SR+ (สุ่มฟรี การันตี SR ขึ้นไป) + ไข่ Kin + 💰 ${big.gold}` }),
      el('p', { class: 'dnote', textContent: '⚠️ ขาดล็อกอิน 1 วัน จะเริ่มนับวันที่ 1 ใหม่' }));
    if (d.got !== undefined) coinBurst(body);
    body.append(el('div', { class: 'btns' }, d.can
      ? btn(`🎁 รับรางวัลวันที่ ${d.slot + 1}`, () => S.send({ t: 'daily', a: 'claim' }), 'primary')
      : btn('ปิด', closeWin)));
  },
  trade(body, d, title) {
    title(`🤝 แลกของกับ ${d.with}`);
    if (!d.picks) d.picks = [];
    const offerList = (o) => el('div', {}, ...(o.items.length ? o.items.map((e) => el('div', {}, iconOf(S.items[e.id]), ` ${plusName(S.items[e.id], e.p)} ×${e.n}`)) : [el('div', { textContent: '—', style: 'opacity:.5' })]),
      el('div', { textContent: `💰 ${o.gold}` }), el('div', { class: o.ok ? 'ok' : '', textContent: o.ok ? '✅ ยืนยันแล้ว' : '…' }));
    body.append(el('div', { class: 'cols' },
      el('div', {}, el('b', { textContent: 'เราให้' }), offerList(d.mine)),
      el('div', {}, el('b', { textContent: `${d.with} ให้` }), offerList(d.theirs))));
    const sendOffer = () => S.send({ t: 'toffer', gold: Number(gold.value) || 0, items: d.picks.map((p) => ({ i: slotOfKind(p.key), n: p.n })) });
    const gold = el('input', { type: 'number', min: 0, value: d.mine.gold, style: 'width:110px' });
    gold.onchange = sendOffer;
    body.append(el('h4', { textContent: 'แตะไอเทมในกระเป๋าเพื่อใส่ในการแลก' }));
    const grid = el('div', { class: 'grid small' });
    S.inv.forEach((s) => {
      const it = S.items[s.id];
      const key = kindKey(s), picked = d.picks.find((p) => p.key === key);
      const c = el('div', { class: 'cell' + (picked ? ' picked' : '') }, iconOf(it), s.n > 1 ? el('b', { textContent: s.n }) : '', s.p && !it.rune ? el('span', { class: 'plus', textContent: '+' + s.p }) : '');
      c.title = plusName(it, s.p);
      c.onclick = () => {
        if (picked) d.picks = d.picks.filter((p) => p !== picked); else if (d.picks.length < 8) d.picks.push({ key, id: s.id, n: countKind(key) });
        sendOffer();
      };
      grid.append(c);
    });
    body.append(grid, el('div', { class: 'row2' }, '💰 ทอง', gold),
      el('div', { class: 'row2' }, btn(d.mine.ok ? 'รออีกฝ่าย…' : '✅ ยืนยันการแลก', () => S.send({ t: 'tok' })), btn('ยกเลิก', closeWin, 'danger')),
      el('p', { textContent: 'ถ้ามีการเปลี่ยนของ ต้องกดยืนยันใหม่ทั้งสองฝ่าย', style: 'opacity:.7;font-size:11px' }));
  },
  vsetup(body, d, title) {
    title('🎎 ตั้งแผงขายของ');
    if (!d.rows) d.rows = [];
    const titleIn = el('input', { placeholder: 'ชื่อร้าน', maxLength: 24, value: d.title || '' });
    titleIn.oninput = () => (d.title = titleIn.value);
    body.append(el('p', { textContent: 'เลือกไอเทมได้สูงสุด 8 ชิ้นและตั้งราคาแต่ละชิ้น ตุ๊กตาร้านค้าจะขายต่อแม้คุณออฟไลน์ กลับมาแตะที่ร้านเพื่อเก็บเงินได้' }), titleIn);
    for (const r of d.rows) {
      const it = S.items[r.id];
      const n = el('input', { type: 'number', min: 1, max: countKind(r.key), value: r.n, style: 'width:60px' });
      const pr = el('input', { type: 'number', min: 1, value: r.price, style: 'width:90px' });
      n.oninput = () => (r.n = Number(n.value)); pr.oninput = () => (r.price = Number(pr.value));
      body.append(el('div', { class: 'row2' }, iconOf(it), ` ${plusName(it, r.p)}`, '×', n, 'for', pr, 'g each', btn('✕', () => { d.rows = d.rows.filter((x) => x !== r); renderWin(); }, 'ghost')));
    }
    const grid = el('div', { class: 'grid small' });
    S.inv.forEach((s) => {
      const it = S.items[s.id];
      if (s.id === 'shop_puppet') return;
      const key = kindKey(s);
      const c = el('div', { class: 'cell' + (d.rows.some((r) => r.key === key) ? ' picked' : '') }, iconOf(it), s.n > 1 ? el('b', { textContent: s.n }) : '', s.p && !it.rune ? el('span', { class: 'plus', textContent: '+' + s.p }) : '');
      c.title = plusName(it, s.p);
      c.onclick = () => { if (!d.rows.some((r) => r.key === key) && d.rows.length < 8) { d.rows.push({ key, id: s.id, p: s.p || 0, n: countKind(key), price: Math.max(1, (it.sell || 5) * 2 * (1 + (s.p || 0))) }); renderWin(); } };
      grid.append(c);
    });
    body.append(el('h4', { textContent: 'กระเป๋าของคุณ' }), grid,
      el('div', { class: 'row2' }, btn('🎎 เปิดร้าน', () => {
        S.send({ t: 'vcreate', title: d.title, items: d.rows.map((r) => ({ i: slotOfKind(r.key), n: Math.min(r.n, S.inv[slotOfKind(r.key)]?.n || 0), price: r.price })) });
        closeWin();
      }), btn('ยกเลิก', closeWin, 'ghost')));
  },
  market(body, d, title) {
    title('🏪 ตลาดกลาง');
    if (d.pending) { body.append(el('p', { textContent: 'กำลังโหลด…' })); return; }
    body.append(el('p', { style: 'font-size:13px', textContent: `ของจากแผงขายของผู้เล่นทุกร้าน ซื้อได้จากทุกที่ บวกค่าส่ง ${d.fee}% · อยากขายของ ให้ตั้งแผงด้วยตุ๊กตาร้านค้าในหมู่บ้าน` }));
    const inp = el('input', { placeholder: '🔍 ค้นหาชื่อของ', maxLength: 24, value: S.marketQ || '' }), box = el('div', {});
    const draw = () => {
      box.innerHTML = '';
      const q = inp.value.trim().toLowerCase(); S.marketQ = inp.value;
      const rows = (d.list || []).filter((e) => { const it = S.items[e.id]; return it && (!q || plusName(it, e.p).toLowerCase().includes(q)); });
      if (!rows.length) box.append(el('p', { style: 'opacity:.7', textContent: (d.list || []).length ? 'ไม่พบของที่ค้นหา' : 'ตอนนี้ยังไม่มีแผงขายของเปิดอยู่' }));
      for (const e of rows.slice(0, 60)) {
        const it = S.items[e.id], buy = (n) => S.send({ t: 'market', a: 'buy', owner: e.o, k: e.k, n, id: e.id, price: e.price });
        box.append(el('div', { style: 'display:flex;gap:8px;align-items:center;padding:6px;border-radius:9px;background:rgba(255,255,255,.06);margin-bottom:5px' },
          el('span', { class: 'vico' }, iconOf(it)),
          el('span', { style: 'flex:1;font-size:12px' }, el('b', { textContent: `${plusName(it, e.p)} ×${e.n}` }), el('br'), `ร้านของ ${e.s}`),
          btn(`${e.price.toLocaleString()}g`, () => buy(1)),
          e.n > 1 ? btn(`ซื้อหมด ${(e.price * e.n).toLocaleString()}g`, () => buy(e.n), 'ghost') : ''));
      }
      if (rows.length > 60) box.append(el('p', { style: 'opacity:.7;font-size:12px', textContent: `แสดง 60 จาก ${rows.length} รายการ พิมพ์ค้นหาเพื่อกรอง` }));
    };
    inp.addEventListener('input', draw);
    body.append(inp, box); draw();
  },
  vshop(body, d, title) {
    title(`🎎 ${d.title}`);
    body.append(el('p', { textContent: `ร้านของ ${d.name} (ตุ๊กตาร้านค้าขายให้)` }));
    if (!d.items.length) body.append(el('p', { textContent: 'ขายหมดแล้ว!' }));
    d.items.forEach((e, k) => {
      const it = S.items[e.id];
      body.append(el('div', { style: 'display:flex;gap:8px;align-items:center;padding:6px;border-radius:9px;background:rgba(255,255,255,.06);margin-bottom:5px' },
        el('span', { class: 'vico' }, iconOf(it)),
        el('span', { style: 'flex:1;font-size:12px' }, el('b', { textContent: `${plusName(it, e.p)} ×${e.n}` }), el('br'), describe(it, e.p)),
        d.mine ? `${e.price}g` : btn(`${e.price}g`, () => S.send({ t: 'vbuy', owner: d.owner, k, n: 1 })),
        !d.mine && e.n > 1 ? btn(`ซื้อหมด ${e.price * e.n}g`, () => S.send({ t: 'vbuy', owner: d.owner, k, n: e.n }), 'ghost') : ''));
    });
    if (d.mine) body.append(el('p', { textContent: `เงินรอเก็บ: 💰 ${d.earnings}` }), btn('ปิดร้านและเก็บของทั้งหมด', () => S.send({ t: 'vclose' })));
  },
};

export function onTrade(m) {
  if (m.closed) { if (S.win && S.win.kind === 'trade') { S.win.data.closed = true; closeWin(); } return; }
  if (S.win && S.win.kind === 'trade') { Object.assign(S.win.data, m); renderWin(); } else openWin('trade', { ...m, picks: [] });
}
export function onWin(kind, data) {
  if (kind === 'vshop' && data.closed) { if (S.win && S.win.kind === 'vshop') closeWin(); return; }
  openWin(kind, data);
}

// ------------------------------------------------------------------ player context menu & invites
export function openPlayerMenu(p, sx, sy, mine) {
  const box = $('pmenu');
  box.innerHTML = '';
  const act = (label, fn) => btn(label, () => { hide('pmenu'); fn(); });
  box.append(el('b', { textContent: `${p.n} · Lv ${p.l}${p.g ? ` «${p.g}»` : ''}` }),
    act('🤝 ชวนเข้าปาร์ตี้', () => S.send({ t: 'pinvite', id: p.id })),
    act('⚔️ ท้าดวล (PvP)', () => S.send({ t: 'dinvite', id: p.id })),
    act('💬 ส่งข้อความ (กระซิบ)', () => S.hooks.whisper(p.n)),
    act('💱 แลกของ', () => S.send({ t: 'tinvite', id: p.id })),
    act('💞 สิงร่าง (Soul Link)', () => S.send({ t: 'linvite', id: p.id })),
    mine.mentor && p.l <= 30 ? act('🎓 รับเป็นลูกศิษย์', () => S.send({ t: 'minvite', id: p.id })) : '',
    mine.guild && !p.g ? act('🏰 ชวนเข้ากิลด์', () => S.send({ t: 'ginvite', id: p.id })) : '',
    mine.leader && p.pt && p.pt === mine.pt ? act('🚪 เตะออกจากปาร์ตี้', () => S.send({ t: 'pkick', id: p.id })) : '',
    act('👤 ดูข้อมูล', () => S.send({ t: 'inspect', id: p.id })),
    act('✕ ปิด', () => {}));
  box.style.left = Math.min(window.innerWidth - 210, Math.max(6, sx + 10)) + 'px';
  box.style.top = Math.min(window.innerHeight - 380, Math.max(6, sy - 40)) + 'px';
  show('pmenu');
}
export function showInvite(m) {
  $('inviteText').textContent = m.text;
  show('inviteBox');
  clearTimeout(S.inviteT);
  S.inviteT = setTimeout(() => hide('inviteBox'), 30000);
}
