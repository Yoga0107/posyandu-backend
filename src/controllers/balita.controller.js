const db = require('../utils/db');
const response = require('../utils/response');

/**
 * GET /api/balita
 * Admin: semua balita | Warga: balita miliknya saja
 */
exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search, status } = req.query;
    const offset = (page - 1) * limit;

    let query = db('balita as b')
      .join('users as u', 'b.user_id', 'u.id')
      .select(
        'b.*',
        'u.name as nama_orang_tua',
        'u.phone as phone_orang_tua',
        db.raw(`EXTRACT(YEAR FROM AGE(b.tanggal_lahir)) * 12 + EXTRACT(MONTH FROM AGE(b.tanggal_lahir)) AS umur_bulan`)
      );

    // Role filter
    if (req.user.role !== 'admin') {
      query = query.where('b.user_id', req.user.id);
    }

    if (search) {
      query = query.where((qb) => {
        qb.whereILike('b.nama', `%${search}%`)
          .orWhereILike('b.nik', `%${search}%`)
          .orWhereILike('u.name', `%${search}%`);
      });
    }

    if (status !== undefined) {
      query = query.where('b.is_active', status === 'true');
    }

    const [{ count }] = await query.clone().count('b.id as count');
    const data = await query.orderBy('b.created_at', 'desc').limit(limit).offset(offset);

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
 * GET /api/balita/:id
 */
exports.getById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const balita = await db('balita as b')
      .join('users as u', 'b.user_id', 'u.id')
      .select(
        'b.*',
        'u.name as nama_orang_tua',
        'u.phone as phone_orang_tua',
        'u.address as alamat_orang_tua',
        db.raw(`EXTRACT(YEAR FROM AGE(b.tanggal_lahir)) * 12 + EXTRACT(MONTH FROM AGE(b.tanggal_lahir)) AS umur_bulan`)
      )
      .where('b.id', id)
      .first();

    if (!balita) return response.notFound(res, 'Data balita tidak ditemukan');

    // Warga hanya bisa lihat miliknya
    if (req.user.role !== 'admin' && balita.user_id !== req.user.id) {
      return response.forbidden(res);
    }

    // Ambil penimbangan terakhir
    const penimbanganTerakhir = await db('penimbangan')
      .where({ balita_id: id })
      .orderBy('tanggal_penimbangan', 'desc')
      .first();

    // Ambil riwayat imunisasi terakhir
    const imunisasiTerakhir = await db('riwayat_imunisasi')
      .where({ balita_id: id })
      .orderBy('tanggal_pemberian', 'desc')
      .limit(5);

    return response.success(res, { balita, penimbanganTerakhir, imunisasiTerakhir });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/balita
 * Admin: bisa daftarkan untuk siapapun | Warga: daftarkan untuk dirinya sendiri
 */
exports.create = async (req, res, next) => {
  try {
    const {
      nama, nik, nomor_kk, jenis_kelamin, tanggal_lahir, tempat_lahir,
      status_kelahiran, berat_lahir, panjang_lahir, golongan_darah,
      nama_ayah, nama_ibu, catatan,
      user_id, // hanya admin yang bisa isi ini
    } = req.body;

    // Tentukan pemilik
    const ownerId = req.user.role === 'admin' && user_id ? user_id : req.user.id;

    // Cek NIK duplikat
    if (nik) {
      const exists = await db('balita').where({ nik }).first();
      if (exists) return response.error(res, 'NIK balita sudah terdaftar', 409);
    }

    const insertData = {
      user_id: ownerId, nama, nik, nomor_kk, jenis_kelamin, tanggal_lahir,
      tempat_lahir, status_kelahiran, berat_lahir, panjang_lahir, golongan_darah,
      nama_ayah, nama_ibu, catatan,
    };

    if (req.file) {
      insertData.photo_url = `/uploads/photos/${req.file.filename}`;
    }

    const [balita] = await db('balita').insert(insertData).returning('*');

    return response.created(res, { balita }, 'Data balita berhasil didaftarkan');
  } catch (error) {
    next(error);
  }
};

/**
 * PUT /api/balita/:id
 */
exports.update = async (req, res, next) => {
  try {
    const { id } = req.params;

    const balita = await db('balita').where({ id }).first();
    if (!balita) return response.notFound(res, 'Data balita tidak ditemukan');

    if (req.user.role !== 'admin' && balita.user_id !== req.user.id) {
      return response.forbidden(res);
    }

    const updateData = { ...req.body, updated_at: new Date() };
    // Warga tidak bisa ubah user_id
    if (req.user.role !== 'admin') delete updateData.user_id;

    if (req.file) {
      updateData.photo_url = `/uploads/photos/${req.file.filename}`;
    }

    const [updated] = await db('balita').where({ id }).update(updateData).returning('*');
    return response.success(res, { balita: updated }, 'Data balita berhasil diperbarui');
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/balita/:id  (soft delete - admin only)
 */
exports.delete = async (req, res, next) => {
  try {
    const { id } = req.params;
    const balita = await db('balita').where({ id }).first();
    if (!balita) return response.notFound(res, 'Data balita tidak ditemukan');

    await db('balita').where({ id }).update({ is_active: false, updated_at: new Date() });
    return response.success(res, null, 'Data balita berhasil dinonaktifkan');
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/balita/:id/grafik
 * Grafik pertumbuhan balita (data untuk chart)
 */
exports.getGrafik = async (req, res, next) => {
  try {
    const { id } = req.params;

    const balita = await db('balita').where({ id }).first();
    if (!balita) return response.notFound(res, 'Data balita tidak ditemukan');

    if (req.user.role !== 'admin' && balita.user_id !== req.user.id) {
      return response.forbidden(res);
    }

    const penimbangan = await db('penimbangan')
      .where({ balita_id: id })
      .orderBy('tanggal_penimbangan', 'asc')
      .select('tanggal_penimbangan', 'umur_bulan', 'berat_badan', 'tinggi_badan', 'lila', 'z_score_bbu', 'z_score_tbu', 'kode_status');

    return response.success(res, { balita, grafik: penimbangan });
  } catch (error) {
    next(error);
  }
};
