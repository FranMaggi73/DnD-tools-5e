// Splits the work into independent batches. The plan depends only on the catalog and the allowlist, never on what is already translated.
import {catalogUnits} from './memory.mjs';
import {canPrepare} from './allowlist.mjs';
const LIMIT=60000; // English characters per batch.
/** Work order. A string shared by several sources belongs to the first one, so batches never overlap. */
export const STAGES={1:'SRD',2:'Other sources ready to publish',3:'Kobold Press: names only, not translated'};
/** Stages the owner decided not to translate. Their batches keep their ids, so the names already done stay in memory; they are never shared out nor counted as pending. */
export const LEFT_IN_ENGLISH=new Set([3]);
export const isLeftInEnglish=batch=>LEFT_IN_ENGLISH.has(batch.stage);
const GROUPS=[[1,'srd-2024',['srd-2024']],[1,'srd-2014',['srd-2014']],
  [2,'a5e',['a5e-ag','a5e-ddg','a5e-gpg']],[2,'a5e-mm',['a5e-mm']],[2,'stds',['spells-that-dont-suck']],[2,'bfrd',['bfrd']],
  [3,'tob-2023',['tob-2023']],[3,'tob',['tob']],[3,'tob2',['tob2']],[3,'tob3',['tob3']],[3,'ccdx',['ccdx']],[3,'vom',['vom']],[3,'toh',['toh']],[3,'deepm',['deepm']]];
const groupOf=new Map(GROUPS.flatMap(([, ,sources],at)=>sources.map(key=>[key,at])));
const allowed=record=>groupOf.has(record.catalogSource.key)&&canPrepare(record);
// Names are quoted inside other texts («two Bite attacks»), so each stage starts with short batches that hold only names.
// The pilot was translated before this rule and keeps its own.
const PILOT='srd-2024-monsters-01';
const isName=unit=>/(^|\.)name$/.test(unit.path);
export function planBatches(kinds) {
  const units=[...catalogUnits(kinds,allowed)].map(unit=>({...unit,at:groupOf.get(unit.record.catalogSource.key)})).sort((a,b)=>a.at-b.at);
  const seen=new Set(),lists=new Map(),names=new Map();
  for(const {id,kind,record,path,text,at} of units) {
    const group=`${GROUPS[at][1]}-${kind}`,owner=`${group} ${record.slug}`;
    if(isName({path})) {if(!names.has(owner)) names.set(owner,[]);names.get(owner).push({id,path,en:text});}
    if(seen.has(id)) continue;seen.add(id);
    if(!lists.has(group)) lists.set(group,{stage:GROUPS[at][0],units:[]});
    lists.get(group).units.push({id,slug:record.slug,record:record.name,path,en:text});
  }
  const batches=[];
  for(const [group,{stage,units}] of lists) {
    // Whole records stay together: a monster is easier to translate with all its actions in view.
    const records=new Map();for(const unit of units) {if(!records.has(unit.slug)) records.set(unit.slug,[]);records.get(unit.slug).push(unit);}
    let batch=null,number=0;
    for(const list of records.values()) {
      const chars=list.reduce((sum,unit)=>sum+unit.en.length,0);
      if(!batch||batch.chars+chars>LIMIT) {number++;batch={id:`${group}-${String(number).padStart(2,'0')}`,group,stage,records:0,chars:0,units:[]};batches.push(batch);}
      batch.records++;batch.chars+=chars;batch.units.push(...list);
    }
  }
  const first=[];
  for(const stage of Object.keys(STAGES).map(Number)) {
    let batch=null,number=0;
    for(const from of batches.filter(batch=>batch.stage===stage&&batch.id!==PILOT)) for(const unit of from.units.filter(isName)) {
      if(!batch||batch.chars+unit.en.length>LIMIT) {number++;batch={id:`names-${stage}-${String(number).padStart(2,'0')}`,group:`names-${stage}`,stage,records:0,chars:0,units:[]};first.push(batch);}
      batch.units.push({...unit,group:from.group});batch.chars+=unit.en.length;
    }
  }
  for(const batch of batches) {
    if(batch.id!==PILOT) batch.units=batch.units.filter(unit=>!isName(unit));
    batch.chars=batch.units.reduce((sum,unit)=>sum+unit.en.length,0);
    // Every name of the records in the batch, to read next to the texts that quote them.
    batch.names=new Map([...new Set(batch.units.map(unit=>unit.slug))].map(slug=>[slug,names.get(`${batch.group} ${slug}`)??[]]));
  }
  return [...first,...batches].filter(batch=>batch.units.length).sort((a,b)=>a.stage-b.stage);
}
export function findBatch(batches,id) {
  const batch=batches.find(batch=>batch.id===id);
  if(!batch) throw new Error(`Unknown batch: ${id}. Run batches.mjs to see the list.`);
  return batch;
}
