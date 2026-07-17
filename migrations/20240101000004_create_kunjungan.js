/**
 * Migration 4: Tabel kunjungan
 * Merekam check-in warga per jadwal kegiatan
 * status_pmt: apakah sudah menerima PMT
 * Sesuai ERD Ryan
 */
exports.up = function (knex) {
  return knex.schema
    .raw(`CREATE TYPE status_pmt_enum AS ENUM ('belum', 'sudah')`)
    .createTable('kunjungan', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.uuid('warga_id').notNullable()
        .references('id').inTable('warga').onDelete('CASCADE');
      table.uuid('jadwal_id').notNullable()
        .references('id').inTable('jadwal_kegiatan').onDelete('CASCADE');
      table.uuid('dicatat_oleh').notNullable()
        .references('id').inTable('users').onDelete('RESTRICT')
        .comment('Kader yang melakukan check-in');
      table.timestamp('waktu_checkin').notNullable().defaultTo(knex.fn.now());
      table.specificType('status_pmt', 'status_pmt_enum').notNullable().defaultTo('belum');
      table.timestamp('waktu_pmt').nullable().comment('Waktu saat PMT diberikan');
      table.timestamps(true, true);

      // Satu warga hanya bisa check-in 1x per jadwal
      table.unique(['warga_id', 'jadwal_id']);
    });
};

exports.down = function (knex) {
  return knex.schema
    .dropTableIfExists('kunjungan')
    .raw(`DROP TYPE IF EXISTS status_pmt_enum`);
};
