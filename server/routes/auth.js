import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import pool from '../db.js';
import { signToken, requireAuth } from '../auth.js';
import { sendOtpEmail } from '../email.js';

const router = Router();

// ── POST /api/auth/login (password-based) ─────────────────────────────────────
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
  const user = rows[0];
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signToken({ id: user.id, email: user.email, role: user.role });
  res.json({ token, user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role } });
});

// ── POST /api/auth/request-otp — send OTP to email ───────────────────────────
router.post('/request-otp', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });

  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
  // Always respond the same way to avoid email enumeration
  if (!rows[0]) return res.json({ ok: true });

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const otp_hash = await bcrypt.hash(otp, 8);
  const expires_at = new Date(Date.now() + 10 * 60 * 1000); // 10 min

  // Invalidate any previous OTPs for this email
  await pool.query('UPDATE login_otps SET used=true WHERE email=$1 AND used=false', [email.toLowerCase()]);
  await pool.query(
    'INSERT INTO login_otps (email, otp_hash, expires_at) VALUES ($1,$2,$3)',
    [email.toLowerCase(), otp_hash, expires_at]
  );

  try {
    await sendOtpEmail(email.toLowerCase(), otp);
  } catch (err) {
    console.error('[OTP email error]', err.message);
    return res.status(500).json({ error: 'Failed to send email. Check SMTP configuration.' });
  }

  res.json({ ok: true });
});

// ── POST /api/auth/verify-otp — verify OTP and return JWT ────────────────────
router.post('/verify-otp', async (req, res) => {
  const { email, otp } = req.body;
  if (!email || !otp) return res.status(400).json({ error: 'Email and OTP required' });

  const { rows } = await pool.query(
    'SELECT * FROM login_otps WHERE email=$1 AND used=false AND expires_at > NOW() ORDER BY created_at DESC LIMIT 1',
    [email.toLowerCase()]
  );
  const record = rows[0];
  if (!record) return res.status(401).json({ error: 'Invalid or expired code' });

  const valid = await bcrypt.compare(String(otp), record.otp_hash);
  if (!valid) return res.status(401).json({ error: 'Invalid or expired code' });

  await pool.query('UPDATE login_otps SET used=true WHERE id=$1', [record.id]);

  const { rows: userRows } = await pool.query('SELECT * FROM users WHERE email=$1', [email.toLowerCase()]);
  const user = userRows[0];
  if (!user) return res.status(401).json({ error: 'User not found' });

  const token = signToken({ id: user.id, email: user.email, role: user.role });
  res.json({ token, user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role } });
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────────
router.get('/me', async (req, res) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { default: jwt } = await import('jsonwebtoken');
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'change-me-in-production');
    const { rows } = await pool.query('SELECT id,email,full_name,role FROM users WHERE id=$1', [payload.id]);
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json(rows[0]);
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
});

// ── Admin-only user management ────────────────────────────────────────────────

// GET /api/auth/users
router.get('/users', requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, email, full_name, role, created_at FROM users ORDER BY created_at ASC'
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/users — create user
router.post('/users', requireAuth, async (req, res) => {
  const { email, password, full_name, role = 'viewer' } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
  if (existing.rows.length > 0) return res.status(409).json({ error: 'User already exists' });

  const password_hash = await bcrypt.hash(password, 10);
  const { rows } = await pool.query(
    'INSERT INTO users (email, password_hash, full_name, role) VALUES ($1,$2,$3,$4) RETURNING id,email,full_name,role,created_at',
    [email.toLowerCase(), password_hash, full_name || '', role]
  );
  res.status(201).json(rows[0]);
});

// DELETE /api/auth/users/:id
router.delete('/users/:id', requireAuth, async (req, res) => {
  if (req.user.id === req.params.id) return res.status(400).json({ error: 'Cannot delete your own account' });
  try {
    await pool.query('DELETE FROM users WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/auth/users/:id/password — reset password
router.patch('/users/:id/password', requireAuth, async (req, res) => {
  const { password } = req.body;
  if (!password) return res.status(400).json({ error: 'Password required' });
  try {
    const password_hash = await bcrypt.hash(password, 10);
    await pool.query('UPDATE users SET password_hash=$1, updated_at=NOW() WHERE id=$2', [password_hash, req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
