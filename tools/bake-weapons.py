"""Stands the painted weapon icons upright for the character's hand: public/art/char/weapons.webp.
Source: public/art/icons/items-equip-weapon.webp (96 px cells, every weapon lying on the diagonal, handle bottom-left).
Output: 9 columns x 8 rows of 96 x 128 cells, in icon order: 18 swords, 18 bows, 18 staffs, 18 daggers.
Swords, staffs and daggers: pointing straight up, the handle centred on x 48, its end on y 124.
Bows: belly to the right (the way the archer faces), its front edge on x 80, the middle on y 64.
Usage: python3 tools/bake-weapons.py"""
import math
import numpy as np
from PIL import Image

src = Image.open('public/art/icons/items-equip-weapon.webp').convert('RGBA'); C = 96
out = Image.new('RGBA', (96 * 9, 128 * 8), (0, 0, 0, 0))
for n in range(72):
    cell = src.crop(((n % 8) * C, (n // 8) * C, (n % 8) * C + C, (n // 8) * C + C))
    a = np.array(cell)[:, :, 3] > 40; ys, xs = np.where(a)
    pts = np.stack([xs - xs.mean(), -(ys - ys.mean())]); w, v = np.linalg.eigh(np.cov(pts)); ax = v[:, 1]
    if ax[0] + ax[1] < 0: ax = -ax                       # the long axis, pointing up and to the right
    up = cell.resize((C * 3, C * 3), Image.LANCZOS).rotate(90 - math.degrees(math.atan2(ax[1], ax[0])), resample=Image.BICUBIC, expand=True)
    up = up.resize((up.width // 3, up.height // 3), Image.LANCZOS); up = up.crop(up.getbbox())
    bow = 18 <= n < 36
    if bow:
        m = np.array(up)[:, :, 3] > 40; h = m.shape[0]; mid = m[int(h * 0.4):int(h * 0.6)]
        cols = np.where(mid.any(axis=0))[0]
        if cols.mean() < m.shape[1] / 2: up = up.transpose(Image.FLIP_LEFT_RIGHT)   # belly forward
        x, y = 80 - up.width, 64 - up.height // 2
    else:
        m = np.array(up)[:, :, 3] > 40; h = m.shape[0]; foot = np.where(m[int(h * 0.8):].any(axis=0))[0]
        x, y = round(48 - (foot[0] + foot[-1]) / 2), 124 - up.height
    k = n
    out.alpha_composite(up, ((k % 9) * 96 + max(0, x), (k // 9) * 128 + max(0, y)))
out.save('public/art/char/weapons.webp', quality=88, method=6)
print(out.size)
