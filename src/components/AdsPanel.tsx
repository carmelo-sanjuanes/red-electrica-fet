import { ArrowUpRight, Megaphone, MessageCircle, Sparkles } from 'lucide-react';
import type { Ad } from '../types/community';
import { AD_KIND_LABEL, initials } from './api';

interface AdsPanelProps {
  ads: Ad[];
  variant?: 'rail' | 'inline' | 'page';
  /** Para la variante inline: qué anuncio mostrar (se rota por índice). */
  index?: number;
  meId?: string;
  onMessage?: (memberId: string) => void;
  onAdvertise?: () => void;
  /** Abre el diálogo de ingreso (para escribir al anunciante sin sesión). */
  onRequireAuth?: () => void;
  /** true mientras se cargan los datos: muestra un esqueleto en lugar del estado vacío. */
  loading?: boolean;
  /** Error de carga: no se afirma que «pronto» habrá aliados. */
  loadError?: string | null;
}

/** Solo enlaces http(s) absolutos: cualquier otro esquema (javascript:, data:, '#') no se enlaza. */
export function safeAdUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function AdCard({
  ad,
  inline,
  meId,
  onMessage,
}: {
  ad: Ad;
  inline?: boolean;
  meId?: string;
  onMessage?: (memberId: string) => void;
  onRequireAuth?: () => void;
}) {
  const href = safeAdUrl(ad.url);
  const sponsorId = ad.sponsorMemberId;
  return (
    <article className={`ad${inline ? ' ad-inline' : ''}`} aria-label={`Contenido patrocinado por ${ad.sponsor}`}>
      <span className="ad-sponsor">
        <Sparkles size={13} aria-hidden="true" />
        Patrocinado · {AD_KIND_LABEL[ad.kind]}
      </span>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {/* El color de marca va en el borde (decorativo); el texto usa el color del tema para conservar el contraste. */}
        <span className="ad-logo" style={{ borderColor: ad.color }} aria-hidden="true">
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: 14 }}>{initials(ad.sponsor)}</strong>
        </span>
        <div style={{ minWidth: 0 }}>
          <div className="small strong">{ad.sponsor}</div>
          <div className="ad-title">{ad.title}</div>
        </div>
      </div>
      <p className="ad-body">{ad.body}</p>
      <div className="row-between wrap">
        {href ? (
          <a className="ad-cta" href={href} target="_blank" rel="sponsored noopener noreferrer">
            <span className="sr-only">Patrocinado: {ad.sponsor} — </span>
            {ad.cta || 'Conocer más'}
            <ArrowUpRight size={15} aria-hidden="true" />
            <span className="sr-only"> (abre en una pestaña nueva)</span>
          </a>
        ) : (
          ad.cta && <span className="ad-cta">{ad.cta}</span>
        )}
        {sponsorId && onMessage && sponsorId !== meId && (
          <button type="button" className="btn btn-text btn-sm" onClick={() => onMessage(sponsorId)}>
            <MessageCircle size={15} aria-hidden="true" />
            Hablar por chat
          </button>
        )}
      </div>
    </article>
  );
}

export default function AdsPanel({
  ads,
  variant = 'rail',
  index = 0,
  meId,
  onMessage,
  onAdvertise,
  onRequireAuth,
  loading,
  loadError,
}: AdsPanelProps) {
  const empty =
    ads.length > 0 ? null : loading ? (
      <div className="skeleton" style={{ height: 140 }} aria-hidden="true" />
    ) : loadError ? (
      <p className="small muted">No pudimos cargar los aliados.</p>
    ) : (
      <p className="small muted">Pronto verás aquí a nuestros aliados.</p>
    );
  if (variant === 'inline') {
    if (ads.length === 0) return null;
    const ad = ads[index % ads.length]!;
    return (
      <div className="rail-inline">
        <AdCard ad={ad} inline meId={meId} onMessage={onMessage} onRequireAuth={onRequireAuth} />
      </div>
    );
  }

  const invite = onAdvertise && (
    <div className="rail-note">
      <div className="strong" style={{ marginBottom: 4 }}>
        ¿Tu empresa quiere llegar a la comunidad?
      </div>
      <p style={{ marginBottom: 12 }}>
        Comparte tus productos, software o eventos con estudiantes, egresados y profesionales del sector.
      </p>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onAdvertise}>
        <Megaphone size={16} aria-hidden="true" />
        Anunciar aquí
      </button>
    </div>
  );

  if (variant === 'page') {
    return (
      <section className="view" aria-labelledby="ads-title" aria-busy={(loading && ads.length === 0) || undefined}>
        <header className="view-header">
          <div>
            <span className="view-eyebrow">
              <Megaphone size={14} aria-hidden="true" />
              Aliados
            </span>
            <h1 id="ads-title" className="view-title">
              Aliados de la comunidad
            </h1>
            <p className="view-subtitle">Proveedores, software y eventos que apoyan a la Comunidad Eléctrica FET.</p>
          </div>
        </header>
        <div className="stack">
          {ads.map((ad) => (
            <AdCard key={ad.id} ad={ad} meId={meId} onMessage={onMessage} onRequireAuth={onRequireAuth} />
          ))}
          {empty && <div className="empty">{empty}</div>}
        </div>
        {invite}
      </section>
    );
  }

  return (
    <aside
      className="app-rail"
      aria-label="Aliados de la comunidad"
      aria-busy={(loading && ads.length === 0) || undefined}
    >
      <h2 className="rail-title">Aliados de la comunidad</h2>
      <div className="stack" style={{ gap: 14 }}>
        {ads.map((ad) => (
          <AdCard key={ad.id} ad={ad} meId={meId} onMessage={onMessage} onRequireAuth={onRequireAuth} />
        ))}
        {empty}
      </div>
      {invite}
    </aside>
  );
}
