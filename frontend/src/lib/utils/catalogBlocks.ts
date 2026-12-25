/** Un pedazo de texto del catálogo, con el énfasis que traía marcado. */
export interface Inline { text: string; bold?: boolean; italic?: boolean }
export type Block = { kind: 'text'; parts: Inline[] } | { kind: 'table'; head: Inline[][]; rows: Inline[][][] };

// La cursiva de los objetos de A5E suele venir mal cerrada: «__fireball_».
const MARKS = /\*\*\*([^*\n]+)\*\*\*|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|__?([^_\n]+)_/g;
/** Las marcas valen solo pegadas al texto y por fuera de una palabra: «charm person*» lleva una llamada, no cursiva. En chino, después de «*速度：*» no hay espacio. */
export function inline(text: string): Inline[] {
  const parts: Inline[] = [];
  const marks = new RegExp(MARKS);
  let from = 0;
  for (let match = marks.exec(text); match; match = marks.exec(text)) {
    const [whole, both, strong, strongToo, ...soft] = match;
    const inside = both ?? strong ?? strongToo ?? soft.find((group) => group !== undefined)!;
    const end = match.index + whole.length;
    if (/\w/.test(text[match.index - 1] ?? '') || (/\w/.test(text[end] ?? '') && /[\p{L}\d]$/u.test(inside)) || inside !== inside.trim()) {
      marks.lastIndex = match.index + 1;
      continue;
    }
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    const [bold, italic] = [!!(both || strong || strongToo), !!both || (!strong && !strongToo)];
    // Una marca puede llevar otra adentro: «_**Mordisco.** Ataque:_».
    for (const piece of inline(inside)) parts.push({ text: piece.text, bold: bold || !!piece.bold, italic: italic || !!piece.italic });
    from = end;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

/** Parte un texto con `split`, que lo ve sin marcas, y le devuelve el énfasis a los pedazos que no son una tirada. */
export function emphasized<T extends { text: string; formula?: string }>(text: string, split: (plain: string) => T[]): (T & Inline)[] {
  const marked = inline(text);
  const result: (T & Inline)[] = [];
  let index = 0, used = 0;
  for (const part of split(marked.map((piece) => piece.text).join(''))) {
    let rest = part.text;
    if (part.formula) result.push(part);
    while (rest) {
      const piece = marked[index];
      const taken = rest.slice(0, piece.text.length - used);
      if (!part.formula) result.push({ ...part, text: taken, bold: piece.bold, italic: piece.italic });
      rest = rest.slice(taken.length);
      used += taken.length;
      if (used === piece.text.length) { index++; used = 0; }
    }
  }
  return result;
}

const isRow = (line = '') => /^\s*\|.*\|\s*$/.test(line);
const isRule = (line = '') => /^\s*\|[\s|:—-]+$/.test(line) && /-|—{3}/.test(line);
const split = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|');
const cells = (line: string) => split(line).map((cell) => inline(cell.trim()));

/** Los renglones del texto. Algunas fichas traen la tabla entera en uno solo, o los saltos escritos como «\n». */
function linesOf(text: string): string[] {
  return String(text || '').replace(/\r\n?/g, '\n').replace(/\\n/g, '\n').replace(/\\\./g, '.')
    // Una cita («> ») trae la ficha de una criatura adentro de otra.
    .replace(/^>[ \t]?/gm, '')
    .replace(/^\|\s*\n\n(.+)\n\n\s*\|/gm, '| $1 |')
    .split('\n').flatMap((line) => (!isRule(line) && /\|\s*:?-{3,}:?\s*\|/.test(line) ? line.replace(/\|\s+(?=\|)/g, '|\n').split('\n') : line));
}
/** El encabezado de una tabla de «columns» columnas y lo que haya antes en el mismo renglón: «…o una ilusión. | CD | Efecto |». */
function heading(line = '', columns: number): { before: string; head: string } | undefined {
  if (/^\s*\|/.test(line)) return { before: '', head: line };
  const found = new RegExp(`(?:\\|[^|]*){${columns}}\\|\\s*$`).exec(line);
  if (found) return { before: line.slice(0, found.index), head: found[0] };
  return line.includes('|') && split(line).length === columns ? { before: '', head: line } : undefined;
}

/**
 * Los textos del catálogo traen tablas, títulos y énfasis en Markdown. Lo que no se reconoce queda como texto: nada se
 * pierde ni se interpreta como HTML.
 */
export function catalogBlocks(text: string): Block[] {
  const lines = linesOf(text);
  const blocks: Block[] = [];
  let pending: string[] = [];
  const flush = () => {
    const body = pending.join('\n').replace(/^\s*\n|\s+$/g, '');
    if (body) blocks.push({ kind: 'text', parts: body.split(/^(#{2,6} .*|# (?!\d).*)$/m).flatMap((part) => (/^(?:#{2,6} |# (?!\d))/.test(part) ? inline(part.replace(/^#+ /, '')).map((piece) => ({ ...piece, bold: true })) : inline(part))) });
    pending = [];
  };
  for (let at = 0; at < lines.length; at++) {
    const columns = isRule(lines[at + 1]) ? split(lines[at + 1]).length : 0;
    const title = columns ? heading(lines[at], columns) : undefined;
    // Sin encabezado hacen falta dos filas parejas para que sea una tabla.
    const bare = !title && isRow(lines[at]) && isRow(lines[at + 1]) && split(lines[at]).length > 1 && split(lines[at]).length === split(lines[at + 1]).length;
    if (!title && !bare) { pending.push(lines[at]); continue; }
    if (title?.before) pending.push(title.before);
    flush();
    const width = columns || split(lines[at]).length;
    const rows: Inline[][][] = [];
    for (at += title ? 2 : 0; /^\s*\|/.test(lines[at] ?? ''); at++) {
      // La última fila puede tener pegado el párrafo que sigue.
      const [, row, after] = (!isRow(lines[at]) && new RegExp(`^(\\s*(?:\\|[^|]*){${width}}\\|)([^|]+)$`).exec(lines[at])) || [, lines[at], ''];
      rows.push(cells(row!));
      if (after) { pending.push(after.trim()); at++; break; }
    }
    at--;
    blocks.push({ kind: 'table', head: title ? cells(title.head) : [], rows });
  }
  flush();
  return blocks;
}
