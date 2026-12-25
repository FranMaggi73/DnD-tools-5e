import type { Translation } from '../../types';
import type en from '../en/rules';

export default {
  abilities: { strength: '力量', dexterity: '敏捷', constitution: '体质', intelligence: '智力', wisdom: '感知', charisma: '魅力' },
  abilitiesShort: { strength: '力量', dexterity: '敏捷', constitution: '体质', intelligence: '智力', wisdom: '感知', charisma: '魅力' },
  skills: {
    Acrobatics: '特技', 'Animal Handling': '驯兽', Arcana: '奥秘', Athletics: '运动', Deception: '欺瞒', History: '历史',
    Insight: '洞悉', Intimidation: '威吓', Investigation: '调查', Medicine: '医药', Nature: '自然', Perception: '察觉',
    Performance: '表演', Persuasion: '游说', Religion: '宗教', 'Sleight of Hand': '巧手', Stealth: '隐匿', Survival: '求生'
  },
  conditions: {
    Blinded: { label: '目盲', description: '无法视物。需要视觉的检定自动失败；其攻击具有劣势，针对其的攻击具有优势。' },
    Charmed: { label: '魅惑', description: '不能攻击或伤害魅惑者。魅惑者与其进行社交互动时具有优势。' },
    Deafened: { label: '耳聋', description: '无法听见声音。需要听觉的检定自动失败。' },
    Frightened: { label: '恐慌', description: '恐惧来源在视线内时，检定和攻击具有劣势；不能主动靠近该来源。' },
    Grappled: { label: '受擒', description: '速度为 0。攻击擒抱者以外的目标时具有劣势；可按擒抱规则被拖动。' },
    Incapacitated: { label: '失能', description: '不能执行动作、附赠动作或反应；失去专注，且不能说话。' },
    Invisible: { label: '隐形', description: '效果取决于其他生物能否看见它。先攻和攻击可能具有优势，针对其的攻击可能具有劣势。' },
    Paralyzed: { label: '麻痹', description: '失能且速度为 0。力量和敏捷豁免自动失败；针对其的攻击具有优势，5 尺内命中即为重击。' },
    Petrified: { label: '石化', description: '失能、速度为 0 且身体变为石质。力量和敏捷豁免自动失败；对所有伤害具有抗性，并免疫中毒状态。' },
    Poisoned: { label: '中毒', description: '攻击检定和属性检定具有劣势。' },
    Prone: { label: '倒地', description: '其攻击具有劣势。5 尺内针对其的攻击具有优势，更远处的攻击具有劣势。' },
    Restrained: { label: '束缚', description: '速度为 0，其攻击具有劣势，针对其的攻击具有优势；敏捷豁免具有劣势。' },
    Stunned: { label: '震慑', description: '失能。力量和敏捷豁免自动失败；针对其的攻击具有优势。' },
    Unconscious: { label: '昏迷', description: '失能、速度为 0 且对周围毫无知觉；通常会倒地。力量和敏捷豁免自动失败；5 尺内命中即为重击。' }
  },
  damage: {
    acid: '强酸', bludgeoning: '钝击', cold: '寒冷', fire: '火焰', force: '力场', lightning: '闪电', necrotic: '暗蚀',
    piercing: '穿刺', poison: '毒素', psychic: '心灵', radiant: '光耀', slashing: '挥砍', thunder: '雷鸣'
  },
  lifeState: { alive: '存活', unconscious: '昏迷', stable: '伤势稳定', dead: '死亡' },
  publicState: { healthy: '未受伤', hurt: '受伤', bloodied: '浴血', down: '倒下', unconscious: '昏迷', stable: '伤势稳定', dead: '死亡' },
  chips: {
    concentration: (spell) => `专注：${spell}`,
    exhaustion: (level, penalty) => `力竭 ${level}：d20 −${penalty}`,
    inspiration: '激励',
    inspirationReady: '可使用英雄激励'
  },
  difficulty: { trivial: '不足低难度', low: '低', moderate: '中', high: '高' },
  coins: {
    names: { platinum: '铂金币', gold: '金币', silver: '银币', copper: '铜币' },
    amount: (count, coin) => `${count} 枚${coin}`,
    none: '无'
  },
  roll: {
    attack: '掷攻击骰',
    dice: '掷骰',
    attackFormula: (formula) => `掷攻击骰：${formula}`,
    attackFor: (label, formula) => `为${label}掷攻击骰：${formula}`,
    diceFormula: (formula) => `掷骰：${formula}`,
    diceFor: (label, formula) => `为${label}掷骰：${formula}`,
    attackLabel: (label) => `${label}（攻击）`,
    criticalLabel: (label) => `${label}（重击）`,
    advantage: '优势',
    disadvantage: '劣势'
  },
  diceErrors: {
    format: '请输入类似 2d6+3 的掷骰式。',
    noDice: '请至少加入一枚骰子，例如 1d20。',
    sides: (max) => `骰子的面数须在 2 到 ${max} 之间。`,
    count: (max) => `每次最多掷 ${max} 枚骰子。`,
    modifier: '调整值过大。'
  },
  health: {
    whole: (max) => `请输入 0 到 ${max} 之间的整数。`,
    pendingConcentration: '请先处理待定的专注豁免，再施加其他伤害。',
    deadHeal: '治疗无法复活已死亡的角色。请与 DM 商定后使用“复活”。',
    reviveAmount: '复活至少需要 1 点生命值。',
    reviveExhaustion: 'DM 必须先处理 6 级力竭。',
    deathSaveState: '只有生命值为 0 且伤势未稳定时才能进行死亡豁免。',
    deathSaveRoll: '请输入 d20 的自然结果（1–20）。',
    deathSaveModifier: '豁免调整值无效。',
    stabilize: '只能稳定生命值为 0 且仍存活的生物的伤势。',
    knockout: '只能使生命值为 0 的生物昏迷。',
    concentrateIncapacitated: '失能时无法专注。',
    restDead: '休息无法复活已死亡的生物。',
    restNeedsHp: '开始休息至少需要 1 点生命值。',
    longRestNeedsHp: '开始长休时至少需要 1 点生命值。',
    hitDiceLeft: '剩余的生命骰不足。',
    hitDieRoll: '生命骰结果无效。'
  },
  armor: {
    unarmored: '无护甲',
    unarmoredDefense: '无甲防御',
    footwork: '炫目舞步',
    draconic: '龙族体魄',
    defenseStyle: '防御战斗风格',
    other: '其他',
    needsStrength: (armor, strength) => `${armor}需要力量 ${strength}：未达到时速度降低 10 尺。`,
    needsAttunement: (item) => `${item}在同调之前不提供其魔法加值。`,
    baseRange: '基础 AC 必须是 0 到 99 之间的整数。',
    bonusRange: 'AC 加值必须是 +0 到 +3 之间的整数。',
    nonmagicalBonus: '非魔法护甲的加值必须为 +0。',
    attunementNeedsMagic: '要求同调的物品必须标记为魔法物品。',
    dexterityFull: '加上全部敏捷调整值。',
    dexterityMedium: '加上敏捷调整值，最多 +2。',
    dexterityNone: '不加敏捷调整值。'
  },
  weapon: {
    unarmed: '徒手打击',
    extraDamage: '额外伤害请写成 2、1d6 或 1d6+2 的形式。',
    handling: '请选择武器的使用方式。',
    fixedDamage: '固定伤害必须是 0 到 999 之间的整数。',
    diceCount: '骰子数量必须是 1 到 100 之间的整数。',
    die: '请选择有效的伤害骰。',
    damageMode: '请选择伤害方式。',
    twoHandedCount: '双手使用时的骰子数量必须是 1 到 100 之间的整数。',
    twoHandedDie: '请选择有效的双手伤害骰。',
    damageType: '请选择有效的伤害类型。',
    bonusRange: '武器加值必须是 +0 到 +5 之间的整数。',
    nonmagicalBonus: '非魔法武器的加值必须为 +0。',
    attunementNeedsMagic: '要求同调的武器必须标记为魔法武器。'
  },
  items: {
    types: {
      weapon: { one: '武器', many: '武器' }, armor: { one: '护甲', many: '护甲' }, shield: { one: '盾牌', many: '盾牌' }, tool: { one: '工具', many: '工具' },
      consumable: { one: '消耗品', many: '消耗品' }, treasure: { one: '财宝', many: '财宝' }, other: { one: '其他', many: '其他物品' }
    },
    rarities: { common: '普通', uncommon: '非普通', rare: '珍稀', 'very rare': '极珍稀', legendary: '传说', artifact: '神器', varies: '稀有度不定' },
    categories: { martial: '军用', simple: '简易', light: '轻型', medium: '中型', heavy: '重型', shield: '盾牌', melee: '近战', ranged: '远程' },
    attuned: '已同调',
    needsAttunement: '需要同调',
    unidentified: '未鉴定',
    twoHanded: (dice) => `双手 ${dice}`,
    armorClass: (value) => `AC ${value}`,
    magical: '魔法',
    gold: (value) => `${value} 金币`,
    separator: '，'
  },
  classes: {
    gains: {
      light: '轻型护甲', medium: '中型护甲', shield: '盾牌', martial: '军用武器', "Tinker's Tools": '修补匠工具', "Thieves' Tools": '盗贼工具',
      'Musical Instrument': '一种乐器', listSkill: '职业列表中的一项技能', anySkill: '任选一项技能'
    },
    atLevel: (name, level) => `${level} 级${name}`
  },
  spellSlots: {
    slot: (level) => `${level} 环法术位`,
    pact: (level) => `${level} 环契约法术位`,
    arcanum: (level) => `${level} 环玄奥秘法`
  },
  pools: { invalid: '请检查资源的名称、数量和恢复方式。' },
  forms: {
    challenge: (challenge, max) => `挑战等级为 ${challenge}，而上限为 ${max}`,
    flies: '具有飞行速度，8 级起才允许',
    swims: '具有游泳速度，4 级起才允许',
    lifeless: '生命值已耗尽',
    temporaryGone: '临时生命值已耗尽',
    incapacitated: '陷入失能',
    castsAll: '可以施放法术，但需要材料成分的法术除外。',
    castsMost: '可以施放法术，但材料成分有标价或会被消耗的法术除外。',
    castsCircle: '只能施放所属结社的法术，并可维持专注。',
    castsNone: '不能施放法术，但可维持专注。'
  },
  creatures: {
    ownSource: '自制生物',
    unnamed: '未命名',
    nameRequired: '请为该生物命名。',
    tooLong: '数据卡过长。请缩短文字。',
    invalidInTemplate: '模板中包含无效的生物。',
    templateInvalid: '模板无效。',
    templateSize: '模板必须包含 1 到 50 个生物。',
    sizes: { Tiny: '微型', Small: '小型', Medium: '中型', Large: '大型', Huge: '巨型', Gargantuan: '超巨型' },
    types: {
      Aberration: '异怪', Beast: '野兽', Celestial: '天族', Construct: '构装', Dragon: '龙类', Elemental: '元素', Fey: '妖精', Fiend: '邪魔',
      Giant: '巨人', Humanoid: '类人', Monstrosity: '怪兽', Ooze: '泥怪', Plant: '植物', Undead: '亡灵'
    },
    speeds: { walk: '步行', fly: '飞行', swim: '游泳', climb: '攀爬', burrow: '掘穴' },
    actionLists: { special_abilities: '特质', actions: '动作', bonus_actions: '附赠动作', reactions: '反应', legendary_actions: '传奇动作' },
    actionNotes: {
      cost: (count) => `消耗：${count} 次传奇动作。`,
      perDay: (count) => `${count}/日。`,
      recharge: (from) => `充能：${from}。`,
      form: (form) => `形态：${form}。`
    },
    meleeAttack: (bonus, reach, damage, type) => `近战攻击检定：${bonus}，触及 ${reach} 尺。命中：${damage} 点${type}伤害。`,
    rangedAttack: (bonus, range, damage, type) => `远程攻击检定：${bonus}，射程 ${range} 尺。命中：${damage} 点${type}伤害。`,
    attackDamage: {
      acid: '强酸', bludgeoning: '钝击', cold: '寒冷', fire: '火焰', force: '力场', lightning: '闪电', necrotic: '暗蚀',
      piercing: '穿刺', poison: '毒素', psychic: '心灵', radiant: '光耀', slashing: '挥砍', thunder: '雷鸣'
    }
  },
  build: {
    spellLevels: '请检查法术环阶和法术位。',
    tooLarge: '扩展角色卡超出允许的大小。',
    chooseSkills: (count, skills) => `选择 ${count} 项：${skills}`,
    chooseAnySkills: (count) => `任选 ${count} 项`
  },
  skillText: { choose: '选择', chooseAny: '任选', or: ' 或 ', skills: ' 项技能' },
  traits: {
    // Los idiomas que da una especie o un trasfondo, y lo que se deja a elección.
    languageNames: {
      Common: '通用语', Dwarvish: '矮人语', Elvish: '精灵语', Giant: '巨人语', Gnomish: '侏儒语', Goblin: '地精语', Halfling: '半身人语', Orc: '兽人语',
      Abyssal: '深渊语', Celestial: '天界语', Draconic: '龙语', 'Deep Speech': '深潜语', Infernal: '炼狱语', Primordial: '原初语', Aquan: '水族语', Auran: '气族语',
      Ignan: '火族语', Terran: '土族语', Sylvan: '木族语', Undercommon: '地底通用语', Druidic: '德鲁伊语', "Thieves' Cant": '盗贼黑话'
    },
    open: { other: '其他', any: '任选', anyStandard: '一种标准语言', anyArtisansTool: '任选一种工匠工具', anyGamingSet: '任选一种游戏组', anyMusicalInstrument: '任选一种乐器' },
    choose: (amount, options) => `选择 ${amount} 项：${options}`,
    or: ' 或 ',
    speed: (feet) => `速度：${feet} 尺`,
    speedVaries: '速度：取决于移动方式',
    size: (sizes) => `体型：${sizes}`,
    sizes: { S: '小型', M: '中型', L: '大型' },
    ability: (text) => `属性：${text}`,
    skills: (text) => `技能：${text}`,
    tools: (text) => `工具：${text}`,
    languages: (text) => `语言：${text}`,
    feats: (text) => `专长：${text}`,
    needsLevel: (level) => `先决条件：等级 ${level}`,
    needs: (text) => `先决条件：${text}`,
    needsSpellcasting: '先决条件：施法能力'
  },
  members: { gone: (name) => `${name}（已不在战役中）`, dm: (name) => `${name}（DM）` },
  conditionNotFound: '未找到该状态'
} satisfies Translation<typeof en>;
