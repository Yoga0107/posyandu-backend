const db   = require('../utils/db');
const res_ = require('../utils/response');
const { hitungStatusGizi, hitungStatusTensi, hitungStatusGiziDewasa } = require('../utils/statusGizi');

// ─── PEMERIKSAAN BALITA ──────────────────────────────────────────────────────

/** POST /api/pemeriksaan/balita — Kader: catat hasil ukur balita (Meja 2-3) */
exports.createBalita = async (req, res, next) => {
  try {
    const { kunjungan_id, berat_badan_kg, tinggi_badan_cm, lingkar_kepala_cm, vitamin_a, jenis_imunisasi } = req.body;

    const kunjungan = await db('kunjungan as k')
      .join('warga as w', 'k.warga_id', 'w.id')
      .select('k.*', 'w.tanggal_lahir', 'w.jenis_kelamin', 'w.kategori')
      .where('k.id', kunjungan_id).first();

    if (!kunjungan) return res_.notFound(res, 'Kunjungan tidak ditemukan');
    if (kunjungan.kategori !== 'balita') return res_.error(res, 'Warga ini bukan kategori balita', 400);
    if (kunjungan.status_kehadiran !== 'hadir') {
      return res_.error(res, 'Warga belum check-in (Meja 1), belum bisa diperiksa', 400);
    }

    // Cek sudah diperiksa
    const exists = await db('pemeriksaan_balita').where({ kunjungan_id }).first();
    if (exists) return res_.error(res, 'Pemeriksaan balita untuk kunjungan ini sudah ada', 409);

    // Hitung status gizi otomatis
    const hasilGizi = hitungStatusGizi(
      kunjungan.tanggal_lahir,
      kunjungan.jenis_kelamin,
      parseFloat(berat_badan_kg),
      tinggi_badan_cm ? parseFloat(tinggi_badan_cm) : null
    );

    const [pemeriksaan] = await db('pemeriksaan_balita').insert({
      kunjungan_id,
      berat_badan_kg: parseFloat(berat_badan_kg),
      tinggi_badan_cm: tinggi_badan_cm ? parseFloat(tinggi_badan_cm) : null,
      lingkar_kepala_cm: lingkar_kepala_cm ? parseFloat(lingkar_kepala_cm) : null,
      vitamin_a: vitamin_a || false,
      jenis_imunisasi: jenis_imunisasi || null,
      status_gizi: hasilGizi.statusGizi,
      dicatat_oleh: req.user.id,
    }).returning('*');

    return res_.created(res, {
      pemeriksaan,
      analisis: {
        umurBulan: hasilGizi.umurBulan,
        zScoreBBU: hasilGizi.zScoreBBU,
        zScoreTBU: hasilGizi.zScoreTBU,
        statusGizi: hasilGizi.statusGizi,
        label: hasilGizi.labelStatus,
      },
    }, 'Pemeriksaan balita berhasil disimpan');
  } catch (e) { next(e); }
};

/** PUT /api/pemeriksaan/balita/:id */
exports.updateBalita = async (req, res, next) => {
  try {
    const pb = await db('pemeriksaan_balita').where({ id: req.params.id }).first();
    if (!pb) return res_.notFound(res, 'Data pemeriksaan tidak ditemukan');

    const kunjungan = await db('kunjungan as k')
      .join('warga as w', 'k.warga_id', 'w.id')
      .select('w.tanggal_lahir', 'w.jenis_kelamin')
      .where('k.id', pb.kunjungan_id).first();

    const bb = req.body.berat_badan_kg ? parseFloat(req.body.berat_badan_kg) : pb.berat_badan_kg;
    const tb = req.body.tinggi_badan_cm ? parseFloat(req.body.tinggi_badan_cm) : pb.tinggi_badan_cm;

    const hasilGizi = hitungStatusGizi(kunjungan.tanggal_lahir, kunjungan.jenis_kelamin, bb, tb);

    const [updated] = await db('pemeriksaan_balita')
      .where({ id: req.params.id })
      .update({ ...req.body, status_gizi: hasilGizi.statusGizi, updated_at: new Date() })
      .returning('*');

    return res_.success(res, { pemeriksaan: updated, analisis: hasilGizi }, 'Pemeriksaan diperbarui');
  } catch (e) { next(e); }
};

// ─── PEMERIKSAAN POSBINDU ────────────────────────────────────────────────────

/** POST /api/pemeriksaan/posbindu — Kader: catat hasil periksa lansia */
exports.createPosbindu = async (req, res, next) => {
  try {
    const { kunjungan_id, berat_badan_kg, tinggi_badan_cm, tensi_sistol, tensi_diastol, keluhan, faktor_risiko_ptm } = req.body;

    if (!tinggi_badan_cm) {
      return res_.error(res, 'Tinggi badan wajib diisi untuk menghitung status gizi (IMT)', 400);
    }

    const kunjungan = await db('kunjungan as k')
      .join('warga as w', 'k.warga_id', 'w.id')
      .select('k.*', 'w.kategori')
      .where('k.id', kunjungan_id).first();

    if (!kunjungan) return res_.notFound(res, 'Kunjungan tidak ditemukan');
    if (kunjungan.kategori !== 'lansia') return res_.error(res, 'Warga ini bukan kategori lansia/posbindu', 400);
    if (kunjungan.status_kehadiran !== 'hadir') {
      return res_.error(res, 'Warga belum check-in (Meja 1), belum bisa diperiksa', 400);
    }

    const exists = await db('pemeriksaan_posbindu').where({ kunjungan_id }).first();
    if (exists) return res_.error(res, 'Pemeriksaan posbindu untuk kunjungan ini sudah ada', 409);

    // Hitung status tensi & status gizi (IMT) otomatis — dua perhitungan
    // yang terpisah dan independen: tensi dari sistol/diastol, gizi dari
    // berat & tinggi badan (lihat catatan di utils/statusGizi.js).
    const hasilTensi = hitungStatusTensi(parseInt(tensi_sistol), parseInt(tensi_diastol));
    const hasilGizi  = hitungStatusGiziDewasa(parseFloat(berat_badan_kg), parseFloat(tinggi_badan_cm));

    const [pemeriksaan] = await db('pemeriksaan_posbindu').insert({
      kunjungan_id,
      berat_badan_kg: parseFloat(berat_badan_kg),
      tinggi_badan_cm: parseFloat(tinggi_badan_cm),
      tensi_sistol: parseInt(tensi_sistol),
      tensi_diastol: parseInt(tensi_diastol),
      keluhan: keluhan || null,
      faktor_risiko_ptm: faktor_risiko_ptm || null,
      status_tensi: hasilTensi.statusTensi,
      status_gizi: hasilGizi.statusGizi,
      dicatat_oleh: req.user.id,
    }).returning('*');

    return res_.created(res, {
      pemeriksaan,
      analisis: {
        statusTensi: hasilTensi.statusTensi,
        label: hasilTensi.label,
        imt: hasilGizi.imt,
        statusGizi: hasilGizi.statusGizi,
        labelGizi: hasilGizi.labelStatus,
      },
    }, 'Pemeriksaan posbindu berhasil disimpan');
  } catch (e) { next(e); }
};

/** PUT /api/pemeriksaan/posbindu/:id */
exports.updatePosbindu = async (req, res, next) => {
  try {
    const pp = await db('pemeriksaan_posbindu').where({ id: req.params.id }).first();
    if (!pp) return res_.notFound(res, 'Data pemeriksaan tidak ditemukan');

    const sistol  = req.body.tensi_sistol  ? parseInt(req.body.tensi_sistol)  : pp.tensi_sistol;
    const diastol = req.body.tensi_diastol ? parseInt(req.body.tensi_diastol) : pp.tensi_diastol;
    const hasilTensi = hitungStatusTensi(sistol, diastol);

    const berat  = req.body.berat_badan_kg   ? parseFloat(req.body.berat_badan_kg)   : pp.berat_badan_kg;
    const tinggi = req.body.tinggi_badan_cm  ? parseFloat(req.body.tinggi_badan_cm)  : pp.tinggi_badan_cm;
    const hasilGizi = tinggi ? hitungStatusGiziDewasa(berat, tinggi) : null;

    const [updated] = await db('pemeriksaan_posbindu')
      .where({ id: req.params.id })
      .update({
        ...req.body,
        status_tensi: hasilTensi.statusTensi,
        status_gizi: hasilGizi ? hasilGizi.statusGizi : pp.status_gizi,
        updated_at: new Date(),
      })
      .returning('*');

    return res_.success(res, {
      pemeriksaan: updated,
      analisis: { ...hasilTensi, imt: hasilGizi?.imt, statusGizi: hasilGizi?.statusGizi, labelGizi: hasilGizi?.labelStatus },
    }, 'Pemeriksaan posbindu diperbarui');
  } catch (e) { next(e); }
};
