// Measures the text to translate. Usage: node scripts/catalog/i18n/measure.mjs [--json]
import {gzipSync} from 'node:zlib';
import {FIELDS,KINDS,VOCABULARY,loadCatalog,readFields,unitId} from './fields.mjs';
const {manifest,kinds}=await loadCatalog();
// Shared strings are charged to the first source in this order, so the columns add up without double counting.
const ORDER=['srd-2024','srd-2014','a5e-ag','a5e-ddg','a5e-gpg','a5e-mm','bfrd','spells-that-dont-suck','open5e','toh','tdcs','tob-2023','tob','tob2','tob3','ccdx','vom','deepm','deepmx','kp','wz'];
const rank=key=>{const at=ORDER.indexOf(key);return at<0?ORDER.length:at;};
const all=[];
for(const kind of KINDS) for(const record of Object.values(kinds[kind].records)) for(const [path,text] of readFields(record,FIELDS[kind]))
  all.push({kind,source:record.catalogSource.key,path,field:path.replace(/\.\d+\./g,'[].'),id:unitId(kind,path,text),text});
all.sort((a,b)=>rank(a.source)-rank(b.source)||a.source.localeCompare(b.source));
const words=text=>(text.match(/[A-Za-z0-9'’+-]+/g)||[]).length;
const tally=(rows,group)=>{
  const out={};
  for(const row of rows) {const slot=out[group(row)]??={uses:0,useChars:0,strings:0,chars:0,words:0};slot.uses++;slot.useChars+=row.text.length;if(row.first){slot.strings++;slot.chars+=row.text.length;slot.words+=words(row.text);}}
  return out;
};
const seen=new Set(),units=new Set();for(const row of all) {row.first=!units.has(row.id);units.add(row.id);seen.add(row.text);}
// Same text once numbers are masked: how much is template and could be translated once and filled in.
const masked=new Map();for(const text of seen) {const key=text.replace(/\d+/g,'#');if(!masked.has(key)) masked.set(key,text);}
const vocabulary={};
for(const kind of KINDS) for(const path of VOCABULARY[kind]) {const values=new Set();for(const record of Object.values(kinds[kind].records)) for(const [,text] of readFields(record,[path])) values.add(text);vocabulary[`${kind}.${path.join('.')}`]=values.size;}
const importer=/\b\d+\/día\.|Recarga: |Coste: \d+ acciones|Forma: |Requiere sintonización/;
const reference=/\|(?:XPHB|PHB|XDMG|DMG|XMM|MM)\b/;
const count=pattern=>({uses:all.filter(row=>pattern.test(row.text)).length,strings:[...seen].filter(text=>pattern.test(text)).length});
const report={version:manifest.version,total:tally(all,()=>'all').all,distinctText:{strings:seen.size,chars:[...seen].reduce((sum,text)=>sum+text.length,0)},maskedNumbers:{strings:masked.size,chars:[...masked.values()].reduce((sum,text)=>sum+text.length,0)},
  byKind:tally(all,row=>row.kind),bySource:tally(all,row=>row.source.startsWith('book-')?'book-* (names and facts only)':row.source),
  byKindSource:tally(all,row=>`${row.source.startsWith('book-')?'book-*':row.source} / ${row.kind}`),byField:tally(all,row=>`${row.kind}.${row.field}`),vocabulary,
  defects:{spanishFromImporter:count(importer),brokenReferences:count(reference)},
  english:{bytes:0,gzip:0}};
for(const kind of KINDS) for(const data of [kinds[kind].index,...kinds[kind].packs]) {const body=JSON.stringify(data);report.english.bytes+=Buffer.byteLength(body);report.english.gzip+=gzipSync(body).length;}
if(process.argv.includes('--json')) console.log(JSON.stringify(report,null,2));
else for(const [name,value] of Object.entries(report)) {
  console.log(`\n${name}`);
  if(value&&typeof value==='object'&&Object.values(value).some(v=>v&&typeof v==='object')) console.table(value);else console.log(value);
}
