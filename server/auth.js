// Autenticazione: PIN/password con PBKDF2, sessioni con cookie httpOnly,
// blocco progressivo dei tentativi, protezione CSRF con header dedicato.
import crypto from 'node:crypto';
import { db, member } from './db.js';

const COOKIE = 'dq_session';
const SESSION_DAYS = 30;
// PBKDF2-SHA256: veloce abbastanza per i 10 ms di CPU del piano gratuito di
// Cloudflare. La vera difesa contro i tentativi è il blocco progressivo qui sotto,
// e gli hash non escono mai dal server.
const PBKDF2_ITER = 20_000;

export function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(String(pin), salt, PBKDF2_ITER, 32, 'sha256');
  return `pbkdf2$${PBKDF2_ITER}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPin(pin, stored) {
  const parts = String(stored).split('$');
  let expected;
  let actual;
  if (parts[0] === 'pbkdf2') {
    const [, iter, saltB64, hashB64] = parts;
    expected = Buffer.from(hashB64, 'base64');
    actual = crypto.pbkdf2Sync(String(pin), Buffer.from(saltB64, 'base64'), Number(iter), expected.length, 'sha256');
  } else if (parts[0] === 'scrypt') {
    // Hash delle prime versioni (server di casa): ancora validi.
    const [, saltB64, hashB64] = parts;
    expected = Buffer.from(hashB64, 'base64');
    actual = crypto.scryptSync(String(pin), Buffer.from(saltB64, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  } else {
    return false;
  }
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

// L'app Android (header X-DQ-Client: native) riceve il token nel corpo della
// risposta e lo usa come Bearer; il browser riceve solo il cookie httpOnly.
export const isNative = (req) => req.get('x-dq-client') === 'native';

export function createSession(res, req, memberId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  const days = isNative(req) ? 90 : SESSION_DAYS;
  db.prepare('INSERT INTO sessions(token_hash, member_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .run(sha256(token), memberId, now, now + days * 86_400_000);
  if (isNative(req)) return token;
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    maxAge: SESSION_DAYS * 86_400_000,
    path: '/',
  });
  return null;
}

const bearer = (req) => {
  const h = req.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

export function destroySession(req, res) {
  const token = bearer(req) || parseCookies(req.headers.cookie)[COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  res.clearCookie(COOKIE, { path: '/' });
}

export function loadSession(req, _res, next) {
  const token = bearer(req) || parseCookies(req.headers.cookie)[COOKIE];
  if (token) {
    const s = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(sha256(token));
    if (s && s.expires_at > Date.now()) req.user = member(s.member_id);
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Accesso richiesto' });
  next();
}

export function requireParent(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Accesso richiesto' });
  if (req.user.role !== 'parent') return res.status(403).json({ error: 'Area riservata ai genitori' });
  next();
}

// Le richieste che modificano dati devono avere l'header X-DQ: 1. Un sito
// esterno non può aggiungerlo senza preflight CORS (che non autorizziamo).
export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-dq') !== '1') return res.status(403).json({ error: 'Richiesta non valida' });
  next();
}

// CORS solo per l'app Android (origine locale della WebView di Capacitor).
// Niente cookie cross-origin: l'app usa il token Bearer.
const CORS_ORIGINS = (process.env.CORS_ORIGINS || 'https://localhost,http://localhost,capacitor://localhost')
  .split(',').map((s) => s.trim()).filter(Boolean);

export function cors(req, res, next) {
  const origin = req.get('origin');
  if (origin && CORS_ORIGINS.includes(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-DQ, X-DQ-Client',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    });
    if (req.method === 'OPTIONS') return res.status(204).end();
  }
  next();
}

// ---------- Limitazione tentativi di accesso ----------
const attempts = new Map(); // chiave ip|member -> { fails, until }

export function loginAllowed(key) {
  const a = attempts.get(key);
  if (!a || !a.until || a.until < Date.now()) return { ok: true };
  return { ok: false, wait: Math.ceil((a.until - Date.now()) / 1000) };
}

export function loginFailed(key) {
  const a = attempts.get(key) || { fails: 0, until: 0 };
  a.fails++;
  if (a.fails >= 5) a.until = Date.now() + Math.min(15 * 60_000, 60_000 * 2 ** (a.fails - 5));
  attempts.set(key, a);
}

export function loginSucceeded(key) {
  attempts.delete(key);
}

export function cleanupSessions() {
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('DELETE FROM google_handoffs WHERE expires_at < ?').run(Date.now());
}
