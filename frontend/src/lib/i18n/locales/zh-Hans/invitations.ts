import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/invitations';

export default {
  title: '邀请',
  pending: (count) => `邀请：${formatNumber(count)} 个尚未回复`,
  from: (name, campaign) => [`${name} 邀请你加入 `, { tag: 'campaign', text: campaign }],
  join: '加入',
  decline: '拒绝',
  none: '你没有待处理的邀请。',
  joinWithCode: '使用邀请码加入',
  codeLabel: '邀请码或邀请链接',
  codeHint: '粘贴战役主持人给你的内容。',
  joining: '正在加入……',
  joinFailed: '无法加入战役',
  linkTitle: '有人邀请你加入战役',
  linkAs: (name) => ['你将以 ', { tag: 'name', text: name }, ' 的身份加入。'],
  linkJoin: '加入战役',
  linkSignIn: '请使用你的 Google 账户登录以接受邀请。',
  signIn: '登录',
  linkFailed: '无法接受邀请。',
  answered: '该邀请已经回复过了。',
  alreadyMember: '你已经是这个战役的成员。',
  codeInvalid: '邀请码无效。',
  linkExpired: '该链接已停用或已过期。',
  linkUsedUp: '该链接已达到使用次数上限。'
} satisfies Translation<typeof en>;
