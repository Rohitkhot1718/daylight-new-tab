/** Markdown to HTML for notes. All input is escaped first. */
const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function inline(text: string): string {
  const codes: string[] = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

export function renderMarkdown(src: string): string {
  const out: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  const close = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  const open = (kind: 'ul' | 'ol') => {
    if (list !== kind) {
      close();
      out.push(`<${kind}>`);
      list = kind;
    }
  };

  src.split(/\r?\n/).forEach((line, n) => {
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) {
      close();
      out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`);
    } else if ((m = /^\s*[-*]\s+\[([ xX])\]\s*(.*)$/.exec(line))) {
      open('ul');
      const done = m[1] !== ' ';
      out.push(
        `<li class="task"><label><input type="checkbox" class="check" data-line="${n}"${done ? ' checked' : ''}> <span${done ? ' style="opacity:.55;text-decoration:line-through"' : ''}>${inline(m[2])}</span></label></li>`,
      );
    } else if ((m = /^\s*[-*]\s+(.*)$/.exec(line))) {
      open('ul');
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(line))) {
      open('ol');
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      close();
      out.push(`<blockquote>${inline(m[1])}</blockquote>`);
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      close();
      out.push('<hr>');
    } else if (line.trim() === '') {
      close();
    } else {
      close();
      out.push(`<p>${inline(line)}</p>`);
    }
  });
  close();
  return out.join('');
}

/** Toggle the `- [ ]` checkbox on a given source line. */
export function toggleTask(src: string, line: number): string {
  const lines = src.split(/\r?\n/);
  lines[line] = lines[line]?.replace(/\[([ xX])\]/, (_, c) => (c === ' ' ? '[x]' : '[ ]')) ?? '';
  return lines.join('\n');
}
