// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loginAs, makeTestApp } from './helpers.js';

let ctx;
beforeAll(() => {
  ctx = makeTestApp();
});
afterAll(() => ctx.close());

describe('inscripción a cursos', () => {
  it('es idempotente, se puede cancelar y devuelve 409 sin cupos', async () => {
    const docente = await loginAs(ctx.app, 'lucia');
    const course = (
      await docente.post('/api/courses').send({ title: 'Taller corto', description: 'Puesta a tierra', capacity: 1 })
    ).body;
    expect(course).toMatchObject({ capacity: 1, enrolled: 0, enrolledIds: [] });

    const a = await loginAs(ctx.app, 'carmelo');
    const b = await loginAs(ctx.app, 'andres');
    const r1 = await a.post(`/api/courses/${course.id}/enroll`).send({});
    expect(r1.status).toBe(200);
    expect(r1.body).toMatchObject({ enrolled: 1, enrolledIds: ['m-carmelo'] });
    const again = await a.post(`/api/courses/${course.id}/enroll`).send({});
    expect(again.status).toBe(200);
    expect(again.body.enrolled).toBe(1);

    const full = await b.post(`/api/courses/${course.id}/enroll`).send({});
    expect(full.status).toBe(409);
    expect(full.body.error).toBe('Curso sin cupos disponibles');

    const cancel = await a.delete(`/api/courses/${course.id}/enroll`).set('Content-Type', 'application/json');
    expect(cancel.status).toBe(200);
    expect(cancel.body.enrolled).toBe(0);
    expect((await b.post(`/api/courses/${course.id}/enroll`).send({})).status).toBe(200);
  });

  it('no sobrepasa el cupo con inscripciones concurrentes', async () => {
    const docente = await loginAs(ctx.app, 'hernan');
    const course = (
      await docente.post('/api/courses').send({ title: 'Cupo limitado', description: 'Protecciones', capacity: 3 })
    ).body;
    const names = ['carmelo', 'andres', 'valentina', 'sebastian', 'daniela', 'julian', 'camila', 'jorge'];
    const agents = await Promise.all(names.map((n) => loginAs(ctx.app, n)));
    const results = await Promise.all(agents.map((ag) => ag.post(`/api/courses/${course.id}/enroll`).send({})));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(3);
    expect(statuses.filter((s) => s === 409)).toHaveLength(5);
    const final = (await docente.get(`/api/courses/${course.id}`)).body;
    expect(final.enrolled).toBe(3);
    expect(new Set(final.enrolledIds).size).toBe(3);
  });

  it('respeta los contadores históricos de la semilla', async () => {
    const course = (await request(ctx.app).get('/api/courses/course-001')).body;
    expect(course.enrolled).toBe(24);
    // Privacidad: un visitante no ve quién se inscribió; el propio inscrito solo se ve a sí mismo.
    expect(course.enrolledIds).toEqual([]);
    const carmelo = await loginAs(ctx.app, 'carmelo');
    expect((await carmelo.get('/api/courses/course-001')).body.enrolledIds).toEqual(['m-carmelo']);
    const moderador = await loginAs(ctx.app, 'carlos');
    expect((await moderador.get('/api/courses/course-001')).body.enrolledIds).toEqual(['m-carmelo', 'm-valentina']);
    const job = (await request(ctx.app).get('/api/jobs/job-001')).body;
    expect(job.applicants).toBe(12);
  });
});

describe('anuncios', () => {
  it('rechaza url javascript: y colores no hex', async () => {
    const empresa = await loginAs(ctx.app, 'voltex');
    const js = await empresa.post('/api/ads').send({ title: 'Oferta', body: 'Texto', url: 'javascript:alert(1)' });
    expect(js.status).toBe(400);
    expect(js.body.fields.url).toMatch(/http/);
    const data = await empresa.post('/api/ads').send({ title: 'Oferta', body: 'Texto', url: 'data:text/html,hola' });
    expect(data.status).toBe(400);
    const color = await empresa
      .post('/api/ads')
      .send({ title: 'Oferta', body: 'Texto', url: 'https://voltex.example', color: 'red;background:url(x)' });
    expect(color.status).toBe(400);
    expect(color.body.fields.color).toBeDefined();
  });

  it('solo empresas o moderadores publican anuncios; sponsorMemberId es el usuario', async () => {
    const empresa = await loginAs(ctx.app, 'voltex');
    const ok = await empresa.post('/api/ads').send({
      title: 'Breakers certificados',
      body: 'Envío en 24 h',
      url: 'https://voltex.example/promo',
      color: '#dc2626',
      sponsorMemberId: 'm-elektra',
    });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({
      sponsorMemberId: 'm-voltex',
      color: '#DC2626',
      url: 'https://voltex.example/promo',
    });

    const estudiante = await loginAs(ctx.app, 'carmelo');
    expect((await estudiante.post('/api/ads').send({ title: 'x', body: 'y', url: 'https://a.example' })).status).toBe(
      403,
    );

    const mod = await loginAs(ctx.app, 'carlos');
    expect(
      (await mod.post('/api/ads').send({ title: 'Encuentro FET', body: 'Inscríbete', kind: 'evento' })).status,
    ).toBe(201);
  });
});

describe('reportes', () => {
  it('cualquier miembro reporta; solo moderación los lista', async () => {
    const me = await loginAs(ctx.app, 'jorge');
    const rep = await me
      .post('/api/reports')
      .send({ targetType: 'post', targetId: 'post-002', reason: 'Contenido engañoso' });
    expect(rep.status).toBe(201);
    const dup = await me
      .post('/api/reports')
      .send({ targetType: 'post', targetId: 'post-002', reason: 'Contenido engañoso' });
    expect(dup.status).toBe(200);
    expect(dup.body.id).toBe(rep.body.id);
    expect(
      (await me.post('/api/reports').send({ targetType: 'post', targetId: 'nope', reason: 'Contenido engañoso' }))
        .status,
    ).toBe(404);
    expect((await me.get('/api/reports')).status).toBe(403);
    const mod = await loginAs(ctx.app, 'carlos');
    const list = await mod.get('/api/reports');
    expect(list.status).toBe(200);
    expect(list.body[0]).toMatchObject({
      targetType: 'post',
      targetId: 'post-002',
      reporterId: 'm-jorge',
      status: 'abierto',
    });
  });
});
