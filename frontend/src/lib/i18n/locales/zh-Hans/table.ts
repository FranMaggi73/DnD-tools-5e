import type { Translation } from '../../types';
import type en from '../en/table';

export default {
  opening: '正在打开桌面……',
  loadFailed: '无法加载桌面。',
  mapFailed: '无法下载地图。没有地图也可以继续游戏。',
  dayFailed: '无法前进一天。',
  empty: '桌面是空的',
  wayMap: '放一张地图',
  wayMapHint: '上传一张图片，在上面移动角色。探索和战斗都能用，由你决定玩家何时看到。',
  wayFight: '开始一场战斗',
  wayFightHint: '先攻、回合、生命值和状态。不需要地图，中途也可以加一张。',
  openMap: '打开地图',
  withoutMap: '不用地图继续',
  nothingYet: '桌面上还没有内容',
  nothingYetHint: 'DM 展示地图或开始战斗后，会自动出现在这里。',
  parts: '桌面的各部分',
  side: '地图旁边显示什么',
  turns: '回合',
  mapSide: '地图选项',
  showTurns: '显示侧栏',
  hideTurns: '隐藏侧栏',
  build: '制作地图的工具'
} satisfies Translation<typeof en>;
