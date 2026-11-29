import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Save, X } from 'lucide-react';
import type { AuthResponse, Member, UpdateProfilePayload } from '../../types/community';
import { ApiRequestError, ROLE_LABEL, api, errorText } from '../api';
import Avatar from '../Avatar';
import { useModalDialog } from './useModalDialog';
import { FieldError, TextField, fieldErrorProps } from './FormField';

interface ProfileDialogProps {
  open: boolean;
  me: Member | null;
  onClose: () => void;
  onSaved: (user: Member) => void;
  onAuthLost: () => void;
}

export function parseSkills(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(',')) {
    const s = raw.trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
}

export default function ProfileDialog(props: ProfileDialogProps) {
  if (!props.open || !props.me) return null;
  return <ProfileDialogInner {...props} me={props.me} />;
}

function ProfileDialogInner({ me, onClose, onSaved, onAuthLost }: ProfileDialogProps & { me: Member }) {
  const uid = useId().replace(/[^\w-]/g, '');
  const [values, setValues] = useState({
    headline: me.headline ?? '',
    bio: me.bio ?? '',
    skills: (me.skills ?? []).join(', '),
    location: me.location ?? '',
    organization: me.organization ?? '',
    online: me.online,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useModalDialog<HTMLDivElement>({ open: true, onClose, initialFocusSelector: 'form input' });
  const id = (n: string) => `${uid}-${n}`;

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (values.headline.trim().length > 140) e.headline = 'El titular admite máximo 140 caracteres.';
    if (values.bio.trim().length > 1000) e.bio = 'La biografía admite máximo 1000 caracteres.';
    const skills = parseSkills(values.skills);
    if (skills.length > 12) e.skills = 'Puedes indicar máximo 12 habilidades.';
    else if (skills.some((s) => s.length > 40)) e.skills = 'Cada habilidad admite máximo 40 caracteres.';
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const found = validate();
    if (Object.keys(found).length) {
      setErrors(found);
      setFormError('Revisa los campos marcados.');
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(null);
    const payload: UpdateProfilePayload = {
      headline: values.headline.trim(),
      bio: values.bio.trim(),
      skills: parseSkills(values.skills),
      location: values.location.trim(),
      organization: values.organization.trim(),
      online: values.online,
    };
    try {
      const res = await api.patch<AuthResponse>('/api/auth/me', payload);
      onSaved(res.user);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiRequestError && err.status === 401) {
        onAuthLost();
        return;
      }
      if (err instanceof ApiRequestError && err.fields) {
        const mapped: Record<string, string> = {};
        for (const [k, v] of Object.entries(err.fields)) mapped[k.split('.')[0] ?? k] ??= v;
        setErrors(mapped);
      }
      setFormError(errorText(err));
    }
  }

  return (
    <div className="modal-overlay">
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id('title')}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h2 id={id('title')} className="modal-title">
            Mi perfil
          </h2>
          <button type="button" className="icon-btn plain modal-close" onClick={onClose}>
            <X size={20} aria-hidden="true" />
            <span className="sr-only">Cerrar</span>
          </button>
        </div>
        <div className="row profile-summary">
          <Avatar member={me} size="lg" />
          <div style={{ minWidth: 0 }}>
            <div className="strong">{me.name}</div>
            <div className="small muted">
              {ROLE_LABEL[me.role]}
              {me.email ? ` · ${me.email}` : ''}
            </div>
          </div>
        </div>
        <p className="small muted">El nombre, el correo y el rol no se cambian aquí: pídelo a la moderación.</p>

        {formError && (
          <div role="alert" className="form-alert">
            {formError}
          </div>
        )}

        <form noValidate onSubmit={submit} className="stack" aria-busy={busy || undefined}>
          <TextField
            id={id('headline')}
            label="Titular profesional"
            maxLength={140}
            value={values.headline}
            error={errors.headline}
            onChange={(e) => setValues({ ...values, headline: e.target.value })}
          />
          <div className="field">
            <label htmlFor={id('bio')} className="field-label">
              Sobre mí<span className="field-opt"> (opcional)</span>
            </label>
            <textarea
              id={id('bio')}
              className="textarea"
              maxLength={1000}
              value={values.bio}
              onChange={(e) => setValues({ ...values, bio: e.target.value })}
              {...fieldErrorProps(id('bio'), errors.bio)}
            />
            <FieldError id={id('bio')} error={errors.bio} />
          </div>
          <TextField
            id={id('skills')}
            label="Habilidades"
            hint="Sepáralas con comas. Ej.: RETIE, fotovoltaica, AutoCAD Electrical (máximo 12)."
            value={values.skills}
            error={errors.skills}
            onChange={(e) => setValues({ ...values, skills: e.target.value })}
          />
          <TextField
            id={id('organization')}
            label="Organización"
            autoComplete="organization"
            value={values.organization}
            error={errors.organization}
            onChange={(e) => setValues({ ...values, organization: e.target.value })}
          />
          <TextField
            id={id('location')}
            label="Ubicación"
            autoComplete="address-level2"
            value={values.location}
            error={errors.location}
            onChange={(e) => setValues({ ...values, location: e.target.value })}
          />
          <div className="check">
            <input
              id={id('online')}
              type="checkbox"
              checked={values.online}
              onChange={(e) => setValues({ ...values, online: e.target.checked })}
            />
            <label htmlFor={id('online')}>Mostrarme «En línea» a la comunidad</label>
          </div>
          <div className="row wrap modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Save size={18} aria-hidden="true" />
              {busy ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
