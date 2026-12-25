// Avisos legales del catálogo. Los textos citados están en legal-data.json, copiados de la fuente que figura al lado:
// no se corrigen ni se completan a mano. Qué se puede traducir está en translation-sources.json. Ver docs/i18n/licencias.md.
import {readFileSync} from 'node:fs';
import {legacySourceKey} from './normalize.mjs';

const load=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
export const legalData=load('./legal-data.json');
export const translationSources=load('./translation-sources.json');

export const MODIFICATIONS='Los textos fueron modificados para DnD Tools: se normalizaron los datos y el formato, y se corrigieron errores puntuales. Los textos en español, portugués y chino fueron traducidos y adaptados del inglés; lo que todavía no tiene traducción se muestra en inglés. Cada traducción es una adaptación no oficial que sus autores y editores no revisaron ni aprobaron. Los textos abiertos proceden de Open5e. Las referencias adicionales incluyen solo identificadores y datos mecánicos; no se redistribuyen descripciones editoriales de los libros. No se incluyen ilustraciones ni se implica aprobación de los autores.';
const MODIFICATIONS_EN='The original texts were modified for DnD Tools: data and formatting were normalized and specific errors were corrected. The Spanish, Portuguese and Chinese texts were translated and adapted from English; anything not yet translated is shown in English. Every translation is an unofficial adaptation that was not reviewed or endorsed by the authors or publishers.';

const isBook=key=>key.startsWith('book-');
/** El aviso propio de una obra, tal como figura en la sección 15. */
const ownNotice=key=>legalData.oglSection15.find(v=>v.source===key)?.text;
const usesOgl=source=>source.licenses.some(v=>v.key==='ogl-10a');
const usesOnlyOgl=source=>source.licenses.length>0&&source.licenses.every(v=>v.key==='ogl-10a');

/** Si una traducción se puede publicar. Lo que no está decidido no se traduce. */
export function canTranslate(record) {
  const decision=translationSources.sources[record.catalogSource.key];
  return decision?.status==='ready'&&!decision.excludeRecords.includes(record.slug)&&!decision.reviewRecords?.includes(record.slug);
}

/** Si se puede preparar la traducción, aunque publicarla espere a que el aviso legal esté completo. */
export function canPrepareTranslation(record) {
  const decision=translationSources.sources[record.catalogSource.key];
  return ['ready','translate-hold-publication'].includes(decision?.status)&&!decision.excludeRecords.includes(record.slug);
}

/** Va antes de normalizar: las fichas copian de acá las licencias de su fuente. */
export function applySourceNotices(sources,licenses) {
  for(const [key,source] of sources) source.copyright=ownNotice(key) ?? source.copyright;
  const names=new Map(licenses.map(v=>[v.key,v.name]));
  for(const [key,notice] of Object.entries(legalData.attributions)) {
    const source=sources.get(key);
    if(!source) continue;
    source.licenses=notice.licenses.map(license=>{
      if(!names.has(license)) throw new Error(`Falta el texto de la licencia ${license}`);
      return {key:license,name:names.get(license)};
    });
    source.attribution=notice.text.join('\n\n');
    source.copyright='';
    // Wizards pide que no se agregue ninguna otra atribución además de la suya.
    if(key.startsWith('srd-')) source.author='';
  }
}

/** Las fichas de libros sin licencia abierta solo llevan datos: `choose.entry` es una frase del libro. */
export function removeEditorialText(options) {
  for(const option of options) for(const ability of option.mechanics?.ability || []) if(ability.choose) delete ability.choose.entry;
}

/** La sección 15 tiene que nombrar todas las obras usadas, no solo las que trae la plantilla de la licencia. */
export function completeOgl(licenses) {
  const section=/15\. COPYRIGHT NOTICE[\s\S]*?(?=END OF LICENSE)/;
  return licenses.map(license=>{
    if(license.key!=='ogl-10a') return license;
    if(!section.test(license.desc)) throw new Error('No se encontró la sección 15 de la OGL');
    const notices=legalData.oglSection15.map(v=>v.text).join('\n\n');
    return {...license,desc:license.desc.replace(section,()=>`15. COPYRIGHT NOTICE\n\n${notices}\n\n`)};
  });
}

const openContent=sources=>{
  const ogl=sources.filter(usesOgl);
  if(!ogl.length) return '';
  const name=source=>source.display_name || source.name;
  return ['OPEN GAME CONTENT Y PRODUCT IDENTITY',
    `Open Game Content: los nombres, las descripciones, las estadísticas y las reglas de las fichas de estas publicaciones se distribuyen bajo la Open Game License 1.0a, en la medida en que cada editor los declaró abiertos: ${ogl.map(name).join('; ')}. Cada ficha indica de qué publicación sale. Las traducciones de ese contenido también son Open Game Content.`,
    'Product Identity: no es Open Game Content, y no se ofrece bajo la OGL, todo lo que cada editor reserva como Product Identity, incluidos los nombres de sus productos, marcas, personajes, lugares e historias. Los títulos de las publicaciones se usan solo para indicar la procedencia. Tampoco son Open Game Content el código y la interfaz de DnD Tools ni las fichas de las demás publicaciones.',
    ...ogl.filter(source=>legalData.declarations[source.key]).map(source=>`Declaración de ${name(source)} (${legalData.declarations[source.key].url}):\n${legalData.declarations[source.key].text.join('\n')}`)
  ].join('\n\n');
};

/** Arma sources.json (campos legales) y NOTICE.txt con las fuentes que de verdad aparecen en el catálogo. */
export function legalNotices({sources,licenses,v1Documents}) {
  for(const source of sources) if(!isBook(source.key)&&!translationSources.sources[source.key]) throw new Error(`Fuente sin decisión de licencia: ${source.key}. Agregala a translation-sources.json.`);
  const completed=completeOgl(licenses);
  const onlyOgl=new Set(sources.filter(usesOnlyOgl).map(v=>v.key));
  const legacyCopyrightNotices=v1Documents.filter(v=>onlyOgl.has(legacySourceKey(v))).map(v=>({title:v.title,copyright:ownNotice(legacySourceKey(v)) ?? v.copyright,license:v.license,url:v.url}));
  const openGameContent=openContent(sources);
  const open=sources.filter(v=>!isBook(v.key)),books=sources.filter(v=>isBook(v.key));
  const notice=['DnD Tools — Catálogo de reglas','Fuentes de datos: Open5e (https://open5e.com) y referencias mecánicas de 5etools (https://5e.tools)',
    'MODIFICACIONES',MODIFICATIONS,MODIFICATIONS_EN,'ATRIBUCIONES',
    ...open.map(v=>`${v.display_name || v.name} [${v.licenses.map(l=>l.name).join(' / ')}]\n${v.attribution}`),
    ...(books.length?['PUBLICACIONES SIN LICENCIA ABIERTA',`${books[0].attribution}\n${books.map(v=>v.display_name || v.name).join('; ')}.`]:[]),
    ...(openGameContent?[openGameContent]:[]),
    'LICENCIAS COMPLETAS',...completed.map(v=>`${v.name}\n${v.desc}`)].join('\n\n');
  return {fields:{modifications:MODIFICATIONS,licenses:completed,legacyCopyrightNotices,openGameContent},notice};
}
