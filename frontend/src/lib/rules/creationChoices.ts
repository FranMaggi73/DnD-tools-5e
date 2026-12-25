import {m} from '$lib/i18n';import {translateSkills} from '$lib/utils/sheetLabels';import type {CharacterForm} from '$lib/types';import {normalizeBuild,featuresAtLevel,tableAtLevel,classSkillChoice,type CharacterOption} from './characterBuilder';
import {casters,classLevels,gainsLabel,multiclassNeeds} from './classes';
export interface CreationTask {id:string;label:string;detail:string;done:boolean;manual:boolean}
const idFor=(text:string)=>{let value=2166136261;for(let i=0;i<text.length;i++)value=Math.imul(value^text.charCodeAt(i),16777619);return `choice_${(value>>>0).toString(36)}`;};
/** Cómo se muestra lo que tiene nombre del catálogo. Las reglas y los identificadores usan siempre el inglés. */
export interface ShownNames {className:(name:string)=>string;option:(option:CharacterOption)=>string;feature:(option:CharacterOption,name:string)=>string}
const ENGLISH:ShownNames={className:name=>name,option:option=>option.name,feature:(_,name)=>name};
export function creationTasks(form:CharacterForm,options:CharacterOption[],shown=ENGLISH):CreationTask[] {
 const text=m.builder.review;const build=normalizeBuild(form.build);const tasks:CreationTask[]=[];
 function task(id:string,label:string,detail:string,done:boolean,manual=false){tasks.push({id,label,detail,done:manual?build.choiceChecks.includes(id):done,manual});}
 task('class',text.class,text.classDetail,!!form.class.trim());
 task('species',text.species,text.speciesDetail,!!build.species.name.trim());
 task('background',text.background,text.backgroundDetail,!!build.background.name.trim());
 const levels=classLevels(form);const several=levels.length>1;const casting=casters(form);
 for(const need of multiclassNeeds(levels,form.abilityScores))task(`needs:${need.name}`,text.needs(shown.className(need.name)),text.needsDetail(need.needs),need.met);
 const oldLevel:Record<string,number>={artificer:3,barbarian:3,bard:3,cleric:1,druid:2,fighter:3,monk:3,paladin:3,ranger:3,rogue:3,sorcerer:1,warlock:1,wizard:2};
 levels.forEach((entry,index)=>{
 const option=options.find(v=>v.slug===entry.key);
 // Cada clase se revisa con su propio nivel: un personaje de nivel 5 puede no llegar a la subclase de ninguna.
 const subclassLevel=entry.edition==='2024'?3:oldLevel[entry.id];
 if(subclassLevel&&entry.level>=subclassLevel)task(`subclass:${entry.key||entry.name.toLowerCase()}`,several?text.subclassOf(shown.className(entry.name)):text.subclass,text.subclassDetail(subclassLevel),!!entry.subclass.name.trim());
 if(index&&entry.id&&entry.edition==='2024'&&gainsLabel(entry.id))task(`gains:${entry.key}`,text.gains(shown.className(entry.name)),text.gainsDetail(gainsLabel(entry.id)),false,true);
 if(!option)return;
 if(!index){const skills=classSkillChoice(option);if(skills.count)task(idFor(`${option.slug}:skills`),text.skills(skills.count),text.skillsDetail(translateSkills(skills.text),form.skills.filter(s=>s.proficient).length),false,true);}
  const own=build.spells.filter(s=>!several||(s.from?s.from===entry.key:casting[0]?.key===entry.key));const id=index?`:${entry.key}`:'';
  const table=tableAtLevel(option,entry.level);const cantrips=Number(table.find(v=>/^Cantrips( Known)?$/.test(v.name))?.value);const limit=Number(table.find(v=>v.name==='Prepared Spells')?.value);const prepared=own.filter(s=>s.level>0&&s.prepared).length;const known=own.filter(s=>s.level===0).length;
  if(cantrips>0)task(`cantrips${id}`,several?text.cantripsOf(shown.className(entry.name),known,cantrips):text.cantrips(known,cantrips),text.cantripsDetail,known>=cantrips);
  if(limit>0)task(`prepared${id}`,several?text.preparedOf(shown.className(entry.name),prepared,limit):text.prepared(prepared,limit),text.preparedDetail,prepared>=limit);
 });
 const levelOf=(slug:string)=>levels.find(entry=>[entry.key,entry.subclass.key].includes(slug))?.level||form.level;
 for(const source of options){const level=levelOf(source.slug);for(const feature of featuresAtLevel(source,level)){
  if(feature.table.length||!(/choose|choice|select|eleg[ií]/i.test(feature.desc)||/Weapon Mastery|Ability Score Improvement|Fighting Style|Eldritch Invocation|Replicate Magic Item|Draconic Ancestry|Elven Lineage|Gnomish Lineage|Fiendish Legacy/.test(feature.name)))continue;
  if(/Subclass|Specialist/.test(feature.name))continue;
  const gained=feature.levels.length?feature.levels.filter(n=>n<=level):[0];for(const at of gained)task(idFor(`${source.slug}:${feature.name}:${at}`),at?text.feature(shown.feature(source,feature.name),at):shown.feature(source,feature.name),text.featureDetail(shown.option(source)),false,true);
 }}
 if(build.background.name)task(idFor(`${build.background.key||build.background.name}:background-choice`),text.benefits,text.benefitsDetail,false,true);
 return tasks;
}
