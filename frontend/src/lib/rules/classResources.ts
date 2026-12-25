import { m } from '$lib/i18n';
import { getProficiencyBonus, type AbilityKey, type AbilityScores } from '$lib/types';
import type { ResourcePool, Recovery } from './tablePlay';
import { classId, classLevels, type ClassId, type ClassLevel, type Sheet } from './classes';

/** Un contador que sale de la ficha. `key` lo identifica aunque cambien su nombre o su máximo al subir. */
export interface SuggestedPool extends Omit<ResourcePool, 'id' | 'current' | 'key'> { key: string; alias: string[] }

/** El valor del último escalón alcanzado: `steps([1, 2], [3, 3])` da 2 en los niveles 1 y 2, y 3 desde el 3. */
const steps = (...rows: [number, number][]) => (level: number) => rows.reduce((value, [from, amount]) => (level >= from ? amount : value), 0);
interface Rule {
  key: string;
  name: string;
  /** Como figura en el catálogo; también es el nombre con el que se guardaba antes. */
  original: string;
  editions?: ('2014' | '2024')[];
  /** La competencia sale del nivel total, no del de la clase. */
  max: (level: number, modifier: (ability: AbilityKey) => number, edition: string, proficiency: number) => number;
  recovery?: (level: number, edition: string) => Recovery;
  /** Cuántos vuelven en un descanso corto cuando el resto espera al largo. */
  short?: (level: number, edition: string) => number;
}
const LONG = () => 'long' as const;
const SHORT = () => 'short' as const;
const MANUAL = () => 'manual' as const;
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
/** Tantos usos como el bono de competencia. */
const byProficiency = (key: string, name: string, original: string, from: number, recovery: Rule['recovery'] = LONG): Rule =>
  ({ key, name, original, max: (level, _, __, proficiency) => (level >= from ? proficiency : 0), recovery });
const superiority: Rule = { key: 'superiority', name: 'Dados de superioridad', original: 'Superiority Dice', max: steps([3, 4], [7, 5], [15, 6]), recovery: SHORT };
/** En 2014 son el doble de la competencia, y recuperar uno es una acción adicional que se usa una vez por descanso. */
const psionic2014: Rule[] = [
  { key: 'psionic', name: 'Dados de energía psiónica', original: 'Psionic Energy Dice', max: (level, _, __, proficiency) => (level >= 3 ? 2 * proficiency : 0) },
  once('psionicrecovery', 'Recuperar un dado psiónico', 'Psionic Energy: Recovery', 3, SHORT)
];
const psionic: Rule = { key: 'psionic', name: 'Dados de energía psiónica', original: 'Psionic Energy Dice', max: steps([3, 4], [5, 6], [9, 8], [13, 10], [17, 12]), short: () => 1 };

/**
 * Los usos propios de cada subclase de 2024, por su nombre en el catálogo. Las que no figuran no tienen contadores
 * aparte: gastan los de la clase o no tienen límite. Salen de dnd2024.wikidot.com, y las de 2014 de dnd5e.wikidot.com,
 * que no son fuentes oficiales.
 */
export const SUBCLASS_RULES: Partial<Record<ClassId, Record<string, Rule[]>>> = {
  artificer: {
    alchemist: [{ key: 'elixir', name: 'Elixir experimental', original: 'Experimental Elixir', max: steps([3, 2], [5, 3], [9, 4], [15, 5]) }, byAbility('reagents', 'Reactivos reparadores', 'Restorative Reagents', 9, 'intelligence'), once('cauldron', 'Caldero conjurado', 'Conjured Cauldron', 15)],
    armorer: [byAbility('giant', 'Estatura de gigante', 'Giant Stature', 3, 'intelligence')],
    artillerist: [once('cannon', 'Cañón arcano', 'Eldritch Cannon', 3)],
    'battle smith': [byAbility('jolt', 'Descarga arcana', 'Arcane Jolt', 9, 'intelligence')],
    reanimator: [byAbility('skillset', 'Talento del reanimador', "Reanimator's Skill Set", 3, 'intelligence'), once('reanimated', 'Compañero reanimado', 'Reanimated Companion', 3), once('refined', 'Reanimación refinada', 'Refined Reanimation', 15)],
    cartographer: [byAbility('cartography', 'Cartografía iluminada', 'Illuminated Cartography', 3, 'intelligence'), once('path', 'Camino infalible', 'Unerring Path', 15)]
  },
  barbarian: {
    'path of the berserker': [once('presence', 'Presencia intimidante', 'Intimidating Presence', 14)],
    'path of the zealot': [{ key: 'warrior', name: 'Guerrero de los dioses', original: 'Warrior of the Gods', max: steps([3, 4], [6, 5], [12, 6], [17, 7]) }, once('zealous', 'Presencia fanática', 'Zealous Presence', 10), once('ragegods', 'Furia de los dioses', 'Rage of the Gods', 14)]
  },
  bard: {
    'college of glamour': [once('beguiling', 'Magia cautivadora', 'Beguiling Magic', 3), once('majesty', 'Manto de majestad', 'Mantle of Majesty', 6), once('unbreakable', 'Majestad inquebrantable', 'Unbreakable Majesty', 14, SHORT)],
    'college of spirits': [once('manifestation', 'Manifestación espiritual', 'Empowered Channeling: Spiritual Manifestation', 6), once('worldly', 'Manifestación con cobertura', 'Empowered Channeling: Half Cover', 6, SHORT)],
    'college of the moon': [once('moonblessing', 'Bendición de luz de luna', 'Blessing of Moonlight', 6)]
  },
  cleric: {
    'arcana domain': [once('dispelling', 'Recuperación al disipar', 'Dispelling Recovery', 6, SHORT)],
    'grave domain': [byAbility('sentinel', 'Centinela a las puertas de la muerte', "Sentinel at Death's Door", 6, 'wisdom'), once('reaper', 'Segador divino', 'Divine Reaper', 17, SHORT)],
    'knowledge domain': [once('foreknowledge', 'Presciencia divina', 'Divine Foreknowledge', 17)],
    'light domain': [byAbility('flare', 'Destello protector', 'Warding Flare', 3, 'wisdom', (level) => (level >= 6 ? 'short' : 'long')), byAbility('corona', 'Corona de luz', 'Corona of Light', 17, 'wisdom')],
    'war domain': [byAbility('warpriest', 'Sacerdote de guerra', 'War Priest', 3, 'wisdom', SHORT)]
  },
  druid: {
    'circle of the land': [once('naturalrecovery', 'Recuperación natural', 'Natural Recovery', 6)],
    'circle of the moon': [byAbility('moonlight', 'Paso lunar', 'Moonlight Step', 10, 'wisdom')],
    'circle of the stars': [byAbility('starmap', 'Mapa estelar', 'Star Map', 3, 'wisdom'), byAbility('omen', 'Presagio cósmico', 'Cosmic Omen', 6, 'wisdom')]
  },
  fighter: {
    'arcane archer': [byAbility('arcaneshot', 'Disparo arcano', 'Arcane Shot', 3, 'intelligence', SHORT), once('ammunition', 'Munición mágica', 'Magical Ammunition', 7, SHORT)],
    banneret: [once('grouprecovery', 'Recuperación grupal', 'Group Recovery', 3, SHORT)],
    'battle master': [superiority, once('knowenemy', 'Conocer al enemigo', 'Know Your Enemy', 7)],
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
    'oath of the noble genies': [byAbility('rebuke', 'Represalia elemental', 'Elemental Rebuke', 15, 'charisma'), once('scion', 'Vástago noble', 'Noble Scion', 20)],
    'oath of vengeance': [once('angel', 'Ángel vengador', 'Avenging Angel', 20)]
  },
  ranger: {
    'hollow warden': [once('ancientmight', 'Poder ancestral', 'Ancient Might', 15)],
    'winter walker': [once('fortifying', 'Alma fortalecida', 'Fortifying Soul', 7), byAbility('chilling', 'Represalia gélida', 'Chilling Retribution', 11, 'wisdom'), once('haunt', 'Espectro helado', 'Frozen Haunt', 15)],
    'fey wanderer': [once('fey', 'Refuerzos feéricos', 'Fey Reinforcements', 11), byAbility('misty', 'Caminante brumoso', 'Misty Wanderer', 15, 'wisdom')],
    'gloom stalker': [byAbility('dreadful', 'Golpe pavoroso', 'Dreadful Strike', 3, 'wisdom')]
  },
  rogue: {
    'arcane trickster': [once('thief', 'Ladrón de conjuros', 'Spell Thief', 17)],
    phantom: [byAbility('wails', 'Lamentos de la tumba', 'Wails from the Grave', 3, 'dexterity'), once('voice', 'Voz de la muerte', 'Voice of Death', 9, SHORT), once('ghostwalk', 'Andar fantasmal', 'Ghost Walk', 13)],
    'scion of the three': [{ ...byAbility('bloodthirst', 'Sed de sangre', 'Bloodthirst', 3, 'intelligence'), short: (level) => (level >= 17 ? 1 : 0) }],
    soulknife: [psionic, once('psychicveil', 'Velo psíquico', 'Psychic Veil', 13), once('rend', 'Desgarrar la mente', 'Rend Mind', 17)]
  },
  sorcerer: {
    'aberrant sorcery': [once('warping', 'Implosión deformante', 'Warping Implosion', 18)],
    'clockwork sorcery': [byAbility('balance', 'Restaurar el equilibrio', 'Restore Balance', 3, 'charisma'), once('trance', 'Trance de orden', 'Trance of Order', 14), once('cavalcade', 'Cabalgata mecánica', 'Clockwork Cavalcade', 18)],
    'draconic sorcery': [once('wings', 'Alas de dragón', 'Dragon Wings', 14), once('companion', 'Compañero dragón', 'Dragon Companion', 18)],
    'shadow sorcery': [once('grave', 'Fuerza de la tumba', 'Power of Shadow: Strength of the Grave', 3), once('umbral', 'Forma umbría', 'Umbral Form', 18)],
    'spellfire sorcery': [once('crown', 'Corona de fuego mágico', 'Crown of Spellfire', 18)],
    'wild magic sorcery': [once('tides', 'Mareas del caos', 'Tides of Chaos', 3), once('tamed', 'Oleada domada', 'Tamed Surge', 18)]
  },
  warlock: {
    'archfey patron': [byAbility('steps', 'Pasos feéricos', 'Steps of the Fey', 3, 'charisma'), once('defenses', 'Defensas cautivadoras', 'Beguiling Defenses', 10)],
    'celestial patron': [{ key: 'healing', name: 'Luz sanadora', original: 'Healing Light', max: (level) => (level >= 3 ? level + 1 : 0) }, once('searing', 'Venganza abrasadora', 'Searing Vengeance', 14)],
    'fiend patron': [byAbility('darkluck', 'Suerte del oscuro', "Dark One's Own Luck", 6, 'charisma'), once('hurl', 'Arrojar al infierno', 'Hurl Through Hell', 14)],
    'great old one patron': [once('clairvoyant', 'Combatiente clarividente', 'Clairvoyant Combatant', 6, SHORT)],
    'undead patron': [byAbility('dread', 'Forma pavorosa', 'Form of Dread', 3, 'charisma'), once('husk', 'Cáscara necrótica', 'Necrotic Husk', 10, SHORT)],
    'vestige patron': [once('vestigerecovery', 'Recuperación del vestigio', 'Vestige Recovery', 10), once('semblance', 'Apariencia de vida', 'Semblance of Life', 14)]
  },
  wizard: {
    bladesinger: [byAbility('bladesong', 'Canción de la hoja', 'Bladesong', 3, 'intelligence')],
    conjurer: [byAbility('benign', 'Transposición benigna', 'Benign Transposition', 3, 'intelligence'), once('splintered', 'Invocaciones fragmentadas', 'Splintered Summons', 14)],
    enchanter: [byAbility('hypnotic', 'Presencia hipnótica', 'Hypnotic Presence', 3, 'intelligence'), byAbility('split', 'Encantamiento dividido', 'Split Enchantment', 6, 'intelligence'), once('instinctive', 'Encanto instintivo', 'Instinctive Charm', 10)],
    necromancer: [once('thralls', 'Siervos no muertos', 'Undead Thralls', 6), once('deathmaster', 'Señor de la muerte', "Death's Master", 14)],
    transmuter: [once('wondrous', 'Alteración prodigiosa', 'Wondrous Alteration', 3), byAbility('empowered', 'Transmutación potenciada', 'Empowered Transmutation', 6, 'intelligence'), once('shapeshifter', 'Cambiaformas', 'Shape-Shifter', 10)],
    abjurer: [{ key: 'ward', name: 'Vida de la salvaguarda arcana', original: 'Arcane Ward', max: (level, mod) => (level >= 3 ? Math.max(1, level * 2 + mod('intelligence')) : 0) }],
    diviner: [{ key: 'portent', name: 'Portento', original: 'Portent', max: steps([3, 2], [14, 3]) }, once('thirdeye', 'Tercer ojo', 'The Third Eye', 10, SHORT)],
    evoker: [once('overchannel', 'Sobrecanalizar', 'Overchannel', 14)],
    illusionist: [{ key: 'phantasmal', name: 'Criaturas fantasmales', original: 'Phantasmal Creatures', max: steps([6, 2]) }, once('illusoryself', 'Yo ilusorio', 'Illusory Self', 10, SHORT)]
  }
};
/** Las de 2014, con los libros oficiales de esa edición. Las que gastan inspiración, ki u otro contador de la clase no figuran. */
export const SUBCLASS_RULES_2014: typeof SUBCLASS_RULES = {
  artificer: {
    alchemist: [{ key: 'elixir', name: 'Elixir experimental', original: 'Experimental Elixir', max: steps([3, 1], [6, 2], [15, 3]) }, byAbility('reagents', 'Reactivos reparadores', 'Restorative Reagents', 9, 'intelligence'), once('chemicalrestoration', 'Maestría química: Greater Restoration', 'Chemical Mastery: Greater Restoration', 15), once('chemicalheal', 'Maestría química: Heal', 'Chemical Mastery: Heal', 15)],
    armorer: [byProficiency('field', 'Campo defensivo', 'Defensive Field', 3), byProficiency('perfected', 'Armadura perfeccionada', 'Perfected Armor', 15)],
    artillerist: [once('cannon', 'Cañón arcano', 'Eldritch Cannon', 3)],
    'battle smith': [byAbility('jolt', 'Descarga arcana', 'Arcane Jolt', 9, 'intelligence')]
  },
  barbarian: {
    'path of the ancestral guardian': [once('consult', 'Consultar a los espíritus', 'Consult the Spirits', 10, SHORT)],
    'path of the beast': [byProficiency('fury', 'Furia infecciosa', 'Infectious Fury', 10), byProficiency('hunt', 'Llamar a la cacería', 'Call the Hunt', 14)],
    'path of wild magic': [byProficiency('awareness', 'Percepción mágica', 'Magic Awareness', 3), byProficiency('bolstering', 'Magia fortalecedora', 'Bolstering Magic', 6)],
    'path of the zealot': [once('zealous', 'Presencia fanática', 'Zealous Presence', 10)]
  },
  bard: {
    'college of creation': [once('performance', 'Actuación creadora', 'Performance of Creation', 3), once('animating', 'Actuación animadora', 'Animating Performance', 6)],
    'college of eloquence': [once('speech', 'Habla universal', 'Universal Speech', 6), byAbility('infectious', 'Inspiración contagiosa', 'Infectious Inspiration', 14, 'charisma')],
    'college of glamour': [once('enthralling', 'Actuación cautivadora', 'Enthralling Performance', 3, SHORT), once('majesty', 'Manto de majestad', 'Mantle of Majesty', 6), once('unbreakable', 'Majestad inquebrantable', 'Unbreakable Majesty', 14, SHORT)],
    'college of spirits': [once('session', 'Sesión espiritista', 'Spirit Session', 6)],
    'college of whispers': [once('terror', 'Palabras de terror', 'Words of Terror', 3, SHORT), once('mantle', 'Manto de susurros', 'Mantle of Whispers', 6, SHORT), once('shadowlore', 'Saber sombrío', 'Shadow Lore', 14)]
  },
  cleric: {
    'forge domain': [once('blessing', 'Bendición de la forja', 'Blessing of the Forge', 1)],
    'grave domain': [byAbility('eyes', 'Ojos de la tumba', 'Eyes of the Grave', 1, 'wisdom'), byAbility('sentinel', 'Centinela a las puertas de la muerte', "Sentinel at Death's Door", 6, 'wisdom')],
    'knowledge domain': [once('visions', 'Visiones del pasado', 'Visions of the Past', 17, SHORT)],
    'light domain': [byAbility('flare', 'Destello protector', 'Warding Flare', 1, 'wisdom')],
    'order domain': [byAbility('embodiment', 'Encarnación de la ley', 'Embodiment of the Law', 6, 'wisdom')],
    'peace domain': [byProficiency('bond', 'Vínculo alentador', 'Emboldening Bond', 1)],
    'tempest domain': [byAbility('wrath', 'Ira de la tormenta', 'Wrath of the Storm', 1, 'wisdom')],
    'twilight domain': [once('nighteyes', 'Ojos de la noche', 'Eyes of Night', 1), byProficiency('steps', 'Pasos de la noche', 'Steps of Night', 6)],
    'war domain': [byAbility('warpriest', 'Sacerdote de guerra', 'War Priest', 1, 'wisdom')]
  },
  druid: {
    'circle of dreams': [{ key: 'balm', name: 'Bálsamo de la Corte Estival', original: 'Balm of the Summer Court', max: (level) => (level >= 2 ? level : 0) }, byAbility('hidden', 'Sendas ocultas', 'Hidden Paths', 10, 'wisdom'), once('dreams', 'Caminante de los sueños', 'Walker in Dreams', 14)],
    'circle of the land': [once('naturalrecovery', 'Recuperación natural', 'Natural Recovery', 2)],
    'circle of the shepherd': [once('totem', 'Tótem espiritual', 'Spirit Totem', 2, SHORT), once('faithful', 'Invocaciones leales', 'Faithful Summons', 14)],
    'circle of spores': [byAbility('fungal', 'Infestación fúngica', 'Fungal Infestation', 6, 'wisdom')],
    'circle of stars': [byProficiency('starmap', 'Mapa estelar', 'Star Map', 2), byProficiency('omen', 'Presagio cósmico', 'Cosmic Omen', 6)],
    'circle of wildfire': [byProficiency('cauterizing', 'Llamas cauterizantes', 'Cauterizing Flames', 10), once('blazing', 'Renacer ardiente', 'Blazing Revival', 14)]
  },
  fighter: {
    'arcane archer': [{ key: 'arcaneshot', name: 'Disparo arcano', original: 'Arcane Shot', max: steps([3, 2]), recovery: SHORT }],
    'battle master': [superiority],
    cavalier: [byAbility('mark', 'Marca inquebrantable', 'Unwavering Mark', 3, 'strength'), byAbility('warding', 'Maniobra de protección', 'Warding Maneuver', 7, 'constitution')],
    'psi warrior': [...psionic2014, once('telekinetic', 'Movimiento telequinético', 'Telekinetic Movement', 3, SHORT), once('leap', 'Salto psiónico', 'Psi-Powered Leap', 7, SHORT), once('bulwark', 'Baluarte de fuerza', 'Bulwark of Force', 15), once('telemaster', 'Maestro telequinético', 'Telekinetic Master', 18)],
    // Cada runa se invoca una vez, y dos desde el nivel 15: el contador lleva el total de las que conoce.
    'rune knight': [{ key: 'runes', name: 'Runas invocadas', original: 'Rune Carver', max: steps([3, 2], [7, 3], [10, 4], [15, 10]), recovery: SHORT }, byProficiency('might', 'Poderío de gigante', "Giant's Might", 3), byProficiency('runic', 'Escudo rúnico', 'Runic Shield', 7)],
    samurai: [{ key: 'spirit', name: 'Espíritu de lucha', original: 'Fighting Spirit', max: steps([3, 3]) }, once('strength', 'Fuerza antes de la muerte', 'Strength before Death', 18)]
  },
  monk: {
    'way of the ascendant dragon': [once('disciple', 'Discípulo dracónico', 'Draconic Disciple', 3), byProficiency('breath', 'Aliento del dragón', 'Breath of the Dragon', 3), byProficiency('wings', 'Alas desplegadas', 'Wings Unfurled', 6), once('aspect', 'Aspecto del wyrm', 'Aspect of the Wyrm', 11)],
    'way of mercy': [once('mercy', 'Mano de la misericordia suprema', 'Hand of Ultimate Mercy', 17)],
    'way of the open hand': [once('wholeness', 'Integridad corporal', 'Wholeness of Body', 6)]
  },
  paladin: {
    'oath of conquest': [once('conqueror', 'Conquistador invencible', 'Invincible Conqueror', 20)],
    'oath of the crown': [once('exalted', 'Campeón exaltado', 'Exalted Champion', 20)],
    'oath of devotion': [once('nimbus', 'Nimbo sagrado', 'Holy Nimbus', 20)],
    'oath of glory': [byAbility('glorious', 'Defensa gloriosa', 'Glorious Defense', 15, 'charisma'), once('legend', 'Leyenda viviente', 'Living Legend', 20)],
    'oath of the ancients': [once('sentinel', 'Centinela imperecedero', 'Undying Sentinel', 15), once('champion', 'Campeón ancestral', 'Elder Champion', 20)],
    'oath of the watchers': [once('mortalbulwark', 'Baluarte mortal', 'Mortal Bulwark', 20)],
    'oath of vengeance': [once('angel', 'Ángel vengador', 'Avenging Angel', 20)],
    oathbreaker: [once('dreadlord', 'Señor del terror', 'Dread Lord', 20)]
  },
  ranger: {
    drakewarden: [once('drake', 'Compañero draco', 'Drake Companion', 3), once('drakebreath', 'Aliento del draco', "Drake's Breath", 11), byProficiency('perfectbond', 'Vínculo perfecto', 'Perfected Bond', 15)],
    'fey wanderer': [once('fey', 'Refuerzos feéricos', 'Fey Reinforcements', 11), byAbility('misty', 'Caminante brumoso', 'Misty Wanderer', 15, 'wisdom')],
    'horizon walker': [once('portal', 'Detectar portal', 'Detect Portal', 3, SHORT), once('ethereal', 'Paso etéreo', 'Ethereal Step', 7, SHORT)],
    'monster slayer': [byAbility('sense', 'Sentido del cazador', "Hunter's Sense", 3, 'wisdom'), once('nemesis', 'Némesis de los magos', "Magic-User's Nemesis", 11, SHORT)],
    swarmkeeper: [byProficiency('tide', 'Marea serpenteante', 'Writhing Tide', 7), byProficiency('dispersal', 'Dispersión del enjambre', 'Swarming Dispersal', 15)]
  },
  rogue: {
    'arcane trickster': [once('thief', 'Ladrón de conjuros', 'Spell Thief', 17)],
    inquisitive: [byAbility('eye', 'Ojo infalible', 'Unerring Eye', 13, 'wisdom')],
    phantom: [byProficiency('wails', 'Lamentos de la tumba', 'Wails from the Grave', 3), once('ghostwalk', 'Andar fantasmal', 'Ghost Walk', 13)],
    soulknife: [...psionic2014, once('psychicveil', 'Velo psíquico', 'Psychic Veil', 13), once('rend', 'Desgarrar la mente', 'Rend Mind', 17)],
    swashbuckler: [once('duelist', 'Maestro duelista', 'Master Duelist', 17, SHORT)]
  },
  sorcerer: {
    'aberrant mind': [once('warping', 'Implosión deformante', 'Warping Implosion', 18)],
    'clockwork soul': [byProficiency('balance', 'Restaurar el equilibrio', 'Restore Balance', 1), once('trance', 'Trance de orden', 'Trance of Order', 14), once('cavalcade', 'Cabalgata mecánica', 'Clockwork Cavalcade', 18)],
    'divine soul': [once('favoredgods', 'Favorecido por los dioses', 'Favored by the Gods', 1, SHORT), once('unearthly', 'Recuperación sobrenatural', 'Unearthly Recovery', 18)],
    'shadow magic': [once('grave', 'Fuerza de la tumba', 'Strength of the Grave', 1)],
    'storm sorcery': [once('windsoul', 'Alma del viento', 'Wind Soul', 18, SHORT)],
    'wild magic': [once('tides', 'Mareas del caos', 'Tides of Chaos', 1)]
  },
  warlock: {
    'the archfey': [once('presence', 'Presencia feérica', 'Fey Presence', 1, SHORT), once('mistyescape', 'Escape brumoso', 'Misty Escape', 6, SHORT), once('delirium', 'Delirio oscuro', 'Dark Delirium', 14, SHORT)],
    'the celestial': [{ key: 'healing', name: 'Luz sanadora', original: 'Healing Light', max: (level) => level + 1 }, once('searing', 'Venganza abrasadora', 'Searing Vengeance', 14)],
    'the fathomless': [byProficiency('tentacle', 'Tentáculo de las profundidades', 'Tentacle of the Deeps', 1), once('grasping', 'Tentáculos apresadores', 'Grasping Tentacles', 10), once('plunge', 'Zambullida insondable', 'Fathomless Plunge', 14, SHORT)],
    'the fiend': [once('darkluck', 'Suerte del oscuro', "Dark One's Own Luck", 6, SHORT), once('hurl', 'Arrojar al infierno', 'Hurl Through Hell', 14)],
    // El deseo y la cáscara necrótica vuelven después de 1d4 descansos largos: se devuelven a mano.
    'the genie': [once('vessel', 'Refugio en el recipiente', 'Bottled Respite', 1), byProficiency('gift', 'Don elemental', 'Elemental Gift', 6), once('wish', 'Deseo limitado', 'Limited Wish', 14, MANUAL)],
    'the great old one': [once('ward', 'Custodia entrópica', 'Entropic Ward', 6, SHORT)],
    'the hexblade': [once('curse', 'Maldición de la hoja maléfica', "Hexblade's Curse", 1, SHORT), once('specter', 'Espectro maldito', 'Accursed Specter', 6)],
    'the undead': [byProficiency('dread', 'Forma pavorosa', 'Form of Dread', 1), once('husk', 'Cáscara necrótica', 'Necrotic Husk', 10, MANUAL), once('projection', 'Proyección espiritual', 'Spirit Projection', 14)],
    'the undying': [once('defy', 'Desafiar a la muerte', 'Defy Death', 6), once('indestructible', 'Vida indestructible', 'Indestructible Life', 14, SHORT)]
  },
  wizard: {
    bladesinging: [byProficiency('bladesong', 'Canción de la hoja', 'Bladesong', 2)],
    'order of scribes': [once('awakened', 'Libro despierto: ritual rápido', 'Awakened Spellbook', 2), once('manifest', 'Manifestar la mente', 'Manifest Mind', 6), byProficiency('manifestcast', 'Conjuros desde la mente manifestada', 'Manifest Mind: spells', 6), once('word', 'Uno con la palabra', 'One with the Word', 14)],
    'school of abjuration': [{ key: 'ward', name: 'Vida de la salvaguarda arcana', original: 'Arcane Ward', max: (level, mod) => (level >= 2 ? Math.max(1, level * 2 + mod('intelligence')) : 0) }],
    'school of conjuration': [once('benign', 'Transposición benigna', 'Benign Transposition', 6)],
    'school of divination': [{ key: 'portent', name: 'Portento', original: 'Portent', max: steps([2, 2], [14, 3]) }, once('thirdeye', 'Tercer ojo', 'The Third Eye', 10, SHORT)],
    'school of evocation': [once('overchannel', 'Sobrecanalizar', 'Overchannel', 14)],
    'school of illusion': [once('illusoryself', 'Yo ilusorio', 'Illusory Self', 10, SHORT)],
    'school of transmutation': [once('shapechanger', 'Cambiaformas', 'Shapechanger', 10, SHORT)],
    // Un descanso largo deja una sola, y se ganan al disipar conjuros: se llevan a mano.
    'war magic': [byAbility('surge', 'Oleadas de poder', 'Power Surge', 6, 'intelligence', MANUAL)]
  }
};
// Los nombres se guardan siempre en español, con cualquier idioma elegido: son lo que reconoce una versión anterior.
const savedName = (rule: Rule) => `${rule.name} (${rule.original})`;
const slotName = (level: number) => `Espacios nivel ${level}`;
const subclassRules = (entry: ClassLevel) =>
  (entry.id && (entry.edition === '2024' ? SUBCLASS_RULES : SUBCLASS_RULES_2014)[entry.id]?.[entry.subclass.name.trim().toLowerCase()]) || [];

function classPools(entry: ClassLevel, modifier: (ability: AbilityKey) => number, proficiency: number): SuggestedPool[] {
  if (!entry.id) return [];
  return [...RULES[entry.id], ...subclassRules(entry)].filter(rule => !rule.editions || rule.editions.includes(entry.edition)).flatMap(rule => {
    const max = rule.max(entry.level, modifier, entry.edition, proficiency);
    const short = rule.short?.(entry.level, entry.edition) || 0;
    return max > 0 ? [{ key: `${entry.id}:${rule.key}`, name: savedName(rule), alias: [rule.original, rule.name], max, recovery: (rule.recovery || LONG)(entry.level, entry.edition), ...(short ? { short } : {}) }] : [];
  });
}

/** Los contadores que le tocan a la ficha: espacios de conjuro cargados y usos de los rasgos de cada clase. */
export function suggestedPools(sheet: Sheet & { abilityScores: AbilityScores }): SuggestedPool[] {
  const { build } = sheet;
  const modifier = (ability: AbilityKey) => Math.floor((sheet.abilityScores[ability] - 10) / 2);
  const result: SuggestedPool[] = [];
  build?.slots.forEach((max, index) => { if (max) result.push({ key: `slot${index + 1}`, name: slotName(index + 1), alias: [], max, recovery: 'long' }); });
  if (build?.pactSlots) result.push({ key: 'pact', name: `Pacto · nivel ${build.pactLevel}`, alias: [], max: build.pactSlots, recovery: 'short', ...(build.pactLevel ? { level: build.pactLevel } : {}) });
  const levels = classLevels(sheet);
  const proficiency = getProficiencyBonus(sheet.level);
  const pools = levels.flatMap(entry => classPools(entry, modifier, proficiency).map(pool => ({ pool, entry })));
  for (const { pool, entry } of pools) {
    const twins = pools.filter(other => other.pool.alias[0] === pool.alias[0]);
    // Canalizar divinidad puede venir de clérigo y de paladín. En 2024 cada clase tiene sus usos; en 2014 son
    // los mismos, así que queda la que más da.
    if (twins.length > 1 && entry.edition === '2014') {
      if (twins.reduce((best, other) => (other.pool.max > best.pool.max ? other : best)).pool !== pool) continue;
      result.push(pool);
    } else result.push(twins.length > 1 ? { ...pool, name: `${pool.name}, ${entry.name}`, alias: [] } : pool);
  }
  return result;
}

type OwnedRule = { id: ClassId; rule: Rule };
let owned: Map<string, OwnedRule[]> | undefined;
/** Las reglas de cada clave. Una misma clave puede tener otro nombre según la subclase o la edición. */
function ownedRules(): Map<string, OwnedRule[]> {
  if (!owned) {
    owned = new Map();
    for (const [id, rules] of Object.entries(RULES) as [ClassId, Rule[]][])
      for (const rule of [...rules, ...[SUBCLASS_RULES, SUBCLASS_RULES_2014].flatMap(table => Object.values(table[id] || {}).flat())])
        owned.set(`${id}:${rule.key}`, [...(owned.get(`${id}:${rule.key}`) || []), { id, rule }]);
  }
  return owned;
}
/** La etiqueta de un nombre que puso la app, o nada si es otro texto. */
function appLabel({ key, name }: Pick<ResourcePool, 'name' | 'key'>): string | undefined {
  const texts = m.activity.counters;
  const slot = Number(/^slot([1-9])$/.exec(key || '')?.[1]);
  if (slot) return name === slotName(slot) ? texts.slots(slot) : undefined;
  const pact = key === 'pact' && /^Pacto · nivel (\d)$/.exec(name);
  if (pact) return texts.pact(Number(pact[1]));
  // Los contadores guardados antes no tienen clave: se los reconoce por el nombre completo, «Furia (Rages)».
  for (const { id, rule } of key ? ownedRules().get(key) || [] : [...ownedRules().values()].flat()) {
    const saved = savedName(rule);
    if (!name.startsWith(saved)) continue;
    const own = m.features[rule.original as keyof typeof m.features] || rule.original;
    const label = own === rule.original ? own : texts.feature(own, rule.original);
    if (name === saved) return label;
    // «Canalizar divinidad (Channel Divinity), Cleric»: cuando dos clases dan el mismo.
    const className = name.slice(saved.length + 2);
    if (name === `${saved}, ${className}` && classId(className) === id) return texts.ofClass(label, className);
  }
}
/**
 * El nombre para mostrar. Lo que se guarda es fijo y en español; en pantalla va la etiqueta del idioma elegido, también
 * en español. Uno que escribió la persona queda como lo escribió.
 */
export const poolLabel = (pool: Pick<ResourcePool, 'name' | 'key' | 'custom'>): string => (!pool.custom && appLabel(pool)) || pool.name;
/**
 * El contador con lo que dice el campo del nombre. Si nadie lo tocó, sigue el guardado. `custom` va solo cuando lo
 * escrito coincide con un nombre de la app y, sin esa marca, se mostraría otra cosa.
 */
export function renamedPool(pool: ResourcePool, typed: string): ResourcePool {
  const name = typed.trim();
  if (name === poolLabel(pool)) return pool;
  const { custom, ...rest } = pool;
  return { ...rest, name, ...(appLabel({ key: pool.key, name }) !== undefined ? { custom: true } : {}) };
}

const fold = (value: string) => value.trim().toLowerCase();
const named = (pool: Pick<ResourcePool, 'name'>, suggestion: SuggestedPool) => [suggestion.name, ...suggestion.alias].some(name => fold(name) === fold(pool.name));
/** Primero por la clave. El nombre es para los contadores guardados antes, que no la tienen. */
export const matchesPool = (pool: Pick<ResourcePool, 'name' | 'key'>, suggestion: SuggestedPool) => pool.key === suggestion.key || named(pool, suggestion);
/** El de la lista que le corresponde: si uno tiene su clave, gana sobre otro que solo se llama igual. */
const suggestionFor = (pool: ResourcePool, list: SuggestedPool[]) => list.find(entry => entry.key === pool.key) || list.find(entry => named(pool, entry));
export const poolFor = (suggestion: SuggestedPool, pools: ResourcePool[]) => pools.find(pool => pool.key === suggestion.key) || pools.find(pool => named(pool, suggestion));
export const toPool = ({ alias, ...pool }: SuggestedPool, id: string): ResourcePool => ({ ...pool, id, current: pool.max });
/**
 * Los contadores acompañan a la ficha cuando sube de nivel: cambia el máximo de los que seguían a la regla y se
 * suman los que recién aparecen. Los que la persona ajustó a su gusto, o quitó, quedan como los dejó.
 * Quien tenía contadores para usar y no agregó ninguno, eligió no llevarlos: no se le suman.
 */
export function followLevel(pools: ResourcePool[], before: SuggestedPool[], after: SuggestedPool[], newId: () => string): ResourcePool[] {
  const tracked = pools.map(pool => ({ pool, old: suggestionFor(pool, before) }));
  if (before.length && !tracked.some(({ old }) => old)) return pools;
  const updated = tracked.map(({ pool, old }) => {
    const now = old && after.find(entry => entry.key === old.key);
    if (!now) return pool;
    const name = pool.name === old.name && !pool.custom ? now.name : pool.name;
    // El nivel de los espacios de pacto es de la clase, no un ajuste: sube aunque hayan cambiado el máximo.
    const level = pool.key && now.level ? { level: now.level } : {};
    if (pool.max !== old.max) return now.level ? { ...pool, name, ...level } : pool;
    const { short, ...rest } = pool;
    const follows = pool.recovery === old.recovery;
    const extra = follows ? now.short : short;
    return { ...rest, name, ...level, max: now.max, recovery: follows ? now.recovery : pool.recovery,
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
