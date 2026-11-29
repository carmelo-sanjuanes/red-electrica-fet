import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeRecognition, installFakeRecognition as install } from './fakeRecognition';
import { useDictation } from './useDictation';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  FakeRecognition.last = null;
});

describe('useDictation', () => {
  it('escucha en es-CO con resultados provisionales y entrega el texto corregido', () => {
    install();
    const onFinal = vi.fn();
    const { result } = renderHook(() => useDictation({ onFinal }));
    expect(result.current.supported).toBe(true);

    act(() => result.current.start());
    const rec = FakeRecognition.last!;
    expect(rec.lang).toBe('es-CO');
    expect(rec.interimResults).toBe(true);
    expect(result.current.status).toBe('listening');

    act(() => rec.emit('transformador de 75', false));
    expect(result.current.interim).toBe('transformador de 75');

    act(() => rec.emit('transformador de 75 kva según el retie', true));
    act(() => result.current.stop());

    expect(onFinal).toHaveBeenCalledWith('transformador de 75 kVA según el RETIE');
    expect(result.current.status).toBe('idle');
    expect(result.current.announcement).toBe('Transcripción lista');
  });

  it('traduce los errores al español', () => {
    install();
    const { result } = renderHook(() => useDictation({ onFinal: vi.fn() }));
    act(() => result.current.start());
    act(() => FakeRecognition.last!.fail('not-allowed'));
    expect(result.current.status).toBe('error');
    expect(result.current.error).toMatch(/Permiso de micrófono denegado/);

    act(() => result.current.start());
    act(() => FakeRecognition.last!.fail('audio-capture'));
    expect(result.current.error).toMatch(/No encontramos un micrófono/);

    act(() => result.current.start());
    act(() => FakeRecognition.last!.fail('network'));
    expect(result.current.error).toMatch(/Sin conexión/);
  });

  it('corta automáticamente a los 60 segundos', () => {
    vi.useFakeTimers();
    install();
    const onFinal = vi.fn();
    const { result } = renderHook(() => useDictation({ onFinal }));
    act(() => result.current.start());
    act(() => FakeRecognition.last!.emit('hola', true));
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(onFinal).toHaveBeenCalledWith('hola');
    expect(result.current.timedOut).toBe(true);
  });

  it('informa que no hay soporte cuando el navegador no tiene reconocimiento', () => {
    const { result } = renderHook(() => useDictation({ onFinal: vi.fn() }));
    expect(result.current.supported).toBe(false);
  });
});

