// Checks the translation memory. Exit code 1 if anything would break a rule.
// Usage: node scripts/catalog/i18n/validate.mjs [--batch <id>] [--lang <language>]     with --batch, every string of the batch must be there
import {LANGS,loadCatalog} from './fields.mjs';
import {catalogUnits,loadGlossary,loadMemory,option} from './memory.mjs';
import {findBatch,planBatches} from './plan.mjs';
import {checkText,quotedNames,reviewText,rollsIn,rollsToday} from './checks.mjs';
const [{kinds},memory,glossary]=await Promise.all([loadCatalog(),loadMemory(),loadGlossary()]);
const langs=option('lang')?[option('lang')]:LANGS;if(!langs.every(lang=>LANGS.includes(lang))) throw new Error(`Use --lang ${LANGS.join('|')}`);
const batch=option('batch')?findBatch(planBatches(kinds),option('batch')):null;
const current=new Map();for(const unit of catalogUnits(kinds)) if(!current.has(unit.id)) current.set(unit.id,{slug:unit.record.slug,path:unit.path,en:unit.text});
const number=new Map(batch?.units.map((unit,at)=>[unit.id,at+1]));
const spells=lang=>glossary.spells.map(term=>[term.en,term[lang]]);
const errors=[],notes=[];let checked=0,stale=0;const rolls={};
for(const lang of langs) {
  const texts=memory.langs[lang];const tally=rolls[lang]={strings:0,rolls:0,today:0,proposed:0};
  for(const id of batch?number.keys():Object.keys(texts)) {
    const unit=current.get(id);if(!unit) {stale++;continue;} // The English text changed or left the catalog.
    const where=`${lang} ${number.has(id)?`#${number.get(id)} `:''}${unit.slug} ${unit.path}`;
    if(texts[id]===undefined) {errors.push(`${where}: not translated`);continue;}
    checked++;tally.strings++;
    errors.push(...checkText(unit.en,texts[id],lang,unit.path).map(text=>`${where}: ${text}`));
    notes.push(...reviewText(unit.en,texts[id],lang,glossary).map(text=>`${where}: ${text}`));
    // Only with --batch: the names of the record, and the spells it casts.
    if(batch&&/desc$/.test(unit.path)) {
      const own=(batch.names.get(unit.slug)??[]).filter(name=>name.path!=='name').map(name=>[name.en,texts[name.id]]);
      notes.push(...quotedNames(unit.en,texts[id],[...own,...(/\bcasts?\b/.test(unit.en)?spells(lang):[])]).map(text=>`${where}: ${text}`));
    }
    const expected=rollsIn(unit.en).sort().join();
    if(expected) {tally.rolls++;if(rollsToday(texts[id]).sort().join()===expected) tally.today++;if(rollsIn(texts[id]).sort().join()===expected) tally.proposed++;}
  }
}
// The recognizer proposed for the interface must read English exactly as the app does today.
for(const {en} of current.values()) if(rollsIn(en).join()!==rollsToday(en).join()) errors.push(`roll pattern disagrees with the app on: ${en.slice(0,80)}`);
console.log(`${checked} translations checked, ${errors.length} errors, ${notes.length} notes, ${stale} stale.`);
console.table(rolls);
for(const text of errors) console.error(`ERROR ${text}`);
for(const text of notes) console.log(`note  ${text}`);
if(errors.length) process.exitCode=1;
