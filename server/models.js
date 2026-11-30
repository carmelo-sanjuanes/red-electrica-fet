// Consultas y serialización: convierte filas SQLite al contrato JSON que usa el frontend.
import { groupBy, parseJsonArray, placeholders } from './util.js';

// ---- Miembros ----

/** Miembro público. El correo solo se incluye para el propio usuario (viewerId). */
const LOWER_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'van', 'von']);

/**
 * Presenta nombres escritos todo en MAYÚSCULAS o todo en minúsculas con mayúscula inicial
 * («CARMELO SANJUANES» → «Carmelo Sanjuanes»). Si la persona ya mezcló mayúsculas y minúsculas
 * (siglas como «INGELEC GROUP SAS» dentro de un texto normal), se respeta tal cual.
 */
export function niceCase(text) {
  if (!text) return text;
  const hasLower = /\p{Ll}/u.test(text);
  const hasUpper = /\p{Lu}/u.test(text);
  if (hasLower && hasUpper) return text;
  return text
    .toLocaleLowerCase('es-CO')
    .split(/(\s+)/)
    .map((w, i) => (i > 0 && LOWER_WORDS.has(w) ? w : w.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase('es-CO'))))
    .join('');
}

export function serializeMember(row, viewerId) {
  if (!row) return null;
  const m = {
    id: row.id,
    name: niceCase(row.name),
    role: row.role,
    headline: row.headline,
    location: niceCase(row.location),
    bio: row.bio,
    skills: parseJsonArray(row.skills),
    color: row.color,
    online: Boolean(row.online),
    isModerator: Boolean(row.is_moderator),
    isVerified: Boolean(row.is_verified),
    joinedAt: row.joined_at,
  };
  if (row.organization) m.organization = niceCase(row.organization);
  if (viewerId && viewerId === row.id) m.email = row.email;
  return m;
}

export const getMemberRow = (db, id) => db.prepare('SELECT * FROM members WHERE id = ?').get(id);

// ---- Publicaciones ----

export function serializePosts(db, rows) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const likes = groupBy(
    db
      .prepare(
        `SELECT post_id, member_id FROM post_likes WHERE post_id IN (${placeholders(ids.length)}) ORDER BY created_at, rowid`,
      )
      .all(...ids),
    'post_id',
  );
  const comments = groupBy(
    db
      .prepare(`SELECT * FROM comments WHERE post_id IN (${placeholders(ids.length)}) ORDER BY created_at, rowid`)
      .all(...ids),
    'post_id',
  );
  return rows.map((r) => {
    const likedBy = (likes.get(r.id) ?? []).map((l) => l.member_id);
    return {
      id: r.id,
      authorId: r.author_id,
      category: r.category,
      title: r.title,
      body: r.body,
      tags: parseJsonArray(r.tags),
      media: parseJsonArray(r.media),
      likes: likedBy.length,
      likedBy,
      comments: (comments.get(r.id) ?? []).map((c) => ({
        id: c.id,
        authorId: c.author_id,
        text: c.text,
        createdAt: c.created_at,
      })),
      createdAt: r.created_at,
    };
  });
}

export function getPost(db, id) {
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
  return row ? serializePosts(db, [row])[0] : null;
}

// ---- Mensajes ----

export const serializeMessage = (r) => ({
  id: r.id,
  channelId: r.channel_id ?? null,
  dmUserA: r.dm_user_a ?? null,
  dmUserB: r.dm_user_b ?? null,
  senderId: r.sender_id,
  text: r.text,
  createdAt: r.created_at,
});

// ---- Empleos ----

/**
 * Privacidad (Ley 1581): la lista de quién se postuló o inscribió solo la ve quien publicó
 * (o la moderación). Los demás reciben únicamente su propio id, si aplica.
 */
function visibleIds(ids, ownerId, viewer) {
  if (viewer && (viewer.id === ownerId || viewer.is_moderator || viewer.isModerator)) return ids;
  return viewer ? ids.filter((id) => id === viewer.id) : [];
}

export function serializeJobs(db, rows, viewer = null) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const apps = groupBy(
    db
      .prepare(
        `SELECT job_id, member_id FROM job_applications WHERE job_id IN (${placeholders(ids.length)}) ORDER BY created_at, rowid`,
      )
      .all(...ids),
    'job_id',
  );
  return rows.map((r) => {
    const applicantIds = (apps.get(r.id) ?? []).map((a) => a.member_id);
    const job = {
      id: r.id,
      kind: r.kind,
      title: r.title,
      company: r.company,
      postedBy: r.posted_by,
      description: r.description,
      location: r.location,
      modality: r.modality,
      tags: parseJsonArray(r.tags),
      applicants: r.applicants_base + applicantIds.length,
      applicantIds: visibleIds(applicantIds, r.posted_by, viewer),
      createdAt: r.created_at,
    };
    if (r.compensation) job.compensation = r.compensation;
    if (r.deadline) job.deadline = r.deadline;
    return job;
  });
}

export function getJob(db, id, viewer = null) {
  const row = db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
  return row ? serializeJobs(db, [row], viewer)[0] : null;
}

// ---- Cursos ----

export function serializeCourses(db, rows, viewer = null) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const enr = groupBy(
    db
      .prepare(
        `SELECT course_id, member_id FROM enrollments WHERE course_id IN (${placeholders(ids.length)}) ORDER BY created_at, rowid`,
      )
      .all(...ids),
    'course_id',
  );
  return rows.map((r) => {
    const enrolledIds = (enr.get(r.id) ?? []).map((e) => e.member_id);
    return {
      id: r.id,
      title: r.title,
      category: r.category,
      description: r.description,
      instructorId: r.instructor_id,
      hours: r.hours,
      modality: r.modality,
      level: r.level,
      price: r.price,
      startDate: r.start_date,
      certification: r.certification,
      capacity: r.capacity,
      enrolled: r.enrolled_base + enrolledIds.length,
      enrolledIds: visibleIds(enrolledIds, r.instructor_id, viewer),
      createdAt: r.created_at,
    };
  });
}

export function getCourse(db, id, viewer = null) {
  const row = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
  return row ? serializeCourses(db, [row], viewer)[0] : null;
}

// ---- Anuncios ----

export function serializeAd(r) {
  const ad = {
    id: r.id,
    sponsor: r.sponsor,
    kind: r.kind,
    title: r.title,
    body: r.body,
    cta: r.cta,
    url: r.url,
    color: r.color,
    createdAt: r.created_at,
  };
  if (r.sponsor_member_id) ad.sponsorMemberId = r.sponsor_member_id;
  return ad;
}

// ---- Foros ----

function voteTotals(db, type, ids, viewerId) {
  const scores = new Map();
  const mine = new Map();
  if (ids.length === 0) return { scores, mine };
  for (const r of db
    .prepare(
      `SELECT target_id, COALESCE(SUM(value), 0) AS score FROM votes WHERE target_type = ? AND target_id IN (${placeholders(ids.length)}) GROUP BY target_id`,
    )
    .all(type, ...ids))
    scores.set(r.target_id, r.score);
  if (viewerId) {
    for (const r of db
      .prepare(
        `SELECT target_id, value FROM votes WHERE member_id = ? AND target_type = ? AND target_id IN (${placeholders(ids.length)})`,
      )
      .all(viewerId, type, ...ids))
      mine.set(r.target_id, r.value);
  }
  return { scores, mine };
}

export function serializeThreads(db, rows, viewerId) {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const { scores, mine } = voteTotals(db, 'thread', ids, viewerId);
  const stats = new Map(
    db
      .prepare(
        `SELECT thread_id, COUNT(*) AS reply_count, MAX(validated_at IS NOT NULL) AS has_validated, MAX(created_at) AS last_reply_at
         FROM forum_replies WHERE thread_id IN (${placeholders(ids.length)}) GROUP BY thread_id`,
      )
      .all(...ids)
      .map((s) => [s.thread_id, s]),
  );
  const followed = new Set(
    viewerId
      ? db
          .prepare(
            `SELECT thread_id FROM forum_follows WHERE member_id = ? AND thread_id IN (${placeholders(ids.length)})`,
          )
          .pluck()
          .all(viewerId, ...ids)
      : [],
  );
  return rows.map((r) => {
    const s = stats.get(r.id);
    return {
      id: r.id,
      category: r.category,
      title: r.title,
      body: r.body,
      tags: parseJsonArray(r.tags),
      authorId: r.author_id,
      replyCount: s?.reply_count ?? 0,
      score: scores.get(r.id) ?? 0,
      myVote: viewerId ? (mine.get(r.id) ?? 0) : null,
      hasValidated: Boolean(s?.has_validated),
      solvedReplyId: r.solved_reply_id ?? null,
      following: viewerId ? followed.has(r.id) : null,
      lastActivityAt: s?.last_reply_at && s.last_reply_at > r.created_at ? s.last_reply_at : r.created_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

export function serializeReplies(db, rows, viewerId) {
  const ids = rows.map((r) => r.id);
  const { scores, mine } = voteTotals(db, 'reply', ids, viewerId);
  return rows.map((r) => ({
    id: r.id,
    threadId: r.thread_id,
    authorId: r.author_id,
    body: r.body,
    score: scores.get(r.id) ?? 0,
    myVote: viewerId ? (mine.get(r.id) ?? 0) : null,
    validated: Boolean(r.validated_at),
    validatedBy: r.validated_by ?? null,
    validatedAt: r.validated_at ?? null,
    createdAt: r.created_at,
  }));
}

/** Validada primero, luego la que resolvió la duda, luego mayor puntaje, luego más antigua. */
export function sortReplies(replies, solvedReplyId = null) {
  const solved = (r) => Number(r.id === solvedReplyId);
  return [...replies].sort(
    (a, b) =>
      Number(b.validated) - Number(a.validated) ||
      solved(b) - solved(a) ||
      b.score - a.score ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

export function getThreadDetail(db, id, viewerId) {
  const row = db.prepare('SELECT * FROM forum_threads WHERE id = ?').get(id);
  if (!row) return null;
  const [thread] = serializeThreads(db, [row], viewerId);
  const replyRows = db.prepare('SELECT * FROM forum_replies WHERE thread_id = ? ORDER BY created_at, rowid').all(id);
  return { thread, replies: sortReplies(serializeReplies(db, replyRows, viewerId), thread.solvedReplyId) };
}

/**
 * Sigue un hilo (o actualiza la última visita si ya lo seguía). Se usa al crear el hilo,
 * al responder y con el botón «Seguir».
 */
export function followThread(db, memberId, threadId, at) {
  db.prepare(
    `INSERT INTO forum_follows (member_id, thread_id, created_at, last_seen_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (member_id, thread_id) DO UPDATE SET last_seen_at = excluded.last_seen_at`,
  ).run(memberId, threadId, at, at);
}

/** Registra la visita a un hilo seguido (no hace nada si no lo sigue). */
export function markThreadSeen(db, memberId, threadId, at) {
  db.prepare('UPDATE forum_follows SET last_seen_at = ? WHERE member_id = ? AND thread_id = ?').run(
    at,
    memberId,
    threadId,
  );
}

/**
 * Hilos que sigue el miembro, con las respuestas de otras personas publicadas desde su última
 * visita. Orden: primero los que tienen novedades, luego por actividad reciente.
 */
export function getFollowedThreads(db, memberId) {
  const rows = db
    .prepare(
      `SELECT t.*, f.last_seen_at AS follow_last_seen_at,
              (SELECT COUNT(*) FROM forum_replies r
                WHERE r.thread_id = t.id AND r.author_id <> f.member_id AND r.created_at > f.last_seen_at) AS new_replies
         FROM forum_follows f JOIN forum_threads t ON t.id = f.thread_id
        WHERE f.member_id = ?
        ORDER BY t.updated_at DESC, t.rowid DESC`,
    )
    .all(memberId);
  const extra = new Map(rows.map((r) => [r.id, r]));
  return serializeThreads(db, rows, memberId)
    .map((t) => ({
      ...t,
      newReplies: extra.get(t.id).new_replies,
      lastSeenAt: extra.get(t.id).follow_last_seen_at,
    }))
    .sort((a, b) => Number(b.newReplies > 0) - Number(a.newReplies > 0));
}

// ---- Reportes ----

export const serializeReport = (r) => ({
  id: r.id,
  reporterId: r.reporter_id,
  targetType: r.target_type,
  targetId: r.target_id,
  reason: r.reason,
  status: r.status,
  createdAt: r.created_at,
});
