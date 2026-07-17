require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const morgan  = require('morgan');
const path    = require('path');

const logger   = require('./utils/logger');
const db       = require('./utils/db');
const apiRoutes = require('./routes/index.routes');
const { errorHandler, notFoundHandler } = require('./middleware/error.middleware');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.FRONTEND_URL || '*', credentials: true, methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'] }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev', { stream: { write: (m) => logger.info(m.trim()) } }));
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

app.get('/health', async (req, res) => {
  try {
    await db.raw('SELECT 1');
    res.json({ status: 'ok', app: 'POS Yandu (Ryan ERD)', database: 'connected', timestamp: new Date().toISOString() });
  } catch (e) {
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

app.use('/api', apiRoutes);
app.get('/', (_, res) => res.json({ message: 'POS Yandu API', version: '2.0.0 (Ryan ERD)', health: '/health' }));

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, async () => {
  try { await db.raw('SELECT 1'); logger.info('✅ PostgreSQL terhubung'); }
  catch (e) { logger.error(`❌ DB error: ${e.message}`); }
  logger.info(`🚀 Server: http://localhost:${PORT}`);
});

module.exports = app;
