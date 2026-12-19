"""Turns painted head sheets (five views in a row on white: front, 3/4 front, side, 3/4 back, back) into the
game's head sheets: public/art/char/head<N>.webp, four rows of five cells:
  row 0 the head as painted, row 1 the hair alone in grey, row 2 the skin alone in grey, row 3 the eyes as a white mask.
The grey rows are tinted in code (hair, race skin, eye colour). Every sheet is scaled and placed by its face, so
all hair styles share one anchor (cell centre, chin line) and one eye position.
Usage: python3 -I tools/bake-heads.py <dir with h0.png..h5.png> <out dir>   (prints the eye boxes of sheet 0)"""
import sys, json
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
CW, CH, AX, CHIN = 576, 512, 288, 416     # full-size cell; anchor x and the chin line (halved on save)
EYE_AT = [[(114, 153, 21, 25), (174, 156, 20, 22)], [(147, 152, 22, 25), (191, 154, 13, 23)], [(180, 152, 14, 24)]]   # in the saved sheet's pixels

def flood(mask, seeds):
    out = np.zeros(mask.shape, bool); q = deque()
    for y, x in seeds:
        if mask[y, x] and not out[y, x]: out[y, x] = True; q.append((y, x))
    H, W = mask.shape
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not out[ny, nx]: out[ny, nx] = True; q.append((ny, nx))
    return out

def comps(mask):
    seen = np.zeros(mask.shape, bool); res = []
    ys, xs = np.where(mask)
    for y, x in zip(ys, xs):
        if seen[y, x]: continue
        c = flood(mask & ~seen, [(y, x)]); seen |= c; res.append(c)
    return res

def load(path):
    a = np.array(Image.open(path).convert('RGBA')); h, w = a.shape[:2]
    rgb = a[:, :, :3].astype(int); white = rgb.min(axis=2) > 228
    border = [(0, x) for x in range(w)] + [(h - 1, x) for x in range(w)] + [(y, 0) for y in range(h)] + [(y, w - 1) for y in range(h)]
    bg = flood(white, border)
    alpha = np.array(Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(0.8)))
    f = a[:, :, :3] / 255.0; r, g, b = f[:, :, 0], f[:, :, 1], f[:, :, 2]
    V = f.max(axis=2); mn = f.min(axis=2); S = np.where(V > 0, (V - mn) / np.maximum(V, 1e-6), 0)
    brown = (~bg) & (r > g) & (g > b) & (S > 0.30) & (V < 0.95) & ((r - b) > 0.16) & (g > 0.42 * r)
    skin = (~bg) & (V > 0.72) & (r >= g) & (g >= b * 0.97) & (S > 0.05) & (S < 0.52) & ~brown
    cols = (~bg).sum(axis=0) > 3; segs = []; s = None
    for x in range(w):
        if cols[x] and s is None: s = x
        if not cols[x] and s is not None:
            if x - s > 80: segs.append((s, x))
            s = None
    return a, bg, alpha, V, brown, skin, segs[:5]

def grey(sub, V, mask, level=0.72):
    out = np.zeros_like(sub)
    if mask.any():
        gl = np.clip(V / np.median(V[mask]) * level, 0, 1); gv = (gl * 255).astype(np.uint8)
        for c in range(3): out[:, :, c] = gv
        out[:, :, 3] = np.where(mask, sub[:, :, 3], 0)
    return out

ref = None; eyes0 = None
for n in range(6):
    a, bg, alpha, V, brown, skin, segs = load(f'{SRC}/h{n}.png')
    views = []
    for i, (s0, e0) in enumerate(segs):
        ys = np.where((~bg)[:, s0:e0].any(axis=1))[0]; y0, y1 = ys[0], ys[-1] + 1
        sub = a[y0:y1, s0:e0].copy(); sub[:, :, 3] = alpha[y0:y1, s0:e0]
        bm, sk, v = brown[y0:y1, s0:e0], skin[y0:y1, s0:e0], V[y0:y1, s0:e0]
        if i == 4: sk = np.zeros_like(sk)     # nothing of the face shows from behind
        elif sk.sum() > 400:   # keep the face and ear, not the shine on the hair above them
            cs = comps(sk); big = max(cs, key=lambda c: c.sum()); bt = np.where(big.any(axis=1))[0][0]; sk = np.zeros_like(sk)
            def solid(c):
                yy = np.where(c.any(axis=1))[0]; xx = np.where(c.any(axis=0))[0]
                return c.sum() / ((yy[-1] - yy[0] + 1) * (xx[-1] - xx[0] + 1)) > 0.3
            for c in cs:
                if c.sum() > 0.02 * big.sum() and np.where(c.any(axis=1))[0].mean() > bt and solid(c): sk |= c
        hair = flood(bm, [(yy, xx) for yy in range(0, int((y1 - y0) * 0.3)) for xx in range(0, e0 - s0, 3)]) if i < 3 else bm
        eye = np.zeros_like(bm)
        if i < 3 and sk.any():
            sy = np.where(sk.any(axis=1))[0]; top, bot = sy[0], sy[-1]
            seeds = []
            for c in comps(bm & ~hair):
                cy = np.where(c.any(axis=1))[0]
                if c.sum() > 500 and cy.mean() < top + (bot - top) * 0.72: seeds += list(zip(*np.where(c)))[::7]
            inface = np.zeros_like(sk); fxs = np.where(sk.any(axis=0))[0]; inface[top:bot, fxs[0]:fxs[-1]] = True
            if seeds:   # the whole eye: lashes, white, iris; thin lines that lead away from it (jaw, ear) are dropped
                eye = flood((~sk) & (~hair) & inface & (sub[:, :, 3] > 0), seeds)
                eye = np.array(Image.fromarray((eye * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(9))) > 0
                ec = comps(eye)
                if ec:
                    mx = max(c.sum() for c in ec); eye = np.zeros_like(eye)
                    for c in ec:
                        if c.sum() > 0.25 * mx: eye |= c
            if i < 2:   # hair hanging behind the neck would cover the collar: cut it away under the chin
                cut = np.zeros_like(sk); m = int((fxs[-1] - fxs[0]) * 0.1); cut[bot + 4:, fxs[0] + m:fxs[-1] - m] = True
                sub[:, :, 3] = np.where(cut, 0, sub[:, :, 3]); hair &= ~cut
        views.append(dict(sub=sub, v=v, hair=hair, sk=sk, eye=eye, y0=y0))
    # scale by the width of the front face; place by the face (chin line, face centre or its leading edge)
    f0 = views[0]['sk']; fy = np.where(f0.any(axis=1))[0]; chin_row = views[0]['y0'] + fy[-1]
    e2 = sorted(comps(views[0]['eye']), key=lambda c: -c.sum())[:2]
    ex = sorted(np.where(c.any(axis=0))[0].mean() for c in e2)
    facew = ex[1] - ex[0]; mid0 = (ex[0] + ex[1]) / 2      # the distance between the eyes sets the size, their middle the centre
    if ref is None:
        ref = dict(facew=facew, anch=[])
        for i, vw in enumerate(views):
            w = vw['sub'].shape[1]; sx = np.where(vw['sk'].any(axis=0))[0]
            lead = (sx[-1] if i in (1, 2) else sx[0] if i == 3 and len(sx) else None)
            ref['anch'].append((None if lead is None else lead - w / 2))   # leading edge of the face, from the middle of the head
    sc = ref['facew'] / facew
    sheet = Image.new('RGBA', (CW * 5, CH * 4), (0, 0, 0, 0)); boxes = []
    for i, vw in enumerate(views):
        sub = vw['sub']; hh, ww = sub.shape[:2]
        layers = [sub, grey(sub, vw['v'], vw['hair']), grey(sub, vw['v'], vw['sk'], 0.97), np.dstack([np.full(sub.shape[:2], 255, np.uint8)] * 3 + [np.where(vw['eye'], sub[:, :, 3], 0).astype(np.uint8)])]
        sx = np.where(vw['sk'].any(axis=0))[0]
        if i == 0: cx = mid0
        elif i in (1, 2) and len(sx): cx = sx[-1] - ref['anch'][i]
        elif i == 3 and len(sx) > 6 and ref['anch'][3] is not None: cx = sx[0] - ref['anch'][3]
        else: cx = ww / 2
        chin = chin_row - vw['y0']
        if vw['sk'].any():   # the line round the face and ear takes the skin's tint too
            grow = np.array(Image.fromarray((vw['sk'] * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))) > 0
            layers[2] = grey(sub, vw['v'], grow & ~vw['hair'] & ~vw['eye'], 0.97)
            med = np.median(vw['v'][vw['sk']]); gl = np.clip(vw['v'] / med * 0.97, 0, 1); layers[2][:, :, :3] = (gl * 255).astype(np.uint8)[:, :, None]
        if i < 3:   # the eyes sit at the same place on every sheet: whatever is neither skin nor hair there is eye
            yy, xx = np.mgrid[0:hh, 0:ww]; px = (xx * sc + round(AX - cx * sc)) / 2; py = (yy * sc + round(CHIN - chin * sc)) / 2
            spot = np.zeros((hh, ww), bool)
            for (ex_, ey_, rx, ry) in EYE_AT[i]: spot |= ((px - ex_) / rx) ** 2 + ((py - ey_) / ry) ** 2 < 1
            e = spot & ~vw['sk'] & ~vw['hair'] & (sub[:, :, 3] > 0)
            e = np.array(Image.fromarray((e * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(7))) > 0
            layers[3] = np.dstack([np.full((hh, ww), 255, np.uint8)] * 3 + [np.where(e & spot, sub[:, :, 3], 0).astype(np.uint8)])
        nw, nh = max(1, round(ww * sc)), max(1, round(hh * sc))
        ox = round(AX - cx * sc); oy = round(CHIN - chin * sc)
        for r, L in enumerate(layers):
            im = Image.fromarray(L).resize((nw, nh), Image.LANCZOS)
            cell = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); cell.paste(im, (ox, oy))
            if i == 3: cell = cell.transpose(Image.FLIP_LEFT_RIGHT)   # painted facing away to the left; the game wants right
            sheet.alpha_composite(cell, (i * CW, r * CH))
        ey = vw['eye']
        if ey.any():
            bs = []
            for c in comps(ey):
                yy = np.where(c.any(axis=1))[0]; xx = np.where(c.any(axis=0))[0]
                bs.append([round((ox + xx[0] * sc) / 2), round((oy + yy[0] * sc) / 2), round((ox + xx[-1] * sc) / 2), round((oy + yy[-1] * sc) / 2)])
            boxes.append(sorted(bs))
        else: boxes.append([])
    sheet.resize((CW * 5 // 2, CH * 4 // 2), Image.LANCZOS).save(f'{OUT}/head{n}.webp', quality=84, method=6)
    print(n, 'scale', round(sc, 3), 'eyes', boxes[:3])
    if n == 0: eyes0 = boxes
print('EYES0 =', json.dumps(eyes0[:3]))
