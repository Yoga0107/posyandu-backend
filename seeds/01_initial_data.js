const bcrypt = require('bcryptjs');

exports.seed = async function (knex) {
  // Bersihkan data lama (urutan FK-safe)
  await knex('pemeriksaan_posbindu').del();
  await knex('pemeriksaan_balita').del();
  await knex('kunjungan').del();
  await knex('menu_pmt').del();
  await knex('jadwal_kegiatan').del();
  await knex('warga').del();
  await knex('users').del();

  const salt = await bcrypt.genSalt(10);
  const hashRW    = await bcrypt.hash('Admin@123', salt);
  const hashKader = await bcrypt.hash('Kader@123', salt);
  const hashWarga = await bcrypt.hash('Warga@123', salt);

  // ─── USERS ───
  const [rw] = await knex('users').insert({
    nama: 'Bapak RW 05',
    email: 'rw05@posyandu.com',
    no_hp: '081200000001',
    password_hash: hashRW,
    role: 'rw',
    is_active: true,
  }).returning('*');

  const [kader1] = await knex('users').insert({
    nama: 'Bu Aminah (Kader)',
    email: 'aminah@posyandu.com',
    no_hp: '081200000002',
    password_hash: hashKader,
    role: 'kader',
    is_active: true,
  }).returning('*');

  const [kader2] = await knex('users').insert({
    nama: 'Bu Sari (Kader)',
    no_hp: '081200000003',
    password_hash: hashKader,
    role: 'kader',
    is_active: true,
  }).returning('*');

  const [userWarga1] = await knex('users').insert({
    nama: 'Ibu Siti Nurhaliza',
    no_hp: '081200000010',
    password_hash: hashWarga,
    role: 'warga',
    is_active: true,
  }).returning('*');

  const [userWarga2] = await knex('users').insert({
    nama: 'Ibu Dewi Rahayu',
    no_hp: '081200000011',
    password_hash: hashWarga,
    role: 'warga',
    is_active: true,
  }).returning('*');

  const [userWarga3] = await knex('users').insert({
    nama: 'Pak Ahmad Fauzi',
    no_hp: '081200000012',
    password_hash: hashWarga,
    role: 'warga',
    is_active: true,
  }).returning('*');

  // ─── WARGA (profil anggota posyandu) ───
  const [balita1] = await knex('warga').insert({
    user_id: userWarga1.id,
    nama: 'Muhammad Fajar',
    nik: '3271010101210001',
    alamat: 'Jl. Melati No. 5 RT 02/RW 05',
    tanggal_lahir: '2022-03-10',
    jenis_kelamin: 'L',
    kategori: 'balita',
    nama_orang_tua: 'Siti Nurhaliza',
    verified_by: kader1.id,
    verified_at: new Date(),
  }).returning('*');

  const [balita2] = await knex('warga').insert({
    user_id: userWarga2.id,
    nama: 'Aisyah Putri',
    nik: '3271010101220002',
    alamat: 'Jl. Melati No. 7 RT 02/RW 05',
    tanggal_lahir: '2022-08-15',
    jenis_kelamin: 'P',
    kategori: 'balita',
    nama_orang_tua: 'Dewi Rahayu',
    verified_by: kader1.id,
    verified_at: new Date(),
  }).returning('*');

  const [lansia1] = await knex('warga').insert({
    user_id: userWarga3.id,
    nama: 'Bapak Slamet Riyadi',
    nik: '3271010101550003',
    alamat: 'Jl. Mawar No. 2 RT 01/RW 05',
    tanggal_lahir: '1958-06-20',
    jenis_kelamin: 'L',
    kategori: 'lansia',
    verified_by: kader2.id,
    verified_at: new Date(),
  }).returning('*');

  // ─── JADWAL KEGIATAN ───
  const [jadwalPosyandu] = await knex('jadwal_kegiatan').insert({
    tanggal: '2024-03-10',
    jam: '08:00:00',
    lokasi: 'Posyandu Bunga Melur RW 05',
    jenis_kegiatan: 'posyandu',
    keterangan: 'Posyandu rutin bulanan. Bawa buku KIA.',
    dibuat_oleh: kader1.id,
  }).returning('*');

  const [jadwalPosbindu] = await knex('jadwal_kegiatan').insert({
    tanggal: '2024-03-10',
    jam: '10:00:00',
    lokasi: 'Posyandu Bunga Melur RW 05',
    jenis_kegiatan: 'posbindu',
    keterangan: 'Pemeriksaan kesehatan lansia bulanan.',
    dibuat_oleh: kader1.id,
  }).returning('*');

  const [jadwalMendatang] = await knex('jadwal_kegiatan').insert({
    tanggal: '2024-04-14',
    jam: '08:00:00',
    lokasi: 'Posyandu Bunga Melur RW 05',
    jenis_kegiatan: 'posyandu',
    keterangan: 'Posyandu April — Pemberian Vitamin A.',
    dibuat_oleh: rw.id,
  }).returning('*');

  // ─── MENU PMT ───
  await knex('menu_pmt').insert([
    { jadwal_id: jadwalPosyandu.id, nama_menu: 'Bubur Kacang Hijau', deskripsi: 'Kaya protein nabati, baik untuk tumbuh kembang balita' },
    { jadwal_id: jadwalPosyandu.id, nama_menu: 'Biskuit Balita Fortifikasi', deskripsi: 'Mengandung zat besi dan vitamin A' },
    { jadwal_id: jadwalMendatang.id, nama_menu: 'Telur Rebus + Susu UHT', deskripsi: 'Paket protein hewani dan kalsium' },
  ]);

  // ─── KUNJUNGAN & PEMERIKSAAN ───
  const [kunjungan1] = await knex('kunjungan').insert({
    warga_id: balita1.id,
    jadwal_id: jadwalPosyandu.id,
    dicatat_oleh: kader1.id,
    waktu_checkin: new Date('2024-03-10T08:15:00'),
    status_pmt: 'sudah',
    waktu_pmt: new Date('2024-03-10T09:30:00'),
  }).returning('*');

  const [kunjungan2] = await knex('kunjungan').insert({
    warga_id: balita2.id,
    jadwal_id: jadwalPosyandu.id,
    dicatat_oleh: kader1.id,
    waktu_checkin: new Date('2024-03-10T08:30:00'),
    status_pmt: 'sudah',
    waktu_pmt: new Date('2024-03-10T09:45:00'),
  }).returning('*');

  const [kunjungan3] = await knex('kunjungan').insert({
    warga_id: lansia1.id,
    jadwal_id: jadwalPosbindu.id,
    dicatat_oleh: kader2.id,
    waktu_checkin: new Date('2024-03-10T10:10:00'),
    status_pmt: 'belum',
  }).returning('*');

  // ─── PEMERIKSAAN BALITA ───
  await knex('pemeriksaan_balita').insert([
    {
      kunjungan_id: kunjungan1.id,
      berat_badan_kg: 10.5,
      tinggi_badan_cm: 84.0,
      lingkar_kepala_cm: 47.5,
      vitamin_a: true,
      jenis_imunisasi: null,
      status_gizi: 'normal',
      dicatat_oleh: kader1.id,
    },
    {
      kunjungan_id: kunjungan2.id,
      berat_badan_kg: 8.2,
      tinggi_badan_cm: 76.0,
      lingkar_kepala_cm: 46.0,
      vitamin_a: true,
      jenis_imunisasi: 'DPT-HB-Hib 3',
      status_gizi: 'underweight',
      dicatat_oleh: kader1.id,
    },
  ]);

  // ─── PEMERIKSAAN POSBINDU ───
  await knex('pemeriksaan_posbindu').insert([
    {
      kunjungan_id: kunjungan3.id,
      berat_badan_kg: 68.5,
      tensi_sistol: 145,
      tensi_diastol: 92,
      keluhan: 'Kepala sering pusing',
      faktor_risiko_ptm: 'hipertensi',
      status_tensi: 'hipertensi-1',
      dicatat_oleh: kader2.id,
    },
  ]);

  console.log('\n✅  Seed data berhasil dimasukkan');
  console.log('─────────────────────────────────────────');
  console.log('👑 RW (Admin)  : 081200000001 / Admin@123');
  console.log('👩 Kader 1     : 081200000002 / Kader@123');
  console.log('👩 Kader 2     : 081200000003 / Kader@123');
  console.log('👤 Warga (Ibu) : 081200000010 / Warga@123');
  console.log('👤 Warga (Ibu) : 081200000011 / Warga@123');
  console.log('👤 Warga (Bpk) : 081200000012 / Warga@123');
};
