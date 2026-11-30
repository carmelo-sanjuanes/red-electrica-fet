import type { ReactNode, Ref } from 'react';
import { Info } from 'lucide-react';

interface NumberFieldProps {
  id: string;
  label: string;
  /** Unidad visible junto al campo y en la etiqueta («V», «A», «m»…). */
  unit?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  inputRef?: Ref<HTMLInputElement>;
}

/** Campo numérico accesible: etiqueta con unidad, pista y error enlazados por aria-describedby. */
export function NumberField({
  id,
  label,
  unit,
  value,
  onChange,
  error,
  hint,
  placeholder,
  inputRef,
}: NumberFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field tools-field">
      <label className="field-label" htmlFor={id}>
        {label}
        {unit && <span className="tools-unit-label"> ({unit})</span>}
      </label>
      {hint && (
        <span id={hintId} className="field-hint">
          {hint}
        </span>
      )}
      <div className="tools-input-wrap">
        <input
          ref={inputRef}
          id={id}
          className="input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
        />
        {unit && (
          <span className="tools-unit" aria-hidden="true">
            {unit}
          </span>
        )}
      </div>
      {error && (
        <span id={errorId} className="field-error">
          {error}
        </span>
      )}
    </div>
  );
}

interface ChoiceGroupProps<T extends string> {
  name: string;
  legend: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}

/** Grupo de opciones (radio) con fieldset y legend. */
export function ChoiceGroup<T extends string>({ name, legend, value, options, onChange }: ChoiceGroupProps<T>) {
  return (
    <fieldset className="tools-choice">
      <legend className="field-label">{legend}</legend>
      <div className="tools-choice-options">
        {options.map((o) => (
          <label key={o.value} className={`tools-choice-option${value === o.value ? ' is-checked' : ''}`}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Aviso fijo: los resultados son orientativos. */
export function OrientativeNote({ children }: { children?: ReactNode }) {
  return (
    <p className="tools-note">
      <Info size={16} aria-hidden="true" />
      <span>{children ?? 'Resultado orientativo.'} Verifica con la norma vigente y un profesional matriculado.</span>
    </p>
  );
}

export interface ResultRow {
  label: string;
  value: string;
  /** Resalta la fila principal. */
  main?: boolean;
}

/** Lista de resultados (término/valor). */
export function ResultList({ rows }: { rows: ResultRow[] }) {
  return (
    <dl className="tools-results">
      {rows.map((r) => (
        <div key={r.label} className={`tools-result-row${r.main ? ' is-main' : ''}`}>
          <dt>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Enfoca el primer campo con error tras un intento de cálculo fallido. */
export function focusFirstInvalid(form: HTMLFormElement | null): void {
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
