import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, LogIn, RefreshCw, UserPlus, WifiOff } from 'lucide-react';
import type { Ad, Channel, Course, DeleteResponse, Job, Member, MeResponse, Post } from './types/community';
import Sidebar, { MobileNav, MobileTopbar } from './components/Sidebar';
import FeedView from './components/FeedView';
import ChatView from './components/ChatView';
import type { ChatTarget } from './components/ChatView';
import MarketplaceView from './components/MarketplaceView';
import CoursesView from './components/CoursesView';
import DirectoryView from './components/DirectoryView';
import ToolsView from './components/tools/ToolsView';
import ForumView from './components/ForumView';
import AdsPanel from './components/AdsPanel';
import ProgressiveComposer from './components/ProgressiveComposer';
import type { ComposerKind, Published } from './components/ProgressiveComposer';
import { api, errorText, isAuthError } from './components/api';
import type { NotifyKind } from './components/api';
import AuthDialog from './components/shell/AuthDialog';
import type { AuthTab } from './components/shell/AuthDialog';
import ProfileDialog from './components/shell/ProfileDialog';
import PreferencesDialog from './components/shell/PreferencesDialog';
import SearchBox from './components/shell/SearchBox';
import type { SearchHit } from './components/shell/SearchBox';
import { VIEW_TITLE, documentTitle, toHash, useHashRoute } from './lib/router';
import type { Route, ViewId } from './lib/router';
import { usePrefs } from './lib/prefs';
import { ORGANIZER } from './lib/organizer';

interface ComposerState {
  open: boolean;
  kind?: ComposerKind;
}

interface AuthState {
  open: boolean;
  tab: AuthTab;
  reason: string | null;
}

interface CommunityData {
  members: Member[];
  posts: Post[];
  jobs: Job[];
  courses: Course[];
  ads: Ad[];
  channels: Channel[];
}

const TOAST_MS = 6000;
/** Los errores se leen con más calma: duran más en pantalla. */
const TOAST_ERROR_MS = 9000;

interface Toast {
  text: string;
  kind: NotifyKind;
}

/** Sesión: 'checking' mientras se consulta; 'unknown' si falló la red (no se sabe si hay sesión). */
type SessionState = 'checking' | 'unknown' | 'ready';

/** Tarjeta a la que llevar el foco tras elegir un resultado de la búsqueda global. */
interface FocusTarget {
  elementId: string;
  nonce: number;
}

const TOAST_ICON: Record<NotifyKind, typeof CheckCircle2> = {
  ok: CheckCircle2,
  error: AlertTriangle,
  info: Info,
};
/** Prefijo leído por el lector de pantalla (el icono es decorativo). */
const TOAST_PREFIX: Record<NotifyKind, string> = { ok: '', error: 'Error: ', info: '' };

async function fetchCommunity(): Promise<CommunityData> {
  const [members, posts, jobs, courses, ads, channels] = await Promise.all([
    api.get<Member[]>('/api/members'),
    api.get<Post[]>('/api/posts'),
    api.get<Job[]>('/api/jobs'),
    api.get<Course[]>('/api/courses'),
    api.get<Ad[]>('/api/ads'),
    api.get<Channel[]>('/api/channels'),
  ]);
  return { members, posts, jobs, courses, ads, channels };
}

function ToastView({ toast, inChat }: { toast: Toast; inChat: boolean }) {
  const Icon = TOAST_ICON[toast.kind];
  return (
    <div className={`toast toast-${toast.kind}${inChat ? ' toast-chat' : ''}`} aria-hidden="true">
      <Icon size={18} />
      <span className="toast-text">{toast.text}</span>
    </div>
  );
}

const replaceById = <T extends { id: string }>(list: T[], item: T) => list.map((x) => (x.id === item.id ? item : x));

function upsertMember(list: Member[], m: Member): Member[] {
  return list.some((x) => x.id === m.id) ? replaceById(list, m) : [...list, m];
}

const firstName = (name: string) => name.replace(/^(Dr\.|Dra\.|Ing\.|Lic\.|MSc\.)\s+/i, '').split(/\s+/)[0] ?? name;

export default function App() {
  const [route, setRoute] = useHashRoute();
  const view = route.view;
  const [prefs, updatePrefs] = usePrefs();
  const [me, setMe] = useState<Member | null>(null);
  const [session, setSession] = useState<SessionState>('checking');
  const [members, setMembers] = useState<Member[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chatTarget, setChatTarget] = useState<ChatTarget | null>(null);
  const [composer, setComposer] = useState<ComposerState>({ open: false });
  const [auth, setAuth] = useState<AuthState>({ open: false, tab: 'login', reason: null });
  const [profileOpen, setProfileOpen] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  // Tarjeta pendiente de enfocar (ref: se consume en un efecto sin setState); el contador dispara el efecto.
  const pendingFocus = useRef<FocusTarget | null>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const mainRef = useRef<HTMLElement>(null);
  const announcerRef = useRef<HTMLDivElement>(null);

  // notify(text) sigue funcionando: sin tipo es 'info' (neutro), nunca un éxito supuesto.
  const notify = useCallback((text: string, kind: NotifyKind = 'info') => {
    window.clearTimeout(toastTimer.current);
    setToast({ text, kind });
    toastTimer.current = window.setTimeout(() => setToast(null), kind === 'error' ? TOAST_ERROR_MS : TOAST_MS);
  }, []);

  const applyData = useCallback((data: CommunityData) => {
    setMembers(data.members);
    setPosts(data.posts);
    setJobs(data.jobs);
    setCourses(data.courses);
    setAds(data.ads);
    setChannels(data.channels);
  }, []);

  // Carga inicial: datos públicos + sesión. Los setState ocurren en callbacks (no en el cuerpo del efecto).
  useEffect(() => {
    let alive = true;
    fetchCommunity()
      .then((data) => alive && applyData(data))
      .catch((err: unknown) => alive && setLoadError(errorText(err)))
      .finally(() => alive && setLoading(false));
    api
      .get<MeResponse>('/api/auth/me')
      .then((res) => {
        if (!alive) return;
        setMe(res.user);
        setSession('ready');
      })
      // Un 401 significa «sin sesión»; un error de red no permite saberlo (no se muestra como anónimo).
      .catch((err: unknown) => alive && setSession(isAuthError(err) ? 'ready' : 'unknown'));
    return () => {
      alive = false;
    };
  }, [applyData]);

  const checkSession = useCallback(async () => {
    setSession('checking');
    try {
      const res = await api.get<MeResponse>('/api/auth/me');
      setMe(res.user);
      setSession('ready');
    } catch (err) {
      setSession(isAuthError(err) ? 'ready' : 'unknown');
    }
  }, []);

  const reload = useCallback(async () => {
    if (session === 'unknown') void checkSession();
    setLoading(true);
    setLoadError(null);
    try {
      applyData(await fetchCommunity());
    } catch (err) {
      setLoadError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, [applyData, session, checkSession]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // Alto real de las barras móviles (varía con el tamaño de texto y la sesión): el chat lo usa
  // para que el campo de mensaje nunca quede debajo de la barra inferior.
  useEffect(() => {
    const root = document.documentElement;
    const measure = () => {
      const top = document.querySelector<HTMLElement>('.mobile-topbar');
      const nav = document.querySelector<HTMLElement>('.mobile-nav');
      root.style.setProperty('--topbar-h', `${top?.offsetHeight ?? 0}px`);
      root.style.setProperty('--mobilenav-h', `${nav?.offsetHeight ?? 0}px`);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    document.querySelectorAll('.mobile-topbar, .mobile-nav').forEach((el) => ro.observe(el));
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // ---- Navegación: título, anuncio y foco en cada cambio de ruta ----
  // Se compara con la ruta anterior (no con un "primer render"): StrictMode ejecuta los efectos dos veces
  // y no debe robar el foco al cargar la página.
  const lastRouteKey = useRef(toHash(route));
  useEffect(() => {
    document.title = documentTitle(route);
    const key = toHash(route);
    if (key === lastRouteKey.current) return;
    lastRouteKey.current = key;
    if (announcerRef.current) announcerRef.current.textContent = `Cargado: ${VIEW_TITLE[route.view]}`;
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [route]);

  // Resultado de la búsqueda global: tras navegar (y cuando los datos estén), se desplaza a la tarjeta,
  // se enfoca y se resalta un momento. Va después del efecto de ruta para no perder el foco en <main>.
  useEffect(() => {
    const target = pendingFocus.current;
    if (!target) return;
    const el = document.getElementById(target.elementId);
    if (!el) {
      if (!loading) pendingFocus.current = null;
      return;
    }
    pendingFocus.current = null;
    const reduce = document.documentElement.getAttribute('data-motion') === 'reduce';
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
    el.classList.add('is-highlighted');
    window.setTimeout(() => el.classList.remove('is-highlighted'), 2500);
  }, [focusRequest, route, loading, posts, jobs, courses, members]);

  const go = useCallback((next: Route) => setRoute(next), [setRoute]);
  const navigate = useCallback((next: ViewId) => go({ view: next, threadId: null }), [go]);
  const openThread = useCallback((id: string | null) => go({ view: 'forum', threadId: id }), [go]);

  // ---- Sesión ----
  const requireAuth = useCallback((reason?: string, tab: AuthTab = 'login') => {
    setAuth({ open: true, tab, reason: reason ?? null });
  }, []);
  const onRequireAuth = useCallback(() => requireAuth(), [requireAuth]);
  const onRequireAuthChat = useCallback(
    () => requireAuth('Para ver y enviar mensajes necesitas ingresar.'),
    [requireAuth],
  );
  const closeAuth = useCallback(() => setAuth((a) => ({ ...a, open: false })), []);

  const sessionLost = useCallback(() => {
    setMe(null);
    setSession('ready');
    requireAuth('Tu sesión terminó. Ingresa de nuevo para continuar.');
  }, [requireAuth]);

  function handleAuthenticated(user: Member, mode: AuthTab) {
    setMe(user);
    setSession('ready');
    setMembers((prev) => upsertMember(prev, user));
    setAuth((a) => ({ ...a, open: false }));
    notify(
      mode === 'register'
        ? `¡Bienvenido, ${firstName(user.name)}! Tu cuenta quedó creada.`
        : `Hola, ${firstName(user.name)}. Ya ingresaste.`,
      'ok',
    );
  }

  async function logout() {
    try {
      await api.post('/api/auth/logout');
    } catch {
      /* aunque falle la red, se limpia la sesión local */
    }
    setMe(null);
    setProfileOpen(false);
    notify('Cerraste sesión. Puedes seguir leyendo.', 'ok');
  }

  function handleProfileSaved(user: Member) {
    setMe(user);
    setMembers((prev) => upsertMember(prev, user));
    setProfileOpen(false);
    notify('Guardamos los cambios de tu perfil.', 'ok');
  }

  const openDM = useCallback(
    (memberId: string) => {
      if (memberId === me?.id) {
        notify('Este es tu propio perfil.', 'info');
        return;
      }
      if (!me) {
        requireAuth('Para escribir mensajes necesitas ingresar.');
        return;
      }
      setChatTarget({ type: 'dm', id: memberId, nonce: Date.now() });
      navigate('chat');
    },
    [me, notify, navigate, requireAuth],
  );

  const openComposer = useCallback(
    (kind?: ComposerKind) => {
      if (!me) {
        requireAuth('Para publicar necesitas ingresar.');
        return;
      }
      setComposer({ open: true, kind });
    },
    [me, requireAuth],
  );
  const closeComposer = useCallback(() => setComposer((c) => ({ ...c, open: false })), []);

  function handleSearch(hit: SearchHit) {
    const focusCard = (view: ViewId, elementId: string) => {
      pendingFocus.current = { elementId, nonce: Date.now() };
      setFocusRequest((n) => n + 1);
      navigate(view);
    };
    switch (hit.type) {
      case 'member':
        if (me && hit.id !== me.id) openDM(hit.id);
        else focusCard('directory', `miembro-${hit.id}`);
        break;
      case 'post':
        focusCard('feed', `publicacion-${hit.id}`);
        break;
      case 'job':
        focusCard('marketplace', `vacante-${hit.id}`);
        break;
      case 'course':
        focusCard('courses', `curso-${hit.id}`);
        break;
      case 'thread':
        openThread(hit.id);
        break;
    }
  }

  // ---- Acciones ----
  /** Maneja el error de una acción: 401 → pedir ingreso; otro → mensaje claro. */
  function actionFailed(err: unknown) {
    if (isAuthError(err)) sessionLost();
    else notify(errorText(err), 'error');
  }

  async function toggleLike(postId: string) {
    if (!me) {
      requireAuth('Para dar «Me gusta» necesitas ingresar.');
      return;
    }
    const meId = me.id;
    // Respuesta inmediata en pantalla; el servidor confirma después.
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const liked = p.likedBy.includes(meId);
        return {
          ...p,
          likes: Math.max(0, p.likes + (liked ? -1 : 1)),
          likedBy: liked ? p.likedBy.filter((id) => id !== meId) : [...p.likedBy, meId],
        };
      }),
    );
    try {
      const updated = await api.post<Post>(`/api/posts/${encodeURIComponent(postId)}/like`);
      setPosts((prev) => replaceById(prev, updated));
    } catch (err) {
      actionFailed(err);
      void api
        .get<Post[]>('/api/posts')
        .then(setPosts)
        .catch(() => undefined);
    }
  }

  async function addComment(postId: string, text: string): Promise<boolean> {
    if (!me) {
      requireAuth('Para comentar necesitas ingresar.');
      return false;
    }
    try {
      const updated = await api.post<Post>(`/api/posts/${encodeURIComponent(postId)}/comments`, { text });
      setPosts((prev) => replaceById(prev, updated));
      return true;
    } catch (err) {
      actionFailed(err);
      return false;
    }
  }

  async function deletePost(postId: string) {
    if (!me) {
      requireAuth();
      return;
    }
    try {
      await api.del<DeleteResponse>(`/api/posts/${encodeURIComponent(postId)}`);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      notify('Eliminamos la publicación.', 'ok');
    } catch (err) {
      actionFailed(err);
    }
  }

  async function applyJob(jobId: string) {
    if (!me) {
      requireAuth('Para postularte o mostrar interés necesitas ingresar.');
      return;
    }
    try {
      const updated = await api.post<Job>(`/api/jobs/${encodeURIComponent(jobId)}/apply`);
      setJobs((prev) => replaceById(prev, updated));
      notify(
        updated.kind === 'empleo'
          ? 'Tu postulación fue enviada. Puedes escribirle a quien publicó.'
          : 'Avisamos a quien publicó que te interesa.',
        'ok',
      );
    } catch (err) {
      actionFailed(err);
    }
  }

  async function enrollCourse(courseId: string) {
    if (!me) {
      requireAuth('Para inscribirte en un curso necesitas ingresar.');
      return;
    }
    try {
      const updated = await api.post<Course>(`/api/courses/${encodeURIComponent(courseId)}/enroll`);
      setCourses((prev) => replaceById(prev, updated));
      notify('¡Listo! Quedaste inscrito en el curso.', 'ok');
    } catch (err) {
      actionFailed(err);
    }
  }

  async function cancelEnroll(courseId: string) {
    if (!me) {
      requireAuth();
      return;
    }
    try {
      const updated = await api.del<Course>(`/api/courses/${encodeURIComponent(courseId)}/enroll`);
      setCourses((prev) => replaceById(prev, updated));
      notify('Cancelamos tu inscripción en el curso.', 'ok');
    } catch (err) {
      actionFailed(err);
    }
  }

  function handlePublished(result: Published) {
    switch (result.kind) {
      case 'post':
        setPosts((prev) => [result.item, ...prev.filter((p) => p.id !== result.item.id)]);
        navigate('feed');
        break;
      case 'empleo':
      case 'oferta':
      case 'demanda':
        setJobs((prev) => [result.item, ...prev.filter((j) => j.id !== result.item.id)]);
        navigate('marketplace');
        break;
      case 'course':
        setCourses((prev) => [result.item, ...prev.filter((c) => c.id !== result.item.id)]);
        navigate('courses');
        break;
      case 'ad':
        setAds((prev) => [result.item, ...prev.filter((a) => a.id !== result.item.id)]);
        break;
    }
  }

  function skipToContent(e: MouseEvent<HTMLAnchorElement>) {
    // El hash lo usa el enrutador: se mueve el foco sin cambiar la URL.
    e.preventDefault();
    mainRef.current?.focus();
  }

  // ---- Render ----
  const isChat = view === 'chat';
  const showRail = !isChat && view !== 'ads';

  let content: ReactNode;
  switch (view) {
    case 'chat':
      content = (
        <ChatView
          me={me}
          members={members}
          channels={channels}
          target={chatTarget}
          notify={notify}
          onRequireAuth={onRequireAuthChat}
          session={session}
          onRetrySession={() => void checkSession()}
        />
      );
      break;
    case 'forum':
      content = (
        <ForumView
          me={me}
          members={members}
          threadId={route.threadId}
          onOpenThread={openThread}
          onMessage={openDM}
          onRequireAuth={onRequireAuth}
          notify={notify}
        />
      );
      break;
    case 'marketplace':
      content = (
        <MarketplaceView
          jobs={jobs}
          members={members}
          me={me}
          loading={loading}
          loadError={loadError}
          onApply={applyJob}
          onMessage={openDM}
          onCompose={(kind) => openComposer(kind)}
          onRequireAuth={onRequireAuth}
        />
      );
      break;
    case 'courses':
      content = (
        <CoursesView
          courses={courses}
          members={members}
          me={me}
          loading={loading}
          loadError={loadError}
          onEnroll={enrollCourse}
          onCancelEnroll={cancelEnroll}
          onMessage={openDM}
          onCompose={() => openComposer('course')}
          onRequireAuth={onRequireAuth}
        />
      );
      break;
    case 'tools':
      content = <ToolsView />;
      break;
    case 'directory':
      content = (
        <DirectoryView
          members={members}
          me={me}
          loading={loading}
          loadError={loadError}
          onMessage={openDM}
          onRequireAuth={onRequireAuth}
        />
      );
      break;
    case 'ads':
      content = (
        <AdsPanel
          ads={ads}
          variant="page"
          loading={loading}
          loadError={loadError}
          meId={me?.id}
          onMessage={openDM}
          onAdvertise={() => openComposer('ad')}
          onRequireAuth={onRequireAuth}
        />
      );
      break;
    default:
      content = (
        <FeedView
          posts={posts}
          members={members}
          me={me}
          ads={ads}
          loading={loading}
          loadError={loadError}
          onCompose={() => openComposer('post')}
          onLike={toggleLike}
          onComment={addComment}
          onDelete={deletePost}
          onMessage={openDM}
          onRequireAuth={onRequireAuth}
          onNavigate={navigate}
        />
      );
  }

  const accountProps = {
    me,
    // Con la sesión sin confirmar (cargando o sin red) no se ofrece «Ingresar» a quien quizá ya ingresó.
    checkingSession: session !== 'ready',
    onLogin: () => requireAuth(),
    onProfile: () => setProfileOpen(true),
    onPreferences: () => setPrefsOpen(true),
    onLogout: () => void logout(),
  };

  return (
    <>
      <a href="#contenido" className="skip-link" onClick={skipToContent}>
        Saltar al contenido
      </a>
      <MobileTopbar {...accountProps} onCompose={() => openComposer()} onNavigate={navigate} />
      <div className={`app-shell${showRail ? '' : ' no-rail'}`}>
        <Sidebar view={view} onNavigate={navigate} onCompose={() => openComposer()} {...accountProps} />
        <div className={`app-center${isChat ? ' is-chat' : ''}`}>
          <div className="app-searchbar">
            <SearchBox onSelect={handleSearch} />
          </div>
          <main
            id="contenido"
            ref={mainRef}
            tabIndex={-1}
            className={`app-main${isChat ? ' is-chat' : ''}`}
            aria-label={VIEW_TITLE[view]}
          >
            {session === 'unknown' && (
              <div className="error-banner" role="alert">
                <WifiOff size={18} aria-hidden="true" />
                <span style={{ flex: 1, minWidth: 0 }}>
                  No pudimos comprobar tu sesión por un problema de conexión. Si ya ingresaste, no la perdiste.
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void checkSession()}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Reintentar
                </button>
              </div>
            )}
            {/* Foros carga y muestra sus propios errores: aquí se evita el aviso duplicado. */}
            {loadError && view !== 'forum' && (
              <div className="error-banner" role="alert">
                <WifiOff size={18} aria-hidden="true" />
                <span style={{ flex: 1, minWidth: 0 }}>{loadError}</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void reload()}>
                  <RefreshCw size={15} aria-hidden="true" />
                  Reintentar
                </button>
              </div>
            )}
            {import.meta.env.VITE_DEMO === '1' && (
              <p className="demo-notice" role="note">
                <strong>Versión de prueba:</strong> lo que publiques se guarda solo en este navegador y nadie más lo ve
                todavía.
              </p>
            )}
            {session === 'ready' && !me && view === 'feed' && (
              <section className="welcome-banner" aria-label="Bienvenida">
                <div>
                  <p className="welcome-title">Bienvenido a la Comunidad Eléctrica FET</p>
                  <p className="welcome-text">
                    Puedes leer noticias, foros, vacantes y cursos sin cuenta. Para publicar, comentar, escribir o
                    postularte, ingresa o crea tu cuenta gratis.
                  </p>
                  <p className="welcome-text small">
                    Una iniciativa independiente de {ORGANIZER.company}, liderada por {ORGANIZER.lead}. No es un sitio
                    oficial de la FET.
                  </p>
                </div>
                <div className="row wrap">
                  <button type="button" className="btn btn-primary" onClick={() => requireAuth()}>
                    <LogIn size={18} aria-hidden="true" />
                    Ingresar
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => requireAuth(undefined, 'register')}>
                    <UserPlus size={18} aria-hidden="true" />
                    Crear cuenta
                  </button>
                </div>
              </section>
            )}
            {content}
          </main>
        </div>
        {showRail && (
          <AdsPanel
            ads={ads}
            variant="rail"
            loading={loading}
            loadError={loadError}
            meId={me?.id}
            onMessage={openDM}
            onAdvertise={() => openComposer('ad')}
            onRequireAuth={onRequireAuth}
          />
        )}
      </div>
      <MobileNav view={view} onNavigate={navigate} />

      <ProgressiveComposer
        open={composer.open}
        initialKind={composer.kind}
        me={me}
        onClose={closeComposer}
        onPublished={handlePublished}
        onRequireAuth={onRequireAuth}
      />

      <AuthDialog
        open={auth.open}
        initialTab={auth.tab}
        reason={auth.reason}
        onClose={closeAuth}
        onAuthenticated={handleAuthenticated}
      />
      <ProfileDialog
        open={profileOpen}
        me={me}
        onClose={() => setProfileOpen(false)}
        onSaved={handleProfileSaved}
        onAuthLost={() => {
          setProfileOpen(false);
          sessionLost();
        }}
      />
      <PreferencesDialog open={prefsOpen} prefs={prefs} onChange={updatePrefs} onClose={() => setPrefsOpen(false)} />

      <div ref={announcerRef} aria-live="polite" aria-atomic="true" className="sr-only" />
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {toast ? `${TOAST_PREFIX[toast.kind]}${toast.text}` : ''}
      </div>
      {toast && <ToastView toast={toast} inChat={isChat} />}
    </>
  );
}
