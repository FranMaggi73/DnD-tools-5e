import { formatNumber } from '../../format';
import { plural } from './plural';
import type { Part } from '../../types';

export default {
  loading: 'Loading sources…',
  loadFailed: 'The sources could not be loaded.',
  counts: (monsters: number, items: number, options: number, spells: number) =>
    `The catalog has ${formatNumber(monsters)} monsters, ${formatNumber(items)} items, ${formatNumber(options)} character options and ${formatNumber(spells)} spells. Each result says which publication and edition it comes from.`,
  texts: (): Part[] => ['The texts come from ', { tag: 'open5e', text: 'Open5e' }, ' and its sources. The rights to the content belong to its authors. The catalog and its licenses are distributed separately from the application code.'],
  modifications: 'The texts were modified for DnD Tools: the data and formatting were normalized, and specific errors were corrected. The Spanish, Portuguese and Chinese texts were translated and adapted from English; anything not yet translated is shown in English. Each translation is an unofficial adaptation that its authors and publishers have not reviewed or endorsed. The open texts come from Open5e. The additional references include only identifiers and mechanical data; editorial descriptions from the books are not redistributed. No illustrations are included, and no endorsement by the authors is implied.',
  revision: (revision: string) => `Reference revision: ${revision}`,
  notice: 'Read or download all notices and licenses',
  auditTitle: 'Data verification',
  checks: (checks: number, conflicts: number) =>
    `We made ${formatNumber(checks)} comparisons of hit dice, progressions and spell levels, and ${plural(conflicts, { one: `${formatNumber(conflicts)} discrepancy is`, other: `${formatNumber(conflicts)} discrepancies are` })} still pending. This does not check the text or every interaction between features.`,
  excluded: (count: number) => `${formatNumber(count)} references were set aside because of classification, compatibility or insufficient data.`,
  correction: (key: string, field: string) => `${key}: corrected “${field}”.`,
  officialRules: 'Official rules',
  // Qué dato se corrigió. El catálogo lo trae escrito en español.
  spellSlots: (level: number) => `Level ${formatNumber(level)} spell slots`,
  featureLevels: (feature: string) => `Levels of ${feature}`,
  savingThrows: 'Saving throws',
  featureName: 'Feature name',
  publications: 'Publications',
  mechanicsOnly: 'Mechanical data and references.',
  openText: 'Open text.',
  original: 'Original publication',
  license: (name: string) => `${name} license`,
  mechanicsNotice: 'Normalized identifiers and mechanical data are included. The texts, illustrations and other editorial content of the publication are not distributed in this catalog. The rights to the publication belong to their holders.',
  // Los términos de la OGL y las declaraciones de cada editor quedan en inglés.
  openContentTitle: 'Open Game Content and Product Identity',
  openContent: (publications: string) => `Open Game Content: the names, descriptions, statistics and rules of the entries from these publications are distributed under the Open Game License 1.0a, to the extent that each publisher declared them open: ${publications}. Each entry says which publication it comes from. Translations of that content are also Open Game Content.`,
  productIdentity: 'Product Identity: everything that each publisher reserves as Product Identity, including the names of its products, trademarks, characters, places and stories, is not Open Game Content and is not offered under the OGL. The titles of the publications are used only to indicate where the content comes from. The code and interface of DnD Tools and the entries from the other publications are not Open Game Content either.',
  declaration: (publication: string) => `Declaration of ${publication}`,
  declarationSource: 'Source of the declaration',
  attribution: 'Attribution and copyright notices',
  extraNotices: 'Additional copyright notices',
  fullLicenses: 'Full licenses'
};
