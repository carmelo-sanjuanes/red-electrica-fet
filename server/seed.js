// Semilla inicial: importa server/data/db.json (preservando ids) y agrega hilos de foro de ejemplo.
import fs from 'node:fs';
import { hashPasswordSync } from './auth.js';

/** Contraseña de demostración de TODOS los miembros semilla. Solo para entornos de prueba. */
export const DEMO_PASSWORD = 'FET-demo-2026';
export const MODERATOR_IDS = ['m-carlos'];

const json = (v) => JSON.stringify(Array.isArray(v) ? v : []);
const str = (v, fallback = '') => (typeof v === 'string' ? v : fallback);

export function seedIfEmpty(db, seedPath, { demoPasswords = true } = {}) {
  const count = db.prepare('SELECT COUNT(*) FROM members').pluck().get();
  if (count > 0) return false;
  let data = {};
  try {
    data = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  } catch {
    data = {};
  }
  db.transaction(() => importSeed(db, data, demoPasswords)).immediate();
  return true;
}

function importSeed(db, data, demoPasswords) {
  // Sin cuentas demo (producción), el hash '!' es inválido: nadie puede ingresar con la clave pública.
  const demoHash = demoPasswords ? hashPasswordSync(DEMO_PASSWORD) : '!';
  const members = data.members ?? [];
  const memberIds = new Set(members.map((m) => m.id));
  const insMember = db.prepare(`INSERT INTO members
    (id, name, role, headline, organization, location, bio, skills, color, online, email, password_hash, is_moderator, is_verified, joined_at)
    VALUES (@id, @name, @role, @headline, @organization, @location, @bio, @skills, @color, @online, @email, @password_hash, @is_moderator, @is_verified, @joined_at)`);
  for (const m of members) {
    insMember.run({
      id: m.id,
      name: m.name,
      role: m.role,
      headline: str(m.headline),
      organization: m.organization ?? null,
      location: str(m.location),
      bio: str(m.bio),
      skills: json(m.skills),
      color: str(m.color, '#0369A1'),
      online: m.online ? 1 : 0,
      email: str(m.email, `${m.id}@example.invalid`).toLowerCase(),
      password_hash: demoHash,
      is_moderator: MODERATOR_IDS.includes(m.id) ? 1 : 0,
      is_verified: 1,
      joined_at: str(m.joinedAt, new Date().toISOString()),
    });
  }

  const insPost = db.prepare(
    'INSERT INTO posts (id, author_id, category, title, body, tags, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  const insLike = db.prepare('INSERT OR IGNORE INTO post_likes (post_id, member_id, created_at) VALUES (?, ?, ?)');
  const insComment = db.prepare(
    'INSERT INTO comments (id, post_id, author_id, text, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  for (const p of data.posts ?? []) {
    if (!memberIds.has(p.authorId)) continue;
    insPost.run(p.id, p.authorId, p.category, p.title, p.body, json(p.tags), p.createdAt);
    for (const uid of p.likedBy ?? []) if (memberIds.has(uid)) insLike.run(p.id, uid, p.createdAt);
    for (const c of p.comments ?? [])
      if (memberIds.has(c.authorId)) insComment.run(c.id, p.id, c.authorId, c.text, c.createdAt);
  }

  const insChannel = db.prepare('INSERT INTO channels (id, name, description, icon, position) VALUES (?, ?, ?, ?, ?)');
  (data.channels ?? []).forEach((c, i) => insChannel.run(c.id, c.name, str(c.description), str(c.icon, 'hash'), i));

  const insMessage = db.prepare(
    'INSERT INTO messages (id, channel_id, dm_user_a, dm_user_b, sender_id, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  );
  for (const m of data.messages ?? []) {
    if (!memberIds.has(m.senderId)) continue;
    insMessage.run(m.id, m.channelId ?? null, m.dmUserA ?? null, m.dmUserB ?? null, m.senderId, m.text, m.createdAt);
  }

  const insJob = db.prepare(`INSERT INTO jobs
    (id, kind, title, company, posted_by, description, location, modality, compensation, tags, deadline, applicants_base, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insApp = db.prepare('INSERT OR IGNORE INTO job_applications (job_id, member_id, created_at) VALUES (?, ?, ?)');
  for (const j of data.jobs ?? []) {
    if (!memberIds.has(j.postedBy)) continue;
    const ids = (j.applicantIds ?? []).filter((id) => memberIds.has(id));
    // Los contadores históricos de db.json superan a los ids conocidos: se conservan como base.
    const base = Math.max(0, (j.applicants ?? 0) - ids.length);
    insJob.run(
      j.id,
      j.kind,
      j.title,
      j.company,
      j.postedBy,
      j.description,
      str(j.location),
      j.modality,
      j.compensation ?? null,
      json(j.tags),
      j.deadline ?? null,
      base,
      j.createdAt,
    );
    for (const uid of ids) insApp.run(j.id, uid, j.createdAt);
  }

  const insCourse = db.prepare(`INSERT INTO courses
    (id, title, category, description, instructor_id, hours, modality, level, price, start_date, certification, capacity, enrolled_base, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insEnroll = db.prepare('INSERT OR IGNORE INTO enrollments (course_id, member_id, created_at) VALUES (?, ?, ?)');
  for (const c of data.courses ?? []) {
    if (!memberIds.has(c.instructorId)) continue;
    const ids = (c.enrolledIds ?? []).filter((id) => memberIds.has(id));
    const base = Math.max(0, (c.enrolled ?? 0) - ids.length);
    insCourse.run(
      c.id,
      c.title,
      c.category,
      c.description,
      c.instructorId,
      c.hours,
      c.modality,
      c.level,
      c.price,
      str(c.startDate),
      c.certification,
      c.capacity,
      base,
      c.createdAt,
    );
    for (const uid of ids) insEnroll.run(c.id, uid, c.createdAt);
  }

  const insAd =
    db.prepare(`INSERT INTO ads (id, sponsor, sponsor_member_id, kind, title, body, cta, url, color, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const a of data.ads ?? []) {
    const safeUrl = /^https?:\/\//i.test(a.url ?? '') ? a.url : '#';
    insAd.run(
      a.id,
      a.sponsor,
      memberIds.has(a.sponsorMemberId) ? a.sponsorMemberId : null,
      a.kind,
      a.title,
      a.body,
      str(a.cta, 'Conocer más'),
      safeUrl,
      str(a.color, '#0284C7'),
      a.createdAt,
    );
  }

  seedForum(db, memberIds);
}

const FORUM_SEED = [
  {
    id: 'thread-001',
    category: 'puesta-a-tierra',
    authorId: 'm-andres',
    title: '¿Qué valor de resistencia de puesta a tierra aplica para una subestación tipo poste de 75 kVA?',
    body:
      'Estoy apoyando el diseño de una subestación tipo poste de 75 kVA, 13,2 kV/208-120 V, para una finca en Rivera. ' +
      'La medición con telurómetro (método de caída de potencial) dio 18 Ω con una sola varilla de 2,4 m. ' +
      '¿Cuál es el valor máximo de referencia que pide el RETIE para este caso y qué alternativas recomiendan para bajarlo en suelo arcilloso seco?',
    tags: ['RETIE', 'SPT', 'Subestación', 'Telurómetro'],
    createdAt: '2026-11-18T14:10:00.000Z',
    replies: [
      {
        id: 'reply-001',
        authorId: 'm-lucia',
        body:
          'Para subestaciones de media tensión el RETIE (Res. 40117 de 2024, capítulo de sistemas de puesta a tierra) fija como valor de referencia 10 Ω; ' +
          'verifica el numeral exacto en la versión vigente. Recuerda que el criterio principal es que las tensiones de paso y de contacto sean tolerables; la resistencia es un valor de referencia. ' +
          'Con 18 Ω tienes que mejorar: agrega varillas en paralelo separadas al menos dos veces su longitud, usa conductor de cobre desnudo en anillo y, si el suelo es muy seco, un relleno de baja resistividad certificado. ' +
          'Documenta la medición, el método y el equipo en la memoria de cálculo.',
        createdAt: '2026-11-18T16:40:00.000Z',
        validatedBy: 'm-hernan',
        validatedAt: '2026-11-19T13:00:00.000Z',
      },
      {
        id: 'reply-002',
        authorId: 'm-jorge',
        body:
          'En campo nos ha funcionado un triángulo de tres varillas de 2,4 m a 5 m de separación, unidas con cable 2/0 AWG y soldadura exotérmica. ' +
          'Pasamos de 22 Ω a 7 Ω en un suelo parecido cerca de Campoalegre. Mide en temporada seca: si cumple ahí, cumple todo el año.',
        createdAt: '2026-11-19T09:20:00.000Z',
      },
      {
        id: 'reply-003',
        authorId: 'm-sebastian',
        body: '¿El relleno químico necesita algún certificado especial o sirve cualquier bentonita?',
        createdAt: '2026-11-20T18:05:00.000Z',
      },
    ],
  },
  {
    id: 'thread-002',
    category: 'protecciones',
    authorId: 'm-camila',
    title: 'Coordinación entre reconectador y fusibles tipo K en un ramal de 13,2 kV',
    body:
      'Tenemos un ramal rural de 13,2 kV con fusibles 15K en los transformadores y un reconectador aguas arriba. ' +
      'El operador de red nos pide demostrar la coordinación. ¿Qué margen de tiempo usan entre la curva rápida del reconectador y la curva de fusión mínima del fusible? ' +
      '¿Conviene esquema de salvamento de fusibles o de quemado de fusibles para cargas agroindustriales?',
    tags: ['Protecciones', 'Reconectador', 'Fusibles', 'Media tensión'],
    createdAt: '2026-11-21T13:30:00.000Z',
    replies: [
      {
        id: 'reply-004',
        authorId: 'm-hernan',
        body:
          'Como práctica habitual se deja entre 0,2 y 0,3 s entre curvas en el rango de corrientes de falla del ramal, tomando las curvas TCC del fabricante y ajustando la curva rápida del reconectador con su factor multiplicador. ' +
          'El esquema de salvamento reduce interrupciones por fallas transitorias pero produce más parpadeos; en cargas agroindustriales con motores y variadores suele preferirse el quemado de fusibles. ' +
          'Acuerda el criterio con el operador de red y entrégale el estudio con las corrientes de cortocircuito mínimas y máximas en cada punto.',
        createdAt: '2026-11-21T19:15:00.000Z',
      },
      {
        id: 'reply-005',
        authorId: 'm-julian',
        body: 'Agrego: revisa también la corriente de inrush de los transformadores; un 15K puede fundirse en la energización si el banco es grande. Simulamos en ETAP antes de presentar.',
        createdAt: '2026-11-22T08:45:00.000Z',
      },
    ],
  },
  {
    id: 'thread-003',
    category: 'creg',
    authorId: 'm-daniela',
    title: 'Trámite de conexión de un AGPE de 80 kWp con entrega de excedentes',
    body:
      'Un cliente comercial en Neiva quiere instalar 80 kWp en cubierta y entregar excedentes a la red. ' +
      '¿Qué pasos y plazos aplican hoy según la regulación CREG de autogeneración a pequeña escala (Res. CREG 174 de 2021)? ' +
      '¿Necesita estudio de conexión completo o aplica el procedimiento simplificado?',
    tags: ['CREG', 'AGPE', 'Autogeneración', 'Excedentes'],
    createdAt: '2026-11-24T15:00:00.000Z',
    replies: [
      {
        id: 'reply-006',
        authorId: 'm-carlos',
        body:
          'Por debajo de 100 kW aplica el procedimiento simplificado de la Res. CREG 174 de 2021: solicitud por el formulario del operador de red, verificación de disponibilidad en su sistema de información, ' +
          'y visita de verificación antes de la conexión. Necesitas el certificado RETIE de la instalación, el medidor bidireccional y la información técnica del inversor (con certificación de protecciones anti-isla). ' +
          'Consulta los plazos vigentes directamente en la resolución y en la página del operador de red, porque cambian con las modificaciones posteriores.',
        createdAt: '2026-11-24T20:30:00.000Z',
        validatedBy: 'm-lucia',
        validatedAt: '2026-11-25T12:10:00.000Z',
      },
      {
        id: 'reply-007',
        authorId: 'm-solarsur',
        body: 'Desde SolarSur: con el operador regional el trámite completo nos está tomando entre 4 y 6 semanas. Tengan lista la ficha técnica del inversor en español y el diagrama unifilar firmado.',
        createdAt: '2026-11-25T10:00:00.000Z',
      },
    ],
  },
  {
    id: 'thread-004',
    category: 'retie',
    authorId: 'm-carmelo',
    title: '¿Quién puede firmar la declaración de cumplimiento RETIE de una vivienda unifamiliar?',
    body:
      'Para una vivienda de estrato 3 en Neiva, ¿la declaración de cumplimiento la puede firmar un tecnólogo con matrícula vigente o debe ser un ingeniero? ' +
      '¿Y en qué casos se exige además el dictamen de inspección?',
    tags: ['RETIE', 'Declaración de cumplimiento', 'Matrícula'],
    createdAt: '2026-11-26T17:45:00.000Z',
    replies: [
      {
        id: 'reply-008',
        authorId: 'm-andina',
        body:
          'Depende del alcance de la matrícula profesional del firmante; para vivienda unifamiliar normalmente la firma quien construyó la instalación con matrícula vigente. ' +
          'Revisa en el RETIE la tabla de instalaciones que requieren dictamen de inspección antes de energizar.',
        createdAt: '2026-11-27T09:30:00.000Z',
      },
    ],
  },
];

const FORUM_VOTES = [
  ['m-carmelo', 'thread', 'thread-001', 1],
  ['m-valentina', 'thread', 'thread-001', 1],
  ['m-jorge', 'thread', 'thread-001', 1],
  ['m-andres', 'reply', 'reply-001', 1],
  ['m-carmelo', 'reply', 'reply-001', 1],
  ['m-sebastian', 'reply', 'reply-001', 1],
  ['m-andres', 'reply', 'reply-002', 1],
  ['m-julian', 'thread', 'thread-002', 1],
  ['m-andina', 'thread', 'thread-002', 1],
  ['m-camila', 'reply', 'reply-004', 1],
  ['m-jorge', 'reply', 'reply-004', 1],
  ['m-camila', 'reply', 'reply-005', 1],
  ['m-solarsur', 'thread', 'thread-003', 1],
  ['m-carmelo', 'thread', 'thread-003', 1],
  ['m-daniela', 'reply', 'reply-006', 1],
  ['m-electrosur', 'reply', 'reply-006', 1],
  ['m-daniela', 'reply', 'reply-007', 1],
  ['m-valentina', 'thread', 'thread-004', 1],
];

function seedForum(db, memberIds) {
  const insThread =
    db.prepare(`INSERT INTO forum_threads (id, category, title, body, tags, author_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const insReply =
    db.prepare(`INSERT INTO forum_replies (id, thread_id, author_id, body, validated_by, validated_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const insVote = db.prepare(
    'INSERT OR IGNORE INTO votes (member_id, target_type, target_id, value, created_at) VALUES (?, ?, ?, ?, ?)',
  );
  const seeded = new Set();
  for (const t of FORUM_SEED) {
    if (!memberIds.has(t.authorId)) continue;
    insThread.run(t.id, t.category, t.title, t.body, json(t.tags), t.authorId, t.createdAt, t.createdAt);
    seeded.add(t.id);
    for (const r of t.replies) {
      if (!memberIds.has(r.authorId)) continue;
      const validator = r.validatedBy && memberIds.has(r.validatedBy) ? r.validatedBy : null;
      insReply.run(r.id, t.id, r.authorId, r.body, validator, validator ? r.validatedAt : null, r.createdAt);
      seeded.add(r.id);
    }
  }
  for (const [member, type, target, value] of FORUM_VOTES)
    if (memberIds.has(member) && seeded.has(target))
      insVote.run(member, type, target, value, '2026-11-27T12:00:00.000Z');
}
