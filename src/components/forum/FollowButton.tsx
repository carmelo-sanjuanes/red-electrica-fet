import { Bell, BellRing } from 'lucide-react';
import './forum-extra.css';

interface FollowButtonProps {
  /** true si la persona sigue el hilo; null sin sesión. */
  following: boolean | null;
  busy?: boolean;
  onToggle: () => void;
}

/**
 * «Seguir hilo» como botón conmutador: el nombre no cambia y el estado lo anuncia aria-pressed
 * (evita «Dejar de seguir, presionado»). Visualmente cambian el icono, el borde y el grosor, no solo el color.
 * Mientras se guarda se usa aria-disabled (no `disabled`) para no perder el foco.
 */
export default function FollowButton({ following, busy, onToggle }: FollowButtonProps) {
  const on = following === true;
  return (
    <button
      type="button"
      className={`btn btn-sm follow-btn ${on ? 'btn-soft' : 'btn-ghost'}`}
      aria-pressed={on}
      aria-disabled={busy || undefined}
      data-focus-key="follow-thread"
      onClick={() => {
        if (!busy) onToggle();
      }}
    >
      {on ? <BellRing size={16} aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />}
      Seguir hilo
    </button>
  );
}
