// HUD windows: hotbar, bag/equipment, shop, Kin, quests, crafting, social, trading, vendors, ranking.
import { drawKin, drawChar, SKILL_ICON, JOB_LOOK } from './art.js';
import { ACTIONS, getBinds, setBind, resetBinds, keyLabel } from './keys.js';
import { getSound, setSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const WEAPON_JOB = { sword: 'Swordsman', bow: 'Archer', staff: 'Mage', mace: 'Cleric' };
const JOB_WEAPON = { swordsman: 'sword', archer: 'bow', mage: 'staff', cleric: 'mace' };
const SLOT_NAME = { weapon: 'Weapon', armor: 'Armor', acc: 'Accessory', cos: 'Cosmetic' };
const INV_SLOTS = 40;

const S = {
  send: () => {}, hooks: {}, items: {}, kins: {}, skills: [], job: null, jobNames: [], recipes: [], life: {}, kinEvolve: 15,
  inv: [], eq: {}, me: null, shop: null, tab: 'buy', sel: null, confirmDiscard: false,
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

function statText(it) {
  const parts = [];
  for (const [k, lab] of [['atk', 'ATK'], ['def', 'DEF'], ['hp', 'HP'], ['mp', 'MP']]) if (it[k]) parts.push(`${lab} +${it[k]}`);
  return parts.join(' · ');
}
function reqText(it) {
  const me = S.me;
  const out = [];
  if (it.lvl) out.push(el('span', { class: me && me.lvl < it.lvl ? 'bad' : '', textContent: `Lv ${it.lvl}` }));
  if (it.wtype) out.push(el('span', { class: JOB_WEAPON[S.job] !== it.wtype ? 'bad' : '', textContent: ` · ${WEAPON_JOB[it.wtype]} only` }));
  return out;
}
function describe(it) {
  if (it.type === 'equip') return el('span', {}, `${SLOT_NAME[it.slot]}${statText(it) ? ' · ' + statText(it) : ''} · `, ...reqText(it), it.desc ? ` · ${it.desc}` : '');
  return it.desc || '';
}
const tierClass = (it) => (it.tier ? 't' + Math.min(5, it.tier) : '');
const count = (id) => S.inv.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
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
  $('btnAuto').onclick = () => send(S.me && S.me.auto ? { t: 'auto', q: null } : { t: 'auto' });
  $('btnHp').onclick = () => send({ t: 'use', id: bestPotion('hp') });
  $('btnMp').onclick = () => send({ t: 'use', id: bestPotion('mp') });
  for (let i = 0; i < 6; i++) $('btnSkill' + i).onclick = () => send({ t: 'skill', i });
  $('tabBuy').onclick = () => { S.tab = 'buy'; renderShop(); };
  $('tabSell').onclick = () => { S.tab = 'sell'; renderShop(); };
  $('gwClose').onclick = closeWin;
  $('inviteYes').onclick = () => { send({ t: 'answer', yes: true }); hide('inviteBox'); };
  $('inviteNo').onclick = () => { send({ t: 'answer', yes: false }); hide('inviteBox'); };
}
// use the small potion first, the strong one when the small one runs out
export function bestPotion(kind) {
  const ids = kind === 'hp' ? ['hp_potion', 'hi_hp_potion'] : ['mp_potion', 'hi_mp_potion'];
  return ids.find((id) => count(id) > 0) || ids[0];
}

export function setGameData(w) {
  S.items = w.items; S.kins = w.kins; S.skills = w.skills; S.job = w.job; S.jobNames = w.jobNames; S.recipes = w.recipes; S.life = w.life; S.kinEvolve = w.kinEvolve;
  S.skills.forEach((sk, i) => {
    const b = $('btnSkill' + i);
    b.querySelector('.ic').textContent = SKILL_ICON[sk.id] || '⭐';
    b.querySelector('small').textContent = sk.name;
    b.classList.toggle('tier', !!sk.tier);
    b.title = `${sk.name} (${i + 1}) · ${sk.mp} MP · unlocks at Lv ${sk.lvl}${sk.tier ? ` as ${S.jobNames[sk.tier - 1]}` : ''}`;
  });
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
  S.sel = null; renderBag();
}
export function toggleKin() {
  if (isOpen('kinPanel')) return hide('kinPanel');
  hide('bag'); hide('shop'); closeWin();
  show('kinPanel');
  renderKin(true);
}

// ------------------------------------------------------------------ data updates
export function setInv(inv, eq) {
  S.inv = inv; S.eq = eq;
  if (S.sel !== null && S.sel.i !== undefined && !inv[S.sel.i]) S.sel = null;
  const hp = count('hp_potion') + count('hi_hp_potion'), mp = count('mp_potion') + count('hi_mp_potion');
  $('hpCount').textContent = hp; $('mpCount').textContent = mp;
  $('btnHp').firstChild.textContent = count('hp_potion') || !count('hi_hp_potion') ? '🍯' : '🍮';
  $('btnMp').firstChild.textContent = count('mp_potion') || !count('hi_mp_potion') ? '🍵' : '🧋';
  $('btnHp').classList.toggle('off', !hp);
  $('btnMp').classList.toggle('off', !mp);
  if (isOpen('bag')) renderBag();
  if (isOpen('shop') && S.tab === 'sell') renderShop();
  if (S.win && ['craft', 'trade', 'vsetup', 'char'].includes(S.win.kind)) renderWin();
}

let lastKinKey = '', lastPartyKey = '', lastHotbar = '';
export function setMe(me) {
  const prev = S.me;
  S.me = me;
  const tier = me.tier || 1;
  const hb = `${tier}`;
  if (hb !== lastHotbar) {
    lastHotbar = hb;
    $('actions').classList.toggle('base', tier < 2);
    $('actions').classList.toggle('t2', tier === 2);
  }
  S.skills.forEach((sk, i) => {
    const b = $('btnSkill' + i);
    const locked = me.lvl < sk.lvl || tier < (sk.tier || 1);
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
      const span = el('span', { textContent: `${SKILL_ICON[b.id] || '⭐'} ${b.name}${b.left ? ' ' + b.left + 's' : ''}` });
      if (b.id === 'doll') { span.className = 'click'; span.title = 'Tap to end'; span.onclick = () => S.send({ t: 'undoll' }); }
      if (b.id === 'link') { span.className = 'click'; span.title = 'Tap to end'; span.onclick = () => S.send({ t: 'unlink' }); }
      bf.append(span);
    }
  }
  $('bagGold').textContent = `💰 ${me.gold}`;
  $('shopGold').textContent = `💰 ${me.gold}`;
  if (isOpen('bag') && prev && (prev.lvl !== me.lvl || prev.atk !== me.atk || prev.def !== me.def || prev.mh !== me.mh)) renderBag();
  const kk = JSON.stringify(me.kin);
  if (isOpen('kinPanel') && kk !== lastKinKey) { lastKinKey = kk; renderKin(); }
  if (me.party !== undefined) {
    const pk = JSON.stringify(me.party);
    if (pk !== lastPartyKey) { lastPartyKey = pk; renderParty(me.party); }
  }
  $('btnAuto').classList.toggle('on', !!me.auto);
  if (me.link) setBanner(`💞 Soul Linked inside ${me.link}`, 'End link', () => S.send({ t: 'unlink' }));
  else if (S.bannerKind === 'link') setBanner(null);
  else if (me.auto && S.bannerKind !== 'place') {
    const q = S.quests.list.find((x) => x.id === me.auto);
    setBanner(me.auto === 'train' ? '🧭 Auto: ฝึกเลเวล' : `🧭 Auto: ${q ? q.name : 'quest'}`, 'Stop', () => S.send({ t: 'auto', q: null }), 'auto');
  } else if (!me.auto && S.bannerKind === 'auto') setBanner(null);
  if (S.win && S.win.kind === 'char' && prev && (prev.lvl !== me.lvl || JSON.stringify(prev.life) !== JSON.stringify(me.life))) renderWin();
}

export function setBanner(text, label, onclick, kind = 'link') {
  const b = $('banner');
  if (!text) { hide('banner'); S.bannerKind = null; return; }
  if (S.bannerKind === kind && b.dataset.t === text) return;
  S.bannerKind = kind; b.dataset.t = text;
  b.innerHTML = '';
  b.append(text, label ? btn(label, onclick) : '');
  show('banner');
}

// ------------------------------------------------------------------ party frame & quest tracker
function renderParty(party) {
  const box = $('party');
  if (!party) { hide('party'); return; }
  box.innerHTML = '';
  box.append(el('b', { textContent: '🤝 Party' }));
  for (const m of party.members) {
    box.append(el('div', { class: 'pm' + (m.same ? '' : ' far') },
      el('b', { textContent: `${m.id === party.leader ? '👑' : ''}${m.n} Lv${m.l}${m.dead ? ' 💀' : ''}` }),
      m.same ? '' : el('small', { textContent: ` · ${m.map}` }),
      el('div', { class: 'bar hp' }, el('i', { style: `width:${(100 * m.hp) / m.mh}%` })),
      el('div', { class: 'bar mp' }, el('i', { style: `width:${(100 * m.mp) / m.mm}%` }))));
  }
  box.append(btn('Leave party', () => S.send({ t: 'pleave' })));
  show('party');
}
export function setQuests(q) {
  S.quests = q;
  const tr = $('tracker');
  tr.innerHTML = '';
  for (const x of q.list.slice(0, 4)) {
    tr.append(el('div', { class: x.ready ? 'ready' : '' }, el('b', { textContent: x.name }), el('br'), x.ready ? `✅ Return to ${x.to}` : objText(x)));
  }
  tr.classList.toggle('hidden', !q.list.length);
  if (S.win && S.win.kind === 'quests') renderWin();
}
function objText(q) {
  const o = q.obj, it = (id) => (S.items[id] ? S.items[id].name : id);
  if (o.kill) return `Defeat ${o.kill.replace(/_/g, ' ')} ${q.progress}`;
  if (o.collect) return `Collect ${it(o.collect)} ${q.progress}`;
  if (o.visit) return `Travel to ${o.visit === 'isle' ? 'your Sky Isle' : o.visit}`;
  if (o.talk) return `Talk to ${q.to}`;
  return q.progress;
}
export const questMarks = () => S.quests.marks || {};

// ------------------------------------------------------------------ bag
function renderBag() {
  const me = S.me;
  for (const slotEl of document.querySelectorAll('.eslot')) {
    const slot = slotEl.dataset.slot, id = S.eq[slot], it = id && S.items[id];
    slotEl.innerHTML = '';
    slotEl.append(it ? it.icon : '', el('i', { textContent: SLOT_NAME[slot] }));
    slotEl.classList.toggle('full', !!it);
    slotEl.classList.toggle('sel', !!(S.sel && S.sel.slot === slot));
    slotEl.onclick = () => { S.sel = it ? { slot } : null; S.confirmDiscard = false; renderBag(); };
  }
  if (me) $('charStats').innerHTML = `<b>${jobTitle()}</b><br>ATK <b>${me.atk}</b> · DEF <b>${me.def}</b><br>HP ${me.mh} · MP ${me.mm}`;
  const grid = $('bagGrid');
  grid.innerHTML = '';
  for (let i = 0; i < INV_SLOTS; i++) {
    const s = S.inv[i], it = s && S.items[s.id];
    const c = el('div', { class: 'cell' + (it ? ' ' + tierClass(it) : '') + (S.sel && S.sel.i === i ? ' sel' : '') });
    if (it) {
      c.append(it.icon);
      if (s.n > 1) c.append(el('b', { textContent: s.n }));
      c.title = it.name;
      c.onclick = () => { S.sel = { i }; S.confirmDiscard = false; renderBag(); };
    }
    grid.append(c);
  }
  renderItemInfo();
}

function renderItemInfo() {
  const box = $('itemInfo');
  box.innerHTML = '';
  if (!S.sel) { box.textContent = `Tap an item to see details. (${S.inv.length}/${INV_SLOTS})`; return; }
  if (S.sel.slot) {
    const it = S.items[S.eq[S.sel.slot]];
    if (!it) return;
    box.append(el('b', { textContent: `${it.icon} ${it.name}` }), el('div', {}, describe(it)),
      el('div', { class: 'btns' }, btn('Unequip', () => { S.send({ t: 'unequip', slot: S.sel.slot }); S.sel = null; })));
    return;
  }
  const i = S.sel.i, s = S.inv[i], it = s && S.items[s.id];
  if (!it) return;
  const btns = el('div', { class: 'btns' });
  const onMyIsle = S.map && S.map.isle && S.map.owner === S.myName.toLowerCase();
  if (it.type === 'equip') btns.append(btn('Equip', () => { S.send({ t: 'equip', i }); S.sel = null; }));
  if (it.type === 'use') btns.append(btn(it.use.kin ? 'Hatch' : it.use.vendor ? 'Set up stall' : 'Use', () => S.send({ t: 'use', i })));
  if ((it.type === 'furn' || it.type === 'seed') && onMyIsle) btns.append(btn(it.type === 'seed' ? 'Plant' : 'Place', () => { hide('bag'); S.hooks.startPlace(i, it); }));
  if (S.shop && it.sell) btns.append(btn(`Sell (${it.sell * s.n}g)`, () => S.send({ t: 'sell', i, n: s.n })));
  btns.append(el('button', {
    class: 'danger', textContent: S.confirmDiscard ? 'Really discard?' : 'Discard',
    onclick: () => {
      if (!S.confirmDiscard) { S.confirmDiscard = true; renderItemInfo(); return; }
      S.send({ t: 'discard', i }); S.sel = null; S.confirmDiscard = false;
    },
  }));
  box.append(el('b', { textContent: `${it.icon} ${it.name}${s.n > 1 ? ' ×' + s.n : ''}` }), el('div', {}, describe(it)),
    el('div', { textContent: it.sell ? `Sells for ${it.sell} gold` : 'Cannot be sold to shops', style: 'opacity:.6;font-size:11px' }), btns);
}

// ------------------------------------------------------------------ shop
export function openShop(m) {
  S.shop = m; S.tab = 'buy';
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
  const list = $('shopList');
  list.innerHTML = '';
  if (S.tab === 'buy') {
    for (const id of S.shop.items) {
      const it = S.items[id];
      const btns = [btn(`${it.price}g`, () => S.send({ t: 'buy', id, n: 1 }))];
      if ((it.type === 'use' && !it.use.kin && !it.use.vendor) || it.type === 'seed') btns.push(btn('×5', () => S.send({ t: 'buy', id, n: 5 })));
      list.append(el('div', { class: 'item' }, el('span', { class: 'ic', textContent: it.icon }),
        el('span', { class: 'nm' }, it.name, el('small', {}, describe(it))), ...btns));
    }
  } else {
    if (!S.inv.length) list.append(el('p', { textContent: 'Your bag is empty.' }));
    S.inv.forEach((s, i) => {
      const it = S.items[s.id];
      if (!it.sell) return;
      const btns = [btn(`Sell ${it.sell}g`, () => S.send({ t: 'sell', i, n: 1 }))];
      if (s.n > 1) btns.push(btn(`All ${it.sell * s.n}g`, () => S.send({ t: 'sell', i, n: s.n })));
      list.append(el('div', { class: 'item' }, el('span', { class: 'ic', textContent: it.icon }),
        el('span', { class: 'nm' }, `${it.name}${s.n > 1 ? ' ×' + s.n : ''}`, el('small', {}, it.type === 'equip' ? statText(it) : it.desc || '')), ...btns));
    });
  }
}

// ------------------------------------------------------------------ Kin
let kinAnim = 0;
function renderKin(force) {
  const body = $('kinBody');
  const k = S.me && S.me.kin;
  if (force) lastKinKey = JSON.stringify(k);
  body.innerHTML = '';
  if (!k) {
    body.append(el('p', { textContent: 'You do not have a Kin yet.' }),
      el('p', { textContent: 'Buy a 🥚 Kin Egg from Elder Tomo in Brightwell Village and hatch it from your bag. A Kin follows you, fights, uses its own skill and grows stronger with you.' }));
    return;
  }
  const def = S.kins[k.type];
  const cv = el('canvas', { width: 90, height: 80 });
  const pct = Math.floor((100 * k.exp) / k.need);
  const ai = k.ai;
  const sel = (key, val, opts) => {
    const s = el('select', { onchange: (e) => S.send({ t: 'kin', a: 'ai', [key]: key === 'healAt' ? Number(e.target.value) : e.target.value }) });
    for (const [v, label] of opts) s.append(el('option', { value: v, textContent: label, selected: String(v) === String(val) }));
    return s;
  };
  body.append(
    el('div', { class: 'kinhead' }, cv, el('div', {},
      el('b', { textContent: `${k.evo ? 'Grand ' : ''}${def.name}  Lv ${k.lvl}` }),
      el('div', { textContent: def.desc, style: 'font-size:12px;opacity:.85;margin-top:3px' }),
      el('div', { class: 'bar xp', style: 'margin-top:6px' }, el('i', { style: `width:${pct}%` })),
      el('div', { textContent: `Growth ${pct}% · Skill: ${def.skill.name} · ${k.out ? 'Summoned' : 'Resting'}${k.evo ? ' · 🌟 Evolved' : ` · evolves at Lv ${S.kinEvolve}`}`, style: 'font-size:11px;margin-top:3px;opacity:.8' }))),
    el('h4', { textContent: '🧠 Kin AI', style: 'margin:10px 0 4px;color:#ffe48a' }),
    el('div', { class: 'row2', style: 'display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:12px' },
      'Behaviour', sel('mode', ai.mode, [['attack', '⚔️ Attack anything near'], ['assist', '🤝 Assist me only'], ['follow', '🕊️ Follow only']]),
      'Skill', sel('skill', ai.skill, [['always', 'Always'], ['boss', 'Bosses only'], ['never', 'Never']]),
      'Heal me below', sel('healAt', ai.healAt, [[30, '30% HP'], [50, '50% HP'], [70, '70% HP'], [90, '90% HP']])),
    el('div', { class: 'btns' },
      btn(k.out ? 'Dismiss' : 'Summon', () => S.send({ t: 'kin', a: 'out' })),
      count('kin_treat') ? btn(`🍪 Give treat (${count('kin_treat')})`, () => S.send({ t: 'use', id: 'kin_treat' })) : ''));
  const g = cv.getContext('2d');
  const id = ++kinAnim;
  const loop = (t) => {
    if (id !== kinAnim || !isOpen('kinPanel')) return;
    g.clearRect(0, 0, 90, 80);
    g.save(); g.translate(45, 66); g.scale(2, 2); drawKin(g, 0, 0, k.type, t / 1000, 1, k.evo); g.restore();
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
    'NPC ที่มี ❗ มีเควสให้รับ ส่วน ❓ คือเควสพร้อมส่ง เริ่มจาก Elder Tomo กลางหมู่บ้าน',
    'กด 🧭 ให้ตัวละครเดินทำเควสเอง: เดินไปหา NPC รับ/ส่งเควส ตีมอนสเตอร์ เก็บของ และดื่มยาเมื่อ HP ต่ำ แตะพื้นเมื่อไหร่ก็หยุด',
  ]],
  ['⚔️ การต่อสู้', [
    'คีย์บอร์ด: เดินด้วย W A S D หรือลูกศร · ตีธรรมดา Numpad 0 หรือ Space (ตีเร็วแต่เบา) · สกิล Numpad 1–6 หรือ 1–6 · เปลี่ยนปุ่มได้ที่ ☰ → ⌨️ ตั้งค่าปุ่ม',
    'ปุ่มวงกลมใหญ่ขวาล่างคือสกิล ใช้ MP และมีคูลดาวน์ แรงกว่าตีธรรมดามาก สกิลใหม่ปลดล็อกที่ Lv 4 และ 8',
    '🍯 ยา HP และ 🍵 ยา MP (คีย์ Numpad 7 / 8 หรือ H / J) ซื้อได้ที่ Elder Tomo ไปหา Nurse Pia เพื่อรักษาฟรี',
    'มอนสเตอร์บางตัว (เช่น Thornboar, Duskwing) จะเข้ามาตีเองเมื่อเดินใกล้ ระวังโดนรุม!',
    'ตายแล้วจะฟื้นที่หมู่บ้าน ไม่เสียของ',
  ]],
  ['💪 อัปสเตตัส', [
    'ได้ 3 แต้มทุกเลเวล กดปุ่ม 💪 ข้างทอง (หรือ 🧝 Character) เพื่อเพิ่มแต้ม',
    'STR = พลังโจมตี · AGI = ตีเร็ว เดินเร็ว · VIT = HP และ DEF · INT = MP และพลังสกิล/ฮีล · DEX = คริติคอล',
    'รีเซ็ตแต้มฟรีก่อน Lv 10 หลังจากนั้น 200 ทอง',
  ]],
  ['🗺️ แผนที่', [
    'Brightwell Village: เมืองปลอดภัย มีร้านค้าและ NPC ทั้งหมด',
    'Whisperleaf Meadow (Lv 1–8): ออกประตูวาร์ปฝั่งตะวันออกของเมือง มีบอส 👑 King Gelatus (Lv 8) ทางเหนือของทุ่ง',
    'Crystal Cavern (Lv 10–15): ทางเหนือของทุ่ง มีบอส Crystal Warden',
    'Sunken Ruins (Lv 18+): ดันเจี้ยนในถ้ำ แยกห้องตามปาร์ตี้ · Starfall Highlands (Lv 25+): ประตูเหนือของเมือง',
  ]],
  ['🎒 ไอเทมและอุปกรณ์', [
    'กด 🎒 แล้วแตะอาวุธ/เกราะเพื่อสวมใส่',
    'Smith Garo ขายอาวุธของอาชีพคุณทุกระดับ เกราะ และเครื่องประดับ — ตีมอนสเตอร์เก็บเงินแล้วไปซื้อได้เลย',
    'มอนสเตอร์ทุกตัวมีโอกาสดรอปอาวุธของอาชีพคุณ บอสดรอปบ่อยมาก',
    'ขายของที่ไม่ใช้กับร้านไหนก็ได้ (แท็บ Sell)',
  ]],
  ['🐾 คู่หู Kin', [
    'ซื้อ 🥚 ไข่ Kin (150 ทอง) จาก Elder Tomo แล้วกดใช้ในกระเป๋าเพื่อฟัก',
    'Kin ช่วยสู้ มีสกิลของตัวเอง ตั้ง AI ได้ในหน้าต่าง 🐾 และวิวัฒนาการที่ Lv 15',
  ]],
  ['⛏️ อาชีพสายชีวิต', [
    'แตะสายแร่เพื่อขุด แตะพุ่มสมุนไพรเพื่อเก็บ แตะน้ำในบ่อเพื่อตกปลา',
    'นำวัตถุดิบไปคราฟต์ยาและอุปกรณ์กับ Artisan Lumi',
  ]],
  ['👥 เล่นกับเพื่อน', [
    'แตะผู้เล่นคนอื่น: 🤝 ปาร์ตี้ (ได้ EXP เพิ่ม), 💱 เทรด, 🏰 กิลด์, 💞 Soul Link (เข้าไปอยู่ในตัวเพื่อนเพื่อเพิ่มพลังให้)',
    'แชต: พิมพ์ปกติ = ทุกคนในแผนที่ · /p ปาร์ตี้ · /g กิลด์ · /w ชื่อ ข้อความ = กระซิบ',
  ]],
  ['✨ ระบบพิเศษ', [
    '🏝️ Sky Isle: Captain Bo พาไปเกาะส่วนตัว วางเฟอร์นิเจอร์และปลูกพืช',
    '🎎 Shop Puppet: เปิดแผงขายของในเมือง ขายต่อแม้ออฟไลน์',
    '🪆 Doll: ไอเทมแปลงร่างเป็นมอนสเตอร์ มอนสเตอร์ทั่วไปจะไม่สนใจคุณ',
    '🎖️ Lv 20 และ 40 ไปหา Master Kael เพื่อเลื่อนขั้นอาชีพและรับสกิลใหม่',
    '🏮 อีเวนต์ตามฤดูกาล และ 🎁 รางวัลล็อกอินทุกวัน',
  ]],
];

const RENDER = {
  menu(body, d, title) {
    title('☰ Menu');
    const go = (k) => () => openWin(k);
    body.append(el('div', { class: 'menu' },
      btn('📜 Quests', go('quests')), btn('🧝 Character', go('char')),
      btn('🎒 Bag', () => { closeWin(); toggleBag(); }), btn('🐾 Kin', () => { closeWin(); toggleKin(); }),
      btn('🏰 Guild', () => { S.send({ t: 'guild', a: 'info' }); openWin('guild', { pending: true }); }),
      btn('🏆 Ranking', () => { S.send({ t: 'rank' }); openWin('rank', { pending: true }); }),
      btn('🏝️ My Sky Isle', () => { S.send({ t: 'chat', text: '/isle' }); closeWin(); }),
      btn('📖 คู่มือเกม', go('guide')), btn('⌨️ ตั้งค่าปุ่ม', go('keys')), btn('🔊 เสียง', go('sound')), btn('💡 เริ่มคำแนะนำใหม่', () => { closeWin(); S.hooks.restartTips?.(); }),
      btn('❓ Help', go('help'))));
  },
  help(body, d, title) {
    title('❓ How to play');
    const lines = [
      '👆 Tap the ground to walk, monsters to attack, NPCs to talk.',
      '👥 Tap another player for party, trade, guild, Soul Link and more.',
      '⛏️ Tap ore veins, herb bushes or water to gather. Craft with Artisan Lumi.',
      '📜 Yellow ❗ marks NPCs with quests, ❓ marks quests ready to hand in.',
      '🏝️ Captain Bo flies you to your own Sky Isle. Place furniture and plant seeds there.',
      '🎎 Use a Shop Puppet in the village to open a stall that sells while you are offline.',
      '🎖️ At Lv 20 and Lv 40, Master Kael opens your next job path with new skills.',
      '⌨️ WASD / arrows walk · Num 0 or Space attack · Num 1-6 or 1-6 skills · Num 7/8 or H/J potions · F auto quest · I bag · K Kin · Q quests · M menu · Enter chat — change them in ☰ → ⌨️',
      '💬 /p party · /g guild · /w name text · /guild create Name · /isle name · /leave',
    ];
    for (const l of lines) body.append(el('p', { textContent: l }));
  },
  sound(body, d, title) {
    title('🔊 เสียง');
    const c = getSound();
    const toggle = (k, label) => el('label', { class: 'srow2' },
      el('input', { type: 'checkbox', checked: c[k], onchange: (e) => setSound({ [k]: e.target.checked }) }), ' ' + label);
    const vol = el('input', { type: 'range', min: 0, max: 100, value: Math.round(c.vol * 100), style: 'width:100%' });
    vol.oninput = () => setSound({ vol: vol.value / 100 });
    body.append(toggle('sfx', '🔔 เสียงเอฟเฟกต์ (ตี สกิล เลเวลอัป)'), toggle('music', '🎵 เพลงประกอบ (เปลี่ยนตามแผนที่)'),
      el('p', { textContent: '🔉 ความดัง' }), vol,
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
    title('📜 Quests');
    const q = S.quests;
    if (!q.list.length) body.append(el('p', { textContent: 'No active quests. Look for NPCs with a yellow ❗ above their head — or tap 🧭 to let your character find one.' }),
      btn('🧭 Find a quest for me', () => { S.send({ t: 'auto' }); closeWin(); }));
    for (const x of q.list) {
      body.append(el('div', { class: 'q' },
        el('b', { textContent: `${x.ch ? `Ch.${x.ch} · ` : x.job ? '🎖️ ' : '⭐ '}${x.name}` }),
        el('div', { class: x.ready ? 'ok' : '', textContent: x.ready ? `✅ Ready! Return to ${x.to}` : objText(x) }),
        el('small', { textContent: x.text }),
        el('div', {}, el('button', { class: 'auto', textContent: S.me && S.me.auto === x.id ? '⏹ Stop auto' : '🧭 Auto quest',
          onclick: () => { S.send(S.me && S.me.auto === x.id ? { t: 'auto', q: null } : { t: 'auto', q: x.id }); closeWin(); } }))));
    }
    body.append(el('p', { textContent: `Completed quests: ${q.done}`, style: 'opacity:.7;font-size:12px' }));
  },
  char(body, d, title) {
    const me = S.me;
    title('🧝 Character');
    const cv = el('canvas', { width: 90, height: 100 });
    body.append(el('div', { class: 'kinhead', style: 'display:flex;gap:10px;align-items:center' }, cv,
      el('div', {}, el('b', { textContent: `${S.myName} · ${jobTitle()}` }), el('br'),
        `Level ${me.lvl} · EXP ${me.exp}/${me.need}`, el('br'), `ATK ${me.atk} · DEF ${me.def} · HP ${me.mh} · MP ${me.mm}`, el('br'),
        `💰 ${me.gold}${me.guild ? ` · 🏰 ${me.guild}` : ''}`, el('br'),
        el('small', { textContent: `Job path: ${S.jobNames.join(' → ')}`, style: 'opacity:.7' }))));
    const g = cv.getContext('2d');
    g.save(); g.translate(45, 92); g.scale(1.3, 1.3);
    drawChar(g, 0, 0, { race: S.hooks.myRace(), job: S.job, dir: 1, tier: me.tier, weapon: S.items[S.eq.weapon]?.tier || 0, armor: S.items[S.eq.armor]?.tier || 0, cos: S.eq.cos }, 0);
    g.restore();
    // status points
    const STATS = [
      ['str', 'STR', 'พลังโจมตี +1%'], ['agi', 'AGI', 'ตีเร็วขึ้น +1.5% · เดินเร็วขึ้นเล็กน้อย'], ['vit', 'VIT', 'HP +1.5% · DEF +0.5%'],
      ['int', 'INT', 'MP +2% · สกิล/ฮีลแรงขึ้น +1%'], ['dex', 'DEX', 'โอกาสคริติคอล +0.4%'],
    ];
    body.append(el('h4', { textContent: `💪 Status — เหลือ ${me.sfree} แต้ม (ได้ 3 แต้มต่อเลเวล)` }));
    const box = el('div', { class: 'stats' });
    for (const [k, label, desc] of STATS) {
      const plus = (n) => el('button', { class: 'plus', textContent: n === 1 ? '+1' : '+5', disabled: me.sfree < 1,
        onclick: () => { S.send({ t: 'stat', k, n }); setTimeout(() => openWin('char'), 250); } });
      box.append(el('div', { class: 'srow' }, el('b', { textContent: label }), el('span', { class: 'sval', textContent: me.stp[k] }),
        el('small', { textContent: desc }), plus(1), plus(5)));
    }
    body.append(box, el('p', { class: 'muted', textContent: `คริติคอล ${me.crit}% · ตีธรรมดาทุก ${me.aspd} วินาที` }),
      btn(me.lvl >= 10 ? '↺ รีเซ็ตแต้ม (200 ทอง)' : '↺ รีเซ็ตแต้ม (ฟรีจนถึง Lv 10)', () => { S.send({ t: 'stat', reset: true }); setTimeout(() => openWin('char'), 250); }));
    body.append(el('h4', { textContent: '🌿 Life skills' }));
    const life = el('div', { class: 'life' });
    const icons = { mining: '⛏️', herb: '🌿', fishing: '🎣', craft: '🔨' };
    for (const [k, name] of Object.entries(S.life)) {
      const l = me.life[k], need = Math.floor(30 * Math.pow(l.l, 1.5));
      life.append(el('div', {}, `${icons[k]} ${name} Lv ${l.l}`, el('div', { class: 'bar xp' }, el('i', { style: `width:${(100 * l.e) / need}%` }))));
    }
    body.append(life);
    body.append(el('h4', { textContent: '✨ Skills' }));
    for (const sk of S.skills) {
      const locked = me.lvl < sk.lvl || (me.tier || 1) < (sk.tier || 1);
      body.append(el('p', { class: locked ? 'bad' : '', textContent: `${SKILL_ICON[sk.id] || '⭐'} ${sk.name} — ${sk.mp} MP, ${sk.cd}s${locked ? ` (Lv ${sk.lvl}${sk.tier ? ', ' + S.jobNames[sk.tier - 1] : ''})` : ''}` }));
    }
  },
  craft(body, d, title) {
    title('🔨 Crafting with Artisan Lumi');
    const lvl = S.me.life.craft.l;
    body.append(el('p', { textContent: `Crafting Lv ${lvl}. Materials come from monsters, ore veins, herb bushes and fishing.`, style: 'opacity:.8' }));
    S.recipes.forEach((r, i) => {
      const out = S.items[r.out];
      const can = lvl >= r.lvl && Object.entries(r.ing).every(([id, n]) => count(id) >= n);
      const ing = Object.entries(r.ing).map(([id, n]) => el('span', { class: count(id) >= n ? 'ok' : 'bad', textContent: `${S.items[id].icon}${S.items[id].name} ${count(id)}/${n}  ` }));
      body.append(el('div', { class: 'item', style: 'display:flex;gap:8px;align-items:center;padding:6px;border-radius:9px;background:rgba(255,255,255,.06);margin-bottom:5px' },
        el('span', { textContent: out.icon, style: 'font-size:24px' }),
        el('span', { style: 'flex:1;font-size:12px' }, el('b', { textContent: `${out.name} ×${r.n}` }), lvl < r.lvl ? el('span', { class: 'bad', textContent: ` (Craft Lv ${r.lvl})` }) : '', el('br'), ...ing),
        el('button', { textContent: 'Craft', disabled: !can, onclick: () => S.send({ t: 'craft', r: i, n: 1 }) }),
        el('button', { textContent: '×5', disabled: !can, class: 'ghost', onclick: () => S.send({ t: 'craft', r: i, n: 5 }) })));
    });
  },
  guild(body, d, title) {
    title('🏰 Guild');
    if (d.pending) { body.append(el('p', { textContent: 'Loading…' })); return; }
    if (!d.name) {
      const inp = el('input', { placeholder: 'Guild name', maxLength: 16 });
      body.append(el('p', { textContent: 'You are not in a guild. Found one for 500 gold, or ask a guild member to invite you (tap them).' }),
        el('div', { class: 'row2' }, inp, btn('Found guild', () => { S.send({ t: 'chat', text: '/guild create ' + inp.value }); setTimeout(() => S.send({ t: 'guild', a: 'info' }), 600); })));
      return;
    }
    body.append(el('p', {}, el('b', { textContent: `«${d.name}»` }), ` · Leader: ${d.leader}`));
    const tb = el('table', {}, el('tr', {}, el('th', { textContent: 'Member' }), el('th', { textContent: 'Lv' }), el('th', { textContent: 'Job' }), el('th', { textContent: '' })));
    for (const m of d.members) tb.append(el('tr', {}, el('td', { textContent: m.name }), el('td', { textContent: m.lvl }), el('td', { textContent: JOB_LOOK[m.job]?.label || m.job }), el('td', { textContent: m.online ? '🟢' : '⚪' })));
    body.append(tb, el('p', { textContent: 'Guild chat: start a message with /g', style: 'opacity:.7;font-size:12px' }),
      btn('Leave guild', () => { S.send({ t: 'chat', text: '/guild leave' }); closeWin(); }, 'danger'));
  },
  rank(body, d, title) {
    title('🏆 Ranking');
    if (d.pending) { body.append(el('p', { textContent: 'Loading…' })); return; }
    const tb = el('table', {}, el('tr', {}, el('th', { textContent: '#' }), el('th', { textContent: 'Name' }), el('th', { textContent: 'Lv' }), el('th', { textContent: 'Job' })));
    d.list.forEach((r, i) => tb.append(el('tr', {}, el('td', { textContent: ['🥇', '🥈', '🥉'][i] || i + 1 }), el('td', { textContent: r.name }), el('td', { textContent: r.lvl }), el('td', { textContent: `${JOB_LOOK[r.job]?.icon || ''} ${JOB_LOOK[r.job]?.label || r.job}${r.tier > 1 ? ` (T${r.tier})` : ''}` }))));
    body.append(tb);
  },
  inspect(body, d, title) {
    title(`👤 ${d.n}`);
    body.append(el('p', { textContent: `Lv ${d.l} ${JOB_LOOK[d.job]?.label || ''} (tier ${d.tier})${d.guild ? ` · 🏰 ${d.guild}` : ''}` }));
    for (const [slot, id] of Object.entries(d.eq)) if (id && S.items[id]) body.append(el('p', { textContent: `${SLOT_NAME[slot]}: ${S.items[id].icon} ${S.items[id].name}` }));
  },
  daily(body, d, title) {
    title('🎁 Daily login reward');
    body.append(el('p', { textContent: `Day ${d.day} in a row! You received:` }),
      el('p', { style: 'font-size:16px' }, `💰 ${d.gold} gold`, ...d.items.map(([id, n]) => ` · ${S.items[id].icon} ${S.items[id].name} ×${n}`)));
    const row = el('div', { style: 'display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:8px' });
    d.week.forEach((r, i) => row.append(el('div', {
      style: `text-align:center;padding:6px 2px;border-radius:8px;font-size:11px;background:${(d.day - 1) % 7 === i ? 'rgba(255,211,107,.35)' : 'rgba(255,255,255,.07)'}`,
    }, `Day ${i + 1}`, el('br'), S.items[r.items[0][0]].icon, el('br'), `${r.gold}g`)));
    body.append(row, el('p', { textContent: 'Log in every day to keep your streak!', style: 'opacity:.7;font-size:12px' }), btn('Thanks!', closeWin));
  },
  trade(body, d, title) {
    title(`🤝 Trade with ${d.with}`);
    if (!d.picks) d.picks = [];
    const offerList = (o) => el('div', {}, ...(o.items.length ? o.items.map((e) => el('div', { textContent: `${S.items[e.id].icon} ${S.items[e.id].name} ×${e.n}` })) : [el('div', { textContent: '—', style: 'opacity:.5' })]),
      el('div', { textContent: `💰 ${o.gold}` }), el('div', { class: o.ok ? 'ok' : '', textContent: o.ok ? '✅ Confirmed' : '…' }));
    body.append(el('div', { class: 'cols' },
      el('div', {}, el('b', { textContent: 'You give' }), offerList(d.mine)),
      el('div', {}, el('b', { textContent: `${d.with} gives` }), offerList(d.theirs))));
    const sendOffer = () => S.send({ t: 'toffer', gold: Number(gold.value) || 0, items: d.picks.map((p) => ({ i: S.inv.findIndex((s) => s.id === p.id), n: p.n })) });
    const gold = el('input', { type: 'number', min: 0, value: d.mine.gold, style: 'width:110px' });
    gold.onchange = sendOffer;
    body.append(el('h4', { textContent: 'Tap items in your bag to offer them' }));
    const grid = el('div', { class: 'grid small' });
    S.inv.forEach((s) => {
      const it = S.items[s.id];
      const picked = d.picks.find((p) => p.id === s.id);
      const c = el('div', { class: 'cell' + (picked ? ' picked' : '') }, it.icon, s.n > 1 ? el('b', { textContent: s.n }) : '');
      c.title = it.name;
      c.onclick = () => {
        if (picked) d.picks = d.picks.filter((p) => p !== picked); else if (d.picks.length < 8) d.picks.push({ id: s.id, n: count(s.id) });
        sendOffer();
      };
      grid.append(c);
    });
    body.append(grid, el('div', { class: 'row2' }, '💰 Gold', gold),
      el('div', { class: 'row2' }, btn(d.mine.ok ? 'Waiting…' : '✅ Confirm trade', () => S.send({ t: 'tok' })), btn('Cancel', closeWin, 'danger')),
      el('p', { textContent: 'Any change to an offer resets both confirmations.', style: 'opacity:.7;font-size:11px' }));
  },
  vsetup(body, d, title) {
    title('🎎 Set up your stall');
    if (!d.rows) d.rows = [];
    const titleIn = el('input', { placeholder: 'Stall name', maxLength: 24, value: d.title || '' });
    titleIn.oninput = () => (d.title = titleIn.value);
    body.append(el('p', { textContent: 'Choose up to 8 items and set a price for each. Your Shop Puppet keeps selling while you are offline. Tap your stall later to collect the gold.' }), titleIn);
    for (const r of d.rows) {
      const it = S.items[r.id];
      const n = el('input', { type: 'number', min: 1, max: count(r.id), value: r.n, style: 'width:60px' });
      const pr = el('input', { type: 'number', min: 1, value: r.price, style: 'width:90px' });
      n.oninput = () => (r.n = Number(n.value)); pr.oninput = () => (r.price = Number(pr.value));
      body.append(el('div', { class: 'row2' }, `${it.icon} ${it.name}`, '×', n, 'for', pr, 'g each', btn('✕', () => { d.rows = d.rows.filter((x) => x !== r); renderWin(); }, 'ghost')));
    }
    const grid = el('div', { class: 'grid small' });
    S.inv.forEach((s) => {
      const it = S.items[s.id];
      if (s.id === 'shop_puppet') return;
      const c = el('div', { class: 'cell' + (d.rows.some((r) => r.id === s.id) ? ' picked' : '') }, it.icon, s.n > 1 ? el('b', { textContent: s.n }) : '');
      c.title = it.name;
      c.onclick = () => { if (!d.rows.some((r) => r.id === s.id) && d.rows.length < 8) { d.rows.push({ id: s.id, n: count(s.id), price: Math.max(1, (it.sell || 5) * 2) }); renderWin(); } };
      grid.append(c);
    });
    body.append(el('h4', { textContent: 'Your bag' }), grid,
      el('div', { class: 'row2' }, btn('🎎 Open stall', () => {
        S.send({ t: 'vcreate', title: d.title, items: d.rows.map((r) => ({ i: S.inv.findIndex((s) => s.id === r.id), n: Math.min(r.n, S.inv[S.inv.findIndex((s) => s.id === r.id)]?.n || 0), price: r.price })) });
        closeWin();
      }), btn('Cancel', closeWin, 'ghost')));
  },
  vshop(body, d, title) {
    title(`🎎 ${d.title}`);
    body.append(el('p', { textContent: `Run by ${d.name}'s Shop Puppet.` }));
    if (!d.items.length) body.append(el('p', { textContent: 'Sold out!' }));
    d.items.forEach((e, k) => {
      const it = S.items[e.id];
      body.append(el('div', { style: 'display:flex;gap:8px;align-items:center;padding:6px;border-radius:9px;background:rgba(255,255,255,.06);margin-bottom:5px' },
        el('span', { textContent: it.icon, style: 'font-size:24px' }),
        el('span', { style: 'flex:1;font-size:12px' }, el('b', { textContent: `${it.name} ×${e.n}` }), el('br'), describe(it)),
        d.mine ? `${e.price}g` : btn(`${e.price}g`, () => S.send({ t: 'vbuy', owner: d.owner, k, n: 1 })),
        !d.mine && e.n > 1 ? btn(`All ${e.price * e.n}g`, () => S.send({ t: 'vbuy', owner: d.owner, k, n: e.n }), 'ghost') : ''));
    });
    if (d.mine) body.append(el('p', { textContent: `Earnings waiting: 💰 ${d.earnings}` }), btn('Close stall & collect everything', () => S.send({ t: 'vclose' })));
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
    act('🤝 Invite to party', () => S.send({ t: 'pinvite', id: p.id })),
    act('💱 Trade', () => S.send({ t: 'tinvite', id: p.id })),
    act('💞 Soul Link into them', () => S.send({ t: 'linvite', id: p.id })),
    mine.guild && !p.g ? act('🏰 Invite to guild', () => S.send({ t: 'ginvite', id: p.id })) : '',
    mine.leader && p.pt && p.pt === mine.pt ? act('🚪 Remove from party', () => S.send({ t: 'pkick', id: p.id })) : '',
    act('👤 Inspect', () => S.send({ t: 'inspect', id: p.id })),
    act('🏝️ Visit their Sky Isle', () => S.send({ t: 'visit', id: p.id })),
    act('✉️ Whisper', () => { $('chat').classList.add('open'); $('chatInput').value = `/w ${p.n} `; $('chatInput').focus(); }),
    act('✕ Close', () => {}));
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
