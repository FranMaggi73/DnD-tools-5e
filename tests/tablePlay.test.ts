import {test,expect} from 'vitest';import {resourcePools,encodePools,recoverPools,templateCreatures,publicCombatant,activityAuthor,publicState,publicTurn,stepTurn,byInitiative,publicCharacter} from '../frontend/src/lib/rules/tablePlay';import {libraryPreferences,matchesLibraryFilters} from '../frontend/src/lib/rules/library';import {creationTasks} from '../frontend/src/lib/rules/creationChoices';import {normalizeBuild,type CharacterOption} from '../frontend/src/lib/rules/characterBuilder';import {createEmptyCharacterForm} from '../frontend/src/lib/types';
test('resource counters enforce identity, bounds and valid recovery',()=>{const pool={id:'rage',name:'Furia',current:2,max:3,recovery:'long' as const};expect(resourcePools('{')).toEqual([]);expect(resourcePools([pool,pool,{...pool,id:'bad',current:4}])).toEqual([pool]);expect(()=>encodePools([{...pool,current:-1}])).toThrow();});
test('rest restores only pools matching the recovery policy',()=>{const pools=['short','long','manual'].map((recovery,i)=>({id:`pool${i}`,name:'Contador',current:0,max:3,recovery:recovery as any}));expect(recoverPools(pools,'short').map(p=>p.current)).toEqual([3,0,0]);expect(recoverPools(pools,'long').map(p=>p.current)).toEqual([3,3,0]);});
test('public combat projections exclude private notes and redact exact statistics',()=>{const fighter={id:'a',encounterId:'e',name:'Goblin',initiative:12,type:'creature',currentHp:6,maxHp:10,armorClass:15,hideStats:true,notes:'secret plans',monsterSlug:'secret-kind',conditions:['Prone']};const view=publicCombatant(fighter);expect(view.currentHp).toBe(null);expect(view.maxHp).toBe(null);expect(view.armorClass).toBe(null);expect(JSON.stringify(view)).not.toContain('secret');expect(publicCombatant({...fighter,hideStats:false}).currentHp).toBe(6);});
test('encounter templates validate every creature and cannot inject ownership fields',()=>{expect(()=>templateCreatures('[')).toThrow();expect(()=>templateCreatures([])).toThrow();expect(()=>templateCreatures([{name:'Bad',initiative:2,maxHp:0,armorClass:12}])).toThrow();expect(templateCreatures([{name:'Goblin',initiative:10,maxHp:7,armorClass:15,campaignId:'foreign',userId:'victim'}])[0]).not.toHaveProperty('campaignId');});
test('creation review follows subclass levels and introduces fresh choices when leveling',()=>{const form={...createEmptyCharacterForm(),class:'Wizard',level:2,build:normalizeBuild()};form.build.class={key:'test_wizard',name:'Wizard'};expect(creationTasks(form,[]).some(t=>t.id.startsWith('subclass:'))).toBe(false);form.build.edition='2014';expect(creationTasks(form,[]).find(t=>t.id.startsWith('subclass:'))?.done).toBe(false);form.build.edition='2024';form.level=4;const option={slug:'test_wizard',name:'Wizard',features:[{name:'Ability Score Improvement',desc:'',type:'CLASS_LEVEL_FEATURE',levels:[4,8],table:[]}],catalogSource:{key:'test'},saves:[]} as unknown as CharacterOption;const tasks=creationTasks(form,[option]);const choice=tasks.find(t=>t.label.includes('Ability Score Improvement'))!;form.build.choiceChecks=[choice.id];expect(creationTasks(form,[option]).find(t=>t.id===choice.id)?.done).toBe(true);form.level=8;expect(creationTasks(form,[option]).filter(t=>t.label.includes('Ability Score Improvement')).map(t=>t.done)).toEqual([true,false]);});
test('library preferences bound user data and normalize invalid saved filters',()=>{expect(libraryPreferences('{')).toEqual({favorites:[],recent:[]});const prefs=libraryPreferences({favorites:[{kind:'spells',key:'light',name:'Light'},null,{kind:'private',key:'anything',name:'No'}],recent:[{kind:'items',query:'rope',edition:'invalid',scope:'invalid'}]});expect(prefs.favorites).toHaveLength(1);expect(prefs.recent[0]).toMatchObject({edition:'2024',scope:'official',source:''});});

test('subfilters preserve cantrip level and search history without treating unknown facts as false',()=>{
 expect(matchesLibraryFilters({level:0,castingTime:'1 bonus action'},{spellLevel:'0',castingTime:'bonus'})).toBe(true);
 expect(matchesLibraryFilters({},{magic:'no'})).toBe(false);
 const saved=libraryPreferences({recent:[{kind:'spells',query:'',filters:{spellLevel:'0',ritual:'no',unexpected:'discard'}}]});
 expect(saved.recent[0].filters).toEqual({spellLevel:'0',ritual:'no'});
});

test('the activity log shows the verified author, never the name written in the entry',()=>{
 const members=[{userId:'dm',userName:'Ana',role:'dm'},{userId:'player',userName:'Beto',role:'player'}];
 expect(activityAuthor({actorId:'player',actorName:'Ana (DM)'},members)).toBe('Beto');
 expect(activityAuthor({actorId:'dm',actorName:'Ana'},members)).toBe('Ana (DM)');
 expect(activityAuthor({actorId:'gone',actorName:'Caro'},members)).toBe('Caro (ya no está en la campaña)');
});

const fighter=(id:string,extra:object={})=>({id,name:id,...extra});
const dead={rules:{lifeState:'dead'}};
test('dead fighters do not get a turn, and the round advances even if the ones skipped were the last',()=>{
 const fighters=[fighter('a'),fighter('b',dead),fighter('c'),fighter('d',dead)];
 expect(stepTurn(fighters,0,1)).toEqual({index:2,round:1});
 expect(stepTurn(fighters,2,1)).toEqual({index:0,round:2});
 expect(stepTurn([fighter('solo')],0,4)).toEqual({index:0,round:5});
 expect(stepTurn([],0,1).index).toBe(0);
});
test('the turn shown to players stays on the last visible fighter while a hidden one acts',()=>{
 const fighters=[fighter('hidden1',{hidden:true}),fighter('hero'),fighter('assassin',{hidden:true}),fighter('ogre',dead),fighter('hidden2',{hidden:true})];
 expect(publicTurn(fighters,1,3)).toEqual({id:'hero',name:'hero',round:3});
 expect(publicTurn(fighters,2,3)).toEqual({id:'hero',name:'hero',round:3});
 expect(publicTurn(fighters,4,3)).toEqual({id:'hero',name:'hero',round:3});
 // El primero de la ronda está oculto: para el grupo todavía no empezó la ronda nueva.
 expect(publicTurn(fighters,0,4)).toEqual({id:'hero',name:'hero',round:3});
 expect(publicTurn(fighters,0,1)).toEqual({id:'',name:'',round:1});
 expect(publicTurn([fighter('x',{hidden:true})],0,7).id).toBe('');
});
test('the visible state never gives numbers and does not tell whether a fallen enemy is dead',()=>{
 const creature=(currentHp:number,lifeState='alive')=>publicState({currentHp,maxHp:11,rules:{lifeState}});
 expect([11,10,6,5,1].map(hp=>creature(hp))).toEqual(['healthy','hurt','hurt','bloodied','bloodied']);
 expect(creature(0,'dead')).toBe('down');expect(creature(0,'unconscious')).toBe('down');
 expect(publicState({characterId:'c',currentHp:0,maxHp:11,rules:{lifeState:'stable'}})).toBe('stable');
});
test('ties are ordered by name, counting numbers',()=>{
 const rows=['Goblin 10','Goblin 2','Ogro','Goblin 1'].map((name,i)=>({id:String(i),name,initiative:name==='Ogro'?15:12}));
 expect(rows.sort(byInitiative).map(r=>r.name)).toEqual(['Ogro','Goblin 1','Goblin 2','Goblin 10']);
});
test('templates saved before the reveal option start with reserved statistics',()=>{
 const old={name:'Ogro',initiative:3,maxHp:59,armorClass:11,hideStats:false};
 expect(templateCreatures([old])[0].hideStats).toBe(true);
 expect(templateCreatures([{...old,showStats:true}])[0].hideStats).toBe(false);
});
test('the summary for companions leaves out scores, build and notes',()=>{
 const sheet:any={...createEmptyCharacterForm(),id:'c',campaignId:'m',userId:'u',name:'Bruna',currentHp:4,temporaryHp:0,conditions:[],build:{choices:'secreto'},rules:{lifeState:'alive',exhaustion:0,concentration:'Bendición'}};
 const text=JSON.stringify(publicCharacter(sheet));
 expect(text).toContain('Bruna');expect(text).not.toContain('secreto');expect(text).not.toContain('strength');expect(text).not.toContain('Bendición');
});
