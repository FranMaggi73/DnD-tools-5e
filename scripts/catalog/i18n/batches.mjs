// Usage: node scripts/catalog/i18n/batches.mjs                                         the plan and what is done
//        node scripts/catalog/i18n/batches.mjs --batch <id> --lang <language>          the numbered sheet with the strings still to translate
import {LANGS,loadCatalog} from './fields.mjs';
import {loadMemory,option} from './memory.mjs';
import {STAGES,findBatch,isLeftInEnglish,planBatches} from './plan.mjs';
const {kinds}=await loadCatalog();const memory=await loadMemory();const batches=planBatches(kinds);
const wanted=option('batch');
if(wanted) {
  const batch=findBatch(batches,wanted);const lang=option('lang');if(!LANGS.includes(lang)) throw new Error(`Use --lang ${LANGS.join('|')}`);
  let slug='';
  for(const [at,unit] of batch.units.entries()) {
    if(unit.slug!==slug) {
      slug=unit.slug;console.log(`\n== ${unit.record} (${slug})${unit.group?` · ${unit.group}`:''}`);
      const own=new Set(batch.units.map(unit=>unit.id));
      for(const name of batch.names?.get(slug)??[]) if(!own.has(name.id)) console.log(`name [${name.path}] ${JSON.stringify(name.en)} => ${memory.langs[lang][name.id]??'NOT TRANSLATED YET'}`);
    }
    // A string translated in another batch is shown so the wording stays the same; it is not translated again.
    const done=memory.langs[lang][unit.id];const elsewhere=done!==undefined&&memory.files[lang][unit.id]!==`${batch.id}.json`;
    console.log(`${elsewhere?'done':at+1} [${unit.path}] ${JSON.stringify(unit.en)}${elsewhere?` => ${JSON.stringify(done)}`:''}`);
  }
} else {
  const rows={},totals={};
  for(const batch of batches.filter(batch=>!isLeftInEnglish(batch))) for(const row of [rows[batch.group]??={stage:batch.stage,batches:0,strings:0,chars:0,...Object.fromEntries(LANGS.map(lang=>[lang,0]))},totals[`${batch.stage}. ${STAGES[batch.stage]}`]??={batches:0,strings:0,chars:0}]) {
    row.batches++;row.strings+=batch.units.length;row.chars+=batch.chars;
    for(const lang of LANGS) if(lang in row) row[lang]+=Number(batch.units.every(unit=>memory.langs[lang][unit.id]!==undefined));
  }
  console.table(rows);console.table(totals);
  console.log(`Not counted, left in English by decision: ${batches.filter(isLeftInEnglish).length} batches. packages.mjs --batches lists them.`);
}
