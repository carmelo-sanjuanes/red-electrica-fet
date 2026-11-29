// Utilidades compartidas de la interfaz: acceso a la API, formatos y etiquetas.
import type { AdKind, CourseCategory, JobKind, Member, MemberRole, PostCategory } from '../types/community';

export class ApiRequestError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiRequestError('No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
  }
  if (!res.ok) {
    let message = 'Algo no salió bien. Inténtalo de nuevo en un momento.';
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      /* respuesta sin cuerpo JSON */
    }
    throw new ApiRequestError(message);
  }
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
};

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

export const ROLE_BADGE: Record<MemberRole, string> = {
  estudiante: 'badge-blue',
  egresado: 'badge-green',
  docente: 'badge-navy',
  empresa: 'badge-amber',
  contratista: 'badge',
};

export const POST_CATEGORY_LABEL: Record<PostCategory, string> = {
  noticia: 'Noticia',
  'anuncio-fet': 'Anuncio FET',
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
