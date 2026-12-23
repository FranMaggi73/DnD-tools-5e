import { describe, expect, test } from 'vitest';
import { normalizeRules } from '../frontend/src/lib/rules/2024';
import { normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';
import { passiveScore, spellDifficulties } from '../frontend/src/lib/utils/sheetLabels';

const hero = (changes: Partial<Character> = {}) => {
  const form = createEmptyCharacterForm();
  return { ...form, class: 'Rogue', level: 5, conditions: [], rules: normalizeRules({ currentHp: 10 }), abilityScores: { ...form.abilityScores, wisdom: 14, intelligence: 16, charisma: 18 },
    skills: form.skills.map((skill) => (skill.name === 'Perception' ? { ...skill, proficient: true, expertise: true } : skill)), ...changes } as unknown as Character;
};
describe('Resumen del grupo', () => {
  test('la pasiva suma la habilidad, y la desventaja le resta 5', () => {
    expect(['Perception', 'Insight', 'Investigation'].map((name) => passiveScore(hero(), name))).toEqual([18, 12, 13]);
    expect(passiveScore(hero({ conditions: ['Poisoned'] }), 'Perception')).toBe(13);
    expect(passiveScore(hero({ rules: { ...normalizeRules({ currentHp: 10 }), exhaustion: 2 } }), 'Perception')).toBe(14);
    expect(passiveScore(hero({ rules: { ...normalizeRules({ currentHp: 0 }), lifeState: 'unconscious' } }), 'Perception')).toBeNull();
  });
  test('la CD de los conjuros sale de cada clase que los lanza', () => {
    expect(spellDifficulties(hero({ class: 'Fighter' }))).toEqual([]);
    const ref = (name: string) => ({ key: `srd-2024_${name.toLowerCase()}`, name });
    const build = normalizeBuild({ class: ref('Wizard'), hitDie: 6, castingAbility: 'intelligence', extraClasses: [{ class: ref('Bard'), level: 2, hitDie: 8, castingAbility: 'charisma' }] });
    expect(spellDifficulties(hero({ class: 'Wizard / Bard', build }))).toEqual([{ name: 'Wizard', dc: 14 }, { name: 'Bard', dc: 15 }]);
  });
});
