import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ChevronDown, LogIn, LogOut, Settings2, UserRound } from 'lucide-react';
import type { Member } from '../../types/community';
import Avatar from '../Avatar';
import { ROLE_LABEL } from '../api';

export interface AccountActions {
  onLogin: () => void;
  onProfile: () => void;
  onPreferences: () => void;
  onLogout: () => void;
}

interface AccountMenuProps extends AccountActions {
  me: Member | null;
  /** 'full': avatar + nombre (barra lateral). 'compact': solo avatar (barra superior móvil). */
  variant?: 'full' | 'compact';
  /** Hacia dónde se despliega el menú. */
  placement?: 'up' | 'down';
  /** Mientras se comprueba la sesión no se muestra "Ingresar" para evitar parpadeos. */
  checking?: boolean;
}

/** Botón de menú de cuenta (patrón APG "menu button"): flechas, Inicio/Fin, Escape y Tab. */
export default function AccountMenu({
  me,
  variant = 'full',
  placement = 'up',
  checking = false,
  onLogin,
  onProfile,
  onPreferences,
  onLogout,
}: AccountMenuProps) {
  const uid = useId().replace(/[^\w-]/g, '');
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      if (wrapRef.current && e.target instanceof Node && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  if (!me) {
    if (checking) return <div className="account-placeholder" aria-hidden="true" />;
    return (
      <button
        type="button"
        className={variant === 'compact' ? 'btn btn-primary btn-compact' : 'btn btn-primary btn-block'}
        onClick={onLogin}
      >
        <LogIn size={18} aria-hidden="true" />
        <span className="btn-compact-label">Ingresar</span>
      </button>
    );
  }

  const items: { label: string; icon: typeof UserRound; run: () => void }[] = [
    { label: 'Mi perfil', icon: UserRound, run: onProfile },
    { label: 'Preferencias de accesibilidad', icon: Settings2, run: onPreferences },
    { label: 'Cerrar sesión', icon: LogOut, run: onLogout },
  ];

  function openMenu(index: number) {
    setFocusIndex(index);
    setOpen(true);
  }

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function onButtonKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMenu(0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu(items.length - 1);
    }
  }

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const n = items.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setFocusIndex((i) => (i + 1) % n);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setFocusIndex((i) => (i - 1 + n) % n);
        break;
      case 'Home':
        e.preventDefault();
        setFocusIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setFocusIndex(n - 1);
        break;
      case 'Escape':
        e.preventDefault();
        e.stopPropagation();
        close();
        break;
      case 'Tab':
        close(false);
        break;
    }
  }

  function choose(run: () => void) {
    // El foco vuelve primero al botón: así el diálogo que se abre sabe a dónde devolverlo.
    close();
    run();
  }

  const menuId = `${uid}-menu`;
  return (
    <div ref={wrapRef} className={`account-menu ${variant} ${placement}`}>
      <button
        ref={buttonRef}
        type="button"
        className={variant === 'compact' ? 'account-button compact' : 'account-button'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close() : openMenu(0))}
        onKeyDown={onButtonKey}
      >
        <Avatar member={me} size={variant === 'compact' ? 'sm' : 'md'} showPresence={variant === 'full'} />
        {variant === 'full' ? (
          <span className="account-text">
            <span className="me-name">{me.name}</span>
            <span className="me-role">{ROLE_LABEL[me.role]}</span>
          </span>
        ) : (
          <span className="sr-only">{me.name}</span>
        )}
        <span className="sr-only">: menú de cuenta</span>
        <ChevronDown size={16} aria-hidden="true" className="account-chevron" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label={`Cuenta de ${me.name}`}
          className="account-popup"
          onKeyDown={onMenuKey}
        >
          {items.map((item, i) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                type="button"
                role="menuitem"
                tabIndex={i === focusIndex ? 0 : -1}
                className="account-item"
                onClick={() => choose(item.run)}
              >
                <Icon size={18} aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
