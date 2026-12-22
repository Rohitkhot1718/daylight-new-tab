import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { clearAi, setAi, useAi } from '@/lib/ai';
import { Group, Row } from '@/components/ui/kit';

/** Settings → AI. */
export function AiSettings() {
  const ai = useAi();
  const [show, setShow] = useState(false);
  const edit = (patch: Parameters<typeof setAi>[0]) => setAi(patch);

  return (
    <>
      <Group
        title="Your AI provider"
        hint="Any service that speaks the OpenAI chat format works: the address is where your provider’s API lives (it usually ends in /v1; the app adds /chat/completions). Your key is saved only on this device and sent only to that address, and only when something asks the AI a question."
      >
        <Row label="Provider name" hint="Just a label for you">
          <input className="field !w-72 !h-9" spellCheck={false} value={ai.name} onChange={(e) => edit({ name: e.target.value })} aria-label="Provider name" />
        </Row>
        <Row label="Base URL" hint="The API address">
          <input className="field !w-72 !h-9" spellCheck={false} value={ai.baseUrl} onChange={(e) => edit({ baseUrl: e.target.value })} aria-label="Base URL" />
        </Row>
        <Row label="API key" hint="Leave empty for a server on this computer">
          <div className="flex items-center gap-2">
            <input
              className="field !w-72 !h-9"
              type={show ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={ai.key}
              onChange={(e) => edit({ key: e.target.value })}
              aria-label="API key"
            />
            <button className="ctl size-9" aria-label={show ? 'Hide key' : 'Show key'} onClick={() => setShow((v) => !v)}>
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </Row>
        <Row label="Model" hint="The model name exactly as your provider writes it">
          <input className="field !w-72 !h-9" spellCheck={false} value={ai.model} onChange={(e) => edit({ model: e.target.value })} aria-label="Model" />
        </Row>
        {(ai.name || ai.baseUrl || ai.key || ai.model) && (
          <Row label="Saved details" hint="Removes the name, address, key and model from this device">
            <button className="pill sm glass-pill" onClick={clearAi}>
              Clear all
            </button>
          </Row>
        )}
      </Group>
    </>
  );
}
