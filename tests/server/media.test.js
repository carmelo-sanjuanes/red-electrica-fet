// Fotos, videos y videos enlazados en las publicaciones de Noticias.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loginAs, makeTestApp } from './helpers.js';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

let ctx;
let agent;
beforeAll(async () => {
  ctx = makeTestApp();
  agent = await loginAs(ctx.app, 'carmelo');
});
afterAll(() => ctx.close());

describe('publicaciones con fotos y videos', () => {
  it('guarda y devuelve fotos y un video de YouTube', async () => {
    const media = [
      { kind: 'image', src: PNG, alt: 'Tablero de distribución' },
      { kind: 'youtube', id: 'dQw4w9WgXcQ' },
    ];
    const res = await agent.post('/api/posts').send({ title: 'Con fotos', body: 'Texto', media });
    expect(res.status).toBe(201);
    expect(res.body.media).toEqual(media);
    const list = await agent.get('/api/posts');
    expect(list.body.find((p) => p.id === res.body.id).media).toEqual(media);
  });

  it('sin media devuelve una lista vacía', async () => {
    const res = await agent.post('/api/posts').send({ title: 'Solo texto', body: 'Texto' });
    expect(res.status).toBe(201);
    expect(res.body.media).toEqual([]);
  });

  it('acepta cuerpos grandes en publicaciones (fotos de ~1 MB)', async () => {
    const big = `data:image/jpeg;base64,${'A'.repeat(1_400_000)}`;
    const res = await agent
      .post('/api/posts')
      .send({ title: 'Foto grande', body: 'Texto', media: [{ kind: 'image', src: big }] });
    expect(res.status).toBe(201);
  });

  it('rechaza tipos y enlaces no permitidos', async () => {
    for (const bad of [
      { kind: 'image', src: 'data:text/html;base64,PGgxPg==' },
      { kind: 'image', src: 'javascript:alert(1)' },
      { kind: 'video', src: 'data:image/png;base64,AA==' },
      { kind: 'youtube', id: '"><script>' },
      { kind: 'audio', src: PNG },
    ]) {
      const res = await agent.post('/api/posts').send({ title: 'Mala', body: 'Texto', media: [bad] });
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
  });

  it('limita la cantidad de elementos', async () => {
    const media = Array.from({ length: 9 }, () => ({ kind: 'youtube', id: 'dQw4w9WgXcQ' }));
    const res = await agent.post('/api/posts').send({ title: 'Muchas', body: 'Texto', media });
    expect(res.status).toBe(400);
  });

  it('las demás rutas siguen limitadas a 100 kB', async () => {
    const res = await agent.post('/api/messages').send({ channelId: 'general-fet', text: 'x'.repeat(200_000) });
    expect(res.status).toBe(413);
  });
});

describe('publicaciones con documentos', () => {
  const PDF = 'data:application/pdf;base64,JVBERi0xLjQK';
  it('guarda y devuelve un PDF y un Excel con su nombre', async () => {
    const media = [
      { kind: 'file', src: PDF, name: 'Memoria de cálculo.pdf', size: 9 },
      {
        kind: 'file',
        src: 'data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,UEsDBA==',
        name: 'cuadro de cargas.xlsx',
      },
    ];
    const res = await agent.post('/api/posts').send({ title: 'Con documentos', body: 'Texto', media });
    expect(res.status).toBe(201);
    expect(res.body.media).toEqual(media);
  });

  it('rechaza tipos peligrosos, nombres con rutas y extensiones no permitidas', async () => {
    const bad = [
      { kind: 'file', src: 'data:text/html;base64,PGI+', name: 'x.html' },
      { kind: 'file', src: PDF, name: '../../etc/passwd.pdf' },
      { kind: 'file', src: PDF, name: 'programa.exe' },
      { kind: 'file', src: PDF },
    ];
    for (const m of bad) {
      const res = await agent.post('/api/posts').send({ title: 'Malo', body: 'Texto', media: [m] });
      expect(res.status).toBe(400);
    }
  });
});
