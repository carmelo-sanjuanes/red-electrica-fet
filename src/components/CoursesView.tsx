import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  Cpu,
  MessageCircle,
  MonitorPlay,
  PenTool,
  Plus,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Course, CourseCategory, Member } from '../types/community';
import Avatar from './Avatar';
import EmptyState from './shell/EmptyState';
import { COURSE_CATEGORY_LABEL, capitalize, isBeforeToday, longDate, memberMap, openFirst } from './api';

interface CoursesViewProps {
  courses: Course[];
  members: Member[];
  me: Member | null;
  loading: boolean;
  /** Error de carga global: evita mostrar un estado vacío engañoso. */
  loadError?: string | null;
  onEnroll: (courseId: string) => Promise<void>;
  onMessage: (memberId: string) => void;
  onCompose: () => void;
  /** Cancela la inscripción propia. */
  onCancelEnroll?: (courseId: string) => void | Promise<void>;
  /** Abre el diálogo de ingreso. */
  onRequireAuth?: () => void;
}

const COVER: Record<CourseCategory, { cls: string; icon: LucideIcon }> = {
  retie: { cls: '', icon: ShieldCheck },
  'ntc-2050': { cls: 'indigo', icon: BookOpen },
  fotovoltaica: { cls: 'amber', icon: Sun },
  'autocad-electrical': { cls: 'teal', icon: PenTool },
  'plc-scada': { cls: 'indigo', icon: Cpu },
  otro: { cls: 'teal', icon: Award },
};

type Filter = 'todo' | CourseCategory;

const courseCount = (n: number) => (n === 1 ? '1 curso' : `${n} cursos`);

function CourseCard({
  course,
  instructor,
  me,
  onEnroll,
  onMessage,
  onCancelEnroll,
}: {
  course: Course;
  instructor?: Member;
  me: Member | null;
  onEnroll: (courseId: string) => Promise<void>;
  onMessage: (memberId: string) => void;
  onCancelEnroll?: (courseId: string) => void | Promise<void>;
  onRequireAuth?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const cover = COVER[course.category] ?? COVER.otro;
  const Icon = cover.icon;
  const enrolled = me ? course.enrolledIds.includes(me.id) : false;
  const started = isBeforeToday(course.startDate);
  const full = course.enrolled >= course.capacity;
  const enrollRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLSpanElement>(null);
  /** El botón que se pulsó desaparece al cambiar el estado: el foco pasa al control equivalente. */
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    (enrolled ? (cancelRef.current ?? doneRef.current) : enrollRef.current)?.focus();
  }, [enrolled]);
  const mine = me?.id === course.instructorId;
  const pct = course.capacity > 0 ? Math.min(100, Math.round((course.enrolled / course.capacity) * 100)) : 0;
  const left = Math.max(0, course.capacity - course.enrolled);

  async function enroll() {
    // Sin sesión, App pide ingresar con el motivo («Para inscribirte en un curso…»).
    if (busy) return;
    moveFocus.current = document.activeElement === enrollRef.current;
    setBusy(true);
    await onEnroll(course.id);
    setBusy(false);
  }

  async function cancel() {
    if (!onCancelEnroll || busy) return;
    moveFocus.current = document.activeElement === cancelRef.current;
    setBusy(true);
    await onCancelEnroll(course.id);
    setBusy(false);
  }

  return (
    <article
      id={`curso-${course.id}`}
      tabIndex={-1}
      className={`card hoverable listing-card${started ? ' is-closed' : ''}`}
      style={{ display: 'flex', flexDirection: 'column' }}
      aria-labelledby={`course-${course.id}`}
    >
      <div className={`course-cover ${cover.cls}`}>
        <Icon className="course-cover-icon" size={130} aria-hidden="true" />
        <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>
          {COURSE_CATEGORY_LABEL[course.category]} · {capitalize(course.level)}
        </span>
      </div>
      {started && (
        <span className="badge badge-closed" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>
          <Clock size={13} aria-hidden="true" />
          En curso
        </span>
      )}

      <h2 id={`course-${course.id}`} className="listing-title" style={{ marginTop: 0 }}>
        {course.title}
      </h2>
      <p className="listing-desc" style={{ marginTop: 4 }}>
        {course.description}
      </p>

      <div className="meta-row" style={{ marginTop: 14 }}>
        <span className="meta">
          <Clock size={15} aria-hidden="true" />
          {course.hours} horas
        </span>
        <span className="meta">
          <MonitorPlay size={15} aria-hidden="true" />
          {capitalize(course.modality)}
        </span>
        {course.startDate && (
          <span className="meta">
            <CalendarDays size={15} aria-hidden="true" />
            {started ? 'Inició el' : 'Inicia el'} {longDate(course.startDate)}
          </span>
        )}
      </div>

      <div className="meta" style={{ marginTop: 8 }}>
        <Award size={15} aria-hidden="true" />
        {course.certification}
      </div>

      <div style={{ marginTop: 16 }}>
        <div className="row-between tiny muted" style={{ marginBottom: 6 }}>
          <span>
            {course.enrolled} de {course.capacity} inscritos
          </span>
          <span>{full ? 'Sin cupos' : `${left} ${left === 1 ? 'cupo' : 'cupos'}`}</span>
        </div>
        <div
          className="progress"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Cupos ocupados"
        >
          <span style={{ width: `${pct}%`, background: full ? 'var(--amber)' : undefined }} />
        </div>
      </div>

      <div className="price" style={{ marginTop: 16 }}>
        {course.price}
      </div>

      <hr className="divider" />

      <div className="row" style={{ marginBottom: 14 }}>
        <Avatar member={instructor} name={instructor?.name} size="sm" />
        <div style={{ minWidth: 0 }}>
          <div className="small strong">{instructor?.name ?? 'Docente'}</div>
          <div className="tiny muted">{instructor?.headline ?? 'Instructor'}</div>
        </div>
      </div>

      <div className="listing-actions" style={{ marginTop: 'auto' }}>
        {mine ? (
          <span className="badge badge-blue">Eres el instructor</span>
        ) : (
          <>
            {enrolled ? (
              <>
                <span className="done-note" ref={doneRef} tabIndex={-1}>
                  <Check size={18} aria-hidden="true" />
                  Ya estás inscrito
                </span>
                {onCancelEnroll && (
                  <button
                    type="button"
                    ref={cancelRef}
                    className="btn btn-text btn-sm"
                    onClick={() => void cancel()}
                    aria-disabled={busy || undefined}
                  >
                    Cancelar inscripción
                  </button>
                )}
              </>
            ) : started ? (
              <span className="small muted">Ya empezó: no recibe inscripciones.</span>
            ) : full ? (
              <button type="button" className="btn btn-primary" disabled>
                Sin cupos
              </button>
            ) : (
              <button
                type="button"
                ref={enrollRef}
                className="btn btn-primary"
                onClick={() => void enroll()}
                aria-disabled={busy || undefined}
              >
                Inscribirme
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => onMessage(course.instructorId)}>
              <MessageCircle size={17} aria-hidden="true" />
              Hablar por chat
            </button>
          </>
        )}
      </div>
    </article>
  );
}

export default function CoursesView({
  courses,
  members,
  me,
  loading,
  onEnroll,
  onMessage,
  onCompose,
  onCancelEnroll,
  onRequireAuth,
  loadError,
}: CoursesViewProps) {
  const [filter, setFilter] = useState<Filter>('todo');
  const byId = useMemo(() => memberMap(members), [members]);
  const categories = useMemo(() => [...new Set(courses.map((c) => c.category))], [courses]);
  const visible = openFirst(filter === 'todo' ? courses : courses.filter((c) => c.category === filter), (c) =>
    isBeforeToday(c.startDate),
  );
  const busyLoading = loading && courses.length === 0;

  return (
    <section className="view wide" aria-labelledby="courses-title" aria-busy={busyLoading || undefined}>
      <header className="view-header">
        <div>
          <span className="view-eyebrow">
            <BookOpen size={14} aria-hidden="true" />
            Formación
          </span>
          <h1 id="courses-title" className="view-title">
            Cursos y formación
          </h1>
          <p className="view-subtitle">
            Certificaciones y cursos prácticos en RETIE, NTC 2050, fotovoltaica, diseño y automatización.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onCompose}>
          <Plus size={18} aria-hidden="true" />
          Ofrecer un curso
        </button>
      </header>

      {categories.length > 1 && (
        <div className="toolbar">
          <div className="segments" role="group" aria-label="Filtrar por área">
            <button
              type="button"
              className={`segment${filter === 'todo' ? ' active' : ''}`}
              aria-pressed={filter === 'todo'}
              onClick={() => setFilter('todo')}
            >
              Todos
            </button>
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                className={`segment${filter === c ? ' active' : ''}`}
                aria-pressed={filter === c}
                onClick={() => setFilter(c)}
              >
                {COURSE_CATEGORY_LABEL[c]}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {busyLoading ? 'Cargando cursos…' : loadError && courses.length === 0 ? '' : courseCount(visible.length)}
      </p>

      {busyLoading && (
        <div className="grid-2">
          <div className="skeleton" style={{ height: 320 }} />
          <div className="skeleton" style={{ height: 320 }} />
        </div>
      )}
      {!loading && !(loadError && courses.length === 0) && visible.length === 0 && (
        <>
          {courses.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Aún no hay cursos publicados"
              action={{ label: 'Ofrecer un curso', icon: Plus, onClick: onCompose }}
            >
              ¿Dictas un curso, diplomado o taller del sector eléctrico (RETIE, NTC 2050, fotovoltaica, PLC)? Compártelo
              con la comunidad para que estudiantes y egresados se inscriban.
            </EmptyState>
          ) : (
            <EmptyState
              icon={BookOpen}
              title="Aún no hay cursos en esta área"
              action={{ label: 'Ver todos los cursos', onClick: () => setFilter('todo') }}
              secondaryAction={{ label: 'Ofrecer un curso', icon: Plus, onClick: onCompose }}
            >
              Mira los cursos de otras áreas o publica uno sobre este tema.
            </EmptyState>
          )}
        </>
      )}
      <div className="grid-2">
        {visible.map((course) => (
          <CourseCard
            key={course.id}
            course={course}
            instructor={byId.get(course.instructorId)}
            me={me}
            onEnroll={onEnroll}
            onMessage={onMessage}
            onCancelEnroll={onCancelEnroll}
            onRequireAuth={onRequireAuth}
          />
        ))}
      </div>
    </section>
  );
}
