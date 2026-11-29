import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.hasAttribute('inert') && !el.closest('[hidden]') && el.getAttribute('aria-hidden') !== 'true',
  );
}

interface Options {
  open: boolean;
  onClose: () => void;
  /** Elemento que recibe el foco al abrir (por defecto, el primer control del diálogo). */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Alternativa a initialFocus: selector CSS dentro del diálogo (p. ej. 'input'). */
  initialFocusSelector?: string;
}

/**
 * Comportamiento de diálogo modal (APG): foco atrapado con Tab / Mayús+Tab, Escape cierra,
 * bloqueo del scroll del fondo y devolución del foco al elemento que lo abrió.
 */
export function useModalDialog<T extends HTMLElement>({
  open,
  onClose,
  initialFocus,
  initialFocusSelector,
}: Options): RefObject<T | null> {
  const ref = useRef<T>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    if (!node) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const bySelector = initialFocusSelector ? node.querySelector<HTMLElement>(initialFocusSelector) : null;
    const target = initialFocus?.current ?? bySelector ?? focusableIn(node)[0] ?? node;
    target.focus();

    function onKeyDown(e: KeyboardEvent) {
      if (!node) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusableIn(node);
      if (items.length === 0) {
        e.preventDefault();
        node.focus();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !node.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !node.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    }

    // Si el foco escapa (clic en el fondo, lector de pantalla), vuelve al diálogo.
    function onFocusIn(e: FocusEvent) {
      if (node && e.target instanceof Node && !node.contains(e.target)) {
        (focusableIn(node)[0] ?? node).focus();
      }
    }

    node.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      node.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      document.body.style.overflow = previousOverflow;
      if (opener && opener.isConnected) opener.focus();
    };
    // initialFocus/initialFocusSelector solo importan al abrir: no se incluyen para no reabrir el efecto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return ref;
}
