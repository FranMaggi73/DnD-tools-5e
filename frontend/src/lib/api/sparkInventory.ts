import { collection, doc, getDocs, query, runTransaction, Timestamp, where, writeBatch, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { m } from '$lib/i18n';
import { requireOutOfCombat } from './characterState';
import { currentUser, fromDoc, list, ownedCharacter, read, writePublicCharacter } from './firestore';
import { holderOf, isFund, itemsOf } from './holders';
import { stackIdentity } from './stacks';
import { noCoins } from '$lib/rules/coins';
import { armorClass, isShield } from '$lib/rules/armorClass';
import type { Currency, InventoryItem, InventoryResponse } from './inventory';
import { attunementTotal } from '$lib/rules/classes';
import { isAttuned, needsAttunement } from '$lib/utils/itemLabels';
import { logActivity } from './activity';

function clean<T>(data: T): T {
  // Open5e optional properties can contain undefined; Firestore rejects them.
  return JSON.parse(JSON.stringify(data));
}
/** Lo que se reserva de un objeto sin identificar: qué es, no cuántos hay ni quién lo lleva. */
export type ItemSecret = Pick<InventoryItem, 'name' | 'type' | 'value'> & Partial<Pick<InventoryItem, 'description' | 'weaponData' | 'armorData' | 'open5eSlug' | 'rarity' | 'isMagical' | 'requiresAttunement'>>;
const secretOf = ({ name, type, value, description, weaponData, armorData, open5eSlug, rarity, isMagical, requiresAttunement }: ItemSecret): ItemSecret =>
  clean({ name, type, value, description, weaponData, armorData, open5eSlug, rarity, isMagical, requiresAttunement });
export function readSecret(json: string): ItemSecret | null {
  try { return JSON.parse(json); } catch { return null; }
}
export const secretDoc = (id: string, characterId: string, campaignId: string, item: ItemSecret) => ({ id, characterId, campaignId, itemJson: JSON.stringify(secretOf(item)), createdAt: Timestamp.now() });
/** Lo que se nota al usarlo: el tipo de arma o de armadura, sin nada mágico. */
export function disguise(item: ItemSecret, shown: { name: string; description: string }) {
  const plain = <T extends { magicBonus?: number; isMagical?: boolean; requiresAttunement?: boolean }>(data: T) => ({ ...data, magicBonus: 0, isMagical: false, requiresAttunement: false });
  return clean({ name: shown.name.trim(), description: shown.description.trim(), type: item.type, value: 0, unidentified: true,
    weaponData: item.weaponData && plain(item.weaponData), armorData: item.armorData && plain(item.armorData) });
}
/** Los que esconden algo van de a pocos: borrar su secreto exige comprobar cada uno. */
export async function deleteItems(items: QueryDocumentSnapshot[]) {
  const hidden = items.filter(entry => entry.data().unidentified);
  const common = items.filter(entry => !entry.data().unidentified);
  const groups = [...Array.from({ length: Math.ceil(common.length / 400) }, (_, index) => common.slice(index * 400, (index + 1) * 400)),
    ...Array.from({ length: Math.ceil(hidden.length / 5) }, (_, index) => hidden.slice(index * 5, (index + 1) * 5))];
  for (const group of groups) {
    const batch = writeBatch(db);
    for (const entry of group) {
      batch.delete(entry.ref);
      if (entry.data().unidentified) batch.delete(doc(db, 'item_secrets', entry.id));
    }
    await batch.commit();
  }
}
export const sparkInventory = {
  async getInventory(characterId: string): Promise<InventoryResponse> {
    const [items, currency] = await Promise.all([
      list<InventoryItem>('inventory_items', ...itemsOf(characterId)),
      import('firebase/firestore').then(async ({ getDoc }) => {
        const snapshot = await getDoc(doc(db, 'currencies', characterId));
        return snapshot.exists() ? snapshot.data() as Currency : noCoins();
      })
    ]);
    const totalValue = items.reduce((total, item) => total + item.quantity * item.value, 0) +
      currency.copper / 100 + currency.silver / 10 + currency.gold + currency.platinum * 10;
    return { items, currency, totalValue };
  },
  async createItem(characterId: string, data: Pick<InventoryItem, 'name' | 'type' | 'quantity' | 'value'> & Partial<InventoryItem>) {
    currentUser();
    if (!Number.isInteger(data.quantity) || data.quantity < 1 || data.quantity > 999) throw new Error(m.inventory.errors.quantityWhole);
    const identity = stackIdentity(data);
    const items = await getDocs(query(collection(db, 'inventory_items'), ...itemsOf(characterId)));
    const existing = items.docs.find(entry => stackIdentity(entry.data()) === identity);
    if (!existing && items.size >= 500) throw new Error(m.inventory.errors.full);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
    const key = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    const initialRef = existing?.ref || doc(db, 'inventory_items', `${characterId}_${key}`);
    let savedId = initialRef.id;
    await runTransaction(db, async tx => {
      const holder = await holderOf(tx, characterId);
      let ref = initialRef;
      let snapshot = await tx.get(ref);
      // An edited stack keeps its ID, but must never receive items with its old stats.
      if (existing && snapshot.exists() && stackIdentity(snapshot.data()) !== identity) throw new Error(m.inventory.errors.changed);
      for (let variant = 1; snapshot.exists() && stackIdentity(snapshot.data()) !== identity; variant++) {
        if (variant > 500) throw new Error(m.inventory.errors.variant);
        ref = doc(db, 'inventory_items', `${characterId}_${key}_${variant}`);
        snapshot = await tx.get(ref);
      }
      savedId = ref.id;
      if (!holder.character) logActivity(tx, holder.campaignId, { kind: 'fundAdded', params: { item: data.name.trim(), count: data.quantity } });
      if (snapshot.exists()) {
        tx.update(ref, { quantity: snapshot.data().quantity + data.quantity, updatedAt: Timestamp.now() });
        return;
      }
      if (existing) throw new Error(m.inventory.errors.changed);
      const { id, campaignId, createdAt, updatedAt, characterId: ignored, attuned, equipped, unidentified, ...fields } = data;
      tx.set(ref, { ...clean(fields), id: ref.id, characterId, campaignId: holder.campaignId, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    });
    return read<InventoryItem>('inventory_items', savedId);
  },
  async updateItem(id: string, data: Partial<Pick<InventoryItem, 'name' | 'description' | 'quantity' | 'value' | 'weaponData' | 'armorData' | 'attack'>>) {
    const result = await runTransaction(db, async tx => {
      const ref = doc(db, 'inventory_items', id);
      const item = fromDoc<InventoryItem>(await tx.get(ref));
      if (isFund(item.characterId) && data.quantity !== undefined && data.quantity !== item.quantity) logActivity(tx, item.campaignId, { kind: 'fundQuantity', params: { item: item.name, from: item.quantity, to: Math.max(0, data.quantity) } });
      if (data.quantity !== undefined && data.quantity <= 0) {
        tx.delete(ref);
        if (item.unidentified) tx.delete(doc(db, 'item_secrets', id));
        return { ...item, quantity: 0 };
      }
      tx.update(ref, { ...clean(data), updatedAt: Timestamp.now() });
      return { ...item, ...data, updatedAt: new Date().toISOString() };
    });
    return result;
  },
  /** El DM entrega algo que el jugador todavía no sabe qué es. */
  async createUnidentified(characterId: string, item: ItemSecret & Pick<InventoryItem, 'quantity'>, shown: { name: string; description: string }) {
    currentUser();
    if (!shown.name.trim()) throw new Error(m.inventory.errors.shownName);
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999) throw new Error(m.inventory.errors.quantityWhole);
    if ((await getDocs(query(collection(db, 'inventory_items'), ...itemsOf(characterId)))).size >= 500) throw new Error(m.inventory.errors.full);
    const ref = doc(db, 'inventory_items', `${characterId}_${doc(collection(db, 'inventory_items')).id}`);
    await runTransaction(db, async tx => {
      const { campaignId, character } = await holderOf(tx, characterId);
      tx.set(ref, { ...disguise(item, shown), id: ref.id, characterId, campaignId, quantity: item.quantity, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
      tx.set(doc(db, 'item_secrets', ref.id), secretDoc(ref.id, characterId, campaignId, item));
      logActivity(tx, campaignId, { kind: 'unidentifiedGiven', params: { name: character?.name, shown: shown.name.trim(), item: item.name } }, 'dm');
    });
    return read<InventoryItem>('inventory_items', ref.id);
  },
  /** El objeto pasa a ser lo que es. La cantidad y cómo lo usa el jugador se mantienen. */
  async identifyItem(id: string) {
    currentUser();
    await runTransaction(db, async tx => {
      const ref = doc(db, 'inventory_items', id);
      const secretRef = doc(db, 'item_secrets', id);
      const snapshot = await tx.get(ref);
      const secret = await tx.get(secretRef);
      const item = snapshot.data();
      if (!item?.unidentified) throw new Error(m.inventory.errors.alreadyIdentified);
      const { campaignId, character } = await holderOf(tx, item.characterId);
      const real = secret.exists() ? readSecret(secret.data().itemJson) : null;
      const { unidentified, ...rest } = item;
      const { name, type, description, value, weaponData, armorData, equipped, attack, ...kept } = rest;
      tx.set(ref, real ? { ...kept, ...real, ...(equipped && real.armorData ? { equipped } : {}), ...(attack && real.type === 'weapon' ? { attack } : {}), updatedAt: Timestamp.now() } : { ...rest, updatedAt: Timestamp.now() });
      if (secret.exists()) tx.delete(secretRef);
      logActivity(tx, campaignId, { kind: 'identified', params: { name: character?.name, shown: item.name, item: real?.name } });
    });
  },
  /**
   * Se pone o se quita una armadura o un escudo; de cada uno se lleva uno solo. La CA de la ficha acompaña si venía
   * siguiendo la cuenta de las reglas. Si alguien la escribió a mano queda como está. En combate la cambia el DM:
   * `pending` avisa que la ficha quedó distinta por eso.
   */
  async equipItem(id: string, equipped: boolean): Promise<{ pending: boolean }> {
    currentUser();
    const { characterId } = await read<InventoryItem>('inventory_items', id);
    const others = (await list<InventoryItem>('inventory_items', where('characterId', '==', characterId))).filter(entry => entry.id !== id && entry.equipped).map(entry => doc(db, 'inventory_items', entry.id));
    return runTransaction(db, async tx => {
      const character = await ownedCharacter(tx, characterId);
      const ref = doc(db, 'inventory_items', id);
      const item = fromDoc<InventoryItem>(await tx.get(ref));
      if (!item.armorData) throw new Error(m.inventory.errors.onlyArmor);
      const current = (await Promise.all(others.map(other => tx.get(other)))).filter(entry => entry.exists()).map(entry => fromDoc<InventoryItem>(entry)).filter(entry => entry.equipped);
      const off = equipped ? current.filter(entry => isShield(entry) === isShield(item)) : [];
      const extra = character.build?.armorExtra || 0;
      const before = armorClass(character, [...current, item], extra).value;
      const after = armorClass(character, [...current.filter(entry => !off.includes(entry)), { ...item, equipped }], extra).value;
      const follows = character.armorClass === before && after !== before;
      const free = !follows || await requireOutOfCombat(tx, character).then(() => true, () => false);
      const updatedAt = Timestamp.now();
      for (const entry of off) tx.update(doc(db, 'inventory_items', entry.id), { equipped: false, updatedAt });
      tx.update(ref, { equipped, updatedAt });
      if (follows && free) {
        tx.update(doc(db, 'characters', characterId), { armorClass: after, updatedAt });
        writePublicCharacter(tx, { ...character, armorClass: after });
      }
      logActivity(tx, character.campaignId, { kind: 'equipped', params: { name: character.name, item: item.name, on: equipped, ...(follows && free ? { from: before, to: after } : {}) } });
      return { pending: follows && !free };
    });
  },
  /** Sintoniza o suelta un objeto. `release` es el que se suelta en el mismo paso, cuando ya no queda lugar. */
  async attuneItem(id: string, attuned: boolean, release = '') {
    currentUser();
    const { characterId } = await read<InventoryItem>('inventory_items', id);
    const saved = await list<InventoryItem>('inventory_items', where('characterId', '==', characterId));
    const others = saved.filter(entry => entry.id !== id && isAttuned(entry)).map(entry => doc(db, 'inventory_items', entry.id));
    await runTransaction(db, async tx => {
      const character = await ownedCharacter(tx, characterId);
      const ref = doc(db, 'inventory_items', id);
      const item = fromDoc<InventoryItem>(await tx.get(ref));
      const current = (await Promise.all(others.map(other => tx.get(other)))).filter(entry => entry.exists()).map(entry => fromDoc<InventoryItem>(entry)).filter(isAttuned);
      const updatedAt = Timestamp.now();
      if (attuned) {
        if (!needsAttunement(item)) throw new Error(m.inventory.errors.noAttunement);
        const kept = current.filter(entry => entry.id !== release);
        const same = (entry: InventoryItem) => (item.open5eSlug ? entry.open5eSlug === item.open5eSlug : entry.name.trim().toLowerCase() === item.name.trim().toLowerCase());
        if (kept.some(same)) throw new Error(m.inventory.errors.twoCopies);
        const limit = attunementTotal(character);
        if (kept.length >= limit) throw new Error(m.inventory.errors.attunementFull(kept.length, limit));
        const freed = current.find(entry => entry.id === release);
        if (freed) tx.update(doc(db, 'inventory_items', freed.id), { attuned: false, updatedAt });
      }
      tx.update(ref, { attuned, updatedAt });
      logActivity(tx, character.campaignId, { kind: 'attuned', params: { name: character.name, item: item.name, on: attuned } });
    });
  },
  async deleteItem(id: string) {
    currentUser();
    await runTransaction(db, async tx => {
      const ref = doc(db, 'inventory_items', id);
      const snapshot = await tx.get(ref);
      const item = snapshot.data();
      if (item?.unidentified) tx.delete(doc(db, 'item_secrets', id));
      if (item && isFund(item.characterId)) logActivity(tx, item.campaignId, { kind: 'fundRemoved', params: { item: item.name, count: item.quantity } });
      tx.delete(ref);
    });
    return { message: 'Objeto eliminado' };
  },
  async updateCurrency(characterId: string, data: Partial<Currency>): Promise<Currency> {
    currentUser();
    return runTransaction(db, async tx => {
      const ref = doc(db, 'currencies', characterId);
      const snapshot = await tx.get(ref);
      const before = { ...noCoins(), ...(snapshot.exists() ? snapshot.data() : {}) } as Currency;
      const currency = { ...before, ...data };
      for (const amount of Object.values(currency)) {
        if (!Number.isInteger(amount) || amount < 0 || amount > 999999999) throw new Error(m.inventory.errors.coinRange);
      }
      if (isFund(characterId)) logActivity(tx, (await holderOf(tx, characterId)).campaignId, { kind: 'fundCoins', params: { before, after: currency } });
      tx.set(ref, currency);
      return currency;
    });
  }
};
