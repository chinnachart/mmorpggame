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
  `);

  const q = {
    getAcc: db.prepare('SELECT * FROM accounts WHERE key = ?'),
    addAcc: db.prepare('INSERT INTO accounts (key, name, salt, hash, created) VALUES (?, ?, ?, ?, ?)'),
    getChar: db.prepare('SELECT * FROM characters WHERE account = ?'),
    putChar: db.prepare(`
      INSERT INTO characters (account, race, job, lvl, exp, gold, map, x, y, hp, mp, inv, eq, kin, updated)
      VALUES (:account, :race, :job, :lvl, :exp, :gold, :map, :x, :y, :hp, :mp, :inv, :eq, :kin, :updated)
      ON CONFLICT(account) DO UPDATE SET race=excluded.race, job=excluded.job, lvl=excluded.lvl, exp=excluded.exp,
        gold=excluded.gold, map=excluded.map, x=excluded.x, y=excluded.y, hp=excluded.hp, mp=excluded.mp,
        inv=excluded.inv, eq=excluded.eq, kin=excluded.kin, updated=excluded.updated`),
  };

  const api = {
    getAccount: (key) => q.getAcc.get(key) || null,
    createAccount: (key, name, salt, hash) => q.addAcc.run(key, name, salt, hash, Date.now()),
    getCharacter(key) {
      const row = q.getChar.get(key);
      if (!row) return null;
      return { ...row, inv: JSON.parse(row.inv), eq: JSON.parse(row.eq), kin: row.kin ? JSON.parse(row.kin) : null };
    },
    saveCharacter(key, c) {
      q.putChar.run({
        account: key, race: c.race, job: c.job, lvl: c.lvl, exp: c.exp, gold: c.gold, map: c.map,
        x: c.x, y: c.y, hp: c.hp, mp: c.mp, inv: JSON.stringify(c.inv), eq: JSON.stringify(c.eq),
        kin: c.kin ? JSON.stringify(c.kin) : null, updated: Date.now(),
      });
    },
    saveMany(list) {
      db.exec('BEGIN');
      try { for (const [key, c] of list) api.saveCharacter(key, c); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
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
