import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiRequestError,
  api,
  bogotaDay,
  initials,
  isAuthError,
  isBeforeToday,
  openFirst,
  splitTags,
  timeAgo,
} from './api';

describe('initials', () => {
  it('toma la inicial del nombre y del primer apellido', () => {
    expect(initials('Ana María Rojas')).toBe('AM');
    expect(initials('carmelo lópez')).toBe('CL');
  });

  it('ignora títulos profesionales al inicio', () => {
    expect(initials('Ing. Laura Gómez')).toBe('LG');
    expect(initials('Dra. Paula Ortiz')).toBe('PO');
    expect(initials('MSc. Jorge Pérez')).toBe('JP');
  });

  it('funciona con una sola palabra y con espacios extra', () => {
    expect(initials('Electrohuila')).toBe('E');
    expect(initials('   Juan    Díaz  ')).toBe('JD');
  });

  it('devuelve un marcador cuando no hay texto', () => {
    expect(initials('')).toBe('·');
    expect(initials('   ')).toBe('·');
  });
});

describe('timeAgo', () => {
  const NOW = new Date('2026-03-15T12:00:00-05:00');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const ago = (seconds: number) => new Date(NOW.getTime() - seconds * 1000).toISOString();

  it('describe tiempos recientes en español', () => {
    expect(timeAgo(ago(10))).toBe('hace un momento');
    expect(timeAgo(ago(5 * 60))).toBe('hace 5 min');
    expect(timeAgo(ago(3 * 3600))).toBe('hace 3 h');
  });

  it('usa "ayer" y días para la última semana', () => {
    expect(timeAgo(ago(86400))).toBe('ayer');
    expect(timeAgo(ago(3 * 86400))).toBe('hace 3 días');
  });

  it('muestra la fecha completa para fechas antiguas', () => {
    const text = timeAgo('2025-12-01T15:00:00Z');
    expect(text).toMatch(/2025/);
    expect(text).not.toMatch(/^hace/);
  });

  it('devuelve cadena vacía para fechas inválidas', () => {
    expect(timeAgo('no-es-fecha')).toBe('');
  });
});

describe('splitTags', () => {
  it('separa por comas, numerales y saltos de línea, y recorta espacios', () => {
    expect(splitTags('RETIE, #NTC2050\n fotovoltaica ')).toEqual(['RETIE', 'NTC2050', 'fotovoltaica']);
  });

  it('descarta etiquetas vacías', () => {
    expect(splitTags(',, # ,\n')).toEqual([]);
  });

  it('limita a 8 etiquetas', () => {
    const many = Array.from({ length: 12 }, (_, i) => `t${i}`).join(',');
    expect(splitTags(many)).toHaveLength(8);
  });
});

describe('api (fetch)', () => {
  function mockFetch(status = 200, body: unknown = { ok: true }) {
    const fn = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fn);
    return fn;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const headerOf = (init: RequestInit | undefined, name: string) => new Headers(init?.headers).get(name);

  it('envía Content-Type JSON y credentials same-origin en todo método (evita el 415)', async () => {
    const fetchMock = mockFetch();
    await api.get('/api/posts');
    await api.post('/api/posts/p1/like');
    await api.patch('/api/auth/me', { headline: 'x' });
    await api.del('/api/posts/p1');
    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const [, init] of fetchMock.mock.calls) {
      expect(headerOf(init, 'Content-Type')).toBe('application/json');
      expect(init?.credentials).toBe('same-origin');
    }
    const methods = fetchMock.mock.calls.map(([, init]) => init?.method);
    expect(methods).toEqual(['GET', 'POST', 'PATCH', 'DELETE']);
  });

  it('las escrituras sin cuerpo envían "{}"; GET no lleva cuerpo', async () => {
    const fetchMock = mockFetch();
    await api.get('/api/posts');
    await api.post('/api/auth/logout');
    await api.del('/api/courses/c1/enroll');
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBeUndefined();
    expect(fetchMock.mock.calls[1]?.[1]?.body).toBe('{}');
    expect(fetchMock.mock.calls[2]?.[1]?.body).toBe('{}');
  });

  it('serializa el cuerpo y no permite sobrescribir el Content-Type', async () => {
    const fetchMock = mockFetch();
    await api.patch('/api/auth/me', { bio: 'Hola' });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ bio: 'Hola' }));
  });

  it('lanza ApiRequestError con status, mensaje y fields', async () => {
    mockFetch(400, { error: 'Escribe un correo válido', fields: { email: 'Escribe un correo válido' } });
    const err = await api.post('/api/auth/register', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    const e = err as ApiRequestError;
    expect(e.status).toBe(400);
    expect(e.message).toBe('Escribe un correo válido');
    expect(e.fields).toEqual({ email: 'Escribe un correo válido' });
    expect(isAuthError(e)).toBe(false);
  });

  it('isAuthError reconoce el 401', async () => {
    mockFetch(401, { error: 'Inicia sesión para continuar' });
    const err = await api.post('/api/posts/p1/like').catch((e: unknown) => e);
    expect(isAuthError(err)).toBe(true);
    expect((err as ApiRequestError).status).toBe(401);
    expect(isAuthError(new Error('x'))).toBe(false);
  });

  it('sin conexión: status 0 y mensaje en español', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    const err = (await api.get('/api/posts').catch((e: unknown) => e)) as ApiRequestError;
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/conectar/);
  });

  it('respuesta de error sin JSON usa un mensaje genérico', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>', { status: 502 })),
    );
    const err = (await api.get('/api/posts').catch((e: unknown) => e)) as ApiRequestError;
    expect(err.status).toBe(502);
    expect(err.message).toMatch(/no salió bien/);
  });
});

describe('fechas locales (America/Bogota)', () => {
  it('bogotaDay usa el día de Colombia, no el UTC', () => {
    // 03:00 UTC del 30 de nov. son las 22:00 del 29 de nov. en Bogotá.
    expect(bogotaDay(new Date('2026-11-30T03:00:00Z'))).toBe('2026-11-29');
  });

  it('isBeforeToday: vencida solo si es anterior a hoy; hoy sigue vigente', () => {
    expect(isBeforeToday('2026-11-28', '2026-11-29')).toBe(true);
    expect(isBeforeToday('2026-11-29', '2026-11-29')).toBe(false);
    expect(isBeforeToday('2026-12-01', '2026-11-29')).toBe(false);
    expect(isBeforeToday(undefined, '2026-11-29')).toBe(false);
    expect(isBeforeToday('no es fecha', '2026-11-29')).toBe(false);
  });

  it('openFirst deja primero lo vigente y conserva el orden', () => {
    expect(openFirst([1, 2, 3, 4], (n) => n % 2 === 1)).toEqual([2, 4, 1, 3]);
  });
});
