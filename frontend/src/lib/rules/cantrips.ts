import type { AbilityKey } from '$lib/types';
import type { DamageType } from './2024';
import type { CatalogSpell } from './characterBuilder';

/** Lo que hace falta para tirar un truco de daño. */
export interface CantripRules {
  /** Con tirada de ataque o, si no, la característica con la que se salva el objetivo. */
  save: AbilityKey | null;
  dice: string;
  type: DamageType;
  /** Rayos que lanza: cada uno se tira aparte. */
  beams: number;
}
const DAMAGE = /\b(\d+d\d+) (acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder) damage/gi;
const SAVE = /\bsucceed on an? (strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw or take\b/i;
const GROWTH = /\b5(?:th level)? \((\d+d\d+)\), 11(?:th level)? \((\d+d\d+)\),? and 17(?:th level)? \((\d+d\d+)\)/i;
const BEAMS = /two beams at (?:level 5|5th level), three beams at (?:level 11|11th level),? and four beams at (?:level 17|17th level)/i;

/**
 * Lee el ataque, la salvación y el daño de un truco en su texto original, en inglés, con el nivel del personaje.
 * Solo reconoce las frases de siempre: ante cualquier otra cosa devuelve `null`, y se muestra el texto para que decida
 * la persona. Es preferible a tirar un número equivocado.
 */
export function cantripRules(spell: Pick<CatalogSpell, 'level' | 'desc' | 'higherLevel'>, level: number): CantripRules | null {
  if (spell.level !== 0) return null;
  const text = spell.desc.replace(/\s+/g, ' ');
  const more = spell.higherLevel.replace(/\s+/g, ' ').trim();
  const attack = /\bmake a (?:ranged|melee) spell attack\b/i.test(text);
  const save = SAVE.exec(text)?.[1].toLowerCase() as AbilityKey | undefined;
  const damage = [...text.matchAll(DAMAGE)];
  // Con los dos, con ninguno o con más dados sueltos, no se sabe qué se tira.
  if (attack === !!save || damage.length !== 1 || (text.match(/\d*d\d+/g) || []).length !== 1) return null;
  const [, base, type] = damage[0];
  const tier = level >= 17 ? 3 : level >= 11 ? 2 : level >= 5 ? 1 : 0;
  const growth = GROWTH.exec(more);
  const beams = BEAMS.test(more) || BEAMS.test(text);
  if (more && !growth && !beams) return null;
  if (growth && growth.slice(1).some((dice) => dice.split('d')[1] !== base.split('d')[1])) return null;
  return { save: save || null, dice: growth && tier ? growth[tier] : base, type: type.toLowerCase() as DamageType, beams: beams ? tier + 1 : 1 };
}
