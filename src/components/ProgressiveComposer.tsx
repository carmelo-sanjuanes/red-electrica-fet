import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  HandCoins,
  Megaphone,
  Lock,
  Newspaper,
  Search,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  Ad,
  Course,
  CreateAdPayload,
  CreateCoursePayload,
  CreateJobPayload,
  CreatePostPayload,
  Job,
  Member,
  Post,
} from '../types/community';
import { ApiRequestError, api, errorText, isAuthError, longDate, splitTags } from './api';
import DictationButton from './voice/DictationButton';
import { appendDictation } from '../lib/voice/glossary';
import { useModalDialog } from './shell/useModalDialog';
import MediaPicker from './media/MediaPicker';
import { describeMedia, parseMediaAnswer } from './media/mediaUtils';
import '../styles/features.css';

export type ComposerKind = 'post' | 'empleo' | 'oferta' | 'demanda' | 'course' | 'ad';

export type Published =
  | { kind: 'post'; item: Post }
  | { kind: 'empleo' | 'oferta' | 'demanda'; item: Job }
  | { kind: 'course'; item: Course }
  | { kind: 'ad'; item: Ad };

interface ProgressiveComposerProps {
  open: boolean;
  initialKind?: ComposerKind;
  me: Member | null;
  onClose: () => void;
  onPublished: (result: Published) => void;
  /** Abre el diálogo de ingreso (sin sesión o ante un 401). */
  onRequireAuth?: () => void;
}

interface Option {
  value: string;
  label: string;
  sub?: string;
}

interface Question {
  key: string;
  question: string;
  hint?: string;
  type: 'text' | 'textarea' | 'choice' | 'number' | 'date' | 'url' | 'media';
  placeholder?: string;
  options?: Option[];
  optional?: boolean;
  /** Etiqueta corta para el resumen final */
  label: string;
}

const KINDS: { value: ComposerKind; label: string; sub: string; icon: LucideIcon }[] = [
  { value: 'post', label: 'Una noticia o novedad', sub: 'Anuncios, regulación, eventos', icon: Newspaper },
  { value: 'empleo', label: 'Una vacante de empleo', sub: 'Empleo o práctica', icon: Briefcase },
  { value: 'oferta', label: 'Algo que ofrezco', sub: 'Servicios o productos', icon: HandCoins },
  { value: 'demanda', label: 'Algo que necesito', sub: 'Busco proveedor o apoyo', icon: Search },
  { value: 'course', label: 'Un curso o formación', sub: 'Certificaciones y talleres', icon: BookOpen },
  { value: 'ad', label: 'Un anuncio de aliado', sub: 'Mi empresa o evento', icon: Megaphone },
];

const MODALITY_JOB: Option[] = [
  { value: 'presencial', label: 'Presencial' },
  { value: 'híbrido', label: 'Híbrido' },
  { value: 'remoto', label: 'Remoto' },
];

function jobFlow(kind: 'empleo' | 'oferta' | 'demanda'): Question[] {
  const copy = {
    empleo: {
      title: '¿Qué cargo estás buscando cubrir?',
      titlePh: 'Ej.: Ingeniero(a) electricista de diseño',
      company: '¿Qué empresa contrata?',
      desc: 'Cuéntanos sobre el cargo y lo que se requiere.',
      descHint: 'Funciones, experiencia, matrícula profesional o software que se pide.',
      comp: '¿Cuál es el salario o rango salarial?',
      compPh: 'Ej.: $4.500.000 – $5.500.000 COP',
      compLabel: 'Salario',
    },
    oferta: {
      title: '¿Qué ofreces?',
      titlePh: 'Ej.: Diseño y legalización RETIE de instalaciones',
      company: '¿A nombre de quién o de qué empresa lo ofreces?',
      desc: 'Describe tu servicio o producto.',
      descHint: 'Alcance, experiencia y lo que te diferencia.',
      comp: '¿Tiene un precio de referencia?',
      compPh: 'Ej.: Desde $800.000 COP',
      compLabel: 'Precio',
    },
    demanda: {
      title: '¿Qué necesitas?',
      titlePh: 'Ej.: Busco contratista para medición de puesta a tierra',
      company: '¿A nombre de quién o de qué empresa lo solicitas?',
      desc: 'Cuéntanos los detalles de lo que necesitas.',
      descHint: 'Alcance, plazos y cualquier requisito importante.',
      comp: '¿Tienes un presupuesto aproximado?',
      compPh: 'Ej.: Hasta $2.000.000 COP',
      compLabel: 'Presupuesto',
    },
  }[kind];
  return [
    { key: 'title', question: copy.title, type: 'text', placeholder: copy.titlePh, label: 'Título' },
    {
      key: 'company',
      question: copy.company,
      type: 'text',
      placeholder: 'Nombre de la empresa o tu nombre',
      label: 'Empresa',
    },
    { key: 'description', question: copy.desc, hint: copy.descHint, type: 'textarea', label: 'Descripción' },
    {
      key: 'location',
      question: '¿En qué ciudad o región?',
      type: 'text',
      placeholder: 'Ej.: Neiva, Huila',
      label: 'Ubicación',
    },
    { key: 'modality', question: '¿Cuál es la modalidad?', type: 'choice', options: MODALITY_JOB, label: 'Modalidad' },
    {
      key: 'compensation',
      question: copy.comp,
      type: 'text',
      placeholder: copy.compPh,
      optional: true,
      label: copy.compLabel,
    },
  ];
}

const FLOWS: Record<ComposerKind, Question[]> = {
  post: [
    {
      key: 'category',
      question: '¿De qué trata tu publicación?',
      type: 'choice',
      label: 'Tema',
      options: [
        { value: 'noticia', label: 'Noticia del sector' },
        { value: 'anuncio-fet', label: 'Anuncio de la comunidad', sub: 'Solo docentes o moderación' },
        { value: 'retie-creg', label: 'RETIE / CREG', sub: 'Regulación y normativa' },
        { value: 'renovables', label: 'Energías renovables' },
        { value: 'evento', label: 'Evento' },
      ],
    },
    {
      key: 'title',
      question: '¿Cuál es el titular?',
      type: 'text',
      placeholder: 'Un título claro y breve',
      label: 'Titular',
    },
    {
      key: 'body',
      question: 'Cuéntale a la comunidad.',
      hint: 'Escríbelo con tus palabras. Si compartes una noticia, incluye el enlace a la fuente.',
      type: 'textarea',
      label: 'Contenido',
    },
    {
      key: 'media',
      question: '¿Quieres agregar fotos, videos o documentos?',
      hint: 'Fotos, imágenes, gráficos o un video. La primera foto será la portada.',
      type: 'media',
      optional: true,
      label: 'Fotos, videos y documentos',
    },
    {
      key: 'tags',
      question: '¿Quieres agregar etiquetas?',
      hint: 'Sepáralas con comas. Ayudan a encontrar tu publicación.',
      type: 'text',
      placeholder: 'Ej.: RETIE, solar, Huila',
      optional: true,
      label: 'Etiquetas',
    },
  ],
  empleo: jobFlow('empleo'),
  oferta: jobFlow('oferta'),
  demanda: jobFlow('demanda'),
  course: [
    {
      key: 'title',
      question: '¿Cómo se llama el curso?',
      type: 'text',
      placeholder: 'Ej.: Diseño de sistemas fotovoltaicos',
      label: 'Curso',
    },
    {
      key: 'category',
      question: '¿En qué área se enmarca?',
      type: 'choice',
      label: 'Área',
      options: [
        { value: 'retie', label: 'RETIE' },
        { value: 'ntc-2050', label: 'NTC 2050' },
        { value: 'fotovoltaica', label: 'Fotovoltaica' },
        { value: 'autocad-electrical', label: 'AutoCAD Electrical' },
        { value: 'plc-scada', label: 'PLC / SCADA' },
        { value: 'otro', label: 'Otra área' },
      ],
    },
    { key: 'description', question: '¿Qué aprenderán los participantes?', type: 'textarea', label: 'Contenido' },
    {
      key: 'modality',
      question: '¿Cómo se dictará?',
      type: 'choice',
      label: 'Modalidad',
      options: [
        { value: 'virtual', label: 'Virtual' },
        { value: 'presencial', label: 'Presencial' },
        { value: 'híbrido', label: 'Híbrido' },
      ],
    },
    {
      key: 'level',
      question: '¿Para qué nivel es?',
      type: 'choice',
      label: 'Nivel',
      options: [
        { value: 'básico', label: 'Básico' },
        { value: 'intermedio', label: 'Intermedio' },
        { value: 'avanzado', label: 'Avanzado' },
      ],
    },
    { key: 'hours', question: '¿Cuántas horas dura?', type: 'number', placeholder: 'Ej.: 40', label: 'Duración' },
    { key: 'startDate', question: '¿Cuándo inicia?', type: 'date', optional: true, label: 'Inicio' },
    {
      key: 'price',
      question: '¿Cuál es el valor?',
      type: 'text',
      placeholder: 'Ej.: $350.000 COP o Gratuito',
      label: 'Valor',
    },
    { key: 'capacity', question: '¿Cuántos cupos hay?', type: 'number', placeholder: 'Ej.: 30', label: 'Cupos' },
    {
      key: 'certification',
      question: '¿Qué certificado reciben al terminar?',
      type: 'text',
      placeholder: 'Ej.: Certificado de asistencia (40 h)',
      optional: true,
      label: 'Certificado',
    },
  ],
  ad: [
    {
      key: 'sponsor',
      question: '¿Qué empresa o marca anuncia?',
      type: 'text',
      placeholder: 'Nombre de la empresa',
      label: 'Anunciante',
    },
    {
      key: 'kind',
      question: '¿Qué vas a dar a conocer?',
      type: 'choice',
      label: 'Tipo',
      options: [
        { value: 'proveedor', label: 'Productos o suministros' },
        { value: 'software', label: 'Software o herramientas' },
        { value: 'evento', label: 'Un evento' },
      ],
    },
    {
      key: 'title',
      question: '¿Cuál es el mensaje principal?',
      type: 'text',
      placeholder: 'Una frase clara y sobria',
      label: 'Mensaje',
    },
    { key: 'body', question: 'Amplía en pocas líneas.', type: 'textarea', label: 'Detalle' },
    {
      key: 'cta',
      question: '¿Qué acción invitas a tomar?',
      type: 'text',
      placeholder: 'Ej.: Pedir cotización',
      optional: true,
      label: 'Invitación',
    },
    {
      key: 'url',
      question: '¿A qué enlace deben ir?',
      type: 'url',
      placeholder: 'https://',
      optional: true,
      label: 'Enlace',
    },
  ],
};

/** En la demo de GitHub Pages todo se guarda solo en el navegador: no decir que otros ya lo ven. */
const IS_DEMO = import.meta.env.VITE_DEMO === '1';
const DEMO_SUCCESS_COPY = 'Esta versión de prueba guarda todo solo en este navegador: por ahora nadie más puede verlo.';

const SUCCESS_COPY: Record<ComposerKind, string> = {
  post: 'Tu publicación ya está en Noticias.',
  empleo: 'Tu vacante ya está visible en Empleos.',
  oferta: 'Tu oferta ya está visible para la comunidad.',
  demanda: 'Tu necesidad ya está visible para la comunidad.',
  course: 'Tu curso ya está disponible en Formación.',
  ad: 'Tu anuncio ya aparece entre los aliados.',
};

type Phase = 'choose' | 'ask' | 'confirm' | 'sending' | 'done';

function displayValue(q: Question, value: string): string {
  if (!value) return 'Sin especificar';
  if (q.type === 'choice') return q.options?.find((o) => o.value === value)?.label ?? value;
  if (q.type === 'date') return longDate(value);
  if (q.type === 'media') return describeMedia(parseMediaAnswer(value));
  if (q.key === 'hours') return `${value} horas`;
  return value;
}

// El servidor toma el autor de la sesión: nunca se envían authorId/postedBy/instructorId/sponsorMemberId.
function buildRequest(kind: ComposerKind, a: Record<string, string>): { path: string; body: unknown } {
  const v = (k: string) => (a[k] ?? '').trim();
  switch (kind) {
    case 'post': {
      const body: CreatePostPayload = {
        category: (v('category') || 'noticia') as CreatePostPayload['category'],
        title: v('title'),
        body: v('body'),
        tags: splitTags(v('tags')),
        media: parseMediaAnswer(a.media),
      };
      return { path: '/api/posts', body };
    }
    case 'empleo':
    case 'oferta':
    case 'demanda': {
      const body: CreateJobPayload = {
        kind,
        title: v('title'),
        company: v('company') || undefined,
        description: v('description'),
        location: v('location') || undefined,
        modality: (v('modality') || undefined) as CreateJobPayload['modality'],
        compensation: v('compensation') || undefined,
      };
      return { path: '/api/jobs', body };
    }
    case 'course': {
      const body: CreateCoursePayload = {
        title: v('title'),
        category: (v('category') || 'otro') as CreateCoursePayload['category'],
        description: v('description'),
        hours: Number(v('hours')) || undefined,
        modality: (v('modality') || undefined) as CreateCoursePayload['modality'],
        level: (v('level') || undefined) as CreateCoursePayload['level'],
        price: v('price') || undefined,
        startDate: v('startDate') || undefined,
        certification: v('certification') || undefined,
        capacity: Number(v('capacity')) || undefined,
      };
      return { path: '/api/courses', body };
    }
    case 'ad': {
      const body: CreateAdPayload = {
        sponsor: v('sponsor') || undefined,
        kind: (v('kind') || undefined) as CreateAdPayload['kind'],
        title: v('title'),
        body: v('body'),
        cta: v('cta') || undefined,
        url: v('url') || undefined,
      };
      return { path: '/api/ads', body };
    }
  }
}

// ---- Permisos por rol (el servidor vuelve a comprobarlos) ----

/** Anuncios: rol empresa o moderación. Cursos: docente, empresa o moderación. */
export function canCompose(kind: ComposerKind, me: Member | null): boolean {
  const verifiedCompany = !!me && me.role === 'empresa' && me.isVerified;
  if (kind === 'ad') return !!me && (verifiedCompany || me.isModerator);
  if (kind === 'course') return !!me && (me.role === 'docente' || verifiedCompany || me.isModerator);
  return true;
}

/** "Anuncio de la comunidad" solo lo publican docentes o la moderación (el servidor también lo exige). */
function visibleQuestion(q: Question, me: Member | null): Question {
  if (q.key !== 'category' || !q.options) return q;
  const canAnnounce = !!me && (me.role === 'docente' || me.isModerator);
  return canAnnounce ? q : { ...q, options: q.options.filter((o) => o.value !== 'anuncio-fet') };
}

const DENIED_COPY: Partial<Record<ComposerKind, string>> = {
  ad: 'Los anuncios de aliados los publican las empresas verificadas por la moderación de la comunidad.',
  course: 'Los cursos los publican docentes, empresas aliadas verificadas o la moderación de la comunidad.',
};

function maxLengthFor(kind: ComposerKind, q: Question): number | undefined {
  if (q.type === 'number' || q.type === 'date' || q.type === 'choice' || q.type === 'media') return undefined;
  if (q.type === 'textarea') return kind === 'ad' ? 500 : 5000;
  if (q.key === 'title') return 140;
  if (q.key === 'cta') return 40;
  if (q.type === 'url') return 500;
  if (q.key === 'tags') return 300;
  return 120;
}

const DICTATION_KEYS = new Set(['title', 'body', 'description']);

// ---- Una pregunta (se monta de nuevo en cada cambio de pregunta: su borrador empieza limpio) ----

interface QuestionStageProps {
  kind: ComposerKind;
  question: Question;
  initialValue: string;
  selected?: string;
  serverError?: string;
  onAnswer: (value: string) => void;
}

function QuestionStage({ kind, question, initialValue, selected, serverError, onAnswer }: QuestionStageProps) {
  const [draft, setDraft] = useState(initialValue);
  const [nudge, setNudge] = useState<string | null>(null);
  const fieldRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const stageRef = useRef<HTMLFormElement>(null);
  const errId = useId();
  const hintId = useId();
  const max = maxLengthFor(kind, question);
  // El error del servidor se muestra hasta que la persona cambia el valor.
  const message = nudge ?? (draft === initialValue ? serverError : undefined) ?? null;

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (fieldRef.current) fieldRef.current.focus();
      else stageRef.current?.querySelector<HTMLElement>('.choice, .media-picker button')?.focus();
    }, 60);
    return () => window.clearTimeout(t);
  }, []);

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const value = draft.trim();
    if (!value && !question.optional) {
      setNudge('Cuéntanos esto para continuar.');
      return;
    }
    if (value && question.type === 'number' && !(Number(value) > 0)) {
      setNudge('Escribe un número mayor que cero.');
      return;
    }
    if (value && question.type === 'url' && !/^https?:\/\/\S+\.\S+/i.test(value)) {
      setNudge('El enlace debe empezar por https:// o http://');
      return;
    }
    onAnswer(value);
  }

  function onFieldKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submit();
    }
  }

  const describedBy = [message ? errId : '', question.hint ? hintId : ''].filter(Boolean).join(' ') || undefined;
  const fieldProps = {
    ref: fieldRef,
    'aria-labelledby': 'composer-q',
    'aria-describedby': describedBy,
    'aria-invalid': message ? true : undefined,
    value: draft,
    maxLength: max,
  } as const;

  return (
    <form className="composer-stage" ref={stageRef} onSubmit={submit} noValidate>
      <h2 id="composer-q" className="composer-question">
        {question.question}
      </h2>
      {question.hint && (
        <p className="composer-hint" id={hintId}>
          {question.hint}
        </p>
      )}

      {question.type === 'media' ? (
        <>
          <MediaPicker
            value={parseMediaAnswer(draft)}
            onChange={(items) => setDraft(items.length ? JSON.stringify(items) : '')}
          />
          {serverError && draft === initialValue && (
            <p className="field-error" role="alert">
              {serverError}
            </p>
          )}
          <div className="composer-foot">
            <button type="submit" className="btn btn-primary">
              Continuar
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </>
      ) : question.type === 'choice' ? (
        <div className="composer-choices" role="group" aria-labelledby="composer-q">
          {question.options?.map((o) => (
            <button
              key={o.value}
              type="button"
              className="choice"
              aria-pressed={selected === o.value}
              style={
                selected === o.value ? { borderColor: 'var(--blue)', background: 'var(--blue-softer)' } : undefined
              }
              onClick={() => onAnswer(o.value)}
            >
              <span>
                <span className="choice-label" style={{ display: 'block' }}>
                  {o.label}
                </span>
                {o.sub && (
                  <span className="choice-sub" style={{ display: 'block' }}>
                    {o.sub}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="field-with-voice">
            {question.type === 'textarea' ? (
              <textarea
                {...fieldProps}
                className="textarea"
                rows={5}
                placeholder={question.placeholder ?? 'Escribe o dicta aquí…'}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setNudge(null);
                }}
                onKeyDown={onFieldKey}
              />
            ) : (
              <input
                {...fieldProps}
                className="input"
                type={
                  question.type === 'number'
                    ? 'number'
                    : question.type === 'date'
                      ? 'date'
                      : question.type === 'url'
                        ? 'url'
                        : 'text'
                }
                inputMode={question.type === 'number' ? 'numeric' : undefined}
                min={question.type === 'number' ? 1 : undefined}
                placeholder={question.placeholder}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setNudge(null);
                }}
              />
            )}
            {DICTATION_KEYS.has(question.key) && (
              <DictationButton
                fieldLabel={`la respuesta: ${question.label}`}
                onText={(t) => setDraft((d) => appendDictation(d, t, max))}
              />
            )}
          </div>
          {message && (
            <p id={errId} className="field-error" role="alert" style={{ textAlign: 'center', marginTop: -8 }}>
              {message}
            </p>
          )}
          <div className="composer-foot">
            <button type="submit" className="btn btn-primary">
              Continuar
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        </>
      )}

      {question.optional && (
        <div className="composer-skip">
          <button type="button" className="btn btn-text btn-sm" onClick={() => onAnswer('')}>
            Prefiero omitirlo
          </button>
        </div>
      )}
    </form>
  );
}

// ---- Diálogo ----

function ComposerDialog({
  initialKind,
  me,
  onClose,
  onPublished,
  onRequireAuth,
}: Omit<ProgressiveComposerProps, 'open'>) {
  const startDenied = !!initialKind && !canCompose(initialKind, me);
  const [kind, setKind] = useState<ComposerKind | null>(initialKind ?? null);
  const [phase, setPhase] = useState<Phase | 'denied'>(startDenied ? 'denied' : initialKind ? 'ask' : 'choose');
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [returnToConfirm, setReturnToConfirm] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  const sending = phase === 'sending';
  const dialogRef = useModalDialog<HTMLDivElement>({ open: true, onClose: sending ? () => undefined : onClose });

  const kinds = KINDS.filter((k) => canCompose(k.value, me));
  const flow = kind ? FLOWS[kind] : [];
  const question = phase === 'ask' ? flow[index] : undefined;

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // Clic en el fondo: cierra (excepto mientras se publica).
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const onDown = (e: MouseEvent) => {
      if (e.target === overlay && !sending) onClose();
    };
    overlay.addEventListener('mousedown', onDown);
    return () => overlay.removeEventListener('mousedown', onDown);
  }, [sending, onClose]);

  // Foco al primer control en las etapas sin campo.
  useEffect(() => {
    if (phase !== 'choose' && phase !== 'confirm' && phase !== 'denied') return undefined;
    const t = window.setTimeout(() => {
      dialogRef.current?.querySelector<HTMLElement>('.choice, .btn-primary')?.focus();
    }, 60);
    return () => window.clearTimeout(t);
  }, [phase, dialogRef]);

  function advance(value: string) {
    if (!question) return;
    setAnswers((prev) => ({ ...prev, [question.key]: value }));
    if (value !== (answers[question.key] ?? '')) {
      setFieldErrors(({ [question.key]: _drop, ...rest }) => rest);
    }
    if (returnToConfirm || index >= flow.length - 1) {
      setReturnToConfirm(false);
      setPhase('confirm');
    } else {
      setIndex(index + 1);
    }
  }

  function chooseKind(k: ComposerKind) {
    setKind(k);
    setAnswers({});
    setFieldErrors({});
    setIndex(0);
    setPhase('ask');
  }

  function goBack() {
    setError(null);
    if (phase === 'confirm') {
      setIndex(flow.length - 1);
      setPhase('ask');
    } else if (phase === 'ask') {
      if (returnToConfirm) {
        setReturnToConfirm(false);
        setPhase('confirm');
      } else if (index > 0) {
        setIndex(index - 1);
      } else if (!initialKind) {
        setPhase('choose');
      }
    }
  }

  function editField(i: number) {
    setIndex(i);
    setReturnToConfirm(true);
    setPhase('ask');
  }

  async function publish() {
    if (!kind) return;
    if (!me) {
      onRequireAuth?.();
      return;
    }
    setError(null);
    setFieldErrors({});
    setPhase('sending');
    try {
      const { path, body } = buildRequest(kind, answers);
      const item = await api.post<unknown>(path, body);
      setPhase('done');
      onPublished({ kind, item } as Published);
      closeTimer.current = window.setTimeout(onClose, 1800);
    } catch (err) {
      if (isAuthError(err)) onRequireAuth?.();
      setError(errorText(err));
      if (err instanceof ApiRequestError && err.fields) setFieldErrors(err.fields);
      setPhase('confirm');
    }
  }

  const canGoBack = (phase === 'ask' && (index > 0 || !initialKind || returnToConfirm)) || phase === 'confirm';

  return (
    <div className="overlay" ref={overlayRef}>
      <div
        className="composer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="composer-q"
        ref={dialogRef}
        tabIndex={-1}
      >
        {canGoBack && (
          <button
            type="button"
            className="icon-btn plain composer-back"
            onClick={goBack}
            aria-label="Volver a la pregunta anterior"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          className="icon-btn plain composer-close"
          onClick={onClose}
          aria-label="Cerrar"
          disabled={sending}
        >
          <X size={20} aria-hidden="true" />
        </button>

        {phase === 'denied' && initialKind && (
          <div className="composer-stage" key="denied">
            <span className="success-mark" style={{ background: 'var(--surface-2)', color: 'var(--navy)' }}>
              <Lock size={32} aria-hidden="true" />
            </span>
            <h2 id="composer-q" className="composer-question">
              {me ? 'Esta publicación requiere otro tipo de cuenta' : 'Ingresa para publicar'}
            </h2>
            <p className="composer-hint">{DENIED_COPY[initialKind]}</p>
            <div className="composer-foot">
              {!me && onRequireAuth ? (
                <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
                  Ingresar
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setKind(null);
                    setPhase('choose');
                  }}
                >
                  Ver qué puedo publicar
                </button>
              )}
            </div>
          </div>
        )}

        {phase === 'choose' && (
          <div className="composer-stage" key="choose">
            <h2 id="composer-q" className="composer-question">
              ¿Qué quieres compartir hoy?
            </h2>
            <div className="composer-choices">
              {kinds.map((k) => {
                const Icon = k.icon;
                return (
                  <button key={k.value} type="button" className="choice" onClick={() => chooseKind(k.value)}>
                    <span className="choice-icon" aria-hidden="true">
                      <Icon size={20} />
                    </span>
                    <span>
                      <span className="choice-label" style={{ display: 'block' }}>
                        {k.label}
                      </span>
                      <span className="choice-sub" style={{ display: 'block' }}>
                        {k.sub}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {question && kind && (
          <QuestionStage
            key={`${kind}-${question.key}`}
            kind={kind}
            question={visibleQuestion(question, me)}
            initialValue={answers[question.key] ?? ''}
            selected={answers[question.key]}
            serverError={fieldErrors[question.key]}
            onAnswer={advance}
          />
        )}

        {(phase === 'confirm' || phase === 'sending') && kind && (
          <div className="composer-stage" key="confirm">
            <h2 id="composer-q" className="composer-question">
              ¿Publicar ahora?
            </h2>
            <p className="composer-hint">Así lo verá la comunidad. Toca cualquier dato si quieres cambiarlo.</p>
            <dl className="summary">
              {flow.map((q, i) => {
                const fe = fieldErrors[q.key];
                return (
                  <div key={q.key} className="summary-row">
                    <dt>{q.label}</dt>
                    <dd>
                      <button
                        type="button"
                        onClick={() => editField(i)}
                        disabled={sending}
                        aria-describedby={fe ? `composer-err-${q.key}` : undefined}
                        style={{
                          all: 'unset',
                          cursor: 'pointer',
                          color: answers[q.key] ? 'var(--navy)' : 'var(--text-muted)',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                        }}
                        aria-label={`${fe ? 'Revisar' : 'Cambiar'} ${q.label}: ${displayValue(q, answers[q.key] ?? '')}`}
                      >
                        {displayValue(q, answers[q.key] ?? '')}
                      </button>
                      {fe && (
                        <span id={`composer-err-${q.key}`} className="field-error">
                          {fe}
                        </span>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
            {error && (
              <div className="error-banner" role="alert" style={{ marginBottom: 0 }}>
                {error}
              </div>
            )}
            <div className="composer-foot">
              <button type="button" className="btn btn-ghost" onClick={() => editField(0)} disabled={sending}>
                Deseo ajustar algo
              </button>
              {me ? (
                <button type="button" className="btn btn-primary" onClick={() => void publish()} disabled={sending}>
                  {sending ? 'Publicando…' : 'Sí, publicar'}
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => onRequireAuth?.()}>
                  Ingresar para publicar
                </button>
              )}
            </div>
          </div>
        )}

        {phase === 'done' && kind && (
          <div className="composer-stage composer-success" key="done" role="status">
            <span className="success-mark">
              <CheckCircle2 size={38} aria-hidden="true" />
            </span>
            <h2 id="composer-q" className="composer-question">
              {IS_DEMO ? '¡Listo, quedó guardado!' : '¡Listo, ya está publicado!'}
            </h2>
            <p className="composer-hint" style={{ marginTop: -6 }}>
              {IS_DEMO ? DEMO_SUCCESS_COPY : SUCCESS_COPY[kind]}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Asistente de publicación paso a paso. Cada apertura monta un diálogo nuevo (estado limpio),
 * sin reiniciar estado dentro de efectos.
 */
export default function ProgressiveComposer({ open, ...rest }: ProgressiveComposerProps) {
  if (!open) return null;
  return <ComposerDialog {...rest} />;
}
