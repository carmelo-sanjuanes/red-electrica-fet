import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, PREFS_KEY, applyPrefs, loadPrefs, sanitizePrefs, savePrefs } from './prefs';

function throwingStorage(): Storage {
  const fail = () => {
    throw new DOMException('bloqueado', 'SecurityError');
  };
  return {
    length: 0,
    clear: fail,
    getItem: fail,
    key: fail,
    removeItem: fail,
    setItem: fail,
  } as unknown as Storage;
}

afterEach(() => {
  localStorage.clear();
  const html = document.documentElement;
  html.removeAttribute('data-theme');
  html.removeAttribute('data-text-scale');
  html.removeAttribute('data-motion');
});

describe('applyPrefs', () => {
  it('aplica data-theme, data-text-scale y data-motion en <html>', () => {
    applyPrefs({ theme: 'campo', textScale: '130', motion: 'reduce' });
    const html = document.documentElement;
    expect(html).toHaveAttribute('data-theme', 'campo');
    expect(html).toHaveAttribute('data-text-scale', '130');
    expect(html).toHaveAttribute('data-motion', 'reduce');
  });

  it('normaliza valores inválidos antes de aplicarlos', () => {
    applyPrefs({ theme: 'neón', textScale: '999', motion: 'x' } as never);
    expect(document.documentElement).toHaveAttribute('data-theme', 'system');
    expect(document.documentElement).toHaveAttribute('data-text-scale', '100');
  });
});

describe('loadPrefs / savePrefs', () => {
  it('guarda y recupera', () => {
    expect(savePrefs({ theme: 'dark', textScale: '115', motion: 'system' })).toBe(true);
    expect(loadPrefs()).toEqual({ theme: 'dark', textScale: '115', motion: 'system' });
  });

  it('sin datos devuelve los valores por defecto', () => {
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
  });

  it('JSON corrupto o campos desconocidos → valores por defecto', () => {
    localStorage.setItem(PREFS_KEY, '{no es json');
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    localStorage.setItem(PREFS_KEY, JSON.stringify({ theme: 'dark', textScale: 2, extra: true }));
    expect(loadPrefs()).toEqual({ ...DEFAULT_PREFS, theme: 'dark' });
  });

  it('tolera un localStorage que lanza (modo privado / bloqueado)', () => {
    const store = throwingStorage();
    expect(() => loadPrefs(store)).not.toThrow();
    expect(loadPrefs(store)).toEqual(DEFAULT_PREFS);
    expect(savePrefs({ ...DEFAULT_PREFS, theme: 'campo' }, store)).toBe(false);
    expect(savePrefs(DEFAULT_PREFS, null)).toBe(false);
  });

  it('tolera que el propio acceso a window.localStorage lance', () => {
    const spy = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denegado', 'SecurityError');
    });
    expect(loadPrefs()).toEqual(DEFAULT_PREFS);
    expect(savePrefs(DEFAULT_PREFS)).toBe(false);
    spy.mockRestore();
  });
});

describe('sanitizePrefs', () => {
  it('acepta solo valores conocidos', () => {
    expect(sanitizePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitizePrefs({ theme: 'light', textScale: '115', motion: 'reduce' })).toEqual({
      theme: 'light',
      textScale: '115',
      motion: 'reduce',
    });
  });
});
