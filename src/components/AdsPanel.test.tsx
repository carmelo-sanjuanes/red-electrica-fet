import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Ad } from '../types/community';
import AdsPanel, { safeAdUrl } from './AdsPanel';

const ad: Ad = {
  id: 'ad-1',
  sponsor: 'Voltex',
  kind: 'proveedor',
  title: 'Cables certificados RETIE',
  body: 'Entregas en Huila.',
  cta: 'Pedir cotización',
  url: 'https://voltex.example/catalogo',
  color: '#ffee00',
  createdAt: '2026-01-01T00:00:00.000Z',
};

describe('safeAdUrl', () => {
  it('solo acepta http(s)', () => {
    expect(safeAdUrl('https://a.example/x')).toBe('https://a.example/x');
    expect(safeAdUrl('http://a.example')).toBe('http://a.example/');
    expect(safeAdUrl('javascript:alert(1)')).toBeNull();
    expect(safeAdUrl('data:text/html,hola')).toBeNull();
    expect(safeAdUrl('#')).toBeNull();
    expect(safeAdUrl('')).toBeNull();
  });
});

describe('AdsPanel', () => {
  it('etiqueta "Patrocinado" y enlaza con rel sponsored y aviso de pestaña nueva', () => {
    render(<AdsPanel ads={[ad, { ...ad, id: 'ad-2', url: 'javascript:alert(1)', cta: 'Ver' }]} variant="page" />);
    expect(screen.getAllByText(/Patrocinado ·/)).toHaveLength(2);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('rel', 'sponsored noopener noreferrer');
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAccessibleName(/Pedir cotización.*\(abre en una pestaña nueva\)/);
  });
});
