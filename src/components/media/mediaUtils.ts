// Utilidades de fotos y videos de las publicaciones: enlaces de YouTube/Vimeo, compresión y resumen.
import type { PostMedia } from '../../types/community';

export const MAX_MEDIA_ITEMS = 8;
/** Tamaño máximo de un video subido (el servidor acepta hasta ≈ 15 MB). */
export const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
/** Un GIF no se recomprime (perdería la animación): se acepta tal cual hasta este tamaño. */
export const MAX_GIF_BYTES = 2 * 1024 * 1024;
/** Lado mayor de las fotos tras comprimirlas. */
export const MAX_IMAGE_SIDE = 1600;

/** Reconoce enlaces de YouTube y Vimeo y devuelve el video embebible, o null. */
export function parseVideoLink(raw: string): Extract<PostMedia, { kind: 'youtube' | 'vimeo' }> | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');
  const valid = (id: string | null | undefined) => (id && /^[\w-]{6,20}$/.test(id) ? id : null);
  if (host === 'youtu.be') {
    const id = valid(url.pathname.split('/')[1]);
    return id ? { kind: 'youtube', id } : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const parts = url.pathname.split('/').filter(Boolean);
    const id =
      url.pathname === '/watch'
        ? valid(url.searchParams.get('v'))
        : ['embed', 'shorts', 'live', 'v'].includes(parts[0] ?? '')
          ? valid(parts[1])
          : null;
    return id ? { kind: 'youtube', id } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = url.pathname
      .split('/')
      .filter(Boolean)
      .find((p) => /^\d{6,12}$/.test(p));
    return id ? { kind: 'vimeo', id } : null;
  }
  return null;
}

export function embedUrl(m: Extract<PostMedia, { kind: 'youtube' | 'vimeo' }>): string {
  return m.kind === 'youtube'
    ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.id)}`
    : `https://player.vimeo.com/video/${encodeURIComponent(m.id)}`;
}

export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}

/** Reduce la foto a MAX_IMAGE_SIDE px y la guarda como JPEG (las fotos de celular pesan varios MB). */
export async function compressImage(file: File): Promise<string> {
  if (file.type === 'image/gif') {
    if (file.size > MAX_GIF_BYTES) throw new Error('El GIF es demasiado pesado (máximo 2 MB).');
    return readAsDataUrl(file);
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No pudimos abrir esa imagen.'));
      el.src = url;
    });
    const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return readAsDataUrl(file);
    ctx.fillStyle = '#ffffff'; // fondo para PNG transparentes al pasar a JPEG
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** "3 fotos y 1 video" para el resumen del publicador. */
export function describeMedia(items: PostMedia[]): string {
  const photos = items.filter((m) => m.kind === 'image').length;
  const videos = items.length - photos;
  const parts = [];
  if (photos) parts.push(`${photos} ${photos === 1 ? 'foto' : 'fotos'}`);
  if (videos) parts.push(`${videos} ${videos === 1 ? 'video' : 'videos'}`);
  return parts.join(' y ') || 'Sin fotos ni videos';
}

export function parseMediaAnswer(value: string | undefined): PostMedia[] {
  if (!value) return [];
  try {
    const v: unknown = JSON.parse(value);
    return Array.isArray(v) ? (v as PostMedia[]) : [];
  } catch {
    return [];
  }
}
