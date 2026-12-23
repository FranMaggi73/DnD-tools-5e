import { collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { encodeCreature, isOwn, ownId, ownSlug, readCreature } from '$lib/rules/creatures';
import type { Monster } from '$lib/types';
import { catalogApi } from './catalog';
import { currentUser, read } from './firestore';

export interface StoredCreature { id: string; userId: string; name: string; creatureJson: string }

/** La ficha de una criatura, del catálogo o de las que inventó el DM. */
export async function getCreature(slug: string): Promise<Monster> {
  if (!isOwn(slug)) return catalogApi.getMonster(slug);
  const saved = await read<StoredCreature>('dm_creatures', ownId(slug));
  return readCreature(saved.id, saved.creatureJson);
}
/** Son del DM y no de una campaña: las que inventa las puede usar en todas las suyas. */
export const creaturesApi = {
  async saveCreature(creature: unknown, slug = ''): Promise<string> {
    const { uid } = currentUser();
    const ref = slug ? doc(db, 'dm_creatures', ownId(slug)) : doc(collection(db, 'dm_creatures'));
    await setDoc(ref, { id: ref.id, userId: uid, ...encodeCreature(creature), updatedAt: serverTimestamp() }, { merge: true });
    return ownSlug(ref.id);
  },
  /** Deja que quien la invocó abra su ficha. Las demás siguen siendo solo del DM. */
  async shareCreature(slug: string) {
    await updateDoc(doc(db, 'dm_creatures', ownId(slug)), { shared: true, updatedAt: serverTimestamp() });
  },
  async deleteCreature(slug: string) {
    await deleteDoc(doc(db, 'dm_creatures', ownId(slug)));
  }
};
