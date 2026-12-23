import {translateSkills} from '$lib/utils/sheetLabels';import type {CharacterForm} from '$lib/types';import {normalizeBuild,featuresAtLevel,tableAtLevel,classSkillChoice,type CharacterOption} from './characterBuilder';
import {casters,classLevels,gainsLabel,multiclassNeeds} from './classes';
export interface CreationTask {id:string;label:string;detail:string;done:boolean;manual:boolean}
const idFor=(text:string)=>{let value=2166136261;for(let i=0;i<text.length;i++)value=Math.imul(value^text.charCodeAt(i),16777619);return `choice_${(value>>>0).toString(36)}`;};
export function creationTasks(form:CharacterForm,options:CharacterOption[]):CreationTask[] {
 const build=normalizeBuild(form.build);const tasks:CreationTask[]=[];
 function task(id:string,label:string,detail:string,done:boolean,manual=false){tasks.push({id,label,detail,done:manual?build.choiceChecks.includes(id):done,manual});}
 task('class','Clase','Elegí una opción del catálogo o indicá una clase personalizada.',!!form.class.trim());
 task('species','Especie / raza','Elegí una especie o completá el nombre personalizado.',!!build.species.name.trim());
 task('background','Trasfondo','Elegí un trasfondo o completá el nombre personalizado.',!!build.background.name.trim());
 const levels=classLevels(form);const several=levels.length>1;const casting=casters(form);
 for(const need of multiclassNeeds(levels,form.abilityScores))task(`needs:${need.name}`,`Requisito para combinar ${need.name}`,`Hace falta 13 en ${need.needs}.`,need.met);
 const oldLevel:Record<string,number>={artificer:3,barbarian:3,bard:3,cleric:1,druid:2,fighter:3,monk:3,paladin:3,ranger:3,rogue:3,sorcerer:1,warlock:1,wizard:2};
 levels.forEach((entry,index)=>{
 const option=options.find(v=>v.slug===entry.key);const suffix=several?` de ${entry.name}`:'';
 // Cada clase se revisa con su propio nivel: un personaje de nivel 5 puede no llegar a la subclase de ninguna.
 const subclassLevel=entry.edition==='2024'?3:oldLevel[entry.id];
 if(subclassLevel&&entry.level>=subclassLevel)task(`subclass:${entry.key||entry.name.toLowerCase()}`,`Subclase${suffix}`,`Se elige desde nivel ${subclassLevel}; comprobá la revisión de la clase.`,!!entry.subclass.name.trim());
 if(index&&entry.id&&entry.edition==='2024'&&gainsLabel(entry.id))task(`gains:${entry.key}`,`Competencias por sumar ${entry.name}`,`${gainsLabel(entry.id)}.`,false,true);
 if(!option)return;
 if(!index){const skills=classSkillChoice(option);if(skills.count)task(idFor(`${option.slug}:skills`),`Elegir ${skills.count} habilidades de clase`,`${translateSkills(skills.text)}. Hay ${form.skills.filter(s=>s.proficient).length} habilidades competentes en total, contando todos los orígenes.`,false,true);}
  const own=build.spells.filter(s=>!several||(s.from?s.from===entry.key:casting[0]?.key===entry.key));const id=index?`:${entry.key}`:'';
  const table=tableAtLevel(option,entry.level);const cantrips=Number(table.find(v=>/^Cantrips( Known)?$/.test(v.name))?.value);const limit=Number(table.find(v=>v.name==='Prepared Spells')?.value);const prepared=own.filter(s=>s.level>0&&s.prepared).length;const known=own.filter(s=>s.level===0).length;
  if(cantrips>0)task(`cantrips${id}`,`Trucos${suffix} (${known}/${cantrips})`,'Revisá por separado los trucos concedidos por especie, trasfondo o dotes.',known>=cantrips);
  if(limit>0)task(`prepared${id}`,`Hechizos preparados${suffix} (${prepared}/${limit})`,'La tabla indica el máximo/base de clase; los rasgos pueden conceder excepciones.',prepared>=limit);
 });
 const levelOf=(slug:string)=>levels.find(entry=>[entry.key,entry.subclass.key].includes(slug))?.level||form.level;
 for(const source of options){const level=levelOf(source.slug);for(const feature of featuresAtLevel(source,level)){
  if(feature.table.length||!(/choose|choice|select|eleg[ií]/i.test(feature.desc)||/Weapon Mastery|Ability Score Improvement|Fighting Style|Eldritch Invocation|Replicate Magic Item|Draconic Ancestry|Elven Lineage|Gnomish Lineage|Fiendish Legacy/.test(feature.name)))continue;
  if(/Subclass|Specialist/.test(feature.name))continue;
  const gained=feature.levels.length?feature.levels.filter(n=>n<=level):[0];for(const at of gained)task(idFor(`${source.slug}:${feature.name}:${at}`),`${feature.name}${at?` · nivel ${at}`:''}`,`${source.name}: revisá la elección y registrá su resultado en la ficha, Rasgos, Hechizos o Inventario.`,false,true);
 }}
 if(build.background.name)task(idFor(`${build.background.key||build.background.name}:background-choice`),'Beneficios del trasfondo','Revisá competencias, dote, equipo y, en 2024, aumentos de características.',false,true);
 return tasks;
}
