import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/dashboard';

export default {
  create: '创建战役',
  loading: '正在加载你的战役……',
  invitedTitle: '有人邀请你参加冒险',
  invited: (count) => `你有 ${formatNumber(count)} 个尚未回复的邀请。`,
  emptyTitle: '你还没有战役',
  empty: '创建一个由你主持的战役，或用队友给你的邀请码加入他们的战役。',
  seeInvitation: '查看邀请',
  runByYou: '由你主持',
  runBy: (name) => `主持人：${name}`,
  theDm: 'DM',
  fighting: '战斗正在进行',
  players: (count) => `${formatNumber(count)} 名玩家`,
  noPlayers: '还没有玩家',
  name: '名称',
  namePlaceholder: '凡戴尔的失落矿坑',
  nameHint: '3 到 100 个字符。你将担任主持人。',
  submit: '创建',
  creating: '正在创建……',
  nameEmpty: '名称不能为空',
  nameShort: '名称至少需要 3 个字符',
  nameLong: '名称不能超过 100 个字符',
  nameCharacters: '名称包含不允许的字符',
  limit: '作为 DM，你最多可以拥有 3 个战役。'
} satisfies Translation<typeof en>;
