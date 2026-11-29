// /api/auth: registro, inicio y cierre de sesión, perfil propio.
import { Router } from 'express';
import {
  SESSION_COOKIE,
  burnPasswordCheck,
  clearSessionCookie,
  hashPassword,
  requireAuth,
  sessionCookieOptions,
  verifyPassword,
} from '../auth.js';
import { getMemberRow, serializeMember } from '../models.js';
import { HttpError, newId, now } from '../util.js';
import { loginSchema, parse, registerSchema, updateProfileSchema } from '../validation.js';

/** Paleta con contraste AA (≥ 4,5:1) frente a texto blanco. */
export const AVATAR_PALETTE = [
  '#0369A1',
  '#6D28D9',
  '#047857',
  '#BE185D',
  '#B45309',
  '#B91C1C',
  '#0E7490',
  '#4338CA',
  '#334155',
  '#4D7C0F',
];

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function authRoutes({ db, sessions, isProd, loginLimiter, registerLimiter }) {
  const r = Router();

  const startSession = (res, memberId) => {
    const token = sessions.create(memberId);
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions(isProd));
  };

  r.post(
    '/register',
    registerLimiter,
    asyncHandler(async (req, res) => {
      const data = parse(registerSchema, req.body);
      const exists = db.prepare('SELECT 1 FROM members WHERE email = ?').get(data.email);
      if (exists)
        throw new HttpError(409, 'Ya existe una cuenta con ese correo', {
          email: 'Ya existe una cuenta con ese correo',
        });
      const passwordHash = await hashPassword(data.password);
      const id = newId('m');
      const color = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];
      try {
        db.prepare(
          `INSERT INTO members
          (id, name, role, headline, organization, location, bio, skills, color, online, email, password_hash, is_moderator, joined_at)
          VALUES (?, ?, ?, ?, ?, ?, '', '[]', ?, 1, ?, ?, 0, ?)`,
        ).run(
          id,
          data.name,
          data.role,
          data.headline ?? '',
          data.organization ?? null,
          data.location ?? '',
          color,
          data.email,
          passwordHash,
          now(),
        );
      } catch (err) {
        if (String(err?.code).startsWith('SQLITE_CONSTRAINT'))
          throw new HttpError(409, 'Ya existe una cuenta con ese correo');
        throw err;
      }
      startSession(res, id);
      res.status(201).json({ user: serializeMember(getMemberRow(db, id), id) });
    }),
  );

  r.post(
    '/login',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const data = parse(loginSchema, req.body);
      const row = db.prepare('SELECT * FROM members WHERE email = ?').get(data.email);
      const ok = row
        ? await verifyPassword(data.password, row.password_hash)
        : (await burnPasswordCheck(data.password), false);
      if (!ok) throw new HttpError(401, 'Correo o contraseña incorrectos');
      if (req.sessionToken) sessions.destroy(req.sessionToken);
      startSession(res, row.id);
      res.json({ user: serializeMember(row, row.id) });
    }),
  );

  r.post('/logout', (req, res) => {
    if (req.sessionToken) sessions.destroy(req.sessionToken);
    clearSessionCookie(res, isProd);
    res.json({ ok: true });
  });

  r.get('/me', (req, res) => {
    res.json({ user: req.user ? serializeMember(req.user, req.user.id) : null });
  });

  r.patch('/me', requireAuth, (req, res) => {
    const data = parse(updateProfileSchema, req.body);
    const sets = [];
    const values = [];
    const columns = { headline: 'headline', bio: 'bio', location: 'location', organization: 'organization' };
    for (const [key, col] of Object.entries(columns)) {
      if (data[key] !== undefined) {
        sets.push(`${col} = ?`);
        values.push(key === 'organization' && data[key] === '' ? null : data[key]);
      }
    }
    if (data.skills !== undefined) {
      sets.push('skills = ?');
      values.push(JSON.stringify(data.skills));
    }
    if (data.online !== undefined) {
      sets.push('online = ?');
      values.push(data.online ? 1 : 0);
    }
    db.prepare(`UPDATE members SET ${sets.join(', ')} WHERE id = ?`).run(...values, req.user.id);
    res.json({ user: serializeMember(getMemberRow(db, req.user.id), req.user.id) });
  });

  return r;
}
