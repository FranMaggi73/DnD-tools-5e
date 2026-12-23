import type { Character, Combatant } from '$lib/types';

export function isLinkedCharacter(combatant: Combatant, character: Character): boolean {
  if (combatant.characterId !== character.id) return false;
  const identity = character.instanceId || character.createdAt;
  return combatant.characterInstanceId ? combatant.characterInstanceId === identity :
    new Date(character.createdAt).getTime() <= new Date(combatant.createdAt).getTime();
}
export function characterInCombat(character: Character, combatant: Combatant): Character {
  const { build } = character;
  // Con una forma puesta, la CA que vale también es la del combate.
  return { ...character, ...(build?.form ? { build: { ...build, form: { ...build.form, armorClass: combatant.armorClass } } } : {}), currentHp: combatant.currentHp, maxHp: combatant.maxHp, armorClass: combatant.armorClass,
    temporaryHp: combatant.temporaryHp, deathSaves: combatant.deathSaves, conditions: combatant.conditions, rules: combatant.rules };
}
