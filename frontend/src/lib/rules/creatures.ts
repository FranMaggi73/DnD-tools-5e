import { m } from '$lib/i18n';
import { live } from '$lib/i18n/live';
import { DND_SKILLS, type AbilityKey, type Monster, type MonsterAction } from '$lib/types';
import type { DamageType } from './2024';
import { actionText, challenge } from './monsters';

// Las criaturas que inventa el DM. Usan la misma ficha que las del catálogo, así todo lo demás no nota la diferencia.

const OWN = 'own_';
export const ownSlug = (id: string) => `${OWN}${id}`;
export const isOwn = (slug = '') => slug.startsWith(OWN);
export const ownId = (slug: string) => slug.slice(OWN.length);
export const CREATURE_SIZES: Record<string, string> = live(() => m.rules.creatures.sizes);
export const CREATURE_TYPES: Record<string, string> = live(() => m.rules.creatures.types);
export const SPEEDS = live(() => m.rules.creatures.speeds);
export const ACTION_LISTS = live(() => m.rules.creatures.actionLists);
export type ActionList = keyof typeof ACTION_LISTS;
const ABILITIES: AbilityKey[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
/** El catálogo nombra las habilidades en minúscula y con guion bajo: «sleight_of_hand». */
export const skillKey = (name: string) => name.toLowerCase().replace(/ /g, '_');
const SKILL_KEYS = DND_SKILLS.map(({ name }) => skillKey(name));
/** Con más que esto no entra en una sola ficha guardada. */
export const CREATURE_MAX = 60000;

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const whole = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
const optional = (value: unknown, min: number, max: number) => (typeof value === 'number' && Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : null);
const actions = (value: unknown): MonsterAction[] =>
  (Array.isArray(value) ? value.slice(0, 40) : []).flatMap((entry) => {
    const name = text(entry?.name, 100);
    const desc = text(actionText(entry ?? {}), 5000);
    return name || desc ? [{ name: name || m.rules.creatures.unnamed, desc }] : [];
  });

/** Deja solo lo que una ficha puede tener. Sirve para guardar, para leer y para cargar una copia. */
export function creatureSheet(value: any): Monster {
  const name = text(value?.name, 100);
  if (!name) throw new Error(m.rules.creatures.nameRequired);
  const speed = Object.fromEntries(Object.keys(SPEEDS).flatMap((key) => (optional(value.speed?.[key], 0, 999) ? [[key, optional(value.speed[key], 0, 999)]] : [])));
  const initiative = optional(value.initiative_bonus, -30, 30);
  return {
    slug: '', name, document__title: m.rules.creatures.ownSource,
    size: value.size in CREATURE_SIZES ? value.size : 'Medium', type: text(value.type, 60) || 'Humanoid', subtype: text(value.subtype, 60), alignment: text(value.alignment, 60),
    armor_class: whole(value.armor_class, 1, 99, 10), armor_desc: text(value.armor_desc, 100), hit_points: whole(value.hit_points, 1, 9999, 1), hit_dice: text(value.hit_dice, 40),
    challenge_rating: challenge(value.challenge_rating),
    ...(Object.fromEntries(ABILITIES.map((key) => [key, whole(value[key], 1, 30, 10)])) as Record<AbilityKey, number>),
    ...Object.fromEntries(ABILITIES.map((key) => [`${key}_save`, optional(value[`${key}_save`], -20, 40)])),
    ...(initiative === null ? {} : { initiative_bonus: initiative }), speed,
    skills: Object.fromEntries(SKILL_KEYS.flatMap((key) => (optional(value.skills?.[key], -20, 40) === null ? [] : [[key, optional(value.skills[key], -20, 40)!]]))),
    damage_vulnerabilities: text(value.damage_vulnerabilities, 500), damage_resistances: text(value.damage_resistances, 500), damage_immunities: text(value.damage_immunities, 500),
    condition_immunities: text(value.condition_immunities, 500), senses: text(value.senses, 500), languages: text(value.languages, 500),
    ...(Object.fromEntries(Object.keys(ACTION_LISTS).map((key) => [key, actions(value[key])])) as Record<ActionList, MonsterAction[]>),
    legendary_desc: text(value.legendary_desc, 2000), desc: text(value.desc, 8000)
  };
}
export function readCreature(id: string, json: string): Monster {
  return { ...creatureSheet(JSON.parse(json)), slug: ownSlug(id) };
}
export function encodeCreature(value: unknown): { name: string; creatureJson: string } {
  const { slug, document__title, ...sheet } = creatureSheet(value);
  const creatureJson = JSON.stringify(sheet);
  if (creatureJson.length > CREATURE_MAX) throw new Error(m.rules.creatures.tooLong);
  return { name: sheet.name, creatureJson };
}

export interface AttackDraft { ranged: boolean; bonus: number | null; reach: string; damage: string; type: DamageType }
/** El texto de un ataque, escrito como lo entiende la app: el bono y los dados se tiran con un toque. */
export function attackText({ ranged, bonus, reach, damage, type }: AttackDraft): string {
  const sign = (value: number) => (value < 0 ? `−${-value}` : `+${value}`);
  const texts = m.rules.creatures;
  return (ranged ? texts.rangedAttack : texts.meleeAttack)(sign(bonus ?? 0), reach.trim() || (ranged ? '80/320' : '5'), damage.replace(/\s+/g, '') || '1', texts.attackDamage[type]);
}
