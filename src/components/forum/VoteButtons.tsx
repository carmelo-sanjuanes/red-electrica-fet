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
  onVote: (value: VoteValue) => void;
}

/** Votos ▲▼ con aria-pressed y conteo en la etiqueta ("Votar a favor, 12 votos"). */
export default function VoteButtons({ score, myVote, subject, own, busy, horizontal, onVote }: VoteButtonsProps) {
  const up = myVote === 1;
  const down = myVote === -1;
  const count = votesText(score);
  const ownNote = own ? ' (no puedes votar tu propio aporte)' : '';
  return (
    <div className={`vote-box${horizontal ? ' horizontal' : ''}`} role="group" aria-label={`Votos de ${subject}`}>
      <button
        type="button"
        className="vote-btn"
        aria-pressed={up}
        aria-label={`Votar a favor, ${count}${ownNote}`}
        disabled={own || busy}
        onClick={() => onVote(up ? 0 : 1)}
      >
        <ChevronUp size={22} aria-hidden="true" />
      </button>
      <span className="vote-count" aria-hidden="true">
        {score}
      </span>
      <button
        type="button"
        className="vote-btn"
        aria-pressed={down}
        aria-label={`Votar en contra, ${count}${ownNote}`}
        disabled={own || busy}
        onClick={() => onVote(down ? 0 : -1)}
      >
        <ChevronDown size={22} aria-hidden="true" />
      </button>
    </div>
  );
}
