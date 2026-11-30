import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { AlertTriangle, Calculator, Gauge, Scale, TrendingDown, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import VoltageDropCalculator from './VoltageDropCalculator';
import PowerFactorCalculator from './PowerFactorCalculator';
import OhmPowerCalculator from './OhmPowerCalculator';
import RegulationsList from './RegulationsList';
import './tools.css';

export type ToolTab = 'caida' | 'fp' | 'potencia' | 'normativa';

const TABS: ReadonlyArray<{ id: ToolTab; label: string; icon: LucideIcon }> = [
  { id: 'caida', label: 'Caída de tensión', icon: TrendingDown },
  { id: 'fp', label: 'Factor de potencia', icon: Gauge },
  { id: 'potencia', label: 'Potencia y corriente', icon: Zap },
  { id: 'normativa', label: 'Normativa', icon: Scale },
];

interface ToolsViewProps {
  /** Pestaña inicial (por defecto, caída de tensión). */
  initialTab?: ToolTab;
}

export default function ToolsView({ initialTab = 'caida' }: ToolsViewProps) {
  const uid = useId();
  const [tab, setTab] = useState<ToolTab>(initialTab);
  const tabRefs = useRef<Partial<Record<ToolTab, HTMLButtonElement | null>>>({});

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>) {
    const i = TABS.findIndex((t) => t.id === tab);
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const id = TABS[next].id;
    setTab(id);
    tabRefs.current[id]?.focus();
  }

  return (
    <div className="view wide tools-view">
      <header className="view-header">
        <div>
          <span className="view-eyebrow">
            <Calculator size={15} aria-hidden="true" />
            Herramientas
          </span>
          <h1 className="view-title">Calculadoras y normativa</h1>
          <p className="view-subtitle">
            Cálculos rápidos para el día a día del electricista y enlaces a la normativa oficial de Colombia.
          </p>
        </div>
      </header>

      <div className="tools-disclaimer" role="note">
        <AlertTriangle size={20} aria-hidden="true" />
        <p>
          <strong>Cálculos orientativos.</strong> Sirven para estimar, no para diseñar ni certificar: verifica con la
          norma vigente y un profesional matriculado. Esta comunidad no es oficial de la FET.
        </p>
      </div>

      <div role="tablist" aria-label="Herramientas" className="tools-tabs">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            ref={(el) => {
              tabRefs.current[id] = el;
            }}
            type="button"
            role="tab"
            id={`${uid}-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`${uid}-panel`}
            tabIndex={tab === id ? 0 : -1}
            className={`tools-tab${tab === id ? ' active' : ''}`}
            onClick={() => setTab(id)}
            onKeyDown={onTabKey}
          >
            <Icon size={18} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} className="card tools-panel">
        {tab === 'caida' && <VoltageDropCalculator />}
        {tab === 'fp' && <PowerFactorCalculator />}
        {tab === 'potencia' && <OhmPowerCalculator />}
        {tab === 'normativa' && <RegulationsList />}
      </div>
    </div>
  );
}
