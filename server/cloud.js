// Cloud backup of the game database (for hosts without a persistent disk,
// e.g. Render's free plan). The game keeps using SQLite on local disk; this
// module copies the whole database file into one PostgreSQL row (Neon's free
// plan works) every SAVE_EVERY seconds and on shutdown, and puts it back on
// start-up.
//
// Hand-over on redeploy: the new server waits until the old one has written
// its final copy (or stops sending heartbeats) before it loads the data, so
// nothing played during the switch is lost. Logins wait during that time.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
const gzip = promisify(zlib.gzip);
import pg from 'pg';
import * as sqlite from 'node:sqlite';

const BEAT_EVERY = 60;    // seconds between heartbeats (a few bytes: tells a newer server this one is still alive)
const SAVE_EVERY = 180;   // seconds between full backups. Each one uploads the whole database (about 2 MB), so every minute
                          // cost about 2.7 GB of bandwidth a day. A sudden crash can lose up to this much play; redeploys and
                          // restarts still save on the way out. A backup is skipped while nothing in the database has changed.
const STALE_AFTER = 150;  // a server that has been silent this long is gone
const WAIT_MAX = 75;      // longest we wait for the previous server to hand over

export function createCloud(url, dir, log = console.log) {
  const me = crypto.randomUUID();
  // Neon's strings carry sslmode / channel_binding; we set those options ourselves
  const u = new URL(url);
  const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
  const binding = u.searchParams.get('channel_binding') === 'require';
  u.searchParams.delete('sslmode'); u.searchParams.delete('channel_binding');
  const pool = new pg.Pool({
    connectionString: u.toString(), max: 2,
    ssl: local ? false : { rejectUnauthorized: true }, // verify the server certificate
    enableChannelBinding: binding,
  });
  pool.on('error', (e) => log('cloud db error: ' + e.message));
  let owner = true, timer = null, saving = false, savedAt = 0, savedChanges = -1;
  const changesOf = (db) => { try { return db.prepare('SELECT total_changes() AS n').get().n; } catch { return NaN; } }; // rows written since the server started
  const stat = { copyMs: 0, totalMs: 0, kb: 0, at: 0 }; // last backup, shown on /diag
  const file = path.join(dir, 'game.db');

  async function ensure() {
    await pool.query(`CREATE TABLE IF NOT EXISTS lto_snapshot (
      id INT PRIMARY KEY, data BYTEA, owner TEXT, beat BIGINT NOT NULL DEFAULT 0,
      released BOOLEAN NOT NULL DEFAULT TRUE, saved BIGINT NOT NULL DEFAULT 0)`);
    await pool.query('INSERT INTO lto_snapshot (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
  }

  // Load the latest copy into dir/game.db and take ownership.
  async function restore() {
    await ensure();
    const t0 = Date.now();
    for (;;) {
      const { rows: [r] } = await pool.query('SELECT owner, beat, released FROM lto_snapshot WHERE id = 1');
      const busy = r.owner && r.owner !== me && !r.released && Date.now() - Number(r.beat) < STALE_AFTER * 1000;
      if (!busy) break;
      if (Date.now() - t0 > WAIT_MAX * 1000) { log('cloud: previous server did not hand over in time, taking over'); break; }
      if (Date.now() - t0 < 1000) log('cloud: waiting for the previous server to save and hand over…');
      await new Promise((res) => setTimeout(res, 2000));
    }
    await pool.query('UPDATE lto_snapshot SET owner = $1, beat = $2, released = FALSE WHERE id = 1', [me, Date.now()]);
    const { rows: [r] } = await pool.query('SELECT data, saved FROM lto_snapshot WHERE id = 1');
    fs.mkdirSync(dir, { recursive: true });
    if (r.data && r.data.length) {
      for (const ext of ['', '-wal', '-shm']) fs.rmSync(file + ext, { force: true });
      const raw = r.data[0] === 0x1f && r.data[1] === 0x8b ? zlib.gunzipSync(r.data) : r.data; // older copies were stored raw
      fs.writeFileSync(file, raw);
      log(`cloud: restored ${(r.data.length / 1024).toFixed(0)} KB saved ${new Date(Number(r.saved)).toISOString()}`);
    } else log('cloud: no saved data yet, starting fresh');
  }

  // Copy the live database into the cloud row. `db` is the node:sqlite handle.
  async function save(db, release = false) {
    if (!owner || saving) return;
    const changes = changesOf(db);
    if (!release && (Date.now() - savedAt < SAVE_EVERY * 1000 - 5000 || changes === savedChanges)) { // not due, or nothing new: heartbeat only
      stat.skipped = (stat.skipped || 0) + 1;
      try {
        const res = await pool.query('UPDATE lto_snapshot SET beat = $1 WHERE id = 1 AND owner = $2', [Date.now(), me]);
        if (!res.rowCount) { owner = false; log('cloud: another server took over; this one stops saving'); }
      } catch (e) { log('cloud: heartbeat failed: ' + e.message); }
      return;
    }
    saving = true;
    const tmp = path.join(dir, `snapshot-${process.pid}.db`);
    try {
      fs.rmSync(tmp, { force: true });
      const t0 = Date.now();
      // copy in small steps that yield to the game between them, so players never feel a freeze;
      // older Node without sqlite.backup falls back to the one-shot VACUUM INTO
      if (typeof sqlite.backup === 'function') await sqlite.backup(db, tmp, { rate: 64 });
      else db.exec(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
      // gzip off the main thread, at the lightest level: on a small host the heavier levels used up the CPU share and froze the game for a moment each backup
      const data = await gzip(await fs.promises.readFile(tmp), { level: 1 });
      stat.copyMs = Date.now() - t0; stat.kb = Math.round(data.length / 1024);
      const res = await pool.query(
        'UPDATE lto_snapshot SET data = $1, saved = $2, beat = $2, released = $3 WHERE id = 1 AND owner = $4',
        [data, Date.now(), release, me]);
      stat.totalMs = Date.now() - t0; stat.at = Date.now();
      savedAt = Date.now(); savedChanges = changes;
      if (!res.rowCount) { owner = false; log('cloud: another server took over; this one stops saving'); }
    } catch (e) {
      log('cloud: save failed: ' + e.message);
    } finally {
      fs.rmSync(tmp, { force: true });
      saving = false;
    }
  }

  return {
    restore, stat,
    start(db, before) { timer = setInterval(() => { before?.(); save(db); }, BEAT_EVERY * 1000); },
    async finish(db) {
      clearInterval(timer);
      for (let i = 0; i < 50 && saving; i++) await new Promise((res) => setTimeout(res, 100));
      await save(db, true);
      await pool.end().catch(() => {});
    },
  };
}
