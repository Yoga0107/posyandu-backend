/**
 * Migration 2: Tabel warga
 * Menyimpan data anggota posyandu (balita & lansia/posbindu)
 * Sesuai ERD Ryan: warga terhubung ke users (user_id), bisa diverifikasi oleh kader/RW
 */
exports.up = function (knex) {
  return knex.schema
    .raw(`CREATE TYPE jenis_kelamin_enum AS ENUM ('L', 'P')`)
    .raw(`CREATE TYPE kategori_warga_enum AS ENUM ('balita', 'lansia')`)
    .createTable('warga', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('user_id').notNullable()
        .references('id').inTable('users').onDelete('CASCADE')
        .comment('Akun login orang tua / warga itu sendiri');
      table.string('nik', 20).notNullable().unique();
      table.text('alamat').nullable();
      table.date('tanggal_lahir').notNullable();
      table.specificType('jenis_kelamin', 'jenis_kelamin_enum').notNullable();
      table.specificType('kategori', 'kategori_warga_enum').notNullable().defaultTo('balita');
      table.string('nama_orang_tua', 150).nullable().comment('Untuk balita: nama orang tua/wali');
      // Verifikasi oleh kader/RW
      table.uuid('verified_by').nullable()
        .references('id').inTable('users').onDelete('SET NULL');
      table.timestamp('verified_at').nullable();
      table.timestamps(true, true);
    });
};

exports.down = function (knex) {
  return knex.schema
    .dropTableIfExists('warga')
    .raw(`DROP TYPE IF EXISTS kategori_warga_enum`)
    .raw(`DROP TYPE IF EXISTS jenis_kelamin_enum`);
};
