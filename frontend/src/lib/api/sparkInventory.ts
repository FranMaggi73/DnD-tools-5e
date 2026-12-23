import { collection, doc, getDocs, query, runTransaction, Timestamp, where, writeBatch, type QueryDocumentSnapshot } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { requireOutOfCombat } from './characterState';
import { currentUser, fromDoc, list, ownedCharacter, read, writePublicCharacter } from './firestore';
import { armorClass, isShield } from '$lib/rules/armorClass';
import type { Currency, InventoryItem, InventoryResponse } from './inventory';
import { attunementTotal } from '$lib/rules/classes';
import { isAttuned, needsAttunement } from '$lib/utils/itemLabels';
import { logActivity } from './activity';

const emptyCurrency = (): Currency => ({ copper: 0, silver: 0, gold: 0, platinum: 0 });
function clean<T>(data: T): T {
  // Open5e optional properties can contain undefined; Firestore rejects them.
  return JSON.parse(JSON.stringify(data));
}
function stackIdentity(data: Partial<InventoryItem>): string {
  const stable = (value: any): any => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, stable(entry)])) : value;
  return JSON.stringify(stable({ name: data.name?.trim(), type: data.type, description: data.description || '', value: data.value,
    open5eSlug: data.open5eSlug || '', rarity: data.rarity || 'common', weaponData: data.weaponData || null, armorData: data.armorData || null,
    ...(data.unidentified ? { unidentified: true } : {}) }));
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
    ...Array.from({ length: Math.ceil(hidden.length / 8) }, (_, index) => hidden.slice(index * 8, (index + 1) * 8))];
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
      list<InventoryItem>('inventory_items', where('characterId', '==', characterId)),
      import('firebase/firestore').then(async ({ getDoc }) => {
        const snapshot = await getDoc(doc(db, 'currencies', characterId));
        return snapshot.exists() ? snapshot.data() as Currency : emptyCurrency();
      })
    ]);
    const totalValue = items.reduce((total, item) => total + item.quantity * item.value, 0) +
      currency.copper / 100 + currency.silver / 10 + currency.gold + currency.platinum * 10;
    return { items, currency, totalValue };
  },
  async createItem(characterId: string, data: Pick<InventoryItem, 'name' | 'type' | 'quantity' | 'value'> & Partial<InventoryItem>) {
    currentUser();
    if (!Number.isInteger(data.quantity) || data.quantity < 1 || data.quantity > 999) throw new Error('La cantidad debe ser un entero entre 1 y 999.');
    const identity = stackIdentity(data);
    const items = await getDocs(query(collection(db, 'inventory_items'), where('characterId', '==', characterId)));
    const existing = items.docs.find(entry => stackIdentity(entry.data()) === identity);
    if (!existing && items.size >= 500) throw new Error('El inventario alcanzó el límite de 500 objetos.');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(identity));
    const key = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
    const initialRef = existing?.ref || doc(db, 'inventory_items', `${characterId}_${key}`);
    let savedId = initialRef.id;
    await runTransaction(db, async tx => {
      const character = await ownedCharacter(tx, characterId);
      if ((character as any).deleting) throw new Error('El personaje está siendo eliminado.');
      let ref = initialRef;
      let snapshot = await tx.get(ref);
      // An edited stack keeps its ID, but must never receive items with its old stats.
      if (existing && snapshot.exists() && stackIdentity(snapshot.data()) !== identity) throw new Error('El objeto cambió. Volvé a intentarlo.');
      for (let variant = 1; snapshot.exists() && stackIdentity(snapshot.data()) !== identity; variant++) {
        if (variant > 500) throw new Error('No se pudo crear la variante del objeto.');
        ref = doc(db, 'inventory_items', `${characterId}_${key}_${variant}`);
        snapshot = await tx.get(ref);
      }
      savedId = ref.id;
      if (snapshot.exists()) {
        tx.update(ref, { quantity: snapshot.data().quantity + data.quantity, updatedAt: Timestamp.now() });
        return;
      }
      if (existing) throw new Error('El objeto cambió. Volvé a intentarlo.');
      const { id, campaignId, createdAt, updatedAt, characterId: ignored, attuned, equipped, unidentified, ...fields } = data;
      tx.set(ref, { ...clean(fields), id: ref.id, characterId, campaignId: character.campaignId, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
    });
    return read<InventoryItem>('inventory_items', savedId);
  },
  async updateItem(id: string, data: Partial<Pick<InventoryItem, 'name' | 'description' | 'quantity' | 'value' | 'weaponData' | 'armorData' | 'attack'>>) {
    const result = await runTransaction(db, async tx => {
      const ref = doc(db, 'inventory_items', id);
      const item = fromDoc<InventoryItem>(await tx.get(ref));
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
    if (!shown.name.trim()) throw new Error('Poné cómo lo ve el jugador.');
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999) throw new Error('La cantidad debe ser un entero entre 1 y 999.');
    if ((await getDocs(query(collection(db, 'inventory_items'), where('characterId', '==', characterId)))).size >= 500) throw new Error('El inventario alcanzó el límite de 500 objetos.');
    const ref = doc(db, 'inventory_items', `${characterId}_${doc(collection(db, 'inventory_items')).id}`);
    await runTransaction(db, async tx => {
      const character = await ownedCharacter(tx, characterId);
      if ((character as any).deleting) throw new Error('El personaje está siendo eliminado.');
      tx.set(ref, { ...disguise(item, shown), id: ref.id, characterId, campaignId: character.campaignId, quantity: item.quantity, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
      tx.set(doc(db, 'item_secrets', ref.id), secretDoc(ref.id, characterId, character.campaignId, item));
      logActivity(tx, character.campaignId, `Entregó a ${character.name} «${shown.name.trim()}» sin identificar. Es ${item.name}.`, 'dm');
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
      if (!item?.unidentified) throw new Error('Ese objeto ya está identificado.');
      const character = await ownedCharacter(tx, item.characterId);
      const real = secret.exists() ? readSecret(secret.data().itemJson) : null;
      const { unidentified, ...rest } = item;
      const { name, type, description, value, weaponData, armorData, equipped, attack, ...kept } = rest;
      tx.set(ref, real ? { ...kept, ...real, ...(equipped && real.armorData ? { equipped } : {}), ...(attack && real.type === 'weapon' ? { attack } : {}), updatedAt: Timestamp.now() } : { ...rest, updatedAt: Timestamp.now() });
      if (secret.exists()) tx.delete(secretRef);
      logActivity(tx, character.campaignId, real ? `${character.name}: «${item.name}» resultó ser ${real.name}.` : `${character.name}: identificó «${item.name}».`);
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
      if (!item.armorData) throw new Error('Solo se pueden poner armaduras y escudos.');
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
      logActivity(tx, character.campaignId, `${character.name}: ${equipped ? 'se puso' : 'se quitó'} ${item.name}${follows && free ? `. CA ${before} → ${after}` : ''}.`);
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
        if (!needsAttunement(item)) throw new Error('Este objeto no pide sintonización.');
        const kept = current.filter(entry => entry.id !== release);
        const same = (entry: InventoryItem) => (item.open5eSlug ? entry.open5eSlug === item.open5eSlug : entry.name.trim().toLowerCase() === item.name.trim().toLowerCase());
        if (kept.some(same)) throw new Error('No se puede sintonizar dos copias del mismo objeto.');
        const limit = attunementTotal(character);
        if (kept.length >= limit) throw new Error(`Ya no queda lugar: tiene ${kept.length} de ${limit}. Soltá uno primero.`);
        const freed = current.find(entry => entry.id === release);
        if (freed) tx.update(doc(db, 'inventory_items', freed.id), { attuned: false, updatedAt });
      }
      tx.update(ref, { attuned, updatedAt });
      logActivity(tx, character.campaignId, `${character.name}: ${attuned ? 'se sintonizó con' : 'soltó la sintonización con'} ${item.name}.`);
    });
  },
  async deleteItem(id: string) {
    currentUser();
    await runTransaction(db, async tx => {
      const ref = doc(db, 'inventory_items', id);
      const snapshot = await tx.get(ref);
      if (snapshot.data()?.unidentified) tx.delete(doc(db, 'item_secrets', id));
      tx.delete(ref);
    });
    return { message: 'Objeto eliminado' };
  },
  async updateCurrency(characterId: string, data: Partial<Currency>): Promise<Currency> {
    currentUser();
    return runTransaction(db, async tx => {
      const ref = doc(db, 'currencies', characterId);
      const snapshot = await tx.get(ref);
      const currency = { ...emptyCurrency(), ...(snapshot.exists() ? snapshot.data() : {}), ...data } as Currency;
      for (const amount of Object.values(currency)) {
        if (!Number.isInteger(amount) || amount < 0 || amount > 999999999) throw new Error('Las monedas deben ser enteros entre 0 y 999999999.');
      }
      tx.set(ref, currency);
      return currency;
    });
  }
};
