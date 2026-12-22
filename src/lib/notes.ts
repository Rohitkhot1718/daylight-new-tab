import { useApp } from './store';
import { useUI } from './ui-store';
import { STICKY_COLORS, uid } from './defaults';
import type { Note, Sticky } from './types';

export { STICKY_COLORS };

/* ---------------- The Notes app ---------------- */

/** Starred first, then newest. */
export const ordered = (notes: Note[]) => [...notes.filter((n) => n.star), ...notes.filter((n) => !n.star)];

export const isBlank = (n: Note) => !n.title.trim() && !n.body.trim();

/** A line of Markdown as plain text: no #, **, `, > or checkbox marks. */
const plain = (line: string) =>
  line
    .replace(/^\s*(#{1,6}\s+|>\s*|[-*+]\s+(\[[ xX]\]\s*)?|\d+\.\s+)/, '')
    .replace(/(\*\*|__|\*|_|`|~~)/g, '')
    .trim();

export const titleOf = (n: Note) => n.title.trim() || plain(n.body.trim().split('\n')[0]).slice(0, 60) || 'New note';
/** A line of the note under its title (the first line is the title when there's no title). */
export const snippetOf = (n: Note) =>
  (n.title.trim() ? n.body.trim().split('\n') : n.body.trim().split('\n').slice(1))
    .map(plain)
    .filter(Boolean)
    .join(' · ')
    .slice(0, 90);

/** "10:42 AM" today, "12 Dec" this year, "12 Dec 2025" before. */
export function when(at: number, hour12: boolean): string {
  const d = new Date(at);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12 });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

const setNotes = (f: (notes: Note[]) => Note[]) => useApp.getState().set((s) => ({ notes: f(s.notes) }));

/** Open the Notes app: a given note, a new one, or where you left off. */
export function openNotes(opts: { id?: string; create?: boolean } = {}) {
  const ui = useUI.getState();
  const notes = useApp.getState().notes;
  let id = opts.id && notes.some((n) => n.id === opts.id) ? opts.id : ui.noteId;
  if (opts.create || !notes.length) id = createNote();
  else if (!id || !notes.some((n) => n.id === id)) id = ordered(notes)[0].id;
  useUI.setState({ notesOpen: true, noteId: id, galleryOpen: false, panelOpen: false });
}

export function closeNotes() {
  dropBlank();
  useUI.setState({ notesOpen: false });
}

/** A fresh, empty note at the top. Empty notes left behind are tidied away. */
export function createNote(): string {
  dropBlank();
  const n: Note = { id: uid(), title: '', body: '', at: Date.now(), star: false };
  setNotes((list) => [n, ...list]);
  useUI.setState({ noteId: n.id });
  return n.id;
}

export function selectNote(id: string) {
  dropBlank(id);
  useUI.setState({ noteId: id });
}

/** Edit a note; it moves to the top of its group. */
export function editNote(id: string, patch: Partial<Pick<Note, 'title' | 'body'>>) {
  setNotes((list) => {
    const n = list.find((x) => x.id === id);
    if (!n) return list;
    return [{ ...n, ...patch, at: Date.now() }, ...list.filter((x) => x.id !== id)];
  });
}

export function toggleStar(id: string) {
  setNotes((list) => list.map((n) => (n.id === id ? { ...n, star: !n.star } : n)));
}

export function deleteNote(id: string) {
  const before = useApp.getState().notes;
  const gone = before.find((n) => n.id === id);
  if (!gone) return;
  const rest = before.filter((n) => n.id !== id);
  setNotes(() => rest);
  const ui = useUI.getState();
  if (ui.noteId === id) useUI.setState({ noteId: ordered(rest)[0]?.id ?? null });
  if (!isBlank(gone))
    ui.showToast(`“${titleOf(gone)}” deleted`, {
      label: 'Undo',
      run: () => {
        setNotes(() => before);
        useUI.setState({ noteId: id });
      },
    });
}

/** Drop empty notes (except `keep`). */
function dropBlank(keep?: string) {
  const list = useApp.getState().notes;
  if (list.some((n) => n.id !== keep && isBlank(n))) setNotes((l) => l.filter((n) => n.id === keep || !isBlank(n)));
}

/* ---------------- Sticky notes ---------------- */

export const stickyOf = (id: string): Sticky => useApp.getState().stickies[id] ?? { text: '', color: STICKY_COLORS[0].color, at: Date.now() };

export function setSticky(id: string, patch: Partial<Sticky>) {
  useApp.getState().set((s) => ({ stickies: { ...s.stickies, [id]: { ...stickyOf(id), ...patch } } }));
}
