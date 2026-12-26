import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/mesa';

export default {
  title: '桌面',
  link: '地图',
  opening: '正在打开地图……',
  loadFailed: '无法加载地图。',
  saveFailed: '更改未保存。',
  offline: '你已离线。这里显示的是最后收到的内容。',
  offlinePending: '你已离线。恢复连接后会保存你的更改：请不要关闭此页面。',
  noMaps: '还没有地图',
  noMapsHint: '上传一张图片，然后在上面移动角色。在你展示之前，玩家什么都看不到。',
  nothingShown: '桌面上还没有地图',
  nothingShownHint: 'DM 展示地图后，会自动显示在这里。',
  untitled: '未命名地图',
  tooMany: (count) => `每个战役最多 ${formatNumber(count)} 张地图。请先删除一张再添加。`,
  mapLabel: '地图。选中棋子时，方向键移动棋子；未选中或按住 Shift 时，方向键移动地图。加号和减号缩放。零显示全图。',
  feet: (feet) => `${formatNumber(feet)} 尺`,
  undo: '撤销',
  color: '颜色',
  pictureLoading: '正在加载图片……',
  zoom: { own: '前往我的棋子', in: '放大', out: '缩小', all: '显示全图' },
  tools: {
    label: '地图工具',
    select: '移动', selectHelp: '拖动棋子即可移动。拖动背景可移动地图。', selectHelpPlayer: '拖动你的棋子即可移动。拖动背景可移动地图。',
    ruler: '标尺', rulerHelp: '点按每个途经点，或直接拖动。双指可移动地图。',
    route: '试走路线', routeHelp: '点按路线上的每个途经点。确认之前棋子不会移动。',
    area: '区域', areaHelp: '拖动区域可移动，拖动白点可旋转。展示之前仅你可见。',
    selectHelpLights: '拖动棋子或光源。点按门可开关。拖动背景可移动地图。',
    selectHelpSight: '拖动你的棋子：放下后才能看到那里的情况。拖动背景可移动地图。',
    wall: '墙', wallHelp: '拖动绘制。两端会吸附到其他墙和网格。',
    door: '门', doorHelp: '拖动绘制，也可以画在墙上。之后用“移动”点按即可打开。',
    secret: '密门', secretHelp: '关闭时，玩家收到的只是一面普通的墙。打开后他们才会看到。',
    light: '光源', lightHelp: '点按要放置的位置。之后可以调整照明范围。',
    erase: '擦除', eraseHelp: '点按墙、门或光源即可删除。'
  },
  measure: {
    total: (feet) => `合计：${formatNumber(feet)} 尺`, start: '点按地图开始。', last: '移除最后一个途经点', clear: '清除',
    pickToken: '点按要试走的棋子。它不会移动。', other: '换一个棋子',
    speed: '速度（尺）', speedSheet: '根据角色卡，已计入效果和状态。', speedMissing: '未知：填写后可查看剩余距离。', speedTyped: '由你填写，仅用于本次测量。',
    walk: (used, speed, left) => `使用 ${formatNumber(used)} / ${formatNumber(speed)} 尺，剩余 ${formatNumber(left)} 尺。`,
    dash: (used, most, left) => `疾走：${formatNumber(used)} / ${formatNumber(most)} 尺，剩余 ${formatNumber(left)} 尺。`,
    beyond: (used, most, over) => `超出 ${formatNumber(over)} 尺：需要 ${formatNumber(used)} 尺，疾走最多 ${formatNumber(most)} 尺。`,
    unknown: (used) => `该路线需要 ${formatNumber(used)} 尺。`, none: '在地图上标出路线。',
    hard: '标记困难地形', hardHelp: '点按或拖过花费加倍的格子。再次点按可取消。', hardClear: '清除困难地形',
    reach: '显示可到达范围', reachHint: '绿色：以自身速度。黄色：疾走。会绕开你已知的墙和关闭的门。',
    blocked: '路线上有墙。', move: '移动到这里',
    shape: '形状', shapes: { circle: '圆形', cone: '锥形', square: '方形', line: '线形' }, common: '常用尺寸',
    radius: '半径（尺）', length: '长度（尺）', side: '边长（尺）', width: '宽度（尺）',
    round: (radius, across) => `半径 ${formatNumber(radius)} 尺，直径 ${formatNumber(across)} 尺。`,
    turnLeft: '向左旋转', turnRight: '向右旋转', cells: (count) => `${formatNumber(count)} 格。`,
    reaches: (names) => `波及${names}。`, reachesNone: '未波及你能看到的任何棋子。', behind: (name) => `${name}（在墙后）`,
    wallNote: '画斜线的格子在墙后。是否计入由你们决定。', rule: '格子的中心在图形内即计入。',
    name: '名称（可选）', share: '向所有人展示', update: '为所有人更新', full: (count) => `你已展示 ${formatNumber(count)} 个区域。移除一个后才能展示新的。`,
    shared: '所有人可见', edit: '更改', remove: '移除', sized: (name, feet) => `${name}，${formatNumber(feet)} 尺`
  },
  maps: {
    title: '地图', count: (count, most) => `${formatNumber(count)} / ${formatNumber(most)}`,
    add: '上传地图', name: '地图名称', rename: '重命名', up: '上移', down: '下移', delete: '删除地图', deleteTitle: '删除地图',
    confirmDelete: (name) => `“${name}”将连同图片、棋子以及每位玩家的探索记录一起删除，且无法撤销。`,
    optionsOf: (name) => `${name} 的选项`,
    show: '向玩家展示', hide: '停止展示', shown: '玩家可见', notShown: '仅你可见',
    preparing: '正在处理图片……', saving: '正在保存……', deleting: '正在删除……',
    imageHint: '图片会先在本设备上缩小再保存。展示地图时，玩家也会看到它的名称。',
    problems: {
      format: '此浏览器无法读取该图片。请尝试 JPG、PNG 或 WebP。',
      small: '该图片太小，不适合作为地图。',
      large: '该图片压缩后仍然太大。请尝试更小的图片。'
    }
  },
  grid: {
    title: '网格', hint: '在图上框出一个正好覆盖这些格子的正方形。格子越多越准确。',
    cells: '格数', mark: '在地图上标记', markHelp: (count) => `从一角拖到对角，覆盖图上的 ${count} × ${count} 格。`,
    across: '横向格数', feet: '每格尺数', right: '向右偏移', below: '向下偏移', show: '在本设备上显示网格'
  },
  play: { title: '地图上的玩法' },
  diagonals: { label: '斜向移动', hint: '适用于本战役的所有地图。', simple: '每格 5 尺', alternate: '5 尺与 10 尺交替', straight: '按直线距离' },
  notes: { title: '你的笔记', hint: '只有你能看到。' },
  tokens: {
    add: '添加棋子', done: '完成', addOne: '添加', unselect: '取消选择', name: '名称', nameHint: '玩家看到棋子时会看到名称。',
    size: '体型',
    visible: '可见', hidden: '隐藏', lock: '锁定', locked: '已锁定', lockAll: '玩家不能移动自己的棋子', allLockedPlayer: 'DM 暂时锁定了棋子。',
    ofPlayer: '扮演者可以移动它。', remove: '从地图移除',
    characters: '角色', allHere: '所有角色都已在这张地图上。', noCharacters: '本战役还没有角色。',
    addHidden: '添加的生物和物体对玩家隐藏', creatures: '生物', searchCreature: '搜索生物',
    objects: '物体及其他', objectName: '宝箱、马车、蒙面人……', tooMany: (count) => `这张地图已有 ${formatNumber(count)} 枚棋子，已达上限。`,
    darkvision: '黑暗视觉（尺）', darkvisionFrom: (feet) => `根据角色卡：${formatNumber(feet)} 尺。`, darkvisionUnknown: '角色卡未注明：请核对。', carries: '携带光源'
  },
  light: {
    title: '光照与视野', ambient: '环境光', day: '明亮光照：白天、明亮的房间', dim: '微光光照：黄昏、月光', dark: '黑暗：地城、夜晚',
    fog: '玩家只能看到自己棋子所见', fogHint: '用于风景或世界地图时请关闭：玩家会看到整张图片和所有未隐藏的棋子。',
    one: '光源', bright: '明亮光照（尺）', dimMore: '微光光照（额外尺数）', on: '点亮', preset: '常用光源',
    presets: { candle: '蜡烛', torch: '火把', lamp: '油灯', lantern: '附盖提灯' },
    door: '门', open: '打开', secret: '隐秘', remove: '删除'
  },
  sight: {
    title: '玩家能查到什么',
    kept: '受保护：隐藏的棋子及其携带的光、你的笔记、未展示的地图，以及关闭状态的密门。这些都不会发送到玩家的设备。',
    open: '不受保护：整张图片、墙、普通的门、光源，以及未隐藏的棋子，即使隔着墙。屏幕上会保持黑暗，但懂技术的人可以从浏览器中取出。',
    advice: '想给人惊喜的内容，请在出现之前保持隐藏。',
    viewAs: '查看视角', viewAsMe: 'DM', viewing: (name) => `这是 ${name} 看到的画面。在这里不能移动任何东西。`,
    clear: '清除探索记录', clearConfirm: '每位玩家都会忘记在这张地图上看过的内容，正在看到的除外。此操作无法撤销。', clearDo: '清除',
    noToken: '你在这张地图上还没有棋子，所以一片漆黑。DM 可以添加。'
  }
} satisfies Translation<typeof en>;
