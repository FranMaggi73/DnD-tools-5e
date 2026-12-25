import { doc, where, type QueryConstraint, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { m } from '$lib/i18n';
import type { Campaign, Character } from '$lib/types';
import { currentUser, fromDoc, ownedCharacter } from './firestore';

// Los objetos y las monedas son de un personaje o del fondo del grupo. El fondo se guarda igual que un inventario,
// con un identificador propio, y lo maneja cualquiera de la mesa.

const FUND = 'party_';
export const fundId = (campaignId: string) => `${FUND}${campaignId}`;
export const isFund = (holderId: string) => holderId.startsWith(FUND);

/** Lo que hay que pedir para listar los objetos de alguien. En el fondo, los permisos se miran por campaña. */
export const itemsOf = (holderId: string): QueryConstraint[] => [
  where('characterId', '==', holderId),
  ...(isFund(holderId) ? [where('campaignId', '==', holderId.slice(FUND.length))] : [])
];

export interface Holder { id: string; campaignId: string; character: Character | null }
/** Quién lleva las cosas, si la persona puede cambiarlas. */
export async function holderOf(tx: Transaction, id: string): Promise<Holder> {
  if (!isFund(id)) {
    const character = await ownedCharacter(tx, id);
    if (character.deleting) throw new Error(m.inventory.errors.characterDeleting);
    return { id, campaignId: character.campaignId, character };
  }
  const campaign = fromDoc<Campaign & { deleted?: boolean }>(await tx.get(doc(db, 'events', id.slice(FUND.length))));
  const { uid } = currentUser();
  if (campaign.deleted || (campaign.dmId !== uid && !campaign.playerIds.includes(uid))) throw new Error(m.inventory.errors.notInCampaign);
  return { id, campaignId: campaign.id, character: null };
}
