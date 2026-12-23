import type { AbilityKey, Character, Skill } from '$lib/types';
import { getAbilityModifier, getProficiencyBonus } from '$lib/types';
import { skillBonus } from '$lib/rules/2024';
import { casters, jackOfAllTrades } from '$lib/rules/classes';
import { bestBonus, scoresOf } from '$lib/rules/forms';

export const ABILITY_KEYS: AbilityKey[] = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
export const ABILITY_SHORT: Record<AbilityKey, string> = {
  strength: 'FUE', dexterity: 'DES', constitution: 'CON', intelligence: 'INT', wisdom: 'SAB', charisma: 'CAR'
};
export const ABILITY_NAMES: Record<AbilityKey, string> = {
  strength: 'Fuerza', dexterity: 'Destreza', constitution: 'Constitución', intelligence: 'Inteligencia', wisdom: 'Sabiduría', charisma: 'Carisma'
};
export const SKILL_LABELS: Record<string, string> = {
  Acrobatics: 'Acrobacias', 'Animal Handling': 'Trato con Animales', Arcana: 'Arcano', Athletics: 'Atletismo',
  Deception: 'Engaño', History: 'Historia', Insight: 'Perspicacia', Intimidation: 'Intimidación',
  Investigation: 'Investigación', Medicine: 'Medicina', Nature: 'Naturaleza', Perception: 'Percepción',
  Performance: 'Interpretación', Persuasion: 'Persuasión', Religion: 'Religión', 'Sleight of Hand': 'Juego de Manos',
  Stealth: 'Sigilo', Survival: 'Supervivencia'
};
export const skillLabel = (name: string) => SKILL_LABELS[name] || name;

/** Traduce los nombres de habilidades dentro de un texto del catálogo, que viene en inglés. */
export function translateSkills(text: string): string {
  return Object.entries(SKILL_LABELS)
    .reduce((result, [name, label]) => result.replace(new RegExp(`\\b${name}\\b`, 'gi'), label), text)
    .replace(/\*\*/g, '')
    .replace(/\bChoose any\b/gi, 'Elegí')
    .replace(/\bChoose\b/gi, 'Elegí')
    .replace(/, or /g, ' o ')
    .replace(/ skills?\b/gi, ' habilidades')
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
/** La CD de los conjuros por cada clase que los lanza. Si dos dan lo mismo, va una sola vez. */
export function spellDifficulties(character: Character): { name: string; dc: number }[] {
  const all = casters(character).flatMap(({ name, castingAbility }) => (castingAbility === 'none' ? [] :
    [{ name, dc: 8 + getProficiencyBonus(character.level) + getAbilityModifier(character.abilityScores[castingAbility]) }]));
  return all.filter((entry, index) => all.findIndex((other) => other.dc === entry.dc) === index);
}
