import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ToolsView from './ToolsView';

describe('ToolsView', () => {
  it('muestra el encabezado y el aviso de cálculos orientativos', () => {
    render(<ToolsView />);
    expect(screen.getByRole('heading', { level: 1, name: 'Calculadoras y normativa' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/verifica con la norma vigente y un profesional matriculado/i);
    expect(screen.getByRole('note')).toHaveTextContent(/no es oficial de la FET/i);
  });

  it('calcula la caída de tensión monofásica (120 V, 20 A, 30 m, 12 AWG cobre)', async () => {
    const user = userEvent.setup();
    render(<ToolsView />);

    await user.type(screen.getByLabelText(/^Tensión/), '120');
    await user.type(screen.getByLabelText(/^Corriente de la carga/), '20');
    await user.type(screen.getByLabelText(/^Longitud del circuito/), '30');
    await user.selectOptions(screen.getByLabelText('Calibre del conductor'), '12 AWG');
    await user.click(screen.getByRole('button', { name: 'Calcular caída de tensión' }));

    const status = screen.getByRole('status');
    // ΔV = 2·20·30·(1,98/304,8) = 7,80 V → 6,50 %
    expect(within(status).getByText('7,8 V')).toBeInTheDocument();
    expect(within(status).getByText('6,5 %')).toBeInTheDocument();
    expect(status).toHaveTextContent(/Supera el 5 %/);
    expect(status).toHaveTextContent(/orientativo/i);
  });

  it('calcula a partir de potencia en trifásico y aluminio', async () => {
    const user = userEvent.setup();
    render(<ToolsView />);

    await user.click(screen.getByRole('radio', { name: 'Trifásico' }));
    await user.click(screen.getByRole('radio', { name: 'Potencia (W)' }));
    await user.click(screen.getByRole('radio', { name: 'Aluminio' }));
    await user.type(screen.getByLabelText(/^Tensión entre líneas/), '480');
    await user.type(screen.getByLabelText(/^Potencia activa/), '83.138,4');
    await user.clear(screen.getByLabelText(/^Factor de potencia/));
    await user.type(screen.getByLabelText(/^Factor de potencia/), '1');
    await user.type(screen.getByLabelText(/^Longitud del circuito/), '100');
    await user.selectOptions(screen.getByLabelText('Calibre del conductor'), '2/0 AWG');
    await user.click(screen.getByRole('button', { name: 'Calcular caída de tensión' }));

    // I = 83.138,4 / (√3·480) = 100 A; ΔV = √3·100·100·(0,159/304,8) = 9,04 V → 1,88 %
    const status = screen.getByRole('status');
    expect(within(status).getByText('100 A')).toBeInTheDocument();
    expect(within(status).getByText('9,04 V')).toBeInTheDocument();
    expect(within(status).getByText('1,88 %')).toBeInTheDocument();
    expect(status).toHaveTextContent(/dentro del 3 %/);
  });

  it('valida los campos vacíos o inválidos con mensajes y sin resultado', async () => {
    const user = userEvent.setup();
    render(<ToolsView />);

    await user.type(screen.getByLabelText(/^Tensión/), 'abc');
    await user.click(screen.getByRole('button', { name: 'Calcular caída de tensión' }));

    const voltage = screen.getByLabelText(/^Tensión/);
    expect(voltage).toHaveAttribute('aria-invalid', 'true');
    expect(voltage).toHaveAccessibleDescription(/La tensión debe ser un número/);
    expect(screen.getByLabelText(/^Corriente de la carga/)).toHaveAccessibleDescription('Escribe la corriente.');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('cambia de pestaña con el teclado y muestra la normativa con fecha de verificación', async () => {
    const user = userEvent.setup();
    render(<ToolsView />);

    screen.getByRole('tab', { name: 'Caída de tensión' }).focus();
    await user.keyboard('{End}');
    const tab = screen.getByRole('tab', { name: 'Normativa' });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(tab).toHaveFocus();
    expect(screen.getByText(/Última verificación/)).toHaveTextContent('30 de noviembre de 2026');
    expect(screen.getByRole('link', { name: /Resolución 40284 de 2026/ })).toHaveAttribute(
      'href',
      expect.stringContaining('minenergia.gov.co'),
    );
  });

  it('calcula la corrección del factor de potencia', async () => {
    const user = userEvent.setup();
    render(<ToolsView initialTab="fp" />);

    await user.type(screen.getByLabelText(/^Potencia activa/), '100');
    await user.type(screen.getByLabelText(/^Factor de potencia actual/), '0,7');
    await user.type(screen.getByLabelText(/^Tensión entre líneas/), '480');
    await user.click(screen.getByRole('button', { name: 'Calcular corrección' }));

    const status = screen.getByRole('status');
    expect(within(status).getByText('69,15 kVAR')).toBeInTheDocument();
    expect(within(status).getByText('796,1 µF')).toBeInTheDocument();
    expect(within(status).getByText('265,4 µF')).toBeInTheDocument();
  });
});
