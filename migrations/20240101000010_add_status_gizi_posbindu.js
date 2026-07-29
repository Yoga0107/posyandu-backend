/**
 * Migration 10: Status Gizi untuk Lansia (Posbindu)
 *
 * Selama ini `pemeriksaan_posbindu` cuma mencatat tensi (tekanan darah)
 * dan status_tensi — TIDAK ADA perhitungan status gizi sama sekali untuk
 * lansia, padahal berat badan sudah dicatat. Balita punya status_gizi
 * (dihitung dari z-score WHO berdasar umur), tapi lansia tidak punya
 * padanannya sama sekali.
 *
 * Untuk dewasa/lansia, status gizi yang tepat dihitung dari IMT (Indeks
 * Massa Tubuh) = berat(kg) / tinggi(m)^2 — BUKAN z-score seperti balita,
 * karena kurva pertumbuhan WHO untuk anak tidak berlaku untuk orang
 * dewasa. Supaya IMT bisa dihitung, kita butuh tinggi badan (yang
 * sebelumnya tidak pernah diminta/disimpan untuk pemeriksaan posbindu).
 */
exports.up = async function (knex) {
  await knex.schema.alterTable('pemeriksaan_posbindu', (table) => {
    table.decimal('tinggi_badan_cm', 5, 2).nullable()
      .comment('120-200 cm — dipakai untuk hitung IMT/status gizi lansia');
    table.string('status_gizi', 50).nullable()
      .comment('Status gizi dewasa berbasis IMT: kurus-berat / kurus-ringan / normal / gemuk-ringan / gemuk-berat');
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('pemeriksaan_posbindu', (table) => {
    table.dropColumn('status_gizi');
    table.dropColumn('tinggi_badan_cm');
  });
};
