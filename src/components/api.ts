// Utilidades compartidas de la interfaz: acceso a la API, formatos y etiquetas.
import type { AdKind, CourseCategory, JobKind, Member, MemberRole, PostCategory } from '../types/community';

/** Error de la API con el código HTTP y, en validaciones, los mensajes por campo. */
export class ApiRequestError extends Error {
  /** Código HTTP; 0 si no hubo respuesta (sin conexión). */
  readonly status: number;
  /** Errores de validación por campo (`{ email: 'Escribe un correo válido' }`). */
  readonly fields?: Record<string, string>;

  constructor(message: string, status = 0, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    if (fields) this.fields = fields;
  }
}

/** true si el error es 401: no hay sesión (o expiró). */
export function isAuthError(err: unknown): err is ApiRequestError {
  return err instanceof ApiRequestError && err.status === 401;
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Modo demostración (build con VITE_DEMO=1, p. ej. GitHub Pages): la API corre dentro del navegador
 * con las mismas rutas de server/ sobre SQLite en WebAssembly. Se carga solo en ese build.
 */
const IS_DEMO = import.meta.env.VITE_DEMO === '1';
const send = (path: string, init: RequestInit): Promise<Response> =>
  IS_DEMO ? import('@demo-server').then((m) => m.demoFetch(path, init)) : fetch(path, init);

export interface RequestOptions {
  signal?: AbortSignal;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  // El servidor exige Content-Type: application/json en toda escritura (también sin cuerpo): si falta → 415.
  const body = init.body ?? (WRITE_METHODS.has(method) ? '{}' : undefined);
  let res: Response;
  try {
    res = await send(path, {
      ...init,
      method,
      body,
      credentials: 'same-origin',
      headers: { ...(init.headers ?? {}), 'Content-Type': 'application/json', Accept: 'application/json' },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiRequestError('No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.', 0);
  }
  if (!res.ok) {
    let message = 'Algo no salió bien. Inténtalo de nuevo en un momento.';
    let fields: Record<string, string> | undefined;
    try {
      const data = (await res.json()) as { error?: string; fields?: Record<string, string> };
      if (data?.error) message = data.error;
      if (data?.fields && typeof data.fields === 'object') fields = data.fields;
    } catch {
      if (res.status === 429) message = 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    }
    throw new ApiRequestError(message, res.status, fields);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, options: RequestOptions = {}) => request<T>(path, { signal: options.signal }),
  post: <T>(path: string, body: unknown = {}) => request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body: unknown = {}) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

/** Tipo de aviso emergente: cambia el icono, el estilo y el anuncio (no solo el color). */
export type NotifyKind = 'ok' | 'error' | 'info';
export type Notify = (text: string, kind?: NotifyKind) => void;

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo no salió bien. Inténtalo de nuevo.';
}

// ---- Formatos ----

export function initials(name: string): string {
  const clean = name.replace(/^(Dr\.|Dra\.|Ing\.|Lic\.|MSc\.)\s+/i, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '·';
}

export function timeAgo(iso: string): string {
  const date = new Date(iso);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (Number.isNaN(diff)) return '';
  if (diff < 45) return 'hace un momento';
  if (diff < 3600) return `hace ${Math.round(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.round(diff / 3600)} h`;
  if (diff < 86400 * 7) {
    const d = Math.round(diff / 86400);
    return d === 1 ? 'ayer' : `hace ${d} días`;
  }
  return date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
}

export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Hoy';
  if (d.toDateString() === yesterday.toDateString()) return 'Ayer';
  return d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function longDate(value?: string): string {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ---- Fechas locales (America/Bogota) para vencimientos ----
const BOGOTA_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Día calendario en Colombia, «AAAA-MM-DD» (en-CA formatea así). */
export function bogotaDay(date: Date = new Date()): string {
  return BOGOTA_DAY.format(date);
}

/** true si la fecha (AAAA-MM-DD o ISO) es anterior a hoy en Colombia. Sin fecha o inválida: false. */
export function isBeforeToday(value?: string | null, today: string = bogotaDay()): boolean {
  if (!value) return false;
  let day = value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return false;
    day = bogotaDay(d);
  }
  return day < today;
}

/** Ordena primero lo vigente, conservando el orden original dentro de cada grupo. */
export function openFirst<T>(list: T[], isClosed: (item: T) => boolean): T[] {
  return [...list.filter((x) => !isClosed(x)), ...list.filter(isClosed)];
}

export function splitTags(text: string): string[] {
  return text
    .split(/[,#\n]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 8);
}

// ---- Etiquetas en español ----

export const ROLE_LABEL: Record<MemberRole, string> = {
  estudiante: 'Estudiante',
  egresado: 'Egresado',
  docente: 'Docente',
  empresa: 'Empresa aliada',
  contratista: 'Contratista',
};

/** Clases de insignia por rol (colores en src/styles/energia.css; contraste en scripts/check-contrast.mjs). */
export const ROLE_BADGE: Record<MemberRole, string> = {
  estudiante: 'badge-role-estudiante',
  egresado: 'badge-role-egresado',
  docente: 'badge-role-docente',
  empresa: 'badge-role-empresa',
  contratista: 'badge-role-contratista',
};

export const POST_CATEGORY_LABEL: Record<PostCategory, string> = {
  noticia: 'Noticia',
  'anuncio-fet': 'Anuncio',
  'retie-creg': 'RETIE / CREG',
  renovables: 'Renovables',
  evento: 'Evento',
};

export const POST_CATEGORY_BADGE: Record<PostCategory, string> = {
  noticia: 'badge-blue',
  'anuncio-fet': 'badge-navy',
  'retie-creg': 'badge-amber',
  renovables: 'badge-green',
  evento: 'badge-rose',
};

export const JOB_KIND_LABEL: Record<JobKind, string> = {
  empleo: 'Empleo',
  oferta: 'Oferta',
  demanda: 'Demanda',
};

export const JOB_KIND_BADGE: Record<JobKind, string> = {
  empleo: 'badge-blue',
  oferta: 'badge-green',
  demanda: 'badge-amber',
};

export const COURSE_CATEGORY_LABEL: Record<CourseCategory, string> = {
  retie: 'RETIE',
  'ntc-2050': 'NTC 2050',
  fotovoltaica: 'Fotovoltaica',
  'autocad-electrical': 'AutoCAD Electrical',
  'plc-scada': 'PLC / SCADA',
  otro: 'Formación',
};

export const AD_KIND_LABEL: Record<AdKind, string> = {
  proveedor: 'Proveedor',
  software: 'Software',
  evento: 'Evento',
};

export function memberMap(members: Member[]): Map<string, Member> {
  return new Map(members.map((m) => [m.id, m]));
}

export function capitalize(text: string): string {
  return text ? text[0]!.toUpperCase() + text.slice(1) : text;
}
