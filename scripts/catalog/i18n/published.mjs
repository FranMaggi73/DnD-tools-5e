// Verifies the published translations. It does not import the text checks, which need a Node that reads TypeScript:
// this one also runs before every production build.
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {FIELDS,KINDS,LANGS,loadCatalog,readFields,staticRoot} from './fields.mjs';
import {memoryRoot} from './memory.mjs';
import {canTranslate} from './allowlist.mjs';

const hash=body=>createHash('sha256').update(body).digest('hex').slice(0,16);
/** Identifies the translations and the licence decisions used, to notice when they changed and the build was not run. */
export async function translationInputs() {
  const files=[new URL('../translation-sources.json',import.meta.url)];
  for(const lang of LANGS) files.push(...(await readdir(join(memoryRoot,lang)).catch(()=>[])).filter(name=>name.endsWith('.json')).sort().map(name=>join(memoryRoot,lang,name)));
  // Git on Windows may change the line endings.
  return hash((await Promise.all(files.map(file=>readFile(file,'utf8')))).map(text=>text.replace(/\r\n/g,'\n')).join('\n'));
}
export async function checkTranslations(root=staticRoot,inputs) {
  const folder=join(root,'catalog');
  const used=new Set(),counts={};
  const read=async path=>{
    const [,lang,expected]=/^\/catalog\/i18n\/([\w-]+)\/\w+-(?:\d+|index)-([a-f0-9]{16})\.json$/.exec(path)||[];
    if(!LANGS.includes(lang)) throw new Error(`Ruta de traducción inválida: ${path}`);
    const body=await readFile(join(root,path),'utf8');
    if(hash(body)!==expected) throw new Error(`Hash de traducción inválido: ${path}`);
    used.add(path);return JSON.parse(body);
  };
  const [{manifest,kinds},published]=await Promise.all([loadCatalog(),readFile(join(folder,'i18n-manifest.json'),'utf8').then(JSON.parse)]);
  const run='Corré pnpm catalog:translate.';
  if(published.schemaVersion!==1) throw new Error('Versión de traducciones no compatible');
  if(published.catalogVersion!==manifest.version) throw new Error(`Las traducciones son de otra versión del catálogo. ${run}`);
  if(published.inputs!==(inputs??await translationInputs())) throw new Error(`Las traducciones publicadas no están al día. ${run}`);
  for(const lang of Object.keys(published.languages)) if(!LANGS.includes(lang)) throw new Error(`Idioma desconocido: ${lang}`);
  for(const lang of LANGS) {
    counts[lang]=0;
    for(const kind of KINDS) {
      const path=published.languages[lang]?.[kind];
      if(!path) continue;
      const {names,packs}=await read(path);
      const allowed=(slug,records)=>{
        const record=Object.hasOwn(records,slug)&&records[slug];
        if(!record) throw new Error(`Traducción sin ficha: ${lang} ${slug}`);
        if(!canTranslate(record)) throw new Error(`Traducción de una fuente sin permiso para publicarse: ${lang} ${slug}`);
        return record;
      };
      for(const [slug,row] of Object.entries(names)) {
        allowed(slug,kinds[kind].records);
        if(!Array.isArray(row)||!row.length||row.length>3||row.some(text=>typeof text!=='string')||!row[0].trim()||(row[1]||row[0])!==kinds[kind].records[slug].name) throw new Error(`Nombre traducido inválido: ${lang} ${slug}`);
        counts[lang]++;
      }
      for(const [number,file] of Object.entries(packs)) for(const [slug,texts] of Object.entries(await read(file))) {
        const fields=new Map(readFields(allowed(slug,kinds[kind].packs[number]||{}),FIELDS[kind]));
        for(const [field,text] of Object.entries(texts)) if(!fields.has(field)||typeof text!=='string'||!text.trim()) throw new Error(`Texto traducido sin original: ${lang} ${slug} ${field}`);
      }
    }
  }
  // An unused file is still public: a source on hold must not stay there.
  for(const name of await readdir(join(folder,'i18n'),{recursive:true,withFileTypes:true})) if(name.isFile()) {
    const path=`/catalog/${join(name.parentPath??name.path,name.name).slice(folder.length+1).replace(/\\/g,'/')}`;
    if(!used.has(path)) throw new Error(`Archivo de traducción que nadie usa: ${path}`);
  }
  return counts;
}
