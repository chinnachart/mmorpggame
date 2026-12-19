// Back office: audit log (hash-chained), economy ledger, anomaly alerts and the
// HTTP API behind /admin. Game rules stay in server.js; this module only records,
// watches and exposes what the server hands it through `ctx`.
import crypto from 'node:crypto';

const DAY = () => new Date().toISOString().slice(0, 10);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---------------------------------------------------------------- audit log
export function createAudit(raw, { max = Number(process.env.AUDIT_MAX) || 40000, secret = process.env.AUDIT_KEY || '' } = {}) {
  raw.exec(`
    CREATE TABLE IF NOT EXISTS audit (
      id     INTEGER PRIMARY KEY AUTOINCREMENT,
      ts     INTEGER NOT NULL,
      kind   TEXT NOT NULL,              -- login, gold, item, farm, trade, enhance, admin, ...
      actor  TEXT NOT NULL,              -- account key that did it
      target TEXT NOT NULL DEFAULT '',   -- other account involved (trade partner, player an admin acted on)
      item   TEXT NOT NULL DEFAULT '',
      amount INTEGER NOT NULL DEFAULT 0, -- gold or item count (signed)
      data   TEXT NOT NULL DEFAULT '{}',
      prev   TEXT NOT NULL,              -- hash of the row before: rows cannot be edited or removed unnoticed
      hash   TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS audit_actor ON audit(actor, id);
    CREATE INDEX IF NOT EXISTS audit_target ON audit(target, id);
    CREATE INDEX IF NOT EXISTS audit_kind ON audit(kind, id);
    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL,
      sev INTEGER NOT NULL, text TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'open', by TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', closed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS econ (day TEXT NOT NULL, src TEXT NOT NULL, amount INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, src));
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL, name TEXT NOT NULL,
      text TEXT NOT NULL, info TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'open', by TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', closed INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS feedback_status ON feedback(status, id);
  `);
  const q = {
    last: raw.prepare('SELECT hash FROM audit ORDER BY id DESC LIMIT 1'),
    add: raw.prepare('INSERT INTO audit (ts, kind, actor, target, item, amount, data, prev, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    count: raw.prepare('SELECT COUNT(*) AS n, MIN(id) AS lo, MAX(id) AS hi FROM audit'),
    prune: raw.prepare('DELETE FROM audit WHERE id <= ?'),
    page: raw.prepare('SELECT * FROM audit WHERE id > ? ORDER BY id LIMIT 2000'),
    meta: raw.prepare('SELECT v FROM meta WHERE k = ?'),
    setMeta: raw.prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
    econ: raw.prepare('INSERT INTO econ (day, src, amount, n) VALUES (?, ?, ?, ?) ON CONFLICT(day, src) DO UPDATE SET amount = amount + excluded.amount, n = n + excluded.n'),
    econDays: raw.prepare('SELECT day, src, amount, n FROM econ WHERE day >= ? ORDER BY day DESC, src'),
    alert: raw.prepare('INSERT INTO alerts (ts, kind, actor, sev, text, data) VALUES (?, ?, ?, ?, ?, ?)'),
    alerts: raw.prepare('SELECT * FROM alerts WHERE status = ? ORDER BY id DESC LIMIT ?'),
    alertsFor: raw.prepare('SELECT * FROM alerts WHERE actor = ? ORDER BY id DESC LIMIT 20'),
    openAlerts: raw.prepare("SELECT COUNT(*) AS n FROM alerts WHERE status = 'open'"),
    lastDevice: raw.prepare("SELECT json_extract(data, '$.device') AS d FROM audit WHERE kind = 'login' AND actor = ? ORDER BY id DESC LIMIT 1"),
    sameDevice: raw.prepare("SELECT DISTINCT actor FROM audit WHERE kind IN ('login', 'register') AND json_extract(data, '$.device') = ? LIMIT 30"),
    closeAlert: raw.prepare("UPDATE alerts SET status = 'closed', by = ?, note = ?, closed = ? WHERE id = ? AND status = 'open'"),
    fbAdd: raw.prepare('INSERT INTO feedback (ts, kind, actor, name, text, info) VALUES (?, ?, ?, ?, ?, ?)'),
    fbList: raw.prepare('SELECT * FROM feedback WHERE status = ? AND (? = \'\' OR kind = ?) ORDER BY id DESC LIMIT 200'),
    fbOpen: raw.prepare("SELECT COUNT(*) AS n FROM feedback WHERE status = 'open'"),
    fbToday: raw.prepare('SELECT COUNT(*) AS n FROM feedback WHERE actor = ? AND ts > ?'),
    fbMine: raw.prepare('SELECT id, ts, kind, text, status, note FROM feedback WHERE actor = ? ORDER BY id DESC LIMIT 10'),
    fbGet: raw.prepare('SELECT * FROM feedback WHERE id = ?'),
    fbClose: raw.prepare("UPDATE feedback SET status = 'closed', by = ?, note = ?, closed = ? WHERE id = ? AND status = 'open'"),
  };
  let salt = q.meta.get('salt')?.v;
  if (!salt) { salt = crypto.randomBytes(16).toString('hex'); q.setMeta.run('salt', salt); }
  const key = secret || salt; // with AUDIT_KEY set, the chain cannot be rebuilt by someone who only has the database
  const rowHash = (prev, r) => crypto.createHmac('sha256', key).update(`${prev}|${r.ts}|${r.kind}|${r.actor}|${r.target}|${r.item}|${r.amount}|${r.data}`).digest('hex');
  let last = q.last.get()?.hash || 'genesis';
  let sincePrune = 0;
  const pending = new Map(); // econ ledger, flushed once a minute
  const cool = new Map();    // alert cooldowns

  const api = {
    // One row of history. Never throws: logging must not break the game.
    add(kind, actor, f = {}) {
      try {
        const r = { ts: Date.now(), kind, actor: String(actor || ''), target: String(f.target || ''), item: String(f.item || ''), amount: Math.round(Number(f.amount) || 0), data: JSON.stringify(f.data || {}) };
        const hash = rowHash(last, r);
        q.add.run(r.ts, r.kind, r.actor, r.target, r.item, r.amount, r.data, last, hash);
        last = hash;
        if (++sincePrune >= 500) { sincePrune = 0; const c = q.count.get(); if (c.n > max) q.prune.run(c.hi - max); }
      } catch (e) { console.error('audit failed', e); }
    },
    // filters: kind, who (actor or target), item, before (id); newest first
    query({ kind, who, item, before, limit = 100 } = {}) {
      const w = [], a = [];
      if (kind) { w.push('kind = ?'); a.push(String(kind)); }
      if (who) { w.push('(actor = ? OR target = ?)'); a.push(String(who).toLowerCase(), String(who).toLowerCase()); }
      if (item) { w.push('item = ?'); a.push(String(item)); }
      if (before) { w.push('id < ?'); a.push(Number(before) || 0); }
      const n = Math.max(1, Math.min(500, Number(limit) || 100));
      const rows = raw.prepare(`SELECT id, ts, kind, actor, target, item, amount, data FROM audit ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY id DESC LIMIT ${n}`).all(...a);
      return rows.map((r) => ({ ...r, data: JSON.parse(r.data) }));
    },
    // Walk the whole chain: any edited, removed or inserted row breaks it.
    verify() {
      let id = 0, prev = null, n = 0, first = null;
      for (;;) {
        const rows = q.page.all(id);
        if (!rows.length) break;
        for (const r of rows) {
          if (first === null) first = r.id;
          if ((prev !== null && r.prev !== prev) || rowHash(r.prev, r) !== r.hash) return { ok: false, rows: n, first, badId: r.id };
          prev = r.hash; id = r.id; n++;
        }
      }
      return { ok: true, rows: n, first, keyed: !!secret };
    },
    stats: () => ({ ...q.count.get(), max, keyed: !!secret }),
    iph: (ip) => sha(salt + '|' + ip).slice(0, 10), // devices are compared by this, raw addresses are never stored
    // economy: every gold change by source
    econ(src, amount) { const e = pending.get(src) || { amount: 0, n: 0 }; e.amount += amount; e.n++; pending.set(src, e); },
    flush() {
      if (!pending.size) return;
      try { const day = DAY(); for (const [src, e] of pending) q.econ.run(day, src, Math.round(e.amount), e.n); } catch (e) { console.error('econ flush failed', e); }
      pending.clear();
    },
    econDays(days = 7) { api.flush(); return q.econDays.all(new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10)); },
    // alerts ask a human to look; they never punish anyone
    alert(kind, actor, sev, text, data = {}, coolMin = 30) {
      const k = kind + '|' + actor, now = Date.now();
      if ((cool.get(k) || 0) > now) return false;
      cool.set(k, now + coolMin * 60000);
      try { q.alert.run(now, kind, String(actor), sev, text, JSON.stringify(data)); } catch (e) { console.error('alert failed', e); }
      return true;
    },
    alerts: (status = 'open', n = 100) => q.alerts.all(status === 'closed' ? 'closed' : 'open', Math.max(1, Math.min(300, n))).map((r) => ({ ...r, data: JSON.parse(r.data) })),
    alertsFor: (actor) => q.alertsFor.all(actor).map((r) => ({ ...r, data: JSON.parse(r.data) })),
    openAlerts: () => q.openAlerts.get().n,
    lastDevice: (key) => q.lastDevice.get(key)?.d || '',
    sameDevice: (dev) => q.sameDevice.all(dev).map((r) => r.actor),
    closeAlert: (id, by, note) => q.closeAlert.run(by, String(note || '').slice(0, 300), Date.now(), Number(id)).changes > 0,
    // player bug reports and ideas, read by staff in /admin
    fbAdd: (kind, actor, name, text, info) => Number(q.fbAdd.run(Date.now(), kind, actor, name, text, JSON.stringify(info || {})).lastInsertRowid),
    fbList: (status = 'open', kind = '') => q.fbList.all(status === 'closed' ? 'closed' : 'open', String(kind || ''), String(kind || '')).map((r) => ({ ...r, info: JSON.parse(r.info || '{}') })),
    fbOpen: () => q.fbOpen.get().n,
    fbToday: (actor) => q.fbToday.get(actor, Date.now() - 86400000).n,
    fbMine: (actor) => q.fbMine.all(actor),
    fbGet: (id) => q.fbGet.get(Number(id)),
    fbClose: (id, by, note) => q.fbClose.run(by, String(note || '').slice(0, 300), Date.now(), Number(id)).changes > 0,
  };
  return api;
}

// ---------------------------------------------------------------- anomaly watch
// Rolling windows per account. Thresholds are deliberately generous: an alert is a
// reason to look at the logs, not proof of cheating.
export function createWatch(audit, T = {}) {
  const t = { win: 10 * 60000, goldBase: 15000, goldPerLvl: 1500, richBase: 200000, richPerLvl: 60000, pairTrades: 5, gift: 20000, loginFails: 8, sameDevice: 4, stones: 500, ...T };
  const gold = new Map(), pairs = new Map(), fails = new Map();
  const roll = (map, k, v, now) => { const a = (map.get(k) || []).filter((e) => now - e[0] < t.win); a.push([now, v]); map.set(k, a); return a; };
  return {
    t,
    gold(p, amount, src) {
      if (amount <= 0 || src === 'trade' || src === 'vendor_take' || src === 'admin') return;
      const sum = roll(gold, p.key, amount, Date.now()).reduce((s, e) => s + e[1], 0), cap = t.goldBase + p.lvl * t.goldPerLvl;
      if (sum > cap) audit.alert('gold_spike', p.key, 2, `${p.name} (Lv ${p.lvl}) ได้ทอง ${sum} ภายใน 10 นาที (เกณฑ์ ${cap}) แหล่งล่าสุด: ${src}`, { sum, cap, src });
    },
    trade(A, B, oa, ob) {
      const now = Date.now(), k = [A.key, B.key].sort().join('~');
      const n = roll(pairs, k, 1, now).length;
      if (n >= t.pairTrades) audit.alert('trade_pair', k, 1, `${A.name} กับ ${B.name} เทรดกัน ${n} ครั้งใน 10 นาที`, { n });
      for (const [g, r, og, or] of [[A, B, oa, ob], [B, A, ob, oa]]) {
        const empty = !or.gold && !or.items.length;
        if (empty && (og.gold >= t.gift || og.items.some((e) => (e.p || 0) >= 7))) audit.alert('one_sided_trade', g.key, 1, `${g.name} ให้ของ/ทองแก่ ${r.name} โดยไม่ได้อะไรตอบแทน (ทอง ${og.gold}, ไอเทม ${og.items.length} ชนิด)`, { to: r.key, gold: og.gold, items: og.items });
      }
    },
    // returns how many recent failures this account/device has (the server uses it to slow guessing down)
    loginFail(key, iph) {
      const now = Date.now();
      const a = roll(fails, 'a:' + key, 1, now).length, d = roll(fails, 'd:' + iph, 1, now).length;
      if (a >= t.loginFails) audit.alert('login_fail', key, 2, `ใส่รหัสผ่านผิด ${a} ครั้งใน 10 นาที ที่บัญชี ${key}`, { n: a, device: iph });
      else if (d >= t.loginFails * 2) audit.alert('login_fail_device', iph, 2, `อุปกรณ์ #${iph} ใส่รหัสผ่านผิด ${d} ครั้งใน 10 นาที (หลายบัญชี)`, { n: d });
      return { a, d };
    },
    recentFails(key, iph) { const now = Date.now(), n = (k) => (fails.get(k) || []).filter((e) => now - e[0] < t.win).length; return { a: n('a:' + key), d: n('d:' + iph) }; },
    // once a minute over everyone online
    tick(players, count) {
      const dev = new Map();
      for (const p of players) {
        const cap = t.richBase + p.lvl * t.richPerLvl;
        if (p.gold > cap) audit.alert('rich', p.key, 1, `${p.name} (Lv ${p.lvl}) ถือทอง ${p.gold} (เกณฑ์ ${cap})`, { gold: p.gold, cap }, 240);
        const stones = count(p, 'upgrade_stone'), plus10 = p.inv.filter((s) => (s.p || 0) >= 10).length + Object.values(p.eqp || {}).filter((v) => v >= 10).length;
        if (stones > t.stones) audit.alert('hoard', p.key, 1, `${p.name} มีหินตีบวก ${stones} ก้อน`, { stones }, 240);
        if (plus10 >= 3 && p.lvl < 30) audit.alert('plus10', p.key, 1, `${p.name} (Lv ${p.lvl}) มีของ +10 จำนวน ${plus10} ชิ้น`, { plus10 }, 240);
        if (p.iph) dev.set(p.iph, [...(dev.get(p.iph) || []), p.name]);
      }
      for (const [d, names] of dev) if (names.length >= t.sameDevice) audit.alert('same_device', d, 1, `อุปกรณ์/เครือข่าย #${d} ออนไลน์พร้อมกัน ${names.length} บัญชี: ${names.join(', ')}`, { names }, 240);
    },
  };
}

// ---------------------------------------------------------------- admin HTTP API
const ROLE_OF = { // which role an action needs
  overview: 'mod', feedback: 'mod', feedbackClose: 'mod', players: 'mod', player: 'mod', logs: 'mod', alerts: 'mod', alertClose: 'mod', verify: 'mod', items: 'mod',
  kick: 'mod', mute: 'mod', unmute: 'mod', ban: 'mod', unban: 'mod', unstuck: 'mod', announce: 'mod',
  giveItem: 'admin', takeItem: 'admin', gold: 'admin', dia: 'admin', setPass: 'admin', event: 'admin', worldBoss: 'admin', rates: 'admin', giveAll: 'admin',
};
const WRITES = new Set(['kick', 'mute', 'unmute', 'ban', 'unban', 'unstuck', 'announce', 'giveItem', 'takeItem', 'gold', 'dia', 'setPass', 'event', 'worldBoss', 'rates', 'giveAll', 'alertClose', 'feedbackClose']);

export function createAdmin(ctx) {
  const { audit, db } = ctx;
  const sessions = new Map(), tries = new Map();
  const TTL = 8 * 3600 * 1000;
  const roleOf = (key) => (ctx.admins.has(key) ? 'admin' : ctx.mods.has(key) ? 'mod' : null);
  const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
  const safeEq = (a, b) => { const x = sha(String(a)), y = sha(String(b)); return crypto.timingSafeEqual(Buffer.from(x), Buffer.from(y)); };

  function login(body, ip) {
    const now = Date.now(), dev = audit.iph(ip);
    const key = String(body.name || '').trim().toLowerCase();
    const t = (tries.get(dev) || []).filter((x) => now - x < 15 * 60000), ta = (tries.get('a:' + key) || []).filter((x) => now - x < 15 * 60000);
    if (t.length >= 5 || ta.length >= 8) return [429, { err: 'ลองผิดหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่' }];
    const acc = key && db.getAccount(key), role = roleOf(key);
    const okKey = !process.env.ADMIN_KEY || safeEq(body.key || '', process.env.ADMIN_KEY);
    const ok = !!acc && !!role && okKey && ctx.hashPass(String(body.pass || ''), acc.salt) === acc.hash && !(acc.banned_until > now);
    if (!ok) {
      t.push(now); tries.set(dev, t); ta.push(now); tries.set('a:' + key, ta);
      audit.add('admin_login_fail', key || '?', { data: { device: dev } });
      if (t.length >= 3) audit.alert('admin_login_fail', dev, 3, `พยายามเข้า Admin Panel ไม่สำเร็จ ${t.length} ครั้ง (ชื่อล่าสุด: ${key || '?'})`, { n: t.length }, 15);
      return [401, { err: 'ชื่อ รหัสผ่าน หรือสิทธิ์ไม่ถูกต้อง' }]; // one message for every reason: do not reveal which accounts are staff
    }
    const token = crypto.randomBytes(24).toString('hex');
    sessions.set(token, { key, name: acc.name, role, exp: now + TTL });
    audit.add('admin_login', key, { data: { role, device: dev } });
    return [200, { token, name: acc.name, role, needKey: false }];
  }

  function run(s, name, b) {
    const need = ROLE_OF[name];
    if (!need) return [404, { err: 'unknown action' }];
    if (need === 'admin' && s.role !== 'admin') return [403, { err: 'สิทธิ์ไม่พอ: ต้องเป็น Admin (ผู้ช่วยดูแลทำรายการนี้ไม่ได้)' }];
    const who = String(b.name || '').trim().toLowerCase();
    let out;
    switch (name) {
      case 'overview': out = { ...ctx.ops.overview(), alerts: audit.openAlerts(), feedback: audit.fbOpen(), audit: audit.stats(), econ: audit.econDays(7), me: { name: s.name, role: s.role } }; break;
      case 'players': out = { list: ctx.ops.search(String(b.q || '').trim().toLowerCase()) }; break;
      case 'player': { const d = ctx.ops.detail(who); if (!d) return [404, { err: 'ไม่พบบัญชีนี้' }]; out = { ...d, logs: audit.query({ who, limit: 60 }), alerts: audit.alertsFor(who) }; break; }
      case 'logs': out = { rows: audit.query(b) }; break;
      case 'alerts': out = { list: audit.alerts(b.status) }; break;
      case 'alertClose': out = { ok: audit.closeAlert(b.id, s.key, b.note) }; break;
      case 'feedback': out = { list: audit.fbList(b.status, b.kind), open: audit.fbOpen() }; break;
      case 'feedbackClose': { out = { ok: audit.fbClose(b.id, s.key, b.note) }; if (out.ok) ctx.ops.feedbackDone?.(audit.fbGet(b.id)); break; }
      case 'verify': out = audit.verify(); break;
      case 'items': out = { items: ctx.ops.items() }; break;
      default: {
        const r = ctx.ops[name](b, who);
        if (r && r.err) return [400, r];
        out = { ok: true, ...(r || {}) };
      }
    }
    if (WRITES.has(name)) { // every change a staff member makes is on the record
      const { pass, ...rest } = b; // never store a password
      audit.add('admin', s.key, { target: who, item: String(b.id || ''), amount: Number(b.amount ?? b.n) || 0, data: { act: name, role: s.role, ...rest, ...(pass ? { pass: '***' } : {}) } });
    }
    return [200, out];
  }

  // returns true when the request was for the admin API
  return function handle(req, res, url, ip) {
    if (!url.startsWith('/admin/api/')) return false;
    if (req.method !== 'POST') { json(res, 405, { err: 'POST only' }); return true; }
    const name = url.slice('/admin/api/'.length);
    let raw = '', big = false;
    req.on('data', (c) => { raw += c; if (raw.length > 65536) { big = true; req.destroy(); } });
    req.on('end', () => {
      if (big) return;
      let body; try { body = raw ? JSON.parse(raw) : {}; } catch { return json(res, 400, { err: 'bad json' }); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { err: 'bad json' });
      try {
        if (name === 'login') { if (!ctx.admins.size && !ctx.mods.size) return json(res, 503, { err: 'ยังไม่ได้ตั้งผู้ดูแล: ตั้งตัวแปร GM_NAMES บนเซิร์ฟเวอร์ก่อน' }); return json(res, ...login(body, ip)); }
        const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
        const s = sessions.get(token);
        if (!s || s.exp < Date.now() || roleOf(s.key) !== s.role) { sessions.delete(token); return json(res, 401, { err: 'หมดเวลา กรุณาเข้าสู่ระบบใหม่' }); }
        if (name === 'logout') { sessions.delete(token); return json(res, 200, { ok: true }); }
        json(res, ...run(s, name, body));
      } catch (e) { console.error('admin api error', e); json(res, 500, { err: 'server error' }); }
    });
    return true;
  };
}
