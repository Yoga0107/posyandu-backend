/**
 * Migration 3: jadwal_kegiatan & menu_pmt
 * Sesuai ERD Ryan
 */
exports.up = async function (knex) {
  await knex.schema
    .raw(`CREATE TYPE jenis_kegiatan_enum AS ENUM ('posyandu', 'posbindu')`)
    .createTable('jadwal_kegiatan', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.date('tanggal').notNullable();
      table.time('jam').notNullable();
      table.string('lokasi', 200).notNullable().defaultTo('Posyandu Bunga Melur');
      table.specificType('jenis_kegiatan', 'jenis_kegiatan_enum').notNullable().defaultTo('posyandu');
      table.text('keterangan').nullable();
      table.uuid('dibuat_oleh').notNullable()
        .references('id').inTable('users').onDelete('RESTRICT');
      table.timestamps(true, true);
    });

  await knex.schema.createTable('menu_pmt', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('jadwal_id').notNullable()
      .references('id').inTable('jadwal_kegiatan').onDelete('CASCADE');
    table.string('nama_menu', 150).notNullable();
    table.text('deskripsi').nullable();
    table.timestamps(true, true);
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('menu_pmt');
  await knex.schema.dropTableIfExists('jadwal_kegiatan');
  await knex.schema.raw(`DROP TYPE IF EXISTS jenis_kegiatan_enum`);
};
