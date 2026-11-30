// Conexión SQLite (better-sqlite3) y migraciones versionadas.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Cada migración se aplica una sola vez, en orden, dentro de una transacción.
 * Nunca edites una migración ya publicada: agrega una nueva al final.
 */
export const MIGRATIONS = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE members (
        id            TEXT PRIMARY KEY,
        name          TEXT NOT NULL,
        role          TEXT NOT NULL CHECK (role IN ('estudiante','egresado','docente','empresa','contratista')),
        headline      TEXT NOT NULL DEFAULT '',
        organization  TEXT,
        location      TEXT NOT NULL DEFAULT '',
        bio           TEXT NOT NULL DEFAULT '',
        skills        TEXT NOT NULL DEFAULT '[]',
        color         TEXT NOT NULL,
        online        INTEGER NOT NULL DEFAULT 0,
        email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        is_moderator  INTEGER NOT NULL DEFAULT 0,
        joined_at     TEXT NOT NULL
      );
      CREATE INDEX idx_members_role ON members(role);

      CREATE TABLE sessions (
        token_hash   TEXT PRIMARY KEY,
        member_id    TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        created_at   TEXT NOT NULL,
        expires_at   TEXT NOT NULL,
        last_seen_at TEXT NOT NULL
      );
      CREATE INDEX idx_sessions_member ON sessions(member_id);
      CREATE INDEX idx_sessions_expires ON sessions(expires_at);

      CREATE TABLE posts (
        id         TEXT PRIMARY KEY,
        author_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        category   TEXT NOT NULL,
        title      TEXT NOT NULL,
        body       TEXT NOT NULL,
        tags       TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_posts_created ON posts(created_at);
      CREATE INDEX idx_posts_author ON posts(author_id);

      CREATE TABLE post_likes (
        post_id    TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (post_id, member_id)
      );
      CREATE INDEX idx_post_likes_member ON post_likes(member_id);

      CREATE TABLE comments (
        id         TEXT PRIMARY KEY,
        post_id    TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        author_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        text       TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_comments_post ON comments(post_id, created_at);
      CREATE INDEX idx_comments_author ON comments(author_id);

      CREATE TABLE channels (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        icon        TEXT NOT NULL DEFAULT 'hash',
        position    INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE messages (
        id         TEXT PRIMARY KEY,
        channel_id TEXT REFERENCES channels(id) ON DELETE CASCADE,
        dm_user_a  TEXT REFERENCES members(id) ON DELETE CASCADE,
        dm_user_b  TEXT REFERENCES members(id) ON DELETE CASCADE,
        sender_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        text       TEXT NOT NULL,
        created_at TEXT NOT NULL,
        CHECK (
          (channel_id IS NOT NULL AND dm_user_a IS NULL AND dm_user_b IS NULL) OR
          (channel_id IS NULL AND dm_user_a IS NOT NULL AND dm_user_b IS NOT NULL AND dm_user_a <> dm_user_b)
        )
      );
      CREATE INDEX idx_messages_channel ON messages(channel_id, created_at);
      CREATE INDEX idx_messages_dm_a ON messages(dm_user_a, dm_user_b, created_at);
      CREATE INDEX idx_messages_dm_b ON messages(dm_user_b, dm_user_a, created_at);
      CREATE INDEX idx_messages_sender ON messages(sender_id);
      CREATE INDEX idx_messages_created ON messages(created_at);

      CREATE TABLE jobs (
        id              TEXT PRIMARY KEY,
        kind            TEXT NOT NULL CHECK (kind IN ('empleo','oferta','demanda')),
        title           TEXT NOT NULL,
        company         TEXT NOT NULL,
        posted_by       TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        description     TEXT NOT NULL,
        location        TEXT NOT NULL DEFAULT '',
        modality        TEXT NOT NULL CHECK (modality IN ('presencial','remoto','híbrido')),
        compensation    TEXT,
        tags            TEXT NOT NULL DEFAULT '[]',
        deadline        TEXT,
        applicants_base INTEGER NOT NULL DEFAULT 0,
        created_at      TEXT NOT NULL
      );
      CREATE INDEX idx_jobs_created ON jobs(created_at);
      CREATE INDEX idx_jobs_posted_by ON jobs(posted_by);

      CREATE TABLE job_applications (
        job_id     TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (job_id, member_id)
      );
      CREATE INDEX idx_job_applications_member ON job_applications(member_id);

      CREATE TABLE courses (
        id            TEXT PRIMARY KEY,
        title         TEXT NOT NULL,
        category      TEXT NOT NULL,
        description   TEXT NOT NULL,
        instructor_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        hours         INTEGER NOT NULL,
        modality      TEXT NOT NULL,
        level         TEXT NOT NULL,
        price         TEXT NOT NULL,
        start_date    TEXT NOT NULL DEFAULT '',
        certification TEXT NOT NULL,
        capacity      INTEGER NOT NULL CHECK (capacity > 0),
        enrolled_base INTEGER NOT NULL DEFAULT 0,
        created_at    TEXT NOT NULL
      );
      CREATE INDEX idx_courses_created ON courses(created_at);
      CREATE INDEX idx_courses_instructor ON courses(instructor_id);

      CREATE TABLE enrollments (
        course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        member_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY (course_id, member_id)
      );
      CREATE INDEX idx_enrollments_member ON enrollments(member_id);

      CREATE TABLE ads (
        id                TEXT PRIMARY KEY,
        sponsor           TEXT NOT NULL,
        sponsor_member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
        kind              TEXT NOT NULL CHECK (kind IN ('proveedor','software','evento')),
        title             TEXT NOT NULL,
        body              TEXT NOT NULL,
        cta               TEXT NOT NULL,
        url               TEXT NOT NULL,
        color             TEXT NOT NULL,
        created_at        TEXT NOT NULL
      );
      CREATE INDEX idx_ads_created ON ads(created_at);
      CREATE INDEX idx_ads_sponsor ON ads(sponsor_member_id);

      CREATE TABLE forum_threads (
        id         TEXT PRIMARY KEY,
        category   TEXT NOT NULL CHECK (category IN ('retie','retilap','creg','puesta-a-tierra','protecciones','fotovoltaica','general')),
        title      TEXT NOT NULL,
        body       TEXT NOT NULL,
        tags       TEXT NOT NULL DEFAULT '[]',
        author_id  TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX idx_forum_threads_created ON forum_threads(created_at);
      CREATE INDEX idx_forum_threads_category ON forum_threads(category, created_at);
      CREATE INDEX idx_forum_threads_author ON forum_threads(author_id);

      CREATE TABLE forum_replies (
        id           TEXT PRIMARY KEY,
        thread_id    TEXT NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,
        author_id    TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        body         TEXT NOT NULL,
        validated_by TEXT REFERENCES members(id) ON DELETE SET NULL,
        validated_at TEXT,
        created_at   TEXT NOT NULL
      );
      CREATE INDEX idx_forum_replies_thread ON forum_replies(thread_id, created_at);
      CREATE INDEX idx_forum_replies_author ON forum_replies(author_id);
      CREATE INDEX idx_forum_replies_created ON forum_replies(created_at);
      -- Máximo una "Respuesta Técnica Validada" por hilo.
      CREATE UNIQUE INDEX uq_forum_replies_validated ON forum_replies(thread_id) WHERE validated_at IS NOT NULL;

      CREATE TABLE votes (
        member_id   TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        target_type TEXT NOT NULL CHECK (target_type IN ('thread','reply')),
        target_id   TEXT NOT NULL,
        value       INTEGER NOT NULL CHECK (value IN (1,-1)),
        created_at  TEXT NOT NULL,
        PRIMARY KEY (member_id, target_type, target_id)
      );
      CREATE INDEX idx_votes_target ON votes(target_type, target_id);

      CREATE TRIGGER trg_forum_threads_delete_votes AFTER DELETE ON forum_threads BEGIN
        DELETE FROM votes WHERE target_type = 'thread' AND target_id = OLD.id;
      END;
      CREATE TRIGGER trg_forum_replies_delete_votes AFTER DELETE ON forum_replies BEGIN
        DELETE FROM votes WHERE target_type = 'reply' AND target_id = OLD.id;
      END;

      CREATE TABLE reports (
        id          TEXT PRIMARY KEY,
        reporter_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
        target_type TEXT NOT NULL,
        target_id   TEXT NOT NULL,
        reason      TEXT NOT NULL,
        status      TEXT NOT NULL DEFAULT 'abierto' CHECK (status IN ('abierto','revisado','descartado')),
        created_at  TEXT NOT NULL,
        UNIQUE (reporter_id, target_type, target_id)
      );
      CREATE INDEX idx_reports_created ON reports(created_at);
      CREATE INDEX idx_reports_target ON reports(target_type, target_id);
    `,
  },
  {
    version: 2,
    name: 'members_is_verified',
    // Cuentas verificadas por la moderación: habilitan anuncios y cursos de empresas.
    // Las cuentas existentes (semilla) quedan verificadas; las nuevas no.
    sql: `ALTER TABLE members ADD COLUMN is_verified INTEGER NOT NULL DEFAULT 0;
          UPDATE members SET is_verified = 1;`,
  },
  {
    version: 3,
    name: 'posts_media',
    // Fotos, videos y videos enlazados (YouTube/Vimeo) de cada publicación, como JSON.
    sql: `ALTER TABLE posts ADD COLUMN media TEXT NOT NULL DEFAULT '[]';`,
  },
  {
    version: 4,
    name: 'forum_solved_and_follows',
    // «Marcar como resuelta»: la respuesta que resolvió la duda del autor (distinta de la
    // «Respuesta Técnica Validada» de docentes). Si se borra la respuesta, el hilo vuelve a abierto.
    // «Seguir hilo»: last_seen_at guarda la última visita para contar respuestas nuevas.
    sql: `ALTER TABLE forum_threads ADD COLUMN solved_reply_id TEXT REFERENCES forum_replies(id) ON DELETE SET NULL;
          CREATE TABLE forum_follows (
            member_id    TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
            thread_id    TEXT NOT NULL REFERENCES forum_threads(id) ON DELETE CASCADE,
            created_at   TEXT NOT NULL,
            last_seen_at TEXT NOT NULL,
            PRIMARY KEY (member_id, thread_id)
          );
          CREATE INDEX idx_forum_follows_thread ON forum_follows(thread_id);`,
  },
];

/** Abre (o crea) la base de datos y aplica las migraciones pendientes. */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  if (dbPath !== ':memory:') db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  migrate(db);
  return db;
}

export function migrate(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version    INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`);
  const applied = new Set(db.prepare('SELECT version FROM schema_migrations').pluck().all());
  const record = db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)');
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      record.run(m.version, m.name, new Date().toISOString());
    }).immediate();
  }
}
