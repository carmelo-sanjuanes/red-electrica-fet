// /api/channels, /api/messages y /api/conversations.
import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { getMemberRow, serializeMessage } from '../models.js';
import { HttpError, forbidden, newId, notFound, now } from '../util.js';
import { createMessageSchema, messagesQuerySchema, parse } from '../validation.js';

export function channelRoutes({ db }) {
  const r = Router();
  r.get('/', (_req, res) => {
    res.json(db.prepare('SELECT id, name, description, icon FROM channels ORDER BY position, rowid').all());
  });
  return r;
}

export function messageRoutes({ db }) {
  const r = Router();
  r.use(requireAuth);

  const channelExists = db.prepare('SELECT 1 FROM channels WHERE id = ?');

  /**
   * Resuelve con quién es el DM. Admite ?withUser=<id> y, por compatibilidad,
   * ?dmUserA=&dmUserB= (uno de los dos debe ser el usuario autenticado).
   * Devuelve { other } (un DM concreto), { inbox: true } (todos mis DM) o null.
   */
  function resolveDm(me, q) {
    if (q.withUser) return { other: q.withUser };
    const pair = [q.dmUserA, q.dmUserB].filter(Boolean);
    if (pair.length === 0) return null;
    if (pair.length === 1) {
      if (pair[0] !== me) throw forbidden('No puedes ver conversaciones de otras personas');
      return { inbox: true };
    }
    if (!pair.includes(me)) throw forbidden('No puedes ver conversaciones de otras personas');
    return { other: pair[0] === me ? pair[1] : pair[0] };
  }

  r.get('/', (req, res) => {
    const q = parse(messagesQuerySchema, req.query);
    const me = req.user.id;
    const limit = q.limit ?? 200;
    const after = q.after ? new Date(q.after).toISOString() : null;
    let rows;
    if (q.channelId) {
      if (!channelExists.get(q.channelId)) throw notFound('Canal no encontrado');
      rows = db
        .prepare(
          `SELECT * FROM (
             SELECT rowid AS rid, * FROM messages WHERE channel_id = ? AND (? IS NULL OR created_at > ?)
             ORDER BY created_at DESC, rowid DESC LIMIT ?
           ) ORDER BY created_at, rid`,
        )
        .all(q.channelId, after, after, limit);
    } else {
      const dm = resolveDm(me, q);
      if (!dm) throw new HttpError(400, 'Indica channelId o withUser', { channelId: 'Indica channelId o withUser' });
      if (dm.inbox) {
        rows = db
          .prepare(
            `SELECT * FROM (
               SELECT rowid AS rid, * FROM messages
               WHERE channel_id IS NULL AND (dm_user_a = ? OR dm_user_b = ?) AND (? IS NULL OR created_at > ?)
               ORDER BY created_at DESC, rowid DESC LIMIT ?
             ) ORDER BY created_at, rid`,
          )
          .all(me, me, after, after, limit);
      } else {
        rows = db
          .prepare(
            `SELECT * FROM (
               SELECT rowid AS rid, * FROM messages
               WHERE channel_id IS NULL
                 AND ((dm_user_a = ? AND dm_user_b = ?) OR (dm_user_a = ? AND dm_user_b = ?))
                 AND (? IS NULL OR created_at > ?)
               ORDER BY created_at DESC, rowid DESC LIMIT ?
             ) ORDER BY created_at, rid`,
          )
          .all(me, dm.other, dm.other, me, after, after, limit);
      }
    }
    res.json(rows.map(serializeMessage));
  });

  r.post('/', (req, res) => {
    const data = parse(createMessageSchema, req.body);
    const me = req.user.id;
    let channelId = null;
    let toUserId = null;
    if (data.channelId) {
      if (!channelExists.get(data.channelId)) throw notFound('Canal no encontrado');
      channelId = data.channelId;
    } else {
      toUserId = data.toUserId;
      if (!toUserId) {
        // Compatibilidad: { dmUserA, dmUserB } donde uno es el remitente.
        if (data.dmUserA !== me && data.dmUserB !== me)
          throw forbidden('Solo puedes escribir en tus propias conversaciones');
        toUserId = data.dmUserA === me ? data.dmUserB : data.dmUserA;
      }
      if (toUserId === me)
        throw new HttpError(400, 'No puedes enviarte un mensaje a ti mismo', { toUserId: 'Elige otro destinatario' });
      if (!getMemberRow(db, toUserId)) throw notFound('Destinatario no encontrado');
    }
    const id = newId('msg');
    db.prepare(
      'INSERT INTO messages (id, channel_id, dm_user_a, dm_user_b, sender_id, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(id, channelId, channelId ? null : me, channelId ? null : toUserId, me, data.text, now());
    res.status(201).json(serializeMessage(db.prepare('SELECT * FROM messages WHERE id = ?').get(id)));
  });

  return r;
}

export function conversationRoutes({ db }) {
  const r = Router();
  r.get('/', requireAuth, (req, res) => {
    const me = req.user.id;
    const rows = db
      .prepare(
        `SELECT * FROM (
           SELECT m.*, CASE WHEN m.dm_user_a = @me THEN m.dm_user_b ELSE m.dm_user_a END AS other_id,
                  ROW_NUMBER() OVER (
                    PARTITION BY CASE WHEN m.dm_user_a = @me THEN m.dm_user_b ELSE m.dm_user_a END
                    ORDER BY m.created_at DESC, m.rowid DESC
                  ) AS rn,
                  COUNT(*) OVER (PARTITION BY CASE WHEN m.dm_user_a = @me THEN m.dm_user_b ELSE m.dm_user_a END) AS total
           FROM messages m
           WHERE m.channel_id IS NULL AND (m.dm_user_a = @me OR m.dm_user_b = @me)
         ) WHERE rn = 1 ORDER BY created_at DESC`,
      )
      .all({ me });
    res.json(
      rows.map((row) => ({ withUserId: row.other_id, lastMessage: serializeMessage(row), messageCount: row.total })),
    );
  });
  return r;
}
