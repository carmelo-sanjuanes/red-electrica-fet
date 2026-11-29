// Utilidades comunes del servidor.
import { randomUUID } from 'node:crypto';

export const now = () => new Date().toISOString();
export const newId = (prefix) => `${prefix}-${randomUUID().replaceAll('-', '').slice(0, 12)}`;

/** Error HTTP con mensaje para el usuario (es-CO) y, opcionalmente, errores por campo. */
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.expose = true;
  }
}

export const notFound = (msg = 'No encontramos lo que buscas') => new HttpError(404, msg);
export const forbidden = (msg = 'No tienes permiso para realizar esta acción') => new HttpError(403, msg);

export function parseJsonArray(text) {
  try {
    const v = JSON.parse(text ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Minúsculas y sin tildes/diéresis, para búsquedas tolerantes. */
export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

/** Agrupa filas por una clave. */
export function groupBy(rows, key) {
  const map = new Map();
  for (const r of rows) {
    const k = r[key];
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }
  return map;
}

/** Placeholders "?, ?, ?" para cláusulas IN. */
export const placeholders = (n) => Array(n).fill('?').join(', ');
