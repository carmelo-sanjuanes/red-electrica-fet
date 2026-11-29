import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { CreateThreadPayload, ForumCategory, ForumThread } from '../../types/community';
import { api, errorText, isAuthError, splitTags } from '../api';
import DictationButton from '../voice/DictationButton';
import { appendDictation } from '../../lib/voice/glossary';
import { FORUM_CATEGORY_LABEL, apiFieldErrors } from './forumShared';

interface NewThreadFormProps {
  categories: ForumCategory[];
  initialCategory?: ForumCategory;
  onCreated: (thread: ForumThread) => void;
  onCancel: () => void;
  onRequireAuth?: () => void;
}

type Field = 'category' | 'title' | 'body' | 'tags';

const TITLE_MAX = 140;
const BODY_MAX = 5000;

export default function NewThreadForm({
  categories,
  initialCategory,
  onCreated,
  onCancel,
  onRequireAuth,
}: NewThreadFormProps) {
  const id = useId();
  const [category, setCategory] = useState<ForumCategory | ''>(initialCategory ?? '');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tags, setTags] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // El botón «Hacer una pregunta» desaparece al abrir el formulario: el foco pasa a su primer campo
  // (la categoría, o el título si ya viene elegida) para no dejarlo en <body>.
  useEffect(() => {
    const first = initialCategory ? 'title' : 'category';
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function validate(): Partial<Record<Field, string>> {
    const e: Partial<Record<Field, string>> = {};
    if (!category) e.category = 'Elige la categoría de tu pregunta.';
    if (title.trim().length < 8) e.title = 'El título debe tener al menos 8 caracteres.';
    if (body.trim().length < 10) e.body = 'Describe tu pregunta en al menos 10 caracteres.';
    return e;
  }

  function focusFirstError(e: Partial<Record<Field, string>>) {
    const first = (['category', 'title', 'body', 'tags'] as Field[]).find((f) => e[f]);
    if (first) window.setTimeout(() => formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus(), 0);
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length > 0) {
      focusFirstError(e);
      return;
    }
    setSending(true);
    try {
      const payload: CreateThreadPayload = {
        category: category as ForumCategory,
        title: title.trim(),
        body: body.trim(),
        tags: splitTags(tags),
      };
      const thread = await api.post<ForumThread>('/api/forum/threads', payload);
      onCreated(thread);
    } catch (err) {
      if (isAuthError(err)) onRequireAuth?.();
      const fields = apiFieldErrors(err) as Partial<Record<Field, string>>;
      setErrors(fields);
      setFormError(errorText(err));
      focusFirstError(fields);
    } finally {
      setSending(false);
    }
  }

  const describe = (f: Field, hint?: string) =>
    [errors[f] ? `${id}-${f}-err` : '', hint ? `${id}-${f}-hint` : ''].filter(Boolean).join(' ') || undefined;
  const err = (f: Field) =>
    errors[f] ? (
      <span id={`${id}-${f}-err`} className="field-error">
        {errors[f]}
      </span>
    ) : null;

  return (
    <form
      ref={formRef}
      className="card stack"
      style={{ gap: 18 }}
      onSubmit={submit}
      noValidate
      aria-labelledby={`${id}-h`}
    >
      <h2 id={`${id}-h`} style={{ fontSize: 20 }}>
        Nueva pregunta técnica
      </h2>
      <p className="small soft">
        Escribe o dicta tu pregunta. Indica la norma y el numeral si aplica (por ejemplo, RETIE art. 15).
      </p>

      <div className="field">
        <label htmlFor={`${id}-category`} className="field-label">
          Categoría
        </label>
        <select
          id={`${id}-category`}
          name="category"
          className="select"
          value={category}
          onChange={(e) => setCategory(e.target.value as ForumCategory)}
          aria-invalid={errors.category ? true : undefined}
          aria-describedby={describe('category')}
        >
          <option value="">Elige una categoría</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {FORUM_CATEGORY_LABEL[c] ?? c}
            </option>
          ))}
        </select>
        {err('category')}
      </div>

      <div className="field">
        <label htmlFor={`${id}-title`} className="field-label">
          Título
        </label>
        <div className="field-with-voice">
          <input
            id={`${id}-title`}
            name="title"
            className="input"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={errors.title ? true : undefined}
            aria-describedby={describe('title', 'h')}
            placeholder="Ej.: ¿Qué valor de resistencia de puesta a tierra exige el RETIE?"
          />
          <DictationButton fieldLabel="el título" onText={(t) => setTitle((v) => appendDictation(v, t, TITLE_MAX))} />
        </div>
        <span id={`${id}-title-hint`} className="field-hint">
          Entre 8 y {TITLE_MAX} caracteres.
        </span>
        {err('title')}
      </div>

      <div className="field">
        <label htmlFor={`${id}-body`} className="field-label">
          Descripción
        </label>
        <div className="field-with-voice">
          <textarea
            id={`${id}-body`}
            name="body"
            className="textarea"
            rows={6}
            value={body}
            maxLength={BODY_MAX}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={errors.body ? true : undefined}
            aria-describedby={describe('body', 'h')}
            placeholder="Contexto, datos de la instalación (tensión, kVA, tipo de suelo…) y qué ya intentaste."
          />
          <DictationButton
            fieldLabel="la descripción"
            onText={(t) => setBody((v) => appendDictation(v, t, BODY_MAX))}
          />
        </div>
        <span id={`${id}-body-hint`} className="field-hint">
          Entre 10 y {BODY_MAX} caracteres. Al dictar, corregimos siglas como RETIE, kVA o SPT.
        </span>
        {err('body')}
      </div>

      <div className="field">
        <label htmlFor={`${id}-tags`} className="field-label">
          Etiquetas <span className="muted">(opcional)</span>
        </label>
        <input
          id={`${id}-tags`}
          name="tags"
          className="input"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          aria-invalid={errors.tags ? true : undefined}
          aria-describedby={describe('tags', 'h')}
          placeholder="Ej.: SPT, telurómetro, Huila"
        />
        <span id={`${id}-tags-hint`} className="field-hint">
          Sepáralas con comas. Máximo 8.
        </span>
        {err('tags')}
      </div>

      {formError && (
        <div className="error-banner" role="alert" style={{ marginBottom: 0 }}>
          {formError}
        </div>
      )}
      {!formError && Object.keys(errors).length > 0 && (
        <p className="field-error" role="alert">
          Revisa los campos marcados.
        </p>
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={sending}>
          {sending ? 'Publicando…' : 'Publicar pregunta'}
        </button>
      </div>
    </form>
  );
}
