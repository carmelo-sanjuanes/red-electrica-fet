import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ArrowLeft, Briefcase, FlaskConical, Hash, MessagesSquare, Search, Send, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Channel, CreateMessagePayload, Member, Message } from '../types/community';
import Avatar from './Avatar';
import { ROLE_LABEL, api, clockTime, dayLabel, errorText, memberMap } from './api';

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
}

type Active = { type: 'channel' | 'dm'; id: string };

const THREAD_POLL_MS = 3000;
const INBOX_POLL_MS = 6000;

const CHANNEL_ICONS: Record<string, LucideIcon> = {
  hash: Hash,
  zap: Zap,
  'flask-conical': FlaskConical,
  briefcase: Briefcase,
};

function signature(list: Message[]): string {
  const last = list[list.length - 1];
  return `${list.length}:${last?.id ?? ''}`;
}

function threadQuery(active: Active, meId: string): string {
  return active.type === 'channel'
    ? `/api/messages?channelId=${encodeURIComponent(active.id)}`
    : `/api/messages?dmUserA=${encodeURIComponent(meId)}&dmUserB=${encodeURIComponent(active.id)}`;
}

export default function ChatView({ me, members, channels, target }: ChatViewProps) {
  const [active, setActive] = useState<Active | null>(null);
  const [threadOpen, setThreadOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [inbox, setInbox] = useState<Message[]>([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => memberMap(members), [members]);
  const meId = me?.id ?? '';
  const activeKey = active ? `${active.type}:${active.id}:${meId}` : '';
  const activeKeyRef = useRef(activeKey);
  activeKeyRef.current = activeKey;
  const sigRef = useRef('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const forceScrollRef = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Abrir el destino solicitado desde otra sección (empleos, cursos, directorio…)
  useEffect(() => {
    if (!target) return;
    setActive({ type: target.type, id: target.id });
    setThreadOpen(true);
    setSearch('');
  }, [target]);

  // Canal por defecto
  useEffect(() => {
    if (!active && !target && channels.length > 0) {
      setActive({ type: 'channel', id: channels[0]!.id });
    }
  }, [active, target, channels]);

  // ---- Conversación activa con actualización suave ----
  const fetchThread = useCallback(
    async (silent: boolean) => {
      if (!active || !meId) return;
      const key = activeKeyRef.current;
      if (!silent) setLoadingThread(true);
      try {
        const list = await api.get<Message[]>(threadQuery(active, meId));
        if (activeKeyRef.current !== key) return;
        const sig = signature(list);
        if (sig !== sigRef.current) {
          sigRef.current = sig;
          setMessages(list);
        }
        setError(null);
      } catch (err) {
        if (!silent && activeKeyRef.current === key) setError(errorText(err));
      } finally {
        if (!silent && activeKeyRef.current === key) setLoadingThread(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeKey],
  );

  useEffect(() => {
    if (!active) return;
    sigRef.current = '';
    forceScrollRef.current = true;
    setMessages([]);
    void fetchThread(false);
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchThread(true);
    }, THREAD_POLL_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey]);

  // ---- Bandeja de mensajes directos ----
  const fetchInbox = useCallback(async () => {
    if (!meId) return;
    try {
      const list = await api.get<Message[]>(`/api/messages?dmUserA=${encodeURIComponent(meId)}`);
      setInbox((prev) => (signature(prev) === signature(list) ? prev : list));
    } catch {
      /* la bandeja se reintenta en el siguiente ciclo */
    }
  }, [meId]);

  useEffect(() => {
    void fetchInbox();
    const timer = window.setInterval(() => {
      if (!document.hidden) void fetchInbox();
    }, INBOX_POLL_MS);
    return () => window.clearInterval(timer);
  }, [fetchInbox]);

  // ---- Desplazamiento automático ----
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const last = messages[messages.length - 1];
    if (forceScrollRef.current || nearBottomRef.current || last?.senderId === meId) {
      el.scrollTo({ top: el.scrollHeight, behavior: forceScrollRef.current ? 'auto' : 'smooth' });
      if (messages.length > 0) forceScrollRef.current = false;
    }
  }, [messages, meId]);

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  // ---- Hilos de mensajes directos ----
  const dmThreads = useMemo(() => {
    const map = new Map<string, Message>();
    for (const m of inbox) {
      const partner = m.dmUserA === meId ? m.dmUserB : m.dmUserA;
      if (!partner || partner === meId) continue;
      const prev = map.get(partner);
      if (!prev || prev.createdAt < m.createdAt) map.set(partner, m);
    }
    const list = [...map.entries()]
      .map(([partnerId, last]) => ({ partnerId, last: last as Message | null }))
      .sort((a, b) => (b.last?.createdAt ?? '').localeCompare(a.last?.createdAt ?? ''));
    if (active?.type === 'dm' && !map.has(active.id)) {
      list.unshift({ partnerId: active.id, last: null });
    }
    return list;
  }, [inbox, meId, active]);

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
    setDraft('');
    window.setTimeout(() => inputRef.current?.focus(), 50);
  }

  async function send() {
    const text = draft.trim();
    if (!text || !active || !me || sending) return;
    const payload: CreateMessagePayload =
      active.type === 'channel'
        ? { senderId: me.id, text, channelId: active.id }
        : { senderId: me.id, text, dmUserA: me.id, dmUserB: active.id };
    const temp: Message = {
      id: `tmp-${Date.now()}`,
      channelId: active.type === 'channel' ? active.id : null,
      dmUserA: active.type === 'dm' ? me.id : null,
      dmUserB: active.type === 'dm' ? active.id : null,
      senderId: me.id,
      text,
      createdAt: new Date().toISOString(),
    };
    const key = activeKeyRef.current;
    setSending(true);
    setDraft('');
    setMessages((prev) => [...prev, temp]);
    try {
      const saved = await api.post<Message>('/api/messages', payload);
      if (activeKeyRef.current === key) {
        setMessages((prev) => {
          const next = prev.map((m) => (m.id === temp.id ? saved : m));
          sigRef.current = signature(next);
          return next;
        });
      }
      if (active.type === 'dm') void fetchInbox();
      setError(null);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== temp.id));
      setDraft(text);
      setError(errorText(err));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  const activeChannel = active?.type === 'channel' ? channels.find((c) => c.id === active.id) : undefined;
  const activePartner = active?.type === 'dm' ? byId.get(active.id) : undefined;
  const placeholder = activeChannel
    ? `Escribe en #${activeChannel.name}`
    : activePartner
      ? `Escribe a ${activePartner.name}`
      : 'Escribe un mensaje';

  return (
    <section className="chat-wrap" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <h1 className="sr-only">Mensajes y chat en vivo</h1>
      <div className={`chat${threadOpen ? ' thread-open' : ''}`}>
        {/* ---- Lista de canales y conversaciones ---- */}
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
          <div className="chat-list-scroll">
            {visibleChannels.length > 0 && <div className="chat-group-label">Canales</div>}
            {visibleChannels.map((c) => {
              const Icon = CHANNEL_ICONS[c.icon] ?? Hash;
              const isActive = active?.type === 'channel' && active.id === c.id;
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

            {visibleDms.length > 0 && <div className="chat-group-label">Mensajes directos</div>}
            {visibleDms.map(({ partnerId, last }) => {
              const partner = byId.get(partnerId);
              const isActive = active?.type === 'dm' && active.id === partnerId;
              const preview = last
                ? `${last.senderId === meId ? 'Tú: ' : ''}${last.text}`
                : 'Nueva conversación';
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

            {people.length > 0 && <div className="chat-group-label">Personas</div>}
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
          </div>
        </div>

        {/* ---- Conversación ---- */}
        <div className="chat-thread">
          {active ? (
            <>
              <div className="chat-thread-head">
                <button
                  type="button"
                  className="icon-btn plain chat-back"
                  onClick={() => setThreadOpen(false)}
                  aria-label="Volver a la lista de conversaciones"
                >
                  <ArrowLeft size={20} aria-hidden="true" />
                </button>
                {activeChannel && (
                  <>
                    <span className="channel-hash" aria-hidden="true">
                      {(() => {
                        const Icon = CHANNEL_ICONS[activeChannel.icon] ?? Hash;
                        return <Icon size={18} />;
                      })()}
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <h2 style={{ fontSize: 17 }}>#{activeChannel.name}</h2>
                      <p className="small muted" style={{ lineHeight: 1.35 }}>
                        {activeChannel.description}
                      </p>
                    </div>
                  </>
                )}
                {activePartner && (
                  <>
                    <Avatar member={activePartner} showPresence />
                    <div style={{ minWidth: 0 }}>
                      <h2 style={{ fontSize: 17 }}>{activePartner.name}</h2>
                      <p className="small muted" style={{ lineHeight: 1.35 }}>
                        {activePartner.online ? 'En línea' : 'Desconectado'} · {activePartner.headline}
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div
                className="chat-messages"
                ref={scrollRef}
                onScroll={onScroll}
                role="log"
                aria-live="polite"
                aria-label="Mensajes de la conversación"
              >
                {loadingThread && messages.length === 0 && <p className="small muted">Cargando conversación…</p>}
                {!loadingThread && messages.length === 0 && (
                  <div className="chat-empty">
                    <div>
                      <MessagesSquare size={40} aria-hidden="true" style={{ color: 'var(--border-strong)' }} />
                      <p className="strong" style={{ marginTop: 8 }}>
                        {activePartner ? `Saluda a ${activePartner.name.split(' ')[0]}` : 'Aún no hay mensajes'}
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
                          {!cont && (
                            <div className="msg-meta">
                              {!mine && <strong>{sender?.name ?? 'Miembro'}</strong>}
                              <time dateTime={m.createdAt}>{clockTime(m.createdAt)}</time>
                            </div>
                          )}
                          <div className="bubble" style={m.id.startsWith('tmp-') ? { opacity: 0.7 } : undefined}>
                            {m.text}
                          </div>
                        </div>
                      </div>
                    </Fragment>
                  );
                })}
              </div>

              {error && (
                <div className="error-banner" role="alert" style={{ margin: '0 20px 8px' }}>
                  {error}
                </div>
              )}

              <form
                className="chat-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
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
                  maxLength={2000}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!draft.trim() || sending || !me}
                  aria-label="Enviar mensaje"
                >
                  <Send size={18} aria-hidden="true" />
                  <span className="hide-sm">Enviar</span>
                </button>
              </form>
            </>
          ) : (
            <div className="chat-empty">
              <div>
                <MessagesSquare size={44} aria-hidden="true" style={{ color: 'var(--border-strong)' }} />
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
