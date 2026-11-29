import { useEffect, useMemo, useState } from 'react';
import { MessageSquareText, RefreshCw, Search, Tag } from 'lucide-react';
import type { ForumCategory, ForumThread, Member } from '../../types/community';
import { api, errorText, memberMap, timeAgo } from '../api';
import ValidatedSeal from './ValidatedSeal';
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

interface ThreadListProps {
  me: Member | null;
  members: Member[];
  categories: ForumCategory[];
  category: CategoryFilter;
  sort: ForumSort;
  q: string;
  onCategory: (c: CategoryFilter) => void;
  onSort: (s: ForumSort) => void;
  onQuery: (q: string) => void;
  onOpenThread: (id: string) => void;
}

interface Loaded {
  key: string;
  threads?: ForumThread[];
  error?: string;
}

export default function ThreadList({
  me,
  members,
  categories,
  category,
  sort,
  q,
  onCategory,
  onSort,
  onQuery,
  onOpenThread,
}: ThreadListProps) {
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const byId = useMemo(() => memberMap(members), [members]);

  const params = new URLSearchParams({ sort });
  if (category !== 'todas') params.set('category', category);
  const url = `/api/forum/threads?${params.toString()}`;
  const key = `${url}|${me?.id ?? ''}|${reload}`;

  useEffect(() => {
    const ctrl = new AbortController();
    api.get<ForumThread[]>(url, { signal: ctrl.signal }).then(
      (threads) => setLoaded({ key, threads }),
      (err: unknown) => {
        if (!ctrl.signal.aborted) setLoaded({ key, error: errorText(err) });
      },
    );
    return () => ctrl.abort();
  }, [key, url]);

  const current = loaded?.key === key ? loaded : null;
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
                : 'Todavía no hay preguntas en esta categoría. ¡Haz la primera!'}
            </p>
          </div>
        )}
        {visible.map((t) => {
          const author = byId.get(t.authorId);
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
