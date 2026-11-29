// Utilidades para las pruebas de la API: app con BD temporal por archivo de prueba.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../../server/app.js';

export const DEMO_PASSWORD = 'FET-demo-2026';

export const EMAILS = {
  carmelo: 'carmelo.ruiz@fet.edu.co', // estudiante
  carlos: 'cmendoza@fet.edu.co', // docente + moderador
  lucia: 'lferrer@fet.edu.co', // docente
  hernan: 'hquintero@fet.edu.co', // docente
  andres: 'acamacho@fet.edu.co', // estudiante
  valentina: 'vrojas@fet.edu.co', // estudiante
  sebastian: 'strujillo@fet.edu.co', // estudiante
  daniela: 'dperdomo@solarsur.example', // egresada
  julian: 'jvargas@chsur.example', // egresado
  camila: 'csuarez@andina.example', // egresada
  electrosur: 'talento@electrosur.example', // empresa
  voltex: 'ventas@voltex.example', // empresa
  jorge: 'jpolania@example.com', // contratista
};

/** Crea una app con su propia BD SQLite en os.tmpdir(); log desactivado. */
export function makeTestApp(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rfet-test-'));
  const app = createApp({
    dbPath: path.join(dir, 'test.sqlite'),
    log: false,
    distDir: null,
    rateLimits: { auth: 1000, write: 10000 },
    ...options,
  });
  return {
    app,
    dir,
    close() {
      app.locals.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** Devuelve un agente de supertest con sesión iniciada. */
export async function loginAs(app, who) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: EMAILS[who] ?? who, password: DEMO_PASSWORD });
  if (res.status !== 200) throw new Error(`login ${who} falló: ${res.status} ${JSON.stringify(res.body)}`);
  agent.user = res.body.user;
  return agent;
}
