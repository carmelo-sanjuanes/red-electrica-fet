import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Expand, FileText, X } from 'lucide-react';
import type { PostMedia } from '../../types/community';
import { useModalDialog } from '../shell/useModalDialog';
import { dataUrlToObjectUrl, embedUrl, fileExtension, formatSize } from './mediaUtils';
import './media.css';

type Image = Extract<PostMedia, { kind: 'image' }>;
type Doc = Extract<PostMedia, { kind: 'file' }>;

/** Abre (PDF) o descarga el documento a partir de su data: URL, con un enlace blob: temporal. */
function openDocument(doc: Doc, download: boolean) {
  const url = dataUrlToObjectUrl(doc.src);
  const a = document.createElement('a');
  a.href = url;
  if (download) a.download = doc.name;
  else {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function DocumentList({ docs }: { docs: Doc[] }) {
  return (
    <ul className="media-docs" aria-label="Documentos adjuntos">
      {docs.map((d, i) => {
        const ext = fileExtension(d.name);
        return (
          <li key={i} className="media-doc">
            <span className={`media-doc-icon ext-${ext}`} aria-hidden="true">
              <FileText size={20} />
              <span>{ext.toUpperCase()}</span>
            </span>
            <span className="media-doc-info">
              <span className="media-doc-name">{d.name}</span>
              {d.size !== undefined && <span className="media-doc-size">{formatSize(d.size)}</span>}
            </span>
            {ext === 'pdf' && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => openDocument(d, false)}>
                Ver<span className="sr-only"> {d.name}</span>
              </button>
            )}
            <button type="button" className="btn btn-soft btn-sm" onClick={() => openDocument(d, true)}>
              <Download size={16} aria-hidden="true" />
              Descargar<span className="sr-only"> {d.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Fotos (galería con portada), videos, videos de YouTube/Vimeo y documentos de una publicación. */
export default function PostMediaView({ media, title }: { media: PostMedia[]; title: string }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const images = media.filter((m): m is Image => m.kind === 'image');
  const docs = media.filter((m): m is Doc => m.kind === 'file');
  const videos = media.filter((m) => m.kind !== 'image' && m.kind !== 'file');
  if (media.length === 0) return null;

  const shown = images.slice(0, 4);
  const hidden = images.length - shown.length;

  return (
    <div className="post-media">
      {images.length > 0 && (
        <div className={`media-gallery count-${shown.length}`}>
          {shown.map((img, i) => (
            <button
              key={i}
              type="button"
              className="media-tile"
              onClick={() => setViewing(i)}
              aria-label={`Ver foto ${i + 1} de ${images.length}${img.alt ? `: ${img.alt}` : ''}`}
            >
              <img src={img.src} alt="" loading="lazy" decoding="async" />
              {hidden > 0 && i === shown.length - 1 ? (
                <span className="media-more" aria-hidden="true">
                  +{hidden}
                </span>
              ) : (
                <span className="media-expand" aria-hidden="true">
                  <Expand size={16} />
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {videos.map((v, i) =>
        v.kind === 'video' ? (
          // Videos subidos por la comunidad: no traen subtítulos; la descripción va en aria-label.
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            key={`v${i}`}
            className="media-video"
            src={v.src}
            controls
            preload="metadata"
            playsInline
            aria-label={v.alt || `Video de la publicación: ${title}`}
          />
        ) : v.kind === 'youtube' || v.kind === 'vimeo' ? (
          <div key={`e${i}`} className="media-embed">
            <iframe
              src={embedUrl(v)}
              title={`Video de ${v.kind === 'youtube' ? 'YouTube' : 'Vimeo'}: ${title}`}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : null,
      )}

      {docs.length > 0 && <DocumentList docs={docs} />}

      {viewing !== null && images[viewing] && (
        <Lightbox images={images} index={viewing} onIndex={setViewing} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}

function Lightbox({
  images,
  index,
  onIndex,
  onClose,
}: {
  images: Image[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const ref = useModalDialog<HTMLDivElement>({ open: true, onClose });
  const img = images[index]!;
  const many = images.length > 1;
  const go = (d: number) => onIndex((index + d + images.length) % images.length);

  // Flechas del teclado para pasar de foto (Escape y el foco los gestiona useModalDialog).
  useEffect(() => {
    if (!many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onIndex((index + 1) % images.length);
      if (e.key === 'ArrowLeft') onIndex((index - 1 + images.length) % images.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [many, index, images.length, onIndex]);

  return (
    <div className="modal-overlay lightbox-overlay">
      <div
        ref={ref}
        className="lightbox"
        role="dialog"
        aria-modal="true"
        aria-label={`Foto ${index + 1} de ${images.length}`}
        tabIndex={-1}
      >
        <img src={img.src} alt={img.alt ?? ''} className="lightbox-img" />
        {img.alt && <p className="lightbox-caption">{img.alt}</p>}
        <button type="button" className="icon-btn lightbox-close" onClick={onClose}>
          <X size={22} aria-hidden="true" />
          <span className="sr-only">Cerrar</span>
        </button>
        {many && (
          <>
            <button type="button" className="icon-btn lightbox-prev" onClick={() => go(-1)}>
              <ChevronLeft size={26} aria-hidden="true" />
              <span className="sr-only">Foto anterior</span>
            </button>
            <button type="button" className="icon-btn lightbox-next" onClick={() => go(1)}>
              <ChevronRight size={26} aria-hidden="true" />
              <span className="sr-only">Foto siguiente</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
