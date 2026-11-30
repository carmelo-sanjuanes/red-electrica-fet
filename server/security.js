// Cabeceras de seguridad, CORS de desarrollo, protección CSRF, límites de tasa y registro de peticiones.
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { HttpError } from './util.js';

export const DEV_ORIGIN = 'http://localhost:5173';
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function securityHeaders({ isProd }) {
  const directives = {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    imgSrc: ["'self'", 'data:', 'https:'],
    mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
    frameSrc: ['https://www.youtube-nocookie.com', 'https://player.vimeo.com'],
    styleSrc: ["'self'", "'unsafe-inline'"],
    fontSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  };
  if (isProd) directives.upgradeInsecureRequests = [];
  const h = helmet({
    contentSecurityPolicy: { useDefaults: false, directives },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    strictTransportSecurity: isProd ? { maxAge: 31536000, includeSubDomains: true } : false,
    crossOriginEmbedderPolicy: false,
  });
  return [
    h,
    (_req, res, next) => {
      res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self), payment=()');
      next();
    },
  ];
}

/** CORS solo para el servidor de Vite en desarrollo; en producción el frontend es del mismo origen. */
export function devCors({ isProd }) {
  if (isProd) return (_req, _res, next) => next();
  return cors({ origin: [DEV_ORIGIN], credentials: true });
}

/**
 * Protección CSRF para métodos que escriben:
 *  - exige Content-Type: application/json (un formulario HTML no puede enviarlo sin preflight);
 *  - si llega cabecera Origin, debe coincidir con el host o con el origen de desarrollo.
 */
export function csrfGuard({ isProd, allowedOrigins = [] }) {
  const extra = new Set(allowedOrigins);
  if (!isProd) extra.add(DEV_ORIGIN);
  return (req, _res, next) => {
    if (!UNSAFE_METHODS.has(req.method)) return next();
    const origin = req.get('origin');
    if (origin) {
      let ok = extra.has(origin);
      if (!ok) {
        try {
          ok = new URL(origin).host === req.get('host');
        } catch {
          ok = false;
        }
      }
      if (!ok) return next(new HttpError(403, 'Origen de la petición no permitido'));
    }
    // Se lee la cabecera directamente: req.is() devuelve null si la petición no trae cuerpo (p. ej. DELETE).
    const type = String(req.get('content-type') ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    if (type !== 'application/json') {
      return next(new HttpError(415, 'Las peticiones deben enviarse como JSON (Content-Type: application/json)'));
    }
    next();
  };
}

function limiter({ windowMs, limit, message, skip }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip,
    handler: (_req, res, _next, options) => {
      res.status(options.statusCode).json({ error: message });
    },
  });
}

/**
 * Ingreso: 10 intentos FALLIDOS por 15 min, contados por IP + correo. Así un tercero en la
 * misma red (campus con NAT) no bloquea a quien escribe bien su contraseña.
 */
export function loginLimiter(limit = 10) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => {
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 160) : '';
      return `${ipKeyGenerator(req.ip ?? '')}|${email}`;
    },
    handler: (_req, res, _next, options) => {
      res.status(options.statusCode).json({ error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' });
    },
  });
}

/** Registro: 5 cuentas nuevas por hora por IP. */
export function registerLimiter(limit = 5) {
  return limiter({
    windowMs: 60 * 60 * 1000,
    limit,
    message: 'Demasiados registros desde esta red. Inténtalo más tarde.',
  });
}

export function writeLimiter(limit = 120) {
  return limiter({
    windowMs: 60 * 1000,
    limit,
    message: 'Estás enviando demasiadas solicitudes. Espera un momento.',
    skip: (req) => !UNSAFE_METHODS.has(req.method),
  });
}

/** Una línea por petición: método, ruta (sin query), estado y duración. Nunca cuerpos ni cookies. */
export function requestLogger(enabled) {
  if (!enabled) return (_req, _res, next) => next();
  return (req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      const route = req.originalUrl.split('?')[0];
      console.log(`${req.method} ${route} ${res.statusCode} ${ms.toFixed(1)}ms`);
    });
    next();
  };
}
