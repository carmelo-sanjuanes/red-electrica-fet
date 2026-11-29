import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Flag } from 'lucide-react';
import type { CreateReportPayload, Member, Report, ReportTargetType } from '../../types/community';
import { api, errorText, isAuthError } from '../api';
import type { Notify } from '../api';
import { apiFieldErrors } from './forumShared';

interface ReportButtonProps {
  targetType: ReportTargetType;
  targetId: string;
  /** Qué se reporta, para la etiqueta: "esta pregunta", "esta respuesta". */
  subject: string;
  me: Member | null;
  onRequireAuth?: () => void;
  notify: Notify;
}

/** Botón "Reportar" con motivo (POST /api/reports). */
export default function ReportButton({ targetType, targetId, subject, me, onRequireAuth, notify }: ReportButtonProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const doneRef = useRef<HTMLSpanElement>(null);
  /** A dónde va el foco tras abrir, cancelar o enviar (el control pulsado desaparece). */
  const focusNext = useRef<'reason' | 'button' | 'done' | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    (target === 'reason' ? reasonRef : target === 'button' ? buttonRef : doneRef).current?.focus();
  }, [open, done]);

  function toggle() {
    if (!me) {
      onRequireAuth?.();
      return;
    }
    focusNext.current = open ? null : 'reason';
    setOpen((v) => !v);
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = reason.trim();
    if (text.length < 5) {
      setError('Cuéntanos el motivo en al menos 5 caracteres.');
      return;
    }
    if (sending) return;
    setSending(true);
    try {
      const payload: CreateReportPayload = { targetType, targetId, reason: text };
      await api.post<Report>('/api/reports', payload);
      focusNext.current = 'done';
      setDone(true);
      setOpen(false);
      setReason('');
      notify('Gracias. La moderación revisará tu reporte.', 'ok');
    } catch (err) {
      if (isAuthError(err)) onRequireAuth?.();
      setError(apiFieldErrors(err).reason ?? errorText(err));
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <span className="post-action" ref={doneRef} tabIndex={-1}>
        <Flag size={16} aria-hidden="true" />
        Reportado
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        ref={buttonRef}
        className="post-action"
        aria-expanded={me ? open : undefined}
        aria-controls={open ? `${id}-form` : undefined}
        onClick={toggle}
      >
        <Flag size={16} aria-hidden="true" />
        Reportar<span className="sr-only"> {subject}</span>
      </button>
      {open && (
        <form id={`${id}-form`} className="report-box" onSubmit={submit} noValidate>
          <label htmlFor={`${id}-reason`} className="field-label">
            ¿Por qué reportas {subject}?
          </label>
          <textarea
            id={`${id}-reason`}
            ref={reasonRef}
            className="textarea"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-err` : `${id}-hint`}
            placeholder="Ej.: información técnica peligrosa, spam, lenguaje ofensivo…"
          />
          {error ? (
            <span id={`${id}-err`} className="field-error" role="alert">
              {error}
            </span>
          ) : (
            <span id={`${id}-hint`} className="field-hint">
              Entre 5 y 500 caracteres. Solo la moderación lo verá.
            </span>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                focusNext.current = 'button';
                setOpen(false);
              }}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" aria-disabled={sending || undefined}>
              {sending ? 'Enviando…' : 'Enviar reporte'}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
