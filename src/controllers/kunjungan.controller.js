const db   = require('../utils/db');
const res_ = require('../utils/response');

/** GET /api/kunjungan — list kunjungan dengan filter */
exports.getAll = async (req, res, next) => {
  try {
    const { jadwal_id, warga_id, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    // ─── Fungsi untuk menerapkan filter yang sama di kedua query ───
    const applyFilters = (q) => {
      if (jadwal_id) q = q.where('k.jadwal_id', jadwal_id);
      if (warga_id)  q = q.where('k.warga_id', warga_id);
      if (req.user.role === 'warga') q = q.where('w.user_id', req.user.id);
      return q;
    };

    const baseJoins = () => db('kunjungan as k')
      .join('warga as w',           'k.warga_id',    'w.id')
      .join('users as u',           'w.user_id',     'u.id')
      .join('jadwal_kegiatan as j', 'k.jadwal_id',   'j.id')
      .join('users as kdr',         'k.dicatat_oleh','kdr.id')
      .leftJoin('pemeriksaan_balita as pb',   'pb.kunjungan_id', 'k.id')
      .leftJoin('pemeriksaan_posbindu as pp', 'pp.kunjungan_id', 'k.id');

    // ─── COUNT — terpisah ───
    const [{ count }] = await applyFilters(
      baseJoins().countDistinct('k.id as count')
    );

    // ─── DATA ───
    const data = await applyFilters(
      baseJoins().select(
        'k.id', 'k.warga_id', 'k.jadwal_id', 'k.dicatat_oleh',
        'k.waktu_checkin', 'k.status_pmt', 'k.waktu_pmt',
        'k.created_at', 'k.updated_at',
        db.raw('COALESCE(w.nama, u.nama) as nama_warga'), 'w.kategori', 'w.tanggal_lahir',
        'j.tanggal as tanggal_jadwal', 'j.jenis_kegiatan',
        'kdr.nama as nama_kader',
        db.raw('CASE WHEN pb.id IS NOT NULL THEN true ELSE false END AS sudah_diperiksa_balita'),
        db.raw('CASE WHEN pp.id IS NOT NULL THEN true ELSE false END AS sudah_diperiksa_posbindu'),
        'pb.berat_badan_kg as bb', 'pb.tinggi_badan_cm as tb', 'pb.status_gizi',
        'pp.tensi_sistol', 'pp.tensi_diastol', 'pp.status_tensi'
      )
    ).orderBy('k.waktu_checkin', 'desc').limit(limit).offset(offset);

    return res_.paginated(res, data, {
      total: parseInt(count),
      page: +page,
      limit: +limit,
      totalPages: Math.ceil(parseInt(count) / limit),
    });
  } catch (e) { next(e); }
};

/** POST /api/kunjungan — Kader: check-in warga (Meja 1) */
exports.checkin = async (req, res, next) => {
  try {
    const { warga_id, jadwal_id } = req.body;
    if (!warga_id || !jadwal_id) return res_.error(res, 'warga_id dan jadwal_id wajib diisi', 400);

    // Cek warga & jadwal valid
    const warga  = await db('warga').where({ id: warga_id }).first();
    const jadwal = await db('jadwal_kegiatan').where({ id: jadwal_id }).first();
    if (!warga)  return res_.notFound(res, 'Data warga tidak ditemukan');
    if (!jadwal) return res_.notFound(res, 'Jadwal tidak ditemukan');

    // Cek sudah check-in
    const exists = await db('kunjungan').where({ warga_id, jadwal_id }).first();
    if (exists) return res_.error(res, 'Warga sudah check-in pada jadwal ini', 409);

    const [kunjungan] = await db('kunjungan').insert({
      warga_id, jadwal_id,
      dicatat_oleh: req.user.id,
      waktu_checkin: new Date(),
      status_pmt: 'belum',
    }).returning('*');

    return res_.created(res, { kunjungan }, 'Check-in berhasil. Silakan lanjut ke meja pemeriksaan.');
  } catch (e) { next(e); }
};

/** PATCH /api/kunjungan/:id/pmt — Kader: konfirmasi PMT diterima (Meja 4) */
exports.konfirmasiPMT = async (req, res, next) => {
  try {
    const k = await db('kunjungan').where({ id: req.params.id }).first();
    if (!k) return res_.notFound(res, 'Data kunjungan tidak ditemukan');
    if (k.status_pmt === 'sudah') return res_.error(res, 'PMT sudah dikonfirmasi sebelumnya', 400);

    const [updated] = await db('kunjungan')
      .where({ id: req.params.id })
      .update({ status_pmt: 'sudah', waktu_pmt: new Date(), updated_at: new Date() })
      .returning('*');

    return res_.success(res, { kunjungan: updated }, 'PMT berhasil dikonfirmasi (Meja 4 selesai)');
  } catch (e) { next(e); }
};

/** GET /api/kunjungan/hari-ini — status meja per warga hari ini */
exports.statusHariIni = async (req, res, next) => {
  try {
    const { jadwal_id } = req.query;
    if (!jadwal_id) return res_.error(res, 'jadwal_id wajib diisi', 400);

    const data = await db('kunjungan as k')
      .join('warga as w',   'k.warga_id',    'w.id')
      .join('users as u',   'w.user_id',     'u.id')
      .leftJoin('pemeriksaan_balita as pb',   'pb.kunjungan_id', 'k.id')
      .leftJoin('pemeriksaan_posbindu as pp', 'pp.kunjungan_id', 'k.id')
      .where('k.jadwal_id', jadwal_id)
      .select(
        'k.id as kunjungan_id', 'k.waktu_checkin', 'k.status_pmt', 'k.waktu_pmt',
        'w.id as warga_id', db.raw('COALESCE(w.nama, u.nama) as nama'), 'w.kategori', 'w.tanggal_lahir',
        db.raw('CASE WHEN pb.id IS NOT NULL THEN true ELSE false END AS meja2_selesai'),
        db.raw('CASE WHEN pp.id IS NOT NULL THEN true ELSE false END AS meja3_selesai'),
        db.raw(`CASE WHEN k.status_pmt = 'sudah' THEN true ELSE false END AS meja4_selesai`),
        'pb.status_gizi', 'pp.status_tensi'
      )
      .orderBy('k.waktu_checkin', 'asc');

    // Tambahkan nomor urut dan status meja 1-4
    const enriched = data.map((d, idx) => ({
      ...d,
      nomor_urut: idx + 1,
      // Meja 1: pendaftaran (check-in) ✅
      // Meja 2: pemeriksaan (ada di tb pb/pp)
      // Meja 3: pencatatan (auto setelah meja 2)
      // Meja 4: PMT
      progres_meja: {
        meja1: true,
        meja2: d.meja2_selesai || d.meja3_selesai,
        meja3: d.meja2_selesai || d.meja3_selesai,
        meja4: d.meja4_selesai,
      },
    }));

    const ringkasan = {
      total_hadir:    data.length,
      sudah_periksa:  data.filter(d => d.meja2_selesai || d.meja3_selesai).length,
      sudah_pmt:      data.filter(d => d.meja4_selesai).length,
    };

    return res_.success(res, { ringkasan, daftar: enriched });
  } catch (e) { next(e); }
};