import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Channel, Member, Message } from '../types/community';
import ChatView, { THREAD_POLL_MS, mergeMessages } from './ChatView';

const me: Member = {
  id: 'm-carmelo',
  name: 'Carmelo Ruiz',
  role: 'estudiante',
  headline: '',
  location: 'Neiva',
  bio: '',
  skills: [],
  color: '#15803D',
  online: true,
  isModerator: false,
  isVerified: true,
  joinedAt: '2026-01-01T00:00:00.000Z',
};
const lucia: Member = { ...me, id: 'm-lucia', name: 'Lucía Ferrer', role: 'docente' };
const channels: Channel[] = [{ id: 'general', name: 'general', description: 'Charla general', icon: 'hash' }];

function msg(id: string, senderId: string, text: string, createdAt: string): Message {
  return { id, channelId: 'general', dmUserA: null, dmUserB: null, senderId, text, createdAt };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('ChatView sin sesión', () => {
  it('invita a ingresar y no consulta mensajes', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const onRequireAuth = vi.fn();
    render(
      <ChatView
        me={null}
        members={[]}
        channels={channels}
        target={null}
        onRequireAuth={onRequireAuth}
        notify={vi.fn()}
      />,
    );
    expect(screen.getByText('Ingresa para ver y enviar mensajes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(onRequireAuth).toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ChatView con sesión', () => {
  it('carga el canal, sondea con ?after= y anuncia solo los mensajes nuevos de otros', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const history = [msg('1', 'm-lucia', 'Hola a todos', '2026-03-01T10:00:00.000Z')];
    let poll = 0;
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.startsWith('/api/conversations')
        ? []
        : url.includes('after=')
          ? poll++ === 0
            ? [msg('2', 'm-lucia', '¿Alguien tiene telurómetro?', '2026-03-01T10:05:00.000Z')]
            : []
          : history;
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ChatView me={me} members={[me, lucia]} channels={channels} target={null} notify={vi.fn()} />);
    const log = await screen.findByRole('log', { name: 'Mensajes de #general' });
    expect(log).toHaveAttribute('tabindex', '0');
    expect(await screen.findByText('Hola a todos')).toBeInTheDocument();
    // El historial no se anuncia
    expect(screen.queryByText(/Nuevo mensaje de/)).toBeNull();

    await act(async () => {
      vi.advanceTimersByTime(THREAD_POLL_MS);
    });
    await waitFor(() =>
      expect(screen.getByText('Nuevo mensaje de Lucía Ferrer: ¿Alguien tiene telurómetro?')).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/messages?channelId=general&after=2026-03-01T10%3A00%3A00.000Z'),
      expect.anything(),
    );
  });

  it('envía sin senderId y muestra "No se envió · Reintentar" si falla', async () => {
    const posts: unknown[] = [];
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') {
        posts.push(JSON.parse(String(init.body)));
        return Promise.resolve(new Response(JSON.stringify({ error: 'Sin conexión' }), { status: 503 }));
      }
      return Promise.resolve(new Response('[]', { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<ChatView me={me} members={[me, lucia]} channels={channels} target={null} notify={vi.fn()} />);
    const input = await screen.findByLabelText('Escribe en #general');
    await userEvent.type(input, 'Hola{Enter}');
    expect(await screen.findByText('No se envió')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(posts[0]).toEqual({ text: 'Hola', channelId: 'general' });
  });
});

describe('mergeMessages', () => {
  it('deduplica por id y ordena por fecha', () => {
    const a = msg('a', 'x', 'uno', '2026-01-01T00:00:00Z');
    const b = msg('b', 'x', 'dos', '2026-01-01T00:01:00Z');
    expect(mergeMessages([a], [b, a]).map((m) => m.id)).toEqual(['a', 'b']);
  });
});
