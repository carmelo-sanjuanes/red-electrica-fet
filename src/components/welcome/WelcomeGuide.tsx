// Publicaciones fijas de bienvenida de Carmelo Sanjuanes Medina (INGELEC GROUP SAS BIC), con ilustraciones propias.
// Son textos de orientación sobre la app (no noticias ni datos inventados) y no se guardan en la base.
import type { ViewId } from '../../lib/router/routes';
import substationArt from './art/subestacion.svg';
import panelArt from './art/tablero.svg';
import solarArt from './art/solar.svg';
import './welcome.css';
import { ORGANIZER } from '../../lib/organizer';

interface WelcomeGuideProps {
  onCompose: () => void;
  onNavigate?: (view: ViewId) => void;
}

interface Step {
  id: string;
  art: string;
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
      art: substationArt,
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
      art: panelArt,
      title: 'Pregunta en los foros técnicos',
      text:
        '¿Tienes una duda de RETIE, puesta a tierra, protecciones o fotovoltaica? Pregúntala en los foros: colegas y docentes responden, ' +
        'y los docentes pueden marcar la respuesta técnica validada.',
      action: 'Ir a los foros',
      onClick: () => onNavigate?.('forum'),
    },
    {
      id: 'oportunidades',
      art: solarArt,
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
          <div className="welcome-art">
            <img src={s.art} alt="" width={960} height={480} loading="lazy" decoding="async" />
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
