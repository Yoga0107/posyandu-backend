const { validationResult } = require('express-validator');
const response = require('../utils/response');

exports.validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map(e => ({ field: e.path, message: e.msg }));
    return response.error(res, 'Validasi gagal', 422, messages);
  }
  next();
};
