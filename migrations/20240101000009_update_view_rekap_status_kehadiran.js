/**
 * Migration 9: Update VIEW v_rekap_bulanan supaya sadar akan
 * status_kehadiran ('terdaftar' | 'hadir' | 'batal') yang ditambahkan di
 * migration 8.
 *
 * Sebelum migration 8, setiap baris `kunjungan` sudah pasti berarti warga
 * benar-benar hadir. Sekarang baris `kunjungan` bisa juga berarti "baru
 * mendaftar, belum tentu datang" (status 'terdaftar') atau "dibatalkan"
 * (status 'batal'). View rekap bulanan untuk laporan resmi (termasuk
 * export Excel) harus tetap menghitung KEHADIRAN SESUNGGUHNYA saja, jadi
 * join ke `kunjungan` di-filter hanya baris berstatus 'hadir'.
 */
exports.up = function (knex) {
  return knex.schema.raw(`
    CREATE OR REPLACE VIEW v_rekap_bulanan AS
    SELECT
      DATE_TRUNC('month', j.tanggal)::date                          AS bulan,
      j.jenis_kegiatan,
      COUNT(DISTINCT k.id)                                          AS total_hadir,
      COUNT(DISTINCT CASE WHEN k.status_pmt = 'sudah' THEN k.id END) AS total_terima_pmt,

      -- Statistik balita
      COUNT(DISTINCT pb.id)                                         AS total_diperiksa_balita,
      COUNT(DISTINCT CASE WHEN pb.status_gizi = 'stunting'     THEN pb.id END) AS balita_stunting,
      COUNT(DISTINCT CASE WHEN pb.status_gizi = 'normal'       THEN pb.id END) AS balita_normal,
      COUNT(DISTINCT CASE WHEN pb.status_gizi = 'underweight'  THEN pb.id END) AS balita_underweight,
      COUNT(DISTINCT CASE WHEN pb.vitamin_a = TRUE             THEN pb.id END) AS balita_vitamin_a,

      -- Statistik lansia (posbindu)
      COUNT(DISTINCT pp.id)                                         AS total_diperiksa_lansia,
      COUNT(DISTINCT CASE WHEN pp.status_tensi LIKE 'hipertensi%'  THEN pp.id END) AS lansia_hipertensi,
      COUNT(DISTINCT CASE WHEN pp.status_tensi = 'normal'          THEN pp.id END) AS lansia_normal_tensi,

      ROUND(AVG(pb.berat_badan_kg)::numeric, 2)                   AS rata_berat_balita,
      ROUND(AVG(pb.tinggi_badan_cm)::numeric, 2)                  AS rata_tinggi_balita,
      ROUND(AVG(pp.tensi_sistol)::numeric, 1)                     AS rata_sistol,
      ROUND(AVG(pp.tensi_diastol)::numeric, 1)                    AS rata_diastol

    FROM jadwal_kegiatan j
    LEFT JOIN kunjungan k
      ON k.jadwal_id = j.id AND k.status_kehadiran = 'hadir'
    LEFT JOIN pemeriksaan_balita pb   ON pb.kunjungan_id = k.id
    LEFT JOIN pemeriksaan_posbindu pp ON pp.kunjungan_id = k.id
    GROUP BY DATE_TRUNC('month', j.tanggal), j.jenis_kegiatan
    ORDER BY bulan DESC;
  `);
};

exports.down = function (knex) {
  // Kembalikan ke definisi migration 6 (tanpa filter status_kehadiran)
  return knex.schema.raw(`
    CREATE OR REPLACE VIEW v_rekap_bulanan AS
    SELECT
      DATE_TRUNC('month', j.tanggal)::date                          AS bulan,
      j.jenis_kegiatan,
      COUNT(DISTINCT k.id)                                          AS total_hadir,
      COUNT(DISTINCT CASE WHEN k.status_pmt = 'sudah' THEN k.id END) AS total_terima_pmt,
      COUNT(DISTINCT pb.id)                                         AS total_diperiksa_balita,
      COUNT(DISTINCT CASE WHEN pb.status_gizi = 'stunting'     THEN pb.id END) AS balita_stunting,
      COUNT(DISTINCT CASE WHEN pb.status_gizi = 'normal'       THEN pb.id END) AS balita_normal,
      COUNT(DISTINCT CASE WHEN pb.status_gizi = 'underweight'  THEN pb.id END) AS balita_underweight,
      COUNT(DISTINCT CASE WHEN pb.vitamin_a = TRUE             THEN pb.id END) AS balita_vitamin_a,
      COUNT(DISTINCT pp.id)                                         AS total_diperiksa_lansia,
      COUNT(DISTINCT CASE WHEN pp.status_tensi LIKE 'hipertensi%'  THEN pp.id END) AS lansia_hipertensi,
      COUNT(DISTINCT CASE WHEN pp.status_tensi = 'normal'          THEN pp.id END) AS lansia_normal_tensi,
      ROUND(AVG(pb.berat_badan_kg)::numeric, 2)                   AS rata_berat_balita,
      ROUND(AVG(pb.tinggi_badan_cm)::numeric, 2)                  AS rata_tinggi_balita,
      ROUND(AVG(pp.tensi_sistol)::numeric, 1)                     AS rata_sistol,
      ROUND(AVG(pp.tensi_diastol)::numeric, 1)                    AS rata_diastol
    FROM jadwal_kegiatan j
    LEFT JOIN kunjungan k             ON k.jadwal_id = j.id
    LEFT JOIN pemeriksaan_balita pb   ON pb.kunjungan_id = k.id
    LEFT JOIN pemeriksaan_posbindu pp ON pp.kunjungan_id = k.id
    GROUP BY DATE_TRUNC('month', j.tanggal), j.jenis_kegiatan
    ORDER BY bulan DESC;
  `);
};
