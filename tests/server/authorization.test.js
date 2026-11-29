// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loginAs, makeTestApp } from './helpers.js';

let ctx;
beforeAll(() => {
  ctx = makeTestApp();
});
afterAll(() => ctx.close());

describe('escrituras sin sesión', () => {
  const writes = [
    ['post', '/api/posts', { title: 'Hola', body: 'Mundo' }],
    ['post', '/api/posts/post-001/like', {}],
    ['post', '/api/posts/post-001/comments', { text: 'hola' }],
    ['delete', '/api/posts/post-001', undefined],
    ['post', '/api/messages', { text: 'hola', channelId: 'general-fet' }],
    ['post', '/api/jobs', { kind: 'empleo', title: 'x', description: 'y' }],
    ['post', '/api/jobs/job-001/apply', {}],
    ['post', '/api/courses', { title: 'x', description: 'y' }],
    ['post', '/api/courses/course-001/enroll', {}],
    ['post', '/api/ads', { title: 'x', body: 'y' }],
    ['post', '/api/forum/threads', { category: 'general', title: 'Pregunta larga', body: 'Descripción larga' }],
    ['post', '/api/forum/vote', { targetType: 'thread', targetId: 'thread-001', value: 1 }],
    ['post', '/api/reports', { targetType: 'post', targetId: 'post-001', reason: 'spam spam' }],
  ];
  it.each(writes)('%s %s → 401', async (method, url, body) => {
    const req = request(ctx.app)[method](url).set('Content-Type', 'application/json');
    const res = await (body === undefined ? req : req.send(body));
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Inicia sesión para continuar');
  });

  it('las lecturas de mensajes y conversaciones también exigen sesión', async () => {
    expect((await request(ctx.app).get('/api/messages?channelId=general-fet')).status).toBe(401);
    expect((await request(ctx.app).get('/api/conversations')).status).toBe(401);
  });

  it('las lecturas públicas funcionan sin sesión', async () => {
    for (const url of [
      '/api/members',
      '/api/posts',
      '/api/jobs',
      '/api/courses',
      '/api/ads',
      '/api/channels',
      '/api/forum/threads',
    ]) {
      const res = await request(ctx.app).get(url);
      expect(res.status, url).toBe(200);
    }
  });
});

describe('no se puede suplantar a otro miembro', () => {
  it('ignora authorId/postedBy/instructorId/senderId/userId del cuerpo', async () => {
    const me = await loginAs(ctx.app, 'carmelo');

    const post = await me
      .post('/api/posts')
      .send({ authorId: 'm-carlos', title: 'Mi post', body: 'Contenido', category: 'noticia' });
    expect(post.status).toBe(201);
    expect(post.body.authorId).toBe('m-carmelo');

    const comment = await me.post(`/api/posts/post-001/comments`).send({ authorId: 'm-lucia', text: 'Comentario' });
    expect(comment.status).toBe(201);
    expect(comment.body.comments.at(-1).authorId).toBe('m-carmelo');

    const job = await me
      .post('/api/jobs')
      .send({ kind: 'oferta', title: 'Diseño', description: 'Ofrezco diseño', postedBy: 'm-electrosur' });
    expect(job.status).toBe(201);
    expect(job.body.postedBy).toBe('m-carmelo');

    const denied = await me.post('/api/courses').send({ title: 'Curso', description: 'Descripción' });
    expect(denied.status).toBe(403);
    const hernan = await loginAs(ctx.app, 'hernan');
    const course = await hernan
      .post('/api/courses')
      .send({ title: 'Curso', description: 'Descripción', instructorId: 'm-lucia' });
    expect(course.status).toBe(201);
    expect(course.body.instructorId).toBe('m-hernan');

    const msg = await me.post('/api/messages').send({ senderId: 'm-lucia', text: 'Hola', channelId: 'general-fet' });
    expect(msg.status).toBe(201);
    expect(msg.body.senderId).toBe('m-carmelo');

    const like = await me.post('/api/posts/post-005/like').send({ userId: 'm-hernan' });
    expect(like.body.likedBy).toContain('m-carmelo');
    expect(like.body.likedBy).not.toContain('m-hernan');
  });

  it('un mensaje directo con dmUserA/dmUserB ajenos se rechaza', async () => {
    const me = await loginAs(ctx.app, 'sebastian');
    const res = await me.post('/api/messages').send({ text: 'hola', dmUserA: 'm-carmelo', dmUserB: 'm-lucia' });
    expect(res.status).toBe(403);
  });
});

describe('mensajes directos', () => {
  it('los DM ajenos son inaccesibles', async () => {
    const intruso = await loginAs(ctx.app, 'jorge');
    // m-carmelo ↔ m-lucia tienen DM en la semilla.
    const legacy = await intruso.get('/api/messages?dmUserA=m-carmelo&dmUserB=m-lucia');
    expect(legacy.status).toBe(403);
    const inbox = await intruso.get('/api/messages?dmUserA=m-carmelo');
    expect(inbox.status).toBe(403);
    // withUser solo devuelve el DM entre req.user y ese usuario: jorge ↔ lucia está vacío.
    const mine = await intruso.get('/api/messages?withUser=m-lucia');
    expect(mine.status).toBe(200);
    expect(mine.body).toEqual([]);
    const conv = await intruso.get('/api/conversations');
    expect(conv.body.some((c) => c.lastMessage.dmUserA === 'm-carmelo' || c.lastMessage.dmUserB === 'm-carmelo')).toBe(
      false,
    );
  });

  it('envía, lista, sondea con after y resume conversaciones', async () => {
    const carmelo = await loginAs(ctx.app, 'carmelo');
    const lucia = await loginAs(ctx.app, 'lucia');
    const before = await carmelo.get('/api/messages?withUser=m-lucia');
    expect(before.body.length).toBeGreaterThan(0);
    const last = before.body.at(-1).createdAt;

    const sent = await carmelo.post('/api/messages').send({ text: 'Profe, ya subí el informe', toUserId: 'm-lucia' });
    expect(sent.status).toBe(201);
    expect(sent.body).toMatchObject({
      channelId: null,
      dmUserA: 'm-carmelo',
      dmUserB: 'm-lucia',
      senderId: 'm-carmelo',
    });

    const incremental = await lucia.get(`/api/messages?withUser=m-carmelo&after=${encodeURIComponent(last)}`);
    expect(incremental.status).toBe(200);
    expect(incremental.body.map((m) => m.id)).toEqual([sent.body.id]);

    const conv = await lucia.get('/api/conversations');
    expect(conv.status).toBe(200);
    expect(conv.body[0]).toMatchObject({ withUserId: 'm-carmelo', lastMessage: { id: sent.body.id } });

    const self = await carmelo.post('/api/messages').send({ text: 'yo', toUserId: 'm-carmelo' });
    expect(self.status).toBe(400);
    const tooLong = await carmelo.post('/api/messages').send({ text: 'x'.repeat(2001), channelId: 'general-fet' });
    expect(tooLong.status).toBe(400);
    const badAfter = await carmelo.get('/api/messages?channelId=general-fet&after=ayer');
    expect(badAfter.status).toBe(400);
  });
});

describe('me gusta, postulaciones y borrado', () => {
  it('el like alterna por usuario y no se duplica', async () => {
    const a = await loginAs(ctx.app, 'julian');
    const b = await loginAs(ctx.app, 'daniela');
    const initial = (await request(ctx.app).get('/api/posts/post-009')).body;
    expect(initial.likedBy).not.toContain('m-julian');

    const r1 = await a.post('/api/posts/post-009/like').send({});
    expect(r1.body.likes).toBe(initial.likes + 1);
    expect(r1.body.likedBy.filter((id) => id === 'm-julian')).toHaveLength(1);

    const [r2, r3] = await Promise.all([
      b.post('/api/posts/post-009/like').send({}),
      a.post('/api/posts/post-009/like').send({}),
    ]);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    const final = (await request(ctx.app).get('/api/posts/post-009')).body;
    expect(final.likedBy).toContain('m-daniela');
    expect(final.likedBy).not.toContain('m-julian');
    expect(final.likes).toBe(final.likedBy.length);
  });

  it('postularse es idempotente', async () => {
    const me = await loginAs(ctx.app, 'andres');
    const r1 = await me.post('/api/jobs/job-003/apply').send({});
    const r2 = await me.post('/api/jobs/job-003/apply').send({});
    expect(r1.status).toBe(200);
    expect(r2.body.applicants).toBe(r1.body.applicants);
    expect(r2.body.applicantIds.filter((id) => id === 'm-andres')).toHaveLength(1);
    const own = await (await loginAs(ctx.app, 'electrosur')).post('/api/jobs/job-001/apply').send({});
    expect(own.status).toBe(400);
  });

  it('solo el autor o un moderador pueden borrar', async () => {
    const author = await loginAs(ctx.app, 'camila');
    const other = await loginAs(ctx.app, 'valentina');
    const mod = await loginAs(ctx.app, 'carlos');

    const p1 = (await author.post('/api/posts').send({ title: 'Borrable', body: 'Texto' })).body;
    expect((await other.delete(`/api/posts/${p1.id}`).set('Content-Type', 'application/json')).status).toBe(403);
    expect((await author.delete(`/api/posts/${p1.id}`).set('Content-Type', 'application/json')).status).toBe(200);
    expect((await request(ctx.app).get(`/api/posts/${p1.id}`)).status).toBe(404);

    const p2 = (await author.post('/api/posts').send({ title: 'Otro', body: 'Texto' })).body;
    const withComment = (await other.post(`/api/posts/${p2.id}/comments`).send({ text: 'comentario' })).body;
    const cid = withComment.comments[0].id;
    expect(
      (await mod.delete(`/api/posts/${p2.id}/comments/${cid}`).set('Content-Type', 'application/json')).body.comments,
    ).toHaveLength(0);
    expect((await mod.delete(`/api/posts/${p2.id}`).set('Content-Type', 'application/json')).status).toBe(200);

    const job = (await author.post('/api/jobs').send({ kind: 'demanda', title: 'Busco', description: 'Necesito' }))
      .body;
    expect((await other.delete(`/api/jobs/${job.id}`).set('Content-Type', 'application/json')).status).toBe(403);
    expect((await author.delete(`/api/jobs/${job.id}`).set('Content-Type', 'application/json')).status).toBe(200);
  });

  it('valida enums obligatorios y longitudes', async () => {
    const me = await loginAs(ctx.app, 'carmelo');
    const kind = await me.post('/api/jobs').send({ kind: 'trabajo', title: 'x', description: 'y' });
    expect(kind.status).toBe(400);
    expect(kind.body.fields.kind).toBeDefined();
    const title = await me.post('/api/posts').send({ title: 'x'.repeat(141), body: 'y' });
    expect(title.status).toBe(400);
    expect(title.body.fields.title).toMatch(/140/);
    const tags = await me
      .post('/api/posts')
      .send({ title: 'x', body: 'y', tags: Array.from({ length: 9 }, (_, i) => `t${i}`) });
    expect(tags.status).toBe(400);
    const empty = await me.post('/api/posts').send({ title: '   ', body: 'y' });
    expect(empty.status).toBe(400);
    expect(empty.body.error).toMatch(/obligatorio/);
  });
});
