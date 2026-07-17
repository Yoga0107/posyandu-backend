# 🏥 POS Yandu Backend API

Backend REST API untuk aplikasi Posyandu berbasis **Node.js + Express + PostgreSQL**.

---

## 🛠️ Tech Stack

| Layer | Teknologi |
|---|---|
| Runtime | Node.js 18+ |
| Framework | Express.js 4.x |
| Database | PostgreSQL 14+ |
| Query Builder | Knex.js |
| Auth | JWT (Access + Refresh Token) |
| Password | bcryptjs |
| Upload | Multer |
| Logging | Winston |
| Validation | express-validator |

---

## 🚀 Cara Menjalankan

### 1. Clone & Install
```bash
git clone <repo>
cd posyandu-backend
npm install
```

### 2. Setup Environment
```bash
cp .env.example .env
# Edit .env sesuai konfigurasi database
```

### 3. Setup Database PostgreSQL
```sql
CREATE DATABASE posyandu_db;
```

### 4. Jalankan Migration & Seed
```bash
npm run migrate        # Buat semua tabel
npm run seed           # Isi data awal
```

### 5. Jalankan Server
```bash
npm run dev    # Development (nodemon)
npm start      # Production
```

---

## 👤 Akun Default (Seed)

| Role | Email | Password |
|---|---|---|
| Admin | admin@posyandu.com | Admin@123 |
| Warga | siti@gmail.com | Warga@123 |
| Warga | dewi@gmail.com | Warga@123 |

---

## 📋 Endpoint API

Base URL: `http://localhost:3000/api`

### 🔐 Auth
| Method | Endpoint | Deskripsi | Auth |
|---|---|---|---|
| POST | `/auth/register` | Daftar akun warga baru | ❌ |
| POST | `/auth/login` | Login | ❌ |
| POST | `/auth/refresh-token` | Perbarui access token | ❌ |
| POST | `/auth/logout` | Logout | ✅ |
| GET | `/auth/me` | Profil sendiri | ✅ |
| PUT | `/auth/profile` | Update profil + foto | ✅ |
| PUT | `/auth/change-password` | Ganti password | ✅ |

### 👶 Balita
| Method | Endpoint | Deskripsi | Auth | Role |
|---|---|---|---|---|
| GET | `/balita` | List balita | ✅ | Admin: semua, Warga: miliknya |
| GET | `/balita/:id` | Detail balita | ✅ | Admin / Orang tua |
| GET | `/balita/:id/grafik` | Grafik pertumbuhan | ✅ | Admin / Orang tua |
| POST | `/balita` | Daftarkan balita | ✅ | Semua |
| PUT | `/balita/:id` | Update data balita | ✅ | Admin / Orang tua |
| DELETE | `/balita/:id` | Nonaktifkan balita | ✅ | Admin |

### ⚖️ Penimbangan
| Method | Endpoint | Deskripsi | Auth | Role |
|---|---|---|---|---|
| GET | `/penimbangan` | List penimbangan | ✅ | Admin: semua, Warga: miliknya |
| GET | `/penimbangan/:id` | Detail penimbangan | ✅ | Admin / Orang tua |
| POST | `/penimbangan` | Rekam penimbangan baru | ✅ | Admin |
| PUT | `/penimbangan/:id` | Update penimbangan | ✅ | Admin |
| DELETE | `/penimbangan/:id` | Hapus penimbangan | ✅ | Admin |

> **Catatan:** Saat POST penimbangan, status gizi (Z-Score) dihitung **otomatis** dan notifikasi dikirim ke orang tua jika gizi buruk/kurang.

### 📅 Jadwal
| Method | Endpoint | Deskripsi | Auth | Role |
|---|---|---|---|---|
| GET | `/jadwal` | List jadwal | ✅ | Semua |
| GET | `/jadwal/:id` | Detail jadwal | ✅ | Semua |
| POST | `/jadwal` | Buat jadwal | ✅ | Admin |
| PUT | `/jadwal/:id` | Update jadwal | ✅ | Admin |
| DELETE | `/jadwal/:id` | Hapus jadwal | ✅ | Admin |

### 🔔 Notifikasi
| Method | Endpoint | Deskripsi | Auth |
|---|---|---|---|
| GET | `/notifikasi` | List notifikasi user | ✅ |
| POST | `/notifikasi` | Kirim notifikasi (admin) | ✅ Admin |
| PUT | `/notifikasi/:id/read` | Tandai dibaca | ✅ |
| PUT | `/notifikasi/read-all` | Tandai semua dibaca | ✅ |

### 📰 Artikel Edukasi
| Method | Endpoint | Deskripsi | Auth | Role |
|---|---|---|---|---|
| GET | `/artikel` | List artikel | ✅ | Semua |
| GET | `/artikel/:id` | Detail artikel | ✅ | Semua |
| POST | `/artikel` | Buat artikel | ✅ | Admin |
| PUT | `/artikel/:id` | Update artikel | ✅ | Admin |
| DELETE | `/artikel/:id` | Hapus artikel | ✅ | Admin |

### 💉 Imunisasi
| Method | Endpoint | Deskripsi | Auth | Role |
|---|---|---|---|---|
| GET | `/imunisasi/balita/:balita_id` | Riwayat imunisasi balita | ✅ | Admin / Orang tua |
| POST | `/imunisasi` | Catat imunisasi | ✅ | Admin |

### 📊 Laporan (Admin)
| Method | Endpoint | Deskripsi |
|---|---|---|
| GET | `/laporan/bulanan?bulan=3&tahun=2024` | Rekap bulanan |
| GET | `/laporan/status-gizi` | Distribusi status gizi |
| GET | `/dashboard` | Ringkasan dashboard admin |

### 👥 Manajemen User (Admin)
| Method | Endpoint | Deskripsi |
|---|---|---|
| GET | `/users` | List semua user |
| PATCH | `/users/:id/toggle` | Aktif/nonaktifkan akun |

---

## 📁 Struktur Project

```
posyandu-backend/
├── src/
│   ├── controllers/
│   │   ├── auth.controller.js
│   │   ├── balita.controller.js
│   │   ├── penimbangan.controller.js
│   │   └── misc.controller.js         # jadwal, notif, artikel, imunisasi, laporan
│   ├── middleware/
│   │   ├── auth.middleware.js          # JWT verify + role guard
│   │   ├── error.middleware.js         # Global error handler
│   │   ├── upload.middleware.js        # Multer config
│   │   └── validate.middleware.js      # express-validator helper
│   ├── routes/
│   │   ├── auth.routes.js
│   │   └── index.routes.js             # Semua route fitur
│   ├── utils/
│   │   ├── db.js                       # Knex connection
│   │   ├── logger.js                   # Winston logger
│   │   ├── response.js                 # Standar format response
│   │   └── statusGizi.js              # Kalkulator Z-Score WHO
│   └── index.js                        # Entry point
├── migrations/                         # Schema database
├── seeds/                              # Data awal
├── uploads/                            # File yang diupload
├── .env.example
├── knexfile.js
└── package.json
```

---

## 🏗️ Schema Database

### Tabel Utama
- `users` — Akun admin & warga
- `balita` — Data anak terdaftar
- `penimbangan` — Rekam hasil timbang bulanan (termasuk Z-Score)
- `jadwal` — Jadwal kegiatan posyandu
- `notifikasi` — Notifikasi & pengumuman
- `artikel` — Artikel edukasi kesehatan
- `riwayat_imunisasi` — Tracking imunisasi per balita

---

## 🧮 Kalkulasi Status Gizi

Status gizi dihitung otomatis menggunakan **standar WHO 2006** saat penimbangan direkam:

| Indikator | Keterangan |
|---|---|
| BB/U (Z-Score) | Berat Badan menurut Umur |
| TB/U (Z-Score) | Tinggi Badan menurut Umur |
| BB/TB | Berat Badan menurut Tinggi Badan |
| LiLA | Lingkar Lengan Atas |

**Kategori BB/U:**
- `< -3 SD` → Berat badan sangat kurang (gizi buruk)
- `-3 s.d. -2 SD` → Berat badan kurang
- `-2 s.d. +2 SD` → Normal ✅
- `> +2 SD` → Berat badan lebih

---

## 🔒 Autentikasi

API menggunakan **JWT Bearer Token**. Semua endpoint (kecuali `/auth/register` dan `/auth/login`) memerlukan header:

```
Authorization: Bearer <access_token>
```

Access token berlaku **7 hari**. Gunakan `/auth/refresh-token` untuk memperbarui token tanpa login ulang.

---

## 📦 Format Response

```json
{
  "status": "success",
  "message": "Berhasil",
  "data": { ... }
}
```

```json
{
  "status": "error",
  "message": "Pesan error",
  "errors": [ { "field": "email", "message": "Format tidak valid" } ]
}
```

Untuk list/paginated:
```json
{
  "status": "success",
  "data": [ ... ],
  "pagination": {
    "total": 100,
    "page": 1,
    "limit": 10,
    "totalPages": 10
  }
}
```
