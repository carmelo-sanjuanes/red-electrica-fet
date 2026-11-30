// Publicaciones fijas con documentos compartidos por la comunidad (no se guardan en la base).
// El calendario académico es un documento de la FET: se comparte como referencia, la comunidad
// no es un sitio oficial de la FET y siempre se remite a sus canales oficiales.
import { CalendarDays, Download, FileText } from 'lucide-react';
import { ORGANIZER } from '../../lib/organizer';
import calendarArt from './art/calendario.svg';
import './welcome.css';

const PDF_URL = `${import.meta.env.BASE_URL}documentos/calendario-academico-fet-2027.pdf`;
const PDF_NAME = 'Calendario académico FET 2027.pdf';

/** Fechas clave del Acuerdo 088 de 2026 del Consejo Académico de la FET (pregrado). */
const KEY_DATES: { label: string; first: string; second: string }[] = [
  {
    label: 'Inscripciones y matrícula de estudiantes nuevos',
    first: '1 sep. 2026 al 31 ene. 2027',
    second: '1 mar. al 31 jul. 2027',
  },
  {
    label: 'Matrícula ordinaria de estudiantes antiguos',
    first: '23 nov. 2026 al 16 ene. 2027',
    second: '24 may. al 19 jul. 2027',
  },
  {
    label: 'Matrícula extraordinaria (recargo del 10 %)',
    first: '17 al 31 ene. 2027',
    second: '20 jul. al 8 ago. 2027',
  },
  { label: 'Inducción de estudiantes nuevos (diurna y nocturna)', first: '5 feb. 2027', second: '6 ago. 2027' },
  { label: 'Inicio de clases (diurna y nocturna)', first: '8 feb. 2027', second: '9 ago. 2027' },
  { label: 'Inicio de clases (fin de semana concentrado)', first: '6 feb. 2027', second: '14 ago. 2027' },
  { label: 'Adiciones y cancelaciones', first: '6 al 20 feb. 2027', second: '9 al 24 ago. 2027' },
  { label: 'Exámenes finales', first: '3 al 8 may. 2027', second: '6 al 12 nov. 2027' },
  { label: 'Cierre del periodo académico', first: '19 jun. 2027', second: '13 dic. 2027' },
  { label: 'Ceremonia de grado público', first: '17 sep. 2027', second: 'Febrero de 2028' },
];

export function PinnedNotices() {
  return (
    <article className="card welcome-post pinned-notice" aria-labelledby="fijado-calendario-2027">
      <div className="post-head">
        <span className="avatar welcome-avatar" aria-hidden="true">
          <CalendarDays size={22} color="#facc15" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="post-author">{ORGANIZER.lead}</div>
          <div className="post-sub">{ORGANIZER.company} · Publicación fija</div>
        </div>
        <span className="badge badge-amber">Eventos</span>
      </div>
      <h2 id="fijado-calendario-2027" className="post-title">
        Calendario académico 2027 de la FET (periodos 2027-1 y 2027-2)
      </h2>
      <p className="post-body">
        Compartimos el calendario académico de pregrado aprobado por el Consejo Académico de la Fundación Escuela
        Tecnológica de Neiva (Acuerdo 088 del 27 de noviembre de 2026). Estas son las fechas clave; el documento
        completo, con el cronograma de fines de semana, está abajo para ver o descargar.
      </p>
      <div className="welcome-art">
        <img src={calendarArt} alt="" width={960} height={480} loading="lazy" decoding="async" />
      </div>
      {/* La tabla puede desplazarse en el celular: la región debe poder enfocarse con teclado (WCAG 2.1.1). */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="table-scroll" role="region" aria-label="Fechas clave 2027" tabIndex={0}>
        <table className="key-dates">
          <caption className="sr-only">Fechas clave del calendario académico 2027</caption>
          <thead>
            <tr>
              <th scope="col">Actividad</th>
              <th scope="col">Periodo 2027-1</th>
              <th scope="col">Periodo 2027-2</th>
            </tr>
          </thead>
          <tbody>
            {KEY_DATES.map((d) => (
              <tr key={d.label}>
                <th scope="row">{d.label}</th>
                <td>{d.first}</td>
                <td>{d.second}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small soft" style={{ marginTop: 10 }}>
        Semana Santa: del 21 al 28 de marzo de 2027 no hay clases. Fuente: Acuerdo 088 de 2026 del Consejo Académico de
        la FET. Esta comunidad no es un sitio oficial de la FET: ante cualquier cambio, consulta los canales oficiales
        de la institución.
      </p>
      <ul className="media-docs" aria-label="Documento adjunto" style={{ marginTop: 12 }}>
        <li className="media-doc">
          <span className="media-doc-icon ext-pdf" aria-hidden="true">
            <FileText size={20} />
            <span>PDF</span>
          </span>
          <span className="media-doc-info">
            <span className="media-doc-name">{PDF_NAME}</span>
            <span className="media-doc-size">304 KB</span>
          </span>
          <a className="btn btn-ghost btn-sm" href={PDF_URL} target="_blank" rel="noopener">
            Ver<span className="sr-only"> {PDF_NAME} (se abre en una pestaña nueva)</span>
          </a>
          <a className="btn btn-soft btn-sm" href={PDF_URL} download={PDF_NAME}>
            <Download size={16} aria-hidden="true" />
            Descargar<span className="sr-only"> {PDF_NAME}</span>
          </a>
        </li>
      </ul>
    </article>
  );
}
