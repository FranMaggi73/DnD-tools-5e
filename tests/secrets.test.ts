import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { sparkInventory as inventory } from '../frontend/src/lib/api/sparkInventory';
import { encodeBackup, parseBackup } from '../frontend/src/lib/rules/backup';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

// Lo que el DM sabe y los jugadores todavía no: objetos sin identificar y notas para uno solo.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-secrets',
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

const activity = async (campaignId: string, visibility: 'public' | 'dm') => (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaignId), where('visibility', '==', visibility)))).docs.map((entry) => entry.data().message as string);
const flame = { name: 'Flame Tongue', type: 'weapon', quantity: 1, value: 5000, description: 'Se enciende al decir la palabra.', open5eSlug: 'srd-2024_flame-tongue', rarity: 'rare',
  weaponData: { weaponType: 'Martial Melee Weapons', damageDice: '1d8', damageType: 'slashing', properties: { versatile: '1d10' }, magicBonus: 1, isMagical: true, requiresAttunement: true } };
const ring = { name: 'Ring of Protection', type: 'other', quantity: 1, value: 0, isMagical: true, requiresAttunement: true, rarity: 'rare' };
const shown = { name: 'Espada con runas', description: 'Está tibia.' };

describe('Objetos sin identificar', () => {
  test('the player gets only what can be seen, until the DM identifies it', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    const sword = await inventory.createUnidentified(lyra, flame, shown);
    login('lyra');
    const seen = (await inventory.getInventory(lyra)).items[0];
    expect(seen).toMatchObject({ ...shown, unidentified: true, value: 0, weaponData: { damageDice: '1d8', properties: { versatile: '1d10' }, magicBonus: 0, isMagical: false, requiresAttunement: false } });
    expect(JSON.stringify(seen)).not.toMatch(/Flame|rare|5000|palabra|open5e/);
    await assertFails(getDoc(doc(state.db, 'item_secrets', sword.id)));
    await assertFails(getDocs(query(collection(state.db, 'item_secrets'), where('campaignId', '==', c.id), where('characterId', '==', lyra))));
    expect((await activity(c.id, 'public')).join()).not.toMatch(/runas|Flame/); await assertFails(activity(c.id, 'dm'));
    await expect(inventory.identifyItem(sword.id)).rejects.toThrow();
    await assertFails(updateDoc(doc(state.db, 'inventory_items', sword.id), { unidentified: false }));
    await assertFails(updateDoc(doc(state.db, 'inventory_items', sword.id), { rarity: 'rare' }));
    // Sí puede usarla y anotarle cosas.
    await inventory.updateItem(sword.id, { description: 'La encontramos en la cripta.', attack: { ability: 'dexterity' } });
    login('bruna'); await assertFails(getDoc(doc(state.db, 'item_secrets', sword.id))); await assertFails(getDoc(doc(state.db, 'inventory_items', sword.id)));
    login('dm'); expect((await activity(c.id, 'dm')).join()).toContain('Es Flame Tongue');
    await inventory.identifyItem(sword.id);
    const real = await raw(`inventory_items/${sword.id}`);
    expect(real).toMatchObject({ ...flame, attack: { ability: 'dexterity' } }); expect(real).not.toHaveProperty('unidentified');
    expect(await raw(`item_secrets/${sword.id}`)).toBeUndefined();
    login('lyra'); expect((await activity(c.id, 'public')).join()).toContain('«Espada con runas» resultó ser Flame Tongue');
    await inventory.attuneItem(sword.id, true); expect((await raw(`inventory_items/${sword.id}`)).attuned).toBe(true);
    login('dm'); await expect(inventory.identifyItem(sword.id)).rejects.toThrow('ya está identificado');
  });
  test('it never piles up with a common item of the same name', async () => {
    const { heroes } = await table(); const lyra = heroes.lyra.id;
    const plain = { name: 'Anillo liso', type: 'other', quantity: 1, value: 0, description: '' };
    await inventory.createUnidentified(lyra, ring, { name: 'Anillo liso', description: '' }); await inventory.createUnidentified(lyra, ring, { name: 'Anillo liso', description: '' });
    login('lyra'); await inventory.createItem(lyra, plain); await inventory.createItem(lyra, plain);
    const { items } = await inventory.getInventory(lyra);
    expect(items.map((item) => [item.quantity, !!item.unidentified]).sort()).toEqual([[1, true], [1, true], [2, false]]);
    login('dm'); await expect(inventory.createUnidentified(lyra, ring, { name: ' ', description: '' })).rejects.toThrow('cómo lo ve');
  });
  test('only the DM can hide things, and nobody can plant a secret elsewhere', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    login('lyra'); await expect(inventory.createUnidentified(lyra, ring, { name: 'Anillo', description: '' })).rejects.toThrow();
    const mine = await inventory.createItem(lyra, { name: 'Anillo', type: 'other', quantity: 1, value: 0 });
    const secret = { id: mine.id, characterId: lyra, campaignId: c.id, itemJson: '{}', createdAt: new Date() };
    await assertFails(setDoc(doc(state.db, 'item_secrets', mine.id), secret)); await assertFails(updateDoc(doc(state.db, 'inventory_items', mine.id), { unidentified: true }));
    login('otro'); const other = await api.createCampaign({ name: 'Otra mesa' });
    await assertFails(setDoc(doc(state.db, 'item_secrets', mine.id), { ...secret, campaignId: other.id }));
  });
  test('throwing it away takes the secret with it, one by one or with the whole sheet', async () => {
    const { heroes } = await table(); const lyra = heroes.lyra.id;
    const given = []; for (let i = 0; i < 20; i++) given.push(await inventory.createUnidentified(lyra, ring, { name: `Anillo ${i}`, description: '' }));
    login('lyra');
    await assertFails(deleteDoc(doc(state.db, 'item_secrets', given[0].id)));
    await inventory.deleteItem(given[0].id); await inventory.updateItem(given[1].id, { quantity: 0 });
    for (const index of [0, 1]) { expect(await raw(`inventory_items/${given[index].id}`)).toBeUndefined(); expect(await raw(`item_secrets/${given[index].id}`)).toBeUndefined(); }
    await inventory.createItem(lyra, { name: 'Soga', type: 'other', quantity: 1, value: 1 });
    await api.deleteCharacter(lyra);
    for (const { id } of given) { expect(await raw(`inventory_items/${id}`)).toBeUndefined(); expect(await raw(`item_secrets/${id}`)).toBeUndefined(); }
  }, 20000);
  test('a copy of the sheet says nothing about them and loading it does not lose them', async () => {
    const { heroes } = await table(); const lyra = heroes.lyra.id;
    const sword = await inventory.createUnidentified(lyra, flame, shown); const amulet = await inventory.createUnidentified(lyra, ring, { name: 'Amuleto opaco', description: '' });
    login('lyra'); await inventory.createItem(lyra, { name: 'Soga', type: 'other', quantity: 2, value: 1 });
    const file = encodeBackup(await api.exportCharacter(lyra)); expect(file).not.toMatch(/Flame|Protection/);
    login('dm'); expect(encodeBackup(await api.exportCharacter(lyra))).not.toMatch(/Flame|Protection/);
    login('lyra'); await inventory.deleteItem(amulet.id);
    const copy = parseBackup(file); if (copy.kind !== 'character') throw new Error('tipo');
    for (let i = 0; i < 2; i++) await api.restoreCharacter(heroes.lyra.campaignId, 'lyra', copy.character);
    const { items } = await inventory.getInventory(lyra);
    expect(items.map((item) => [item.name, !!item.unidentified, item.quantity]).sort()).toEqual([['Amuleto opaco', false, 1], ['Espada con runas', true, 1], ['Soga', false, 2]]);
    login('dm'); await inventory.identifyItem(sword.id); expect((await raw(`inventory_items/${sword.id}`)).name).toBe('Flame Tongue');
  });
  test('the copy of the campaign brings them back still hidden', async () => {
    const { c, heroes } = await table(); const lyra = heroes.lyra.id;
    for (let i = 0; i < 25; i++) await inventory.createUnidentified(lyra, { ...flame, quantity: i + 1 }, { name: `Espada ${i}`, description: '' });
    const copy = parseBackup(encodeBackup(await api.exportCampaign(c.id))); if (copy.kind !== 'campaign') throw new Error('tipo');
    const report = await api.restoreCampaign(c.id, copy.campaign, { characters: ['lyra'], templates: false, notes: false });
    expect(report.failed).toEqual([]);
    const { items } = await inventory.getInventory(lyra);
    expect(items).toHaveLength(25); expect(items.every((item) => item.unidentified)).toBe(true);
    const secrets = await getDocs(query(collection(state.db, 'item_secrets'), where('campaignId', '==', c.id))); expect(secrets.size).toBe(25);
    const third = items.find((item) => item.name === 'Espada 2')!; await inventory.identifyItem(third.id);
    expect(await raw(`inventory_items/${third.id}`)).toMatchObject({ name: 'Flame Tongue', quantity: 3, weaponData: { magicBonus: 1 } });
  }, 20000);
});

describe('Notas para un solo jugador', () => {
  const note = { title: 'Tu sueño', content: 'La reina te llama.', isShared: false, category: 'plot', tags: [] as string[] };
  const titles = async (campaignId: string) => (await api.getCampaignNotes(campaignId)).map((entry) => entry.title);
  test('it reaches that player and nobody else', async () => {
    const { c } = await table();
    const sent = await api.createNote(c.id, { ...note, recipientId: 'lyra', recipientName: 'lyra' });
    expect(await titles(c.id)).toEqual(['Tu sueño']);
    login('lyra'); expect(await titles(c.id)).toEqual(['Tu sueño']); expect((await api.getNote(sent.id)).content).toBe(note.content);
    await assertFails(updateDoc(doc(state.db, 'notes', sent.id), { content: 'x', updatedAt: new Date() })); await assertFails(deleteDoc(doc(state.db, 'notes', sent.id)));
    login('bruna'); expect(await titles(c.id)).toEqual([]); await assertFails(getDoc(doc(state.db, 'notes', sent.id)));
    await assertFails(getDocs(query(collection(state.db, 'notes'), where('campaignId', '==', c.id), where('recipientId', '==', 'lyra'))));
    login('dm'); await api.updateNote(sent.id, { content: 'La reina te espera.' }); await assertFails(updateDoc(doc(state.db, 'notes', sent.id), { isShared: true, updatedAt: new Date() }));
    await assertFails(updateDoc(doc(state.db, 'notes', sent.id), { recipientId: 'bruna', updatedAt: new Date() }));
    await api.removePlayer(c.id, 'lyra'); login('lyra'); await assertFails(getDoc(doc(state.db, 'notes', sent.id)));
  });
  test('players cannot write to each other nor the DM to a stranger', async () => {
    const { c } = await table();
    await expect(api.createNote(c.id, { ...note, recipientId: 'nadie', recipientName: 'Nadie' })).rejects.toThrow();
    await expect(api.createNote(c.id, { ...note, isShared: true, recipientId: 'lyra', recipientName: 'lyra' })).rejects.toThrow();
    login('lyra'); await expect(api.createNote(c.id, { ...note, recipientId: 'bruna', recipientName: 'bruna' })).rejects.toThrow();
    await api.createNote(c.id, note); login('dm'); expect(await titles(c.id)).toEqual([]);
  });
  test('the copy of the campaign keeps the recipient while they are at the table', async () => {
    const { c } = await table();
    await api.createNote(c.id, { ...note, recipientId: 'lyra', recipientName: 'lyra' }); await api.createNote(c.id, { ...note, title: 'Para Bruna', recipientId: 'bruna', recipientName: 'bruna' });
    const copy = parseBackup(encodeBackup(await api.exportCampaign(c.id))); if (copy.kind !== 'campaign') throw new Error('tipo');
    const restore = async () => (await api.restoreCampaign(c.id, copy.campaign, { characters: [], templates: false, notes: true })).notes;
    expect(await restore()).toBe(0);
    for (const entry of await api.getCampaignNotes(c.id)) await api.deleteNote(entry.id);
    await api.removePlayer(c.id, 'bruna');
    expect(await restore()).toBe(2); expect(await restore()).toBe(0);
    const back = await api.getCampaignNotes(c.id); expect(back.find((entry) => entry.title === 'Para Bruna')).not.toHaveProperty('recipientId');
    login('lyra'); expect(await titles(c.id)).toEqual(['Tu sueño']);
  });
});
