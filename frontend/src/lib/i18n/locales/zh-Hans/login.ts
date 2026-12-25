import type { Translation } from '../../types';
import type en from '../en/login';

export default {
  tagline: '你的 D&D 团的角色、战斗与笔记，尽在一处。',
  signIn: '使用 Google 登录',
  waiting: '正在等待 Google……',
  opening: '正在打开你的魔典……',
  noAccountNeeded: '无需另外创建账户。',
  popupBlocked: '浏览器拦截了 Google 窗口。请允许弹出窗口后重试。',
  catalogSources: '资料目录的来源与许可'
} satisfies Translation<typeof en>;
