import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { getCreature } from '../frontend/src/lib/api/creatures';
import { ownId } from '../frontend/src/lib/rules/creatures';
import { byInitiative, creatureSpec, publicCombatant, templateSpec } from '../frontend/src/lib/rules/tablePlay';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';

const spec = (extra = {}) => ({ name: 'Lobo', initiative: 5, maxHp: 11, armorClass: 13, hideStats: false, ...extra });

describe('Lo que se sabe de una invocación', () => {
  test('ties go by the summoner, who acts first', () => {
    const at = (name: string, initiative: number, allyName = '') => ({ id: name, name, initiative, ...(allyName ? { allyId: allyName, allyName } : {}) });
    const order = [at('Aarakocra', 12, 'Lyra'), at('Mara', 12), at('Lyra', 12), at('Bruna', 12), at('Zorro 2', 12, 'Lyra'), at('Zorro 10', 12, 'Lyra'), at('Goblin', 15)].sort(byInitiative);
    expect(order.map((fighter) => fighter.name)).toEqual(['Goblin', 'Bruna', 'Lyra', 'Aarakocra', 'Zorro 2', 'Zorro 10', 'Mara']);
  });
  test('the reference sheet is published only for summons', () => {
    const fighter = { id: 'a', encounterId: 'e', name: 'Lobo', initiative: 1, type: 'creature', currentHp: 5, maxHp: 11, armorClass: 13, monsterSlug: 'srd-2024_wolf' };
    expect(publicCombatant(fighter)).not.toHaveProperty('monsterSlug');
    expect(publicCombatant({ ...fighter, allyId: 'x', allyName: 'Lyra' })).toMatchObject({ allyId: 'x', allyName: 'Lyra', monsterSlug: 'srd-2024_wolf' });
    expect(creatureSpec(spec({ allyId: 'x', allyName: 'Lyra' }))).toMatchObject({ allyId: 'x', allyName: 'Lyra' });
    expect(creatureSpec(spec({ allyId: 'x' }))).not.toHaveProperty('allyId');
    expect(templateSpec(spec({ allyId: 'x', allyName: 'Lyra' }))).not.toHaveProperty('allyId');
  });
});

describe('Invocaciones en el combate', () => {
  let env: RulesTestEnvironment;
  function login(uid: string) {
    state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
    state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
  }
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-dnd-summons', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  });
  beforeEach(async () => { await env.clearFirestore(); });
  afterAll(async () => { await env?.cleanup(); });

  async function table() {
    login('dm');
    const c = await api.createCampaign({ name: 'Aventura' });
    const link = await api.invitationLinks.generate(c.id, { maxUses: 5, expiresIn: 1 });
    for (const user of ['lyra', 'bruna']) {
      login(user);
      await api.invitationLinks.join(link.code);
      await api.createCharacter(c.id, { ...createEmptyCharacterForm(), name: user === 'lyra' ? 'Lyra' : 'Bruna' });
    }
    login('dm');
    const encounter = await api.createEncounter(c.id, 'Bosque');
    const add = (user: string, initiative: number) => api.addCombatant(encounter.id, { type: 'character', characterId: `${user}_${c.id}`, initiative, maxHp: 1, armorClass: 1 });
    await add('lyra', 12);
    await add('bruna', 12);
    await api.addCreatureGroup(encounter.id, spec({ name: 'Goblin', initiative: 20, hideStats: true }));
    return { c, encounter, ally: { allyId: `lyra_${c.id}`, allyName: 'Lyra', followAlly: true } };
  }
  const order = async (id: string) => (await api.getCombatants(id)).map((fighter) => `${fighter.name} ${fighter.initiative}`);

  test('they act right after the summoner and move along', async () => {
    const { c, encounter, ally } = await table();
    await api.addCreatureGroup(encounter.id, spec({ ...ally, count: 2, rollInitiative: true }));
    expect(await order(encounter.id)).toEqual(['Goblin 20', 'Bruna 12', 'Lyra 12', 'Lobo 1 12', 'Lobo 2 12']);
    await api.updateCombatant(`${encounter.id}_lyra_${c.id}`, { initiative: 22 });
    expect(await order(encounter.id)).toEqual(['Lyra 22', 'Lobo 1 22', 'Lobo 2 22', 'Goblin 20', 'Bruna 12']);
    // Una que tiró aparte queda donde está.
    await api.addCreatureGroup(encounter.id, spec({ ...ally, name: 'Osa', followAlly: false }));
    await api.updateCombatant(`${encounter.id}_lyra_${c.id}`, { initiative: 1 });
    expect(await order(encounter.id)).toEqual(['Goblin 20', 'Bruna 12', 'Osa 5', 'Lyra 1', 'Lobo 1 1', 'Lobo 2 1']);
    login('lyra');
    const seen = (await getDocs(query(collection(state.db, 'combat_public'), where('encounterId', '==', encounter.id)))).docs.map((entry) => entry.data());
    expect(seen.find((entry) => entry.name === 'Lobo 1')).toMatchObject({ initiative: 1, allyId: ally.allyId, currentHp: 11, armorClass: 13 });
    expect(seen.find((entry) => entry.name === 'Goblin')).toMatchObject({ currentHp: null });
    expect(seen.find((entry) => entry.name === 'Goblin')).not.toHaveProperty('allyId');
    // La vida de la invocación la lleva el DM.
    await assertFails(updateDoc(doc(state.db, 'combatants', seen.find((entry) => entry.name === 'Lobo 1')!.id), { currentHp: 1 }));
  });

  test('an own creature opens for the player only once it is a summon', async () => {
    const { encounter, ally } = await table();
    const wolf = { name: 'Lobo espectral', hit_points: 30, armor_class: 14, actions: [{ name: 'Mordida', desc: '+5 para impactar' }] };
    const slug = await api.saveCreature(wolf);
    const secret = await api.saveCreature({ ...wolf, name: 'El villano' });
    login('lyra');
    await assertFails(getCreature(slug));
    login('dm');
    await api.addCreatureGroup(encounter.id, spec({ name: 'Lobo espectral', monsterSlug: slug, creatureSource: 'own', ...ally }));
    await api.addCreatureGroup(encounter.id, spec({ name: 'El villano', monsterSlug: secret, creatureSource: 'own' }));
    // Corregirla no la vuelve a esconder.
    await api.saveCreature({ ...wolf, hit_points: 35 }, slug);
    login('lyra');
    expect(await getCreature(slug)).toMatchObject({ name: 'Lobo espectral', hit_points: 35 });
    await assertFails(getCreature(secret));
    await assertFails(getDocs(query(collection(state.db, 'dm_creatures'), where('shared', '==', true))));
    await assertFails(updateDoc(doc(state.db, 'dm_creatures', ownId(slug)), { name: 'Mío' }));
    expect((await getDoc(doc(state.db, 'dm_creatures', ownId(slug)))).data()!.userId).toBe('dm');
  });
});
