// Dictado por voz con el reconocimiento del navegador (Web Speech API), PLAN §5.1.
// Sin servicios propios: Chrome/Edge envían el audio al servicio de su fabricante; Safari reconoce
// en el dispositivo o en Apple; Firefox no lo implementa (supported = false).
import { useCallback, useEffect, useRef, useState } from 'react';
import { postprocessTranscript } from './glossary';

// ---- Tipos mínimos (lib.dom no incluye SpeechRecognition) ----

export interface RecognitionAlternativeLike {
  transcript: string;
}
export interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: RecognitionAlternativeLike;
}
export interface RecognitionEventLike {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: RecognitionResultLike };
}
export interface RecognitionErrorEventLike {
  readonly error: string;
}
export interface RecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEventLike) => void) | null;
  onerror: ((e: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type RecognitionCtor = new () => RecognitionLike;

export function getRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isDictationSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export type DictationStatus = 'idle' | 'listening' | 'processing' | 'error';

export const DICTATION_LIMIT_MS = 60_000;

/** Mensajes en español para cada error del reconocimiento. */
export function dictationErrorText(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Permiso de micrófono denegado. Actívalo en la configuración del navegador (icono del candado) o escribe el texto.';
    case 'audio-capture':
      return 'No encontramos un micrófono. Conecta uno o escribe el texto.';
    case 'network':
      return 'Sin conexión: el dictado del navegador necesita internet. Escribe el texto o inténtalo más tarde.';
    case 'no-speech':
      return 'No se oyó voz. Acércate al micrófono e inténtalo de nuevo.';
    case 'language-not-supported':
      return 'Tu navegador no reconoce español de Colombia. Escribe el texto.';
    default:
      return 'El dictado se interrumpió. Inténtalo de nuevo o escribe el texto.';
  }
}

export interface UseDictationOptions {
  /** Recibe el texto final ya corregido (siglas y unidades). */
  onFinal: (text: string) => void;
  lang?: string;
  maxMs?: number;
}

export interface Dictation {
  supported: boolean;
  status: DictationStatus;
  /** Texto provisional mientras se escucha. */
  interim: string;
  error: string | null;
  /** Mensaje para la región aria-live ("Transcripción lista"). */
  announcement: string;
  /** true si el dictado se cortó por el límite de tiempo. */
  timedOut: boolean;
  start: () => void;
  stop: () => void;
  toggle: () => void;
}

export function useDictation({ onFinal, lang = 'es-CO', maxMs = DICTATION_LIMIT_MS }: UseDictationOptions): Dictation {
  const [supported] = useState(isDictationSupported);
  const [status, setStatus] = useState<DictationStatus>('idle');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [timedOut, setTimedOut] = useState(false);

  const recRef = useRef<RecognitionLike | null>(null);
  const finalRef = useRef('');
  const errorRef = useRef<string | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const onFinalRef = useRef(onFinal);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
      const rec = recRef.current;
      if (rec) {
        rec.onresult = rec.onerror = rec.onend = rec.onstart = null;
        rec.abort();
      }
      recRef.current = null;
    },
    [],
  );

  const stop = useCallback(() => {
    const rec = recRef.current;
    if (!rec) return;
    window.clearTimeout(timerRef.current);
    setStatus('processing');
    rec.stop();
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor || recRef.current) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    finalRef.current = '';
    errorRef.current = null;

    rec.onresult = (e) => {
      let provisional = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i]!;
        const text = result[0]?.transcript ?? '';
        if (result.isFinal) finalRef.current = `${finalRef.current} ${text}`.trim();
        else provisional += text;
      }
      setInterim(provisional.trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted') return;
      errorRef.current = dictationErrorText(e.error);
    };
    rec.onend = () => {
      window.clearTimeout(timerRef.current);
      recRef.current = null;
      setInterim('');
      const text = postprocessTranscript(finalRef.current);
      finalRef.current = '';
      if (text) {
        onFinalRef.current(text);
        setAnnouncement('Transcripción lista');
        setError(null);
        setStatus('idle');
      } else if (errorRef.current) {
        setError(errorRef.current);
        setAnnouncement(errorRef.current);
        setStatus('error');
      } else {
        setAnnouncement('No se reconoció texto');
        setStatus('idle');
      }
    };

    recRef.current = rec;
    setError(null);
    setInterim('');
    setTimedOut(false);
    setAnnouncement('');
    try {
      rec.start();
      setStatus('listening');
      timerRef.current = window.setTimeout(() => {
        setTimedOut(true);
        stop();
      }, maxMs);
    } catch {
      recRef.current = null;
      setError(dictationErrorText('unknown'));
      setStatus('error');
    }
  }, [lang, maxMs, stop]);

  const toggle = useCallback(() => {
    if (recRef.current) stop();
    else start();
  }, [start, stop]);

  return { supported, status, interim, error, announcement, timedOut, start, stop, toggle };
}
