import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DictationButton from './DictationButton';
import { appendDictation } from '../../lib/voice/glossary';
import { FakeRecognition, installFakeRecognition as install } from '../../lib/voice/fakeRecognition';

afterEach(() => {
  vi.unstubAllGlobals();
  FakeRecognition.last = null;
});

function Field() {
  const [value, setValue] = useState('Ya escrito');
  return (
    <>
      <label htmlFor="f">Campo</label>
      <input id="f" value={value} onChange={(e) => setValue(e.target.value)} />
      <DictationButton fieldLabel="el campo" onText={(t) => setValue((v) => appendDictation(v, t))} />
    </>
  );
}

describe('DictationButton', () => {
  it('alterna aria-pressed, agrega el texto sin borrar y anuncia "Transcripción lista"', async () => {
    install();
    const user = userEvent.setup();
    render(<Field />);
    const btn = screen.getByRole('button', { name: 'Dictar por voz el campo' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');

    await user.click(btn);
    // Mismo nombre; el estado lo da aria-pressed (un solo patrón de botón conmutable).
    const stopBtn = screen.getByRole('button', { name: 'Dictar por voz el campo' });
    expect(stopBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Grabando…/)).toBeInTheDocument();

    act(() => FakeRecognition.last!.emit('la puesta tierra', true));
    await user.click(stopBtn);

    expect(screen.getByLabelText('Campo')).toHaveValue('Ya escrito la puesta a tierra');
    // El foco sigue en el botón al detener y procesar (no cae a <body>).
    expect(stopBtn).toHaveFocus();
    expect(screen.getByText('Transcripción lista')).toBeInTheDocument();
  });

  it('sin soporte del navegador se muestra deshabilitado con explicación', async () => {
    const user = userEvent.setup();
    render(<DictationButton onText={vi.fn()} />);
    const btn = screen.getByRole('button', { name: /Dictar por voz \(no disponible\)/ });
    expect(btn).toHaveAttribute('aria-disabled', 'true');
    await user.click(btn);
    expect(screen.getByRole('status')).toHaveTextContent(/no permite dictar por voz/);
  });
});
