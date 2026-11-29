import { useId, useSyncExternalStore } from 'react';
import { Pause, Play, Square, Volume2 } from 'lucide-react';
import {
  getSpeechState,
  isSpeechSupported,
  pauseSpeech,
  resumeSpeech,
  speak,
  stopSpeech,
  subscribeSpeech,
} from '../../lib/voice/speak';
import '../../styles/features.css';

interface ReadAloudButtonProps {
  /** Texto fuente (visible en la página): se prepara para la voz al leerlo. */
  text: string;
  /** Qué se lee, para la etiqueta: "la publicación", "el hilo"… */
  label?: string;
  size?: 'sm' | 'md';
}

const SERVER_STATE = { ownerId: null, status: 'idle' as const };

export default function ReadAloudButton({ text, label = 'el contenido', size = 'sm' }: ReadAloudButtonProps) {
  const id = useId();
  const state = useSyncExternalStore(subscribeSpeech, getSpeechState, () => SERVER_STATE);
  if (!isSpeechSupported()) return null;

  const mine = state.ownerId === id;
  const speaking = mine && state.status === 'speaking';
  const paused = mine && state.status === 'paused';

  function toggle() {
    if (speaking) pauseSpeech();
    else if (paused) resumeSpeech();
    else speak(text, id);
  }

  const mainLabel = speaking
    ? `Pausar lectura de ${label}`
    : paused
      ? `Continuar lectura de ${label}`
      : `Escuchar ${label}`;

  return (
    <span className={`read-aloud${size === 'md' ? ' md' : ''}`}>
      <button type="button" className="post-action" aria-pressed={speaking} aria-label={mainLabel} onClick={toggle}>
        {speaking ? (
          <Pause size={17} aria-hidden="true" />
        ) : paused ? (
          <Play size={17} aria-hidden="true" />
        ) : (
          <Volume2 size={17} aria-hidden="true" />
        )}
        <span aria-hidden="true">{speaking ? 'Pausar' : paused ? 'Continuar' : 'Escuchar'}</span>
      </button>
      {mine && (
        <button type="button" className="post-action" aria-label={`Detener lectura de ${label}`} onClick={stopSpeech}>
          <Square size={15} aria-hidden="true" />
          <span aria-hidden="true">Detener</span>
        </button>
      )}
      <span className="read-aloud-status" aria-live="polite">
        {speaking ? 'Leyendo…' : paused ? 'En pausa' : ''}
      </span>
    </span>
  );
}
