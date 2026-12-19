"""Puts the 18 painted dagger icons into the weapon icon sheet, in the cells of the assassin's weapon line
(item ids *_mace, cells 54..71 of public/art/icons/items-equip-weapon.webp), over the old mace pictures.
Input: one picture of 18 daggers, 6 columns x 3 rows on white. It also saves docs/art/dagger-icons.png
(128 px cells, 6 a row), to paste into the painter's own items-equip-weapon.png before tools/build-icons.py is run again.
Usage: python3 tools/patch-daggers.py <daggers.png>"""
import sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

src = Image.open(sys.argv[1]).convert('RGBA'); W, H = src.size; cw, ch = W / 6, H / 3
a = np.array(src); white = a[:, :, :3].min(axis=2) > 232
bg = np.zeros(white.shape, bool); q = deque()
for x in range(W):
    for y in (0, H - 1):
        if white[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
for y in range(H):
    for x in (0, W - 1):
        if white[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
while q:
    y, x = q.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < H and 0 <= nx < W and white[ny, nx] and not bg[ny, nx]: bg[ny, nx] = True; q.append((ny, nx))
alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
src.putalpha(alpha)
big = Image.new('RGBA', (128 * 6, 128 * 3), (0, 0, 0, 0))
sheet = Image.open('public/art/icons/items-equip-weapon.webp').convert('RGBA')
for n in range(18):
    c = src.crop((round((n % 6) * cw), round((n // 6) * ch), round((n % 6 + 1) * cw), round((n // 6 + 1) * ch)))
    m = np.array(c)[:, :, 3] > 40; ys = np.where(m.any(axis=1))[0]; xs = np.where(m.any(axis=0))[0]
    c = c.crop((xs[0], ys[0], xs[-1] + 1, ys[-1] + 1)); k = 96 / max(c.size)          # a dagger fills less of its cell than a sword
    c = c.resize((max(1, round(c.width * k)), max(1, round(c.height * k))), Image.LANCZOS)
    big.alpha_composite(c, ((n % 6) * 128 + (128 - c.width) // 2, (n // 6) * 128 + (128 - c.height) // 2))
    cell = big.crop(((n % 6) * 128, (n // 6) * 128, (n % 6 + 1) * 128, (n // 6 + 1) * 128)).resize((96, 96), Image.LANCZOS)
    i = 54 + n; box = ((i % 8) * 96, (i // 8) * 96)
    sheet.paste(Image.new('RGBA', (96, 96), (0, 0, 0, 0)), box); sheet.alpha_composite(cell, box)
big.save('docs/art/dagger-icons.png')
sheet.save('public/art/icons/items-equip-weapon.webp', 'WEBP', quality=86, method=6)
print('ok')
