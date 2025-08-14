import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { nanoid } from 'nanoid';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  initializeDatabase,
  createUser,
  getUserByEmail,
  setUserOtp,
  verifyUser,
  insertDetection,
  listDetections,
  upsertDailySeries,
  getDailySeries,
} from './db.js';

// Env
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

// Initialize database
initializeDatabase();

// Storage for image uploads (memory)
const upload = multer({ storage: multer.memoryStorage() });

// Utilities
const JWT_SECRET = process.env.JWT_SECRET || 'dev_fixzen_secret_change_me';

// Optional mailer
let mailer = null;
if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
  mailer = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Boolean(process.env.SMTP_SECURE === 'true'),
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

function generateOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}
function sanitizeNumber(n) {
  if (n === undefined || n === null || n === '') return null;
  const parsed = Number(n);
  return Number.isFinite(parsed) ? parsed : null;
}
function generateDailySeries(days = 12) {
  const series = [];
  let healed = 0;
  for (let i = days - 1; i >= 0; i -= 1) {
    const poured = +(Math.random() * 3 + 1).toFixed(2);
    const increment = +(Math.random() * 8 + 2).toFixed(1);
    healed = Math.min(100, +(healed + increment).toFixed(1));
    const d = new Date();
    d.setDate(d.getDate() - i);
    series.push({
      date: d.toISOString().slice(0, 10),
      healedPercent: healed,
      waterLiters: poured,
    });
  }
  return series;
}

// Health
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Auth: Signup (sends OTP)
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, contact, password } = req.body || {};
    if (!name || !email || !contact || !password) {
      return res.status(400).json({ ok: false, error: 'Missing required fields' });
    }
    const existing = getUserByEmail(email.toLowerCase());
    if (existing) {
      return res.status(409).json({ ok: false, error: 'User already exists' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const otp = generateOtp();
    const otpExpiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    createUser({ name, email: email.toLowerCase(), contact, passwordHash, otp, otpExpiresAt });
    // Send email if mailer configured, otherwise log for dev
    const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@fixzen.local';
    if (mailer) {
      try {
        await mailer.sendMail({
          from,
          to: email,
          subject: 'Your FixZen OTP Code',
          text: `Your verification code is ${otp}. It expires in 10 minutes.`,
          html: `<p>Your verification code is <b>${otp}</b>. It expires in 10 minutes.</p>`,
        });
        if (process.env.LOG_OTP === 'true') {
          console.log(`[FixZen] OTP for ${email}: ${otp}`);
        }
        return res.status(201).json({ ok: true, message: 'OTP sent to email' });
      } catch (e) {
        console.error('Failed to send email. Falling back to console log.', e);
      }
    }
    console.log(`[FixZen] OTP for ${email}: ${otp}`);
    return res.status(201).json({ ok: true, message: 'OTP sent (dev: logged to server)' });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Signup failed' });
  }
});

// Auth: Verify OTP
app.post('/api/auth/verify-otp', (req, res) => {
  const { email, otp } = req.body || {};
  if (!email || !otp) return res.status(400).json({ ok: false, error: 'Missing email or OTP' });
  const user = getUserByEmail(email.toLowerCase());
  if (!user) return res.status(404).json({ ok: false, error: 'User not found' });
  if (user.is_verified) return res.json({ ok: true, message: 'Already verified' });
  if (user.otp !== otp || Date.now() > (user.otp_expires_at ?? 0)) {
    return res.status(400).json({ ok: false, error: 'Invalid or expired OTP' });
  }
  verifyUser(email.toLowerCase());
  return res.json({ ok: true, message: 'Account verified' });
});

// Auth: Resend OTP
app.post('/api/auth/resend-otp', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ ok: false, error: 'Missing email' });
  const user = getUserByEmail(email.toLowerCase());
  if (!user) return res.status(404).json({ ok: false, error: 'User not found' });
  const otp = generateOtp();
  setUserOtp(email.toLowerCase(), otp, Date.now() + 10 * 60 * 1000);
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@fixzen.local';
  if (mailer) {
    mailer
      .sendMail({
        from,
        to: email,
        subject: 'Your FixZen OTP Code (Resent)',
        text: `Your verification code is ${otp}. It expires in 10 minutes.`,
        html: `<p>Your verification code is <b>${otp}</b>. It expires in 10 minutes.</p>`,
      })
      .then(() => {
        if (process.env.LOG_OTP === 'true') {
          console.log(`[FixZen] OTP (resend) for ${email}: ${otp}`);
        }
        res.json({ ok: true, message: 'OTP resent to email' });
      })
      .catch((e) => {
        console.error('Failed to resend email. Falling back to console log.', e);
        console.log(`[FixZen] OTP (resend) for ${email}: ${otp}`);
        res.json({ ok: true, message: 'OTP resent (dev: logged to server)' });
      });
  } else {
    console.log(`[FixZen] OTP (resend) for ${email}: ${otp}`);
    return res.json({ ok: true, message: 'OTP resent (dev: logged to server)' });
  }
});

// Auth: Login
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ ok: false, error: 'Missing credentials' });
  const user = getUserByEmail(email.toLowerCase());
  if (!user) return res.status(404).json({ ok: false, error: 'User not found' });
  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) return res.status(401).json({ ok: false, error: 'Invalid credentials' });
  if (!user.is_verified) return res.status(403).json({ ok: false, error: 'Account not verified' });
  const token = jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  return res.json({ ok: true, token, user: { id: user.id, name: user.name, email: user.email, contact: user.contact } });
});

// Crack detection: upload + simulated analysis
app.post('/api/analyze', upload.single('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ ok: false, error: 'Image is required' });
  const isCrack = true; // simulate
  const lengthMm = +(Math.random() * 200 + 20).toFixed(1);
  const widthMm = +(Math.random() * 10 + 0.5).toFixed(2);
  const latitude = sanitizeNumber(req.body?.latitude);
  const longitude = sanitizeNumber(req.body?.longitude);
  return res.status(201).json({
    ok: true,
    result: {
      isCrack,
      lengthMm,
      widthMm,
      latitude,
      longitude,
      timestamp: new Date().toISOString(),
      image: { originalname: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size },
    },
  });
});

// Post a detection record for a specific crack
app.post('/api/cracks/:id/detections', upload.single('image'), (req, res) => {
  const { id } = req.params;
  const { latitude, longitude, lengthMm, widthMm } = req.body || {};
  const record = {
    crackId: id,
    ts: new Date().toISOString(),
    latitude: sanitizeNumber(latitude),
    longitude: sanitizeNumber(longitude),
    lengthMm: sanitizeNumber(lengthMm) ?? +(Math.random() * 200 + 20).toFixed(1),
    widthMm: sanitizeNumber(widthMm) ?? +(Math.random() * 10 + 0.5).toFixed(2),
    image: req.file ? { originalname: req.file.originalname, mimetype: req.file.mimetype, size: req.file.size } : null,
  };
  const { id: detectionId } = insertDetection(record);
  return res.status(201).json({ ok: true, record: { id: detectionId, ...record } });
});

// Get detection records for a crack
app.get('/api/cracks/:id/detections', (req, res) => {
  const { id } = req.params;
  const list = listDetections(id);
  return res.json({ ok: true, crackId: id, detections: list });
});

// Get or synthesize daily data for a crack
app.get('/api/cracks/:id/daily', (req, res) => {
  const { id } = req.params;
  const days = Number(req.query.days || 12);
  let data = getDailySeries(id);
  if (!data || data.length === 0) {
    const series = generateDailySeries(days);
    upsertDailySeries(id, series);
    data = getDailySeries(id);
  }
  return res.json({ ok: true, crackId: id, data });
});

// Simple prediction endpoint (linear fit over healedPercent trend)
app.post('/api/cracks/:id/predict', (req, res) => {
  const { id } = req.params; // eslint-disable-line no-unused-vars
  const { series } = req.body || {};
  if (!Array.isArray(series) || series.length < 2) {
    return res.json({ ok: true, days: null });
  }
  const xs = series.map((_, i) => i);
  const ys = series.map((p) => Number(p.healedPercent || 0));
  const n = xs.length;
  const sumX = xs.reduce((a, b) => a + b, 0);
  const sumY = ys.reduce((a, b) => a + b, 0);
  const sumXY = xs.reduce((a, b, i) => a + b * ys[i], 0);
  const sumXX = xs.reduce((a, b) => a + b * b, 0);
  const denom = n * sumXX - sumX * sumX || 1;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  if (slope <= 0) return res.json({ ok: true, days: null });
  const t = (100 - intercept) / slope;
  const remaining = Math.max(0, Math.ceil(t - (n - 1)));
  return res.json({ ok: true, days: remaining, slope, intercept });
});

// Sample notifications (optional)
app.get('/api/notifications', (req, res) => {
  const now = new Date();
  const items = [
    { id: nanoid(6), type: 'critical', title: 'Critical Alert', message: 'Crack C-140 requires immediate attention', time: new Date(now.getTime() - 5 * 60 * 1000).toISOString() },
    { id: nanoid(6), type: 'info', title: 'System Update', message: 'Healing efficiency improved by 15%', time: new Date(now.getTime() - 60 * 60 * 1000).toISOString() },
    { id: nanoid(6), type: 'success', title: 'Maintenance Complete', message: 'Sector B maintenance finished', time: new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString() },
  ];
  return res.json({ ok: true, items });
});

// Serve static frontend
const publicDir = path.resolve(__dirname, '..');
app.use(express.static(publicDir));

// Fallback to index.html for root
app.get('/', (req, res) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`FixZen backend listening on http://localhost:${PORT}`));



