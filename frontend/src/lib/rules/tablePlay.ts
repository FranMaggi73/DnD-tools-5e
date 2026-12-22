import type {CharacterOption,CharacterBuild} from './characterBuilder';
import type {Character} from '$lib/types';
import type {LifeState} from './2024';
import {tableAtLevel} from './characterBuilder';
export type Recovery='short'|'long'|'manual';
export interface ResourcePool {id:string;name:string;current:number;max:number;recovery:Recovery}
export interface ActivityEntry {id:string;campaignId:string;actorId:string;actorName:string;message:string;visibility:'public'|'dm';createdAt:string}
// `actorName` lo escribe el cliente; `actorId` lo verifican las reglas de Firestore.
// La identidad visible se resuelve siempre desde `actorId`.
export function activityAuthor(entry:Pick<ActivityEntry,'actorId'|'actorName'>,members:{userId:string;userName:string;role:string}[]):string {
 const member=members.find(m=>m.userId===entry.actorId);
 if(!member)return `${entry.actorName} (ya no está en la campaña)`;
 return member.role==='dm'?`${member.userName} (DM)`:member.userName;
}
/** Lo que se nota a simple vista, sin números. Los encuentros viejos no lo tienen hasta que el DM los abre. */
export type PublicState='healthy'|'hurt'|'bloodied'|'down'|'unconscious'|'stable'|'dead';
export const STATE_LABELS:Record<PublicState,string>={healthy:'Ileso',hurt:'Herido',bloodied:'Malherido',down:'Caído',unconscious:'Inconsciente',stable:'Estable',dead:'Muerto'};
export function publicState(f:{type?:string;characterId?:string;currentHp:number;maxHp:number;rules?:{lifeState?:string}}):PublicState {
 const life=f.rules?.lifeState||(f.currentHp>0?'alive':'unconscious');
 // De un enemigo en el piso, el grupo no sabe si está muerto o inconsciente.
 if(life!=='alive')return f.characterId?life as PublicState:'down';
 return f.currentHp>=f.maxHp?'healthy':f.currentHp*2<=f.maxHp?'bloodied':'hurt';
}
/** Lo que ve un compañero de mesa; la ficha completa es del jugador y del DM. */
export interface PublicCharacter {id:string;campaignId:string;userId:string;name:string;class:string;level:number;maxHp:number;currentHp:number;temporaryHp:number;armorClass:number;conditions:string[];lifeState:LifeState;exhaustion:number}
export function publicCharacter(c:Pick<Character,'id'|'campaignId'|'userId'|'name'|'class'|'level'|'maxHp'|'currentHp'|'temporaryHp'|'armorClass'|'conditions'|'rules'>):PublicCharacter {
 return {id:c.id,campaignId:c.campaignId,userId:c.userId,name:c.name,class:c.class,level:c.level,maxHp:c.maxHp,currentHp:c.currentHp,temporaryHp:c.temporaryHp||0,armorClass:c.armorClass,conditions:c.conditions||[],lifeState:c.rules.lifeState,exhaustion:c.rules.exhaustion};
}

/** De mayor a menor iniciativa. Los empates van por nombre, así un grupo de criaturas iguales queda junto y en orden. */
export const byInitiative=(a:{initiative:number;name:string;id:string},b:{initiative:number;name:string;id:string})=>b.initiative-a.initiative||a.name.localeCompare(b.name,'es',{numeric:true})||a.id.localeCompare(b.id);
export interface TurnFighter {id:string;name:string;hidden?:boolean;rules?:{lifeState?:string}}
const takesTurn=(f:TurnFighter)=>f.rules?.lifeState!=='dead';
/** El próximo que puede actuar: a los muertos no les toca. */
export function stepTurn(fighters:TurnFighter[],index:number,round:number):{index:number;round:number} {
 const n=fighters.length;
 for(let i=1;i<=n;i++)if(takesTurn(fighters[(index+i)%n]))return {index:(index+i)%n,round:round+(index+i>=n?1:0)};
 return {index:n?(index+1)%n:0,round:round+(index+1>=n?1:0)};
}
/**
 * El turno que ven los jugadores. Mientras actúa una criatura oculta sigue a la vista el último turno
 * visible: si no, la pausa delataría que hay alguien escondido.
 */
export function publicTurn(fighters:TurnFighter[],index:number,round:number):{id:string;name:string;round:number} {
 const n=fighters.length;
 for(let i=0;i<n;i++){
  const at=index-i,f=fighters[(at+n)%n],shown=at<0?round-1:round;
  if(shown<1)break;
  if(!f.hidden&&(i===0||takesTurn(f)))return {id:f.id,name:f.name,round:shown};
 }
 return {id:'',name:'',round:Math.max(1,round)};
}

export interface PublicCombatant {id:string;encounterId:string;name:string;initiative:number;characterId:string;type:string;conditions:string[];currentHp:number|null;maxHp:number|null;armorClass:number|null;state?:PublicState}
export interface CreatureSpec {name:string;initiative:number;initiativeBonus:number;maxHp:number;armorClass:number;monsterSlug:string;creatureSource:string;hidden:boolean;hideStats:boolean;notes:string}
const integer=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
export function resourcePools(raw:unknown):ResourcePool[] {
 let v:any=raw;if(typeof raw==='string'){try{v=JSON.parse(raw);}catch{return [];}}
 if(!Array.isArray(v))return [];
 const ids=new Set();return v.slice(0,40).filter(p=>p&&typeof p.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(p.id)&&!ids.has(p.id)&&ids.add(p.id)&&typeof p.name==='string'&&p.name.trim().length>0&&p.name.length<=100&&integer(p.max,0,9999)&&integer(p.current,0,p.max)&&['short','long','manual'].includes(p.recovery)).map(p=>({id:p.id,name:p.name.trim(),max:p.max,current:p.current,recovery:p.recovery}));
}
export function encodePools(pools:ResourcePool[]) {const normalized=resourcePools(pools);if(normalized.length!==pools.length)throw Error('Revisá nombres, cantidades y recuperación de los recursos.');return JSON.stringify(normalized);}
export function recoverPools(pools:ResourcePool[],kind:'short'|'long') {return pools.map(p=>({...p,current:p.recovery===kind||(kind==='long'&&p.recovery==='short')?p.max:p.current}));}
export function resourceSuggestions(build:CharacterBuild,option:CharacterOption|null,level:number):Omit<ResourcePool,'id'>[] {
 const result:Omit<ResourcePool,'id'>[]=[];
 build.slots.forEach((max,i)=>{if(max)result.push({name:`Espacios nivel ${i+1}`,max,current:max,recovery:'long'});});
 if(build.pactSlots)result.push({name:`Pacto · nivel ${build.pactLevel}`,max:build.pactSlots,current:build.pactSlots,recovery:'short'});
 if(option)for(const cell of tableAtLevel(option,level)){if(!/^(Rages|Second Wind|Bardic Inspiration|Focus Points|Discipline Points|Sorcery Points|Channel Divinity|Wild Shape|Action Surge)$/i.test(cell.name))continue;const max=Number(cell.value);if(integer(max,1,9999))result.push({name:cell.name,max,current:max,recovery:'manual'});}
 return result;
}
export function creatureSpec(value:any):CreatureSpec {
 if(!value||typeof value.name!=='string'||!value.name.trim()||value.name.length>100||!integer(value.initiative,-100,100)||!integer(value.maxHp,1,9999)||!integer(value.armorClass,1,99))throw Error('La plantilla contiene una criatura inválida.');
 return {name:value.name.trim(),initiative:value.initiative,initiativeBonus:integer(value.initiativeBonus,-30,30)?value.initiativeBonus:0,maxHp:value.maxHp,armorClass:value.armorClass,monsterSlug:typeof value.monsterSlug==='string'?value.monsterSlug.slice(0,200):'',creatureSource:typeof value.creatureSource==='string'?value.creatureSource.slice(0,100):'',hidden:value.hidden===true,hideStats:value.hideStats===true,notes:typeof value.notes==='string'?value.notes.slice(0,4000):''};
}
/** Las plantillas guardadas antes de `showStats` se abren con la vida y la CA reservadas: el DM puede mostrarlas. */
export const templateSpec=(value:any)=>({...creatureSpec(value),hideStats:value?.showStats!==true});
export function templateCreatures(raw:unknown):CreatureSpec[] {let rows:any=raw;if(typeof raw==='string'){try{rows=JSON.parse(raw);}catch{throw Error('La plantilla no es válida.');}}if(!Array.isArray(rows)||!rows.length||rows.length>50)throw Error('La plantilla debe tener entre 1 y 50 criaturas.');return rows.map(templateSpec);}
export function publicCombatant(f:any):PublicCombatant {const hiddenStats=f.hideStats===true;return {id:f.id,encounterId:f.encounterId,name:f.name,initiative:f.initiative,characterId:f.characterId||'',type:f.type,conditions:f.conditions||[],currentHp:hiddenStats?null:f.currentHp,maxHp:hiddenStats?null:f.maxHp,armorClass:hiddenStats?null:f.armorClass,state:publicState(f)};}
