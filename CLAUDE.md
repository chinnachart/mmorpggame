# Lumina Tales Online — notes for Claude

- Reply to the owner in Thai.
- **New session? Read `docs/HANDOVER.md` first** (the owner's rules, how to ship, the game's systems, open work).
  Keep that page current instead of relying on a long conversation.
- **UI and picture style:** always follow `docs/UI-STYLE.md` and the owner-approved reference
  image `docs/concept/ui-style-reference.png` (cozy cream rounded panels, gold-brown outlines,
  round cream floating buttons, wooden ring portrait and minimap, capsule chips). Use it for
  every new window, button and generated picture.
- Characters are drawn in code (public/art.js); player heads are painted sheets laid on the code body (`?head=0` shows the code head). The bold-line look and the cream UI are on for everyone; `?newlook=0` shows the old look.
- Painted ground textures (grass, sand, dirt, recoloured per map in code) are on for everyone; `?ground=0` shows the flat ground.
