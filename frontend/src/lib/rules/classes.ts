import { m } from '$lib/i18n';
import { formatList } from '$lib/i18n/format';
import type { AbilityKey, AbilityScores } from '$lib/types';
import type { BuildRef, CharacterBuild } from './characterBuilder';
import { hasJackOfAllTrades } from './2024';

// Todo lo que depende de la clase y de su nivel. Con multiclase manda el nivel en cada clase, no el total:
// fuera del bono de competencia, ninguna regla de acá mira el nivel del personaje entero.

export type ClassId = 'artificer' | 'barbarian' | 'bard' | 'cleric' | 'druid' | 'fighter' | 'monk' | 'paladin' | 'ranger' | 'rogue' | 'sorcerer' | 'warlock' | 'wizard';
type Edition = '2014' | '2024';
type Slots = 'full' | 'half' | 'pact' | 'none';
interface ClassInfo {
  names: string[];
  hitDie: number;
  slots: Slots;
  casting?: AbilityKey;
  /** Características en las que hace falta 13 para combinarla. En cada grupo alcanza con una. */
  needs: AbilityKey[][];
  /** Lo que da sumarla cuando no es la primera clase, además de su dado de golpe. */
  gains: { armor?: string[]; weapons?: string[]; tools?: string[]; skill?: 'listSkill' | 'anySkill' };
}
export const CLASS_INFO: Record<ClassId, ClassInfo> = {
  artificer: { names: ['artificiero', 'artifice', '奇械师'], hitDie: 8, slots: 'half', casting: 'intelligence', needs: [['intelligence']], gains: { armor: ['light', 'medium', 'shield'], tools: ["Tinker's Tools"], skill: 'listSkill' } },
  barbarian: { names: ['barbaro', '野蛮人'], hitDie: 12, slots: 'none', needs: [['strength']], gains: { armor: ['shield'], weapons: ['martial'] } },
  bard: { names: ['bardo', '吟游诗人'], hitDie: 8, slots: 'full', casting: 'charisma', needs: [['charisma']], gains: { armor: ['light'], tools: ['Musical Instrument'], skill: 'anySkill' } },
  cleric: { names: ['clerigo', '牧师'], hitDie: 8, slots: 'full', casting: 'wisdom', needs: [['wisdom']], gains: { armor: ['light', 'medium', 'shield'] } },
  druid: { names: ['druida', '德鲁伊'], hitDie: 8, slots: 'full', casting: 'wisdom', needs: [['wisdom']], gains: { armor: ['light', 'shield'] } },
  fighter: { names: ['guerrero', 'guerreiro', '战士'], hitDie: 10, slots: 'none', needs: [['strength', 'dexterity']], gains: { armor: ['light', 'medium', 'shield'], weapons: ['martial'] } },
  monk: { names: ['monje', 'monge', '武僧'], hitDie: 8, slots: 'none', needs: [['dexterity'], ['wisdom']], gains: {} },
  paladin: { names: ['paladino', '圣武士'], hitDie: 10, slots: 'half', casting: 'charisma', needs: [['strength'], ['charisma']], gains: { armor: ['light', 'medium', 'shield'], weapons: ['martial'] } },
  ranger: { names: ['explorador', 'guardabosques', 'montaraz', 'patrulheiro', 'guardiao', '游侠'], hitDie: 10, slots: 'half', casting: 'wisdom', needs: [['dexterity'], ['wisdom']], gains: { armor: ['light', 'medium', 'shield'], weapons: ['martial'], skill: 'listSkill' } },
  rogue: { names: ['picaro', 'ladino', '游荡者'], hitDie: 8, slots: 'none', needs: [['dexterity']], gains: { armor: ['light'], tools: ["Thieves' Tools"], skill: 'listSkill' } },
  sorcerer: { names: ['hechicero', 'feiticeiro', '术士'], hitDie: 6, slots: 'full', casting: 'charisma', needs: [['charisma']], gains: {} },
  warlock: { names: ['brujo', 'bruxo', '魔契师', '邪术师'], hitDie: 8, slots: 'pact', casting: 'charisma', needs: [['charisma']], gains: { armor: ['light'] } },
  wizard: { names: ['mago', '法师'], hitDie: 6, slots: 'full', casting: 'intelligence', needs: [['intelligence']], gains: {} }
};
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
/** Reconoce la clase por su nombre en cualquiera de los cuatro idiomas; las propias devuelven ''. */
export function classId(name = ''): ClassId | '' {
  const text = fold(name);
  return (Object.keys(CLASS_INFO) as ClassId[]).find(id => id === text || CLASS_INFO[id].names.includes(text)) || '';
}

export interface ClassLevel {
  id: ClassId | '';
  key: string;
  name: string;
  subclass: BuildRef;
  level: number;
  hitDie: number;
  castingAbility: AbilityKey | 'none';
  edition: Edition;
}
export interface Sheet { class: string; level: number; build?: CharacterBuild }

function editionOf(key: string, build?: CharacterBuild): Edition {
  if (/^(srd-2024_|ref-efa_)/.test(key)) return '2024';
  if (/^(srd_|ref-tce_)/.test(key)) return '2014';
  return build?.edition === '2014' ? '2014' : '2024';
}
/** La clase con la que empezó va primera y se lleva los niveles que no sean de otra. */
export function classLevels(sheet: Sheet): ClassLevel[] {
  const { build } = sheet;
  const none = { key: '', name: '' };
  const extras = build?.extraClasses || [];
  const total = Number.isInteger(sheet.level) ? sheet.level : 1;
  const entry = (ref: BuildRef, subclass: BuildRef, level: number, hitDie: number, castingAbility: AbilityKey | 'none'): ClassLevel =>
    ({ id: classId(ref.name), key: ref.key, name: ref.name.trim(), subclass, level, hitDie, castingAbility, edition: editionOf(ref.key, build) });
  const name = build?.class.name.trim() || sheet.class;
  return [
    entry({ key: build?.class.key || '', name }, build?.subclass || none, Math.max(1, total - extras.reduce((sum, extra) => sum + extra.level, 0)), build?.hitDie || 8, build?.castingAbility || 'none'),
    ...extras.map(extra => entry(extra.class, extra.subclass, extra.level, extra.hitDie, extra.castingAbility))
  ];
}
/** «Fighter» o «Fighter 5 / Wizard 3». Se guarda como texto porque es lo que ven los compañeros. */
export function classTitle(levels: ClassLevel[]): string {
  if (levels.length < 2) return levels[0]?.name || '';
  const title = (size: number) => levels.map(entry => `${entry.name.length > size ? `${entry.name.slice(0, size - 1)}.` : entry.name} ${entry.level}`).join(' / ');
  for (const size of [50, 8, 5, 3]) if (title(size).length <= 50) return title(size);
  return title(3).slice(0, 50);
}
export const jackOfAllTrades = (sheet: Sheet) => classLevels(sheet).some(entry => hasJackOfAllTrades(entry.name, entry.level));

/** Cada opción de la ficha con el nivel que le corresponde: el de su clase o, si no es de clase, el total. */
export function sheetOptions(sheet: Sheet): { key: string; name: string; level: number }[] {
  const { build } = sheet;
  if (!build) return [];
  return [
    ...classLevels(sheet).flatMap(entry => [{ key: entry.key, name: entry.name, level: entry.level }, { ...entry.subclass, level: entry.level }]),
    ...[build.species, build.variant, build.background, ...build.feats].map(ref => ({ ...ref, level: sheet.level }))
  ].filter(ref => ref.key);
}

// ----- Vida y dados de golpe -----

/** Dado completo en el primer nivel del personaje; en los demás, el promedio del dado de cada clase. */
export function averageHitPoints(levels: Pick<ClassLevel, 'level' | 'hitDie'>[], constitution: number, extraPerLevel = 0): number {
  const modifier = Math.floor((constitution - 10) / 2);
  return levels.reduce((sum, entry, index) => sum + entry.level * extraPerLevel +
    (entry.level - (index ? 0 : 1)) * Math.max(1, entry.hitDie / 2 + 1 + modifier) + (index ? 0 : Math.max(1, entry.hitDie + modifier)), 0);
}

export const DIE_SIZES = [6, 8, 10, 12];
export interface HitDicePool { size: number; max: number; left: number }
/** Los dados del mismo tamaño se juntan aunque vengan de clases distintas. De mayor a menor. */
export function hitDicePools(character: Sheet & { rules: { hitDiceSpent: number } }): HitDicePool[] {
  const max = new Map<number, number>();
  for (const entry of classLevels(character)) max.set(entry.hitDie, (max.get(entry.hitDie) || 0) + entry.level);
  const spent = character.rules.hitDiceSpent;
  const saved = character.build?.hitDiceSpent || [];
  const pools = [...max].map(([size, count]) => ({ size, max: count, spent: saved[DIE_SIZES.indexOf(size)] || 0 })).sort((a, b) => b.size - a.size);
  // El total gastado es el dato firme. Si el detalle no cierra (cambió de clase), se reparte desde el dado más grande.
  if (pools.some(pool => pool.spent > pool.max) || pools.reduce((sum, pool) => sum + pool.spent, 0) !== spent) {
    let rest = spent;
    for (const pool of pools) { pool.spent = Math.min(rest, pool.max); rest -= pool.spent; }
  }
  return pools.map(({ size, max, spent }) => ({ size, max, left: max - spent }));
}

/** Lo pedido para un descanso, sin pasarse de los dados que quedan. */
export function availableDice(character: Parameters<typeof hitDicePools>[0], wanted: Record<number, number>): Record<number, number> {
  return Object.fromEntries(hitDicePools(character).map(({ size, left }) => [size, Math.min(left, wanted[size] || 0)]));
}

// ----- Lanzamiento de conjuros -----

const THIRD_CASTERS = ['eldritch knight', 'caballero arcano', 'arcane trickster', 'embaucador arcano', 'cavaleiro arcano', 'trapaceiro arcano', '奥法骑士', '诡术师'];
export const isThirdCaster = (subclass: string) => THIRD_CASTERS.includes(fold(subclass));
/** De qué clase es la lista de conjuros: el caballero y el embaucador arcanos usan la del mago. */
export function spellListKey(entry: ClassLevel): string {
  return isThirdCaster(entry.subclass.name) ? (entry.edition === '2014' ? 'srd_wizard' : 'srd-2024_wizard') : entry.key;
}
/** Las clases que ya lanzan conjuros al nivel que tienen. */
export function casters(sheet: Sheet): ClassLevel[] {
  return classLevels(sheet).filter(entry => entry.castingAbility !== 'none' || castsWith(entry) !== 'none');
}
/** Los conjuros tienen su lugar en la ficha de quien lanza y de quien tiene alguno cargado, por ejemplo por una dote. */
export const usesSpells = (sheet: Sheet) => !!sheet.build?.spells.length || casters(sheet).length > 0;
function castsWith(entry: ClassLevel): Slots | 'third' {
  const own = entry.id ? CLASS_INFO[entry.id].slots : 'none';
  // En 2014, paladín y explorador empiezan a lanzar en el nivel 2.
  if (own === 'half' && entry.edition === '2014' && entry.id !== 'artificer' && entry.level < 2) return 'none';
  if (own === 'none' && entry.level >= 3 && ['fighter', 'rogue'].includes(entry.id) && isThirdCaster(entry.subclass.name)) return 'third';
  return own;
}
/** Espacios por nivel de lanzador. Sirve para una clase sola y para la suma de varias. */
const SLOT_TABLE = [
  [], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]
];
export interface SpellSlots { slots: number[]; pactSlots: number; pactLevel: number }
/** Los espacios que dan las reglas, o `null` si ninguna clase es conocida y solo la persona puede saberlo. */
export function spellSlots(levels: ClassLevel[]): SpellSlots | null {
  if (levels.every(entry => !entry.id)) return null;
  const sharing = levels.map(entry => ({ entry, kind: castsWith(entry) })).filter(({ kind }) => kind !== 'none' && kind !== 'pact');
  const single = sharing.length === 1;
  // Con una sola clase que lanza rige su propia tabla, que redondea siempre hacia arriba. Al combinar, el tercio
  // va hacia abajo, y la mitad hacia arriba en 2024 y hacia abajo en 2014, salvo el artificiero.
  const caster = sharing.reduce((sum, { entry, kind }) => sum + (
    kind === 'full' ? entry.level :
    kind === 'third' ? (single ? Math.ceil : Math.floor)(entry.level / 3) :
    (single || entry.edition === '2024' || entry.id === 'artificer' ? Math.ceil : Math.floor)(entry.level / 2)), 0);
  const row = SLOT_TABLE[Math.min(20, caster)];
  const warlock = levels.filter(entry => castsWith(entry) === 'pact').reduce((sum, entry) => sum + entry.level, 0);
  return {
    slots: Array.from({ length: 9 }, (_, index) => row[index] || 0),
    pactSlots: !warlock ? 0 : warlock >= 17 ? 4 : warlock >= 11 ? 3 : warlock >= 2 ? 2 : 1,
    pactLevel: Math.min(5, Math.ceil(warlock / 2))
  };
}

// ----- Requisitos para combinar clases -----

export const needsLabel = (id: ClassId) => formatList(CLASS_INFO[id].needs.map(group => formatList(group.map(key => m.rules.abilities[key]), 'disjunction')));
/** Para combinar clases hace falta 13 en la característica principal de cada una, incluida la primera. */
export function multiclassNeeds(levels: ClassLevel[], scores: AbilityScores): { name: string; needs: string; met: boolean }[] {
  if (levels.length < 2) return [];
  return levels.flatMap(({ id, name }) => id ? [{ name, needs: needsLabel(id), met: CLASS_INFO[id].needs.every(group => group.some(key => scores[key] >= 13)) }] : []);
}
export function gainsLabel(id: ClassId): string {
  const { armor = [], weapons = [], tools = [], skill } = CLASS_INFO[id].gains;
  const labels: Record<string, string> = m.rules.classes.gains;
  return [...armor, ...weapons, ...tools, ...(skill ? [skill] : [])].map(entry => labels[entry]).join(m.rules.items.separator);
}

// ----- Sintonización -----

export interface AttunementLimit { limit: number; reason: string }
/** Tres objetos para todos. El artificiero y el ladrón de 2024 pueden más; los límites no se suman, vale el mayor. */
export function attunementLimit(sheet: Sheet): AttunementLimit {
  const options = classLevels(sheet).flatMap((entry): AttunementLimit[] => {
    if (entry.id === 'artificer' && entry.level >= 10) return [{ limit: entry.level >= 18 ? 6 : entry.level >= 14 ? 5 : 4, reason: m.rules.classes.atLevel(entry.name, entry.level) }];
    // Los datos de 2014 no le dan esto al ladrón, y su subclase puede estar elegida sobre una clase de 2024.
    if (entry.id === 'rogue' && entry.level >= 13 && entry.edition === '2024' && entry.subclass.key !== 'srd_thief' && ['thief', 'ladron'].includes(fold(entry.subclass.name)))
      return [{ limit: 4, reason: m.rules.classes.atLevel(entry.subclass.name, entry.level) }];
    return [];
  });
  return options.reduce((best, option) => (option.limit > best.limit ? option : best), { limit: 3, reason: '' });
}
/** El límite con el ajuste que acordó la mesa. */
export function attunementTotal(sheet: Sheet): number {
  return Math.max(0, attunementLimit(sheet).limit + (sheet.build?.attunementExtra || 0));
}
