# Lumina Tales Online: guide for a helper AI

Read this file first. It tells you what the project is, where things are, what you may
change, and the art job you have been given.

## 1. What this is

- **Lumina Tales Online**: an original, cozy isometric browser MMORPG (the mood of early-2000s
  Japanese online RPGs). Live at https://lumina-tales.com (`/play` is the game, `/admin` is for the owner).
- Everything is original. Never use names, characters, art or music from an existing game.
- The owner speaks Thai. Game text is Thai first, with a short English line after ` · `.
- Stack: Node 22 (ES modules) + `ws`. The server decides everything (server-authoritative).
  The client is plain JavaScript on a Canvas2D isometric view. No framework, no build step.
- Data: `node:sqlite` on disk plus a cloud Postgres backup. Hosting: Render.
  **Pushing to the deploy branch restarts the live server and disconnects every player.**

## 2. Map of the repository

| Path | What is in it |
|---|---|
| `server/server.js` | The whole game server: combat, drops, quests, Kin, gacha, shops, chat, login. Very large. |
| `server/data.js` | All game tables: items, monsters, skills, passives, Kin, recipes, prices, rates. |
| `server/maps.js` | Maps, NPC positions and their lines. |
| `server/db.js` | Saving and loading accounts and characters. |
| `server/smoke-test.js`, `server/story-run.js` | The automatic tests (see section 4). |
| `public/index.html`, `style.css`, `cream.css` | Page, base style, and the cream UI theme (`html.cream`). |
| `public/game.js` | Client loop, drawing the world, HUD, input. |
| `public/ui.js` | Every window (bag, shop, skills, Kin, gacha, quests...). |
| `public/art.js` | Characters, monsters and Kin **drawn in code** (no sprite files). |
| `public/runeart.js` | Example of a painted grey sheet tinted in code (the pattern to copy). |
| `public/art/` | Picture, sound and voice files. `public/art/ui/runes.png` is the model sheet. |
| `tools/ui-audit.cjs` | Opens the game at 5 phone sizes and reports layout problems. |
| `docs/UI-STYLE.md` + `docs/concept/ui-style-reference.png` | The owner-approved look. **Follow it for every picture.** |
| `docs/ENDGAME-PLAN.md`, `docs/ROADMAP.md`, `docs/GAME_PLAN.md` | Plans. |
| `docs/NIGHT-LOG.md` | Diary of what was changed and when. Add an entry for work you finish. |
| `docs/art/ICON-LIST.md`, `docs/art/icon-manifest.json` | The exact list of item icons to draw (section 6). |

## 3. Rules (please keep all of them)

1. **Work on your own branch** (for example `gpt/icons`). Never push to `main` or to
   `claude/stoic-albattani-sbr4ov`: that branch deploys to the live game. Open a pull request
   and let the owner or Claude merge it.
2. **Do not edit these four files**: `server/server.js`, `server/data.js`, `public/ui.js`,
   `public/game.js`. Claude is changing them all the time and two editors will collide.
   If your work needs a change there, write what you need in the pull request text.
3. Never ask for, print or commit secrets (database URL, admin key, API keys, Google client secret).
4. Never delete or change player data. Never touch Render, the database or billing settings.
5. Do not change game balance (drop rates, EXP, prices, stats) unless the owner asked you to.
6. Do not skip or switch off a test to make it pass.
7. No real names, emails or model names in code, files or commit messages.
8. Fashion items are for looks only: they never add power.

## 4. Running and testing

```bash
npm install
```

```bash
npm start
```

The game is then at `http://localhost:3000/play`. Without `DATABASE_URL` it uses a local file only.

```bash
npm run smoke
```

```bash
npm run story
```

Each takes 10 to 15 minutes. Do not run the two at the same time. Both must pass before a
pull request that changes code. A pull request that only adds picture files does not need them.

## 5. How pictures work in this game

- Characters, monsters and Kin in the world are **drawn in code** in `public/art.js`.
  Do not replace them with pictures.
- Icons today are mostly emoji. The owner wants them replaced with painted icons.
- The method (see `public/runeart.js`): one painted sheet with a transparent background, cut
  into square cells in code, and **tinted in code** where one shape is used in many colours.

## 6. Your art job: item icon sheets

Draw the sheets listed in `docs/art/ICON-LIST.md`. One PNG per group, saved in
`public/art/icons/` with exactly the file name given there.

**Format (must match, or the code cannot cut the sheet):**

- Each cell is **128 x 128 px**. **8 cells per row.** Sheet width 1024 px; height = rows x 128.
- Order: left to right, top to bottom, **exactly the order in the list**. Leave unused cells empty.
- **PNG, RGBA, transparent background.** No magenta or white backdrop, no drop shadow on the
  background, no frame, no text, no numbers.
- One object per cell, centred, filling about 80% of the cell, with at least 8 px of empty
  margin on every side so nothing touches a neighbour.
- The same light direction everywhere: light from the top left.

**Style:**

- Cozy storybook fantasy, hand-painted, soft shading, clean shape that still reads at 32 px.
- A **dark brown outline** (#4a3020), not black. Warm colours that sit well on a cream panel (#fbf3df).
- No photo-real rendering, no hard neon, no pixel art.
- Look at `public/art/ui/runes.png` and `docs/concept/ui-style-reference.png` before you start.

**Colour or grey?**

- Full colour: potions, food, materials, story items, furniture, relics, fashion.
- **Weapons and armour: full colour too**, but keep each weapon family the same shape language
  (all swords alike, all bows alike) so that higher tiers look like upgrades of lower ones.
- If you draw one shape meant to be tinted in many colours, paint it in **neutral grey with
  white highlights** and say so in the pull request.

**Order of work (smallest first, so the owner can judge the style early):**

1. `items-use.png` (potions and usable things) as the style sample. Stop and show it.
2. `items-mat.png`, then `items-equip-weapon.png`, then the rest.
3. After the item sheets: a HUD sheet. Ask for the list first.

**Hand-over:** in the pull request, list each file, its size in pixels, and any cell you left
empty or were unsure about. Claude then wires the sheets into the game and runs the tests.

## 7. Other good jobs for a helper

- Play the live game as a new player and report bugs with steps and a screenshot.
- Proof-read Thai and English game text and list mistakes (file and line).
- Draft content tables for review: new monsters, quests, item descriptions.
- Promo pictures (square and vertical) in the style of `docs/UI-STYLE.md`.

## 8. The art queue

New art jobs are listed in `docs/art/CODEX-QUEUE.md`. When the owner says "do the next job in the queue", open that file and take the first job not marked DONE.
