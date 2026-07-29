/**
 * Migration 8: Alur "Pendaftaran" sebelum "Check-in"
 *
 * Latar belakang: sebelumnya satu-satunya cara warga tercatat hadir di
 * suatu jadwal adalah kader langsung membuat baris `kunjungan` (Meja 1)
 * saat warga sudah berada di lokasi posyandu. Flow yang diinginkan
 * sekarang:
 *
 *   1) Warga (lansia/balita) MENDAFTAR lebih dulu ke salah satu jadwal
 *      yang tersedia, dengan mengisi formulir pendaftaran (data
 *      balita/lansia). Ini membuat baris `kunjungan` berstatus
 *      'terdaftar' — belum tentu warga tsb sudah datang.
 *   2) Kader baru men-CHECK-IN warga tsb saat warga benar-benar hadir
 *      di lokasi (mengubah status menjadi 'hadir').
 *
 * Supaya tidak perlu tabel baru (dan semua relasi/laporan yang sudah
 * memakai tabel `kunjungan` tetap jalan), kita perluas tabel yang sudah
 * ada:
 *   - status_kehadiran: 'terdaftar' | 'hadir' | 'batal'
 *       default 'hadir' supaya data lama (yang dibuat lewat check-in
 *       langsung oleh kader, sebelum migration ini ada) tetap konsisten.
 *   - waktu_daftar: kapan pendaftaran/check-in pertama kali dibuat.
 *   - didaftarkan_oleh: user yang MENDAFTARKAN (warga sendiri, atau
 *       kader jika mendaftarkan warga yang tidak pakai aplikasi).
 *   - dicatat_oleh & waktu_checkin jadi NULLABLE: saat status masih
 *       'terdaftar', kolom ini belum diisi (belum ada kader yang
 *       memproses check-in-nya).
 */
exports.up = async function (knex) {
  await knex.schema.raw(
    `CREATE TYPE status_kehadiran_enum AS ENUM ('terdaftar', 'hadir', 'batal')`
  );

  await knex.schema.alterTable('kunjungan', (table) => {
    table.specificType('status_kehadiran', 'status_kehadiran_enum')
      .notNullable().defaultTo('hadir')
      .comment('terdaftar = sudah daftar, belum checkin; hadir = sudah checkin kader; batal = dibatalkan');
    table.timestamp('waktu_daftar').notNullable().defaultTo(knex.fn.now());
    table.uuid('didaftarkan_oleh').nullable()
      .references('id').inTable('users').onDelete('SET NULL')
      .comment('User yang mendaftarkan (warga sendiri, atau kader untuk warga tanpa akun)');
  });

  // dicatat_oleh & waktu_checkin: belum terisi selama status masih
  // 'terdaftar', jadi tidak boleh lagi NOT NULL. Pakai raw ALTER COLUMN
  // supaya tidak menyentuh/mengulang definisi constraint FK yang sudah ada.
  await knex.schema.raw(`ALTER TABLE kunjungan ALTER COLUMN dicatat_oleh DROP NOT NULL`);
  await knex.schema.raw(`ALTER TABLE kunjungan ALTER COLUMN waktu_checkin DROP NOT NULL`);
};

exports.down = async function (knex) {
  await knex.schema.raw(`ALTER TABLE kunjungan ALTER COLUMN waktu_checkin SET NOT NULL`);
  await knex.schema.raw(`ALTER TABLE kunjungan ALTER COLUMN dicatat_oleh SET NOT NULL`);

  await knex.schema.alterTable('kunjungan', (table) => {
    table.dropColumn('didaftarkan_oleh');
    table.dropColumn('waktu_daftar');
    table.dropColumn('status_kehadiran');
  });

  await knex.schema.raw(`DROP TYPE IF EXISTS status_kehadiran_enum`);
};
