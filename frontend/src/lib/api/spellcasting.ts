import { deleteField, doc, runTransaction, Timestamp, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { applyHealthAction, isIncapacitated } from '$lib/rules/2024';
import { castSource, sourceLabel } from '$lib/rules/spellcasting';
import type { Campaign, Character, Encounter } from '$lib/types';
import { logActivity } from './activity';
import { sheetHealth } from './combat';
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

/** El combatiente de este personaje en el combate en curso, o '' si no está peleando. */
async function fighterOf(tx: Transaction, character: Character) {
  const campaign = fromDoc<Campaign & { activeEncounterId?: string }>(await tx.get(doc(db, 'events', character.campaignId)));
  if (!campaign.activeEncounterId) return '';
  const encounter = fromDoc<Encounter>(await tx.get(doc(db, 'encounters', campaign.activeEncounterId)));
  return encounter.characterIds?.includes(character.id) ? `${encounter.id}_${character.id}` : '';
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
      if (isIncapacitated(character)) throw new Error('No puede lanzar hechizos: está incapacitado.');
      const fighterId = cast.concentration ? await fighterOf(tx, character) : '';
      const resources = cast.poolId ? await readResources(tx, character) : null;
      const pool = resources?.pools.find((entry) => entry.id === cast.poolId);
      const source = pool ? castSource(pool) : null;
      if (cast.poolId && (!pool || !source)) throw new Error('Ese contador de espacios ya no existe.');
      if (pool && !pool.current) throw new Error(`No quedan usos de ${pool.name}.`);
      if (source && source.level < cast.level) throw new Error('Ese espacio es de un nivel más bajo que el hechizo.');
      if (cast.level > 0 && !cast.poolId && !cast.free) throw new Error('Elegí con qué espacio lanzarlo.');
      if (cast.concentration && character.rules.concentrationSaveDC !== null) throw new Error('Primero resolvé la salvación de concentración pendiente.');
      if (resources && pool) writeResources(tx, character, resources, resources.pools.map((entry) => (entry === pool ? { ...entry, current: entry.current - 1 } : entry)));
      const previous = character.rules.concentration;
      if (cast.concentration) writeConcentration(tx, character, fighterId, cast.name);
      const how = source ? ` con ${sourceLabel(source).replace(/^Espacio/, 'un espacio').replace(/^Arcanum/, 'su arcanum')}` : cast.free === 'ritual' ? ' como ritual' : cast.level > 0 ? ' sin gastar un espacio' : '';
      logActivity(tx, character.campaignId, `${character.name} lanzó ${cast.name}${how}.${cast.concentration && previous && previous !== cast.name ? ` Dejó de concentrarse en ${previous}.` : ''}`);
    });
    return read<Character>('characters', characterId);
  },

  /** Soltar la concentración se puede en cualquier momento, sin usar una acción. */
  async endConcentration(characterId: string) {
    await runTransaction(db, async (tx) => {
      const character = fromDoc<Character>(await tx.get(doc(db, 'characters', characterId)));
      const { concentration, concentrationSaveDC } = character.rules;
      if (!concentration) return;
      if (concentrationSaveDC !== null) throw new Error('Primero resolvé la salvación de concentración pendiente.');
      writeConcentration(tx, character, await fighterOf(tx, character), '');
      logActivity(tx, character.campaignId, `${character.name} dejó de concentrarse en ${concentration}.`);
    });
    return read<Character>('characters', characterId);
  }
};
