# Art queue for Codex

The owner will say "do the next job in the queue". Take the first job below that is not marked DONE, do all of it,
push to branch `gpt/icons`, and post each picture as a comment in pull request #1 so Claude can check it.
Do not merge the pull request. Do not change game code. Follow `docs/UI-STYLE.md` and `docs/AI-COLLAB.md`.

## Why these pictures

The player characters are drawn by code (`public/art.js`), so that hair, colours, armour and weapons change on the
character. The owner wants the characters to look better. You design; Claude then redraws the code characters to match
your design, in every direction and every motion. So the designs must be possible to copy with simple shapes:

- chibi, about 2.5 heads tall, same friendly storybook look as your Astral Kin portraits
- bold dark-brown outline, flat colours with ONE shade tone and ONE highlight tone per colour, no soft gradients, no texture
- clear, separate parts: head, hair front, hair back, torso, upper arm, lower arm, hand, upper leg, lower leg, foot, weapon
- transparent background, PNG, nothing touching a cell edge, no text inside cells
- beside each sheet add a small palette strip file listing the colours used as hex codes (`*-palette.md`)

Jobs in the game: `swordsman`, `archer`, `mage`, `assassin`. Each has three ranks; a higher rank wears a richer outfit.
Main colours today: swordsman red `#c8463f` with gold trim, archer green `#4f9a4a` with tan trim, mage blue `#4a5bc0`
with gold trim, assassin dark purple with silver trim. You may improve the colours, but keep each job easy to tell apart.

## Job 1 — turnarounds (4 files)

`docs/art/char/<job>-turn.png`, 2048×1024, cells 512×512, 4 a row, 2 rows.
The same character standing still, seen from 8 directions in this order:
south, south-east, east, north-east, north, north-west, west, south-west.
The camera looks down from above at about 30 degrees, like the game. Rank 1 outfit, the job's starter weapon in hand.
Body and face must stay exactly the same size and shape in all 8 cells.

## Job 2 — motion key poses (4 files)

`docs/art/char/<job>-motion.png`, 4096×2048, cells 512×512, 8 a row, 4 rows. All seen from the south-east.
Row 1: idle breathing (2 poses), walk cycle (6 poses).
Row 2: run cycle (4 poses), basic attack with the job's weapon (4 poses: wind-up, strike, follow-through, recover).
Row 3: skill cast (3 poses), strong skill finisher (2 poses), getting hit (1), falling down (2).
Row 4: sitting (1), cheering jump (3), waving (2), picking up an item (2).
Show clearly how each joint bends and where the weight is. Keep the outfit identical in every cell.

## Job 3 — rank outfits (4 files)

`docs/art/char/<job>-ranks.png`, 1536×1024, cells 512×512, 3 a row, 2 rows.
Row 1: rank 1, rank 2, rank 3 from the south-east. Row 2: the same three from the north-west (back view).

## Job 4 — heads (2 files)

`docs/art/char/hair.png`, 3072×1536, cells 512×512, 6 a row, 3 rows: the six hair styles
(Classic, Spiky, Ponytail, Bob, Long, Twin tails), row 1 from the south, row 2 from the east, row 3 from the north.
`docs/art/char/faces.png`, 2560×1024, cells 512×512, 5 a row, 2 rows: eye styles (big, sleepy, sharp, happy, small dots),
then mouth styles (smile, flat, grin, small o, smirk), each on the same bald head from the south.

## Job 5 — weapons in hand (1 file)

`docs/art/char/weapons.png`, 2048×1024, cells 256×256, 8 a row, 4 rows: sword, greatsword, bow, crossbow, staff, wand,
dagger, twin daggers; each in 4 looks (plain, fine, rare, legendary), drawn alone, pointing up-right, flat colours.
