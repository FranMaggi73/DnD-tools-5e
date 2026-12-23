import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { pushUndo, readUndo } from '../frontend/src/lib/rules/undo';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';

let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-undo', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { await env?.cleanup(); });

async function table(...users: string[]) {
  login('dm');
  const c = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(c.id, { maxUses: 20, expiresIn: 1 });
  for (const user of users) {
    login(user);
    await api.invitationLinks.join(link.code);
    await api.createCharacter(c.id, { ...createEmptyCharacterForm(), name: user, maxHp: 30, armorClass: 15 });
  }
  login('dm');
  const { id } = await api.createEncounter(c.id, 'Bosque');
  const hero = (user: string, initiative: number, undo?: { id: string; label: string }) => api.addCombatant(id, { type: 'character', characterId: `${user}_${c.id}`, initiative, maxHp: 1, armorClass: 1, undo });
  const goblins = (count: number, initiative: number, extra = {}) => api.addCreatureGroup(id, { name: 'Goblin', count, initiative, maxHp: 10, armorClass: 13, ...extra });
  const shown = async () => {
    const [fighters, turn] = await Promise.all([api.getCombatants(id), api.getEncounterTurn(id)]);
    return { order: fighters.map((fighter) => `${fighter.name} ${fighter.initiative}`).join(', '), active: fighters.find((fighter) => fighter.id === turn.activeCombatantId)?.name, round: turn.round, steps: readUndo(turn.undoJson).map((step) => step.label) };
  };
  const undo = async () => api.undoCombat(id, readUndo((await api.getEncounterTurn(id)).undoJson).at(-1)!.id);
  const find = async (name: string) => (await api.getCombatants(id)).find((fighter) => fighter.name === name)!;
  return { c, id, hero, goblins, shown, undo, find };
}

describe('Deshacer altas, bajas e iniciativa', () => {
  test('steps saved together are one step', () => {
    const point = (id: string) => ({ round: 1, activeCombatantId: id, started: false });
    let json = pushUndo('[]', { id: 'a', label: 'sumar a 2 personajes', fighters: [], roster: { added: [{ id: '1', name: 'Lyra' }] }, turn: [point(''), point('1')] });
    json = pushUndo(json, { id: 'a', label: 'sumar a 2 personajes', fighters: [], roster: { added: [{ id: '2', name: 'Bruna' }] }, turn: [point('1'), point('2')] });
    expect(readUndo(json)).toEqual([{ id: 'a', label: 'sumar a 2 personajes', fighters: [], roster: { order: [], removed: [], added: [{ id: '1', name: 'Lyra' }, { id: '2', name: 'Bruna' }] }, turn: [point(''), point('2')] }]);
  });

  test('a changed initiative goes back, with the turn', async () => {
    const { shown, undo, hero, goblins, id, find } = await table('Lyra', 'Bruna');
    await hero('Lyra', 20); await hero('Bruna', 10); await goblins(1, 15);
    await api.nextTurn(id);
    await api.updateCombatant((await find('Goblin')).id, { initiative: 5 });
    expect(await shown()).toMatchObject({ order: 'Lyra 20, Bruna 10, Goblin 5', active: 'Goblin' });
    expect((await shown()).steps.at(-1)).toBe('la iniciativa de Goblin');
    expect(await undo()).toEqual([]);
    expect(await shown()).toMatchObject({ order: 'Lyra 20, Goblin 15, Bruna 10', active: 'Goblin', round: 1 });
    // Guardar el mismo número no ocupa un paso.
    const { steps } = await shown();
    await api.updateCombatant((await find('Lyra')).id, { initiative: 20 });
    expect((await shown()).steps).toEqual(steps);
  });

  test('whoever left comes back whole, and the turn with them', async () => {
    const { shown, undo, hero, goblins, id, find, c } = await table('Lyra');
    await hero('Lyra', 20); await goblins(1, 15, { hideStats: true, notes: 'Tiene la llave' });
    const goblin = await find('Goblin');
    await api.applyCombatantHealth(goblin.id, { type: 'damage', amount: 4 });
    await api.addCondition(goblin.id, 'Poisoned', 'veneno de Lyra', 3, 'end');
    await api.nextTurn(id);
    const before = await find('Goblin');
    await api.removeCombatant(goblin.id);
    expect(await shown()).toMatchObject({ order: 'Lyra 20', active: 'Lyra', round: 2 });
    expect(await undo()).toEqual([]);
    expect(await shown()).toMatchObject({ order: 'Lyra 20, Goblin 15', active: 'Goblin', round: 1 });
    expect(await find('Goblin')).toEqual(before);
    expect((await getDoc(doc(state.db, 'combat_public', goblin.id))).data()).toMatchObject({ currentHp: null, state: 'hurt' });
    // Un personaje trae lo que le pasó afuera, y conserva de dónde venía cada efecto.
    const lyra = (await find('Lyra')).id;
    await api.addCondition(lyra, 'Charmed', 'la reina', null, 'end');
    await api.removeCombatant(lyra);
    await api.applyCharacterHealth(`Lyra_${c.id}`, { type: 'damage', amount: 18 });
    expect(await undo()).toEqual([]);
    expect(await find('Lyra')).toMatchObject({ currentHp: 12, maxHp: 30, initiative: 20, conditions: ['Charmed'], rules: { effects: [{ condition: 'Charmed', source: 'la reina' }] } });
  });

  test('a crowd or a whole party added by mistake leaves in one click', async () => {
    const party = Array.from({ length: 6 }, (_, i) => `Héroe${i}`.replace('é', 'e'));
    const { shown, undo, hero, goblins } = await table(...party);
    await goblins(20, 12);
    await goblins(3, 30, { hidden: true, name: 'Espía' });
    expect((await shown()).steps).toEqual(['sumar 20 × Goblin', 'sumar 3 × Espía']);
    const step = { id: api.newUndoId(), label: 'sumar a 6 personajes' };
    for (const [index, user] of party.entries()) await hero(user, index, step);
    expect((await shown()).steps.at(-1)).toBe('sumar a 6 personajes');
    expect(await undo()).toEqual([]);
    expect((await shown()).order).not.toContain('Heroe');
    expect(await undo()).toEqual([]);
    expect(await undo()).toEqual([]);
    expect(await shown()).toMatchObject({ order: '', steps: [] });
  });

  test('it says who could not go back, and going to round one can be undone too', async () => {
    const { shown, undo, hero, goblins, id, find, c } = await table('Lyra', 'Bruna');
    await hero('Lyra', 20); await hero('Bruna', 10); await goblins(1, 15);
    await api.nextTurn(id); await api.nextTurn(id); await api.nextTurn(id); await api.nextTurn(id);
    expect(await shown()).toMatchObject({ active: 'Goblin', round: 2 });
    await api.resetEncounter(id);
    expect(await shown()).toMatchObject({ active: 'Lyra', round: 1 });
    expect(await undo()).toEqual([]);
    expect(await shown()).toMatchObject({ active: 'Goblin', round: 2 });
    // Bruna borró su ficha mientras estaba afuera: no hay a quién devolver.
    await api.removeCombatant((await find('Bruna')).id);
    login('Bruna');
    await api.deleteCharacter(`Bruna_${c.id}`);
    login('dm');
    expect(await undo()).toEqual(['Bruna']);
    expect((await shown()).order).toBe('Lyra 20, Goblin 15');
    login('Lyra');
    await assertFails(api.getEncounterTurn(id));
  });
});
