import type { Translation } from '../../types';
import type en from '../en/errors';

export default {
  signIn: '请登录后继续。',
  missing: '该记录不存在或已被删除。',
  ownerOnly: '只有所有者或 DM 可以编辑。',
  permission: '你没有权限执行此操作。',
  network: '无法连接。请检查网络后重试。',
  unknown: '发生了意外错误。'
} satisfies Translation<typeof en>;
