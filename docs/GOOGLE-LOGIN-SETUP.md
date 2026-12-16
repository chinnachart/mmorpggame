# เปิดปุ่ม "เข้าด้วย Gmail" (Sign in with Google)

เกมมีปุ่มเข้าด้วย Gmail อยู่แล้ว ปุ่มจะใช้งานได้เมื่อตั้งค่า `GOOGLE_CLIENT_ID` ใน Render
ใช้เวลาประมาณ 10 นาที ไม่มีค่าใช้จ่าย ทำเองทั้งหมดตามนี้ (ไม่ต้องส่งค่าใดๆ ให้ Claude ในแชต)

---

## ขั้นที่ 1: สร้างโปรเจกต์ใน Google Cloud
1. เข้า https://console.cloud.google.com ด้วย Gmail ของคุณ
2. แถบบนสุด กดชื่อโปรเจกต์ (หรือ "Select a project") แล้วกด **New Project**
3. ตั้งชื่อ เช่น `Lumina Tales` แล้วกด **Create**
4. รอสักครู่ แล้วเลือกโปรเจกต์ใหม่นี้จากแถบบนสุด

## ขั้นที่ 2: ตั้งหน้าขออนุญาต (OAuth consent screen)
1. เมนูซ้าย: **APIs & Services → OAuth consent screen** (บางบัญชีจะเห็นชื่อ **Google Auth Platform → Branding**)
2. กด **Get started** หรือ **Configure**
3. กรอกข้อมูล:
   - App name: `Lumina Tales Online`
   - User support email: Gmail ของคุณ
   - Audience / User type: **External**
   - Contact email: Gmail ของคุณ
4. กด **Create** หรือ **Save** จนจบ
5. ไปที่หน้า **Audience** (หรือ **Publishing status**) แล้วกด **Publish app** / **In production**
   ถ้ายังเป็น "Testing" จะมีแค่บัญชีที่เพิ่มไว้เท่านั้นที่เข้าได้
   - เกมขอแค่ชื่อและอีเมลพื้นฐาน (openid, email, profile) จึงไม่ต้องให้ Google ตรวจแอป

## ขั้นที่ 3: สร้าง Client ID
1. เมนูซ้าย: **APIs & Services → Credentials** (หรือ **Google Auth Platform → Clients**)
2. กด **+ Create credentials → OAuth client ID** (หรือ **+ Create client**)
3. Application type: **Web application**
4. Name: `Lumina Tales web`
5. **Authorized JavaScript origins** กด **+ Add URI** ใส่ทีละบรรทัด:
   - `https://lumina-tales.com`
   - `https://www.lumina-tales.com`
   - `https://lumina-tales-sg.onrender.com`
6. **Authorized redirect URIs**: ไม่ต้องใส่ (เว้นว่างไว้)
7. กด **Create**
8. จะเห็นกล่อง **Client ID** หน้าตาประมาณ `123456789-abc...xyz.apps.googleusercontent.com`
   ให้กดคัดลอก (ไม่ต้องใช้ Client secret)

## ขั้นที่ 4: ใส่ใน Render
1. เข้า https://dashboard.render.com → เลือกบริการ **lumina-tales**
2. เมนูซ้าย **Environment**
3. กด **+ Add Environment Variable**
   - Key: `GOOGLE_CLIENT_ID`
   - Value: วาง Client ID ที่คัดลอกมา
4. กด **Save, rebuild, and deploy** (หรือ **Save Changes**) แล้วรอ 2–4 นาทีให้เซิร์ฟเวอร์รีสตาร์ต

## ขั้นที่ 5: ลองเข้า
1. เปิด https://lumina-tales.com/play
2. ที่หน้าเข้าเกม จะมีปุ่ม **Sign in with Google**
3. กดแล้วเลือก Gmail → ถ้าเป็นครั้งแรก เกมจะให้ตั้งชื่อตัวละคร
4. บอก Claude ได้เลยว่าเสร็จแล้ว จะเช็กให้ว่าปุ่มทำงานบนมือถือและคอมพ์

---

## ปัญหาที่เจอบ่อย
| อาการ | วิธีแก้ |
|---|---|
| ไม่มีปุ่ม Google ในหน้าเข้าเกม | ยังไม่ได้ใส่ `GOOGLE_CLIENT_ID` หรือ Render ยังไม่รีสตาร์ต ให้รอแล้วรีเฟรช |
| ขึ้น `Error 400: origin_mismatch` | ที่อยู่เว็บที่เปิดอยู่ไม่ได้อยู่ใน Authorized JavaScript origins ให้เพิ่มให้ตรงทุกตัวอักษร (ขึ้นต้นด้วย https:// ไม่มี / ท้าย) |
| ขึ้น `Access blocked: app has not completed verification` หรือเข้าได้แค่บางคน | แอปยังเป็นโหมด Testing ให้กด Publish app ในขั้นที่ 2 ข้อ 5 |
| กดแล้วขึ้น "ยังไม่ได้เปิดการเข้าด้วย Gmail" | ค่าใน Render ว่างหรือพิมพ์ผิด ให้ลองคัดลอก Client ID ใหม่ |
| เปลี่ยนโดเมนในอนาคต | เพิ่มโดเมนใหม่ใน Authorized JavaScript origins ด้วยทุกครั้ง |

> Client ID ไม่ใช่รหัสลับ (มันอยู่ในหน้าเว็บอยู่แล้ว) แต่ **Client secret** ห้ามแชร์ และเกมไม่ได้ใช้
