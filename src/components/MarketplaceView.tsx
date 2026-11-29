import { useMemo, useState } from 'react';
import { Briefcase, CalendarClock, Check, HandCoins, MapPin, MessageCircle, Plus, Search, Users, Wifi } from 'lucide-react';
import type { Job, JobKind, Member } from '../types/community';
import Avatar from './Avatar';
import { JOB_KIND_BADGE, JOB_KIND_LABEL, capitalize, longDate, memberMap, timeAgo } from './api';

interface MarketplaceViewProps {
  jobs: Job[];
  members: Member[];
  me: Member | null;
  loading: boolean;
  onApply: (jobId: string) => Promise<void>;
  onMessage: (memberId: string) => void;
  onCompose: (kind?: JobKind) => void;
  /** Abre el diálogo de ingreso. */
  onRequireAuth?: () => void;
}

type Filter = 'todo' | JobKind;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todo', label: 'Todo' },
  { id: 'empleo', label: 'Empleos' },
  { id: 'oferta', label: 'Oferta' },
  { id: 'demanda', label: 'Demanda' },
];

const APPLY_LABEL: Record<JobKind, { idle: string; done: string; count: string }> = {
  empleo: { idle: 'Postularme', done: 'Postulación enviada', count: 'postulados' },
  oferta: { idle: 'Me interesa', done: 'Interés enviado', count: 'interesados' },
  demanda: { idle: 'Puedo ayudar', done: 'Propuesta enviada', count: 'interesados' },
};

function JobCard({
  job,
  poster,
  me,
  onApply,
  onMessage,
  onRequireAuth,
}: {
  job: Job;
  poster?: Member;
  me: Member | null;
  onApply: (jobId: string) => Promise<void>;
  onMessage: (memberId: string) => void;
  onRequireAuth?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const mine = me?.id === job.postedBy;
  const applied = me ? job.applicantIds.includes(me.id) : false;
  const labels = APPLY_LABEL[job.kind];

  async function apply() {
    if (!me && onRequireAuth) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    await onApply(job.id);
    setBusy(false);
  }

  return (
    <article className="card hoverable" aria-labelledby={`job-${job.id}`}>
      <div className="row-between wrap">
        <span className={`badge ${JOB_KIND_BADGE[job.kind]}`}>{JOB_KIND_LABEL[job.kind]}</span>
        <time className="tiny muted" dateTime={job.createdAt}>
          {timeAgo(job.createdAt)}
        </time>
      </div>
      <h2 id={`job-${job.id}`} className="listing-title">
        {job.title}
      </h2>
      <div className="listing-org">{job.company}</div>

      <div className="meta-row" style={{ marginTop: 10 }}>
        <span className="meta">
          <MapPin size={15} aria-hidden="true" />
          {job.location}
        </span>
        <span className="meta">
          <Wifi size={15} aria-hidden="true" />
          {capitalize(job.modality)}
        </span>
        {job.deadline && (
          <span className="meta">
            <CalendarClock size={15} aria-hidden="true" />
            Hasta el {longDate(job.deadline)}
          </span>
        )}
        <span className="meta">
          <Users size={15} aria-hidden="true" />
          {job.applicants} {labels.count}
        </span>
      </div>

      {job.compensation && (
        <div className="row" style={{ marginTop: 12, gap: 8 }}>
          <HandCoins size={18} aria-hidden="true" style={{ color: 'var(--amber)' }} />
          <span className="price" style={{ fontSize: 15 }}>
            {job.compensation}
          </span>
        </div>
      )}

      <p className={`listing-desc${open ? ' open' : ''}`}>{job.description}</p>
      {job.description.length > 180 && (
        <button
          type="button"
          className="btn btn-text btn-sm"
          style={{ paddingLeft: 0 }}
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
        >
          {open ? 'Ver menos' : 'Ver más'}
        </button>
      )}

      {job.tags.length > 0 && (
        <div className="post-tags">
          {job.tags.map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </div>
      )}

      <hr className="divider" />

      <div className="row-between wrap">
        <div className="row" style={{ minWidth: 0 }}>
          <Avatar member={poster} name={poster?.name} size="sm" />
          <div style={{ minWidth: 0 }}>
            <div className="small strong">{poster?.name ?? 'Miembro'}</div>
            <div className="tiny muted">Publicado por</div>
          </div>
        </div>
        <div className="listing-actions" style={{ marginTop: 0 }}>
          {mine ? (
            <span className="badge badge-blue">Tu publicación</span>
          ) : (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => onMessage(job.postedBy)}>
                <MessageCircle size={17} aria-hidden="true" />
                Enviar mensaje
              </button>
              {applied ? (
                <span className="done-note" role="status">
                  <Check size={18} aria-hidden="true" />
                  {labels.done}
                </span>
              ) : (
                <button type="button" className="btn btn-primary" onClick={apply} disabled={busy}>
                  {labels.idle}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}

export default function MarketplaceView({
  jobs,
  members,
  me,
  loading,
  onApply,
  onMessage,
  onCompose,
  onRequireAuth,
}: MarketplaceViewProps) {
  const [filter, setFilter] = useState<Filter>('todo');
  const [search, setSearch] = useState('');
  const byId = useMemo(() => memberMap(members), [members]);

  const q = search.trim().toLowerCase();
  const visible = jobs.filter(
    (j) =>
      (filter === 'todo' || j.kind === filter) &&
      (!q ||
        [j.title, j.company, j.location, j.description, ...j.tags].some((s) => s.toLowerCase().includes(q))),
  );

  const composeLabel =
    filter === 'oferta' ? 'Ofrecer algo' : filter === 'demanda' ? 'Publicar una necesidad' : filter === 'empleo' ? 'Publicar empleo' : 'Publicar';

  return (
    <section className="view" aria-labelledby="market-title">
      <header className="view-header">
        <div>
          <span className="view-eyebrow">
            <Briefcase size={14} aria-hidden="true" />
            Oportunidades
          </span>
          <h1 id="market-title" className="view-title">
            Empleos, oferta y demanda
          </h1>
          <p className="view-subtitle">
            Vacantes, prácticas, servicios y necesidades del sector eléctrico. Conecta directamente con quien publica.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onCompose(filter === 'todo' ? undefined : filter)}
        >
          <Plus size={18} aria-hidden="true" />
          {composeLabel}
        </button>
      </header>

      <div className="toolbar">
        <div className="segments" role="group" aria-label="Filtrar por tipo">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`segment${filter === f.id ? ' active' : ''}`}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className="tiny" style={{ opacity: 0.7 }}>
                {f.id === 'todo' ? jobs.length : jobs.filter((j) => j.kind === f.id).length}
              </span>
            </button>
          ))}
        </div>
        <div className="search">
          <Search size={17} aria-hidden="true" />
          <label htmlFor="market-search" className="sr-only">
            Buscar oportunidades
          </label>
          <input
            id="market-search"
            className="input"
            placeholder="Buscar por cargo, empresa, ciudad o tema"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="stack">
        {loading && jobs.length === 0 && (
          <>
            <div className="skeleton" />
            <div className="skeleton" />
          </>
        )}
        {!loading && visible.length === 0 && (
          <div className="empty">
            <Briefcase size={36} aria-hidden="true" />
            <p>No encontramos publicaciones con esos criterios.</p>
          </div>
        )}
        {visible.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            poster={byId.get(job.postedBy)}
            me={me}
            onApply={onApply}
            onMessage={onMessage}
            onRequireAuth={onRequireAuth}
          />
        ))}
      </div>
    </section>
  );
}
