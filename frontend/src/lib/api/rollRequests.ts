import { collection, deleteDoc, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { requestLabel, type CreatureRoll, type RollRequest, type RollSubject } from '$lib/rules/rollRequest';
import type { DiceRoll, RollMode } from '$lib/rules/dice';
import type { Character } from '$lib/types';
import { logActivity } from './activity';

// El pedido lo leen solo los jugadores a los que se les pide. La dificultad y las salvaciones de las criaturas van
// aparte, en `roll_secrets`, que lee solo el DM. Cada personaje tiene una sola respuesta: la del último pedido.

export interface AskRoll extends RollSubject {
  reason?: string;
  mode?: RollMode;
  dc?: number | null;
  showDc?: boolean;
  characters: Pick<Character, 'id' | 'userId' | 'name'>[];
  creatures?: CreatureRoll[];
  encounterId?: string;
}

export const rollRequestApi = {
  async askRoll(campaignId: string, { kind, key, reason = '', mode = 'normal', dc = null, showDc = false, characters, creatures = [], encounterId = '' }: AskRoll): Promise<string> {
    if (!characters.length) throw new Error('Elegí al menos un personaje.');
    if (dc !== null && (!Number.isInteger(dc) || dc < 1 || dc > 40)) throw new Error('La dificultad va de 1 a 40.');
    const requestId = doc(collection(db, 'roll_requests')).id;
    const playerIds = [...new Set(characters.map((character) => character.userId))];
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'roll_requests', campaignId), { campaignId, requestId, kind, key, reason: reason.trim().slice(0, 100), mode, dc: showDc ? dc : null, playerIds, encounterId, createdAt: serverTimestamp() });
      tx.set(doc(db, 'roll_secrets', campaignId), { campaignId, requestId, dc, creaturesJson: JSON.stringify(creatures.slice(0, 60)), updatedAt: serverTimestamp() });
      logActivity(tx, campaignId, `Pidió ${requestLabel({ kind, key }).toLowerCase()}${dc === null ? '' : `, CD ${dc}`}, a ${characters.map((character) => character.name).join(', ')}.`, 'dm');
    });
    return requestId;
  },

  /** La contesta quien juega el personaje, una sola vez, o el DM por quien no está. */
  async answerRoll(character: Pick<Character, 'id' | 'campaignId'>, request: Pick<RollRequest, 'requestId'>, roll: Pick<DiceRoll, 'total' | 'natural' | 'detail'>) {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'roll_answers', character.id), { characterId: character.id, campaignId: character.campaignId, requestId: request.requestId,
        total: roll.total, natural: roll.natural, detail: roll.detail.slice(0, 300), createdAt: serverTimestamp() });
    });
  },
  /** El DM deja que ese personaje vuelva a tirar. */
  rollAgain: (characterId: string) => deleteDoc(doc(db, 'roll_answers', characterId)),

  /** `requestId` evita cerrar uno más nuevo desde una pantalla atrasada. */
  async closeRequest(campaignId: string, requestId: string) {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'roll_requests', campaignId);
      const snapshot = await tx.get(ref);
      if (!snapshot.exists() || snapshot.data().requestId !== requestId) return;
      tx.delete(ref);
      tx.delete(doc(db, 'roll_secrets', campaignId));
    });
  }
};
