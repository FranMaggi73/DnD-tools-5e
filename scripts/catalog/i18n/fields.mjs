// Which catalog fields are prose to translate. Everything not listed here stays in English.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

export const LANGS=['es','pt-BR','zh-Hans'];
export const KINDS=['monsters','items','options','spells'];
export const staticRoot=fileURLToPath(new URL('../../../frontend/static/',import.meta.url));
const hash=text=>createHash('sha256').update(text).digest('hex').slice(0,16);
/** Names keep their context («Shield» is a spell, an item and a reaction); prose is shared wherever it repeats. */
export const scopeOf=(kind,path)=>path==='name'?`${kind}.name`:path.endsWith('.name')?`${kind}.entry`:'text';
/** Identity of an English source string. A changed source text gets a new id, so its old translation stops matching. */
export const unitId=(kind,path,text)=>hash(`${scopeOf(kind,path)}\n${text}`);

const ACTIONS=['special_abilities','actions','bonus_actions','reactions','legendary_actions'];
const actionPaths=ACTIONS.flatMap(list=>[[list,'*','name'],[list,'*','limited_to_form'],[list,'*','desc']]);
export const FIELDS={
  monsters:[['name'],['subtype'],['alignment'],['armor_desc'],['languages'],['senses'],['damage_vulnerabilities'],['damage_resistances'],['damage_immunities'],['condition_immunities'],...actionPaths],
  // catalogData.name and catalogData.description repeat name and desc: the client reuses these two.
  items:[['name'],['desc'],['attunement_detail']],
  options:[['name'],['desc'],['prerequisite'],['features','*','name'],['features','*','desc']],
  spells:[['name'],['desc'],['higherLevel'],['components'],['castingTime'],['range'],['duration']]
};
/** `usage_limits` and `legendary_action_cost` are numbers and codes: the interface writes that sentence in each language. */
/** Closed vocabularies: translated once in the interface dictionary, never per record. */
export const VOCABULARY={
  monsters:[['size'],['type']],
  items:[['type'],['category'],['rarity'],['catalogData','weaponData','weaponType'],['catalogData','weaponData','damageType'],['catalogData','armorData','armorType']],
  options:[['type'],['training','armor','*'],['training','weapons','*'],['training','tools','*']],
  spells:[['school']]
};
/** Class-table column headings such as «1» or «9th» are labels the app already builds itself. */
const NOT_TEXT=/^(?:\d+(?:st|nd|rd|th)?|[+−-]?\d+|—|-)$/;
export function* readFields(record,paths) {
  function* walk(value,path,done) {
    if(value==null) return;
    if(!path.length) {if(typeof value==='string'&&value.trim()&&!NOT_TEXT.test(value.trim())) yield [done.join('.'),value];return;}
    const [head,...rest]=path;
    if(head==='*') {if(Array.isArray(value)) for(let i=0;i<value.length;i++) yield* walk(value[i],rest,[...done,i]);}
    else yield* walk(value[head],rest,[...done,head]);
  }
  for(const path of paths) yield* walk(record,path,[]);
}
export async function loadCatalog(root=staticRoot) {
  const json=async path=>JSON.parse(await readFile(join(root,path),'utf8'));
  const manifest=await json('catalog/manifest.json');
  const kinds={};
  await Promise.all(KINDS.map(async kind=>{
    const index=await json(manifest[kind].index);
    const packs=await Promise.all(index.packs.map(json));
    kinds[kind]={index,packs,records:Object.assign({},...packs)};
  }));
  return {manifest,kinds};
}
