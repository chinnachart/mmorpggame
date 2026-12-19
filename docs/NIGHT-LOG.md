# Night log

## 2026-12-19 UTC (afternoon) — boss slams, chat over buff chips, Kin portrait

- Every boss now has a Body Slam (owner asked: stronger boss = faster). `bossSlam(lvl, range)` in `server/data.js`: Lv 8 every 9 s / 1.6 s warning / 18% of max HP, Lv 150+ every 4 s / 1.1 s / 30%. King Jelly keeps its own; the Lv 1000 boss has none. Kin standing close are hurt too.
- Phones held upright: buff chips sit above the walk pad and the mini chat moves up by their height (`--buffH`), so they no longer cover each other.
- HUD Kin portrait was drawn once before the painted sheet had loaded and kept the old code picture; it is drawn again when the sheet is ready.
- Live after the lag fix: the once-a-minute ~100 ms server pause is still there (at the backup second, not a GC). Lighter gzip did not remove it; it looks like the host's CPU share running out. Not changed: backup interval and host size are the owner's call.

## 2026-12-19 UTC (later) — lag and uneven walking

- **Measured first.** With a phone-like network (each update 0-60 ms late, some 180 ms late) the player's own
  character stalled and jumped: its on-screen speed varied by 95% (7% on a steady network). Game code itself is under
  10% of a frame; the rest is painting.
- **Own character glides** (`easeSelf` in `public/game.js`): it keeps walking at the last speed the server showed and
  steers onto the true position; late updates are bridged for up to 450 ms. Same test after: 9-12%, no stalls.
- **Others are drawn further in the past when the network is uneven** (`netJit`, up to +170 ms), so they always have a
  next position to move toward.
- **Outlined figures are cached** (`figCache` in `public/art.js`): a standing character is redrawn 10 times a second,
  a walking one 22, anything attacking or hurt every frame. Position still updates every frame.
- **Resolution.** Phones start at 2x at most (was 2.5x). When frames stay under about 42 a second for 2.5 s the game
  draws 20% fewer pixels a side, twice at most (`resScale`). The outline still turns itself off below about 33.
- **Server backup** gzip level 6 -> 1 (`server/cloud.js`): the once-a-minute backup lined up with a ~100 ms freeze on
  the live host (seen in `/diag` at second 31 of each minute). Not confirmed as the cause until seen live.

## 2026-12-19 UTC — character page, three more fashion slots, fashion stats, Kin life

- **Character page.** Worn gear moved out of the bag into the character window: the character in the middle (drawn in
  code with what it wears), weapon / armor / accessory / relic on the left, the five fashion slots on the right, stats
  below. Tap a slot to read the piece and take it off. The bag keeps a button that opens this page.
- **Fashion slots: shoes, fashion wings, weapon skin** (`shoe`, `wing`, `wskin`), three looks each, drawn in code, sold
  by tailor Mira for gold or diamonds. No payment system (CBT).
- **Fashion gives stats** (owner chose 1-2% a piece, 8% at most): hat 1%, outfit 2%, shoes 1%, wings 2%, weapon skin
  2% to ATK, DEF and max HP, capped at 8% together. Numbers: `FASHION` in `server/data.js`. To undo: set `cap` to 0.
- **Kin life.** A Kin has HP, ATK and DEF from its level, growth and grade, plus a quarter of the owner's max HP
  (`KIN_BODY`). Only area attacks (Body Slam) hurt it. At zero it rests 30 s (no attacks, no aura), then returns at
  half life; it mends 3% a second after 5 s without being hit. Life bar above a hurt Kin; numbers in the Kin page.
- **Fight while walking (phone).** With a thumb on the walk pad, a second finger on a skill, potion or aim button now
  works: phones send no click for a tap made while another finger is down, so `public/game.js` reads those taps from
  pointer events (and drops the real click when one does arrive). Checked with two emulated touches; not on a real phone.

## 2026-12-18 UTC (night) — the owner's 13-item list, painted frames for every Astral Kin, ground trial, first timed events

- **Rebirth and maps.** A reborn character opens maps, travel, dungeons and the tower at half their level
  (`mapLvl`: twice its level counts, capped at its best level). A reborn Lv 1 can no longer warp to end-game towns.
- **Monsters change target by threat** (`damageMob`): each attacker's damage is counted; another attacker takes the
  target once it has dealt 20% more than the current one (1.5 s between switches). When the target is lost, the next
  attacker within 9 tiles takes over before the monster walks home.
- **Possession (Soul Link).** The linked player can use skills and items; the Kin that was out comes back when the link
  ends; the linker's share of the host's kill EXP is 10% (was 50%).
- **Dungeons.** Rune Sanctum hall is 18 tiles (was 28). A party member who opens a dungeon invites the others (30 s);
  monster HP is x(1 + 0.6 per extra player). Auto-hunt works in dungeons, the tower and The Unbroken, bosses included,
  and stays on from floor to floor.
- **The Unbroken (Lv 1000).** At the travel guide's dungeon list, from Lv 30, once a day, 3 minutes. It cannot be hurt
  for good (HP refills); damage dealt is the score. It hits for 10% of max HP and 10% harder every 20 s. Weekly
  ranking in the ranking window; prizes paid at the first login of the next week (rank 1: 3M gold, 300 Rune Dust,
  50 diamonds; ranks 2-3, 4-10, everyone else lower). Every run pays a small join reward. Numbers: `ETERNAL` in
  `server/endgame.js`.
- **Monster stamps.** The first kill of each kind of monster on the world's own maps gives a stamp (247 kinds).
  25% / 50% / 75% / 100% of all stamps give +2 / +4 / +6 / +10% to all stats; finishing one map pays 5 diamonds once.
  Menu: "สมุดแสตมป์". Everyone starts empty. Numbers: `STAMP_TIERS` in `server/server.js`.
- **Astral Kin by grade** (owner chose 1 / 1.25 / 1.6 / 2). Base attack R 14, SR 17.5, SSR 22.5, UR 28 (was 14 / 20 /
  28 / 40). Auras are rescaled to a budget per grade (`AURA_BUDGET` in `server/data.js`): R auras about 1.8x stronger,
  SR about the same, SSR about 0.72x, UR about 0.35-0.7x (Chrono Wyrm atk 15% -> 5.2%, Seraph hp 20% -> 13.7%).
  SSR/UR special abilities are untouched. To undo: restore `RARE_BASE` and drop the aura rescale.
- **Phone screen and battery.** `public/power.js`: the screen stays awake while playing (wake lock); after 60 s of
  auto-hunt with no touch the game dims and draws at 10 fps until tapped. Two switches in the sound and picture window.
- **Painted frames for all 27 other Astral Kin** (Higgsfield, 135 strips, 135 credits, ordered by the owner). Packed
  with `tools/kin-pack.py` into `public/art/kin/<id>.webp`; each loads the first time that Kin is seen. Rarer Kin
  stand a little taller.
- **Painted ground trial** (3 textures, 2.25 credits): `public/art/ground/`. Off for players. `?ground=1` turns it on
  for your browser (`?ground=0` off): grass, sand and earth are recoloured in code for each land (snow and ice use the
  sand texture, ash and storm rock the earth one). Waiting for the owner's yes before it is on for everyone.
- **Timed events (idea 8).** On the Thai clock every day: 12:30-13:00 golden monsters appear 5x as often; 20:00-21:00
  EXP x1.5. Start and end are said in chat, the start also on Discord. `TIMED_EVENTS=0` switches them off (tests do).
- **Titles (idea 7).** 14 titles earned by deeds (level, rebirth, stamps, The Unbroken, tower, Kin, guild, gold),
  worn above the name, looks only. Menu: "ฉายา". List: `TITLES` in `server/server.js`.
- **Kin expeditions (idea 4).** From Lv 15 the Kin resting in the box go out for 1, 4 or 8 hours and bring back Kin
  Treats, Rune Dust and a little gold (more with a higher total level of boxed Kin, capped; 8 hours has a 25% chance
  of a Rune Cache). The Kin at your side keeps fighting. Button in the Kin panel. Numbers: `EXPED`.
- **Season book (idea 2).** A free monthly pass of 30 steps, 70 points a step. Points: 15 per daily mission claimed,
  30 for the all-missions bonus, 10 per fight with The Unbroken (85 a day, so about 25 full days). Rewards: 5,000 gold
  and a small item on most steps, 15 diamonds every fifth step, 50 diamonds and a Rune Cache on step 30. Menu:
  "สมุดฤดูกาล". Numbers: `PASS` and `passReward` in `server/server.js`.
- **Guild level and weekly chest (idea 6, a first cut).** A guild gains points when a member fights The Unbroken (1 a run)
  or gives 100,000 gold to the fund (5 points, 10 gifts a day each). Ten levels; each level gives members +1% monster EXP.
  A week with 10 / 30 / 70 runs earns chest tier 1 / 2 / 3 (20,000 gold and 10 Rune Dust a tier, a Rune Cache at tier 3),
  claimed the week after by members who ran at least once. There is no separate guild boss yet: The Unbroken is the
  shared target. Numbers: `GUILD` in `server/server.js`; guild data sits in the new `guilds.extra` column.
- **Mentors (idea 10).** A player of Lv 60+ (or reborn) can take up to 3 new players (Lv 30 or less, never reborn) as
  apprentices from the player menu. Levels 20/40/60/80 pay both sides (mentor: 3k, 10k + 5 dust, 30k + 10 diamonds,
  80k + 25 diamonds); the apprentice gets +10% EXP with the mentor near. The mentor's share waits in the new
  `mentor_pay` table until claimed in the menu "พี่เลี้ยง". One graduate gives the title "ครูผู้ใจดี". Numbers: `MENTOR`.
- **Market board (idea 5, a first cut).** Menu "ตลาดกลาง" lists the goods of every player stall with a search box and
  buys from anywhere for a 5% delivery fee that leaves the world (the seller still gets the normal amount). Opens at
  Lv 10. It is not an auction: there is no bidding, and selling still needs a stall. Numbers: `MARKET`.
- Not done yet from the list of ten ideas: 1 (guild war), 3 (house and garden), 9 (3v3 arena), bidding for idea 5,
  and a separate guild boss fight for idea 6.

## 2026-12-18 UTC — น้องอ้วน animated from painted frames

- The owner asked for a Higgsfield trial on one Astral Kin. Nong Uan now has 30 painted frames (6 each for idle, move, attack, skill, summon) in `public/art/kin/nong_uan.webp`, made from the Kin icon sheet as the style reference (6 credits in all).
- `public/art.js`: `KIN_SHEETS` lists Kin that have a sheet; `drawKin` takes a last argument `an = { a, p }` and falls back to the code drawing until the sheet has loaded. `public/game.js`: `kinAnim` picks the action (came out, spell, attack, hopping, standing).
- Other Kin are unchanged. To give another Kin a sheet: same 6 × 5 layout, 176 px cells, add one line to `KIN_SHEETS`.

## 2026-12-18 UTC — runes with stars, selling many items at once, characters after Codex's sheets

- **Runes reworked (owner's item 6).** No more fusing. Runes have 1–6 stars; a monster's level decides the stars
  (Lv 1–20 only 1★, Lv 100+ mostly 3–4★ with 13% 5★ and 2% 6★; a Lv 100+ boss 10% 6★; a Rune Cache 1% 6★).
  Runes of 2★ and more carry 1–4 extra lines (ATK/DEF/HP/MP as a number or %, STR/AGI/VIT/INT/DEX), fixed by a seed
  stored on the item (`public/runesub.js`, shared by server and client). The critical rune is gone (owner: everyone
  would reach 100% crit); old critical runes became Power Runes of the same star. Old levels I–V became 1–5★.
- Spare runes grind into Rune Dust; dust rolls new extra lines on a rune or buys a Rune Cache (120 dust).
- **Bag:** "เลือกหลายชิ้น" lets the player tick many slots and sell or throw them away together.
  Bug fixed: the row of bag buttons (sell duplicates, +10 slots, sort, runes) no longer disappears when an item is selected.
- **Characters, stage 1 of matching Codex's sheets (`docs/art/char` on branch gpt/icons):** thin dark-brown ink line in
  place of the thick purple one, tousled classic hair with a lock on top, open smile, slate trousers and leather boots
  with a gold cuff, and the swordsman's red tunic with round shoulder guards, V collar and belt.
- **Stage 2:** archer (green hood, strap), mage (purple robe, hat with a bobble) and assassin (dark hood, silver trim)
  redrawn the same way; hoods turn with the head; every player has a cape in the job's colour (short at rank 1, long and
  pointed from rank 2, gold edge at rank 3); head ornaments for ranks 2 and 3 (plume and crown, feathers, brooch and
  crescent, horns). Leather sleeves for the fighters. The second outfit choice of each job and the armour looks are unchanged.
- **Bandwidth (Render suspended the site: the free 5 GB ran out; the owner moved to the Professional plan).** Files
  were sent uncompressed with nothing a browser could keep, so every load pulled all code, pictures and sound again.
  Now: text is gzip-compressed (ui.js 168 KB -> 48 KB), every file has an ETag and an unchanged one is answered 304,
  code is still checked on every load (`no-cache`), pictures and sound are kept for a day.
- Tests: the sell check now waits for the gold message too; the phone audit scrolls a long page to a half-visible
  button, and photographs the multi-select bag and the rune window.

## 2026-12-18 UTC — new home page, Discord news trimmed

- Home page (`public/home.html`) rewritten in the cream storybook style by a separate session on `claude/website-refresh`, merged here after review: real game screenshots in `public/site/`, SEO text for "เกมออนไลน์บนมือถือ ไม่ต้องโหลด", `robots.txt`, `sitemap.xml`. The intro video no longer plays on the home page.
- Server now serves `.txt` and `.xml` with the right content type.
- Discord news channel receives only GM/admin announcements (game events no longer post there).
- Checked: home page on iPhone 13 and 1440px (no overflow, no console errors, links to /play, /privacy.html, /terms.html, Discord). Game test suites not rerun for this merge (no game code changed).

## 2026-12-16 (evening)

**Story check:** `npm run story` — a bot plays the whole main story, chapter 1 through the chapter 10 finale.
Result: 230 checks passed, 0 failed. It covers:
- all 33 scenes
- the chapter-end diamonds, 480 💎 in total
- the story items (Star Compass, Lina's Ribbon, Silver Mask)
- the finale message
- the Nocturne and Automa race lines

**Mobile UI audit:** `tools/ui-audit.cjs` opens every menu window, the shop tabs, NPC dialog, a story scene and the death box on 5 phone sizes. For every visible button it checks:
- that a tap reaches it (nothing on top)
- that it is fully on screen
- that no text spills out

| Phone | Problems before | After |
|---|---|---|
| iPhone SE | 0 | 0 |
| iPhone 13 | 0 | 0 |
| Galaxy 320 px | 0 by script, 4 seen by eye | 0 |
| iPhone 13 landscape | 102 | 0 |
| iPhone SE landscape | 44 | 0 |

**Fixed:**
- Landscape: the potion and skill buttons covered 🎒 📜 🎯 ＋. The side buttons now form a grid to the left of the skill buttons.
- Landscape: the monster frame hid behind the top buttons. It now sits top-middle.
- Landscape: the NPC dialog was taller than the screen and its name and text were cut off. It now fits the screen height.
- The level was cut to "Lv 6…". The number now always shows in full; only the job name shortens.
- The tip bubble covered the "you were defeated" box. While dead, tips hide and the death box is always on top.
- 320 px phones:
  - The stat window showed one word per line. The explanation now sits under each stat.
  - The sell list was squeezed. The buttons now drop to their own line.
  - The chat ran under the skill buttons.

## 00:20 round (Bangkok)
- Live site: logged in as `test` on iPhone portrait, iPhone landscape and a 1280x720 desktop. No page errors. Landscape HUD has no overlaps.
- Full smoke, rerun after the two test timing fixes: ALL 986 PASSED.
- Story bot: 230/230 (earlier this evening).

## 01:20 round — mobile UI audit on more screens

The phone audit (`tools/ui-audit.cjs`) now also opens: a second player with party, trade and duel invites (both sides), a running duel, the 10-pull gacha result, the Kin panel, and the home page with instant scrolling.

Fixed:
- Duel bar covered the side buttons (phones, portrait and landscape). It now sits top-left; the party box hides while a duel runs.
- 10-pull gacha: the 5th column was cut off on 320 px phones. The grid now fits the window.
- The tip box covered the party "ออกจากปาร์ตี้" button. The tip hides while you are in a party.
- Home page: class titles ("🗡️ Swordsman") spilled out of their cards on narrow phones; the font now shrinks with the screen.
- Home page: the "⌄" scroll arrow sat half below the screen on short phones; it hides on screens under 640 px tall.
- Smoke test: the bot that walks through the east wings now uses `/god`, so a monster hit can't stop the walk.
- Smoke test: the Warden's Heart check now passes if the relic's save comes before any death. Since monsters are twice as strong, the Warden can land a second blow right after; the old check then failed and left the bot dead for the rest of its section (15 follow-on failures).
- Smoke test: "too few seals: nothing is handed over" now compares the Prism Shard count before and after. Monsters can drop a shard (1%), so the old "no shards at all" check failed at random.

Audit result: 5 devices (iPhone SE, iPhone 13, Galaxy S9+, two landscape sizes) — 0 problems, except the two known cases where the dialog's fixed "ปิด" button sits over scrolled content.
Story run: 230/230 passed. Full smoke: 986/986 passed.
Screens: docs/screens/ui-phone-0120.jpg (320 px phone: gacha ×10, duel, party, trade, Kin panel, character select).

## 02:20 round (started 03:03) — balance check with bots

Live site: build 194e4cdb9646, no errors, CPU 2%, ping 56 ms. Logged in as `test` on iPhone portrait, iPhone landscape and desktop: no page errors.

New tool: `tools/balance-run.mjs` (`node tools/balance-run.mjs <seconds> <gearLag>`). Each job gets its own test server. Bots use the game's own auto-hunt (skills and potions) in 19 field zones from Lv 3 to Lv 192, with stat points spent along the job's main stats. It reports kills per minute, deaths and potions per minute.

Results, 60 s per zone, gear matching the player's level (k = kills/min, d = deaths, p = potions/min):

```
zone        Lv   swordsman           archer              mage                cleric              
meadow      3    17k 1d 7p           24k 0d 5p           22k 0d 0p           12k 0d 0p           
meadow      7    30k 0d 6p           35k 0d 2p           30k 0d 1p           23k 0d -2p          
cave        11   18k 0d 12p          23k 0d 14p          24k 0d 8p           15k 1d 6p           
depths      15   13k 0d 12p          16k 0d 14p          18k 0d 9p           10k 0d -2p          
highlands   30   15k 0d 10p          18k 0d 9p           26k 0d 1p           17k 0d 0p           
highlands   36   19k 0d 1p           22k 0d 3p           31k 0d 1p           19k 0d 0p           
highlands   40   24k 0d 0p           28k 0d 2p           23k 1d 3p           26k 0d -3p          
ember       45   10k 0d 5p           8k 0d 9p            20k 0d 2p           8k 0d 1p            
ember       50   12k 0d 2p           11k 0d 4p           21k 0d -2p          10k 0d -1p          
frost       60   11k 0d -1p          13k 0d 4p           21k 0d -1p          10k 0d -4p          
gloom       70   8k 0d 1p            9k 0d 7p            20k 0d -1p          9k 0d -1p           
storm       80   10k 0d 6p           10k 0d 13p          22k 0d 4p           10k 0d 1p           
abyss       90   7k 0d 6p            7k 0d 16p           20k 0d 3p           8k 0d -1p           
astral      100  8k 0d 5p            9k 0d 12p           20k 0d -1p          9k 0d 0p            
void        115  4k 0d 2p            4k 0d 5p            16k 0d 6p           6k 0d 0p            
inferno     135  5k 0d 2p            5k 0d 5p            22k 0d 3p           8k 0d 0p            
glacier     155  4k 0d 4p            4k 0d 12p           18k 0d 3p           7k 0d 0p            
elder       175  4k 0d 6p            5k 0d 12p           20k 1d -1p          7k 0d 0p            
eternity    192  6k 0d 9p            6k 0d 14p           22k 0d 1p           10k 0d -1p          
(k = kills per minute, d = deaths in the run, p = potions per minute)
```

What it showed:
- **Crystal Cavern (Lv 10–12) was the one zone that was far too hard.** A Lv 11 player in Lv 5 shop gear died 3–8 times a minute (12–14 times in starter gear), while every other zone had almost no deaths. The cause was the Duskwing: 11 flying monsters that attack on sight and hit almost twice as hard as anything in the meadow. **Fix:** Duskwing base ATK 26 → 23, attack every 1.1 s → 1.3 s (about 25% less damage per second). Re-measured over 90 s: Swordsman and Cleric 0 deaths, Archer 4, Mage 2 (before: 3/8/3/6 in 60 s).
- No other zone stands out as too hard or too easy with level-matched gear.
- **Mage kills 2–4× faster than the other jobs from Lv 45 up** (about 20/min, against 4–13/min), because its area spells hit whole packs. I did not change this: it is a job balance change, so it is the owner's call.
- Archers must put points in STR (like every fighter); DEX only adds crit. The stat panel already says so. A bot with a DEX archer build killed only 1–2/min at Lv 155+.
- Glimmer Hollow (Lv 14–16) is hard in Lv 5 gear (Mage 7 deaths in 90 s), but fine in the Lv 10 crystal gear the shop sells. Left as is; worth another look.

Tests: smoke 986/986, story 230/230, phone UI audit 0 problems on 5 devices (only the 2 known sticky "ปิด" cases).

Also fixed: `tools/dump-monsters.mjs` wrote monster HP and ATK already doubled by the ×2 monster power into `docs/monsters.xlsx`. Editing that sheet and importing it would have made monsters 4× as strong. The sheet now holds base values again (regenerated).

## 03:20 round (started 03:47) — suggested stat build

Live site: no errors, CPU 2%, ping 65 ms. `test` logs in on iPhone portrait, landscape and desktop with no page errors.

Added (usability, from last round's bot finding that a DEX Archer hits very weakly):
- The character window now shows a **suggested build** for your job, e.g. "💡 แนะนำ Archer: STR 45% · AGI 30% · VIT 15% · DEX 10%".
- A **"✨ แจก N แต้มตามนี้"** button spreads your free points along that build. It only fills in the pending points; you still press "✅ ยืนยัน" (or "ยกเลิก").
- Fighters (Swordsman, Archer) whose DEX is above STR (10+ points) see a warning: STR is what makes them hit harder; DEX only adds crit.
- Checked on iPhone SE and Galaxy S9+ against a local server: Archer 67 points → STR 31, AGI 20, VIT 10, DEX 6; Mage 87 points → INT 53, DEX 17, VIT 17. The server got exactly those numbers. Screens: docs/screens/ui-stat-suggest.jpg.
Tests: smoke 986/986, story 230/230, phone UI audit 0 problems on 5 devices (only the 2 known sticky "ปิด" cases; the character window with the new box was checked on all 5).

## 04:20 round — crafting on narrow phones, Glimmer Hollow, more audit screens

Live site: build f215dd695439, no errors, CPU 2%. `test` logs in on iPhone portrait, landscape and desktop with no page errors.

UI audit now also opens: Smith Garo's crafting window, Keeper Nori's storage, the dungeon list, the dungeon rank choice, and the inside of a Rune Sanctum.

Fixed:
- **Crafting window on 320 px phones:** the "คราฟต์" and "×5" buttons took half the row, so recipe names broke mid-word ("ต้องการครา / ฟต์"). On narrow phones the buttons now drop under the recipe, and the name and materials keep the full width.
- **Glimmer Hollow (Lv 14–16) was the next-hardest zone:** even in the Lv 10 crystal gear from the shop, a Lv 15 player died 0–4 times in 90 s and drank 15–21 potions a minute (Starfall Highlands: no deaths). Small step: Geode Brute base ATK 54 → 48 (−11%). Re-measured: deaths 1/2/1/0 (Swordsman/Archer/Mage/Cleric) instead of 2/4/1/0. Potion use is still high; worth watching. `docs/monsters.xlsx` regenerated.

## Day session (2026-12-17) — Training Grounds, 7-day login calendar, gacha scene, skill confirm

Owner's requests, built after the question rounds:
- **Training Grounds (ลานประลอง)** is the first stage for every new character: a small ring with trainer Garrick, Thai voice lines (ElevenLabs, separate lines for phone and PC), a 60 s orchestral loop (ElevenLabs music), waves 3 + 3 + 3 and King Jelly as the 10th monster. First clear: 💎10 and enough EXP for Lv 2, once per character. A skip button leaves with no reward. Garrick also stands in Brightwell Village to train again (no second reward).
- **Auto quest, auto hunt and world-map walking unlock at Lv 10**; below that a gold arrow points to the next quest step.
- **7-day login calendar**: 💎100 every day plus gold; day 7 gives an Astral Kin SR+ ticket (free call, SR or better), a Kin egg and 1,000 gold. Missing a day starts again at day 1. The calendar opens at login (not over the Training Grounds) and from the menu; a claim button pays out with a coin burst.
- **Astral Kin summoning scene**: the screen darkens, a meteor falls in the colour of the best result (blue R, purple SR, gold SSR, rainbow UR with screen shake), tap the star, light burst, cards flip one by one or all at once, then a summary and "summon again". Tapping during the fall skips ahead.
- **Walk speed removed** from AGI, passives (Swift Step removed, points refunded), set bonuses, Swift Wind, Kin spells and races.
- **Skill points now wait for a confirm button** (like stat points): +1 / − picks, then "✅ ยืนยันอัปสกิล N แต้ม" (sticky at the bottom of the window) or "ยกเลิก".
- Daily missions (300 kills 30💎, 5 quests 20💎, 10 bosses 20💎, all three 30💎) and Huntmaster Rook were already done; they went live with this session's first push.

Tests: smoke 1061/1061 (new: training grounds, login calendar, re-login). Smoke tests updated for the owner's changes (no automatic login diamonds, no walk speed on sets, 9 passives, seven villagers) and two timing fixes (stall price fits Bob's gold; the dungeon bot is revived and healed before walking in).

Night-shift rounds 05:20–08:20 (Bangkok) were queued while the day session above was still running, so they were folded into it instead of starting new work. Live check afterwards (build 7e029fcf2c3d): no errors, tick 1.5 ms, CPU 3%; `test` logs in on iPhone portrait, iPhone landscape and desktop 1280x720 with no page errors.

## Day session — King Jelly slam, arena death, labels over the fountain
- King Jelly (Training Grounds boss) gets a Body Slam: every 7 s (first at 4 s) a red circle and "⚠️ ราชาวุ้นกำลังทุบ!" show for 1.6 s, then everyone inside loses 70% of max HP. Normal hits stay light. Garrick's boss lesson now says: step out of the red circle or drink a potion (H / 🍯).
- Dying in the Training Grounds costs nothing (no EXP loss); you get up inside the ring with full HP and MP.
- Name labels and the gold guide arrow/label are drawn after world objects, so the village fountain no longer hides them.
- Smoke: 6 new checks (warning, timing, ~70% damage, knock-down, no EXP loss, revive in the ring). 1067/1067 passed.
- Trees standing in front of a monster or player turn see-through (a Jellopop behind a tree looked like the guide arrow pointed at the tree).
- The Lv 1–9 guide ring/arrow for a hunt quest now points at the nearest live monster of that kind and follows it (it used to point at the middle of the spawn area, which could be a tree). New smoke check; 1068/1068 passed.

## 2026-12-17 — ผู้เฒ่าโทโมะให้แค่เควสเนื้อเรื่อง, ชื่อไทยทั้งหมด, เริ่มเกมที่ "จัดการเจ้าเด้งดึ๋ง", หน้าต่างเลื่อนได้บนมือถือ
- ผู้เฒ่าโทโมะ (เดิม Elder Tomo) ย้ายไปยืนใต้น้ำพุ (19.5, 19.5) ไม่มีอะไรบัง และมีแค่ปุ่มเควสเนื้อเรื่อง
- แม่ค้าโนริ (เดิม Keeper Nori) รับงานทั้งหมดของโทโมะ: ร้านยา/ไข่ Kin, รักษา, ฝากของ, แลก Lantern Token, เดินทาง/ดันเจี้ยน, แลก Tyrant Seal
- ถอดเควส "แสงใหม่" (A New Light) ออก: ผู้เล่นเริ่มที่ "จัดการเจ้าเด้งดึ๋ง" และได้ยา HP ×3 ตอนรับเควส; ตัวละครที่ค้างเควสเก่าจะถูกนับว่าผ่านแล้ว
- เควสเนื้อเรื่องทุกเควสและ NPC ทุกตัวเปลี่ยนเป็นชื่อไทย
- ตอนเริ่มเกมมีป้ายกลางจอ "❗ คุยกับผู้เฒ่าโทโมะเพื่อรับเควสแรก" พร้อมลูกศรและวงทอง ป้ายหายไปเมื่อเดินไปถึงหรือรับเควสแล้ว
- บั๊ก: หน้าต่าง (เช่น เควสประจำวัน) เลื่อนไม่ได้บนมือถือ เพราะ 86vh สูงเกินจอเมื่อแถบที่อยู่ของเบราว์เซอร์แสดงอยู่ — เปลี่ยนเป็น dvh

## 2026-12-17 (2) — Code-drawn cel style
- Characters drawn by code now get a dark-brown cartoon outline and soft cel shading (offscreen canvas, one extra drawImage per character).
- Bigger head, bigger two-tone amber eyes, back hair with pointed tips, side locks, fringe shadow, cuffed boots.
- Menu › 🔊 เสียงและภาพ › 🎨 ภาพ: toggle the outline. Turns itself off if the frame rate stays low for 4 s (unless the player chose a setting).
- Cost: about 2–2.5× per character in headless software rendering (0.3–0.8 ms); much less on a GPU.

## 2026-12-17 (3) — Cleric replaced by Assassin
- New job Assassin (นักฆ่า): twin daggers, base attack interval 0.62 (Swordsman 1.0), lower HP/DEF, ATK from STR plus a little AGI.
- Paths: Shadow → Phantom (poison, smoke, spinning blades) or Nightblade → Reaper (huge single hits, Bloodlust).
- Dagger weapons keep the old mace item ids (saved bags still load); each hit carries 62% of the weapon's ATK so a fast job does not get 1.6× weapon value.
- Existing Cleric characters load as Assassins with every skill and passive point refunded, and a chat message explains it.
- 9 new code-drawn skill effects, a drawn portrait on the job picker and a new home page card (art-assassin.jpg).
- NPCs that wore the Cleric outfit keep it (looks only).

## 2026-12-17 19:30 UTC — Night round: phone UI audit after the arrange-your-screen HUD
- Live before the round: /version a196965ce835, /diag clean (tick avg 0.2 ms, no errors); login as test/test fine on iPhone portrait, landscape and desktop 1280x720.
- Found by the audit (1,490 reports, a handful of causes):
  - Cream look: the 💪 stat-point and 📘 skill-point chips sat off the left edge of the screen, so a player could not see or tap them. Now on the foot of the portrait ring.
  - Skill button names spilled out of the round buttons on phones ("moke Bo.."); they now shorten with "…".
  - The party panel covered the 👁 and 🎛 buttons under the status card on phones; it starts lower now.
  - Sizes "ใหญ่" and "ใหญ่มาก" made buttons overlap or leave the screen on phones; phones now stop at "ปกติ" (bigger sizes need a short side of 430 px or more) and the window says so.
  - Windows that come to the front covered the invite box, the player menu and the duel bar; those stay on top.
  - Home page on 320 px wide phones: the "⌄" scroll hint was cut off; hidden there.
- tools/ui-audit.cjs now also covers: folded training panel, the 🎛 window, biggest sizes, hidden skills/chat, reset (checked), a rune and a weapon compare in the bag.
- Tests: ui-audit on 5 screen sizes TOTAL PROBLEMS 1 (the allowed Craft option under the sticky "ปิด" button, small landscape); smoke 1077/1077; story 227/227. Screenshots looked at by eye for i13, and, sel.
- Not checked: real iOS Safari / Android Chrome (headless Chromium only); tablet sizes for the bigger button sizes.

## 2026-12-17 20:40 UTC — Owner asleep: link Gmail in game, voiced opening, endgame plan
- **Link Gmail while playing:** ☰ menu › 📧 ผูก Gmail กันบัญชีหาย. Shows whether the character is linked; the Google button links it on the spot (no log-out, no password typed again). One Gmail = one character; a linked character cannot take a second Gmail. Works for guests too. Needs GOOGLE_CLIENT_ID on the host (docs/GOOGLE-LOGIN-SETUP.md) — it is still empty on the live site, so the window says "ยังไม่เปิดใช้" there.
- **Opening scene fully voiced** (ElevenLabs, Thai): 3 narrator lines, 2 Elder Tomo lines, plus Tomo's line for each race (Sylvan, Nocturne, Automa), and his lines in "รอยเท้าในทุ่ง" and "ต้องแข็งแกร่งกว่านี้". The two older opening clips were re-recorded so one voice reads the whole scene.
- **New-player tips are read aloud** by trainer Garrick's voice: 13 tips + the closing line (art/voice/tip_N.mp3). A tip waits while a story scene, the training ring, an NPC dialog or a window is open, and follows the 🔔 effects switch.
- **Plan:** docs/ENDGAME-PLAN.md — Ultra Reborn, Paragon levels, extreme stages, Mythic ✦ drops with a pity counter, and nine other systems in order of value. Plan only, nothing built.
- Tests: smoke 1086/1086 (new: Gmail link in game ×7, tip voices on disk, opening scene voiced); story 227/227; ui-audit 5 screens TOTAL PROBLEMS 1 (the allowed one), now also covers the Gmail window. A timing-only smoke check ("iron sword changes the weapon look") now waits for the next snapshot.
- Not checked: I cannot listen to audio, so the new clips were not heard (file sizes and playback requests only); the real Google button (Google's script is blocked in the test sandbox; linking was tested with test tokens).

## 2026-12-17 21:27 UTC — Night round: every 320 px phone screenshot checked by eye
- Looked at all 71 screenshots of the smallest phone (320 px wide), not only the script's report. Three problems the script cannot see:
  - **Guild window stuck at "กำลังโหลด…"** for anyone without a guild (☰ › 🏰 กิลด์): the server only answered in chat, so the form to found a guild never showed. The server now answers, and the form appears.
  - **Auto-hunt window:** the "💧 กินยา MP เมื่อ" label was squeezed to one word per line beside its slider. The label now sits on its own line on narrow phones.
  - **Rune window:** the rune's name was squeezed into a thin column beside the "ใส่" and "หลอม" buttons. On narrow phones the fuse button drops under the name.
- Picture: docs/screens/night-phone-320-guild-rune-auto.png
- Tests: smoke 1087/1087 (new: guild window gets an answer for a player with no guild); story 227/227; ui-audit 5 screens TOTAL PROBLEMS 1 (the allowed Craft option under the sticky "ปิด" button).
- Not checked: real iOS Safari / Android Chrome; the other four screen sizes were checked by the script only this round, not by eye.

## 2026-12-17 22:08 UTC — Night round: small landscape phone (iPhone SE sideways) checked by eye
- Looked at all 71 screenshots of the 667×375 landscape screen. Four problems the script cannot see:
  - **Gold inner line cut across the text** of any long window once it scrolled (runes, quests, bag, guide; every screen size). The line was a box that scrolled with the text; it is now an outline that stays at the window's edge.
  - **Zoom "−" button sat on "DEF 101"** in the power chip. On short landscape screens the chip now shows the power number only (ATK/DEF are in the stats window).
  - **Gacha ×10:** the second row of cards covered the "แตะการ์ดเพื่อเปิดทีละใบ" hint and the Kin names were cut at the card's bottom. Cards are a little smaller there, so both rows, the names and the hint all show.
  - **Training panel title** was squeezed to two lines by the "📱 โหมดมือถือ" tag; the tag is hidden on short landscape screens (as it already was in portrait).
- Pictures: docs/screens/night-landscape-fixes.png, docs/screens/night-landscape-frame-and-chip.png
- Tests: smoke 1087/1087; story 227/227; ui-audit 5 screens TOTAL PROBLEMS 1 (the allowed Craft option under the sticky "ปิด" button).
- Not checked: real iOS Safari / Android Chrome; the outline's rounded corners on Safari older than 16.4 (it would show square corners there, nothing else changes).

## 2026-12-17 23:00 UTC — Night round: iPhone 13 landscape and iPhone SE portrait checked by eye

- Looked at every iPhone 13 landscape screenshot and most iPhone SE portrait ones (login/select sheet not opened).
- Fixed my own regression from the 21:27 round: the rune-row wrap rule also hit the storage window on phones up to 430 px, so "ฝากหมด" dropped to its own full-width row (live about 1.5 h, still usable). The rule now applies to rune rows only (`.runerow.rfuse`).
- The "talk to the elder" banner sat on the duel bar on landscape phones: hidden while a duel runs.
- Pale yellow headings in the Kin window (Super Kin, Kin box) were hard to read on cream: now brown.
- Tests on this tree: smoke 1087/1087, story 227/227, ui-audit 5 sizes TOTAL PROBLEMS 1 (the allowed Craft-under-"ปิด" one).
- Screenshot: docs/screens/night-storage-kin-duel.png
- Not checked: iPhone 13 portrait by eye, real iOS/Android devices.

## 2026-12-18 00:20 UTC — iPhone 13 portrait checked by eye; owner's morning requests

**Found by eye on cream (iPhone 13 portrait):**
- In-game appearance editor: every colour swatch was painted cream, so hair/eye/outfit colours could not be seen. Swatches show their colour again; the picked one has a gold ring.
- Item names of grade C (grey) and B (green) were too pale to read in the boss drop list and the bag: darker grade colours on cream.
- Passive skill "Lv 0/10" was pale yellow: now brown. Unowned Kin rows in the gacha list less faded.
- Boss drop boxes, trade offer boxes and empty rune slots were muddy grey: light parchment now.

**Owner's requests (07:00 Thai time):**
- Red badge on ☰ was clipped to a thin arc and the menu showed nothing: the badge is now a clear number (stat + skill points waiting) and the menu marks "ตัวละคร" / "ตารางสกิล" with a red tag saying how many points.
- From the 5th rebirth levels come slower: all EXP ×0.85 at rebirth 5, down 5% each rebirth to ×0.60 at 10. Shown in the character window and at rebirth.
- Ultra Reborn 🐦‍🔥 (first version): with 10 rebirths and Lv 100, อาจารย์เคล offers it. Back to Lv 1, stat and skill points reset, all powers +25% for good per round (3 rounds), 🐦‍🔥 before the name, 200 diamonds, gear usable at once, EXP 15 times slower afterwards. GM: /ur N.
- Not built yet from the plan: phoenix trials, phoenix feathers and Ultra shop, Ultra ranking, weekly Ultra hunt quest, scaling the Ultra bonus down in low maps (it applies everywhere for now), Paragon, endless tower.

**Tests:** smoke 1099/1099 (12 new Ultra Reborn / slow EXP checks). Story 227/227, ui-audit 5 sizes TOTAL PROBLEMS 1 (the allowed one) after moving the ☰ badge inside the button's right edge (the first try made the audit report the button as spilling 54 times).
- Screenshot: docs/screens/menu-badge-ultra.png
- Not checked: real iOS/Android devices; an Ultra Reborn run on the live server.

## 2026-12-18 01:20 UTC — Last round of the night: live check and whole-night summary

- Live after the 01:17 deploy: build 8d16e2d999c2, /diag no errors (tick avg 1.2 ms, cpu 1.4%, ping avg 54 ms, 2 players online); login as test/test on iPhone portrait, landscape and desktop 1280x720 with 0 page errors.
- The three suites were not run again this round: the tree is the one that passed 20 minutes earlier (smoke 1099/1099, story 227/227, ui-audit 5 sizes TOTAL PROBLEMS 1, the allowed one) and nothing changed since.
- Looked at the new ☰ badge on the 320 px phone and the small landscape phone: readable, nothing covered.
- No code change this round. Whole-night summary given to the owner in chat.
- Still not checked: real iOS Safari / Android Chrome; the new voice clips by ear; the real Google button; an Ultra Reborn on the live server.

## 2026-12-18 03:35 UTC — Privacy policy and terms pages

- Google asks for a privacy policy page before the sign-in app can be published. Added /privacy and /terms (Thai with an English summary), linked from the home page footer. The policy says what the game really stores: for Google sign-in only the Google account ID, not the email address.
- Checked: both pages answer 200 on a local server, fit an iPhone 13 screen, no page errors. Full smoke/story/ui-audit not run for this change (two static pages and two route lines).

## 2026-12-18 06:10 UTC — Sign-in first, character name after

- Owner asked for: sign in with Google or sign up with an ID and password, then name the character. /play now opens on a plain sign-in card (Google button, ID + password with Log in / Sign up, Play as guest, a Continue button when this device has a saved session). New accounts go on to the character screen (race, job, look, character name); existing accounts go straight into the game.
- The login ID is stored apart from the character name (new `accounts.login` column, unique). Nobody in the game sees the ID. Old accounts have no ID, so they log in with their old character name as the ID. A character cannot be named after someone else's login ID, and an ID cannot be the name of an old account.
- Guests keep the one-tap start. A guest still called Guest##### gets a "set character name" button in the Gmail window once Gmail is linked.
- Checked: smoke 1113/1113 (15 new login-ID checks), story 227/227, ui-audit 5 phone sizes TOTAL PROBLEMS 1 (the allowed one); the flow by hand on an iPhone 13 screen with a test Google token. Screenshot: docs/screens/login-two-steps.png.
- Not checked: the real Google button with the new flow on the live site; real iOS / Android phones.

## 2026-12-18 10:30 UTC — Owner's balance list, part 1 and 2 (shop header, +15, drops, passives, Kin rebirth, gacha)

Owner's answers to 12 questions decided the numbers.

- **Bug from a tester:** in a shop the title, gold and Buy / Sell / Enhance tabs scrolled away with the list. Only the item list scrolls now.
- **Players online** shown as a green chip in the status panel (tap opens the online list). Hidden GMs are not counted.
- **Enhancement to +15:** success from +10 is 5 / 3 / 2 / 1 / 0.5%. A failure drops one level; Blessed Stone still protects. A +15 weapon is about 60% stronger than +10 (weapons only; armour and accessories keep +8% a level). Costs: 5 stones and 3x gold from +10.
- **Drops:** weapons and armour from normal monsters are capped at 0.5% (owner's edited answer; the first message said 1%). Bosses unchanged. Runes from normal monsters and bosses are a quarter of before; rune dungeon rewards and the boss Rune Cache are unchanged.
- **Passives:** EXP, gold and drop passives removed (points returned at login). Two new shared passives (critical damage, damage to bosses). Job passives evened out. A "recommend" button spends the free points.
- **Kin:** level cap 100. At 100 the new NPC ผู้ดูแล Kin มายะ (village, right of the hunter) does a Kin rebirth: back to Lv 1, +10% power for good, 5 times at most, costs Kin Treats and gold, ✦ marks on the name. From level 10 her first hello gives the UR Kin น้องอ้วน (+10% walking speed, saves you at 20% HP every 5 minutes; a weak fighter on purpose). Kin Treats give less at high Kin levels. Tamed high-level monsters were lowered and starters / R / SR Astral Kin raised so each grade is close in power.
- **Gacha:** four new Astral Kin (2 SR, 2 SSR). One SSR is featured each week (half of all SSR calls, changes Monday UTC). Every call gives a call point; 200 points buy an SSR of your choice. A duplicate of a 5-star Kin gives Astral Shards (not diamonds any more), used at the Kin Keeper to awaken an Astral Kin: aura and magic +5% a step, 5 steps.
- New file docs/AI-COLLAB.md and docs/art/ICON-LIST.md for a second helper AI that will draw the item icons.
- Screenshot: docs/screens/kin-keeper-gacha-shop.png
- Not built yet at that time: painted icons in place of emoji (the rest is in the next entry).
- Not checked: real phones; walking speed with น้องอ้วน measured by hand; the weekly change of the featured Kin over a real Monday.

## 2026-12-18 afternoon UTC — Owner's list, part 3 (Endless Spire, Ultra Reborn part 2, new-player numbers, referral clean-up)

- **Endless Spire (หอคอยไร้สิ้นสุด):** a solo climb with no top floor, entered at แม่ค้าโนริ under the dungeon menu, from Lv 60, 3 climbs a day. Floor n is level 60+n (105 at most) and every floor adds 6% HP and 3.5% ATK on top. A boss every 5th floor. 150 seconds a floor; the run ends when you fall or time runs out, with no EXP lost. Pay: gold every floor; every boss floor that beats your best of the week gives 5 diamonds. Spire monsters give no gold, stones or runes themselves.
- **Rankings:** two new tabs in the ranking window: Spire (best floor this week, new every Monday UTC) and Ultra (rounds, then level). No prize is paid for rank yet.
- **Ultra Reborn part 2:** new item Phoenix Feather, only for Ultra Reborn characters. Sources: a weekly hunt (300 monsters no more than 10 levels below you = 5 feathers) and 1 feather for each Spire boss floor that beats the week's best. อาจารย์เคล has an Ultra shop: Rune Cache 2, Blessed Stone 3, Astral Shard ×5 for 3, Prism Shard 8.
- **New-player numbers in /admin:** a card with visits to the home page, visits to the game page, characters made, reached Lv 5, reached Lv 20, and opens of an invite link, for 1 / 7 / 30 days. Visit counts start from this deploy; crawlers are skipped.
- **Referral clean-up:** the inviter's first step paid 20 diamonds the moment a friend signed up, which an empty second account could farm. It now pays when the friend reaches Lv 10.
- Screenshot: docs/screens/spire-ultra-rank.jpg
- Not built: the phoenix trials (special Ultra-only boss fights) and prizes for ranking places.
- Not checked: Spire difficulty with real characters past floor 10 (tests clear floors with a GM command); the weekly reset over a real Monday; visit counters against real traffic.

## 2026-12-18 evening UTC — game news to Discord

**New:** the game can post to the Discord server through channel webhooks (`server/discord.js`). It is off until the owner sets the links in Render:
- `DISCORD_WEBHOOK` — news channel
- `DISCORD_WEBHOOK_BUGS` — bug reports and ideas sent from inside the game (optional)

**What goes to the news channel:** world boss appears and falls, S-grade or better drops, rare relics, rebirth and Ultra Reborn, SSR and UR Astral Kin, Super Kin, enhancement to +10 and above, every 10th Spire floor, events and bonus-rate events, staff announcements, and the weekly rate-up change.

**Safety:**
- Posts are queued and sent at most 6 lines every 2.5 s, so a busy moment cannot flood the channel or slow the game.
- `@` is neutralised and mentions are switched off, so a player name or report text cannot ping everyone.
- Hidden GMs are never mentioned.
- `/diag` shows counts only (sent, failed, dropped), never the link.

**Not built:** slash-command bot and account linking (levels 2 and 3).

## 2026-12-19 UTC — owner's 11-item list, batches 1 to 3

Owner asked for 11 fixes and answered 8 questions first. Done here: items 1, 2, 3, 4, 5, 8, 9, 10, 11. Item 7 was already live. Item 6 (runes) waits for the owner to approve a number table.

- **Chat (1):** the chat window has a ระบบ tab for the game's own lines; the แชท tab shows only what players say. Each kind keeps its own 60 lines.
- **Races (2):** each race is born with 15 status points of its own (`RACES[..].st` in server/data.js, mirrored in `RACE_LOOK` in public/art.js). They are added inside `stats()`, so old characters have them too. Shown when picking a race and on the status sheet.
- **Gold sinks (3):** rebirth costs gold from the 5th on (`REBIRTH.gold`), Ultra Reborn 10/20/30 million, Kin rebirth 50k to 2M; a stall sale or trade of 1M gold or more loses 10% (`TRADE_TAX`); แม่ค้าโนริ has a Gold Exchange for Lv 80+ with weekly limits (`GOLD_SHOP`, counter `p.gs`).
- **Reborn travel (4):** `routeTo` and quest locks use the best level reached, like portals already did.
- **Auto-quest (5):** `mapWith` searched only the first seven maps; it now searches `WORLD_ORDER`.
- **Map edge (8):** `prerenderEdge` (public/art.js) paints the same ground past the playfield as a rounded island with a soft rim; mist puffs drift on the rim. Walkable area unchanged.
- **+11 to +15 (9):** `ENH_PAST`: 3 to 7 stones, 1 to 10 million gold a try, 1 to 5 Blessed Stones to keep the level. Odds unchanged.
- **World boss (10):** damage is counted per player; the top three are announced; rare things (equipment in the drop table, the relic) roll at half the old odds, times 3 for rank 1 and times 2 for ranks 2 and 3 (`WB_LOOT`). Below 1% of the boss's HP and outside the top three: gold and EXP only.
- **EXP boosts (11):** they did work, but the kill line showed the amount before bonuses. It now shows what the player really got and the bonus percent. Jelly Crown 10% to 15%.
- `tools/test-all.sh` runs smoke, story and the phone audit at the same time.

## 2026-12-18 night UTC — Codex's painted pictures in the game

**New:** pictures drawn by Codex (branch `gpt/icons`) now replace emoji in the windows.
- `tools/build-icons.py` shrinks the sheets (7 MB PNG → 1.6 MB WebP, 96 px cells; Kin portraits 192 px) into `public/art/icons/` and writes `public/iconmap.js`.
- `public/icons.js` gives `pic(kind, id)`; when a picture is missing the emoji still shows (only `phoenix_feather` has none).

**Where pictures show:** bag, equipment slots, item details, shop lists, crafting, trade, market stall, boss drop list, inspect window, skill buttons, skill table, auto-skill picker, buffs, passives, Astral Kin portraits (Kin window, summon cards, result cards, the list of all Astral Kin).

**Still emoji:** chat lines, menu buttons, HUD chips, monster element marks, runes (they keep their own tinted sheet). The sheets for these (`ui-common`, `status`, `elements`) are already in the game files, not yet used.

**Seen on a phone-size screen:** HUD skill bar, bag, item details, skill table, Kin window, summon cards. Not seen by eye: shop list, passives list, the list of all Astral Kin.

## 2026-12-18 17:20 UTC — night round

- Live: build 4e574e2964fb, `/diag` errors none, tick avg 1.7 ms (p95 2.6), CPU 2%, ping 47 ms, 2 online. Login test/test on iPhone portrait, landscape and 1280x720: 0 page errors.
- Tests: smoke 1197 passed, story 227 passed, phone audit TOTAL PROBLEMS 1 (the allowed Craft button under the sticky close button).
- Work this round: the animated Nong Uan had only been checked on a test page. `tools/ui-audit.cjs` now takes it out in the meadow, waits, walks and fights (steps kin-summon, kin-idle, kin-hop, kin-fight). Run on iPhone 13: 0 problems, 0 page errors; picture in `docs/screens/kin-nonguan-scene.jpg`.
- Seen, not changed: right after the owner starts walking the Kin is about 3 tiles behind before it catches up. This is the server's follow speed and was there before the new art.
- For the owner: whether to give the other 27 Astral Kin painted frames (about 135-190 Higgsfield credits); no credits were spent this round.

## 2026-12-18 21:50 UTC (routine round)
- Phone audit: `tools/ui-audit.cjs` now opens the seven new windows (stamp book, titles, expeditions, season book, guild,
  mentors, market board) on all five screen sizes. Result: 1 known problem (the Craft button in the NPC dialog), none new.

## 2026-12-18 22:45 UTC (routine round)
- Tests that were missing: the guild's weekly chest (runs counted, tier 1 the week after, paid once). Two GM commands
  for tests only: `/grun n` and `/gweek`. Smoke 1240 passed, story 227 passed, phone audit 1 known problem.

## 2026-12-18 23:00 UTC (routine round)
- The player menu showed "take as apprentice" to everyone; it now shows only to players who can be a mentor
  (Lv 60+ or reborn). Look-only change: phone audit run, full suites not rerun (they passed 25 minutes earlier).

## 2026-12-19 00:30 UTC (routine round)
- Phone audit now sets up a player stall with dear goods and opens both the stall window and the filled market board
  as a buyer. Looking at the pictures showed a real fault the script did not flag: painted rune icons grew to about
  90 px in these rows and squeezed the text to one word a line. Fixed with a fixed 38 px icon cell (`.vico`).
  Picture: `docs/screens/2026-12-19-stall-market-320.jpg`. Smoke 1240 passed, story 227 passed, audit 1 known problem.

## 2026-12-19 (owner's order)
- Painted ground is on for everyone (owner: "เปิดพื้นภาพวาดให้ทุกคนเลย"); `?ground=0` turns it off on that device.
  Ideas 1, 3 and 9 are put on hold by the owner.
- A tester's list (owner passed it on, answered my questions). Done in this round:
  - Battery saver: the screen goes black and nothing is drawn (it used to draw 10 pictures a second, which felt slow on weak phones); a short status shows; the waking tap is swallowed whole so it cannot walk the character out of a dungeon.
  - End of a dungeon or Spire run: a result window with the prizes and one button back to town (`dgend`, `dgleave`).
  - Resets: free for a first-life character below Lv 30, then diamonds (status 50, skills 50, soul points 100) in place of gold.
  - The Unbroken weekly prizes by rank: 1/2/3 get 100/70/50 diamonds and 3/2/1 Rune Caches; ranks 4-10, 11-20, 21-50, 51-100 step down.
  - A field boss that comes back is announced in system chat.
  - Potion buttons use the painted item pictures.
  - Admin console: give or take diamonds for a chosen character (online or offline, logged).
  - Not yet done from that list: separate character page with fashion slots, fashion with stats (no payments in CBT), skill pool with 6 slots, 1v1 arena, pet stats on show.
  - The "auto in a dungeon throws me out in battery saver" report could not be reproduced on a phone-sized page; the owner will ask the player for details.
  Tests: smoke 1243 passed, story 227 passed, phone audit 1 allowed problem.

- Phone chat: opening it now shows a real box in the upper half (tabs, messages, input, ✕ close) instead of a thin strip on the bottom edge. Walk pad added for touch screens (round stick, lower left, 8 directions); using it pauses auto, which resumes 2 s after release. The mini chat moved above the pad (beside it on short landscape screens). The ＋/－ zoom buttons are gone (pinch or mouse wheel still zoom).

## 2026-12-19 UTC (evening) — less outbound traffic, potion choice, handover page

- **Backup**: the cloud backup uploaded the whole save file every minute (about 2.7 GB a day). It now
  uploads every 3 minutes and only when something was written; a small heartbeat still goes every minute.
  A crash can lose up to 3 minutes instead of 1; a normal deploy still saves on the way out.
- **Snapshots**: monsters were three quarters of each snapshot. A page that declares support (on its
  ping) gets only the monsters that changed plus the ids that left, and the full list once a second
  and on entering a map. Measured in the meadow with 37 monsters: 38.5 → 18.4 KB/s before compression.
  Old pages and test bots still get the full list.
- **Potion buttons**: the quick button always drank the small potion first, so a player who bought
  Royal Honey could not find it. Press and hold the button to swap small / strong (a ⇄ mark shows when
  both are held), or pick "ตั้งเป็นยาปุ่มลัด" on the potion in the bag. The number on the button is now
  the count of the potion it will drink. The choice is kept on the device.
- `docs/HANDOVER.md`: one page for a new session (rules, shipping, systems, open work), linked from `CLAUDE.md`.

## 2026-12-19 UTC (late) — painted head trial

- Owner asked to try a painted head on the code-drawn body (body, clothes and weapon keep coming from items).
  One Higgsfield sheet (2 credits, 5 views) became `public/art/char/head0.webp`: top row the heads, bottom row
  the hair alone in grey, tinted to the player's hair colour in code (`drawPaintedHead` in `public/art.js`).
- Off for everyone. `?head=1` turns it on for that browser (remembered), `?head=0` turns it off.
- Known gaps of the trial: one hair style and one expression for every character, no blink, eye colour not
  tinted, race ears/horns and hats still sit where the code head wants them, hooded jobs show only the face.

## 2026-12-19 UTC (night) — painted heads for every hair style, body turns side-on

- Owner approved credits ("ทำต่อเลยครับ ใช้เครดิตเลย"). 5 more Higgsfield pictures (1 credit each; 7 in all for this work): spiky, ponytail, bob, long, twin tails, each made from the classic sheet as reference so face and angles match.
- `tools/bake-heads.py <dir with h0..h5.png> public/art/char` makes `head0..5.webp`: 5 views x 4 rows (painted head, grey hair, grey skin, eye mask). Every sheet is sized by the distance between its eyes and placed by the chin line, so all styles share one anchor. The source pictures are not in the repo (they are in the Higgsfield account).
- `public/art.js`: `headSheet(hs)`, `headLook()` (hair = multiply tint, skin = multiply tint for Sylvan / Nocturne / Automa, eyes = `color` blend inside the eye mask; one canvas kept per colour set), `drawPaintedHead()`. The code head is still computed (ears, horns, hats, hoods use its numbers) but clipped away. Dead characters get closed eyes drawn over the painting. Townsfolk (`o.fc`) keep their code faces.
- **On for everyone now**; `?head=0` turns it off for that browser (remembered), `?head=1` back on.
- Job cards on the select screen were drawn once before the sheet arrived: `onHeadLoaded()` draws them again.
- Body side-on (owner: "เหมือนหันแค่หัวแต่ตัวไม่หัน"): `sd` = how far the body is turned (0 front/back, 1 profile). Side-on the chest is 24% narrower, hips and shoulders close up, the far arm is drawn behind the body, toes point forward, arms swing wider.
- Not done: the "ตาอ่อนโยน" eye style looks the same as "ตากลม" on painted heads; no blinking; ribbons take a little of the hair tint.

## 2026-12-19 UTC (night, later) — painted weapons in the hand, blinking

- Swords, bows, staffs cost no credits: `tools/bake-weapons.py` stands the bag's own weapon icons upright into `public/art/char/weapons.webp` (18 swords, 18 bows, 18 staffs, 18 daggers). `weaponPic()` / `drawWeaponPic()` in `public/art.js` draw the picture of the weapon line the player wears (`wl` 1..18), so the hand shows the same weapon as the bag.
- At rest a painted weapon is drawn after the head (sword tilted out 0.8 rad, staff 0.7) so the big head does not hide it; while attacking it keeps the old order. Seen from behind it is hidden by the body as before. Weapon skins (`ws`) and townsfolk keep the code weapons. `?head=0` turns painted weapons off too.
- Daggers (owner: "วาดมีดในกระเป๋าด้วยเลยครับ"): 2 Higgsfield credits (the first try came back as swords; the second is in use). `tools/patch-daggers.py <daggers.png>` put the 18 daggers over the old mace pictures in `public/art/icons/items-equip-weapon.webp` (cells 54..71, ids `*_mace`) and saved `docs/art/dagger-icons.png` (128 px cells). **If the icon sheets are ever rebuilt with `tools/build-icons.py` from the painter's PNGs, paste those daggers into `items-equip-weapon.png` first, or the maces come back.** The assassin's two daggers in the hand use the same pictures.
- Painted heads blink (the same 0.1 s every 4 s as the code head); "ตาอ่อนโยน" is left as it is (owner: not needed).
