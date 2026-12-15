"""Monster balance sheet <-> game data.

  python3 tools/monsters_xlsx.py export [docs/monsters.xlsx]   # write the Excel file from the game's data
  python3 tools/monsters_xlsx.py import [docs/monsters.xlsx]   # read the edited Excel file into server/monsters.json

Only values that differ from the built-in ones (server/data.js) go into server/monsters.json.
The server reads that file at start-up, so restart (or redeploy) after an import.
"""
import json, os, subprocess, sys
from openpyxl import Workbook, load_workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OVERRIDES = os.path.join(ROOT, 'server', 'monsters.json')
DEFAULT_XLSX = os.path.join(ROOT, 'docs', 'monsters.xlsx')

# column key, header, width, kind (input | info | formula), Thai help
COLS = [
    ('id', 'Monster ID', 16, 'info', 'รหัสในเกม — ห้ามแก้'),
    ('name', 'Name', 18, 'input', 'ชื่อที่แสดงในเกม'),
    ('boss', 'Boss', 7, 'info', 'บอส (แก้ไม่ได้)'),
    ('where', 'Map (count)', 30, 'info', 'แผนที่ที่เกิด และจำนวนตัว'),
    ('lvl', 'Level', 7, 'input', 'เลเวลมอนสเตอร์ (มีผลต่อ EXP ที่ได้)'),
    ('hp', 'Base HP', 9, 'input', 'HP พื้นฐาน (ก่อนคูณความยาก)'),
    ('atk', 'Base ATK', 9, 'input', 'พลังโจมตีพื้นฐาน (ก่อนคูณความยาก)'),
    ('def', 'DEF', 7, 'input', 'พลังป้องกัน'),
    ('exp', 'Base EXP', 9, 'input', 'EXP พื้นฐาน (ก่อนคูณความยาก)'),
    ('gmin', 'Gold min', 9, 'input', 'ทองที่ดรอป ต่ำสุด'),
    ('gmax', 'Gold max', 9, 'input', 'ทองที่ดรอป สูงสุด'),
    ('speed', 'Move speed', 10, 'input', 'ความเร็วเดิน (ช่อง/วินาที) ผู้เล่นประมาณ 3.2'),
    ('aggro', 'Aggressive', 10, 'input', 'yes = วิ่งเข้ามาตีเอง, no = ตีเมื่อโดนตีก่อน'),
    ('aspd', 'Attack every (s)', 11, 'input', 'ตีทุกกี่วินาที (น้อย = ตีถี่)'),
    ('range', 'Attack range', 10, 'input', 'ระยะโจมตี (ช่อง)'),
    ('respawn', 'Respawn (s)', 10, 'input', 'เกิดใหม่หลังตายกี่วินาที (เว้นว่าง = 12)'),
]
EFFECTIVE = [  # header, formula template (row r), help
    ('HP in game', '=ROUND(F{r}*(1+(Difficulty-1)*1.2),0)', 'HP จริงในเกม = Base HP × ความยาก'),
    ('ATK in game', '=ROUND(G{r}*Difficulty,0)', 'ATK จริงในเกม'),
    ('EXP in game', '=ROUND(I{r}*(1+(Difficulty-1)*0.4),0)', 'EXP จริงในเกม'),
    ('Avg gold', '=(J{r}+K{r})/2', 'ทองเฉลี่ยต่อตัว'),
    ('EXP per 100 HP', '=IF(Q{r}=0,0,R{r}/Q{r}*100)', 'ความคุ้มค่า: EXP ที่ได้ต่อ HP 100 หน่วยที่ต้องตี'),
]

FONT = 'Arial'
HEAD = PatternFill('solid', fgColor='2F3E5C')
INPUT = PatternFill('solid', fgColor='FFF7D6')
INFO = PatternFill('solid', fgColor='EEEEEE')
CALC = PatternFill('solid', fgColor='E3F1E6')
thin = Side(style='thin', color='C8C8C8')
BOX = Border(left=thin, right=thin, top=thin, bottom=thin)


def game_data(no_overrides=False):
    env = dict(os.environ, DIFFICULTY='1')
    if no_overrides:
        env['LTO_NO_OVERRIDES'] = '1'
    out = subprocess.run(['node', os.path.join(ROOT, 'tools', 'dump-monsters.mjs')], cwd=ROOT, env=env,
                         check=True, capture_output=True, text=True).stdout
    return json.loads(out)


def head(ws, row, values, widths=None):
    for i, v in enumerate(values, 1):
        c = ws.cell(row=row, column=i, value=v)
        c.font = Font(name=FONT, bold=True, color='FFFFFF')
        c.fill = HEAD
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        c.border = BOX
        if widths:
            ws.column_dimensions[get_column_letter(i)].width = widths[i - 1]
    ws.row_dimensions[row].height = 32


def export(path):
    data = game_data()
    mobs, items, where = data['mobs'], data['items'], data['where']
    difficulty = float(os.environ.get('DIFFICULTY_SHEET', '1.25'))
    wb = Workbook()

    # --- guide
    g = wb.active
    g.title = 'Guide'
    g.column_dimensions['A'].width = 26
    g.column_dimensions['B'].width = 90
    rows = [
        ('Lumina Tales Online — ตารางมอนสเตอร์', ''),
        ('', ''),
        ('Difficulty (ความยาก)', difficulty),
        ('', 'ค่าเดียวกับ DIFFICULTY ใน Render (ตอนนี้ 1.25). ใช้คำนวณคอลัมน์สีเขียวในชีต Monsters เท่านั้น — การแก้ช่องนี้ไม่เปลี่ยนเกม'),
        ('', ''),
        ('วิธีแก้', '1) แก้เฉพาะช่องสีเหลือง ในชีต Monsters และ Drops'),
        ('', '2) ช่องสีเทาเป็นข้อมูลอ้างอิง ห้ามแก้ (เช่น Monster ID)'),
        ('', '3) ช่องสีเขียวคำนวณให้อัตโนมัติ — ค่าที่ผู้เล่นเจอจริงในเกม'),
        ('', '4) แก้เสร็จ บันทึกไฟล์ แล้วส่งกลับมาในแชต (หรือรัน: python3 tools/monsters_xlsx.py import)'),
        ('', ''),
        ('ชีต Drops', 'หนึ่งแถว = ของหนึ่งชิ้นที่มอนสเตอร์ตัวนั้นดรอป. Chance เป็น % (เช่น 50 = 50%). เพิ่มแถวได้ ลบแถวได้'),
        ('', 'Item ID ต้องตรงกับชีต Items. ถ้า Item name ขึ้น "ไม่พบไอเทม" แปลว่าพิมพ์ ID ผิด'),
        ('', '@w:wood / @w:iron / @w:crystal / @w:silver / @w:tidal / @w:star = อาวุธระดับนั้น ตามอาชีพของคนที่ฆ่า'),
        ('', ''),
        ('ตัวอย่าง', 'อยากให้ Jellopop อึดขึ้นเท่าตัว: แก้ Base HP ของแถว jellopop จาก 28 เป็น 56'),
        ('', 'อยากให้ King Gelatus ดรอปอาวุธเหล็ก 100%: ในชีต Drops แถว gelatus / @w:iron แก้ Chance เป็น 100'),
        ('', ''),
        ('สูตรในเกม', 'HP จริง = Base HP × (1 + (Difficulty−1) × 1.2) · ATK จริง = Base ATK × Difficulty · EXP จริง = Base EXP × (1 + (Difficulty−1) × 0.4)'),
        ('', 'ดาเมจที่ผู้เล่นได้รับ ≈ ATK จริง − (DEF ผู้เล่น × 0.6), สุ่ม ±15%'),
    ]
    for r, (a, b) in enumerate(rows, 1):
        g.cell(row=r, column=1, value=a).font = Font(name=FONT, bold=True, size=14 if r == 1 else 10)
        cb = g.cell(row=r, column=2, value=b)
        cb.font = Font(name=FONT, size=10)
        cb.alignment = Alignment(wrap_text=True, vertical='top')
    dcell = g['B3']
    dcell.fill = INPUT
    dcell.font = Font(name=FONT, bold=True, color='0000FF')
    dcell.number_format = '0.00'
    dcell.alignment = Alignment(horizontal='left')
    from openpyxl.workbook.defined_name import DefinedName
    wb.defined_names['Difficulty'] = DefinedName('Difficulty', attr_text="Guide!$B$3")

    # --- monsters
    ws = wb.create_sheet('Monsters')
    headers = [c[1] for c in COLS] + [e[0] for e in EFFECTIVE]
    head(ws, 1, headers, [c[2] for c in COLS] + [12] * len(EFFECTIVE))
    for i, c in enumerate(COLS, 1):
        ws.cell(row=1, column=i).comment = Comment(c[4], 'Guide')
    for j, e in enumerate(EFFECTIVE, len(COLS) + 1):
        ws.cell(row=1, column=j).comment = Comment(e[2], 'Guide')
    ordered = sorted(mobs.items(), key=lambda kv: (kv[1]['lvl'], kv[1].get('boss', False)))
    for r, (mid, m) in enumerate(ordered, 2):
        places = ', '.join(f"{w['map']} ×{w['count']}" + (' (event)' if w['event'] else '') for w in where.get(mid, []))
        vals = {
            'id': mid, 'name': m['name'], 'boss': 'BOSS' if m.get('boss') else '', 'where': places,
            'lvl': m['lvl'], 'hp': m['hp'], 'atk': m['atk'], 'def': m['def'], 'exp': m['exp'],
            'gmin': m['gold'][0], 'gmax': m['gold'][1], 'speed': m['speed'], 'aggro': 'yes' if m.get('aggro') else 'no',
            'aspd': m['aspd'], 'range': m['range'], 'respawn': m.get('respawn'),
        }
        for i, (k, _, _, kind, _) in enumerate(COLS, 1):
            c = ws.cell(row=r, column=i, value=vals[k])
            c.font = Font(name=FONT, color='0000FF' if kind == 'input' else '000000', bold=(k == 'id'))
            c.fill = INPUT if kind == 'input' else INFO
            c.border = BOX
            if k in ('speed', 'aspd', 'range'):
                c.number_format = '0.0'
        for j, (_, f, _) in enumerate(EFFECTIVE, len(COLS) + 1):
            c = ws.cell(row=r, column=j, value=f.format(r=r))
            c.font = Font(name=FONT)
            c.fill = CALC
            c.border = BOX
            c.number_format = '#,##0.0' if j == len(COLS) + 5 else '#,##0'
    last = len(ordered) + 1
    dv = DataValidation(type='list', formula1='"yes,no"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add(f'M2:M{last}')
    num = DataValidation(type='decimal', operator='greaterThanOrEqual', formula1='0',
                         error='ต้องเป็นตัวเลข 0 ขึ้นไป', showErrorMessage=True)
    ws.add_data_validation(num)
    num.add(f'E2:L{last}')
    num.add(f'N2:P{last}')
    ws.freeze_panes = 'C2'
    ws.auto_filter.ref = f'A1:{get_column_letter(len(headers))}{last}'

    # --- items (reference)
    it = wb.create_sheet('Items')
    head(it, 1, ['Item ID', 'Item name', 'Type', 'Shop price'], [18, 24, 12, 12])
    for r, (iid, i) in enumerate(sorted(items.items()), 2):
        for col, v in enumerate([iid, i['name'], i['type'], i['price'] or None], 1):
            c = it.cell(row=r, column=col, value=v)
            c.font = Font(name=FONT)
            c.fill = INFO
            c.border = BOX
    tiers = ['wood', 'iron', 'crystal', 'silver', 'tidal', 'star']
    for k, t in enumerate(tiers):
        r = len(items) + 2 + k
        for col, v in enumerate([f'@w:{t}', f'{t.title()} weapon (ตามอาชีพผู้ฆ่า)', 'weapon', None], 1):
            c = it.cell(row=r, column=col, value=v)
            c.font = Font(name=FONT, italic=True)
            c.fill = INFO
            c.border = BOX
    item_last = len(items) + 1 + len(tiers)
    it.freeze_panes = 'A2'

    # --- drops
    dr = wb.create_sheet('Drops')
    head(dr, 1, ['Monster ID', 'Monster name', 'Item ID', 'Item name', 'Chance %'], [16, 18, 18, 28, 10])
    dr.cell(row=1, column=5).comment = Comment('โอกาสดรอปเป็นเปอร์เซ็นต์ เช่น 50 = 50%, 0.4 = 0.4%', 'Guide')
    r = 2
    for mid, m in ordered:
        for iid, ch in m['drops']:
            vals = [mid, f'=IFERROR(INDEX(Monsters!$B$2:$B${last},MATCH(A{r},Monsters!$A$2:$A${last},0)),"ไม่พบมอนสเตอร์")',
                    iid, f'=IFERROR(INDEX(Items!$B$2:$B${item_last},MATCH(C{r},Items!$A$2:$A${item_last},0)),"ไม่พบไอเทม")',
                    round(ch * 100, 4)]
            for col, v in enumerate(vals, 1):
                c = dr.cell(row=r, column=col, value=v)
                editable = col in (1, 3, 5)
                c.font = Font(name=FONT, color='0000FF' if editable else '000000')
                c.fill = INPUT if editable else CALC
                c.border = BOX
            dr.cell(row=r, column=5).number_format = '0.###'
            r += 1
    # pre-format some empty rows for additions
    for rr in range(r, r + 30):
        for col in range(1, 6):
            c = dr.cell(row=rr, column=col)
            c.fill = INPUT if col in (1, 3, 5) else CALC
            c.border = BOX
            c.font = Font(name=FONT, color='0000FF' if col in (1, 3, 5) else '000000')
        dr.cell(row=rr, column=2, value=f'=IF(A{rr}="","",IFERROR(INDEX(Monsters!$B$2:$B${last},MATCH(A{rr},Monsters!$A$2:$A${last},0)),"ไม่พบมอนสเตอร์"))')
        dr.cell(row=rr, column=4, value=f'=IF(C{rr}="","",IFERROR(INDEX(Items!$B$2:$B${item_last},MATCH(C{rr},Items!$A$2:$A${item_last},0)),"ไม่พบไอเทม"))')
    dr.freeze_panes = 'A2'
    dr.auto_filter.ref = f'A1:E{r - 1}'

    wb.move_sheet('Monsters', offset=-1)
    wb.active = 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    wb.save(path)
    print(f'wrote {path}: {len(ordered)} monsters, {r - 2} drops')


def num(v, field, mid):
    if v is None or v == '':
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        raise SystemExit(f'Monsters sheet: "{field}" of {mid} is not a number: {v!r}')
    if f < 0:
        raise SystemExit(f'Monsters sheet: "{field}" of {mid} must not be negative')
    return int(f) if f == int(f) and field not in ('speed', 'aspd', 'range') else round(f, 3)


def do_import(path):
    base = game_data(no_overrides=True)
    mobs, items = base['mobs'], base['items']
    wb = load_workbook(path, data_only=False)
    ws = wb['Monsters']
    hdr = [c.value for c in ws[1]]
    col = {c[0]: hdr.index(c[1]) for c in COLS}
    sheet = {}
    for row in ws.iter_rows(min_row=2, values_only=True):
        mid = row[col['id']]
        if not mid:
            continue
        if mid not in mobs:
            raise SystemExit(f'Monsters sheet: unknown monster id "{mid}" (do not change the Monster ID column)')
        rec = {k: row[col[k]] for k in col}
        out = {'name': str(rec['name']).strip() if rec['name'] else None}
        for k in ('lvl', 'hp', 'atk', 'def', 'exp', 'speed', 'aspd', 'range', 'respawn'):
            out[k] = num(rec[k], k, mid)
        out['aggro'] = str(rec['aggro']).strip().lower() in ('yes', 'y', 'true', '1', 'ใช่')
        g = [num(rec['gmin'], 'gold min', mid), num(rec['gmax'], 'gold max', mid)]
        out['gold'] = g if None not in g else None
        if out['hp'] is not None and out['hp'] < 1:
            raise SystemExit(f'{mid}: HP must be at least 1')
        if out['aspd'] is not None and out['aspd'] < 0.3:
            raise SystemExit(f'{mid}: "Attack every" must be at least 0.3 seconds')
        sheet[mid] = out
    drops = {}
    valid_items = set(items) | {f'@w:{t}' for t in ('wood', 'iron', 'crystal', 'silver', 'tidal', 'star')}
    for i, row in enumerate(wb['Drops'].iter_rows(min_row=2, values_only=True), 2):
        mid, iid, ch = row[0], row[2], row[4]
        if not mid and not iid:
            continue
        if mid not in mobs:
            raise SystemExit(f'Drops sheet row {i}: unknown monster id "{mid}"')
        if iid not in valid_items:
            raise SystemExit(f'Drops sheet row {i}: unknown item id "{iid}" (see the Items sheet)')
        c = num(ch, 'chance', mid) or 0
        if c > 100:
            raise SystemExit(f'Drops sheet row {i}: chance {c}% is over 100')
        drops.setdefault(mid, []).append([iid, round(c / 100, 6)])
    result = {}
    for mid, m in mobs.items():
        diff = {}
        s = sheet.get(mid, {})
        for k in ('name', 'lvl', 'hp', 'atk', 'def', 'exp', 'speed', 'aspd', 'range', 'respawn'):
            if s.get(k) is not None and s[k] != m.get(k):
                diff[k] = s[k]
        if mid in sheet and sheet[mid]['aggro'] != bool(m.get('aggro')):
            diff['aggro'] = sheet[mid]['aggro']
        if s.get('gold') and s['gold'] != m['gold']:
            diff['gold'] = s['gold']
        new_drops = drops.get(mid, [])
        if [[d[0], round(d[1], 6)] for d in m['drops']] != new_drops:
            diff['drops'] = new_drops
        if diff:
            result[mid] = diff
    with open(OVERRIDES, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'wrote {OVERRIDES}: {len(result)} monster(s) changed')
    for mid, d in result.items():
        print(f'  {mid}: ' + ', '.join(f'{k}={v}' if k != 'drops' else f'drops({len(v)})' for k, v in d.items()))


if __name__ == '__main__':
    if len(sys.argv) < 2 or sys.argv[1] not in ('export', 'import'):
        print(__doc__)
        sys.exit(1)
    target = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_XLSX
    export(target) if sys.argv[1] == 'export' else do_import(target)
