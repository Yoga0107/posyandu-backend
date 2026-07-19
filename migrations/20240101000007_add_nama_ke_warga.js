/**
 * Migration 7: Tambah kolom `nama` ke tabel warga
 *
 * Latar belakang: 1 akun warga (users) bisa mewakili LEBIH DARI SATU
 * balita/lansia (mis. orang tua dengan 2 anak balita, atau 1 akun yang
 * mendaftarkan beberapa anggota keluarga lansia). Sebelumnya tabel warga
 * tidak punya nama sendiri — UI memakai users.nama (nama akun) sehingga
 * semua balita/lansia di bawah akun yang sama tampil dengan nama yang
 * sama persis. Kolom `nama` ini menyimpan nama balita/lansia itu sendiri.
 *
 * Nullable supaya data lama yang sudah ada tidak gagal migrate; validasi
 * "wajib diisi" untuk data BARU dilakukan di warga.controller.js.
 */
exports.up = function (knex) {
  return knex.schema.alterTable('warga', (table) => {
    table.string('nama', 150).nullable()
      .comment('Nama balita/lansia yang bersangkutan (bukan nama akun warga)');
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('warga', (table) => {
    table.dropColumn('nama');
  });
};
