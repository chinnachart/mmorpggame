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
