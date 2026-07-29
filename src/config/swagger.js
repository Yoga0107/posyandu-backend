/**
 * Konfigurasi Swagger (OpenAPI 3.0) untuk dokumentasi API POS Yandu.
 * Dokumentasi dibangun dari komentar JSDoc `@swagger` yang ditulis
 * langsung di atas setiap route pada `src/routes/index.routes.js`.
 *
 * Setelah server jalan, dokumentasi bisa dibuka di:
 *   http://localhost:3000/api-docs
 */
const swaggerJsdoc = require('swagger-jsdoc');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'POS Yandu API',
      version: '2.0.0',
      description:
        'Dokumentasi REST API untuk Aplikasi POS Yandu (Posyandu Balita & Posbindu Lansia). ' +
        'Semua endpoint (kecuali login/register) membutuhkan JWT Bearer Token yang didapat dari `POST /api/auth/login`.',
      contact: { name: 'POS Yandu Backend' },
    },
    servers: [
      { url: '/api', description: 'Base path API (relatif terhadap host tempat server ini di-deploy)' },
    ],
    tags: [
      { name: 'Auth', description: 'Login, registrasi mandiri warga, dan sesi akun' },
      { name: 'User Management', description: 'Kelola akun Kader & Warga (khusus RW)' },
      { name: 'Warga', description: 'Data balita & lansia' },
      { name: 'Jadwal', description: 'Jadwal kegiatan Posyandu/Posbindu' },
      { name: 'Menu PMT', description: 'Menu Pemberian Makanan Tambahan pada suatu jadwal' },
      { name: 'Kunjungan', description: 'Check-in kehadiran (Meja 1) & konfirmasi PMT (Meja 4)' },
      { name: 'Pemeriksaan', description: 'Pemeriksaan balita & posbindu (Meja 2-3)' },
      { name: 'Dashboard & Laporan', description: 'Statistik, rekap bulanan, dan export laporan' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Kirim token di header: `Authorization: Bearer <accessToken>`',
        },
      },
      schemas: {
        ApiResponse: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'success' },
            message: { type: 'string', example: 'Berhasil' },
            data: { type: 'object', nullable: true },
          },
        },
        ApiError: {
          type: 'object',
          properties: {
            status: { type: 'string', example: 'error' },
            message: { type: 'string', example: 'Terjadi kesalahan' },
          },
        },
        Pagination: {
          type: 'object',
          properties: {
            total: { type: 'integer', example: 42 },
            page: { type: 'integer', example: 1 },
            limit: { type: 'integer', example: 15 },
            totalPages: { type: 'integer', example: 3 },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            nama: { type: 'string', example: 'Budi Santoso' },
            email: { type: 'string', nullable: true, example: 'budi@example.com' },
            no_hp: { type: 'string', example: '081234567890' },
            role: { type: 'string', enum: ['rw', 'kader', 'warga'] },
            is_active: { type: 'boolean' },
            last_login: { type: 'string', format: 'date-time', nullable: true },
            created_at: { type: 'string', format: 'date-time' },
          },
        },
        Warga: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            user_id: { type: 'string', format: 'uuid' },
            nama: { type: 'string', example: 'Muhammad Fajar', description: 'Nama balita/lansia yang bersangkutan' },
            nik: { type: 'string', example: '3271010101210001' },
            alamat: { type: 'string', nullable: true },
            tanggal_lahir: { type: 'string', format: 'date' },
            jenis_kelamin: { type: 'string', enum: ['L', 'P'] },
            kategori: { type: 'string', enum: ['balita', 'lansia'] },
            nama_orang_tua: { type: 'string', nullable: true },
            nama_user: { type: 'string', nullable: true, description: 'Nama akun warga pemilik data ini' },
            verified_by: { type: 'string', format: 'uuid', nullable: true },
            verified_at: { type: 'string', format: 'date-time', nullable: true },
          },
        },
        Jadwal: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            tanggal: { type: 'string', format: 'date' },
            jam: { type: 'string', example: '08:00' },
            lokasi: { type: 'string', example: 'Balai RW 05' },
            jenis_kegiatan: { type: 'string', enum: ['posyandu', 'posbindu'] },
            keterangan: { type: 'string', nullable: true },
            dibuat_oleh: { type: 'string', format: 'uuid' },
          },
        },
        Kunjungan: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            jadwal_id: { type: 'string', format: 'uuid' },
            warga_id: { type: 'string', format: 'uuid' },
            status_pmt: { type: 'string', enum: ['belum', 'sudah'] },
          },
        },
        PemeriksaanBalita: {
          type: 'object',
          properties: {
            kunjungan_id: { type: 'string', format: 'uuid' },
            berat_badan_kg: { type: 'number', example: 11.2 },
            tinggi_badan_cm: { type: 'number', example: 85.5 },
            status_gizi: { type: 'string', enum: ['normal', 'underweight', 'stunting'] },
            vitamin_a: { type: 'boolean' },
          },
        },
        PemeriksaanPosbindu: {
          type: 'object',
          properties: {
            kunjungan_id: { type: 'string', format: 'uuid' },
            berat_badan_kg: { type: 'number', example: 62.5 },
            tinggi_badan_cm: { type: 'number', example: 158, description: 'Wajib diisi — dipakai untuk hitung IMT/status gizi' },
            tensi_sistol: { type: 'integer', example: 120 },
            tensi_diastol: { type: 'integer', example: 80 },
            status_tensi: { type: 'string', enum: ['normal', 'pra-hipertensi', 'hipertensi-1', 'hipertensi-2'] },
            status_gizi: { type: 'string', enum: ['kurus-berat', 'kurus-ringan', 'normal', 'gemuk-ringan', 'gemuk-berat'], description: 'Dihitung dari IMT, khusus dewasa/lansia (beda perhitungan dari status_gizi balita)' },
            keluhan: { type: 'string', nullable: true },
          },
        },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  // File yang dipindai untuk komentar @swagger
  apis: ['./src/routes/*.js'],
};

module.exports = swaggerJsdoc(options);