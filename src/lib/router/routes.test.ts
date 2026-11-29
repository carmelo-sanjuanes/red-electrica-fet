import { describe, expect, it } from 'vitest';
import { DEFAULT_ROUTE, documentTitle, parseHash, sameRoute, toHash } from './routes';
import type { Route, ViewId } from './routes';

describe('parseHash', () => {
  it('reconoce cada vista por su segmento en español', () => {
    const cases: [string, ViewId][] = [
      ['#/inicio', 'feed'],
      ['#/chat', 'chat'],
      ['#/bolsa', 'marketplace'],
      ['#/cursos', 'courses'],
      ['#/directorio', 'directory'],
      ['#/foros', 'forum'],
      ['#/patrocinados', 'ads'],
    ];
    for (const [hash, view] of cases) expect(parseHash(hash)).toEqual({ view, threadId: null });
  });

  it('lee el hilo de #/foros/<id>', () => {
    expect(parseHash('#/foros/thread-001')).toEqual({ view: 'forum', threadId: 'thread-001' });
  });

  it('vacío, desconocido o mal formado lleva al inicio', () => {
    expect(parseHash('')).toEqual(DEFAULT_ROUTE);
    expect(parseHash('#')).toEqual(DEFAULT_ROUTE);
    expect(parseHash('#/')).toEqual(DEFAULT_ROUTE);
    expect(parseHash('#/no-existe')).toEqual(DEFAULT_ROUTE);
    expect(parseHash('#contenido')).toEqual(DEFAULT_ROUTE);
  });

  it('tolera mayúsculas, barras extra y parámetros', () => {
    expect(parseHash('#/FOROS')).toEqual({ view: 'forum', threadId: null });
    expect(parseHash('#//cursos?x=1')).toEqual({ view: 'courses', threadId: null });
  });

  it('ignora ids inválidos o rutas más profundas', () => {
    expect(parseHash('#/foros/<script>')).toEqual({ view: 'forum', threadId: null });
    expect(parseHash('#/foros/a/b')).toEqual({ view: 'forum', threadId: null });
    expect(parseHash('#/cursos/abc')).toEqual({ view: 'courses', threadId: null });
    expect(parseHash('#/foros/%E0%A4%A')).toEqual({ view: 'forum', threadId: null });
  });
});

describe('toHash', () => {
  it('serializa vistas e hilos', () => {
    expect(toHash({ view: 'feed', threadId: null })).toBe('#/inicio');
    expect(toHash({ view: 'marketplace', threadId: null })).toBe('#/bolsa');
    expect(toHash({ view: 'forum', threadId: 'thread-002' })).toBe('#/foros/thread-002');
  });

  it('descarta threadId fuera de foros', () => {
    expect(toHash({ view: 'chat', threadId: 'thread-002' })).toBe('#/chat');
  });

  it('ida y vuelta: parseHash(toHash(r)) === r', () => {
    const routes: Route[] = [
      { view: 'feed', threadId: null },
      { view: 'forum', threadId: null },
      { view: 'forum', threadId: 'thread-004' },
      { view: 'ads', threadId: null },
      { view: 'directory', threadId: null },
    ];
    for (const r of routes) expect(sameRoute(parseHash(toHash(r)), r)).toBe(true);
  });
});

describe('documentTitle', () => {
  it('compone "<vista> · Comunidad Eléctrica FET"', () => {
    expect(documentTitle({ view: 'forum', threadId: null })).toBe('Foros técnicos · Comunidad Eléctrica FET');
    expect(documentTitle({ view: 'feed', threadId: null })).toBe(
      'Noticias y actualizaciones · Comunidad Eléctrica FET',
    );
  });
});
