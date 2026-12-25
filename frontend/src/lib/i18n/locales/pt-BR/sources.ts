import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/sources';

export default {
  loading: 'Carregando fontes…',
  loadFailed: 'Não foi possível carregar as fontes.',
  counts: (monsters, items, options, spells) =>
    `O catálogo tem ${formatNumber(monsters)} monstros, ${formatNumber(items)} itens, ${formatNumber(options)} opções de personagem e ${formatNumber(spells)} magias. Cada resultado informa de qual publicação e edição ele vem.`,
  texts: () => ['Os textos vêm do ', { tag: 'open5e', text: 'Open5e' }, ' e de suas fontes. Os direitos sobre o conteúdo pertencem aos autores. O catálogo e suas licenças são distribuídos separadamente do código do aplicativo.'],
  modifications: 'Os textos foram modificados para o DnD Tools: os dados e o formato foram normalizados e erros pontuais foram corrigidos. Os textos em espanhol, português e chinês foram traduzidos e adaptados do inglês; o que ainda não tem tradução aparece em inglês. Cada tradução é uma adaptação não oficial que os autores e editores não revisaram nem aprovaram. Os textos abertos vêm do Open5e. As referências adicionais incluem apenas identificadores e dados mecânicos; as descrições editoriais dos livros não são redistribuídas. Não há ilustrações incluídas nem se sugere aprovação dos autores.',
  revision: (revision) => `Revisão das referências: ${revision}`,
  notice: 'Ler ou baixar todos os avisos e licenças',
  auditTitle: 'Verificação de dados',
  checks: (checks, conflicts) =>
    `Foram feitas ${formatNumber(checks)} comparações de dados de vida, progressões e níveis de magias, com ${conflicts === 1 ? 'uma divergência pendente' : `${formatNumber(conflicts)} divergências pendentes`}. Isso não revisa o texto nem todas as interações entre características.`,
  excluded: (count) => `${formatNumber(count)} referências foram separadas por classificação, compatibilidade ou dados insuficientes.`,
  correction: (key, field) => `${key}: correção de “${field}”.`,
  officialRules: 'Regras oficiais',
  // Qué dato se corrigió. El catálogo lo trae escrito en español.
  spellSlots: (level) => `Espaços de magia de nível ${formatNumber(level)}`,
  featureLevels: (feature) => `Níveis de ${feature}`,
  savingThrows: 'Salvaguardas',
  featureName: 'Nome da característica',
  publications: 'Publicações',
  mechanicsOnly: 'Dados mecânicos e referências.',
  openText: 'Texto aberto.',
  original: 'Publicação original',
  license: (name) => `Licença ${name}`,
  mechanicsNotice: 'São incluídos identificadores e dados mecânicos normalizados. Os textos, as ilustrações e os demais conteúdos editoriais da publicação não são distribuídos neste catálogo. Os direitos da publicação pertencem a seus titulares.',
  // Los términos de la OGL y las declaraciones de cada editor quedan en inglés.
  openContentTitle: 'Open Game Content e Product Identity',
  openContent: (publications) => `Open Game Content: os nomes, as descrições, as estatísticas e as regras das fichas destas publicações são distribuídos sob a Open Game License 1.0a, na medida em que cada editora os declarou abertos: ${publications}. Cada ficha indica de qual publicação vem. As traduções desse conteúdo também são Open Game Content.`,
  productIdentity: 'Product Identity: não é Open Game Content, nem é oferecido sob a OGL, tudo o que cada editora reserva como Product Identity, incluindo os nomes de seus produtos, marcas, personagens, lugares e histórias. Os títulos das publicações são usados apenas para indicar a procedência. Também não são Open Game Content o código e a interface do DnD Tools nem as fichas das demais publicações.',
  declaration: (publication) => `Declaração de ${publication}`,
  declarationSource: 'Origem da declaração',
  attribution: 'Atribuição e avisos de copyright',
  extraNotices: 'Avisos de copyright adicionais',
  fullLicenses: 'Licenças completas'
} satisfies Translation<typeof en>;
