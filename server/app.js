// Construye la aplicación Express de Comunidad Eléctrica FET (sin escuchar en un puerto).
import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSessionStore, sessionMiddleware } from './auth.js';
import { openDatabase } from './db.js';
import { seedIfEmpty } from './seed.js';
import { seedStarter } from './starter.js';
import {
  loginLimiter,
  registerLimiter,
  csrfGuard,
  devCors,
  requestLogger,
  securityHeaders,
  writeLimiter,
} from './security.js';
import { HttpError, now } from './util.js';
import { authRoutes } from './routes/auth.js';
import { memberRoutes, postRoutes } from './routes/community.js';
import { channelRoutes, conversationRoutes, messageRoutes } from './routes/messages.js';
import { adRoutes, courseRoutes, jobRoutes } from './routes/marketplace.js';
import { forumRoutes } from './routes/forum.js';
import { reportRoutes, searchRoutes } from './routes/moderation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DB_PATH = path.join(__dirname, 'data', 'red-electrica.sqlite');
export const DEFAULT_SEED_PATH = path.join(__dirname, 'data', 'db.json');
export const DEFAULT_DIST_DIR = path.resolve(__dirname, '..', 'dist');

/**
 * @param {object} [options]
 * @param {string} [options.dbPath]      Ruta del archivo SQLite (o ':memory:').
 * @param {boolean} [options.seed=true]  Importa db.json si la BD está vacía.
 * @param {string} [options.seedPath]
 * @param {boolean} [options.isProd]     Cookies Secure, HSTS, sin CORS de desarrollo.
 * @param {boolean} [options.log=true]   Log de una línea por petición.
 * @param {string|null} [options.distDir] Carpeta del build del frontend; null para no servirlo.
 * @param {{auth?: number, write?: number}} [options.rateLimits]
 * @param {string[]} [options.allowedOrigins] Orígenes extra aceptados por la protección CSRF.
 * @param {string|number|boolean} [options.trustProxy]
 */
export function createApp(options = {}) {
  const {
    dbPath = DEFAULT_DB_PATH,
    seed = true,
    seedPath = DEFAULT_SEED_PATH,
    isProd = process.env.NODE_ENV === 'production',
    log = true,
    distDir = DEFAULT_DIST_DIR,
    rateLimits = {},
    allowedOrigins = [],
    trustProxy,
    demoAccounts = !isProd || process.env.DEMO_ACCOUNTS === '1',
  } = options;

  const db = openDatabase(dbPath);
  if (seed) seedIfEmpty(db, seedPath, { demoPasswords: demoAccounts });
  else seedStarter(db);
  const sessions = createSessionStore(db);
  const ctx = {
    db,
    sessions,
    isProd,
    loginLimiter: loginLimiter(rateLimits.auth ?? 10),
    registerLimiter: registerLimiter(rateLimits.register ?? rateLimits.auth ?? 5),
  };

  const app = express();
  app.disable('x-powered-by');
  if (trustProxy !== undefined) app.set('trust proxy', trustProxy);
  app.locals.db = db;
  app.locals.close = () => db.close();

  app.use(requestLogger(log));
  app.use(securityHeaders({ isProd }));
  app.use('/api', devCors({ isProd }));
  app.use(cookieParser());
  app.use('/api', csrfGuard({ isProd, allowedOrigins }));
  // Las publicaciones pueden traer fotos y videos (data: URL): solo esa ruta admite cuerpos grandes.
  const smallJson = express.json({ limit: '100kb' });
  const mediaJson = express.json({ limit: '32mb' });
  app.use((req, res, next) =>
    req.method === 'POST' && /^\/api\/posts\/?$/.test(req.path) ? mediaJson(req, res, next) : smallJson(req, res, next),
  );
  const writes = writeLimiter(rateLimits.write ?? 120);
  app.use('/api', (req, res, next) =>
    /^\/auth\/(login|register)\/?$/.test(req.path) ? next() : writes(req, res, next),
  );
  app.use(sessionMiddleware(ctx));

  // ---- Salud ----
  app.get('/api/health', (_req, res) => {
    try {
      const version = db.prepare('SELECT MAX(version) FROM schema_migrations').pluck().get();
      res.json({ status: 'ok', time: now(), db: 'ok', schemaVersion: version });
    } catch {
      res.status(503).json({ status: 'error', time: now(), db: 'error', error: 'Base de datos no disponible' });
    }
  });

  // ---- Dominios ----
  app.use('/api/auth', authRoutes(ctx));
  app.use('/api/members', memberRoutes(ctx));
  app.use('/api/posts', postRoutes(ctx));
  app.use('/api/channels', channelRoutes(ctx));
  app.use('/api/messages', messageRoutes(ctx));
  app.use('/api/conversations', conversationRoutes(ctx));
  app.use('/api/jobs', jobRoutes(ctx));
  app.use('/api/courses', courseRoutes(ctx));
  app.use('/api/ads', adRoutes(ctx));
  app.use('/api/forum', forumRoutes(ctx));
  app.use('/api/reports', reportRoutes(ctx));
  app.use('/api/search', searchRoutes(ctx));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Ruta no encontrada')));

  // ---- Frontend compilado (producción) con fallback de SPA ----
  if (distDir && fs.existsSync(path.join(distDir, 'index.html'))) {
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir, { index: 'index.html', maxAge: isProd ? '1h' : 0 }));
    // Express 4: '*' (la sintaxis '/{*splat}' es de Express 5 y aquí no coincide con nada).
    app.get('*', (req, res, next) => {
      if (path.extname(req.path)) return next(); // un archivo inexistente (p. ej. /logo.png) es 404, no la SPA
      if (!req.accepts('html')) return next();
      res.sendFile(indexHtml);
    });
  }

  // ---- Errores ----
  app.use((err, req, res, _next) => {
    if (err?.type === 'entity.parse.failed')
      return res.status(400).json({ error: 'El cuerpo de la petición no es un JSON válido' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'El contenido es demasiado grande' });
    if (err instanceof HttpError) {
      const body = { error: err.message };
      if (err.fields && Object.keys(err.fields).length) body.fields = err.fields;
      return res.status(err.status).json(body);
    }
    if (err instanceof URIError || err?.type === 'encoding.unsupported' || (err?.status >= 400 && err?.status < 500))
      return res.status(400).json({ error: 'Petición inválida' });
    if (log) console.error(`[error] ${req.method} ${req.originalUrl.split('?')[0]}:`, err?.message ?? err);
    res.status(500).json({ error: 'Error interno del servidor. Inténtalo de nuevo en un momento.' });
  });

  return app;
}
