// Run with: node --test scripts/catalog/i18n/checks.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkText,cleanReferences,reviewText,rollsIn} from './checks.mjs';
import {FIELDS,loadCatalog,readFields,unitId} from './fields.mjs';
import {canPrepare,canTranslate} from './allowlist.mjs';
import {isLeftInEnglish,planBatches} from './plan.mjs';
import {batchState,countedBatches,memoryFile,planPackages,reportFile,sharedBatches} from './packages.mjs';
import {loadPhrases,phrasePattern} from './phrases.mjs';
import {loadMemory} from './memory.mjs';
const EN='Melee Attack Roll: +7, reach 5 ft. 14 (2d8 + 5) Slashing damage. **Dexterity Saving Throw**: DC 15.';
const ES='Ataque cuerpo a cuerpo: +7, alcance 5 pies. 14 (2d8 + 5) de daño cortante. **Tirada de salvación de Destreza**: CD 15.';
const fails=(text,name,source=EN,lang='es',field)=>assert.ok(checkText(source,text,lang,field).some(error=>error.startsWith(name)),`${name} not reported: ${checkText(source,text,lang,field)}`);
test('a faithful translation passes',()=>assert.deepEqual(checkText(EN,ES,'es'),[]));
test('each kind of damage to the rules is reported',()=>{
  fails(ES.replace('14 (','15 ('),'numbers');
  fails(ES.replace('2d8','2d6'),'dice');
  fails(ES.replace('CD 15','15'),'DC');
  fails(ES.replace('5 pies','5 metros'),'distance');
  fails(ES.replace('5 pies','1,5 m'),'distance');
  fails(ES.replace('+7','7'),'rolls');
  fails(ES.replace('Ataque cuerpo a cuerpo: +7','Cuerpo a cuerpo, +7'),'rolls');
  fails(ES.replaceAll('**',''),'markup');
  fails('','missing');
  fails(EN,'language');
});
test('swapping a DC with another number is caught even if the numbers are the same',()=>fails('Ataque cuerpo a cuerpo: +7, alcance 15 pies. 14 (2d8 + 5) de daño cortante. **Tirada**: CD 5.','DC'));
test('paragraphs, tables and spell components',()=>{
  fails('Uno. Dos.','markup','One.\n\nTwo.');
  fails('|a|b','markup','|a|b|');
  fails('V (una pluma)','components','V, S (a feather)','es','components');
});
test('Portuguese and Chinese attacks can be rolled',()=>{
  assert.deepEqual(checkText('Ranged Weapon Attack: +4 to hit, range 80/320 ft.','Ataque com arma à distância: +4 para acertar, alcance 80/320 pés.','pt-BR'),[]);
  assert.deepEqual(rollsIn('近战攻击检定：+7，触及5尺。14（2d8 + 5）点挥砍伤害。'),['attack 1d20+7','dice 2d8+5']);
  assert.deepEqual(rollsIn('你的AC获得+5加值'),[]);
});
test('number formats and difficulty in the middle of the sentence',()=>{
  assert.deepEqual(checkText('It weighs 1,000 pounds.','Pesa 1.000 libras.','es'),[]);
  assert.deepEqual(checkText('It weighs 0.5 pounds.','Pesa 0,5 libras.','es'),[]);
  assert.deepEqual(checkText('A 60-foot Cone and 64 cubic feet.','Un cono de 60 pies y 64 pies cúbicos.','es'),[]);
});
test('5etools residue is dropped, not translated',()=>{
  assert.equal(cleanReferences('it has Cover|XPHB|Total Cover'),'it has Total Cover');
  assert.equal(cleanReferences('a 20-foot-radius Sphere [Area of Effect]|XPHB|Sphere centered'),'a 20-foot-radius Sphere centered');
  fails('tiene Cover|XPHB|cobertura completa','reference','it has Cover|XPHB|Total Cover');
});
test('changed English text gets another id; names depend on the context',()=>{
  assert.notEqual(unitId('spells','desc','A'),unitId('spells','desc','B'));
  assert.equal(unitId('spells','desc','A'),unitId('items','desc','A'));
  assert.notEqual(unitId('spells','name','Shield'),unitId('items','name','Shield'));
});
test('a distance with a plus sign, a capital D20 and a mixed attack are read in every language',()=>{
  assert.deepEqual(checkText('moved 30+ feet','se movió 30 pies o más','es'),[]);
  assert.deepEqual(checkText('subtracts it from the D20 Test','lo resta de la prueba con d20','es'),[]);
  assert.deepEqual(checkText('Melee or Ranged Attack Roll: +9, reach 5 ft.','Ataque cuerpo a cuerpo o a distancia: +9, alcance 5 pies.','es'),[]);
});
test('a number written as a word that goes missing is pointed out',()=>{
  const glossary={abilities:[],damage:[]};
  assert.equal(reviewText('makes three attacks','realiza dos ataques','es',glossary).length,1);
  assert.equal(reviewText('makes three attacks','发动三次攻击','zh-Hans',glossary).length,0);
});
test('only the sources that are ready can be published, minus their excluded records',()=>{
  const from=(key,slug='x')=>({slug,catalogSource:{key}});
  assert.equal(canTranslate(from('srd-2024')),true);
  assert.equal(canTranslate(from('tob')),false);
  assert.equal(canPrepare(from('tob')),true);
  assert.equal(canPrepare(from('book-phb')),false);
});
test('no string is in two batches and names come before the texts of their stage',async()=>{
  const batches=planBatches((await loadCatalog()).kinds);const ids=batches.flatMap(batch=>batch.units.map(unit=>unit.id));
  assert.equal(new Set(ids).size,ids.length);
  for(const batch of batches) if(!batch.id.startsWith('names-')&&batch.id!=='srd-2024-monsters-01') assert.ok(batch.units.every(unit=>!/(^|\.)name$/.test(unit.path)),batch.id);
});

test('form limits are translatable, structured usage limits are not',()=>{
  const record={name:'X',actions:[{name:'Bite',desc:'Text.',limited_to_form:'Bear or Hybrid Form Only',usage_limits:{type:'PER_DAY',param:3},legendary_action_cost:2}]};
  const paths=[...readFields(record,FIELDS.monsters)].map(([path])=>path);
  assert.ok(paths.includes('actions.0.limited_to_form'));
  assert.ok(!paths.some(path=>/usage_limits|legendary_action_cost/.test(path)));
});
test('packages share out every pending batch once, whole and in one family',async()=>{
  const {kinds}=await loadCatalog();const batches=planBatches(kinds),packages=planPackages(batches);
  const files=packages.flatMap(({id,batches})=>[reportFile(id),...batches.map(batch=>memoryFile('es',batch.id))]);
  assert.equal(new Set(files).size,files.length,'two packages write the same file');
  assert.deepEqual(packages.flatMap(({batches})=>batches.map(({id})=>id)).sort(),sharedBatches(batches).map(({id})=>id).sort());
  for(const {id,stage,batches} of packages) assert.ok(batches.length<=5&&batches.every(batch=>batch.stage===stage&&batch.group.split('-')[0]===id.split('-')[0]),id);
});
test('Kobold Press is not shared out nor counted as pending, and its names are not translated in the repository',async()=>{
  const [{kinds},{langs}]=await Promise.all([loadCatalog(),loadMemory()]);const batches=planBatches(kinds);
  const kobold=batches.filter(isLeftInEnglish);
  assert.ok(kobold.length&&kobold.every(batch=>/^(names-3|tob|ccdx|vom|toh|deepm)/.test(batch.id)));
  assert.ok(countedBatches(batches).every(batch=>!kobold.includes(batch)));
  assert.ok(planPackages(batches).every(({batches})=>!batches.some(isLeftInEnglish)));
  for(const lang of ['es','pt-BR','zh-Hans']) for(const batch of kobold) assert.equal(batchState(batch,langs[lang]),batch.id.startsWith('names-')?'pending':'in English',`${lang} ${batch.id}`);
});
test('fixed phrases keep their numbers in every language and find their sentence',async()=>{
  const marks=text=>[...new Set(text.match(/[$%&]\d|~/g)??[])].sort().join();
  const phrases=await loadPhrases();assert.equal(new Set(phrases.map(({en})=>en)).size,phrases.length);
  for(const row of phrases) for(const lang of ['es','pt-BR','zh-Hans']) assert.equal(marks(row[lang]),marks(row.en),`${lang}: ${row.en}`);
  assert.match("The dire wolf's weapon attacks are magical.",phrasePattern('@dN weapon attacks are magical.'));
  assert.match('The hydra makes two melee attacks.',phrasePattern('@^N makes two melee attacks.'));
  assert.match('Hit: 14 (2d8 + 5) slashing damage plus 3 (1d6) fire damage.',phrasePattern('Hit: $1 ($2 + $3) %1 plus $4 ($5) %2.'));
});
test('a broken character in the source is not read as a number',()=>assert.deepEqual(checkText("Væ00e6ttir's Greataxe",'Hacha a dos manos de los vættir','es','name'),[]));
test('the two known misprints of the source are read as distances, any other stays an error',()=>{
  const source='The dragon exhales paralyzing gas in a 90- foot cone.';
  assert.deepEqual(checkText(source,'El dragón exhala gas paralizante en un cono de 90 pies.','es','desc'),[]);
  assert.equal(checkText(source,'El dragón exhala gas paralizante en un cono de 60 pies.','es','desc').length>0,true);
  assert.deepEqual(checkText('Each creature of its choice in a 10 -foot radius must make a save.','Cada criatura de su elección en un radio de 10 pies debe hacer una tirada.','es','desc'),[]);
  assert.equal(checkText('A 60- foot cone of fire.','Un cono de fuego de 60 pies.','es','desc').length,1);
});
test('the two attacks printed with «5. ft.» are read as 5 feet, any other distance or attack stays an error',()=>{
  for(const [source,bonus] of [['_Melee Weapon Attack:_+7 to hit, reach 5. ft., one target.','+7'],['_Melee Weapon Attack:_ +6 to hit, reach 5. ft., one target.','+6']]) {
    assert.deepEqual(checkText(source,`_Ataque con arma cuerpo a cuerpo:_ ${bonus} a impactar, alcance 5 pies, un objetivo.`,'es','desc'),[]);
    assert.equal(checkText(source,`_Ataque con arma cuerpo a cuerpo:_ ${bonus} a impactar, alcance 10 pies, un objetivo.`,'es','desc').some(error=>error.startsWith('distance')),true);
  }
  assert.equal(checkText('_Melee Weapon Attack:_ +8 to hit, reach 5. ft., one target.','_Ataque con arma cuerpo a cuerpo:_ +8 a impactar, alcance 5 pies, un objetivo.','es','desc').some(error=>error.startsWith('distance')),true);
});
