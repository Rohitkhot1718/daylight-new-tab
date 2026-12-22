import { Fragment, type ReactNode } from 'react';

/** Renders AI answers as React elements, never raw HTML. */

type Block =
  | { t: 'p'; text: string }
  | { t: 'h'; level: number; text: string }
  | { t: 'ul' | 'ol'; items: string[] }
  | { t: 'code'; text: string }
  | { t: 'quote'; text: string }
  | { t: 'hr' }
  | { t: 'table'; head: string[]; rows: string[][] };

const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function blocks(src: string): Block[] {
  const lines = src.replace(/\r/g, '').split('\n');
  const out: Block[] = [];
  let i = 0;
  const special = (l: string) => /^(#{1,4}\s|```|>\s?|\s*[-*•]\s+|\s*\d+[.)]\s+|(-{3,}|\*{3,}|_{3,})\s*$)/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith('```')) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) body.push(lines[i++]);
      i++;
      out.push({ t: 'code', text: body.join('\n') });
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      out.push({ t: 'h', level: h[1].length, text: h[2].trim() });
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      out.push({ t: 'hr' });
      i++;
      continue;
    }
    if (line.includes('|') && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1]) && lines[i + 1].includes('-')) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push({ t: 'table', head, rows });
      continue;
    }
    if (/^>\s?/.test(line)) {
      const q: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ''));
      out.push({ t: 'quote', text: q.join('\n') });
      continue;
    }
    const ul = /^\s*[-*•]\s+(.*)$/;
    const ol = /^\s*\d+[.)]\s+(.*)$/;
    if (ul.test(line) || ol.test(line)) {
      const re = ul.test(line) ? ul : ol;
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(re);
        if (m) items.push(m[1]);
        else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) items[items.length - 1] += ' ' + lines[i].trim();
        else break;
        i++;
      }
      out.push({ t: re === ul ? 'ul' : 'ol', items });
      continue;
    }
    const p: string[] = [];
    while (i < lines.length && lines[i].trim() && !(p.length && special(lines[i]))) p.push(lines[i++]);
    out.push({ t: 'p', text: p.join('\n') });
  }
  return out;
}

const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\s][^*\n]*\*|\[[^\]\n]+\]\([^)\s]+\))/g;

function inline(text: string, key: string, depth = 0): ReactNode[] {
  return text.split(INLINE).map((part, n) => {
    const k = `${key}.${n}`;
    if (!part) return null;
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return <code key={k} className="md-code">{part.slice(1, -1)}</code>;
    if (depth < 2) {
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return <strong key={k}>{inline(part.slice(2, -2), k, depth + 1)}</strong>;
      if (part.length > 4 && part.startsWith('~~') && part.endsWith('~~')) return <del key={k}>{inline(part.slice(2, -2), k, depth + 1)}</del>;
      if (part.length > 2 && part.startsWith('*') && part.endsWith('*') && !part.startsWith('**')) return <em key={k}>{inline(part.slice(1, -1), k, depth + 1)}</em>;
      const a = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (a) {
        // Only ordinary web links become links; anything else (javascript:, data:) stays as text.
        return /^https?:\/\//i.test(a[2]) ? (
          <a key={k} href={a[2]} target="_blank" rel="noopener noreferrer" className="md-link">
            {a[1]}
          </a>
        ) : (
          a[1]
        );
      }
    }
    return part.split('\n').map((seg, j, all) => (
      <Fragment key={`${k}.${j}`}>
        {seg}
        {j < all.length - 1 && <br />}
      </Fragment>
    ));
  });
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      {blocks(text).map((b, i) => {
        const k = `b${i}`;
        switch (b.t) {
          case 'h':
            return <p key={k} className={`md-h md-h${b.level}`}>{inline(b.text, k)}</p>;
          case 'ul':
            return <ul key={k}>{b.items.map((it, n) => <li key={n}>{inline(it, `${k}.${n}`)}</li>)}</ul>;
          case 'ol':
            return <ol key={k}>{b.items.map((it, n) => <li key={n}>{inline(it, `${k}.${n}`)}</li>)}</ol>;
          case 'code':
            return <pre key={k} className="md-pre"><code>{b.text}</code></pre>;
          case 'quote':
            return <blockquote key={k}>{inline(b.text, k)}</blockquote>;
          case 'hr':
            return <hr key={k} />;
          case 'table':
            return (
              <div key={k} className="md-table">
                <table>
                  <thead>
                    <tr>{b.head.map((c, n) => <th key={n}>{inline(c, `${k}h${n}`)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, n) => (
                      <tr key={n}>{r.map((c, m) => <td key={m}>{inline(c, `${k}r${n}.${m}`)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return <p key={k}>{inline(b.text, k)}</p>;
        }
      })}
    </div>
  );
}
