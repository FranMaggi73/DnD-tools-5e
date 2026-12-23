import { doc, runTransaction, Timestamp, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { encodeBuild, normalizeBuild, type BuildRef } from '$lib/rules/characterBuilder';
import { isIncapacitated } from '$lib/rules/2024';
import { armorOf, makeForm, wildShapePool, type Form } from '$lib/rules/forms';
import type { Character, Monster } from '$lib/types';
import { logActivity } from './activity';
import { fighterOf } from './combat';
import { fromDoc, writePublicCharacter } from './firestore';
import { readResources, writeResources } from './resources';

/** La ficha y, si está peleando, su combatiente: ahí se llevan la CA y la vida temporal de este combate. */
function write(tx: Transaction, character: Character, fighter: { id: string; shown: any } | null, form: Form | null, armorClass: number, temporaryHp: number, knownForms?: BuildRef[]) {
  const build = normalizeBuild(character.build);
  const { form: previous, ...own } = build;
  tx.update(doc(db, 'characters', character.id), { temporaryHp, buildJson: encodeBuild({ ...own, ...(form ? { form } : {}), ...(knownForms ? { knownForms } : {}) }), updatedAt: Timestamp.now() });
  writePublicCharacter(tx, { ...character, temporaryHp });
  if (!fighter) return;
  tx.update(doc(db, 'combatants', fighter.id), { armorClass, temporaryHp });
  if (fighter.shown && fighter.shown.armorClass !== null) tx.update(doc(db, 'combat_public', fighter.id), { armorClass });
}
async function readFighter(tx: Transaction, character: Character) {
  const id = await fighterOf(tx, character);
  if (!id) return null;
  // El jugador no lee su combatiente, que guarda datos del DM: mira lo mismo que ve la mesa.
  const shown = await tx.get(doc(db, 'combat_public', id));
  return { id, shown: shown.exists() ? shown.data() : null };
}

export const formsApi = {
  /** Toma la forma de una bestia. La ficha propia no cambia: vuelve sola al terminar. */
  async takeForm(characterId: string, monster: Monster, options: { kind: Form['kind']; temporaryHp: number; spend?: boolean; remember?: boolean }) {
    if (!Number.isInteger(options.temporaryHp) || options.temporaryHp < 0 || options.temporaryHp > 999) throw new Error('La vida temporal va de 0 a 999.');
    await runTransaction(db, async (tx) => {
      const character = fromDoc<Character>(await tx.get(doc(db, 'characters', characterId)));
      if (character.rules.lifeState !== 'alive') throw new Error('Sin vida no puede transformarse.');
      if (options.kind === 'wild' && isIncapacitated(character)) throw new Error('No puede transformarse: está incapacitado.');
      const fighter = await readFighter(tx, character);
      const resources = options.spend ? await readResources(tx, character) : null;
      const pool = resources && wildShapePool(character, resources.pools);
      if (options.spend && !pool) throw new Error('No tiene un contador de Forma salvaje. Agregalo en Recursos o transformate sin gastarlo.');
      if (pool && !pool.current) throw new Error('No le quedan usos de Forma salvaje.');
      const previous = character.build?.form;
      const before = previous ? previous.armorBefore : fighter?.shown?.armorClass ?? null;
      const form = { ...makeForm(character, monster, options.kind), armorBefore: before === character.armorClass ? null : before };
      // La vida temporal no se suma: queda la más alta. La de una forma anterior termina con ella.
      const kept = previous?.bound ? 0 : character.temporaryHp;
      const { knownForms } = normalizeBuild(character.build);
      const known = options.remember && !knownForms.some((entry) => entry.key === monster.slug) ? [...knownForms, { key: monster.slug, name: monster.name }].slice(-20) : undefined;
      write(tx, character, fighter, form, form.armorClass, Math.max(kept, options.temporaryHp), known);
      if (resources && pool) writeResources(tx, character, resources, resources.pools.map((entry) => (entry === pool ? { ...entry, current: entry.current - 1 } : entry)));
      logActivity(tx, character.campaignId, `${character.name} tomó la forma de ${monster.name}${options.kind === 'wild' ? '' : ' por un conjuro'}.`);
    });
  },
  async leaveForm(characterId: string) {
    await runTransaction(db, async (tx) => {
      const character = fromDoc<Character>(await tx.get(doc(db, 'characters', characterId)));
      const form = character.build?.form;
      if (!form) return;
      const fighter = await readFighter(tx, character);
      write(tx, character, fighter, null, form.armorBefore ?? character.armorClass, form.bound ? 0 : character.temporaryHp);
      logActivity(tx, character.campaignId, `${character.name} dejó la forma de ${form.name}.`);
    });
  },
  /** Saca una de las formas conocidas. */
  async forgetForm(characterId: string, key: string) {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'characters', characterId);
      const build = normalizeBuild(fromDoc<Character>(await tx.get(ref)).build);
      tx.update(ref, { buildJson: encodeBuild({ ...build, knownForms: build.knownForms.filter((entry) => entry.key !== key) }), updatedAt: Timestamp.now() });
    });
  }
};
