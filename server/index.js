// Punto de entrada: arranca la API de Comunidad Eléctrica FET.
// Variables: PORT (3001), DB_PATH (server/data/red-electrica.sqlite), DIST_DIR (dist/),
// NODE_ENV=production, TRUST_PROXY, ALLOWED_ORIGINS (separados por comas), LOG=0 para silenciar,
// EXAMPLE_DATA=1 para cargar los datos de ejemplo de server/data/db.json (por defecto arranca vacía).
import { createApp, DEFAULT_DB_PATH, DEFAULT_DIST_DIR } from './app.js';

const PORT = Number(process.env.PORT) || 3001;
const isProd = process.env.NODE_ENV === 'production';

const trustProxy = process.env.TRUST_PROXY
  ? /^\d+$/.test(process.env.TRUST_PROXY)
    ? Number(process.env.TRUST_PROXY)
    : process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY
  : undefined;

const app = createApp({
  dbPath: process.env.DB_PATH || DEFAULT_DB_PATH,
  distDir: process.env.DIST_DIR || DEFAULT_DIST_DIR,
  isProd,
  seed: process.env.EXAMPLE_DATA === '1',
  log: process.env.LOG !== '0',
  trustProxy,
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
});

const server = app.listen(PORT, () => {
  console.log(`API Comunidad Eléctrica FET escuchando en http://localhost:${PORT}${isProd ? ' (producción)' : ''}`);
});

function shutdown() {
  server.close(() => {
    app.locals.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
