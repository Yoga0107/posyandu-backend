const express = require('express');
const router = express.Router();
const authCtrl = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/auth.middleware');
const upload = require('../middleware/upload.middleware');
const { body } = require('express-validator');
const { validate } = require('../middleware/validate.middleware');

const registerRules = [
  body('name').trim().notEmpty().withMessage('Nama wajib diisi'),
  body('email').isEmail().normalizeEmail().withMessage('Format email tidak valid'),
  body('password').isLength({ min: 6 }).withMessage('Password minimal 6 karakter'),
];

const loginRules = [
  body('email').isEmail().normalizeEmail().withMessage('Format email tidak valid'),
  body('password').notEmpty().withMessage('Password wajib diisi'),
];

router.post('/register',        registerRules, validate, authCtrl.register);
router.post('/login',           loginRules, validate, authCtrl.login);
router.post('/refresh-token',   authCtrl.refreshToken);
router.post('/logout',          authenticate, authCtrl.logout);
router.get('/me',               authenticate, authCtrl.getProfile);
router.put('/profile',          authenticate, upload.single('photo'), authCtrl.updateProfile);
router.put('/change-password',  authenticate, authCtrl.changePassword);

module.exports = router;
