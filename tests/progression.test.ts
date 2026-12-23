import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, onSnapshot, query, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { sparkInventory as inventory } from '../frontend/src/lib/api/sparkInventory';
import { fromDoc } from '../frontend/src/lib/api/firestore';
import { resourcePools } from '../frontend/src/lib/rules/tablePlay';
import { catalogApi } from '../frontend/src/lib/api/catalog';
import { applyClass, applyExtraClass, normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { averageHitPoints, classLevels, hitDicePools, spellSlots } from '../frontend/src/lib/rules/classes';
import { suggestedPools, toPool } from '../frontend/src/lib/rules/classResources';
import { createEmptyCharacterForm, type Character, type CharacterForm } from '../frontend/src/lib/types';

// Lo que se guarda al subir de nivel, con una o varias clases, y al sintonizar objetos.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-progression',
    firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
  const network = globalThis.fetch;
  vi.stubGlobal('fetch', async (path: any, init?: any) => typeof path === 'string' && path.startsWith('/catalog/')
    ? new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8')) : network(path, init));
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { vi.unstubAllGlobals(); await env?.cleanup(); });

/** Una ficha con sus clases, como la deja el formulario. */
async function sheet(...classes: [string, number][]): Promise<CharacterForm> {
  const form: CharacterForm = { ...createEmptyCharacterForm(), name: 'Valiente', level: classes[0][1], build: normalizeBuild() };
  form.abilityScores = { strength: 16, dexterity: 16, constitution: 14, intelligence: 16, wisdom: 16, charisma: 16 };
  applyClass(form, await catalogApi.getOption(classes[0][0]));
  for (const [key, level] of classes.slice(1)) {
    const extras = form.build!.extraClasses;
    extras.push({ class: { key: '', name: '' }, subclass: { key: '', name: '' }, level, hitDie: 8, castingAbility: 'none' });
    applyExtraClass(form.build!, extras.length - 1, await catalogApi.getOption(key));
    form.level += level;
  }
  const levels = classLevels(form);
  Object.assign(form.build!, spellSlots(levels));
  form.maxHp = averageHitPoints(levels, 14);
  return form;
}
async function hero(form: CharacterForm) {
  login('dm');
  const c = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(c.id, { maxUses: 5, expiresIn: 1 });
  login('otro');
  await api.invitationLinks.join(link.code);
  login('player');
  await api.invitationLinks.join(link.code);
  return api.createCharacter(c.id, form);
}
const resources = async (character: Character) => resourcePools((await getDoc(doc(state.db, 'character_resources', character.id))).data()?.poolsJson);
const current = async (character: Character) => fromDoc<Character>(await getDoc(doc(state.db, 'characters', character.id)));
const wonder = (name: string, more: object = {}) => ({ name, type: 'other', quantity: 1, value: 0, isMagical: true, requiresAttunement: true, ...more });

describe('Subida de nivel', () => {
  test('todas las clases de 2024 se guardan de punta a punta, del 1 al 20, con su vida y sus contadores', async () => {
    const keys = ['ref-efa_class-artificer', ...['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'].map(name => `srd-2024_${name}`)];
    const first = await hero(await sheet([keys[0], 1]));
    for (const key of keys) {
      let saved = await api.updateCharacter(first.id, await sheet([key, 1]));
      for (const pool of await resources(saved)) await api.changeResource(saved.id, { kind: 'remove', id: pool.id });
      const initial = suggestedPools(saved);
      if (initial.length) await api.changeResource(saved.id, { kind: 'add', pools: initial.map(entry => toPool(entry, api.newResourceId())) });
      for (const level of [2, 3, 5, 9, 11, 17, 20]) {
        const form = await sheet([key, level]);
        saved = await api.updateCharacter(first.id, form);
        expect([key, level, saved.level, saved.maxHp, saved.class]).toEqual([key, level, level, form.maxHp, form.build!.class.name]);
        if (initial.length) expect([key, level, (await resources(saved)).map(pool => `${pool.name} ${pool.max}`).sort()]).toEqual([key, level, suggestedPools(saved).map(pool => `${pool.name} ${pool.max}`).sort()]);
      }
    }
  }, 60000);

  test('al crear la ficha, nadie la ve antes de que exista en el servidor', async () => {
    login('dm');
    const c = await api.createCampaign({ name: 'Aventura' });
    const seen: boolean[] = [];
    const stop = onSnapshot(query(collection(state.db, 'characters'), where('campaignId', '==', c.id)), snapshot => { for (const entry of snapshot.docs) seen.push(entry.metadata.hasPendingWrites); });
    await api.createCharacter(c.id, await sheet(['srd-2024_fighter', 1]));
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0));
    stop();
    expect(seen).not.toContain(true);
  });

  test('la vida actual sube lo mismo que la máxima y el daño se conserva', async () => {
    const created = await hero(await sheet(['srd-2024_fighter', 4]));
    await api.applyCharacterHealth(created.id, { type: 'damage', amount: 10 });
    const updated = await api.updateCharacter(created.id, await sheet(['srd-2024_fighter', 5]));
    expect([updated.maxHp, updated.currentHp]).toEqual([44, 34]);
    const dropped = await api.updateCharacter(created.id, await sheet(['srd-2024_fighter', 3]));
    expect([dropped.maxHp, dropped.currentHp]).toEqual([28, 28]);
  });

  test('una ficha vieja, sin detalle de clases, se puede editar y sumar una clase', async () => {
    const created = await hero({ ...createEmptyCharacterForm(), name: 'Vieja', class: 'Mago', level: 5 });
    expect(created.class).toBe('Mago');
    const updated = await api.updateCharacter(created.id, await sheet(['srd-2024_wizard', 5], ['srd-2024_cleric', 1]));
    expect([updated.class, updated.level]).toEqual(['Wizard 5 / Cleric 1', 6]);
    // El resumen que ve el resto de la mesa lleva las dos clases y no el detalle de la ficha.
    login('otro');
    const rows = (await getDocs(query(collection(state.db, 'character_public'), where('campaignId', '==', created.campaignId)))).docs.map(entry => entry.data());
    expect(rows[0]).toMatchObject({ class: 'Wizard 5 / Cleric 1', level: 6 });
    expect(JSON.stringify(rows)).not.toContain('extraClasses');
  });

  test('los dados de golpe se gastan por tamaño y vuelven todos en un descanso largo', async () => {
    const created = await hero(await sheet(['srd-2024_cleric', 3], ['srd-2024_paladin', 2]));
    expect(hitDicePools(created)).toEqual([{ size: 10, max: 2, left: 2 }, { size: 8, max: 3, left: 3 }]);
    await api.applyCharacterHealth(created.id, { type: 'damage', amount: 30 });
    const short = await api.restCharacter(created.id, 'short', { 10: 1, 8: 2 });
    expect(short.character.currentHp).toBeGreaterThanOrEqual(created.maxHp - 30 + 9);
    let saved = await current(created);
    expect(hitDicePools(saved)).toEqual([{ size: 10, max: 2, left: 1 }, { size: 8, max: 3, left: 1 }]);
    await expect(api.restCharacter(created.id, 'short', { 10: 2 })).rejects.toThrow('No quedan');
    await expect(api.restCharacter(created.id, 'short', { 12: 1 })).rejects.toThrow('dado de golpe');
    // Editar la ficha no devuelve lo gastado.
    await api.updateCharacter(created.id, await sheet(['srd-2024_cleric', 3], ['srd-2024_paladin', 3]));
    saved = await current(created);
    expect(hitDicePools(saved)).toEqual([{ size: 10, max: 3, left: 2 }, { size: 8, max: 3, left: 1 }]);
    await api.restCharacter(created.id, 'long');
    saved = await current(created);
    expect(hitDicePools(saved).map(pool => pool.left)).toEqual([3, 3]);
  });
});

describe('Sintonización', () => {
  const add = async (character: Character, count: number) => {
    const items = [];
    for (let index = 1; index <= count; index++) items.push(await inventory.createItem(character.id, wonder(`Anillo ${index}`)));
    return items;
  };
  const attuned = async (character: Character) => (await inventory.getInventory(character.id)).items.filter(item => item.attuned).map(item => item.name).sort();

  test('tres para un guerrero; el cuarto pide soltar otro en el mismo paso', async () => {
    const character = await hero(await sheet(['srd-2024_fighter', 20]));
    const items = await add(character, 4);
    for (const item of items.slice(0, 3)) await inventory.attuneItem(item.id, true);
    await expect(inventory.attuneItem(items[3].id, true)).rejects.toThrow('tiene 3 de 3');
    await inventory.attuneItem(items[3].id, true, items[0].id);
    expect(await attuned(character)).toEqual(['Anillo 2', 'Anillo 3', 'Anillo 4']);
    await inventory.attuneItem(items[1].id, false);
    expect(await attuned(character)).toEqual(['Anillo 3', 'Anillo 4']);
  });

  test('el artificiero llega a cuatro, cinco y seis según su nivel en la clase', async () => {
    const character = await hero(await sheet(['ref-efa_class-artificer', 9]));
    const items = await add(character, 7);
    for (const [level, limit] of [[9, 3], [10, 4], [14, 5], [18, 6]]) {
      await api.updateCharacter(character.id, await sheet(['ref-efa_class-artificer', level]));
      for (const item of items.slice(0, limit)) await inventory.attuneItem(item.id, true);
      await expect(inventory.attuneItem(items[limit].id, true)).rejects.toThrow(`tiene ${limit} de ${limit}`);
    }
    // Nivel 18 en total, pero solo 9 de artificiero: el límite vuelve a tres.
    await api.updateCharacter(character.id, await sheet(['ref-efa_class-artificer', 9], ['srd-2024_wizard', 9]));
    await inventory.attuneItem(items[0].id, false);
    await expect(inventory.attuneItem(items[0].id, true)).rejects.toThrow('de 3');
  });

  test('la mesa ajusta el límite, y editar la ficha no pierde ese ajuste', async () => {
    const character = await hero(await sheet(['srd-2024_fighter', 5]));
    const items = await add(character, 4);
    login('dm');
    await api.setAttunementExtra(character.id, 1);
    login('player');
    await api.updateCharacter(character.id, await sheet(['srd-2024_fighter', 6]));
    for (const item of items) await inventory.attuneItem(item.id, true);
    expect(await attuned(character)).toHaveLength(4);
    await expect(api.setAttunementExtra(character.id, 21)).rejects.toThrow('ajuste');
    login('otro');
    await expect(api.setAttunementExtra(character.id, 2)).rejects.toThrow();
  });

  test('no se sintonizan dos copias ni un objeto que no lo pide', async () => {
    const character = await hero(await sheet(['srd-2024_fighter', 5]));
    const [first] = await add(character, 1);
    const copy = await inventory.createItem(character.id, wonder('Anillo 1', { description: 'Otra copia' }));
    const plain = await inventory.createItem(character.id, { name: 'Soga', type: 'other', quantity: 1, value: 1 });
    await inventory.attuneItem(first.id, true);
    if (copy.id !== first.id) await expect(inventory.attuneItem(copy.id, true)).rejects.toThrow('dos copias');
    await expect(inventory.attuneItem(plain.id, true)).rejects.toThrow('no pide');
    await assertFails(updateDoc(doc(state.db, 'inventory_items', plain.id), { attuned: true }));
    await assertFails(updateDoc(doc(state.db, 'inventory_items', first.id), { attuned: 'sí' }));
  });

  test('un arma mágica también cuenta, y deja de contar si se edita para que no pida sintonización', async () => {
    const character = await hero(await sheet(['srd-2024_fighter', 5]));
    const weaponData = { weaponType: 'martial' as const, damageDice: '1d8', damageType: 'slashing', properties: {}, magicBonus: 1, isMagical: true, requiresAttunement: true };
    const sword = await inventory.createItem(character.id, { name: 'Espada', type: 'weapon', quantity: 1, value: 0, weaponData });
    await inventory.attuneItem(sword.id, true);
    await inventory.updateItem(sword.id, { weaponData: { ...weaponData, requiresAttunement: false } });
    for (const item of await add(character, 3)) await inventory.attuneItem(item.id, true);
    await expect(inventory.attuneItem(sword.id, true)).rejects.toThrow('no pide');
  });

  test('solo el dueño y el DM sintonizan, y queda anotado en la actividad', async () => {
    const character = await hero(await sheet(['srd-2024_fighter', 5]));
    const [ring] = await add(character, 1);
    login('otro');
    await expect(inventory.attuneItem(ring.id, true)).rejects.toThrow();
    await assertFails(updateDoc(doc(state.db, 'inventory_items', ring.id), { attuned: true }));
    login('dm');
    await inventory.attuneItem(ring.id, true);
    await assertSucceeds(updateDoc(doc(state.db, 'inventory_items', ring.id), { attuned: false }));
    const log = (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', character.campaignId)))).docs.map(entry => entry.data().message);
    expect(log.some(message => message.includes('se sintonizó con Anillo 1'))).toBe(true);
  });
});
