const bcrypt = require('bcryptjs');
const jwt    = require('jsonwebtoken');
const db     = require('../utils/db');
const res_   = require('../utils/response');
const logger = require('../utils/logger');

const genTokens = (user) => {
  const payload = { id: user.id, no_hp: user.no_hp, role: user.role };
  const accessToken  = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
  const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET, { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' });
  return { accessToken, refreshToken };
};

const safe = (u) => { const { password_hash, refresh_token, ...rest } = u; return rest; };

/** POST /api/auth/login — login pakai No. HP atau email */
exports.login = async (req, res, next) => {
  try {
    const { identifier, password } = req.body; // identifier = no_hp ATAU email
    if (!identifier || !password) return res_.error(res, 'No. HP/email dan password wajib diisi', 400);

    const user = await db('users')
      .where('no_hp', identifier).orWhere('email', identifier)
      .first();

    if (!user) return res_.unauthorized(res, 'No. HP/email atau password salah');
    if (!user.is_active) return res_.forbidden(res, 'Akun Anda dinonaktifkan. Hubungi RW');

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) return res_.unauthorized(res, 'No. HP/email atau password salah');

    const { accessToken, refreshToken } = genTokens(user);
    await db('users').where({ id: user.id }).update({ refresh_token: refreshToken, last_login: new Date() });

    logger.info(`Login: ${user.no_hp} (${user.role})`);
    return res_.success(res, { user: safe(user), accessToken, refreshToken }, 'Login berhasil');
  } catch (e) { next(e); }
};

/** POST /api/auth/register — Warga: daftar akun sendiri (self sign-up, role dipaksa 'warga') */
exports.register = async (req, res, next) => {
  try {
    const { nama, no_hp, email, password } = req.body;
    if (!nama || !no_hp || !password) {
      return res_.error(res, 'Nama, No. HP, dan password wajib diisi', 400);
    }
    if (password.length < 6) {
      return res_.error(res, 'Password minimal 6 karakter', 400);
    }

    const exists = await db('users').where('no_hp', no_hp).first();
    if (exists) return res_.error(res, 'No. HP sudah terdaftar', 409);

    if (email) {
      const emailExists = await db('users').where('email', email).first();
      if (emailExists) return res_.error(res, 'Email sudah terdaftar', 409);
    }

    const hashed = await bcrypt.hash(password, await bcrypt.genSalt(10));
    const [user] = await db('users').insert({
      nama,
      no_hp,
      email: email || null,
      password_hash: hashed,
      role: 'warga',      // self sign-up selalu jadi role 'warga'
      is_active: true,    // langsung aktif, tidak perlu approval RW
    }).returning('*');

    // Auto-login setelah daftar
    const { accessToken, refreshToken } = genTokens(user);
    await db('users').where({ id: user.id }).update({ refresh_token: refreshToken, last_login: new Date() });

    logger.info(`Register: ${user.no_hp} (warga)`);
    return res_.created(res, { user: safe(user), accessToken, refreshToken }, 'Pendaftaran berhasil');
  } catch (e) { next(e); }
};

/** POST /api/auth/refresh-token */
exports.refreshToken = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res_.unauthorized(res, 'Refresh token diperlukan');
    let decoded;
    try { decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET); }
    catch { return res_.unauthorized(res, 'Refresh token tidak valid atau kedaluwarsa'); }
    const user = await db('users').where({ id: decoded.id, refresh_token: refreshToken, is_active: true }).first();
    if (!user) return res_.unauthorized(res, 'Refresh token tidak dikenali');
    const { accessToken, refreshToken: newRefresh } = genTokens(user);
    await db('users').where({ id: user.id }).update({ refresh_token: newRefresh });
    return res_.success(res, { accessToken, refreshToken: newRefresh }, 'Token diperbarui');
  } catch (e) { next(e); }
};

/** POST /api/auth/logout */
exports.logout = async (req, res, next) => {
  try {
    await db('users').where({ id: req.user.id }).update({ refresh_token: null });
    return res_.success(res, null, 'Logout berhasil');
  } catch (e) { next(e); }
};

/** GET /api/auth/me */
exports.getProfile = async (req, res, next) => {
  try {
    const user = await db('users')
      .where({ id: req.user.id })
      .select('id','nama','email','no_hp','role','is_active','last_login','created_at')
      .first();
    return res_.success(res, { user });
  } catch (e) { next(e); }
};

/** PUT /api/auth/change-password */
exports.changePassword = async (req, res, next) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const user = await db('users').where({ id: req.user.id }).first();
    const match = await bcrypt.compare(oldPassword, user.password_hash);
    if (!match) return res_.error(res, 'Password lama tidak sesuai', 400);
    const hashed = await bcrypt.hash(newPassword, await bcrypt.genSalt(10));
    await db('users').where({ id: req.user.id }).update({ password_hash: hashed, refresh_token: null });
    return res_.success(res, null, 'Password berhasil diubah');
  } catch (e) { next(e); }
};

/** GET /api/auth/users — RW: daftar semua user */
exports.listUsers = async (req, res, next) => {
  try {
    const { role, search, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    // Filter dipisah dari SELECT supaya bisa dipakai ulang untuk query
    // COUNT (tanpa ikut men-select kolom lain) maupun query DATA. Sebelumnya
    // `.clone()` dipakai di atas query yang sudah punya `.select(...)`, jadi
    // `.count()` menambah agregat ke kolom yang sudah di-select tanpa
    // GROUP BY -> error dari PostgreSQL ("column must appear in GROUP BY").
    const applyFilters = (qb) => {
      if (role)   qb = qb.where('role', role);
      if (search) qb = qb.where(b => b.whereILike('nama', `%${search}%`).orWhere('no_hp', 'like', `%${search}%`));
      return qb;
    };

    const [{ count }] = await applyFilters(db('users')).count('id as count');
    const data = await applyFilters(db('users'))
      .select('id', 'nama', 'email', 'no_hp', 'role', 'is_active', 'last_login', 'created_at')
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);

    return res_.paginated(res, data, { total: parseInt(count), page: +page, limit: +limit, totalPages: Math.ceil(count / limit) });
  } catch (e) { next(e); }
};

/** POST /api/auth/users — RW: buat akun kader/warga */
exports.createUser = async (req, res, next) => {
  try {
    const { nama, no_hp, email, password, role } = req.body;
    if (!['kader','warga'].includes(role)) return res_.error(res, 'Role hanya boleh kader atau warga', 400);
    const exists = await db('users').where('no_hp', no_hp).first();
    if (exists) return res_.error(res, 'No. HP sudah terdaftar', 409);
    const hashed = await bcrypt.hash(password || 'Posyandu@123', await bcrypt.genSalt(10));
    const [user] = await db('users').insert({ nama, no_hp, email, password_hash: hashed, role }).returning('*');
    return res_.created(res, { user: safe(user) }, 'Akun berhasil dibuat');
  } catch (e) { next(e); }
};

/** PATCH /api/auth/users/:id/toggle — RW: aktif/nonaktifkan */
exports.toggleUser = async (req, res, next) => {
  try {
    const user = await db('users').where({ id: req.params.id }).first();
    if (!user) return res_.notFound(res, 'User tidak ditemukan');
    if (user.id === req.user.id) return res_.error(res, 'Tidak bisa menonaktifkan akun sendiri', 400);
    const [updated] = await db('users').where({ id: req.params.id })
      .update({ is_active: !user.is_active }).returning('id','nama','role','is_active');
    return res_.success(res, { user: updated }, `Akun ${updated.is_active ? 'diaktifkan' : 'dinonaktifkan'}`);
  } catch (e) { next(e); }
};