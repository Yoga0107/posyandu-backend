const db   = require('../utils/db');
const res_ = require('../utils/response');

// ─── JADWAL KEGIATAN ─────────────────────────────────────────────────────────

/** GET /api/jadwal */
exports.getAll = async (req, res, next) => {
  try {
    const { jenis, bulan, tahun, upcoming } = req.query;

    let q = db('jadwal_kegiatan as j')
      .join('users as u', 'j.dibuat_oleh', 'u.id')
      .select('j.*', 'u.nama as nama_pembuat')
      .leftJoin(
        db('menu_pmt').select('jadwal_id', db.raw('COUNT(*) as jumlah_menu')).groupBy('jadwal_id').as('mp'),
        'mp.jadwal_id', 'j.id'
      )
      .select(db.raw('COALESCE(mp.jumlah_menu, 0) AS jumlah_menu'));

    if (jenis)   q = q.where('j.jenis_kegiatan', jenis);
    if (bulan)   q = q.whereRaw(`EXTRACT(MONTH FROM j.tanggal) = ?`, [bulan]);
    if (tahun)   q = q.whereRaw(`EXTRACT(YEAR FROM j.tanggal) = ?`, [tahun]);
    if (upcoming === 'true') q = q.where('j.tanggal', '>=', db.raw('CURRENT_DATE'));

    const data = await q.orderBy('j.tanggal', upcoming === 'true' ? 'asc' : 'desc');
    return res_.success(res, data);
  } catch (e) { next(e); }
};

/** GET /api/jadwal/:id */
exports.getById = async (req, res, next) => {
  try {
    const jadwal = await db('jadwal_kegiatan as j')
      .join('users as u', 'j.dibuat_oleh', 'u.id')
      .select('j.*', 'u.nama as nama_pembuat')
      .where('j.id', req.params.id).first();

    if (!jadwal) return res_.notFound(res, 'Jadwal tidak ditemukan');

    const menu = await db('menu_pmt').where({ jadwal_id: req.params.id });

    // Statistik kunjungan untuk jadwal ini (kalau sudah lewat)
    const [stats] = await db('kunjungan')
      .where({ jadwal_id: req.params.id })
      .select(
        db.raw('COUNT(*) as total_hadir'),
        db.raw(`COUNT(CASE WHEN status_pmt = 'sudah' THEN 1 END) as total_pmt`)
      );

    return res_.success(res, { jadwal, menu, statistik: stats });
  } catch (e) { next(e); }
};

/** POST /api/jadwal — Kader/RW */
exports.create = async (req, res, next) => {
  try {
    const { tanggal, jam, lokasi, jenis_kegiatan, keterangan, menu_pmt } = req.body;
    if (!tanggal || !jam || !lokasi || !jenis_kegiatan) {
      return res_.error(res, 'Tanggal, jam, lokasi, dan jenis kegiatan wajib diisi', 400);
    }

    const [jadwal] = await db('jadwal_kegiatan').insert({
      tanggal, jam, lokasi, jenis_kegiatan, keterangan,
      dibuat_oleh: req.user.id,
    }).returning('*');

    // Insert menu PMT jika ada
    if (menu_pmt && Array.isArray(menu_pmt) && menu_pmt.length > 0) {
      await db('menu_pmt').insert(
        menu_pmt.map(m => ({ jadwal_id: jadwal.id, nama_menu: m.nama_menu, deskripsi: m.deskripsi }))
      );
    }

    const menuResult = await db('menu_pmt').where({ jadwal_id: jadwal.id });
    return res_.created(res, { jadwal, menu: menuResult }, 'Jadwal berhasil dibuat');
  } catch (e) { next(e); }
};

/** PUT /api/jadwal/:id — Kader/RW */
exports.update = async (req, res, next) => {
  try {
    const existing = await db('jadwal_kegiatan').where({ id: req.params.id }).first();
    if (!existing) return res_.notFound(res, 'Jadwal tidak ditemukan');
    const { menu_pmt, ...jadwalData } = req.body;
    const [updated] = await db('jadwal_kegiatan').where({ id: req.params.id })
      .update({ ...jadwalData, updated_at: new Date() }).returning('*');
    return res_.success(res, { jadwal: updated }, 'Jadwal diperbarui');
  } catch (e) { next(e); }
};

/** DELETE /api/jadwal/:id — RW saja */
exports.delete = async (req, res, next) => {
  try {
    const existing = await db('jadwal_kegiatan').where({ id: req.params.id }).first();
    if (!existing) return res_.notFound(res, 'Jadwal tidak ditemukan');
    // Cek ada kunjungan
    const [{ count }] = await db('kunjungan').where({ jadwal_id: req.params.id }).count('id as count');
    if (parseInt(count) > 0) return res_.error(res, `Tidak dapat menghapus jadwal yang sudah memiliki ${count} kunjungan`, 409);
    await db('jadwal_kegiatan').where({ id: req.params.id }).del();
    return res_.success(res, null, 'Jadwal berhasil dihapus');
  } catch (e) { next(e); }
};

// ─── MENU PMT ────────────────────────────────────────────────────────────────

/** POST /api/jadwal/:jadwal_id/menu */
exports.addMenu = async (req, res, next) => {
  try {
    const { nama_menu, deskripsi } = req.body;
    const jadwal = await db('jadwal_kegiatan').where({ id: req.params.jadwal_id }).first();
    if (!jadwal) return res_.notFound(res, 'Jadwal tidak ditemukan');
    const [menu] = await db('menu_pmt').insert({ jadwal_id: req.params.jadwal_id, nama_menu, deskripsi }).returning('*');
    return res_.created(res, { menu }, 'Menu PMT ditambahkan');
  } catch (e) { next(e); }
};

/** DELETE /api/jadwal/menu/:menu_id */
exports.deleteMenu = async (req, res, next) => {
  try {
    const menu = await db('menu_pmt').where({ id: req.params.menu_id }).first();
    if (!menu) return res_.notFound(res, 'Menu tidak ditemukan');
    await db('menu_pmt').where({ id: req.params.menu_id }).del();
    return res_.success(res, null, 'Menu PMT dihapus');
  } catch (e) { next(e); }
};

// ─── DASHBOARD & LAPORAN ─────────────────────────────────────────────────────

/** GET /api/dashboard — RW & Kader */
exports.dashboard = async (req, res, next) => {
  try {
    const bulan = new Date().getMonth() + 1;
    const tahun = new Date().getFullYear();

    const [totalWarga]  = await db('warga').count('id as c').where('kategori', 'balita');
    const [totalLansia] = await db('warga').count('id as c').where('kategori', 'lansia');
    const [totalKader]  = await db('users').count('id as c').where('role', 'kader').where('is_active', true);

    const [kunjunganBulanIni] = await db('kunjungan as k')
      .join('jadwal_kegiatan as j', 'k.jadwal_id', 'j.id')
      .whereRaw('EXTRACT(MONTH FROM j.tanggal) = ? AND EXTRACT(YEAR FROM j.tanggal) = ?', [bulan, tahun])
      .count('k.id as c');

    const rekap = await db('v_rekap_bulanan')
      .whereRaw(`EXTRACT(MONTH FROM bulan) = ? AND EXTRACT(YEAR FROM bulan) = ?`, [bulan, tahun])
      .first();

    const jadwalMendatang = await db('jadwal_kegiatan')
      .where('tanggal', '>=', db.raw('CURRENT_DATE'))
      .orderBy('tanggal', 'asc').limit(3)
      .select('id','tanggal','jam','lokasi','jenis_kegiatan','keterangan');

    const wargaTidakTerverifikasi = await db('warga')
      .whereNull('verified_by').count('id as c').first();

    return res_.success(res, {
      statistik: {
        totalBalita:          parseInt(totalWarga.c),
        totalLansia:          parseInt(totalLansia.c),
        totalKader:           parseInt(totalKader.c),
        kunjunganBulanIni:    parseInt(kunjunganBulanIni.c),
        wargaBelumVerifikasi: parseInt(wargaTidakTerverifikasi.c),
      },
      rekapBulanIni: rekap || null,
      jadwalMendatang,
    });
  } catch (e) { next(e); }
};

/** GET /api/laporan/bulanan */
exports.laporanBulanan = async (req, res, next) => {
  try {
    const { bulan, tahun } = req.query;
    if (!bulan || !tahun) return res_.error(res, 'bulan dan tahun wajib diisi', 400);

    const rekap = await db('v_rekap_bulanan')
      .whereRaw(`EXTRACT(MONTH FROM bulan) = ? AND EXTRACT(YEAR FROM bulan) = ?`, [bulan, tahun]);

    const detailStunting = await db('pemeriksaan_balita as pb')
      .join('kunjungan as k', 'pb.kunjungan_id', 'k.id')
      .join('jadwal_kegiatan as j', 'k.jadwal_id', 'j.id')
      .join('warga as w', 'k.warga_id', 'w.id')
      .join('users as u', 'w.user_id', 'u.id')
      .where('pb.status_gizi', 'stunting')
      .whereRaw('EXTRACT(MONTH FROM j.tanggal) = ? AND EXTRACT(YEAR FROM j.tanggal) = ?', [bulan, tahun])
      .select('u.nama', 'w.tanggal_lahir', 'pb.berat_badan_kg', 'pb.tinggi_badan_cm', 'j.tanggal');

    const detailHipertensi = await db('pemeriksaan_posbindu as pp')
      .join('kunjungan as k', 'pp.kunjungan_id', 'k.id')
      .join('jadwal_kegiatan as j', 'k.jadwal_id', 'j.id')
      .join('warga as w', 'k.warga_id', 'w.id')
      .join('users as u', 'w.user_id', 'u.id')
      .where('pp.status_tensi', 'like', 'hipertensi%')
      .whereRaw('EXTRACT(MONTH FROM j.tanggal) = ? AND EXTRACT(YEAR FROM j.tanggal) = ?', [bulan, tahun])
      .select('u.nama', 'pp.tensi_sistol', 'pp.tensi_diastol', 'pp.status_tensi', 'pp.keluhan');

    return res_.success(res, {
      periode: { bulan: parseInt(bulan), tahun: parseInt(tahun) },
      rekap,
      detailStunting,
      detailHipertensi,
    });
  } catch (e) { next(e); }
};
