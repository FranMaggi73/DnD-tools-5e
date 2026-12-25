import { m } from '$lib/i18n';
import { compareText } from '$lib/i18n/format';
import { collection, deleteField, doc, getDocs, increment, query, runTransaction, Timestamp, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { COINS, hasCoins, noCoins, splitCoins } from '$lib/rules/coins';
import type { PublicCharacter } from '$lib/rules/tablePlay';
import type { Campaign } from '$lib/types';
import { logActivity } from './activity';
import { currentUser, fromDoc, list, read, where } from './firestore';
import { fundId, holderOf, isFund, itemsOf } from './holders';
import type { Currency, InventoryItem } from './inventory';
import { stackIdentity } from './stacks';

// Pasar objetos y monedas entre los personajes y el fondo del grupo.

const items = () => collection(db, 'inventory_items');
/** Los nombres que se calculan del contenido son de quien lo cargó: al pasarlo, el montón se lleva uno propio. */
const BY_CONTENT = /_[0-9a-f]{64}(_\d+)?$/;
/** El fondo del grupo va sin nombre: lo pone cada idioma. */
const moved = (from: string, to: string, what: { item: string; count: number } | { coins: Currency }) =>
  ({ kind: 'moved', params: { ...(isFund(from) ? {} : { from }), ...(isFund(to) ? {} : { to }), ...what } }) as const;

async function nameOf(holderId: string): Promise<string> {
  return isFund(holderId) ? holderId : (await read<PublicCharacter>('character_public', holderId)).name;
}
/** Si la persona también maneja ese inventario: el suyo, el fondo o, si es el DM, cualquiera. */
async function reaches(holderId: string, campaignId: string) {
  const { uid } = currentUser();
  if (isFund(holderId) || holderId === `${uid}_${campaignId}`) return true;
  return (await read<Campaign>('events', campaignId)).dmId === uid;
}
async function current(tx: Transaction, id: string, quantity: number) {
  const item = fromDoc<InventoryItem>(await tx.get(doc(db, 'inventory_items', id)));
  if (item.equipped) throw new Error(m.inventory.errors.wearing);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) throw new Error(m.inventory.errors.quantityAvailable(item.quantity));
  return item;
}
/** Los datos del objeto, sin lo que es de quien lo llevaba. */
function content(item: InventoryItem) {
  const { id, characterId, campaignId, createdAt, updatedAt, quantity, attuned, equipped, attack, ...data } = item;
  return data;
}
function take(tx: Transaction, item: InventoryItem, quantity: number) {
  const ref = doc(db, 'inventory_items', item.id);
  if (quantity === item.quantity) tx.delete(ref);
  else tx.update(ref, { quantity: item.quantity - quantity, updatedAt: Timestamp.now() });
}
function put(tx: Transaction, holderId: string, item: InventoryItem, quantity: number) {
  const ref = doc(db, 'inventory_items', `${holderId}_${doc(items()).id}`);
  tx.set(ref, { ...content(item), id: ref.id, characterId: holderId, campaignId: item.campaignId, quantity, createdAt: Timestamp.now(), updatedAt: Timestamp.now() });
  return ref.id;
}

export const sharingApi = {
  /** Los personajes de la mesa, para elegir a quién pasarle algo. */
  async companions(campaignId: string): Promise<PublicCharacter[]> {
    return (await list<PublicCharacter>('character_public', where('campaignId', '==', campaignId))).sort((a, b) => compareText(a.name, b.name));
  },

  /** Le pasa un objeto a otro personaje o al fondo del grupo. Al pasarlo, se suelta la sintonización. */
  async giveItem(id: string, to: string, quantity: number) {
    currentUser();
    const item = await read<InventoryItem>('inventory_items', id);
    if (item.characterId === to) throw new Error(m.inventory.errors.alreadyHas);
    const [from, target] = [await nameOf(item.characterId), await nameOf(to)];
    if (item.unidentified && quantity !== item.quantity) throw new Error(m.inventory.errors.unidentifiedTogether);
    if (!item.unidentified && (await reaches(to, item.campaignId))) {
      // Se puede mirar la otra mochila: si ya tiene lo mismo, se suma a ese montón.
      const identity = stackIdentity(item);
      const saved = await getDocs(query(items(), ...itemsOf(to)));
      const twin = saved.docs.find((entry) => stackIdentity(entry.data()) === identity);
      if (!twin && saved.size >= 500) throw new Error(m.inventory.errors.noRoom);
      await runTransaction(db, async (tx) => {
        const { campaignId } = await holderOf(tx, item.characterId);
        const own = await current(tx, id, quantity);
        const stack = twin && (await tx.get(twin.ref));
        const data = stack?.data();
        const joins = data && data.characterId === to && data.quantity + quantity <= 999 && stackIdentity(data) === stackIdentity(own);
        take(tx, own, quantity);
        if (joins) tx.update(stack!.ref, { quantity: data.quantity + quantity, updatedAt: Timestamp.now() });
        else put(tx, to, own, quantity);
        logActivity(tx, campaignId, moved(from, target, { item: own.name, count: quantity }));
      });
      return;
    }
    // La mochila de un compañero no se puede mirar: el montón cambia de dueño entero. Si va una parte, antes se separa
    // en la propia; si eso se corta en el medio, quedan dos montones de quien los tenía.
    let parcel = id;
    if (quantity < item.quantity || BY_CONTENT.test(id)) {
      parcel = await runTransaction(db, async (tx) => {
        await holderOf(tx, item.characterId);
        const own = await current(tx, id, quantity);
        take(tx, own, quantity);
        return put(tx, own.characterId, own, quantity);
      });
    }
    await runTransaction(db, async (tx) => {
      const { campaignId } = await holderOf(tx, item.characterId);
      const own = await current(tx, parcel, quantity);
      tx.update(doc(db, 'inventory_items', parcel), { characterId: to, attuned: deleteField(), equipped: deleteField(), attack: deleteField(), updatedAt: Timestamp.now() });
      logActivity(tx, campaignId, moved(from, target, { item: own.name, count: quantity }));
    });
  },

  /** Las monedas salen de una bolsa y entran en la otra en el mismo paso. */
  async giveCoins(from: string, to: string, coins: Currency) {
    currentUser();
    if (from === to) throw new Error(m.inventory.errors.chooseOther);
    if (!hasCoins(coins)) throw new Error(m.inventory.errors.noAmount);
    const names = [await nameOf(from), await nameOf(to)];
    await runTransaction(db, async (tx) => {
      const { campaignId } = await holderOf(tx, from);
      await pay(tx, from, coins);
      receive(tx, to, coins);
      logActivity(tx, campaignId, moved(names[0], names[1], { coins }));
    });
  },

  /** Reparte las monedas del fondo en partes iguales. Lo que no se puede dividir queda en el fondo. */
  async splitFund(campaignId: string, people: Pick<PublicCharacter, 'id' | 'name'>[]) {
    currentUser();
    if (!people.length) throw new Error(m.inventory.errors.chooseCharacter);
    const fund = fundId(campaignId);
    let each: Currency | null = null;
    // De a cuatro: comprobar cada bolsa lleva consultas, y las reglas aceptan un límite por operación.
    for (let start = 0; start < people.length; start += 4) {
      const group = people.slice(start, start + 4);
      each = await runTransaction(db, async (tx) => {
        await holderOf(tx, fund);
        const purse: Currency = { ...noCoins(), ...(await tx.get(doc(db, 'currencies', fund))).data() };
        const share: Currency = each ?? splitCoins(purse, people.length).each;
        if (!hasCoins(share)) throw new Error(m.inventory.errors.notEnoughEach);
        const total = noCoins();
        for (const key of COINS) total[key] = share[key] * group.length;
        await pay(tx, fund, total, purse);
        group.forEach(({ id }) => receive(tx, id, share));
        logActivity(tx, campaignId, { kind: 'coinsShared', params: { coins: share, names: group.map(({ name }) => name) } });
        return share;
      });
    }
    return each!;
  }
};
async function pay(tx: Transaction, holderId: string, coins: Currency, known?: Currency) {
  const ref = doc(db, 'currencies', holderId);
  const purse: Currency = known ?? { ...noCoins(), ...(await tx.get(ref)).data() };
  const rest = noCoins();
  for (const key of COINS) {
    if (!Number.isInteger(coins[key]) || coins[key] < 0) throw new Error(m.inventory.errors.wholeCoins);
    if (coins[key] > purse[key]) throw new Error(m.inventory.errors.notEnough(m.rules.coins.amount(purse[key], m.rules.coins.names[key])));
    rest[key] = purse[key] - coins[key];
  }
  tx.set(ref, rest);
}
/** Suma sin mirar cuánto hay: la bolsa de un compañero no se puede leer. */
function receive(tx: Transaction, holderId: string, coins: Currency) {
  tx.set(doc(db, 'currencies', holderId), Object.fromEntries(COINS.map((key) => [key, increment(coins[key])])), { merge: true });
}
