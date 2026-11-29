// /api/reports (moderación mínima) y /api/search (búsqueda global).
import { Router } from 'express';
import { isModerator, requireAuth } from '../auth.js';
import {
  serializeCourses,
  serializeJobs,
  serializeMember,
  serializePosts,
  serializeReport,
  serializeThreads,
} from '../models.js';
import { forbidden, newId, notFound, now } from '../util.js';
import { createReportSchema, parse, searchQuerySchema } from '../validation.js';
import { matchesQuery } from './forum.js';

const REPORT_TABLES = {
  post: 'posts',
  comment: 'comments',
  job: 'jobs',
  course: 'courses',
  ad: 'ads',
  message: 'messages',
  member: 'members',
  thread: 'forum_threads',
  reply: 'forum_replies',
};

export function reportRoutes({ db }) {
  const r = Router();
  r.use(requireAuth);

  r.post('/', (req, res) => {
    const d = parse(createReportSchema, req.body);
    const exists = db.prepare(`SELECT 1 FROM ${REPORT_TABLES[d.targetType]} WHERE id = ?`).get(d.targetId);
    if (!exists) throw notFound('El contenido reportado no existe');
    const prev = db
      .prepare('SELECT * FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ?')
      .get(req.user.id, d.targetType, d.targetId);
    if (prev) return res.json(serializeReport(prev));
    const id = newId('report');
    db.prepare(
      'INSERT INTO reports (id, reporter_id, target_type, target_id, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(id, req.user.id, d.targetType, d.targetId, d.reason, now());
    res.status(201).json(serializeReport(db.prepare('SELECT * FROM reports WHERE id = ?').get(id)));
  });

  r.get('/', (req, res) => {
    if (!isModerator(req.user)) throw forbidden('Solo la moderación puede ver los reportes');
    res.json(db.prepare('SELECT * FROM reports ORDER BY created_at DESC, rowid DESC').all().map(serializeReport));
  });

  return r;
}

const MAX_RESULTS = 5;

/**
 * Búsqueda tolerante a tildes y mayúsculas. Se normaliza en JS: el volumen de datos de la
 * comunidad es pequeño; si crece, migrar a FTS5 con una columna normalizada.
 */
export function searchRoutes({ db }) {
  const r = Router();
  r.get('/', (req, res) => {
    const { q } = parse(searchQuerySchema, req.query);
    const pick = (rows, fields) => rows.filter((row) => matchesQuery(fields(row), q)).slice(0, MAX_RESULTS);
    const viewer = req.user?.id;

    const members = pick(db.prepare('SELECT * FROM members ORDER BY rowid').all(), (m) => [
      m.name,
      m.headline,
      m.organization ?? '',
      m.skills,
      m.role,
      m.location,
    ]).map((m) => serializeMember(m, viewer));
    const posts = serializePosts(
      db,
      pick(db.prepare('SELECT * FROM posts ORDER BY created_at DESC').all(), (p) => [p.title, p.body, p.tags]),
    );
    const jobs = serializeJobs(
      db,
      pick(db.prepare('SELECT * FROM jobs ORDER BY created_at DESC').all(), (j) => [
        j.title,
        j.company,
        j.description,
        j.tags,
        j.location,
      ]),
    );
    const courses = serializeCourses(
      db,
      pick(db.prepare('SELECT * FROM courses ORDER BY created_at DESC').all(), (c) => [
        c.title,
        c.description,
        c.category,
      ]),
    );
    const threads = serializeThreads(
      db,
      pick(db.prepare('SELECT * FROM forum_threads ORDER BY created_at DESC').all(), (t) => [
        t.title,
        t.body,
        t.tags,
        t.category,
      ]),
      viewer,
    );
    res.json({ members, posts, jobs, courses, threads });
  });
  return r;
}
