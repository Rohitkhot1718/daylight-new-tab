import { useState } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useApp } from '@/lib/store';
import { useUI } from '@/lib/ui-store';
import { MOOD_TEMPLATES, uid } from '@/lib/defaults';
import { addMood, deleteMood, moveMood, patchSpace } from '@/lib/actions';
import { Modal } from '@/components/ui/Modal';
import { SPACE_ICONS } from '@/components/shell/mood-icons';
import { SPACE_ICON_IDS, type Environment, type SpaceIcon } from '@/lib/types';
import { WallPicker } from './WallPicker';

/** Create or edit a mood. */
export default function MoodEditor() {
  const target = useUI((s) => s.moodEditor);
  const close = () => useUI.getState().editMood(null);
  const spaces = useApp((s) => s.spaces);
  const existing = spaces.find((sp) => sp.id === target);
  const isNew = target === 'new';

  const [template, setTemplate] = useState(MOOD_TEMPLATES[0].id);
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<SpaceIcon>(existing?.icon ?? MOOD_TEMPLATES[0].icon);
  const [env, setEnvState] = useState<Environment>(existing?.env ?? MOOD_TEMPLATES[0].make().env);
  const [touched, setTouched] = useState({ icon: false, env: false });
  const [confirm, setConfirm] = useState(false);

  if (!isNew && !existing) return null;

  const index = existing ? spaces.indexOf(existing) : -1;

  const chooseTemplate = (id: string) => {
    const t = MOOD_TEMPLATES.find((x) => x.id === id)!;
    setTemplate(id);
    if (!touched.icon) setIcon(t.icon);
    if (!touched.env) setEnvState(t.make().env);
  };

  const save = () => {
    const n = name.trim() || (isNew ? MOOD_TEMPLATES.find((x) => x.id === template)!.name : existing!.name);
    if (isNew) {
      const t = MOOD_TEMPLATES.find((x) => x.id === template)!.make();
      // Fresh ids so moods never share tiles or links.
      addMood({ name: n.slice(0, 24), icon, env, tiles: t.tiles.map((x) => ({ ...x, id: uid() })), links: t.links.map((l) => ({ ...l, id: uid() })) });
      useUI.getState().showToast(`${n} is ready. Press E to arrange it, or add widgets.`);
    } else patchSpace(existing!.id, { name: n.slice(0, 24), icon, env });
    close();
  };

  return (
    <Modal title={isNew ? 'New mood' : `Edit ${existing!.name}`} onClose={close} width={640}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        {isNew && (
          <section>
            <h3 className="group-title !mt-0 !mx-0">Start with</h3>
            <div className="grid grid-cols-3 gap-2">
              {MOOD_TEMPLATES.map((t) => {
                const Icon = SPACE_ICONS[t.icon];
                return (
                  <button key={t.id} type="button" className="tmpl" aria-pressed={template === t.id} onClick={() => chooseTemplate(t.id)}>
                    <Icon size={18} strokeWidth={2.2} />
                    <b>{t.name}</b>
                    <span>{t.blurb}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section>
          <h3 className="group-title !mt-0 !mx-0">Name</h3>
          <input
            className="field"
            autoFocus
            maxLength={24}
            placeholder={isNew ? MOOD_TEMPLATES.find((x) => x.id === template)!.name : 'Name'}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </section>

        <section>
          <h3 className="group-title !mt-0 !mx-0">Icon</h3>
          <div className="icon-grid">
            {SPACE_ICON_IDS.map((id) => {
              const Icon = SPACE_ICONS[id];
              return (
                <button
                  key={id}
                  type="button"
                  className="icon-pick"
                  aria-pressed={icon === id}
                  aria-label={id}
                  onClick={() => {
                    setIcon(id);
                    setTouched((t) => ({ ...t, icon: true }));
                  }}
                >
                  <Icon size={19} strokeWidth={2.1} />
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h3 className="group-title !mt-0 !mx-0">Wallpaper</h3>
          <WallPicker
            value={env}
            onChange={(e) => {
              setEnvState(e);
              setTouched((t) => ({ ...t, env: true }));
            }}
          />
        </section>

        <div className="flex items-center gap-2 pt-1">
          {!isNew && (
            <>
              <button type="button" className="ctl size-9" aria-label="Move up" title="Move up" disabled={index === 0} onClick={() => moveMood(existing!.id, -1)}>
                <ArrowUp size={16} />
              </button>
              <button type="button" className="ctl size-9" aria-label="Move down" title="Move down" disabled={index === spaces.length - 1} onClick={() => moveMood(existing!.id, 1)}>
                <ArrowDown size={16} />
              </button>
              {spaces.length > 1 &&
                (confirm ? (
                  <button
                    type="button"
                    className="pill sm !bg-[var(--red)]"
                    onClick={() => {
                      deleteMood(existing!.id);
                      close();
                    }}
                  >
                    Delete {existing!.name}
                  </button>
                ) : (
                  <button type="button" className="ctl size-9" aria-label="Delete mood" title="Delete mood" style={{ color: 'var(--red)' }} onClick={() => setConfirm(true)}>
                    <Trash2 size={16} />
                  </button>
                ))}
            </>
          )}
          <span className="flex-1" />
          <button type="button" className="pill" onClick={close}>
            Cancel
          </button>
          <button className="pill solid">{isNew ? 'Create mood' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}
