import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chunkForSpeech,
  getSpeechState,
  pauseSpeech,
  pickSpanishVoice,
  prepareForSpeech,
  speak,
  stopSpeech,
} from './speak';

describe('prepareForSpeech', () => {
  it('expande siglas y unidades para pronunciarlas', () => {
    expect(prepareForSpeech('Transformador de 75 kVA según RETIE y CREG')).toBe(
      'Transformador de 75 kilovoltio amperios según Retie y Creg',
    );
    expect(prepareForSpeech('Consumo de 350 kWh, red de 13,2 kV y 10 kW')).toBe(
      'Consumo de 350 kilovatios hora, red de 13,2 kilovoltios y 10 kilovatios',
    );
    expect(prepareForSpeech('Cumple la NTC 2050 y el RETILAP')).toBe(
      'Cumple la ene te ce dos mil cincuenta y el Retilap',
    );
    expect(prepareForSpeech('Medimos 8 Ω en el SPT; 220 V y 60 Hz')).toBe(
      'Medimos 8 ohmios en el ese pe te; 220 voltios y 60 hercios',
    );
  });

  it('quita enlaces, Markdown y emojis', () => {
    expect(prepareForSpeech('**Importante** ⚡ lee https://example.com/x ya')).toBe('Importante lee ya');
  });

  it('no toca palabras comunes', () => {
    expect(prepareForSpeech('A las 8 de la mañana vamos a Neiva')).toBe('A las 8 de la mañana vamos a Neiva');
  });
});

describe('chunkForSpeech', () => {
  it('agrupa frases sin pasar del máximo', () => {
    const text = 'Primera frase. Segunda frase. ' + 'palabra '.repeat(60);
    const chunks = chunkForSpeech(text, 100);
    expect(chunks.every((c) => c.length <= 100)).toBe(true);
    expect(chunks[0]).toBe('Primera frase. Segunda frase.');
  });
});

describe('pickSpanishVoice', () => {
  const v = (lang: string) => ({ lang, name: lang }) as SpeechSynthesisVoice;
  it('prefiere es-CO, luego es-419, es-MX y cualquier español', () => {
    expect(pickSpanishVoice([v('en-US'), v('es-ES'), v('es-CO')])?.lang).toBe('es-CO');
    expect(pickSpanishVoice([v('es-ES'), v('es-MX')])?.lang).toBe('es-MX');
    expect(pickSpanishVoice([v('en-US'), v('es_ES')])?.lang).toBe('es_ES');
    expect(pickSpanishVoice([v('en-US')])).toBeNull();
  });
});

describe('speak', () => {
  afterEach(() => {
    stopSpeech();
    vi.unstubAllGlobals();
  });

  it('lee una sola cosa a la vez y permite pausar y detener', () => {
    const spoken: string[] = [];
    const synth = {
      speak: vi.fn((u: { text: string }) => spoken.push(u.text)),
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: () => [{ lang: 'es-CO', name: 'Salomé' }],
    };
    vi.stubGlobal('speechSynthesis', synth);
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        text: string;
        lang = '';
        voice: unknown = null;
        rate = 1;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(text: string) {
          this.text = text;
        }
      },
    );

    expect(speak('Hola RETIE', 'a')).toBe(true);
    expect(getSpeechState()).toEqual({ ownerId: 'a', status: 'speaking' });
    expect(spoken).toEqual(['Hola Retie']);

    speak('Otro texto', 'b');
    expect(synth.cancel).toHaveBeenCalled();
    expect(getSpeechState().ownerId).toBe('b');

    pauseSpeech();
    expect(getSpeechState().status).toBe('paused');
    stopSpeech();
    expect(getSpeechState()).toEqual({ ownerId: null, status: 'idle' });
  });

  it('devuelve false si el navegador no tiene síntesis de voz', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    // jsdom no define speechSynthesis: "in window" sigue siendo true con undefined, pero no hay Utterance.
    vi.stubGlobal('SpeechSynthesisUtterance', undefined);
    expect(speak('Hola', 'x')).toBe(false);
  });
});
