const express = require('express');
const router  = express.Router();

const { authenticate, authorize } = require('../middleware/auth.middleware');
const authCtrl        = require('../controllers/auth.controller');
const wargaCtrl       = require('../controllers/warga.controller');
const kunjunganCtrl   = require('../controllers/kunjungan.controller');
const pemeriksaanCtrl = require('../controllers/pemeriksaan.controller');
const jadwalCtrl      = require('../controllers/jadwal.controller');

const rwKader = authorize('rw', 'kader');
const rwOnly  = authorize('rw');
const allAuth = authenticate;

/* ─── AUTH ─── */
router.post('/auth/login',                    authCtrl.login);
router.post('/auth/register',                 authCtrl.register);
router.post('/auth/refresh-token',            authCtrl.refreshToken);
router.post('/auth/logout',       allAuth,    authCtrl.logout);
router.get ('/auth/me',           allAuth,    authCtrl.getProfile);
router.put ('/auth/change-password', allAuth, authCtrl.changePassword);

/* ─── USER MANAGEMENT (RW) ─── */
router.get   ('/users',           allAuth, rwOnly,    authCtrl.listUsers);
router.post  ('/users',           allAuth, rwOnly,    authCtrl.createUser);
router.patch ('/users/:id/toggle',allAuth, rwOnly,    authCtrl.toggleUser);

/* ─── WARGA ─── */
router.get  ('/warga',            allAuth,           wargaCtrl.getAll);
router.get  ('/warga/:id',        allAuth,           wargaCtrl.getById);
router.post ('/warga',            allAuth,           wargaCtrl.create);
router.put  ('/warga/:id',        allAuth,           wargaCtrl.update);
router.patch('/warga/:id/verify', allAuth, rwKader,  wargaCtrl.verify);
router.get  ('/warga/:id/grafik', allAuth,           wargaCtrl.getGrafik);
router.delete('/warga/:id',       allAuth, rwOnly,   wargaCtrl.remove);

/* ─── JADWAL KEGIATAN ─── */
router.get   ('/jadwal',          allAuth,           jadwalCtrl.getAll);
router.get   ('/jadwal/:id',      allAuth,           jadwalCtrl.getById);
router.post  ('/jadwal',          allAuth, rwKader,  jadwalCtrl.create);
router.put   ('/jadwal/:id',      allAuth, rwKader,  jadwalCtrl.update);
router.delete('/jadwal/:id',      allAuth, rwOnly,   jadwalCtrl.delete);

/* ─── MENU PMT ─── */
router.post  ('/jadwal/:jadwal_id/menu',    allAuth, rwKader, jadwalCtrl.addMenu);
router.delete('/jadwal/menu/:menu_id',      allAuth, rwKader, jadwalCtrl.deleteMenu);

/* ─── KUNJUNGAN (MEJA 1 & 4) ─── */
router.get  ('/kunjungan',                  allAuth,           kunjunganCtrl.getAll);
router.get  ('/kunjungan/hari-ini',         allAuth, rwKader,  kunjunganCtrl.statusHariIni);
router.post ('/kunjungan/checkin',          allAuth, rwKader,  kunjunganCtrl.checkin);
router.patch('/kunjungan/:id/pmt',          allAuth, rwKader,  kunjunganCtrl.konfirmasiPMT);

/* ─── PEMERIKSAAN BALITA (MEJA 2-3) ─── */
router.post('/pemeriksaan/balita',          allAuth, rwKader,  pemeriksaanCtrl.createBalita);
router.put ('/pemeriksaan/balita/:id',      allAuth, rwKader,  pemeriksaanCtrl.updateBalita);

/* ─── PEMERIKSAAN POSBINDU (MEJA 2-3) ─── */
router.post('/pemeriksaan/posbindu',        allAuth, rwKader,  pemeriksaanCtrl.createPosbindu);
router.put ('/pemeriksaan/posbindu/:id',    allAuth, rwKader,  pemeriksaanCtrl.updatePosbindu);

/* ─── DASHBOARD & LAPORAN ─── */
router.get('/dashboard',          allAuth, rwKader,  jadwalCtrl.dashboard);
router.get('/laporan/bulanan',    allAuth, rwKader,  jadwalCtrl.laporanBulanan);

module.exports = router;