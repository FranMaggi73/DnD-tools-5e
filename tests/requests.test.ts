import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

// Las tiradas que pide el DM: a quién le llegan, qué se guarda el DM y que nadie tire dos veces.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-requests', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { await env?.cleanup(); });

async function table() {
  login('dm');
  const c = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(c.id, { maxUses: 5, expiresIn: 1 });
  const heroes: Record<string, Character> = {};
  for (const [uid, name] of [['lyra', 'Lyra'], ['bruna', 'Bruna']]) {
    login(uid); await api.invitationLinks.join(link.code);
    heroes[uid] = await api.createCharacter(c.id, { ...createEmptyCharacterForm(), name });
  }
  login('dm');
  return { c, heroes };
}
const save = { kind: 'save' as const, key: 'dexterity' };
const rolled = (total: number) => ({ total, natural: 10, detail: '1d20 (10)' });
const mine = (campaignId: string, uid: string) => getDocs(query(collection(state.db, 'roll_requests'), where('campaignId', '==', campaignId), where('playerIds', 'array-contains', uid)));

describe('Tiradas pedidas por el DM', () => {
  test('the request reaches only the players it is for, without the secret difficulty', async () => {
    const { c, heroes } = await table();
    await api.askRoll(c.id, { ...save, dc: 15, reason: 'Bola de fuego', characters: [heroes.lyra], creatures: [{ id: 'g', name: 'Goblin oculto', total: 8, detail: '' }] });
    login('lyra');
    const [request] = (await mine(c.id, 'lyra')).docs.map((entry) => entry.data());
    expect(request).toMatchObject({ kind: 'save', key: 'dexterity', reason: 'Bola de fuego', dc: null });
    expect(JSON.stringify(request)).not.toContain('Goblin');
    await assertFails(getDoc(doc(state.db, 'roll_secrets', c.id)));
    await assertFails(getDocs(query(collection(state.db, 'roll_requests'), where('campaignId', '==', c.id))));
    login('bruna');
    expect((await mine(c.id, 'bruna')).empty).toBe(true);
    await assertFails(mine(c.id, 'lyra'));
    await assertFails(getDoc(doc(state.db, 'roll_requests', c.id)));
    login('dm');
    await api.askRoll(c.id, { ...save, dc: 15, showDc: true, characters: [heroes.lyra] });
    login('lyra');
    expect((await mine(c.id, 'lyra')).docs[0].data().dc).toBe(15);
  });

  test('a player answers once, for themselves and only when asked', async () => {
    const { c, heroes } = await table();
    const requestId = await api.askRoll(c.id, { ...save, dc: 12, characters: [heroes.lyra] });
    login('bruna');
    await assertFails(api.answerRoll(heroes.bruna, { requestId }, rolled(20)));
    await assertFails(api.answerRoll(heroes.lyra, { requestId }, rolled(1)));
    login('lyra');
    await assertFails(api.answerRoll(heroes.lyra, { requestId: 'otro' }, rolled(20)));
    await assertSucceeds(api.answerRoll(heroes.lyra, { requestId }, rolled(9)));
    // Ni tirando otra vez ni borrando la respuesta.
    await assertFails(api.answerRoll(heroes.lyra, { requestId }, rolled(20)));
    await assertFails(updateDoc(doc(state.db, 'roll_answers', heroes.lyra.id), { total: 20 }));
    await assertFails(deleteDoc(doc(state.db, 'roll_answers', heroes.lyra.id)));
    login('bruna');
    await assertFails(getDoc(doc(state.db, 'roll_answers', heroes.lyra.id)));
    await assertFails(getDocs(query(collection(state.db, 'roll_answers'), where('campaignId', '==', c.id))));
    login('dm');
    expect((await getDocs(query(collection(state.db, 'roll_answers'), where('campaignId', '==', c.id)))).docs.map((entry) => entry.data().total)).toEqual([9]);
    // El DM puede dejar que tire de nuevo, y también tirar por quien no está.
    await assertSucceeds(api.rollAgain(heroes.lyra.id));
    login('lyra'); await assertSucceeds(api.answerRoll(heroes.lyra, { requestId }, rolled(18)));
    login('dm'); await assertSucceeds(api.answerRoll(heroes.bruna, { requestId }, rolled(3)));
    // Otro pedido se contesta aparte del anterior.
    const next = await api.askRoll(c.id, { kind: 'skill', key: 'Stealth', characters: [heroes.lyra, heroes.bruna] });
    login('lyra'); await assertSucceeds(api.answerRoll(heroes.lyra, { requestId: next }, rolled(11)));
  });

  test('only the DM asks, and only the people at the table', async () => {
    const { c, heroes } = await table();
    login('lyra');
    await assertFails(api.askRoll(c.id, { ...save, characters: [heroes.bruna] }));
    login('dm');
    await assertFails(api.askRoll(c.id, { ...save, characters: [{ ...heroes.lyra, userId: 'ajeno' }] }));
    await expect(api.askRoll(c.id, { ...save, characters: [] })).rejects.toThrow('al menos un personaje');
    await expect(api.askRoll(c.id, { ...save, dc: 99, characters: [heroes.lyra] })).rejects.toThrow('de 1 a 40');
    const first = await api.askRoll(c.id, { ...save, characters: [heroes.lyra] });
    await api.askRoll(c.id, { kind: 'ability', key: 'strength', characters: [heroes.lyra] });
    // Cerrar el pedido viejo no se lleva puesto al nuevo.
    await api.closeRequest(c.id, first);
    expect((await getDoc(doc(state.db, 'roll_requests', c.id))).exists()).toBe(true);
    await assertFails(setDoc(doc(state.db, 'roll_requests', c.id), { campaignId: c.id, requestId: 'x', kind: 'trampa', key: '', reason: '', mode: 'normal', dc: null, playerIds: ['lyra'], encounterId: '', createdAt: serverTimestamp() }));
  });

  test('initiative rolled by each player builds the order on its own', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    await api.addCreatureGroup(encounter.id, { name: 'Goblin', initiative: 12, maxHp: 7, armorClass: 15 });
    const requestId = await api.askRoll(c.id, { kind: 'initiative', key: '', characters: Object.values(heroes), encounterId: encounter.id });
    login('lyra'); await api.answerRoll(heroes.lyra, { requestId }, rolled(19));
    // La iniciativa la pasa al combate la pantalla del DM: un jugador no puede tocar el orden.
    await expect(api.takeInitiative(encounter.id, heroes.lyra.id, 19)).rejects.toThrow();
    login('bruna'); await api.answerRoll(heroes.bruna, { requestId }, rolled(5));
    login('dm');
    await api.takeInitiative(encounter.id, heroes.bruna.id, 5);
    await api.takeInitiative(encounter.id, heroes.lyra.id, 19);
    expect((await api.getCombatants(encounter.id)).map((fighter) => [fighter.name, fighter.initiative])).toEqual([['Lyra', 19], ['Goblin', 12], ['Bruna', 5]]);
    expect((await api.getEncounterTurn(encounter.id)).activeCombatantId).toBe(`${encounter.id}_${heroes.lyra.id}`);
    expect((await getDocs(query(collection(state.db, 'roll_answers'), where('campaignId', '==', c.id)))).docs.map((entry) => entry.data().applied)).toEqual([true, true]);
    // Pedida de nuevo con la pelea armada, se acomoda en el orden en vez de repetirse.
    const again = await api.askRoll(c.id, { kind: 'initiative', key: '', characters: [heroes.bruna], encounterId: encounter.id });
    login('bruna'); await api.answerRoll(heroes.bruna, { requestId: again }, rolled(25));
    login('dm'); await api.takeInitiative(encounter.id, heroes.bruna.id, 25);
    expect((await api.getCombatants(encounter.id)).map((fighter) => fighter.name)).toEqual(['Bruna', 'Lyra', 'Goblin']);
    // Al terminar el combate, lo que se pidió para él se va.
    await api.endEncounter(encounter.id);
    expect((await getDoc(doc(state.db, 'roll_requests', c.id))).exists()).toBe(false);
  });

  test('deleting a character takes its answer along', async () => {
    const { c, heroes } = await table();
    const requestId = await api.askRoll(c.id, { ...save, characters: [heroes.lyra] });
    login('lyra'); await api.answerRoll(heroes.lyra, { requestId }, rolled(9));
    await assertSucceeds(api.deleteCharacter(heroes.lyra.id));
    login('dm');
    expect((await getDocs(query(collection(state.db, 'roll_answers'), where('campaignId', '==', c.id)))).empty).toBe(true);
    // Y sin respuesta guardada también se puede borrar.
    login('bruna'); await assertSucceeds(api.deleteCharacter(heroes.bruna.id));
  });
});
