import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { sparkInventory as inventory } from '../frontend/src/lib/api/sparkInventory';
import { resourcePools } from '../frontend/src/lib/rules/tablePlay';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

// Lo que cada uno hace durante la partida: atacar, lanzar hechizos y los pasos del combate.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-play',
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
async function table(...players: [string, string][]) {
  login('dm');
  const c = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(c.id, { maxUses: 20, expiresIn: 1 });
  const heroes: Record<string, Character> = {};
  for (const [uid, name] of players.length ? players : [['lyra', 'Lyra'], ['bruna', 'Bruna']]) {
    login(uid); await api.invitationLinks.join(link.code);
    heroes[uid] = await api.createCharacter(c.id, { ...createEmptyCharacterForm(), name });
  }
  login('dm');
  return { c, heroes };
}
const join = (encounterId: string, hero: Character, initiative: number) =>
  api.addCombatant(encounterId, { type: 'character', characterId: hero.id, initiative, maxHp: 10, armorClass: 10 });
const activity = async (campaignId: string) => (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaignId), where('visibility', '==', 'public')))).docs.map((entry) => entry.data().message);

describe('Lanzar hechizos', () => {
  const slots = [
    { id: 'uno', name: 'Espacios nivel 1', current: 1, max: 2, recovery: 'long' as const },
    { id: 'tres', name: 'Espacios nivel 3', current: 2, max: 2, recovery: 'long' as const },
    { id: 'furia', name: 'Furias', current: 2, max: 2, recovery: 'long' as const }
  ];
  const left = async (id: string) => Object.fromEntries(resourcePools((await raw(`character_resources/${id}`)).poolsJson).map((pool) => [pool.id, pool.current]));
  test('casting spends one slot, starts the concentration and tells the table', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    login('lyra'); await api.changeResource(lyra, { kind: 'add', pools: slots });
    expect((await api.castSpell(lyra, { name: 'Bless', level: 1, poolId: 'uno', concentration: true })).rules.concentration).toBe('Bless');
    expect(await left(lyra)).toEqual({ uno: 0, tres: 2, furia: 2 });
    expect((await raw(`combatants/${fighter.id}`)).rules.concentration).toBe('Bless');
    // Otro hechizo con concentración reemplaza al anterior, y con un espacio más alto también se puede.
    await api.castSpell(lyra, { name: 'Hex', level: 1, poolId: 'tres', concentration: true });
    expect((await raw(`combatants/${fighter.id}`)).rules.concentration).toBe('Hex');
    expect(await left(lyra)).toMatchObject({ tres: 1 });
    await api.castSpell(lyra, { name: 'Shield', level: 1, poolId: 'tres', concentration: false });
    await api.castSpell(lyra, { name: 'Light', level: 0, poolId: '', concentration: false });
    await api.castSpell(lyra, { name: 'Detect Magic', level: 1, poolId: '', free: 'ritual', concentration: false });
    expect(await left(lyra)).toEqual({ uno: 0, tres: 0, furia: 2 });
    expect((await raw(`characters/${lyra}`)).rules.concentration).toBe('Hex');
    await api.endConcentration(lyra);
    expect((await raw(`combatants/${fighter.id}`)).rules.concentration).toBe('');
    login('bruna'); const seen = await activity(c.id);
    expect(seen).toContain('Lyra lanzó Bless con un espacio de nivel 1.');
    expect(seen).toContain('Lyra lanzó Hex con un espacio de nivel 3. Dejó de concentrarse en Bless.');
    expect(seen).toContain('Lyra lanzó Light.'); expect(seen).toContain('Lyra lanzó Detect Magic como ritual.');
    expect(seen).toContain('Lyra dejó de concentrarse en Hex.');
  });
  test('what cannot be cast spends nothing', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15);
    login('lyra'); await api.changeResource(lyra, { kind: 'add', pools: slots });
    const cast = (patch: object) => api.castSpell(lyra, { name: 'Fireball', level: 3, poolId: 'tres', concentration: false, ...patch });
    await expect(cast({ poolId: 'uno' })).rejects.toThrow('más bajo');
    await expect(cast({ poolId: 'furia' })).rejects.toThrow('ya no existe');
    await expect(cast({ poolId: '' })).rejects.toThrow('Elegí');
    await cast({ level: 1, poolId: 'uno' }); await expect(cast({ level: 1, poolId: 'uno' })).rejects.toThrow('No quedan');
    await cast({ name: 'Haste', concentration: true });
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 2 });
    login('lyra'); await expect(cast({ name: 'Fly', concentration: true })).rejects.toThrow('salvación');
    await expect(api.endConcentration(lyra)).rejects.toThrow('salvación');
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'concentrationResult', success: true }); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 8 });
    login('lyra'); await expect(cast({})).rejects.toThrow('incapacitado');
    expect(await left(lyra)).toEqual({ uno: 0, tres: 1, furia: 2 });
    login('bruna'); await expect(api.castSpell(lyra, { name: 'Light', level: 0, poolId: '', concentration: false })).rejects.toThrow();
  });
  test('outside a combat it works the same, for the player and for the DM', async () => {
    const { heroes } = await table(); const lyra = heroes.lyra.id;
    login('lyra'); await api.changeResource(lyra, { kind: 'add', pools: slots });
    await api.castSpell(lyra, { name: 'Bless', level: 1, poolId: 'uno', concentration: true });
    login('dm'); expect((await api.castSpell(lyra, { name: 'Fly', level: 3, poolId: 'tres', concentration: true })).rules.concentration).toBe('Fly');
    expect(await left(lyra)).toEqual({ uno: 0, tres: 1, furia: 2 });
  });
  test('the permission to concentrate cannot dodge a pending save nor touch anything else', async () => {
    const { c, heroes } = await table();
    const encounter = await api.createEncounter(c.id, 'Emboscada');
    const fighter = await join(encounter.id, heroes.lyra, 15); const other = await join(encounter.id, heroes.bruna, 5);
    login('lyra'); const mine = doc(state.db, 'combatants', fighter.id);
    const focus = (name: string, dc: number | null = null) => ({ 'rules.concentration': name, 'rules.concentrationSaveDC': dc });
    await assertFails(updateDoc(mine, focus('x'.repeat(151))));
    await assertFails(updateDoc(mine, { ...focus('Bless'), currentHp: 9 }));
    await assertFails(updateDoc(mine, { ...focus('Bless'), 'rules.immunities': ['fire'] }));
    await assertFails(updateDoc(doc(state.db, 'combatants', other.id), focus('Bless')));
    await assertSucceeds(updateDoc(mine, focus('Bless')));
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 2 });
    login('lyra'); await assertFails(updateDoc(doc(state.db, 'combatants', fighter.id), focus('Hex')));
    login('dm'); await api.applyCombatantHealth(fighter.id, { type: 'concentrationResult', success: true }); await api.applyCombatantHealth(fighter.id, { type: 'damage', amount: 8 });
    login('lyra'); await assertFails(updateDoc(doc(state.db, 'combatants', fighter.id), focus('Hex')));
  });
});

describe('Cómo se usa cada objeto', () => {
  test('a weapon can change how it attacks, and only a weapon with valid values', async () => {
    const { heroes } = await table(); login('lyra');
    const sword = await inventory.createItem(heroes.lyra.id, { name: 'Espada', type: 'weapon', quantity: 1, value: 0, weaponData: { weaponType: 'Martial', damageDice: '1d8', damageType: 'slashing', properties: {}, magicBonus: 0 } as any });
    await inventory.updateItem(sword.id, { attack: { ability: 'charisma', trained: true } });
    expect((await raw(`inventory_items/${sword.id}`)).attack).toEqual({ ability: 'charisma', trained: true });
    await inventory.updateItem(sword.id, { attack: {} });
    const ref = doc(state.db, 'inventory_items', sword.id);
    await assertFails(updateDoc(ref, { attack: { ability: 'suerte' } })); await assertFails(updateDoc(ref, { attack: { bonus: 9 } })); await assertFails(updateDoc(ref, { equipped: true }));
    login('bruna'); await assertFails(updateDoc(doc(state.db, 'inventory_items', sword.id), { attack: {} }));
  });
});
