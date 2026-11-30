// Modo demostración: la API de server/ corre dentro del navegador (sql.js + rutas reales),
// para publicar la app en un hosting estático como GitHub Pages sin servidor propio.
// Los datos viven solo en el navegador de cada visitante: la base en IndexedDB (cabe más que en
// localStorage, necesario para fotos y videos) y la sesión en localStorage.
import initSqlJs from 'sql.js/dist/sql-wasm.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import Database, { setSqlJs, setWriteListener } from './shims/better-sqlite3.js';
import { Router } from './shims/express.js';
import { createSessionStore, sessionMiddleware, SESSION_COOKIE } from '../server/auth.js';
import { migrate } from '../server/db.js';
import { HttpError } from '../server/util.js';
import { authRoutes } from '../server/routes/auth.js';
import { memberRoutes, postRoutes } from '../server/routes/community.js';
import { channelRoutes, conversationRoutes, messageRoutes } from '../server/routes/messages.js';
import { adRoutes, courseRoutes, jobRoutes } from '../server/routes/marketplace.js';
import { forumRoutes } from '../server/routes/forum.js';
import { reportRoutes, searchRoutes } from '../server/routes/moderation.js';

const DB_KEY = 'db-v3';
const COOKIE_KEY = 'rfet-demo-sid';
/** Versiones anteriores guardadas en localStorage (con datos de ejemplo): se borran al arrancar. */
const OLD_KEYS = ['rfet-demo-db-v1', 'rfet-demo-db-v2'];

const storage = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      /* sin almacenamiento (modo privado): la demo sigue funcionando en memoria */
    }
  },
};

// ---- IndexedDB (con respaldo en memoria si el navegador no lo permite) ----

let idbPromise = null;
function openIdb() {
  idbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open('comunidad-electrica-fet', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

async function idb(mode, fn) {
  const conn = await openIdb();
  if (!conn) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = conn.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => resolve(undefined);
      tx.onabort = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

const loadDb = () => idb('readonly', (store) => store.get(DB_KEY));
const saveDb = (bytes) => idb('readwrite', (store) => store.put(bytes, DB_KEY));
const clearDb = () => idb('readwrite', (store) => store.delete(DB_KEY));

let saveTimer = null;
function scheduleSave(db) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveDb(db.serialize()), 400);
}

/**
 * La versión publicada arranca sin datos de ejemplo: ni miembros, ni publicaciones, ni empleos,
 * cursos, anuncios o hilos inventados. Solo se crean los canales temáticos del chat (son parte
 * de la estructura de la comunidad, no contenido). Cada visitante crea su propia cuenta.
 */
const CHANNELS = [
  ['general-fet', 'Anuncios y conversación general de la comunidad FET.', 'hash'],
  ['retie-y-diseno', 'Dudas de RETIE, NTC 2050, diseño y legalización de instalaciones.', 'zap'],
  ['semilleros-e-investigacion', 'Proyectos de semilleros, opciones de grado y publicaciones.', 'flask-conical'],
  ['oportunidades-regionales', 'Empleo, prácticas, contratos y proveedores en el sur del país.', 'briefcase'],
];

function seedChannels(db) {
  if (db.prepare('SELECT COUNT(*) FROM channels').pluck().get() > 0) return;
  const insert = db.prepare('INSERT INTO channels (id, name, description, icon, position) VALUES (?, ?, ?, ?, ?)');
  db.transaction(() => CHANNELS.forEach(([id, description, icon], i) => insert.run(id, id, description, icon, i)))();
}

const passThrough = (_req, _res, next) => next();

async function boot() {
  setSqlJs(await initSqlJs({ locateFile: () => wasmUrl }));
  OLD_KEYS.forEach((key) => storage.set(key, null));
  const saved = await loadDb();
  let db;
  try {
    db = new Database(':memory:', saved instanceof Uint8Array ? { data: saved } : {});
    db.pragma('foreign_keys = ON');
    migrate(db);
  } catch {
    await clearDb();
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    migrate(db);
  }
  seedChannels(db);
  setWriteListener(scheduleSave);
  scheduleSave(db);

  const sessions = createSessionStore(db);
  const ctx = { db, sessions, isProd: false, loginLimiter: passThrough, registerLimiter: passThrough };

  const app = Router();
  app.use(sessionMiddleware(ctx));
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
  return app;
}

let appPromise = null;

function errorBody(err) {
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.fields && Object.keys(err.fields).length) body.fields = err.fields;
    return [err.status, body];
  }
  console.error('[demo]', err);
  return [500, { error: 'Error interno de la demostración. Recarga la página e inténtalo de nuevo.' }];
}

/** Igual que fetch(path, init) contra la API real, pero resuelto en el navegador. */
export async function demoFetch(path, init = {}) {
  appPromise ??= boot();
  const app = await appPromise;
  if (init.signal?.aborted) throw new DOMException('Abortado', 'AbortError');

  const url = new URL(path, 'http://demo.local');
  const query = {};
  for (const [k, v] of url.searchParams) query[k] = k in query ? [].concat(query[k], v) : v;
  let body = {};
  if (typeof init.body === 'string' && init.body) {
    try {
      body = JSON.parse(init.body);
    } catch {
      return Response.json({ error: 'El cuerpo de la petición no es un JSON válido' }, { status: 400 });
    }
  }
  const token = storage.get(COOKIE_KEY);
  const req = {
    method: (init.method ?? 'GET').toUpperCase(),
    path: url.pathname,
    originalUrl: url.pathname + url.search,
    query,
    body,
    params: {},
    cookies: token ? { [SESSION_COOKIE]: token } : {},
    ip: '127.0.0.1',
    headers: {},
    get: () => undefined,
  };

  return new Promise((resolve) => {
    let status = 200;
    let finished = false;
    const finish = (code, payload) => {
      if (finished) return;
      finished = true;
      resolve(code === 204 ? new Response(null, { status: 204 }) : Response.json(payload ?? null, { status: code }));
    };
    const res = {
      status(code) {
        status = code;
        return res;
      },
      json(payload) {
        finish(status, payload);
        return res;
      },
      send(payload) {
        finish(status, payload);
        return res;
      },
      sendStatus(code) {
        finish(code, null);
        return res;
      },
      cookie(name, value) {
        if (name === SESSION_COOKIE) storage.set(COOKIE_KEY, value);
        return res;
      },
      clearCookie(name) {
        if (name === SESSION_COOKIE) storage.set(COOKIE_KEY, null);
        return res;
      },
      setHeader() {},
      set() {
        return res;
      },
    };
    app.handle(req, res, (err) => {
      if (err) return finish(...errorBody(err));
      finish(...errorBody(new HttpError(404, 'Ruta no encontrada')));
    });
  });
}

/** Borra los datos de la demostración y vuelve al estado inicial. */
export async function resetDemo() {
  await clearDb();
  storage.set(COOKIE_KEY, null);
}
