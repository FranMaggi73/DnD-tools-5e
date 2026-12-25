import { m } from '$lib/i18n';
import type { InventoryItem } from '$lib/api/inventory';
import type { AbilityKey, Character } from '$lib/types';
import { getAbilityModifier, getProficiencyBonus } from '$lib/types';
import { magicBonus, worn } from './armorClass';
import { classLevels } from './classes';
import type { DamageType } from './2024';
import { parseDice } from './dice';

// Los ataques que el personaje puede hacer con lo que tiene encima. Son sugerencias de las reglas:
// la persona puede cambiar la característica o la competencia de cada arma.

export interface Damage { dice: string; bonus: number }
export interface Attack {
  id: string;
  name: string;
  ability: AbilityKey;
  toHit: number;
  /** Competencia: `null` si la ficha no dice con qué armas la tiene, y se la cuenta igual. */
  trained: boolean | null;
  damage: Damage;
  /** Un arma versátil, usada a dos manos. */
  twoHanded?: Damage;
  type: DamageType;
  ranged: boolean;
  range?: { normal: number; max: number };
  thrown: boolean;
  reach: boolean;
}
export const ATTACK_ABILITIES: AbilityKey[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];

const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const words = (text: string) => fold(text).split(/[^a-z0-9\u4e00-\u9fff]+/).filter(Boolean);
// Los nombres y las competencias los puede escribir la persona: se buscan las palabras de los cuatro idiomas.
type Weapon = Pick<InventoryItem, 'name'> & { weaponData: NonNullable<InventoryItem['weaponData']> };

const kindOf = ({ weaponData }: Weapon) => (/martial|marcia(?:l|is)|军用/i.test(weaponData.weaponType) ? 'martial' : 'simple');
/** En el catálogo de 2014, a la ballesta pesada le falta la marca de munición y al hacha de mano, la de arrojadiza. */
function isRanged({ name, weaponData: { weaponType, properties } }: Weapon) {
  return !!properties.ammunition || /ranged|dist[aâ]ncia|远程/i.test(weaponType) || /bow\b|ballesta|\b(?:dart|dardo|net|arco)\b|^(?:besta|rede)\b|弓|弩|飞镖|捕网/i.test(name) || (!!properties.range && !properties.thrown && !/axe\b|hacha|machad|斧/i.test(name));
}

/** Si la lista de competencias, que es texto libre, incluye esta arma: por su clase, por una propiedad o por su nombre. */
export function isTrained(weapon: Weapon, list: string): boolean {
  const kind = kindOf(weapon);
  const { properties } = weapon.weaponData;
  const name = new Set(words(weapon.name));
  return list.split(/[,;，；、\n]+|\s(?:and|y|e)\s|和/i).some((entry) => {
    const text = fold(entry);
    const simple = /simple|简易/.test(text);
    const martial = /martial|marcia(?:l|is)|军用/.test(text);
    if (simple && kind === 'simple') return true;
    if (martial && kind === 'martial') {
      const limits = [/finesse|sutil|acuidade|灵巧/.test(text) && 'finesse', /light|ligera|\bleves?\b|轻型/.test(text) && 'light'].filter((key): key is 'finesse' | 'light' => !!key);
      return !limits.length || limits.some((key) => properties[key]);
    }
    if (simple || martial) return false;
    const wanted = words(entry);
    return wanted.length > 0 && wanted.every((word) => name.has(word) || name.has(word.replace(/s$/, '')));
  });
}

const step = (level: number, ...rows: [number, number][]) => rows.reduce((value, [from, amount]) => (level >= from ? amount : value), 0);
const faces = (dice: string) => { const [, count = '1', sides = '0'] = /^(\d+)d(\d+)$/.exec(dice) || []; return Number(count) * (Number(sides) + 1); };

export function attacksOf(character: Character, items: InventoryItem[]): Attack[] {
  const modifier = (ability: AbilityKey) => getAbilityModifier(character.abilityScores[ability]);
  const best = (options: AbilityKey[]) => options.reduce((top, ability) => (modifier(ability) > modifier(top) ? ability : top));
  const proficiency = getProficiencyBonus(character.level);
  const levels = classLevels(character);
  const { armor, shield } = worn(items);
  const unarmored = !armor && !shield;
  const monk = levels.find((entry) => entry.id === 'monk');
  const martialArts = monk && unarmored ? `1d${monk.edition === '2024' ? step(monk.level, [1, 6], [5, 8], [11, 10], [17, 12]) : step(monk.level, [1, 4], [5, 6], [11, 8], [17, 10])}` : '';
  const dancer = levels.find((entry) => entry.id === 'bard' && entry.level >= 3 && /college of dance/i.test(entry.subclass.name));
  const archery = character.build?.feats.some((feat) => /^(archery|tiro con arco|arquearia|箭术)$/i.test(feat.name.trim())) ? 2 : 0;
  const list = character.build?.weapons.trim() || '';
  // El agotamiento resta en toda prueba de d20, y atacar es una.
  const tired = 2 * character.rules.exhaustion;

  const attacks = items.filter((item): item is InventoryItem & Weapon => item.type === 'weapon' && !!item.weaponData).map((item): Attack => {
    const { damageDice, damageType, properties, magicBonus: bonus = 0 } = item.weaponData;
    const ranged = isRanged(item);
    const monkWeapon = !!martialArts && !ranged && (kindOf(item) === 'simple' ? monk!.edition === '2024' || !(properties.twoHanded || properties.heavy)
      : monk!.edition === '2024' ? !!properties.light : /shortsword|espada (?:corta|curta)|短剑/i.test(item.name));
    const ability = item.attack?.ability || (properties.finesse || monkWeapon ? best(['strength', 'dexterity']) : ranged ? 'dexterity' : 'strength');
    const trained = item.attack?.trained ?? (monkWeapon || (list ? isTrained(item, list) : null));
    const magic = magicBonus(item, bonus);
    const total = modifier(ability) + magic;
    // El monje puede usar su dado de artes marciales si es mejor que el del arma.
    const die = (dice: string) => (monkWeapon && faces(martialArts) > faces(dice) ? martialArts : dice);
    // Una red no hace daño: ahí tampoco se suma la característica.
    const damage = (dice: string): Damage => (dice === '0' ? { dice: '', bonus: 0 } : /^\d+$/.test(dice) ? { dice: '', bonus: Number(dice) + total } : { dice: die(dice), bonus: total });
    return {
      id: item.id, name: item.name, ability, trained, toHit: modifier(ability) + (trained === false ? 0 : proficiency) + magic + (ranged ? archery : 0) - tired,
      damage: damage(damageDice), ...(properties.versatile ? { twoHanded: damage(properties.versatile) } : {}), type: damageType.toLowerCase() as DamageType,
      ranged, thrown: !!properties.thrown || (!ranged && !!properties.range), reach: !!properties.reach, ...(properties.range ? { range: properties.range } : {})
    };
  });

  // Todos saben pegar sin armas. El monje y el bardo de la danza, además, lo hacen con un dado y con Destreza.
  const dance = dancer && unarmored ? `1d${step(dancer.level, [1, 6], [5, 8], [10, 10], [15, 12])}` : '';
  const fist = martialArts ? best(['strength', 'dexterity']) : 'strength';
  const useDance = dance && faces(dance) + modifier('dexterity') > (martialArts ? faces(martialArts) + modifier(fist) : 1 + modifier('strength'));
  const hand = useDance ? best(['strength', 'dexterity']) : fist;
  attacks.push({
    id: 'unarmed', name: m.rules.weapon.unarmed, ability: hand, trained: true, toHit: modifier(hand) + proficiency - tired,
    damage: useDance ? { dice: dance, bonus: modifier('dexterity') } : martialArts ? { dice: martialArts, bonus: modifier(fist) } : { dice: '', bonus: Math.max(0, 1 + modifier('strength')) },
    type: 'bludgeoning', ranged: false, thrown: false, reach: false
  });
  return attacks;
}

const signed = (value: number) => (value ? `${value < 0 ? '-' : '+'}${Math.abs(value)}` : '');
/** Un crítico tira el doble de dados, también los de lo que se sume; los números fijos no cambian. */
const doubled = (text: string) => text.replace(/(\d*)d(\d+)/g, (_, count, sides) => `${(Number(count) || 1) * 2}d${sides}`);
/**
 * La tirada de daño ya armada. `extra` es lo que se suma en ese golpe: furia, ataque furtivo, un conjuro.
 * Si no queda ningún dado, `formula` viene vacía y `flat` tiene el total.
 */
export function damageRoll(damage: Damage, extra = '', critical = false): { formula: string; flat: number } {
  const more = extra.toLowerCase().replace(/\s+/g, '').replace(/^\+/, '').replace(/[−–]/g, '-');
  if (more && !/^-?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(more)) throw new Error(m.rules.weapon.extraDamage);
  const fixed = damage.dice || String(damage.bonus);
  const text = `${fixed}${damage.dice ? signed(damage.bonus) : ''}${more ? (more.startsWith('-') ? more : `+${more}`) : ''}`;
  if (!/d/.test(text)) return { formula: '', flat: Math.max(0, damage.bonus + (more ? more.split(/(?=[+-])/).reduce((sum, part) => sum + Number(part), 0) : 0)) };
  const formula = critical ? doubled(text) : text;
  parseDice(formula);
  return { formula, flat: 0 };
}
export const damageText = (damage: Damage) => (damage.dice ? `${damage.dice}${damage.bonus ? ` ${damage.bonus < 0 ? '−' : '+'} ${Math.abs(damage.bonus)}` : ''}` : String(Math.max(0, damage.bonus)));
