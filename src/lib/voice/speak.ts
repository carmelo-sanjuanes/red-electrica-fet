// Lectura en voz alta con speechSynthesis del navegador (PLAN §5.2). Sin servicios externos.
// Una sola lectura a la vez en toda la aplicación: iniciar otra detiene la anterior.

/** Expansiones para que la voz pronuncie bien siglas y unidades. El orden importa (más largas primero). */
const SPEECH_RULES: [RegExp, string][] = [
  [/\bNTC\s?2050\b/g, 'ene te ce dos mil cincuenta'],
  [/\bNFPA\s?70E\b/g, 'ene efe pe a setenta e'],
  [/\bkVAR\b/g, 'kilovoltio amperios reactivos'],
  [/\bkVA\b/gi, 'kilovoltio amperios'],
  [/\bMVA\b/g, 'megavoltio amperios'],
  [/\bkWh\b/gi, 'kilovatios hora'],
  [/\bMWh\b/g, 'megavatios hora'],
  [/\bkW\b/gi, 'kilovatios'],
  [/\bMW\b/g, 'megavatios'],
  [/\bkV\b/gi, 'kilovoltios'],
  [/(\d)\s?Hz\b/g, '$1 hercios'],
  [/(\d)\s?Ω/g, '$1 ohmios'],
  [/Ω/g, 'ohmios'],
  [/(\d)\s?V\b/g, '$1 voltios'],
  [/(\d)\s?A\b/g, '$1 amperios'],
  [/\bRETILAP\b/g, 'Retilap'],
  [/\bRETIE\b/g, 'Retie'],
  [/\bCREG\b/g, 'Creg'],
  [/\bUPME\b/g, 'Upme'],
  [/\bCOPNIA\b/g, 'Copnia'],
  [/\bCONTE\b/g, 'Conte'],
  [/\bACIEM\b/g, 'Aciem'],
  [/\bONAC\b/g, 'Onac'],
  [/\bSCADA\b/g, 'Scada'],
  [/\bNTC\b/g, 'ene te ce'],
  [/\bSPT\b/g, 'ese pe te'],
  [/\bDPS\b/g, 'de pe ese'],
  [/\bACPM\b/g, 'a ce pe eme'],
  [/\bIEEE\b/g, 'i triple e'],
  [/\bPLC\b/g, 'pe ele ce'],
  [/\bHMI\b/g, 'ache eme i'],
  [/\bEPP\b/g, 'e pe pe'],
  [/\bXM\b/g, 'equis eme'],
  [/\bFET\b/g, 'Fet'],
];

/**
 * Prepara un texto para leerlo en voz alta: quita enlaces, Markdown y emojis,
 * y expande siglas y unidades a su pronunciación.
 */
export function prepareForSpeech(text: string): string {
  let out = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/www\.\S+/gi, ' ')
    .replace(/[*_`~>#]+/g, ' ')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/\u200d|\ufe0f/g, '');
  for (const [re, to] of SPEECH_RULES) out = out.replace(re, to);
  return out.replace(/\s+/g, ' ').trim();
}

/** Divide en frases cortas: algunos navegadores cortan las lecturas largas. */
export function chunkForSpeech(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?¿¡\n]+[.!?]*|[¿¡][^?!]*[?!]?/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if ((current + ' ' + s).trim().length <= max) {
      current = (current + ' ' + s).trim();
      continue;
    }
    if (current) chunks.push(current);
    if (s.length <= max) {
      current = s;
    } else {
      // Frase muy larga: cortar por comas o espacios.
      let rest = s;
      while (rest.length > max) {
        const cut = Math.max(rest.lastIndexOf(',', max), rest.lastIndexOf(' ', max));
        const at = cut > max / 2 ? cut + 1 : max;
        chunks.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      current = rest;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/** Elige voz: es-CO → es-419 → es-MX → es-US → cualquier es-*. */
export function pickSpanishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const norm = (l: string) => l.replace('_', '-').toLowerCase();
  for (const pref of ['es-co', 'es-419', 'es-mx', 'es-us']) {
    const v = voices.find((x) => norm(x.lang) === pref);
    if (v) return v;
  }
  return voices.find((x) => norm(x.lang).startsWith('es')) ?? null;
}

export function isSpeechSupported(): boolean {
  return (
    typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function'
  );
}

export type SpeechStatus = 'idle' | 'speaking' | 'paused';

export interface SpeechState {
  /** Quién está leyendo (identificador del botón) o null. */
  ownerId: string | null;
  status: SpeechStatus;
}

let state: SpeechState = { ownerId: null, status: 'idle' };
const listeners = new Set<() => void>();
/** Se incrementa en cada lectura para ignorar eventos de utterances anteriores. */
let generation = 0;

function setState(next: SpeechState) {
  state = next;
  listeners.forEach((l) => l());
}

export function getSpeechState(): SpeechState {
  return state;
}

export function subscribeSpeech(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Lee el texto en voz alta. Detiene cualquier lectura anterior. */
export function speak(text: string, ownerId: string): boolean {
  if (!isSpeechSupported()) return false;
  const synth = window.speechSynthesis;
  const chunks = chunkForSpeech(prepareForSpeech(text));
  if (chunks.length === 0) return false;
  synth.cancel();
  const gen = ++generation;
  const voice = pickSpanishVoice(synth.getVoices());
  chunks.forEach((chunk, i) => {
    const u = new SpeechSynthesisUtterance(chunk);
    u.lang = voice?.lang ?? 'es-CO';
    if (voice) u.voice = voice;
    u.rate = 1;
    const isLast = i === chunks.length - 1;
    u.onend = () => {
      if (isLast && gen === generation) setState({ ownerId: null, status: 'idle' });
    };
    u.onerror = () => {
      if (gen === generation) setState({ ownerId: null, status: 'idle' });
    };
    synth.speak(u);
  });
  setState({ ownerId, status: 'speaking' });
  return true;
}

export function pauseSpeech(): void {
  if (!isSpeechSupported() || state.status !== 'speaking') return;
  window.speechSynthesis.pause();
  setState({ ...state, status: 'paused' });
}

export function resumeSpeech(): void {
  if (!isSpeechSupported() || state.status !== 'paused') return;
  window.speechSynthesis.resume();
  setState({ ...state, status: 'speaking' });
}

export function stopSpeech(): void {
  if (!isSpeechSupported()) return;
  generation++;
  window.speechSynthesis.cancel();
  setState({ ownerId: null, status: 'idle' });
}
