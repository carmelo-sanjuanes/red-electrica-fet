import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import type { SearchResults } from '../../types/community';
import { JOB_KIND_LABEL, ROLE_LABEL, api } from '../api';

export const SEARCH_DEBOUNCE_MS = 250;
export const SEARCH_MIN_CHARS = 2;

export type SearchHit =
  | { type: 'member'; id: string }
  | { type: 'post'; id: string }
  | { type: 'job'; id: string }
  | { type: 'course'; id: string }
  | { type: 'thread'; id: string };

interface Option {
  key: string;
  hit: SearchHit;
  title: string;
  sub: string;
}

interface Group {
  id: string;
  label: string;
  options: Option[];
}

export function groupResults(r: SearchResults): Group[] {
  const groups: Group[] = [
    {
      id: 'members',
      label: 'Personas',
      options: r.members.map((m) => ({
        key: `member-${m.id}`,
        hit: { type: 'member', id: m.id },
        title: m.name,
        sub: [ROLE_LABEL[m.role], m.headline].filter(Boolean).join(' · '),
      })),
    },
    {
      id: 'posts',
      label: 'Publicaciones',
      options: r.posts.map((p) => ({
        key: `post-${p.id}`,
        hit: { type: 'post', id: p.id },
        title: p.title,
        sub: 'Noticias',
      })),
    },
    {
      id: 'jobs',
      label: 'Bolsa',
      options: r.jobs.map((j) => ({
        key: `job-${j.id}`,
        hit: { type: 'job', id: j.id },
        title: j.title,
        sub: `${JOB_KIND_LABEL[j.kind]} · ${j.company}`,
      })),
    },
    {
      id: 'courses',
      label: 'Cursos',
      options: r.courses.map((c) => ({
        key: `course-${c.id}`,
        hit: { type: 'course', id: c.id },
        title: c.title,
        sub: `${c.hours} h · ${c.modality}`,
      })),
    },
    {
      id: 'threads',
      label: 'Foros',
      options: r.threads.map((t) => ({
        key: `thread-${t.id}`,
        hit: { type: 'thread', id: t.id },
        title: t.title,
        sub: `${t.replyCount} ${t.replyCount === 1 ? 'respuesta' : 'respuestas'}`,
      })),
    },
  ];
  return groups.filter((g) => g.options.length > 0);
}

function isEditable(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file'].includes(type);
  }
  return false;
}

interface SearchBoxProps {
  onSelect: (hit: SearchHit) => void;
}

type Status = 'idle' | 'loading' | 'done' | 'error';

/** Búsqueda global con patrón combobox + listbox agrupado (WAI-ARIA APG). */
export default function SearchBox({ onSelect }: SearchBoxProps) {
  const uid = useId().replace(/[^\w-]/g, '');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [resultsFor, setResultsFor] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const controller = useRef<AbortController | null>(null);

  const groups = useMemo(() => (results ? groupResults(results) : []), [results]);
  const flat = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const listboxId = `${uid}-listbox`;
  const optionId = (i: number) => `${uid}-opt-${i}`;
  const trimmed = query.trim();
  const showPopup = open && trimmed.length >= SEARCH_MIN_CHARS && (status === 'done' || status === 'error');
  const showList = showPopup && flat.length > 0;

  // La opción activa (flechas, Inicio, Fin) se desplaza a la vista dentro del listbox.
  useEffect(() => {
    if (!showList || active < 0) return;
    document.getElementById(`${uid}-opt-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, showList, uid]);

  // Atajos: "/" (fuera de campos de texto) o Ctrl/⌘ + K enfocan la búsqueda.
  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      const ctrlK = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k';
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditable(e.target);
      if (!ctrlK && !slash) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      controller.current?.abort();
    },
    [],
  );

  function runSearch(q: string) {
    window.clearTimeout(timer.current);
    controller.current?.abort();
    const text = q.trim();
    if (text.length < SEARCH_MIN_CHARS) {
      seq.current++;
      setStatus('idle');
      setResults(null);
      setActive(-1);
      return;
    }
    setStatus('loading');
    timer.current = window.setTimeout(() => {
      const mine = ++seq.current;
      const ctrl = new AbortController();
      controller.current = ctrl;
      api
        .get<SearchResults>(`/api/search?q=${encodeURIComponent(text)}`, { signal: ctrl.signal })
        .then((data) => {
          if (mine !== seq.current) return;
          setResults(data);
          setResultsFor(text);
          setStatus('done');
          setActive(-1);
        })
        .catch((err: unknown) => {
          if (mine !== seq.current || (err instanceof DOMException && err.name === 'AbortError')) return;
          setResults(null);
          setResultsFor(text);
          setStatus('error');
        });
    }, SEARCH_DEBOUNCE_MS);
  }

  function choose(index: number) {
    const option = flat[index];
    if (!option) return;
    setOpen(false);
    setActive(-1);
    setQuery('');
    setResults(null);
    setStatus('idle');
    inputRef.current?.blur();
    onSelect(option.hit);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    const n = flat.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!open) setOpen(true);
        if (n) setActive((i) => (i + 1) % n);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!open) setOpen(true);
        if (n) setActive((i) => (i <= 0 ? n - 1 : i - 1));
        break;
      case 'Enter':
        if (showList && active >= 0) {
          e.preventDefault();
          choose(active);
        } else if (showList) {
          e.preventDefault();
          choose(0);
        }
        break;
      case 'Escape':
        e.preventDefault();
        if (open && trimmed) {
          setOpen(false);
          setActive(-1);
        } else {
          setQuery('');
          runSearch('');
        }
        break;
      case 'Home':
      case 'End':
        if (showList && active >= 0) {
          e.preventDefault();
          setActive(e.key === 'Home' ? 0 : n - 1);
        }
        break;
    }
  }

  let statusText = '';
  if (trimmed.length > 0 && trimmed.length < SEARCH_MIN_CHARS)
    statusText = `Escribe al menos ${SEARCH_MIN_CHARS} caracteres.`;
  else if (status === 'loading') statusText = 'Buscando…';
  else if (status === 'error') statusText = 'No pudimos buscar. Revisa tu conexión.';
  else if (status === 'done')
    statusText = flat.length
      ? `${flat.length} ${flat.length === 1 ? 'resultado' : 'resultados'} para «${resultsFor}». Usa las flechas para recorrerlos.`
      : `Sin resultados para «${resultsFor}».`;

  let index = -1;
  return (
    <search className="searchbox" aria-label="Búsqueda en la comunidad">
      <label htmlFor={`${uid}-input`} className="sr-only">
        Buscar personas, publicaciones, vacantes, cursos y foros
      </label>
      <div className="searchbox-field">
        <Search size={18} aria-hidden="true" className="searchbox-icon" />
        <input
          ref={inputRef}
          id={`${uid}-input`}
          className="input searchbox-input"
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          placeholder="Buscar en la comunidad"
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
          aria-describedby={`${uid}-hint`}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            runSearch(e.target.value);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        <kbd className="searchbox-kbd" aria-hidden="true">
          /
        </kbd>
        {query && (
          <button
            type="button"
            className="icon-btn plain searchbox-clear"
            onClick={() => {
              setQuery('');
              runSearch('');
              inputRef.current?.focus();
            }}
          >
            <X size={18} aria-hidden="true" />
            <span className="sr-only">Borrar búsqueda</span>
          </button>
        )}
      </div>
      <span id={`${uid}-hint`} className="sr-only">
        Atajo: tecla barra o Control más K.
      </span>
      <div
        id={listboxId}
        role="listbox"
        aria-label="Resultados de búsqueda"
        className="searchbox-popup"
        hidden={!showList}
      >
        {showList &&
          groups.map((g) => (
            <div key={g.id} role="group" aria-labelledby={`${uid}-g-${g.id}`} className="searchbox-group">
              <div role="presentation" id={`${uid}-g-${g.id}`} className="searchbox-group-label">
                {g.label}
              </div>
              {g.options.map((o) => {
                index++;
                const i = index;
                return (
                  // El teclado lo gestiona el combobox (aria-activedescendant): la opción solo atiende el ratón.
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
                  <div
                    key={o.key}
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === active}
                    className={`searchbox-option${i === active ? ' active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(i)}
                    onMouseMove={() => active !== i && setActive(i)}
                  >
                    <span className="searchbox-option-title">{o.title}</span>
                    {o.sub && <span className="searchbox-option-sub">{o.sub}</span>}
                  </div>
                );
              })}
            </div>
          ))}
      </div>
      {showPopup && flat.length === 0 && (
        <p className="searchbox-popup searchbox-empty">
          {status === 'error' ? 'No pudimos buscar. Inténtalo de nuevo.' : 'Sin resultados. Prueba con otras palabras.'}
        </p>
      )}
      <div role="status" className="sr-only">
        {open ? statusText : ''}
      </div>
    </search>
  );
}
