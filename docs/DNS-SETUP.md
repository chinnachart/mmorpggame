# ตั้งค่าโดเมน lumina-tales.com ให้ชี้ไปที่เกม

เกมรันอยู่บน Render (service `lumina-tales`, Singapore) ที่ `lumina-tales-sg.onrender.com`
โดเมนซื้อไว้ที่ Cloudflare แล้ว ทำตามลำดับนี้ (ประมาณ 10 นาที + รอใบรับรอง 5–30 นาที)

---

## ขั้นที่ 1 — Render: บอกให้ Render รู้จักโดเมน (ทำก่อน)

1. เข้า https://dashboard.render.com → คลิก service **lumina-tales**
2. เมนูซ้าย **Settings** → เลื่อนลงไปหัวข้อ **Custom Domains**
3. กด **+ Add Custom Domain** → พิมพ์ `lumina-tales.com` → **Save**
4. กด **+ Add Custom Domain** อีกครั้ง → พิมพ์ `www.lumina-tales.com` → **Save**
5. จะขึ้นสถานะ "Verification pending" ไว้ก่อน ปล่อยไว้ ไปขั้นที่ 2

> ถ้า Render ถามให้ redirect www → root (หรือกลับกัน) ให้เลือกใช้ `lumina-tales.com` เป็นหลัก

---

## ขั้นที่ 2 — Cloudflare: เพิ่ม DNS record

1. เข้า https://dash.cloudflare.com → คลิกโดเมน **lumina-tales.com**
   (หรือหน้าที่เปิดอยู่ → **Quick actions → Update DNS configuration**)
2. เมนูซ้าย **DNS → Records**
3. **ลบของเก่าก่อน:** ถ้ามี record ชื่อ `lumina-tales.com` (@) หรือ `www` ประเภท A / AAAA / CNAME อยู่แล้ว ให้ลบทิ้ง
   (เช่น record parking ที่ Cloudflare ใส่มาให้)
4. กด **+ Add record** แล้วใส่ทีละอัน:

| Type  | Name  | Target                          | Proxy status              | TTL  |
|-------|-------|---------------------------------|---------------------------|------|
| CNAME | `@`   | `lumina-tales-sg.onrender.com`  | **DNS only** (เมฆสีเทา) | Auto |
| CNAME | `www` | `lumina-tales-sg.onrender.com`  | **DNS only** (เมฆสีเทา) | Auto |

5. กด **Save** ทั้งสองอัน

**สำคัญ:** ต้องเป็นเมฆ **สีเทา (DNS only)** ไม่ใช่สีส้ม
ถ้าเป็นสีส้ม Render จะออกใบรับรอง HTTPS ไม่ได้ และเกมอาจต่อ WebSocket ไม่ติด

> ชื่อ `@` = ตัวโดเมนเอง (lumina-tales.com) Cloudflare จะแปลง CNAME ที่ root ให้เอง (CNAME flattening) ใช้ได้ปกติ

### ถ้ามี CAA record (ส่วนใหญ่ไม่มี ข้ามได้)
ถ้าในรายการมี record ประเภท **CAA** อยู่ ต้องเพิ่มให้ Render ออกใบรับรองได้:

| Type | Name | Tag   | CA domain name     |
|------|------|-------|--------------------|
| CAA  | `@`  | issue | `letsencrypt.org`  |
| CAA  | `@`  | issue | `pki.goog`         |

---

## ขั้นที่ 3 — กลับไป Render ยืนยัน

1. กลับไปหน้า **Settings → Custom Domains** ของ lumina-tales
2. กด **Verify** ข้างแต่ละโดเมน
3. รอจนขึ้น **Verified** และ **Certificate Issued** ทั้งสองอัน (ปกติ 5–30 นาที)
4. ทดสอบ: เปิด https://lumina-tales.com และ https://lumina-tales.com/play → ต้องเข้าเกมได้ มีรูปกุญแจ

ตรวจจากเครื่องตัวเองได้ด้วย (Windows: เปิด Command Prompt):
```
nslookup lumina-tales.com
nslookup www.lumina-tales.com
```
ต้องเห็นชื่อ `lumina-tales-sg.onrender.com` หรือ IP ของ Render

---

## ขั้นที่ 4 — (ถ้าจะใช้ปุ่ม Gmail) อัปเดต Google OAuth

ถ้าตั้ง `GOOGLE_CLIENT_ID` แล้ว หรือกำลังจะตั้ง:
1. https://console.cloud.google.com → **APIs & Services → Credentials** → คลิก OAuth client (Web)
2. **Authorized JavaScript origins** เพิ่ม:
   - `https://lumina-tales.com`
   - `https://www.lumina-tales.com`
   (เก็บ `https://lumina-tales-sg.onrender.com` ไว้ด้วยได้)
3. **Save**

---

## ขั้นที่ 5 — บอก Claude ว่าเสร็จแล้ว

พอ https://lumina-tales.com เข้าได้แล้ว บอกได้เลย จะทำต่อให้:
- ให้ลิงก์เก่า (`lumina-tales-sg.onrender.com`, `lumina-tales.onrender.com`) เด้งมาที่ lumina-tales.com อัตโนมัติ
- เปลี่ยนลิงก์แชร์ / ลิงก์ชวนเพื่อน / พรีวิว Facebook ให้ใช้โดเมนใหม่

## แนะนำเพิ่ม
- Cloudflare → หน้าโดเมน → **Auto renew: เปิด** (ไม่งั้นหมดอายุ 16 ธ.ค. 2027 คนอื่นจดไปได้)
- ไม่ต้องเปลี่ยน SSL/TLS mode ใน Cloudflare เพราะใช้ DNS only

## ปัญหาที่เจอบ่อย
| อาการ | แก้ |
|---|---|
| Render ค้าง "Verification pending" นานกว่า 1 ชม. | เช็คว่าเมฆเป็นสีเทา, ไม่มี A/AAAA เก่าค้าง, Target สะกดถูก |
| เข้าเว็บได้แต่ขึ้น "Not secure" | รอใบรับรองอีกสักพัก หรือกด Verify ใหม่ใน Render |
| เข้าเว็บได้แต่เกมต่อไม่ติด | เมฆเป็นสีส้มอยู่ → เปลี่ยนเป็น DNS only |
| Error 1014 / 1000 จาก Cloudflare | เมฆสีส้ม → เปลี่ยนเป็น DNS only |
