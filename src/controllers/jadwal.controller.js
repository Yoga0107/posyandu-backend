const db   = require('../utils/db');
const res_ = require('../utils/response');

// ─── JADWAL KEGIATAN ─────────────────────────────────────────────────────────

/** GET /api/jadwal */
exports.getAll = async (req, res, next) => {
  try {
    const { jenis, bulan, tahun, upcoming } = req.query;

    // FIX #1: pakai leftJoin, bukan join (inner join).
    // Kalau dibuat_oleh tidak match ke users.id (null, tipe beda, user terhapus, dll),
    // inner join akan MENGHILANGKAN baris jadwal itu sepenuhnya dari hasil.
    let q = db('jadwal_kegiatan as j')
      .leftJoin('users as u', 'j.dibuat_oleh', 'u.id')
      .select('j.*', 'u.nama as nama_pembuat')
      .leftJoin(
        db('menu_pmt').select('jadwal_id', db.raw('COUNT(*) as jumlah_menu')).groupBy('jadwal_id').as('mp'),
        'mp.jadwal_id', 'j.id'
      )
      .select(db.raw('COALESCE(mp.jumlah_menu, 0) AS jumlah_menu'));

    if (jenis)   q = q.where('j.jenis_kegiatan', jenis);
    if (bulan)   q = q.whereRaw(`EXTRACT(MONTH FROM j.tanggal) = ?`, [bulan]);
    if (tahun)   q = q.whereRaw(`EXTRACT(YEAR FROM j.tanggal) = ?`, [tahun]);

    // FIX #2: bandingkan hanya bagian DATE, aman terhadap kolom timestamp + timezone.
    if (upcoming === 'true') {
      q = q.whereRaw(`j.tanggal::date >= CURRENT_DATE`);
    }

    const data = await q.orderBy('j.tanggal', upcoming === 'true' ? 'asc' : 'desc');

    // Log sementara untuk memastikan diagnosis, boleh dihapus setelah beres
    console.log(`[GET /api/jadwal] query=${JSON.stringify(req.query)} -> ${data.length} baris`);

    return res_.success(res, data);
  } catch (e) { next(e); }
};

/** GET /api/jadwal/:id */
exports.getById = async (req, res, next) => {
  try {
    const jadwal = await db('jadwal_kegiatan as j')
      .leftJoin('users as u', 'j.dibuat_oleh', 'u.id')
      .select('j.*', 'u.nama as nama_pembuat')
      .where('j.id', req.params.id).first();

    if (!jadwal) return res_.notFound(res, 'Jadwal tidak ditemukan');

    const menu = await db('menu_pmt').where({ jadwal_id: req.params.id });

    // total_hadir hanya menghitung yang SUDAH check-in (status_kehadiran='hadir');
    // total_terdaftar menghitung yang masih menunggu check-in.
    const [stats] = await db('kunjungan')
      .where({ jadwal_id: req.params.id })
      .select(
        db.raw(`COUNT(CASE WHEN status_kehadiran = 'hadir' THEN 1 END) as total_hadir`),
        db.raw(`COUNT(CASE WHEN status_kehadiran = 'terdaftar' THEN 1 END) as total_terdaftar`),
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

    // Log sementara untuk memastikan req.user.id valid saat create
    console.log('[POST /api/jadwal] req.user =', req.user, '| body.tanggal =', tanggal);

    const [jadwal] = await db('jadwal_kegiatan').insert({
      tanggal, jam, lokasi, jenis_kegiatan, keterangan,
      dibuat_oleh: req.user.id,
    }).returning('*');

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
      .where('k.status_kehadiran', 'hadir')
      .whereRaw('EXTRACT(MONTH FROM j.tanggal) = ? AND EXTRACT(YEAR FROM j.tanggal) = ?', [bulan, tahun])
      .count('k.id as c');

    const rekap = await db('v_rekap_bulanan')
      .whereRaw(`EXTRACT(MONTH FROM bulan) = ? AND EXTRACT(YEAR FROM bulan) = ?`, [bulan, tahun])
      .first();

    // FIX: sama seperti getAll, pakai perbandingan ::date supaya konsisten
    const jadwalMendatang = await db('jadwal_kegiatan')
      .whereRaw(`tanggal::date >= CURRENT_DATE`)
      .orderBy('tanggal', 'asc').limit(3)
      .select('id','tanggal','jam','lokasi','jenis_kegiatan','keterangan','dibuat_oleh');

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
      .select(db.raw('COALESCE(w.nama, u.nama) as nama'), 'w.tanggal_lahir', 'pb.berat_badan_kg', 'pb.tinggi_badan_cm', 'j.tanggal');

    const detailHipertensi = await db('pemeriksaan_posbindu as pp')
      .join('kunjungan as k', 'pp.kunjungan_id', 'k.id')
      .join('jadwal_kegiatan as j', 'k.jadwal_id', 'j.id')
      .join('warga as w', 'k.warga_id', 'w.id')
      .join('users as u', 'w.user_id', 'u.id')
      .where('pp.status_tensi', 'like', 'hipertensi%')
      .whereRaw('EXTRACT(MONTH FROM j.tanggal) = ? AND EXTRACT(YEAR FROM j.tanggal) = ?', [bulan, tahun])
      .select(db.raw('COALESCE(w.nama, u.nama) as nama'), 'pp.tensi_sistol', 'pp.tensi_diastol', 'pp.status_tensi', 'pp.keluhan');

    return res_.success(res, {
      periode: { bulan: parseInt(bulan), tahun: parseInt(tahun) },
      rekap,
      detailStunting,
      detailHipertensi,
    });
  } catch (e) { next(e); }
};

/**
 * GET /api/laporan/export/excel
 * Export laporan rekap bulanan ke file .xlsx — datanya diambil langsung
 * dari VIEW v_rekap_bulanan yang sudah ada (migration 20240101000006),
 * tanpa query tambahan ke tabel lain.
 *
 * Query opsional:
 *  - tahun: filter satu tahun tertentu (mis. ?tahun=2026). Tanpa parameter
 *    ini, seluruh isi view (semua bulan yang tercatat) akan diexport.
 */
exports.exportExcel = async (req, res, next) => {
  try {
    const ExcelJS = require('exceljs');
    const { tahun } = req.query;

    let q = db('v_rekap_bulanan').select('*');
    if (tahun) q = q.whereRaw('EXTRACT(YEAR FROM bulan) = ?', [tahun]);
    const rows = await q.orderBy('bulan', 'desc');

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Aplikasi Posyandu';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Rekap Bulanan');

    sheet.columns = [
      { header: 'Bulan',                    key: 'bulan_label',            width: 16 },
      { header: 'Jenis Kegiatan',           key: 'jenis_kegiatan_label',   width: 18 },
      { header: 'Total Hadir',              key: 'total_hadir',            width: 12 },
      { header: 'Total Terima PMT',         key: 'total_terima_pmt',       width: 16 },
      { header: 'Diperiksa Balita',         key: 'total_diperiksa_balita', width: 15 },
      { header: 'Balita Stunting',          key: 'balita_stunting',        width: 14 },
      { header: 'Balita Normal',            key: 'balita_normal',          width: 13 },
      { header: 'Balita Underweight',       key: 'balita_underweight',     width: 16 },
      { header: 'Balita Dapat Vitamin A',   key: 'balita_vitamin_a',       width: 18 },
      { header: 'Diperiksa Lansia',         key: 'total_diperiksa_lansia', width: 15 },
      { header: 'Lansia Hipertensi',        key: 'lansia_hipertensi',      width: 15 },
      { header: 'Lansia Tensi Normal',      key: 'lansia_normal_tensi',    width: 17 },
      { header: 'Rata-rata BB Balita (kg)', key: 'rata_berat_balita',      width: 18 },
      { header: 'Rata-rata TB Balita (cm)', key: 'rata_tinggi_balita',     width: 18 },
      { header: 'Rata-rata Sistol',         key: 'rata_sistol',            width: 14 },
      { header: 'Rata-rata Diastol',        key: 'rata_diastol',           width: 14 },
    ];

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E7D32' } };
    sheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const namaBulan = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];

    rows.forEach((r) => {
      const bulanDate = r.bulan ? new Date(r.bulan) : null;
      sheet.addRow({
        ...r,
        bulan_label: bulanDate ? `${namaBulan[bulanDate.getMonth()]} ${bulanDate.getFullYear()}` : '-',
        jenis_kegiatan_label: r.jenis_kegiatan === 'posyandu' ? 'Posyandu (Balita)' : 'Posbindu (Lansia)',
      });
    });

    if (rows.length === 0) {
      sheet.addRow({ bulan_label: 'Tidak ada data untuk periode ini' });
      sheet.mergeCells(2, 1, 2, sheet.columns.length);
    }

    const filenameSuffix = tahun ? `_${tahun}` : '_semua';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="rekap_bulanan${filenameSuffix}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (e) { next(e); }
};