import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import AuthDialog, { validateLogin, validateRegister } from './AuthDialog';
import type { Member } from '../../types/community';

const USER: Member = {
  id: 'm-carmelo',
  name: 'Carmelo Ruiz',
  role: 'estudiante',
  headline: '',
  location: 'Neiva',
  bio: '',
  skills: [],
  color: '#0369A1',
  online: true,
  isModerator: false,
  isVerified: true,
  joinedAt: '2026-01-01T00:00:00Z',
};

function Harness({ onAuthenticated = vi.fn() }: { onAuthenticated?: (u: Member) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir ingreso
      </button>
      <AuthDialog open={open} onClose={() => setOpen(false)} onAuthenticated={onAuthenticated} />
    </>
  );
}

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openDialog(props: Parameters<typeof Harness>[0] = {}) {
  const user = userEvent.setup();
  render(<Harness {...props} />);
  const opener = screen.getByRole('button', { name: 'Abrir ingreso' });
  await user.click(opener);
  const dialog = await screen.findByRole('dialog', { name: /ingresar/i });
  return { user, opener, dialog };
}

describe('validaciones', () => {
  it('ingreso: correo y contraseña obligatorios', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: expect.any(String),
      password: expect.any(String),
    });
    expect(validateLogin({ email: 'no-es-correo', password: 'x' }).email).toMatch(/válido/);
    expect(validateLogin({ email: 'a@fet.edu.co', password: 'x' })).toEqual({});
  });

  it('registro: contraseña ≥ 10, rol y autorización de datos obligatorios', () => {
    const e = validateRegister({
      name: 'Al',
      email: 'a@b.co',
      password: 'corta',
      role: '',
      headline: '',
      organization: '',
      location: '',
      consent: false,
    });
    expect(Object.keys(e).sort()).toEqual(['consent', 'name', 'password', 'role']);
    expect(e.password).toMatch(/10/);
    expect(e.consent).toMatch(/datos personales/);
  });
});

describe('AuthDialog', () => {
  it('es un diálogo modal accesible que enfoca el primer campo', async () => {
    const { dialog } = await openDialog();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText(/correo electrónico/i)).toHaveFocus();
    expect(screen.getByRole('tab', { name: /ingresar/i })).toHaveAttribute('aria-selected', 'true');
    expect(dialog).toHaveTextContent('FET-demo-2026');
  });

  it('valida en el cliente y marca los campos con aria-invalid + aria-describedby', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { user } = await openDialog();
    await user.click(screen.getByRole('button', { name: /^ingresar$/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/2 campos/);
    const email = screen.getByLabelText(/correo electrónico/i);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription(/escribe tu correo/i);
    expect(email).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('muestra errores por campo que devuelve el servidor (fields)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(409, {
          error: 'Ya existe una cuenta con ese correo',
          fields: { email: 'Ya existe una cuenta con ese correo' },
        }),
      ),
    );
    const { user } = await openDialog();
    await user.click(screen.getByRole('tab', { name: /crear cuenta/i }));
    await user.type(screen.getByLabelText(/nombre completo/i), 'Ana Rojas');
    await user.type(screen.getByLabelText(/correo electrónico/i), 'ana@fet.edu.co');
    await user.type(screen.getByLabelText(/^contraseña/i), 'una-frase-larga');
    await user.selectOptions(screen.getByLabelText(/rol en la comunidad/i), 'estudiante');
    expect(screen.getByLabelText(/rol en la comunidad/i)).toHaveAccessibleDescription(/moderación/);
    await user.click(screen.getByLabelText(/autorizo/i));
    await user.click(screen.getByRole('button', { name: /^crear cuenta$/i }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Ya existe una cuenta con ese correo'));
    const email = screen.getByLabelText(/correo electrónico/i);
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription(/ya existe una cuenta/i);
  });

  it('el registro exige la autorización de datos (Ley 1581) y enlaza el aviso de privacidad', async () => {
    const { user } = await openDialog();
    await user.click(screen.getByRole('tab', { name: /crear cuenta/i }));
    await user.click(screen.getByRole('button', { name: /^crear cuenta$/i }));
    expect(screen.getByLabelText(/autorizo/i)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/autorizo/i)).toHaveAccessibleDescription(/datos personales/);
    await user.click(screen.getByRole('button', { name: /leer el aviso de privacidad/i }));
    expect(screen.getByRole('region', { name: /aviso de privacidad/i })).toHaveTextContent(/revisión jurídica/);
    expect(screen.getByRole('region', { name: /aviso de privacidad/i })).toHaveTextContent(/NIT 813008121-9/);
  });

  it('ingresa con el servidor y entrega el usuario', async () => {
    const onAuthenticated = vi.fn();
    const fetchMock = vi.fn(async () => jsonResponse(200, { user: USER }));
    vi.stubGlobal('fetch', fetchMock);
    const { user } = await openDialog({ onAuthenticated });
    await user.type(screen.getByLabelText(/correo electrónico/i), 'carmelo.ruiz@fet.edu.co');
    await user.type(screen.getByLabelText(/^contraseña/i), 'FET-demo-2026');
    await user.click(screen.getByRole('button', { name: /^ingresar$/i }));
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalledWith(USER, 'login'));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/auth/login');
    expect(JSON.parse(String(init.body))).toEqual({ email: 'carmelo.ruiz@fet.edu.co', password: 'FET-demo-2026' });
  });

  it('el botón de mostrar contraseña alterna el tipo del campo', async () => {
    const { user } = await openDialog();
    const pw = screen.getByLabelText(/^contraseña/i);
    expect(pw).toHaveAttribute('type', 'password');
    const toggle = screen.getByRole('button', { name: /mostrar contraseña/i });
    await user.click(toggle);
    expect(pw).toHaveAttribute('type', 'text');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  it('atrapa el foco con Tab y Mayús+Tab', async () => {
    const { user, dialog } = await openDialog();
    const close = screen.getByRole('button', { name: /cerrar/i });
    close.focus();
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
    // Recorre más controles de los que tiene el diálogo: el foco nunca sale.
    for (let i = 0; i < 15; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it('Escape cierra y devuelve el foco al disparador', async () => {
    const { user, opener } = await openDialog();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('las pestañas se recorren con flechas', async () => {
    const { user } = await openDialog();
    const loginTab = screen.getByRole('tab', { name: /ingresar/i });
    loginTab.focus();
    await user.keyboard('{ArrowRight}');
    const registerTab = screen.getByRole('tab', { name: /crear cuenta/i });
    expect(registerTab).toHaveAttribute('aria-selected', 'true');
    expect(registerTab).toHaveFocus();
    expect(screen.getByLabelText(/nombre completo/i)).toBeInTheDocument();
  });
});
