// Builds the translations the app downloads: frontend/static/catalog/i18n and i18n-manifest.json.
// Usage: node scripts/catalog/i18n/build.mjs [--out <catalog folder>]. The catalog import runs it too.
import {mkdir,readdir,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {FIELDS,KINDS,LANGS,loadCatalog,readFields,staticRoot,unitId} from './fields.mjs';
import {loadMemory,option} from './memory.mjs';
import {canTranslate} from './allowlist.mjs';
import {checkText} from './checks.mjs';
import {translationInputs} from './published.mjs';

const hash=body=>createHash('sha256').update(body).digest('hex').slice(0,16);
/** Every file to publish, by its path inside the catalog folder. The same memory and catalog always give the same files. */
export async function translationFiles() {
  const [{manifest,kinds},memory,inputs]=await Promise.all([loadCatalog(),loadMemory(),translationInputs()]);
  const result={schemaVersion:1,catalogVersion:manifest.version,inputs,languages:{}};
  const files=new Map(),summary={};
  for(const lang of LANGS) {
    const count=summary[lang]={names:0,texts:0,indexGzip:0,bytes:0,gzip:0};
    const write=(name,value)=>{
      const body=JSON.stringify(value),path=`i18n/${lang}/${name}-${hash(body)}.json`,size=gzipSync(body).length;
      files.set(path,body);count.bytes+=Buffer.byteLength(body);count.gzip+=size;if(name.endsWith('-index')) count.indexGzip+=size;
      return `/catalog/${path}`;
    };
    result.languages[lang]={};
    for(const kind of KINDS) {
      const names={},packs={};
      for(const [number,pack] of kinds[kind].packs.entries()) {
        const payload={};
        for(const record of Object.values(pack)) if(canTranslate(record)) {
          const texts={};let done=0,total=0;
          for(const [path,english] of readFields(record,FIELDS[kind])) {
            const text=memory.langs[lang][unitId(kind,path,english)];total+=english.length;
            // A missing or failing string is left out: the app shows the English one.
            if(text!==undefined&&!checkText(english,text,lang,path).length) {texts[path]=text;done+=english.length;}
          }
          if(!texts.name) continue;
          // Lists and search only need the name, so it does not wait for the rest. Only items show a line of description there.
          const {name,...rest}=texts;
          const line=kind==='items'&&rest.desc?rest.desc.replace(/\s+/g,' ').slice(0,lang==='zh-Hans'?90:180):'';
          // The English name goes along so the app can tell a catalog name from one a person changed.
          const original=name===record.name?'':record.name;
          names[record.slug]=line?[name,original,line]:original?[name,original]:[name];count.names++;
          // Strings shared with other records are not enough to publish its text: it would read as a mix of two languages.
          if(done>=total/2&&Object.keys(rest).length) {payload[record.slug]=rest;count.texts++;}
        }
        if(Object.keys(payload).length) packs[number]=write(`${kind}-${number}`,payload);
      }
      if(Object.keys(names).length) result.languages[lang][kind]=write(`${kind}-index`,{names,packs});
    }
  }
  files.set('i18n-manifest.json',JSON.stringify(result));
  return {files,summary};
}
/** Writes the files and removes the ones they replace. The manifest goes last: until then the app keeps using the old one. */
export async function publishTranslations(out=join(staticRoot,'catalog')) {
  const {files,summary}=await translationFiles();
  for(const [path,body] of files) {await mkdir(dirname(join(out,path)),{recursive:true});await writeFile(join(out,path),body);}
  for(const lang of LANGS) for(const name of await readdir(join(out,'i18n',lang)).catch(()=>[]))
    if(/^\w+-(?:\d+|index)-[a-f0-9]{16}\.json$/.test(name)&&!files.has(`i18n/${lang}/${name}`)) await rm(join(out,'i18n',lang,name));
  return summary;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) console.table(await publishTranslations(option('out')||undefined));
