import { useId, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { LogIn, UserPlus, X } from 'lucide-react';
import type { AuthResponse, Member, MemberRole } from '../../types/community';
import { ApiRequestError, api, errorText } from '../api';
import { useModalDialog } from './useModalDialog';
import { FieldError, TextField, fieldErrorProps } from './FormField';
import PrivacyNotice from './PrivacyNotice';
import { ORGANIZER } from '../../lib/organizer';

/**
 * Nota de cuentas de demostración: solo en desarrollo local, donde existen los miembros semilla.
 * La versión publicada (VITE_DEMO=1) arranca vacía y no tiene cuentas de prueba.
 */
export const SHOW_DEMO_ACCOUNTS_NOTE = import.meta.env.VITE_DEMO !== '1';
export const DEMO_PASSWORD = 'FET-demo-2026';

export type AuthTab = 'login' | 'register';

type SelfRole = Exclude<MemberRole, 'docente'>;

const ROLE_OPTIONS: { value: SelfRole; label: string }[] = [
  { value: 'estudiante', label: 'Estudiante' },
  { value: 'egresado', label: 'Egresado o egresada' },
  { value: 'empresa', label: 'Empresa' },
  { value: 'contratista', label: 'Contratista' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 10;

type Errors = Record<string, string>;

interface LoginValues {
  email: string;
  password: string;
}

interface RegisterValues {
  name: string;
  email: string;
  password: string;
  role: SelfRole | '';
  headline: string;
  organization: string;
  location: string;
  consent: boolean;
}

const EMPTY_REGISTER: RegisterValues = {
  name: '',
  email: '',
  password: '',
  role: '',
  headline: '',
  organization: '',
  location: '',
  consent: false,
};

export function validateLogin(v: LoginValues): Errors {
  const e: Errors = {};
  if (!v.email.trim()) e.email = 'Escribe tu correo.';
  else if (!EMAIL_RE.test(v.email.trim())) e.email = 'Escribe un correo válido, por ejemplo nombre@fet.edu.co.';
  if (!v.password) e.password = 'Escribe tu contraseña.';
  return e;
}

export function validateRegister(v: RegisterValues): Errors {
  const e: Errors = {};
  const name = v.name.trim();
  if (name.length < 3) e.name = 'Escribe tu nombre (mínimo 3 caracteres).';
  else if (name.length > 100) e.name = 'El nombre admite máximo 100 caracteres.';
  if (!v.email.trim()) e.email = 'Escribe tu correo.';
  else if (!EMAIL_RE.test(v.email.trim())) e.email = 'Escribe un correo válido, por ejemplo nombre@fet.edu.co.';
  if (v.password.length < MIN_PASSWORD) e.password = `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`;
  if (!v.role) e.role = 'Elige tu rol en la comunidad.';
  if (v.headline.trim().length > 140) e.headline = 'El titular admite máximo 140 caracteres.';
  if (!v.consent) e.consent = 'Para crear la cuenta debes autorizar el tratamiento de tus datos personales.';
  return e;
}

const LOGIN_ORDER = ['email', 'password'];
const REGISTER_ORDER = ['name', 'email', 'password', 'role', 'headline', 'organization', 'location', 'consent'];

interface AuthDialogProps {
  open: boolean;
  initialTab?: AuthTab;
  /** Motivo por el que se pide ingresar ("Para dar Me gusta…"). */
  reason?: string | null;
  onClose: () => void;
  onAuthenticated: (user: Member, mode: AuthTab) => void;
}

/** Monta el diálogo solo cuando está abierto: cada apertura empieza con el formulario limpio. */
export default function AuthDialog(props: AuthDialogProps) {
  if (!props.open) return null;
  return <AuthDialogInner {...props} />;
}

function AuthDialogInner({ initialTab = 'login', reason, onClose, onAuthenticated }: AuthDialogProps) {
  const uid = useId().replace(/[^\w-]/g, '');
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [login, setLogin] = useState<LoginValues>({ email: '', password: '' });
  const [reg, setReg] = useState<RegisterValues>(EMPTY_REGISTER);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const dialogRef = useModalDialog<HTMLDivElement>({ open: true, onClose, initialFocusSelector: 'form input' });

  const id = (name: string) => `${uid}-${tab}-${name}`;
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  const focusField = (name: string, which: AuthTab = tab) =>
    document.getElementById(`${uid}-${which}-${name}`)?.focus();

  function switchTab(next: AuthTab, focusTab = false) {
    if (next === tab) return;
    setTab(next);
    setErrors({});
    setFormError(null);
    if (focusTab) document.getElementById(`${uid}-tab-${next}`)?.focus();
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>) {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const next: AuthTab =
        e.key === 'Home' ? 'login' : e.key === 'End' ? 'register' : tab === 'login' ? 'register' : 'login';
      switchTab(next, true);
    }
  }

  function showErrors(found: Errors, order: string[], summary?: string) {
    setErrors(found);
    const keys = order.filter((k) => found[k]);
    const extra = Object.keys(found).filter((k) => !order.includes(k));
    const count = keys.length + extra.length;
    setFormError(summary ?? (count === 1 ? 'Revisa el campo marcado.' : `Revisa los ${count} campos marcados.`));
    const first = keys[0];
    if (first) focusField(first);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const order = tab === 'login' ? LOGIN_ORDER : REGISTER_ORDER;
    const found = tab === 'login' ? validateLogin(login) : validateRegister(reg);
    if (Object.keys(found).length) {
      showErrors(found, order);
      return;
    }
    setErrors({});
    setFormError(null);
    setBusy(true);
    try {
      const res =
        tab === 'login'
          ? await api.post<AuthResponse>('/api/auth/login', { email: login.email.trim(), password: login.password })
          : await api.post<AuthResponse>('/api/auth/register', {
              name: reg.name.trim(),
              email: reg.email.trim(),
              password: reg.password,
              role: reg.role,
              headline: reg.headline.trim() || undefined,
              organization: reg.organization.trim() || undefined,
              location: reg.location.trim() || undefined,
            });
      onAuthenticated(res.user, tab);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiRequestError && err.fields && Object.keys(err.fields).length) {
        showErrors(err.fields, order, err.message);
      } else {
        setFormError(errorText(err));
        if (tab === 'login' && err instanceof ApiRequestError && err.status === 401) focusField('password');
      }
    }
  }

  const isLogin = tab === 'login';

  return (
    <div className="modal-overlay">
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <div className="modal-head">
          <h2 id={titleId} className="modal-title">
            {isLogin ? 'Ingresar a Comunidad Eléctrica FET' : 'Crear tu cuenta'}
          </h2>
          <button type="button" className="icon-btn plain modal-close" onClick={onClose}>
            <X size={20} aria-hidden="true" />
            <span className="sr-only">Cerrar</span>
          </button>
        </div>
        <p id={descId} className="modal-desc">
          {reason ?? 'Puedes leer todo sin cuenta. Para publicar, comentar, escribir o postularte necesitas ingresar.'}
        </p>

        <div role="tablist" aria-label="Tipo de acceso" className="tabs">
          {(
            [
              ['login', 'Ingresar', LogIn],
              ['register', 'Crear cuenta', UserPlus],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              id={`${uid}-tab-${value}`}
              aria-selected={tab === value}
              aria-controls={`${uid}-panel`}
              tabIndex={tab === value ? 0 : -1}
              className={`tab${tab === value ? ' active' : ''}`}
              onClick={() => switchTab(value)}
              onKeyDown={onTabKey}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} className="tab-panel">
          {formError && (
            <div role="alert" className="form-alert">
              {formError}
            </div>
          )}

          {isLogin && SHOW_DEMO_ACCOUNTS_NOTE && (
            <p className="demo-note">
              <span className="badge badge-amber">Demo</span> Cuentas de demostración: cualquier correo semilla (por
              ejemplo carmelo.ruiz@fet.edu.co) con la contraseña <strong>{DEMO_PASSWORD}</strong>
            </p>
          )}

          <form noValidate onSubmit={submit} className="stack auth-form" aria-busy={busy || undefined}>
            {isLogin ? (
              <>
                <TextField
                  id={id('email')}
                  label="Correo electrónico"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={login.email}
                  error={errors.email}
                  onChange={(e) => setLogin({ ...login, email: e.target.value })}
                />
                <TextField
                  id={id('password')}
                  label="Contraseña"
                  password
                  autoComplete="current-password"
                  required
                  value={login.password}
                  error={errors.password}
                  onChange={(e) => setLogin({ ...login, password: e.target.value })}
                />
              </>
            ) : (
              <>
                <TextField
                  id={id('name')}
                  label="Nombre completo"
                  autoComplete="name"
                  required
                  value={reg.name}
                  error={errors.name}
                  onChange={(e) => setReg({ ...reg, name: e.target.value })}
                />
                <TextField
                  id={id('email')}
                  label="Correo electrónico"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={reg.email}
                  error={errors.email}
                  onChange={(e) => setReg({ ...reg, email: e.target.value })}
                />
                <TextField
                  id={id('password')}
                  label="Contraseña"
                  password
                  autoComplete="new-password"
                  required
                  hint={`Mínimo ${MIN_PASSWORD} caracteres. Una frase fácil de recordar funciona bien.`}
                  value={reg.password}
                  error={errors.password}
                  onChange={(e) => setReg({ ...reg, password: e.target.value })}
                />
                <div className="field">
                  <label htmlFor={id('role')} className="field-label">
                    Rol en la comunidad
                    <span className="field-req" aria-hidden="true">
                      {' '}
                      *
                    </span>
                  </label>
                  <select
                    id={id('role')}
                    className="select"
                    required
                    aria-required="true"
                    value={reg.role}
                    onChange={(e) => setReg({ ...reg, role: e.target.value as SelfRole | '' })}
                    {...fieldErrorProps(id('role'), errors.role)}
                    aria-describedby={[errors.role ? `${id('role')}-error` : '', `${id('role')}-hint`]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <option value="">Elige una opción</option>
                    {ROLE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <p id={`${id('role')}-hint`} className="field-hint">
                    El rol docente lo asigna la moderación de la comunidad después de verificarlo.
                  </p>
                  <FieldError id={id('role')} error={errors.role} />
                </div>
                <TextField
                  id={id('headline')}
                  label="Titular profesional"
                  placeholder="Ej.: Estudiante de 8.º semestre · Instalaciones residenciales"
                  maxLength={140}
                  value={reg.headline}
                  error={errors.headline}
                  onChange={(e) => setReg({ ...reg, headline: e.target.value })}
                />
                <TextField
                  id={id('organization')}
                  label="Organización"
                  autoComplete="organization"
                  value={reg.organization}
                  error={errors.organization}
                  onChange={(e) => setReg({ ...reg, organization: e.target.value })}
                />
                <TextField
                  id={id('location')}
                  label="Ubicación"
                  autoComplete="address-level2"
                  placeholder="Ej.: Neiva, Huila"
                  value={reg.location}
                  error={errors.location}
                  onChange={(e) => setReg({ ...reg, location: e.target.value })}
                />
                <div className="field">
                  <div className="check">
                    <input
                      id={id('consent')}
                      type="checkbox"
                      required
                      aria-required="true"
                      checked={reg.consent}
                      onChange={(e) => setReg({ ...reg, consent: e.target.checked })}
                      {...fieldErrorProps(id('consent'), errors.consent)}
                    />
                    <label htmlFor={id('consent')}>
                      Autorizo a {ORGANIZER.company}, que administra la Comunidad Eléctrica FET, el tratamiento de mis
                      datos personales conforme a la Ley 1581 de 2012 y al aviso de privacidad.
                      <span className="field-req" aria-hidden="true">
                        {' '}
                        *
                      </span>
                    </label>
                  </div>
                  <button
                    type="button"
                    className="btn btn-text btn-link"
                    aria-expanded={showPrivacy}
                    aria-controls={`${uid}-privacy`}
                    onClick={() => setShowPrivacy((v) => !v)}
                  >
                    {showPrivacy ? 'Ocultar el aviso de privacidad' : 'Leer el aviso de privacidad'}
                  </button>
                  <div id={`${uid}-privacy`} hidden={!showPrivacy} className="privacy-box">
                    {showPrivacy && <PrivacyNotice id={`${uid}-aviso`} />}
                  </div>
                  <FieldError id={id('consent')} error={errors.consent} />
                </div>
              </>
            )}

            <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
              {isLogin ? <LogIn size={18} aria-hidden="true" /> : <UserPlus size={18} aria-hidden="true" />}
              {busy ? (isLogin ? 'Ingresando…' : 'Creando cuenta…') : isLogin ? 'Ingresar' : 'Crear cuenta'}
            </button>
          </form>

          <p className="small muted center">
            {isLogin ? '¿Aún no tienes cuenta? ' : '¿Ya tienes cuenta? '}
            <button type="button" className="btn-inline" onClick={() => switchTab(isLogin ? 'register' : 'login')}>
              {isLogin ? 'Crea una aquí' : 'Ingresa aquí'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
