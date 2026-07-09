import crypto from 'node:crypto';
import { db } from './db.js';

// Owner password comes from the environment for the MVP. Change it before
// deploying: OWNER_PASSWORD=... npm start
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'macys123';
const SESSION_HOURS = 12;

export function login(password) {
  if (typeof password !== 'string' || password.length === 0) return null;
  const expected = Buffer.from(OWNER_PASSWORD);
  const given = Buffer.from(password);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return null;
  }
  const token = crypto.randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, expires_at) VALUES (?, ?)').run(token, expires);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
  return token;
}

export function logout(token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function requireOwner(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (token) {
    const row = db
      .prepare('SELECT token FROM sessions WHERE token = ? AND expires_at > ?')
      .get(token, new Date().toISOString());
    if (row) {
      req.ownerToken = token;
      return next();
    }
  }
  res.status(401).json({ error: 'Owner login required' });
}
