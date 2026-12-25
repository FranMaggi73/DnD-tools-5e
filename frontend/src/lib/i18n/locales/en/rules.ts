// Las palabras del juego siguen el glosario aprobado: scripts/catalog/i18n/glossary.json.
export default {
  abilities: { strength: 'Strength', dexterity: 'Dexterity', constitution: 'Constitution', intelligence: 'Intelligence', wisdom: 'Wisdom', charisma: 'Charisma' },
  abilitiesShort: { strength: 'STR', dexterity: 'DEX', constitution: 'CON', intelligence: 'INT', wisdom: 'WIS', charisma: 'CHA' },
  skills: {
    Acrobatics: 'Acrobatics', 'Animal Handling': 'Animal Handling', Arcana: 'Arcana', Athletics: 'Athletics', Deception: 'Deception', History: 'History',
    Insight: 'Insight', Intimidation: 'Intimidation', Investigation: 'Investigation', Medicine: 'Medicine', Nature: 'Nature', Perception: 'Perception',
    Performance: 'Performance', Persuasion: 'Persuasion', Religion: 'Religion', 'Sleight of Hand': 'Sleight of Hand', Stealth: 'Stealth', Survival: 'Survival'
  },
  conditions: {
    Blinded: { label: 'Blinded', description: 'Can’t see. Fails checks that need sight; its attacks have disadvantage and attacks against it have advantage.' },
    Charmed: { label: 'Charmed', description: 'Can’t attack or harm the charmer, who has advantage on social interactions with it.' },
    Deafened: { label: 'Deafened', description: 'Can’t hear. Fails checks that need hearing.' },
    Frightened: { label: 'Frightened', description: 'While the source of fear is in sight, has disadvantage on checks and attacks; can’t willingly move closer to it.' },
    Grappled: { label: 'Grappled', description: 'Speed 0. Disadvantage on attacks against anyone but the grappler; can be dragged under the grappling rules.' },
    Incapacitated: { label: 'Incapacitated', description: 'Can’t take actions, bonus actions or reactions; loses concentration and can’t speak.' },
    Invisible: { label: 'Invisible', description: 'Its effects depend on whether others can see it. It may gain advantage on initiative and attacks, and give disadvantage to attacks against it.' },
    Paralyzed: { label: 'Paralyzed', description: 'Incapacitated and speed 0. Fails Strength and Dexterity saves; attacks against it have advantage, and hits from within 5 feet are critical.' },
    Petrified: { label: 'Petrified', description: 'Incapacitated, speed 0 and transformed. Fails Strength and Dexterity saves; has resistance to all damage and immunity to the Poisoned condition.' },
    Poisoned: { label: 'Poisoned', description: 'Disadvantage on attack rolls and ability checks.' },
    Prone: { label: 'Prone', description: 'Its attacks have disadvantage. Attacks against it have advantage from within 5 feet and disadvantage from farther away.' },
    Restrained: { label: 'Restrained', description: 'Speed 0, its attacks have disadvantage and attacks against it have advantage; disadvantage on Dexterity saves.' },
    Stunned: { label: 'Stunned', description: 'Incapacitated. Fails Strength and Dexterity saves; attacks against it have advantage.' },
    Unconscious: { label: 'Unconscious', description: 'Incapacitated, speed 0 and unaware of its surroundings; usually falls prone. Fails Strength and Dexterity saves; hits from within 5 feet are critical.' }
  },
  damage: {
    acid: 'Acid', bludgeoning: 'Bludgeoning', cold: 'Cold', fire: 'Fire', force: 'Force', lightning: 'Lightning', necrotic: 'Necrotic',
    piercing: 'Piercing', poison: 'Poison', psychic: 'Psychic', radiant: 'Radiant', slashing: 'Slashing', thunder: 'Thunder'
  },
  lifeState: { alive: 'Alive', unconscious: 'Unconscious', stable: 'Stable', dead: 'Dead' },
  publicState: { healthy: 'Unhurt', hurt: 'Hurt', bloodied: 'Bloodied', down: 'Down', unconscious: 'Unconscious', stable: 'Stable', dead: 'Dead' },
  chips: {
    concentration: (spell: string) => `Concentration: ${spell}`,
    exhaustion: (level: number, penalty: number) => `Exhaustion ${level}: −${penalty} on the d20`,
    inspiration: 'Inspiration',
    inspirationReady: 'Heroic Inspiration available'
  },
  difficulty: { trivial: 'Below low', low: 'Low', moderate: 'Moderate', high: 'High' },
  coins: {
    names: { platinum: 'platinum', gold: 'gold', silver: 'silver', copper: 'copper' },
    amount: (count: number, coin: string) => `${count} ${coin}`,
    none: 'nothing'
  },
  roll: {
    attack: 'Roll attack',
    dice: 'Roll dice',
    attackFormula: (formula: string) => `Roll attack: ${formula}`,
    attackFor: (label: string, formula: string) => `Roll attack for ${label}: ${formula}`,
    diceFormula: (formula: string) => `Roll dice: ${formula}`,
    diceFor: (label: string, formula: string) => `Roll dice for ${label}: ${formula}`,
    attackLabel: (label: string) => `${label} (attack)`,
    criticalLabel: (label: string) => `${label} (critical)`,
    advantage: 'advantage',
    disadvantage: 'disadvantage'
  },
  diceErrors: {
    format: 'Write a roll such as 2d6+3.',
    noDice: 'Add at least one die, for example 1d20.',
    sides: (max: number) => `Dice can have 2 to ${max} sides.`,
    count: (max: number) => `Up to ${max} dice per roll.`,
    modifier: 'The modifier is too large.'
  },
  health: {
    whole: (max: number) => `Use a whole number from 0 to ${max}.`,
    pendingConcentration: 'Resolve the pending concentration save before applying another source of damage.',
    deadHeal: 'Healing doesn’t revive a dead character. Use Revive after settling it with the DM.',
    reviveAmount: 'Reviving takes at least 1 HP.',
    reviveExhaustion: 'The DM must resolve level 6 exhaustion first.',
    deathSaveState: 'Death saves are only rolled at 0 HP while not stable.',
    deathSaveRoll: 'Enter the natural d20 result (1–20).',
    deathSaveModifier: 'Invalid saving throw modifier.',
    stabilize: 'Only a living creature at 0 HP can be stabilized.',
    knockout: 'Only a creature at 0 HP can be knocked unconscious.',
    concentrateIncapacitated: 'Can’t concentrate while incapacitated.',
    restDead: 'A rest doesn’t revive a dead creature.',
    restNeedsHp: 'Starting a rest takes at least 1 HP.',
    longRestNeedsHp: 'A long rest takes at least 1 HP when it starts.',
    hitDiceLeft: 'Not enough Hit Dice left.',
    hitDieRoll: 'Invalid Hit Die result.'
  },
  armor: {
    unarmored: 'No armor',
    unarmoredDefense: 'Unarmored Defense',
    footwork: 'Dazzling Footwork',
    draconic: 'Draconic Resilience',
    defenseStyle: 'Defense style',
    other: 'Other',
    needsStrength: (armor: string, strength: number) => `${armor} needs Strength ${strength}: without it, speed drops by 10 feet.`,
    needsAttunement: (item: string) => `${item} doesn’t add its magic until you attune to it.`,
    baseRange: 'Base AC must be a whole number from 0 to 99.',
    bonusRange: 'The AC bonus must be a whole number from +0 to +3.',
    nonmagicalBonus: 'Nonmagical armor must have a +0 bonus.',
    attunementNeedsMagic: 'To require attunement, mark the item as magical.',
    dexterityFull: 'Add your full Dexterity.',
    dexterityMedium: 'Add your Dexterity, up to +2.',
    dexterityNone: 'Dexterity isn’t added.'
  },
  weapon: {
    unarmed: 'Unarmed Strike',
    extraDamage: 'Extra damage goes like 2, 1d6 or 1d6+2.',
    handling: 'Choose how the weapon is used.',
    fixedDamage: 'Fixed damage must be a whole number from 0 to 999.',
    diceCount: 'The number of dice must be a whole number from 1 to 100.',
    die: 'Choose a valid damage die.',
    damageMode: 'Choose the damage mode.',
    twoHandedCount: 'The number of two-handed dice must be a whole number from 1 to 100.',
    twoHandedDie: 'Choose a valid die for two-handed damage.',
    damageType: 'Choose a valid damage type.',
    bonusRange: 'The weapon bonus must be a whole number from +0 to +5.',
    nonmagicalBonus: 'A nonmagical weapon must have a +0 bonus.',
    attunementNeedsMagic: 'To require attunement, mark the weapon as magical.'
  },
  items: {
    types: {
      weapon: { one: 'Weapon', many: 'Weapons' }, armor: { one: 'Armor', many: 'Armor' }, shield: { one: 'Shield', many: 'Shields' }, tool: { one: 'Tool', many: 'Tools' },
      consumable: { one: 'Consumable', many: 'Consumables' }, treasure: { one: 'Treasure', many: 'Treasure' }, other: { one: 'Other', many: 'Other items' }
    },
    rarities: { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', 'very rare': 'Very Rare', legendary: 'Legendary', artifact: 'Artifact', varies: 'Varies' },
    categories: { martial: 'Martial', simple: 'Simple', light: 'Light', medium: 'Medium', heavy: 'Heavy', shield: 'Shield', melee: 'melee', ranged: 'ranged' },
    attuned: 'attuned',
    needsAttunement: 'requires attunement',
    unidentified: 'unidentified',
    twoHanded: (dice: string) => `${dice} two-handed`,
    armorClass: (value: string) => `AC ${value}`,
    magical: 'magical',
    gold: (value: string) => `${value} gp`,
    separator: ', '
  },
  classes: {
    gains: {
      light: 'light armor', medium: 'medium armor', shield: 'shields', martial: 'martial weapons', "Tinker's Tools": 'tinker’s tools', "Thieves' Tools": 'thieves’ tools',
      'Musical Instrument': 'one musical instrument', listSkill: 'one skill from its list', anySkill: 'one skill of your choice'
    },
    atLevel: (name: string, level: number) => `level ${level} ${name}`
  },
  spellSlots: {
    slot: (level: number) => `Level ${level} spell slot`,
    pact: (level: number) => `Level ${level} pact slot`,
    arcanum: (level: number) => `Level ${level} Mystic Arcanum`
  },
  pools: { invalid: 'Check the names, amounts and recovery of the resources.' },
  forms: {
    challenge: (challenge: string, max: string) => `its challenge rating is ${challenge} and the maximum is ${max}`,
    flies: 'it flies, which isn’t allowed until level 8',
    swims: 'it swims, which isn’t allowed until level 4',
    lifeless: 'was left without hit points',
    temporaryGone: 'ran out of temporary hit points',
    incapacitated: 'became incapacitated',
    castsAll: 'Can cast spells, except those with a Material component.',
    castsMost: 'Can cast spells, except those with a Material component that has a cost or is consumed.',
    castsCircle: 'Can only cast its circle’s spells, and keeps concentration.',
    castsNone: 'Can’t cast spells, but keeps concentration.'
  },
  creatures: {
    ownSource: 'Homebrew creature',
    unnamed: 'Unnamed',
    nameRequired: 'Give the creature a name.',
    tooLong: 'The sheet is too long. Shorten the texts.',
    invalidInTemplate: 'The template contains an invalid creature.',
    templateInvalid: 'The template isn’t valid.',
    templateSize: 'The template must have 1 to 50 creatures.',
    sizes: { Tiny: 'Tiny', Small: 'Small', Medium: 'Medium', Large: 'Large', Huge: 'Huge', Gargantuan: 'Gargantuan' },
    types: {
      Aberration: 'Aberration', Beast: 'Beast', Celestial: 'Celestial', Construct: 'Construct', Dragon: 'Dragon', Elemental: 'Elemental', Fey: 'Fey', Fiend: 'Fiend',
      Giant: 'Giant', Humanoid: 'Humanoid', Monstrosity: 'Monstrosity', Ooze: 'Ooze', Plant: 'Plant', Undead: 'Undead'
    },
    speeds: { walk: 'Walk', fly: 'Fly', swim: 'Swim', climb: 'Climb', burrow: 'Burrow' },
    actionLists: { special_abilities: 'Traits', actions: 'Actions', bonus_actions: 'Bonus Actions', reactions: 'Reactions', legendary_actions: 'Legendary Actions' },
    // Lo que va antes del texto de una acción del catálogo.
    actionNotes: {
      cost: (count: number) => `Cost: ${count} legendary actions.`,
      perDay: (count: number) => `${count}/day.`,
      recharge: (from: string) => `Recharge: ${from}.`,
      form: (form: string) => `Form: ${form}.`
    },
    // `diceInText` tiene que reconocer el bono de estos dos textos: hay una prueba.
    meleeAttack: (bonus: string, reach: string, damage: string, type: string) => `Melee Attack Roll: ${bonus}, reach ${reach} ft. Hit: ${damage} ${type} damage.`,
    rangedAttack: (bonus: string, range: string, damage: string, type: string) => `Ranged Attack Roll: ${bonus}, range ${range} ft. Hit: ${damage} ${type} damage.`,
    attackDamage: {
      acid: 'acid', bludgeoning: 'bludgeoning', cold: 'cold', fire: 'fire', force: 'force', lightning: 'lightning', necrotic: 'necrotic',
      piercing: 'piercing', poison: 'poison', psychic: 'psychic', radiant: 'radiant', slashing: 'slashing', thunder: 'thunder'
    }
  },
  build: {
    spellLevels: 'Check the spell levels and the spell slots.',
    tooLarge: 'The expanded sheet is over the size limit.',
    chooseSkills: (count: number, skills: string) => `Choose ${count}: ${skills}`,
    chooseAnySkills: (count: number) => `Choose any ${count}`
  },
  // Pedazos de una lista de habilidades del catálogo, que viene en inglés: «Choose 2: Arcana, Insight, or Religion».
  skillText: { choose: 'Choose', chooseAny: 'Choose any', or: ', or ', skills: ' skills' },
  traits: {
    // Los idiomas que da una especie o un trasfondo, y lo que se deja a elección.
    languageNames: {
      Common: 'Common', Dwarvish: 'Dwarvish', Elvish: 'Elvish', Giant: 'Giant', Gnomish: 'Gnomish', Goblin: 'Goblin', Halfling: 'Halfling', Orc: 'Orc',
      Abyssal: 'Abyssal', Celestial: 'Celestial', Draconic: 'Draconic', 'Deep Speech': 'Deep Speech', Infernal: 'Infernal', Primordial: 'Primordial', Aquan: 'Aquan', Auran: 'Auran',
      Ignan: 'Ignan', Terran: 'Terran', Sylvan: 'Sylvan', Undercommon: 'Undercommon', Druidic: 'Druidic', "Thieves' Cant": "Thieves' Cant"
    },
    open: { other: 'other', any: 'any', anyStandard: 'a standard language', anyArtisansTool: 'artisan’s tools of your choice', anyGamingSet: 'a gaming set of your choice', anyMusicalInstrument: 'a musical instrument of your choice' },
    choose: (amount: string, options: string) => `Choose ${amount}: ${options}`,
    or: ' or ',
    speed: (feet: string) => `Speed: ${feet} feet`,
    speedVaries: 'Speed: depends on the mode',
    size: (sizes: string) => `Size: ${sizes}`,
    sizes: { S: 'Small', M: 'Medium', L: 'Large' },
    ability: (text: string) => `Ability scores: ${text}`,
    skills: (text: string) => `Skills: ${text}`,
    tools: (text: string) => `Tools: ${text}`,
    languages: (text: string) => `Languages: ${text}`,
    feats: (text: string) => `Feats: ${text}`,
    needsLevel: (level: number) => `Prerequisite: level ${level}`,
    needs: (text: string) => `Prerequisite: ${text}`,
    needsSpellcasting: 'Prerequisite: spellcasting'
  },
  members: { gone: (name: string) => `${name} (no longer in the campaign)`, dm: (name: string) => `${name} (DM)` },
  conditionNotFound: 'Condition not found'
};
