// Utilidad SOLO para pruebas: SpeechRecognition simulado (resultados, errores y fin a mano).
import { vi } from 'vitest';
import type { RecognitionEventLike, RecognitionLike } from './useDictation';

/** SpeechRecognition simulado: las pruebas disparan resultados, errores y el fin a mano. */
export class FakeRecognition implements RecognitionLike {
  static last: FakeRecognition | null = null;
  lang = '';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((e: RecognitionEventLike) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  onstart: (() => void) | null = null;
  started = false;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    this.started = true;
  }
  stop() {
    this.started = false;
    this.onend?.();
  }
  abort() {
    this.started = false;
  }
  emit(text: string, isFinal: boolean) {
    const result = Object.assign([{ transcript: text }], { isFinal });
    this.onresult?.({ resultIndex: 0, results: [result] });
  }
  fail(code: string) {
    this.onerror?.({ error: code });
    this.onend?.();
  }
}

export function installFakeRecognition() {
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition);
}

