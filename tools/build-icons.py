#!/usr/bin/env python3
"""Turns the painted icon sheets (PNG, 128 px cells, 8 a row; Kin portraits 256 px, 4 a row) into small WebP
sheets for the game and writes public/iconmap.js, which says where each picture sits.
usage: python3 tools/build-icons.py <folder with the PNG sheets> <folder with icon-manifest*.json>"""
import json, sys, os
from PIL import Image
src, man = sys.argv[1], sys.argv[2]
out = os.path.join(os.path.dirname(__file__), '..', 'public', 'art', 'icons')
os.makedirs(out, exist_ok=True)
sheets = {}
for f in ('icon-manifest.json', 'icon-manifest-2.json'):
    sheets.update(json.load(open(os.path.join(man, f))))
KIND = lambda name: 'item' if name.startswith('items-') else 'skill' if name.startswith('skills-') else {'passives': 'passive', 'kin-astral': 'kin', 'elements': 'el', 'ui-common': 'ui', 'status': 'status'}.get(name)
files, where = [], {}
for png, ids in sheets.items():
    name = png[:-4]; kind = KIND(name)
    if not kind: continue  # runes keep their own tinted sheet; chat stickers are for Discord
    big = name == 'kin-astral'
    cell, cols, to = (256, 4, 192) if big else (128, 8, 96)
    im = Image.open(os.path.join(src, png)).convert('RGBA')
    rows = -(-len(ids) // cols)
    assert im.size == (cols * cell, rows * cell), (png, im.size)
    im = im.resize((cols * to, rows * to), Image.LANCZOS)
    im.save(os.path.join(out, name + '.webp'), 'WEBP', quality=86, method=6)
    files.append([name, cols, rows])
    for i, id in enumerate(ids): where.setdefault(kind, {})[id] = [len(files) - 1, i]
js = '// Made by tools/build-icons.py — do not edit by hand.\n// SHEETS: [file name, columns, rows]; WHERE: kind -> id -> [sheet number, cell number]\n'
js += 'export const SHEETS = ' + json.dumps(files, separators=(',', ':')) + ';\n'
js += 'export const WHERE = ' + json.dumps(where, separators=(',', ':')) + ';\n'
open(os.path.join(os.path.dirname(__file__), '..', 'public', 'iconmap.js'), 'w').write(js)
print({k: len(v) for k, v in where.items()}, len(files), 'sheets')
