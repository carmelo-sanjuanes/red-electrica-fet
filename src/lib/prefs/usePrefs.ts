import { useCallback, useState } from 'react';
import { applyPrefs, loadPrefs, savePrefs } from './prefs';
import type { Prefs } from './prefs';

/** Estado de preferencias: cada cambio se aplica en <html> al instante y se guarda (si se puede). */
export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      applyPrefs(next);
      savePrefs(next);
      return next;
    });
  }, []);

  return [prefs, update];
}
