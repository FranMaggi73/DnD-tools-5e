import type { Translation } from '../../types';
import type en from '../en/common';

export default {
  appName: '冒险魔典',
  close: '关闭',
  cancel: '取消',
  retry: '重试',
  reload: '重新加载',
  loading: '加载中',
  user: '用户',
  language: '语言',
  languageFailed: '无法加载该语言。请检查网络连接后重试。'
} satisfies Translation<typeof en>;
