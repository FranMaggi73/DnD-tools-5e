import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, increment, query, setDoc, Timestamp, updateDoc, where, writeBatch, type Firestore } from 'firebase/firestore';

const state = vi.hoisted(() => ({ db: null as any, auth: { currentUser: null as any } }));
vi.mock('$lib/firebase', () => ({ get db() { return state.db; }, auth: state.auth }));
import { sparkApi as api } from '../frontend/src/lib/api/spark';
import { sparkInventory as inventory } from '../frontend/src/lib/api/sparkInventory';
import { fundId } from '../frontend/src/lib/api/holders';
import { createEmptyCharacterForm, type Character } from '../frontend/src/lib/types';

// El fondo del grupo y las cosas que pasan de mano en mano: nada se duplica y nadie revisa la mochila de otro.
let env: RulesTestEnvironment;
function login(uid: string) {
  state.db = env.authenticatedContext(uid, { email: `${uid}@example.com`, email_verified: true }).firestore() as unknown as Firestore;
  state.auth.currentUser = { uid, email: `${uid}@example.com`, displayName: uid, photoURL: '' };
}
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-dnd-fund', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync('firestore.rules', 'utf8') } });
});
beforeEach(async () => { await env.clearFirestore(); });
afterAll(async () => { await env?.cleanup(); });

const NAMES = ['Lyra', 'Bruna', 'Toma', 'Nilo', 'Sira', 'Ugo'];
async function table(people = 2) {
  login('dm');
  const c = await api.createCampaign({ name: 'Aventura' });
  const link = await api.invitationLinks.generate(c.id, { maxUses: 10, expiresIn: 1 });
  const heroes: Record<string, Character> = {};
  for (const name of NAMES.slice(0, people)) {
    const uid = name.toLowerCase();
    login(uid); await api.invitationLinks.join(link.code);
    heroes[uid] = await api.createCharacter(c.id, { ...createEmptyCharacterForm(), name });
  }
  login('dm');
  return { c, heroes, fund: fundId(c.id) };
}
const potion = { name: 'Potion of Healing', type: 'consumable', quantity: 3, value: 50 };
const sword = { name: 'Longsword', type: 'weapon', quantity: 1, value: 15 };
const bag = async (holder: string) => (await inventory.getInventory(holder)).items.map((item) => [item.name, item.quantity]).sort();
const purse = async (holder: string) => (await inventory.getInventory(holder)).currency;
const coins = (gold: number, silver = 0) => ({ copper: 0, silver, gold, platinum: 0 });
const log = async (campaignId: string) => (await getDocs(query(collection(state.db, 'campaign_activity'), where('campaignId', '==', campaignId), where('visibility', '==', 'public')))).docs.map((entry) => entry.data().message);

describe('Fondo del grupo', () => {
  test('everyone at the table shares it, and nobody else sees it', async () => {
    const { c, heroes, fund } = await table();
    await inventory.createItem(fund, potion);
    await inventory.updateCurrency(fund, coins(100, 5));
    login('lyra');
    expect(await bag(fund)).toEqual([['Potion of Healing', 3]]);
    await inventory.createItem(fund, { ...potion, quantity: 2 });
    expect(await bag(fund)).toEqual([['Potion of Healing', 5]]);
    login('bruna');
    const [stack] = (await inventory.getInventory(fund)).items;
    await inventory.updateItem(stack.id, { quantity: 4 });
    await assertSucceeds(inventory.updateCurrency(fund, { gold: 90 }));
    expect(await log(c.id)).toEqual(expect.arrayContaining(['Sumó al fondo del grupo Potion of Healing × 2.', 'Fondo del grupo: Potion of Healing, de 5 a 4.', 'Monedas del fondo del grupo: antes 100 de oro y 5 de plata, ahora 90 de oro y 5 de plata.']));
    login('ajeno');
    await assertFails(inventory.getInventory(fund));
    await assertFails(getDoc(doc(state.db, 'currencies', fund)));
    await assertFails(getDoc(doc(state.db, 'inventory_items', stack.id)));
    await assertFails(updateDoc(doc(state.db, 'inventory_items', stack.id), { characterId: heroes.lyra.id }));
    // Expulsado de la mesa, deja de verlo.
    login('dm'); await api.removePlayer(c.id, 'bruna');
    login('bruna'); await assertFails(inventory.getInventory(fund));
  });

  test('taking from the fund joins what the character already had', async () => {
    const { heroes, fund } = await table();
    await inventory.createItem(fund, potion);
    login('lyra');
    await inventory.createItem(heroes.lyra.id, { ...potion, quantity: 1 });
    const [stack] = (await inventory.getInventory(fund)).items;
    await api.giveItem(stack.id, heroes.lyra.id, 2);
    expect([await bag(fund), await bag(heroes.lyra.id)]).toEqual([[['Potion of Healing', 1]], [['Potion of Healing', 3]]]);
    await expect(api.giveItem(stack.id, heroes.lyra.id, 2)).rejects.toThrow('de 1 a 1');
    await api.giveItem(stack.id, heroes.lyra.id, 1);
    expect([await bag(fund), await bag(heroes.lyra.id)]).toEqual([[], [['Potion of Healing', 4]]]);
  });

  test('a player hands an item to another without seeing their bag', async () => {
    const { c, heroes } = await table();
    login('lyra');
    const stack = await inventory.createItem(heroes.lyra.id, potion);
    const blade = await inventory.createItem(heroes.lyra.id, sword);
    await api.giveItem(stack.id, heroes.bruna.id, 2);
    await api.giveItem(blade.id, heroes.bruna.id, 1);
    expect(await bag(heroes.lyra.id)).toEqual([['Potion of Healing', 1]]);
    await assertFails(inventory.getInventory(heroes.bruna.id));
    // Después de pasarlo puede volver a cargar uno igual: el montón que se fue no le ocupa el lugar.
    await assertSucceeds(inventory.createItem(heroes.lyra.id, sword));
    login('bruna');
    expect(await bag(heroes.bruna.id)).toEqual([['Longsword', 1], ['Potion of Healing', 2]]);
    expect(await log(c.id)).toEqual(expect.arrayContaining(['Lyra le pasó a Bruna Potion of Healing × 2.', 'Lyra le pasó a Bruna Longsword.']));
    // Y el que lo recibió lo puede devolver, tirar o cambiar como propio.
    const [first, second] = (await inventory.getInventory(heroes.bruna.id)).items;
    await assertSucceeds(api.giveItem(first.id, heroes.lyra.id, first.quantity));
    await assertSucceeds(inventory.deleteItem(second.id));
  });

  test('nobody plants or takes things from someone else', async () => {
    const { c, heroes } = await table();
    login('bruna');
    const hers = await inventory.createItem(heroes.bruna.id, sword);
    login('lyra');
    const mine = await inventory.createItem(heroes.lyra.id, sword);
    const at = Timestamp.now();
    await assertFails(setDoc(doc(state.db, 'inventory_items', 'plantado'), { ...sword, id: 'plantado', characterId: heroes.bruna.id, campaignId: c.id, createdAt: at, updatedAt: at }));
    await assertFails(updateDoc(doc(state.db, 'inventory_items', hers.id), { characterId: heroes.lyra.id, updatedAt: at }));
    // Al pasarlo no se puede cambiar de paso, ni llega puesto o sintonizado.
    await assertFails(updateDoc(doc(state.db, 'inventory_items', mine.id), { characterId: heroes.bruna.id, name: 'Trampa', updatedAt: at }));
    await assertFails(updateDoc(doc(state.db, 'inventory_items', mine.id), { characterId: heroes.bruna.id, attuned: true, updatedAt: at }));
    await assertFails(updateDoc(doc(state.db, 'inventory_items', mine.id), { characterId: 'inexistente', updatedAt: at }));
    // Un personaje de otra campaña no puede recibirlo.
    const other = await api.createCampaign({ name: 'Otra mesa' });
    const far = await api.createCharacter(other.id, { ...createEmptyCharacterForm(), name: 'Lejos' });
    await assertFails(updateDoc(doc(state.db, 'inventory_items', mine.id), { characterId: far.id, updatedAt: at }));
    await assertFails(updateDoc(doc(state.db, 'inventory_items', mine.id), { characterId: fundId(other.id), updatedAt: at }));
  });

  test('worn armour stays on, and attunement ends when the item changes hands', async () => {
    const { heroes, fund } = await table();
    login('lyra');
    const mail = await inventory.createItem(heroes.lyra.id, { name: 'Chain Mail', type: 'armor', quantity: 1, value: 75, armorData: { armorType: 'Heavy Armor', baseAC: 16 } });
    await inventory.equipItem(mail.id, true);
    await expect(api.giveItem(mail.id, fund, 1)).rejects.toThrow('puesto');
    const ring = await inventory.createItem(heroes.lyra.id, { name: 'Ring of Protection', type: 'treasure', quantity: 1, value: 1, isMagical: true, requiresAttunement: true });
    await inventory.attuneItem(ring.id, true);
    await api.giveItem(ring.id, heroes.bruna.id, 1);
    login('bruna');
    expect((await inventory.getInventory(heroes.bruna.id)).items[0]).not.toHaveProperty('attuned');
  });

  test('an unidentified item keeps its secret wherever it goes', async () => {
    const { heroes, fund } = await table();
    const blade = await inventory.createUnidentified(fund, { ...sword, name: 'Flame Tongue', rarity: 'rare' }, { name: 'Espada tibia', description: '' });
    login('lyra');
    expect(await bag(fund)).toEqual([['Espada tibia', 1]]);
    await assertFails(getDoc(doc(state.db, 'item_secrets', blade.id)));
    await api.giveItem(blade.id, heroes.lyra.id, 1);
    await api.giveItem(blade.id, heroes.bruna.id, 1);
    login('dm'); await inventory.identifyItem(blade.id);
    login('bruna'); expect(await bag(heroes.bruna.id)).toEqual([['Flame Tongue', 1]]);
    // Quien lo tiene ahora también puede tirarlo con su secreto, aunque se lo hayan dado a otro.
    login('dm'); const amulet = await inventory.createUnidentified(heroes.lyra.id, { ...sword, name: 'Cursed Blade', quantity: 2 }, { name: 'Hoja negra', description: '' });
    login('lyra'); await expect(api.giveItem(amulet.id, heroes.bruna.id, 1)).rejects.toThrow('todo junto');
    await api.giveItem(amulet.id, heroes.bruna.id, 2);
    await assertFails(inventory.deleteItem(amulet.id));
    login('bruna'); await assertSucceeds(inventory.deleteItem(amulet.id));
    login('dm'); expect((await getDoc(doc(state.db, 'item_secrets', amulet.id))).exists()).toBe(false);
  });

  test('coins leave one purse and enter the other', async () => {
    const { c, heroes, fund } = await table();
    login('lyra');
    await inventory.updateCurrency(heroes.lyra.id, coins(50));
    // Bruna nunca cargó monedas: la bolsa se crea al recibirlas.
    await api.giveCoins(heroes.lyra.id, heroes.bruna.id, coins(20));
    await api.giveCoins(heroes.lyra.id, fund, coins(5));
    expect([await purse(heroes.lyra.id), await purse(fund)]).toEqual([coins(25), coins(5)]);
    await expect(api.giveCoins(heroes.lyra.id, heroes.bruna.id, coins(26))).rejects.toThrow('hay 25 de oro');
    await expect(api.giveCoins(heroes.lyra.id, heroes.bruna.id, coins(0))).rejects.toThrow('cuánto');
    expect(await log(c.id)).toEqual(expect.arrayContaining(['Lyra le pasó a Bruna 20 de oro.', 'Lyra puso en el fondo del grupo 5 de oro.']));
    // Sin pagarlo, a la bolsa de otro no se le puede sumar; sacarle, nunca.
    const hers = doc(state.db, 'currencies', heroes.bruna.id);
    await assertFails(getDoc(hers));
    await assertFails(setDoc(hers, { copper: increment(0), silver: increment(0), gold: increment(5), platinum: increment(0) }, { merge: true }));
    const steal = writeBatch(state.db);
    steal.set(hers, { copper: increment(0), silver: increment(0), gold: increment(-5), platinum: increment(0) }, { merge: true });
    steal.set(doc(state.db, 'currencies', heroes.lyra.id), coins(30));
    await assertFails(steal.commit());
    login('bruna'); expect(await purse(heroes.bruna.id)).toEqual(coins(20));
  });

  test('the fund is split evenly and the rest stays there', async () => {
    const { c, heroes, fund } = await table(6);
    await inventory.updateCurrency(fund, coins(100, 7));
    const people = await api.companions(c.id);
    expect(people.map(({ name }) => name)).toEqual(['Bruna', 'Lyra', 'Nilo', 'Sira', 'Toma', 'Ugo']);
    // Reparte cualquiera de la mesa, no solo el DM.
    login('sira');
    expect(await api.splitFund(c.id, people)).toEqual(coins(16, 1));
    expect(await purse(fund)).toEqual(coins(4, 1));
    await expect(api.splitFund(c.id, people)).rejects.toThrow('No alcanza');
    for (const uid of ['bruna', 'ugo']) { login(uid); expect(await purse(heroes[uid].id)).toEqual(coins(16, 1)); }
  });
});
