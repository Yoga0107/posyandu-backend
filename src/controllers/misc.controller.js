const db = require('../utils/db');
const response = require('../utils/response');

/* ─────────────── JADWAL ─────────────── */

exports.jadwalGetAll = async (req, res, next) => {
  try {
    const { bulan, tahun, jenis } = req.query;

    let query = db('jadwal as j')
      .join('users as u', 'j.created_by', 'u.id')
      .select('j.*', 'u.name as nama_pembuat');

    if (req.user.role !== 'admin') query = query.where('j.is_published', true);
    if (jenis)  query = query.where('j.jenis', jenis);
    if (bulan)  query = query.whereRaw('EXTRACT(MONTH FROM j.tanggal) = ?', [bulan]);
    if (tahun)  query = query.whereRaw('EXTRACT(YEAR FROM j.tanggal) = ?', [tahun]);

    const data = await query.orderBy('j.tanggal', 'asc');
    return response.success(res, data);
  } catch (error) { next(error); }
};

exports.jadwalGetById = async (req, res, next) => {
  try {
    const data = await db('jadwal as j')
      .join('users as u', 'j.created_by', 'u.id')
      .select('j.*', 'u.name as nama_pembuat')
      .where('j.id', req.params.id)
      .first();

    if (!data) return response.notFound(res, 'Jadwal tidak ditemukan');
    return response.success(res, data);
  } catch (error) { next(error); }
};

exports.jadwalCreate = async (req, res, next) => {
  try {
    const { judul, deskripsi, tanggal, jam_mulai, jam_selesai, lokasi, jenis, is_published } = req.body;
    const [jadwal] = await db('jadwal').insert({
      created_by: req.user.id, judul, deskripsi, tanggal, jam_mulai, jam_selesai, lokasi, jenis,
      is_published: is_published !== undefined ? is_published : true,
    }).returning('*');

    // Kirim notif broadcast jika published
    if (jadwal.is_published) {
      await db('notifikasi').insert({
        sender_id: req.user.id,
        recipient_id: null,
        judul: `📅 Jadwal: ${judul}`,
        pesan: `${judul} pada ${tanggal} pukul ${jam_mulai} di ${lokasi}.`,
        tipe: 'jadwal',
      });
    }

    return response.created(res, { jadwal }, 'Jadwal berhasil dibuat');
  } catch (error) { next(error); }
};

exports.jadwalUpdate = async (req, res, next) => {
  try {
    const existing = await db('jadwal').where({ id: req.params.id }).first();
    if (!existing) return response.notFound(res, 'Jadwal tidak ditemukan');

    const [updated] = await db('jadwal').where({ id: req.params.id })
      .update({ ...req.body, updated_at: new Date() }).returning('*');
    return response.success(res, { jadwal: updated }, 'Jadwal berhasil diperbarui');
  } catch (error) { next(error); }
};

exports.jadwalDelete = async (req, res, next) => {
  try {
    const existing = await db('jadwal').where({ id: req.params.id }).first();
    if (!existing) return response.notFound(res, 'Jadwal tidak ditemukan');
    await db('jadwal').where({ id: req.params.id }).del();
    return response.success(res, null, 'Jadwal berhasil dihapus');
  } catch (error) { next(error); }
};

/* ─────────────── NOTIFIKASI ─────────────── */

exports.notifGetAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let query = db('notifikasi as n')
      .join('users as s', 'n.sender_id', 's.id')
      .select('n.*', 's.name as nama_pengirim')
      .where((qb) => {
        qb.where('n.recipient_id', req.user.id).orWhereNull('n.recipient_id');
      });

    const [{ count }] = await query.clone().count('n.id as count');
    const data = await query.orderBy('n.created_at', 'desc').limit(limit).offset(offset);
    const unread = await db('notifikasi')
      .where((qb) => qb.where('recipient_id', req.user.id).orWhereNull('recipient_id'))
      .where('is_read', false).count('id as count').first();

    return response.paginated(res, data, {
      total: parseInt(count),
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: Math.ceil(count / limit),
      unreadCount: parseInt(unread.count),
    });
  } catch (error) { next(error); }
};

exports.notifMarkRead = async (req, res, next) => {
  try {
    await db('notifikasi')
      .where({ id: req.params.id })
      .where((qb) => qb.where('recipient_id', req.user.id).orWhereNull('recipient_id'))
      .update({ is_read: true, read_at: new Date() });
    return response.success(res, null, 'Notifikasi ditandai sudah dibaca');
  } catch (error) { next(error); }
};

exports.notifMarkAllRead = async (req, res, next) => {
  try {
    await db('notifikasi')
      .where((qb) => qb.where('recipient_id', req.user.id).orWhereNull('recipient_id'))
      .where('is_read', false)
      .update({ is_read: true, read_at: new Date() });
    return response.success(res, null, 'Semua notifikasi ditandai sudah dibaca');
  } catch (error) { next(error); }
};

exports.notifCreate = async (req, res, next) => {
  try {
    const { recipient_id, judul, pesan, tipe } = req.body;
    const [notif] = await db('notifikasi').insert({
      sender_id: req.user.id, recipient_id: recipient_id || null, judul, pesan, tipe: tipe || 'info',
    }).returning('*');
    return response.created(res, { notif }, 'Notifikasi berhasil dikirim');
  } catch (error) { next(error); }
};

/* ─────────────── ARTIKEL ─────────────── */

exports.artikelGetAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, kategori, search } = req.query;
    const offset = (page - 1) * limit;

    let query = db('artikel as a').join('users as u', 'a.author_id', 'u.id')
      .select('a.id', 'a.judul', 'a.thumbnail_url', 'a.kategori', 'a.is_published', 'a.view_count', 'a.created_at', 'u.name as nama_author');

    if (req.user.role !== 'admin') query = query.where('a.is_published', true);
    if (kategori) query = query.where('a.kategori', kategori);
    if (search)   query = query.whereILike('a.judul', `%${search}%`);

    const [{ count }] = await query.clone().count('a.id as count');
    const data = await query.orderBy('a.created_at', 'desc').limit(limit).offset(offset);

    return response.paginated(res, data, { total: parseInt(count), page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(count / limit) });
  } catch (error) { next(error); }
};

exports.artikelGetById = async (req, res, next) => {
  try {
    const data = await db('artikel as a').join('users as u', 'a.author_id', 'u.id')
      .select('a.*', 'u.name as nama_author').where('a.id', req.params.id).first();

    if (!data) return response.notFound(res, 'Artikel tidak ditemukan');
    if (!data.is_published && req.user.role !== 'admin') return response.notFound(res, 'Artikel tidak ditemukan');

    await db('artikel').where({ id: req.params.id }).increment('view_count', 1);
    return response.success(res, { ...data, view_count: data.view_count + 1 });
  } catch (error) { next(error); }
};

exports.artikelCreate = async (req, res, next) => {
  try {
    const { judul, konten, kategori, is_published } = req.body;
    const insertData = { author_id: req.user.id, judul, konten, kategori: kategori || 'umum', is_published: is_published || false };
    if (req.file) insertData.thumbnail_url = `/uploads/photos/${req.file.filename}`;

    const [artikel] = await db('artikel').insert(insertData).returning('*');
    return response.created(res, { artikel }, 'Artikel berhasil dibuat');
  } catch (error) { next(error); }
};

exports.artikelUpdate = async (req, res, next) => {
  try {
    const existing = await db('artikel').where({ id: req.params.id }).first();
    if (!existing) return response.notFound(res, 'Artikel tidak ditemukan');

    const updateData = { ...req.body, updated_at: new Date() };
    if (req.file) updateData.thumbnail_url = `/uploads/photos/${req.file.filename}`;

    const [updated] = await db('artikel').where({ id: req.params.id }).update(updateData).returning('*');
    return response.success(res, { artikel: updated }, 'Artikel berhasil diperbarui');
  } catch (error) { next(error); }
};

exports.artikelDelete = async (req, res, next) => {
  try {
    const existing = await db('artikel').where({ id: req.params.id }).first();
    if (!existing) return response.notFound(res, 'Artikel tidak ditemukan');
    await db('artikel').where({ id: req.params.id }).del();
    return response.success(res, null, 'Artikel berhasil dihapus');
  } catch (error) { next(error); }
};

/* ─────────────── IMUNISASI ─────────────── */

exports.imunisasiGetByBalita = async (req, res, next) => {
  try {
    const { balita_id } = req.params;
    const balita = await db('balita').where({ id: balita_id }).first();
    if (!balita) return response.notFound(res, 'Data balita tidak ditemukan');

    if (req.user.role !== 'admin' && balita.user_id !== req.user.id) return response.forbidden(res);

    const data = await db('riwayat_imunisasi as ri')
      .join('users as u', 'ri.petugas_id', 'u.id')
      .select('ri.*', 'u.name as nama_petugas')
      .where('ri.balita_id', balita_id)
      .orderBy('ri.tanggal_pemberian', 'desc');

    return response.success(res, data);
  } catch (error) { next(error); }
};

exports.imunisasiCreate = async (req, res, next) => {
  try {
    const { balita_id, nama_vaksin, dosis, tanggal_pemberian, umur_bulan, lokasi_suntik, reaksi, tanggal_berikutnya, catatan } = req.body;

    const balita = await db('balita').where({ id: balita_id, is_active: true }).first();
    if (!balita) return response.notFound(res, 'Data balita tidak ditemukan');

    const [imunisasi] = await db('riwayat_imunisasi').insert({
      balita_id, petugas_id: req.user.id, nama_vaksin, dosis: dosis || 1,
      tanggal_pemberian, umur_bulan, lokasi_suntik, reaksi, tanggal_berikutnya, catatan,
    }).returning('*');

    return response.created(res, { imunisasi }, 'Riwayat imunisasi berhasil disimpan');
  } catch (error) { next(error); }
};

/* ─────────────── LAPORAN ─────────────── */

exports.laporanBulanan = async (req, res, next) => {
  try {
    const { bulan, tahun } = req.query;
    if (!bulan || !tahun) return response.error(res, 'Parameter bulan dan tahun wajib diisi', 400);

    const [totals] = await db('penimbangan')
      .whereRaw('EXTRACT(MONTH FROM tanggal_penimbangan) = ?', [bulan])
      .whereRaw('EXTRACT(YEAR FROM tanggal_penimbangan) = ?', [tahun])
      .select(
        db.raw('COUNT(*) as total_penimbangan'),
        db.raw(`COUNT(CASE WHEN kode_status = 'BBU_NORMAL' THEN 1 END) as gizi_baik`),
        db.raw(`COUNT(CASE WHEN kode_status = 'BBU_KURANG' THEN 1 END) as gizi_kurang`),
        db.raw(`COUNT(CASE WHEN kode_status = 'BBU_SANGAT_KURANG' THEN 1 END) as gizi_buruk`),
        db.raw(`COUNT(CASE WHEN kode_status = 'BBU_LEBIH' THEN 1 END) as gizi_lebih`),
        db.raw('ROUND(AVG(berat_badan)::numeric, 2) as rata_berat'),
        db.raw('ROUND(AVG(tinggi_badan)::numeric, 2) as rata_tinggi'),
        db.raw(`COUNT(CASE WHEN vitamin_a = true THEN 1 END) as dapat_vitamin_a`),
        db.raw(`COUNT(CASE WHEN obat_cacing = true THEN 1 END) as dapat_obat_cacing`)
      ).first();

    const totalBalita = await db('balita').where({ is_active: true }).count('id as count').first();
    const balitaDitimbang = await db('penimbangan')
      .whereRaw('EXTRACT(MONTH FROM tanggal_penimbangan) = ?', [bulan])
      .whereRaw('EXTRACT(YEAR FROM tanggal_penimbangan) = ?', [tahun])
      .countDistinct('balita_id as count').first();

    const perBulan = await db('penimbangan')
      .whereRaw('EXTRACT(YEAR FROM tanggal_penimbangan) = ?', [tahun])
      .groupByRaw('EXTRACT(MONTH FROM tanggal_penimbangan)')
      .selectRaw('EXTRACT(MONTH FROM tanggal_penimbangan) as bulan, COUNT(*) as total')
      .orderBy('bulan');

    const detailGizi = await db('penimbangan as p')
      .join('balita as b', 'p.balita_id', 'b.id')
      .whereRaw('EXTRACT(MONTH FROM p.tanggal_penimbangan) = ?', [bulan])
      .whereRaw('EXTRACT(YEAR FROM p.tanggal_penimbangan) = ?', [tahun])
      .whereIn('p.kode_status', ['BBU_KURANG', 'BBU_SANGAT_KURANG'])
      .select('b.nama', 'b.jenis_kelamin', 'b.tanggal_lahir', 'p.berat_badan', 'p.umur_bulan', 'p.z_score_bbu', 'p.status_bbu')
      .orderBy('p.z_score_bbu', 'asc');

    return response.success(res, {
      periode: { bulan: parseInt(bulan), tahun: parseInt(tahun) },
      ringkasan: {
        totalBalitaTerdaftar: parseInt(totalBalita.count),
        balitaDitimbang: parseInt(balitaDitimbang.count),
        cakupanPersen: totalBalita.count > 0
          ? ((balitaDitimbang.count / totalBalita.count) * 100).toFixed(1)
          : 0,
        ...totals,
      },
      trenBulanan: perBulan,
      balitaPerluPerhatian: detailGizi,
    });
  } catch (error) { next(error); }
};

exports.laporanStatusGizi = async (req, res, next) => {
  try {
    const distribusi = await db('penimbangan')
      .select('kode_status', 'status_bbu')
      .count('id as jumlah')
      .groupBy('kode_status', 'status_bbu')
      .orderBy('jumlah', 'desc');

    const distribusiUmur = await db('penimbangan')
      .select(
        db.raw(`
          CASE
            WHEN umur_bulan BETWEEN 0 AND 11 THEN '0-11 bulan'
            WHEN umur_bulan BETWEEN 12 AND 23 THEN '12-23 bulan'
            WHEN umur_bulan BETWEEN 24 AND 35 THEN '24-35 bulan'
            WHEN umur_bulan BETWEEN 36 AND 59 THEN '36-59 bulan'
            ELSE '60+ bulan'
          END as kelompok_umur
        `)
      )
      .count('id as jumlah')
      .avg({ rata_bb: 'berat_badan', rata_tb: 'tinggi_badan' })
      .groupByRaw(`
        CASE
          WHEN umur_bulan BETWEEN 0 AND 11 THEN '0-11 bulan'
          WHEN umur_bulan BETWEEN 12 AND 23 THEN '12-23 bulan'
          WHEN umur_bulan BETWEEN 24 AND 35 THEN '24-35 bulan'
          WHEN umur_bulan BETWEEN 36 AND 59 THEN '36-59 bulan'
          ELSE '60+ bulan'
        END
      `);

    return response.success(res, { distribusiStatusGizi: distribusi, distribusiKelompokUmur: distribusiUmur });
  } catch (error) { next(error); }
};

/* ─────────────── USER MANAGEMENT (Admin) ─────────────── */

exports.userGetAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, role, search } = req.query;
    const offset = (page - 1) * limit;

    let query = db('users').select('id', 'name', 'email', 'role', 'phone', 'nik', 'address', 'rt_rw', 'kelurahan', 'is_active', 'last_login', 'created_at');

    if (role)   query = query.where('role', role);
    if (search) query = query.where((qb) => qb.whereILike('name', `%${search}%`).orWhereILike('email', `%${search}%`).orWhereILike('nik', `%${search}%`));

    const [{ count }] = await query.clone().count('id as count');
    const data = await query.orderBy('created_at', 'desc').limit(limit).offset(offset);

    // Tambahkan jumlah balita per user
    const userIds = data.map(u => u.id);
    const balitaCounts = await db('balita').whereIn('user_id', userIds).where('is_active', true)
      .select('user_id').count('id as count').groupBy('user_id');

    const countMap = {};
    balitaCounts.forEach(b => { countMap[b.user_id] = parseInt(b.count); });
    const enriched = data.map(u => ({ ...u, jumlah_balita: countMap[u.id] || 0 }));

    return response.paginated(res, enriched, { total: parseInt(count), page: parseInt(page), limit: parseInt(limit), totalPages: Math.ceil(count / limit) });
  } catch (error) { next(error); }
};

exports.userToggleStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (id === req.user.id) return response.error(res, 'Tidak dapat menonaktifkan akun sendiri', 400);

    const user = await db('users').where({ id }).first();
    if (!user) return response.notFound(res, 'User tidak ditemukan');

    const [updated] = await db('users').where({ id })
      .update({ is_active: !user.is_active, updated_at: new Date() })
      .returning('id', 'name', 'email', 'role', 'is_active');

    return response.success(res, { user: updated }, `Akun berhasil ${updated.is_active ? 'diaktifkan' : 'dinonaktifkan'}`);
  } catch (error) { next(error); }
};

exports.dashboard = async (req, res, next) => {
  try {
    const now = new Date();
    const bulan = now.getMonth() + 1;
    const tahun = now.getFullYear();

    const [totalBalita]  = await db('balita').where('is_active', true).count('id as count');
    const [totalWarga]   = await db('users').where('role', 'warga').where('is_active', true).count('id as count');
    const [ditimbang]    = await db('penimbangan')
      .whereRaw('EXTRACT(MONTH FROM tanggal_penimbangan) = ?', [bulan])
      .whereRaw('EXTRACT(YEAR FROM tanggal_penimbangan) = ?', [tahun])
      .countDistinct('balita_id as count');
    const [giziKurang]   = await db('penimbangan')
      .whereRaw('EXTRACT(MONTH FROM tanggal_penimbangan) = ?', [bulan])
      .whereRaw('EXTRACT(YEAR FROM tanggal_penimbangan) = ?', [tahun])
      .whereIn('kode_status', ['BBU_KURANG', 'BBU_SANGAT_KURANG'])
      .count('id as count');

    const jadwalMendatang = await db('jadwal')
      .where('tanggal', '>=', db.raw('CURRENT_DATE'))
      .where('is_published', true)
      .orderBy('tanggal', 'asc')
      .limit(3)
      .select('id', 'judul', 'tanggal', 'jam_mulai', 'lokasi', 'jenis');

    const aktivitasTerbaru = await db('penimbangan as p')
      .join('balita as b', 'p.balita_id', 'b.id')
      .select('p.id', 'p.tanggal_penimbangan', 'b.nama as nama_balita', 'p.berat_badan', 'p.status_bbu', 'p.kode_status')
      .orderBy('p.created_at', 'desc').limit(5);

    return response.success(res, {
      statistik: {
        totalBalita: parseInt(totalBalita.count),
        totalWarga: parseInt(totalWarga.count),
        ditimbangBulanIni: parseInt(ditimbang.count),
        giziKurangBulanIni: parseInt(giziKurang.count),
      },
      jadwalMendatang,
      aktivitasTerbaru,
    });
  } catch (error) { next(error); }
};
