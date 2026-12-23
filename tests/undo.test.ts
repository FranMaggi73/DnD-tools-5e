import { describe, expect, test } from 'vitest';
import { applyHealthAction, creatureFalls, normalizeRules, type HealthAction } from '../frontend/src/lib/rules/2024';
import { BUDGETS, CHALLENGE_XP, rateEncounter } from '../frontend/src/lib/rules/encounters';
import { challenge, monsterLegendary } from '../frontend/src/lib/rules/monsters';
import { creatureSpec, publicCombatant } from '../frontend/src/lib/rules/tablePlay';
import { changeOf, pushUndo, readUndo, revert } from '../frontend/src/lib/rules/undo';
import type { Combatant } from '../frontend/src/lib/types';

function fighter(patch: Partial<Combatant> = {}): Combatant {
  return { id: 'e_lyra', encounterId: 'e', type: 'character', characterId: 'lyra', name: 'Lyra', initiative: 10, maxHp: 20, currentHp: 20, armorClass: 14, conditions: [],
    isNpc: false, createdAt: '', deathSaves: { successes: 0, failures: 0 }, temporaryHp: 0, rules: normalizeRules({ currentHp: 20, maxHp: 20 }), ...patch } as Combatant;
}
const act = (state: Combatant, ...actions: HealthAction[]) => actions.reduce((current, action) => {
  const next = applyHealthAction(current, action);
  return { ...current, ...(current.type === 'creature' ? creatureFalls(current, next) : next) };
}, state);
const back = (before: Combatant, after: Combatant, now = after) => { const change = changeOf(before, after); return change && revert(now, JSON.parse(JSON.stringify(change))); };

describe('Deshacer un paso', () => {
  test('damage, healing and death go back exactly as they were', () => {
    const hurt = act(fighter({ temporaryHp: 3 }), { type: 'concentration', name: 'Bless' });
    for (const actions of [[{ type: 'damage', amount: 12 }], [{ type: 'damage', amount: 30 }], [{ type: 'heal', amount: 2 }, { type: 'exhaustion', level: 3 }], [{ type: 'damage', amount: 99 }]] as HealthAction[][]) {
      const after = act(hurt, ...actions);
      expect(back(hurt, after), JSON.stringify(actions)).toEqual({ ...hurt, reactionUsed: false, legendaryUsed: 0 });
    }
    const goblin = fighter({ id: 'g', type: 'creature', characterId: '', name: 'Goblin' });
    const dead = act(goblin, { type: 'damage', amount: 20 });
    expect(dead.rules.lifeState).toBe('dead'); expect(back(goblin, dead)).toMatchObject({ currentHp: 20, rules: { lifeState: 'alive' } });
  });
  test('a step that changed nothing is not worth undoing', () => {
    expect(changeOf(fighter(), act(fighter(), { type: 'heal', amount: 5 }))).toBeNull();
    expect(pushUndo('[]', { id: 'a', label: 'curar', fighters: [null] })).toBe('[]');
  });
  test('it refuses when what it would change has moved since', () => {
    const before = fighter(); const after = act(before, { type: 'damage', amount: 5 });
    expect(back(before, after, act(after, { type: 'damage', amount: 1 }))).toBeNull();
    // Lo que cambió en otra parte no estorba, y se conserva.
    expect(back(before, after, { ...act(after, { type: 'inspiration', value: true }), armorClass: 18 })).toMatchObject({ currentHp: 20, armorClass: 18, rules: { heroicInspiration: true } });
  });
  test('a concentration save rolled because of the undone hit does not count', () => {
    const before = act(fighter(), { type: 'concentration', name: 'Bless' }); const after = act(before, { type: 'damage', amount: 5 });
    for (const success of [true, false]) {
      expect(back(before, after, act(after, { type: 'concentrationResult', success }))).toMatchObject({ currentHp: 20, rules: { concentration: 'Bless', concentrationSaveDC: null } });
    }
    // Si mientras tanto empezó otro hechizo, ya no se puede volver.
    expect(back(before, after, act(after, { type: 'concentrationResult', success: true }, { type: 'concentration', name: 'Hex' }))).toBeNull();
  });
  test('a death save rolled after the undone fall is wiped by the life that returns', () => {
    const before = fighter(); const after = act(before, { type: 'damage', amount: 20 });
    expect(back(before, after, act(after, { type: 'deathSave', roll: 12 }))).toMatchObject({ currentHp: 20, rules: { lifeState: 'alive' } });
  });
  test('it keeps the last ten steps, joins the parts of one and survives a broken text', () => {
    const change = changeOf(fighter(), act(fighter(), { type: 'damage', amount: 5 }))!;
    let json = '[]'; for (let i = 0; i < 14; i++) json = pushUndo(json, { id: String(i), label: `paso ${i}`, fighters: [change] });
    expect(readUndo(json).map((step) => step.id)).toEqual(['4', '5', '6', '7', '8', '9', '10', '11', '12', '13']);
    json = pushUndo(json, { id: '13', label: 'paso 13', fighters: [{ ...change, id: 'otro' }] });
    expect(readUndo(json)).toHaveLength(10); expect(readUndo(json).at(-1)!.fighters).toHaveLength(2);
    expect(readUndo('{')).toEqual([]); expect(readUndo('{"a":1}')).toEqual([]); expect(readUndo(undefined)).toEqual([]);
    const heavy = { ...change, fields: { conditions: ['x'.repeat(9000), 'y'] as [unknown, unknown] } };
    for (let i = 20; i < 30; i++) json = pushUndo(json, { id: String(i), label: 'grande', fighters: [heavy] });
    expect(json.length).toBeLessThanOrEqual(60000); expect(readUndo(json).at(-1)!.id).toBe('29');
  });
});

describe('Dificultad del encuentro', () => {
  test('the budget is the sum of the party and the label is the highest one reached', () => {
    const party = [3, 3, 3, 3];
    expect(rateEncounter(party, []).budget).toEqual([600, 900, 1600]);
    const rate = (...crs: string[]) => rateEncounter(party, crs.map((cr) => ({ name: 'x', cr }))).difficulty;
    expect([rate('2'), rate('3'), rate('4'), rate('5'), rate('10')]).toEqual(['trivial', 'low', 'moderate', 'high', 'high']);
    expect(rateEncounter([1, 5], [{ name: 'Goblin', cr: '1/4' }, { name: 'Ogro', cr: '2' }])).toEqual({ xp: 500, budget: [550, 825, 1200], difficulty: 'trivial', unknown: [] });
  });
  test('a creature without challenge is named instead of silently ignored', () => {
    expect(rateEncounter([5], [{ name: 'Jefe casero' }, { name: 'Goblin', cr: '1/4' }])).toMatchObject({ xp: 50, unknown: ['Jefe casero'] });
    expect(rateEncounter([], [{ name: 'Goblin', cr: '1/4' }]).difficulty).toBe('trivial');
  });
  test('the tables always grow', () => {
    expect(BUDGETS).toHaveLength(20); expect(Object.keys(CHALLENGE_XP)).toHaveLength(34);
    const grows = (values: number[]) => values.every((value, index) => !index || value > values[index - 1]);
    for (const tier of [0, 1, 2]) expect(grows(BUDGETS.map((row) => row[tier]))).toBe(true);
    expect(BUDGETS.every(grows)).toBe(true);
    expect(grows(['0', '1/8', '1/4', '1/2', ...Array.from({ length: 30 }, (_, i) => String(i + 1))].map((cr) => CHALLENGE_XP[cr]))).toBe(true);
  });
  test('challenge and legendary actions are read as the catalogue writes them', () => {
    expect([challenge('1/4'), challenge(0.25), challenge('0.125'), challenge(5), challenge('31'), challenge(''), challenge(null)]).toEqual(['1/4', '1/4', '1/8', '5', '', '', '']);
    const action = (desc: string) => ({ name: 'x', desc });
    expect(monsterLegendary({ legendary_actions: [action('The aboleth can take 2 legendary actions.')] } as any)).toBe(2);
    expect(monsterLegendary({ legendary_actions: [action('Tail Attack.')] } as any)).toBe(3);
    expect(monsterLegendary({ legendary_actions: null } as any)).toBe(0);
  });
  test('what the DM tracks travels with the template and never to the players', () => {
    const base = { name: 'Dragón', initiative: 0, maxHp: 200, armorClass: 19 };
    expect(creatureSpec({ ...base, cr: '17', legendaryMax: 3 })).toMatchObject({ cr: '17', legendaryMax: 3 });
    expect(creatureSpec({ ...base, cr: 'mucho', legendaryMax: 90 })).not.toHaveProperty('cr');
    const shown = JSON.stringify(publicCombatant({ ...fighter(), cr: '17', legendaryMax: 3, legendaryUsed: 1, reactionUsed: true }));
    expect(shown).not.toMatch(/cr|legendary|reaction/);
  });
});
