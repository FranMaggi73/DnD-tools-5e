import { m } from '$lib/i18n';
import { live } from '$lib/i18n/live';
import type { AbilityKey, AbilityScores, Character, Skill } from '$lib/types';
import { getAbilityModifier, getProficiencyBonus } from '$lib/types';
import { skillBonus } from '$lib/rules/2024';
import { casters, jackOfAllTrades, type Sheet } from '$lib/rules/classes';
import { bestBonus, scoresOf } from '$lib/rules/forms';

export const ABILITY_KEYS: AbilityKey[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
export const ABILITY_SHORT: Record<AbilityKey, string> = live(() => m.rules.abilitiesShort);
export const ABILITY_NAMES: Record<AbilityKey, string> = live(() => m.rules.abilities);
export const SKILL_LABELS: Record<string, string> = live(() => m.rules.skills);
export const skillLabel = (name: string) => SKILL_LABELS[name] || name;

/** Traduce los nombres de habilidades dentro de un texto del catálogo, que viene en inglés. */
export function translateSkills(text: string): string {
  const words = m.rules.skillText;
  return Object.entries(SKILL_LABELS)
    .reduce((result, [name, label]) => result.replace(new RegExp(`\\b${name}\\b`, 'gi'), label), text)
    .replace(/\*\*/g, '')
    .replace(/\bChoose any\b/gi, words.chooseAny)
    .replace(/\bChoose\b(?! any\b)/gi, words.choose)
    .replace(/, or /g, words.or)
    .replace(/ skills?\b/gi, words.skills)
    .replace(/\(see .*?\)/gi, '')
    .trim();
}

// Bonos de la ficha. Son los mismos para mostrar y para tirar, así nunca difieren.
export function skillTotal(character: Character, skill: Skill): number {
  const score = scoresOf(character)[skill.ability];
  const own = skillBonus(score, skill, getProficiencyBonus(character.level), jackOfAllTrades(character));
  const form = character.build?.form;
  return bestBonus(form, own, form?.skills[skill.name.toLowerCase().replace(/ /g, '_')], getAbilityModifier(score)) - 2 * character.rules.exhaustion;
}
export function saveTotal(character: Character, ability: AbilityKey): number {
  const plain = getAbilityModifier(scoresOf(character)[ability]);
  const own = plain + (character.savingThrows[ability] ? getProficiencyBonus(character.level) : 0);
  const form = character.build?.form;
  return bestBonus(form, own, form?.saves[ability], plain) - 2 * character.rules.exhaustion;
}
export function abilityTotal(character: Character, ability: AbilityKey): number {
  return getAbilityModifier(scoresOf(character)[ability]) - 2 * character.rules.exhaustion;
}
export function initiativeTotal(character: Character): number {
  const form = character.build?.form;
  // Con Forma salvaje conserva lo que suma aparte de la Destreza, que pasa a ser la de la bestia.
  const beyond = character.initiative - getAbilityModifier(character.abilityScores.dexterity);
  const own = character.initiative + (form ? getAbilityModifier(scoresOf(character).dexterity) - getAbilityModifier(character.abilityScores.dexterity) : 0);
  return (form?.kind === 'spell' ? form.initiative : form ? Math.max(own, form.initiative + Math.max(0, beyond)) : own) - 2 * character.rules.exhaustion;
}
/** Lo que nota sin tirar. La desventaja en las pruebas le resta 5; si está inconsciente, no hay valor. */
export function passiveScore(character: Character, name: string): number | null {
  if (character.rules.lifeState !== 'alive') return null;
  const skill = character.skills.find((entry) => entry.name === name);
  return 10 + (skill ? skillTotal(character, skill) : 0) - (character.conditions.includes('Poisoned') ? 5 : 0);
}
/** La CD y el ataque de los conjuros por cada clase que los lanza. */
export function spellPowers(sheet: Sheet & { abilityScores: AbilityScores }): { key: string; name: string; dc: number; bonus: number }[] {
  return casters(sheet).flatMap(({ key, name, castingAbility }) => {
    if (castingAbility === 'none') return [];
    const bonus = getProficiencyBonus(sheet.level) + getAbilityModifier(sheet.abilityScores[castingAbility]);
    return [{ key, name, dc: 8 + bonus, bonus }];
  });
}
/**
 * Con qué lanza un conjuro: la clase por la que lo aprendió o, si no lo dice, la única posible. Si dos clases dan
 * números distintos no se sabe cuál va. El agotamiento resta al ataque, como en toda prueba de d20.
 */
export function spellAttack(character: Character, from = ''): { dc: number; bonus: number } | null {
  const powers = spellPowers(character);
  const power = powers.find(({ key }) => !!from && key === from) || (powers.every(({ dc }) => dc === powers[0].dc) ? powers[0] : undefined);
  return power ? { dc: power.dc, bonus: power.bonus - 2 * character.rules.exhaustion } : null;
}
/** Las CD distintas. Si dos clases dan lo mismo, va una sola vez. */
export function spellDifficulties(character: Character): { name: string; dc: number }[] {
  const all = spellPowers(character).map(({ name, dc }) => ({ name, dc }));
  return all.filter((entry, index) => all.findIndex((other) => other.dc === entry.dc) === index);
}
