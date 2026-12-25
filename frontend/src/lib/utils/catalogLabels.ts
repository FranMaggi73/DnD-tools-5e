import {m} from '$lib/i18n';
import {catalogName} from '$lib/api/catalogText';
import {skillLabel} from '$lib/utils/sheetLabels';
import type {AbilityKey} from '$lib/types';
import type {CharacterOption} from '$lib/rules/characterBuilder';
export const statusLabel=(value='')=>({official:m.catalog.official,playtest:m.catalog.playtest,homebrew:m.catalog.homebrew,'third-party':m.catalog.thirdParty} as Record<string,string>)[value]||m.catalog.unclassified;
const ability=(key:string)=>m.rules.abilities[abilityKey[key] as AbilityKey];
export const abilityKey:Record<string,string>={str:'strength',dex:'dexterity',con:'constitution',int:'intelligence',wis:'wisdom',cha:'charisma'};
export function fixedChoices(values:any[]=[]):string[] {
 // Only a single alternative grants fixed training. Multiple alternatives require a user choice.
 return values.length===1?Object.entries(values[0]||{}).filter(([,v])=>v===true).map(([key])=>key):[];
}
/** «thieves' tools» y «alert|xphb», como los nombra el catálogo: «Thieves' Tools» y «Alert». */
const title=(key:string)=>key.split('|')[0].replace(/(^|[\s(])([a-z])/g,(_,before,letter)=>before+letter.toUpperCase()).replace(/ (Of|The|And) /g,word=>word.toLowerCase());
function label(kind:string,key:string):string {
 const {open,languageNames}=m.rules.traits;const name=title(key);
 return (open as Record<string,string>)[key]||ability(key)||(kind==='languages'?(languageNames as Record<string,string>)[name]:kind==='skills'?skillLabel(name):kind==='tools'?catalogName('items',name):catalogName('options',name))||name;
}
function choices(values:any[]=[],kind='') {const text=m.rules.traits;return values.map(value=>Object.entries(value||{}).filter(([key])=>key!=='hidden').map(([key,v]:[string,any])=>{
 if(key==='choose'){const from=v.from||v.weighted?.from||[];const amount=v.weighted?.weights?.join('/')||v.amount||v.count||1;return text.choose(String(amount),from.map((n:string)=>label(kind,n)).join(m.rules.items.separator));}
 return v===true?label(kind,key):typeof v!=='number'?'':abilityKey[key]?`${ability(key)} ${v>0?'+':''}${v}`:v===1?label(kind,key):`${label(kind,key)} ×${v}`;
 }).filter(Boolean).join('; ')).filter(Boolean).join(text.or);}
export function mechanicalLines(option:CharacterOption):string[] {
 const data=option.mechanics;if(!data)return [];const text=m.rules.traits;
 const lines:string[]=[];
 if(data.speed){const feet=typeof data.speed==='number'?data.speed:data.speed.walk;lines.push(feet?text.speed(String(feet)):text.speedVaries);}
 if(data.size?.length)lines.push(text.size(data.size.map((v:string)=>(text.sizes as Record<string,string>)[v]||v).join(' / ')));
 for(const key of ['ability','skills','tools','languages','feats'] as const)if(data[key]?.length){const found=choices(data[key],key);if(found)lines.push(text[key](found));}
 for(const requirement of data.prerequisite||[]){if(requirement.level)lines.push(text.needsLevel(typeof requirement.level==='number'?requirement.level:requirement.level.level));if(requirement.ability)lines.push(text.needs(choices(requirement.ability)));if(requirement.spellcasting||requirement.spellcasting2020)lines.push(text.needsSpellcasting);}
 return lines;
}
