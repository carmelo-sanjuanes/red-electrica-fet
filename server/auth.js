// Autenticación: hash de contraseñas (scrypt), sesiones con cookie httpOnly y middleware.
import { createHash, randomBytes, scrypt as scryptCb, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { HttpError, now } from './util.js';

const scrypt = promisify(scryptCb);

export const SESSION_COOKIE = 'rfet_sid';
export const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
/** La sesión se renueva (expiración deslizante) como máximo una vez por este intervalo. */
const SESSION_RENEW_AFTER_MS = 60 * 60 * 1000;

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };
const scryptOptions = (N, r, p) => ({ N, r, p, maxmem: 64 * 1024 * 1024 });

// ---- Contraseñas ----

function encodeHash(salt, key) {
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scrypt(
    password.normalize('NFKC'),
    salt,
    SCRYPT.keylen,
    scryptOptions(SCRYPT.N, SCRYPT.r, SCRYPT.p),
  );
  return encodeHash(salt, key);
}

/** Versión síncrona, solo para la semilla inicial. */
export function hashPasswordSync(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password.normalize('NFKC'), salt, SCRYPT.keylen, scryptOptions(SCRYPT.N, SCRYPT.r, SCRYPT.p));
  return encodeHash(salt, key);
}

export async function verifyPassword(password, stored) {
  const parts = String(stored ?? '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, saltB64, keyB64] = parts;
  const expected = Buffer.from(keyB64, 'base64');
  const actual = await scrypt(
    String(password).normalize('NFKC'),
    Buffer.from(saltB64, 'base64'),
    expected.length,
    scryptOptions(Number(N), Number(r), Number(p)),
  );
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Hash ficticio para igualar el tiempo de respuesta cuando el correo no existe. */
let dummyHash;
export async function burnPasswordCheck(password) {
  dummyHash ??= hashPasswordSync('dummy-password-for-timing');
  await verifyPassword(password, dummyHash);
}

// ---- Sesiones ----

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

export function createSessionStore(db) {
  const insert = db.prepare(
    'INSERT INTO sessions (token_hash, member_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
  );
  const find = db.prepare('SELECT * FROM sessions WHERE token_hash = ?');
  const touch = db.prepare('UPDATE sessions SET expires_at = ?, last_seen_at = ? WHERE token_hash = ?');
  const remove = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const purge = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');

  return {
    /** Crea una sesión y devuelve el token en claro (solo viaja en la cookie; en BD queda su SHA-256). */
    create(memberId) {
      purge.run(now());
      const token = randomBytes(32).toString('base64url');
      const t = Date.now();
      const iso = new Date(t).toISOString();
      insert.run(sha256(token), memberId, iso, new Date(t + SESSION_TTL_MS).toISOString(), iso);
      return token;
    },
    /** Devuelve { session, renewed } o null si no existe o expiró. */
    resolve(token) {
      if (!token || typeof token !== 'string' || token.length > 200) return null;
      const hash = sha256(token);
      const session = find.get(hash);
      if (!session) return null;
      const t = Date.now();
      if (Date.parse(session.expires_at) <= t) {
        remove.run(hash);
        return null;
      }
      let renewed = false;
      if (t - Date.parse(session.last_seen_at) > SESSION_RENEW_AFTER_MS) {
        touch.run(new Date(t + SESSION_TTL_MS).toISOString(), new Date(t).toISOString(), hash);
        renewed = true;
      }
      return { session, renewed };
    },
    destroy(token) {
      if (token && typeof token === 'string') remove.run(sha256(token));
    },
  };
}

export function sessionCookieOptions(isProd) {
  return { httpOnly: true, sameSite: 'lax', secure: Boolean(isProd), path: '/', maxAge: SESSION_TTL_MS };
}

export function clearSessionCookie(res, isProd) {
  const { maxAge: _ignored, ...opts } = sessionCookieOptions(isProd);
  res.clearCookie(SESSION_COOKIE, opts);
}

/** Carga req.user (fila de members) a partir de la cookie, si hay sesión válida. */
export function sessionMiddleware({ db, sessions, isProd }) {
  const getMember = db.prepare('SELECT * FROM members WHERE id = ?');
  return (req, res, next) => {
    req.user = null;
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) return next();
    const result = sessions.resolve(token);
    if (!result) {
      clearSessionCookie(res, isProd);
      return next();
    }
    const member = getMember.get(result.session.member_id);
    if (!member) return next();
    req.user = member;
    req.sessionToken = token;
    if (result.renewed) res.cookie(SESSION_COOKIE, token, sessionCookieOptions(isProd));
    next();
  };
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Inicia sesión para continuar'));
  next();
}

export const isModerator = (user) => Boolean(user?.is_moderator);
export const canModerate = (user, ownerId) => Boolean(user) && (user.id === ownerId || isModerator(user));
