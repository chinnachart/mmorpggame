// Persistence layer on Node's built-in SQLite (no external database needed).
// Swap this module for PostgreSQL later; the rest of the server only uses
// the functions exported here.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openDb(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'game.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS accounts (
      key     TEXT PRIMARY KEY,
      name    TEXT NOT NULL,
      salt    TEXT NOT NULL,
      hash    TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS characters (
      account TEXT PRIMARY KEY REFERENCES accounts(key) ON DELETE CASCADE,
      race    TEXT NOT NULL,
      job     TEXT NOT NULL,
      lvl     INTEGER NOT NULL,
      exp     INTEGER NOT NULL,
      gold    INTEGER NOT NULL,
      map     TEXT NOT NULL,
      x       REAL NOT NULL,
      y       REAL NOT NULL,
      hp      INTEGER NOT NULL,
      mp      INTEGER NOT NULL,
      inv     TEXT NOT NULL,   -- JSON [{id, n}]
      eq      TEXT NOT NULL,   -- JSON {weapon, armor, acc}
      kin     TEXT,            -- JSON {type, lvl, exp, mode, out} or NULL
      updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS guilds (
      name    TEXT PRIMARY KEY,
      leader  TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS vendors (
      owner    TEXT PRIMARY KEY REFERENCES accounts(key) ON DELETE CASCADE,
      name     TEXT NOT NULL,
      title    TEXT NOT NULL,
      x        REAL NOT NULL,
      y        REAL NOT NULL,
      items    TEXT NOT NULL,   -- JSON [{id, n, price}]
      earnings INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS logs (
      id    INTEGER PRIMARY KEY AUTOINCREMENT,
      ts    INTEGER NOT NULL,
      kind  TEXT NOT NULL,
      actor TEXT NOT NULL,
      data  TEXT NOT NULL
    );
  `);
  // Phase 2+ columns (added in place so older databases keep working)
  const cols = db.prepare('PRAGMA table_info(characters)').all().map((c) => c.name);
  if (!cols.includes('extra')) db.exec("ALTER TABLE characters ADD COLUMN extra TEXT NOT NULL DEFAULT '{}'");
  const acols = db.prepare('PRAGMA table_info(accounts)').all().map((c) => c.name);
  if (!acols.includes('banned_until')) db.exec('ALTER TABLE accounts ADD COLUMN banned_until INTEGER NOT NULL DEFAULT 0');
  if (!acols.includes('google')) db.exec('ALTER TABLE accounts ADD COLUMN google TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS accounts_google ON accounts(google) WHERE google IS NOT NULL');
  // invite-a-friend: each account's code, the device it last played on, and who invited whom
  if (!acols.includes('ref')) db.exec('ALTER TABLE accounts ADD COLUMN ref TEXT');
  if (!acols.includes('dev')) db.exec('ALTER TABLE accounts ADD COLUMN dev TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS accounts_ref ON accounts(ref) WHERE ref IS NOT NULL');
  db.exec(`CREATE TABLE IF NOT EXISTS referrals (
    invitee TEXT PRIMARY KEY REFERENCES accounts(key) ON DELETE CASCADE,
    inviter TEXT NOT NULL,
    ts      INTEGER NOT NULL,
    paid    TEXT NOT NULL DEFAULT '{}'
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS referrals_inviter ON referrals(inviter)');

  const q = {
    getAcc: db.prepare('SELECT * FROM accounts WHERE key = ?'),
    getAccRef: db.prepare('SELECT * FROM accounts WHERE ref = ?'),
    setAccRef: db.prepare('UPDATE accounts SET ref = ? WHERE key = ?'),
    setAccDev: db.prepare('UPDATE accounts SET dev = ? WHERE key = ?'),
    addRef: db.prepare('INSERT INTO referrals (invitee, inviter, ts) VALUES (?, ?, ?)'),
    getRef: db.prepare('SELECT * FROM referrals WHERE invitee = ?'),
    setRefPaid: db.prepare('UPDATE referrals SET paid = ? WHERE invitee = ?'),
    refsBy: db.prepare(`SELECT r.invitee, r.ts, r.paid, a.name, a.dev, c.lvl, COALESCE(json_extract(c.extra, '$.peak'), 0) AS peak, COALESCE(json_extract(c.extra, '$.rb'), 0) AS rb
      FROM referrals r JOIN accounts a ON a.key = r.invitee LEFT JOIN characters c ON c.account = r.invitee WHERE r.inviter = ? ORDER BY r.ts`),
    getAccG: db.prepare('SELECT * FROM accounts WHERE google = ?'),
    setAccG: db.prepare('UPDATE accounts SET google = ? WHERE key = ?'),
    addAcc: db.prepare('INSERT INTO accounts (key, name, salt, hash, created) VALUES (?, ?, ?, ?, ?)'),
    getChar: db.prepare('SELECT * FROM characters WHERE account = ?'),
    putChar: db.prepare(`
      INSERT INTO characters (account, race, job, lvl, exp, gold, map, x, y, hp, mp, inv, eq, kin, extra, updated)
      VALUES (:account, :race, :job, :lvl, :exp, :gold, :map, :x, :y, :hp, :mp, :inv, :eq, :kin, :extra, :updated)
      ON CONFLICT(account) DO UPDATE SET race=excluded.race, job=excluded.job, lvl=excluded.lvl, exp=excluded.exp,
        gold=excluded.gold, map=excluded.map, x=excluded.x, y=excluded.y, hp=excluded.hp, mp=excluded.mp,
        inv=excluded.inv, eq=excluded.eq, kin=excluded.kin, extra=excluded.extra, updated=excluded.updated`),
    ban: db.prepare('UPDATE accounts SET banned_until = ? WHERE key = ?'),
    setPass: db.prepare('UPDATE accounts SET salt = ?, hash = ? WHERE key = ?'),
    search: db.prepare(`SELECT a.key, a.name, a.created, a.banned_until, c.lvl, c.job, c.gold, c.map, c.updated FROM accounts a
      LEFT JOIN characters c ON c.account = a.key WHERE a.key LIKE ? ESCAPE '\\' ORDER BY c.updated DESC LIMIT ?`),
    counts: db.prepare('SELECT (SELECT COUNT(*) FROM accounts) AS accounts, (SELECT COALESCE(SUM(gold), 0) FROM characters) AS totalGold'),
    richest: db.prepare('SELECT a.name, c.lvl, c.gold FROM characters c JOIN accounts a ON a.key = c.account ORDER BY c.gold DESC LIMIT ?'),
    getGuild: db.prepare('SELECT * FROM guilds WHERE name = ? COLLATE NOCASE'),
    addGuild: db.prepare('INSERT INTO guilds (name, leader, created) VALUES (?, ?, ?)'),
    delGuild: db.prepare('DELETE FROM guilds WHERE name = ?'),
    setGuildLeader: db.prepare('UPDATE guilds SET leader = ? WHERE name = ?'),
    vendors: db.prepare('SELECT * FROM vendors'),
    putVendor: db.prepare(`INSERT INTO vendors (owner, name, title, x, y, items, earnings) VALUES (:owner, :name, :title, :x, :y, :items, :earnings)
      ON CONFLICT(owner) DO UPDATE SET name=excluded.name, title=excluded.title, x=excluded.x, y=excluded.y, items=excluded.items, earnings=excluded.earnings`),
    delVendor: db.prepare('DELETE FROM vendors WHERE owner = ?'),
    log: db.prepare('INSERT INTO logs (ts, kind, actor, data) VALUES (?, ?, ?, ?)'),
    logs: db.prepare('SELECT * FROM logs WHERE kind = ? ORDER BY id DESC LIMIT ?'),
    ranking: db.prepare(`SELECT a.name, c.race, c.job, c.lvl, c.exp, c.extra FROM characters c JOIN accounts a ON a.key = c.account
      ORDER BY c.lvl DESC, c.exp DESC LIMIT ?`),
    rankingCp: db.prepare(`SELECT a.name, c.race, c.job, c.lvl, c.extra FROM characters c JOIN accounts a ON a.key = c.account
      ORDER BY CAST(COALESCE(json_extract(c.extra, '$.cp'), 0) AS INTEGER) DESC, c.lvl DESC LIMIT ?`),
    guildMembers: db.prepare("SELECT a.name, c.lvl, c.job FROM characters c JOIN accounts a ON a.key = c.account WHERE json_extract(c.extra, '$.guild') = ? COLLATE NOCASE"),
  };

  const api = {
    getAccount: (key) => q.getAcc.get(key) || null,
    getAccountByGoogle: (sub) => q.getAccG.get(String(sub)) || null,
    getAccountByRef: (code) => q.getAccRef.get(String(code)) || null,
    setRef: (key, code) => q.setAccRef.run(code, key),
    setDevice: (key, dev) => q.setAccDev.run(dev == null ? null : String(dev), key),
    addReferral: (invitee, inviter) => q.addRef.run(invitee, inviter, Date.now()),
    getReferral(invitee) { const r = q.getRef.get(invitee); return r ? { ...r, paid: JSON.parse(r.paid || '{}') } : null; },
    setReferralPaid: (invitee, paid) => q.setRefPaid.run(JSON.stringify(paid), invitee),
    referralsBy: (inviter) => q.refsBy.all(inviter).map((r) => ({ ...r, paid: JSON.parse(r.paid || '{}') })),
    setGoogle: (key, sub) => q.setAccG.run(sub == null ? null : String(sub), key),
    createAccount: (key, name, salt, hash) => q.addAcc.run(key, name, salt, hash, Date.now()),
    getCharacter(key) {
      const row = q.getChar.get(key);
      if (!row) return null;
      return { ...row, inv: JSON.parse(row.inv), eq: JSON.parse(row.eq), kin: row.kin ? JSON.parse(row.kin) : null, extra: JSON.parse(row.extra || '{}') };
    },
    saveCharacter(key, c) {
      q.putChar.run({
        account: key, race: c.race, job: c.job, lvl: c.lvl, exp: c.exp, gold: c.gold, map: c.map,
        x: c.x, y: c.y, hp: c.hp, mp: c.mp, inv: JSON.stringify(c.inv), eq: JSON.stringify(c.eq),
        kin: c.kin ? JSON.stringify(c.kin) : null, extra: JSON.stringify(c.extra || {}), updated: Date.now(),
      });
    },
    saveMany(list) {
      api.tx(() => { for (const [key, c] of list) api.saveCharacter(key, c); });
    },
    // run fn inside one transaction (used for trades so both sides are saved together)
    tx(fn) {
      db.exec('BEGIN');
      try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    ban: (key, until) => q.ban.run(until, key),
    setPass: (key, salt, hash) => q.setPass.run(salt, hash, key),
    searchAccounts: (text, n = 50) => q.search.all('%' + String(text).replace(/[\\%_]/g, (ch) => '\\' + ch) + '%', n),
    counts: () => q.counts.get(),
    richest: (n = 10) => q.richest.all(n),
    getGuild: (name) => q.getGuild.get(name) || null,
    createGuild: (name, leader) => q.addGuild.run(name, leader, Date.now()),
    deleteGuild: (name) => q.delGuild.run(name),
    setGuildLeader: (name, leader) => q.setGuildLeader.run(leader, name),
    guildMembers: (name) => q.guildMembers.all(name),
    getVendors: () => q.vendors.all().map((v) => ({ ...v, items: JSON.parse(v.items) })),
    saveVendor: (v) => q.putVendor.run({ owner: v.owner, name: v.name, title: v.title, x: v.x, y: v.y, items: JSON.stringify(v.items), earnings: v.earnings }),
    deleteVendor: (owner) => q.delVendor.run(owner),
    log: (kind, actor, data) => q.log.run(Date.now(), kind, actor, JSON.stringify(data)),
    getLogs: (kind, n = 50) => q.logs.all(kind, n).map((r) => ({ ...r, data: JSON.parse(r.data) })),
    ranking: (n = 20) => q.ranking.all(n).map((r) => ({ name: r.name, race: r.race, job: r.job, lvl: r.lvl, exp: r.exp, tier: JSON.parse(r.extra || '{}').tier || 1 })),
    rankingCp: (n = 20) => q.rankingCp.all(n).map((r) => { const x = JSON.parse(r.extra || '{}'); return { name: r.name, race: r.race, job: r.job, lvl: r.lvl, tier: x.tier || 1, cp: x.cp || 0 }; }),
    raw: db,
    close: () => db.close(),
  };

  migratePhase0(dir, api);
  return api;
}

// One-time import of the Phase 0 JSON save file.
function migratePhase0(dir, api) {
  const file = path.join(dir, 'players.json');
  if (!fs.existsSync(file)) return;
  let old;
  try { old = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return; }
  let n = 0;
  for (const [key, acc] of Object.entries(old)) {
    if (api.getAccount(key)) continue;
    api.createAccount(key, acc.name, acc.salt, acc.hash);
    const c = acc.char;
    if (c) {
      api.saveCharacter(key, {
        race: c.race, job: c.job, lvl: c.lvl, exp: c.exp, gold: c.gold, map: c.map || 'town', x: c.x || 16.5, y: c.y || 19.5,
        hp: c.hp || 1, mp: c.mp || 0, inv: c.pots ? [{ id: 'hp_potion', n: c.pots }] : [], eq: { weapon: null, armor: null, acc: null }, kin: null,
      });
    }
    n++;
  }
  fs.renameSync(file, file + '.migrated');
  console.log(`Imported ${n} Phase 0 account(s) into SQLite.`);
}
