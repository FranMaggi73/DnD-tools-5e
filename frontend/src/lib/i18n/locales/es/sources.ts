import type { Translation } from '../../types';
import { formatNumber } from '../../format';
import type en from '../en/sources';

export default {
  loading: 'Cargando fuentes…',
  loadFailed: 'No se pudieron cargar las fuentes.',
  counts: (monsters, items, options, spells) =>
    `El catálogo tiene ${formatNumber(monsters)} monstruos, ${formatNumber(items)} objetos, ${formatNumber(options)} opciones de personaje y ${formatNumber(spells)} conjuros. Cada resultado dice de qué publicación y edición sale.`,
  texts: () => ['Los textos vienen de ', { tag: 'open5e', text: 'Open5e' }, ' y sus fuentes. Los derechos sobre el contenido son de sus autores. El catálogo y sus licencias se distribuyen por separado del código de la aplicación.'],
  modifications: 'Los textos fueron modificados para DnD Tools: se normalizaron los datos y el formato, y se corrigieron errores puntuales. Los textos en español, portugués y chino fueron traducidos y adaptados del inglés; lo que todavía no tiene traducción se muestra en inglés. Cada traducción es una adaptación no oficial que sus autores y editores no revisaron ni aprobaron. Los textos abiertos proceden de Open5e. Las referencias adicionales incluyen solo identificadores y datos mecánicos; no se redistribuyen descripciones editoriales de los libros. No se incluyen ilustraciones ni se implica aprobación de los autores.',
  revision: (revision) => `Revisión de referencias: ${revision}`,
  notice: 'Leer o descargar todos los avisos y licencias',
  auditTitle: 'Verificación de datos',
  checks: (checks, conflicts) =>
    `Se hicieron ${formatNumber(checks)} comparaciones de dados de golpe, progresiones y niveles de conjuros, y quedan ${formatNumber(conflicts)} discrepancias pendientes. Esto no revisa el texto ni todas las interacciones de rasgos.`,
  excluded: (count) => `Se apartaron ${formatNumber(count)} referencias por clasificación, compatibilidad o datos insuficientes.`,
  correction: (key, field) => `${key}: corrección de ${field}.`,
  officialRules: 'Reglas oficiales',
  // Qué dato se corrigió. El catálogo lo trae escrito en español.
  spellSlots: (level) => `Espacios de conjuro de nivel ${formatNumber(level)}`,
  featureLevels: (feature) => `Niveles de ${feature}`,
  savingThrows: 'Salvaciones',
  featureName: 'Nombre del rasgo',
  publications: 'Publicaciones',
  mechanicsOnly: 'Datos mecánicos y referencias.',
  openText: 'Texto abierto.',
  original: 'Publicación original',
  license: (name) => `Licencia ${name}`,
  mechanicsNotice: 'Se incluyen identificadores y datos mecánicos normalizados. Los textos, ilustraciones y demás contenido editorial de la publicación no se distribuyen en este catálogo. Los derechos de la publicación pertenecen a sus titulares.',
  // Los términos de la OGL y las declaraciones de cada editor quedan en inglés.
  openContentTitle: 'Open Game Content y Product Identity',
  openContent: (publications) => `Open Game Content: los nombres, las descripciones, las estadísticas y las reglas de las fichas de estas publicaciones se distribuyen bajo la Open Game License 1.0a, en la medida en que cada editor los declaró abiertos: ${publications}. Cada ficha indica de qué publicación sale. Las traducciones de ese contenido también son Open Game Content.`,
  productIdentity: 'Product Identity: no es Open Game Content, y no se ofrece bajo la OGL, todo lo que cada editor reserva como Product Identity, incluidos los nombres de sus productos, marcas, personajes, lugares e historias. Los títulos de las publicaciones se usan solo para indicar la procedencia. Tampoco son Open Game Content el código y la interfaz de DnD Tools ni las fichas de las demás publicaciones.',
  declaration: (publication) => `Declaración de ${publication}`,
  declarationSource: 'Origen de la declaración',
  attribution: 'Atribución y avisos de copyright',
  extraNotices: 'Avisos de copyright adicionales',
  fullLicenses: 'Licencias completas'
} satisfies Translation<typeof en>;
