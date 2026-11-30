import { useEffect, useMemo, useState } from 'react';
import { MessageSquareText, RefreshCw, Search, Tag } from 'lucide-react';
import type { FollowedThread, ForumCategory, ForumThread, Member } from '../../types/community';
import { api, errorText, memberMap, timeAgo } from '../api';
import SolvedBadge from './SolvedBadge';
import ValidatedSeal from './ValidatedSeal';
import './forum-extra.css';
import {
  FORUM_CATEGORY_BADGE,
  FORUM_CATEGORY_LABEL,
  categoryLabel,
  excerpt,
  matchesQuery,
  plural,
  votesText,
} from './forumShared';

export type ForumSort = 'recent' | 'top';
export type CategoryFilter = 'todas' | ForumCategory;
/** «Siguiendo» solo existe con sesión: usa GET /api/forum/following. */
export type StatusFilter = 'todas' | 'sin-respuesta' | 'resueltas' | 'siguiendo';

const STATUS_LABEL: Record<StatusFilter, string> = {
  todas: 'Todas',
  'sin-respuesta': 'Sin respuesta',
  resueltas: 'Resueltas',
  siguiendo: 'Siguiendo',
};

const EMPTY_TEXT: Record<StatusFilter, string> = {
  todas: 'Todavía no hay preguntas en esta categoría. ¡Haz la primera!',
  'sin-respuesta': 'No hay preguntas sin respuesta en esta categoría.',
  resueltas: 'Aún no hay preguntas marcadas como resueltas en esta categoría.',
  siguiendo:
    'Todavía no sigues preguntas en esta categoría. Al preguntar o responder sigues el hilo automáticamente; también puedes usar «Seguir hilo».',
};

interface ThreadListProps {
  me: Member | null;
  members: Member[];
  categories: ForumCategory[];
  category: CategoryFilter;
  sort: ForumSort;
  status: StatusFilter;
  q: string;
  onCategory: (c: CategoryFilter) => void;
  onSort: (s: ForumSort) => void;
  onStatus: (s: StatusFilter) => void;
  onQuery: (q: string) => void;
  onOpenThread: (id: string) => void;
}

interface Loaded {
  key: string;
  threads?: ForumThread[];
  error?: string;
}

interface LoadedFollowed {
  key: string;
  threads?: FollowedThread[];
  error?: string;
}

function newRepliesText(n: number): string {
  return plural(n, 'respuesta nueva', 'respuestas nuevas');
}

export default function ThreadList({
  me,
  members,
  categories,
  category,
  sort,
  status: requestedStatus,
  q,
  onCategory,
  onSort,
  onStatus,
  onQuery,
  onOpenThread,
}: ThreadListProps) {
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [followed, setFollowed] = useState<LoadedFollowed | null>(null);
  const byId = useMemo(() => memberMap(members), [members]);
  // Sin sesión no hay «Siguiendo»: se vuelve a «Todas».
  const status: StatusFilter = requestedStatus === 'siguiendo' && !me ? 'todas' : requestedStatus;
  const showFollowing = status === 'siguiendo';

  const params = new URLSearchParams({ sort });
  if (category !== 'todas') params.set('category', category);
  if (status === 'sin-respuesta' || status === 'resueltas') params.set('status', status);
  const url = `/api/forum/threads?${params.toString()}`;
  const key = `${url}|${me?.id ?? ''}|${reload}`;
  const followKey = me ? `${me.id}|${reload}` : '';

  useEffect(() => {
    if (showFollowing) return;
    const ctrl = new AbortController();
    api.get<ForumThread[]>(url, { signal: ctrl.signal }).then(
      (threads) => setLoaded({ key, threads }),
      (err: unknown) => {
        if (!ctrl.signal.aborted) setLoaded({ key, error: errorText(err) });
      },
    );
    return () => ctrl.abort();
  }, [key, url, showFollowing]);

  // Hilos seguidos: alimentan el filtro «Siguiendo» y su indicador de novedades.
  useEffect(() => {
    if (!followKey) return;
    const ctrl = new AbortController();
    api.get<FollowedThread[]>('/api/forum/following', { signal: ctrl.signal }).then(
      (threads) => setFollowed({ key: followKey, threads }),
      (err: unknown) => {
        if (!ctrl.signal.aborted) setFollowed({ key: followKey, error: errorText(err) });
      },
    );
    return () => ctrl.abort();
  }, [followKey]);

  const followedCurrent = followKey && followed?.key === followKey ? followed : null;
  const totalNew = (followedCurrent?.threads ?? []).reduce((n, t) => n + t.newReplies, 0);

  let current: Loaded | null;
  if (showFollowing) {
    if (!followedCurrent) current = null;
    else if (followedCurrent.error) current = { key: followKey, error: followedCurrent.error };
    else {
      let list: ForumThread[] = (followedCurrent.threads ?? []).filter(
        (t) => category === 'todas' || t.category === category,
      );
      if (sort === 'top') list = [...list].sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
      current = { key: followKey, threads: list };
    }
  } else {
    current = loaded?.key === key ? loaded : null;
  }
  const newById = new Map((followedCurrent?.threads ?? []).map((t) => [t.id, t.newReplies]));
  const loading = !current;
  const threads = current?.threads ?? [];
  const visible = q.trim() ? threads.filter((t) => matchesQuery([t.title, t.body, ...t.tags], q)) : threads;

  return (
    <>
      <div className="toolbar">
        <div className="segments" role="group" aria-label="Filtrar por categoría">
          <button
            type="button"
            className={`segment${category === 'todas' ? ' active' : ''}`}
            aria-pressed={category === 'todas'}
            onClick={() => onCategory('todas')}
          >
            Todas
          </button>
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              className={`segment${category === c ? ' active' : ''}`}
              aria-pressed={category === c}
              onClick={() => onCategory(c)}
            >
              {FORUM_CATEGORY_LABEL[c] ?? c}
            </button>
          ))}
        </div>
      </div>
      <div className="toolbar">
        <div className="segments" role="group" aria-label="Ordenar">
          <button
            type="button"
            className={`segment${sort === 'recent' ? ' active' : ''}`}
            aria-pressed={sort === 'recent'}
            onClick={() => onSort('recent')}
          >
            Recientes
          </button>
          <button
            type="button"
            className={`segment${sort === 'top' ? ' active' : ''}`}
            aria-pressed={sort === 'top'}
            onClick={() => onSort('top')}
          >
            Más votados
          </button>
        </div>
        <div className="segments" role="group" aria-label="Filtrar por estado">
          {(['todas', 'sin-respuesta', 'resueltas', 'siguiendo'] as StatusFilter[])
            .filter((s) => s !== 'siguiendo' || me)
            .map((s) => (
              <button
                key={s}
                type="button"
                className={`segment${status === s ? ' active' : ''}`}
                aria-pressed={status === s}
                onClick={() => onStatus(s)}
              >
                {STATUS_LABEL[s]}
                {s === 'siguiendo' && totalNew > 0 && ' '}
                {s === 'siguiendo' && totalNew > 0 && (
                  <span className="new-count">
                    {totalNew}{' '}
                    <span className="sr-only">{totalNew === 1 ? 'respuesta nueva' : 'respuestas nuevas'}</span>
                  </span>
                )}
              </button>
            ))}
        </div>
        <div className="search">
          <Search size={17} aria-hidden="true" />
          <label htmlFor="forum-search" className="sr-only">
            Buscar en los foros
          </label>
          <input
            id="forum-search"
            className="input"
            type="search"
            placeholder="Buscar: retie puesta tierra, DPS, autogeneración…"
            value={q}
            onChange={(e) => onQuery(e.target.value)}
          />
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {loading
          ? 'Cargando preguntas…'
          : current?.error
            ? ''
            : plural(visible.length, 'pregunta encontrada', 'preguntas encontradas')}
      </p>

      <div className="stack">
        {loading && (
          <>
            <div className="skeleton" />
            <div className="skeleton" />
          </>
        )}
        {current?.error && (
          <div className="error-banner" role="alert">
            <span style={{ flex: 1 }}>{current.error}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReload((n) => n + 1)}>
              <RefreshCw size={15} aria-hidden="true" />
              Reintentar
            </button>
          </div>
        )}
        {!loading && !current?.error && visible.length === 0 && (
          <div className="empty">
            <MessageSquareText size={36} aria-hidden="true" />
            <p>
              {q.trim()
                ? 'No encontramos preguntas con esas palabras. Prueba con otros términos o publica la tuya.'
                : EMPTY_TEXT[status]}
            </p>
          </div>
        )}
        {visible.map((t) => {
          const author = byId.get(t.authorId);
          const fresh = newById.get(t.id) ?? 0;
          return (
            <article key={t.id} className="card hoverable forum-card" aria-labelledby={`th-${t.id}`}>
              <div className="forum-score" aria-hidden="true">
                <strong>{t.score}</strong>
                <span>{t.score === 1 || t.score === -1 ? 'voto' : 'votos'}</span>
                <span style={{ marginTop: 6 }}>
                  <strong style={{ fontSize: 16 }}>{t.replyCount}</strong>{' '}
                  {t.replyCount === 1 ? 'respuesta' : 'respuestas'}
                </span>
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="row wrap" style={{ gap: 8 }}>
                  <span className={`badge ${FORUM_CATEGORY_BADGE[t.category] ?? ''}`}>{categoryLabel(t.category)}</span>
                  {t.hasValidated && <ValidatedSeal short />}
                  {t.solvedReplyId && <SolvedBadge />}
                  {fresh > 0 && <span className="new-count">{newRepliesText(fresh)}</span>}
                </div>
                <h2 id={`th-${t.id}`} className="forum-title">
                  <a
                    href={`#/foros/${encodeURIComponent(t.id)}`}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                      e.preventDefault();
                      onOpenThread(t.id);
                    }}
                  >
                    {t.title}
                  </a>
                </h2>
                <p className="forum-excerpt">{excerpt(t.body)}</p>
                {t.tags.length > 0 && (
                  <div className="post-tags">
                    {t.tags.map((tag) => (
                      <span key={tag} className="tag">
                        <Tag size={12} aria-hidden="true" /> {tag}
                      </span>
                    ))}
                  </div>
                )}
                <p className="tiny muted" style={{ marginTop: 10 }}>
                  <span className="sr-only">
                    {votesText(t.score)}, {plural(t.replyCount, 'respuesta', 'respuestas')}.{' '}
                  </span>
                  Pregunta de {author?.name ?? 'un miembro'} · Actividad{' '}
                  <time dateTime={t.lastActivityAt}>{timeAgo(t.lastActivityAt)}</time>
                </p>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
