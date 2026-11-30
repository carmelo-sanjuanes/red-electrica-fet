// /api/members y /api/posts (publicaciones, "me gusta" y comentarios).
import { Router } from 'express';
import { canModerate, requireAuth } from '../auth.js';
import { getMemberRow, getPost, serializeMember, serializePosts } from '../models.js';
import { HttpError, forbidden, newId, notFound, now } from '../util.js';
import { ROLES, POST_CATEGORIES, createCommentSchema, createPostSchema, parse } from '../validation.js';

const listLimit = (v, def = 100, max = 200) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? Math.min(n, max) : def;
};

export function memberRoutes({ db }) {
  const r = Router();
  r.get('/', (req, res) => {
    const role = typeof req.query.role === 'string' && ROLES.includes(req.query.role) ? req.query.role : null;
    const rows = role
      ? db.prepare('SELECT * FROM members WHERE role = ? ORDER BY rowid').all(role)
      : db.prepare('SELECT * FROM members ORDER BY rowid').all();
    res.json(rows.map((m) => serializeMember(m, req.user?.id)));
  });

  // Moderación: verificar (o retirar la verificación de) una cuenta. Habilita anuncios y cursos de empresas.
  r.post('/:id/verify', (req, res) => {
    if (!req.user) throw new HttpError(401, 'Inicia sesión para continuar');
    if (!req.user.is_moderator) throw new HttpError(403, 'Solo la moderación puede verificar cuentas');
    const verified = req.body?.verified !== false;
    const info = db.prepare('UPDATE members SET is_verified = ? WHERE id = ?').run(verified ? 1 : 0, req.params.id);
    if (info.changes === 0) throw new HttpError(404, 'Miembro no encontrado');
    const row = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
    res.json(serializeMember(row, req.user.id));
  });
  r.get('/:id', (req, res) => {
    const row = getMemberRow(db, req.params.id);
    if (!row) throw notFound('Miembro no encontrado');
    res.json(serializeMember(row, req.user?.id));
  });
  return r;
}

export function postRoutes({ db }) {
  const r = Router();

  const requirePost = (id) => {
    const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
    if (!row) throw notFound('Publicación no encontrada');
    return row;
  };

  r.get('/', (req, res) => {
    const category =
      typeof req.query.category === 'string' && POST_CATEGORIES.includes(req.query.category)
        ? req.query.category
        : null;
    const limit = listLimit(req.query.limit);
    const rows = category
      ? db
          .prepare('SELECT * FROM posts WHERE category = ? ORDER BY created_at DESC, rowid DESC LIMIT ?')
          .all(category, limit)
      : db.prepare('SELECT * FROM posts ORDER BY created_at DESC, rowid DESC LIMIT ?').all(limit);
    res.json(serializePosts(db, rows));
  });

  r.get('/:id', (req, res) => {
    const post = getPost(db, req.params.id);
    if (!post) throw notFound('Publicación no encontrada');
    res.json(post);
  });

  r.post('/', requireAuth, (req, res) => {
    const data = parse(createPostSchema, req.body);
    if (data.category === 'anuncio-fet' && req.user.role !== 'docente' && !req.user.is_moderator)
      throw new HttpError(403, 'Solo docentes o la moderación publican anuncios de la comunidad', {
        category: 'Elige otra categoría',
      });
    const id = newId('post');
    db.prepare(
      'INSERT INTO posts (id, author_id, category, title, body, tags, media, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      id,
      req.user.id,
      data.category,
      data.title,
      data.body,
      JSON.stringify(data.tags),
      JSON.stringify(data.media),
      now(),
    );
    res.status(201).json(getPost(db, id));
  });

  r.delete('/:id', requireAuth, (req, res) => {
    const post = requirePost(req.params.id);
    if (!canModerate(req.user, post.author_id))
      throw forbidden('Solo el autor o un moderador pueden eliminar esta publicación');
    db.prepare('DELETE FROM posts WHERE id = ?').run(post.id);
    res.json({ ok: true, id: post.id });
  });

  /** Alterna el "me gusta" del usuario autenticado. */
  r.post('/:id/like', requireAuth, (req, res) => {
    const post = requirePost(req.params.id);
    db.transaction(() => {
      const removed = db
        .prepare('DELETE FROM post_likes WHERE post_id = ? AND member_id = ?')
        .run(post.id, req.user.id);
      if (removed.changes === 0)
        db.prepare('INSERT INTO post_likes (post_id, member_id, created_at) VALUES (?, ?, ?)').run(
          post.id,
          req.user.id,
          now(),
        );
    })();
    res.json(getPost(db, post.id));
  });

  r.post('/:id/comments', requireAuth, (req, res) => {
    const post = requirePost(req.params.id);
    const data = parse(createCommentSchema, req.body);
    db.prepare('INSERT INTO comments (id, post_id, author_id, text, created_at) VALUES (?, ?, ?, ?, ?)').run(
      newId('c'),
      post.id,
      req.user.id,
      data.text,
      now(),
    );
    res.status(201).json(getPost(db, post.id));
  });

  r.delete('/:id/comments/:cid', requireAuth, (req, res) => {
    const post = requirePost(req.params.id);
    const comment = db.prepare('SELECT * FROM comments WHERE id = ? AND post_id = ?').get(req.params.cid, post.id);
    if (!comment) throw notFound('Comentario no encontrado');
    // Puede borrar: autor del comentario, autor de la publicación o moderador.
    if (!canModerate(req.user, comment.author_id) && req.user.id !== post.author_id)
      throw forbidden('Solo el autor o un moderador pueden eliminar este comentario');
    db.prepare('DELETE FROM comments WHERE id = ?').run(comment.id);
    res.json(getPost(db, post.id));
  });

  return r;
}
