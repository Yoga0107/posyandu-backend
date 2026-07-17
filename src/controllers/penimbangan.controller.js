const db = require('../utils/db');
const response = require('../utils/response');
const { hitungStatusGizi, hitungIMT, hitungUmurBulan } = require('../utils/statusGizi');

/**
 * GET /api/penimbangan
 * Admin: semua | Warga: milik balitanya saja
 */
exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, balita_id, bulan, tahun } = req.query;
    const offset = (page - 1) * limit;

    let query = db('penimbangan as p')
      .join('balita as b', 'p.balita_id', 'b.id')
      .join('users as petugas', 'p.petugas_id', 'petugas.id')
      .select(
        'p.*',
        'b.nama as nama_balita',
        'b.jenis_kelamin',
        'b.tanggal_lahir',
        'petugas.name as nama_petugas'
      );

    if (req.user.role !== 'admin') {
      query = query.join('users as u', 'b.user_id', 'u.id').where('b.user_id', req.user.id);
    }

    if (balita_id) query = query.where('p.balita_id', balita_id);
    if (bulan)    query = query.whereRaw('EXTRACT(MONTH FROM p.tanggal_penimbangan) = ?', [bulan]);
    if (tahun)    query = query.whereRaw('EXTRACT(YEAR FROM p.tanggal_penimbangan) = ?', [tahun]);

    const [{ count }] = await query.clone().count('p.id as count');
    const data = await query.orderBy('p.tanggal_penimbangan', 'desc').limit(limit).offset(offset);

    return response.paginated(res, data, {
      total: parseInt(count),
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(count / limit),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/penimbangan/:id
 */
exports.getById = async (req, res, next) => {
  try {
    const data = await db('penimbangan as p')
      .join('balita as b', 'p.balita_id', 'b.id')
      .join('users as petugas', 'p.petugas_id', 'petugas.id')
      .select('p.*', 'b.nama as nama_balita', 'b.jenis_kelamin', 'b.tanggal_lahir', 'petugas.name as nama_petugas')
      .where('p.id', req.params.id)
      .first();

    if (!data) return response.notFound(res, 'Data penimbangan tidak ditemukan');

    if (req.user.role !== 'admin') {
      const balita = await db('balita').where({ id: data.balita_id, user_id: req.user.id }).first();
      if (!balita) return response.forbidden(res);
    }

    return response.success(res, data);
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/penimbangan  (admin only)
 * Rekam penimbangan baru + hitung status gizi otomatis
 */
exports.create = async (req, res, next) => {
  try {
    const {
      balita_id, tanggal_penimbangan, berat_badan, tinggi_badan,
      lingkar_kepala, lila, imunisasi, vitamin_a, obat_cacing,
      catatan, status_rekam,
    } = req.body;

    const balita = await db('balita').where({ id: balita_id, is_active: true }).first();
    if (!balita) return response.notFound(res, 'Data balita tidak ditemukan');

    // Cek duplikat penimbangan di bulan yang sama
    const tglPenimbangan = new Date(tanggal_penimbangan);
    const existing = await db('penimbangan')
      .where({ balita_id })
      .whereRaw('EXTRACT(MONTH FROM tanggal_penimbangan) = ? AND EXTRACT(YEAR FROM tanggal_penimbangan) = ?', [
        tglPenimbangan.getMonth() + 1,
        tglPenimbangan.getFullYear(),
      ])
      .first();

    if (existing) {
      return response.error(res, 'Penimbangan bulan ini sudah pernah direkam untuk balita ini', 409);
    }

    // Hitung status gizi
    const umurBulan = hitungUmurBulan(balita.tanggal_lahir);
    const statusGizi = hitungStatusGizi({
      tanggalLahir: balita.tanggal_lahir,
      jenisKelamin: balita.jenis_kelamin,
      beratBadan: berat_badan,
      tinggiBadan: tinggi_badan,
      lilaValue: lila,
    });

    const imt = hitungIMT(berat_badan, tinggi_badan);

    const [penimbangan] = await db('penimbangan').insert({
      balita_id,
      petugas_id: req.user.id,
      tanggal_penimbangan,
      umur_bulan: umurBulan,
      berat_badan,
      tinggi_badan,
      lingkar_kepala,
      lila,
      z_score_bbu: statusGizi.bbuZScore,
      z_score_tbu: statusGizi.tbuZScore,
      status_bbu: statusGizi.bbuStatus?.kategori,
      status_tbu: statusGizi.tbuStatus?.kategori,
      status_bbtb: statusGizi.bbtbStatus?.kategori,
      status_lila: statusGizi.lilaStatus?.kategori,
      kode_status: statusGizi.bbuStatus?.kode,
      imunisasi: imunisasi ? JSON.stringify(imunisasi) : null,
      vitamin_a: vitamin_a || false,
      obat_cacing: obat_cacing || false,
      catatan,
      status_rekam: status_rekam || 'normal',
    }).returning('*');

    // Kirim notifikasi jika status gizi buruk
    const warnaStatus = statusGizi.bbuStatus?.warna;
    if (warnaStatus === 'merah' || warnaStatus === 'merah_tua') {
      const orang_tua = await db('users').where({ id: balita.user_id }).first();
      if (orang_tua) {
        await db('notifikasi').insert({
          sender_id: req.user.id,
          recipient_id: orang_tua.id,
          judul: `⚠️ Perhatian Status Gizi ${balita.nama}`,
          pesan: `Hasil penimbangan ${balita.nama} menunjukkan status: ${statusGizi.bbuStatus.kategori}. Harap segera konsultasi dengan petugas kesehatan.`,
          tipe: 'gizi',
        });
      }
    }

    return response.created(res, {
      penimbangan,
      statusGizi,
      imt,
    }, 'Penimbangan berhasil direkam');
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/penimbangan/:id  (admin only)
 */
exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;
    const existing = await db('penimbangan').where({ id }).first();
    if (!existing) return response.notFound(res, 'Data penimbangan tidak ditemukan');

    const balita = await db('balita').where({ id: existing.balita_id }).first();
    const { berat_badan, tinggi_badan, lila } = req.body;

    // Recalculate status gizi jika pengukuran berubah
    let statusData = {};
    if (berat_badan || tinggi_badan || lila) {
      const statusGizi = hitungStatusGizi({
        tanggalLahir: balita.tanggal_lahir,
        jenisKelamin: balita.jenis_kelamin,
        beratBadan: berat_badan || existing.berat_badan,
        tinggiBadan: tinggi_badan || existing.tinggi_badan,
        lilaValue: lila || existing.lila,
      });
      statusData = {
        z_score_bbu: statusGizi.bbuZScore,
        z_score_tbu: statusGizi.tbuZScore,
        status_bbu: statusGizi.bbuStatus?.kategori,
        status_tbu: statusGizi.tbuStatus?.kategori,
        status_bbtb: statusGizi.bbtbStatus?.kategori,
        status_lila: statusGizi.lilaStatus?.kategori,
        kode_status: statusGizi.bbuStatus?.kode,
      };
    }

    const [updated] = await db('penimbangan')
      .where({ id })
      .update({ ...req.body, ...statusData, updated_at: new Date() })
      .returning('*');

    return response.success(res, { penimbangan: updated }, 'Data penimbangan berhasil diperbarui');
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/penimbangan/:id  (admin only)
 */
exports.delete = async (req, res, next) => {
  try {
    const existing = await db('penimbangan').where({ id: req.params.id }).first();
    if (!existing) return response.notFound(res, 'Data penimbangan tidak ditemukan');

    await db('penimbangan').where({ id: req.params.id }).del();
    return response.success(res, null, 'Data penimbangan berhasil dihapus');
  } catch (error) {
    next(error);
  }
};
