import { CircleCheck } from 'lucide-react';
import './forum-extra.css';

/**
 * Insignia «Resuelta»: quien preguntó marcó la respuesta que resolvió su duda.
 * Es distinta del sello «Respuesta Técnica Validada» (lo otorgan docentes). Icono + texto, nunca solo color.
 */
export default function SolvedBadge({ label = 'Resuelta' }: { label?: string }) {
  return (
    <span className="solved-badge">
      <CircleCheck size={16} aria-hidden="true" />
      {label}
    </span>
  );
}
