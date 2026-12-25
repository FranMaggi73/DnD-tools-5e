// Turns a filled sheet into the memory file of one batch and one language, the only file a worker writes.
// Usage: node scripts/catalog/i18n/apply.mjs --batch <id> --lang <language> --from <sheet.json>     sheet: {"1":"...","2":"..."}
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {LANGS,loadCatalog} from './fields.mjs';
import {loadMemory,memoryRoot,option} from './memory.mjs';
import {findBatch,planBatches} from './plan.mjs';
const lang=option('lang');if(!LANGS.includes(lang)) throw new Error(`Use --lang ${LANGS.join('|')}`);
const {kinds}=await loadCatalog();const batch=findBatch(planBatches(kinds),option('batch'));const memory=await loadMemory();
const sheet=JSON.parse(await readFile(option('from'),'utf8'));const file=`${batch.id}.json`;const out={},problems=[];
for(const key of Object.keys(sheet)) if(!batch.units[Number(key)-1]) problems.push(`${key}: not in this batch`);
for(const [at,unit] of batch.units.entries()) {
  const text=sheet[at+1];const elsewhere=memory.langs[lang][unit.id]!==undefined&&memory.files[lang][unit.id]!==file;
  if(elsewhere) {if(text!==undefined) problems.push(`${at+1}: already translated in ${memory.files[lang][unit.id]}`);}
  else if(typeof text!=='string'||!text.trim()) problems.push(`${at+1}: missing (${unit.slug} ${unit.path})`);
  else out[unit.id]=text;
}
if(problems.length) {console.error(problems.join('\n'));process.exitCode=1;}
else {await mkdir(join(memoryRoot,lang),{recursive:true});await writeFile(join(memoryRoot,lang,file),`${JSON.stringify(out,null,1)}\n`);console.log(`${lang}/${file}: ${Object.keys(out).length} strings.`);}
