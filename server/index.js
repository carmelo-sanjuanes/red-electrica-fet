import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'data', 'db.json');
const PORT = process.env.PORT || 3001;

const EMPTY_DB = { members: [], posts: [], channels: [], messages: [], jobs: [], courses: [], ads: [] };

function loadDb() {
  try {
    return { ...EMPTY_DB, ...JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) };
  } catch {
    return structuredClone(EMPTY_DB);
  }
}

let db = loadDb();

function saveDb() {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_PATH);
}

const now = () => new Date().toISOString();
const newId = (prefix) => `${prefix}-${randomUUID().slice(0, 8)}`;
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const strArr = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);
const memberExists = (id) => db.members.some((m) => m.id === id);
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });

const POST_CATEGORIES = ['noticia', 'anuncio-fet', 'retie-creg', 'renovables', 'evento'];
const JOB_KINDS = ['empleo', 'oferta', 'demanda'];
const MODALITIES = ['presencial', 'remoto', 'híbrido'];
const COURSE_CATEGORIES = ['retie', 'ntc-2050', 'fotovoltaica', 'autocad-electrical', 'plc-scada', 'otro'];
const COURSE_MODALITIES = ['presencial', 'virtual', 'híbrido'];
const LEVELS = ['básico', 'intermedio', 'avanzado'];
const AD_KINDS = ['proveedor', 'software', 'evento'];

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ---- Salud ----
app.get('/api/health', (_req, res) => res.json({ status: 'ok', time: now() }));

// ---- Miembros ----
app.get('/api/members', (req, res) => {
  const { role } = req.query;
  res.json(role ? db.members.filter((m) => m.role === role) : db.members);
});

// ---- Publicaciones ----
app.get('/api/posts', (req, res) => {
  let list = db.posts;
  if (req.query.category) list = list.filter((p) => p.category === req.query.category);
  res.json([...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

app.post('/api/posts', (req, res) => {
  const { authorId, title, body } = req.body ?? {};
  if (!memberExists(authorId)) return bad(res, 'authorId inválido');
  if (!str(title) || !str(body)) return bad(res, 'title y body son obligatorios');
  const category = POST_CATEGORIES.includes(req.body.category) ? req.body.category : 'noticia';
  const post = {
    id: newId('post'),
    authorId,
    category,
    title: str(title),
    body: str(body),
    tags: strArr(req.body.tags),
    likes: 0,
    likedBy: [],
    comments: [],
    createdAt: now(),
  };
  db.posts.push(post);
  saveDb();
  res.status(201).json(post);
});

app.post('/api/posts/:id/like', (req, res) => {
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) return bad(res, 'Publicación no encontrada', 404);
  const userId = str(req.body?.userId);
  if (userId) {
    const i = post.likedBy.indexOf(userId);
    if (i >= 0) post.likedBy.splice(i, 1);
    else post.likedBy.push(userId);
    post.likes += i >= 0 ? -1 : 1;
  } else {
    post.likes += 1;
  }
  post.likes = Math.max(post.likes, 0);
  saveDb();
  res.json(post);
});

app.post('/api/posts/:id/comments', (req, res) => {
  const post = db.posts.find((p) => p.id === req.params.id);
  if (!post) return bad(res, 'Publicación no encontrada', 404);
  const { authorId, text } = req.body ?? {};
  if (!memberExists(authorId)) return bad(res, 'authorId inválido');
  if (!str(text)) return bad(res, 'text es obligatorio');
  const comment = { id: newId('c'), authorId, text: str(text), createdAt: now() };
  post.comments.push(comment);
  saveDb();
  res.status(201).json(post);
});

// ---- Canales y mensajes ----
app.get('/api/channels', (_req, res) => res.json(db.channels));

app.get('/api/messages', (req, res) => {
  const { channelId, dmUserA, dmUserB } = req.query;
  let list = db.messages;
  if (channelId) {
    list = list.filter((m) => m.channelId === channelId);
  } else if (dmUserA && dmUserB) {
    list = list.filter(
      (m) =>
        !m.channelId &&
        ((m.dmUserA === dmUserA && m.dmUserB === dmUserB) || (m.dmUserA === dmUserB && m.dmUserB === dmUserA)),
    );
  } else if (dmUserA || dmUserB) {
    const u = dmUserA || dmUserB;
    list = list.filter((m) => !m.channelId && (m.dmUserA === u || m.dmUserB === u));
  }
  res.json([...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
});

app.post('/api/messages', (req, res) => {
  const { senderId, text, channelId, dmUserA, dmUserB } = req.body ?? {};
  if (!memberExists(senderId)) return bad(res, 'senderId inválido');
  if (!str(text)) return bad(res, 'text es obligatorio');
  let msg;
  if (channelId) {
    if (!db.channels.some((c) => c.id === channelId)) return bad(res, 'Canal no encontrado', 404);
    msg = { channelId, dmUserA: null, dmUserB: null };
  } else if (dmUserA && dmUserB) {
    if (!memberExists(dmUserA) || !memberExists(dmUserB)) return bad(res, 'Usuario DM inválido');
    if (senderId !== dmUserA && senderId !== dmUserB) return bad(res, 'senderId debe participar en el DM');
    msg = { channelId: null, dmUserA, dmUserB };
  } else {
    return bad(res, 'Se requiere channelId o dmUserA y dmUserB');
  }
  const message = { id: newId('msg'), ...msg, senderId, text: str(text), createdAt: now() };
  db.messages.push(message);
  saveDb();
  res.status(201).json(message);
});

// ---- Empleos, oferta y demanda ----
app.get('/api/jobs', (req, res) => {
  let list = db.jobs;
  if (req.query.kind) list = list.filter((j) => j.kind === req.query.kind);
  res.json([...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

app.post('/api/jobs', (req, res) => {
  const b = req.body ?? {};
  if (!JOB_KINDS.includes(b.kind)) return bad(res, "kind debe ser 'empleo', 'oferta' o 'demanda'");
  if (!memberExists(b.postedBy)) return bad(res, 'postedBy inválido');
  if (!str(b.title) || !str(b.description)) return bad(res, 'title y description son obligatorios');
  const postedBy = db.members.find((m) => m.id === b.postedBy);
  const job = {
    id: newId('job'),
    kind: b.kind,
    title: str(b.title),
    company: str(b.company) || postedBy.organization || postedBy.name,
    postedBy: b.postedBy,
    description: str(b.description),
    location: str(b.location) || postedBy.location,
    modality: MODALITIES.includes(b.modality) ? b.modality : 'presencial',
    compensation: str(b.compensation) || undefined,
    tags: strArr(b.tags),
    applicants: 0,
    applicantIds: [],
    deadline: str(b.deadline) || undefined,
    createdAt: now(),
  };
  db.jobs.push(job);
  saveDb();
  res.status(201).json(job);
});

app.post('/api/jobs/:id/apply', (req, res) => {
  const job = db.jobs.find((j) => j.id === req.params.id);
  if (!job) return bad(res, 'Oferta no encontrada', 404);
  const userId = str(req.body?.userId);
  if (userId) {
    if (!memberExists(userId)) return bad(res, 'userId inválido');
    if (job.applicantIds.includes(userId)) return res.json(job);
    job.applicantIds.push(userId);
  }
  job.applicants += 1;
  saveDb();
  res.json(job);
});

// ---- Cursos ----
app.get('/api/courses', (req, res) => {
  let list = db.courses;
  if (req.query.category) list = list.filter((c) => c.category === req.query.category);
  res.json(list);
});

app.post('/api/courses', (req, res) => {
  const b = req.body ?? {};
  if (!str(b.title) || !str(b.description)) return bad(res, 'title y description son obligatorios');
  if (!memberExists(b.instructorId)) return bad(res, 'instructorId inválido');
  const hours = Number(b.hours);
  const capacity = Number(b.capacity);
  const course = {
    id: newId('course'),
    title: str(b.title),
    category: COURSE_CATEGORIES.includes(b.category) ? b.category : 'otro',
    description: str(b.description),
    instructorId: b.instructorId,
    hours: hours > 0 ? hours : 20,
    modality: COURSE_MODALITIES.includes(b.modality) ? b.modality : 'virtual',
    level: LEVELS.includes(b.level) ? b.level : 'básico',
    price: str(b.price) || 'Por definir',
    startDate: str(b.startDate) || '',
    certification: str(b.certification) || 'Certificado de asistencia FET',
    capacity: capacity > 0 ? capacity : 30,
    enrolled: 0,
    enrolledIds: [],
    createdAt: now(),
  };
  db.courses.push(course);
  saveDb();
  res.status(201).json(course);
});

app.post('/api/courses/:id/enroll', (req, res) => {
  const course = db.courses.find((c) => c.id === req.params.id);
  if (!course) return bad(res, 'Curso no encontrado', 404);
  const userId = str(req.body?.userId);
  if (userId) {
    if (!memberExists(userId)) return bad(res, 'userId inválido');
    if (course.enrolledIds.includes(userId)) return res.json(course);
  }
  if (course.enrolled >= course.capacity) return bad(res, 'Curso sin cupos disponibles', 409);
  if (userId) course.enrolledIds.push(userId);
  course.enrolled += 1;
  saveDb();
  res.json(course);
});

// ---- Publicidad nativa ----
app.get('/api/ads', (req, res) => {
  let list = db.ads;
  if (req.query.kind) list = list.filter((a) => a.kind === req.query.kind);
  res.json(list);
});

app.post('/api/ads', (req, res) => {
  const b = req.body ?? {};
  if (!str(b.sponsor) || !str(b.title) || !str(b.body)) return bad(res, 'sponsor, title y body son obligatorios');
  const ad = {
    id: newId('ad'),
    sponsor: str(b.sponsor),
    sponsorMemberId: memberExists(b.sponsorMemberId) ? b.sponsorMemberId : undefined,
    kind: AD_KINDS.includes(b.kind) ? b.kind : 'proveedor',
    title: str(b.title),
    body: str(b.body),
    cta: str(b.cta) || 'Conocer más',
    url: str(b.url) || '#',
    color: str(b.color) || '#0284C7',
    createdAt: now(),
  };
  db.ads.push(ad);
  saveDb();
  res.status(201).json(ad);
});

// ---- Errores y archivos estáticos en producción ----
app.use('/api', (_req, res) => bad(res, 'Ruta no encontrada', 404));

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') return bad(res, 'JSON inválido');
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

app.listen(PORT, () => console.log(`API Red Eléctrica FET escuchando en http://localhost:${PORT}`));
