import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { fromDoc } from '$lib/api/firestore';
import type { Note } from '$lib/types';

/** Lo que el DM le mandó solo a esta persona en la campaña abierta, y hasta dónde lo leyó en este dispositivo. */
class PrivateNotes {
  list = $state.raw<Note[]>([]);
  seen = $state('');
  unread = $derived(this.list.filter((note) => note.updatedAt > this.seen).length);
  #key = '';

  watch(campaignId: string, uid: string): () => void {
    this.#key = `notas-leidas-${campaignId}-${uid}`;
    this.seen = localStorage.getItem(this.#key) || '';
    const mine = query(collection(db, 'notes'), where('campaignId', '==', campaignId), where('recipientId', '==', uid));
    const stop = onSnapshot(mine, (snapshot) => (this.list = snapshot.docs.map((entry) => fromDoc<Note>(entry))), (cause) => console.error('No se pudieron leer las notas del DM:', cause));
    return () => { stop(); this.list = []; };
  }
  markSeen() {
    const last = this.list.reduce((latest, note) => (note.updatedAt > latest ? note.updatedAt : latest), this.seen);
    if (last === this.seen) return;
    this.seen = last;
    localStorage.setItem(this.#key, last);
  }
}
export const privateNotes = new PrivateNotes();
