import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import authRouter from './routes/auth.js';
import entitiesRouter from './routes/entities.js';
import functionsRouter from './routes/functions/index.js';
import { requireAuth } from './auth.js';
import pool from './db.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'change-me-in-production') {
  console.warn('WARNING: JWT_SECRET is not set. Set it in your .env or Render environment variables.');
}

// Auto-create or sync admin account from ADMIN_EMAIL + ADMIN_PASSWORD env vars
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  const hash  = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
  await pool.query(`
    INSERT INTO users (email, password_hash, full_name, role)
    VALUES ($1, $2, 'Admin', 'admin')
    ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'admin', updated_at = NOW()
  `, [email, hash]);
  console.log(`Admin account ready: ${email}`);
}

const app = express();
const PORT = process.env.PORT || 3001;

const allowedOrigins = process.env.ALLOWED_ORIGIN
  ? process.env.ALLOWED_ORIGIN.split(',').map(o => o.trim())
  : true;

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '10mb' }));

// Health check
app.get('/health', (_req, res) => res.json({ ok: true }));

// Auth routes (no auth required)
app.use('/api/auth', authRouter);

// All entity and function routes require a valid JWT
app.use('/api/entities', requireAuth, entitiesRouter);
app.use('/api/functions', requireAuth, functionsRouter);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
