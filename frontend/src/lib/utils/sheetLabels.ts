import type { AbilityKey, Character, Skill } from '$lib/types';
import { getAbilityModifier, getProficiencyBonus } from '$lib/types';
import { skillBonus } from '$lib/rules/2024';
import { jackOfAllTrades } from '$lib/rules/classes';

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
  return skillBonus(character.abilityScores[skill.ability], skill, getProficiencyBonus(character.level),
    jackOfAllTrades(character), character.rules.exhaustion);
}
export function saveTotal(character: Character, ability: AbilityKey): number {
  return getAbilityModifier(character.abilityScores[ability]) +
    (character.savingThrows[ability] ? getProficiencyBonus(character.level) : 0) - 2 * character.rules.exhaustion;
}
export function abilityTotal(character: Character, ability: AbilityKey): number {
  return getAbilityModifier(character.abilityScores[ability]) - 2 * character.rules.exhaustion;
}
export function initiativeTotal(character: Character): number {
  return character.initiative - 2 * character.rules.exhaustion;
}
