# AffiliateSum: คลังคลิปและรายได้ affiliate

เว็บหน้าเดียว (ไฟล์ `index.html` ไฟล์เดียว) ไว้จัดการงานคลิปสั้นแบบ affiliate มี 4 แท็บ

- **รายได้รวม**: รายได้เดือนนี้เทียบกับเป้า, แยกตามแพลตฟอร์ม, กราฟ 8 สัปดาห์ล่าสุด, คลิปและสินค้าที่ทำเงินสูงสุด
- **คลังคลิป**: เก็บลิงก์คลิปใน Google Drive, ติ๊กว่าลงแพลตฟอร์มไหนแล้ว, เก็บแคปชันแยกแต่ละแพลตฟอร์ม (กดคัดลอกได้)
- **ลิงก์สินค้า**: ลิงก์ affiliate ของ Shopee / Lazada / TikTok Shop
- **บันทึกรายได้**: จดค่าคอมทีละรายการ พร้อมสถานะ รอยืนยัน / ยืนยันแล้ว / ถูกยกเลิก

## ข้อมูลเก็บที่ไหน

- **เปิดผ่าน claude.ai** (ลิงก์ artifact เดิม): ข้อมูลซิงก์ทุกอุปกรณ์อัตโนมัติ
- **เปิดไฟล์นี้เอง หรือโฮสต์เอง**: ข้อมูลเก็บในเบราว์เซอร์เครื่องนั้น (localStorage) **ไม่ซิงก์ข้ามเครื่อง**
  - กดปุ่ม **สำรองข้อมูล** เพื่อดาวน์โหลดไฟล์ `.json` เก็บไว้ (แนะนำทุกสัปดาห์)
  - ย้ายไปอีกเครื่อง: กด **กู้คืนจากไฟล์** แล้วเลือกไฟล์ `.json` (ข้อมูลในเครื่องนั้นจะถูกแทนที่ทั้งหมด)
  - ถ้าล้างประวัติ/ข้อมูลเว็บของเบราว์เซอร์ ข้อมูลจะหาย จึงควรสำรองไว้เสมอ

## วิธีเปิดใช้

**แบบง่ายสุด:** ดาวน์โหลด `index.html` แล้วดับเบิลคลิกเปิดในเบราว์เซอร์ (Chrome, Edge, Safari) ใช้ได้เลย

**โฮสต์ฟรีด้วย GitHub Pages (เปิดจากมือถือได้ด้วย):**

1. เข้า repo นี้บน GitHub > **Settings** > **Pages**
2. ตรง *Build and deployment* เลือก Source = **Deploy from a branch**, Branch = **main**, โฟลเดอร์ **/ (root)** แล้วกด **Save**
3. รอ 1–2 นาที จะได้ลิงก์ประมาณ `https://modd2020.github.io/AffiliateSum/`

> หมายเหตุ: GitHub Pages ฟรีต้องใช้ repo แบบ **Public** (โค้ดเห็นได้ แต่ข้อมูลรายได้ไม่อยู่ในโค้ด เพราะเก็บในเบราว์เซอร์ของคุณเอง)
> ถ้าอยากให้ repo เป็น Private ใช้ [Cloudflare Pages](https://pages.cloudflare.com/) หรือ [Netlify](https://www.netlify.com/) แทนได้ฟรี โดยเชื่อมกับ repo นี้ ไม่ต้องตั้งค่า build (ปล่อยว่าง) และให้ output เป็นโฟลเดอร์ราก

ข้อมูลบนมือถือกับคอมจะแยกกัน ถ้าจะใช้ทั้งสองเครื่องให้สำรองแล้วกู้คืนไปมา หรือใช้ลิงก์ผ่าน claude.ai ที่ซิงก์ให้อัตโนมัติ

## เชื่อม YouTube (ดึงยอดวิว ผู้ติดตาม และรายได้มาโชว์อัตโนมัติ)

แดชบอร์ดอ่านข้อมูลช่องผ่าน "ตัวกลาง" ที่รันฟรีบน Cloudflare Workers (โค้ดอยู่ที่ [`worker/worker.js`](worker/worker.js))
รหัสลับทั้งหมดอยู่ใน Cloudflare เท่านั้น **ห้ามใส่รหัสลับใน repo นี้** เพราะ repo เป็น Public
สิทธิ์ที่ขอเป็นแบบ "อ่านอย่างเดียว" ไม่สามารถอัปโหลด แก้ หรือลบคลิปได้

- โชว์: ยอดวิว / ชั่วโมงที่ดู / ผู้ติดตามเพิ่ม 28 วันล่าสุด, กราฟยอดวิวรายวัน, 5 คลิปยอดวิวสูงสุด
- รายได้ YouTube (บาท) จะขึ้นเองหลังช่องเข้าร่วมโปรแกรมพาร์ทเนอร์ (YPP) ก่อนหน้านั้นจะเป็น "–"
- ข้อมูลของ YouTube ช้ากว่าจริงราว 1–2 วัน และตัวกลางจำข้อมูลไว้ 1 ชั่วโมง (กด "รีเฟรช" เพื่อดึงใหม่)

### ขั้น 1: สร้าง Worker บน Cloudflare (ฟรี)
1. สมัครที่ [dash.cloudflare.com](https://dash.cloudflare.com)
2. **Workers & Pages** > **Create** > **Worker** ตั้งชื่อ `affiliatesum-youtube` > **Deploy**
3. จดลิงก์ที่ได้ เช่น `https://affiliatesum-youtube.ชื่อคุณ.workers.dev`
4. กด **Edit code** ลบโค้ดเดิมทั้งหมด วางโค้ดจาก [`worker/worker.js`](worker/worker.js) แล้วกด **Deploy**
5. เมนู **Storage & Databases** > **KV** > **Create** ตั้งชื่อ `affiliatesum-yt`
6. กลับไปที่ Worker > **Settings** > **Bindings** > **Add** > **KV namespace** ตั้ง Variable name เป็น `YT` เลือก `affiliatesum-yt`

### ขั้น 2: เปิดสิทธิ์ใน Google Cloud (ล็อกอินด้วยบัญชีที่เป็นเจ้าของช่อง)
1. [console.cloud.google.com](https://console.cloud.google.com) > สร้างโปรเจกต์ใหม่ เช่น `AffiliateSum`
2. **APIs & Services** > **Library** > เปิด (Enable) **YouTube Data API v3** และ **YouTube Analytics API**
3. **Google Auth Platform** (OAuth consent screen) > **Get started** ใส่ชื่อแอปและอีเมล
   - ตรง Audience ถ้ามี **Personal** ให้เลือก (ใช้ได้เฉพาะบัญชีคุณ ไม่ต้องเชื่อมใหม่ทุก 7 วัน)
   - ถ้ามีแค่ **External** ให้เลือก แล้วเพิ่มอีเมลตัวเองใน **Test users** (โหมดทดสอบ Google จะตัดสิทธิ์ทุก 7 วัน ต้องกด "เชื่อมต่อช่อง" ใหม่) หรือกด **Publish app** แล้วตอนเชื่อมจะมีคำเตือน "Google hasn't verified this app" ให้กด Advanced > ไปต่อ
4. **Clients** > **Create client** > ประเภท **Web application**
   - **Authorized redirect URIs**: ลิงก์ Worker + `/auth/callback` เช่น `https://affiliatesum-youtube.ชื่อคุณ.workers.dev/auth/callback`
5. คัดลอก **Client ID** และ **Client Secret**

### ขั้น 3: ใส่รหัสลับใน Worker
Worker > **Settings** > **Variables and Secrets** > **Add** (เลือกชนิด **Secret**) ทีละตัว:

| ชื่อ | ค่า |
|---|---|
| `GOOGLE_CLIENT_ID` | Client ID จากขั้น 2 |
| `GOOGLE_CLIENT_SECRET` | Client Secret จากขั้น 2 |
| `DASH_KEY` | ตั้งรหัสเองยาวๆ (เช่น 20 ตัวขึ้นไป) ใช้กรอกในแดชบอร์ด |
| `ALLOWED_ORIGINS` (ไม่บังคับ, ชนิด Text) | ลิงก์เว็บแดชบอร์ด เช่น `https://modd2020.github.io` |

เปิดลิงก์ Worker ในเบราว์เซอร์ ถ้าขึ้น "ยังไม่ได้เชื่อมต่อช่อง YouTube" แปลว่าตั้งค่าครบแล้ว

### ขั้น 4: เชื่อมจากแดชบอร์ด
1. ในแดชบอร์ด การ์ด **YouTube** > **ตั้งค่า** > ใส่ลิงก์ Worker และ `DASH_KEY` > บันทึก
2. กด **เชื่อมต่อช่อง YouTube** > เลือกบัญชีและช่อง > อนุญาต
3. กลับมาที่แดชบอร์ด ตัวเลขจะขึ้นเอง (ทำครั้งเดียว ยกเว้นใช้โหมด Test users ที่ต้องทำใหม่ทุก 7 วัน)

ลิงก์ Worker กับ key เก็บในเบราว์เซอร์แต่ละเครื่อง ถ้าเปิดบนมือถือต้องกด "ตั้งค่า" ใส่อีกครั้ง

## แผนต่อไป

- เฟส 2: นำเข้าไฟล์ CSV รายงานจากหลังบ้าน Shopee / Lazada
- เฟส 4: ดึงรายได้ Shopee ผ่าน Shopee Affiliate Open API (รออนุมัติสิทธิ์)
