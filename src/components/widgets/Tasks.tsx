import { useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { today, uid } from '@/lib/defaults';
import { WIDGETS } from '@/lib/widgets';
import { WHead } from '@/components/ui/kit';
import type { Todo } from '@/lib/types';
import type { WidgetProps } from './registry';

/** Today's to-dos. Tick one and it gently leaves (with Undo). Double-click to rename. */
export default function Tasks(_: WidgetProps) {
  const todos = useApp((s) => s.todos);
  const set = useApp((s) => s.set);
  const showToast = useUI((s) => s.showToast);
  const [draft, setDraft] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const meta = WIDGETS.tasks;
  const open = todos.filter((t) => !t.done);
  const doneList = todos.filter((t) => t.done);

  const toggleTodo = (t: Todo) => {
    const before = useApp.getState().todos;
    const nextDone = !t.done;
    set((s) => ({ todos: s.todos.map((x) => (x.id === t.id ? { ...x, done: nextDone, doneOn: nextDone ? today() : undefined } : x)) }));
    if (nextDone) showToast('Task completed', { label: 'Undo', run: () => set({ todos: before }) });
  };

  const clearDone = () => {
    const before = useApp.getState().todos;
    set((s) => ({ todos: s.todos.filter((x) => !x.done) }));
    showToast('Cleared completed tasks', { label: 'Undo', run: () => set({ todos: before }) });
  };

  const removeTodo = (t: Todo) => {
    const before = useApp.getState().todos;
    set((s) => ({ todos: s.todos.filter((x) => x.id !== t.id) }));
    showToast('Task removed', { label: 'Undo', run: () => set({ todos: before }) });
  };

  return (
    <>
      <WHead Icon={meta.Icon} tint={meta.tint} title={meta.name}>
        <span className="text-[22px] font-bold tabular leading-none" style={{ color: 'var(--blue)' }}>
          {open.length}
        </span>
      </WHead>
      <ul className="flex-1 min-h-0 w-scroll m-0 p-0 list-none -mx-1 pr-0.5">
        {open.map((t) => (
          <li key={t.id} className="group flex items-start gap-3 px-1 py-[7px] border-b border-white/[.07]">
            <button
              className="mt-[1px] size-[20px] shrink-0 rounded-full grid place-items-center border-0 p-0 transition-all hover:scale-105"
              style={{ background: 'transparent', boxShadow: 'inset 0 0 0 1.8px rgba(255,255,255,.4)' }}
              aria-label={`Complete ${t.text}`}
              onClick={() => toggleTodo(t)}
            />
            {edit === t.id ? (
              <input
                className="flex-1 bg-transparent border-0 outline-none text-[13.5px] p-0"
                autoFocus
                defaultValue={t.text}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  set((s) => ({ todos: v ? s.todos.map((x) => (x.id === t.id ? { ...x, text: v } : x)) : s.todos.filter((x) => x.id !== t.id) }));
                  setEdit(null);
                }}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === 'Escape') && e.currentTarget.blur()}
              />
            ) : (
              <span className="flex-1 text-[13.5px] leading-snug break-words" onDoubleClick={() => setEdit(t.id)}>
                {t.text}
              </span>
            )}
            {edit !== t.id && (
              <button
                type="button"
                className="mt-[1px] size-5 shrink-0 rounded-full grid place-items-center border-0 bg-transparent p-0 t3 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-white/10 hover:text-white transition-all"
                aria-label={`Remove ${t.text}`}
                title="Remove task"
                onClick={() => removeTodo(t)}
              >
                <X size={13} />
              </button>
            )}
          </li>
        ))}
        {!open.length && <li className="t3 text-[13px] py-2 px-1">All clear. Add something below.</li>}
        {doneList.length > 0 && (
          <li className="px-1 pt-2.5 pb-1">
            <div className="flex items-center justify-between text-[11.5px] t3">
              <button
                className="border-0 bg-transparent p-0 t3 hover:text-white font-medium transition-colors"
                onClick={() => setShowDone((v) => !v)}
              >
                {showDone ? 'Hide' : 'Show'} completed ({doneList.length})
              </button>
              {showDone && (
                <button className="border-0 bg-transparent p-0 t3 hover:text-white transition-colors" onClick={clearDone}>
                  Clear
                </button>
              )}
            </div>
            {showDone && (
              <ul className="m-0 p-0 list-none mt-1">
                {doneList.map((t) => (
                  <li key={t.id} className="group flex items-start gap-3 py-[5px] opacity-55 hover:opacity-85 transition-opacity">
                    <button
                      className="mt-[1px] size-[18px] shrink-0 rounded-full grid place-items-center border-0 p-0"
                      style={{ background: 'var(--blue)' }}
                      aria-label={`Reopen ${t.text}`}
                      onClick={() => toggleTodo(t)}
                    >
                      <Check size={11} strokeWidth={3.5} />
                    </button>
                    <span className="flex-1 text-[13px] leading-snug break-words line-through">{t.text}</span>
                    <button
                      type="button"
                      className="mt-[1px] size-5 shrink-0 rounded-full grid place-items-center border-0 bg-transparent p-0 t3 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-white/10 hover:text-white transition-all"
                      aria-label={`Remove ${t.text}`}
                      title="Remove task"
                      onClick={() => removeTodo(t)}
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )}
      </ul>
      <form
        className="flex items-center gap-2 mt-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = draft.trim();
          if (!v) return;
          set((s) => ({ todos: [...s.todos, { id: uid(), text: v, done: false }] }));
          setDraft('');
        }}
      >
        <input className="field !h-9 text-[13.5px]" placeholder="New task" aria-label="New task" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="ctl size-9" aria-label="Add task" disabled={!draft.trim()}>
          <Plus size={16} />
        </button>
      </form>
    </>
  );
}
