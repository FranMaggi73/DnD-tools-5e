// Open5e V2's legacy full-caster tables contain a duplicate level-4 cell,
// with the value belonging to level 3. Never silently resolve duplicate rows.
export function correctKnownTables(options) {
 const corrected=[];
 for(const key of ['srd_bard','srd_cleric','srd_druid','srd_sorcerer','srd_wizard']) {
  const option=options.find(v=>v.slug===key);if(!option)continue;
  const feature=option.features.find(v=>v.type==='SPELL_SLOTS'&&v.name==='2nd');if(!feature)throw new Error(`Falta la tabla que se esperaba corregir: ${key}`);
  const cells=feature.table.filter(v=>[3,4].includes(v.level));
  const signature=cells.map(v=>`${v.level}:${v.column_value}`).sort().join(',');
  if(signature==='3:2,4:3')continue;
  if(signature!=='4:2,4:3')throw new Error(`La tabla de origen cambió: revisar corrección de ${key}`);
  feature.table=feature.table.filter(v=>![3,4].includes(v.level)).concat([{level:3,column_value:'2'},{level:4,column_value:'3'}]).sort((a,b)=>a.level-b.level);
  corrected.push({key,field:'Espacios de conjuro de nivel 2',before:cells,after:[{level:3,value:2},{level:4,value:3}],source:'https://www.dndbeyond.com/attachments/39j2li89/SRD5.1-CCBY4.0License.pdf'});
 }
 return corrected;
}

const SRD_2024='https://www.dndbeyond.com/srd';
const SRD_2014='https://www.dndbeyond.com/attachments/39j2li89/SRD5.1-CCBY4.0License.pdf';
// Datos de clase que Open5e publica distinto del SRD. En casi todos, el propio texto del rasgo dice el
// valor correcto. `from` es lo que se espera encontrar: si el origen cambia, la importación se detiene.
const FACTS=[
 {key:'srd-2024_fighter',saves:{from:['dexterity','strength'],to:['strength','constitution']}},
 {key:'srd-2024_monk',saves:{from:['dexterity','wisdom'],to:['strength','dexterity']}},
 {key:'srd-2024_bard',feature:'Expertise',levels:{from:[2],to:[2,9]}},
 {key:'srd-2024_bard',feature:'Bard Subclass',levels:{from:[],to:[3]}},
 {key:'srd-2024_monk',feature:'Deflect Attacks',levels:{from:[],to:[3]}},
 {key:'srd-2024_monk',feature:'Stunning Strike',levels:{from:[3,5],to:[5]}},
 {key:'srd-2024_sorcerer',feature:'Metamagic',levels:{from:[2,10],to:[2,10,17]}},
 {key:'srd-2024_sorcerer',feature:'Metamagic Options',levels:{from:[],to:[2]}},
 {key:'srd-2024_warlock',feature:'Eldritch Invocation Options',levels:{from:[],to:[1]}},
 {key:'srd-2024_draconic-sorcery',feature:'Dragon Companion',levels:{from:[19],to:[18]}},
 {key:'srd-2024_cleric',feature:'Cleric Subclasses',type:'CORE_TRAITS_TABLE',name:'Core Cleric Traits'},
 {key:'srd-2024_druid',feature:'Cantrips Known',column:true,name:'Wild Shape'},
 {key:'srd-2024_monk',feature:'Unarmoed Movement',name:'Unarmored Movement'},
 {key:'srd-2024_fighter',feature:'Studdied Attacks',name:'Studied Attacks'},
 {key:'srd-2024_warlock',feature:'Magic Cunning',name:'Magical Cunning'},
 {key:'srd_cleric',feature:'Ability Score Improvement',levels:{from:[4,8,16,19],to:[4,8,12,16,19]},source:SRD_2014},
 {key:'srd_druid',feature:'Timeless Body',levels:{from:[],to:[18]},source:SRD_2014},
];
const same=(a,b)=>a.length===b.length&&[...a].sort().join()===[...b].sort().join();
export function correctKnownFacts(options) {
 const corrected=[];
 for(const rule of FACTS) {
  const option=options.find(v=>v.slug===rule.key);if(!option)continue;
  const source=rule.source||SRD_2024;
  const change=(target,field,{from,to},label)=>{
   if(same(target[field],to))return;
   if(!same(target[field],from))throw new Error(`El dato de origen cambió: revisar ${label} de ${rule.key}`);
   corrected.push({key:rule.key,field:label,before:target[field],after:to,source});target[field]=[...to];
  };
  if(rule.saves){change(option,'saves',rule.saves,'Salvaciones');continue;}
  const matches=name=>option.features.filter(v=>v.name===name&&(!rule.type||v.type===rule.type)&&(!rule.column||v.table.length));
  const found=matches(rule.feature);
  if(!found.length){if(rule.name&&matches(rule.name).length)continue;throw new Error(`Falta el rasgo que se esperaba corregir: ${rule.key} ${rule.feature}`);}
  for(const feature of found) {
   if(rule.levels)change(feature,'levels',rule.levels,`Niveles de ${rule.feature}`);
   if(rule.name){corrected.push({key:rule.key,field:'Nombre del rasgo',before:rule.feature,after:rule.name,source});feature.name=rule.name;}
  }
 }
 return corrected;
}
