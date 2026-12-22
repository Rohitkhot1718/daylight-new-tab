import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, PenLine, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { renderMarkdown, toggleTask } from '@/lib/markdown';
import { closeNotes, createNote, deleteNote, editNote, isBlank, ordered, selectNote, snippetOf, titleOf, toggleStar, when } from '@/lib/notes';
import type { Note } from '@/lib/types';

/** The Notes app. */
export default function NotesApp() {
  const notes = useApp((s) => s.notes);
  const hour12 = useApp((s) => s.settings.hour12);
  const noteId = useUI((s) => s.noteId);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(false);
  const title = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  const note = notes.find((n) => n.id === noteId) ?? null;

  const q = query.trim().toLowerCase();
  const list = useMemo(() => {
    const all = ordered(notes);
    return q ? all.filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(q)) : all;
  }, [notes, q]);
  const starred = list.filter((n) => n.star);
  const rest = list.filter((n) => !n.star);

  // A new (empty) note starts at the title; an old one at the end of its text.
  useEffect(() => {
    if (!note) return;
    setPreview(false);
    requestAnimationFrame(() => {
      if (!note.title && !note.body) title.current?.focus();
      else {
        const el = body.current;
        el?.focus({ preventScroll: true });
        el?.setSelectionRange(el.value.length, el.value.length);
      }
    });
    // Only when a different note opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (query) setQuery('');
        else closeNotes();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && note) {
        e.preventDefault();
        toggleStar(note.id);
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setQuery('');
        createNote();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [note, query]);

  const words = note ? (note.title + ' ' + note.body).trim().split(/\s+/).filter(Boolean).length : 0;

  return createPortal(
    <>
      <div className="scrim !z-[65]" onClick={closeNotes} />
      <section className="notes-app glass strong" role="dialog" aria-modal="true" aria-label="Notes">
        <aside className="na-side">
          <div className="na-side-head">
            <h2>Notes</h2>
            <button
              className="na-new"
              aria-label="New note"
              title="New note (Alt+N)"
              onClick={() => {
                setQuery('');
                createNote();
              }}
            >
              <Plus size={18} strokeWidth={2.4} />
            </button>
          </div>
          <label className="na-search">
            <Search size={14} strokeWidth={2.4} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search notes" aria-label="Search notes" />
            {query && (
              <button aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={12} strokeWidth={3} />
              </button>
            )}
          </label>
          <ul className="na-list soft-scroll" role="listbox" aria-label="Your notes">
            {starred.length > 0 && <li className="na-group">Starred</li>}
            {starred.map((n, i) => (
              <Item key={n.id} n={n} on={n.id === noteId} hour12={hour12} i={i} />
            ))}
            {starred.length > 0 && rest.length > 0 && <li className="na-group">Notes</li>}
            {rest.map((n, i) => (
              <Item key={n.id} n={n} on={n.id === noteId} hour12={hour12} i={starred.length + i} />
            ))}
            {!list.length && <li className="na-none">{q ? 'No notes match' : 'No notes yet'}</li>}
          </ul>
        </aside>

        <div className="na-main">
          <div className="na-tools">
            {note && (
              <>
                <button className={`na-tool ${preview ? '' : 'on'}`} aria-pressed={!preview} title="Write" onClick={() => setPreview(false)}>
                  <PenLine size={15} strokeWidth={2.3} />
                </button>
                <button className={`na-tool ${preview ? 'on' : ''}`} aria-pressed={preview} title="Preview: **bold**, # heading, - [ ] checklist" onClick={() => setPreview(true)}>
                  <Eye size={15} strokeWidth={2.3} />
                </button>
                <span className="na-tool-sep" />
                <button className={`na-tool star ${note.star ? 'on' : ''}`} aria-pressed={note.star} title={note.star ? 'Unstar (Ctrl+D)' : 'Star (Ctrl+D)'} onClick={() => toggleStar(note.id)}>
                  <Star size={15} strokeWidth={2.2} fill={note.star ? 'currentColor' : 'none'} />
                </button>
                <button className="na-tool" title="Delete note" aria-label="Delete note" onClick={() => deleteNote(note.id)}>
                  <Trash2 size={15} strokeWidth={2.2} />
                </button>
              </>
            )}
            <button className="na-tool" aria-label="Close notes" title="Close (Esc)" onClick={closeNotes}>
              <X size={16} strokeWidth={2.5} />
            </button>
          </div>

          {note ? (
            <div className="na-editor" key={note.id}>
              <input
                ref={title}
                className="na-title"
                maxLength={120}
                placeholder="Title"
                aria-label="Note title"
                value={note.title}
                onChange={(e) => editNote(note.id, { title: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (body.current) body.current.focus();
                    else {
                      setPreview(false);
                      requestAnimationFrame(() => body.current?.focus());
                    }
                  }
                }}
              />
              <div className="na-meta">
                {new Date(note.at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} at{' '}
                {new Date(note.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12 })}
                {words > 0 && ` · ${words} ${words === 1 ? 'word' : 'words'}`}
              </div>
              {preview ? (
                <div
                  className="md na-preview soft-scroll"
                  onClick={(e) => {
                    const t = e.target as HTMLElement;
                    if (t instanceof HTMLInputElement && t.dataset.line) editNote(note.id, { body: toggleTask(note.body, Number(t.dataset.line)) });
                  }}
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(note.body) || '<p class="t3">Nothing written yet.</p>' }}
                />
              ) : (
                <textarea
                  ref={body}
                  className="na-body soft-scroll"
                  placeholder={'Start writing…\n\n- [ ] a checklist, **bold**, # heading'}
                  aria-label="Note"
                  value={note.body}
                  onChange={(e) => editNote(note.id, { body: e.target.value })}
                />
              )}
            </div>
          ) : (
            <div className="na-empty">
              <p>No notes yet</p>
              <button className="pill solid" onClick={() => createNote()}>
                <Plus size={16} strokeWidth={2.6} /> New note
              </button>
            </div>
          )}
        </div>
      </section>
    </>,
    document.body,
  );
}

function Item({ n, on, hour12, i }: { n: Note; on: boolean; hour12: boolean; i: number }) {
  return (
    <li
      className={`na-item ${on ? 'on' : ''} ${n.star ? 'starred' : ''}`}
      role="option"
      aria-selected={on}
      tabIndex={0}
      style={{ animationDelay: `${80 + Math.min(i, 12) * 30}ms` }}
      onClick={(e) => !(e.target as HTMLElement).closest('button') && selectNote(n.id)}
      onKeyDown={(e) => e.key === 'Enter' && selectNote(n.id)}
    >
      <div className="na-item-title">{isBlank(n) ? 'New note' : titleOf(n)}</div>
      <div className="na-item-sub">
        <time>{when(n.at, hour12)}</time>
        <span>{snippetOf(n) || 'No more text'}</span>
      </div>
      <button className={`na-star ${n.star ? 'on' : ''}`} aria-pressed={n.star} aria-label={n.star ? 'Unstar note' : 'Star note'} onClick={() => toggleStar(n.id)}>
        <Star size={13} strokeWidth={2.2} fill={n.star ? 'currentColor' : 'none'} />
      </button>
      <button className="na-del" aria-label="Delete note" onClick={() => deleteNote(n.id)}>
        <X size={12} strokeWidth={3} />
      </button>
    </li>
  );
}
