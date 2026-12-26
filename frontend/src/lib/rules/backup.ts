import { m } from '$lib/i18n';
import type { AbilityScores, CharacterForm, DeathSaves, Monster, Note, SavingThrows } from '$lib/types';
import { DND_SKILLS } from '$lib/types';
import type { ArmorData, Currency, InventoryItem, WeaponData } from '$lib/api/inventory';
import { abilities, normalizeBuild } from './characterBuilder';
import { CONDITION_NAMES, DAMAGE_TYPES, normalizeHealth, normalizeRules, type CharacterRules } from './2024';
import { plainMonths, readConfig, readEvents, readWeather, realDate, type CalendarConfig, type CalendarEvent, type Weather, type WorldDate } from './calendar';
import { creatureSheet, isOwn } from './creatures';
import { resourcePools, templateCreatures, type CreatureSpec, type ResourcePool } from './tablePlay';
import type { MapCopy } from '$lib/api/maps';

// Las copias son archivos que la persona guarda por su cuenta. Al volver a cargarlas pasan por acá: un archivo puede
// estar cortado, editado a mano o ser de otra cosa, y nada de lo que trae se guarda sin revisar.

export const BACKUP_APP = 'grimorio-de-aventuras';
const BACKUP_VERSION = 1;
/** Con 500 objetos y la ficha más larga posible, un personaje no llega a 2 MB. */
export const BACKUP_MAX_SIZE = 40_000_000;

export type ItemCopy = Omit<InventoryItem, 'id' | 'characterId' | 'campaignId' | 'createdAt' | 'updatedAt'> & {
  /** Qué es de verdad un objeto sin identificar. Va solo en la copia de la campaña, que descarga el DM. */
  secret?: ItemCopy;
};
/** Lo que lleva un personaje, o lo que hay en el fondo del grupo. */
export interface InventoryCopy {
  /** La copia trae también lo reservado de los objetos sin identificar. */
  withSecrets?: boolean;
  items: ItemCopy[];
  currency: Currency;
}
export interface CharacterCopy extends InventoryCopy {
  userId: string;
  playerName: string;
  form: CharacterForm;
  health: { currentHp: number; temporaryHp: number; conditions: string[]; deathSaves: DeathSaves; rules: CharacterRules };
  pools: ResourcePool[];
}
export type NoteCopy = Pick<Note, 'title' | 'content' | 'isShared' | 'recipientId' | 'recipientName' | 'category' | 'tags' | 'createdAt' | 'updatedAt'>;
/** Con los eventos secretos: la copia de la campaña la descarga solo el DM. */
export interface CalendarCopy { config: CalendarConfig; date: WorldDate; weather: Weather; events: CalendarEvent[] }
export interface TemplateCopy { name: string; creatures: CreatureSpec[] }
export interface CampaignCopy {
  name: string;
  openBestiary: boolean;
  characters: CharacterCopy[];
  /** Las copias de antes de que existiera el fondo no lo traen. */
  fund: InventoryCopy | null;
  /** Falta en las copias anteriores y en las campañas sin calendario. */
  calendar: CalendarCopy | null;
  /** Las que inventó el DM. Conservan su identificador para que las plantillas las encuentren. */
  creatures: Monster[];
  templates: TemplateCopy[];
  notes: NoteCopy[];
  /** Con su imagen. Las copias de antes de la Mesa no los traen. */
  maps?: MapCopy[];
}
export type Backup = { createdAt: string } & ({ kind: 'character'; character: CharacterCopy } | { kind: 'campaign'; campaign: CampaignCopy });

export const encodeBackup = (backup: Backup) => JSON.stringify({ app: BACKUP_APP, version: BACKUP_VERSION, ...backup });

/** «personaje-lyra-2026-03-08.json», con la primera palabra en el idioma elegido: sin acentos ni símbolos que algún sistema no acepte. */
export function backupFileName(kind: Backup['kind'], name: string, date = new Date()) {
  const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
  return [m.backup.fileNames[kind], plain, day].filter(Boolean).join('-') + '.json';
}

// ----- Lectura -----

const isMap = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const list = (value: unknown, max: number): unknown[] => (Array.isArray(value) ? value.slice(0, max) : []);
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
const whole = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
const date = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : new Date().toISOString());

const ITEM_KINDS = ['weapon', 'armor', 'shield', 'tool', 'consumable', 'treasure', 'other'];
const DAMAGE = /^([0-9]|[1-9][0-9]{1,2}|([1-9]|[1-9][0-9]|100)d(4|6|8|10|12|20))$/;
/** El bono, la sintonización y si es mágico se guardan juntos: un objeto común no puede tener los otros dos. */
function magic(value: Record<string, any>, maxBonus: number) {
  const magicBonus = whole(value.magicBonus, 0, maxBonus, 0);
  const isMagical = value.isMagical === true || magicBonus > 0;
  return { magicBonus, isMagical, requiresAttunement: isMagical && value.requiresAttunement === true };
}
function readWeapon(value: unknown): WeaponData | undefined {
  if (!isMap(value)) return undefined;
  if (!DAMAGE.test(value.damageDice) || !DAMAGE_TYPES.includes(value.damageType)) throw new Error(m.backup.read.weaponDamage);
  const from = isMap(value.properties) ? value.properties : {};
  const properties: Record<string, unknown> = {};
  for (const key of ['light', 'finesse', 'thrown', 'twoHanded', 'reach', 'loading', 'heavy', 'ammunition']) if (typeof from[key] === 'boolean') properties[key] = from[key];
  if (typeof from.versatile === 'string' && DAMAGE.test(from.versatile)) properties.versatile = from.versatile;
  if (isMap(from.range)) properties.range = { normal: whole(from.range.normal, 0, 9999, 0), max: whole(from.range.max, 0, 9999, 0) };
  return { weaponType: text(value.weaponType, 100) || 'simple', damageDice: value.damageDice, damageType: value.damageType, properties, ...magic(value, 5) };
}
function readArmor(value: unknown): ArmorData | undefined {
  if (!isMap(value)) return undefined;
  return {
    armorType: text(value.armorType, 100) || 'Light Armor', baseAC: whole(value.baseAC, 0, 99, 10), ...magic(value, 3),
    ...(typeof value.dexModifier === 'string' ? { dexModifier: text(value.dexModifier, 100) } : {}),
    ...(Number.isInteger(value.strengthRequirement) ? { strengthRequirement: whole(value.strengthRequirement, 0, 30, 0) } : {}),
    ...(typeof value.stealthDisadvantage === 'boolean' ? { stealthDisadvantage: value.stealthDisadvantage } : {})
  };
}
function readItem(value: unknown, nested = false): ItemCopy {
  if (!isMap(value) || !text(value.name, 100).trim()) throw new Error(m.backup.read.itemUnnamed);
  const name = text(value.name, 100).trim();
  try {
    const type = ITEM_KINDS.includes(value.type) ? value.type : 'other';
    const isMagical = value.isMagical === true;
    const weaponData = type === 'weapon' ? readWeapon(value.weaponData) : undefined;
    const armorData = ['armor', 'shield'].includes(type) ? readArmor(value.armorData) : undefined;
    const requiresAttunement = isMagical && value.requiresAttunement === true;
    const attunable = requiresAttunement || !!weaponData?.requiresAttunement || !!armorData?.requiresAttunement;
    const secret = !nested && value.unidentified === true && isMap(value.secret) ? readItem(value.secret, true) : undefined;
    return {
      ...(!nested && value.unidentified === true ? { unidentified: true } : {}), ...(secret ? { secret } : {}),
      name, type, description: text(value.description, 1000), quantity: whole(value.quantity, 1, 999, 1),
      value: typeof value.value === 'number' && value.value >= 0 ? Math.min(999999, value.value) : 0,
      ...(weaponData ? { weaponData } : {}), ...(armorData ? { armorData } : {}),
      ...(value.open5eSlug ? { open5eSlug: text(value.open5eSlug, 200) } : {}), ...(value.rarity ? { rarity: text(value.rarity, 50) } : {}),
      ...(isMagical ? { isMagical } : {}), ...(requiresAttunement ? { requiresAttunement } : {}),
      ...(attunable && value.attuned === true ? { attuned: true } : {}), ...(armorData && value.equipped === true ? { equipped: true } : {}),
      ...(type === 'weapon' && isMap(value.attack) ? { attack: { ...(abilities.includes(value.attack.ability) ? { ability: value.attack.ability } : {}), ...(typeof value.attack.trained === 'boolean' ? { trained: value.attack.trained } : {}) } } : {})
    };
  } catch (cause) {
    throw new Error(m.backup.read.item(name, cause instanceof Error ? cause.message : m.backup.read.damaged));
  }
}
function readInventory(value: Record<string, any>): InventoryCopy {
  const purse = isMap(value.currency) ? value.currency : {};
  const coins = (key: string) => whole(purse[key], 0, 999999999, 0);
  return {
    ...(value.withSecrets === true ? { withSecrets: true } : {}),
    items: list(value.items, 500).map((item) => readItem(item)),
    currency: { copper: coins('copper'), silver: coins('silver'), gold: coins('gold'), platinum: coins('platinum') }
  };
}
function readCharacter(value: unknown): CharacterCopy {
  const form = isMap(value) && isMap(value.form) ? value.form : null;
  const name = text(form?.name, 50).trim();
  if (!isMap(value) || !form || name.length < 2) throw new Error(m.backup.read.noSheet);
  const level = whole(form.level, 1, 20, 1);
  const maxHp = whole(form.maxHp, 1, 999, 10);
  const scores = Object.fromEntries(abilities.map((key) => [key, whole(form.abilityScores?.[key], 1, 30, 10)])) as unknown as AbilityScores;
  const savingThrows = Object.fromEntries(abilities.map((key) => [key, form.savingThrows?.[key] === true])) as unknown as SavingThrows;
  const skills = DND_SKILLS.map(({ name: skill, ability }) => {
    const saved = list(form.skills, 50).find((entry) => isMap(entry) && entry.name === skill) as Record<string, any> | undefined;
    return { name: skill, ability, proficient: saved?.proficient === true, expertise: saved?.proficient === true && saved?.expertise === true };
  });
  const health = isMap(value.health) ? value.health : {};
  const currentHp = whole(health.currentHp, 0, maxHp, maxHp);
  const deathSaves = { successes: whole(health.deathSaves?.successes, 0, 3, 0), failures: whole(health.deathSaves?.failures, 0, 3, 0) };
  const saved = normalizeRules({ currentHp, deathSaves, class: form.class, rules: isMap(health.rules) ? health.rules : {} });
  const types = (names: unknown) => list(names, 13).filter((entry): entry is (typeof DAMAGE_TYPES)[number] => DAMAGE_TYPES.includes(entry as any));
  const rules: CharacterRules = {
    ...saved, lifeState: ['alive', 'unconscious', 'stable', 'dead'].includes(saved.lifeState) ? saved.lifeState : currentHp ? 'alive' : 'unconscious',
    exhaustion: whole(saved.exhaustion, 0, 6, 0), heroicInspiration: saved.heroicInspiration === true, concentration: text(saved.concentration, 150),
    concentrationSaveDC: saved.concentrationSaveDC === null ? null : whole(saved.concentrationSaveDC, 10, 30, 10),
    hitDieSize: [6, 8, 10, 12].includes(saved.hitDieSize) ? saved.hitDieSize : 8, hitDiceSpent: whole(saved.hitDiceSpent, 0, level, 0),
    resistances: types(saved.resistances), vulnerabilities: types(saved.vulnerabilities), immunities: types(saved.immunities),
    effects: saved.effects.filter((effect) => /^[A-Za-z0-9_-]{1,80}$/.test(effect.id))
  };
  const conditions = CONDITION_NAMES.filter((entry) => list(health.conditions, 14).includes(entry));
  const state = normalizeHealth({ maxHp, currentHp, temporaryHp: whole(health.temporaryHp, 0, 9999, 0), deathSaves, conditions, rules });
  return {
    userId: text(value.userId, 128), playerName: text(value.playerName, 200),
    form: {
      name, class: text(form.class, 50) || 'Aventurero', level, maxHp, armorClass: whole(form.armorClass, 1, 99, 10),
      initiative: whole(form.initiative, -100, 100, 0), speed: whole(form.speed, 0, 120, 30), abilityScores: scores, savingThrows, skills,
      build: normalizeBuild(form.build)
    },
    health: { currentHp: state.currentHp, temporaryHp: state.temporaryHp, conditions: state.conditions, deathSaves: state.deathSaves, rules: state.rules },
    ...readInventory(value),
    pools: resourcePools(value.pools)
  };
}
function readNote(value: unknown): NoteCopy[] {
  if (!isMap(value) || !text(value.title, 200).trim()) return [];
  const recipientId = value.isShared === true ? '' : text(value.recipientId, 128);
  return [{
    ...(recipientId ? { recipientId, recipientName: text(value.recipientName, 200) } : {}),
    title: text(value.title, 200), content: text(value.content, 10000), isShared: value.isShared === true,
    category: ['session', 'npc', 'location', 'plot', 'other'].includes(value.category) ? value.category : 'other',
    tags: list(value.tags, 10).filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.slice(0, 50)),
    createdAt: date(value.createdAt), updatedAt: date(value.updatedAt)
  }];
}

function readCalendarCopy(value: Record<string, any>): CalendarCopy {
  const config = readConfig(value.config);
  const date = isMap(value.date) ? value.date : {};
  const events = list(value.events, 5000);
  const isSecret = (row: unknown) => isMap(row) && row.secret === true;
  const secret = readEvents(events.filter(isSecret), true);
  const known = (event: CalendarEvent) => (config.months.some(({ id }) => id === event.month) ? event : { ...event, month: plainMonths(config)[0].id });
  return {
    config, date: realDate(config, { year: whole(date.year, 1, 99999, 1), month: text(date.month, 40), day: whole(date.day, 1, 100, 1) }), weather: readWeather(value.weather),
    // Un id repetido se toma como secreto: ante la duda, los jugadores no lo ven.
    events: [...readEvents(events.filter((row) => !isSecret(row)), false).filter(({ id }) => !secret.some((event) => event.id === id)), ...secret].map(known)
  };
}

export function parseBackup(source: string): Backup {
  if (source.length > BACKUP_MAX_SIZE) throw new Error(m.backup.tooLarge);
  let data: unknown;
  try { data = JSON.parse(source); } catch { data = null; }
  if (!isMap(data) || data.app !== BACKUP_APP) throw new Error(m.backup.read.notBackup);
  if (!Number.isInteger(data.version) || data.version > BACKUP_VERSION) throw new Error(m.backup.read.newer);
  const createdAt = date(data.createdAt);
  if (data.kind === 'character') return { kind: 'character', createdAt, character: readCharacter(data.character) };
  if (data.kind !== 'campaign' || !isMap(data.campaign)) throw new Error(m.backup.read.incomplete);
  const { campaign } = data;
  return {
    kind: 'campaign', createdAt,
    campaign: {
      name: text(campaign.name, 100), openBestiary: campaign.openBestiary === true,
      characters: list(campaign.characters, 100).map(readCharacter),
      fund: isMap(campaign.fund) ? readInventory(campaign.fund) : null,
      calendar: isMap(campaign.calendar) ? readCalendarCopy(campaign.calendar) : null,
      creatures: list(campaign.creatures, 1000).flatMap((entry) => (isMap(entry) && typeof entry.slug === 'string' && isOwn(entry.slug) ? [{ ...creatureSheet(entry), slug: entry.slug.slice(0, 200) }] : [])),
      templates: list(campaign.templates, 200).map((entry) => {
        const name = isMap(entry) ? text(entry.name, 100).trim() : '';
        if (name.length < 3) throw new Error(m.backup.read.templateUnnamed);
        // En el archivo va el dato de si se ven los números tal como lo eligió el DM, no su negación guardada en la base.
        const creatures = isMap(entry) ? list(entry.creatures, 50).map((row) => (isMap(row) ? { ...row, showStats: row.hideStats !== true } : row)) : [];
        return { name, creatures: templateCreatures(creatures) };
      }),
      notes: list(campaign.notes, 2000).flatMap(readNote),
      // Lo de adentro lo revisa `readMapCopy` al guardarlos, que se descarga solo si hay mapas.
      maps: list(campaign.maps, 20).filter((entry): entry is MapCopy => isMap(entry) && isMap(entry.image) && typeof entry.image.data === 'string')
    }
  };
}
