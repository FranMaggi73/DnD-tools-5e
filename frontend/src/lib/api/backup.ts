import { collection, deleteField, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, Timestamp, where, writeBatch, type WriteBatch } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { encodePools, publicCharacter, resourcePools, templateCreatures } from '$lib/rules/tablePlay';
import { encodeSheetRules, normalizeHealth } from '$lib/rules/2024';
import type { Backup, CampaignCopy, CharacterCopy, ItemCopy, NoteCopy, TemplateCopy } from '$lib/rules/backup';
import type { Campaign, CampaignMember, Character, Note } from '$lib/types';
import type { InventoryItem } from './inventory';
import { logActivity } from './activity';
import { characterFields } from './characterFields';
import { requireOutOfCombat } from './characterState';
import { currentUser, encodeSkills, fromDoc, list, read, writePublicCharacter } from './firestore';
import { sparkInventory } from './sparkInventory';

const now = () => Timestamp.now();

// ----- Descargar -----

function itemCopy({ id, characterId, campaignId, createdAt, updatedAt, ...item }: InventoryItem): ItemCopy {
  return item;
}
async function copyCharacter(character: Character, playerName: string): Promise<CharacterCopy> {
  const [{ items, currency }, resources] = await Promise.all([sparkInventory.getInventory(character.id), getDoc(doc(db, 'character_resources', character.id))]);
  const { name, level, maxHp, armorClass, initiative, speed, abilityScores, savingThrows, skills, build, currentHp, temporaryHp, conditions, deathSaves, rules } = character;
  const saved = resources.data();
  return {
    userId: character.userId, playerName,
    form: { name, class: character.class, level, maxHp, armorClass, initiative, speed, abilityScores, savingThrows, skills, build },
    health: { currentHp, temporaryHp, conditions, deathSaves, rules },
    items: items.map(itemCopy), currency,
    pools: saved?.instanceId === (character.instanceId || '') ? resourcePools(saved?.poolsJson) : []
  };
}

// ----- Volver a cargar -----

/** Guarda en tandas: Firestore no acepta escrituras sin límite de una sola vez. */
async function inBatches(operations: ((batch: WriteBatch) => void)[]) {
  for (let offset = 0; offset < operations.length; offset += 200) {
    const batch = writeBatch(db);
    operations.slice(offset, offset + 200).forEach((write) => write(batch));
    await batch.commit();
  }
}
const templateJson = (template: TemplateCopy) => JSON.stringify(templateCreatures(template.creatures.map((row) => ({ ...row, showStats: !row.hideStats }))).map((row) => ({ ...row, showStats: !row.hideStats })));
const noteKey = (note: Pick<Note, 'title' | 'content' | 'category' | 'isShared'>) => JSON.stringify([note.title, note.content, note.category, note.isShared]);

export interface RestoreChoice { characters: string[]; templates: boolean; notes: boolean }
export interface RestoreReport { characters: string[]; templates: number; notes: number; failed: { name: string; reason: string }[] }

export const backupApi = {
  async exportCharacter(id: string): Promise<Backup> {
    const character = await read<Character>('characters', id);
    const mine = character.userId === currentUser().uid;
    return { kind: 'character', createdAt: new Date().toISOString(), character: await copyCharacter(character, mine ? currentUser().displayName || '' : '') };
  },

  /** Todo lo que el DM puede leer. Las notas personales de los jugadores no están: tampoco las ve él. */
  async exportCampaign(id: string): Promise<Backup> {
    const [campaign, characters, members, templates, own, shared] = await Promise.all([
      read<Campaign>('events', id),
      list<Character>('characters', where('campaignId', '==', id)),
      list<CampaignMember>('event_members', where('campaignId', '==', id)),
      list<{ name: string; creaturesJson: string }>('encounter_templates', where('campaignId', '==', id)),
      list<Note>('notes', where('campaignId', '==', id), where('authorId', '==', currentUser().uid)),
      list<Note>('notes', where('campaignId', '==', id), where('isShared', '==', true))
    ]);
    const notes = [...new Map([...own, ...shared].map((note) => [note.id, note])).values()];
    return {
      kind: 'campaign', createdAt: new Date().toISOString(),
      campaign: {
        name: campaign.name, openBestiary: campaign.openBestiary === true,
        characters: await Promise.all(characters.map((character) => copyCharacter(character, members.find((member) => member.userId === character.userId)?.userName || ''))),
        templates: templates.map(({ name, creaturesJson }) => ({ name, creatures: templateCreatures(creaturesJson) })),
        notes: notes.map(({ title, content, isShared, category, tags, createdAt, updatedAt }): NoteCopy => ({ title, content, isShared, category, tags, createdAt, updatedAt }))
      }
    };
  },

  /** Deja el personaje de esa persona igual que en la copia, exista o no. Lo que tenía se reemplaza. */
  async restoreCharacter(campaignId: string, userId: string, copy: CharacterCopy) {
    const id = `${userId}_${campaignId}`;
    const ref = doc(db, 'characters', id);
    const { build } = copy.form;
    const fields = characterFields(copy.form);
    const health = normalizeHealth({ ...copy.health, maxHp: fields.maxHp });
    const { skills, ...stored } = fields;
    const sheet = {
      ...stored, skillRanks: encodeSkills(skills), currentHp: health.currentHp, temporaryHp: health.temporaryHp, conditions: health.conditions, deathSaves: health.deathSaves,
      rules: encodeSheetRules({ ...health.rules, hitDieSize: build?.hitDie || health.rules.hitDieSize })
    };
    const before = (await getDoc(ref)).exists() ? await getDocs(query(collection(db, 'inventory_items'), where('characterId', '==', id))) : null;
    let instanceId = '';
    let revision = 0;
    await runTransaction(db, async (tx) => {
      const snapshot = await tx.get(ref);
      const summary = { ...fields, ...health, id, campaignId, userId, rules: health.rules };
      if (snapshot.exists()) {
        const previous = fromDoc<Character>(snapshot);
        await requireOutOfCombat(tx, previous);
        instanceId = previous.instanceId || '';
        const resources = await tx.get(doc(db, 'character_resources', id));
        revision = resources.data()?.revision || 0;
        tx.update(ref, { ...sheet, skills: deleteField(), updatedAt: now() });
        writePublicCharacter(tx, summary);
        logActivity(tx, campaignId, `${fields.name}: se volvió a cargar desde una copia.`);
      } else {
        instanceId = doc(collection(db, 'characters')).id;
        tx.set(ref, { ...sheet, id, campaignId, userId, instanceId, imageUrl: '', createdAt: now(), updatedAt: now() });
        tx.set(doc(db, 'character_public', id), publicCharacter(summary));
      }
    });
    // Los objetos nuevos van antes de quitar los anteriores: si se corta en el medio, sobra algo pero no se pierde nada.
    await inBatches([
      (batch) => batch.set(doc(db, 'character_resources', id), { characterId: id, campaignId, instanceId, poolsJson: encodePools(copy.pools), revision: revision + 1, updatedAt: serverTimestamp() }),
      (batch) => batch.set(doc(db, 'currencies', id), copy.currency),
      ...copy.items.map((item) => (batch: WriteBatch) => {
        const target = doc(db, 'inventory_items', `${id}_${doc(collection(db, 'inventory_items')).id}`);
        batch.set(target, { ...item, id: target.id, characterId: id, campaignId, createdAt: now(), updatedAt: now() });
      }),
      ...(before?.docs || []).map((entry) => (batch: WriteBatch) => { batch.delete(entry.ref); })
    ]);
    return read<Character>('characters', id);
  },

  /**
   * Trae a esta campaña lo elegido de la copia. Las plantillas y las notas se suman a las que hay, sin repetir las
   * iguales. Un personaje que falla no frena a los demás: el informe dice cuál fue y por qué.
   */
  async restoreCampaign(campaignId: string, copy: CampaignCopy, choice: RestoreChoice): Promise<RestoreReport> {
    const report: RestoreReport = { characters: [], templates: 0, notes: 0, failed: [] };
    for (const character of copy.characters.filter((entry) => choice.characters.includes(entry.userId))) {
      try {
        await backupApi.restoreCharacter(campaignId, character.userId, character);
        report.characters.push(character.form.name);
      } catch (cause) {
        report.failed.push({ name: character.form.name, reason: cause instanceof Error ? cause.message : 'No se pudo cargar.' });
      }
    }
    if (choice.templates && copy.templates.length) {
      const saved = new Set((await list<{ name: string; creaturesJson: string }>('encounter_templates', where('campaignId', '==', campaignId))).map((entry) => `${entry.name}\n${entry.creaturesJson}`));
      const fresh = copy.templates.map((template) => ({ name: template.name, creaturesJson: templateJson(template) })).filter((entry) => !saved.has(`${entry.name}\n${entry.creaturesJson}`));
      await inBatches(fresh.map((entry) => (batch) => {
        const target = doc(collection(db, 'encounter_templates'));
        batch.set(target, { ...entry, id: target.id, campaignId, updatedAt: serverTimestamp() });
      }));
      report.templates = fresh.length;
    }
    if (choice.notes && copy.notes.length) {
      const user = currentUser();
      const saved = new Set((await list<Note>('notes', where('campaignId', '==', campaignId), where('authorId', '==', user.uid))).map(noteKey));
      const fresh = copy.notes.filter((note) => !saved.has(noteKey(note)));
      await inBatches(fresh.map((note) => (batch) => {
        const target = doc(collection(db, 'notes'));
        batch.set(target, { ...note, id: target.id, campaignId, authorId: user.uid, authorName: user.displayName || 'DM',
          createdAt: Timestamp.fromDate(new Date(note.createdAt)), updatedAt: Timestamp.fromDate(new Date(note.updatedAt)) });
      }));
      report.notes = fresh.length;
    }
    return report;
  }
};
