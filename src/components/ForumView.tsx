// Foros técnicos (PLAN §6.6): listado con filtros, detalle de hilo, votos y "Respuesta Técnica Validada".
// El enrutamiento por URL (#/foros/<id>) lo hace App: aquí solo se llama onOpenThread.
import { useEffect, useRef, useState } from 'react';
import { MessagesSquare, Plus } from 'lucide-react';
import type { ForumCategory, ForumThread, Member } from '../types/community';
import { api } from './api';
import type { Notify } from './api';
import NewThreadForm from './forum/NewThreadForm';
import ThreadDetail from './forum/ThreadDetail';
import ThreadList from './forum/ThreadList';
import type { CategoryFilter, ForumSort, StatusFilter } from './forum/ThreadList';
import { FORUM_CATEGORIES } from './forum/forumShared';
import '../styles/features.css';

export interface ForumViewProps {
  me: Member | null;
  members: Member[];
  threadId: string | null;
  onOpenThread: (id: string | null) => void;
  onMessage: (memberId: string) => void;
  onRequireAuth?: () => void;
  notify: Notify;
}

export default function ForumView({
  me,
  members,
  threadId,
  onOpenThread,
  onMessage,
  onRequireAuth,
  notify,
}: ForumViewProps) {
  const [categories, setCategories] = useState<ForumCategory[]>(FORUM_CATEGORIES);
  const [category, setCategory] = useState<CategoryFilter>('todas');
  const [sort, setSort] = useState<ForumSort>('recent');
  const [status, setStatus] = useState<StatusFilter>('todas');
  const [q, setQ] = useState('');
  const [composing, setComposing] = useState(false);
  const askRef = useRef<HTMLButtonElement>(null);
  const refocusAsk = useRef(false);

  // Al cancelar el formulario, el foco vuelve al botón «Hacer una pregunta» que reaparece.
  useEffect(() => {
    if (!composing && refocusAsk.current) {
      refocusAsk.current = false;
      askRef.current?.focus();
    }
  }, [composing]);

  useEffect(() => {
    const ctrl = new AbortController();
    api.get<string[]>('/api/forum/categories', { signal: ctrl.signal }).then(
      (list) => {
        const valid = list.filter((c): c is ForumCategory => (FORUM_CATEGORIES as string[]).includes(c));
        if (valid.length > 0) setCategories(valid);
      },
      () => undefined, // se usan las categorías conocidas
    );
    return () => ctrl.abort();
  }, []);

  if (threadId) {
    return (
      <ThreadDetail
        key={threadId}
        threadId={threadId}
        me={me}
        members={members}
        onBack={() => onOpenThread(null)}
        onMessage={onMessage}
        onRequireAuth={onRequireAuth}
        notify={notify}
      />
    );
  }

  function startCompose() {
    if (!me) {
      onRequireAuth?.();
      return;
    }
    setComposing(true);
  }

  function created(thread: ForumThread) {
    setComposing(false);
    notify('Tu pregunta quedó publicada.', 'ok');
    onOpenThread(thread.id);
  }

  return (
    <section className="view" aria-labelledby="forum-title">
      <header className="view-header">
        <div>
          <span className="view-eyebrow">
            <MessagesSquare size={14} aria-hidden="true" />
            Comunidad técnica
          </span>
          <h1 id="forum-title" className="view-title">
            Foros técnicos
          </h1>
          <p className="view-subtitle">
            Preguntas y respuestas entre colegas sobre RETIE, RETILAP, CREG, puesta a tierra, protecciones y
            fotovoltaica. Los docentes marcan las respuestas técnicas validadas y quien pregunta marca la que resolvió
            su duda.
          </p>
        </div>
        {!composing && (
          <button type="button" className="btn btn-primary" ref={askRef} onClick={startCompose}>
            <Plus size={18} aria-hidden="true" />
            Hacer una pregunta
          </button>
        )}
      </header>

      {composing && me && (
        <div style={{ marginBottom: 24 }}>
          <NewThreadForm
            categories={categories}
            initialCategory={category === 'todas' ? undefined : category}
            onCreated={created}
            onCancel={() => {
              refocusAsk.current = true;
              setComposing(false);
            }}
            onRequireAuth={onRequireAuth}
          />
        </div>
      )}

      <ThreadList
        me={me}
        members={members}
        categories={categories}
        category={category}
        sort={sort}
        status={status}
        q={q}
        onCategory={setCategory}
        onSort={setSort}
        onStatus={setStatus}
        onQuery={setQ}
        onOpenThread={(id) => onOpenThread(id)}
      />
    </section>
  );
}
