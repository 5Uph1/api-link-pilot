# ⚙️ Link Shortener & QR Generator (Backend)

Backend API untuk aplikasi short link dengan fitur analytics, QR code generation, dan manajemen link.

---

## ✨ Features

- 🔗 Generate short URL
- 🎯 Custom alias
- 📊 Click tracking & analytics
- 🌍 Country & device tracking
- 📷 QR code generation
- ☁️ Upload QR ke Cloudinary
- 🔐 Authentication (Supabase JWT)

---

## 🧱 Tech Stack

- Runtime: Node.js
- Framework: Express.js
- Database: Supabase (PostgreSQL)
- ORM: Prisma
- QR Generator: qrcode
- Storage: Cloudinary

---

## 🗄️ Database Schema

### Tables:

- profiles
- links
- clicks
- qr_codes

Relasi utama:

- 1 user → banyak links
- 1 link → banyak clicks
- 1 link → 1 QR code

---

## 📁 Project Structure

src/
├── routes/
├── controllers/
├── middlewares/
├── utils/
├── types/
└── config/

---

## ⚙️ Environment Variables

NODE_ENV="development"

SUPABASE_URL=
SUPABASE_ANON_KEY=

APP_URL="http://localhost:3000"

CORS_ORIGIN=http://localhost:3000

SUPABASE_SERVICE_ROLE_KEY=

BASE_DOMAIN=http://localhost:3001
QR_CDN_URL=https://cdn.com/qr

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

---

## 🚀 Getting Started

npm install
npx prisma generate
npx prisma migrate dev
npm run dev

---

## 🔗 API Endpoints

### 🔐 Auth

- Handled by Supabase

---

### 🔗 Links

- GET /api/links
- POST /api/links
- PUT /api/links/:id
- DELETE /api/links/:id
- GET /api/links/search?search=...

---

### 📊 Analytics

- GET /api/analytics/:id

Response example:

{
"success": true,
"data": {
"summary": {},
"dailyClicks": [],
"topCountries": [],
"devices": {}
}
}

---

### 🔁 Redirect

- GET /r/:short_code

---

## 📊 Analytics Data

Backend mengolah data dari tabel clicks:

- total clicks
- unique visitors (by IP)
- device type
- country
- referrer
- timeline

---

## 🔐 Authentication Flow

- Frontend login via Supabase
- Access token dikirim ke backend
- Backend verify JWT

---

## 📷 QR Code Flow

1. Generate QR dari URL
2. Upload ke Cloudinary
3. Simpan URL di database

---

## 🚀 Deployment

- Backend: VPS / Railway / Render
- Database: Supabase

---

## 💡 Notes

Project ini mensimulasikan sistem seperti Bitly dengan tambahan:

- QR code support
- analytics sederhana
- scalable backend structure

---
