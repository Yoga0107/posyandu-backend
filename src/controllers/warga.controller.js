const db  = require('../utils/db');
const res_= require('../utils/response');

/** GET /api/warga — Kader & RW: semua; Warga: profil sendiri */
exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 15, search, kategori, verified } = req.query;
    const offset = (page - 1) * limit;

    // ─── Buat base filter (WHERE clauses) ───
    const buildFilters = (q) => {
      if (req.user.role === 'warga') q = q.where('w.user_id', req.user.id);
      if (kategori)  q = q.where('w.kategori', kategori);
      if (search)    q = q.where(function() {
        this.whereILike('w.nama', `%${search}%`)
          .orWhereILike('u.nama', `%${search}%`)
          .orWhere('w.nik', 'like', `%${search}%`);
      });
      if (verified !== undefined) {
        q = verified === 'true'
          ? q.whereNotNull('w.verified_by')
          : q.whereNull('w.verified_by');
      }
      return q;
    };

    // ─── Query COUNT — terpisah, tanpa SELECT * ───
    let countQ = db('warga as w')
      .join('users as u', 'w.user_id', 'u.id')
      .leftJoin('users as v', 'w.verified_by', 'v.id')
      .countDistinct('w.id as count');
    countQ = buildFilters(countQ);
    const [{ count }] = await countQ;

    // ─── Query DATA ───
    let dataQ = db('warga as w')
      .join('users as u', 'w.user_id', 'u.id')
      .leftJoin('users as v', 'w.verified_by', 'v.id')
      .select(
        'w.id', 'w.user_id', 'w.nik', 'w.alamat', 'w.nama',
        'w.tanggal_lahir', 'w.jenis_kelamin', 'w.kategori',
        'w.nama_orang_tua', 'w.verified_by', 'w.verified_at',
        'w.created_at', 'w.updated_at',
        'u.nama as nama_user', 'u.no_hp',
        'v.nama as nama_verifikator',
        db.raw(`DATE_PART('year', AGE(w.tanggal_lahir)) * 12 + DATE_PART('month', AGE(w.tanggal_lahir)) AS umur_bulan`),
        db.raw(`DATE_PART('year', AGE(w.tanggal_lahir)) AS umur_tahun`)
      );
    dataQ = buildFilters(dataQ);
    const data = await dataQ.orderBy('w.created_at', 'desc').limit(limit).offset(offset);

    return res_.paginated(res, data, {
      total: parseInt(count),
      page: +page,
      limit: +limit,
      totalPages: Math.ceil(parseInt(count) / limit),
    });
  } catch (e) { next(e); }
};

/** GET /api/warga/:id */
exports.getById = async (req, res, next) => {
  try {
    const warga = await db('warga as w')
      .join('users as u', 'w.user_id', 'u.id')
      .leftJoin('users as v', 'w.verified_by', 'v.id')
      .select('w.*', 'u.nama as nama_user', 'u.no_hp', 'v.nama as nama_verifikator',
        db.raw(`DATE_PART('year', AGE(w.tanggal_lahir)) * 12 + DATE_PART('month', AGE(w.tanggal_lahir)) AS umur_bulan`)
      )
      .where('w.id', req.params.id).first();

    if (!warga) return res_.notFound(res, 'Data warga tidak ditemukan');
    if (req.user.role === 'warga' && warga.user_id !== req.user.id) return res_.forbidden(res);

    // Riwayat kunjungan (exclude yang dibatalkan — bukan kunjungan sungguhan)
    const riwayat = await db('kunjungan as k')
      .join('jadwal_kegiatan as j', 'k.jadwal_id', 'j.id')
      .leftJoin('pemeriksaan_balita as pb', 'pb.kunjungan_id', 'k.id')
      .leftJoin('pemeriksaan_posbindu as pp', 'pp.kunjungan_id', 'k.id')
      .select('k.id', 'k.status_kehadiran', 'k.waktu_daftar', 'k.waktu_checkin', 'k.status_pmt',
        'j.tanggal', 'j.jenis_kegiatan',
        'pb.berat_badan_kg as bb', 'pb.tinggi_badan_cm as tb',
        db.raw('COALESCE(pb.status_gizi, pp.status_gizi) as status_gizi'),
        'pp.tensi_sistol', 'pp.tensi_diastol', 'pp.status_tensi')
      .where('k.warga_id', req.params.id)
      .whereNot('k.status_kehadiran', 'batal')
      .orderBy('j.tanggal', 'desc')
      .limit(20);

    return res_.success(res, { warga, riwayat });
  } catch (e) { next(e); }
};

/**
 * POST /api/warga — Warga: daftarkan diri/anak; Kader/RW: daftarkan untuk user tertentu
 *
 * Mendukung alur "pendaftaran ke jadwal" dalam satu langkah: kalau body
 * menyertakan `jadwal_id`, setelah data balita/lansia berhasil dibuat,
 * langsung dibuatkan juga baris pendaftaran (kunjungan berstatus
 * 'terdaftar') ke jadwal tsb — supaya warga tidak perlu isi formulir lalu
 * pindah layar lagi untuk mendaftar. Kader nanti yang meng-check-in warga
 * tsb saat benar-benar hadir di lokasi (lihat kunjungan.controller.js).
 */
exports.create = async (req, res, next) => {
  try {
    const { nama, nik, alamat, tanggal_lahir, jenis_kelamin, kategori, nama_orang_tua, user_id, jadwal_id } = req.body;

    // Wajib diisi: satu akun warga bisa mewakili lebih dari satu balita/lansia,
    // jadi setiap entri butuh nama sendiri (tidak boleh ikut nama akun).
    if (!nama || !nama.trim()) {
      return res_.error(res, 'Nama balita/lansia wajib diisi', 400);
    }

    const exists = await db('warga').where({ nik }).first();
    if (exists) return res_.error(res, 'NIK sudah terdaftar', 409);

    // Validasi jadwal lebih dulu (sebelum insert warga) supaya tidak ada
    // data warga yang terlanjur tersimpan kalau jadwal_id ternyata invalid.
    let jadwal = null;
    if (jadwal_id) {
      jadwal = await db('jadwal_kegiatan').where({ id: jadwal_id }).first();
      if (!jadwal) return res_.notFound(res, 'Jadwal tidak ditemukan');
      const sudahLewat = new Date(jadwal.tanggal) < new Date(new Date().toDateString());
      if (sudahLewat) return res_.error(res, 'Jadwal ini sudah lewat, tidak bisa didaftari', 400);
    }

    const owner = req.user.role === 'warga' ? req.user.id : (user_id || req.user.id);

    const [warga] = await db('warga').insert({
      user_id: owner, nama: nama.trim(), nik, alamat, tanggal_lahir, jenis_kelamin,
      kategori: kategori || 'balita', nama_orang_tua,
    }).returning('*');

    let pendaftaran = null;
    if (jadwal) {
      [pendaftaran] = await db('kunjungan').insert({
        warga_id: warga.id, jadwal_id: jadwal.id,
        status_kehadiran: 'terdaftar',
        waktu_daftar: new Date(),
        didaftarkan_oleh: req.user.id,
        dicatat_oleh: null,
        waktu_checkin: null,
        status_pmt: 'belum',
      }).returning('*');
    }

    return res_.created(res, { warga, pendaftaran },
      pendaftaran
        ? 'Data warga & pendaftaran ke jadwal berhasil disimpan'
        : 'Data warga berhasil didaftarkan');
  } catch (e) { next(e); }
};

/** PUT /api/warga/:id */
exports.update = async (req, res, next) => {
  try {
    const w = await db('warga').where({ id: req.params.id }).first();
    if (!w) return res_.notFound(res, 'Data warga tidak ditemukan');
    if (req.user.role === 'warga' && w.user_id !== req.user.id) return res_.forbidden(res);
    const allowed = ['nama', 'alamat', 'tanggal_lahir', 'jenis_kelamin', 'nama_orang_tua'];
    if (['kader','rw'].includes(req.user.role)) allowed.push('nik', 'kategori');
    const data = {};
    allowed.forEach(k => { if (req.body[k] !== undefined) data[k] = req.body[k]; });
    const [updated] = await db('warga').where({ id: req.params.id }).update({ ...data, updated_at: new Date() }).returning('*');
    return res_.success(res, { warga: updated }, 'Data warga diperbarui');
  } catch (e) { next(e); }
};

/** PATCH /api/warga/:id/verify — Kader/RW: verifikasi data warga */
exports.verify = async (req, res, next) => {
  try {
    const w = await db('warga').where({ id: req.params.id }).first();
    if (!w) return res_.notFound(res, 'Data warga tidak ditemukan');
    const [updated] = await db('warga').where({ id: req.params.id })
      .update({ verified_by: req.user.id, verified_at: new Date(), updated_at: new Date() })
      .returning('*');
    return res_.success(res, { warga: updated }, 'Data warga berhasil diverifikasi');
  } catch (e) { next(e); }
};

/** DELETE /api/warga/:id — RW: hapus data warga (cascade ke kunjungan & pemeriksaan) */
exports.remove = async (req, res, next) => {
  try {
    const w = await db('warga').where({ id: req.params.id }).first();
    if (!w) return res_.notFound(res, 'Data warga tidak ditemukan');
    await db('warga').where({ id: req.params.id }).del();
    return res_.success(res, null, 'Data warga berhasil dihapus');
  } catch (e) { next(e); }
};

/** GET /api/warga/:id/grafik — Data grafik tumbuh kembang / tensi */
exports.getGrafik = async (req, res, next) => {
  try {
    const w = await db('warga').where({ id: req.params.id }).first();
    if (!w) return res_.notFound(res, 'Data warga tidak ditemukan');
    if (req.user.role === 'warga' && w.user_id !== req.user.id) return res_.forbidden(res);

    if (w.kategori === 'balita') {
      const data = await db('pemeriksaan_balita as pb')
        .join('kunjungan as k', 'pb.kunjungan_id', 'k.id')
        .join('jadwal_kegiatan as j', 'k.jadwal_id', 'j.id')
        .where('k.warga_id', req.params.id)
        .select('j.tanggal', 'pb.berat_badan_kg', 'pb.tinggi_badan_cm', 'pb.status_gizi')
        .orderBy('j.tanggal', 'asc');
      return res_.success(res, { kategori: 'balita', grafik: data });
    } else {
      const data = await db('pemeriksaan_posbindu as pp')
        .join('kunjungan as k', 'pp.kunjungan_id', 'k.id')
        .join('jadwal_kegiatan as j', 'k.jadwal_id', 'j.id')
        .where('k.warga_id', req.params.id)
        .select('j.tanggal', 'pp.berat_badan_kg', 'pp.tinggi_badan_cm', 'pp.status_gizi',
          'pp.tensi_sistol', 'pp.tensi_diastol', 'pp.status_tensi')
        .orderBy('j.tanggal', 'asc');
      return res_.success(res, { kategori: 'lansia', grafik: data });
    }
  } catch (e) { next(e); }
};