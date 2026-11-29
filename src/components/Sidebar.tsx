import { BookOpen, Briefcase, Megaphone, MessagesSquare, Newspaper, PenLine, Users, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Member } from '../types/community';
import Avatar from './Avatar';
import { ROLE_LABEL } from './api';

export type ViewId = 'feed' | 'chat' | 'marketplace' | 'courses' | 'directory' | 'ads';

interface NavEntry {
  id: ViewId;
  label: string;
  short: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavEntry[] = [
  { id: 'feed', label: 'Noticias y actualizaciones', short: 'Noticias', icon: Newspaper },
  { id: 'chat', label: 'Mensajes y chat', short: 'Chat', icon: MessagesSquare },
  { id: 'marketplace', label: 'Empleos, oferta y demanda', short: 'Empleos', icon: Briefcase },
  { id: 'courses', label: 'Cursos y formación', short: 'Cursos', icon: BookOpen },
  { id: 'directory', label: 'Directorio de miembros', short: 'Directorio', icon: Users },
  { id: 'ads', label: 'Aliados', short: 'Aliados', icon: Megaphone },
];

interface SidebarProps {
  view: ViewId;
  onNavigate: (view: ViewId) => void;
  onCompose: () => void;
  me: Member | null;
  members: Member[];
  onChangeMe: (id: string) => void;
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <Zap size={22} strokeWidth={2.4} />
      </span>
      <span>
        <span className="brand-name">Red Eléctrica FET</span>
        <br />
        <span className="brand-tagline">Ingeniería Eléctrica y grupos de interés</span>
      </span>
    </div>
  );
}

export default function Sidebar({ view, onNavigate, onCompose, me, members, onChangeMe }: SidebarProps) {
  return (
    <aside className="sidebar" aria-label="Navegación principal">
      <Brand />
      <nav className="nav">
        <span className="nav-label">Comunidad</span>
        {NAV_ITEMS.filter((item) => item.id !== 'ads').map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item${view === item.id ? ' active' : ''}`}
              aria-current={view === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <Icon size={20} aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-cta">
        <button type="button" className="btn btn-primary btn-block" onClick={onCompose}>
          <PenLine size={18} aria-hidden="true" />
          Publicar algo
        </button>
      </div>

      {me && (
        <div className="sidebar-footer">
          <div className="me-card">
            <Avatar member={me} showPresence />
            <div style={{ minWidth: 0 }}>
              <div className="me-name">{me.name}</div>
              <div className="me-role">{ROLE_LABEL[me.role]}</div>
            </div>
          </div>
          {members.length > 1 && (
            <label className="tiny muted" style={{ display: 'block', padding: '6px 10px 0' }}>
              <span className="sr-only">Cambiar de perfil</span>
              <select
                className="select"
                style={{ minHeight: 40, padding: '6px 12px', fontSize: 13 }}
                value={me.id}
                onChange={(e) => onChangeMe(e.target.value)}
                aria-label="Cambiar de perfil"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    Entrar como {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
    </aside>
  );
}

interface MobileTopbarProps {
  me: Member | null;
  onCompose: () => void;
}

export function MobileTopbar({ me, onCompose }: MobileTopbarProps) {
  return (
    <header className="mobile-topbar">
      <Brand />
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="icon-btn" onClick={onCompose} aria-label="Publicar algo">
          <PenLine size={20} aria-hidden="true" />
        </button>
        {me && <Avatar member={me} size="sm" />}
      </div>
    </header>
  );
}

interface MobileNavProps {
  view: ViewId;
  onNavigate: (view: ViewId) => void;
}

export function MobileNav({ view, onNavigate }: MobileNavProps) {
  return (
    <nav className="mobile-nav" aria-label="Navegación principal">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-item${view === item.id ? ' active' : ''}`}
            aria-current={view === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            <Icon size={21} aria-hidden="true" />
            {item.short}
          </button>
        );
      })}
    </nav>
  );
}
