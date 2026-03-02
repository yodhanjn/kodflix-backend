require('dotenv').config();

const required = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET'];
const missing = required.filter((key) => !process.env[key]?.trim());
if (missing.length) {
  console.error('Missing required env vars:', missing.join(', '));
  console.error('Copy backend/.env.example to backend/.env and set your Aiven MySQL credentials and JWT_SECRET.');
  process.exit(1);
}

const express = require('express');
const cors = require('cors');
const pool = require('./db/connection');
const authRoutes = require('./routes/authRoutes');

const CREATE_USERS_TABLE = `
CREATE TABLE IF NOT EXISTS users (
  uid INT PRIMARY KEY AUTO_INCREMENT,
  uname VARCHAR(255) NOT NULL UNIQUE,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(50) NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER'
)
`;

const app = express();
const PORT = process.env.PORT || 5001;

// Ensure users table exists (runs once; needed for Vercel serverless)
const tableReady = pool.execute(CREATE_USERS_TABLE).catch((err) => {
  console.error('Failed to ensure users table:', err.message);
});

app.use(async (req, res, next) => {
  await tableReady;
  next();
});

// Allow frontend origin(s) — set FRONTEND_ORIGIN in Vercel to your frontend URL (comma-separated for multiple)
const frontendOrigins = process.env.FRONTEND_ORIGIN
  ? process.env.FRONTEND_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : ['http://localhost:5173'];
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // same-origin or non-browser
    if (frontendOrigins.includes(origin) || frontendOrigins.includes('*')) return cb(null, true);
    return cb(null, false);
  },
  credentials: true,
}));
app.use(express.json());
app.use('/', authRoutes);

app.get('/health', (req, res) => {
  res.json({ ok: true });
});

// Export for Vercel serverless
module.exports = app;

// Run local server when not on Vercel
if (!process.env.VERCEL) {
  (async () => {
    await tableReady;
    console.log('Database ready (users table exists).');
    const server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Set PORT in .env to another value (e.g. 5002).`);
      }
      throw err;
    });
  })();
}
