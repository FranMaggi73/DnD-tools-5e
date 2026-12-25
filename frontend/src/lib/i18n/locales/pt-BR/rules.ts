import type { Translation } from '../../types';
import type en from '../en/rules';

export default {
  abilities: { strength: 'Força', dexterity: 'Destreza', constitution: 'Constituição', intelligence: 'Inteligência', wisdom: 'Sabedoria', charisma: 'Carisma' },
  abilitiesShort: { strength: 'FOR', dexterity: 'DES', constitution: 'CON', intelligence: 'INT', wisdom: 'SAB', charisma: 'CAR' },
  skills: {
    Acrobatics: 'Acrobacia', 'Animal Handling': 'Lidar com Animais', Arcana: 'Arcanismo', Athletics: 'Atletismo', Deception: 'Enganação', History: 'História',
    Insight: 'Intuição', Intimidation: 'Intimidação', Investigation: 'Investigação', Medicine: 'Medicina', Nature: 'Natureza', Perception: 'Percepção',
    Performance: 'Atuação', Persuasion: 'Persuasão', Religion: 'Religião', 'Sleight of Hand': 'Prestidigitação', Stealth: 'Furtividade', Survival: 'Sobrevivência'
  },
  conditions: {
    Blinded: { label: 'Cego', description: 'Não enxerga. Falha em testes que exigem visão; seus ataques têm desvantagem e os ataques contra ele têm vantagem.' },
    Charmed: { label: 'Enfeitiçado', description: 'Não pode atacar nem ferir quem o enfeitiçou, que tem vantagem em interações sociais com ele.' },
    Deafened: { label: 'Surdo', description: 'Não ouve. Falha em testes que exigem audição.' },
    Frightened: { label: 'Amedrontado', description: 'Com a fonte do medo à vista, tem desvantagem em testes e ataques; não pode se aproximar dela por vontade própria.' },
    Grappled: { label: 'Agarrado', description: 'Deslocamento 0. Desvantagem ao atacar qualquer um que não seja quem o agarra; pode ser arrastado conforme as regras de agarrar.' },
    Incapacitated: { label: 'Incapacitado', description: 'Não pode realizar ações, ações bônus nem reações; perde a concentração e não pode falar.' },
    Invisible: { label: 'Invisível', description: 'Os efeitos dependem de os outros conseguirem vê-lo. Pode ter vantagem na iniciativa e nos ataques, e impor desvantagem aos ataques contra ele.' },
    Paralyzed: { label: 'Paralisado', description: 'Incapacitado e com deslocamento 0. Falha em salvaguardas de Força e Destreza; ataques contra ele têm vantagem e são críticos se acertarem a até 5 pés.' },
    Petrified: { label: 'Petrificado', description: 'Incapacitado, com deslocamento 0 e transformado. Falha em salvaguardas de Força e Destreza; tem resistência a todo dano e imunidade à condição Envenenado.' },
    Poisoned: { label: 'Envenenado', description: 'Desvantagem em jogadas de ataque e testes de atributo.' },
    Prone: { label: 'Caído', description: 'Seus ataques têm desvantagem. Ataques contra ele têm vantagem a até 5 pés e desvantagem de mais longe.' },
    Restrained: { label: 'Contido', description: 'Deslocamento 0, seus ataques têm desvantagem e os ataques contra ele têm vantagem; desvantagem em salvaguardas de Destreza.' },
    Stunned: { label: 'Atordoado', description: 'Incapacitado. Falha em salvaguardas de Força e Destreza; ataques contra ele têm vantagem.' },
    Unconscious: { label: 'Inconsciente', description: 'Incapacitado, com deslocamento 0 e sem noção do que há ao redor; normalmente fica caído. Falha em salvaguardas de Força e Destreza; acertos a até 5 pés são críticos.' }
  },
  damage: {
    acid: 'Ácido', bludgeoning: 'Concussão', cold: 'Frio', fire: 'Fogo', force: 'Energia', lightning: 'Elétrico', necrotic: 'Necrótico',
    piercing: 'Perfurante', poison: 'Veneno', psychic: 'Psíquico', radiant: 'Radiante', slashing: 'Cortante', thunder: 'Trovejante'
  },
  lifeState: { alive: 'Vivo', unconscious: 'Inconsciente', stable: 'Estável', dead: 'Morto' },
  publicState: { healthy: 'Ileso', hurt: 'Ferido', bloodied: 'Sangrando', down: 'Abatido', unconscious: 'Inconsciente', stable: 'Estável', dead: 'Morto' },
  chips: {
    concentration: (spell) => `Concentração: ${spell}`,
    exhaustion: (level, penalty) => `Exaustão ${level}: −${penalty} no d20`,
    inspiration: 'Inspiração',
    inspirationReady: 'Inspiração Heroica disponível'
  },
  difficulty: { trivial: 'Abaixo de baixa', low: 'Baixa', moderate: 'Moderada', high: 'Alta' },
  coins: {
    names: { platinum: 'platina', gold: 'ouro', silver: 'prata', copper: 'cobre' },
    amount: (count, coin) => `${count} de ${coin}`,
    none: 'nada'
  },
  roll: {
    attack: 'Rolar ataque',
    dice: 'Rolar dados',
    attackFormula: (formula) => `Rolar ataque: ${formula}`,
    attackFor: (label, formula) => `Rolar ataque de ${label}: ${formula}`,
    diceFormula: (formula) => `Rolar dados: ${formula}`,
    diceFor: (label, formula) => `Rolar dados de ${label}: ${formula}`,
    attackLabel: (label) => `${label} (ataque)`,
    criticalLabel: (label) => `${label} (crítico)`,
    advantage: 'vantagem',
    disadvantage: 'desvantagem'
  },
  diceErrors: {
    format: 'Escreva uma rolagem como 2d6+3.',
    noDice: 'Adicione pelo menos um dado, por exemplo 1d20.',
    sides: (max) => `Os dados vão de 2 a ${max} faces.`,
    count: (max) => `Até ${max} dados por rolagem.`,
    modifier: 'O modificador é grande demais.'
  },
  health: {
    whole: (max) => `Use um número inteiro de 0 a ${max}.`,
    pendingConcentration: 'Resolva a salvaguarda de concentração pendente antes de aplicar outra fonte de dano.',
    deadHeal: 'A cura não revive um personagem morto. Use Reviver depois de resolver isso com o DM.',
    reviveAmount: 'Reviver exige pelo menos 1 PV.',
    reviveExhaustion: 'O DM precisa resolver primeiro a exaustão de nível 6.',
    deathSaveState: 'Salvaguardas contra a morte só são feitas com 0 PV e sem estar estabilizado.',
    deathSaveRoll: 'Informe o resultado natural do d20 (1–20).',
    deathSaveModifier: 'Modificador de salvaguarda inválido.',
    stabilize: 'Só é possível estabilizar uma criatura viva com 0 PV.',
    knockout: 'Só é possível deixar inconsciente uma criatura com 0 PV.',
    concentrateIncapacitated: 'Não pode se concentrar enquanto está incapacitado.',
    restDead: 'Um descanso não revive uma criatura morta.',
    restNeedsHp: 'Para iniciar um descanso é preciso ter pelo menos 1 PV.',
    longRestNeedsHp: 'O descanso longo exige pelo menos 1 PV ao começar.',
    hitDiceLeft: 'Não restam Dados de Vida suficientes.',
    hitDieRoll: 'Resultado de Dado de Vida inválido.'
  },
  armor: {
    unarmored: 'Sem armadura',
    unarmoredDefense: 'Defesa sem Armadura',
    footwork: 'Jogo de pés',
    draconic: 'Resiliência Dracônica',
    defenseStyle: 'Estilo de defesa',
    other: 'Outros',
    needsStrength: (armor, strength) => `${armor} exige Força ${strength}: sem ela, o deslocamento diminui 10 pés.`,
    needsAttunement: (item) => `${item} não soma sua magia até ser sintonizado.`,
    baseRange: 'A CA base deve ser um número inteiro de 0 a 99.',
    bonusRange: 'O bônus de CA deve ser um número inteiro de +0 a +3.',
    nonmagicalBonus: 'Uma armadura não mágica deve ter bônus +0.',
    attunementNeedsMagic: 'Para exigir sintonização, marque o item como mágico.',
    dexterityFull: 'Soma-se a Destreza inteira.',
    dexterityMedium: 'Soma-se a Destreza, até +2.',
    dexterityNone: 'Não se soma a Destreza.'
  },
  weapon: {
    unarmed: 'Ataque Desarmado',
    extraDamage: 'O dano extra é escrito como 2, 1d6 ou 1d6+2.',
    handling: 'Escolha como a arma é usada.',
    fixedDamage: 'O dano fixo deve ser um número inteiro de 0 a 999.',
    diceCount: 'A quantidade de dados deve ser um número inteiro de 1 a 100.',
    die: 'Escolha um dado de dano válido.',
    damageMode: 'Escolha o modo de dano.',
    twoHandedCount: 'A quantidade de dados com duas mãos deve ser um número inteiro de 1 a 100.',
    twoHandedDie: 'Escolha um dado válido para o dano com duas mãos.',
    damageType: 'Escolha um tipo de dano válido.',
    bonusRange: 'O bônus da arma deve ser um número inteiro de +0 a +5.',
    nonmagicalBonus: 'Uma arma não mágica deve ter bônus +0.',
    attunementNeedsMagic: 'Para exigir sintonização, marque a arma como mágica.'
  },
  items: {
    types: {
      weapon: { one: 'Arma', many: 'Armas' }, armor: { one: 'Armadura', many: 'Armaduras' }, shield: { one: 'Escudo', many: 'Escudos' }, tool: { one: 'Ferramenta', many: 'Ferramentas' },
      consumable: { one: 'Consumível', many: 'Consumíveis' }, treasure: { one: 'Tesouro', many: 'Tesouros' }, other: { one: 'Outro', many: 'Outros itens' }
    },
    rarities: { common: 'Comum', uncommon: 'Incomum', rare: 'Raro', 'very rare': 'Muito Raro', legendary: 'Lendário', artifact: 'Artefato', varies: 'Varia' },
    categories: { martial: 'Marcial', simple: 'Simples', light: 'Leve', medium: 'Média', heavy: 'Pesada', shield: 'Escudo', melee: 'corpo a corpo', ranged: 'à distância' },
    attuned: 'sintonizado',
    needsAttunement: 'exige sintonização',
    unidentified: 'não identificado',
    twoHanded: (dice) => `${dice} com duas mãos`,
    armorClass: (value) => `CA ${value}`,
    magical: 'mágico',
    gold: (value) => `${value} po`,
    separator: ', '
  },
  classes: {
    gains: {
      light: 'armadura leve', medium: 'armadura média', shield: 'escudos', martial: 'armas marciais', "Tinker's Tools": 'ferramentas de funileiro', "Thieves' Tools": 'ferramentas de ladrão',
      'Musical Instrument': 'um instrumento musical', listSkill: 'uma perícia da lista da classe', anySkill: 'uma perícia à escolha'
    },
    atLevel: (name, level) => `${name} de nível ${level}`
  },
  spellSlots: {
    slot: (level) => `Espaço de magia de nível ${level}`,
    pact: (level) => `Espaço de pacto, nível ${level}`,
    arcanum: (level) => `Arcana Mística, nível ${level}`
  },
  pools: { invalid: 'Confira os nomes, as quantidades e a recuperação dos recursos.' },
  forms: {
    challenge: (challenge, max) => `tem nível de desafio ${challenge} e o máximo é ${max}`,
    flies: 'voa, e isso só é permitido a partir do nível 8',
    swims: 'nada, e isso só é permitido a partir do nível 4',
    lifeless: 'ficou sem pontos de vida',
    temporaryGone: 'perdeu todos os pontos de vida temporários',
    incapacitated: 'ficou incapacitado',
    castsAll: 'Pode conjurar magias, exceto as que têm componente material.',
    castsMost: 'Pode conjurar magias, exceto as que têm componente material com custo ou que é consumido.',
    castsCircle: 'Só pode conjurar as magias do seu círculo, e mantém a concentração.',
    castsNone: 'Não pode conjurar magias, mas mantém a concentração.'
  },
  creatures: {
    ownSource: 'Criação própria',
    unnamed: 'Sem nome',
    nameRequired: 'Dê um nome à criatura.',
    tooLong: 'A ficha é longa demais. Encurte os textos.',
    invalidInTemplate: 'O modelo contém uma criatura inválida.',
    templateInvalid: 'O modelo não é válido.',
    templateSize: 'O modelo deve ter de 1 a 50 criaturas.',
    sizes: { Tiny: 'Minúsculo', Small: 'Pequeno', Medium: 'Médio', Large: 'Grande', Huge: 'Enorme', Gargantuan: 'Colossal' },
    types: {
      Aberration: 'Aberração', Beast: 'Fera', Celestial: 'Celestial', Construct: 'Constructo', Dragon: 'Dragão', Elemental: 'Elemental', Fey: 'Feérico', Fiend: 'Ínfero',
      Giant: 'Gigante', Humanoid: 'Humanoide', Monstrosity: 'Monstruosidade', Ooze: 'Gosma', Plant: 'Planta', Undead: 'Morto-Vivo'
    },
    speeds: { walk: 'Caminhar', fly: 'Voar', swim: 'Nadar', climb: 'Escalar', burrow: 'Escavar' },
    actionLists: { special_abilities: 'Traços', actions: 'Ações', bonus_actions: 'Ações bônus', reactions: 'Reações', legendary_actions: 'Ações lendárias' },
    actionNotes: {
      cost: (count) => `Custo: ${count} ações lendárias.`,
      perDay: (count) => `${count}/dia.`,
      recharge: (from) => `Recarga: ${from}.`,
      form: (form) => `Forma: ${form}.`
    },
    meleeAttack: (bonus, reach, damage, type) => `Ataque corpo a corpo: ${bonus} para acertar, alcance ${reach} pés. Acerto: ${damage} de dano ${type}.`,
    rangedAttack: (bonus, range, damage, type) => `Ataque à distância: ${bonus} para acertar, alcance ${range} pés. Acerto: ${damage} de dano ${type}.`,
    attackDamage: {
      acid: 'ácido', bludgeoning: 'de concussão', cold: 'de frio', fire: 'de fogo', force: 'de energia', lightning: 'elétrico', necrotic: 'necrótico',
      piercing: 'perfurante', poison: 'de veneno', psychic: 'psíquico', radiant: 'radiante', slashing: 'cortante', thunder: 'trovejante'
    }
  },
  build: {
    spellLevels: 'Confira os níveis das magias e os espaços de magia.',
    tooLarge: 'A ficha ampliada passa do tamanho permitido.',
    chooseSkills: (count, skills) => `Escolha ${count}: ${skills}`,
    chooseAnySkills: (count) => `Escolha ${count}, quaisquer`
  },
  skillText: { choose: 'Escolha', chooseAny: 'Escolha quaisquer', or: ' ou ', skills: ' perícias' },
  traits: {
    // Los idiomas que da una especie o un trasfondo, y lo que se deja a elección.
    languageNames: {
      Common: 'Comum', Dwarvish: 'Anão', Elvish: 'Élfico', Giant: 'Gigante', Gnomish: 'Gnômico', Goblin: 'Goblin', Halfling: 'Halfling', Orc: 'Orc',
      Abyssal: 'Abissal', Celestial: 'Celestial', Draconic: 'Dracônico', 'Deep Speech': 'Dialeto Subterrâneo', Infernal: 'Infernal', Primordial: 'Primordial', Aquan: 'Aquan', Auran: 'Auran',
      Ignan: 'Ignan', Terran: 'Terran', Sylvan: 'Silvestre', Undercommon: 'Subcomum', Druidic: 'Druídico', "Thieves' Cant": 'Gíria de Ladrão'
    },
    open: { other: 'outro', any: 'à escolha', anyStandard: 'um idioma padrão', anyArtisansTool: 'ferramentas de artesão à escolha', anyGamingSet: 'um conjunto de jogo à escolha', anyMusicalInstrument: 'um instrumento musical à escolha' },
    choose: (amount, options) => `Escolher ${amount}: ${options}`,
    or: ' ou ',
    speed: (feet) => `Deslocamento: ${feet} pés`,
    speedVaries: 'Deslocamento: conforme o modo',
    size: (sizes) => `Tamanho: ${sizes}`,
    sizes: { S: 'Pequeno', M: 'Médio', L: 'Grande' },
    ability: (text) => `Atributos: ${text}`,
    skills: (text) => `Perícias: ${text}`,
    tools: (text) => `Ferramentas: ${text}`,
    languages: (text) => `Idiomas: ${text}`,
    feats: (text) => `Talentos: ${text}`,
    needsLevel: (level) => `Pré-requisito: nível ${level}`,
    needs: (text) => `Pré-requisito: ${text}`,
    needsSpellcasting: 'Pré-requisito: conjuração'
  },
  members: { gone: (name) => `${name} (não está mais na campanha)`, dm: (name) => `${name} (DM)` },
  conditionNotFound: 'Condição não encontrada'
} satisfies Translation<typeof en>;
