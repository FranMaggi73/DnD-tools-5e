import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/navigation';

export default {
  signInFailedTitle: '无法登录',
  signInFailed: '无法开始会话。',
  opening: '正在打开魔典……',
  menu: '菜单',
  openMenu: '打开菜单',
  closeMenu: '关闭菜单',
  account: '你的账户',
  myCampaigns: '我的战役',
  sources: '来源与许可',
  signOut: '退出登录',
  campaignSections: '战役栏目',
  home: '主页',
  combat: '战斗',
  characters: '角色',
  library: '资料库',
  notes: '笔记',
  newNotes: (count) => `有 ${formatNumber(count)} 条给你的新笔记`,
  notFoundTitle: '页面不存在',
  notFound: '链接可能有误，或者页面已被删除。',
  forbiddenTitle: '你没有权限进入',
  forbidden: '请让战役的主持人邀请你。',
  brokenTitle: '出错了',
  broken: '发生了意外错误。请尝试重新加载页面。',
  goToCampaigns: '前往我的战役'
} satisfies Translation<typeof en>;
