import { ChevronDown, ChevronUp } from 'lucide-react';
import type { VoteValue } from '../../types/community';
import { votesText } from './forumShared';

interface VoteButtonsProps {
  score: number;
  myVote: VoteValue | null;
  /** Qué se vota, para el lector de pantalla: "la pregunta", "la respuesta de Lucía". */
  subject: string;
  /** true si es contenido propio: no se puede votar. */
  own?: boolean;
  busy?: boolean;
  horizontal?: boolean;
  /** Clave estable para devolver el foco al mismo botón si la lista se vuelve a pintar. */
  focusKey?: string;
  onVote: (value: VoteValue) => void;
}

/**
 * Votos ▲▼ con aria-pressed y conteo en la etiqueta ("Votar a favor, 12 votos").
 * Mientras se guarda el voto se usa aria-disabled (no `disabled`): un botón deshabilitado pierde el foco.
 */
export default function VoteButtons({
  score,
  myVote,
  subject,
  own,
  busy,
  horizontal,
  focusKey,
  onVote,
}: VoteButtonsProps) {
  const up = myVote === 1;
  const down = myVote === -1;
  const count = votesText(score);
  const ownNote = own ? ' (no puedes votar tu propio aporte)' : '';
  return (
    <div className={`vote-box${horizontal ? ' horizontal' : ''}`} role="group" aria-label={`Votos de ${subject}`}>
      <button
        type="button"
        className="vote-btn"
        data-focus-key={focusKey ? `${focusKey}-up` : undefined}
        aria-pressed={up}
        aria-label={`Votar a favor, ${count}${ownNote}`}
        disabled={own}
        aria-disabled={busy || undefined}
        onClick={() => !busy && onVote(up ? 0 : 1)}
      >
        <ChevronUp size={22} aria-hidden="true" />
      </button>
      <span className="vote-count" aria-hidden="true">
        {score}
      </span>
      <button
        type="button"
        className="vote-btn"
        data-focus-key={focusKey ? `${focusKey}-down` : undefined}
        aria-pressed={down}
        aria-label={`Votar en contra, ${count}${ownNote}`}
        disabled={own}
        aria-disabled={busy || undefined}
        onClick={() => !busy && onVote(down ? 0 : -1)}
      >
        <ChevronDown size={22} aria-hidden="true" />
      </button>
    </div>
  );
}
