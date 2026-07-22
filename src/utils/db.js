const { types } = require('pg');
const knex = require('knex');
const knexConfig = require('../../knexfile');

// FIX: kolom bertipe DATE (mis. jadwal.tanggal, warga.tanggal_lahir) secara
// default di-parse oleh driver `pg` menjadi objek JS Date pada UTC 00:00.
// Kalau nanti nilai itu diproses ulang pakai getter waktu-lokal (atau server
// dijalankan di timezone yang bukan UTC/WIB), tanggalnya bisa geser mundur/
// maju 1 hari dibanding yang sebenarnya diinput — persis gejala "tanggal
// yang tampil tidak sesuai input". Fix-nya: paksa `pg` mengembalikan kolom
// DATE sebagai string mentah 'YYYY-MM-DD' apa adanya, jadi tidak ada
// konversi timezone sama sekali di sepanjang alurnya (backend maupun saat
// di-parse lagi di Flutter).
// OID 1082 = tipe DATE di PostgreSQL.
types.setTypeParser(1082, (val) => val);

const env = process.env.NODE_ENV || 'development';
const db = knex(knexConfig[env]);

module.exports = db;