// Tipos compartidos entre la API (server/index.js) y la interfaz de Red Eléctrica FET.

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
  email?: string;
  joinedAt: string;
}

export type PostCategory = 'noticia' | 'anuncio-fet' | 'retie-creg' | 'renovables' | 'evento';

export interface Comment {
  id: string;
  authorId: string;
  text: string;
  createdAt: string;
}

export interface Post {
  id: string;
  authorId: string;
  category: PostCategory;
  title: string;
  body: string;
  tags: string[];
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
  authorId: string;
  category?: PostCategory;
  title: string;
  body: string;
  tags?: string[];
}

export interface LikePayload {
  /** Si se envía, alterna el "me gusta" de ese usuario */
  userId?: string;
}

export interface CreateCommentPayload {
  authorId: string;
  text: string;
}

export interface CreateMessagePayload {
  senderId: string;
  text: string;
  channelId?: string;
  dmUserA?: string;
  dmUserB?: string;
}

export interface CreateJobPayload {
  kind: JobKind;
  title: string;
  company: string;
  postedBy: string;
  description: string;
  location?: string;
  modality?: Job['modality'];
  compensation?: string;
  tags?: string[];
  deadline?: string;
}

export interface ApplyPayload {
  userId?: string;
}

export interface CreateCoursePayload {
  title: string;
  category?: CourseCategory;
  description: string;
  instructorId: string;
  hours?: number;
  modality?: Course['modality'];
  level?: Course['level'];
  price?: string;
  startDate?: string;
  certification?: string;
  capacity?: number;
}

export interface EnrollPayload {
  userId?: string;
}

export interface CreateAdPayload {
  sponsor: string;
  sponsorMemberId?: string;
  kind?: AdKind;
  title: string;
  body: string;
  cta?: string;
  url?: string;
  color?: string;
}

export interface HealthResponse {
  status: 'ok';
  time: string;
}

export interface ApiError {
  error: string;
}
