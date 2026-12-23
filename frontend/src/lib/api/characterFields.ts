import { encodeBuild } from '$lib/rules/characterBuilder';
import { classLevels, classTitle } from '$lib/rules/classes';
import { initiativeModifier } from '$lib/rules/2024';
import { createEmptyCharacterForm, getProficiencyBonus, type CharacterForm } from '$lib/types';

/** Los campos de la ficha tal como se guardan, a partir del formulario o de una copia. */
export function characterFields(data: Partial<CharacterForm>) {
  const defaults = createEmptyCharacterForm();
  const level = data.level || 1;
  return {
    name: data.name?.trim() || '', class: classTitle(classLevels({ class: data.class?.trim() || '', level, build: data.build })), level,
    maxHp: data.maxHp ?? 10, armorClass: data.armorClass ?? 10, initiative: data.initiativeBonus !== undefined ? initiativeModifier(data.abilityScores || defaults.abilityScores, data.initiativeBonus) : data.initiative ?? 0,
    speed: data.speed ?? 30, abilityScores: data.abilityScores || defaults.abilityScores,
    savingThrows: data.savingThrows || defaults.savingThrows, skills: data.skills || defaults.skills,
    ...(data.build ? {buildJson:encodeBuild(data.build)} : {}),
    proficiencyBonus: getProficiencyBonus(level)
  };
}
