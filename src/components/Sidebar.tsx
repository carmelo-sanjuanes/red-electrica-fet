import {
  BookOpen,
  Briefcase,
  Calculator,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Newspaper,
  PenLine,
  Users,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Member } from '../types/community';
import type { ViewId } from '../lib/router';
import { VIEW_SLUG } from '../lib/router';
import AccountMenu from './shell/AccountMenu';
import type { AccountActions } from './shell/AccountMenu';
import { ORGANIZER } from '../lib/organizer';

export type { ViewId };

interface NavEntry {
  id: ViewId;
  label: string;
  short: string;
  icon: LucideIcon;
}

/** Orden: lo que se lee (noticias, foros), lo que se conversa, oportunidades y personas. */
export const NAV_ITEMS: NavEntry[] = [
  { id: 'feed', label: 'Noticias y actualizaciones', short: 'Inicio', icon: Newspaper },
  { id: 'forum', label: 'Foros técnicos', short: 'Foros', icon: MessagesSquare },
  { id: 'chat', label: 'Mensajes y chat', short: 'Chat', icon: MessageCircle },
  { id: 'marketplace', label: 'Empleos, oferta y demanda', short: 'Empleos', icon: Briefcase },
  { id: 'courses', label: 'Cursos y formación', short: 'Cursos', icon: BookOpen },
  { id: 'directory', label: 'Directorio de miembros', short: 'Personas', icon: Users },
  { id: 'tools', label: 'Herramientas y calculadoras', short: 'Herramientas', icon: Calculator },
  { id: 'ads', label: 'Aliados', short: 'Aliados', icon: Megaphone },
];

interface ShellAccountProps extends AccountActions {
  me: Member | null;
  /** true mientras se consulta GET /api/auth/me. */
  checkingSession?: boolean;
}

interface SidebarProps extends ShellAccountProps {
  view: ViewId;
  onNavigate: (view: ViewId) => void;
  onCompose: () => void;
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true">
        <Zap size={22} strokeWidth={2.4} />
      </span>
      <span>
        <span className="brand-name">Comunidad Eléctrica FET</span>
        <br />
        <span className="brand-tagline">Ingeniería Eléctrica y grupos de interés</span>
      </span>
    </div>
  );
}

/** Enlace real (href con hash) para que funcionen "abrir en pestaña nueva" y el historial. */
function NavLink({
  item,
  active,
  className,
  onNavigate,
  iconSize,
  text,
}: {
  item: NavEntry;
  active: boolean;
  className: string;
  onNavigate: (view: ViewId) => void;
  iconSize: number;
  text: string;
}) {
  const Icon = item.icon;
  return (
    <a
      href={`#/${VIEW_SLUG[item.id]}`}
      className={`${className}${active ? ' active' : ''}`}
      aria-current={active ? 'page' : undefined}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onNavigate(item.id);
      }}
    >
      <Icon size={iconSize} aria-hidden="true" />
      {text}
    </a>
  );
}

export default function Sidebar({ view, onNavigate, onCompose, me, checkingSession, ...account }: SidebarProps) {
  return (
    <aside className="sidebar" aria-label="Barra lateral">
      <Brand />
      <nav className="nav" aria-label="Navegación principal">
        <span className="nav-label" aria-hidden="true">
          Comunidad
        </span>
        {NAV_ITEMS.filter((item) => item.id !== 'ads').map((item) => (
          <NavLink
            key={item.id}
            item={item}
            active={view === item.id}
            className="nav-item"
            onNavigate={onNavigate}
            iconSize={20}
            text={item.label}
          />
        ))}
      </nav>

      <div className="sidebar-cta">
        <button type="button" className="btn btn-primary btn-block" onClick={onCompose}>
          <PenLine size={18} aria-hidden="true" />
          Publicar algo
        </button>
      </div>

      <div className="sidebar-footer">
        <AccountMenu me={me} checking={checkingSession} variant="full" placement="up" {...account} />
        <p className="sidebar-disclaimer">Una iniciativa de {ORGANIZER.company}. No es un sitio oficial de la FET.</p>
      </div>
    </aside>
  );
}

type MobileTopbarProps = ShellAccountProps & { onCompose: () => void; onNavigate: (view: ViewId) => void };

export function MobileTopbar({ me, checkingSession, onCompose, onNavigate, ...account }: MobileTopbarProps) {
  return (
    <header className="mobile-topbar">
      <Brand />
      <div className="row" style={{ gap: 8 }}>
        <a
          className="icon-btn"
          href={`#/${VIEW_SLUG.tools}`}
          onClick={(event) => {
            event.preventDefault();
            onNavigate('tools');
          }}
        >
          <Calculator size={20} aria-hidden="true" />
          <span className="sr-only">Herramientas y calculadoras</span>
        </a>
        <button type="button" className="icon-btn" onClick={onCompose}>
          <PenLine size={20} aria-hidden="true" />
          <span className="sr-only">Publicar algo</span>
        </button>
        <AccountMenu me={me} checking={checkingSession} variant="compact" placement="down" {...account} />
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
      {/* Herramientas va en la barra superior: ocho botones no caben a 320 px. */}
      {NAV_ITEMS.filter((item) => item.id !== 'tools').map((item) => (
        <NavLink
          key={item.id}
          item={item}
          active={view === item.id}
          className="mobile-nav-item"
          onNavigate={onNavigate}
          iconSize={21}
          text={item.short}
        />
      ))}
    </nav>
  );
}
