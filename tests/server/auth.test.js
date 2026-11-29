// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { DEMO_PASSWORD, EMAILS, loginAs, makeTestApp } from './helpers.js';

let ctx;
beforeAll(() => {
  ctx = makeTestApp();
});
afterAll(() => ctx.close());

const cookieOf = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('rfet_sid='));

describe('registro, login, logout y /me', () => {
  it('registra, deja la sesión iniciada y devuelve el usuario sin contraseña', async () => {
    const agent = request.agent(ctx.app);
    const res = await agent.post('/api/auth/register').send({
      name: 'Laura Cárdenas',
      email: 'Laura.Cardenas@Example.com',
      password: 'una-clave-larga-123',
      role: 'egresado',
      headline: 'Ingeniera de protecciones',
      location: 'Pitalito, Huila',
    });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Laura Cárdenas',
      role: 'egresado',
      email: 'laura.cardenas@example.com',
      isModerator: false,
    });
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.color).toMatch(/^#[0-9A-F]{6}$/);

    const cookie = cookieOf(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).not.toMatch(/Secure/i); // no es producción
    expect(cookie).toMatch(/Max-Age=1209600/);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(res.body.user.id);

    // El token en claro no se guarda en BD: solo su SHA-256.
    const token = decodeURIComponent(cookie.split(';')[0].split('=')[1]);
    const stored = ctx.app.locals.db.prepare('SELECT token_hash FROM sessions').pluck().all();
    expect(stored).not.toContain(token);
    expect(stored.every((h) => /^[0-9a-f]{64}$/.test(h))).toBe(true);

    const out = await agent.post('/api/auth/logout').send({});
    expect(out.status).toBe(200);
    const after = await agent.get('/api/auth/me');
    expect(after.status).toBe(200);
    expect(after.body.user).toBeNull();
  });

  it('rechaza correo duplicado, contraseña corta y rol inválido', async () => {
    const dup = await request(ctx.app).post('/api/auth/register').send({
      name: 'Otra Persona',
      email: EMAILS.carmelo.toUpperCase(),
      password: 'contrasena-segura',
      role: 'estudiante',
    });
    expect(dup.status).toBe(409);

    const short = await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Otra Persona', email: 'nueva@example.com', password: 'corta', role: 'estudiante' });
    expect(short.status).toBe(400);
    expect(short.body.fields.password).toMatch(/10 caracteres/);

    const role = await request(ctx.app)
      .post('/api/auth/register')
      .send({ name: 'Otra Persona', email: 'nueva@example.com', password: 'contrasena-segura', role: 'moderador' });
    expect(role.status).toBe(400);
    expect(role.body.fields.role).toBeDefined();
  });

  it('login con contraseña incorrecta o correo inexistente da el mismo error genérico', async () => {
    const wrong = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: EMAILS.carmelo, password: 'no-es-esta-clave' });
    const missing = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'nadie@example.com', password: 'no-es-esta-clave' });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.body.error).toBe('Correo o contraseña incorrectos');
    expect(missing.body.error).toBe('Correo o contraseña incorrectos');
    expect(cookieOf(wrong)).toBeUndefined();
  });

  it('los miembros semilla entran con la contraseña demo y solo m-carlos es moderador', async () => {
    const carlos = await loginAs(ctx.app, 'carlos');
    expect(carlos.user).toMatchObject({ id: 'm-carlos', isModerator: true, role: 'docente' });
    const lucia = await loginAs(ctx.app, 'lucia');
    expect(lucia.user.isModerator).toBe(false);
    const res = await request(ctx.app).post('/api/auth/login').send({ email: EMAILS.voltex, password: DEMO_PASSWORD });
    expect(res.status).toBe(200);
  });

  it('PATCH /me edita solo el perfil propio y no acepta campos protegidos', async () => {
    const agent = await loginAs(ctx.app, 'valentina');
    const res = await agent.patch('/api/auth/me').send({
      headline: 'Semillero de protecciones',
      skills: ['ETAP', 'Protecciones', 'ETAP'],
      online: false,
      role: 'docente',
      isModerator: true,
    });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      id: 'm-valentina',
      headline: 'Semillero de protecciones',
      skills: ['ETAP', 'Protecciones'],
      online: false,
      role: 'estudiante',
      isModerator: false,
    });

    const tooLong = await agent.patch('/api/auth/me').send({ headline: 'x'.repeat(141) });
    expect(tooLong.status).toBe(400);

    const anon = await request(ctx.app).patch('/api/auth/me').send({ headline: 'hola' });
    expect(anon.status).toBe(401);
    expect(anon.body.error).toBe('Inicia sesión para continuar');
  });

  it('el correo solo es visible para el propio usuario', async () => {
    const pub = await request(ctx.app).get('/api/members');
    expect(pub.body.every((m) => m.email === undefined)).toBe(true);
    const agent = await loginAs(ctx.app, 'carmelo');
    const list = await agent.get('/api/members');
    const withEmail = list.body.filter((m) => m.email);
    expect(withEmail).toHaveLength(1);
    expect(withEmail[0].id).toBe('m-carmelo');
  });
});

describe('cabeceras de seguridad y CSRF', () => {
  it('envía CSP estricta y demás cabeceras; sin x-powered-by', async () => {
    const res = await request(ctx.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', db: 'ok' });
    expect(res.headers['x-powered-by']).toBeUndefined();
    const csp = res.headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("img-src 'self' data:");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
  });

  it('exige Content-Type JSON en escrituras', async () => {
    const res = await request(ctx.app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/x-www-form-urlencoded')
      .send('email=a&password=b');
    expect(res.status).toBe(415);
  });

  it('rechaza Origin ajeno y acepta el del propio host y el de Vite en desarrollo', async () => {
    const evil = await request(ctx.app).post('/api/auth/logout').set('Origin', 'https://evil.example').send({});
    expect(evil.status).toBe(403);
    const dev = await request(ctx.app).post('/api/auth/logout').set('Origin', 'http://localhost:5173').send({});
    expect(dev.status).toBe(200);
    expect(dev.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(dev.headers['access-control-allow-credentials']).toBe('true');
  });

  it('JSON mal formado y cuerpos grandes dan errores controlados sin stack', async () => {
    const bad = await request(ctx.app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).not.toMatch(/at .*\.js/);
    const big = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'a@b.co', password: 'x'.repeat(200 * 1024) });
    expect(big.status).toBe(413);
  });

  it('las rutas /api desconocidas responden 404 JSON', async () => {
    const res = await request(ctx.app).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Ruta no encontrada');
  });
});

describe('rate limit de login', () => {
  it('bloquea tras 10 intentos en 15 minutos', async () => {
    const limited = makeTestApp({ rateLimits: {} }); // límites reales: 10 auth / 120 escrituras
    try {
      const statuses = [];
      for (let i = 0; i < 11; i++) {
        const r = await request(limited.app)
          .post('/api/auth/login')
          .send({ email: EMAILS.carmelo, password: `incorrecta-${i}` });
        statuses.push(r.status);
        if (i === 10) expect(r.body.error).toMatch(/Demasiados intentos/);
      }
      expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
      expect(statuses[10]).toBe(429);
      // Bloquea esa cuenta desde esa IP, incluso con la contraseña correcta…
      const ok = await request(limited.app)
        .post('/api/auth/login')
        .send({ email: EMAILS.carmelo, password: DEMO_PASSWORD });
      expect(ok.status).toBe(429);
      // …pero no a otra persona en la misma red (NAT del campus).
      const other = await request(limited.app)
        .post('/api/auth/login')
        .send({ email: EMAILS.lucia, password: DEMO_PASSWORD });
      expect(other.status).toBe(200);
    } finally {
      limited.close();
    }
  });
});

describe('registro con rol docente', () => {
  it('no permite autorregistrarse como docente (el rol habilita validar respuestas)', async () => {
    const { app } = makeTestApp();
    const res = await request(app).post('/api/auth/register').send({
      name: 'Falso Docente',
      email: 'falso.docente@example.com',
      password: 'una-clave-larga-123',
      role: 'docente',
    });
    expect(res.status).toBe(400);
  });
});

describe('cuentas demo en producción', () => {
  it('con demoAccounts=false la contraseña demo pública no sirve', async () => {
    const prod = makeTestApp({ demoAccounts: false });
    try {
      const res = await request(prod.app)
        .post('/api/auth/login')
        .send({ email: EMAILS.carlos, password: DEMO_PASSWORD });
      expect(res.status).toBe(401);
    } finally {
      prod.close();
    }
  });
});
