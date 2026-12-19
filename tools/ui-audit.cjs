// usage: start a server with GM_NAMES=uase,uai13,uaand,ualand,uasel then
//   node tools/ui-audit.cjs <outDir> <port> [se,i13,and,land,sel]
// Mobile UI audit: on several phone sizes, open every window and check that
// every visible button can be tapped (nothing on top of its centre), sits on
// screen, and that no label spills out of its box. Screenshots each step.
const { chromium, devices } = require('playwright');
const [,, outDir, port, onlyDev] = process.argv;
const fs = require('fs'); fs.mkdirSync(outDir, { recursive: true });

const DEVS = {
  'se': devices['iPhone SE'],                 // 375x667 small phone
  'i13': devices['iPhone 13'],                // 390x844
  'and': { ...devices['Galaxy S9+'] },        // 320x658 narrow Android
  'land': devices['iPhone 13 landscape'],     // 844x390
  'sel': devices['iPhone SE landscape'],      // 667x375 small landscape
};

// runs in the page: returns a list of problems for what is visible now
function audit(scope) {
  const probs = [];
  const vw = innerWidth, vh = innerHeight;
  document.documentElement.style.scrollBehavior = 'auto'; // smooth scrolling would measure mid-move
  const vis = (e) => { if (!e.isConnected) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !e.closest('.hidden'); };
  const name = (e) => { const t = (e.innerText || e.value || e.title || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28); return `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${t ? ' "' + t + '"' : ''}`; };
  const scroller = (e) => { for (let a = e.parentElement; a; a = a.parentElement) { const cs = getComputedStyle(a); if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1)) return a; } return null; };
  const els = [...document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [onclick], .slot, .clickable')].filter(vis);
  for (const e of els) {
    if (e.closest('#chatLog')) continue;
    if (e.closest('#mbar') && !e.closest('#mbar').matches('.on, .show')) continue; // home page play bar slides in only after scrolling
    let r = e.getBoundingClientRect();
    const sc = scroller(e);
    if (sc) { const sr = sc.getBoundingClientRect(); if (r.top < sr.top || r.bottom > sr.bottom || r.left < sr.left || r.right > sr.right) { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); r = e.getBoundingClientRect(); } }
    if (!sc && r.bottom > vh + 2 && r.height < vh && document.scrollingElement.scrollHeight > vh + 4) { scrollTo(0, scrollY + r.top - vh / 2); r = e.getBoundingClientRect(); } // a long page scrolls
    if (r.right < 1 || r.bottom < 1 || r.left > vw - 1 || r.top > vh - 1) { probs.push(`OFFSCREEN ${name(e)} at ${Math.round(r.left)},${Math.round(r.top)}`); continue; }
    if (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2) probs.push(`CUT OFF ${name(e)} [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}]`);
    // hit test at the centre and near both ends (inside the visible part)
    const cx = Math.min(Math.max(r.left + r.width / 2, 1), vw - 2), cy = Math.min(Math.max(r.top + r.height / 2, 1), vh - 2);
    const pts = [[cx, cy]];
    if (r.width > 30) pts.push([Math.max(r.left + 6, 1), cy], [Math.min(r.right - 6, vw - 2), cy]);
    for (const [x, y] of pts) {
      const top = document.elementFromPoint(x, y);
      if (!top || top === e || e.contains(top) || top.contains(e)) continue;
      // a label wrapping an input, or a bigger clickable parent, is fine
      if (top.closest('label') && top.closest('label').contains(e)) continue;
      // an open window on top of the HUD is expected; only report it when the button is inside that window, or the cover is not a window
      const MODAL = '#shop, #bag, #kinPanel, #gwin, #dialog, #scene, #deadBox, #inviteBox, #pmenu, #summon';
      const mt = top.closest(MODAL), me = e.closest(MODAL);
      if (mt && mt !== me && (!me || getComputedStyle(mt).zIndex >= getComputedStyle(me).zIndex)) continue;
      probs.push(`COVERED ${name(e)} by ${name(top)}${top.closest('.panel') && top.closest('.panel').id ? ' (in #' + top.closest('.panel').id + ')' : ''} at ${Math.round(x)},${Math.round(y)}`);
      break;
    }
    if (r.height < 22 && r.width < 22 && e.tagName === 'BUTTON') probs.push(`TINY ${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  // text spilling out of buttons, labels and panels
  for (const e of document.querySelectorAll(`${scope || 'body'} button, ${scope || 'body'} .panel b, ${scope || 'body'} .panel span, ${scope || 'body'} .panel small, ${scope || 'body'} h3, ${scope || 'body'} .row`)) {
    if (!vis(e)) continue;
    const cs = getComputedStyle(e);
    if (cs.whiteSpace === 'nowrap' && cs.textOverflow === 'ellipsis') continue;
    if (e.scrollWidth > e.clientWidth + 2 && !/(auto|scroll)/.test(cs.overflowX) && e.clientWidth > 0) probs.push(`TEXT SPILLS ${name(e)} (${e.scrollWidth} > ${e.clientWidth})`);
  }
  // windows that do not fit the screen
  for (const e of document.querySelectorAll('.window, #gwin, #dialog, #deadBox, #inviteBox, #advice, #tip, #scene')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2) probs.push(`WINDOW OFF SCREEN #${e.id} [${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}] viewport ${vw}x${vh}`);
  }
  return [...new Set(probs)];
}

(async () => {
  const b = await chromium.launch();
  const report = {};
  for (const [dk, dev] of Object.entries(DEVS)) {
    if (onlyDev && !onlyDev.split(',').includes(dk)) continue;
    const c = await b.newContext({ ...dev });
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const shots = []; const rec = async (label) => {
      await p.waitForTimeout(450);
      const probs = await p.evaluate(audit);
      const f = `${dk}-${String(shots.length).padStart(2, '0')}-${label.replace(/[^a-z0-9]+/gi, '_')}.png`;
      await p.screenshot({ path: `${outDir}/${f}` });
      shots.push(f); report[`${dk} ${label}`] = probs;
    };
    const click = async (sel) => { try { await p.click(sel, { timeout: 2500 }); } catch (e) { (report[`${dk} BLOCKED TAPS`] ||= []).push(`BLOCKED tap on ${sel}: ${(e.message.match(/<[^>]+> intercepts pointer events/) || ['not clickable'])[0]}`); await p.evaluate((x) => document.querySelector(x)?.click(), sel); } };
    await p.goto(`http://localhost:${port}/`); await p.waitForTimeout(900);
    await p.addStyleTag({ content: 'html { scroll-behavior: auto !important; } .rv { opacity: 1 !important; transform: none !important; }' });
    { const probs = await p.evaluate(audit); report[`${dk} home page`] = probs; await p.screenshot({ path: `${outDir}/${dk}-home.png`, fullPage: true }); }
    await p.goto(`http://localhost:${port}/play?debug&nointro`); await p.waitForTimeout(800);
    await p.evaluate(() => { try { localStorage.setItem('lt.introSeen', '1'); } catch {} });
    if (await p.isVisible('#introSkip')) await p.click('#introSkip');
    await rec('login');
    // guest play shows the character screen without a name box; back returns to the first screen
    await click('#guestBtn'); await p.waitForTimeout(300); await rec('guest-character'); await click('#backGate'); await p.waitForTimeout(200);
    // a wrong ID shows its message on the first screen
    await p.fill('#lid', 'nobody_here'); await p.fill('#lpass', 'uiaudit1'); await click('#gateLogin'); await p.waitForTimeout(900); await rec('login-error');
    // sign up with an ID and password: the character screen comes next
    await p.fill('#lid', 'ua' + dk + '_id'); await p.fill('#lpass', 'uiaudit1'); await click('#gateReg');
    await p.waitForSelector('#selGrid:not(.hidden)', { timeout: 8000 }); await p.waitForTimeout(300); await rec('character');
    for (const sel of ['#jobs > *:nth-child(2)', '#jobs > *:nth-child(3)', '#jobs > *:nth-child(4)', '#races > *:nth-child(2)', '#races > *:last-child']) {
      if (await p.$(sel)) { await click(sel); await rec('select ' + sel.replace(/[^a-z0-9]+/gi, '_')); }
    }
    await p.evaluate(() => scrollTo(0, 0));
    const nm = 'Ua' + dk;
    await p.fill('#name', nm); await rec('character-named'); await p.click('#play');
    await p.waitForSelector('#login.hidden', { state: 'attached', timeout: 15000 }); await p.waitForTimeout(1500);
    for (let i = 0; i < 4; i++) { if (await p.isVisible('#scene')) await p.keyboard.press('Escape'); if (await p.isVisible('#gwClose')) await click('#gwClose'); await p.waitForTimeout(250); }
    if (await p.isVisible('#btnRespawn')) { await p.click('#btnRespawn'); await p.waitForTimeout(1200); } // left dead by an earlier run
    await rec('hud-new-player');
    // a new character starts in the Training Grounds: walk once to call the first wave, then leave
    if (await p.isVisible('#train')) {
      await p.evaluate(() => window.__dbg.send({ t: 'train', a: 'go' })); await p.waitForTimeout(1200);
      await rec('training-wave1');
      if (await p.isVisible('#trainFold')) { await click('#trainFold'); await rec('training-folded'); await click('#trainFold'); }
      await p.evaluate(() => window.__dbg.send({ t: 'train', a: 'skip' })); await p.waitForTimeout(1800);
      await rec('login-calendar');
      await p.evaluate(() => window.__dbg.send({ t: 'daily', a: 'claim' })); await p.waitForTimeout(700);
      await rec('login-calendar-claimed');
      for (let i = 0; i < 3; i++) { if (await p.isVisible('#gwClose')) await click('#gwClose'); await p.waitForTimeout(200); }
    }
    const gm = async (t) => { await p.evaluate((m) => window.__dbg.send({ t: 'chat', text: m }), t); await p.waitForTimeout(350); };
    for (const cmd of ['/level 60', '/tier 2 a', '/gold 50000', '/dia 3000', '/give hp_potion 20', '/give upgrade_stone 5', '/give seal_crystal 3', '/give rune_atk_3 3', '/give rune_gold_5 1', '/give rune_aspd_1 1', '/give iron_sword 1', '/god']) await gm(cmd);
    await p.waitForTimeout(800);
    for (let i = 0; i < 3; i++) { if (await p.isVisible('#gwClose')) await click('#gwClose'); await p.waitForTimeout(200); }
    await rec('hud-lv60');
    // a fight: target frame, cast bar, buffs
    await gm('/tp meadow 20.5 20.5'); await gm('/spawn jellopop 2');
    await p.evaluate(() => { const m = window.__dbg.mobs?.()?.[0]; if (m) window.__dbg.send({ t: 'atk', id: m.id }); });
    await p.waitForTimeout(600);
    await rec('hud-fight');
    // every entry of the main menu
    await click('#btnMenu'); await rec('menu');
    const labels = await p.$$eval('#gwBody .menu button', (bs) => bs.map((x) => x.textContent.trim()));
    for (const [i, lb] of labels.entries()) {
      if (/ออกจากระบบ|เกาะลอยฟ้า|เริ่มคำแนะนำใหม่/.test(lb)) continue;
      if (!(await p.isVisible('#gwin'))) await click('#btnMenu');
      await p.evaluate((k) => document.querySelectorAll('#gwBody .menu button')[k].click(), i);
      await p.waitForTimeout(700);
      await rec('menu ' + lb.replace(/[^\p{L}\p{N} ]/gu, '').trim().slice(0, 18) + ' ' + i);
      // a few windows have tabs/sub-buttons worth opening once
      if (await p.isVisible('#gwClose')) await click('#gwClose');
      for (const id of ['bag', 'kinPanel']) if (await p.isVisible('#' + id)) await p.evaluate((x) => document.getElementById(x).querySelector('.close, button[data-close], .x')?.click(), id);
      await p.evaluate(() => window.__dbg?.closeAll?.());
      await p.keyboard.press('Escape'); await p.waitForTimeout(200);
    }
    // the player's own screen layout: biggest buttons, then skills and chat hidden, then back to the default
    await click('#btnHudEdit'); await p.waitForTimeout(400); await rec('hud-edit-window');
    // pick the biggest size this screen offers for every group
    for (let i = 0; i < 3; i++) await p.evaluate((n) => { const b = [...document.querySelectorAll('#gwBody .sizes')[n].querySelectorAll('button:not([disabled])')]; b[b.length - 1].click(); }, i);
    await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await rec('hud-biggest');
    await click('#btnHudEdit'); await p.waitForTimeout(300);
    await p.evaluate(() => { for (const id of ['hh_skills', 'hh_chat', 'hh_tracker']) document.getElementById(id)?.click(); }); await p.waitForTimeout(300);
    await p.keyboard.press('Escape'); await rec('hud-hidden-skills-chat');
    await click('#btnHudEdit'); await p.waitForTimeout(300);
    await p.evaluate(() => [...document.querySelectorAll('#gwBody .btns button')].find((x) => /คืนค่า/.test(x.textContent))?.click()); await p.waitForTimeout(300);
    { const left = await p.evaluate(() => { const v = JSON.parse(localStorage.getItem('lt.hud2') || '{}'); return Object.keys(v.size || {}).length + Object.keys(v.hide || {}).filter((k) => v.hide[k]).length; }); if (left) (report[`${dk} hud-reset`] ||= []).push(`RESET did not clear the layout (${left} left)`); }
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // link-Gmail window (opened from the menu)
    await p.evaluate(() => { window.__dbg.send({ t: 'glink', a: 'status' }); window.__dbg.openWin('gmail', { pending: true }); }); await p.waitForTimeout(500); await rec('gmail-link');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // a rune and a weapon selected in the bag (painted rune, compare arrows)
    await click('#btnBag'); await p.waitForTimeout(300);
    await p.evaluate(() => [...document.querySelectorAll('#bagGrid .cell')].find((x) => x.querySelector('img.runeic'))?.click()); await rec('bag-rune');
    await p.evaluate(() => [...document.querySelectorAll('#bagGrid .cell')].find((x) => /Sword|Blade|Bow|Staff|Dagger/.test(x.title))?.click()); await rec('bag-compare');
    // choosing several bag slots to sell or throw away, then the rune window
    await click('#btnBulk'); await p.waitForTimeout(200);
    await p.evaluate(() => { for (let i = 0; i < 3; i++) [...document.querySelectorAll('#bagGrid .cell')].filter((x) => x.title)[i]?.click(); }); await p.waitForTimeout(200); await rec('bag-bulk');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    await p.evaluate(() => window.__dbg.openWin('runes')); await p.waitForTimeout(500); await rec('rune-window');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // the windows added on 2026-12-18: stamp book, titles, Kin expeditions, season book, guild, mentors, market board
    for (const [kind, msg] of [['stamps', { t: 'stamps' }], ['titles', { t: 'title' }], ['exped', { t: 'exped' }], ['bp', { t: 'bp' }], ['guild', { t: 'guild', a: 'info' }], ['mentor', { t: 'mentor' }], ['market', { t: 'market' }]]) {
      await p.evaluate(([k, m]) => { window.__dbg.openWin(k, { pending: true }); window.__dbg.send(m); }, [kind, msg]); await p.waitForTimeout(700); await rec('win-' + kind);
      await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    }
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // the result window at the end of a dungeon run (the longest prize list)
    await p.evaluate(() => window.__dbg.openWin('dgend', { ok: true, icon: '👹', title: 'เคลียร์ โถงทรราช แล้ว!', lines: ['💎 25', '+1,234,567 gold', '🔱 Tyrant Seal ×3', '💠 Upgrade Stone ×7', '🔮 Rune of Might 5★'] }));
    await p.waitForTimeout(500); await rec('win-dgend');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // bag with an item selected
    await click('#btnBag'); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#bagGrid .slot.full')?.click());
    await rec('bag-item');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // NPC dialog + shop tabs
    await gm('/tp town 12.5 20.5'); await p.waitForTimeout(500);
    await p.evaluate(() => window.__dbg.send({ t: 'npc', id: 'n3' })); await p.waitForTimeout(700);
    await rec('npc-dialog');
    await p.evaluate(() => window.__dbg.send({ t: 'opt', npc: 'n3', k: 'shop' })); await p.waitForTimeout(700);
    await rec('shop-buy');
    for (const t of ['tabSell', 'tabEnh']) { if (await p.isVisible('#' + t)) { await click('#' + t); await rec('shop-' + t); } }
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // crafting (ช่างตีเหล็กกาโร่), storage (แม่ค้าโนริ), a dungeon: the list, the rank choice and the inside
    const npcOpt = async (npc, k, label, ms = 700) => { await p.evaluate(([npc, k]) => window.__dbg.send({ t: 'opt', npc, k }), [npc, k]); await p.waitForTimeout(ms); if (label) await rec(label); };
    const talkTo = async (npc) => { await p.evaluate((npc) => window.__dbg.send({ t: 'npc', id: npc }), npc); await p.waitForTimeout(600); };
    await talkTo('n3'); await npcOpt('n3', 'craft', 'craft');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    await gm('/tp town 12.5 17.5'); await p.waitForTimeout(400);
    await talkTo('n8'); await npcOpt('n8', 'bank', 'storage');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    await gm('/tp town 12.5 14.5'); await p.waitForTimeout(400);
    await talkTo('n1'); await npcOpt('n1', 'dg', 'dungeon-list'); await npcOpt('n1', 'dg:rune', 'dungeon-rank');
    await npcOpt('n1', 'dg:rune:0', null, 3000); await rec('dungeon-inside');
    await gm('/tp town 12.5 14.5'); await p.waitForTimeout(800);
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    // a story scene, the death box
    await gm('/scene prologue'); await p.waitForTimeout(900); await rec('scene');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    await gm('/god'); await gm('/tp abyss'); await gm('/spawn null_wisp 3'); await p.waitForTimeout(5000);
    if (await p.isVisible('#deadBox')) await rec('dead');
    // ---- second player: invites, trade, duel, party (what the other player sees)
    if (await p.isVisible('#btnRespawn')) { await p.click('#btnRespawn'); await p.waitForTimeout(1200); }
    await gm('/god'); await gm('/tp town 16.5 16.5'); await p.waitForTimeout(600);
    const c2 = await b.newContext({ ...dev }); const q = await c2.newPage(); q.setDefaultTimeout(8000);
    q.on('pageerror', (e) => errs.push('partner: ' + e.message));
    await q.goto(`http://localhost:${port}/play?debug&nointro`); await q.waitForTimeout(800);
    await q.fill('#lid', 'ub' + dk + '_id'); await q.fill('#lpass', 'uiaudit1'); await q.click('#gateReg');
    await q.waitForSelector('#selGrid:not(.hidden)', { timeout: 8000 }); await q.fill('#name', 'Ub' + dk); await q.click('#play');
    await q.waitForSelector('#login.hidden', { state: 'attached', timeout: 15000 }); await q.waitForTimeout(1200);
    for (let i = 0; i < 4; i++) { if (await q.isVisible('#scene')) await q.keyboard.press('Escape'); if (await q.isVisible('#gwClose')) await q.click('#gwClose'); await q.waitForTimeout(200); }
    await gm('/summon ub' + dk); await p.waitForTimeout(1200);
    const pid = await p.evaluate((n) => window.__dbg.players().find((x) => x.n === n)?.id, 'Ub' + dk);
    const recQ = async (label) => { await q.waitForTimeout(500); const probs = await q.evaluate(audit); const f = `${dk}-${String(shots.length).padStart(2, '0')}-partner_${label}.png`; await q.screenshot({ path: `${outDir}/${f}` }); shots.push(f); report[`${dk} partner ${label}`] = probs; };
    if (pid) {
      for (const [t, label] of [['pinvite', 'party'], ['tinvite', 'trade'], ['dinvite', 'duel']]) {
        await p.evaluate(([t, id]) => window.__dbg.send({ t, id }), [t, pid]); await q.waitForTimeout(800);
        await recQ(label + '_invite');
        if (await q.isVisible('#inviteYes')) await q.click('#inviteYes');
        await q.waitForTimeout(1200);
        await recQ(label + '_open'); await rec(label + '_open');
        if (t === 'tinvite') { await q.evaluate(() => window.__dbg.send({ t: 'tcancel' })); }
        if (t === 'dinvite') { await q.waitForTimeout(3500); await rec('duel_running'); await q.evaluate(() => window.__dbg.send({ t: 'forfeit' })); }
        await q.waitForTimeout(800); await q.keyboard.press('Escape'); await p.keyboard.press('Escape');
      }
    } else (report[`${dk} BLOCKED TAPS`] ||= []).push('could not find the second player for invite checks');
    // ---- a player stall with dear goods: its window and the market board, as the buyer sees them
    await gm('/give shop_puppet 1'); await gm('/tp town 9.5 22.5'); await p.waitForTimeout(500);
    await p.evaluate(() => window.__dbg.send({ t: 'vcreate', title: 'Audit stall', items: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ i, n: 1, price: 1234567 + i })) })); await p.waitForTimeout(700);
    await gm('/summon ub' + dk); await p.waitForTimeout(1200);
    await q.evaluate((o) => window.__dbg.send({ t: 'vopen', owner: o }), 'ua' + dk); await recQ('stall');
    await q.keyboard.press('Escape'); await q.evaluate(() => window.__dbg?.closeAll?.());
    await q.evaluate(() => { window.__dbg.openWin('market', { pending: true }); window.__dbg.send({ t: 'market' }); }); await q.waitForTimeout(500); await recQ('market');
    if (!(await q.evaluate(() => document.querySelectorAll('#gwBody button').length > 1))) (report[`${dk} BLOCKED TAPS`] ||= []).push('the market board showed no goods from the audit stall');
    await p.evaluate(() => window.__dbg.send({ t: 'vclose' })); await p.waitForTimeout(400);
    await c2.close();
    // ---- gacha result and the Kin panel with a Kin
    await p.evaluate(() => window.__dbg.send({ t: 'gacha', n: 10 })); await p.waitForTimeout(2000);
    await rec('gacha_star');
    if (await p.isVisible('#summon')) {
      { const vp = p.viewportSize(); await p.mouse.click(Math.round(vp.width / 2), Math.round(vp.height * 0.46)); } await p.waitForTimeout(1100);
      await rec('gacha_cards');
      await click('#summon .smbar .small'); await p.waitForTimeout(1800);
      await rec('gacha_open');
      await click('#summon .smok'); await p.waitForTimeout(600);
    }
    await rec('gacha_x10');
    await p.keyboard.press('Escape'); await p.evaluate(() => window.__dbg?.closeAll?.());
    await gm('/give kin_egg 1'); await p.evaluate(() => window.__dbg.send({ t: 'use', id: 'kin_egg' })); await p.waitForTimeout(900);
    await p.keyboard.press('Escape');
    await click('#btnKin'); await rec('kin_panel');
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.__dbg?.closeAll?.());
    // the painted, animated Kin in the scene: coming out, hopping along, fighting
    await gm('/tp meadow 22.5 22.5'); await gm('/heal'); await gm('/astral nong_uan 1'); await p.waitForTimeout(350); await rec('kin-summon');
    await p.waitForTimeout(900); await rec('kin-idle');
    await p.evaluate(() => window.__dbg.walkTo(27.5, 22.5)); await p.waitForTimeout(500); await rec('kin-hop');
    await gm('/spawn jellopop 1'); await p.evaluate(() => { const m = window.__dbg.mobs?.()?.[0]; if (m) window.__dbg.send({ t: 'atk', id: m.id }); }); await p.waitForTimeout(900); await rec('kin-fight');
    report[`${dk} page errors`] = errs;
    await c.close();
  }
  fs.writeFileSync(`${outDir}/report.json`, JSON.stringify(report, null, 1));
  let n = 0; for (const [k, v] of Object.entries(report)) if (v.length) { n += v.length; console.log(`\n## ${k}\n  ` + v.join('\n  ')); }
  console.log(`\nTOTAL PROBLEMS ${n}`);
  await b.close();
})().catch((e) => { console.error('FAILED', e.stack); process.exit(1); });
