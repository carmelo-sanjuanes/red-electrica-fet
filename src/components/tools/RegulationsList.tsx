import { ExternalLink } from 'lucide-react';

/** Fecha en que se revisaron por última vez los enlaces y números de resolución (ISO). */
export const REGULATIONS_LAST_CHECKED = '2026-11-30';

interface RegLink {
  label: string;
  href: string;
}

interface Regulation {
  id: string;
  name: string;
  /** Resumen propio (no texto de la norma). */
  summary: string;
  links: RegLink[];
}

/*
 * Datos verificados el 30 de noviembre de 2026 en las páginas oficiales de MinEnergía
 * (RETIE y RETILAP), el gestor normativo de la CREG y los sitios del COPNIA y el CONTE.
 */
export const REGULATIONS: readonly Regulation[] = [
  {
    id: 'retie',
    name: 'RETIE: Reglamento Técnico de Instalaciones Eléctricas',
    summary:
      'Adoptado por la Resolución 40117 del 2 de abril de 2024 del Ministerio de Minas y Energía. Lo modificaron la Resolución 40304 del 2 de julio de 2025 (disposiciones transitorias) y la Resolución 40284 del 23 de junio de 2026 (libros 1 a 4 y anexos), publicada en el Diario Oficial 53.539 del 1 de julio de 2026.',
    links: [
      {
        label: 'Página oficial del RETIE en MinEnergía',
        href: 'https://www.minenergia.gov.co/es/misional/energia-electrica-2/reglamentos-tecnicos/reglamento-t%C3%A9cnico-de-instalaciones-el%C3%A9ctricas-retie/',
      },
      {
        label: 'Resolución 40284 de 2026, versión compilada (PDF)',
        href: 'https://www.minenergia.gov.co/documents/16522/Resolucion-40284-23062026-compilada.pdf',
      },
      {
        label: 'Resolución 40117 de 2024 (PDF)',
        href: 'https://www.minenergia.gov.co/documents/11563/Resoluci%C3%B3n_40117_de_2024.pdf',
      },
    ],
  },
  {
    id: 'retilap',
    name: 'RETILAP: Reglamento Técnico de Iluminación y Alumbrado Público',
    summary:
      'Adoptado por la Resolución 40150 de 2024. Lo modificaron la Resolución 40318 del 9 de julio de 2025 (transitorias) y la Resolución 40286 del 23 de junio de 2026 (libros 1 a 4 y anexos).',
    links: [
      {
        label: 'Página oficial del RETILAP en MinEnergía',
        href: 'https://www.minenergia.gov.co/es/misional/energia-electrica-2/reglamentos-tecnicos/reglamento-t%C3%A9cnico-de-iluminaci%C3%B3n-y-alumbrado-p%C3%BAblico-retilap/',
      },
    ],
  },
  {
    id: 'creg',
    name: 'CREG: Comisión de Regulación de Energía y Gas',
    summary:
      'Expide la regulación del servicio de energía eléctrica: conexión, calidad de la potencia, autogeneración y tarifas.',
    links: [
      { label: 'Sitio oficial de la CREG', href: 'https://www.creg.gov.co/' },
      { label: 'Gestor normativo de la CREG', href: 'https://gestornormativo.creg.gov.co/' },
    ],
  },
  {
    id: 'matricula',
    name: 'Matrícula profesional',
    summary:
      'El COPNIA expide la matrícula de ingenieros (Ley 842 de 2003). El CONTE expide la de técnicos electricistas (Ley 19 de 1990, modificada por la Ley 1264 de 2008). Para firmar diseños o declarar instalaciones se requiere matrícula vigente.',
    links: [
      { label: 'COPNIA: Consejo Profesional Nacional de Ingeniería', href: 'https://www.copnia.gov.co/' },
      { label: 'CONTE: Consejo Nacional de Técnicos Electricistas', href: 'https://www.conte.org.co/' },
    ],
  },
  {
    id: 'ntc2050',
    name: 'NTC 2050: Código Eléctrico Colombiano',
    summary:
      'Norma técnica de ICONTEC a la que remite el RETIE. Tiene derechos de autor: consulta el texto oficial con ICONTEC. Esta app no reproduce su contenido.',
    links: [{ label: 'ICONTEC', href: 'https://www.icontec.org/' }],
  },
];

function longDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

export default function RegulationsList() {
  return (
    <section className="tools-form" aria-labelledby="tools-reg-title">
      <h2 id="tools-reg-title" className="tools-section-title">
        Normativa vigente
      </h2>
      <p className="tools-intro">
        Enlaces a las fuentes oficiales. Las normas cambian: revisa siempre la versión vigente en el sitio de la
        entidad.
      </p>
      <p className="tools-checked">
        Última verificación: <time dateTime={REGULATIONS_LAST_CHECKED}>{longDate(REGULATIONS_LAST_CHECKED)}</time>
      </p>
      <ul className="tools-reg-list">
        {REGULATIONS.map((reg) => (
          <li key={reg.id} className="card tools-reg-item">
            <h3 className="tools-subtitle">{reg.name}</h3>
            <p className="tools-reg-summary">{reg.summary}</p>
            <ul className="tools-reg-links">
              {reg.links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label}
                    <ExternalLink size={14} aria-hidden="true" />
                    <span className="sr-only"> (se abre en una pestaña nueva)</span>
                  </a>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
