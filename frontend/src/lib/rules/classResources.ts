import type { AbilityKey, AbilityScores } from '$lib/types';
import type { ResourcePool, Recovery } from './tablePlay';
import { classLevels, type ClassId, type ClassLevel, type Sheet } from './classes';

/** Un contador que sale de la ficha. `key` lo identifica aunque cambien su nombre o su máximo al subir. */
export interface SuggestedPool extends Omit<ResourcePool, 'id' | 'current'> { key: string; alias: string[] }

/** El valor del último escalón alcanzado: `steps([1, 2], [3, 3])` da 2 en los niveles 1 y 2, y 3 desde el 3. */
const steps = (...rows: [number, number][]) => (level: number) => rows.reduce((value, [from, amount]) => (level >= from ? amount : value), 0);
interface Rule {
  key: string;
  name: string;
  /** Como figura en el catálogo; también es el nombre con el que se guardaba antes. */
  original: string;
  editions?: ('2014' | '2024')[];
  max: (level: number, modifier: (ability: AbilityKey) => number, edition: string) => number;
  recovery?: (level: number, edition: string) => Recovery;
  /** Cuántos vuelven en un descanso corto cuando el resto espera al largo. */
  short?: (level: number, edition: string) => number;
}
const LONG = () => 'long' as const;
const SHORT = () => 'short' as const;
const byEdition = <T>(modern: T, classic: T) => (edition: string) => (edition === '2024' ? modern : classic);
const oneIn2024 = (_: number, edition: string) => (edition === '2024' ? 1 : 0);
const longIn2024 = (_: number, edition: string): Recovery => (edition === '2024' ? 'long' : 'short');
const arcanum = (spell: number, from: number): Rule => ({ key: `arcanum${spell}`, name: `Arcanum místico, nivel ${spell}`, original: `Mystic Arcanum ${spell}`, max: steps([from, 1]) });

const RULES: Record<ClassId, Rule[]> = {
  artificer: [
    { key: 'tinker', name: 'Magia de hojalatero', original: "Tinker's Magic", editions: ['2024'], max: (_, mod) => Math.max(1, mod('intelligence')) },
    { key: 'genius', name: 'Destello de genio', original: 'Flash of Genius', max: (level, mod) => (level >= 7 ? Math.max(1, mod('intelligence')) : 0), short: (level, edition) => (edition === '2024' && level >= 14 ? 1 : 0) }
  ],
  barbarian: [{ key: 'rage', name: 'Furia', original: 'Rages', max: steps([1, 2], [3, 3], [6, 4], [12, 5], [17, 6]), short: oneIn2024 }],
  bard: [{ key: 'inspiration', name: 'Inspiración bárdica', original: 'Bardic Inspiration', max: (_, mod) => Math.max(1, mod('charisma')), recovery: (level) => (level >= 5 ? 'short' : 'long') }],
  cleric: [
    { key: 'channel', name: 'Canalizar divinidad', original: 'Channel Divinity', max: (level, _, edition) => byEdition(steps([2, 2], [6, 3], [18, 4]), steps([2, 1], [6, 2], [18, 3]))(edition)(level), recovery: longIn2024, short: oneIn2024 },
    { key: 'intervention', name: 'Intervención divina', original: 'Divine Intervention', editions: ['2024'], max: steps([10, 1]) }
  ],
  druid: [{ key: 'wildshape', name: 'Forma salvaje', original: 'Wild Shape', max: (level, _, edition) => byEdition(steps([2, 2], [6, 3], [17, 4]), steps([2, 2]))(edition)(level), recovery: longIn2024, short: oneIn2024 }],
  fighter: [
    { key: 'secondwind', name: 'Segundo aliento', original: 'Second Wind', max: (level, _, edition) => byEdition(steps([1, 2], [4, 3], [10, 4]), steps([1, 1]))(edition)(level), recovery: longIn2024, short: oneIn2024 },
    { key: 'surge', name: 'Acción súbita', original: 'Action Surge', max: steps([2, 1], [17, 2]), recovery: SHORT },
    { key: 'indomitable', name: 'Indomable', original: 'Indomitable', max: steps([9, 1], [13, 2], [17, 3]) }
  ],
  monk: [
    { key: 'focus', name: 'Puntos de concentración', original: 'Focus Points', max: (level) => (level >= 2 ? level : 0), recovery: SHORT },
    { key: 'metabolism', name: 'Metabolismo asombroso', original: 'Uncanny Metabolism', editions: ['2024'], max: steps([2, 1]) }
  ],
  paladin: [
    { key: 'layonhands', name: 'Imposición de manos', original: 'Lay On Hands', max: (level) => level * 5 },
    { key: 'channel', name: 'Canalizar divinidad', original: 'Channel Divinity', max: (level, _, edition) => byEdition(steps([3, 2], [11, 3]), steps([3, 1]))(edition)(level), recovery: longIn2024, short: oneIn2024 }
  ],
  ranger: [
    { key: 'favored', name: 'Enemigo predilecto', original: 'Favored Enemy', editions: ['2024'], max: steps([1, 2], [5, 3], [9, 4], [13, 5], [17, 6]) },
    { key: 'tireless', name: 'Incansable', original: 'Tireless', editions: ['2024'], max: (level, mod) => (level >= 10 ? Math.max(1, mod('wisdom')) : 0) },
    { key: 'veil', name: 'Velo de la naturaleza', original: "Nature's Veil", editions: ['2024'], max: (level, mod) => (level >= 14 ? Math.max(1, mod('wisdom')) : 0) }
  ],
  rogue: [{ key: 'luck', name: 'Golpe de suerte', original: 'Stroke of Luck', max: steps([20, 1]), recovery: SHORT }],
  sorcerer: [
    { key: 'sorcery', name: 'Puntos de hechicería', original: 'Sorcery Points', max: (level) => (level >= 2 ? level : 0) },
    { key: 'innate', name: 'Hechicería innata', original: 'Innate Sorcery', editions: ['2024'], max: steps([1, 2]) }
  ],
  warlock: [
    { key: 'cunning', name: 'Astucia mágica', original: 'Magical Cunning', editions: ['2024'], max: steps([2, 1]) },
    arcanum(6, 11), arcanum(7, 13), arcanum(8, 15), arcanum(9, 17)
  ],
  wizard: [{ key: 'recovery', name: 'Recuperación arcana', original: 'Arcane Recovery', max: steps([1, 1]) }]
};

const once = (key: string, name: string, original: string, from: number, recovery: Rule['recovery'] = LONG): Rule => ({ key, name, original, max: steps([from, 1]), recovery });
/** Tantos usos como el modificador, y al menos uno. */
const byAbility = (key: string, name: string, original: string, from: number, ability: AbilityKey, recovery: Rule['recovery'] = LONG): Rule =>
  ({ key, name, original, max: (level, mod) => (level >= from ? Math.max(1, mod(ability)) : 0), recovery });
const psionic: Rule = { key: 'psionic', name: 'Dados de energía psiónica', original: 'Psionic Energy Dice', max: steps([3, 4], [5, 6], [9, 8], [13, 10], [17, 12]), short: () => 1 };

/**
 * Los usos propios de cada subclase de 2024, por su nombre en el catálogo. Las que no figuran no tienen contadores
 * aparte: gastan los de la clase o no tienen límite. Salen de dnd2024.wikidot.com, que no es una fuente oficial.
 */
export const SUBCLASS_RULES: Partial<Record<ClassId, Record<string, Rule[]>>> = {
  artificer: {
    alchemist: [{ key: 'elixir', name: 'Elixir experimental', original: 'Experimental Elixir', max: steps([3, 2], [5, 3], [9, 4], [15, 5]) }, byAbility('reagents', 'Reactivos reparadores', 'Restorative Reagents', 9, 'intelligence'), once('cauldron', 'Caldero conjurado', 'Conjured Cauldron', 15)],
    armorer: [byAbility('giant', 'Estatura de gigante', 'Giant Stature', 3, 'intelligence')],
    artillerist: [once('cannon', 'Cañón arcano', 'Eldritch Cannon', 3)],
    'battle smith': [byAbility('jolt', 'Descarga arcana', 'Arcane Jolt', 9, 'intelligence')],
    cartographer: [byAbility('cartography', 'Cartografía iluminada', 'Illuminated Cartography', 3, 'intelligence'), once('path', 'Camino infalible', 'Unerring Path', 15)]
  },
  barbarian: {
    'path of the berserker': [once('presence', 'Presencia intimidante', 'Intimidating Presence', 14)],
    'path of the zealot': [{ key: 'warrior', name: 'Guerrero de los dioses', original: 'Warrior of the Gods', max: steps([3, 4], [6, 5], [12, 6], [17, 7]) }, once('zealous', 'Presencia fanática', 'Zealous Presence', 10), once('ragegods', 'Furia de los dioses', 'Rage of the Gods', 14)]
  },
  bard: { 'college of glamour': [once('beguiling', 'Magia cautivadora', 'Beguiling Magic', 3), once('majesty', 'Manto de majestad', 'Mantle of Majesty', 6), once('unbreakable', 'Majestad inquebrantable', 'Unbreakable Majesty', 14, SHORT)] },
  cleric: {
    'light domain': [byAbility('flare', 'Destello protector', 'Warding Flare', 3, 'wisdom', (level) => (level >= 6 ? 'short' : 'long')), byAbility('corona', 'Corona de luz', 'Corona of Light', 17, 'wisdom')],
    'war domain': [byAbility('warpriest', 'Sacerdote de guerra', 'War Priest', 3, 'wisdom', SHORT)]
  },
  druid: {
    'circle of the land': [once('naturalrecovery', 'Recuperación natural', 'Natural Recovery', 6)],
    'circle of the moon': [byAbility('moonlight', 'Paso lunar', 'Moonlight Step', 10, 'wisdom')],
    'circle of the stars': [byAbility('starmap', 'Mapa estelar', 'Star Map', 3, 'wisdom'), byAbility('omen', 'Presagio cósmico', 'Cosmic Omen', 6, 'wisdom')]
  },
  fighter: {
    'battle master': [{ key: 'superiority', name: 'Dados de superioridad', original: 'Superiority Dice', max: steps([3, 4], [7, 5], [15, 6]), recovery: SHORT }, once('knowenemy', 'Conocer al enemigo', 'Know Your Enemy', 7)],
    'psi warrior': [psionic, once('telekinetic', 'Movimiento telequinético', 'Telekinetic Movement', 3, SHORT), once('leap', 'Salto psiónico', 'Psi-Powered Leap', 7, SHORT), once('bulwark', 'Baluarte de fuerza', 'Bulwark of Force', 15), once('telemaster', 'Maestro telequinético', 'Telekinetic Master', 18)]
  },
  monk: {
    'warrior of mercy': [byAbility('flurry', 'Ráfaga de sanación y daño', 'Flurry of Healing and Harm', 11, 'wisdom'), once('mercy', 'Mano de la misericordia suprema', 'Hand of Ultimate Mercy', 17)],
    'warrior of the open hand': [byAbility('wholeness', 'Integridad corporal', 'Wholeness of Body', 6, 'wisdom')]
  },
  paladin: {
    'oath of devotion': [once('nimbus', 'Nimbo sagrado', 'Holy Nimbus', 20)],
    'oath of glory': [byAbility('glorious', 'Defensa gloriosa', 'Glorious Defense', 15, 'charisma'), once('legend', 'Leyenda viviente', 'Living Legend', 20)],
    'oath of the ancients': [once('sentinel', 'Centinela imperecedero', 'Undying Sentinel', 15), once('champion', 'Campeón ancestral', 'Elder Champion', 20)],
    'oath of vengeance': [once('angel', 'Ángel vengador', 'Avenging Angel', 20)]
  },
  ranger: {
    'fey wanderer': [once('fey', 'Refuerzos feéricos', 'Fey Reinforcements', 11), byAbility('misty', 'Caminante brumoso', 'Misty Wanderer', 15, 'wisdom')],
    'gloom stalker': [byAbility('dreadful', 'Golpe pavoroso', 'Dreadful Strike', 3, 'wisdom')]
  },
  rogue: {
    'arcane trickster': [once('thief', 'Ladrón de conjuros', 'Spell Thief', 17)],
    soulknife: [psionic, once('psychicveil', 'Velo psíquico', 'Psychic Veil', 13), once('rend', 'Desgarrar la mente', 'Rend Mind', 17)]
  },
  sorcerer: {
    'aberrant sorcery': [once('warping', 'Implosión deformante', 'Warping Implosion', 18)],
    'clockwork sorcery': [byAbility('balance', 'Restaurar el equilibrio', 'Restore Balance', 3, 'charisma'), once('trance', 'Trance de orden', 'Trance of Order', 14), once('cavalcade', 'Cabalgata mecánica', 'Clockwork Cavalcade', 18)],
    'draconic sorcery': [once('wings', 'Alas de dragón', 'Dragon Wings', 14), once('companion', 'Compañero dragón', 'Dragon Companion', 18)],
    'wild magic sorcery': [once('tides', 'Mareas del caos', 'Tides of Chaos', 3), once('tamed', 'Oleada domada', 'Tamed Surge', 18)]
  },
  warlock: {
    'archfey patron': [byAbility('steps', 'Pasos feéricos', 'Steps of the Fey', 3, 'charisma'), once('defenses', 'Defensas cautivadoras', 'Beguiling Defenses', 10)],
    'celestial patron': [{ key: 'healing', name: 'Luz sanadora', original: 'Healing Light', max: (level) => (level >= 3 ? level + 1 : 0) }, once('searing', 'Venganza abrasadora', 'Searing Vengeance', 14)],
    'fiend patron': [byAbility('darkluck', 'Suerte del oscuro', "Dark One's Own Luck", 6, 'charisma'), once('hurl', 'Arrojar al infierno', 'Hurl Through Hell', 14)],
    'great old one patron': [once('clairvoyant', 'Combatiente clarividente', 'Clairvoyant Combatant', 6, SHORT)]
  },
  wizard: {
    abjurer: [{ key: 'ward', name: 'Vida de la salvaguarda arcana', original: 'Arcane Ward', max: (level, mod) => (level >= 3 ? Math.max(1, level * 2 + mod('intelligence')) : 0) }],
    diviner: [{ key: 'portent', name: 'Portento', original: 'Portent', max: steps([3, 2], [14, 3]) }, once('thirdeye', 'Tercer ojo', 'The Third Eye', 10, SHORT)],
    evoker: [once('overchannel', 'Sobrecanalizar', 'Overchannel', 14)],
    illusionist: [{ key: 'phantasmal', name: 'Criaturas fantasmales', original: 'Phantasmal Creatures', max: steps([6, 2]) }, once('illusoryself', 'Yo ilusorio', 'Illusory Self', 10, SHORT)]
  }
};
/** Las del SRD de 2014 que tienen usos aparte, según el texto del catálogo. */
export const SUBCLASS_RULES_2014: typeof SUBCLASS_RULES = {
  druid: { 'circle of the land': [once('naturalrecovery', 'Recuperación natural', 'Natural Recovery', 2)] },
  monk: { 'way of the open hand': [once('wholeness', 'Integridad corporal', 'Wholeness of Body', 6)] },
  paladin: { 'oath of devotion': [once('nimbus', 'Nimbo sagrado', 'Holy Nimbus', 20)] },
  warlock: { 'the fiend': [once('darkluck', 'Suerte del oscuro', "Dark One's Own Luck", 6, SHORT), once('hurl', 'Arrojar al infierno', 'Hurl Through Hell', 14)] }
};
const subclassRules = (entry: ClassLevel) =>
  (entry.id && (entry.edition === '2024' ? SUBCLASS_RULES : SUBCLASS_RULES_2014)[entry.id]?.[entry.subclass.name.trim().toLowerCase()]) || [];

function classPools(entry: ClassLevel, modifier: (ability: AbilityKey) => number): SuggestedPool[] {
  if (!entry.id) return [];
  return [...RULES[entry.id], ...subclassRules(entry)].filter(rule => !rule.editions || rule.editions.includes(entry.edition)).flatMap(rule => {
    const max = rule.max(entry.level, modifier, entry.edition);
    const short = rule.short?.(entry.level, entry.edition) || 0;
    return max > 0 ? [{ key: `${entry.id}:${rule.key}`, name: `${rule.name} (${rule.original})`, alias: [rule.original, rule.name], max, recovery: (rule.recovery || LONG)(entry.level, entry.edition), ...(short ? { short } : {}) }] : [];
  });
}

/** Los contadores que le tocan a la ficha: espacios de conjuro cargados y usos de los rasgos de cada clase. */
export function suggestedPools(sheet: Sheet & { abilityScores: AbilityScores }): SuggestedPool[] {
  const { build } = sheet;
  const modifier = (ability: AbilityKey) => Math.floor((sheet.abilityScores[ability] - 10) / 2);
  const result: SuggestedPool[] = [];
  build?.slots.forEach((max, index) => { if (max) result.push({ key: `slot${index + 1}`, name: `Espacios nivel ${index + 1}`, alias: [], max, recovery: 'long' }); });
  if (build?.pactSlots) result.push({ key: 'pact', name: `Pacto · nivel ${build.pactLevel}`, alias: [], max: build.pactSlots, recovery: 'short' });
  const levels = classLevels(sheet);
  const pools = levels.flatMap(entry => classPools(entry, modifier).map(pool => ({ pool, entry })));
  for (const { pool, entry } of pools) {
    const twins = pools.filter(other => other.pool.name === pool.name);
    // Canalizar divinidad puede venir de clérigo y de paladín. En 2024 cada clase tiene sus usos; en 2014 son
    // los mismos, así que queda la que más da.
    if (twins.length > 1 && entry.edition === '2014') {
      if (twins.reduce((best, other) => (other.pool.max > best.pool.max ? other : best)).pool !== pool) continue;
      result.push(pool);
    } else result.push(twins.length > 1 ? { ...pool, name: `${pool.name}, ${entry.name}`, alias: [] } : pool);
  }
  return result;
}

const fold = (value: string) => value.trim().toLowerCase();
export const matchesPool = (pool: Pick<ResourcePool, 'name'>, suggestion: SuggestedPool) => [suggestion.name, ...suggestion.alias].some(name => fold(name) === fold(pool.name));
export const toPool = ({ key, alias, ...pool }: SuggestedPool, id: string): ResourcePool => ({ ...pool, id, current: pool.max });
/**
 * Los contadores acompañan a la ficha cuando sube de nivel: cambia el máximo de los que seguían a la regla y se
 * suman los que recién aparecen. Los que la persona ajustó a su gusto, o quitó, quedan como los dejó.
 * Quien tenía contadores para usar y no agregó ninguno, eligió no llevarlos: no se le suman.
 */
export function followLevel(pools: ResourcePool[], before: SuggestedPool[], after: SuggestedPool[], newId: () => string): ResourcePool[] {
  const tracked = pools.map(pool => ({ pool, old: before.find(entry => matchesPool(pool, entry)) }));
  if (before.length && !tracked.some(({ old }) => old)) return pools;
  const updated = tracked.map(({ pool, old }) => {
    const now = old && after.find(entry => entry.key === old.key);
    if (!now || pool.max !== old.max) return pool;
    const { short, ...rest } = pool;
    const follows = pool.recovery === old.recovery;
    const extra = follows ? now.short : short;
    return { ...rest, name: pool.name === old.name ? now.name : pool.name, max: now.max, recovery: follows ? now.recovery : pool.recovery,
      current: Math.max(0, Math.min(now.max, pool.current + now.max - old.max)), ...(extra ? { short: extra } : {}) };
  });
  const fresh = after.filter(entry => !before.some(old => old.key === entry.key) && !updated.some(pool => matchesPool(pool, entry)));
  // Cada uno entra detrás del que lo precede en la lista sugerida: los espacios de conjuro quedan juntos y en orden.
  for (const entry of fresh) {
    const earlier = after.slice(0, after.indexOf(entry));
    const previous = updated.findLastIndex(pool => earlier.some(other => matchesPool(pool, other)));
    updated.splice(previous + 1, 0, toPool(entry, newId()));
  }
  return updated.slice(0, 40);
}
