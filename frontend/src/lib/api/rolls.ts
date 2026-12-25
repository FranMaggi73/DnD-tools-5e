import { runTransaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { logActivity } from './activity';
import { rollMessage, type DiceRoll } from '$lib/rules/dice';
import type { RollWhat } from '$lib/rules/rollLabel';

/**
 * Publica una tirada en la bitácora de la campaña, para toda la mesa o solo para el DM. La frase guardada lleva el
 * nombre de la tirada como lo ve quien tira; con `what`, cada uno lo lee en su idioma.
 */
export async function shareRoll(campaignId: string, roll: DiceRoll, author = '', visibility: 'public' | 'dm' = 'public', what?: RollWhat) {
  const { label, total, detail, natural } = roll;
  const params = { author: author || undefined, label: label || undefined, what, total, detail, natural: natural ?? undefined };
  await runTransaction(db, async (tx) => logActivity(tx, campaignId, { kind: 'roll', params }, visibility, rollMessage(roll, author)));
}
