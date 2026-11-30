// Tipos compartidos entre la API (server/app.js, ver docs/API.md) y la interfaz de Comunidad Eléctrica FET.
//
// Autenticación por cookie httpOnly "rfet_sid": el servidor toma el autor de la sesión e IGNORA
// authorId/senderId/postedBy/instructorId/userId/sponsorMemberId del cuerpo. Esos campos se
// conservan opcionales en los payloads solo por compatibilidad.

export type MemberRole = 'estudiante' | 'egresado' | 'docente' | 'empresa' | 'contratista';

export interface Member {
  id: string;
  name: string;
  role: MemberRole;
  headline: string;
  organization?: string;
  location: string;
  bio: string;
  skills: string[];
  /** Color de acento (hex) para el avatar */
  color: string;
  online: boolean;
  /** Solo presente para el propio usuario autenticado. */
  email?: string;
  /** Moderador de la comunidad (puede borrar contenido ajeno, validar respuestas y ver reportes). */
  isModerator: boolean;
  /** Cuenta verificada por la moderación (habilita anuncios y cursos de empresas) */
  isVerified: boolean;
  joinedAt: string;
}

export type PostCategory = 'noticia' | 'anuncio-fet' | 'retie-creg' | 'renovables' | 'evento';

export interface Comment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

/** Foto, video subido o video enlazado de una publicación. La primera foto hace de portada. */
export type PostMedia =
  | { kind: 'image'; src: string; alt?: string }
  | { kind: 'video'; src: string; alt?: string }
  | { kind: 'youtube' | 'vimeo'; id: string }
  | { kind: 'file'; src: string; name: string; size?: number };

export interface Post {
  id: string;
  authorId: string;
  category: PostCategory;
  title: string;
  body: string;
  tags: string[];
  /** Puede faltar en datos antiguos. */
  media?: PostMedia[];
  likes: number;
  likedBy: string[];
  comments: Comment[];
  createdAt: string;
}

export interface Channel {
  id: string;
  name: string;
  description: string;
  icon: string;
}

/** Mensaje de canal (channelId) o mensaje directo (dmUserA + dmUserB). */
export interface Message {
  id: string;
  channelId: string | null;
  dmUserA: string | null;
  dmUserB: string | null;
  senderId: string;
  text: string;
  createdAt: string;
}

export type JobKind = 'empleo' | 'oferta' | 'demanda';

export interface Job {
  id: string;
  kind: JobKind;
  title: string;
  company: string;
  /** Miembro que publica; usar para abrir su DM */
  postedBy: string;
  description: string;
  location: string;
  modality: 'presencial' | 'remoto' | 'híbrido';
  /** Salario, precio o presupuesto en texto libre */
  compensation?: string;
  tags: string[];
  /** Postulados (empleo) o interesados (oferta/demanda) */
  applicants: number;
  applicantIds: string[];
  deadline?: string;
  createdAt: string;
}

export type CourseCategory = 'retie' | 'ntc-2050' | 'fotovoltaica' | 'autocad-electrical' | 'plc-scada' | 'otro';

export interface Course {
  id: string;
  title: string;
  category: CourseCategory;
  description: string;
  instructorId: string;
  hours: number;
  modality: 'presencial' | 'virtual' | 'híbrido';
  level: 'básico' | 'intermedio' | 'avanzado';
  price: string;
  startDate: string;
  certification: string;
  capacity: number;
  enrolled: number;
  enrolledIds: string[];
  createdAt: string;
}

export type AdKind = 'proveedor' | 'software' | 'evento';

export interface Ad {
  id: string;
  sponsor: string;
  sponsorMemberId?: string;
  kind: AdKind;
  title: string;
  body: string;
  cta: string;
  url: string;
  color: string;
  createdAt: string;
}

// ---- Payloads de petición ----

export interface CreatePostPayload {
  /** @deprecated Ignorado por el servidor: el autor es el usuario de la sesión. */
  authorId?: string;
  category?: PostCategory;
  title: string;
  body: string;
  tags?: string[];
  media?: PostMedia[];
}

export interface LikePayload {
  /** @deprecated Ignorado: siempre alterna el "me gusta" del usuario de la sesión. */
  userId?: string;
}

export interface CreateCommentPayload {
  /** @deprecated Ignorado por el servidor. */
  authorId?: string;
  text: string;
}

/** Mensaje a un canal (channelId) o directo (toUserId). */
export interface CreateMessagePayload {
  /** @deprecated Ignorado: el remitente es el usuario de la sesión. */
  senderId?: string;
  text: string;
  channelId?: string;
  toUserId?: string;
  /** @deprecated Usa toUserId. Se acepta si uno de los dos es el usuario de la sesión. */
  dmUserA?: string;
  /** @deprecated Usa toUserId. */
  dmUserB?: string;
}

export interface CreateJobPayload {
  kind: JobKind;
  title: string;
  /** Opcional: por defecto la organización o el nombre del usuario. */
  company?: string;
  /** @deprecated Ignorado por el servidor. */
  postedBy?: string;
  description: string;
  location?: string;
  modality?: Job['modality'];
  compensation?: string;
  tags?: string[];
  deadline?: string;
}

export interface ApplyPayload {
  /** @deprecated Ignorado por el servidor. */
  userId?: string;
}

export interface CreateCoursePayload {
  title: string;
  category?: CourseCategory;
  description: string;
  /** @deprecated Ignorado: el instructor es el usuario de la sesión. */
  instructorId?: string;
  hours?: number;
  modality?: Course['modality'];
  level?: Course['level'];
  price?: string;
  startDate?: string;
  certification?: string;
  capacity?: number;
}

export interface EnrollPayload {
  /** @deprecated Ignorado por el servidor. */
  userId?: string;
}

/** Solo miembros con rol "empresa" o moderadores. */
export interface CreateAdPayload {
  /** Opcional: por defecto la organización del usuario. */
  sponsor?: string;
  /** @deprecated Ignorado: es el usuario de la sesión. */
  sponsorMemberId?: string;
  kind?: AdKind;
  title: string;
  body: string;
  cta?: string;
  /** Solo http:// o https:// (por defecto "#"). */
  url?: string;
  /** Hex #RRGGBB. */
  color?: string;
}

export interface HealthResponse {
  status: 'ok' | 'error';
  time: string;
  db: 'ok' | 'error';
  schemaVersion?: number;
}

/** Cuerpo de todo error: mensaje en español y, en validaciones, errores por campo. */
export interface ApiError {
  error: string;
  fields?: Record<string, string>;
}

/** Respuesta genérica de borrado (DELETE /api/posts/:id, DELETE /api/jobs/:id). */
export interface DeleteResponse {
  ok: true;
  id: string;
}

// ---- Autenticación ----

/** POST /api/auth/register, POST /api/auth/login, GET/PATCH /api/auth/me. En /me, user puede ser null. */
export interface AuthResponse {
  user: Member;
}

export interface MeResponse {
  user: Member | null;
}

export interface RegisterPayload {
  name: string;
  email: string;
  /** Mínimo 10 caracteres. */
  password: string;
  role: MemberRole;
  headline?: string;
  organization?: string;
  location?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface UpdateProfilePayload {
  headline?: string;
  bio?: string;
  skills?: string[];
  location?: string;
  organization?: string;
  online?: boolean;
}

// ---- Mensajes directos ----

/** GET /api/conversations: un elemento por persona con la que hay DM. */
export interface Conversation {
  withUserId: string;
  lastMessage: Message;
  messageCount: number;
}

// ---- Foros técnicos ----

export type ForumCategory =
  'retie' | 'retilap' | 'creg' | 'puesta-a-tierra' | 'protecciones' | 'fotovoltaica' | 'general';

export type VoteValue = 1 | -1 | 0;

export interface ForumThread {
  id: string;
  category: ForumCategory;
  title: string;
  body: string;
  tags: string[];
  authorId: string;
  replyCount: number;
  /** Suma de votos (+1/−1). */
  score: number;
  /** Voto del usuario de la sesión (0 si no votó); null sin sesión. */
  myVote: VoteValue | null;
  /** Tiene una "Respuesta Técnica Validada". */
  hasValidated: boolean;
  /** Respuesta que el autor marcó como «la que resolvió mi duda»; null si sigue abierta. */
  solvedReplyId: string | null;
  /** La persona de la sesión sigue el hilo; null sin sesión. */
  following: boolean | null;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ForumReply {
  id: string;
  threadId: string;
  authorId: string;
  body: string;
  score: number;
  myVote: VoteValue | null;
  /** Marca "Respuesta Técnica Validada" (máximo una por hilo). */
  validated: boolean;
  validatedBy: string | null;
  validatedAt: string | null;
  createdAt: string;
}

/** GET /api/forum/threads/:id. Respuestas: validada primero, luego puntaje, luego fecha. */
export interface ForumThreadDetail {
  thread: ForumThread;
  replies: ForumReply[];
}

/** GET /api/forum/following: hilos seguidos con respuestas nuevas desde la última visita. */
export interface FollowedThread extends ForumThread {
  /** Respuestas de otras personas publicadas después de la última visita. */
  newReplies: number;
  lastSeenAt: string;
}

/** POST/DELETE /api/forum/threads/:id/follow. */
export interface FollowResponse {
  threadId: string;
  following: boolean;
}

/** POST /api/forum/threads/:id/solved (DELETE sin cuerpo quita la marca). */
export interface SolvedReplyPayload {
  replyId: string;
}

export interface CreateThreadPayload {
  category: ForumCategory;
  /** 8–140 caracteres. */
  title: string;
  /** 10–5000 caracteres. */
  body: string;
  tags?: string[];
}

export interface CreateReplyPayload {
  body: string;
}

export interface VotePayload {
  targetType: 'thread' | 'reply';
  targetId: string;
  /** 0 retira el voto. */
  value: VoteValue;
}

export interface VoteResponse {
  targetType: 'thread' | 'reply';
  targetId: string;
  score: number;
  myVote: VoteValue;
}

// ---- Búsqueda ----

export interface SearchResults {
  members: Member[];
  posts: Post[];
  jobs: Job[];
  courses: Course[];
  threads: ForumThread[];
}

// ---- Moderación ----

export type ReportTargetType = 'post' | 'comment' | 'job' | 'course' | 'ad' | 'message' | 'member' | 'thread' | 'reply';

export interface CreateReportPayload {
  targetType: ReportTargetType;
  targetId: string;
  /** 5–500 caracteres. */
  reason: string;
}

export interface Report {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  status: 'abierto' | 'revisado' | 'descartado';
  createdAt: string;
}
