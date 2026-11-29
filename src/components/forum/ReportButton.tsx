import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Flag } from 'lucide-react';
import type { CreateReportPayload, Member, Report, ReportTargetType } from '../../types/community';
import { api, errorText, isAuthError } from '../api';
import { apiFieldErrors } from './forumShared';

interface ReportButtonProps {
  targetType: ReportTargetType;
  targetId: string;
  /** Qué se reporta, para la etiqueta: "esta pregunta", "esta respuesta". */
  subject: string;
  me: Member | null;
  onRequireAuth?: () => void;
  notify: (text: string) => void;
}

/** Botón "Reportar" con motivo (POST /api/reports). */
export default function ReportButton({ targetType, targetId, subject, me, onRequireAuth, notify }: ReportButtonProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const id = useId();

  function toggle() {
    if (!me) {
      onRequireAuth?.();
      return;
    }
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
    setSending(true);
    try {
      const payload: CreateReportPayload = { targetType, targetId, reason: text };
      await api.post<Report>('/api/reports', payload);
      setDone(true);
      setOpen(false);
      setReason('');
      notify('Gracias. La moderación revisará tu reporte.');
    } catch (err) {
      if (isAuthError(err)) onRequireAuth?.();
      setError(apiFieldErrors(err).reason ?? errorText(err));
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <span className="post-action" role="status">
        <Flag size={16} aria-hidden="true" />
        Reportado
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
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
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={sending}>
              {sending ? 'Enviando…' : 'Enviar reporte'}
            </button>
          </div>
        </form>
      )}
    </>
  );
}
