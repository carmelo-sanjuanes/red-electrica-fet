import { BadgeCheck } from 'lucide-react';

/** Sello "Respuesta Técnica Validada": icono + texto, nunca solo color. */
export default function ValidatedSeal({ short }: { short?: boolean }) {
  return (
    <span className="validated-seal">
      <BadgeCheck size={16} aria-hidden="true" />
      {short ? 'Tiene Respuesta Técnica Validada' : 'Respuesta Técnica Validada'}
    </span>
  );
}
