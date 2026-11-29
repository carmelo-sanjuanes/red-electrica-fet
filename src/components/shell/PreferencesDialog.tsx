import { useId } from 'react';
import { Check, X } from 'lucide-react';
import { MOTION_OPTIONS, TEXT_SCALE_OPTIONS, THEME_OPTIONS } from '../../lib/prefs';
import type { Prefs } from '../../lib/prefs';
import { useModalDialog } from './useModalDialog';

interface PreferencesDialogProps {
  open: boolean;
  prefs: Prefs;
  onChange: (patch: Partial<Prefs>) => void;
  onClose: () => void;
}

export default function PreferencesDialog(props: PreferencesDialogProps) {
  if (!props.open) return null;
  return <PreferencesDialogInner {...props} />;
}

function PreferencesDialogInner({ prefs, onChange, onClose }: PreferencesDialogProps) {
  const uid = useId().replace(/[^\w-]/g, '');
  const dialogRef = useModalDialog<HTMLDivElement>({ open: true, onClose });
  const id = (n: string) => `${uid}-${n}`;

  return (
    <div className="modal-overlay">
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id('title')}
        aria-describedby={id('desc')}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h2 id={id('title')} className="modal-title">
            Preferencias de accesibilidad
          </h2>
          <button type="button" className="icon-btn plain modal-close" onClick={onClose}>
            <X size={20} aria-hidden="true" />
            <span className="sr-only">Cerrar</span>
          </button>
        </div>
        <p id={id('desc')} className="modal-desc">
          Los cambios se aplican al instante y se guardan en este dispositivo.
        </p>

        <fieldset className="pref-group">
          <legend className="field-label">Tema de color</legend>
          <div className="pref-options">
            {THEME_OPTIONS.map((o) => (
              <label key={o.value} className={`pref-option${prefs.theme === o.value ? ' checked' : ''}`}>
                <input
                  type="radio"
                  name={id('theme')}
                  value={o.value}
                  checked={prefs.theme === o.value}
                  onChange={() => onChange({ theme: o.value })}
                />
                <span className="pref-label">{o.label}</span>
                <span className="pref-hint">{o.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="pref-group">
          <legend className="field-label">Tamaño del texto</legend>
          <div className="pref-options">
            {TEXT_SCALE_OPTIONS.map((o) => (
              <label key={o.value} className={`pref-option${prefs.textScale === o.value ? ' checked' : ''}`}>
                <input
                  type="radio"
                  name={id('scale')}
                  value={o.value}
                  checked={prefs.textScale === o.value}
                  onChange={() => onChange({ textScale: o.value })}
                />
                <span className="pref-label">{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="pref-group">
          <legend className="field-label">Movimiento</legend>
          <div className="pref-options">
            {MOTION_OPTIONS.map((o) => (
              <label key={o.value} className={`pref-option${prefs.motion === o.value ? ' checked' : ''}`}>
                <input
                  type="radio"
                  name={id('motion')}
                  value={o.value}
                  checked={prefs.motion === o.value}
                  onChange={() => onChange({ motion: o.value })}
                />
                <span className="pref-label">{o.label}</span>
                <span className="pref-hint">{o.hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="row modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            <Check size={18} aria-hidden="true" />
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}
