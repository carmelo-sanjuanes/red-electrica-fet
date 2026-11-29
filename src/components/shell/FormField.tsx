import { useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  /** Campo de contraseña con botón "Mostrar / Ocultar". */
  password?: boolean;
  inputRef?: (el: HTMLInputElement | null) => void;
}

/** Campo de texto con etiqueta visible, ayuda y error asociados (aria-describedby + aria-invalid). */
export function TextField({ id, label, hint, error, password, inputRef, required, ...rest }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  const input = (
    <input
      {...rest}
      id={id}
      ref={inputRef}
      className="input"
      type={password ? (visible ? 'text' : 'password') : (rest.type ?? 'text')}
      required={required}
      aria-required={required || undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      aria-errormessage={errorId}
    />
  );
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
        {required ? (
          <span className="field-req" aria-hidden="true">
            {' '}
            *
          </span>
        ) : (
          <span className="field-opt"> (opcional)</span>
        )}
      </label>
      {password ? (
        <div className="pw-wrap">
          {input}
          <button
            type="button"
            className="icon-btn pw-toggle"
            aria-pressed={visible}
            aria-controls={id}
            title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            onClick={() => setVisible((v) => !v)}
          >
            {visible ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
            <span className="sr-only">Mostrar contraseña</span>
          </button>
        </div>
      ) : (
        input
      )}
      {hint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field-error">
          <span aria-hidden="true">⚠ </span>
          {error}
        </p>
      )}
    </div>
  );
}

export function fieldErrorProps(id: string, error?: string) {
  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : undefined,
    'aria-errormessage': error ? `${id}-error` : undefined,
  } as const;
}

export function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="field-error">
      <span aria-hidden="true">⚠ </span>
      {error}
    </p>
  );
}
