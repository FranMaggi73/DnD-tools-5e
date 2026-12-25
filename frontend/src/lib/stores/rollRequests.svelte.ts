import { compareText } from '$lib/i18n/format';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { fromDoc } from '$lib/api/firestore';
import { isFresh, readCreatures, type RollAnswer, type RollRequest, type RollSecret, type RollSubject } from '$lib/rules/rollRequest';
import type { Character } from '$lib/types';

/** Lo que el DM ya eligió antes de abrir la ventana para pedir una tirada. */
export type AskPreset = Partial<RollSubject> & { characterIds?: string[] };

/**
 * El pedido de tirada abierto en la campaña. El jugador recibe los suyos y su respuesta; el DM, además, la dificultad,
 * las respuestas de todos y las fichas. Las fichas y las respuestas se escuchan solo mientras hacen falta.
 */
class RollRequests {
  request = $state.raw<RollRequest | null>(null);
  secret = $state.raw<RollSecret | null>(null);
  answers = $state.raw<RollAnswer[]>([]);
  characters = $state.raw<Character[]>([]);
  /** Ya se sabe si contestó: antes de eso no se ofrece tirar. */
  ready = $state(false);
  isDM = $state(false);
  /** La ventana del DM para armar un pedido. */
  asking = $state.raw<AskPreset | null>(null);
  /** El DM va a repartir el daño según lo que salió. */
  sharing = $state(false);

  current = $derived(this.answers.filter((answer) => answer.requestId === this.request?.requestId));
  asked = $derived(this.characters.filter((character) => this.request?.playerIds.includes(character.userId)));

  watchRequest(campaignId: string, uid: string, isDM: boolean): () => void {
    this.isDM = isDM;
    const take = (data: RollRequest | null) => {
      this.request = data && isFresh(data) ? data : null;
      if (!this.request) this.sharing = false;
    };
    const failed = (cause: Error) => console.error('No se pudieron leer las tiradas pedidas:', cause);
    // La hora la pone el servidor: hasta que contesta, se usa la estimada.
    const read = (entry: Parameters<typeof fromDoc>[0]) => fromDoc<RollRequest>(entry);
    const stops = isDM
      ? [
          onSnapshot(doc(db, 'roll_requests', campaignId), (entry) => take(entry.exists() ? read(entry) : null), failed),
          onSnapshot(doc(db, 'roll_secrets', campaignId), (entry) => {
            const data = entry.data();
            this.secret = data ? { requestId: data.requestId, dc: data.dc ?? null, creatures: readCreatures(data.creaturesJson) } : null;
          }, failed)
        ]
      : [onSnapshot(query(collection(db, 'roll_requests'), where('campaignId', '==', campaignId), where('playerIds', 'array-contains', uid)), (rows) => take(rows.empty ? null : read(rows.docs[0])), failed)];
    return () => {
      stops.forEach((stop) => stop());
      this.request = this.secret = this.asking = null;
      this.sharing = false;
    };
  }
  watchSheets(campaignId: string, uid: string, isDM: boolean): () => void {
    const failed = (cause: Error) => console.error('No se pudieron leer las fichas:', cause);
    let stopAnswer = () => {};
    let watched = '';
    const stops = [
      onSnapshot(query(collection(db, 'characters'), where('campaignId', '==', campaignId), ...(isDM ? [] : [where('userId', '==', uid)])), (rows) => {
        this.characters = rows.docs.map((entry) => fromDoc<Character>(entry)).sort((a, b) => compareText(a.name, b.name));
        const mine = this.characters[0]?.id || '';
        if (isDM || mine === watched) return;
        watched = mine;
        stopAnswer();
        if (mine) stopAnswer = onSnapshot(doc(db, 'roll_answers', mine), (entry) => {
          this.answers = entry.exists() ? [fromDoc<RollAnswer>(entry)] : [];
          this.ready = true;
        }, failed);
      }, failed),
      ...(isDM ? [onSnapshot(query(collection(db, 'roll_answers'), where('campaignId', '==', campaignId)), (rows) => {
        this.answers = rows.docs.map((entry) => fromDoc<RollAnswer>(entry));
        this.ready = true;
      }, failed)] : [])
    ];
    return () => {
      stops.forEach((stop) => stop());
      stopAnswer();
      this.characters = [];
      this.answers = [];
      this.ready = false;
    };
  }
}
export const rollRequests = new RollRequests();
