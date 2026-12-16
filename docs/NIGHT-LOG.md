# Night log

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
