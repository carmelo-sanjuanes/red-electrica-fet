import type { Member } from '../types/community';
import { initials } from './api';

interface AvatarProps {
  member?: Member | null;
  name?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  showPresence?: boolean;
}

const FALLBACK = '#15803D';
const MIN_RATIO = 4.5;

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Contraste WCAG del texto blanco sobre el color dado. */
export function contrastWithWhite(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 1;
  return 1.05 / (luminance(rgb) + 0.05);
}

const cache = new Map<string, string>();

/**
 * Oscurece el color del miembro (mezclándolo con negro, sin cambiar el tono) hasta que las iniciales
 * blancas alcancen ≥ 4,5:1. Los datos no cambian: solo el color con que se pinta.
 */
export function accessibleAvatarColor(hex: string | undefined): string {
  const key = hex ?? FALLBACK;
  const hit = cache.get(key);
  if (hit) return hit;
  const rgb = parseHex(key) ?? parseHex(FALLBACK)!;
  let out = rgb;
  for (let f = 1; f >= 0; f -= 0.02) {
    out = [rgb[0] * f, rgb[1] * f, rgb[2] * f];
    if (1.05 / (luminance(out) + 0.05) >= MIN_RATIO + 0.05) break;
  }
  const result = toHex(out);
  cache.set(key, result);
  return result;
}

export default function Avatar({ member, name, color, size = 'md', showPresence = false }: AvatarProps) {
  const label = member?.name ?? name ?? 'Miembro';
  const bg = accessibleAvatarColor(member?.color ?? color);
  const cls = size === 'md' ? 'avatar' : `avatar ${size}`;
  return (
    <span className="avatar-wrap">
      <span className={cls} style={{ background: bg, color: '#ffffff' }} aria-hidden="true">
        {initials(label)}
      </span>
      {showPresence && member?.online && (
        <span className="presence" title="En línea">
          <span className="sr-only">En línea</span>
        </span>
      )}
    </span>
  );
}
