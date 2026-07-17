/**
 * Migration 5: pemeriksaan_balita & pemeriksaan_posbindu
 * Sesuai ERD Ryan - field by field
 */
exports.up = async function (knex) {
  // Pemeriksaan Balita (Posyandu)
  await knex.schema.createTable('pemeriksaan_balita', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('kunjungan_id').notNullable().unique()
      .references('id').inTable('kunjungan').onDelete('CASCADE')
      .comment('1 kunjungan = 1 pemeriksaan balita');
    // Pengukuran
    table.decimal('berat_badan_kg', 5, 2).notNullable().comment('0-30 kg');
    table.decimal('tinggi_badan_cm', 5, 2).notNullable().comment('30-130 cm');
    table.decimal('lingkar_kepala_cm', 5, 2).nullable().comment('25-60 cm');
    // Intervensi
    table.boolean('vitamin_a').notNullable().defaultTo(false);
    table.string('jenis_imunisasi', 150).nullable().comment('CSV: DPT, Polio, dll');
    // Status gizi (dihitung server)
    table.string('status_gizi', 50).nullable()
      .comment('normal / stunting / underweight / overweight');
    // Petugas
    table.uuid('dicatat_oleh').notNullable()
      .references('id').inTable('users').onDelete('RESTRICT');
    table.timestamps(true, true);
  });

  // Pemeriksaan Posbindu (Lansia)
  await knex.schema.createTable('pemeriksaan_posbindu', (table) => {
    table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    table.uuid('kunjungan_id').notNullable().unique()
      .references('id').inTable('kunjungan').onDelete('CASCADE')
      .comment('1 kunjungan = 1 pemeriksaan posbindu');
    // Pengukuran
    table.decimal('berat_badan_kg', 5, 2).notNullable().comment('20-200 kg');
    table.integer('tensi_sistol').notNullable().comment('60-250');
    table.integer('tensi_diastol').notNullable().comment('40-150');
    table.text('keluhan').nullable();
    table.text('faktor_risiko_ptm').nullable().comment('CSV: diabetes, jantung, dll');
    // Status tensi (dihitung server)
    table.string('status_tensi', 50).nullable()
      .comment('normal / pra-hipertensi / hipertensi-1 / hipertensi-2');
    // Petugas
    table.uuid('dicatat_oleh').notNullable()
      .references('id').inTable('users').onDelete('RESTRICT');
    table.timestamps(true, true);
  });
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('pemeriksaan_posbindu');
  await knex.schema.dropTableIfExists('pemeriksaan_balita');
};
