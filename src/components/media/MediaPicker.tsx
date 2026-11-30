import { useId, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { FileText, Film, ImagePlus, Link2, PlayCircle, X } from 'lucide-react';
import type { PostMedia } from '../../types/community';
import {
  DOCUMENT_ACCEPT,
  MAX_FILE_BYTES,
  MAX_MEDIA_ITEMS,
  MAX_VIDEO_BYTES,
  compressImage,
  describeMedia,
  formatSize,
  parseVideoLink,
  readAsDataUrl,
  readDocument,
} from './mediaUtils';
import './media.css';

interface MediaPickerProps {
  value: PostMedia[];
  onChange: (items: PostMedia[]) => void;
}

/** Agrega fotos (se comprimen en el navegador), un video corto, documentos o un enlace de YouTube/Vimeo. */
export default function MediaPicker({ value, onChange }: MediaPickerProps) {
  const uid = useId().replace(/[^\w-]/g, '');
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const room = MAX_MEDIA_ITEMS - value.length;

  async function addPhotos(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    if (room <= 0) return setMessage(`Puedes agregar máximo ${MAX_MEDIA_ITEMS} archivos.`);
    setBusy(true);
    setMessage('Preparando las fotos…');
    const added: PostMedia[] = [];
    const problems: string[] = [];
    for (const file of files.slice(0, room)) {
      if (!file.type.startsWith('image/')) {
        problems.push(`${file.name} no es una imagen`);
        continue;
      }
      try {
        added.push({ kind: 'image', src: await compressImage(file) });
      } catch (err) {
        problems.push(err instanceof Error ? err.message : `No pudimos usar ${file.name}`);
      }
    }
    setBusy(false);
    onChange([...value, ...added]);
    const skipped = files.length > room ? ` Solo cabían ${room}.` : '';
    setMessage(
      problems.length
        ? `${problems.join('. ')}.${skipped}`
        : `${added.length === 1 ? 'Foto agregada' : `${added.length} fotos agregadas`}.${skipped}`,
    );
  }

  async function addVideo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (room <= 0) return setMessage(`Puedes agregar máximo ${MAX_MEDIA_ITEMS} archivos.`);
    if (!/^video\/(mp4|webm)$/.test(file.type)) return setMessage('El video debe ser MP4 o WebM.');
    if (file.size > MAX_VIDEO_BYTES)
      return setMessage('El video pesa más de 15 MB. Súbelo a YouTube y pega aquí el enlace.');
    setBusy(true);
    setMessage('Preparando el video…');
    try {
      onChange([...value, { kind: 'video', src: await readAsDataUrl(file) }]);
      setMessage('Video agregado.');
    } catch {
      setMessage('No pudimos leer ese video. Inténtalo con otro archivo.');
    } finally {
      setBusy(false);
    }
  }

  async function addDocuments(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    if (room <= 0) return setMessage(`Puedes agregar máximo ${MAX_MEDIA_ITEMS} archivos.`);
    setBusy(true);
    setMessage('Preparando los documentos…');
    const added: PostMedia[] = [];
    const problems: string[] = [];
    for (const file of files.slice(0, room)) {
      if (file.size > MAX_FILE_BYTES) {
        problems.push(`${file.name} pesa más de 10 MB`);
        continue;
      }
      try {
        const doc = await readDocument(file);
        if (doc) added.push(doc);
        else problems.push(`${file.name} no es un tipo de documento permitido`);
      } catch {
        problems.push(`No pudimos leer ${file.name}`);
      }
    }
    setBusy(false);
    onChange([...value, ...added]);
    const skipped = files.length > room ? ` Solo cabían ${room}.` : '';
    setMessage(
      problems.length
        ? `${problems.join('. ')}.${skipped}`
        : `${added.length === 1 ? 'Documento agregado' : `${added.length} documentos agregados`}.${skipped}`,
    );
  }

  function addLink() {
    const parsed = parseVideoLink(link);
    if (!parsed) return setMessage('Pega un enlace de YouTube o Vimeo, por ejemplo https://youtu.be/…');
    if (room <= 0) return setMessage(`Puedes agregar máximo ${MAX_MEDIA_ITEMS} archivos.`);
    onChange([...value, parsed]);
    setLink('');
    setMessage('Video enlazado.');
  }

  const remove = (i: number) => {
    onChange(value.filter((_, j) => j !== i));
    setMessage('Elemento quitado.');
  };
  const setAlt = (i: number, alt: string) =>
    onChange(value.map((m, j) => (j === i && m.kind === 'image' ? { ...m, alt: alt || undefined } : m)));

  return (
    <div className="media-picker">
      <div className="media-actions">
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy || room <= 0}
          onClick={() => photoRef.current?.click()}
        >
          <ImagePlus size={18} aria-hidden="true" />
          Agregar fotos
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy || room <= 0}
          onClick={() => videoRef.current?.click()}
        >
          <Film size={18} aria-hidden="true" />
          Subir video corto
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={busy || room <= 0}
          onClick={() => docRef.current?.click()}
        >
          <FileText size={18} aria-hidden="true" />
          Adjuntar documentos
        </button>
        <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={addPhotos} tabIndex={-1} />
        <input ref={videoRef} type="file" accept="video/mp4,video/webm" hidden onChange={addVideo} tabIndex={-1} />
        <input
          ref={docRef}
          type="file"
          accept={DOCUMENT_ACCEPT}
          multiple
          hidden
          onChange={addDocuments}
          tabIndex={-1}
        />
      </div>
      <p className="media-hint">
        Documentos: PDF, Word, Excel, PowerPoint, texto, CSV, ZIP o planos DWG/DXF, hasta 10 MB cada uno.
      </p>
      <div className="media-link">
        <label htmlFor={`${uid}-link`} className="field-label">
          O pega un enlace de YouTube o Vimeo
        </label>
        <div className="media-link-row">
          <input
            id={`${uid}-link`}
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://youtu.be/…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addLink();
              }
            }}
          />
          <button type="button" className="btn btn-ghost" onClick={addLink} disabled={!link.trim() || room <= 0}>
            <Link2 size={18} aria-hidden="true" />
            Agregar
          </button>
        </div>
      </div>

      <p className="media-status" role="status" aria-live="polite">
        {message ?? (value.length ? describeMedia(value) : 'La primera foto será la portada de tu publicación.')}
      </p>

      {value.length > 0 && (
        <ul className="media-previews" aria-label="Archivos agregados">
          {value.map((m, i) => (
            <li key={i} className="media-preview">
              <div className="media-thumb">
                {m.kind === 'image' ? (
                  <img src={m.src} alt="" />
                ) : m.kind === 'file' ? (
                  <span className="media-thumb-embed media-thumb-file">
                    <FileText size={26} aria-hidden="true" />
                    <span className="media-file-name">{m.name}</span>
                    <span>{formatSize(m.size)}</span>
                  </span>
                ) : m.kind === 'video' ? (
                  <video src={m.src} muted preload="metadata" aria-hidden="true" />
                ) : (
                  <span className="media-thumb-embed">
                    <PlayCircle size={28} aria-hidden="true" />
                    {m.kind === 'youtube' ? 'YouTube' : 'Vimeo'}
                  </span>
                )}
                {i === 0 && m.kind === 'image' && <span className="media-cover-badge">Portada</span>}
                <button type="button" className="icon-btn media-remove" onClick={() => remove(i)}>
                  <X size={16} aria-hidden="true" />
                  <span className="sr-only">
                    Quitar {m.kind === 'image' ? 'foto' : m.kind === 'file' ? `documento ${m.name}` : 'video'} {i + 1}
                  </span>
                </button>
              </div>
              {m.kind === 'image' && (
                <input
                  className="input media-alt"
                  aria-label={`Describe la foto ${i + 1} (ayuda a personas ciegas)`}
                  placeholder="Describe la foto (opcional)"
                  maxLength={200}
                  value={m.alt ?? ''}
                  onChange={(e) => setAlt(i, e.target.value)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
