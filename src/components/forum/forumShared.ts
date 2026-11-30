// Utilidades de los foros técnicos (PLAN §6.6).
import type { ForumCategory, ForumThread, Member, VoteValue } from '../../types/community';
import { ApiRequestError } from '../api';

export const FORUM_CATEGORIES: ForumCategory[] = [
  'retie',
  'retilap',
  'creg',
  'puesta-a-tierra',
  'protecciones',
  'fotovoltaica',
  'general',
];

export const FORUM_CATEGORY_LABEL: Record<ForumCategory, string> = {
  retie: 'RETIE',
  retilap: 'RETILAP',
  creg: 'CREG',
  'puesta-a-tierra': 'Puesta a tierra',
  protecciones: 'Protecciones',
  fotovoltaica: 'Fotovoltaica',
  general: 'General',
};

export const FORUM_CATEGORY_BADGE: Record<ForumCategory, string> = {
  retie: 'badge-amber',
  retilap: 'badge-amber',
  creg: 'badge-navy',
  'puesta-a-tierra': 'badge-green',
  protecciones: 'badge-blue',
  fotovoltaica: 'badge-green',
  general: '',
};

export function categoryLabel(c: string): string {
  return FORUM_CATEGORY_LABEL[c as ForumCategory] ?? c;
}

/** Docentes y moderadores pueden marcar "Respuesta Técnica Validada" (el servidor lo vuelve a comprobar). */
export function canValidate(me: Member | null): boolean {
  return !!me && (me.role === 'docente' || me.isModerator);
}

/** Quien preguntó (o la moderación) marca la respuesta que resolvió la duda (el servidor lo vuelve a comprobar). */
export function canMarkSolved(me: Member | null, thread: Pick<ForumThread, 'authorId'>): boolean {
  return !!me && (me.id === thread.authorId || me.isModerator);
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 || n === -1 ? one : many}`;
}

export function votesText(score: number): string {
  return plural(score, 'voto', 'votos');
}

/** Minúsculas y sin tildes, para la búsqueda local. */
export function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Todas las palabras de la consulta aparecen en alguno de los textos. */
export function matchesQuery(parts: string[], q: string): boolean {
  const words = normalize(q).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = normalize(parts.join(' '));
  return words.every((w) => hay.includes(w));
}

/** Puntaje tras cambiar el voto (para la actualización inmediata en pantalla). */
export function scoreAfterVote(score: number, prev: VoteValue | null, next: VoteValue): number {
  return score - (prev ?? 0) + next;
}

export function excerpt(text: string, max = 220): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** Errores por campo de una respuesta 400 (`fields`), o {} si no hay. */
export function apiFieldErrors(err: unknown): Record<string, string> {
  return err instanceof ApiRequestError && err.fields ? err.fields : {};
}
