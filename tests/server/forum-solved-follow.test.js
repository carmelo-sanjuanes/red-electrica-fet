// @vitest-environment node
// Foros: «Marcar como resuelta» (autor del hilo o moderación) y «Seguir hilo» con respuestas nuevas.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { loginAs, makeTestApp } from './helpers.js';

let ctx;
beforeAll(() => {
  ctx = makeTestApp();
});
afterAll(() => ctx.close());

/** Las marcas de tiempo son ISO con milisegundos: una pausa corta evita empates. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

async function newThread(agent, title = '¿Qué calibre uso para un circuito de 30 A?') {
  const res = await agent.post('/api/forum/threads').send({
    category: 'general',
    title,
    body: 'Circuito ramal en tubería EMT, 15 m de longitud, temperatura ambiente 35 °C.',
  });
  expect(res.status).toBe(201);
  return res.body;
}

async function reply(agent, threadId, body = 'Revisa la tabla 310-16 de la NTC 2050.') {
  const res = await agent.post(`/api/forum/threads/${threadId}/replies`).send({ body });
  expect(res.status).toBe(201);
  return res.body.replies.find((r) => r.body === body);
}

describe('marcar como resuelta', () => {
  it('el autor marca y desmarca; la serialización incluye solvedReplyId', async () => {
    const author = await loginAs(ctx.app, 'andres');
    const helper = await loginAs(ctx.app, 'daniela');
    const t = await newThread(author);
    expect(t.solvedReplyId).toBeNull();
    const r1 = await reply(helper, t.id, 'Usa 10 AWG en cobre THHN.');
    const r2 = await reply(helper, t.id, 'Aplica el factor de corrección por temperatura.');

    const marked = await author.post(`/api/forum/threads/${t.id}/solved`).send({ replyId: r2.id });
    expect(marked.status).toBe(200);
    expect(marked.body.thread.solvedReplyId).toBe(r2.id);
    // La resuelta va primero (no hay validada en este hilo).
    expect(marked.body.replies[0].id).toBe(r2.id);

    // Cambiar de respuesta reemplaza la anterior (una por hilo).
    const swapped = await author.post(`/api/forum/threads/${t.id}/solved`).send({ replyId: r1.id });
    expect(swapped.body.thread.solvedReplyId).toBe(r1.id);

    const list = await request(ctx.app).get('/api/forum/threads?status=resueltas');
    expect(list.status).toBe(200);
    expect(list.body.map((x) => x.id)).toContain(t.id);
    expect(list.body.every((x) => x.solvedReplyId)).toBe(true);

    const unmarked = await author.delete(`/api/forum/threads/${t.id}/solved`).set('Content-Type', 'application/json');
    expect(unmarked.status).toBe(200);
    expect(unmarked.body.thread.solvedReplyId).toBeNull();
    const after = await request(ctx.app).get('/api/forum/threads?status=resueltas');
    expect(after.body.map((x) => x.id)).not.toContain(t.id);
  });

  it('solo el autor o un moderador: 403 a otras personas, incluso docentes', async () => {
    const author = await loginAs(ctx.app, 'valentina');
    const helper = await loginAs(ctx.app, 'julian');
    const t = await newThread(author, '¿Cómo mido la resistividad del terreno?');
    const r = await reply(helper, t.id, 'Con el método de Wenner a varias separaciones.');

    const docente = await loginAs(ctx.app, 'lucia');
    const stranger = await loginAs(ctx.app, 'sebastian');
    for (const agent of [docente, stranger, helper]) {
      const res = await agent.post(`/api/forum/threads/${t.id}/solved`).send({ replyId: r.id });
      expect(res.status).toBe(403);
    }
    expect((await request(ctx.app).post(`/api/forum/threads/${t.id}/solved`).send({ replyId: r.id })).status).toBe(401);

    const mod = await loginAs(ctx.app, 'carlos');
    const byMod = await mod.post(`/api/forum/threads/${t.id}/solved`).send({ replyId: r.id });
    expect(byMod.status).toBe(200);
    expect(byMod.body.thread.solvedReplyId).toBe(r.id);

    const del = await stranger.delete(`/api/forum/threads/${t.id}/solved`).set('Content-Type', 'application/json');
    expect(del.status).toBe(403);
    const delMod = await mod.delete(`/api/forum/threads/${t.id}/solved`).set('Content-Type', 'application/json');
    expect(delMod.status).toBe(200);
  });

  it('valida la respuesta: obligatoria y del mismo hilo; no altera la Respuesta Técnica Validada', async () => {
    const author = await loginAs(ctx.app, 'camila');
    const helper = await loginAs(ctx.app, 'jorge');
    const t = await newThread(author, '¿Qué DPS instalo en el tablero general?');
    const r = await reply(helper, t.id, 'Un DPS tipo 2 coordinado con el de acometida.');

    const missing = await author.post(`/api/forum/threads/${t.id}/solved`).send({});
    expect(missing.status).toBe(400);
    expect(missing.body.fields.replyId).toBeTruthy();

    const foreign = await author.post(`/api/forum/threads/${t.id}/solved`).send({ replyId: 'reply-no-existe' });
    expect(foreign.status).toBe(404);
    expect((await author.post('/api/forum/threads/no-existe/solved').send({ replyId: r.id })).status).toBe(404);

    // Un docente valida otra respuesta: ambas marcas conviven y la validada sigue primero.
    const r2 = await reply(helper, t.id, 'Verifica el nivel de protección Up frente a los equipos.');
    await author.post(`/api/forum/threads/${t.id}/solved`).send({ replyId: r.id });
    const lucia = await loginAs(ctx.app, 'lucia');
    const validated = await lucia.post(`/api/forum/replies/${r2.id}/validate`).send({});
    expect(validated.status).toBe(200);
    expect(validated.body.thread).toMatchObject({ hasValidated: true, solvedReplyId: r.id });
    expect(validated.body.replies.map((x) => x.id)).toEqual([r2.id, r.id]);
  });

  it('filtra «Sin respuesta»', async () => {
    const author = await loginAs(ctx.app, 'hernan');
    const t = await newThread(author, '¿Hay guía de RETILAP para alumbrado de túneles?');
    const res = await request(ctx.app).get('/api/forum/threads?status=sin-respuesta');
    expect(res.status).toBe(200);
    expect(res.body.map((x) => x.id)).toContain(t.id);
    expect(res.body.every((x) => x.replyCount === 0)).toBe(true);
    expect((await request(ctx.app).get('/api/forum/threads?status=otra')).status).toBe(400);
  });

  it('si se borra la respuesta marcada, el hilo vuelve a quedar sin resolver', async () => {
    const author = await loginAs(ctx.app, 'andres');
    const helper = await loginAs(ctx.app, 'daniela');
    const t = await newThread(author, '¿Puedo compartir neutro entre dos circuitos?');
    const r = await reply(helper, t.id, 'No: cada circuito ramal lleva su propio neutro.');
    await author.post(`/api/forum/threads/${t.id}/solved`).send({ replyId: r.id });
    const db = ctx.app.locals.db;
    db.prepare('DELETE FROM forum_replies WHERE id = ?').run(r.id);
    expect(db.prepare('SELECT solved_reply_id FROM forum_threads WHERE id = ?').pluck().get(t.id)).toBeNull();
    // Borrar el hilo completo también limpia sus seguimientos.
    db.prepare('DELETE FROM forum_threads WHERE id = ?').run(t.id);
    expect(db.prepare('SELECT COUNT(*) FROM forum_follows WHERE thread_id = ?').pluck().get(t.id)).toBe(0);
  });
});

describe('seguir hilo', () => {
  it('crear o responder sigue automáticamente; seguir y dejar de seguir', async () => {
    const author = await loginAs(ctx.app, 'sebastian');
    const t = await newThread(author, '¿Cada cuánto se mantiene un SPT?');
    expect(t.following).toBe(true);
    expect((await request(ctx.app).get(`/api/forum/threads/${t.id}`)).body.thread.following).toBeNull();

    const helper = await loginAs(ctx.app, 'julian');
    expect((await helper.get(`/api/forum/threads/${t.id}`)).body.thread.following).toBe(false);
    await reply(helper, t.id, 'Al menos una vez al año, con medición documentada.');
    expect((await helper.get(`/api/forum/threads/${t.id}`)).body.thread.following).toBe(true);

    const off = await helper.delete(`/api/forum/threads/${t.id}/follow`).set('Content-Type', 'application/json');
    expect(off.status).toBe(200);
    expect(off.body).toEqual({ threadId: t.id, following: false });
    expect((await helper.get('/api/forum/following')).body.map((x) => x.id)).not.toContain(t.id);

    const on = await helper.post(`/api/forum/threads/${t.id}/follow`).send({});
    expect(on.body).toEqual({ threadId: t.id, following: true });
    // Idempotente.
    expect((await helper.post(`/api/forum/threads/${t.id}/follow`).send({})).status).toBe(200);
    expect((await helper.get('/api/forum/following')).body.filter((x) => x.id === t.id)).toHaveLength(1);

    expect((await helper.post('/api/forum/threads/no-existe/follow').send({})).status).toBe(404);
    expect((await request(ctx.app).post(`/api/forum/threads/${t.id}/follow`).send({})).status).toBe(401);
    expect((await request(ctx.app).get('/api/forum/following')).status).toBe(401);
  });

  it('cuenta respuestas nuevas de otras personas desde la última visita', async () => {
    const author = await loginAs(ctx.app, 'camila');
    const t = await newThread(author, '¿Qué factor de potencia exige la CREG?');
    const a = await loginAs(ctx.app, 'jorge');
    const b = await loginAs(ctx.app, 'hernan');
    await tick();
    await reply(a, t.id, 'Se penaliza la energía reactiva por encima del 50 % de la activa.');
    await reply(b, t.id, 'Revisa la Resolución CREG 015 de 2018.');
    // Las respuestas propias no cuentan como nuevas.
    await reply(author, t.id, 'Gracias, lo reviso.');
    await tick();
    await reply(a, t.id, 'Y considera bancos de condensadores automáticos.');

    const following = await author.get('/api/forum/following');
    expect(following.status).toBe(200);
    const item = following.body.find((x) => x.id === t.id);
    // Responder actualiza la última visita: solo cuenta la respuesta posterior.
    expect(item).toMatchObject({ newReplies: 1, following: true, replyCount: 4 });
    expect(typeof item.lastSeenAt).toBe('string');

    // Abrir el hilo registra la visita.
    await tick();
    await author.get(`/api/forum/threads/${t.id}`);
    const seen = await author.get('/api/forum/following');
    expect(seen.body.find((x) => x.id === t.id).newReplies).toBe(0);

    await tick();
    await reply(b, t.id, 'Un analizador de redes te da el perfil diario.');
    const again = await author.get('/api/forum/following');
    expect(again.body.find((x) => x.id === t.id).newReplies).toBe(1);
    // Primero los hilos con novedades.
    const flags = again.body.map((x) => x.newReplies > 0);
    expect(flags).toEqual([...flags].sort((p, q) => Number(q) - Number(p)));

    // Quien no sigue el hilo no registra visitas.
    const other = await loginAs(ctx.app, 'lucia');
    await other.get(`/api/forum/threads/${t.id}`);
    expect((await other.get('/api/forum/following')).body.map((x) => x.id)).not.toContain(t.id);
  });
});
