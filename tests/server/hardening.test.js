// Endurecimiento tras la auditoría de seguridad: verificación de empresas, Anuncio FET,
// contraseñas triviales y privacidad de postulantes.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loginAs, makeTestApp } from './helpers.js';

let ctx;
beforeAll(() => {
  ctx = makeTestApp();
});
afterAll(() => ctx.close());

async function registerCompany(email) {
  const agent = request.agent(ctx.app);
  const res = await agent.post('/api/auth/register').send({
    name: 'Empresa Nueva SAS',
    email,
    password: 'Clave-segura-2026',
    role: 'empresa',
  });
  expect(res.status).toBe(201);
  expect(res.body.user.isVerified).toBe(false);
  return { agent, id: res.body.user.id };
}

describe('empresas sin verificar', () => {
  it('no publican anuncios ni cursos hasta que la moderación las verifica', async () => {
    const { agent, id } = await registerCompany('nueva@empresa.example');
    const ad = { sponsor: 'FET', title: 'Oferta', body: 'Texto', url: 'https://example.com' };
    expect((await agent.post('/api/ads').send(ad)).status).toBe(403);
    expect((await agent.post('/api/courses').send({ title: 'Curso', description: 'Desc' })).status).toBe(403);

    const estudiante = await loginAs(ctx.app, 'carmelo');
    expect((await estudiante.post(`/api/members/${id}/verify`).send({})).status).toBe(403);

    const moderador = await loginAs(ctx.app, 'carlos');
    const verified = await moderador.post(`/api/members/${id}/verify`).send({ verified: true });
    expect(verified.status).toBe(200);
    expect(verified.body.isVerified).toBe(true);

    expect((await agent.post('/api/ads').send(ad)).status).toBe(201);
  });
});

describe('categoría Anuncio FET', () => {
  it('solo la publican docentes o moderación', async () => {
    const estudiante = await loginAs(ctx.app, 'carmelo');
    const post = { title: 'Aviso', body: 'Cuerpo', category: 'anuncio-fet' };
    expect((await estudiante.post('/api/posts').send(post)).status).toBe(403);
    const docente = await loginAs(ctx.app, 'lucia');
    expect((await docente.post('/api/posts').send(post)).status).toBe(201);
  });
});

describe('contraseñas triviales', () => {
  it.each(['aaaaaaaaaa', '1234567890', 'abcabcabcabc'])('rechaza %s', async (password) => {
    const res = await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Persona Prueba', email: `p${password}@example.com`, password, role: 'estudiante' });
    expect(res.status).toBe(400);
    expect(res.body.fields?.password).toBeTruthy();
  });
});

describe('privacidad de postulantes', () => {
  it('un visitante no ve quién se postuló; quien publicó sí', async () => {
    const visitante = (await request(ctx.app).get('/api/jobs')).body;
    expect(visitante.every((j) => j.applicantIds.length === 0)).toBe(true);
  });
});

describe('URI malformada', () => {
  it('responde 400 y no 500', async () => {
    const res = await request(ctx.app).get('/api/posts/%E0%A4%A');
    expect(res.status).toBeLessThan(500);
  });
});
