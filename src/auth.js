'use strict';

const crypto = require('node:crypto');

// ============================================================================
// TidyQuest-Style Authentication & Session Tokens (Zero External Dependencies)
// Uses Node built-in scrypt for password hashing and HMAC-SHA256 signed tokens.
// ============================================================================

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const COOKIE_NAME = 'hq_session';
const HOUSEHOLD_COOKIE_NAME = 'hq_household';

// Simple in-memory login failure limiter (matches TidyQuest's brute-force guard)
const failedLogins = new Map(); // key -> { count, resetAt }
const MAX_FAILS = 12;
const FAIL_WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(key) {
  const now = Date.now();
  const entry = failedLogins.get(key);
  if (!entry || entry.resetAt <= now) {
    failedLogins.delete(key);
    return true;
  }
  return entry.count < MAX_FAILS;
}

function recordLoginFailure(key) {
  const now = Date.now();
  const entry = failedLogins.get(key);
  if (!entry || entry.resetAt <= now) {
    failedLogins.set(key, { count: 1, resetAt: now + FAIL_WINDOW_MS });
  } else {
    entry.count++;
  }
}

function clearLoginFailures(key) {
  failedLogins.delete(key);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function base64UrlEncode(strOrBuf) {
  return Buffer.from(strOrBuf).toString('base64url');
}

function base64UrlDecode(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

function getSessionSecret(db) {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16) {
    return process.env.JWT_SECRET;
  }
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'session_secret'`).get();
  if (row && row.value) return row.value;
  const fresh = crypto.randomBytes(32).toString('hex');
  db.prepare(`INSERT OR REPLACE INTO settings (key, value) VALUES ('session_secret', ?)`).run(fresh);
  return fresh;
}

function signToken(db, user, householdSlug = 'default') {
  const secret = getSessionSecret(db);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      tv: user.token_version || 1,
      hh: householdSlug || 'default',
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    })
  );
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

function verifyToken(db, token, expectedHouseholdSlug = null) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const secret = getSessionSecret(db);
  const expected = crypto.createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(base64UrlDecode(payload));
    if (!parsed || typeof parsed.sub !== 'number') return null;
    if (parsed.exp && parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (expectedHouseholdSlug && (parsed.hh || 'default') !== expectedHouseholdSlug) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) map[k] = decodeURIComponent(v);
  }
  return map;
}

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookies = parseCookies(req);
  return cookies[COOKIE_NAME] || null;
}

function buildSessionCookie(token, maxAge = TOKEN_TTL_SECONDS) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function buildHouseholdCookie(slug, maxAge = 60 * 60 * 24 * 365) {
  return `${HOUSEHOLD_COOKIE_NAME}=${encodeURIComponent(slug || 'default')}; Path=/; SameSite=Lax; Max-Age=${maxAge}`;
}

function extractHouseholdSlugFromReq(req, urlObj = null) {
  const fromQuery = urlObj && urlObj.searchParams ? urlObj.searchParams.get('h') : null;
  if (fromQuery) return String(fromQuery).trim().toLowerCase();
  const fromHeader = req.headers['x-housequest-household'];
  if (fromHeader) return String(fromHeader).trim().toLowerCase();
  const cookies = parseCookies(req);
  if (cookies[HOUSEHOLD_COOKIE_NAME]) return String(cookies[HOUSEHOLD_COOKIE_NAME]).trim().toLowerCase();
  return 'default';
}

function getAuthenticatedUser(db, req, expectedHouseholdSlug = null) {
  const token = extractToken(req);
  if (!token) return null;
  const payload = verifyToken(db, token, expectedHouseholdSlug);
  if (!payload) return null;
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  if (!user) return null;
  if ((user.token_version || 1) !== (payload.tv || 1)) return null;
  if (user.role !== 'admin' && user.can_login === 0) return null;
  return user;
}

module.exports = {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  parseCookies,
  buildSessionCookie,
  clearSessionCookie,
  buildHouseholdCookie,
  extractHouseholdSlugFromReq,
  getAuthenticatedUser,
  checkRateLimit,
  recordLoginFailure,
  clearLoginFailures,
};
