import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Member } from '../types/community';
import DirectoryView from './DirectoryView';
import { ROLE_BADGE } from './api';

const ana: Member = {
  id: 'm-1',
  name: 'Ana Pérez',
  role: 'egresado',
  headline: 'Diseño de redes de media tensión',
  location: 'Neiva',
  bio: '',
  skills: ['RETIE'],
  color: '#15803d',
  online: false,
  isModerator: false,
  isVerified: false,
  joinedAt: '2026-01-01T00:00:00.000Z',
};

describe('DirectoryView: estados vacíos', () => {
  it('sin miembros ni filtros invita a crear el perfil (no habla de «criterios»)', () => {
    const onRequireAuth = vi.fn();
    render(<DirectoryView members={[]} me={null} loading={false} onMessage={() => {}} onRequireAuth={onRequireAuth} />);
    expect(screen.getByRole('heading', { name: 'Aún no hay miembros en el directorio' })).toBeInTheDocument();
    expect(screen.queryByText(/criterios/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Crear tu perfil' }));
    expect(onRequireAuth).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Compartir la comunidad' })).toBeInTheDocument();
  });

  it('con una búsqueda sin coincidencias ofrece quitar los filtros', () => {
    render(<DirectoryView members={[ana]} me={null} loading={false} onMessage={() => {}} />);
    fireEvent.change(screen.getByLabelText('Buscar miembros'), { target: { value: 'zzz' } });
    expect(screen.getByRole('heading', { name: 'Sin resultados' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    expect(screen.getByRole('heading', { name: 'Ana Pérez' })).toBeInTheDocument();
  });

  it('la tarjeta lleva la clase del rol y la insignia de color', () => {
    render(<DirectoryView members={[ana]} me={null} loading={false} onMessage={() => {}} />);
    expect(document.querySelector('.member-card.role-egresado')).not.toBeNull();
    expect(screen.getByText('Egresado').className).toContain(ROLE_BADGE.egresado);
  });
});
