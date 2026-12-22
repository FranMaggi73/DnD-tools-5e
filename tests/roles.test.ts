import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { shareRoll } from '../frontend/src/lib/api/rolls';
import { fromDoc } from '../frontend/src/lib/api/firestore';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

// Lo que puede ver y hacer cada uno en la mesa: el DM, el dueño de un personaje y sus compañeros.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-roles',
    firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  const network = globalThis.fetch;
  vi.stubGlobal('fetch', async (path: any, init?: any) => typeof path === 'string' && path.startsWith('/catalog/')
    ? new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8')) : network(path, init));
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { vi.unstubAllGlobals(); await env?.cleanup(); });

const raw = async (path: string) => {
  let data: any;
  await env.withSecurityRulesDisabled(async context => { data = (await getDoc(doc(context.firestore() as any, path))).data(); });
  return data;
};
/** Todo lo que un jugador puede leer del combate, como texto. */
async function visibleTo(uid: string, campaignId: string, encounterId: string) {
  login(uid);
  const rows = await Promise.all([
    getDocs(query(collection(state.db, 'encounters'), where('campaignId', '==', campaignId))),
    getDocs(query(collection(state.db, 'combat_public'), where('encounterId', '==', encounterId))),
    getDocs(query(collection(state.db, 'character_public'), where('campaignId', '==', campaignId))),
    getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaignId), where('visibility', '==', 'public'))),
    getDocs(query(collection(state.db, 'characters'), where('campaignId', '==', campaignId), where('userId', '==', uid))),
  ]);
  return JSON.stringify(rows.map(result => result.docs.map(entry => entry.data())));
}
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
const join = (encounterId: string, hero: Character, initiative: number) =>
  api.addCombatant(encounterId, { type: 'character', characterId: hero.id, initiative, maxHp: 10, armorClass: 10 });

describe('Lo que no llega a los jugadores', () => {
  test('a hidden creature leaves no trace while it acts', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'La posadera es una súcubo');
    const lyra = await join(encounter.id, heroes.lyra, 15);
    const bruna = await join(encounter.id, heroes.bruna, 5);
    await api.addCreatureGroup(encounter.id, { name: 'Asesino', initiative: 10, maxHp: 30, armorClass: 15, hidden: true });
    const assassin = (await api.getCombatants(encounter.id)).find(f => f.hidden)!;
    const publicEncounter = () => raw(`encounters/${encounter.id}`);
    expect((await publicEncounter()).activeCombatantId).toBe(lyra.id);
    const before = await publicEncounter();
    await api.nextTurn(encounter.id);
    expect((await api.getEncounterTurn(encounter.id)).activeCombatantId).toBe(assassin.id);
    // Ni un dato cambia para los jugadores: tampoco la hora de la última escritura.
    expect(await publicEncounter()).toEqual(before);
    const seen = await visibleTo('lyra', c.id, encounter.id);
    for (const secret of ['Asesino', assassin.id, 'súcubo', 'posadera', 'turnIndex', 'rosterVersion']) expect(seen).not.toContain(secret);
    await assertFails(getDoc(doc(state.db, 'encounter_turns', encounter.id)));
    await assertFails(getDocs(collection(state.db, 'encounter_turns')));
    await expect(api.nextTurn(encounter.id)).rejects.toThrow();
    login('dm'); await api.nextTurn(encounter.id);
    expect(await publicEncounter()).toMatchObject({ activeCombatantId: bruna.id, round: 1 });
    // Al revelarla en su turno, los jugadores pasan a verla.
    await api.nextTurn(encounter.id); await api.nextTurn(encounter.id);
    await api.setCombatVisibility(assassin.id, { hidden: false, hideStats: true, notes: '' });
    expect(await publicEncounter()).toMatchObject({ activeCombatantId: assassin.id, round: 2 });
    expect(await visibleTo('lyra', c.id, encounter.id)).toContain('Asesino');
  });
  test('the encounter name is shown only if the DM chooses to, and never when it comes from a template', async () => {
    const { c } = await table();
    const open = await api.createEncounter(c.id, 'Asalto al puente', true);
    expect(open.name).toBe('Asalto al puente');
    await api.addCreatureGroup(open.id, { name: 'Bandido', initiative: 9, maxHp: 11, armorClass: 12, hideStats: true });
    await api.saveEncounterTemplate(c.id, 'Traición del alcalde', await api.getCombatants(open.id));
    await api.endEncounter(open.id);
    const templates = await getDocs(query(collection(state.db, 'encounter_templates'), where('campaignId', '==', c.id)));
    const next = await api.startEncounterTemplate(templates.docs[0].id, true);
    expect((await api.getEncounterTurn(next.id)).title).toBe('Traición del alcalde');
    const seen = await visibleTo('bruna', c.id, next.id);
    expect(seen).toContain('Asalto al puente'); expect(seen).toContain('Bandido'); expect(seen).not.toContain('alcalde');
  });
  test('the source of an effect stays with the DM, also for the affected player', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    const updated = await api.addCondition(fighter.id, 'Charmed', 'Lord Varis (vampiro)', 3, 'end');
    expect(updated.rules.effects[0].source).toBe('Lord Varis (vampiro)');
    await api.nextTurn(encounter.id);
    expect((await api.getCombatants(encounter.id))[0].rules.effects[0]).toMatchObject({ source: 'Lord Varis (vampiro)', rounds: 2 });
    login('lyra');
    const mine = fromDoc<Character>(await getDoc(doc(state.db, 'characters', heroes.lyra.id)));
    expect(mine.conditions).toEqual(['Charmed']); expect(mine.rules.effects[0]).toMatchObject({ source: '', rounds: 2 });
  });
  test('companions follow each other’s health through the summary, which always matches the sheet', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 6 });
    login('bruna');
    expect((await api.getPublicCharacters(c.id)).find(h => h.name === 'Lyra')).toMatchObject({ currentHp: 4, lifeState: 'alive' });
    await assertFails(getDoc(doc(state.db, 'characters', heroes.lyra.id)));
    await assertFails(getDocs(query(collection(state.db, 'characters'), where('campaignId', '==', c.id))));
    const summary = await raw(`character_public/${heroes.bruna.id}`);
    await assertFails(updateDoc(doc(state.db, 'character_public', heroes.bruna.id), { currentHp: 9 }));
    await assertFails(setDoc(doc(state.db, 'character_public', heroes.bruna.id), { ...summary, secret: 'x' }));
    login('stranger'); await assertFails(getDocs(query(collection(state.db, 'character_public'), where('campaignId', '==', c.id))));
  });
  test('sheets created before the summary existed are published by the DM or their owner', async () => {
    const { c, heroes } = await table();
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await db.doc(`character_public/${heroes.lyra.id}`).delete(); await db.doc(`character_public/${heroes.bruna.id}`).delete();
      const { rules, skillRanks, instanceId, ...legacy } = (await db.doc(`characters/${heroes.bruna.id}`).get()).data()!;
      await db.doc(`characters/${heroes.bruna.id}`).set({ ...legacy, skills: createEmptyCharacterForm().skills });
    });
    login('lyra');
    await api.syncPublicCharacters(c.id, [heroes.lyra]);
    expect(await api.getPublicCharacters(c.id)).toHaveLength(1);
    login('dm'); await api.syncPublicCharacters(c.id, await api.getCampaignCharacters(c.id));
    expect((await api.getPublicCharacters(c.id)).map(h => h.name).sort()).toEqual(['Bruna', 'Lyra']);
  });
  test('only the DM can open the bestiary', async () => {
    const { c } = await table();
    login('lyra'); await expect(api.setOpenBestiary(c.id, true)).rejects.toThrow();
    login('dm'); await api.setOpenBestiary(c.id, true);
    expect((await raw(`events/${c.id}`)).openBestiary).toBe(true);
    await assertFails(updateDoc(doc(state.db, 'events', c.id), { openBestiary: 'sí' }));
  });
});

describe('Reglas de combate en la mesa', () => {
  test('a creature at 0 HP is dead, gets no more turns, and the DM can spare it', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const lyra = await join(encounter.id, heroes.lyra, 5);
    await api.addCreatureGroup(encounter.id, { name: 'Goblin', initiative: 12, maxHp: 7, armorClass: 15, count: 2, hideStats: true });
    const [first, second] = await api.getCombatants(encounter.id);
    expect((await api.applyCombatantHealth(second.id, { type: 'damage', amount: 7 })).rules.lifeState).toBe('dead');
    expect((await raw(`combat_public/${second.id}`))).toMatchObject({ currentHp: null, state: 'down' });
    expect((await api.getEncounterTurn(encounter.id)).activeCombatantId).toBe(first.id);
    await api.nextTurn(encounter.id);
    expect((await api.getEncounterTurn(encounter.id)).activeCombatantId).toBe(lyra.id);
    const spared = await api.applyCombatantHealth(second.id, { type: 'knockout' });
    expect(spared.rules.lifeState).toBe('unconscious');
    expect((await api.applyCombatantHealth(lyra.id, { type: 'damage', amount: 10 })).rules.lifeState).toBe('unconscious');
  });
  test('identical creatures share one initiative roll and the highest starts, whatever the order they were added', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    await join(encounter.id, heroes.bruna, -5);
    await api.addCreatureGroup(encounter.id, { name: 'Goblin', initiative: 0, initiativeBonus: 2, rollInitiative: true, maxHp: 7, armorClass: 15, count: 12 });
    const fighters = await api.getCombatants(encounter.id);
    expect(new Set(fighters.filter(f => f.type === 'creature').map(f => f.initiative)).size).toBe(1);
    expect(fighters.map(f => f.name).slice(0, 12)).toEqual(Array.from({ length: 12 }, (_, i) => `Goblin ${i + 1}`));
    expect((await api.getEncounterTurn(encounter.id)).activeCombatantId).toBe(fighters[0].id);
    await api.nextTurn(encounter.id);
    // Con el combate empezado, sumar a alguien más rápido no le roba el turno al que está jugando.
    await join(encounter.id, heroes.lyra, 40);
    expect((await api.getEncounterTurn(encounter.id)).activeCombatantId).toBe(fighters[1].id);
  });
  test('defenses and initiative come from the catalogue sheet', async () => {
    const { c } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    await api.addCreatureGroup(encounter.id, { name: 'Dragón', initiative: 0, rollInitiative: true, maxHp: 256, armorClass: 19, monsterSlug: 'srd-2024_adult-red-dragon' });
    const [dragon] = await api.getCombatants(encounter.id);
    expect(dragon.rules.immunities).toEqual(['fire']); expect(dragon.initiative).toBeGreaterThanOrEqual(13);
    expect((await api.applyCombatantHealth(dragon.id, { type: 'damage', amount: 50, damageType: 'fire' })).currentHp).toBe(256);
    expect((await api.applyCombatantHealth(dragon.id, { type: 'damage', amount: 50, damageType: 'cold' })).currentHp).toBe(206);
  });
  test('an encounter from the previous version is migrated when the DM opens it', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Vieja emboscada', true);
    const lyra = await join(encounter.id, heroes.lyra, 5);
    await api.addCreatureGroup(encounter.id, { name: 'Goblin', initiative: 12, maxHp: 7, armorClass: 15, count: 2 });
    const [first, second] = await api.getCombatants(encounter.id);
    await env.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      await db.doc(`encounter_turns/${encounter.id}`).delete();
      await db.doc(`encounters/${encounter.id}`).update({ turnIndex: 2, rosterVersion: 3, publicVersion: 1, activeCombatantId: lyra.id, round: 4 });
      await db.doc(`combatants/${second.id}`).update({ currentHp: 0, 'rules.lifeState': 'unconscious' });
      const effects = ['e1|Charmed|TG9yZCBWYXJpcw|0|E'];
      await db.doc(`combatants/${lyra.id}`).update({ conditions: ['Charmed'], 'rules.effects': effects });
      await db.doc(`characters/${heroes.lyra.id}`).update({ conditions: ['Charmed'], 'rules.effects': effects });
    });
    // Antes de migrar, todo sigue andando.
    login('lyra'); await expect(api.restCharacter(heroes.lyra.id, 'short')).rejects.toThrow('está en combate');
    login('dm'); await api.syncPublicCombat(encounter.id);
    expect(await api.getEncounterTurn(encounter.id)).toMatchObject({ activeCombatantId: lyra.id, round: 4, title: 'Vieja emboscada' });
    const stored = await raw(`encounters/${encounter.id}`);
    expect(stored.publicVersion).toBe(2); expect(stored).not.toHaveProperty('turnIndex'); expect(stored).not.toHaveProperty('rosterVersion');
    expect((await api.getCombatants(encounter.id)).find(f => f.id === second.id)!.rules.lifeState).toBe('dead');
    expect((await raw(`characters/${heroes.lyra.id}`)).rules.effects).toEqual(['e1|Charmed||0|E']);
    expect((await raw(`combatants/${lyra.id}`)).rules.effects).toEqual(['e1|Charmed|TG9yZCBWYXJpcw|0|E']);
    await api.nextTurn(encounter.id);
    expect(await api.getEncounterTurn(encounter.id)).toMatchObject({ activeCombatantId: first.id, round: 5 });
  });
});

describe('Lo que hace el jugador', () => {
  test('a player rolls their own death saves, and nothing else changes', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    await join(encounter.id, heroes.bruna, 5);
    await api.addCondition(fighter.id, 'Poisoned', 'Daga de Varis', 5, 'end');
    login('lyra'); await expect(api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 15 })).rejects.toThrow('0 HP');
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 10 });
    login('bruna'); await expect(api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 15 })).rejects.toThrow();
    login('lyra');
    expect((await api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 15 })).deathSaves).toEqual({ successes: 1, failures: 0 });
    expect((await api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 1 })).deathSaves).toEqual({ successes: 1, failures: 2 });
    const stored = await raw(`combatants/${fighter.id}`);
    expect(stored.deathSaves).toEqual({ successes: 1, failures: 2 }); expect(stored.rules.lifeState).toBe('unconscious');
    expect(stored.rules.effects[0]).toContain('|Poisoned|'); expect(stored.rules.effects[0]).not.toContain('||');
    expect((await api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 20 }))).toMatchObject({ currentHp: 1, deathSaves: { successes: 0, failures: 0 } });
    expect(await raw(`combat_public/${fighter.id}`)).toMatchObject({ currentHp: 1, state: 'bloodied' });
    expect(await raw(`character_public/${heroes.lyra.id}`)).toMatchObject({ currentHp: 1, lifeState: 'alive' });
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 1 });
    login('lyra'); for (const roll of [2, 3]) await api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll });
    expect((await api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 4 })).rules.lifeState).toBe('dead');
    expect(await raw(`combat_public/${fighter.id}`)).toMatchObject({ currentHp: 0, state: 'dead' });
  });
  test('three successes stabilize, and it also works for a character the DM hid', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    await api.setCombatVisibility(fighter.id, { hidden: true, hideStats: true, notes: '' });
    await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 10 });
    login('lyra'); for (let i = 0; i < 3; i++) await api.resolveOwnSave(heroes.lyra.id, { type: 'deathSave', roll: 12 });
    expect((await raw(`combatants/${fighter.id}`)).rules.lifeState).toBe('stable');
    expect(await raw(`combat_public/${fighter.id}`)).toBeUndefined();
  });
  test('a player resolves their pending concentration save', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    await api.applyCombatantHealth(fighter.id, { type: 'concentration', name: 'Bendición' });
    login('lyra'); await expect(api.resolveOwnSave(heroes.lyra.id, { type: 'concentrationResult', success: true })).rejects.toThrow('ya se resolvió');
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 2 });
    login('lyra'); await api.resolveOwnSave(heroes.lyra.id, { type: 'concentrationResult', success: true });
    expect((await raw(`combatants/${fighter.id}`)).rules).toMatchObject({ concentration: 'Bendición', concentrationSaveDC: null });
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 2 });
    login('lyra'); await api.resolveOwnSave(heroes.lyra.id, { type: 'concentrationResult', success: false });
    expect((await raw(`combatants/${fighter.id}`)).rules).toMatchObject({ concentration: '', concentrationSaveDC: null });
  });
  test('the permission to save cannot be used to change anything else', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    const other = await join(encounter.id, heroes.bruna, 5);
    await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 10 });
    await api.applyCombatantHealth(other.id, { type: 'damage', amount: 10 });
    login('lyra'); const mine = doc(state.db, 'combatants', fighter.id);
    const alive = { 'rules.lifeState': 'alive', deathSaves: { successes: 0, failures: 0 } };
    await assertFails(getDoc(mine));
    await assertFails(updateDoc(mine, { ...alive, currentHp: 10 }));
    await assertFails(updateDoc(mine, { ...alive, currentHp: 1, armorClass: 30 }));
    await assertFails(updateDoc(mine, { ...alive, currentHp: 1, 'rules.immunities': ['fire'] }));
    await assertFails(updateDoc(mine, { deathSaves: { successes: 2, failures: 0 } }));
    await assertFails(updateDoc(mine, { deathSaves: { successes: 0, failures: 0 }, 'rules.lifeState': 'stable' }));
    await assertFails(updateDoc(mine, { initiative: 30 }));
    await assertFails(updateDoc(doc(state.db, 'combatants', other.id), { deathSaves: { successes: 1, failures: 0 } }));
    await assertFails(updateDoc(doc(state.db, 'combat_public', fighter.id), { currentHp: 10 }));
    await assertSucceeds(updateDoc(mine, { deathSaves: { successes: 1, failures: 0 } }));
    login('dm'); await api.endEncounter(encounter.id);
    login('lyra'); await assertFails(updateDoc(mine, { deathSaves: { successes: 2, failures: 0 } }));
  });
  test('a roll can go only to the DM', async () => {
    const { c } = await table();
    const roll = { label: 'Engaño', total: 9, detail: '1d20 (9)' } as any;
    login('lyra'); await shareRoll(c.id, roll, 'Lyra', 'dm');
    const activity = (visibility?: string) => getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', c.id), ...(visibility ? [where('visibility', '==', visibility)] : [])));
    login('bruna');
    expect(JSON.stringify((await activity('public')).docs.map(d => d.data()))).not.toContain('Engaño');
    await assertFails(activity('dm')); await assertFails(activity());
    login('dm'); expect(JSON.stringify((await activity()).docs.map(d => d.data()))).toContain('Engaño');
    login('stranger'); await expect(shareRoll(c.id, roll, '', 'dm')).rejects.toThrow();
  });
});
