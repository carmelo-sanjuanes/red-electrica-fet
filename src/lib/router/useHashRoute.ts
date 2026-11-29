import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { parseHash, sameRoute, toHash } from './routes';
import type { Route } from './routes';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
    window.removeEventListener('popstate', onChange);
  };
}

const getHash = () => window.location.hash;
const getServerHash = () => '';

/**
 * Ruta actual a partir de `location.hash`. Cada navegación crea una entrada de historial,
 * así que Atrás/Adelante del navegador funcionan sin código adicional.
 */
export function useHashRoute(): [Route, (next: Route, options?: { replace?: boolean }) => void] {
  const hash = useSyncExternalStore(subscribe, getHash, getServerHash);
  const route = useMemo(() => parseHash(hash), [hash]);

  const navigate = useCallback((next: Route, options: { replace?: boolean } = {}) => {
    const target = toHash(next);
    if (window.location.hash === target) return;
    if (options.replace || sameRoute(parseHash(window.location.hash), next)) {
      window.history.replaceState(window.history.state, '', target);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      return;
    }
    window.location.hash = target;
  }, []);

  return [route, navigate];
}
