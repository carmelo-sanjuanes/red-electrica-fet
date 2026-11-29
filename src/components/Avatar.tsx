import type { Member } from '../types/community';
import { initials } from './api';

interface AvatarProps {
  member?: Member | null;
  name?: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg';
  showPresence?: boolean;
}

export default function Avatar({ member, name, color, size = 'md', showPresence = false }: AvatarProps) {
  const label = member?.name ?? name ?? 'Miembro';
  const bg = member?.color ?? color ?? '#15803D';
  const cls = size === 'md' ? 'avatar' : `avatar ${size}`;
  return (
    <span className="avatar-wrap">
      <span className={cls} style={{ background: bg }} aria-hidden="true">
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
