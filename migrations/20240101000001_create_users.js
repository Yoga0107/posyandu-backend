/**
 * Migration 1: Tabel users
 * Role: rw (admin RW), kader (petugas posyandu), warga (orang tua/lansia)
 * Sesuai ERD Ryan
 */
exports.up = function (knex) {
  return knex.schema
    .raw(`CREATE TYPE role_pengguna AS ENUM ('rw', 'kader', 'warga')`)
    .createTable('users', (table) => {
      table.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
      table.string('nama', 150).notNullable();
      table.string('email', 150).unique().nullable();
      table.string('no_hp', 20).unique().notNullable();
      table.text('password_hash').notNullable();
      table.specificType('role', 'role_pengguna').notNullable().defaultTo('warga');
      table.boolean('is_active').notNullable().defaultTo(true);
      table.string('refresh_token', 512).nullable();
      table.timestamp('last_login').nullable();
      table.timestamps(true, true);
    });
};

exports.down = function (knex) {
  return knex.schema
    .dropTableIfExists('users')
    .raw(`DROP TYPE IF EXISTS role_pengguna`);
};
