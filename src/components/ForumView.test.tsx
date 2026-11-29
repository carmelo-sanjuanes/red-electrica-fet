import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ForumReply, ForumThread, ForumThreadDetail, Member } from '../types/community';
import ForumView from './ForumView';

function member(id: string, name: string, role: Member['role'], isModerator = false): Member {
  return {
    id,
    name,
    role,
    headline: '',
    location: 'Neiva',
    bio: '',
    skills: [],
    color: '#15803D',
    online: false,
    isModerator,
    isVerified: true,
    joinedAt: '2026-01-01T00:00:00.000Z',
  };
}

const lucia = member('m-lucia', 'Lucía Ferrer', 'docente');
const carmelo = member('m-carmelo', 'Carmelo Ruiz', 'estudiante');
const carlos = member('m-carlos', 'Carlos Mendoza', 'docente', true);
const valentina = member('m-valentina', 'Valentina Rojas', 'estudiante');
const members = [lucia, carmelo, carlos, valentina];

const thread: ForumThread = {
  id: 'thread-001',
  category: 'puesta-a-tierra',
  title: '¿Qué resistencia de puesta a tierra exige el RETIE?',
  body: 'Tengo una subestación de 112,5 kVA en suelo arcilloso.',
  tags: ['SPT', 'telurómetro'],
  authorId: 'm-carmelo',
  replyCount: 2,
  score: 12,
  myVote: null,
  hasValidated: true,
  lastActivityAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

const other: ForumThread = {
  ...thread,
  id: 'thread-002',
  category: 'protecciones',
  title: 'Coordinación de protecciones en baja tensión',
  body: 'Curvas de disparo de interruptores.',
  tags: [],
  hasValidated: false,
  score: 3,
  replyCount: 0,
};

const validatedReply: ForumReply = {
  id: 'reply-1',
  threadId: 'thread-001',
  authorId: 'm-valentina',
  body: 'Para subestaciones el RETIE pide máximo 10 Ω.',
  score: 5,
  myVote: null,
  validated: true,
  validatedBy: 'm-lucia',
  validatedAt: '2026-03-10T15:00:00.000Z',
  createdAt: '2026-03-09T15:00:00.000Z',
};

const plainReply: ForumReply = {
  ...validatedReply,
  id: 'reply-2',
  body: 'Mide con el método de Wenner.',
  validated: false,
  validatedBy: null,
  validatedAt: null,
  score: 1,
};

const detail: ForumThreadDetail = { thread, replies: [validatedReply, plainReply] };

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } }),
  );
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.startsWith('/api/forum/categories'))
      return jsonResponse(['retie', 'retilap', 'creg', 'puesta-a-tierra', 'protecciones', 'fotovoltaica', 'general']);
    if (url.startsWith('/api/forum/threads/thread-001')) return jsonResponse(detail);
    if (url.startsWith('/api/forum/threads/')) return jsonResponse({ error: 'Hilo no encontrado' }, 404);
    if (url.startsWith('/api/forum/threads')) return jsonResponse([thread, other]);
    return jsonResponse({ error: 'No encontrado' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderForum(props: Partial<Parameters<typeof ForumView>[0]> = {}) {
  const handlers = {
    onOpenThread: vi.fn(),
    onMessage: vi.fn(),
    onRequireAuth: vi.fn(),
    notify: vi.fn(),
  };
  render(<ForumView me={null} members={members} threadId={null} {...handlers} {...props} />);
  return handlers;
}

describe('ForumView — listado', () => {
  it('muestra los hilos con puntaje, respuestas y el sello de validada', async () => {
    const h = renderForum();
    expect(await screen.findByRole('heading', { name: thread.title })).toBeInTheDocument();
    const card = screen.getByRole('article', { name: thread.title });
    expect(within(card).getByText('Tiene Respuesta Técnica Validada')).toBeInTheDocument();
    expect(within(card).getByText(/12 votos, 2 respuestas/)).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: other.title })).queryByText(/Validada/)).toBeNull();

    // Filtros por categoría con los valores de la API
    expect(screen.getByRole('button', { name: 'Puesta a tierra' })).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Más votados' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('sort=top'), expect.anything()));

    await userEvent.click(screen.getByRole('link', { name: thread.title }));
    expect(h.onOpenThread).toHaveBeenCalledWith('thread-001');
  });

  it('busca localmente sin distinguir tildes', async () => {
    renderForum();
    await screen.findByRole('heading', { name: thread.title });
    await userEvent.type(screen.getByLabelText('Buscar en los foros'), 'coordinacion proteccion');
    expect(screen.queryByRole('heading', { name: thread.title })).toBeNull();
    expect(screen.getByRole('heading', { name: other.title })).toBeInTheDocument();
  });

  it('sin sesión, "Hacer una pregunta" pide ingresar', async () => {
    const h = renderForum();
    await userEvent.click(screen.getByRole('button', { name: 'Hacer una pregunta' }));
    expect(h.onRequireAuth).toHaveBeenCalled();
  });

  it('muestra un error con opción de reintentar', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) =>
      String(input).includes('categories') ? jsonResponse([]) : jsonResponse({ error: 'Servidor caído' }, 500),
    );
    renderForum();
    expect(await screen.findByText('Servidor caído')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });
});

describe('ForumView — detalle de hilo', () => {
  it('destaca la respuesta validada con quién la validó', async () => {
    renderForum({ threadId: 'thread-001' });
    expect(await screen.findByRole('heading', { level: 1, name: thread.title })).toBeInTheDocument();
    expect(screen.getByText('Respuesta Técnica Validada')).toBeInTheDocument();
    expect(screen.getByText(/Validada por Lucía Ferrer/)).toBeInTheDocument();
  });

  it('votar sin sesión llama onRequireAuth y la etiqueta anuncia el conteo', async () => {
    const h = renderForum({ threadId: 'thread-001' });
    const up = await screen.findByRole('button', { name: 'Votar a favor, 12 votos' });
    expect(up).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(up);
    expect(h.onRequireAuth).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/forum/vote', expect.anything());
  });

  it('el botón de validar solo aparece para docentes o moderadores', async () => {
    const { unmount } = render(
      <ForumView
        me={carmelo}
        members={members}
        threadId="thread-001"
        onOpenThread={vi.fn()}
        onMessage={vi.fn()}
        notify={vi.fn()}
      />,
    );
    await screen.findByRole('heading', { level: 1, name: thread.title });
    expect(screen.queryByRole('button', { name: /Marcar como Respuesta Técnica Validada/ })).toBeNull();
    unmount();

    render(
      <ForumView
        me={carlos}
        members={members}
        threadId="thread-001"
        onOpenThread={vi.fn()}
        onMessage={vi.fn()}
        notify={vi.fn()}
      />,
    );
    await screen.findByRole('heading', { level: 1, name: thread.title });
    expect(screen.getByRole('button', { name: 'Marcar como Respuesta Técnica Validada' })).toBeInTheDocument();
    // Un solo patrón: el nombre cambia y no se usa aria-pressed (evita «Quitar validación, presionado»).
    expect(screen.getByRole('button', { name: 'Quitar validación' })).not.toHaveAttribute('aria-pressed');
  });

  it('el docente ve "Marcar como Respuesta Técnica Validada"; volver llama onOpenThread(null)', async () => {
    const onOpenThread = vi.fn();
    render(
      <ForumView
        me={lucia}
        members={members}
        threadId="thread-001"
        onOpenThread={onOpenThread}
        onMessage={vi.fn()}
        notify={vi.fn()}
      />,
    );
    await screen.findByRole('heading', { level: 1, name: thread.title });
    expect(
      screen.getAllByRole('button', { name: /Marcar como Respuesta Técnica Validada|Quitar validación/ }).length,
    ).toBe(2);
    await userEvent.click(screen.getByRole('button', { name: 'Volver a los foros' }));
    expect(onOpenThread).toHaveBeenCalledWith(null);
  });

  it('clic en el autor abre un mensaje directo', async () => {
    const h = renderForum({ threadId: 'thread-001' });
    await userEvent.click(await screen.findByRole('button', { name: 'Carmelo Ruiz: enviar mensaje' }));
    expect(h.onMessage).toHaveBeenCalledWith('m-carmelo');
  });

  it('informa cuando el hilo no existe', async () => {
    renderForum({ threadId: 'no-existe' });
    expect(await screen.findByRole('heading', { name: 'Esta pregunta no existe o fue eliminada' })).toBeInTheDocument();
  });
});
