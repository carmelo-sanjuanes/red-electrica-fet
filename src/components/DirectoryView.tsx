import { useState } from 'react';
import { Building2, MapPin, MessageCircle, Search, Users } from 'lucide-react';
import type { Member, MemberRole } from '../types/community';
import Avatar from './Avatar';
import { ROLE_BADGE, ROLE_LABEL } from './api';

interface DirectoryViewProps {
  members: Member[];
  me: Member | null;
  loading: boolean;
  /** Error de carga global: evita mostrar un estado vacío engañoso. */
  loadError?: string | null;
  onMessage: (memberId: string) => void;
  /** Abre el diálogo de ingreso. */
  onRequireAuth?: () => void;
}

type Filter = 'todo' | MemberRole;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todo', label: 'Todos' },
  { id: 'estudiante', label: 'Estudiantes' },
  { id: 'egresado', label: 'Egresados' },
  { id: 'docente', label: 'Docentes' },
  { id: 'empresa', label: 'Empresas' },
  { id: 'contratista', label: 'Contratistas' },
];

export default function DirectoryView({ members, me, loading, loadError, onMessage }: DirectoryViewProps) {
  const [filter, setFilter] = useState<Filter>('todo');
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();

  const visible = members
    .filter(
      (m) =>
        (filter === 'todo' || m.role === filter) &&
        (!q ||
          [m.name, m.headline, m.organization ?? '', m.location, ...m.skills].some((s) => s.toLowerCase().includes(q))),
    )
    .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name, 'es'));
  const busyLoading = loading && members.length === 0;
  const failed = !!loadError && members.length === 0;

  return (
    <section className="view wide" aria-labelledby="dir-title" aria-busy={busyLoading || undefined}>
      <header className="view-header">
        <div>
          <span className="view-eyebrow">
            <Users size={14} aria-hidden="true" />
            Comunidad
          </span>
          <h1 id="dir-title" className="view-title">
            Directorio de miembros
          </h1>
          <p className="view-subtitle">
            Estudiantes, egresados, docentes, empresas y contratistas de la red. Escríbeles con un clic.
          </p>
        </div>
      </header>

      <div className="toolbar">
        <div className="search">
          <Search size={17} aria-hidden="true" />
          <label htmlFor="dir-search" className="sr-only">
            Buscar miembros
          </label>
          <input
            id="dir-search"
            className="input"
            placeholder="Buscar por nombre, empresa, ciudad o especialidad"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      <div className="toolbar">
        <div className="segments" role="group" aria-label="Filtrar por perfil">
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
          ? 'Cargando miembros…'
          : failed
            ? ''
            : visible.length === 1
              ? '1 miembro'
              : `${visible.length} miembros`}
      </p>

      {busyLoading && (
        <div className="grid-3">
          <div className="skeleton" />
          <div className="skeleton" />
          <div className="skeleton" />
        </div>
      )}
      {!loading && !failed && visible.length === 0 && (
        <div className="empty">
          <Users size={36} aria-hidden="true" />
          <p>No encontramos miembros con esos criterios.</p>
        </div>
      )}

      <div className="grid-3">
        {visible.map((m) => {
          const isMe = me?.id === m.id;
          return (
            <article
              key={m.id}
              id={`miembro-${m.id}`}
              tabIndex={-1}
              className="card hoverable member-card"
              aria-labelledby={`mem-${m.id}`}
            >
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <Avatar member={m} size="lg" showPresence />
                <div style={{ minWidth: 0 }}>
                  <h2 id={`mem-${m.id}`} className="member-name">
                    {m.name}
                  </h2>
                  <span className={`badge ${ROLE_BADGE[m.role]}`} style={{ marginTop: 6 }}>
                    {ROLE_LABEL[m.role]}
                  </span>
                </div>
              </div>
              <p className="small soft">{m.headline}</p>
              <div className="meta-row">
                {m.organization && (
                  <span className="meta">
                    <Building2 size={14} aria-hidden="true" />
                    {m.organization}
                  </span>
                )}
                <span className="meta">
                  <MapPin size={14} aria-hidden="true" />
                  {m.location}
                </span>
              </div>
              {m.skills.length > 0 && (
                <div className="member-skills">
                  {m.skills.map((s) => (
                    <span key={s} className="tag">
                      {s}
                    </span>
                  ))}
                </div>
              )}
              <div style={{ marginTop: 'auto' }}>
                {isMe ? (
                  <span className="badge badge-blue">Eres tú</span>
                ) : (
                  <button type="button" className="btn btn-ghost btn-block" onClick={() => onMessage(m.id)}>
                    <MessageCircle size={17} aria-hidden="true" />
                    Enviar mensaje
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
