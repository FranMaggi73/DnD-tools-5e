import { getAbilityModifier, type AbilityKey, type AbilityScores, type Character, type Monster } from '$lib/types';
import { isIncapacitated } from './2024';
import { classLevels, type Sheet } from './classes';
import { matchesPool, suggestedPools } from './classResources';
import type { ResourcePool } from './tablePlay';

// El personaje transformado en una bestia. La ficha propia queda intacta: la forma guarda lo que la reemplaza mientras
// dura, y cada bono se calcula con las dos.

export interface Form {
  slug: string;
  name: string;
  /** Forma salvaje, que combina las dos fichas, o un conjuro como Polymorph, que reemplaza casi todo. */
  kind: 'wild' | 'spell';
  /** La vida temporal es la de la bestia: al quedar en 0 termina la forma, y al volver se pierde la que sobre. */
  bound: boolean;
  armorClass: number;
  /** La CA con la que peleaba antes, si no era la de la ficha. */
  armorBefore: number | null;
  speed: Monster['speed'];
  scores: Partial<AbilityScores>;
  saves: Record<AbilityKey, number>;
  /** Con el nombre del catálogo: «sleight_of_hand». Solo las que figuran en la ficha de la bestia. */
  skills: Record<string, number>;
  initiative: number;
}

const ABILITIES: AbilityKey[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const SPEEDS = ['walk', 'fly', 'swim', 'climb', 'burrow'] as const;
const int = (value: unknown, min: number, max: number): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null);
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
/** Lee la forma guardada en la ficha. Es texto que se puede haber editado a mano: lo que no sirve se descarta. */
export function readForm(value: any): Form | null {
  if (!value || typeof value !== 'object' || !text(value.slug, 200) || !text(value.name, 100)) return null;
  const numbers = (source: any, keys: readonly string[], min: number, max: number) => Object.fromEntries(keys.flatMap((key) => (int(source?.[key], min, max) === null ? [] : [[key, source[key]]])));
  const scores = numbers(value.scores, ABILITIES, 1, 30) as Partial<AbilityScores>;
  const saves = numbers(value.saves, ABILITIES, -20, 40);
  return {
    slug: text(value.slug, 200), name: text(value.name, 100), kind: value.kind === 'spell' ? 'spell' : 'wild', bound: value.bound === true,
    armorClass: int(value.armorClass, 1, 99) ?? 10, armorBefore: int(value.armorBefore, 1, 99), speed: numbers(value.speed, SPEEDS, 0, 999), scores,
    saves: Object.fromEntries(ABILITIES.map((key) => [key, saves[key] ?? getAbilityModifier(scores[key] ?? 10)])) as Record<AbilityKey, number>,
    skills: numbers(value.skills, Object.keys(value.skills || {}).filter((key) => /^[a-z_]{3,30}$/.test(key)).slice(0, 20), -20, 40) as Record<string, number>,
    initiative: int(value.initiative, -30, 30) ?? 0
  };
}

export interface FormLimits {
  level: number;
  edition: '2014' | '2024';
  moon: boolean;
  /** Desafío máximo, como número: 0,25 es «1/4». */
  challenge: number;
  fly: boolean;
  swim: boolean;
  /** Cuántas formas conoce. En 2014 no hay lista: alcanza con haber visto la bestia. */
  known: number;
}
/** Qué formas puede tomar por su nivel de druida, o nada si todavía no puede. */
export function wildShapeLimits(sheet: Sheet): FormLimits | null {
  const druid = classLevels(sheet).find((entry) => entry.id === 'druid');
  if (!druid || druid.level < 2) return null;
  const { level, edition } = druid;
  const modern = edition === '2024';
  const moon = /moon|luna/i.test(druid.subclass.name) && level >= (modern ? 3 : 2);
  const table = level >= 8 ? 1 : level >= 4 ? 0.5 : 0.25;
  const challenge = !moon ? table : modern ? Math.max(1, Math.floor(level / 3)) : level >= 6 ? Math.floor(level / 3) : 1;
  return { level, edition, moon, challenge, fly: level >= 8, swim: modern || level >= 4, known: modern ? (level >= 8 ? 8 : level >= 4 ? 6 : 4) : 0 };
}
export const challengeNumber = (value = '') => ({ '1/8': 0.125, '1/4': 0.25, '1/2': 0.5 } as Record<string, number>)[value] ?? (Number(value) || 0);
export const challengeText = (value: number) => ({ 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' } as Record<number, string>)[value] ?? String(value);
/** Lo que esa bestia tiene de más para su nivel. Se avisa y no se impide: el DM puede permitirla. */
export function beyondLimits(monster: Pick<Monster, 'challenge_rating' | 'speed'>, limits: FormLimits): string[] {
  return [
    challengeNumber(monster.challenge_rating) > limits.challenge && `es de desafío ${monster.challenge_rating} y su máximo es ${challengeText(limits.challenge)}`,
    !limits.fly && !!monster.speed?.fly && 'vuela, y eso recién se puede desde el nivel 8',
    !limits.swim && !!monster.speed?.swim && 'nada, y eso recién se puede desde el nivel 4'
  ].filter((entry): entry is string => !!entry);
}

/** La vida temporal que da la forma. En 2014, y con un conjuro, es la vida de la bestia. */
export function formHp(monster: Pick<Monster, 'hit_points'>, kind: Form['kind'], limits: FormLimits | null): { amount: number; bound: boolean } {
  if (kind === 'spell' || !limits || limits.edition === '2014') return { amount: monster.hit_points, bound: true };
  return { amount: limits.level * (limits.moon ? 3 : 1), bound: false };
}
export function makeForm(character: Character, monster: Monster, kind: Form['kind']): Form {
  const limits = wildShapeLimits(character);
  const spell = kind === 'spell';
  const save = (key: AbilityKey) => { const bonus = monster[`${key}_save` as keyof Monster]; return typeof bonus === 'number' ? bonus : getAbilityModifier(monster[key]); };
  const armor = !spell && limits?.moon && limits.edition === '2024' ? 13 + getAbilityModifier(character.abilityScores.wisdom) : 0;
  return readForm({
    slug: monster.slug, name: monster.name, kind, bound: formHp(monster, kind, limits).bound, armorClass: Math.max(monster.armor_class, armor), armorBefore: null, speed: monster.speed,
    scores: Object.fromEntries(ABILITIES.filter((key) => spell || ['strength', 'dexterity', 'constitution'].includes(key)).map((key) => [key, monster[key]])),
    saves: Object.fromEntries(ABILITIES.map((key) => [key, save(key)])), skills: monster.skills || {}, initiative: monster.initiative_bonus ?? getAbilityModifier(monster.dexterity)
  })!;
}
/** Por qué ya no puede seguir en esa forma, o nada si puede. */
export function formOver(character: Character): string {
  const form = character.build?.form;
  if (!form) return '';
  if (character.rules.lifeState !== 'alive') return 'quedó sin vida';
  if (form.bound && !character.temporaryHp) return 'se terminó su vida temporal';
  if (form.kind === 'wild' && isIncapacitated(character)) return 'quedó incapacitado';
  return '';
}
/** Qué puede lanzar mientras dura la forma. */
export function castingNote(character: Character): string {
  const limits = character.build?.form?.kind === 'wild' ? wildShapeLimits(character) : null;
  if (limits && limits.level >= 18) return `Puede lanzar hechizos, salvo los que llevan un componente material${limits.edition === '2024' ? ' con precio o que se gasta' : ''}.`;
  if (limits?.moon && limits.edition === '2024') return 'Solo puede lanzar los conjuros de su círculo, y mantiene la concentración.';
  return 'No puede lanzar hechizos, pero mantiene la concentración.';
}
/** El contador de «Forma salvaje», si lo lleva en la app. */
export function wildShapePool(character: Character, pools: ResourcePool[]): ResourcePool | undefined {
  const rule = suggestedPools(character).find((entry) => entry.key === 'druid:wildshape');
  return rule && pools.find((pool) => matchesPool(pool, rule));
}

// ----- La ficha con la forma puesta -----

const formOf = (character: Character) => character.build?.form ?? null;
export const scoresOf = (character: Character): AbilityScores => ({ ...character.abilityScores, ...formOf(character)?.scores });
export const armorOf = (character: Character): number => formOf(character)?.armorClass ?? character.armorClass;
/** Sin velocidad de caminar en su ficha, la bestia solo se mueve de otra manera. */
export const speedOf = (character: Character): number => { const form = formOf(character); return form ? form.speed.walk ?? 0 : character.speed; };
/** Un bono con la forma puesta: con Forma salvaje vale el mejor de los dos; con un conjuro, el de la bestia. */
export function bestBonus(form: Form | null | undefined, own: number, beast: number | undefined, plain: number): number {
  if (!form) return own;
  return form.kind === 'spell' ? beast ?? plain : Math.max(own, beast ?? -Infinity);
}
