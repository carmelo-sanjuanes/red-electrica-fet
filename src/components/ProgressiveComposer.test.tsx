import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '../types/community';
import ProgressiveComposer, { canCompose } from './ProgressiveComposer';

const base: Member = {
  id: 'm-x',
  name: 'Persona',
  role: 'estudiante',
  headline: '',
  location: '',
  bio: '',
  skills: [],
  color: '#15803D',
  online: true,
  isModerator: false,
  isVerified: true,
  joinedAt: '2026-01-01T00:00:00.000Z',
};

afterEach(() => vi.unstubAllGlobals());

describe('canCompose', () => {
  it('limita anuncios y cursos por rol', () => {
    expect(canCompose('ad', base)).toBe(false);
    expect(canCompose('ad', { ...base, role: 'empresa' })).toBe(true);
    expect(canCompose('ad', { ...base, role: 'empresa', isVerified: false })).toBe(false);
    expect(canCompose('ad', { ...base, isModerator: true })).toBe(true);
    expect(canCompose('course', { ...base, role: 'docente' })).toBe(true);
    expect(canCompose('course', base)).toBe(false);
    expect(canCompose('post', null)).toBe(true);
  });
});

describe('ProgressiveComposer', () => {
  it('muestra solo los tipos permitidos al rol', () => {
    render(<ProgressiveComposer open me={base} onClose={vi.fn()} onPublished={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Una noticia o novedad/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Un anuncio de aliado/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Un curso o formación/ })).toBeNull();
  });

  it('publica sin authorId y marca los errores por campo', async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        return Promise.resolve(
          new Response(JSON.stringify({ error: 'Revisa los datos', fields: { title: 'El título es muy corto' } }), {
            status: 400,
          }),
        );
      }),
    );
    const user = userEvent.setup();
    render(<ProgressiveComposer open initialKind="post" me={base} onClose={vi.fn()} onPublished={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Noticia del sector/ }));
    await user.type(screen.getByRole('textbox', { name: '¿Cuál es el titular?' }), 'Hola');
    await user.click(screen.getByRole('button', { name: /Continuar/ }));
    await user.type(screen.getByRole('textbox', { name: 'Cuéntale a la comunidad.' }), 'Texto de la noticia');
    await user.click(screen.getByRole('button', { name: /Continuar/ }));
    await user.click(screen.getByRole('button', { name: 'Prefiero omitirlo' })); // fotos y videos
    await user.click(screen.getByRole('button', { name: 'Prefiero omitirlo' })); // etiquetas
    await user.click(screen.getByRole('button', { name: 'Sí, publicar' }));

    expect(await screen.findByText('El título es muy corto')).toBeInTheDocument();
    expect(bodies[0]).not.toHaveProperty('authorId');
    expect(screen.getByRole('button', { name: /Revisar Titular/ })).toHaveAccessibleDescription(
      'El título es muy corto',
    );

    await user.click(screen.getByRole('button', { name: /Revisar Titular/ }));
    const field = screen.getByRole('textbox', { name: '¿Cuál es el titular?' });
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('El título es muy corto');
  });

  it('sin sesión, el botón de publicar pide ingresar', async () => {
    const onRequireAuth = vi.fn();
    const user = userEvent.setup();
    render(
      <ProgressiveComposer
        open
        initialKind="post"
        me={null}
        onClose={vi.fn()}
        onPublished={vi.fn()}
        onRequireAuth={onRequireAuth}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Evento/ }));
    await user.type(screen.getByRole('textbox', { name: '¿Cuál es el titular?' }), 'Feria eléctrica');
    await user.click(screen.getByRole('button', { name: /Continuar/ }));
    await user.type(screen.getByRole('textbox', { name: 'Cuéntale a la comunidad.' }), 'En Neiva');
    await user.click(screen.getByRole('button', { name: /Continuar/ }));
    await user.click(screen.getByRole('button', { name: 'Prefiero omitirlo' })); // fotos y videos
    await user.click(screen.getByRole('button', { name: 'Prefiero omitirlo' })); // etiquetas
    await user.click(screen.getByRole('button', { name: 'Ingresar para publicar' }));
    expect(onRequireAuth).toHaveBeenCalled();
  });

  it('agrega un video de YouTube a la noticia y lo envía', async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(String(init?.body)));
        return Promise.resolve(new Response(JSON.stringify({ error: 'Detente aquí' }), { status: 400 }));
      }),
    );
    const user = userEvent.setup();
    render(<ProgressiveComposer open initialKind="post" me={base} onClose={vi.fn()} onPublished={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Noticia del sector/ }));
    await user.type(screen.getByRole('textbox', { name: '¿Cuál es el titular?' }), 'Video de la feria');
    await user.click(screen.getByRole('button', { name: /Continuar/ }));
    await user.type(screen.getByRole('textbox', { name: 'Cuéntale a la comunidad.' }), 'Miren este video');
    await user.click(screen.getByRole('button', { name: /Continuar/ }));
    // El paso enfoca su primer botón al aparecer: se espera antes de escribir.
    await waitFor(() => expect(screen.getByRole('button', { name: /Agregar fotos/ })).toHaveFocus());
    await user.type(
      screen.getByRole('textbox', { name: 'O pega un enlace de YouTube o Vimeo' }),
      'https://youtu.be/dQw4w9WgXcQ',
    );
    await user.click(screen.getByRole('button', { name: /^Agregar$/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Video enlazado.');
    await user.click(screen.getByRole('button', { name: /Continuar/ }));
    await user.click(screen.getByRole('button', { name: 'Prefiero omitirlo' }));
    expect(screen.getByText('1 video')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sí, publicar' }));
    await screen.findByText('Detente aquí');
    expect(bodies[0]).toMatchObject({ media: [{ kind: 'youtube', id: 'dQw4w9WgXcQ' }] });
  });

  it('a un estudiante que abre "anuncio" le explica el permiso', () => {
    render(<ProgressiveComposer open initialKind="ad" me={base} onClose={vi.fn()} onPublished={vi.fn()} />);
    expect(screen.getByRole('heading', { name: 'Esta publicación requiere otro tipo de cuenta' })).toBeInTheDocument();
  });
});
