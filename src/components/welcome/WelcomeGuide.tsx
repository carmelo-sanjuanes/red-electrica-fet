// Publicaciones fijas de bienvenida de Carmelo Sanjuanes Medina (INGELEC GROUP SAS BIC), con ilustraciones propias.
// Son textos de orientación sobre la app (no noticias ni datos inventados) y no se guardan en la base.
import type { ReactNode } from 'react';
import type { ViewId } from '../../lib/router/routes';
import './welcome.css';
import { ORGANIZER } from '../../lib/organizer';

interface WelcomeGuideProps {
  onCompose: () => void;
  onNavigate?: (view: ViewId) => void;
}

/** Foto, video y gráfico sobre una tarjeta de noticia. */
function MediaArt() {
  return (
    <svg viewBox="0 0 240 140" role="presentation" focusable="false">
      <rect x="0" y="0" width="240" height="140" rx="16" className="w-bg" />
      <rect x="22" y="22" width="120" height="86" rx="10" className="w-card" />
      <circle cx="52" cy="48" r="10" className="w-sun" />
      <path d="M30 100 L66 64 L88 84 L104 70 L134 100 Z" className="w-hill" />
      <rect x="128" y="40" width="90" height="62" rx="10" className="w-dark" />
      <path d="M164 58 L164 84 L186 71 Z" className="w-play" />
      <rect x="150" y="110" width="12" height="14" rx="2" className="w-bar1" />
      <rect x="168" y="100" width="12" height="24" rx="2" className="w-bar2" />
      <rect x="186" y="90" width="12" height="34" rx="2" className="w-bar1" />
      <path d="M118 18 l8 -2 -6 12 9 -1 -16 20 5 -14 -8 1 z" className="w-bolt" />
    </svg>
  );
}

/** Pregunta y respuesta validada en los foros. */
function ForumArt() {
  return (
    <svg viewBox="0 0 240 140" role="presentation" focusable="false">
      <rect x="0" y="0" width="240" height="140" rx="16" className="w-bg" />
      <rect x="24" y="22" width="124" height="48" rx="14" className="w-card" />
      <text x="46" y="54" className="w-q">
        ?
      </text>
      <rect x="70" y="36" width="62" height="7" rx="3.5" className="w-line" />
      <rect x="70" y="50" width="44" height="7" rx="3.5" className="w-line" />
      <rect x="92" y="78" width="124" height="44" rx="14" className="w-dark" />
      <rect x="108" y="92" width="64" height="7" rx="3.5" className="w-line-l" />
      <rect x="108" y="104" width="46" height="7" rx="3.5" className="w-line-l" />
      <circle cx="194" cy="100" r="11" className="w-sun" />
      <path d="M188 100 l4 4 8 -8" className="w-check" />
    </svg>
  );
}

/** Maletín y diploma: empleos y cursos. */
function CareerArt() {
  return (
    <svg viewBox="0 0 240 140" role="presentation" focusable="false">
      <rect x="0" y="0" width="240" height="140" rx="16" className="w-bg" />
      <rect x="30" y="52" width="92" height="64" rx="10" className="w-dark" />
      <path d="M60 52 v-10 a6 6 0 0 1 6 -6 h20 a6 6 0 0 1 6 6 v10" className="w-handle" />
      <rect x="30" y="76" width="92" height="8" className="w-band" />
      <rect x="138" y="30" width="78" height="62" rx="8" className="w-card" />
      <rect x="150" y="44" width="54" height="7" rx="3.5" className="w-line" />
      <rect x="150" y="58" width="40" height="7" rx="3.5" className="w-line" />
      <circle cx="192" cy="96" r="14" className="w-sun" />
      <path d="M184 108 l-4 18 12 -6 12 6 -4 -18" className="w-ribbon" />
    </svg>
  );
}

interface Step {
  id: string;
  art: ReactNode;
  title: string;
  text: string;
  action: string;
  onClick: () => void;
}

/** Inicial del autor de las publicaciones fijas. */
function TeamAvatar() {
  return (
    <span className="avatar welcome-avatar" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" focusable="false">
        <path
          d="M13 2 L5 14 h6 l-1 8 8 -12 h-6 z"
          fill="#facc15"
          stroke="#0b3b24"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function WelcomeGuide({ onCompose, onNavigate }: WelcomeGuideProps) {
  const steps: Step[] = [
    {
      id: 'bienvenida',
      art: <MediaArt />,
      title: 'Bienvenido a la Comunidad Eléctrica FET',
      text:
        'Este es un espacio independiente, creado por ' +
        ORGANIZER.company +
        ', para estudiantes, egresados, docentes, empresas y contratistas del sector eléctrico. ' +
        'Aquí puedes publicar noticias, eventos o avances de tus proyectos con fotos, una galería, un video corto o un enlace de YouTube.',
      action: 'Hacer una publicación',
      onClick: onCompose,
    },
    {
      id: 'foros',
      art: <ForumArt />,
      title: 'Pregunta en los foros técnicos',
      text:
        '¿Tienes una duda de RETIE, puesta a tierra, protecciones o fotovoltaica? Pregúntala en los foros: colegas y docentes responden, ' +
        'y los docentes pueden marcar la respuesta técnica validada.',
      action: 'Ir a los foros',
      onClick: () => onNavigate?.('forum'),
    },
    {
      id: 'oportunidades',
      art: <CareerArt />,
      title: 'Empleos, servicios y cursos en un solo lugar',
      text: 'Publica o busca vacantes, prácticas, servicios y necesidades del sector, y comparte cursos y formación con la comunidad.',
      action: 'Ver empleos',
      onClick: () => onNavigate?.('marketplace'),
    },
  ];

  return (
    <>
      {steps.map((s) => (
        <article key={s.id} className="card welcome-post" aria-labelledby={`bienvenida-${s.id}`}>
          <div className="post-head">
            <TeamAvatar />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="post-author">{ORGANIZER.lead}</div>
              <div className="post-sub">{ORGANIZER.company} · Publicación fija</div>
            </div>
            <span className="badge badge-amber">Fijado</span>
          </div>
          <h2 id={`bienvenida-${s.id}`} className="post-title">
            {s.title}
          </h2>
          <p className="post-body">{s.text}</p>
          <div className="welcome-art" aria-hidden="true">
            {s.art}
          </div>
          <div className="welcome-actions">
            <button type="button" className="btn btn-soft btn-sm" onClick={s.onClick}>
              {s.action}
            </button>
          </div>
        </article>
      ))}
    </>
  );
}
