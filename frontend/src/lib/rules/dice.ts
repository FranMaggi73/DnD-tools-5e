// Lógica pura de dados: interpreta fórmulas, tira y arma el texto del resultado.
// No importa nada: las comprobaciones de la traducción del catálogo cargan este archivo directamente con Node.
export type RollMode = 'normal' | 'advantage' | 'disadvantage';
export interface DiceTerm {
  count: number;
  sides: number;
  sign: 1 | -1;
}
export interface DiceFormula {
  terms: DiceTerm[];
  modifier: number;
}
export interface DiceRoll {
  label: string;
  total: number;
  /** Desglose: «1d20 ventaja (18, 7) + 5». Se guarda así, en español; para mostrarlo está `rollDetail`. */
  detail: string;
  /** Resultado natural cuando la tirada es un único d20; sirve para destacar 1 y 20. */
  natural: number | null;
}

export type DiceProblem = 'format' | 'noDice' | 'sides' | 'count' | 'modifier';
/** Una fórmula que no sirve. El texto para la persona, en su idioma, sale de `errorText`. */
export class DiceError extends Error {
  problem: DiceProblem;
  limit: number;
  constructor(problem: DiceProblem, limit = 0) {
    super(`Tirada inválida: ${problem}`);
    this.problem = problem;
    this.limit = limit;
  }
}

export const ROLL_PREFIX = '🎲 ';
const MAX_DICE = 100;
const MAX_SIDES = 1000;

/** Dado sin sesgo: descarta los valores que no se reparten en partes iguales. */
export function randomDie(sides: number): number {
  const limit = Math.floor(0x100000000 / sides) * sides;
  const buffer = new Uint32Array(1);
  do crypto.getRandomValues(buffer);
  while (buffer[0] >= limit);
  return (buffer[0] % sides) + 1;
}

export function parseDice(text: string): DiceFormula {
  const source = text
    .toLowerCase()
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, '');
  if (!source || source.length > 60 || !/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(source)) {
    throw new DiceError('format');
  }
  const formula: DiceFormula = { terms: [], modifier: 0 };
  for (const [, sign, body] of source.matchAll(/([+-]?)(\d*d\d+|\d+)/g)) {
    const factor = sign === '-' ? -1 : 1;
    if (body.includes('d')) {
      const [count, sides] = body.split('d');
      formula.terms.push({ count: count === '' ? 1 : Number(count), sides: Number(sides), sign: factor });
    } else formula.modifier += factor * Number(body);
  }
  if (!formula.terms.length) throw new DiceError('noDice');
  if (formula.terms.some((term) => term.count < 1 || term.sides < 2 || term.sides > MAX_SIDES)) {
    throw new DiceError('sides', MAX_SIDES);
  }
  if (formula.terms.reduce((sum, term) => sum + term.count, 0) > MAX_DICE) {
    throw new DiceError('count', MAX_DICE);
  }
  if (Math.abs(formula.modifier) > 9999) throw new DiceError('modifier');
  return formula;
}

/** El d20 de la tirada: la ventaja y el resultado natural son suyos, aunque se sume otro dado, como el de Bendición. */
const mainD20 = (formula: DiceFormula) => {
  const twenties = formula.terms.filter((term) => term.sides === 20);
  return twenties.length === 1 && twenties[0].count === 1 && twenties[0].sign === 1 ? twenties[0] : null;
};

export function rollDice(
  text: string,
  { label = '', mode = 'normal', die = randomDie }: { label?: string; mode?: RollMode; die?: (sides: number) => number } = {},
): DiceRoll {
  const formula = parseDice(text);
  const main = mainD20(formula);
  let total = formula.modifier;
  let natural: number | null = null;
  const parts: string[] = [];
  for (const term of formula.terms) {
    const paired = term === main && mode !== 'normal';
    const rolls = Array.from({ length: paired ? 2 : term.count }, () => die(term.sides));
    const value = paired
      ? mode === 'advantage'
        ? Math.max(...rolls)
        : Math.min(...rolls)
      : rolls.reduce((sum, roll) => sum + roll, 0);
    if (term === main) natural = value;
    total += term.sign * value;
    const note = paired ? (mode === 'advantage' ? ' ventaja' : ' desventaja') : '';
    const operator = parts.length ? (term.sign < 0 ? '− ' : '+ ') : term.sign < 0 ? '−' : '';
    parts.push(`${operator}${term.count}d${term.sides}${note} (${rolls.join(', ')})`);
  }
  if (formula.modifier) parts.push(`${formula.modifier < 0 ? '−' : '+'} ${Math.abs(formula.modifier)}`);
  return { label, total, detail: parts.join(' '), natural };
}

export const d20 = (modifier: number) => `1d20${modifier < 0 ? '-' : '+'}${Math.abs(modifier)}`;

export function rollMessage(roll: DiceRoll, author = ''): string {
  const highlight = roll.natural === 20 ? ' · ¡20 natural!' : roll.natural === 1 ? ' · 1 natural' : '';
  const subject = [author, roll.label].filter(Boolean).join(' · ') || 'Tirada';
  return `${ROLL_PREFIX}${subject}: ${roll.total} — ${roll.detail}${highlight}`;
}
export const isRollMessage = (message: string) => message.startsWith(ROLL_PREFIX);

export type TextPart = { text: string; formula?: undefined } | { text: string; formula: string; kind: 'attack' | 'dice' };
/**
 * Separa un texto de reglas en tramos comunes y tramos que se pueden tirar (ataques y dados), en cualquiera de los
 * cuatro idiomas. `scripts/catalog/i18n/checks.mjs` controla las traducciones con este mismo patrón: van juntos.
 */
export function diceInText(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const pattern = /((?:Attack Roll:|Ataque(?: [a-záàâãéêíóôõúñ]+){0,6}:|(?:攻击检定：|命中))\s*)?([+−-]\d+)(?=(\s+(?:to hit|para impactar|a impactar|para acertar|para golpear|al ataque))?)|\b(\d+d\d+(?:\s*[+−-]\s*\d+(?!d))?)\b/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const [whole, before = '', bonus, after, expression] = match;
    if (bonus && !before && !after) continue;
    const formula = bonus ? `1d20${bonus.replace('−', '-')}` : expression.replace(/\s+/g, '').replace('−', '-');
    try {
      parseDice(formula);
    } catch {
      continue;
    }
    const start = match.index + before.length;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: whole.slice(before.length), formula, kind: bonus ? 'attack' : 'dice' });
    last = match.index + whole.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
