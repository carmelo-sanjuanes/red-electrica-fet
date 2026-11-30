import { render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SectorNews, { enlaceDeFuente } from './SectorNews';

afterEach(() => {
  vi.unstubAllGlobals();
});

const DIA = 86_400_000;
const iso = (offsetDias: number) => new Date(Date.now() + offsetDias * DIA).toISOString();

function simularFetch(respuesta: unknown, ok = true) {
  const fn = vi.fn(async () => ({ ok, status: ok ? 200 : 404, json: async () => respuesta }) as Response);
  vi.stubGlobal('fetch', fn);
  return fn;
}

const items = [
  {
    id: 'upme-1',
    fuente: 'UPME',
    titulo: 'Circulares 094, 095 y 096 de 2026',
    enlace: 'https://www.upme.gov.co/nosotros/biblioteca-juridica/',
    fecha: iso(-3),
    tipo: 'circular',
    resumen: 'Matriz de comentarios frente a los proyectos de Resolución…',
  },
  {
    id: 'upme-2',
    fuente: 'UPME',
    titulo: 'Proyecto con plazo abierto',
    enlace: 'https://www.upme.gov.co/proyectos/',
    fecha: iso(-1),
    tipo: 'consulta',
    fechaLimiteComentarios: iso(5),
  },
  {
    id: 'upme-3',
    fuente: 'UPME',
    titulo: 'Proyecto con plazo vencido',
    enlace: 'https://www.upme.gov.co/vencido/',
    fecha: iso(-20),
    tipo: 'consulta',
    fechaLimiteComentarios: iso(-2),
  },
  {
    id: 'x',
    fuente: 'UPME',
    titulo: 'Enlace malicioso',
    enlace: 'javascript:alert(1)',
    fecha: iso(-1),
    tipo: 'noticia',
  },
  {
    id: 'y',
    fuente: 'CREG',
    titulo: 'Otro dominio',
    enlace: 'https://creg.gov.co.malo.com/',
    fecha: iso(-1),
    tipo: 'noticia',
  },
];

describe('enlaceDeFuente', () => {
  it('acepta solo https del dominio de la fuente', () => {
    expect(enlaceDeFuente('https://www.creg.gov.co/a', 'CREG')).toBe('https://www.creg.gov.co/a');
    expect(enlaceDeFuente('https://www.upme.gov.co/a', 'CREG')).toBeNull();
    expect(enlaceDeFuente('http://www.upme.gov.co/a', 'UPME')).toBeNull();
    expect(enlaceDeFuente('https://upme.gov.co.malo.com', 'UPME')).toBeNull();
    expect(enlaceDeFuente('https://www.upme.gov.co', 'OTRA')).toBeNull();
  });
});

describe('SectorNews', () => {
  it('muestra titulares con insignia, fecha relativa y enlaces seguros a la fuente', async () => {
    const fetchMock = simularFetch({ generado: iso(0), items });
    render(<SectorNews />);
    expect(screen.getByRole('heading', { name: 'Del sector: UPME y CREG' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/data\/noticias-sector\.json$/), expect.anything());

    const lista = await screen.findByRole('list', { name: 'Últimos titulares' });
    const enlaces = within(lista).getAllByRole('link');
    expect(enlaces.map((a) => a.textContent)).toEqual([
      'Circulares 094, 095 y 096 de 2026 (se abre en el sitio de la UPME)',
      'Proyecto con plazo vencido (se abre en el sitio de la UPME)',
    ]);
    for (const a of enlaces) {
      expect(a).toHaveAttribute('target', '_blank');
      expect(a).toHaveAttribute('rel', 'noopener noreferrer');
      expect(a.getAttribute('href')).toMatch(/^https:\/\/www\.upme\.gov\.co\//);
    }
    expect(within(lista).getByText('hace 3 días')).toBeInTheDocument();
    expect(within(lista).getAllByText('UPME')[0]).toHaveClass('badge');
    expect(screen.queryByText(/Enlace malicioso|Otro dominio/)).not.toBeInTheDocument();
    expect(screen.getByText(/no es un sitio oficial de la FET/)).toBeInTheDocument();
  });

  it('separa los abiertos a comentarios con plazo futuro', async () => {
    simularFetch({ items });
    render(<SectorNews />);
    const titulo = await screen.findByRole('heading', { name: 'Abiertos a comentarios' });
    const bloque = titulo.parentElement!;
    expect(within(bloque).getByRole('link', { name: /Proyecto con plazo abierto/ })).toBeInTheDocument();
    expect(within(bloque).getByText(/faltan 5 días/)).toBeInTheDocument();
    expect(within(bloque).queryByText(/plazo vencido/)).not.toBeInTheDocument();
  });

  it('respeta limit', async () => {
    const muchos = Array.from({ length: 12 }, (_, k) => ({
      id: `n-${k}`,
      fuente: 'CREG',
      titulo: `Resolución ${k}`,
      enlace: `https://creg.gov.co/r/${k}`,
      fecha: iso(-k - 1),
      tipo: 'resolucion',
    }));
    simularFetch({ items: muchos });
    render(<SectorNews limit={5} />);
    const lista = await screen.findByRole('list', { name: 'Últimos titulares' });
    expect(within(lista).getAllByRole('link')).toHaveLength(5);
    expect(within(lista).getAllByRole('link')[0]).toHaveAccessibleName(/^Resolución 0/);
  });

  it('muestra un estado vacío amable', async () => {
    simularFetch({ generado: iso(0), items: [] });
    render(<SectorNews />);
    expect(await screen.findByText(/Todavía no hay titulares del sector/)).toBeInTheDocument();
  });

  it('si falla la carga no muestra nada ni rompe la página', async () => {
    simularFetch(null, false);
    const { container } = render(<SectorNews />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('si fetch rechaza tampoco muestra nada', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('sin red');
      }),
    );
    const { container } = render(<SectorNews />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
