/**
 * Standar format response API
 */
const response = {
  success: (res, data = null, message = 'Berhasil', statusCode = 200) => {
    return res.status(statusCode).json({
      status: 'success',
      message,
      data,
    });
  },

  created: (res, data = null, message = 'Data berhasil dibuat') => {
    return res.status(201).json({
      status: 'success',
      message,
      data,
    });
  },

  error: (res, message = 'Terjadi kesalahan', statusCode = 500, errors = null) => {
    const body = { status: 'error', message };
    if (errors) body.errors = errors;
    return res.status(statusCode).json(body);
  },

  notFound: (res, message = 'Data tidak ditemukan') => {
    return res.status(404).json({ status: 'error', message });
  },

  unauthorized: (res, message = 'Tidak terotorisasi') => {
    return res.status(401).json({ status: 'error', message });
  },

  forbidden: (res, message = 'Akses ditolak') => {
    return res.status(403).json({ status: 'error', message });
  },

  paginated: (res, data, pagination, message = 'Berhasil') => {
    return res.status(200).json({
      status: 'success',
      message,
      data,
      pagination,
    });
  },
};

module.exports = response;
