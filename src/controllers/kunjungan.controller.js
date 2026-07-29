const db   = require('../utils/db');
const res_ = require('../utils/response');

/** GET /api/kunjungan — list kunjungan/pendaftaran dengan filter */
exports.getAll = async (req, res, next) => {
  try {
    const { jadwal_id, warga_id, status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    // ─── Fungsi untuk menerapkan filter yang sama di kedua query ───
    const applyFilters = (q) => {
      if (jadwal_id) q = q.where('k.jadwal_id', jadwal_id);
      if (warga_id)  q = q.where('k.warga_id', warga_id);
      if (status)    q = q.where('k.status_kehadiran', status);
      if (req.user.role === 'warga') q = q.where('w.user_id', req.user.id);
      return q;
    };

    const baseJoins = () => db('kunjungan as k')
      .join('warga as w',           'k.warga_id',    'w.id')
      .join('users as u',           'w.user_id',     'u.id')
      .join('jadwal_kegiatan as j', 'k.jadwal_id',   'j.id')
      .leftJoin('users as kdr',     'k.dicatat_oleh','kdr.id')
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
        'k.status_kehadiran', 'k.waktu_daftar', 'k.didaftarkan_oleh',
        'k.waktu_checkin', 'k.status_pmt', 'k.waktu_pmt',
        'k.created_at', 'k.updated_at',
        db.raw('COALESCE(w.nama, u.nama) as nama_warga'), 'w.kategori', 'w.tanggal_lahir',
        'j.tanggal as tanggal_jadwal', 'j.jenis_kegiatan',
        'kdr.nama as nama_kader',
        db.raw('CASE WHEN pb.id IS NOT NULL THEN true ELSE false END AS sudah_diperiksa_balita'),
        db.raw('CASE WHEN pp.id IS NOT NULL THEN true ELSE false END AS sudah_diperiksa_posbindu'),
        'pb.berat_badan_kg as bb', 'pb.tinggi_badan_cm as tb',
        db.raw('COALESCE(pb.status_gizi, pp.status_gizi) as status_gizi'),
        'pp.tensi_sistol', 'pp.tensi_diastol', 'pp.status_tensi'
      )
    ).orderBy('k.waktu_daftar', 'desc').limit(limit).offset(offset);

    return res_.paginated(res, data, {
      total: parseInt(count),
      page: +page,
      limit: +limit,
      totalPages: Math.ceil(parseInt(count) / limit),
    });
  } catch (e) { next(e); }
};

/**
 * POST /api/kunjungan/daftar — Warga: mendaftar ke jadwal yang tersedia
 * (Meja 1 versi "online"/mandiri). Kader/RW juga boleh memakai endpoint
 * ini untuk mendaftarkan warga yang tidak memakai aplikasi.
 *
 * Ini TIDAK langsung menandai warga hadir — status awal 'terdaftar'.
 * Kader yang nanti mengonfirmasi kehadiran lewat check-in (Meja 1 fisik).
 */
exports.daftar = async (req, res, next) => {
  try {
    const { warga_id, jadwal_id } = req.body;
    if (!warga_id || !jadwal_id) return res_.error(res, 'warga_id dan jadwal_id wajib diisi', 400);

    const warga  = await db('warga').where({ id: warga_id }).first();
    const jadwal = await db('jadwal_kegiatan').where({ id: jadwal_id }).first();
    if (!warga)  return res_.notFound(res, 'Data warga tidak ditemukan');
    if (!jadwal) return res_.notFound(res, 'Jadwal tidak ditemukan');

    // Warga hanya boleh mendaftarkan data balita/lansia miliknya sendiri
    if (req.user.role === 'warga' && warga.user_id !== req.user.id) {
      return res_.forbidden(res, 'Tidak dapat mendaftarkan data warga milik akun lain');
    }

    // Jadwal yang sudah lewat tidak bisa didaftari lagi
    const [{ sudah_lewat }] = await db('jadwal_kegiatan')
      .where({ id: jadwal_id })
      .select(db.raw(`tanggal::date < CURRENT_DATE as sudah_lewat`));
    if (sudah_lewat) return res_.error(res, 'Jadwal ini sudah lewat, tidak bisa didaftari', 400);

    const existing = await db('kunjungan').where({ warga_id, jadwal_id }).first();
    if (existing) {
      if (existing.status_kehadiran === 'batal') {
        // Pendaftaran sebelumnya dibatalkan — aktifkan kembali
        const [updated] = await db('kunjungan').where({ id: existing.id }).update({
          status_kehadiran: 'terdaftar',
          waktu_daftar: new Date(),
          didaftarkan_oleh: req.user.id,
          dicatat_oleh: null,
          waktu_checkin: null,
          updated_at: new Date(),
        }).returning('*');
        return res_.success(res, { pendaftaran: updated }, 'Pendaftaran berhasil diaktifkan kembali');
      }
      return res_.error(res, 'Warga sudah terdaftar/checkin pada jadwal ini', 409);
    }

    const [pendaftaran] = await db('kunjungan').insert({
      warga_id, jadwal_id,
      status_kehadiran: 'terdaftar',
      waktu_daftar: new Date(),
      didaftarkan_oleh: req.user.id,
      dicatat_oleh: null,
      waktu_checkin: null,
      status_pmt: 'belum',
    }).returning('*');

    return res_.created(res, { pendaftaran }, 'Pendaftaran berhasil. Silakan datang sesuai jadwal untuk check-in di lokasi.');
  } catch (e) { next(e); }
};

/**
 * PATCH /api/kunjungan/:id/batal — Warga membatalkan pendaftarannya
 * sendiri (selama belum di-checkin kader). Kader/RW boleh membatalkan
 * pendaftaran siapa pun.
 */
exports.batalkan = async (req, res, next) => {
  try {
    const k = await db('kunjungan as k')
      .join('warga as w', 'k.warga_id', 'w.id')
      .select('k.*', 'w.user_id as warga_user_id')
      .where('k.id', req.params.id).first();
    if (!k) return res_.notFound(res, 'Data pendaftaran tidak ditemukan');
    if (req.user.role === 'warga' && k.warga_user_id !== req.user.id) return res_.forbidden(res);
    if (k.status_kehadiran === 'hadir') {
      return res_.error(res, 'Tidak dapat membatalkan, warga sudah check-in', 400);
    }

    const [updated] = await db('kunjungan').where({ id: req.params.id })
      .update({ status_kehadiran: 'batal', updated_at: new Date() })
      .returning('*');
    return res_.success(res, { pendaftaran: updated }, 'Pendaftaran dibatalkan');
  } catch (e) { next(e); }
};

/**
 * POST /api/kunjungan/checkin — Kader (Meja 1 fisik): tandai warga hadir
 * di lokasi pada jadwal tsb.
 *
 * - Kalau warga SUDAH mendaftar lebih dulu (status 'terdaftar' atau
 *   dibatalkan 'batal'), baris yang sama diperbarui menjadi 'hadir'.
 * - Kalau belum pernah mendaftar (warga datang langsung/"walk-in"),
 *   baris kunjungan baru dibuat langsung dengan status 'hadir'.
 */
exports.checkin = async (req, res, next) => {
  try {
    const { warga_id, jadwal_id } = req.body;
    if (!warga_id || !jadwal_id) return res_.error(res, 'warga_id dan jadwal_id wajib diisi', 400);

    const warga  = await db('warga').where({ id: warga_id }).first();
    const jadwal = await db('jadwal_kegiatan').where({ id: jadwal_id }).first();
    if (!warga)  return res_.notFound(res, 'Data warga tidak ditemukan');
    if (!jadwal) return res_.notFound(res, 'Jadwal tidak ditemukan');

    const existing = await db('kunjungan').where({ warga_id, jadwal_id }).first();

    if (existing) {
      if (existing.status_kehadiran === 'hadir') {
        return res_.error(res, 'Warga sudah check-in pada jadwal ini', 409);
      }
      // status 'terdaftar' (sudah daftar, belum checkin) atau 'batal' (mau
      // langsung checkin walau sempat batal) -> konfirmasi kehadiran sekarang
      const [updated] = await db('kunjungan').where({ id: existing.id }).update({
        status_kehadiran: 'hadir',
        dicatat_oleh: req.user.id,
        waktu_checkin: new Date(),
        updated_at: new Date(),
      }).returning('*');
      return res_.success(res, { kunjungan: updated }, 'Check-in berhasil. Silakan lanjut ke meja pemeriksaan.');
    }

    const [kunjungan] = await db('kunjungan').insert({
      warga_id, jadwal_id,
      status_kehadiran: 'hadir',
      waktu_daftar: new Date(),
      didaftarkan_oleh: req.user.id,
      dicatat_oleh: req.user.id,
      waktu_checkin: new Date(),
      status_pmt: 'belum',
    }).returning('*');

    return res_.created(res, { kunjungan }, 'Check-in berhasil. Silakan lanjut ke meja pemeriksaan.');
  } catch (e) { next(e); }
};

/**
 * PATCH /api/kunjungan/:id/checkin — Kader: konfirmasi kehadiran untuk
 * satu baris pendaftaran tertentu (dipakai dari daftar antrian pendaftar
 * suatu jadwal, mis. saat kader men-tap satu nama di daftar "Menunggu
 * Check-in").
 */
exports.checkinById = async (req, res, next) => {
  try {
    const k = await db('kunjungan').where({ id: req.params.id }).first();
    if (!k) return res_.notFound(res, 'Data pendaftaran tidak ditemukan');
    if (k.status_kehadiran === 'hadir') return res_.error(res, 'Warga sudah check-in sebelumnya', 400);

    const [updated] = await db('kunjungan').where({ id: req.params.id }).update({
      status_kehadiran: 'hadir',
      dicatat_oleh: req.user.id,
      waktu_checkin: new Date(),
      updated_at: new Date(),
    }).returning('*');

    return res_.success(res, { kunjungan: updated }, 'Check-in berhasil. Silakan lanjut ke meja pemeriksaan.');
  } catch (e) { next(e); }
};

/** PATCH /api/kunjungan/:id/pmt — Kader: konfirmasi PMT diterima (Meja 4) */
exports.konfirmasiPMT = async (req, res, next) => {
  try {
    const k = await db('kunjungan').where({ id: req.params.id }).first();
    if (!k) return res_.notFound(res, 'Data kunjungan tidak ditemukan');
    if (k.status_kehadiran !== 'hadir') return res_.error(res, 'Warga belum check-in', 400);
    if (k.status_pmt === 'sudah') return res_.error(res, 'PMT sudah dikonfirmasi sebelumnya', 400);

    const [updated] = await db('kunjungan')
      .where({ id: req.params.id })
      .update({ status_pmt: 'sudah', waktu_pmt: new Date(), updated_at: new Date() })
      .returning('*');

    return res_.success(res, { kunjungan: updated }, 'PMT berhasil dikonfirmasi (Meja 4 selesai)');
  } catch (e) { next(e); }
};

/** GET /api/kunjungan/hari-ini — status meja per warga hari ini (pendaftar + yang sudah checkin) */
exports.statusHariIni = async (req, res, next) => {
  try {
    const { jadwal_id, status } = req.query;
    if (!jadwal_id) return res_.error(res, 'jadwal_id wajib diisi', 400);

    let q = db('kunjungan as k')
      .join('warga as w',   'k.warga_id',    'w.id')
      .join('users as u',   'w.user_id',     'u.id')
      .leftJoin('pemeriksaan_balita as pb',   'pb.kunjungan_id', 'k.id')
      .leftJoin('pemeriksaan_posbindu as pp', 'pp.kunjungan_id', 'k.id')
      .where('k.jadwal_id', jadwal_id)
      .whereNot('k.status_kehadiran', 'batal');

    if (status) q = q.where('k.status_kehadiran', status);

    const data = await q.select(
        'k.id as kunjungan_id', 'k.status_kehadiran', 'k.waktu_daftar',
        'k.waktu_checkin', 'k.status_pmt', 'k.waktu_pmt',
        'w.id as warga_id', db.raw('COALESCE(w.nama, u.nama) as nama'), 'w.kategori', 'w.tanggal_lahir',
        db.raw('CASE WHEN pb.id IS NOT NULL THEN true ELSE false END AS meja2_selesai'),
        db.raw('CASE WHEN pp.id IS NOT NULL THEN true ELSE false END AS meja3_selesai'),
        db.raw(`CASE WHEN k.status_pmt = 'sudah' THEN true ELSE false END AS meja4_selesai`),
        'pb.status_gizi as status_gizi_balita', 'pp.status_gizi as status_gizi_lansia', 'pp.status_tensi'
      )
      .orderBy([
        // yang sudah check-in ('hadir') tampil lebih dulu urut waktu checkin,
        // baru yang masih menunggu ('terdaftar') urut waktu daftar
        { column: 'k.status_kehadiran', order: 'asc' },
        { column: 'k.waktu_checkin', order: 'asc' },
        { column: 'k.waktu_daftar', order: 'asc' },
      ]);

    // Tambahkan nomor urut, status meja 1-4, dan gabungkan status_gizi
    // (kolomnya beda tabel utk balita vs lansia, tapi frontend cukup lihat 1 field)
    const enriched = data.map((d, idx) => ({
      ...d,
      status_gizi: d.status_gizi_balita || d.status_gizi_lansia,
      nomor_urut: idx + 1,
      sudah_checkin: d.status_kehadiran === 'hadir',
      // Meja 1: pendaftaran + checkin fisik oleh kader
      // Meja 2: pemeriksaan (ada di tb pb/pp)
      // Meja 3: pencatatan (auto setelah meja 2)
      // Meja 4: PMT
      progres_meja: {
        meja1: d.status_kehadiran === 'hadir',
        meja2: d.meja2_selesai || d.meja3_selesai,
        meja3: d.meja2_selesai || d.meja3_selesai,
        meja4: d.meja4_selesai,
      },
    }));

    const ringkasan = {
      total_terdaftar: data.filter(d => d.status_kehadiran === 'terdaftar').length,
      total_hadir:     data.filter(d => d.status_kehadiran === 'hadir').length,
      sudah_periksa:   data.filter(d => d.meja2_selesai || d.meja3_selesai).length,
      sudah_pmt:       data.filter(d => d.meja4_selesai).length,
    };

    return res_.success(res, { ringkasan, daftar: enriched });
  } catch (e) { next(e); }
};
