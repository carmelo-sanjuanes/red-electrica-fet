import { useId, useState } from 'react';
import { Mic, MicOff, Square } from 'lucide-react';
import { useDictation } from '../../lib/voice/useDictation';
import '../../styles/features.css';

interface DictationButtonProps {
  /** Recibe el texto dictado (ya corregido). El campo debe agregarlo sin borrar lo escrito. */
  onText: (text: string) => void;
  /** Nombre del campo para la etiqueta accesible, p. ej. "el título". */
  fieldLabel?: string;
  disabled?: boolean;
  /** Muestra el estado en la misma línea (para barras compactas como el chat). */
  compact?: boolean;
  lang?: string;
}

const UNSUPPORTED =
  'Tu navegador no permite dictar por voz (por ejemplo, Firefox). Usa Chrome, Edge o Safari, o escribe el texto.';

export default function DictationButton({ onText, fieldLabel, disabled, compact, lang }: DictationButtonProps) {
  const d = useDictation({ onFinal: onText, lang });
  const [showHelp, setShowHelp] = useState(false);
  const statusId = useId();
  const listening = d.status === 'listening';
  const processing = d.status === 'processing';
  const suffix = fieldLabel ? ` ${fieldLabel}` : '';

  if (!d.supported) {
    return (
      <span className={`dictation${compact ? ' compact' : ''}`}>
        <button
          type="button"
          className="voice-btn"
          aria-disabled="true"
          aria-label={`Dictar por voz${suffix} (no disponible)`}
          aria-describedby={showHelp ? statusId : undefined}
          aria-expanded={showHelp}
          onClick={() => setShowHelp((v) => !v)}
        >
          <MicOff size={20} aria-hidden="true" />
        </button>
        {showHelp && (
          <span id={statusId} className="dictation-status" role="status">
            {UNSUPPORTED}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={`dictation${compact ? ' compact' : ''}`}>
      <button
        type="button"
        className={`voice-btn${listening ? ' recording' : ''}`}
        aria-pressed={listening}
        aria-label={`Dictar por voz${suffix}`}
        aria-describedby={statusId}
        title={listening ? 'Detener el dictado' : undefined}
        onClick={() => {
          if (processing || (disabled && !listening)) return;
          d.toggle();
        }}
        disabled={disabled && !processing && !listening}
        aria-disabled={processing || undefined}
      >
        {listening ? <Square size={18} aria-hidden="true" /> : <Mic size={20} aria-hidden="true" />}
      </button>
      <span id={statusId} className="dictation-status">
        {listening && (
          <span className="rec-indicator">
            <span className="rec-dot" aria-hidden="true" />
            Grabando… toca de nuevo para terminar (máx. 60 s)
          </span>
        )}
        {processing && <span>Procesando lo que dijiste…</span>}
        {listening && d.interim && (
          <span className="dictation-interim" aria-hidden="true">
            «{d.interim}»
          </span>
        )}
        {d.status === 'idle' && d.timedOut && <span>Se alcanzó el límite de 60 segundos.</span>}
        {d.error && (
          <span className="dictation-error" role="alert">
            {d.error}
          </span>
        )}
      </span>
      <span className="sr-only" aria-live="polite">
        {d.announcement}
      </span>
    </span>
  );
}
