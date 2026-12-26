import { collection, deleteField, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, Timestamp, where, writeBatch, type QueryDocumentSnapshot, type WriteBatch } from 'firebase/firestore';
import { db } from '$lib/firebase';
import { m } from '$lib/i18n';
import { errorText } from '$lib/i18n/errors';
import { encodePools, publicCharacter, resourcePools, templateCreatures, type CreatureSpec } from '$lib/rules/tablePlay';
import { encodeSheetRules, normalizeHealth } from '$lib/rules/2024';
import type { Backup, CampaignCopy, CharacterCopy, InventoryCopy, ItemCopy, NoteCopy, TemplateCopy } from '$lib/rules/backup';
import { encodeCreature, isOwn, ownId, ownSlug, readCreature } from '$lib/rules/creatures';
import type { Campaign, CampaignMember, Character, Monster, Note } from '$lib/types';
import type { StoredCreature } from './creatures';
import { calendarApi } from './calendar';
import { fundId, itemsOf } from './holders';
import type { InventoryItem } from './inventory';
import { logActivity } from './activity';
import { characterFields } from './characterFields';
import { requireOutOfCombat } from './characterState';
import { currentUser, encodeSkills, fromDoc, list, read, writePublicCharacter } from './firestore';
import { deleteItems, readSecret, secretDoc, sparkInventory, type ItemSecret } from './sparkInventory';

const now = () => Timestamp.now();

// ----- Descargar -----

function itemCopy({ id, characterId, campaignId, createdAt, updatedAt, ...item }: InventoryItem): ItemCopy {
  return item;
}
async function copyInventory(holderId: string, secrets?: Map<string, ItemSecret>): Promise<InventoryCopy> {
  const { items, currency } = await sparkInventory.getInventory(holderId);
  return {
    ...(secrets ? { withSecrets: true } : {}),
    items: items.map((item) => ({ ...itemCopy(item), ...(secrets?.has(item.id) ? { secret: { ...secrets.get(item.id)!, quantity: item.quantity } } : {}) })), currency
  };
}
async function copyCharacter(character: Character, playerName: string, secrets?: Map<string, ItemSecret>): Promise<CharacterCopy> {
  const [inventory, resources] = await Promise.all([copyInventory(character.id, secrets), getDoc(doc(db, 'character_resources', character.id))]);
  const { name, level, maxHp, armorClass, initiative, speed, abilityScores, savingThrows, skills, build, currentHp, temporaryHp, conditions, deathSaves, rules } = character;
  const saved = resources.data();
  return {
    userId: character.userId, playerName,
    form: { name, class: character.class, level, maxHp, armorClass, initiative, speed, abilityScores, savingThrows, skills, build },
    health: { currentHp, temporaryHp, conditions, deathSaves, rules },
    ...inventory,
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
/** Pone los objetos y las monedas de la copia en lugar de los que había. `more` va en las mismas tandas. */
async function replaceInventory(holderId: string, campaignId: string, copy: InventoryCopy, previous: QueryDocumentSnapshot[], more: ((batch: WriteBatch) => void)[] = []) {
  // La copia de un solo personaje no dice qué son los objetos sin identificar. Los que hay se quedan, porque
  // reemplazarlos borraría lo que reservó el DM; los que ya no están vuelven como objetos comunes.
  const kept = copy.withSecrets ? [] : previous.filter((entry) => entry.data().unidentified);
  const items = copy.items.filter((item) => item.secret || !item.unidentified || !kept.some((entry) => entry.data().name === item.name && entry.data().type === item.type));
  // Los objetos nuevos van antes de quitar los anteriores: si se corta en el medio, sobra algo pero no se pierde nada.
  await inBatches([
    ...more,
    (batch) => batch.set(doc(db, 'currencies', holderId), copy.currency),
    ...items.map(({ secret, unidentified, ...item }) => (batch: WriteBatch) => {
      const target = doc(db, 'inventory_items', `${holderId}_${doc(collection(db, 'inventory_items')).id}`);
      const hides = copy.withSecrets && secret;
      batch.set(target, { ...item, ...(hides ? { unidentified: true } : {}), id: target.id, characterId: holderId, campaignId, createdAt: now(), updatedAt: now() });
      if (hides) batch.set(doc(db, 'item_secrets', target.id), secretDoc(target.id, holderId, campaignId, secret));
    })
  ]);
  await deleteItems(previous.filter((entry) => !kept.includes(entry)));
}
const myCreatures = () => list<StoredCreature>('dm_creatures', where('userId', '==', currentUser().uid));
/** Dónde quedó cada criatura de la copia: la que todavía está, una igual o, si se piden, una nueva. */
async function placeCreatures(copies: Monster[], create: boolean): Promise<{ slugs: Map<string, string>; added: number }> {
  const slugs = new Map<string, string>();
  if (!copies.length) return { slugs, added: 0 };
  const saved = await myCreatures();
  const added: StoredCreature[] = [];
  for (const copy of copies) {
    const sheet = encodeCreature(copy);
    const same = saved.find((entry) => entry.id === ownId(copy.slug)) ?? [...saved, ...added].find((entry) => entry.creatureJson === sheet.creatureJson);
    if (!same && !create) continue;
    const place = same ?? { id: doc(collection(db, 'dm_creatures')).id, userId: currentUser().uid, ...sheet };
    if (!same) added.push(place);
    slugs.set(copy.slug, ownSlug(place.id));
  }
  await inBatches(added.map((entry) => (batch) => batch.set(doc(db, 'dm_creatures', entry.id), { ...entry, updatedAt: serverTimestamp() })));
  return { slugs, added: added.length };
}
const templateJson = (template: TemplateCopy) => JSON.stringify(templateCreatures(template.creatures.map((row) => ({ ...row, showStats: !row.hideStats }))).map((row) => ({ ...row, showStats: !row.hideStats })));
const noteKey = (note: Pick<Note, 'title' | 'content' | 'category' | 'isShared' | 'recipientId'>) => JSON.stringify([note.title, note.content, note.category, note.isShared, note.recipientId || '']);

export interface RestoreChoice { characters: string[]; fund?: boolean; calendar?: boolean; creatures?: boolean; templates: boolean; notes: boolean; maps?: boolean }
export interface RestoreReport { characters: string[]; fund: boolean; calendar: boolean; creatures: number; templates: number; notes: number; maps?: { added: number; left: number }; failed: { name: string; reason: string }[] }

export const backupApi = {
  async exportCharacter(id: string): Promise<Backup> {
    const character = await read<Character>('characters', id);
    const mine = character.userId === currentUser().uid;
    return { kind: 'character', createdAt: new Date().toISOString(), character: await copyCharacter(character, mine ? currentUser().displayName || '' : '') };
  },

  /** Todo lo que el DM puede leer. Las notas personales de los jugadores no están: tampoco las ve él. */
  async exportCampaign(id: string): Promise<Backup> {
    const [campaign, characters, members, templates, own, shared, hidden, creatures, calendar] = await Promise.all([
      read<Campaign>('events', id),
      list<Character>('characters', where('campaignId', '==', id)),
      list<CampaignMember>('event_members', where('campaignId', '==', id)),
      list<{ name: string; creaturesJson: string }>('encounter_templates', where('campaignId', '==', id)),
      list<Note>('notes', where('campaignId', '==', id), where('authorId', '==', currentUser().uid)),
      list<Note>('notes', where('campaignId', '==', id), where('isShared', '==', true)),
      list<{ id: string; itemJson: string }>('item_secrets', where('campaignId', '==', id)),
      myCreatures(),
      calendarApi.copyCalendar(id)
    ]);
    const secrets = new Map(hidden.flatMap(({ id: item, itemJson }) => { const secret = readSecret(itemJson); return secret ? [[item, secret] as const] : []; }));
    const notes = [...new Map([...own, ...shared].map((note) => [note.id, note])).values()];
    const maps = await (await import('./maps')).mapsApi.exportMaps(id);
    return {
      kind: 'campaign', createdAt: new Date().toISOString(),
      campaign: {
        name: campaign.name, openBestiary: campaign.openBestiary === true,
        characters: await Promise.all(characters.map((character) => copyCharacter(character, members.find((member) => member.userId === character.userId)?.userName || '', secrets))),
        fund: await copyInventory(fundId(id), secrets),
        calendar,
        creatures: creatures.map((entry) => readCreature(entry.id, entry.creatureJson)),
        templates: templates.map(({ name, creaturesJson }) => ({ name, creatures: templateCreatures(creaturesJson) })),
        notes: notes.map(({ title, content, isShared, recipientId, recipientName, category, tags, createdAt, updatedAt }): NoteCopy => ({ title, content, isShared, ...(recipientId ? { recipientId, recipientName } : {}), category, tags, createdAt, updatedAt })),
        maps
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
        logActivity(tx, campaignId, { kind: 'characterRestored', params: { name: fields.name } });
      } else {
        instanceId = doc(collection(db, 'characters')).id;
        tx.set(ref, { ...sheet, id, campaignId, userId, instanceId, imageUrl: '', createdAt: now(), updatedAt: now() });
        tx.set(doc(db, 'character_public', id), publicCharacter(summary));
      }
    });
    await replaceInventory(id, campaignId, copy, before?.docs || [], [
      (batch) => batch.set(doc(db, 'character_resources', id), { characterId: id, campaignId, instanceId, poolsJson: encodePools(copy.pools), revision: revision + 1, updatedAt: serverTimestamp() })
    ]);
    return read<Character>('characters', id);
  },

  /**
   * Trae a esta campaña lo elegido de la copia. Las plantillas y las notas se suman a las que hay, sin repetir las
   * iguales. Un personaje que falla no frena a los demás: el informe dice cuál fue y por qué.
   */
  async restoreCampaign(campaignId: string, copy: CampaignCopy, choice: RestoreChoice): Promise<RestoreReport> {
    const report: RestoreReport = { characters: [], fund: false, calendar: false, creatures: 0, templates: 0, notes: 0, failed: [] };
    for (const character of copy.characters.filter((entry) => choice.characters.includes(entry.userId))) {
      try {
        await backupApi.restoreCharacter(campaignId, character.userId, character);
        report.characters.push(character.form.name);
      } catch (cause) {
        report.failed.push({ name: character.form.name, reason: errorText(cause, m.backup.entryFailed) });
      }
    }
    if (choice.fund && copy.fund) {
      const fund = fundId(campaignId);
      try {
        await replaceInventory(fund, campaignId, copy.fund, (await getDocs(query(collection(db, 'inventory_items'), ...itemsOf(fund)))).docs);
        await runTransaction(db, async (tx) => logActivity(tx, campaignId, { kind: 'fundRestored', params: {} }));
        report.fund = true;
      } catch (cause) {
        report.failed.push({ name: m.backup.theFund, reason: errorText(cause, m.backup.entryFailed) });
      }
    }
    if (choice.calendar && copy.calendar) {
      try {
        await calendarApi.restoreCalendar(campaignId, copy.calendar);
        report.calendar = true;
      } catch (cause) {
        report.failed.push({ name: m.backup.theCalendar, reason: errorText(cause, m.backup.entryFailed) });
      }
    }
    const { slugs, added } = await placeCreatures(copy.creatures, choice.creatures === true);
    report.creatures = added;
    if (choice.templates && copy.templates.length) {
      const placed = (row: CreatureSpec) => (isOwn(row.monsterSlug) ? { ...row, monsterSlug: slugs.get(row.monsterSlug) || '' } : row);
      const saved = new Set((await list<{ name: string; creaturesJson: string }>('encounter_templates', where('campaignId', '==', campaignId))).map((entry) => `${entry.name}\n${entry.creaturesJson}`));
      const fresh = copy.templates.map((template) => ({ name: template.name, creaturesJson: templateJson({ ...template, creatures: template.creatures.map(placed) }) })).filter((entry) => !saved.has(`${entry.name}\n${entry.creaturesJson}`));
      await inBatches(fresh.map((entry) => (batch) => {
        const target = doc(collection(db, 'encounter_templates'));
        batch.set(target, { ...entry, id: target.id, campaignId, updatedAt: serverTimestamp() });
      }));
      report.templates = fresh.length;
    }
    if (choice.notes && copy.notes.length) {
      const user = currentUser();
      const { playerIds } = await read<Campaign>('events', campaignId);
      // Una nota para alguien que ya no está en la mesa vuelve como nota privada del DM.
      const notes = copy.notes.map(({ recipientId, recipientName, ...note }): NoteCopy => ({ ...note, ...(recipientId && playerIds.includes(recipientId) ? { recipientId, recipientName } : {}) }));
      const saved = new Set((await list<Note>('notes', where('campaignId', '==', campaignId), where('authorId', '==', user.uid))).map(noteKey));
      const fresh = notes.filter((note) => !saved.has(noteKey(note)));
      await inBatches(fresh.map((note) => (batch) => {
        const target = doc(collection(db, 'notes'));
        batch.set(target, { ...note, id: target.id, campaignId, authorId: user.uid, authorName: user.displayName || 'DM',
          createdAt: Timestamp.fromDate(new Date(note.createdAt)), updatedAt: Timestamp.fromDate(new Date(note.updatedAt)) });
      }));
      report.notes = fresh.length;
    }
    if (choice.maps && copy.maps?.length) {
      try {
        const { playerIds } = await read<Campaign>('events', campaignId);
        report.maps = await (await import('./maps')).mapsApi.restoreMaps(campaignId, copy.maps, playerIds, slugs);
      } catch (cause) {
        report.failed.push({ name: m.backup.theMaps, reason: errorText(cause, m.backup.entryFailed) });
      }
    }
    return report;
  }
};
