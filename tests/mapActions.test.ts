import { describe, expect, test } from 'vitest';
import { besideToken, covers, newArea } from '../frontend/src/lib/mesa/measure';
import { applyHealthAction, normalizeRules } from '../frontend/src/lib/rules/2024';
import { areaOf, attackHits, creatureAction, spellAction, takes, weaponAction } from '../frontend/src/lib/rules/mapActions';
import type { Attack } from '../frontend/src/lib/rules/attacks';

// Lo que la app entiende de un ataque, un conjuro o la acción de una criatura. Ante la duda, queda vacío.

const power = { dc: 14, bonus: 6 };
const spell = (more: object) => ({ slug: 'x', name: 'X', desc: '', higherLevel: '', level: 3, range: '150 feet', ...more });
const FIREBALL = spell({ desc: 'A bright streak flashes from you to a point you choose within range and then blossoms with a low roar into a fiery explosion. Each creature in a 20-foot-radius Sphere centered on that point makes a Dexterity saving throw, taking 8d6 Fire damage on a failed save or half as much damage on a successful one.', higherLevel: 'The damage increases by 1d6 for each spell slot level above 3.' });

describe('Lo que dice un conjuro', () => {
  test('a clear area spell brings its shape, save, damage and what a success takes', () => {
    expect(spellAction(FIREBALL, 'Bola de fuego', power, 5)).toMatchObject({ bonus: null, save: { ability: 'dexterity', dc: 14 }, onSave: 'half', range: 150, damage: [{ dice: '8d6', bonus: 0, type: 'fire' }], area: { shape: 'circle', size: 20, self: false } });
    expect(spellAction(FIREBALL, '', power, 5, 5).damage[0].dice).toBe('10d6');
  });
  test('with two damage types, or growth it cannot read, the damage is left empty', () => {
    expect(spellAction(spell({ desc: 'takes 4d6 Fire damage and 4d6 Radiant damage' }), '', power, 5).damage).toEqual([]);
    expect(spellAction({ ...FIREBALL, higherLevel: 'The damage gets worse in strange ways.' }, '', power, 5, 5).damage).toEqual([]);
  });
  test('two different areas are ambiguous; the same one twice is not', () => {
    expect(areaOf('a 20-foot-radius sphere. Later, a 40-foot-radius sphere.')).toBeNull();
    expect(areaOf('a 20-foot-radius sphere. In the 20-foot-radius sphere')).toMatchObject({ shape: 'circle', size: 20 });
    expect(areaOf('a 60-foot cone')).toEqual({ shape: 'cone', size: 60, width: 5, self: true });
    expect(areaOf('a line 100 feet long and 5 feet wide')).toMatchObject({ shape: 'line', size: 100, width: 5 });
    expect(areaOf('a wall of stone')).toBeNull();
  });
  test('without a casting ability nothing is rolled for the player', () => { expect(spellAction(FIREBALL, '', null, 5).save).toBeNull(); });
});
describe('Lo que dice una criatura', () => {
  test('old and new wording, with two damage types', () => {
    expect(creatureAction({ name: 'Bite', desc: 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 7 (2d4 + 2) piercing damage plus 3 (1d6) cold damage.' })).toMatchObject({ bonus: 4, range: 5, damage: [{ dice: '2d4', bonus: 2, type: 'piercing' }, { dice: '1d6', bonus: 0, type: 'cold' }] });
    expect(creatureAction({ name: 'Javelin', desc: 'Ranged Attack Roll: +6, range 30/120 ft. 11 (2d6 + 4) Piercing damage.' })).toMatchObject({ bonus: 6, range: 30, long: 120, damage: [{ dice: '2d6', bonus: 4, type: 'piercing' }] });
  });
  test('a breath asks for a save, and a trait without rolls is only read', () => {
    expect(creatureAction({ name: 'Fire Breath', desc: 'Dexterity Saving Throw: DC 21, each creature in a 60-foot Cone. Failure: 59 (17d6) Fire damage. Success: Half damage.' })).toMatchObject({ save: { ability: 'dexterity', dc: 21 }, onSave: 'half', area: { shape: 'cone', size: 60 }, damage: [{ dice: '17d6', type: 'fire' }] });
    expect(creatureAction({ name: 'Multiattack', desc: 'The wolf makes two attacks.' })).toBeNull();
  });
});
test('a weapon reaches as far as it can be thrown', () => {
  const dagger = { id: 'd', name: 'Dagger', ability: 'dexterity', toHit: 5, trained: true, damage: { dice: '1d4', bonus: 3 }, type: 'piercing', ranged: false, thrown: true, reach: false, range: { normal: 20, max: 60 } } as Attack;
  expect(weaponAction(dagger, 'Daga')).toMatchObject({ bonus: 5, range: 20, long: 60 });
  expect(weaponAction({ ...dagger, thrown: false, range: undefined, reach: true }, '')).toMatchObject({ range: 10 });
});
test('a natural 20 hits and a 1 misses, whatever the armor class', () => {
  expect([attackHits(12, 20, 30), attackHits(30, 1, 5), attackHits(13, 10, 13), attackHits(12, 10, 13), attackHits(13, null, 13)]).toEqual([true, false, true, false, true]);
});
describe('Lo que recibe de verdad', () => {
  const rules = { ...normalizeRules({}), resistances: ['fire'], vulnerabilities: ['cold', 'fire'], immunities: ['poison'] } as any;
  test('each damage type is counted apart', () => {
    expect(takes({ conditions: [], rules }, [[11, 'fire'], [5, 'cold'], [9, 'poison'], [7, 'slashing'], [3, '']]).map(({ final, why }) => [final, why])).toEqual([[10, 'both'], [10, 'vulnerable'], [0, 'immune'], [7, ''], [3, '']]);
    expect(takes({ conditions: ['Petrified'], rules }, [[7, 'slashing']])[0]).toMatchObject({ final: 3, why: 'resists' });
  });
  test('it gives the same number the app applies when the damage is written by hand', () => {
    const state = { maxHp: 100, currentHp: 100, temporaryHp: 0, conditions: [], deathSaves: { successes: 0, failures: 0 }, rules } as any;
    for (const type of ['fire', 'cold', 'poison', 'slashing'] as const) for (const amount of [1, 7, 20]) {
      const [{ final }] = takes(state, [[amount, type]]);
      expect(applyHealthAction(state, { type: 'damage', amount, damageType: type }).currentHp).toBe(100 - final);
      expect(applyHealthAction(state, { type: 'damage', amount: final, damageType: type, final: true }).currentHp).toBe(100 - final);
    }
  });
});
test('a cone from a token starts at its edge, and does not reach it', () => {
  const grid = { size: 50, x: 0, y: 0, feet: 5 };
  for (const size of ['medium', 'large'] as const) for (let angle = 0; angle < 360; angle += 45) {
    const token = { x: size === 'large' ? 5 : 4.5, y: size === 'large' ? 5 : 4.5, size };
    const area = newArea(besideToken(token, angle), { shape: 'cone', size: 30, angle }), half = size === 'large' ? 0.5 : 0;
    for (const dx of [-half, half]) for (const dy of [-half, half]) expect(covers(area, grid, token.x + dx, token.y + dy), `${size} ${angle}`).toBe(false);
  }
});
