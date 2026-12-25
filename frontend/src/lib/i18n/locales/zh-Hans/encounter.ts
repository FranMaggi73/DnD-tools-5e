import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/encounter';

export default {
  list: '、',
  noData: '未填写',
  challenge: '挑战等级',
  hideStats: '隐藏生命值和 AC',
  save: '保存',
  saving: '正在保存……',
  saveFailed: '无法保存。',

  add: {
    title: '加入战斗',
    failed: '无法添加。请重试。',
    catalogFailed: '无法加载资料目录。你可以重新搜索，或手动创建该生物。',
    sheetFailed: '无法加载完整数据卡。请重新选择。',
    tabs: '参战者类型',
    party: '队伍',
    monster: '怪物',
    partyIntro: '填写每个人掷出的先攻、代他们掷骰，或请他们在自己的屏幕上掷骰。',
    askEach: '由各人自己掷骰',
    rollAll: '为所有人掷骰',
    playerLine: (initiative, current, max) => `先攻 ${initiative}，生命值 ${current}/${max}`,
    initiativeOf: (name) => `${name}的先攻`,
    rollInitiative: '掷先攻',
    rollInitiativeOf: (name) => `为${name}掷先攻`,
    missing: (count) => `还有 ${formatNumber(count)} 名角色没有先攻值。`,
    allFighting: '整个队伍都已在战斗中。',
    noCharacters: '本战役还没有角色。',
    search: '搜索生物',
    searchHint: '在你的生物和目录中搜索，可用中文或英文。你也可以在下方手动填写。',
    yours: '你的：',
    moreOwn: (count) => `还有 ${formatNumber(count)} 个：请按名称搜索。`,
    searching: '正在搜索生物……',
    noneFound: '没有使用该名称的生物。',
    ownType: (type) => `${type}，你的`,
    challengeOf: (challenge) => `挑战等级 ${challenge}`,
    name: '名称',
    nameHint: '玩家会看到此名称。',
    maxHp: '生命值上限',
    ac: 'AC',
    count: '数量',
    countLabel: '生物数量',
    initiativeBonus: '先攻加值',
    bonusRange: '须在 −30 到 30 之间。',
    initiative: '先攻',
    legendary: '传奇动作',
    legendaryLabel: '每轮传奇动作数',
    side: '所属阵营',
    dmSide: 'DM 一方',
    summonOf: (name) => `${name}的召唤物`,
    summonHint: (name) => `${name}可以打开它的数据卡并掷攻击骰。生命值由你管理。`,
    follow: (name) => `紧接在${name}之后行动`,
    keep: '保存到你的生物',
    keepHint: '方便以后再次使用，并可稍后补充攻击。',
    rollTheirs: '为其掷先攻',
    rollTheirsGroup: '为它们掷先攻，全体共用一次结果',
    hide: '对队伍隐藏',
    statsHidden: '玩家只能看到它是否受伤、浴血或倒下。',
    statsShown: '玩家会看到具体数值。',
    addMore: '添加并继续',
    adding: '正在添加……',
    add: '添加',
    addAll: (count) => `添加全部 ${formatNumber(count)} 名`
  },

  settings: {
    subtitle: '设置与笔记。玩家看不到此窗口。',
    ac: '本场战斗的 AC',
    legendary: '每轮传奇动作数',
    acHint: '此 AC 仅在本场战斗中有效，角色卡不会改变。',
    hide: '对玩家隐藏',
    hideHint: '不会出现在他们的战斗列表中。',
    statsHint: '他们只能看到其是否受伤、浴血或倒下。',
    notes: '私人笔记'
  },

  difficulty: {
    summary: (difficulty) => ['难度：', { tag: 'strong', text: difficulty }],
    noData: '无数据',
    uncounted: '，有生物未计入',
    one: (xp, low, moderate, high) => `这些生物共计 ${xp} 经验值。对该角色而言，低难度的预算为 ${low}，中难度为 ${moderate}，高难度为 ${high}。`,
    group: (count, xp, low, moderate, high) => `这些生物共计 ${xp} 经验值。对这支 ${count} 人队伍而言，低难度的预算为 ${low}，中难度为 ${moderate}，高难度为 ${high}。`,
    over: (xp) => `超出高难度预算 ${xp}：可能致命。`,
    missing: (names) => `未填写挑战等级：${names}。你可以在“设置与笔记”中填写。`
  },

  templates: {
    title: (count) => `遭遇模板（${formatNumber(count)}）`,
    intro: '模板会以满生命值保存生物，并保留你的准备设置。角色在开始时加入。只有你能看到模板名称。',
    saveCurrent: '保存本次遭遇的生物',
    placeholder: '模板名称',
    save: '保存模板',
    rollCreatures: '开始时为生物掷先攻',
    askPlayers: '请每位玩家掷自己的先攻',
    start: '开始',
    delete: (name) => `删除模板${name}`,
    confirmDelete: '要删除此模板吗？',
    startFailed: '无法开始。',
    deleteFailed: '无法移除。',
    empty: '你还没有保存任何模板。'
  },

  summon: {
    subtitle: '你的召唤物',
    failed: '无法加载它的数据卡。请关闭此窗口后重试。',
    dmTracks: '它的生命值和状态由 DM 管理。',
    loading: '正在加载数据卡……'
  }
} satisfies Translation<typeof en>;
