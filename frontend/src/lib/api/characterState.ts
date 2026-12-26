import {readResources,writeResources} from './resources';
import {encodeBuild,normalizeBuild} from '$lib/rules/characterBuilder';
import {DIE_SIZES,hitDicePools} from '$lib/rules/classes';
import {recoverPools} from '$lib/rules/tablePlay';
import {logActivity} from './activity';
import { collection, deleteField, doc, getDocs, query, runTransaction, Timestamp, where, type Transaction } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { m } from '$lib/i18n';
import { currentUser, encodeSkills, fromDoc, read, writePublicCharacter } from './firestore';
import type { Character } from '$lib/types';
import type { QuickAction } from '$lib/rules/quickActions';
import { applyHealthAction, encodeSheetRules, rest, normalizeHealth, type CharacterRules, type HealthAction } from '$lib/rules/2024';

export async function requireOutOfCombat(tx: Transaction, character: Character) {
  const campaign = await tx.get(doc(db, 'events', character.campaignId));
  const id = campaign.data()?.activeEncounterId;
  if (!id) return;
  const encounter = await tx.get(doc(db, 'encounters', id));
  let participating: boolean;
  if (encounter.data()?.publicVersion >= 1) {
    participating = (encounter.data()?.characterIds || []).includes(character.id);
  } else {
    if (campaign.data()?.dmId !== currentUser().uid) throw new Error(m.characters.errors.openCombatFirst);
    const fighters = await getDocs(query(collection(db, 'combatants'), where('encounterId', '==', id)));
    participating = fighters.docs.some(entry => entry.data().characterId === character.id);
  }
  if (participating) {
    throw new Error(m.characters.errors.inCombat);
  }
}
function healthFields(character: Character) {
  const { currentHp, temporaryHp, deathSaves, conditions, rules } = normalizeHealth(character);
  return { currentHp, temporaryHp, deathSaves, conditions, rules: encodeSheetRules(rules), skillRanks: encodeSkills(character.skills), skills: deleteField(), updatedAt: Timestamp.now() };
}
function save(tx: Transaction, character: Character, extra: { buildJson?: string } = {}) {
  const fields = healthFields(character);
  tx.update(doc(db, 'characters', character.id), { ...fields, ...extra });
  writePublicCharacter(tx, { ...character, currentHp: fields.currentHp, temporaryHp: fields.temporaryHp, conditions: fields.conditions, rules: normalizeHealth(character).rules });
}
export const characterStateApi = {
  async applyCharacterHealth(id: string, action: HealthAction) {
    await runTransaction(db, async tx => {
      const ref = doc(db, 'characters', id);
      const character = fromDoc<Character>(await tx.get(ref));
      await requireOutOfCombat(tx, character);
      const next=applyHealthAction(character,action);
      save(tx, { ...character, ...next });
      logActivity(tx,character.campaignId,{ kind: 'health', params: { name: character.name, from: character.currentHp, to: next.currentHp, temporary: next.temporaryHp } });
    });
    return read<Character>('characters', id);
  },
  async updateCharacterRules(id: string, fields: Partial<Pick<CharacterRules, 'hitDieSize' | 'resistances' | 'vulnerabilities' | 'immunities'>>) {
    await runTransaction(db, async tx => {
      const ref = doc(db, 'characters', id);
      const character = fromDoc<Character>(await tx.get(ref));
      await requireOutOfCombat(tx, character);
      save(tx, { ...character, rules: { ...character.rules, ...fields } });
    });
    return read<Character>('characters', id);
  },
  /** Cuántos objetos más, o menos, deja sintonizar la mesa respecto de la regla. */
  async setAttunementExtra(id: string, attunementExtra: number) {
    if (!Number.isInteger(attunementExtra) || attunementExtra < -10 || attunementExtra > 20) throw new Error(m.characters.errors.attunementRange);
    await runTransaction(db, async tx => {
      const ref = doc(db, 'characters', id);
      const character = fromDoc<Character>(await tx.get(ref));
      tx.update(ref, { buildJson: encodeBuild({ ...normalizeBuild(character.build), attunementExtra }), updatedAt: Timestamp.now() });
      logActivity(tx,character.campaignId,{ kind: 'attunementLimit', params: { name: character.name, extra: attunementExtra } });
    });
  },
  /** Las acciones a mano en la ficha de combate. Con `null`, vuelve a la selección inicial. */
  async setQuickActions(id: string, quick: QuickAction[] | null) {
    await runTransaction(db, async tx => {
      const ref = doc(db, 'characters', id);
      const { quick: previous, ...build } = normalizeBuild(fromDoc<Character>(await tx.get(ref)).build);
      tx.update(ref, { buildJson: encodeBuild({ ...build, ...(quick ? { quick } : {}) }), updatedAt: Timestamp.now() });
    });
  },
  /** La CA de la ficha, junto con lo que se le suma aparte de la armadura. */
  async setArmorClass(id: string, armorClass: number, armorExtra: number) {
    if (!Number.isInteger(armorExtra) || armorExtra < -10 || armorExtra > 20) throw new Error(m.characters.errors.armorExtraRange);
    if (!Number.isInteger(armorClass) || armorClass < 1 || armorClass > 99) throw new Error(m.characters.errors.armorRange);
    await runTransaction(db, async tx => {
      const ref = doc(db, 'characters', id);
      const character = fromDoc<Character>(await tx.get(ref));
      await requireOutOfCombat(tx, character);
      tx.update(ref, { armorClass, buildJson: encodeBuild({ ...normalizeBuild(character.build), armorExtra }), updatedAt: Timestamp.now() });
      writePublicCharacter(tx, { ...character, armorClass });
      if (armorClass !== character.armorClass) logActivity(tx,character.campaignId,{ kind: 'armor', params: { name: character.name, from: character.armorClass, to: armorClass } });
    });
  },
  /** `count` es cuántos dados gastar, o cuántos de cada tamaño si tiene más de una clase. */
  async restCharacter(id: string, kind: 'short' | 'long', count: number | Record<number, number> = 0) {
    // Generate once, outside the retried callback, so a retry never rerolls the rest.
    const character = await read<Character>('characters', id);
    const wanted = typeof count === 'number' ? { [hitDicePools(character)[0].size]: count } : count;
    if (Object.values(wanted).some(amount => !Number.isInteger(amount) || amount < 0 || amount > 20)) throw new Error(m.characters.errors.diceCount);
    const sizes = kind === 'short' ? Object.entries(wanted).flatMap(([size, amount]) => Array<number>(amount).fill(Number(size))) : [];
    const rolls = sizes.map(size => Math.floor(Math.random() * size) + 1);
    await runTransaction(db, async tx => {
      const ref = doc(db, 'characters', id);
      const latest = fromDoc<Character>(await tx.get(ref));
      const pools = hitDicePools(latest);
      if (Object.entries(wanted).some(([size, amount]) => amount && !pools.some(pool => pool.size === Number(size)))) throw new Error(m.characters.errors.hitDieChanged);
      if (kind === 'short' && pools.some(pool => (wanted[pool.size] || 0) > pool.left)) throw new Error(m.rules.health.hitDiceLeft);
      await requireOutOfCombat(tx, latest);
      const resources = await readResources(tx,latest);
      const next = rest(latest, latest.level, latest.abilityScores.constitution, kind, rolls, sizes);
      const spent = DIE_SIZES.map(size => { const pool = pools.find(entry => entry.size === size); return pool && kind === 'short' ? pool.max - pool.left + (wanted[size] || 0) : 0; });
      save(tx, { ...latest, ...next }, pools.length > 1 ? { buildJson: encodeBuild({ ...normalizeBuild(latest.build), hitDiceSpent: spent }) } : {});
      writeResources(tx,latest,resources,recoverPools(resources.pools,kind));
      logActivity(tx,latest.campaignId,{ kind: 'rest', params: { name: latest.name, long: kind === 'long' } });
    });
    return { character: await read<Character>('characters', id), rolls };
  }
};
