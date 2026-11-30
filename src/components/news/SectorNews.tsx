// «Del sector: UPME y CREG»: titulares reales de las entidades del sector, tomados de
// public/data/noticias-sector.json (lo genera scripts/noticias/actualizar.mjs cada día).
// Derechos de autor: solo titular, fecha, fuente y enlace (y el resumen corto que trae el propio feed).
import { useEffect, useId, useState } from 'react';
import { timeAgo } from '../api';
import './sector-news.css';

type Fuente = 'UPME' | 'CREG';
type Tipo = 'resolucion' | 'circular' | 'noticia' | 'consulta';

export interface SectorNewsItem {
  id: string;
  fuente: Fuente;
  titulo: string;
  enlace: string;
  fecha: string;
  tipo: Tipo;
  resumen?: string;
  fechaLimiteComentarios?: string;
}

interface SectorNewsData {
  generado?: string;
  items: SectorNewsItem[];
}

const DOMINIOS: Record<Fuente, string> = { UPME: 'upme.gov.co', CREG: 'creg.gov.co' };
const TIPOS: Record<Tipo, string> = {
  resolucion: 'Resolución',
  circular: 'Circular',
  noticia: 'Noticia',
  consulta: 'Consulta',
};

/** Solo enlaces https del dominio de la fuente (o subdominios); cualquier otro se descarta. */
export function enlaceDeFuente(enlace: unknown, fuente: unknown): string | null {
  if (typeof enlace !== 'string' || (fuente !== 'UPME' && fuente !== 'CREG')) return null;
  try {
    const url = new URL(enlace);
    const dominio = DOMINIOS[fuente];
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (host !== dominio && !host.endsWith(`.${dominio}`)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function fechaValida(v: unknown): v is string {
  return typeof v === 'string' && !Number.isNaN(new Date(v).getTime());
}

function normalizar(datos: unknown): SectorNewsData {
  const crudo = (datos as { items?: unknown; generado?: unknown } | null) ?? {};
  const items = Array.isArray(crudo.items) ? crudo.items : [];
  const limpios: SectorNewsItem[] = [];
  for (const i of items as Partial<SectorNewsItem>[]) {
    const enlace = enlaceDeFuente(i?.enlace, i?.fuente);
    if (!enlace || typeof i.titulo !== 'string' || !i.titulo.trim() || !fechaValida(i.fecha)) continue;
    limpios.push({
      id: typeof i.id === 'string' ? i.id : enlace,
      fuente: i.fuente as Fuente,
      titulo: i.titulo.trim(),
      enlace,
      fecha: i.fecha,
      tipo: i.tipo && i.tipo in TIPOS ? i.tipo : 'noticia',
      resumen: typeof i.resumen === 'string' && i.resumen.trim() ? i.resumen.trim() : undefined,
      fechaLimiteComentarios: fechaValida(i.fechaLimiteComentarios) ? i.fechaLimiteComentarios : undefined,
    });
  }
  limpios.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
  return { generado: fechaValida(crudo.generado) ? crudo.generado : undefined, items: limpios };
}

function fechaLarga(iso: string): string {
  return new Date(iso).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

function diasRestantes(iso: string, ahora: number): string {
  const dias = Math.ceil((new Date(iso).getTime() - ahora) / 86_400_000);
  if (dias <= 1) return 'cierra hoy';
  return `faltan ${dias} días`;
}

function Enlace({ item }: { item: SectorNewsItem }) {
  return (
    <a className="sector-news-link" href={item.enlace} target="_blank" rel="noopener noreferrer">
      {item.titulo}
      <span className="sr-only"> (se abre en el sitio de la {item.fuente})</span>
    </a>
  );
}

export interface SectorNewsProps {
  /** Cuántos titulares mostrar (por defecto 6). */
  limit?: number;
}

export default function SectorNews({ limit = 6 }: SectorNewsProps) {
  const titleId = useId();
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando');
  const [datos, setDatos] = useState<SectorNewsData>({ items: [] });
  // Momento de la carga: referencia para saber qué plazos de comentarios siguen abiertos.
  const [ahora, setAhora] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    fetch(`${import.meta.env.BASE_URL}data/noticias-sector.json`, { signal: control.signal, cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<unknown>;
      })
      .then((json) => {
        setDatos(normalizar(json));
        setAhora(Date.now());
        setEstado('listo');
      })
      .catch(() => {
        // Error silencioso: la tarjeta es complementaria y no debe interrumpir la página.
        if (!control.signal.aborted) setEstado('error');
      });
    return () => control.abort();
  }, []);

  if (estado === 'error') return null;

  const max = Math.max(1, Math.min(30, Math.floor(limit) || 6));
  const abiertos = datos.items
    .filter((i) => i.fechaLimiteComentarios && new Date(i.fechaLimiteComentarios).getTime() > ahora)
    .sort((a, b) => a.fechaLimiteComentarios!.localeCompare(b.fechaLimiteComentarios!));
  const idsAbiertos = new Set(abiertos.map((i) => i.id));
  const recientes = datos.items.filter((i) => !idsAbiertos.has(i.id)).slice(0, max);

  return (
    <section className="card sector-news" aria-labelledby={titleId} aria-busy={estado === 'cargando'}>
      <h2 id={titleId} className="sector-news-title">
        Del sector: UPME y CREG
      </h2>
      <p className="sector-news-intro">
        Titulares tomados de los sitios de la UPME y la CREG, con enlace a la fuente. Esta comunidad no es un sitio
        oficial de la FET ni de esas entidades.
      </p>

      {estado === 'cargando' ? (
        <p className="sector-news-empty">Cargando titulares…</p>
      ) : datos.items.length === 0 ? (
        <p className="sector-news-empty">
          Todavía no hay titulares del sector para mostrar. Vuelve más tarde: se actualizan cada mañana.
        </p>
      ) : (
        <>
          {abiertos.length > 0 && (
            <div className="sector-news-open">
              <h3 className="sector-news-subtitle">Abiertos a comentarios</h3>
              <ul className="sector-news-list">
                {abiertos.map((item) => (
                  <li key={item.id} className="sector-news-item">
                    <div className="sector-news-meta">
                      <span className="badge badge-amber">{item.fuente}</span>
                      <span>
                        Comentarios hasta el{' '}
                        <time dateTime={item.fechaLimiteComentarios}>{fechaLarga(item.fechaLimiteComentarios!)}</time> (
                        {diasRestantes(item.fechaLimiteComentarios!, ahora)})
                      </span>
                    </div>
                    <Enlace item={item} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {recientes.length > 0 && (
            <ul className="sector-news-list" aria-label="Últimos titulares">
              {recientes.map((item) => (
                <li key={item.id} className="sector-news-item">
                  <div className="sector-news-meta">
                    <span className="badge badge-green">{item.fuente}</span>
                    <span>{TIPOS[item.tipo]}</span>
                    <span aria-hidden="true">·</span>
                    <time dateTime={item.fecha} title={fechaLarga(item.fecha)}>
                      {timeAgo(item.fecha)}
                    </time>
                  </div>
                  <Enlace item={item} />
                  {item.resumen && <p className="sector-news-summary">{item.resumen}</p>}
                </li>
              ))}
            </ul>
          )}
          <p className="sector-news-note">Los enlaces se abren en el sitio de la fuente.</p>
        </>
      )}
    </section>
  );
}
