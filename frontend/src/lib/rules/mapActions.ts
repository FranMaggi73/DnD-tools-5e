import type { AbilityKey } from '$lib/types';
import type { Area } from '$lib/mesa/measure';
import type { Attack, Damage } from './attacks';
import { DAMAGE_TYPES, type DamageType, type HealthState } from './2024';
import { cantripRules } from './cantrips';
import type { CatalogSpell } from './characterBuilder';

// Lo que se puede hacer sobre el mapa con un ataque, un conjuro o la acción de una criatura: si se tira para impactar,
// qué salvación pide, cuánto daño hace, hasta dónde llega y qué forma tiene. Se lee del texto original, en inglés, y
// solo lo que dice sin lugar a dudas: lo demás queda vacío y lo pone la persona.

export interface HitPart extends Damage { type: DamageType | '' }
export type OnSave = 'half' | 'none';
export type Shape = Pick<Area, 'shape' | 'size' | 'width'> & { /** Sale de quien lo lanza. */ self: boolean };
export interface MapAction {
  /** Como queda guardado: así va a la mesa. */
  name: string;
  /** Como se lee en la pantalla. */
  shown: string;
  /** El conjuro del catálogo, si es uno. */
  spell?: string;
  /** Lo que se suma para impactar; null si no se tira ataque. */
  bonus: number | null;
  save: { ability: AbilityKey; dc: number } | null;
  /** Lo que recibe quien se salva; null si hay que elegirlo. */
  onSave: OnSave | null;
  /** Vacío si no se sabe: se escribe a mano. */
  damage: HitPart[];
  /** Cuánto alcanza, en pies, y hasta dónde llega con desventaja. */
  range: number | null;
  long?: number;
  area: Shape | null;
}

const ABILITIES: AbilityKey[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const abilityOf = (text: string) => ABILITIES.find((key) => key.startsWith(text.slice(0, 3).toLowerCase()))!;
const ABILITY = '(strength|dexterity|constitution|intelligence|wisdom|charisma|str|dex|con|int|wis|cha)';
const TYPES = DAMAGE_TYPES.join('|');
const clean = (text: string) => text.replace(/[_*]/g, '').replace(/−|–/g, '-').replace(/\s+/g, ' ').trim();
const only = <T>(list: T[], key: (entry: T) => string): T | null => (new Set(list.map(key)).size === 1 ? list[0] : null);

const FEET = '(\\d+)[- ]f(?:oo|ee)?t\\.?';
const AREAS: [RegExp, (found: RegExpMatchArray) => Omit<Shape, 'self'>, boolean?][] = [
  [new RegExp(`${FEET}[- ]radius(?:,? \\d+[- ]f(?:oo|ee)t[- ](?:high|tall),?)? (?:sphere|cylinder|circle|hemisphere|globe)`, 'gi'), ([, size]) => ({ shape: 'circle', size: Number(size), width: 5 })],
  [new RegExp(`${FEET} emanation`, 'gi'), ([, size]) => ({ shape: 'circle', size: Number(size), width: 5 }), true],
  [new RegExp(`${FEET} cone`, 'gi'), ([, size]) => ({ shape: 'cone', size: Number(size), width: 5 }), true],
  // «Un cubo de 10 pies de la pared» no es un área: es cuánto se rompe.
  [new RegExp(`(?<!(?:larger|bigger) than an? |within an? |fit in an? )${FEET}[- ]cube\\b(?! (?:portion|section|of ))`, 'gi'), ([, size]) => ({ shape: 'square', size: Number(size), width: 5 })],
  [new RegExp(`${FEET}[- ]long,? (?:and )?${FEET}[- ]wide line`, 'gi'), ([, size, width]) => ({ shape: 'line', size: Number(size), width: Number(width) }), true],
  [new RegExp(`${FEET}[- ]wide,? (?:and )?${FEET}[- ]long line`, 'gi'), ([, width, size]) => ({ shape: 'line', size: Number(size), width: Number(width) }), true],
  [new RegExp(`line (?:of [a-z ]{1,30})?(?:that is )?${FEET} long and ${FEET} wide`, 'gi'), ([, size, width]) => ({ shape: 'line', size: Number(size), width: Number(width) }), true],
  [new RegExp(`${FEET} line that is ${FEET} wide`, 'gi'), ([, size, width]) => ({ shape: 'line', size: Number(size), width: Number(width) }), true]
];
/** La forma que nombra el texto, si nombra una sola. */
export function areaOf(text: string, self = false): Shape | null {
  const found = AREAS.flatMap(([pattern, read, own]) => [...text.matchAll(pattern)].map((match) => ({ ...read(match), self: self || !!own })));
  return only(found.filter(({ size, width }) => size >= 1 && size <= 1000 && width >= 1), ({ shape, size, width }) => `${shape}${size}${width}`);
}

/** «10 (2d6 + 3) piercing damage plus 7 (2d6) fire damage»: lo primero que se nombra y lo que se le suma. */
function partsOf(text: string): HitPart[] {
  const part = `(?:\\d+ \\((\\d+d\\d+)(?: ?([+-]) ?(\\d+))?\\)|(\\d+d\\d+)(?: ?([+-]) ?(\\d+))?|(\\d+)) (${TYPES}) damage`;
  const parts: HitPart[] = [];
  let rest = text;
  for (let first = true; ; first = false) {
    const match = new RegExp(first ? part : `^,? ?(?:and|plus) ${part}`, 'i').exec(rest);
    if (!match) return parts;
    const [whole, dice = '', sign, bonus, plain = '', plainSign, plainBonus, flat, type] = match;
    parts.push({ dice: dice || plain, bonus: flat ? Number(flat) : Number(bonus ?? plainBonus ?? 0) * ((sign ?? plainSign) === '-' ? -1 : 1), type: type.toLowerCase() as DamageType });
    rest = rest.slice(match.index + whole.length);
  }
}
const HALF = /\bhalf (?:as much|of (?:the|this|that)|the|that)?\s*(?:initial )?damage|\bhalf as much\b|\bhalf damage\b/i;
/** Lo que recibe quien se salva. Si el texto no lo deja claro, null. */
function onSaveOf(text: string): OnSave | null {
  if (HALF.test(text)) return 'half';
  if (new RegExp(`(?:succeed on|make) an? (?:DC \\d+ )?${ABILITY} sav(?:e|ing throw),? or (?:take|be|become|suffer)`, 'i').test(text)) return 'none';
  return !/\bsuccess/i.test(text) && /on a (?:failed save|failure)/i.test(text) ? 'none' : null;
}

/** Lo que dice un conjuro. `slot` es el nivel del espacio con el que se lanza. */
export function spellAction(spell: Pick<CatalogSpell, 'slug' | 'name' | 'desc' | 'higherLevel' | 'level' | 'range'>, shown: string, power: { dc: number; bonus: number } | null, level: number, slot = spell.level): MapAction {
  const text = clean(spell.desc), more = clean(spell.higherLevel), higher = slot > spell.level;
  const self = /^self/i.test(spell.range), far = /^(\d+) f(?:ee|oo)t/i.exec(spell.range);
  const area = areaOf(`${text} ${clean(spell.range)}`, self);
  const attack = /\bmake (?:a|an) (?:ranged|melee) spell attack\b/i.test(text);
  const abilities = [...text.matchAll(new RegExp(`\\b${ABILITY} saving throw`, 'gi'))].map((match) => abilityOf(match[1]));
  const ability = attack ? null : only(abilities, String);
  const action: MapAction = {
    name: spell.name, shown, spell: spell.slug, bonus: attack && power ? power.bonus : null, save: ability && power ? { ability, dc: power.dc } : null, onSave: ability ? onSaveOf(text) : null,
    damage: [], range: far ? Number(far[1]) : /^touch/i.test(spell.range) ? 5 : null,
    // Con un espacio más alto puede crecer: ahí la medida la pone la persona.
    area: higher && /\b(?:radius|cube|cone|sphere|area|size)\b[^.]*increases|increases[^.]*\b(?:radius|cube|cone|sphere|area|size)\b/i.test(more) ? null : area
  };
  if (!spell.level) {
    const rules = cantripRules(spell, level);
    if (rules) action.damage = [{ dice: rules.dice, bonus: 0, type: rules.type }];
    return action;
  }
  const named = [...text.matchAll(new RegExp(`\\b(\\d+)d(\\d+) (${TYPES}) damage`, 'gi'))];
  // Con dos tipos a elegir, o con más dados sueltos, no se sabe qué se tira.
  if (named.length !== 1 || (text.match(/\d*d\d+/g) || []).length !== 1) return action;
  let [, count, sides] = named[0].map(Number);
  if (higher && /damage/i.test(more)) {
    const growth = new RegExp(`damage increases by (\\d+)d(\\d+) for (?:each|every) (?:spell )?slot level above ${spell.level}`, 'i').exec(more);
    if (!growth || Number(growth[2]) !== sides) return action;
    count += Number(growth[1]) * (slot - spell.level);
  }
  action.damage = [{ dice: `${count}d${sides}`, bonus: 0, type: named[0][3].toLowerCase() as DamageType }];
  return action;
}

/** Lo que dice la acción de una criatura, o null si no se tira para impactar ni pide una salvación. */
export function creatureAction({ name, desc = '' }: { name: string; desc?: string }, shown = name): MapAction | null {
  const text = clean(desc);
  const base = { name, shown, onSave: null, area: null };
  const hit = only([...text.matchAll(/([+-]\d+) to hit(?! with spell)|Attack Roll: ([+-]\d+)/gi)], ([, before, after]) => before ?? after);
  if (hit) {
    // Lo que viene después de un «o» es otra manera de usar la misma arma.
    const effect = ((/\bHit: (.*?)(?:\. |\.?$)/i.exec(text) ?? /Attack Roll: .*?(?:reach|range) \d[^.]*(?:\. or range [^.]*)?\. (.*?)(?:\. |\.?$)/i.exec(text))?.[1] ?? '').split(/,? or (?=\d)/)[0];
    const reach = /reach (\d+) f/i.exec(text), range = /range (\d+)(?:\/(\d+))? f/i.exec(text);
    return { ...base, bonus: Number(hit[1] ?? hit[2]), save: null, damage: partsOf(effect), range: range ? Number(range[1]) : reach ? Number(reach[1]) : null, ...(range?.[2] ? { long: Number(range[2]) } : {}) };
  }
  const saves = [...text.matchAll(new RegExp(`DC (\\d+) ${ABILITY} sav(?:e|ing throw)\\b|${ABILITY} Saving Throw: DC (\\d+)`, 'gi'))].map(([, dc, before, after, late]) => ({ dc: Number(dc ?? late), ability: abilityOf(before ?? after) }));
  const save = only(saves, ({ dc, ability }) => `${dc}${ability}`);
  if (!save) return null;
  const near = /within (\d+) f(?:ee)?t/i.exec(text), area = areaOf(text), damage = partsOf(text);
  return { ...base, bonus: null, save, onSave: onSaveOf(text) ?? (/\bSuccess: Half damage/i.test(text) ? 'half' : null), damage, range: area?.self || !near ? null : Number(near[1]), area };
}

/** Un ataque de la ficha. */
export function weaponAction(attack: Attack, shown: string, twoHanded = false): MapAction {
  const damage = (twoHanded && attack.twoHanded) || attack.damage;
  // Un arma arrojadiza sirve de cerca y de lejos: vale lo que más alcanza.
  const range = attack.range && (attack.ranged || attack.thrown) ? attack.range : null;
  return { name: attack.name, shown, bonus: attack.toHit, save: null, onSave: null, damage: damage.dice || damage.bonus ? [{ ...damage, type: attack.type }] : [], range: range ? range.normal : attack.reach ? 10 : 5, ...(range && range.max > range.normal ? { long: range.max } : {}), area: null };
}

/** Un 20 acierta y un 1 falla, sea cual sea la CA. */
export const attackHits = (total: number, natural: number | null, armorClass: number) => natural === 20 || (natural !== 1 && total >= armorClass);

export type Rolled = [amount: number, type: DamageType | ''];
export interface Taken { amount: number; type: DamageType | ''; final: number; why: 'immune' | 'resists' | 'vulnerable' | 'both' | '' }
/** Lo que recibe de verdad, golpe por golpe: cada tipo se cuenta aparte. */
export function takes(state: Pick<HealthState, 'conditions' | 'rules'>, parts: Rolled[]): Taken[] {
  const { immunities, resistances, vulnerabilities } = state.rules, stone = state.conditions.includes('Petrified');
  return parts.map(([amount, type]) => {
    if (type && immunities.includes(type)) return { amount, type, final: 0, why: 'immune' };
    const resists = stone || (!!type && resistances.includes(type)), weak = !!type && vulnerabilities.includes(type);
    return { amount, type, final: (resists ? Math.floor(amount / 2) : amount) * (weak ? 2 : 1), why: resists && weak ? 'both' : resists ? 'resists' : weak ? 'vulnerable' : '' };
  });
}
