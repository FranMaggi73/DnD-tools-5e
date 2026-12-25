import { m } from '$lib/i18n';
import { errorText } from '$lib/i18n/errors';
import { compareText } from '$lib/i18n/format';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '$lib/firebase';
import type { StoredCreature } from '$lib/api/creatures';
import { readCreature } from '$lib/rules/creatures';
import type { Monster } from '$lib/types';

/** Las criaturas que inventó el DM, para el panel y para el buscador de «Agregar». */
class OwnCreatures {
  all = $state.raw<Monster[]>([]);
  #failure = $state.raw<string | null>(null);
  /** Sin el mensaje de Firebase, que viene en inglés y con datos internos. Sigue al idioma elegido. */
  get error() { return this.#failure === null ? '' : errorText({ code: this.#failure }, m.library.own.loadFailed); }

  watch(uid: string): () => void {
    const stop = onSnapshot(query(collection(db, 'dm_creatures'), where('userId', '==', uid)), (rows) => {
      this.#failure = null;
      this.all = rows.docs.flatMap((entry) => {
        const { creatureJson } = entry.data() as StoredCreature;
        try { return [readCreature(entry.id, creatureJson)]; } catch { return []; }
      }).sort((a, b) => compareText(a.name, b.name));
    }, (cause) => (this.#failure = cause.code));
    return () => { stop(); this.all = []; };
  }
  find(text: string): Monster[] {
    const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return this.all.filter((entry) => plain(entry.name).includes(plain(text.trim())));
  }
}
export const ownCreatures = new OwnCreatures();
