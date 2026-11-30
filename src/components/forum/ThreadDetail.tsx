import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowLeft, BadgeCheck, CircleCheck, MessageSquareText, RefreshCw, Tag } from 'lucide-react';
import type {
  CreateReplyPayload,
  FollowResponse,
  ForumReply,
  ForumThreadDetail,
  Member,
  SolvedReplyPayload,
  VotePayload,
  VoteResponse,
  VoteValue,
} from '../../types/community';
import { ROLE_LABEL, api, errorText, isAuthError, longDate, memberMap, timeAgo } from '../api';
import type { Notify } from '../api';
import Avatar from '../Avatar';
import DictationButton from '../voice/DictationButton';
import ReadAloudButton from '../voice/ReadAloudButton';
import { appendDictation } from '../../lib/voice/glossary';
import FollowButton from './FollowButton';
import ReportButton from './ReportButton';
import SolvedBadge from './SolvedBadge';
import ValidatedSeal from './ValidatedSeal';
import VoteButtons from './VoteButtons';
import {
  FORUM_CATEGORY_BADGE,
  apiFieldErrors,
  canMarkSolved,
  canValidate,
  categoryLabel,
  plural,
  scoreAfterVote,
} from './forumShared';

interface ThreadDetailProps {
  threadId: string;
  me: Member | null;
  members: Member[];
  onBack: () => void;
  onMessage: (memberId: string) => void;
  onRequireAuth?: () => void;
  notify: Notify;
}

interface Loaded {
  key: string;
  data?: ForumThreadDetail;
  error?: string;
  notFound?: boolean;
}

const REPLY_MAX = 5000;

function AuthorName({
  member,
  id,
  me,
  onMessage,
}: {
  member?: Member;
  id: string;
  me: Member | null;
  onMessage: (memberId: string) => void;
}) {
  const name = member?.name ?? 'Miembro de la comunidad';
  if (me?.id === id) return <span className="strong">{name} (tú)</span>;
  return (
    <button type="button" className="author-link" onClick={() => onMessage(id)} aria-label={`${name}: enviar mensaje`}>
      {name}
    </button>
  );
}

export default function ThreadDetail({
  threadId,
  me,
  members,
  onBack,
  onMessage,
  onRequireAuth,
  notify,
}: ThreadDetailProps) {
  const [reload, setReload] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busyVote, setBusyVote] = useState<string | null>(null);
  const [busyValidate, setBusyValidate] = useState<string | null>(null);
  const [busySolved, setBusySolved] = useState<string | null>(null);
  const [busyFollow, setBusyFollow] = useState(false);
  const [reply, setReply] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const byId = useMemo(() => memberMap(members), [members]);
  const formId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  /** data-focus-key del botón que tenía el foco antes de actualizar los datos (votar, validar). */
  const restoreFocus = useRef<string | null>(null);

  const key = `${threadId}|${me?.id ?? ''}|${reload}`;

  useEffect(() => {
    const ctrl = new AbortController();
    api.get<ForumThreadDetail>(`/api/forum/threads/${encodeURIComponent(threadId)}`, { signal: ctrl.signal }).then(
      (data) => setLoaded({ key, data }),
      (err: unknown) => {
        if (ctrl.signal.aborted) return;
        const status = (err as { status?: number }).status;
        setLoaded({ key, error: errorText(err), notFound: status === 404 });
      },
    );
    return () => ctrl.abort();
  }, [key, threadId]);

  const current = loaded?.key === key ? loaded : null;
  const data = current?.data;

  function setData(next: ForumThreadDetail) {
    const active = document.activeElement;
    const focusKey = active instanceof HTMLElement ? active.dataset.focusKey : undefined;
    if (focusKey) restoreFocus.current = focusKey;
    setLoaded({ key, data: next });
  }

  // Al reordenar las respuestas (p. ej. la validada pasa al primer lugar) React mueve los nodos y el
  // navegador suelta el foco: se devuelve al mismo botón por su clave estable.
  useLayoutEffect(() => {
    const focusKey = restoreFocus.current;
    if (!focusKey) return;
    restoreFocus.current = null;
    const candidates = sectionRef.current?.querySelectorAll<HTMLElement>('[data-focus-key]') ?? [];
    const el = Array.from(candidates).find((x) => x.dataset.focusKey === focusKey);
    if (el && document.activeElement !== el) el.focus({ preventScroll: false });
  }, [loaded]);

  function handleError(err: unknown) {
    if (isAuthError(err)) {
      onRequireAuth?.();
      return;
    }
    notify(errorText(err), 'error');
  }

  async function vote(targetType: 'thread' | 'reply', targetId: string, value: VoteValue) {
    if (!me) {
      onRequireAuth?.();
      return;
    }
    if (!data) return;
    const before = data;
    // Actualización inmediata; el servidor confirma el puntaje.
    const apply = (score: number, myVote: VoteValue | null): ForumThreadDetail =>
      targetType === 'thread'
        ? { ...before, thread: { ...before.thread, score, myVote } }
        : { ...before, replies: before.replies.map((r) => (r.id === targetId ? { ...r, score, myVote } : r)) };
    const target = targetType === 'thread' ? before.thread : before.replies.find((r) => r.id === targetId);
    if (!target) return;
    setData(apply(scoreAfterVote(target.score, target.myVote, value), value));
    setBusyVote(targetId);
    try {
      const payload: VotePayload = { targetType, targetId, value };
      const res = await api.post<VoteResponse>('/api/forum/vote', payload);
      setData(apply(res.score, res.myVote));
    } catch (err) {
      setData(before);
      handleError(err);
    } finally {
      setBusyVote(null);
    }
  }

  async function toggleValidate(r: ForumReply) {
    if (!me) {
      onRequireAuth?.();
      return;
    }
    setBusyValidate(r.id);
    try {
      const next = await api.post<ForumThreadDetail>(`/api/forum/replies/${encodeURIComponent(r.id)}/validate`, {});
      setData(next);
      const nowValid = next.replies.find((x) => x.id === r.id)?.validated;
      notify(
        nowValid
          ? 'Marcaste la respuesta como Respuesta Técnica Validada.'
          : 'Quitaste la marca de Respuesta Técnica Validada.',
        'ok',
      );
    } catch (err) {
      handleError(err);
    } finally {
      setBusyValidate(null);
    }
  }

  async function toggleSolved(r: ForumReply) {
    if (!me) {
      onRequireAuth?.();
      return;
    }
    if (!data) return;
    const wasSolved = data.thread.solvedReplyId === r.id;
    const path = `/api/forum/threads/${encodeURIComponent(data.thread.id)}/solved`;
    setBusySolved(r.id);
    try {
      const payload: SolvedReplyPayload = { replyId: r.id };
      const next = wasSolved
        ? await api.del<ForumThreadDetail>(path)
        : await api.post<ForumThreadDetail>(path, payload);
      setData(next);
      notify(
        wasSolved
          ? 'Quitaste la marca: la pregunta vuelve a quedar sin resolver.'
          : 'Marcaste la pregunta como resuelta con esta respuesta.',
        'ok',
      );
    } catch (err) {
      handleError(err);
    } finally {
      setBusySolved(null);
    }
  }

  async function toggleFollow() {
    if (!me) {
      onRequireAuth?.();
      return;
    }
    if (!data) return;
    const before = data;
    const path = `/api/forum/threads/${encodeURIComponent(before.thread.id)}/follow`;
    setBusyFollow(true);
    try {
      const res = before.thread.following ? await api.del<FollowResponse>(path) : await api.post<FollowResponse>(path);
      setData({ ...before, thread: { ...before.thread, following: res.following } });
      notify(
        res.following
          ? 'Sigues este hilo: verás sus respuestas nuevas en «Siguiendo».'
          : 'Dejaste de seguir este hilo.',
        'ok',
      );
    } catch (err) {
      handleError(err);
    } finally {
      setBusyFollow(false);
    }
  }

  async function submitReply(e: FormEvent) {
    e.preventDefault();
    if (!me) {
      onRequireAuth?.();
      return;
    }
    const body = reply.trim();
    if (!body) {
      setReplyError('Escribe o dicta tu respuesta antes de publicarla.');
      return;
    }
    setSending(true);
    setReplyError(null);
    try {
      const payload: CreateReplyPayload = { body };
      const next = await api.post<ForumThreadDetail>(
        `/api/forum/threads/${encodeURIComponent(threadId)}/replies`,
        payload,
      );
      setData(next);
      setReply('');
      notify('Tu respuesta quedó publicada.', 'ok');
    } catch (err) {
      if (isAuthError(err)) onRequireAuth?.();
      setReplyError(apiFieldErrors(err).body ?? errorText(err));
    } finally {
      setSending(false);
    }
  }

  const back = (
    <button type="button" className="btn btn-text" style={{ paddingLeft: 0 }} onClick={onBack}>
      <ArrowLeft size={18} aria-hidden="true" />
      Volver a los foros
    </button>
  );

  if (!current) {
    return (
      <section className="view" aria-busy="true" aria-label="Cargando pregunta">
        {back}
        <p className="sr-only" role="status">
          Cargando pregunta…
        </p>
        <div className="skeleton" style={{ height: 220 }} />
        <div className="skeleton" />
      </section>
    );
  }

  if (!data) {
    return (
      <section className="view" aria-labelledby="thread-error">
        {back}
        <div className="empty">
          <MessageSquareText size={36} aria-hidden="true" />
          <h1 id="thread-error" style={{ fontSize: 20 }}>
            {current.notFound ? 'Esta pregunta no existe o fue eliminada' : 'No pudimos cargar la pregunta'}
          </h1>
          {!current.notFound && <p role="alert">{current.error}</p>}
          {!current.notFound && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReload((n) => n + 1)}>
              <RefreshCw size={15} aria-hidden="true" />
              Reintentar
            </button>
          )}
        </div>
      </section>
    );
  }

  const { thread, replies } = data;
  const author = byId.get(thread.authorId);
  const validated = replies.find((r) => r.validated);
  const iCanValidate = canValidate(me);
  const iCanMarkSolved = canMarkSolved(me, thread);
  const iAmAuthor = me?.id === thread.authorId;
  const solved = replies.find((r) => r.id === thread.solvedReplyId);
  const listenText = [
    thread.title,
    thread.body,
    validated ? `Respuesta técnica validada: ${validated.body}` : '',
    solved && solved !== validated ? `Respuesta que resolvió la duda: ${solved.body}` : '',
    plural(replies.length, 'respuesta', 'respuestas'),
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <section className="view" aria-labelledby="thread-title" ref={sectionRef}>
      {back}

      <article className="card" aria-labelledby="thread-title">
        <div className="thread-layout">
          <VoteButtons
            score={thread.score}
            myVote={thread.myVote}
            subject="la pregunta"
            own={me?.id === thread.authorId}
            busy={busyVote === thread.id}
            focusKey={`vote-${thread.id}`}
            onVote={(v) => void vote('thread', thread.id, v)}
          />
          <div style={{ minWidth: 0 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <span className={`badge ${FORUM_CATEGORY_BADGE[thread.category] ?? ''}`}>
                {categoryLabel(thread.category)}
              </span>
              {thread.hasValidated && <ValidatedSeal short />}
              {thread.solvedReplyId && <SolvedBadge />}
            </div>
            <h1 id="thread-title" className="view-title" style={{ fontSize: 26, margin: '10px 0 8px' }}>
              {thread.title}
            </h1>
            <div className="row" style={{ marginBottom: 14 }}>
              <Avatar member={author} name={author?.name} size="sm" />
              <div className="small" style={{ minWidth: 0 }}>
                <AuthorName member={author} id={thread.authorId} me={me} onMessage={onMessage} />
                <div className="tiny muted">
                  {author ? `${ROLE_LABEL[author.role]} · ` : ''}
                  <time dateTime={thread.createdAt}>{timeAgo(thread.createdAt)}</time>
                </div>
              </div>
            </div>
            <p className="thread-body">{thread.body}</p>
            {thread.tags.length > 0 && (
              <div className="post-tags">
                {thread.tags.map((t) => (
                  <span key={t} className="tag">
                    <Tag size={12} aria-hidden="true" /> {t}
                  </span>
                ))}
              </div>
            )}
            <div className="post-actions">
              <ReadAloudButton text={listenText} label="la pregunta y su respuesta validada" />
              <FollowButton following={thread.following} busy={busyFollow} onToggle={() => void toggleFollow()} />
              <ReportButton
                targetType="thread"
                targetId={thread.id}
                subject="esta pregunta"
                me={me}
                onRequireAuth={onRequireAuth}
                notify={notify}
              />
            </div>
          </div>
        </div>
      </article>

      <p className="legal-note" style={{ margin: '16px 0' }}>
        Las respuestas son orientación entre colegas: no sustituyen un concepto técnico, un diseño ni una inspección
        certificada.
      </p>

      <h2 style={{ fontSize: 20, margin: '8px 0 12px' }}>{plural(replies.length, 'respuesta', 'respuestas')}</h2>

      <div className="stack">
        {replies.length === 0 && (
          <div className="empty">
            <MessageSquareText size={32} aria-hidden="true" />
            <p>Aún no hay respuestas. Si conoces el tema, comparte tu experiencia.</p>
          </div>
        )}
        {replies.map((r) => {
          const ra = byId.get(r.authorId);
          const validator = r.validatedBy ? byId.get(r.validatedBy) : undefined;
          const own = me?.id === r.authorId;
          const isSolved = thread.solvedReplyId === r.id;
          return (
            <article
              key={r.id}
              className={`card reply-card${r.validated ? ' is-validated' : ''}${isSolved ? ' is-solved' : ''}`}
              aria-labelledby={`reply-${r.id}-by`}
            >
              {r.validated && (
                <div className="validated-note">
                  <ValidatedSeal />
                  <span>
                    Validada por {validator?.name ?? 'un docente'}
                    {r.validatedAt && (
                      <>
                        {' '}
                        el <time dateTime={r.validatedAt}>{longDate(r.validatedAt)}</time>
                      </>
                    )}
                  </span>
                </div>
              )}
              {isSolved && (
                <div className="solved-note">
                  <SolvedBadge label="Resolvió la duda" />
                  <span>Marcada como la respuesta que resolvió la duda de quien preguntó</span>
                </div>
              )}
              <div className="thread-layout">
                <VoteButtons
                  score={r.score}
                  myVote={r.myVote}
                  subject={`la respuesta de ${ra?.name ?? 'un miembro'}`}
                  own={own}
                  busy={busyVote === r.id}
                  focusKey={`vote-${r.id}`}
                  onVote={(v) => void vote('reply', r.id, v)}
                />
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ marginBottom: 10 }}>
                    <Avatar member={ra} name={ra?.name} size="sm" />
                    <div className="small" style={{ minWidth: 0 }}>
                      <h3
                        id={`reply-${r.id}-by`}
                        style={{ fontSize: 'inherit', fontFamily: 'inherit', fontWeight: 'inherit' }}
                      >
                        <span className="sr-only">Respuesta de </span>
                        <AuthorName member={ra} id={r.authorId} me={me} onMessage={onMessage} />
                      </h3>
                      <div className="tiny muted">
                        {ra ? `${ROLE_LABEL[ra.role]} · ` : ''}
                        <time dateTime={r.createdAt}>{timeAgo(r.createdAt)}</time>
                      </div>
                    </div>
                  </div>
                  <p className="thread-body">{r.body}</p>
                  <div className="post-actions">
                    <ReadAloudButton text={r.body} label={`la respuesta de ${ra?.name ?? 'un miembro'}`} />
                    {iCanValidate && !own && (
                      <button
                        type="button"
                        className={`btn btn-sm ${r.validated ? 'btn-ghost' : 'btn-soft'}`}
                        data-focus-key={`validate-${r.id}`}
                        aria-disabled={busyValidate === r.id || undefined}
                        onClick={() => {
                          if (busyValidate !== r.id) void toggleValidate(r);
                        }}
                      >
                        <BadgeCheck size={16} aria-hidden="true" />
                        {r.validated ? 'Quitar validación' : 'Marcar como Respuesta Técnica Validada'}
                      </button>
                    )}
                    {iCanMarkSolved && (
                      <button
                        type="button"
                        className={`btn btn-sm ${isSolved ? 'btn-ghost' : 'btn-soft'}`}
                        data-focus-key={`solved-${r.id}`}
                        aria-disabled={busySolved === r.id || undefined}
                        onClick={() => {
                          if (busySolved !== r.id) void toggleSolved(r);
                        }}
                      >
                        <CircleCheck size={16} aria-hidden="true" />
                        {isSolved
                          ? 'Quitar marca de resuelta'
                          : iAmAuthor
                            ? 'Marcar como la que resolvió mi duda'
                            : 'Marcar como la que resolvió la duda'}
                      </button>
                    )}
                    <ReportButton
                      targetType="reply"
                      targetId={r.id}
                      subject="esta respuesta"
                      me={me}
                      onRequireAuth={onRequireAuth}
                      notify={notify}
                    />
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <form className="card stack" style={{ marginTop: 20, gap: 12 }} onSubmit={submitReply} noValidate>
        <h2 style={{ fontSize: 18 }}>
          {me ? <label htmlFor={`${formId}-reply`}>Tu respuesta</label> : 'Tu respuesta'}
        </h2>
        {me ? (
          <>
            <div className="field-with-voice">
              <textarea
                id={`${formId}-reply`}
                className="textarea"
                rows={5}
                maxLength={REPLY_MAX}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                aria-invalid={replyError ? true : undefined}
                aria-describedby={replyError ? `${formId}-err` : `${formId}-hint`}
                placeholder="Comparte tu experiencia y, si aplica, la norma y el numeral."
              />
              <DictationButton
                fieldLabel="la respuesta"
                onText={(t) => setReply((v) => appendDictation(v, t, REPLY_MAX))}
              />
            </div>
            {replyError ? (
              <span id={`${formId}-err`} className="field-error" role="alert">
                {replyError}
              </span>
            ) : (
              <span id={`${formId}-hint`} className="field-hint">
                Puedes escribir o dictar. Revisa el texto antes de publicar.
              </span>
            )}
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={sending}>
                {sending ? 'Publicando…' : 'Publicar respuesta'}
              </button>
            </div>
          </>
        ) : (
          <div className="row wrap" style={{ gap: 12 }}>
            <p className="small soft">Ingresa para responder y votar.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onRequireAuth?.()}>
              Ingresar
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
