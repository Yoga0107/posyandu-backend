require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');

const logger = require('./utils/logger');
const db = require('./utils/db');
const apiRoutes = require('./routes/index.routes');
const {
  errorHandler,
  notFoundHandler,
} = require('./middleware/error.middleware');

const app = express();
const PORT = process.env.PORT || 3000;

// FIX: matikan ETag bawaan Express supaya API tidak membalas 304 (kosong)
// untuk data yang sering berubah seperti jadwal/dashboard/warga.
app.disable('etag');

// Security
app.use(
  helmet({
    contentSecurityPolicy: false, // dimatikan supaya Swagger UI (/api-docs) bisa jalan (perlu inline script/style)
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
  })
);

// CORS
app.use(
  cors({
    origin: true, // otomatis mengizinkan origin yang melakukan request
    credentials: false, // ubah ke true hanya jika menggunakan cookie/session
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// Body Parser
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// FIX: pastikan response API untuk data dinamis tidak di-cache oleh browser/app,
// supaya tidak ada lagi 304 Not Modified untuk endpoint seperti /api/jadwal, /api/dashboard.
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate");
  next();
});

// Logger
app.use(
  morgan("dev", {
    stream: {
      write: (message) => logger.info(message.trim()),
    },
  })
);

// Static Files
app.use(
  "/uploads",
  express.static(path.join(process.cwd(), "uploads"))
);

// Health Check
app.get("/health", async (req, res) => {
  try {
    await db.raw("SELECT 1");

    res.json({
      status: "ok",
      app: "POS Yandu (Ryan ERD)",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch (e) {
    res.status(503).json({
      status: "error",
      database: "disconnected",
    });
  }
});

// API Documentation (Swagger UI)
app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    customSiteTitle: "POS Yandu API Docs",
  })
);
// Ekspos spec mentah (berguna untuk import ke Postman/Insomnia)
app.get("/api-docs.json", (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.send(swaggerSpec);
});

// API Routes
app.use("/api", apiRoutes);

// Root
app.get("/", (req, res) => {
  res.json({
    message: "POS Yandu API",
    version: "2.0.0 (Ryan ERD)",
    health: "/health",
    docs: "/api-docs",
  });
});

// Error Handler
app.use(notFoundHandler);
app.use(errorHandler);

// Start Server
app.listen(PORT, "0.0.0.0", async () => {
  try {
    await db.raw("SELECT 1");
    logger.info("✅ PostgreSQL terhubung");
  } catch (e) {
    logger.error(`❌ DB error: ${e.message}`);
  }

  logger.info(`🚀 Server running at http://localhost:${PORT}`);
});

module.exports = app;