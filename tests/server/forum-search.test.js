// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loginAs, makeTestApp } from './helpers.js';

let ctx;
beforeAll(() => {
  ctx = makeTestApp();
});
afterAll(() => ctx.close());

describe('foros técnicos', () => {
  it('lista hilos semilla con contadores y filtros', async () => {
    const res = await request(ctx.app).get('/api/forum/threads');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThanOrEqual(3);
    const t1 = res.body.find((t) => t.id === 'thread-001');
    expect(t1).toMatchObject({
      category: 'puesta-a-tierra',
      replyCount: 3,
      score: 3,
      hasValidated: true,
      myVote: null,
    });

    const cat = await request(ctx.app).get('/api/forum/threads?category=creg');
    expect(cat.body.every((t) => t.category === 'creg')).toBe(true);
    expect((await request(ctx.app).get('/api/forum/threads?category=astrologia')).status).toBe(400);

    const top = await request(ctx.app).get('/api/forum/threads?sort=top');
    const scores = top.body.map((t) => t.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));

    const q = await request(ctx.app).get('/api/forum/threads?q=RECONECTADOR');
    expect(q.body.map((t) => t.id)).toEqual(['thread-002']);
  });

  it('crea hilo y respuesta; el detalle ordena validada primero', async () => {
    const author = await loginAs(ctx.app, 'sebastian');
    const thread = await author.post('/api/forum/threads').send({
      category: 'fotovoltaica',
      title: '¿Cómo dimensiono el string de un inversor de 5 kW?',
      body: 'Paneles de 550 W, Voc 49,6 V; temperatura mínima 12 °C en Neiva.',
      tags: ['FV', 'Strings'],
    });
    expect(thread.status).toBe(201);
    expect(thread.body).toMatchObject({
      authorId: 'm-sebastian',
      replyCount: 0,
      score: 0,
      myVote: 0,
      hasValidated: false,
    });

    const r = await (
      await loginAs(ctx.app, 'daniela')
    )
      .post(`/api/forum/threads/${thread.body.id}/replies`)
      .send({ body: 'Calcula Voc corregida por temperatura.' });
    expect(r.status).toBe(201);
    expect(r.body.replies).toHaveLength(1);

    const detail = await request(ctx.app).get('/api/forum/threads/thread-001');
    expect(detail.body.replies[0]).toMatchObject({ id: 'reply-001', validated: true, validatedBy: 'm-hernan' });
    expect(detail.body.replies[0].validatedAt).toBeTruthy();

    expect(
      (
        await author
          .post('/api/forum/threads')
          .send({ category: 'otra', title: 'Título suficiente', body: 'Cuerpo suficiente' })
      ).status,
    ).toBe(400);
  });

  it('solo docentes o moderadores validan, una sola respuesta por hilo', async () => {
    const estudiante = await loginAs(ctx.app, 'carmelo');
    const denied = await estudiante.post('/api/forum/replies/reply-004/validate').send({});
    expect(denied.status).toBe(403);
    const empresa = await loginAs(ctx.app, 'electrosur');
    expect((await empresa.post('/api/forum/replies/reply-004/validate').send({})).status).toBe(403);

    // El autor no valida su propia respuesta (reply-004 es de m-hernan).
    const hernan = await loginAs(ctx.app, 'hernan');
    expect((await hernan.post('/api/forum/replies/reply-004/validate').send({})).status).toBe(403);

    const lucia = await loginAs(ctx.app, 'lucia');
    const v1 = await lucia.post('/api/forum/replies/reply-004/validate').send({});
    expect(v1.status).toBe(200);
    expect(v1.body.replies[0]).toMatchObject({ id: 'reply-004', validated: true, validatedBy: 'm-lucia' });

    // Moderador (m-carlos) valida otra: la anterior queda des-validada.
    const carlos = await loginAs(ctx.app, 'carlos');
    const v2 = await carlos.post('/api/forum/replies/reply-005/validate').send({});
    expect(v2.status).toBe(200);
    const validated = v2.body.replies.filter((r) => r.validated);
    expect(validated).toHaveLength(1);
    expect(validated[0]).toMatchObject({ id: 'reply-005', validatedBy: 'm-carlos' });
    expect(v2.body.thread.hasValidated).toBe(true);

    // Alternar: volver a pulsar retira la marca.
    const v3 = await carlos.post('/api/forum/replies/reply-005/validate').send({});
    expect(v3.body.replies.every((r) => !r.validated)).toBe(true);
    expect(v3.body.thread.hasValidated).toBe(false);

    const count = ctx.app.locals.db
      .prepare("SELECT COUNT(*) FROM forum_replies WHERE thread_id = 'thread-002' AND validated_at IS NOT NULL")
      .pluck()
      .get();
    expect(count).toBe(0);
  });

  it('votos: no se vota lo propio, uno por usuario, 0 retira', async () => {
    const andres = await loginAs(ctx.app, 'andres');
    const own = await andres.post('/api/forum/vote').send({ targetType: 'thread', targetId: 'thread-001', value: 1 });
    expect(own.status).toBe(403);
    expect(own.body.error).toMatch(/propio/);

    const julian = await loginAs(ctx.app, 'julian');
    const base = (await request(ctx.app).get('/api/forum/threads/thread-001')).body.thread.score;
    const up = await julian.post('/api/forum/vote').send({ targetType: 'thread', targetId: 'thread-001', value: 1 });
    expect(up.body).toMatchObject({ score: base + 1, myVote: 1 });
    const upAgain = await julian
      .post('/api/forum/vote')
      .send({ targetType: 'thread', targetId: 'thread-001', value: 1 });
    expect(upAgain.body.score).toBe(base + 1);
    const down = await julian.post('/api/forum/vote').send({ targetType: 'thread', targetId: 'thread-001', value: -1 });
    expect(down.body.score).toBe(base - 1);
    const mine = await julian.get('/api/forum/threads/thread-001');
    expect(mine.body.thread.myVote).toBe(-1);
    const clear = await julian.post('/api/forum/vote').send({ targetType: 'thread', targetId: 'thread-001', value: 0 });
    expect(clear.body.score).toBe(base);

    expect(
      (await julian.post('/api/forum/vote').send({ targetType: 'reply', targetId: 'reply-001', value: 5 })).status,
    ).toBe(400);
    expect(
      (await julian.post('/api/forum/vote').send({ targetType: 'reply', targetId: 'nope', value: 1 })).status,
    ).toBe(404);
  });
});

describe('búsqueda global', () => {
  it('exige al menos 2 caracteres', async () => {
    expect((await request(ctx.app).get('/api/search?q=a')).status).toBe(400);
    expect((await request(ctx.app).get('/api/search')).status).toBe(400);
  });

  it('ignora tildes y mayúsculas y limita a 5 por tipo', async () => {
    const res = await request(ctx.app).get(`/api/search?q=${encodeURIComponent('RETIE puesta tierra')}`);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(['courses', 'jobs', 'members', 'posts', 'threads']);
    expect(res.body.threads.map((t) => t.id)).toContain('thread-001');

    const accents = await request(ctx.app).get(`/api/search?q=${encodeURIComponent('electrica')}`);
    const total = Object.values(accents.body).reduce((n, list) => n + list.length, 0);
    expect(total).toBeGreaterThan(0);
    for (const list of Object.values(accents.body)) expect(list.length).toBeLessThanOrEqual(5);

    const member = await request(ctx.app).get(`/api/search?q=${encodeURIComponent('lucía FERRER')}`);
    expect(member.body.members.map((m) => m.id)).toContain('m-lucia');
    expect(member.body.members[0].email).toBeUndefined();
  });
});
