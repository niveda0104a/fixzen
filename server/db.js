import Database from 'better-sqlite3';
import { nanoid } from 'nanoid';

const db = new Database('fixzen.db');
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize schema
export function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      contact TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      is_verified INTEGER NOT NULL DEFAULT 0,
      otp TEXT,
      otp_expires_at INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS crack_detections (
      id TEXT PRIMARY KEY,
      crack_id TEXT NOT NULL,
      ts TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      length_mm REAL,
      width_mm REAL,
      image_name TEXT,
      image_mime TEXT,
      image_size INTEGER
    );

    CREATE TABLE IF NOT EXISTS crack_daily (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crack_id TEXT NOT NULL,
      date TEXT NOT NULL,
      healed_percent REAL NOT NULL,
      water_liters REAL NOT NULL,
      UNIQUE(crack_id, date)
    );
  `);
}

// Users repo
export function createUser({ name, email, contact, passwordHash, otp, otpExpiresAt }) {
  const stmt = db.prepare(`INSERT INTO users (id, name, email, contact, password_hash, is_verified, otp, otp_expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`);
  const id = nanoid(10);
  const createdAt = new Date().toISOString();
  stmt.run(id, name, email, contact, passwordHash, otp, otpExpiresAt, createdAt);
  return { id, name, email, contact, createdAt, isVerified: 0 };
}

export function getUserByEmail(email) {
  const stmt = db.prepare(`SELECT * FROM users WHERE email = ? LIMIT 1`);
  return stmt.get(email) || null;
}

export function setUserOtp(email, otp, otpExpiresAt) {
  const stmt = db.prepare(`UPDATE users SET otp = ?, otp_expires_at = ? WHERE email = ?`);
  stmt.run(otp, otpExpiresAt, email);
}

export function verifyUser(email) {
  const stmt = db.prepare(`UPDATE users SET is_verified = 1, otp = NULL, otp_expires_at = NULL WHERE email = ?`);
  stmt.run(email);
}

// Detections repo
export function insertDetection({ crackId, ts, latitude, longitude, lengthMm, widthMm, image }) {
  const id = nanoid(8);
  const stmt = db.prepare(`INSERT INTO crack_detections
    (id, crack_id, ts, latitude, longitude, length_mm, width_mm, image_name, image_mime, image_size)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  stmt.run(
    id,
    crackId,
    ts,
    latitude ?? null,
    longitude ?? null,
    lengthMm ?? null,
    widthMm ?? null,
    image?.originalname ?? null,
    image?.mimetype ?? null,
    image?.size ?? null
  );
  return { id };
}

export function listDetections(crackId) {
  const stmt = db.prepare(`SELECT * FROM crack_detections WHERE crack_id = ? ORDER BY ts DESC`);
  const rows = stmt.all(crackId);
  return rows.map(r => ({
    id: r.id,
    ts: r.ts,
    latitude: r.latitude,
    longitude: r.longitude,
    lengthMm: r.length_mm,
    widthMm: r.width_mm,
    image: r.image_name ? { originalname: r.image_name, mimetype: r.image_mime, size: r.image_size } : null,
  }));
}

// Daily series repo
export function upsertDailySeries(crackId, series) {
  const insert = db.prepare(`INSERT OR IGNORE INTO crack_daily (crack_id, date, healed_percent, water_liters) VALUES (?, ?, ?, ?)`);
  const tx = db.transaction((items) => {
    for (const p of items) insert.run(crackId, p.date, p.healedPercent, p.waterLiters);
  });
  tx(series);
}

export function getDailySeries(crackId) {
  const stmt = db.prepare(`SELECT date, healed_percent as healedPercent, water_liters as waterLiters FROM crack_daily WHERE crack_id = ? ORDER BY date ASC`);
  return stmt.all(crackId);
}

export default db;



