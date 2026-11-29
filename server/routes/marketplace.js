// /api/jobs, /api/courses y /api/ads.
import { Router } from 'express';
import { canModerate, isModerator, requireAuth } from '../auth.js';
import { getCourse, getJob, serializeAd, serializeCourses, serializeJobs } from '../models.js';
import { HttpError, forbidden, newId, notFound, now } from '../util.js';
import {
  AD_KINDS,
  COURSE_CATEGORIES,
  JOB_KINDS,
  createAdSchema,
  createCourseSchema,
  createJobSchema,
  parse,
} from '../validation.js';

const enumQuery = (v, values) => (typeof v === 'string' && values.includes(v) ? v : null);

export function jobRoutes({ db }) {
  const r = Router();

  r.get('/', (req, res) => {
    const kind = enumQuery(req.query.kind, JOB_KINDS);
    const rows = kind
      ? db.prepare('SELECT * FROM jobs WHERE kind = ? ORDER BY created_at DESC, rowid DESC').all(kind)
      : db.prepare('SELECT * FROM jobs ORDER BY created_at DESC, rowid DESC').all();
    res.json(serializeJobs(db, rows, req.user));
  });

  r.get('/:id', (req, res) => {
    const job = getJob(db, req.params.id, req.user);
    if (!job) throw notFound('Oferta no encontrada');
    res.json(job);
  });

  r.post('/', requireAuth, (req, res) => {
    const d = parse(createJobSchema, req.body);
    const u = req.user;
    const id = newId('job');
    db.prepare(
      `INSERT INTO jobs
      (id, kind, title, company, posted_by, description, location, modality, compensation, tags, deadline, applicants_base, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(
      id,
      d.kind,
      d.title,
      d.company ?? u.organization ?? u.name,
      u.id,
      d.description,
      d.location ?? u.location ?? '',
      d.modality,
      d.compensation ?? null,
      JSON.stringify(d.tags),
      d.deadline ?? null,
      now(),
    );
    res.status(201).json(getJob(db, id, req.user));
  });

  r.delete('/:id', requireAuth, (req, res) => {
    const row = db.prepare('SELECT id, posted_by FROM jobs WHERE id = ?').get(req.params.id);
    if (!row) throw notFound('Oferta no encontrada');
    if (!canModerate(req.user, row.posted_by))
      throw forbidden('Solo quien publicó la oferta o un moderador pueden eliminarla');
    db.prepare('DELETE FROM jobs WHERE id = ?').run(row.id);
    res.json({ ok: true, id: row.id });
  });

  /** Postulación idempotente del usuario autenticado. */
  r.post('/:id/apply', requireAuth, (req, res) => {
    const row = db.prepare('SELECT id, posted_by FROM jobs WHERE id = ?').get(req.params.id);
    if (!row) throw notFound('Oferta no encontrada');
    if (row.posted_by === req.user.id) throw new HttpError(400, 'No puedes postularte a tu propia publicación');
    db.prepare('INSERT OR IGNORE INTO job_applications (job_id, member_id, created_at) VALUES (?, ?, ?)').run(
      row.id,
      req.user.id,
      now(),
    );
    res.json(getJob(db, row.id, req.user));
  });

  return r;
}

export function courseRoutes({ db }) {
  const r = Router();

  r.get('/', (req, res) => {
    const category = enumQuery(req.query.category, COURSE_CATEGORIES);
    const rows = category
      ? db.prepare('SELECT * FROM courses WHERE category = ? ORDER BY rowid').all(category)
      : db.prepare('SELECT * FROM courses ORDER BY rowid').all();
    res.json(serializeCourses(db, rows, req.user));
  });

  r.get('/:id', (req, res) => {
    const course = getCourse(db, req.params.id, req.user);
    if (!course) throw notFound('Curso no encontrado');
    res.json(course);
  });

  r.post('/', requireAuth, (req, res) => {
    const u = req.user;
    const verifiedCompany = u.role === 'empresa' && u.is_verified;
    if (u.role !== 'docente' && !verifiedCompany && !isModerator(u))
      throw forbidden('Solo docentes, empresas aliadas verificadas o la moderación pueden publicar cursos');
    const d = parse(createCourseSchema, req.body);
    const id = newId('course');
    db.prepare(
      `INSERT INTO courses
      (id, title, category, description, instructor_id, hours, modality, level, price, start_date, certification, capacity, enrolled_base, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(
      id,
      d.title,
      d.category,
      d.description,
      req.user.id,
      d.hours,
      d.modality,
      d.level,
      d.price,
      d.startDate ?? '',
      d.certification,
      d.capacity,
      now(),
    );
    res.status(201).json(getCourse(db, id, req.user));
  });

  const findCourse = db.prepare('SELECT * FROM courses WHERE id = ?');
  const isEnrolled = db.prepare('SELECT 1 FROM enrollments WHERE course_id = ? AND member_id = ?');
  const countEnrolled = db.prepare('SELECT COUNT(*) FROM enrollments WHERE course_id = ?').pluck();
  const insertEnrollment = db.prepare('INSERT INTO enrollments (course_id, member_id, created_at) VALUES (?, ?, ?)');

  /** Inscripción idempotente; 409 si no hay cupos. Transacción IMMEDIATE para evitar sobrecupo. */
  const enroll = db.transaction((courseId, memberId) => {
    const course = findCourse.get(courseId);
    if (!course) throw notFound('Curso no encontrado');
    if (isEnrolled.get(courseId, memberId)) return;
    if (course.enrolled_base + countEnrolled.get(courseId) >= course.capacity)
      throw new HttpError(409, 'Curso sin cupos disponibles');
    insertEnrollment.run(courseId, memberId, now());
  });

  r.post('/:id/enroll', requireAuth, (req, res) => {
    enroll.immediate(req.params.id, req.user.id);
    res.json(getCourse(db, req.params.id, req.user));
  });

  r.delete('/:id/enroll', requireAuth, (req, res) => {
    if (!findCourse.get(req.params.id)) throw notFound('Curso no encontrado');
    db.prepare('DELETE FROM enrollments WHERE course_id = ? AND member_id = ?').run(req.params.id, req.user.id);
    res.json(getCourse(db, req.params.id, req.user));
  });

  return r;
}

export function adRoutes({ db }) {
  const r = Router();

  r.get('/', (req, res) => {
    const kind = enumQuery(req.query.kind, AD_KINDS);
    const rows = kind
      ? db.prepare('SELECT * FROM ads WHERE kind = ? ORDER BY rowid').all(kind)
      : db.prepare('SELECT * FROM ads ORDER BY rowid').all();
    res.json(rows.map(serializeAd));
  });

  r.post('/', requireAuth, (req, res) => {
    const u = req.user;
    if (!(u.role === 'empresa' && u.is_verified) && !isModerator(u))
      throw forbidden('Solo las empresas aliadas verificadas o la moderación pueden publicar anuncios');
    const d = parse(createAdSchema, req.body);
    const id = newId('ad');
    db.prepare(
      `INSERT INTO ads (id, sponsor, sponsor_member_id, kind, title, body, cta, url, color, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      d.sponsor ?? u.organization ?? u.name,
      u.id,
      d.kind,
      d.title,
      d.body,
      d.cta,
      d.url ?? '#',
      d.color,
      now(),
    );
    res.status(201).json(serializeAd(db.prepare('SELECT * FROM ads WHERE id = ?').get(id)));
  });

  return r;
}
