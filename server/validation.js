// Esquemas zod para validar las entradas en el borde de la API.
import { z } from 'zod';
import { HttpError } from './util.js';

z.config(z.locales.es());

// ---- Catálogos ----
export const ROLES = ['estudiante', 'egresado', 'docente', 'empresa', 'contratista'];
// El rol docente habilita validar respuestas técnicas: lo asigna un moderador, no el autorregistro.
export const SELF_REGISTER_ROLES = ['estudiante', 'egresado', 'empresa', 'contratista'];
export const POST_CATEGORIES = ['noticia', 'anuncio-fet', 'retie-creg', 'renovables', 'evento'];
export const JOB_KINDS = ['empleo', 'oferta', 'demanda'];
export const JOB_MODALITIES = ['presencial', 'remoto', 'híbrido'];
export const COURSE_CATEGORIES = ['retie', 'ntc-2050', 'fotovoltaica', 'autocad-electrical', 'plc-scada', 'otro'];
export const COURSE_MODALITIES = ['presencial', 'virtual', 'híbrido'];
export const LEVELS = ['básico', 'intermedio', 'avanzado'];
export const AD_KINDS = ['proveedor', 'software', 'evento'];
export const FORUM_CATEGORIES = [
  'retie',
  'retilap',
  'creg',
  'puesta-a-tierra',
  'protecciones',
  'fotovoltaica',
  'general',
];
export const REPORT_TARGETS = ['post', 'comment', 'job', 'course', 'ad', 'message', 'member', 'thread', 'reply'];

export const LIMITS = { title: 140, body: 5000, message: 2000, tagCount: 8, tagLength: 30, short: 120, comment: 2000 };

// ---- Piezas reutilizables ----

/** Convierte '' (o solo espacios) en undefined para campos opcionales. */
const emptyToUndefined = (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const text = (label, max, min = 1) =>
  z
    .string({ error: `${label} debe ser texto` })
    .trim()
    .min(min, min <= 1 ? `${label} es obligatorio` : `${label} debe tener al menos ${min} caracteres`)
    .max(max, `${label} admite máximo ${max} caracteres`);

const optionalText = (label, max) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string({ error: `${label} debe ser texto` })
      .trim()
      .max(max, `${label} admite máximo ${max} caracteres`)
      .optional(),
  );

const oneOf = (label, values) => z.enum(values, { error: `${label} debe ser uno de: ${values.join(', ')}` });

const optionalOneOf = (label, values) => z.preprocess(emptyToUndefined, oneOf(label, values).optional());

const tags = (label = 'Las etiquetas', maxCount = LIMITS.tagCount, maxLen = LIMITS.tagLength) =>
  z
    .array(
      z
        .string({ error: 'Cada etiqueta debe ser texto' })
        .trim()
        .min(1, 'Hay una etiqueta vacía')
        .max(maxLen, `Cada etiqueta admite máximo ${maxLen} caracteres`),
      { error: `${label} deben ser una lista` },
    )
    .max(maxCount, `Máximo ${maxCount} etiquetas`)
    .transform((list) => [...new Set(list)])
    .optional()
    .default([]);

const positiveInt = (label, max) =>
  z.preprocess(
    (v) => (v === '' || v === null ? undefined : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : v),
    z
      .number({ error: `${label} debe ser un número` })
      .int(`${label} debe ser un número entero`)
      .positive(`${label} debe ser mayor que cero`)
      .max(max, `${label} admite máximo ${max}`)
      .optional(),
  );

const isoDate = (label) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/, `${label} debe tener formato AAAA-MM-DD`)
      .refine((v) => !Number.isNaN(Date.parse(v)), `${label} no es una fecha válida`)
      .optional(),
  );

const httpUrl = z.preprocess(
  emptyToUndefined,
  z
    .string({ error: 'El enlace debe ser texto' })
    .trim()
    .max(500, 'El enlace admite máximo 500 caracteres')
    .refine((v) => {
      try {
        const u = new URL(v);
        return (u.protocol === 'http:' || u.protocol === 'https:') && Boolean(u.hostname);
      } catch {
        return false;
      }
    }, 'El enlace debe empezar por http:// o https://')
    .optional(),
);

const hexColor = z.preprocess(
  emptyToUndefined,
  z
    .string({ error: 'El color debe ser texto' })
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'El color debe tener formato hexadecimal #RRGGBB')
    .transform((v) => v.toUpperCase())
    .optional(),
);

const id = (label) =>
  z
    .string({ error: `${label} es obligatorio` })
    .trim()
    .min(1, `${label} es obligatorio`)
    .max(80, `${label} no es válido`);

// ---- Autenticación y perfil ----

export const registerSchema = z.object({
  name: text('El nombre', 100, 3),
  email: z
    .string({ error: 'El correo es obligatorio' })
    .trim()
    .toLowerCase()
    .max(160, 'El correo admite máximo 160 caracteres')
    .pipe(z.email('Escribe un correo válido')),
  password: z
    .string({ error: 'La contraseña es obligatoria' })
    .min(10, 'La contraseña debe tener al menos 10 caracteres')
    .max(200, 'La contraseña admite máximo 200 caracteres')
    .refine((p) => new Set(p).size >= 5 && !/^\d+$/.test(p) && !/^(.{1,3})\1+$/.test(p), {
      message: 'Elige una contraseña menos predecible (mezcla letras, números o símbolos)',
    }),
  role: oneOf('El rol', SELF_REGISTER_ROLES),
  headline: optionalText('El titular', LIMITS.title),
  organization: optionalText('La organización', LIMITS.short),
  location: optionalText('La ubicación', LIMITS.short),
});

export const loginSchema = z.object({
  email: z
    .string({ error: 'El correo es obligatorio' })
    .trim()
    .toLowerCase()
    .min(1, 'El correo es obligatorio')
    .max(160),
  password: z.string({ error: 'La contraseña es obligatoria' }).min(1, 'La contraseña es obligatoria').max(200),
});

export const updateProfileSchema = z
  .object({
    headline: z.string().trim().max(LIMITS.title, `El titular admite máximo ${LIMITS.title} caracteres`).optional(),
    bio: z.string().trim().max(1000, 'La biografía admite máximo 1000 caracteres').optional(),
    skills: z
      .array(z.string().trim().min(1, 'Hay una habilidad vacía').max(40, 'Cada habilidad admite máximo 40 caracteres'))
      .max(12, 'Máximo 12 habilidades')
      .transform((l) => [...new Set(l)])
      .optional(),
    location: z.string().trim().max(LIMITS.short, `La ubicación admite máximo ${LIMITS.short} caracteres`).optional(),
    organization: z
      .string()
      .trim()
      .max(LIMITS.short, `La organización admite máximo ${LIMITS.short} caracteres`)
      .optional(),
    online: z.boolean({ error: 'online debe ser verdadero o falso' }).optional(),
  })
  .refine((o) => Object.values(o).some((v) => v !== undefined), 'No hay cambios para guardar');

// ---- Publicaciones ----

// ---- Fotos, videos y elementos gráficos de las publicaciones ----

export const MEDIA_LIMITS = {
  items: 8,
  /** Longitud máxima del data: URL de una imagen (≈ 2,2 MB de archivo; el cliente la comprime antes). */
  imageChars: 3_000_000,
  /** Longitud máxima del data: URL de un video subido (≈ 15 MB de archivo). */
  videoChars: 20_500_000,
  /** Longitud máxima del data: URL de un documento (≈ 10 MB de archivo). */
  fileChars: 14_000_000,
  /** Suma de todos los elementos de una publicación. */
  totalChars: 30_000_000,
};

/** Tipos de documento aceptados (PDF, Office, texto, CSV, ZIP y planos DWG/DXF). */
export const DOCUMENT_TYPES = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  zip: 'application/zip',
  dwg: 'application/acad',
  dxf: 'application/dxf',
};
const DOC_MIME_RE = Object.values(DOCUMENT_TYPES)
  .map((t) => t.replace(/[.+]/g, '\\$&'))
  .join('|');
const FILE_DATA_RE = new RegExp(`^data:(${DOC_MIME_RE});base64,[A-Za-z0-9+/=]+$`);
const FILE_EXT_RE = new RegExp(`\\.(${Object.keys(DOCUMENT_TYPES).join('|')})$`, 'i');
// Nombre visible del archivo: sin rutas ni caracteres de control.
// eslint-disable-next-line no-control-regex
const FILE_NAME_RE = /^[^\\/\x00-\x1f\x7f<>:"|?*]{1,120}$/;

const IMAGE_DATA_RE = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const VIDEO_DATA_RE = /^data:video\/(mp4|webm);base64,[A-Za-z0-9+/=]+$/;
const HTTPS_RE = /^https:\/\/[^\s"'<>]+$/;

const mediaSchema = z.discriminatedUnion(
  'kind',
  [
    z.object({
      kind: z.literal('image'),
      src: z
        .string()
        .max(MEDIA_LIMITS.imageChars, 'Una imagen es demasiado grande (máximo 2 MB)')
        .refine((s) => IMAGE_DATA_RE.test(s) || (s.length <= 1000 && HTTPS_RE.test(s)), {
          message: 'La imagen debe ser JPG, PNG, WebP o GIF',
        }),
      alt: optionalText('La descripción de la imagen', 200),
    }),
    z.object({
      kind: z.literal('video'),
      src: z
        .string()
        .max(MEDIA_LIMITS.videoChars, 'Un video es demasiado grande (máximo 15 MB)')
        .refine((s) => VIDEO_DATA_RE.test(s) || (s.length <= 1000 && HTTPS_RE.test(s)), {
          message: 'El video debe ser MP4 o WebM',
        }),
      alt: optionalText('La descripción del video', 200),
    }),
    z.object({
      kind: z.literal('file'),
      src: z
        .string()
        .max(MEDIA_LIMITS.fileChars, 'Un documento es demasiado grande (máximo 10 MB)')
        .refine((s) => FILE_DATA_RE.test(s), {
          message: 'El documento debe ser PDF, Word, Excel, PowerPoint, texto, CSV, ZIP, DWG o DXF',
        }),
      name: z
        .string()
        .trim()
        .regex(FILE_NAME_RE, 'El nombre del documento no es válido')
        .refine((n) => FILE_EXT_RE.test(n), { message: 'El tipo de documento no está permitido' }),
      size: z.number().int().min(0).max(11_000_000).optional(),
    }),
    z.object({
      kind: z.enum(['youtube', 'vimeo']),
      id: z.string().regex(/^[\w-]{6,20}$/, 'El enlace del video no es válido'),
    }),
  ],
  { error: 'Elemento multimedia no válido' },
);

const mediaList = () =>
  z
    .array(mediaSchema)
    .max(MEDIA_LIMITS.items, `Máximo ${MEDIA_LIMITS.items} fotos, videos o documentos por publicación`)
    .default([])
    .refine((items) => items.reduce((n, m) => n + (m.src?.length ?? 0), 0) <= MEDIA_LIMITS.totalChars, {
      message: 'Los archivos suman demasiado peso. Quita alguno e inténtalo de nuevo.',
    });

export const createPostSchema = z.object({
  category: optionalOneOf('La categoría', POST_CATEGORIES).default('noticia'),
  title: text('El título', LIMITS.title),
  body: text('El contenido', LIMITS.body),
  tags: tags(),
  media: mediaList(),
});

export const createCommentSchema = z.object({ text: text('El comentario', LIMITS.comment) });

// ---- Mensajes ----

export const createMessageSchema = z
  .object({
    text: text('El mensaje', LIMITS.message),
    channelId: optionalText('El canal', 80),
    toUserId: optionalText('El destinatario', 80),
    // Compatibilidad con el cliente anterior: se deduce toUserId del par.
    dmUserA: optionalText('dmUserA', 80),
    dmUserB: optionalText('dmUserB', 80),
  })
  .refine((o) => o.channelId || o.toUserId || (o.dmUserA && o.dmUserB), {
    message: 'Indica un canal (channelId) o un destinatario (toUserId)',
    path: ['channelId'],
  })
  .refine((o) => !(o.channelId && o.toUserId), {
    message: 'Envía channelId o toUserId, no ambos',
    path: ['channelId'],
  });

export const messagesQuerySchema = z.object({
  channelId: optionalText('El canal', 80),
  withUser: optionalText('El usuario', 80),
  dmUserA: optionalText('dmUserA', 80),
  dmUserB: optionalText('dmUserB', 80),
  after: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'after debe ser una fecha ISO 8601')
      .optional(),
  ),
  limit: positiveInt('limit', 500),
});

// ---- Empleos ----

/**
 * Fraude típico de empleo: pedir dinero al candidato (consignar, Nequi, Daviplata, «pago por
 * exámenes, curso, uniforme o inscripción»). Solo se revisa en vacantes (kind = 'empleo'):
 * en ofertas de servicios es normal mencionar medios de pago.
 */
export const JOB_SCAM_RE =
  /\b(consign\w*|nequi|daviplata|transfi[eé]r\w*|giro\b|pago anticipado|cuota de (inscripci[oó]n|afiliaci[oó]n)|(pag(ar|o|ue|a)|cancelar|costo|valor)\s+(de(l| la| los)?|por( el| la| los)?)\s+(ex[aá]men(es)?|curso|capacitaci[oó]n|uniforme|dotaci[oó]n|kit|inscripci[oó]n|carn[eé]t|p[oó]liza|papeler[ií]a|tr[aá]mite))/i;
export const JOB_SCAM_MESSAGE =
  'Por seguridad, una vacante no puede pedir dinero a los candidatos (consignaciones, Nequi, Daviplata o pagos por exámenes, cursos, dotación o inscripción). Si es un servicio que vendes, publícalo como «Oferta».';

export const createJobSchema = z
  .object({
    kind: oneOf('El tipo', JOB_KINDS),
    title: text('El título', LIMITS.title),
    company: optionalText('La empresa', LIMITS.short),
    description: text('La descripción', LIMITS.body),
    location: optionalText('La ubicación', LIMITS.short),
    modality: optionalOneOf('La modalidad', JOB_MODALITIES).default('presencial'),
    compensation: optionalText('La compensación', LIMITS.short),
    tags: tags(),
    deadline: isoDate('La fecha límite'),
  })
  .refine((j) => j.kind !== 'empleo' || !JOB_SCAM_RE.test([j.title, j.description, j.compensation ?? ''].join(' ')), {
    message: JOB_SCAM_MESSAGE,
    path: ['description'],
  });

// ---- Cursos ----

export const createCourseSchema = z.object({
  title: text('El título', LIMITS.title),
  category: optionalOneOf('La categoría', COURSE_CATEGORIES).default('otro'),
  description: text('La descripción', LIMITS.body),
  hours: positiveInt('Las horas', 2000).default(20),
  modality: optionalOneOf('La modalidad', COURSE_MODALITIES).default('virtual'),
  level: optionalOneOf('El nivel', LEVELS).default('básico'),
  price: optionalText('El precio', LIMITS.short).default('Por definir'),
  startDate: isoDate('La fecha de inicio'),
  certification: optionalText('La certificación', LIMITS.title).default('Constancia de asistencia'),
  capacity: positiveInt('El cupo', 10000).default(30),
});

// ---- Anuncios ----

export const createAdSchema = z.object({
  sponsor: optionalText('El patrocinador', LIMITS.short),
  kind: optionalOneOf('El tipo de anuncio', AD_KINDS).default('proveedor'),
  title: text('El título', LIMITS.title),
  body: text('El texto del anuncio', 500),
  cta: optionalText('El llamado a la acción', 40).default('Conocer más'),
  url: httpUrl,
  color: hexColor.default('#0284C7'),
});

// ---- Foros ----

export const forumThreadsQuerySchema = z.object({
  category: optionalOneOf('La categoría', FORUM_CATEGORIES),
  q: optionalText('La búsqueda', 100),
  sort: optionalOneOf('El orden', ['recent', 'top']).default('recent'),
  status: optionalOneOf('El estado', ['sin-respuesta', 'resueltas']),
});

/** Marca la respuesta que resolvió la duda del autor del hilo. */
export const solvedReplySchema = z.object({ replyId: id('La respuesta') });

export const createThreadSchema = z.object({
  category: oneOf('La categoría', FORUM_CATEGORIES),
  title: text('El título', LIMITS.title, 8),
  body: text('La descripción', LIMITS.body, 10),
  tags: tags(),
});

export const createReplySchema = z.object({ body: text('La respuesta', LIMITS.body) });

export const voteSchema = z.object({
  targetType: oneOf('El tipo de objetivo', ['thread', 'reply']),
  targetId: id('El objetivo'),
  value: z.union([z.literal(1), z.literal(-1), z.literal(0)], { error: 'El voto debe ser 1, -1 o 0' }),
});

// ---- Moderación y búsqueda ----

export const createReportSchema = z.object({
  targetType: oneOf('El tipo de contenido', REPORT_TARGETS),
  targetId: id('El contenido'),
  reason: text('El motivo', 500, 5),
});

export const searchQuerySchema = z.object({
  q: z
    .string({ error: 'Escribe al menos 2 caracteres para buscar' })
    .trim()
    .min(2, 'Escribe al menos 2 caracteres para buscar')
    .max(100, 'La búsqueda admite máximo 100 caracteres'),
});

// ---- Ayudante ----

/** Valida `input` con `schema`; lanza HttpError 400 con { error, fields } si falla. */
export function parse(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length ? issue.path.map(String).join('.') : '_';
    if (!(key in fields)) fields[key] = issue.message;
  }
  const first = result.error.issues[0];
  const message = first?.message ?? 'Revisa los datos enviados';
  throw new HttpError(400, message, fields);
}
