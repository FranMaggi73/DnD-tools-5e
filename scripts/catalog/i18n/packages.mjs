// Work packages: whole batches of one source family, translated by one person in the three languages. No two packages share a file.
// Nothing is stored here: progress is read from memory/, so an interrupted package continues from the first pending batch.
// Usage: node scripts/catalog/i18n/packages.mjs                       packages, sizes and progress per language
//        node scripts/catalog/i18n/packages.mjs --package <id>        its batches, the files it may write and what comes next
//        node scripts/catalog/i18n/packages.mjs --batches             every batch: done, partial, pending or left in English, per language
//        node scripts/catalog/i18n/packages.mjs --pending [--lang <language>]   only the pending batch ids, one per line
import {fileURLToPath} from 'node:url';
import {LANGS,loadCatalog} from './fields.mjs';
import {loadMemory,option} from './memory.mjs';
import {STAGES,isLeftInEnglish,planBatches} from './plan.mjs';
const MOST=5; // Batches per package.
// Small groups travel with a bigger one of the same family.
const JOIN={'bfrd-options':'bfrd-monsters','toh-items':'toh-spells'};
const PILOT='srd-2024-monsters-01';
/** The batches that are shared out. Names and the pilot were translated before splitting the work; the stages left in English are not translated. */
export const sharedBatches=batches=>batches.filter(batch=>!/^names-/.test(batch.id)&&batch.id!==PILOT&&!isLeftInEnglish(batch));
/** [{id,stage,batches}], in work order. It depends only on the plan, so a package never changes while people work on it. */
export function planPackages(batches) {
  const families=new Map();
  for(const batch of sharedBatches(batches)) {const family=JOIN[batch.group]??batch.group;if(!families.has(family)) families.set(family,[]);families.get(family).push(batch);}
  const packages=[];
  for(const [family,list] of families) {
    const parts=Math.ceil(list.length/MOST);let from=0;
    for(let part=0;part<parts;part++) {
      const size=Math.ceil((list.length-from)/(parts-part));
      packages.push({id:parts>1?`${family}-${'abcdefgh'[part]}`:family,stage:list[0].stage,batches:list.slice(from,from+size)});from+=size;
    }
  }
  return packages;
}
export const reportFile=id=>`docs/i18n/informes/${id}.md`;
export const memoryFile=(lang,batch)=>`scripts/catalog/i18n/memory/${lang}/${batch}.json`;
/** The batches that count towards the progress: all but the texts and names left in English by decision. */
export const countedBatches=batches=>batches.filter(batch=>!isLeftInEnglish(batch));
/** 'done', 'pending' or 'translated/total'; 'in English' when it is not translated by decision. */
export function batchState(batch,texts) {
  if(isLeftInEnglish(batch)&&!/^names-/.test(batch.id)) return 'in English';
  const ready=batch.units.reduce((sum,unit)=>sum+Number(texts[unit.id]!==undefined),0);
  return ready===batch.units.length?'done':ready?`${ready}/${batch.units.length}`:'pending';
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const [{kinds},{langs:memory}]=await Promise.all([loadCatalog(),loadMemory()]);
  const batches=planBatches(kinds),packages=planPackages(batches);
  const states=batch=>Object.fromEntries(LANGS.map(lang=>[lang,batchState(batch,memory[lang])]));
  const chars=list=>list.reduce((sum,batch)=>sum+batch.chars,0),strings=list=>list.reduce((sum,batch)=>sum+batch.units.length,0);
  const row=batch=>({strings:batch.units.length,chars:batch.chars,...states(batch)});
  if(option('package')) {
    const wanted=packages.find(({id})=>id===option('package'));if(!wanted) throw new Error(`Unknown package: ${option('package')}. Run packages.mjs to see the list.`);
    console.log(`${wanted.id}: stage ${wanted.stage}, ${STAGES[wanted.stage]}`);
    console.table(Object.fromEntries(wanted.batches.map(batch=>[batch.id,row(batch)])));
    console.log(`Writes only:\n  ${reportFile(wanted.id)}\n${wanted.batches.map(batch=>`  ${memoryFile('{es,pt-BR,zh-Hans}',batch.id)}`).join('\n')}`);
    const next=wanted.batches.find(batch=>Object.values(states(batch)).some(state=>state!=='done'));
    console.log(next?`Next: ${next.id} (${LANGS.filter(lang=>states(next)[lang]!=='done').join(', ')})`:'All its batches are translated.');
  } else if(process.argv.includes('--batches')) console.table(Object.fromEntries(batches.map(batch=>[batch.id,row(batch)])));
  else if(process.argv.includes('--pending')) {
    const langs=option('lang')?[option('lang')]:LANGS;if(!langs.every(lang=>LANGS.includes(lang))) throw new Error(`Use --lang ${LANGS.join('|')}`);
    for(const batch of countedBatches(batches)) if(langs.some(lang=>batchState(batch,memory[lang])!=='done')) console.log(batch.id);
  } else {
    const count=list=>Object.fromEntries(LANGS.map(lang=>[lang,`${list.filter(batch=>batchState(batch,memory[lang])==='done').length}/${list.length}`]));
    const line=list=>({batches:list.length,strings:strings(list),chars:chars(list),...count(list)});
    console.table(Object.fromEntries(packages.map(({id,stage,batches})=>[id,{stage,...line(batches)}])));
    const counted=countedBatches(batches),rest=counted.filter(batch=>!sharedBatches([batch]).length);
    console.table({'names and pilot':line(rest),...Object.fromEntries(Object.entries(STAGES).filter(([stage])=>!isLeftInEnglish({stage:Number(stage)})).map(([stage,name])=>[`${stage}. ${name}`,line(sharedBatches(batches).filter(batch=>batch.stage===Number(stage)))])),total:line(counted)});
    const left=batches.filter(batch=>isLeftInEnglish(batch)&&!/^names-/.test(batch.id));
    console.log(`Not counted, left in English by decision: ${left.length} batches, ${strings(left)} strings (${Object.entries(STAGES).filter(([stage])=>isLeftInEnglish({stage:Number(stage)})).map(([stage,name])=>`${stage}. ${name}`).join('; ')}).`);
  }
}
