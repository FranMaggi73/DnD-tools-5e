import { runTransaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { logActivity } from './activity';
import { rollMessage, type DiceRoll } from '$lib/rules/dice';

/** Publica una tirada en la bitácora de la campaña, para toda la mesa o solo para el DM. */
export async function shareRoll(campaignId: string, roll: DiceRoll, author = '', visibility: 'public' | 'dm' = 'public') {
  await runTransaction(db, async (tx) => logActivity(tx, campaignId, rollMessage(roll, author), visibility));
}
