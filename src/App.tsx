import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import type { Ad, Channel, Course, Job, Member, Post } from './types/community';
import Sidebar, { MobileNav, MobileTopbar } from './components/Sidebar';
import type { ViewId } from './components/Sidebar';
import FeedView from './components/FeedView';
import ChatView from './components/ChatView';
import type { ChatTarget } from './components/ChatView';
import MarketplaceView from './components/MarketplaceView';
import CoursesView from './components/CoursesView';
import DirectoryView from './components/DirectoryView';
import AdsPanel from './components/AdsPanel';
import ProgressiveComposer from './components/ProgressiveComposer';
import type { ComposerKind, Published } from './components/ProgressiveComposer';
import { api, errorText } from './components/api';

const ME_KEY = 'red-electrica-fet:me';
const DEFAULT_ME = 'm-carmelo';

interface ComposerState {
  open: boolean;
  kind?: ComposerKind;
}

export default function App() {
  const [view, setView] = useState<ViewId>('feed');
  const [members, setMembers] = useState<Member[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [meId, setMeId] = useState<string>(() => {
    try {
      return localStorage.getItem(ME_KEY) ?? DEFAULT_ME;
    } catch {
      return DEFAULT_ME;
    }
  });
  const [chatTarget, setChatTarget] = useState<ChatTarget | null>(null);
  const [composer, setComposer] = useState<ComposerState>({ open: false });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const mainRef = useRef<HTMLElement>(null);

  const me = useMemo(
    () => members.find((m) => m.id === meId) ?? members.find((m) => m.id === DEFAULT_ME) ?? members[0] ?? null,
    [members, meId],
  );

  const notify = useCallback((text: string) => {
    window.clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [m, p, j, c, a, ch] = await Promise.all([
        api.get<Member[]>('/api/members'),
        api.get<Post[]>('/api/posts'),
        api.get<Job[]>('/api/jobs'),
        api.get<Course[]>('/api/courses'),
        api.get<Ad[]>('/api/ads'),
        api.get<Channel[]>('/api/channels'),
      ]);
      setMembers(m);
      setPosts(p);
      setJobs(j);
      setCourses(c);
      setAds(a);
      setChannels(ch);
    } catch (err) {
      setLoadError(errorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // ---- Navegación ----
  const navigate = useCallback((next: ViewId) => {
    setView(next);
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, []);

  const openDM = useCallback(
    (memberId: string) => {
      if (memberId === me?.id) {
        notify('Este es tu propio perfil.');
        return;
      }
      setChatTarget({ type: 'dm', id: memberId, nonce: Date.now() });
      setView('chat');
      window.scrollTo({ top: 0 });
    },
    [me?.id, notify],
  );

  const openComposer = useCallback((kind?: ComposerKind) => setComposer({ open: true, kind }), []);
  const closeComposer = useCallback(() => setComposer((c) => ({ ...c, open: false })), []);

  function changeMe(id: string) {
    setMeId(id);
    try {
      localStorage.setItem(ME_KEY, id);
    } catch {
      /* almacenamiento no disponible */
    }
    const who = members.find((m) => m.id === id);
    if (who) notify(`Ahora participas como ${who.name}.`);
  }

  // ---- Acciones ----
  const replace = <T extends { id: string }>(list: T[], item: T) => list.map((x) => (x.id === item.id ? item : x));

  async function toggleLike(postId: string) {
    if (!me) return;
    // Respuesta inmediata en pantalla; el servidor confirma después.
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const liked = p.likedBy.includes(me.id);
        return {
          ...p,
          likes: Math.max(0, p.likes + (liked ? -1 : 1)),
          likedBy: liked ? p.likedBy.filter((id) => id !== me.id) : [...p.likedBy, me.id],
        };
      }),
    );
    try {
      const updated = await api.post<Post>(`/api/posts/${postId}/like`, { userId: me.id });
      setPosts((prev) => replace(prev, updated));
    } catch (err) {
      notify(errorText(err));
      void api.get<Post[]>('/api/posts').then(setPosts).catch(() => undefined);
    }
  }

  async function addComment(postId: string, text: string): Promise<boolean> {
    if (!me) return false;
    try {
      const updated = await api.post<Post>(`/api/posts/${postId}/comments`, { authorId: me.id, text });
      setPosts((prev) => replace(prev, updated));
      return true;
    } catch (err) {
      notify(errorText(err));
      return false;
    }
  }

  async function applyJob(jobId: string) {
    if (!me) return;
    try {
      const updated = await api.post<Job>(`/api/jobs/${jobId}/apply`, { userId: me.id });
      setJobs((prev) => replace(prev, updated));
      notify(
        updated.kind === 'empleo'
          ? 'Tu postulación fue enviada. Puedes escribirle a quien publicó.'
          : 'Avisamos a quien publicó que te interesa.',
      );
    } catch (err) {
      notify(errorText(err));
    }
  }

  async function enrollCourse(courseId: string) {
    if (!me) return;
    try {
      const updated = await api.post<Course>(`/api/courses/${courseId}/enroll`, { userId: me.id });
      setCourses((prev) => replace(prev, updated));
      notify('¡Listo! Quedaste inscrito en el curso.');
    } catch (err) {
      notify(errorText(err));
    }
  }

  function handlePublished(result: Published) {
    switch (result.kind) {
      case 'post':
        setPosts((prev) => [result.item, ...prev.filter((p) => p.id !== result.item.id)]);
        setView('feed');
        break;
      case 'empleo':
      case 'oferta':
      case 'demanda':
        setJobs((prev) => [result.item, ...prev.filter((j) => j.id !== result.item.id)]);
        setView('marketplace');
        break;
      case 'course':
        setCourses((prev) => [result.item, ...prev.filter((c) => c.id !== result.item.id)]);
        setView('courses');
        break;
      case 'ad':
        setAds((prev) => [result.item, ...prev.filter((a) => a.id !== result.item.id)]);
        break;
    }
    window.scrollTo({ top: 0 });
  }

  // ---- Render ----
  const isChat = view === 'chat';
  const showRail = !isChat && view !== 'ads';

  let content: ReactNode;
  switch (view) {
    case 'chat':
      content = <ChatView me={me} members={members} channels={channels} target={chatTarget} />;
      break;
    case 'marketplace':
      content = (
        <MarketplaceView
          jobs={jobs}
          members={members}
          me={me}
          loading={loading}
          onApply={applyJob}
          onMessage={openDM}
          onCompose={(kind) => openComposer(kind)}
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
          onEnroll={enrollCourse}
          onMessage={openDM}
          onCompose={() => openComposer('course')}
        />
      );
      break;
    case 'directory':
      content = <DirectoryView members={members} me={me} loading={loading} onMessage={openDM} />;
      break;
    case 'ads':
      content = (
        <AdsPanel ads={ads} variant="page" meId={me?.id} onMessage={openDM} onAdvertise={() => openComposer('ad')} />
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
          onCompose={() => openComposer('post')}
          onLike={toggleLike}
          onComment={addComment}
          onMessage={openDM}
        />
      );
  }

  return (
    <>
      <a href="#contenido" className="skip-link">
        Saltar al contenido
      </a>
      <MobileTopbar me={me} onCompose={() => openComposer()} />
      <div className={`app-shell${showRail ? '' : ' no-rail'}`}>
        <Sidebar
          view={view}
          onNavigate={navigate}
          onCompose={() => openComposer()}
          me={me}
          members={members}
          onChangeMe={changeMe}
        />
        <main id="contenido" ref={mainRef} tabIndex={-1} className={`app-main${isChat ? ' is-chat' : ''}`} style={{ outline: 'none' }}>
          {loadError && (
            <div className="error-banner" role="alert">
              <WifiOff size={18} aria-hidden="true" />
              <span style={{ flex: 1 }}>{loadError}</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadAll()}>
                <RefreshCw size={15} aria-hidden="true" />
                Reintentar
              </button>
            </div>
          )}
          {content}
        </main>
        {showRail && (
          <AdsPanel ads={ads} variant="rail" meId={me?.id} onMessage={openDM} onAdvertise={() => openComposer('ad')} />
        )}
      </div>
      <MobileNav view={view} onNavigate={navigate} />

      <ProgressiveComposer
        open={composer.open}
        initialKind={composer.kind}
        me={me}
        onClose={closeComposer}
        onPublished={handlePublished}
      />

      <div aria-live="polite" className="sr-only">
        {toast ?? ''}
      </div>
      {toast && (
        <div className="toast" aria-hidden="true">
          <CheckCircle2 size={18} />
          {toast}
        </div>
      )}
    </>
  );
}
