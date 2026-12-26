import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { readDamage } from '../frontend/src/lib/api/combatActions';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';

// Los ataques que un jugador manda desde el mapa: quién los escribe, quién los lee y qué no se puede falsificar.

describe('Un ataque desde el mapa', () => {
  let env: RulesTestEnvironment;
  function login(uid: string) {
    state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
    state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
  }
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-dnd-combat-actions', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  });
  beforeEach(async () => { await env.clearFirestore(); });
  afterAll(async () => { await env?.cleanup(); });
  const at = (path: string) => doc(state.db, path);

  async function table() {
    login('dm');
    const { id: c } = await api.createCampaign({ name: 'Aventura' });
    const link = await api.invitationLinks.generate(c, { maxUses: 5, expiresIn: 1 });
    for (const user of ['lyra', 'bruna', 'otro']) { login(user); await api.invitationLinks.join(link.code); if (user !== 'otro') await api.createCharacter(c, { ...createEmptyCharacterForm(), name: user === 'lyra' ? 'Lyra' : 'Bruna' }); }
    login('dm');
    const encounter = (await api.createEncounter(c, 'Cripta')).id;
    for (const hero of ['lyra', 'bruna']) await api.addCombatant(encounter, { type: 'character', characterId: `${hero}_${c}`, initiative: 12, maxHp: 1, armorClass: 1 });
    await api.addCreatureGroup(encounter, { name: 'Lobo', count: 1, initiative: 5, initiativeBonus: 0, rollInitiative: false, maxHp: 11, armorClass: 13, hidden: false, hideStats: true, notes: '' } as any);
    const [familiar] = await api.addCreatureGroup(encounter, { name: 'Búho', count: 1, initiative: 5, initiativeBonus: 0, rollInitiative: false, maxHp: 1, armorClass: 11, hidden: false, hideStats: false, notes: '', allyId: `lyra_${c}`, allyName: 'Lyra' } as any);
    const wolf = (await api.getCombatants(encounter)).find(({ name }) => name === 'Lobo')!.id;
    return { c, encounter, wolf, familiar };
  }
  type Table = Awaited<ReturnType<typeof table>>;
  const action = ({ c, encounter, wolf }: Table, more: object = {}) => ({ campaignId: c, encounterId: encounter, userId: 'lyra', fighterId: `${encounter}_lyra_${c}`, name: 'Lyra', kind: 'attack', action: 'Fire Bolt', spell: 'srd-2024_fire-bolt',
    targets: [wolf], total: 17, natural: 10, outcome: '', save: '', dc: null, onSave: '', areaJson: '', damageJson: '', critical: false, createdAt: serverTimestamp(), ...more });

  test('the player sends it, the DM answers hit or miss, the damage goes once, and closing it leaves nothing', async () => {
    const t = await table(), { c, encounter, wolf } = t;
    login('lyra');
    const { id, saved } = api.sendAction({ campaignId: c, encounterId: encounter, fighterId: `${encounter}_lyra_${c}`, name: 'Lyra', kind: 'attack', action: 'Fire Bolt', spell: 'srd-2024_fire-bolt', targets: [wolf], total: 17, natural: 10, save: '', dc: null, onSave: '', area: null, damage: null, critical: false });
    await saved;
    login('dm');
    await api.setOutcome(id, 'hit');
    login('lyra');
    await api.sendDamage(id, [[11, 'fire']], false);
    // Una vez tirado, no se cambia.
    await assertFails(updateDoc(at(`combat_actions/${id}`), { damageJson: '[[99,"fire"]]' }));
    const stored = (await getDoc(at(`combat_actions/${id}`))).data()!;
    expect(readDamage(stored.damageJson)).toEqual([[11, 'fire']]);
    // Lo que vuelve al jugador es solo si acertó.
    expect(Object.keys(stored).filter((key) => /armor|hp|ac$|resist|immun|vulner/i.test(key))).toEqual([]);
    login('dm');
    // Mandarlo no le hizo nada al lobo.
    expect((await api.getCombatants(encounter)).find(({ id }) => id === wolf)!.currentHp).toBe(11);
    await api.removeAction(id);
    expect((await getDocs(query(collection(state.db, 'combat_actions'), where('campaignId', '==', c)))).size).toBe(0);
  });
  test('a player cannot act as another, judge their own roll, or read what others send', async () => {
    const t = await table(), { c, encounter, familiar } = t;
    login('lyra');
    const mine = `combat_actions/${c}_lyra_0`;
    await assertSucceeds(setDoc(at(mine), action(t)));
    for (const patch of [{ outcome: 'hit' }, { outcome: 'miss', damageJson: '[[5,""]]' }, { targets: ['x'] }, { total: 30 }, { userId: 'bruna' }]) await assertFails(updateDoc(at(mine), patch));
    const free = `combat_actions/${c}_lyra_1`;
    for (const more of [{ outcome: 'hit' }, { userId: 'bruna' }, { fighterId: `${encounter}_bruna_${c}` }, { fighterId: t.wolf }, { total: 5000 }, { damageJson: 'x'.repeat(600) }, { extra: 1 }, { encounterId: 'otro' }, { targets: 'todos' }, { kind: 'kill' }]) await assertFails(setDoc(at(free), action(t, more)));
    // Su invocación, sí.
    await assertSucceeds(setDoc(at(free), action(t, { fighterId: familiar, name: 'Búho' })));
    await assertFails(setDoc(at(`combat_actions/${c}_lyra_6`), action(t)));
    await assertFails(setDoc(at(`combat_actions/${c}_bruna_0`), action(t)));
    // La vida sigue siendo cosa de quien dirige.
    await assertFails(updateDoc(at(`combatants/${t.wolf}`), { currentHp: 0 }));
    for (const user of ['bruna', 'otro', 'ajeno']) {
      login(user);
      await assertFails(getDoc(at(mine)));
      await assertFails(getDocs(query(collection(state.db, 'combat_actions'), where('campaignId', '==', c))));
      await assertFails(updateDoc(at(mine), { damageJson: '[[50,"fire"]]' }));
      await assertFails(deleteDoc(at(mine)));
      // Sin personaje en el combate no se manda nada, tampoco a nombre propio.
      if (user !== 'bruna') await assertFails(setDoc(at(`combat_actions/${c}_${user}_0`), action(t, { userId: user, fighterId: `${encounter}_${user}_${c}` })));
    }
    login('dm');
    await assertFails(updateDoc(at(mine), { total: 1 }));
    await assertFails(updateDoc(at(mine), { outcome: 'quizás' }));
    await assertSucceeds(updateDoc(at(mine), { outcome: 'miss' }));
    login('lyra');
    // Si falló, no hay daño.
    await assertFails(updateDoc(at(mine), { damageJson: '[[5,"fire"]]' }));
    await assertSucceeds(deleteDoc(at(mine)));
  });
  test('ending the combat clears what was left, and afterwards nothing can be sent', async () => {
    const t = await table(), { c, encounter } = t;
    login('lyra');
    await setDoc(at(`combat_actions/${c}_lyra_0`), action(t));
    login('dm');
    await api.endEncounter(encounter);
    expect((await getDocs(query(collection(state.db, 'combat_actions'), where('campaignId', '==', c)))).size).toBe(0);
    login('lyra');
    await assertFails(setDoc(at(`combat_actions/${c}_lyra_0`), action(t)));
  });
  test('damage already discounted is applied as is, and undo brings it back', async () => {
    const { encounter, wolf } = await table();
    login('dm');
    await updateDoc(at(`combatants/${wolf}`), { 'rules.resistances': ['fire'] });
    await api.applyCombatantHealth(wolf, { type: 'damage', amount: 5, damageType: 'fire', final: true });
    const hp = async () => (await api.getCombatants(encounter)).find(({ id }) => id === wolf)!.currentHp;
    expect(await hp()).toBe(6);
    const steps = JSON.parse((await api.getEncounterTurn(encounter)).undoJson!);
    await api.undoCombat(encounter, steps.at(-1).id);
    expect(await hp()).toBe(11);
  });
});
