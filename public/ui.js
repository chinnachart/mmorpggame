// HUD windows: hotbar, bag/equipment, shop, Kin panel.
import { drawKin, SKILL_ICON } from './art.js';

const $ = (id) => document.getElementById(id);
const WEAPON_JOB = { sword: 'Swordsman', bow: 'Archer', staff: 'Mage', mace: 'Cleric' };
const JOB_WEAPON = { swordsman: 'sword', archer: 'bow', mage: 'staff', cleric: 'mace' };
const SLOT_NAME = { weapon: 'Weapon', armor: 'Armor', acc: 'Accessory' };

const S = {
  send: () => {}, items: {}, kins: {}, skills: [], job: null,
  inv: [], eq: {}, me: null, shop: null, tab: 'buy', sel: null, confirmDiscard: false,
};

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e[k] = v;
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
}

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
  if (it.type === 'equip') return el('span', {}, `${SLOT_NAME[it.slot]} · ${statText(it)} · `, ...reqText(it));
  return it.desc || '';
}
const tierClass = (it) => (it.tier >= 3 ? 't3' : it.tier === 2 ? 't2' : '');

// ------------------------------------------------------------------ setup
export function initUI(send) {
  S.send = send;
  document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => hide(b.dataset.close)));
  $('btnBag').onclick = toggleBag;
  $('btnKin').onclick = toggleKin;
  $('btnHp').onclick = () => send({ t: 'use', id: 'hp_potion' });
  $('btnMp').onclick = () => send({ t: 'use', id: 'mp_potion' });
  for (let i = 0; i < 3; i++) $('btnSkill' + i).onclick = () => send({ t: 'skill', i });
  $('tabBuy').onclick = () => { S.tab = 'buy'; renderShop(); };
  $('tabSell').onclick = () => { S.tab = 'sell'; renderShop(); };
}

export function setGameData(w) {
  S.items = w.items; S.kins = w.kins; S.skills = w.skills; S.job = w.job;
  S.skills.forEach((sk, i) => {
    const b = $('btnSkill' + i);
    b.querySelector('.ic').textContent = SKILL_ICON[sk.id] || '⭐';
    b.querySelector('small').textContent = sk.name;
    b.title = `${sk.name} (${i + 1}) · ${sk.mp} MP · unlocks at Lv ${sk.lvl}`;
  });
}

const hide = (id) => $(id).classList.add('hidden');
const isOpen = (id) => !$(id).classList.contains('hidden');
export function closeWindows() { for (const id of ['bag', 'shop', 'kinPanel']) hide(id); S.shop = null; }
export function anyWindowOpen() { return ['bag', 'shop', 'kinPanel'].some(isOpen); }

export function toggleBag() {
  if (isOpen('bag')) return hide('bag');
  hide('kinPanel');
  $('bag').classList.remove('hidden');
  S.sel = null; renderBag();
}
export function toggleKin() {
  if (isOpen('kinPanel')) return hide('kinPanel');
  hide('bag'); hide('shop');
  $('kinPanel').classList.remove('hidden');
  renderKin(true);
}

// ------------------------------------------------------------------ data updates
export function setInv(inv, eq) {
  S.inv = inv; S.eq = eq;
  if (S.sel !== null && S.sel.i !== undefined && !inv[S.sel.i]) S.sel = null;
  const count = (id) => inv.filter((s) => s.id === id).reduce((a, s) => a + s.n, 0);
  $('hpCount').textContent = count('hp_potion');
  $('mpCount').textContent = count('mp_potion');
  $('btnHp').classList.toggle('off', !count('hp_potion'));
  $('btnMp').classList.toggle('off', !count('mp_potion'));
  if (isOpen('bag')) renderBag();
  if (isOpen('shop') && S.tab === 'sell') renderShop();
}

let lastKinKey = '';
export function setMe(me) {
  const prevLvl = S.me && S.me.lvl;
  S.me = me;
  S.skills.forEach((sk, i) => {
    const b = $('btnSkill' + i);
    const locked = me.lvl < sk.lvl;
    b.classList.toggle('locked', locked);
    b.classList.toggle('off', !locked && me.mp < sk.mp);
    b.querySelector('small').textContent = locked ? `Lv ${sk.lvl}` : sk.name;
    b.querySelector('.cd').style.height = locked ? '0' : (100 * Math.min(1, me.cds[i] / sk.cd)) + '%';
  });
  const pcd = (100 * Math.min(1, me.pcd / 1.5)) + '%';
  $('btnHp').querySelector('.cd').style.height = pcd;
  $('btnMp').querySelector('.cd').style.height = pcd;
  const bf = $('buffs');
  const html = me.buffs.map((b) => `${SKILL_ICON[b.id] || '⭐'} ${b.left}s`).join('|');
  if (bf.dataset.v !== html) {
    bf.dataset.v = html; bf.innerHTML = '';
    for (const b of me.buffs) bf.append(el('span', { textContent: `${SKILL_ICON[b.id] || '⭐'} ${b.name} ${b.left}s` }));
  }
  $('bagGold').textContent = `💰 ${me.gold}`;
  $('shopGold').textContent = `💰 ${me.gold}`;
  if (isOpen('bag') && prevLvl !== me.lvl) renderBag();
  const kk = JSON.stringify(me.kin);
  if (isOpen('kinPanel') && kk !== lastKinKey) { lastKinKey = kk; renderKin(); }
}

// ------------------------------------------------------------------ bag
function renderBag() {
  const me = S.me;
  for (const slotEl of document.querySelectorAll('.eslot')) {
    const slot = slotEl.dataset.slot, id = S.eq[slot], it = id && S.items[id];
    slotEl.innerHTML = '';
    slotEl.append(it ? it.icon : '', el('i', { textContent: SLOT_NAME[slot] }));
    slotEl.classList.toggle('full', !!it);
    slotEl.classList.toggle('sel', S.sel && S.sel.slot === slot);
    slotEl.onclick = () => { S.sel = it ? { slot } : null; S.confirmDiscard = false; renderBag(); };
  }
  if (me) $('charStats').innerHTML = `ATK <b>${me.atk}</b><br>DEF <b>${me.def}</b><br>HP ${me.mh}<br>MP ${me.mm}`;
  const grid = $('bagGrid');
  grid.innerHTML = '';
  for (let i = 0; i < 30; i++) {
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
  if (!S.sel) { box.textContent = 'Tap an item to see details.'; return; }
  if (S.sel.slot) {
    const it = S.items[S.eq[S.sel.slot]];
    box.append(el('b', { textContent: `${it.icon} ${it.name}` }), el('div', {}, describe(it)),
      el('div', { class: 'btns' }, el('button', { textContent: 'Unequip', onclick: () => { S.send({ t: 'unequip', slot: S.sel.slot }); S.sel = null; } })));
    return;
  }
  const i = S.sel.i, s = S.inv[i], it = s && S.items[s.id];
  if (!it) return;
  const btns = el('div', { class: 'btns' });
  if (it.type === 'equip') btns.append(el('button', { textContent: 'Equip', onclick: () => { S.send({ t: 'equip', i }); S.sel = null; } }));
  if (it.type === 'use') btns.append(el('button', { textContent: it.use.kin ? 'Hatch' : 'Use', onclick: () => S.send({ t: 'use', i }) }));
  if (S.shop && it.sell) btns.append(el('button', { textContent: `Sell (${it.sell * s.n}g)`, onclick: () => S.send({ t: 'sell', i, n: s.n }) }));
  btns.append(el('button', {
    class: 'danger', textContent: S.confirmDiscard ? 'Really discard?' : 'Discard',
    onclick: () => {
      if (!S.confirmDiscard) { S.confirmDiscard = true; renderItemInfo(); return; }
      S.send({ t: 'discard', i }); S.sel = null; S.confirmDiscard = false;
    },
  }));
  box.append(el('b', { textContent: `${it.icon} ${it.name}${s.n > 1 ? ' ×' + s.n : ''}` }), el('div', {}, describe(it)),
    el('div', { textContent: it.sell ? `Sells for ${it.sell} gold` : '', style: 'opacity:.6;font-size:11px' }), btns);
}

// ------------------------------------------------------------------ shop
export function openShop(m) {
  S.shop = m; S.tab = 'buy';
  hide('kinPanel');
  $('shopName').textContent = m.npc;
  $('shopText').textContent = m.text;
  $('shop').classList.remove('hidden');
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
      const btns = [el('button', { textContent: `${it.price}g`, onclick: () => S.send({ t: 'buy', id, n: 1 }) })];
      if (it.type === 'use' && !it.use.kin) btns.push(el('button', { textContent: `×5`, onclick: () => S.send({ t: 'buy', id, n: 5 }) }));
      list.append(el('div', { class: 'item' }, el('span', { class: 'ic', textContent: it.icon }),
        el('span', { class: 'nm' }, it.name, el('small', {}, describe(it))), ...btns));
    }
  } else {
    if (!S.inv.length) list.append(el('p', { textContent: 'Your bag is empty.' }));
    S.inv.forEach((s, i) => {
      const it = S.items[s.id];
      if (!it.sell) return;
      const btns = [el('button', { textContent: `Sell ${it.sell}g`, onclick: () => S.send({ t: 'sell', i, n: 1 }) })];
      if (s.n > 1) btns.push(el('button', { textContent: `All ${it.sell * s.n}g`, onclick: () => S.send({ t: 'sell', i, n: s.n }) }));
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
      el('p', { textContent: 'Buy a 🥚 Kin Egg from Elder Tomo in Brightwell Village and hatch it from your bag. A Kin follows you, fights your target and grows stronger with you.' }));
    return;
  }
  const def = S.kins[k.type];
  const cv = el('canvas', { width: 90, height: 80 });
  const pct = Math.floor((100 * k.exp) / k.need);
  body.append(
    el('div', { class: 'kinhead' }, cv, el('div', {},
      el('b', { textContent: `${def.name}  Lv ${k.lvl}` }),
      el('div', { textContent: def.desc, style: 'font-size:12px;opacity:.85;margin-top:3px' }),
      el('div', { class: 'bar xp', style: 'margin-top:6px' }, el('i', { style: `width:${pct}%` })),
      el('div', { textContent: `Growth ${pct}% · Mode: ${k.mode === 'attack' ? '⚔️ Attack' : '🕊️ Follow only'} · ${k.out ? 'Summoned' : 'Resting'}`, style: 'font-size:11px;margin-top:3px;opacity:.8' }))),
    el('div', { class: 'btns' },
      el('button', { textContent: k.mode === 'attack' ? 'Set: Follow only' : 'Set: Attack', onclick: () => S.send({ t: 'kin', a: 'mode' }) }),
      el('button', { textContent: k.out ? 'Dismiss' : 'Summon', onclick: () => S.send({ t: 'kin', a: 'out' }) })));
  const g = cv.getContext('2d');
  const id = ++kinAnim;
  const loop = (t) => {
    if (id !== kinAnim || !isOpen('kinPanel')) return;
    g.clearRect(0, 0, 90, 80);
    g.save(); g.translate(45, 66); g.scale(2.2, 2.2); drawKin(g, 0, 0, k.type, t / 1000, 1); g.restore();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
