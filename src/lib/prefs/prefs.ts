// Preferencias de accesibilidad por dispositivo (tema, tamaño de texto, movimiento).
// Se guardan en localStorage (tolerando que falle: modo privado, almacenamiento bloqueado)
// y se aplican como atributos data-* en <html> antes del primer render (ver main.tsx).

export type ThemePref = 'system' | 'light' | 'dark' | 'campo';
export type TextScalePref = '100' | '115' | '130';
export type MotionPref = 'system' | 'reduce';

export interface Prefs {
  theme: ThemePref;
  textScale: TextScalePref;
  motion: MotionPref;
}

export const PREFS_KEY = 'red-electrica-fet:prefs';

export const DEFAULT_PREFS: Readonly<Prefs> = Object.freeze({ theme: 'system', textScale: '100', motion: 'system' });

export const THEME_OPTIONS: { value: ThemePref; label: string; hint: string }[] = [
  { value: 'system', label: 'Sistema', hint: 'Sigue el modo claro u oscuro de tu dispositivo.' },
  { value: 'light', label: 'Claro', hint: 'Fondo blanco y verdes institucionales.' },
  { value: 'dark', label: 'Oscuro', hint: 'Menos brillo en interiores o de noche.' },
  { value: 'campo', label: 'Campo / Sol', hint: 'Alto contraste para leer en obra bajo el sol.' },
];

export const TEXT_SCALE_OPTIONS: { value: TextScalePref; label: string }[] = [
  { value: '100', label: 'Normal (100 %)' },
  { value: '115', label: 'Grande (115 %)' },
  { value: '130', label: 'Muy grande (130 %)' },
];

export const MOTION_OPTIONS: { value: MotionPref; label: string; hint: string }[] = [
  { value: 'system', label: 'Según el sistema', hint: 'Respeta la opción de tu dispositivo.' },
  { value: 'reduce', label: 'Reducir movimiento', hint: 'Sin animaciones ni transiciones.' },
];

const THEMES = new Set<string>(THEME_OPTIONS.map((o) => o.value));
const SCALES = new Set<string>(TEXT_SCALE_OPTIONS.map((o) => o.value));
const MOTIONS = new Set<string>(MOTION_OPTIONS.map((o) => o.value));

/** Normaliza cualquier valor (JSON viejo, manipulado o ausente) a preferencias válidas. */
export function sanitizePrefs(input: unknown): Prefs {
  const raw = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    theme: typeof raw.theme === 'string' && THEMES.has(raw.theme) ? (raw.theme as ThemePref) : DEFAULT_PREFS.theme,
    textScale:
      typeof raw.textScale === 'string' && SCALES.has(raw.textScale)
        ? (raw.textScale as TextScalePref)
        : DEFAULT_PREFS.textScale,
    motion:
      typeof raw.motion === 'string' && MOTIONS.has(raw.motion) ? (raw.motion as MotionPref) : DEFAULT_PREFS.motion,
  };
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadPrefs(store: Storage | null = storage()): Prefs {
  try {
    const text = store?.getItem(PREFS_KEY);
    return sanitizePrefs(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

/** Devuelve true si se pudo guardar (false: el navegador no permite almacenamiento). */
export function savePrefs(prefs: Prefs, store: Storage | null = storage()): boolean {
  try {
    if (!store) return false;
    store.setItem(PREFS_KEY, JSON.stringify(sanitizePrefs(prefs)));
    return true;
  } catch {
    return false;
  }
}

/** Aplica las preferencias como data-theme / data-text-scale / data-motion en <html>. */
export function applyPrefs(prefs: Prefs, root: HTMLElement = document.documentElement): void {
  const p = sanitizePrefs(prefs);
  root.setAttribute('data-theme', p.theme);
  root.setAttribute('data-text-scale', p.textScale);
  root.setAttribute('data-motion', p.motion);
}
