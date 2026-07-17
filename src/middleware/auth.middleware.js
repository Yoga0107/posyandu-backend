const jwt  = require('jsonwebtoken');
const res_ = require('../utils/response');
const db   = require('../utils/db');

exports.authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer '))
      return res_.unauthorized(res, 'Token tidak ditemukan. Silakan login');
    const token = header.split(' ')[1];
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (e) {
      if (e.name === 'TokenExpiredError') return res_.unauthorized(res, 'Sesi habis. Silakan login kembali');
      return res_.unauthorized(res, 'Token tidak valid');
    }
    const user = await db('users')
      .where({ id: decoded.id, is_active: true })
      .select('id', 'nama', 'no_hp', 'email', 'role', 'is_active')
      .first();
    if (!user) return res_.unauthorized(res, 'Akun tidak ditemukan atau tidak aktif');
    req.user = user;
    next();
  } catch (e) {
    return res_.error(res, 'Kesalahan autentikasi', 500);
  }
};

exports.authorize = (...roles) => (req, res, next) => {
  if (!req.user) return res_.unauthorized(res);
  if (!roles.includes(req.user.role))
    return res_.forbidden(res, `Hanya ${roles.join(' / ')} yang dapat mengakses fitur ini`);
  next();
};
