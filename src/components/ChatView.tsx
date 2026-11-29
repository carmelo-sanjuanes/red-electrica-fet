import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  ArrowLeft,
  Briefcase,
  FlaskConical,
  Hash,
  LogIn,
  MessagesSquare,
  RefreshCw,
  Search,
  Send,
  WifiOff,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Channel, Conversation, CreateMessagePayload, Member, Message } from '../types/community';
import Avatar from './Avatar';
import { ROLE_LABEL, api, clockTime, dayLabel, errorText, isAuthError, memberMap } from './api';
import type { Notify } from './api';
import DictationButton from './voice/DictationButton';
import { appendDictation } from '../lib/voice/glossary';
import '../styles/features.css';

export interface ChatTarget {
  type: 'channel' | 'dm';
  id: string;
  /** Cambia en cada solicitud para reabrir aunque sea el mismo destino. */
  nonce: number;
}

interface ChatViewProps {
  me: Member | null;
  members: Member[];
  channels: Channel[];
  target: ChatTarget | null;
  /** Abre el diálogo de ingreso. */
  onRequireAuth?: () => void;
  notify?: Notify;
  /** Estado de la comprobación de sesión: mientras no sea 'ready', no se afirma que no hay sesión. */
  session?: 'checking' | 'unknown' | 'ready';
  /** Vuelve a comprobar la sesión tras un error de red. */
  onRetrySession?: () => void;
}

type Active = { type: 'channel' | 'dm'; id: string };

/** Sondeo incremental de la conversación abierta (solo con la pestaña visible). */
export const THREAD_POLL_MS = 5000;
const INBOX_POLL_MS = 15000;
const MESSAGE_MAX = 2000;

const CHANNEL_ICONS: Record<string, LucideIcon> = {
  hash: Hash,
  zap: Zap,
  'flask-conical': FlaskConical,
  briefcase: Briefcase,
};

function isVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

/** Une mensajes nuevos sin duplicar (por id) y en orden cronológico. */
export function mergeMessages(prev: Message[], incoming: Message[]): Message[] {
  if (incoming.length === 0) return prev;
  const seen = new Set(prev.map((m) => m.id));
  const added = incoming.filter((m) => !seen.has(m.id));
  if (added.length === 0) return prev;
  return [...prev, ...added].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

// ---------- Sin sesión ----------

function SignedOut({
  onRequireAuth,
  session = 'ready',
  onRetrySession,
}: {
  onRequireAuth?: () => void;
  session?: ChatViewProps['session'];
  onRetrySession?: () => void;
}) {
  if (session === 'checking') {
    return (
      <section className="view" aria-labelledby="chat-title" aria-busy="true">
        <div className="card signed-out">
          <h1 id="chat-title" className="view-title" style={{ fontSize: 24 }}>
            Mensajes
          </h1>
          <p className="soft" role="status">
            Comprobando tu sesión…
          </p>
        </div>
      </section>
    );
  }
  if (session === 'unknown') {
    return (
      <section className="view" aria-labelledby="chat-title">
        <div className="card signed-out">
          <WifiOff size={44} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
          <h1 id="chat-title" className="view-title" style={{ fontSize: 24 }}>
            Mensajes
          </h1>
          <p className="soft">No pudimos comprobar tu sesión. Revisa tu conexión e inténtalo de nuevo.</p>
          <button type="button" className="btn btn-primary" onClick={() => onRetrySession?.()}>
            <RefreshCw size={18} aria-hidden="true" />
            Reintentar
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="view" aria-labelledby="chat-title">
      <div className="card signed-out">
        <MessagesSquare size={44} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
        <h1 id="chat-title" className="view-title" style={{ fontSize: 24 }}>
          Mensajes
        </h1>
        <p className="soft">Ingresa para ver y enviar mensajes</p>
        <button type="button" className="btn btn-primary" onClick={() => onRequireAuth?.()}>
          <LogIn size={18} aria-hidden="true" />
          Ingresar
        </button>
      </div>
    </section>
  );
}

// ---------- Conversación abierta ----------

interface Pending {
  tempId: string;
  text: string;
  createdAt: string;
  status: 'sending' | 'failed';
  error?: string;
}

interface ThreadProps {
  me: Member;
  active: Active;
  byId: Map<string, Member>;
  channel?: Channel;
  partner?: Member;
  onBack: () => void;
  onSent: () => void;
  onRequireAuth?: () => void;
  notify?: Notify;
}

function ChatThread({ me, active, byId, channel, partner, onBack, onSent, onRequireAuth, notify }: ThreadProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [draft, setDraft] = useState('');
  const [liveText, setLiveText] = useState('');

  const lastAtRef = useRef<string | null>(null);
  const knownRef = useRef(new Set<string>());
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const forceScrollRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const authCbRef = useRef(onRequireAuth);
  const notifyRef = useRef(notify);
  const byIdRef = useRef(byId);

  useEffect(() => {
    authCbRef.current = onRequireAuth;
    notifyRef.current = notify;
    byIdRef.current = byId;
  });

  const query =
    active.type === 'channel'
      ? `channelId=${encodeURIComponent(active.id)}`
      : `withUser=${encodeURIComponent(active.id)}`;
  const meId = me.id;

  function remember(list: Message[]) {
    for (const m of list) {
      knownRef.current.add(m.id);
      if (!lastAtRef.current || m.createdAt > lastAtRef.current) lastAtRef.current = m.createdAt;
    }
  }

  // Carga inicial + sondeo incremental (?after=) cada 5 s con la pestaña visible.
  useEffect(() => {
    let cancelled = false;
    let stopped = false;
    let inFlight = false;
    const ctrl = new AbortController();

    async function poll(initial: boolean) {
      if (inFlight || stopped) return;
      inFlight = true;
      try {
        const after = lastAtRef.current;
        const url = `/api/messages?${query}${after ? `&after=${encodeURIComponent(after)}` : ''}`;
        const list = await api.get<Message[]>(url, { signal: ctrl.signal });
        if (cancelled) return;
        const fresh = list.filter((m) => !knownRef.current.has(m.id));
        remember(list);
        if (fresh.length > 0) {
          setMessages((prev) => mergeMessages(prev, fresh));
          // Solo se anuncian mensajes nuevos de otras personas, nunca el historial.
          const others = initial ? [] : fresh.filter((m) => m.senderId !== meId);
          if (others.length === 1) {
            const who = byIdRef.current.get(others[0]!.senderId)?.name ?? 'un miembro';
            setLiveText(`Nuevo mensaje de ${who}: ${others[0]!.text}`);
          } else if (others.length > 1) {
            setLiveText(`${others.length} mensajes nuevos`);
          }
        }
        setError(null);
      } catch (err) {
        if (cancelled) return;
        if (isAuthError(err)) {
          stopped = true;
          setError('Tu sesión terminó. Ingresa de nuevo para seguir conversando.');
          authCbRef.current?.();
        } else if (initial) {
          setError(errorText(err));
        }
      } finally {
        inFlight = false;
        if (initial && !cancelled) setLoading(false);
      }
    }

    void poll(true);
    const timer = window.setInterval(() => {
      if (isVisible()) void poll(false);
    }, THREAD_POLL_MS);
    const onVisibility = () => {
      if (isVisible()) void poll(false);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      ctrl.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [query, meId]);

  // Desplazamiento automático: al abrir, si se está cerca del final o si el mensaje es propio.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const last = messages[messages.length - 1];
    if (forceScrollRef.current || nearBottomRef.current || pending.length > 0 || last?.senderId === meId) {
      if (typeof el.scrollTo === 'function') el.scrollTo({ top: el.scrollHeight });
      if (messages.length > 0) forceScrollRef.current = false;
    }
  }, [messages, pending.length, meId]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  async function deliver(p: Pending) {
    setPending((list) => list.map((x) => (x.tempId === p.tempId ? { ...x, status: 'sending', error: undefined } : x)));
    const payload: CreateMessagePayload =
      active.type === 'channel' ? { text: p.text, channelId: active.id } : { text: p.text, toUserId: active.id };
    try {
      const saved = await api.post<Message>('/api/messages', payload);
      remember([saved]);
      setMessages((prev) => mergeMessages(prev, [saved]));
      setPending((list) => list.filter((x) => x.tempId !== p.tempId));
      onSent();
    } catch (err) {
      setPending((list) =>
        list.map((x) => (x.tempId === p.tempId ? { ...x, status: 'failed', error: errorText(err) } : x)),
      );
      if (isAuthError(err)) onRequireAuth?.();
      else notify?.('No se envió el mensaje. Puedes reintentarlo.', 'error');
    }
  }

  function send() {
    const text = draft.trim();
    if (!text) return;
    const p: Pending = {
      tempId: `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text,
      createdAt: new Date().toISOString(),
      status: 'sending',
    };
    setDraft('');
    setPending((list) => [...list, p]);
    void deliver(p);
    inputRef.current?.focus();
  }

  function discard(tempId: string) {
    setPending((list) => list.filter((x) => x.tempId !== tempId));
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  }

  const title = channel ? `#${channel.name}` : partner ? partner.name : 'Conversación';
  const placeholder = channel
    ? `Escribe en #${channel.name}`
    : partner
      ? `Escribe a ${partner.name}`
      : 'Escribe un mensaje';

  return (
    <>
      <div className="chat-thread-head">
        <button
          type="button"
          className="icon-btn plain chat-back"
          onClick={onBack}
          aria-label="Volver a la lista de conversaciones"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        {channel && (
          <>
            <span className="channel-hash" aria-hidden="true">
              {(() => {
                const Icon = CHANNEL_ICONS[channel.icon] ?? Hash;
                return <Icon size={18} />;
              })()}
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 17 }}>#{channel.name}</h2>
              <p className="small muted" style={{ lineHeight: 1.35 }}>
                {channel.description}
              </p>
            </div>
          </>
        )}
        {!channel && (
          <>
            <Avatar member={partner} name={partner?.name} showPresence />
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 17 }}>{partner?.name ?? 'Miembro'}</h2>
              {partner && (
                <p className="small muted" style={{ lineHeight: 1.35 }}>
                  {partner.online ? 'En línea' : 'Desconectado'} · {partner.headline}
                </p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Historial recorrible con teclado (flechas, Re Pág/Av Pág). Los mensajes nuevos de otros se anuncian aparte. */}
      <div
        className="chat-messages"
        ref={scrollRef}
        onScroll={onScroll}
        role="log"
        aria-live="off"
        aria-label={`Mensajes de ${title}`}
        aria-busy={loading}
        // Región desplazable: debe poder enfocarse para recorrerla con el teclado (WCAG 2.1.1).
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
      >
        {loading && messages.length === 0 && <p className="small muted">Cargando conversación…</p>}
        {!loading && messages.length === 0 && pending.length === 0 && !error && (
          <div className="chat-empty">
            <div>
              <MessagesSquare size={40} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
              <p className="strong" style={{ marginTop: 8 }}>
                {partner ? `Saluda a ${partner.name.split(' ')[0]}` : 'Aún no hay mensajes'}
              </p>
              <p className="small">Escribe el primer mensaje cuando quieras.</p>
            </div>
          </div>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt);
          const cont =
            !!prev &&
            !newDay &&
            prev.senderId === m.senderId &&
            new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60 * 1000;
          const sender = byId.get(m.senderId);
          const mine = m.senderId === meId;
          return (
            <Fragment key={m.id}>
              {newDay && <div className="day-sep">{dayLabel(m.createdAt)}</div>}
              <div className={`msg${mine ? ' mine' : ''}${cont ? ' cont' : ''}`}>
                {!cont && !mine && <Avatar member={sender} name={sender?.name} size="sm" />}
                <div className="msg-col">
                  {!cont ? (
                    <div className="msg-meta">
                      <strong className={mine ? 'sr-only' : undefined}>
                        {mine ? 'Tú' : (sender?.name ?? 'Miembro')}
                      </strong>
                      <time dateTime={m.createdAt}>{clockTime(m.createdAt)}</time>
                    </div>
                  ) : (
                    <span className="sr-only">
                      {mine ? 'Tú' : (sender?.name ?? 'Miembro')}, {clockTime(m.createdAt)}:
                    </span>
                  )}
                  <div className="bubble">{m.text}</div>
                </div>
              </div>
            </Fragment>
          );
        })}
        {pending.map((p) => (
          <div key={p.tempId} className="msg mine">
            <div className="msg-col">
              <div className={`bubble ${p.status === 'failed' ? 'failed' : 'pending'}`}>{p.text}</div>
              {p.status === 'sending' ? (
                <span className="msg-state">Enviando…</span>
              ) : (
                <span className="msg-state failed">
                  No se envió
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      // El botón desaparece al reintentar: el foco vuelve al campo del mensaje.
                      void deliver(p);
                      inputRef.current?.focus();
                    }}
                  >
                    Reintentar
                  </button>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      discard(p.tempId);
                      inputRef.current?.focus();
                    }}
                  >
                    Descartar
                  </button>
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveText}
      </div>

      {error && (
        <div className="error-banner" role="alert" style={{ margin: '0 20px 8px' }}>
          <span style={{ flex: 1 }}>{error}</span>
        </div>
      )}

      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label htmlFor="chat-draft" className="sr-only">
          {placeholder}
        </label>
        <textarea
          id="chat-draft"
          ref={inputRef}
          className="textarea"
          rows={1}
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={MESSAGE_MAX}
        />
        <DictationButton
          compact
          fieldLabel="el mensaje"
          onText={(t) => setDraft((d) => appendDictation(d, t, MESSAGE_MAX))}
        />
        <button type="submit" className="btn btn-primary" disabled={!draft.trim()} aria-label="Enviar mensaje">
          <Send size={18} aria-hidden="true" />
          <span className="hide-sm" aria-hidden="true">
            Enviar
          </span>
        </button>
      </form>
    </>
  );
}

// ---------- Lista + conversación (con sesión) ----------

function ChatInner({
  me,
  members,
  channels,
  target,
  onRequireAuth,
  notify,
}: Omit<ChatViewProps, 'me'> & { me: Member }) {
  const [seenTarget, setSeenTarget] = useState<ChatTarget | null>(target);
  const [active, setActive] = useState<Active | null>(target ? { type: target.type, id: target.id } : null);
  const [threadOpen, setThreadOpen] = useState(!!target);
  const [search, setSearch] = useState('');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [inboxTick, setInboxTick] = useState(0);
  const authCbRef = useRef(onRequireAuth);

  useEffect(() => {
    authCbRef.current = onRequireAuth;
  });

  // Destino solicitado desde otra sección (empleos, cursos, directorio…): se ajusta durante el render.
  if (target && target !== seenTarget) {
    setSeenTarget(target);
    setActive({ type: target.type, id: target.id });
    setThreadOpen(true);
    setSearch('');
  }

  const byId = useMemo(() => memberMap(members), [members]);
  const meId = me.id;
  const firstChannelId = channels[0]?.id;
  const current = useMemo<Active | null>(
    () => active ?? (firstChannelId ? { type: 'channel', id: firstChannelId } : null),
    [active, firstChannelId],
  );
  const activeKey = current ? `${current.type}:${current.id}` : '';

  // Bandeja de mensajes directos (GET /api/conversations).
  useEffect(() => {
    let cancelled = false;
    let stopped = false;
    const ctrl = new AbortController();
    async function load() {
      if (stopped) return;
      try {
        const list = await api.get<Conversation[]>('/api/conversations', { signal: ctrl.signal });
        if (!cancelled) setConversations(list);
      } catch (err) {
        if (cancelled) return;
        if (isAuthError(err)) {
          stopped = true;
          authCbRef.current?.();
        }
        /* otros errores: se reintenta en el siguiente ciclo */
      }
    }
    void load();
    const timer = window.setInterval(() => {
      if (isVisible()) void load();
    }, INBOX_POLL_MS);
    return () => {
      cancelled = true;
      ctrl.abort();
      window.clearInterval(timer);
    };
  }, [meId, inboxTick]);

  const dmThreads = useMemo(() => {
    const list = conversations
      .filter((c) => c.withUserId !== meId)
      .map((c) => ({ partnerId: c.withUserId, last: c.lastMessage as Message | null }));
    if (current?.type === 'dm' && !list.some((t) => t.partnerId === current.id)) {
      list.unshift({ partnerId: current.id, last: null });
    }
    return list;
  }, [conversations, meId, current]);

  const q = search.trim().toLowerCase();
  const visibleChannels = q ? channels.filter((c) => c.name.toLowerCase().includes(q)) : channels;
  const visibleDms = q
    ? dmThreads.filter((t) => (byId.get(t.partnerId)?.name ?? '').toLowerCase().includes(q))
    : dmThreads;
  const people = q
    ? members
        .filter(
          (m) =>
            m.id !== meId &&
            !dmThreads.some((t) => t.partnerId === m.id) &&
            (m.name.toLowerCase().includes(q) || (m.organization ?? '').toLowerCase().includes(q)),
        )
        .slice(0, 8)
    : [];

  function open(next: Active) {
    setActive(next);
    setThreadOpen(true);
    window.setTimeout(() => document.getElementById('chat-draft')?.focus(), 50);
  }

  const activeChannel = current?.type === 'channel' ? channels.find((c) => c.id === current.id) : undefined;
  const activePartner = current?.type === 'dm' ? byId.get(current.id) : undefined;

  return (
    <section className="chat-wrap" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <h1 className="sr-only">Mensajes y chat en vivo</h1>
      <div className={`chat${threadOpen ? ' thread-open' : ''}`}>
        <div className="chat-list">
          <div className="chat-list-head">
            <h2 style={{ fontSize: 20, marginBottom: 12 }}>Mensajes</h2>
            <div className="search">
              <Search size={17} aria-hidden="true" />
              <label htmlFor="chat-search" className="sr-only">
                Buscar canales o personas
              </label>
              <input
                id="chat-search"
                className="input"
                placeholder="Buscar canales o personas"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <nav className="chat-list-scroll" aria-label="Canales y conversaciones">
            {visibleChannels.length > 0 && <h3 className="chat-group-label">Canales</h3>}
            {visibleChannels.map((c) => {
              const Icon = CHANNEL_ICONS[c.icon] ?? Hash;
              const isActive = current?.type === 'channel' && current.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`chat-item${isActive ? ' active' : ''}`}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => open({ type: 'channel', id: c.id })}
                >
                  <span className="channel-hash" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span className="chat-item-name" style={{ display: 'block' }}>
                      #{c.name}
                    </span>
                    <span className="chat-item-sub" style={{ display: 'block' }}>
                      {c.description}
                    </span>
                  </span>
                </button>
              );
            })}

            {visibleDms.length > 0 && <h3 className="chat-group-label">Mensajes directos</h3>}
            {visibleDms.map(({ partnerId, last }) => {
              const partner = byId.get(partnerId);
              const isActive = current?.type === 'dm' && current.id === partnerId;
              const preview = last ? `${last.senderId === meId ? 'Tú: ' : ''}${last.text}` : 'Nueva conversación';
              return (
                <button
                  key={partnerId}
                  type="button"
                  className={`chat-item${isActive ? ' active' : ''}`}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => open({ type: 'dm', id: partnerId })}
                >
                  <Avatar member={partner} name={partner?.name} size="sm" showPresence />
                  <span style={{ minWidth: 0 }}>
                    <span className="chat-item-name" style={{ display: 'block' }}>
                      {partner?.name ?? 'Miembro'}
                    </span>
                    <span className="chat-item-sub" style={{ display: 'block' }}>
                      {preview}
                    </span>
                  </span>
                </button>
              );
            })}

            {people.length > 0 && <h3 className="chat-group-label">Personas</h3>}
            {people.map((m) => (
              <button
                key={m.id}
                type="button"
                className="chat-item"
                onClick={() => {
                  setSearch('');
                  open({ type: 'dm', id: m.id });
                }}
              >
                <Avatar member={m} size="sm" showPresence />
                <span style={{ minWidth: 0 }}>
                  <span className="chat-item-name" style={{ display: 'block' }}>
                    {m.name}
                  </span>
                  <span className="chat-item-sub" style={{ display: 'block' }}>
                    {ROLE_LABEL[m.role]}
                    {m.organization ? ` · ${m.organization}` : ''}
                  </span>
                </span>
              </button>
            ))}

            {q && visibleChannels.length === 0 && visibleDms.length === 0 && people.length === 0 && (
              <p className="small muted" style={{ padding: '16px 12px' }}>
                No encontramos canales ni personas con ese nombre.
              </p>
            )}
            {!q && (
              <p className="tiny muted" style={{ padding: '18px 12px 0' }}>
                Busca a cualquier miembro por su nombre para escribirle directamente.
              </p>
            )}
          </nav>
        </div>

        <div className="chat-thread">
          {current ? (
            <ChatThread
              key={`${activeKey}:${meId}`}
              me={me}
              active={current}
              byId={byId}
              channel={activeChannel}
              partner={activePartner}
              onBack={() => setThreadOpen(false)}
              onSent={() => {
                if (current.type === 'dm') setInboxTick((n) => n + 1);
              }}
              onRequireAuth={onRequireAuth}
              notify={notify}
            />
          ) : (
            <div className="chat-empty">
              <div>
                <MessagesSquare size={44} aria-hidden="true" style={{ color: 'var(--text-muted)' }} />
                <p className="strong" style={{ marginTop: 8 }}>
                  Elige un canal o una conversación
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function ChatView(props: ChatViewProps) {
  const { me, onRequireAuth, session, onRetrySession } = props;
  if (!me) return <SignedOut onRequireAuth={onRequireAuth} session={session} onRetrySession={onRetrySession} />;
  return <ChatInner key={me.id} {...props} me={me} />;
}
