// Translation memory: memory/<language>/<batch>.json holds {id:text}. The English text is always read from the catalog.
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {FIELDS,KINDS,LANGS,readFields,unitId} from './fields.mjs';

export const memoryRoot=fileURLToPath(new URL('./memory/',import.meta.url));
async function loadLanguage(folder) {
  const texts={},files={};
  for(const name of (await readdir(folder).catch(()=>[])).filter(name=>name.endsWith('.json')).sort()) for(const [id,text] of Object.entries(JSON.parse(await readFile(join(folder,name),'utf8')))) {
    if(texts[id]!==undefined&&texts[id]!==text) throw new Error(`${id} is translated in two ways: ${files[id]} and ${name} (${folder})`);
    texts[id]=text;files[id]=name;
  }
  return {texts,files};
}
/** {langs:{es:{id:text}},files:{es:{id:'batch.json'}}} */
export async function loadMemory(root=memoryRoot) {
  const loaded=await Promise.all(LANGS.map(async lang=>[lang,await loadLanguage(join(root,lang))]));
  return {langs:Object.fromEntries(loaded.map(([lang,{texts}])=>[lang,texts])),files:Object.fromEntries(loaded.map(([lang,{files}])=>[lang,files]))};
}
/** Every translatable string of the catalog that is in use now. The same id can come up many times. */
export function* catalogUnits(kinds,accept=()=>true) {
  for(const kind of KINDS) for(const record of Object.values(kinds[kind].records)) if(accept(record,kind)) for(const [path,text] of readFields(record,FIELDS[kind])) yield {id:unitId(kind,path,text),kind,record,path,text};
}
export const loadGlossary=async()=>JSON.parse(await readFile(new URL('./glossary.json',import.meta.url),'utf8'));
export const option=name=>{const at=process.argv.indexOf(`--${name}`);return at<0?null:process.argv[at+1];};
