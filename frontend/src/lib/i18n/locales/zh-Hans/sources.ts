import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/sources';

export default {
  loading: '正在加载来源……',
  loadFailed: '无法加载来源。',
  counts: (monsters, items, options, spells) =>
    `目录包含 ${formatNumber(monsters)} 个怪物、${formatNumber(items)} 件物品、${formatNumber(options)} 个角色选项和 ${formatNumber(spells)} 个法术。每条结果都会注明其出处和版本。`,
  texts: () => ['文本来自 ', { tag: 'open5e', text: 'Open5e' }, ' 及其来源。内容的权利归各自作者所有。目录及其许可与应用程序代码分开发布。'],
  modifications: '文本已为 DnD Tools 作出修改：规范化了数据和格式，并更正了个别错误。西班牙文、葡萄牙文和中文文本均译自英文并经过改编；尚未翻译的内容以英文显示。每份译文均为非官方改编，未经原作者和出版方审阅或认可。开放文本来自 Open5e。附加参考仅包含标识符和规则数据；不转载书籍中的编辑性描述。不包含插图，也不代表获得作者认可。',
  revision: (revision) => `参考修订版本：${revision}`,
  notice: '阅读或下载全部声明与许可',
  auditTitle: '数据核对',
  checks: (checks, conflicts) =>
    `已对生命骰、升级进度和法术环阶进行 ${formatNumber(checks)} 次比对，还有 ${formatNumber(conflicts)} 处差异待处理。此项核对不涵盖文本，也不涵盖特性之间的所有相互作用。`,
  excluded: (count) => `因分类、兼容性或数据不足，已排除 ${formatNumber(count)} 条参考。`,
  correction: (key, field) => `${key}：已更正“${field}”。`,
  officialRules: '官方规则',
  // Qué dato se corrigió. El catálogo lo trae escrito en español.
  spellSlots: (level) => `${formatNumber(level)} 环法术位`,
  featureLevels: (feature) => `${feature} 的获得等级`,
  savingThrows: '豁免检定',
  featureName: '特性名称',
  publications: '出版物',
  mechanicsOnly: '规则数据与参考。',
  openText: '开放文本。',
  original: '原始出版物',
  license: (name) => `${name} 许可`,
  mechanicsNotice: '包含经过规范化处理的标识符和规则数据。该出版物的文本、插图及其他编辑内容不在本目录中发布。该出版物的权利归其权利人所有。',
  // Los términos de la OGL y las declaraciones de cada editor quedan en inglés.
  openContentTitle: 'Open Game Content 与 Product Identity',
  openContent: (publications) => `Open Game Content：以下出版物条目中的名称、描述、数据和规则，在各出版方声明为开放的范围内，依据 Open Game License 1.0a 发布：${publications}。每个条目都会注明其来源出版物。这些内容的译文同样属于 Open Game Content。`,
  productIdentity: 'Product Identity：各出版方保留为 Product Identity 的一切内容，包括其产品名称、商标、角色、地点和故事，均不属于 Open Game Content，也不依据 OGL 提供。出版物标题仅用于注明来源。DnD Tools 的代码和界面以及其他出版物的条目也不属于 Open Game Content。',
  declaration: (publication) => `${publication} 的声明`,
  declarationSource: '声明来源',
  attribution: '署名与版权声明',
  extraNotices: '其他版权声明',
  fullLicenses: '完整许可'
} satisfies Translation<typeof en>;
