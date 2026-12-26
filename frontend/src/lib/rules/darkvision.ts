import type { CharacterOption } from './characterBuilder';

type Features = Pick<CharacterOption, 'features'>;
/** «Darkvision with a range of 120 feet», «darkvision 60 ft.»: los pies que siguen a la palabra, sin saltar a otra oración. */
const range = (text: string) => Number(/darkvision[^.]{0,80}?(\d{2,3})\s*(?:feet|foot|ft)/i.exec(text)?.[1]) || 0;

/** La visión en la oscuridad de una criatura, según sus sentidos. */
export const creatureDarkvision = (senses: string | undefined) => range(senses ?? '');

/**
 * La de un personaje, según su especie y su linaje. Cero si ninguno la nombra, y null si la nombran sin decir el
 * alcance: hay fuentes que solo se pueden citar. En ese caso lo decide la persona.
 */
export function speciesDarkvision(options: (Features | null)[], lineage = ''): number | null {
  let best = 0, vague = false;
  const chosen = lineage.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  for (const { name, desc } of options.flatMap((option) => option?.features ?? [])) {
    if (/darkvision/i.test(name)) {
      const feet = range(`${name} ${desc ?? ''}`) || Number(/(\d{2,3})\s*(?:feet|foot|ft)/i.exec(desc ?? '')?.[1]) || 0;
      best = Math.max(best, feet);
      if (!feet) vague = true;
      continue;
    }
    // Una tabla de linajes trae la de todos juntos: solo vale el renglón del elegido.
    for (const row of (desc ?? '').split('\n')) if (chosen.some((word) => row.toLowerCase().includes(word))) best = Math.max(best, range(row));
  }
  return best || (vague ? null : 0);
}
