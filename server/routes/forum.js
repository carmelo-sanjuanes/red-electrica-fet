// /api/forum: foros técnicos con votos y "Respuesta Técnica Validada".
import { Router } from 'express';
import { isModerator, requireAuth } from '../auth.js';
import { getThreadDetail, serializeThreads } from '../models.js';
import { forbidden, newId, normalizeText, notFound, now } from '../util.js';
import {
  FORUM_CATEGORIES,
  createReplySchema,
  createThreadSchema,
  forumThreadsQuerySchema,
  parse,
  voteSchema,
} from '../validation.js';

export const canValidate = (user) => Boolean(user) && (user.role === 'docente' || isModerator(user));

/** Coincide si todas las palabras de la consulta aparecen (sin tildes ni mayúsculas). */
export function matchesQuery(haystackParts, q) {
  const hay = normalizeText(haystackParts.join(' '));
  return normalizeText(q)
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .every((w) => hay.includes(w));
}

export function forumRoutes({ db }) {
  const r = Router();

  r.get('/categories', (_req, res) => res.json(FORUM_CATEGORIES));

  r.get('/threads', (req, res) => {
    const q = parse(forumThreadsQuerySchema, req.query);
    let rows = q.category
      ? db
          .prepare('SELECT * FROM forum_threads WHERE category = ? ORDER BY created_at DESC, rowid DESC')
          .all(q.category)
      : db.prepare('SELECT * FROM forum_threads ORDER BY created_at DESC, rowid DESC').all();
    if (q.q) rows = rows.filter((t) => matchesQuery([t.title, t.body, t.tags], q.q));
    let threads = serializeThreads(db, rows, req.user?.id);
    if (q.sort === 'top') threads = threads.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt));
    res.json(threads);
  });

  r.get('/threads/:id', (req, res) => {
    const detail = getThreadDetail(db, req.params.id, req.user?.id);
    if (!detail) throw notFound('Hilo no encontrado');
    res.json(detail);
  });

  r.post('/threads', requireAuth, (req, res) => {
    const d = parse(createThreadSchema, req.body);
    const id = newId('thread');
    const t = now();
    db.prepare(
      `INSERT INTO forum_threads (id, category, title, body, tags, author_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, d.category, d.title, d.body, JSON.stringify(d.tags), req.user.id, t, t);
    res.status(201).json(getThreadDetail(db, id, req.user.id).thread);
  });

  r.post('/threads/:id/replies', requireAuth, (req, res) => {
    const thread = db.prepare('SELECT id FROM forum_threads WHERE id = ?').get(req.params.id);
    if (!thread) throw notFound('Hilo no encontrado');
    const d = parse(createReplySchema, req.body);
    const t = now();
    db.transaction(() => {
      db.prepare('INSERT INTO forum_replies (id, thread_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)').run(
        newId('reply'),
        thread.id,
        req.user.id,
        d.body,
        t,
      );
      db.prepare('UPDATE forum_threads SET updated_at = ? WHERE id = ?').run(t, thread.id);
    })();
    res.status(201).json(getThreadDetail(db, thread.id, req.user.id));
  });

  r.post('/vote', requireAuth, (req, res) => {
    const d = parse(voteSchema, req.body);
    const table = d.targetType === 'thread' ? 'forum_threads' : 'forum_replies';
    const target = db.prepare(`SELECT id, author_id FROM ${table} WHERE id = ?`).get(d.targetId);
    if (!target) throw notFound(d.targetType === 'thread' ? 'Hilo no encontrado' : 'Respuesta no encontrada');
    if (target.author_id === req.user.id) throw forbidden('No puedes votar tu propio contenido');
    if (d.value === 0) {
      db.prepare('DELETE FROM votes WHERE member_id = ? AND target_type = ? AND target_id = ?').run(
        req.user.id,
        d.targetType,
        d.targetId,
      );
    } else {
      db.prepare(
        `INSERT INTO votes (member_id, target_type, target_id, value, created_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (member_id, target_type, target_id) DO UPDATE SET value = excluded.value`,
      ).run(req.user.id, d.targetType, d.targetId, d.value, now());
    }
    const score = db
      .prepare('SELECT COALESCE(SUM(value), 0) FROM votes WHERE target_type = ? AND target_id = ?')
      .pluck()
      .get(d.targetType, d.targetId);
    res.json({ targetType: d.targetType, targetId: d.targetId, score, myVote: d.value });
  });

  /** Alterna la marca "Respuesta Técnica Validada" (máximo una por hilo). */
  r.post('/replies/:id/validate', requireAuth, (req, res) => {
    if (!canValidate(req.user)) throw forbidden('Solo docentes o moderadores pueden validar respuestas técnicas');
    const reply = db.prepare('SELECT * FROM forum_replies WHERE id = ?').get(req.params.id);
    if (!reply) throw notFound('Respuesta no encontrada');
    if (reply.author_id === req.user.id) throw forbidden('No puedes validar tu propia respuesta');
    db.transaction(() => {
      if (reply.validated_at) {
        db.prepare('UPDATE forum_replies SET validated_by = NULL, validated_at = NULL WHERE id = ?').run(reply.id);
      } else {
        db.prepare(
          'UPDATE forum_replies SET validated_by = NULL, validated_at = NULL WHERE thread_id = ? AND validated_at IS NOT NULL',
        ).run(reply.thread_id);
        db.prepare('UPDATE forum_replies SET validated_by = ?, validated_at = ? WHERE id = ?').run(
          req.user.id,
          now(),
          reply.id,
        );
      }
    }).immediate();
    res.json(getThreadDetail(db, reply.thread_id, req.user.id));
  });

  return r;
}
