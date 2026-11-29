import { useMemo, useState } from 'react';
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
import { COURSE_CATEGORY_LABEL, capitalize, longDate, memberMap } from './api';

interface CoursesViewProps {
  courses: Course[];
  members: Member[];
  me: Member | null;
  loading: boolean;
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

function CourseCard({
  course,
  instructor,
  me,
  onEnroll,
  onMessage,
  onCancelEnroll,
  onRequireAuth,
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
  const full = course.enrolled >= course.capacity;
  const mine = me?.id === course.instructorId;
  const pct = course.capacity > 0 ? Math.min(100, Math.round((course.enrolled / course.capacity) * 100)) : 0;
  const left = Math.max(0, course.capacity - course.enrolled);

  async function enroll() {
    if (!me && onRequireAuth) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    await onEnroll(course.id);
    setBusy(false);
  }

  async function cancel() {
    if (!onCancelEnroll) return;
    setBusy(true);
    await onCancelEnroll(course.id);
    setBusy(false);
  }

  return (
    <article className="card hoverable" style={{ display: 'flex', flexDirection: 'column' }} aria-labelledby={`course-${course.id}`}>
      <div className={`course-cover ${cover.cls}`}>
        <Icon className="course-cover-icon" size={130} aria-hidden="true" />
        <span className="badge" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}>
          {COURSE_CATEGORY_LABEL[course.category]} · {capitalize(course.level)}
        </span>
      </div>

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
            Inicia el {longDate(course.startDate)}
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
                <span className="done-note" role="status">
                  <Check size={18} aria-hidden="true" />
                  Ya estás inscrito
                </span>
                {onCancelEnroll && (
                  <button type="button" className="btn btn-text btn-sm" onClick={() => void cancel()} disabled={busy}>
                    Cancelar inscripción
                  </button>
                )}
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => void enroll()} disabled={busy || full}>
                {full ? 'Sin cupos' : 'Inscribirme'}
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
}: CoursesViewProps) {
  const [filter, setFilter] = useState<Filter>('todo');
  const byId = useMemo(() => memberMap(members), [members]);
  const categories = useMemo(() => [...new Set(courses.map((c) => c.category))], [courses]);
  const visible = filter === 'todo' ? courses : courses.filter((c) => c.category === filter);

  return (
    <section className="view wide" aria-labelledby="courses-title">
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

      {loading && courses.length === 0 && (
        <div className="grid-2">
          <div className="skeleton" style={{ height: 320 }} />
          <div className="skeleton" style={{ height: 320 }} />
        </div>
      )}
      {!loading && visible.length === 0 && (
        <div className="empty">
          <BookOpen size={36} aria-hidden="true" />
          <p>Aún no hay cursos en esta área.</p>
        </div>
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
