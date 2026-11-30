// Vacantes que piden dinero al candidato: se rechazan (fraude típico de empleo).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loginAs, makeTestApp } from './helpers.js';

let ctx;
let agent;
beforeAll(async () => {
  ctx = makeTestApp();
  agent = await loginAs(ctx.app, 'electrosur');
});
afterAll(() => ctx.close());

describe('vacantes que piden dinero', () => {
  it('rechaza una vacante que pide consignar por Nequi', async () => {
    const res = await agent.post('/api/jobs').send({
      kind: 'empleo',
      title: 'Técnicos electricistas ENEL',
      description: 'Contratación inmediata. Para el examen médico consignar 80.000 por Nequi.',
    });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/no puede pedir dinero/);
  });

  it('acepta una vacante normal y una oferta de servicios que menciona Nequi', async () => {
    const ok = await agent.post('/api/jobs').send({
      kind: 'empleo',
      title: 'Técnico de redes de media tensión',
      description: 'Experiencia de dos años en mantenimiento de redes. Salario a convenir.',
    });
    expect(ok.status).toBe(201);
    const offer = await agent.post('/api/jobs').send({
      kind: 'oferta',
      title: 'Diseño de instalaciones residenciales',
      description: 'Planos y memorias para legalización RETIE. Acepto pagos por Nequi.',
    });
    expect(offer.status).toBe(201);
  });
});
