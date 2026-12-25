import { deleteField, doc, runTransaction, Timestamp, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { applyHealthAction, isIncapacitated } from '$lib/rules/2024';
import { m } from '$lib/i18n';
import { poolLabel } from '$lib/rules/classResources';
import { castSource } from '$lib/rules/spellcasting';
import type { Character } from '$lib/types';
import { logActivity } from './activity';
import { fighterOf, sheetHealth } from './combat';
import { encodeSkills, fromDoc, read, writePublicCharacter } from './firestore';
import { readResources, writeResources } from './resources';

export interface Cast {
  name: string;
  level: number;
  /** El contador del que sale el espacio, o '' si no gasta ninguno. */
  poolId: string;
  /** Por qué no gasta: es un truco, lo lanza como ritual, o se lo permite un rasgo o un objeto. */
  free?: 'ritual' | 'other';
  concentration: boolean;
}

/** La concentración se guarda en la ficha y, si está peleando, también en su combatiente, que es lo que mira el DM. */
function writeConcentration(tx: Transaction, character: Character, fighterId: string, name: string) {
  const next = applyHealthAction(character, { type: 'concentration', name });
  if (fighterId) tx.update(doc(db, 'combatants', fighterId), { 'rules.concentration': next.rules.concentration, 'rules.concentrationSaveDC': null });
  tx.update(doc(db, 'characters', character.id), { ...sheetHealth(next), skillRanks: encodeSkills(character.skills), skills: deleteField(), updatedAt: Timestamp.now() });
  writePublicCharacter(tx, { ...character, ...next });
}

export const spellcastingApi = {
  /** Gasta el espacio y empieza la concentración en un solo paso: o pasan las dos cosas o ninguna. */
  async castSpell(characterId: string, cast: Cast) {
    await runTransaction(db, async (tx) => {
      const character = fromDoc<Character>(await tx.get(doc(db, 'characters', characterId)));
      if (isIncapacitated(character)) throw new Error(m.builder.cast.incapacitated);
      const fighterId = cast.concentration ? await fighterOf(tx, character) : '';
      const resources = cast.poolId ? await readResources(tx, character) : null;
      const pool = resources?.pools.find((entry) => entry.id === cast.poolId);
      const source = pool ? castSource(pool) : null;
      if (cast.poolId && (!pool || !source)) throw new Error(m.builder.cast.counterGone);
      if (pool && !pool.current) throw new Error(m.builder.cast.noUses(poolLabel(pool)));
      if (source && source.level < cast.level) throw new Error(m.builder.cast.slotTooLow);
      if (cast.level > 0 && !cast.poolId && !cast.free) throw new Error(m.builder.cast.chooseSlot);
      if (cast.concentration && character.rules.concentrationSaveDC !== null) throw new Error(m.builder.cast.pendingConcentration);
      if (resources && pool) writeResources(tx, character, resources, resources.pools.map((entry) => (entry === pool ? { ...entry, current: entry.current - 1 } : entry)));
      const previous = character.rules.concentration;
      if (cast.concentration) writeConcentration(tx, character, fighterId, cast.name);
      const how = source ? source.kind : cast.free === 'ritual' ? 'ritual' : cast.level > 0 ? 'free' : undefined;
      const stopped = cast.concentration && previous && previous !== cast.name ? previous : undefined;
      logActivity(tx, character.campaignId, { kind: 'cast', params: { name: character.name, spell: cast.name, how, level: source?.level, stopped } });
    });
    return read<Character>('characters', characterId);
  },

  /** Soltar la concentración se puede en cualquier momento, sin usar una acción. */
  async endConcentration(characterId: string) {
    await runTransaction(db, async (tx) => {
      const character = fromDoc<Character>(await tx.get(doc(db, 'characters', characterId)));
      const { concentration, concentrationSaveDC } = character.rules;
      if (!concentration) return;
      if (concentrationSaveDC !== null) throw new Error(m.builder.cast.pendingConcentration);
      writeConcentration(tx, character, await fighterOf(tx, character), '');
      logActivity(tx, character.campaignId, { kind: 'concentrationEnded', params: { name: character.name, spell: concentration } });
    });
    return read<Character>('characters', characterId);
  }
};
