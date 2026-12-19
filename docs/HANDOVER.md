# Handover: read this when you open a new session

A new session knows nothing of the earlier ones. This page is what it needs so the owner does not
have to explain the game again. Keep it short and current: when a rule or a system changes, edit
this page in the same commit. History belongs in `docs/NIGHT-LOG.md`, not here.

For the repository map and the test commands see `docs/AI-COLLAB.md` (sections 1, 2 and 4).

## 1. How the owner works

- Reply in Thai. Game text is Thai first, then a short English line after ` · `.
- Standing permission: fix and ship without asking, then say what changed. Ask first only for the
  things in section 2.
- For a new feature or a balance idea, ask the choices as a multiple-choice question (up to four,
  your recommended option first and marked "(แนะนำ)"), and say so when an idea looks unbalanced
  in the long run. "รันเลย", "จัดไป", "ลุยต่อ", "ได้เลย", "เอาเลย" mean: decide and go.
- The owner is not in a hurry and wants careful checking over speed.
- Usage is limited. Batch work into one test round, wait for tests quietly, keep replies short.

## 2. Never without the owner's word

- Paid generation (Higgsfield, ElevenLabs): default is drawing in code. Say the price first.
  No generated monsters. Player characters by generation and 3D characters are shelved.
- Render billing or instance type, Neon, anything about money. Reading Render through its API is fine.
- Deleting player data. Skipping or switching off a test to get green.
- Large balance changes: taking weapons out of drops or shops, reworking STR/AGI/DEX/INT,
  changing drop rates, EXP or main prices.
- Secrets never go in chat or in the repo (the repo is public). They live in Render's settings.
- No payment system during the closed beta. No OTP login yet.
- Discord webhook: GM announcements and timed-event starts only.
- Nothing from an existing game: no names, art or music.

## 3. Shipping

- One branch, `claude/stoic-albattani-sbr4ov`, is also the deploy branch. A push restarts the live
  server (https://lumina-tales.com) and drops every player for 2 to 4 minutes, so batch pushes.
- Before a push: `tools/test-all.sh <out dir> <port>` (smoke about 1,260 checks, story 227, phone
  audit; "TOTAL PROBLEMS 1" in the audit is the known allowed one). A change to looks only needs
  `tools/test-all.sh <out> <port> look`. Read all three logs before committing.
- After a push: wait about 5 minutes, then check `/version` changed and `/diag` shows `errors: []`.
  `/diag` also shows tick time, lag, memory and the backup timings.
- Add an entry to `docs/NIGHT-LOG.md` for finished work.
- Other AIs: Codex draws pictures on `gpt/*` branches (see `docs/AI-COLLAB.md`); a second Claude
  session owns the website pages on `claude/website-refresh`. Review their work before merging.

## 4. The game in one page

- Server decides everything, 10 ticks a second (`server/server.js`); tables in `server/data.js`,
  maps and NPCs in `server/maps.js`. Client is plain Canvas2D (`public/game.js`, `public/ui.js`,
  `public/art.js`); no build step. Saves go to sqlite on disk and a whole-file backup to Postgres
  (`server/cloud.js`), because the disk is wiped on every deploy.
- Jobs: Swordsman, Archer, Mage, Assassin, each with two branches and tiers. Stats STR/AGI/VIT/INT/DEX,
  skill points, passives, six skill slots.
- Progress: story quests (Thai names), daily missions, training arena for new players (auto features
  open at Lv 5 to 10), about 30 linked maps to Lv 200, dungeons with floors, a tower, world boss,
  a weekly Lv 1000 boss ranked by damage, timed events twice a day.
- Rebirth ("จุติ") up to 10 with soul perks, then Ultra Reborn. After rebirth a map's level
  requirement is halved.
- Kin (pets): starter Kin and tamed monsters are drawn in code; 28 Astral Kin from the gacha have
  painted sheets in `public/art/kin/`. Rarity power is 1 / 1.25 / 1.6 / 2 (R, SR, SSR, UR). Kin have
  HP, are hurt only by area attacks, and rest 30 s when knocked out. Every boss has a slam; stronger
  bosses slam faster.
- Gear: grades C to UR, enhancement to +15, sets, runes, relics, crafting, gathering. Fashion slots
  (costume, outfit, shoes, wings, weapon skin) give 1 to 2% each, 8% at most.
- Money: gold and diamonds. Resets are free to Lv 30, then cost diamonds. Monster stamps give up to +10%.
- Social: party, guild (EXP bonus only), duels, trade, player shops, whisper, referral codes,
  Discord reward, Google or id/password login, GM console at `/admin`.
- Phone play: walk pad bottom left, skills bottom right, both usable at once; battery saver turns
  the picture off; mini chat sits above the buff chips above the pad.
- Looks: `docs/UI-STYLE.md` and `docs/concept/ui-style-reference.png` are the law for every window
  and picture.

## 5. Things that are easy to get wrong

- Old pages stay open across a deploy. A change to what the server sends must still work for a page
  from the last build (the "only changed monsters" snapshots are opt-in from the page for this reason).
- Test bots read the plain full snapshot; only a real browser gets the trimmed one.
- A phone layout fix needs the audit and a screenshot at 320 px and 390 px wide.
- The host has half a CPU core. Anything that blocks the loop for 50 ms is felt by players.
- Outbound traffic is billed: per-player snapshots and the Postgres backup are the two big senders.

## 6. Open work (update this list)

- Agreed, not built: a larger skill pool with six slots to choose; 1v1 arena with weekly ranking;
  SR to UR gear box.
- Player heads are painted (one sheet per hair style, `public/art/char/head0..5.webp`, baked by `tools/bake-heads.py`); body, clothes, hats
  are still code; the weapon in the hand is the bag's item picture (`weapons.webp`, `tools/bake-weapons.py`). The dagger icons were
  patched into the icon sheet by `tools/patch-daggers.py` (keep `docs/art/dagger-icons.png` for any rebuild). `?head=0` shows the old code head and weapons. A new hair style needs a new 5-view sheet (see NIGHT-LOG 2026-12-19 night).
- Waiting on the owner: Astral Kin balance; whether a dungeon really ejects players in battery saver.
- Shelved by the owner: guild war, house and garden, 3v3, 3D characters.
- Small leftovers: `/guide/` without a file name gives 404; the old host name is still in
  `server/server.js` (`MOVED`), `public/index.html` og tags and `render.yaml`; new fashion items
  still use emoji icons; no setting to hide the walk pad.
