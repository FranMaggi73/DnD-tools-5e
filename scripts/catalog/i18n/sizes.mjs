// Projects the size of a complete language from what is already translated. Usage: node scripts/catalog/i18n/sizes.mjs
// The English text of the whole catalog is packed in the published format (exact), then scaled by how much the translated part grew (estimate).
import {gzipSync} from 'node:zlib';
import {FIELDS,KINDS,LANGS,loadCatalog,readFields} from './fields.mjs';
import {catalogUnits,loadMemory} from './memory.mjs';
const [{kinds},memory]=await Promise.all([loadCatalog(),loadMemory()]);
const whole={packs:0,packsGzip:0,index:0,indexGzip:0,largestPackGzip:0};
const add=(name,value)=>{const body=JSON.stringify(value);const gzip=gzipSync(body).length;whole[name]+=Buffer.byteLength(body);whole[`${name}Gzip`]+=gzip;if(name==='packs') whole.largestPackGzip=Math.max(whole.largestPackGzip,gzip);};
for(const kind of KINDS) {
  const index={};
  for(const pack of kinds[kind].packs) {
    add('packs',Object.fromEntries(Object.values(pack).map(record=>[record.slug,Object.fromEntries(readFields(record,FIELDS[kind]))])));
    for(const record of Object.values(pack)) index[record.slug]=kind==='items'?[record.name,(record.desc||'').replace(/\s+/g,' ').slice(0,180)]:[record.name];
  }
  add('index',index);
}
const source=new Map([...catalogUnits(kinds)].map(unit=>[unit.id,unit.text]));const ids=[...source.keys()].filter(id=>LANGS.every(lang=>memory.langs[lang][id]!==undefined));const measure=texts=>{const body=JSON.stringify(texts);return {chars:texts.join('').length,bytes:Buffer.byteLength(body),gzip:gzipSync(body).length};};
const english=measure(ids.map(id=>source.get(id)));
const rows={'en (exact)':{...whole,charRatio:1,byteRatio:1,gzipRatio:1}};
for(const lang of LANGS) {
  const text=measure(ids.map(id=>memory.langs[lang][id]));const bytes=text.bytes/english.bytes,gzip=text.gzip/english.gzip;
  rows[lang]={packs:Math.round(whole.packs*bytes),packsGzip:Math.round(whole.packsGzip*gzip),index:Math.round(whole.index*bytes),indexGzip:Math.round(whole.indexGzip*gzip),largestPackGzip:Math.round(whole.largestPackGzip*gzip),charRatio:+(text.chars/english.chars).toFixed(2),byteRatio:+bytes.toFixed(2),gzipRatio:+gzip.toFixed(2)};
}
console.table(rows);
