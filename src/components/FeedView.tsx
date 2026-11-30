import { Fragment, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Heart, LogIn, MessageCircle, Newspaper, PenLine, Send, Trash2 } from 'lucide-react';
import type { Ad, Member, Post, PostCategory } from '../types/community';
import Avatar from './Avatar';
import AdsPanel from './AdsPanel';
import { POST_CATEGORY_BADGE, POST_CATEGORY_LABEL, ROLE_LABEL, memberMap, timeAgo } from './api';
import DictationButton from './voice/DictationButton';
import ReadAloudButton from './voice/ReadAloudButton';
import { appendDictation } from '../lib/voice/glossary';
import type { ViewId } from '../lib/router/routes';
import { WelcomeGuide } from './welcome/WelcomeGuide';
import { PinnedNotices } from './welcome/PinnedNotices';
import SectorNews from './news/SectorNews';
import '../styles/features.css';
import PostMediaView from './media/PostMediaView';

interface FeedViewProps {
  posts: Post[];
  members: Member[];
  me: Member | null;
  ads: Ad[];
  loading: boolean;
  /** Error de carga global: evita mostrar un estado vacío engañoso. */
  loadError?: string | null;
  onCompose: () => void;
  onLike: (postId: string) => void;
  onComment: (postId: string, text: string) => Promise<boolean>;
  onMessage: (memberId: string) => void;
  /** Elimina una publicación (propia, o cualquiera si eres moderador). */
  onDelete?: (postId: string) => void;
  /** Abre el diálogo de ingreso. */
  onRequireAuth?: () => void;
  /** Cambia de sección (accesos de la guía de bienvenida). */
  onNavigate?: (view: ViewId) => void;
}

const COMMENT_MAX = 2000;

type Filter = 'todo' | PostCategory;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: 'anuncio-fet', label: 'Anuncios' },
  { id: 'noticia', label: 'Noticias' },
  { id: 'retie-creg', label: 'RETIE / CREG' },
  { id: 'renovables', label: 'Renovables' },
  { id: 'evento', label: 'Eventos' },
];

function PostCard({
  post,
  members,
  me,
  onLike,
  onComment,
  onMessage,
  onDelete,
  onRequireAuth,
}: {
  post: Post;
  members: Map<string, Member>;
  me: Member | null;
  onLike: (postId: string) => void;
  onComment: (postId: string, text: string) => Promise<boolean>;
  onMessage: (memberId: string) => void;
  onDelete?: (postId: string) => void;
  onRequireAuth?: () => void;
}) {
  const [showComments, setShowComments] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canDelete = !!onDelete && !!me && (me.id === post.authorId || me.isModerator);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const author = members.get(post.authorId);
  const liked = me ? post.likedBy.includes(me.id) : false;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    const ok = await onComment(post.id, text);
    setSending(false);
    if (ok) setDraft('');
  }

  return (
    <article id={`publicacion-${post.id}`} tabIndex={-1} className="card hoverable" aria-labelledby={`post-${post.id}`}>
      <div className="post-head">
        <Avatar member={author} name={author?.name} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="post-author">{author?.name ?? 'Miembro de la comunidad'}</div>
          <div className="post-sub">
            {author ? `${ROLE_LABEL[author.role]}${author.organization ? ` · ${author.organization}` : ''}` : ''}
            {author ? ' · ' : ''}
            <time dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time>
          </div>
        </div>
        <span className={`badge ${POST_CATEGORY_BADGE[post.category]}`}>{POST_CATEGORY_LABEL[post.category]}</span>
      </div>

      <h2 id={`post-${post.id}`} className="post-title">
        {post.title}
      </h2>
      <p className="post-body">{post.body}</p>
      {post.media && post.media.length > 0 && <PostMediaView media={post.media} title={post.title} />}

      {post.tags.length > 0 && (
        <div className="post-tags">
          {post.tags.map((t) => (
            <span key={t} className="tag">
              #{t.replace(/^#/, '')}
            </span>
          ))}
        </div>
      )}

      <div className="post-actions">
        <button
          type="button"
          className={`post-action${liked ? ' liked' : ''}`}
          aria-pressed={liked}
          onClick={() => onLike(post.id)}
        >
          <Heart size={18} aria-hidden="true" />
          {post.likes} me gusta
        </button>
        <button
          type="button"
          className="post-action"
          aria-expanded={showComments}
          onClick={() => setShowComments((v) => !v)}
        >
          <MessageCircle size={18} aria-hidden="true" />
          {post.comments.length} {post.comments.length === 1 ? 'comentario' : 'comentarios'}
        </button>
        {author && me && author.id !== me.id && (
          <button type="button" className="post-action" onClick={() => onMessage(author.id)}>
            <Send size={17} aria-hidden="true" />
            Enviar mensaje
          </button>
        )}
        <ReadAloudButton text={`${post.title}. ${post.body}`} label="la publicación" />
        {canDelete && (
          <button
            type="button"
            className="post-action"
            aria-expanded={confirmDelete}
            onClick={() => setConfirmDelete((v) => !v)}
          >
            <Trash2 size={17} aria-hidden="true" />
            Eliminar
          </button>
        )}
      </div>

      {canDelete && confirmDelete && (
        <div className="confirm-inline" role="group" aria-label="Confirmar eliminación">
          <span style={{ flex: 1 }}>¿Eliminar esta publicación? No se puede deshacer.</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              setConfirmDelete(false);
              onDelete?.(post.id);
            }}
          >
            Sí, eliminar
          </button>
        </div>
      )}

      {showComments && (
        <div className="comments">
          {post.comments.map((c) => {
            const ca = members.get(c.authorId);
            return (
              <div key={c.id} className="comment">
                <Avatar member={ca} name={ca?.name} size="sm" />
                <div className="comment-bubble">
                  <div className="row-between">
                    <span className="small strong">{ca?.name ?? 'Miembro'}</span>
                    <time className="tiny muted" dateTime={c.createdAt}>
                      {timeAgo(c.createdAt)}
                    </time>
                  </div>
                  <p className="small soft">{c.text}</p>
                </div>
              </div>
            );
          })}
          {!me && (
            <div className="row wrap" style={{ gap: 10 }}>
              <span className="small soft">Ingresa para comentar.</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRequireAuth?.()}>
                <LogIn size={16} aria-hidden="true" />
                Ingresar
              </button>
            </div>
          )}
          {me && (
            <form className="comment-form" onSubmit={submit}>
              <Avatar member={me} size="sm" />
              <label className="sr-only" htmlFor={`c-${post.id}`}>
                Escribe un comentario
              </label>
              <input
                id={`c-${post.id}`}
                className="input"
                placeholder="Escribe un comentario…"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={COMMENT_MAX}
              />
              <DictationButton
                compact
                fieldLabel="el comentario"
                onText={(t) => setDraft((d) => appendDictation(d, t, COMMENT_MAX))}
              />
              <button
                type="submit"
                className="icon-btn"
                aria-label="Enviar comentario"
                disabled={!draft.trim() || sending}
              >
                <Send size={18} aria-hidden="true" />
              </button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}

export default function FeedView({
  posts,
  members,
  me,
  ads,
  loading,
  onCompose,
  onLike,
  onComment,
  onMessage,
  onDelete,
  onRequireAuth,
  loadError,
  onNavigate,
}: FeedViewProps) {
  const [filter, setFilter] = useState<Filter>('todo');
  const byId = useMemo(() => memberMap(members), [members]);
  const visible = filter === 'todo' ? posts : posts.filter((p) => p.category === filter);
  const busyLoading = loading && posts.length === 0;
  const failed = !!loadError && posts.length === 0;
  const firstName = me?.name.replace(/^(Dr\.|Dra\.|Ing\.)\s+/, '').split(' ')[0];

  return (
    <section className="view" aria-labelledby="feed-title" aria-busy={busyLoading || undefined}>
      <header className="view-header">
        <div>
          <span className="view-eyebrow">
            <Newspaper size={14} aria-hidden="true" />
            Comunidad FET
          </span>
          <h1 id="feed-title" className="view-title">
            Noticias y actualizaciones
          </h1>
          <p className="view-subtitle">
            Lo último de la comunidad, la regulación del sector, las energías renovables y los eventos.
          </p>
        </div>
      </header>

      <button type="button" className="compose-prompt" onClick={onCompose}>
        {me && <Avatar member={me} />}
        <span className="fake-input">
          {firstName ? `¿Qué quieres compartir hoy, ${firstName}?` : '¿Qué quieres compartir hoy?'}
        </span>
        <span className="btn btn-soft btn-sm" aria-hidden="true">
          <PenLine size={16} />
          Publicar
        </span>
      </button>

      <div className="toolbar">
        <div className="segments" role="group" aria-label="Filtrar por tema">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`segment${filter === f.id ? ' active' : ''}`}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {busyLoading
          ? 'Cargando publicaciones…'
          : failed
            ? ''
            : visible.length === 1
              ? '1 publicación'
              : `${visible.length} publicaciones`}
      </p>

      <div className="stack">
        {busyLoading && (
          <>
            <div className="skeleton" />
            <div className="skeleton" />
          </>
        )}
        {!busyLoading && !failed && (filter === 'todo' || filter === 'evento') && <PinnedNotices />}
        {!busyLoading && !failed && filter === 'todo' && <SectorNews limit={6} />}
        {!busyLoading && !failed && filter === 'todo' && <WelcomeGuide onCompose={onCompose} onNavigate={onNavigate} />}
        {!loading && !failed && filter !== 'todo' && filter !== 'evento' && visible.length === 0 && (
          <div className="empty">
            <Newspaper size={36} aria-hidden="true" />
            <p>Todavía no hay publicaciones en este tema.</p>
          </div>
        )}
        {visible.map((post, i) => (
          <Fragment key={post.id}>
            <PostCard
              post={post}
              members={byId}
              me={me}
              onLike={onLike}
              onComment={onComment}
              onMessage={onMessage}
              onDelete={onDelete}
              onRequireAuth={onRequireAuth}
            />
            {i === 1 && <AdsPanel ads={ads} variant="inline" index={0} meId={me?.id} onMessage={onMessage} />}
            {i === 5 && <AdsPanel ads={ads} variant="inline" index={1} meId={me?.id} onMessage={onMessage} />}
          </Fragment>
        ))}
      </div>
    </section>
  );
}
