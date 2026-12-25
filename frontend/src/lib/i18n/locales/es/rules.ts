import type { Translation } from '../../types';
import type en from '../en/rules';

export default {
  abilities: { strength: 'Fuerza', dexterity: 'Destreza', constitution: 'Constitución', intelligence: 'Inteligencia', wisdom: 'Sabiduría', charisma: 'Carisma' },
  abilitiesShort: { strength: 'FUE', dexterity: 'DES', constitution: 'CON', intelligence: 'INT', wisdom: 'SAB', charisma: 'CAR' },
  skills: {
    Acrobatics: 'Acrobacias', 'Animal Handling': 'Trato con animales', Arcana: 'Conocimiento arcano', Athletics: 'Atletismo', Deception: 'Engaño', History: 'Historia',
    Insight: 'Perspicacia', Intimidation: 'Intimidación', Investigation: 'Investigación', Medicine: 'Medicina', Nature: 'Naturaleza', Perception: 'Percepción',
    Performance: 'Interpretación', Persuasion: 'Persuasión', Religion: 'Religión', 'Sleight of Hand': 'Juego de manos', Stealth: 'Sigilo', Survival: 'Supervivencia'
  },
  conditions: {
    Blinded: { label: 'Cegado', description: 'No ve. Falla pruebas que requieren vista; sus ataques tienen desventaja y los ataques contra él, ventaja.' },
    Charmed: { label: 'Hechizado', description: 'No puede atacar ni dañar al hechizador. Este tiene ventaja al interactuar socialmente con él.' },
    Deafened: { label: 'Ensordecido', description: 'No oye. Falla pruebas que requieren audición.' },
    Frightened: { label: 'Asustado', description: 'Con el origen del miedo a la vista, tiene desventaja en pruebas y ataques; no puede acercarse voluntariamente a ese origen.' },
    Grappled: { label: 'Agarrado', description: 'Velocidad 0. Desventaja al atacar a alguien distinto del agarrador; puede ser arrastrado según las reglas de agarre.' },
    Incapacitated: { label: 'Incapacitado', description: 'No puede realizar acciones, acciones adicionales ni reacciones; pierde concentración y no puede hablar.' },
    Invisible: { label: 'Invisible', description: 'Sus efectos dependen de si los demás pueden verlo. Puede obtener ventaja en iniciativa y ataques, y desventaja en ataques contra él.' },
    Paralyzed: { label: 'Paralizado', description: 'Incapacitado y velocidad 0. Falla salvaciones de Fuerza y Destreza; ataques contra él con ventaja y críticos si impactan desde 5 pies.' },
    Petrified: { label: 'Petrificado', description: 'Incapacitado, velocidad 0 y transformado. Falla salvaciones de Fuerza/Destreza; tiene resistencia a todo el daño e inmunidad al estado envenenado.' },
    Poisoned: { label: 'Envenenado', description: 'Desventaja en tiradas de ataque y pruebas de característica.' },
    Prone: { label: 'Derribado', description: 'Sus ataques tienen desventaja. Los ataques contra él tienen ventaja desde 5 pies y desventaja desde más lejos.' },
    Restrained: { label: 'Apresado', description: 'Velocidad 0, ataques con desventaja y ataques contra él con ventaja; desventaja en salvaciones de Destreza.' },
    Stunned: { label: 'Aturdido', description: 'Incapacitado. Falla salvaciones de Fuerza y Destreza; ataques contra él con ventaja.' },
    Unconscious: { label: 'Inconsciente', description: 'Incapacitado, velocidad 0 y sin consciencia del entorno; normalmente cae derribado. Falla salvaciones de Fuerza/Destreza; impactos desde 5 pies son críticos.' }
  },
  damage: {
    acid: 'Ácido', bludgeoning: 'Contundente', cold: 'Frío', fire: 'Fuego', force: 'Fuerza', lightning: 'Relámpago', necrotic: 'Necrótico',
    piercing: 'Perforante', poison: 'Veneno', psychic: 'Psíquico', radiant: 'Radiante', slashing: 'Cortante', thunder: 'Trueno'
  },
  lifeState: { alive: 'Vivo', unconscious: 'Inconsciente', stable: 'Estable', dead: 'Muerto' },
  publicState: { healthy: 'Ileso', hurt: 'Herido', bloodied: 'Maltrecho', down: 'Caído', unconscious: 'Inconsciente', stable: 'Estable', dead: 'Muerto' },
  chips: {
    concentration: (spell) => `Concentración: ${spell}`,
    exhaustion: (level, penalty) => `Cansancio ${level}: −${penalty} al d20`,
    inspiration: 'Inspiración',
    inspirationReady: 'Inspiración heroica disponible'
  },
  difficulty: { trivial: 'Menos que baja', low: 'Baja', moderate: 'Moderada', high: 'Alta' },
  coins: {
    names: { platinum: 'platino', gold: 'oro', silver: 'plata', copper: 'cobre' },
    amount: (count, coin) => `${count} de ${coin}`,
    none: 'nada'
  },
  roll: {
    attack: 'Tirar ataque',
    dice: 'Tirar dados',
    attackFormula: (formula) => `Tirar ataque: ${formula}`,
    attackFor: (label, formula) => `Tirar ataque de ${label}: ${formula}`,
    diceFormula: (formula) => `Tirar dados: ${formula}`,
    diceFor: (label, formula) => `Tirar dados de ${label}: ${formula}`,
    attackLabel: (label) => `${label} (ataque)`,
    criticalLabel: (label) => `${label} (crítico)`,
    advantage: 'ventaja',
    disadvantage: 'desventaja'
  },
  diceErrors: {
    format: 'Escribí una tirada como 2d6+3.',
    noDice: 'Agregá al menos un dado, por ejemplo 1d20.',
    sides: (max) => `Los dados van de 2 a ${max} caras.`,
    count: (max) => `Hasta ${max} dados por tirada.`,
    modifier: 'El modificador es demasiado grande.'
  },
  health: {
    whole: (max) => `Usá un entero entre 0 y ${max}.`,
    pendingConcentration: 'Resolvé la salvación de concentración pendiente antes de aplicar otra fuente de daño.',
    deadHeal: 'La curación no revive a un personaje muerto. Usá Revivir tras resolverlo con el DM.',
    reviveAmount: 'Revivir requiere al menos 1 HP.',
    reviveExhaustion: 'El DM debe resolver primero el cansancio de nivel 6.',
    deathSaveState: 'Solo se tiran salvaciones de muerte estando a 0 HP, sin estabilizar.',
    deathSaveRoll: 'Indicá el resultado natural del d20 (1–20).',
    deathSaveModifier: 'Modificador de salvación inválido.',
    stabilize: 'Solo se puede estabilizar a una criatura viva a 0 HP.',
    knockout: 'Solo se puede dejar inconsciente a una criatura con 0 de vida.',
    concentrateIncapacitated: 'No puede concentrarse estando incapacitado.',
    restDead: 'Un descanso no revive a una criatura muerta.',
    restNeedsHp: 'Para iniciar un descanso se requiere al menos 1 HP.',
    longRestNeedsHp: 'El descanso largo requiere al menos 1 HP al iniciarlo.',
    hitDiceLeft: 'No quedan suficientes dados de golpe.',
    hitDieRoll: 'Resultado de dado de golpe inválido.'
  },
  armor: {
    unarmored: 'Sin armadura',
    unarmoredDefense: 'Defensa sin armadura',
    footwork: 'Juego de pies',
    draconic: 'Resistencia dracónica',
    defenseStyle: 'Estilo de defensa',
    other: 'Otros',
    needsStrength: (armor, strength) => `${armor} pide Fuerza ${strength}: sin ella, la velocidad baja 10 pies.`,
    needsAttunement: (item) => `${item} no suma su magia hasta que se sintonice.`,
    baseRange: 'La CA base debe ser un entero entre 0 y 99.',
    bonusRange: 'El bono de CA debe ser un entero entre +0 y +3.',
    nonmagicalBonus: 'Una armadura no mágica debe tener bono +0.',
    attunementNeedsMagic: 'La sintonización requiere marcar el objeto como mágico.',
    dexterityFull: 'Se le suma la Destreza completa.',
    dexterityMedium: 'Se le suma la Destreza, hasta +2.',
    dexterityNone: 'No se le suma la Destreza.'
  },
  weapon: {
    unarmed: 'Ataque sin armas',
    extraDamage: 'Lo que se suma va como 2, 1d6 o 1d6+2.',
    handling: 'Elegí cómo se usa el arma.',
    fixedDamage: 'El daño fijo debe ser un entero entre 0 y 999.',
    diceCount: 'La cantidad de dados debe ser un entero entre 1 y 100.',
    die: 'Elegí un dado de daño válido.',
    damageMode: 'Elegí el modo de daño.',
    twoHandedCount: 'La cantidad de dados a dos manos debe ser un entero entre 1 y 100.',
    twoHandedDie: 'Elegí un dado válido para el daño a dos manos.',
    damageType: 'Elegí un tipo de daño válido.',
    bonusRange: 'El bono del arma debe ser un entero entre +0 y +5.',
    nonmagicalBonus: 'Un arma no mágica debe tener bono +0.',
    attunementNeedsMagic: 'La sintonización requiere marcar el arma como mágica.'
  },
  items: {
    types: {
      weapon: { one: 'Arma', many: 'Armas' }, armor: { one: 'Armadura', many: 'Armaduras' }, shield: { one: 'Escudo', many: 'Escudos' }, tool: { one: 'Herramienta', many: 'Herramientas' },
      consumable: { one: 'Consumible', many: 'Consumibles' }, treasure: { one: 'Tesoro', many: 'Tesoros' }, other: { one: 'Otro', many: 'Otros objetos' }
    },
    rarities: { common: 'Común', uncommon: 'Infrecuente', rare: 'Raro', 'very rare': 'Muy raro', legendary: 'Legendario', artifact: 'Artefacto', varies: 'Rareza variable' },
    categories: { martial: 'Marcial', simple: 'Simple', light: 'Ligera', medium: 'Media', heavy: 'Pesada', shield: 'Escudo', melee: 'cuerpo a cuerpo', ranged: 'a distancia' },
    attuned: 'sintonizado',
    needsAttunement: 'requiere sintonización',
    unidentified: 'sin identificar',
    twoHanded: (dice) => `${dice} a dos manos`,
    armorClass: (value) => `CA ${value}`,
    magical: 'mágico',
    gold: (value) => `${value} po`,
    separator: ', '
  },
  classes: {
    gains: {
      light: 'armadura ligera', medium: 'armadura media', shield: 'escudos', martial: 'armas marciales', "Tinker's Tools": 'herramientas de hojalatero', "Thieves' Tools": 'herramientas de ladrón',
      'Musical Instrument': 'un instrumento musical', listSkill: 'una habilidad de su lista', anySkill: 'una habilidad a elección'
    },
    atLevel: (name, level) => `${name} de nivel ${level}`
  },
  spellSlots: {
    slot: (level) => `Espacio de nivel ${level}`,
    pact: (level) => `Espacio de pacto, nivel ${level}`,
    arcanum: (level) => `Arcanum místico, nivel ${level}`
  },
  pools: { invalid: 'Revisá nombres, cantidades y recuperación de los recursos.' },
  forms: {
    challenge: (challenge, max) => `es de desafío ${challenge} y su máximo es ${max}`,
    flies: 'vuela, y eso recién se puede desde el nivel 8',
    swims: 'nada, y eso recién se puede desde el nivel 4',
    lifeless: 'quedó sin vida',
    temporaryGone: 'se terminó su vida temporal',
    incapacitated: 'quedó incapacitado',
    castsAll: 'Puede lanzar conjuros, salvo los que llevan un componente material.',
    castsMost: 'Puede lanzar conjuros, salvo los que llevan un componente material con precio o que se gasta.',
    castsCircle: 'Solo puede lanzar los conjuros de su círculo, y mantiene la concentración.',
    castsNone: 'No puede lanzar conjuros, pero mantiene la concentración.'
  },
  creatures: {
    ownSource: 'Creación propia',
    unnamed: 'Sin nombre',
    nameRequired: 'Ponele un nombre a la criatura.',
    tooLong: 'La ficha es demasiado larga. Acortá los textos.',
    invalidInTemplate: 'La plantilla contiene una criatura inválida.',
    templateInvalid: 'La plantilla no es válida.',
    templateSize: 'La plantilla debe tener entre 1 y 50 criaturas.',
    sizes: { Tiny: 'Diminuta', Small: 'Pequeña', Medium: 'Mediana', Large: 'Grande', Huge: 'Enorme', Gargantuan: 'Gargantuesca' },
    types: {
      Aberration: 'Aberración', Beast: 'Bestia', Celestial: 'Celestial', Construct: 'Autómata', Dragon: 'Dragón', Elemental: 'Elemental', Fey: 'Feérico', Fiend: 'Infernal',
      Giant: 'Gigante', Humanoid: 'Humanoide', Monstrosity: 'Monstruosidad', Ooze: 'Cieno', Plant: 'Planta', Undead: 'Muerto viviente'
    },
    speeds: { walk: 'Caminar', fly: 'Volar', swim: 'Nadar', climb: 'Trepar', burrow: 'Excavar' },
    actionLists: { special_abilities: 'Rasgos', actions: 'Acciones', bonus_actions: 'Acciones adicionales', reactions: 'Reacciones', legendary_actions: 'Acciones legendarias' },
    actionNotes: {
      cost: (count) => `Coste: ${count} acciones legendarias.`,
      perDay: (count) => `${count}/día.`,
      recharge: (from) => `Recarga: ${from}.`,
      form: (form) => `Forma: ${form}.`
    },
    meleeAttack: (bonus, reach, damage, type) => `Ataque cuerpo a cuerpo: ${bonus} para impactar, alcance ${reach} pies. Impacto: ${damage} de daño ${type}.`,
    rangedAttack: (bonus, range, damage, type) => `Ataque a distancia: ${bonus} para impactar, alcance ${range} pies. Impacto: ${damage} de daño ${type}.`,
    attackDamage: {
      acid: 'de ácido', bludgeoning: 'contundente', cold: 'de frío', fire: 'de fuego', force: 'de fuerza', lightning: 'de relámpago', necrotic: 'necrótico',
      piercing: 'perforante', poison: 'de veneno', psychic: 'psíquico', radiant: 'radiante', slashing: 'cortante', thunder: 'de trueno'
    }
  },
  build: {
    spellLevels: 'Revisá los niveles de conjuros y los espacios de conjuro.',
    tooLarge: 'La ficha ampliada supera el tamaño permitido.',
    chooseSkills: (count, skills) => `Elegí ${count}: ${skills}`,
    chooseAnySkills: (count) => `Elegí ${count}, las que quieras`
  },
  skillText: { choose: 'Elegí', chooseAny: 'Elegí', or: ' o ', skills: ' habilidades' },
  traits: {
    // Los idiomas que da una especie o un trasfondo, y lo que se deja a elección.
    languageNames: {
      Common: 'común', Dwarvish: 'enano', Elvish: 'élfico', Giant: 'gigante', Gnomish: 'gnómico', Goblin: 'goblin', Halfling: 'mediano', Orc: 'orco',
      Abyssal: 'abisal', Celestial: 'celestial', Draconic: 'dracónico', 'Deep Speech': 'habla de las profundidades', Infernal: 'infernal', Primordial: 'primordial', Aquan: 'acuano', Auran: 'aurano',
      Ignan: 'ígneo', Terran: 'terrano', Sylvan: 'silvano', Undercommon: 'infracomún', Druidic: 'druídico', "Thieves' Cant": 'jerga de ladrones'
    },
    open: { other: 'otro', any: 'a elección', anyStandard: 'un idioma estándar', anyArtisansTool: 'herramientas de artesano a elección', anyGamingSet: 'un juego a elección', anyMusicalInstrument: 'un instrumento musical a elección' },
    choose: (amount, options) => `Elegir ${amount}: ${options}`,
    or: ' o ',
    speed: (feet) => `Velocidad: ${feet} pies`,
    speedVaries: 'Velocidad: según modo pies',
    size: (sizes) => `Tamaño: ${sizes}`,
    sizes: { S: 'Pequeño', M: 'Mediano', L: 'Grande' },
    ability: (text) => `Características: ${text}`,
    skills: (text) => `Habilidades: ${text}`,
    tools: (text) => `Herramientas: ${text}`,
    languages: (text) => `Idiomas: ${text}`,
    feats: (text) => `Dotes: ${text}`,
    needsLevel: (level) => `Requisito: nivel ${level}`,
    needs: (text) => `Requisito: ${text}`,
    needsSpellcasting: 'Requisito: lanzamiento de conjuros'
  },
  members: { gone: (name) => `${name} (ya no está en la campaña)`, dm: (name) => `${name} (DM)` },
  conditionNotFound: 'Estado no encontrado'
} satisfies Translation<typeof en>;
