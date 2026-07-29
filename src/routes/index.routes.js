const express = require('express');
const router  = express.Router();

const { authenticate, authorize } = require('../middleware/auth.middleware');
const authCtrl        = require('../controllers/auth.controller');
const wargaCtrl       = require('../controllers/warga.controller');
const kunjunganCtrl   = require('../controllers/kunjungan.controller');
const pemeriksaanCtrl = require('../controllers/pemeriksaan.controller');
const jadwalCtrl      = require('../controllers/jadwal.controller');

const rwKader = authorize('rw', 'kader');
const rwOnly  = authorize('rw');
const allAuth = authenticate;

/* ══════════════════════════════════════════════════════════════
   AUTH
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Login menggunakan No. HP atau email
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [identifier, password]
 *             properties:
 *               identifier: { type: string, example: '081234567890', description: 'No. HP atau email' }
 *               password:   { type: string, format: password, example: 'Posyandu@123' }
 *     responses:
 *       200:
 *         description: Login berhasil
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         user: { $ref: '#/components/schemas/User' }
 *                         accessToken: { type: string }
 *                         refreshToken: { type: string }
 *       401: { description: 'No. HP/email atau password salah', content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } } }
 *       403: { description: 'Akun dinonaktifkan', content: { application/json: { schema: { $ref: '#/components/schemas/ApiError' } } } }
 */
router.post('/auth/login', authCtrl.login);

/**
 * @swagger
 * /auth/register:
 *   post:
 *     tags: [Auth]
 *     summary: Registrasi mandiri akun warga (self sign-up, role otomatis 'warga')
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nama, no_hp, password]
 *             properties:
 *               nama:     { type: string, example: 'Siti Nurhaliza' }
 *               no_hp:    { type: string, example: '081234567890' }
 *               email:    { type: string, nullable: true, example: 'siti@example.com' }
 *               password: { type: string, format: password, minLength: 6 }
 *     responses:
 *       201:
 *         description: Pendaftaran berhasil (langsung auto-login)
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         user: { $ref: '#/components/schemas/User' }
 *                         accessToken: { type: string }
 *                         refreshToken: { type: string }
 *       400: { description: 'Data tidak lengkap / password < 6 karakter' }
 *       409: { description: 'No. HP atau email sudah terdaftar' }
 */
router.post('/auth/register', authCtrl.register);

/**
 * @swagger
 * /auth/refresh-token:
 *   post:
 *     tags: [Auth]
 *     summary: Ambil accessToken baru menggunakan refreshToken
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [refreshToken]
 *             properties:
 *               refreshToken: { type: string }
 *     responses:
 *       200:
 *         description: Token diperbarui
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         accessToken: { type: string }
 *                         refreshToken: { type: string }
 *       401: { description: 'Refresh token tidak valid/kedaluwarsa' }
 */
router.post('/auth/refresh-token', authCtrl.refreshToken);

/**
 * @swagger
 * /auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Logout (menghapus refresh token di server)
 *     responses:
 *       200: { description: 'Logout berhasil' }
 *       401: { description: 'Tidak terotorisasi' }
 */
router.post('/auth/logout', allAuth, authCtrl.logout);

/**
 * @swagger
 * /auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Ambil profil akun yang sedang login
 *     responses:
 *       200:
 *         description: Data profil
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         user: { $ref: '#/components/schemas/User' }
 *       401: { description: 'Tidak terotorisasi' }
 */
router.get('/auth/me', allAuth, authCtrl.getProfile);

/**
 * @swagger
 * /auth/change-password:
 *   put:
 *     tags: [Auth]
 *     summary: Ubah password akun sendiri
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [oldPassword, newPassword]
 *             properties:
 *               oldPassword: { type: string, format: password }
 *               newPassword: { type: string, format: password }
 *     responses:
 *       200: { description: 'Password berhasil diubah' }
 *       400: { description: 'Password lama tidak sesuai' }
 */
router.put('/auth/change-password', allAuth, authCtrl.changePassword);

/* ══════════════════════════════════════════════════════════════
   USER MANAGEMENT (khusus RW)
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /users:
 *   get:
 *     tags: [User Management]
 *     summary: Daftar semua akun (RW, Kader, Warga) — khusus RW
 *     parameters:
 *       - in: query
 *         name: role
 *         schema: { type: string, enum: [rw, kader, warga] }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *         description: Cari berdasarkan nama atau no. HP
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Daftar akun (paginated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: string, example: success }
 *                 message: { type: string }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/User' }
 *                 pagination: { $ref: '#/components/schemas/Pagination' }
 *       403: { description: 'Hanya RW yang dapat mengakses fitur ini' }
 *   post:
 *     tags: [User Management]
 *     summary: Buat akun Kader/Warga baru — khusus RW
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nama, no_hp, role]
 *             properties:
 *               nama:     { type: string, example: 'Dewi Rahayu' }
 *               no_hp:    { type: string, example: '081298765432' }
 *               email:    { type: string, nullable: true }
 *               password: { type: string, nullable: true, description: 'Default "Posyandu@123" jika dikosongkan' }
 *               role:     { type: string, enum: [kader, warga] }
 *     responses:
 *       201:
 *         description: Akun berhasil dibuat
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         user: { $ref: '#/components/schemas/User' }
 *       400: { description: 'Role harus kader/warga' }
 *       409: { description: 'No. HP sudah terdaftar' }
 */
router.get ('/users', allAuth, rwOnly, authCtrl.listUsers);
router.post('/users', allAuth, rwOnly, authCtrl.createUser);

/**
 * @swagger
 * /users/{id}/toggle:
 *   patch:
 *     tags: [User Management]
 *     summary: Aktifkan/nonaktifkan akun — khusus RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Status akun berhasil diubah' }
 *       400: { description: 'Tidak bisa menonaktifkan akun sendiri' }
 *       404: { description: 'User tidak ditemukan' }
 */
router.patch('/users/:id/toggle', allAuth, rwOnly, authCtrl.toggleUser);

/* ══════════════════════════════════════════════════════════════
   WARGA (Balita & Lansia)
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /warga:
 *   get:
 *     tags: [Warga]
 *     summary: Daftar data balita/lansia (Warga hanya melihat miliknya sendiri)
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 15 }
 *       - in: query
 *         name: search
 *         schema: { type: string }
 *         description: Cari berdasarkan nama balita/lansia, nama akun, atau NIK
 *       - in: query
 *         name: kategori
 *         schema: { type: string, enum: [balita, lansia] }
 *       - in: query
 *         name: verified
 *         schema: { type: string, enum: ['true', 'false'] }
 *     responses:
 *       200:
 *         description: Daftar data warga (paginated)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: string, example: success }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Warga' }
 *                 pagination: { $ref: '#/components/schemas/Pagination' }
 *   post:
 *     tags: [Warga]
 *     summary: Daftarkan balita/lansia baru (1 akun warga bisa punya banyak entri)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nama, nik, tanggal_lahir, jenis_kelamin]
 *             properties:
 *               nama:            { type: string, example: 'Muhammad Fajar', description: 'Nama balita/lansia itu sendiri' }
 *               nik:             { type: string, example: '3271010101210001' }
 *               alamat:          { type: string, nullable: true }
 *               tanggal_lahir:   { type: string, format: date }
 *               jenis_kelamin:   { type: string, enum: [L, P] }
 *               kategori:        { type: string, enum: [balita, lansia], default: balita }
 *               nama_orang_tua:  { type: string, nullable: true }
 *               user_id:         { type: string, format: uuid, nullable: true, description: 'Hanya dipakai Kader/RW untuk mendaftarkan atas nama warga tertentu' }
 *     responses:
 *       201:
 *         description: Data warga berhasil didaftarkan
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: object
 *                       properties:
 *                         warga: { $ref: '#/components/schemas/Warga' }
 *       400: { description: 'Nama balita/lansia wajib diisi' }
 *       409: { description: 'NIK sudah terdaftar' }
 */
router.get ('/warga', allAuth, wargaCtrl.getAll);
router.post('/warga', allAuth, wargaCtrl.create);

/**
 * @swagger
 * /warga/{id}:
 *   get:
 *     tags: [Warga]
 *     summary: Detail satu data warga + riwayat kunjungan (maks 20 terakhir)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Detail warga + riwayat' }
 *       403: { description: 'Bukan pemilik data ini (khusus role warga)' }
 *       404: { description: 'Data warga tidak ditemukan' }
 *   put:
 *     tags: [Warga]
 *     summary: Perbarui data balita/lansia
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               nama:           { type: string }
 *               alamat:         { type: string }
 *               tanggal_lahir:  { type: string, format: date }
 *               jenis_kelamin:  { type: string, enum: [L, P] }
 *               nama_orang_tua: { type: string }
 *               nik:            { type: string, description: 'Hanya bisa diubah oleh Kader/RW' }
 *               kategori:       { type: string, enum: [balita, lansia], description: 'Hanya bisa diubah oleh Kader/RW' }
 *     responses:
 *       200: { description: 'Data warga diperbarui' }
 *       403: { description: 'Bukan pemilik data ini (khusus role warga)' }
 *       404: { description: 'Data warga tidak ditemukan' }
 *   delete:
 *     tags: [Warga]
 *     summary: Hapus data warga — khusus RW (cascade ke kunjungan & pemeriksaan)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Data warga berhasil dihapus' }
 *       404: { description: 'Data warga tidak ditemukan' }
 */
router.get   ('/warga/:id', allAuth, wargaCtrl.getById);
router.put   ('/warga/:id', allAuth, wargaCtrl.update);
router.delete('/warga/:id', allAuth, rwOnly, wargaCtrl.remove);

/**
 * @swagger
 * /warga/{id}/verify:
 *   patch:
 *     tags: [Warga]
 *     summary: Verifikasi data warga — Kader/RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Data warga berhasil diverifikasi' }
 *       404: { description: 'Data warga tidak ditemukan' }
 */
router.patch('/warga/:id/verify', allAuth, rwKader, wargaCtrl.verify);

/**
 * @swagger
 * /warga/{id}/grafik:
 *   get:
 *     tags: [Warga]
 *     summary: Data grafik tumbuh-kembang (balita) atau tensi (lansia) dari waktu ke waktu
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Data grafik (array titik per tanggal jadwal)' }
 *       403: { description: 'Bukan pemilik data ini (khusus role warga)' }
 *       404: { description: 'Data warga tidak ditemukan' }
 */
router.get('/warga/:id/grafik', allAuth, wargaCtrl.getGrafik);

/* ══════════════════════════════════════════════════════════════
   JADWAL KEGIATAN
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /jadwal:
 *   get:
 *     tags: [Jadwal]
 *     summary: Daftar jadwal kegiatan Posyandu/Posbindu
 *     parameters:
 *       - in: query
 *         name: jenis
 *         schema: { type: string, enum: [posyandu, posbindu] }
 *       - in: query
 *         name: bulan
 *         schema: { type: integer, minimum: 1, maximum: 12 }
 *       - in: query
 *         name: tahun
 *         schema: { type: integer }
 *       - in: query
 *         name: upcoming
 *         schema: { type: string, enum: ['true', 'false'] }
 *         description: "'true' = hanya jadwal >= hari ini, diurutkan naik. Selain itu semua jadwal, diurutkan turun."
 *     responses:
 *       200:
 *         description: Daftar jadwal
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items: { $ref: '#/components/schemas/Jadwal' }
 *   post:
 *     tags: [Jadwal]
 *     summary: Buat jadwal kegiatan baru — Kader/RW
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tanggal, jam, lokasi, jenis_kegiatan]
 *             properties:
 *               tanggal:        { type: string, format: date }
 *               jam:            { type: string, example: '08:00' }
 *               lokasi:         { type: string, example: 'Balai RW 05' }
 *               jenis_kegiatan: { type: string, enum: [posyandu, posbindu] }
 *               keterangan:     { type: string, nullable: true }
 *               menu_pmt:
 *                 type: array
 *                 description: Opsional, langsung isi menu PMT saat membuat jadwal
 *                 items:
 *                   type: object
 *                   properties:
 *                     nama_menu:  { type: string }
 *                     deskripsi:  { type: string }
 *     responses:
 *       201: { description: 'Jadwal berhasil dibuat' }
 *       400: { description: 'Tanggal, jam, lokasi, dan jenis kegiatan wajib diisi' }
 */
router.get ('/jadwal', allAuth, jadwalCtrl.getAll);
router.post('/jadwal', allAuth, rwKader, jadwalCtrl.create);

/**
 * @swagger
 * /jadwal/{id}:
 *   get:
 *     tags: [Jadwal]
 *     summary: Detail jadwal + menu PMT + statistik kehadiran
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Detail jadwal' }
 *       404: { description: 'Jadwal tidak ditemukan' }
 *   put:
 *     tags: [Jadwal]
 *     summary: Perbarui jadwal — Kader/RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               tanggal:        { type: string, format: date }
 *               jam:            { type: string }
 *               lokasi:         { type: string }
 *               jenis_kegiatan: { type: string, enum: [posyandu, posbindu] }
 *               keterangan:     { type: string }
 *     responses:
 *       200: { description: 'Jadwal diperbarui' }
 *       404: { description: 'Jadwal tidak ditemukan' }
 *   delete:
 *     tags: [Jadwal]
 *     summary: Hapus jadwal — khusus RW (tidak bisa jika sudah ada kunjungan)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Jadwal berhasil dihapus' }
 *       404: { description: 'Jadwal tidak ditemukan' }
 *       409: { description: 'Tidak dapat menghapus jadwal yang sudah memiliki kunjungan' }
 */
router.get   ('/jadwal/:id', allAuth,           jadwalCtrl.getById);
router.put   ('/jadwal/:id', allAuth, rwKader,  jadwalCtrl.update);
router.delete('/jadwal/:id', allAuth, rwOnly,   jadwalCtrl.delete);

/* ══════════════════════════════════════════════════════════════
   MENU PMT
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /jadwal/{jadwal_id}/menu:
 *   post:
 *     tags: [Menu PMT]
 *     summary: Tambah menu PMT pada suatu jadwal — Kader/RW
 *     parameters:
 *       - in: path
 *         name: jadwal_id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nama_menu]
 *             properties:
 *               nama_menu: { type: string, example: 'Bubur kacang hijau' }
 *               deskripsi: { type: string, nullable: true }
 *     responses:
 *       201: { description: 'Menu PMT ditambahkan' }
 *       404: { description: 'Jadwal tidak ditemukan' }
 */
router.post('/jadwal/:jadwal_id/menu', allAuth, rwKader, jadwalCtrl.addMenu);

/**
 * @swagger
 * /jadwal/menu/{menu_id}:
 *   delete:
 *     tags: [Menu PMT]
 *     summary: Hapus menu PMT — Kader/RW
 *     parameters:
 *       - in: path
 *         name: menu_id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Menu PMT dihapus' }
 *       404: { description: 'Menu tidak ditemukan' }
 */
router.delete('/jadwal/menu/:menu_id', allAuth, rwKader, jadwalCtrl.deleteMenu);

/* ══════════════════════════════════════════════════════════════
   KUNJUNGAN (Meja 1 & 4)
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /kunjungan:
 *   get:
 *     tags: [Kunjungan]
 *     summary: Daftar kunjungan (Warga hanya melihat miliknya sendiri)
 *     parameters:
 *       - in: query
 *         name: jadwal_id
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: warga_id
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Daftar kunjungan (paginated), termasuk status pemeriksaan & PMT
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: string, example: success }
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Kunjungan' }
 *                 pagination: { $ref: '#/components/schemas/Pagination' }
 */
router.get('/kunjungan', allAuth, kunjunganCtrl.getAll);

/**
 * @swagger
 * /kunjungan/hari-ini:
 *   get:
 *     tags: [Kunjungan]
 *     summary: Status Meja 1-4 untuk seluruh warga yang check-in pada suatu jadwal — Kader/RW
 *     parameters:
 *       - in: query
 *         name: jadwal_id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200: { description: 'Ringkasan + daftar progres meja 1-4 per warga' }
 *       400: { description: 'jadwal_id wajib diisi' }
 */
router.get('/kunjungan/hari-ini', allAuth, rwKader, kunjunganCtrl.statusHariIni);

/**
 * @swagger
 * /kunjungan/daftar:
 *   post:
 *     tags: [Kunjungan]
 *     summary: Pendaftaran warga (lansia/balita) ke suatu jadwal — Warga (mandiri) / Kader/RW
 *     description: >
 *       Langkah pertama alur baru: warga mendaftar lebih dulu ke jadwal
 *       yang tersedia (status 'terdaftar'). Belum menandai warga hadir —
 *       kader yang akan meng-check-in warga tsb saat sudah berada di
 *       lokasi lewat POST /kunjungan/checkin atau PATCH /kunjungan/{id}/checkin.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [warga_id, jadwal_id]
 *             properties:
 *               warga_id:  { type: string, format: uuid }
 *               jadwal_id: { type: string, format: uuid }
 *     responses:
 *       201: { description: 'Pendaftaran berhasil' }
 *       400: { description: 'Data tidak lengkap, atau jadwal sudah lewat' }
 *       403: { description: 'Warga mencoba mendaftarkan data warga milik akun lain' }
 *       404: { description: 'Data warga atau jadwal tidak ditemukan' }
 *       409: { description: 'Warga sudah terdaftar/checkin pada jadwal ini' }
 */
router.post('/kunjungan/daftar', allAuth, kunjunganCtrl.daftar);

/**
 * @swagger
 * /kunjungan/checkin:
 *   post:
 *     tags: [Kunjungan]
 *     summary: Check-in kehadiran warga pada suatu jadwal (Meja 1) — Kader/RW
 *     description: >
 *       Kalau warga sebelumnya sudah mendaftar (POST /kunjungan/daftar),
 *       endpoint ini akan mengonfirmasi baris pendaftaran yang sama
 *       menjadi 'hadir'. Kalau warga belum pernah mendaftar (walk-in),
 *       baris kunjungan baru langsung dibuat berstatus 'hadir'.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [warga_id, jadwal_id]
 *             properties:
 *               warga_id:  { type: string, format: uuid }
 *               jadwal_id: { type: string, format: uuid }
 *     responses:
 *       201: { description: 'Check-in berhasil' }
 *       400: { description: 'warga_id dan jadwal_id wajib diisi' }
 *       404: { description: 'Data warga atau jadwal tidak ditemukan' }
 *       409: { description: 'Warga sudah check-in pada jadwal ini' }
 */
router.post('/kunjungan/checkin', allAuth, rwKader, kunjunganCtrl.checkin);

/**
 * @swagger
 * /kunjungan/{id}/checkin:
 *   patch:
 *     tags: [Kunjungan]
 *     summary: Konfirmasi kehadiran (check-in) untuk satu pendaftaran tertentu — Kader/RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *         description: ID kunjungan/pendaftaran
 *     responses:
 *       200: { description: 'Check-in berhasil' }
 *       400: { description: 'Warga sudah check-in sebelumnya' }
 *       404: { description: 'Data pendaftaran tidak ditemukan' }
 */
router.patch('/kunjungan/:id/checkin', allAuth, rwKader, kunjunganCtrl.checkinById);

/**
 * @swagger
 * /kunjungan/{id}/batal:
 *   patch:
 *     tags: [Kunjungan]
 *     summary: Batalkan pendaftaran (sebelum check-in) — Warga (miliknya sendiri) / Kader/RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *         description: ID kunjungan/pendaftaran
 *     responses:
 *       200: { description: 'Pendaftaran dibatalkan' }
 *       400: { description: 'Tidak dapat membatalkan, warga sudah check-in' }
 *       403: { description: 'Bukan pendaftaran milik akun ini' }
 *       404: { description: 'Data pendaftaran tidak ditemukan' }
 */
router.patch('/kunjungan/:id/batal', allAuth, kunjunganCtrl.batalkan);

/**
 * @swagger
 * /kunjungan/{id}/pmt:
 *   patch:
 *     tags: [Kunjungan]
 *     summary: Konfirmasi PMT sudah diterima (Meja 4) — Kader/RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *         description: ID kunjungan
 *     responses:
 *       200: { description: 'PMT berhasil dikonfirmasi' }
 *       400: { description: 'PMT sudah dikonfirmasi sebelumnya' }
 *       404: { description: 'Data kunjungan tidak ditemukan' }
 */
router.patch('/kunjungan/:id/pmt', allAuth, rwKader, kunjunganCtrl.konfirmasiPMT);

/* ══════════════════════════════════════════════════════════════
   PEMERIKSAAN BALITA (Meja 2-3)
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /pemeriksaan/balita:
 *   post:
 *     tags: [Pemeriksaan]
 *     summary: Catat hasil pemeriksaan balita (BB/TB, status gizi dihitung otomatis) — Kader/RW
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [kunjungan_id, berat_badan_kg]
 *             properties:
 *               kunjungan_id:      { type: string, format: uuid }
 *               berat_badan_kg:    { type: number, example: 11.2 }
 *               tinggi_badan_cm:   { type: number, nullable: true, example: 85.5 }
 *               lingkar_kepala_cm: { type: number, nullable: true }
 *               vitamin_a:         { type: boolean, default: false }
 *               jenis_imunisasi:   { type: string, nullable: true }
 *     responses:
 *       201: { description: 'Pemeriksaan balita berhasil disimpan, termasuk analisis status gizi' }
 *       400: { description: 'Kategori warga bukan balita' }
 *       404: { description: 'Kunjungan tidak ditemukan' }
 *       409: { description: 'Pemeriksaan balita untuk kunjungan ini sudah ada' }
 */
router.post('/pemeriksaan/balita', allAuth, rwKader, pemeriksaanCtrl.createBalita);

/**
 * @swagger
 * /pemeriksaan/balita/{id}:
 *   put:
 *     tags: [Pemeriksaan]
 *     summary: Perbarui hasil pemeriksaan balita (status gizi dihitung ulang) — Kader/RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PemeriksaanBalita' }
 *     responses:
 *       200: { description: 'Pemeriksaan diperbarui' }
 *       404: { description: 'Data pemeriksaan tidak ditemukan' }
 */
router.put('/pemeriksaan/balita/:id', allAuth, rwKader, pemeriksaanCtrl.updateBalita);

/* ══════════════════════════════════════════════════════════════
   PEMERIKSAAN POSBINDU (Meja 2-3)
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /pemeriksaan/posbindu:
 *   post:
 *     tags: [Pemeriksaan]
 *     summary: Catat hasil pemeriksaan lansia/posbindu (status tensi & status gizi/IMT dihitung otomatis) — Kader/RW
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [kunjungan_id, berat_badan_kg, tinggi_badan_cm, tensi_sistol, tensi_diastol]
 *             properties:
 *               kunjungan_id:       { type: string, format: uuid }
 *               berat_badan_kg:     { type: number }
 *               tinggi_badan_cm:    { type: number, description: 'Wajib diisi — dipakai untuk hitung IMT/status gizi' }
 *               tensi_sistol:       { type: integer, example: 120 }
 *               tensi_diastol:      { type: integer, example: 80 }
 *               keluhan:            { type: string, nullable: true }
 *               faktor_risiko_ptm:  { type: string, nullable: true }
 *     responses:
 *       201: { description: 'Pemeriksaan posbindu berhasil disimpan, termasuk analisis status tensi & status gizi (IMT)' }
 *       400: { description: 'Kategori warga bukan lansia/posbindu, atau tinggi badan belum diisi' }
 *       404: { description: 'Kunjungan tidak ditemukan' }
 *       409: { description: 'Pemeriksaan posbindu untuk kunjungan ini sudah ada' }
 */
router.post('/pemeriksaan/posbindu', allAuth, rwKader, pemeriksaanCtrl.createPosbindu);

/**
 * @swagger
 * /pemeriksaan/posbindu/{id}:
 *   put:
 *     tags: [Pemeriksaan]
 *     summary: Perbarui hasil pemeriksaan posbindu (status tensi & status gizi dihitung ulang) — Kader/RW
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/PemeriksaanPosbindu' }
 *     responses:
 *       200: { description: 'Pemeriksaan posbindu diperbarui' }
 *       404: { description: 'Data pemeriksaan tidak ditemukan' }
 */
router.put('/pemeriksaan/posbindu/:id', allAuth, rwKader, pemeriksaanCtrl.updatePosbindu);

/* ══════════════════════════════════════════════════════════════
   DASHBOARD & LAPORAN
   ══════════════════════════════════════════════════════════════ */

/**
 * @swagger
 * /dashboard:
 *   get:
 *     tags: [Dashboard & Laporan]
 *     summary: Statistik ringkas + rekap bulan berjalan + jadwal mendatang — Kader/RW
 *     responses:
 *       200: { description: 'Data statistik dashboard' }
 */
router.get('/dashboard', allAuth, rwKader, jadwalCtrl.dashboard);

/**
 * @swagger
 * /laporan/bulanan:
 *   get:
 *     tags: [Dashboard & Laporan]
 *     summary: Laporan rekap bulanan (dari VIEW v_rekap_bulanan) + detail stunting/hipertensi — Kader/RW
 *     parameters:
 *       - in: query
 *         name: bulan
 *         required: true
 *         schema: { type: integer, minimum: 1, maximum: 12 }
 *       - in: query
 *         name: tahun
 *         required: true
 *         schema: { type: integer }
 *     responses:
 *       200: { description: 'Rekap + detail balita stunting & lansia hipertensi pada periode tsb' }
 *       400: { description: 'bulan dan tahun wajib diisi' }
 */
router.get('/laporan/bulanan', allAuth, rwKader, jadwalCtrl.laporanBulanan);

/**
 * @swagger
 * /laporan/export/excel:
 *   get:
 *     tags: [Dashboard & Laporan]
 *     summary: Export rekap bulanan ke file .xlsx (langsung dari VIEW v_rekap_bulanan) — Kader/RW
 *     parameters:
 *       - in: query
 *         name: tahun
 *         schema: { type: integer }
 *         description: Opsional. Tanpa parameter ini, seluruh data di view (semua bulan) akan diexport.
 *     responses:
 *       200:
 *         description: File Excel (.xlsx)
 *         content:
 *           application/vnd.openxmlformats-officedocument.spreadsheetml.sheet:
 *             schema: { type: string, format: binary }
 */
router.get('/laporan/export/excel', allAuth, rwKader, jadwalCtrl.exportExcel);

module.exports = router;