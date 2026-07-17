const logger = require('../utils/logger');

/**
 * Global error handler middleware
 */
const errorHandler = (err, req, res, next) => {
  logger.error(`${err.message}`, {
    stack: err.stack,
    path: req.path,
    method: req.method,
    body: req.body,
  });

  // Multer file size error
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      status: 'error',
      message: 'Ukuran file terlalu besar. Maksimal 5MB',
    });
  }

  // Multer file type error
  if (err.code === 'INVALID_FILE_TYPE') {
    return res.status(400).json({
      status: 'error',
      message: 'Format file tidak didukung. Gunakan JPG, PNG, atau WebP',
    });
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ status: 'error', message: 'Token tidak valid' });
  }

  // Knex / DB errors
  if (err.code === '23505') {
    return res.status(409).json({ status: 'error', message: 'Data sudah ada (duplikat)' });
  }
  if (err.code === '23503') {
    return res.status(400).json({ status: 'error', message: 'Data referensi tidak ditemukan' });
  }

  // Default
  const statusCode = err.statusCode || 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'Terjadi kesalahan pada server'
    : err.message;

  return res.status(statusCode).json({ status: 'error', message });
};

/**
 * 404 Not Found handler
 */
const notFoundHandler = (req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Route ${req.method} ${req.path} tidak ditemukan`,
  });
};

module.exports = { errorHandler, notFoundHandler };
