import type { Translation } from '../../types';
import type en from '../en/catalog';

export default {
  official: '官方',
  playtest: '测试内容',
  homebrew: '自制',
  thirdParty: '第三方',
  unclassified: '未分类',
  badPath: '目录路径无效。',
  loadFailed: '无法加载资料目录。请重试。',
  outdated: '请刷新页面以加载资料目录。',
  // Lo que se retiró del catálogo.
  missing: '该条目已不在资料目录中。',
  missingRules: '该法术的规则已不在资料目录中。你仍可施放它；如果它需要专注，请在下方勾选。',
  missingSpell: '该法术已不在资料目录中。它的名称和环级仍保留在法术书中，并且仍可施放。',
  missingFighter: '该生物的数据卡已不在资料目录中。此处显示战斗中记录的数据。',
  missingSummon: '它的数据卡已不在资料目录中。它仍留在战斗中，使用 DM 记录的数据。',
  incomplete: '该目录条目不完整。',
  // Lo que no se tradujo, como los libros de Kobold Press.
  englishOnly: '该条目仅提供英文版。',
  // En un formulario, cuando el nombre guardado se lee traducido.
  shownAs: (name) => `保存的是英文原文。在有人修改之前，会显示为“${name}”。`,
  examples: { beasts: '狼、熊、蜘蛛……', monsters: '狗头人、地精、龙……', creatures: '狼、强盗、食人魔……' }
} satisfies Translation<typeof en>;
