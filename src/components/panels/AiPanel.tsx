import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUp, Bell, Bookmark, Calendar, CheckCircle2, ChevronDown, ChevronRight, Eye, ListTodo, NotebookPen, Plus, Repeat, Settings2, Sparkles, Square, Trash2, X, XCircle } from 'lucide-react';
import { useUI } from '@/lib/ui-store';
import { Markdown } from '@/components/ui/Markdown';
import { useAi } from '@/lib/ai';
import { answerPending, newChat, send, stopChat, useAgent, type WorkStep } from '@/lib/agent';

/** A mix of things to try; three different ones are shown each time the panel opens. */
const POOL = [
  { text: 'What does my day look like?', Icon: Calendar },
  { text: 'What are my meetings this week?', Icon: Calendar },
  { text: 'Remind me tomorrow at 9 to call the bank', Icon: Bell },
  { text: 'Add a meeting tomorrow at 3 PM', Icon: Calendar },
  { text: 'What tasks do I have?', Icon: ListTodo },
  { text: 'Add a task: send the report', Icon: Plus },
  { text: 'Write a note: ideas for the weekend', Icon: NotebookPen },
  { text: 'Which habits are left today?', Icon: Repeat },
  { text: 'Show my notes', Icon: NotebookPen },
  { text: 'Add a bookmark for github.com', Icon: Bookmark },
];
const some = () => [...POOL].sort(() => Math.random() - 0.5).slice(0, 3);

function fmtDuration(ms: number): string {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem ? `${m}m ${rem}s` : `${m}m`;
}

function summarizeSteps(steps: WorkStep[]): string {
  const reads = steps.filter((s) => s.op === 'read').length;
  const added = steps.filter((s) => s.verb === 'Added').length;
  const updated = steps.filter((s) => s.verb === 'Updated').length;
  const deleted = steps.filter((s) => s.verb === 'Deleted').length;
  const cancelled = steps.filter((s) => s.state === 'declined').length;
  const parts: string[] = [];
  if (reads) parts.push(reads === 1 ? 'checked data' : `checked ${reads} sources`);
  if (added) parts.push(added === 1 ? 'added 1 item' : `added ${added} items`);
  if (updated) parts.push(updated === 1 ? 'updated 1 item' : `updated ${updated} items`);
  if (deleted) parts.push(deleted === 1 ? 'deleted 1 item' : `deleted ${deleted} items`);
  if (cancelled) parts.push(cancelled === 1 ? '1 cancelled' : `${cancelled} cancelled`);
  const text = parts.join(', ') || `${steps.length} step${steps.length > 1 ? 's' : ''}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function WorkGroup({ startedAt, endedAt, steps, status }: { startedAt: number; endedAt?: number; steps: WorkStep[]; status: string }) {
  const active = endedAt === undefined;
  const [manual, setManual] = useState<boolean | null>(null);
  const open = manual ?? (active && steps.length > 0);

  return (
    <div className={`ai-work ${active ? 'is-active' : 'is-done'}`}>
      <button
        type="button"
        className="ai-work-head"
        aria-expanded={open}
        disabled={!steps.length}
        onClick={() => steps.length && setManual(!open)}
      >
        {active ? (
          <span className="ai-work-pulse" aria-hidden="true" />
        ) : (
          <span className="ai-work-chev">
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
        )}
        <span className="ai-work-title">
          {active ? status || 'Working…' : `Worked for ${fmtDuration(endedAt - startedAt)}`}
        </span>
        {!active && (
          <span className="ai-work-summary">· {summarizeSteps(steps)}</span>
        )}
      </button>
      {open && (
        <div className="ai-work-list">
          {steps.map((s) => {
            const declined = s.state === 'declined';
            return (
              <div key={s.id} className={`ai-work-row ${s.op} ${declined ? 'declined' : ''}`}>
                {s.op === 'read' ? (
                  <Eye size={13} className="ai-work-ic" />
                ) : declined ? (
                  <XCircle size={13} className="ai-work-ic" />
                ) : s.op === 'danger' ? (
                  <Trash2 size={13} className="ai-work-ic" />
                ) : (
                  <CheckCircle2 size={13} className="ai-work-ic" />
                )}
                <span className="ai-work-text">
                  <span className="ai-work-verb">{s.verb}</span> {s.target}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The assistant side panel. */
export default function AiPanel() {
  const ai = useAi();
  const { feed, busy, status, pending } = useAgent();
  const [text, setText] = useState('');
  const [ideas] = useState(some);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const close = () => useUI.getState().setAiOpen(false);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [feed.length, busy, status, pending]);

  useEffect(() => {
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const resize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  };

  const go = (v: string) => {
    if (!v.trim() || busy) return;
    setText('');
    if (box.current) box.current.style.height = 'auto';
    void send(v);
  };

  return (
    <aside className="glass strong ai-panel" role="complementary" aria-label="Assistant">
      <header className="ai-panel-head">
        <span className="ai-panel-ic">
          <Sparkles size={16} strokeWidth={2.4} />
        </span>
        <div className="ai-panel-title">
          <h3>Assistant</h3>
          {ai.ready && (
            <span className="ai-panel-sub">
              {busy ? status || 'Working…' : ai.model || 'Ready'}
            </span>
          )}
        </div>
        <button
          className="ctl ghost size-8"
          aria-label="AI settings"
          title="AI settings"
          onClick={() => useUI.getState().openPanel('ai')}
        >
          <Settings2 size={15} />
        </button>
        <button
          className="ctl ghost size-8"
          aria-label="New chat"
          title="New chat"
          disabled={!feed.length && !pending}
          onClick={newChat}
        >
          <Plus size={16} />
        </button>
        <button className="ctl ghost size-8" aria-label="Close" title="Close" onClick={close}>
          <X size={16} />
        </button>
      </header>

      {!ai.ready ? (
        <div className="ai-panel-empty">
          <span className="ai-empty-badge">
            <Sparkles size={22} strokeWidth={2} />
          </span>
          <div className="ai-empty-copy">
            <strong>Connect your AI provider</strong>
            <p>Add your provider’s address, key and model to start chatting.</p>
          </div>
          <button className="pill solid" onClick={() => useUI.getState().openPanel('ai')}>
            <Settings2 size={15} /> Set up AI
          </button>
        </div>
      ) : (
        <>
          <div className="ai-chat w-scroll">
            {!feed.length && !busy && (
              <div className="ai-panel-empty">
                <span className="ai-empty-badge">
                  <Sparkles size={22} strokeWidth={2} />
                </span>
                <div className="ai-empty-copy">
                  <strong>How can I help today?</strong>
                  <p>Ask about your schedule, add tasks or reminders, and manage your day.</p>
                </div>
                <div className="ai-ideas">
                  {ideas.map(({ text: idea, Icon }) => (
                    <button key={idea} className="ai-idea" onClick={() => go(idea)}>
                      <Icon size={14} className="ai-idea-ic" />
                      <span>{idea}</span>
                      <ArrowRight size={13} className="ai-idea-go" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {feed.map((item) => {
              if (item.kind === 'user') {
                return (
                  <div key={item.id} className="ai-msg user">
                    {item.text}
                  </div>
                );
              }
              if (item.kind === 'assistant') {
                return (
                  <div key={item.id} className="ai-msg assistant">
                    <Markdown text={item.text} />
                  </div>
                );
              }
              if (item.kind === 'error') {
                return (
                  <div key={item.id} className="ai-msg err">
                    {item.text}
                  </div>
                );
              }
              return (
                <WorkGroup
                  key={item.id}
                  startedAt={item.startedAt}
                  endedAt={item.endedAt}
                  steps={item.steps}
                  status={status}
                />
              );
            })}
            {pending && (
              <div className={`ai-confirm${pending.danger ? ' danger' : ''}`}>
                <div className="ai-confirm-head">
                  <Trash2 size={14} />
                  <span>Confirm deletion</span>
                </div>
                <div className="ai-confirm-t">{pending.label}</div>
                <div className="ai-confirm-b">
                  <button className="pill ai-danger-btn" onClick={() => answerPending(true)}>
                    <Trash2 size={13} /> Delete
                  </button>
                  <button className="pill glass-pill" onClick={() => answerPending(false)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
            <div ref={end} />
          </div>
          <form
            className="ai-input"
            onSubmit={(e) => {
              e.preventDefault();
              go(text);
            }}
          >
            <div className="ai-composer">
              <textarea
                ref={box}
                rows={1}
                className="ai-textarea"
                placeholder="Ask or tell me what to do…"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  resize(e.currentTarget);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    go(text);
                  }
                }}
              />
              {busy ? (
                <button
                  className="ai-send ai-stop"
                  type="button"
                  aria-label="Stop"
                  title="Stop"
                  onClick={stopChat}
                >
                  <Square size={12} fill="currentColor" />
                </button>
              ) : (
                <button
                  className="ai-send"
                  type="submit"
                  aria-label="Send"
                  disabled={!text.trim()}
                >
                  <ArrowUp size={16} strokeWidth={2.5} />
                </button>
              )}
            </div>
          </form>
        </>
      )}
    </aside>
  );
}
