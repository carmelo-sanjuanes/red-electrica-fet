// Rutas de la SPA con hash (#/inicio, #/foros/<id>, …). Funciones puras: fáciles de probar.

export type ViewId = 'feed' | 'forum' | 'chat' | 'marketplace' | 'courses' | 'directory' | 'tools' | 'ads';

export interface Route {
  view: ViewId;
  /** Solo en 'forum': hilo abierto (#/foros/<id>). */
  threadId: string | null;
}

/** Segmento de URL de cada vista (en español, estable: se comparte por enlace). */
export const VIEW_SLUG: Record<ViewId, string> = {
  feed: 'inicio',
  forum: 'foros',
  chat: 'chat',
  marketplace: 'bolsa',
  courses: 'cursos',
  directory: 'directorio',
  tools: 'herramientas',
  ads: 'patrocinados',
};

/** Nombre de la vista para el título del documento y el anuncio al navegar. */
export const VIEW_TITLE: Record<ViewId, string> = {
  feed: 'Noticias y actualizaciones',
  forum: 'Foros técnicos',
  chat: 'Mensajes y chat',
  marketplace: 'Empleos, oferta y demanda',
  courses: 'Cursos y formación',
  directory: 'Directorio de miembros',
  tools: 'Herramientas y calculadoras',
  ads: 'Aliados patrocinados',
};

export const SITE_NAME = 'Comunidad Eléctrica FET';

const SLUG_TO_VIEW = new Map<string, ViewId>(
  (Object.entries(VIEW_SLUG) as [ViewId, string][]).map(([view, slug]) => [slug, view]),
);

export const DEFAULT_ROUTE: Route = { view: 'feed', threadId: null };

/** Ids de hilo válidos: letras, números, guion y guion bajo (evita inyectar rutas raras). */
const ID_RE = /^[\w-]{1,80}$/;

/** Convierte `location.hash` ("#/foros/thread-001") en una ruta. Desconocido → inicio. */
export function parseHash(hash: string): Route {
  const raw = hash
    .replace(/^#/, '')
    .replace(/^\/+/, '')
    .replace(/[?#].*$/, '');
  const [slug = '', id, ...rest] = raw.split('/').map((p) => safeDecode(p));
  if (!slug) return { ...DEFAULT_ROUTE };
  const view = SLUG_TO_VIEW.get(slug.toLowerCase());
  if (!view) return { ...DEFAULT_ROUTE };
  if (view === 'forum' && id && rest.length === 0 && ID_RE.test(id)) return { view, threadId: id };
  return { view, threadId: null };
}

/** Serializa una ruta como hash ("#/foros/thread-001"). */
export function toHash(route: Route): string {
  const base = `#/${VIEW_SLUG[route.view]}`;
  if (route.view === 'forum' && route.threadId && ID_RE.test(route.threadId)) {
    return `${base}/${encodeURIComponent(route.threadId)}`;
  }
  return base;
}

export function sameRoute(a: Route, b: Route): boolean {
  return a.view === b.view && (a.threadId ?? null) === (b.threadId ?? null);
}

/** "Foros técnicos · Comunidad Eléctrica FET". */
export function documentTitle(route: Route): string {
  return `${VIEW_TITLE[route.view]} · ${SITE_NAME}`;
}

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}
