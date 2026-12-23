// Referencia cargada a mano desde las tablas de clase de 2024. A propósito no sale del código que se prueba.
export const LEVELS = Array.from({ length: 20 }, (_, index) => index + 1);
/** «2x3 4» son tres niveles con 2 y uno con 4. Tiene que cubrir los 20 niveles. */
export const row = (text: string) => {
  const values = text.split(' ').flatMap(part => { const [value, times = '1'] = part.split('x'); return Array<number>(Number(times)).fill(Number(value)); });
  if (values.length !== 20) throw new Error(`Fila de ${values.length} niveles: ${text}`);
  return values;
};
const FULL = ['2 3 4x18', '0x2 2 3x17', '0x4 2 3x15', '0x6 1 2 3x12', '0x8 1 2x8 3x3', '0x10 1x8 2x2', '0x12 1x7 2', '0x14 1x6', '0x16 1x4'].map(row);
const HALF = ['2x2 3x2 4x16', '0x4 2x2 3x14', '0x8 2x2 3x10', '0x12 1x2 2x2 3x4', '0x16 1x2 2x2', ...Array(4).fill('0x20')].map(row);
const NONE = Array(9).fill(row('0x20'));
const FULL_PREPARED = '4 5 6 7 9 10 11 12 14 15 16x2 17x2 18x2 19 20 21 22';
const HALF_PREPARED = '2 3 4 5 6x2 7x2 9x2 10x2 11x2 12x2 14x2 15x2';
// Con 16 en la característica principal: modificador +3.
export const REFERENCE: Record<string, { key: string; die: number; saves: string; slots: number[][]; pact?: [string, string]; cantrips?: string; prepared?: string; attunement?: string; pools: Record<string, string>; features: Record<string, number[]> }> = {
  Artificer: { key: 'ref-efa_class-artificer', die: 8, saves: 'constitution intelligence', slots: HALF, cantrips: '2x9 3x4 4x7', prepared: HALF_PREPARED, attunement: '3x9 4x4 5x4 6x3',
    pools: { "Tinker's Magic": '3x20', 'Flash of Genius': '0x6 3x14' },
    features: { "Tinker's Magic": [1], 'Replicate Magic Item': [2], 'Magic Item Tinker': [6], 'Flash of Genius': [7], 'Magic Item Adept': [10], 'Spell-Storing Item': [11], 'Advanced Artifice': [14], 'Magic Item Master': [18], 'Epic Boon': [19], 'Soul of Artifice': [20] } },
  Barbarian: { key: 'srd-2024_barbarian', die: 12, saves: 'strength constitution', slots: NONE, pools: { Rages: '2x2 3x3 4x6 5x5 6x4' },
    features: { Rage: [1], 'Reckless Attack': [2], 'Danger Sense': [2], 'Primal Knowledge': [3], 'Extra Attack': [5], 'Fast Movement': [5], 'Feral Instinct': [7], 'Brutal Strike': [9], 'Relentless Rage': [11], 'Persistent Rage': [15], 'Indomitable Might': [18], 'Epic Boon': [19], 'Primal Champion': [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Bard: { key: 'srd-2024_bard', die: 8, saves: 'dexterity charisma', slots: FULL, cantrips: '2x3 3x6 4x11', prepared: FULL_PREPARED, pools: { 'Bardic Inspiration': '3x20' },
    features: { 'Bardic Inspiration': [1], Expertise: [2, 9], 'Jack of All Trades': [2], 'Bard Subclass': [3], 'Font of Inspiration': [5], Countercharm: [7], 'Magical Secrets': [10], 'Superior Inspiration': [18], 'Words of Creation': [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Cleric: { key: 'srd-2024_cleric', die: 8, saves: 'wisdom charisma', slots: FULL, cantrips: '3x3 4x6 5x11', prepared: FULL_PREPARED, pools: { 'Channel Divinity': '0 2x4 3x12 4x3', 'Divine Intervention': '0x9 1x11' },
    features: { 'Divine Order': [1], 'Channel Divinity': [2], 'Cleric Subclasses': [3], 'Sear Undead': [5], 'Blessed Strikes': [7], 'Divine Intervention': [10], 'Improved Blessed Strikes': [14], 'Greater Divine Intervention': [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Druid: { key: 'srd-2024_druid', die: 8, saves: 'intelligence wisdom', slots: FULL, cantrips: '2x3 3x6 4x11', prepared: FULL_PREPARED, pools: { 'Wild Shape': '0 2x4 3x11 4x4' },
    features: { Druidic: [1], 'Primal Order': [1], 'Wild Shape': [2], 'Wild Companion': [2], 'Druid Subclass': [3], 'Wild Resurgence': [5], 'Elemental Fury': [7], 'Improved Elemental Fury': [15], 'Beast Spells': [18], Archdruid: [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Fighter: { key: 'srd-2024_fighter', die: 10, saves: 'strength constitution', slots: NONE, pools: { 'Second Wind': '2x3 3x6 4x11', 'Action Surge': '0 1x15 2x4', Indomitable: '0x8 1x4 2x4 3x4' },
    features: { 'Fighting Style': [1], 'Second Wind': [1], 'Action Surge': [2, 17], 'Tactical Mind': [2], 'Extra Attack': [5], 'Tactical Shift': [5], Indomitable: [9, 13, 17], 'Two Extra Attacks': [11], 'Studied Attacks': [13], 'Three Extra Attacks': [20], 'Ability Score Improvement': [4, 6, 8, 12, 14, 16] } },
  Monk: { key: 'srd-2024_monk', die: 8, saves: 'strength dexterity', slots: NONE, pools: { 'Focus Points': `0 ${LEVELS.slice(1).join(' ')}`, 'Uncanny Metabolism': '0 1x19' },
    features: { 'Martial Arts': [1], 'Unarmored Defense': [1], "Monk's Focus": [2], 'Unarmored Movement': [2], 'Deflect Attacks': [3], 'Slow Fall': [4], 'Stunning Strike': [5], 'Empowered Strikes': [6], Evasion: [7], 'Acrobatic Movement': [9], 'Heightened Focus': [10], 'Deflect Energy': [13], 'Disciplined Survivor': [14], 'Perfect Focus': [15], 'Superior Defense': [18], 'Body and Mind': [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Paladin: { key: 'srd-2024_paladin', die: 10, saves: 'wisdom charisma', slots: HALF, prepared: HALF_PREPARED, pools: { 'Lay On Hands': LEVELS.map(level => level * 5).join(' '), 'Channel Divinity': '0x2 2x8 3x10' },
    features: { 'Lay On Hands': [1], 'Fighting Style': [2], "Paladin's Smite": [2], 'Channel Divinity': [3], 'Extra Attack': [5], 'Faithful Steed': [5], 'Aura of Protection': [6], 'Abjure Foes': [9], 'Aura of Courage': [10], 'Radiant Strikes': [11], 'Restoring Touch': [14], 'Aura Expansion': [18], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Ranger: { key: 'srd-2024_ranger', die: 10, saves: 'strength dexterity', slots: HALF, prepared: HALF_PREPARED, pools: { 'Favored Enemy': '2x4 3x4 4x4 5x4 6x4', Tireless: '0x9 3x11', "Nature's Veil": '0x13 3x7' },
    features: { 'Favored Enemy': [1], 'Deft Explorer': [2], 'Fighting Style': [2], 'Extra Attack': [5], Roving: [6], Expertise: [9], Tireless: [10], 'Relentless Hunter': [13], "Nature's Veil": [14], 'Precise Hunter': [17], 'Feral Senses': [18], 'Foe Slayer': [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Rogue: { key: 'srd-2024_rogue', die: 8, saves: 'dexterity intelligence', slots: NONE, pools: { 'Stroke of Luck': '0x19 1' },
    features: { Expertise: [1, 6], 'Sneak Attack': [1], 'Cunning Action': [2], 'Steady Aim': [3], 'Cunning Strike': [5], 'Uncanny Dodge': [5], Evasion: [7], 'Reliable Talent': [7], 'Improved Cunning Strike': [11], 'Devious Strikes': [14], 'Slippery Mind': [15], Elusive: [18], 'Stroke of Luck': [20], 'Ability Score Improvement': [4, 8, 10, 12, 16] } },
  Sorcerer: { key: 'srd-2024_sorcerer', die: 6, saves: 'constitution charisma', slots: FULL, cantrips: '4x3 5x6 6x11', prepared: '2 4 6 7 9 10 11 12 14 15 16x2 17x2 18x2 19 20 21 22', pools: { 'Sorcery Points': `0 ${LEVELS.slice(1).join(' ')}`, 'Innate Sorcery': '2x20' },
    features: { 'Innate Sorcery': [1], 'Font of Magic': [2], Metamagic: [2, 10, 17], 'Sorcerer Subclass': [3], 'Sorcerous Restoration': [5], 'Sorcery Incarnate': [7], 'Arcane Apotheosis': [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Warlock: { key: 'srd-2024_warlock', die: 8, saves: 'wisdom charisma', slots: NONE, pact: ['1 2x9 3x6 4x4', '1x2 2x2 3x2 4x2 5x12'], cantrips: '2x3 3x6 4x11', prepared: '2 3 4 5 6 7 8 9 10x2 11x2 12x2 13x2 14x2 15x2',
    pools: { 'Magical Cunning': '0 1x19', 'Mystic Arcanum 6': '0x10 1x10', 'Mystic Arcanum 7': '0x12 1x8', 'Mystic Arcanum 8': '0x14 1x6', 'Mystic Arcanum 9': '0x16 1x4' },
    features: { 'Eldritch Invocations': [1], 'Pact Magic': [1], 'Magical Cunning': [2], 'Warlock Subclass': [3], 'Contact Patron': [9], 'Mystic Arcanum': [11, 13, 15, 17], 'Eldritch Master': [20], 'Ability Score Improvement': [4, 8, 12, 16] } },
  Wizard: { key: 'srd-2024_wizard', die: 6, saves: 'intelligence wisdom', slots: FULL, cantrips: '3x3 4x6 5x11', prepared: '4 5 6 7 9 10 11 12 14 15 16x2 17 18 19 21 22 23 24 25', pools: { 'Arcane Recovery': '1x20' },
    features: { 'Arcane Recovery': [1], 'Ritual Adept': [1], Scholar: [2], 'Wizard Subclass': [3], 'Memorize Spell': [5], 'Spell Mastery': [18], 'Signature Spells': [20], 'Ability Score Improvement': [4, 8, 12, 16] } }
};
