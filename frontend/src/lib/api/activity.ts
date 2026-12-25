import { collection, doc, serverTimestamp, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { activityFields } from '$lib/rules/activity';
import { currentUser } from './firestore';

/**
 * Anota un suceso en la bitácora. Uno público lo leen todos, con sus datos: no puede llevar nada que solo sepa el DM.
 * `message` es para el que ya trae su frase, como una tirada.
 */
export function logActivity(tx: Transaction, campaignId: string, event: Parameters<typeof activityFields>[0], visibility: 'public' | 'dm' = 'public', message?: string) {
  const user = currentUser();
  const ref = doc(collection(db, 'campaign_activity'));
  tx.set(ref, { id: ref.id, campaignId, actorId: user.uid, actorName: user.displayName || 'Aventurero', ...activityFields(event, message), visibility, createdAt: serverTimestamp() });
}
