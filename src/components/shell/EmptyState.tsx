import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export interface EmptyStateAction {
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
}

interface EmptyStateProps {
  /** Ícono decorativo (lucide). */
  icon: LucideIcon;
  /** Título breve: qué pasa. */
  title: string;
  /** Una o dos frases: por qué está vacío y qué se puede hacer. */
  children?: ReactNode;
  /** Acción principal (botón verde). */
  action?: EmptyStateAction;
  /** Acción secundaria opcional (botón de contorno). */
  secondaryAction?: EmptyStateAction;
  /** Nivel del título. Por defecto h2 (las vistas usan h1 en el encabezado). */
  headingLevel?: 2 | 3;
}

/**
 * Estado vacío reutilizable: ícono, título, texto y una llamada a la acción opcional.
 * Distingue la «pizarra en blanco» (invita a participar) del «sin resultados» (invita a quitar filtros)
 * según los textos que reciba.
 */
export default function EmptyState({
  icon: Icon,
  title,
  children,
  action,
  secondaryAction,
  headingLevel = 2,
}: EmptyStateProps) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const ActionIcon = action?.icon;
  const SecondaryIcon = secondaryAction?.icon;
  return (
    <div className="empty-state">
      <span className="empty-state-icon" aria-hidden="true">
        <Icon size={30} />
      </span>
      <Heading className="empty-state-title">{title}</Heading>
      {children && <p className="empty-state-text">{children}</p>}
      {(action || secondaryAction) && (
        <div className="empty-state-actions">
          {action && (
            <button type="button" className="btn btn-primary" onClick={action.onClick}>
              {ActionIcon && <ActionIcon size={18} aria-hidden="true" />}
              {action.label}
            </button>
          )}
          {secondaryAction && (
            <button type="button" className="btn btn-ghost" onClick={secondaryAction.onClick}>
              {SecondaryIcon && <SecondaryIcon size={18} aria-hidden="true" />}
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
