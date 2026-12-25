import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {canPrepareTranslation,canTranslate,legalData,translationSources} from '../scripts/catalog/legal.mjs';
import {retiredRecords,retireRecords} from '../scripts/catalog/retired.mjs';
import {libraryPreferences} from '../frontend/src/lib/rules/library';

const row=(slug:string,extra={})=>[slug,{slug,name:slug,...extra}] as const;
const data=()=>({
  monsters:new Map<string,any>([row('a_goblin'),row('a_rey')]),items:new Map<string,any>([row('legacy-weapons_musket'),row('srd-2024_musket')]),
  options:[{slug:'clase'}] as any[],spells:[{slug:'x_salva'},{slug:'x_luz'}] as any[],
  monsterAliases:{goblin:'a_goblin','rey-viejo':'a_rey'} as Record<string,string>,itemAliases:{'weapons:musket':'legacy-weapons_musket'} as Record<string,string>
});
const list=[{kind:'monsters',key:'a_rey'},{kind:'items',key:'legacy-weapons_musket'},{kind:'spells',key:'x_salva'}];

describe('Fichas retiradas en la importación',()=>{
  it('la lista tiene las 21 decididas, con su motivo, y coincide con las apartadas de la traducción',()=>{
    expect(retiredRecords).toHaveLength(21);
    expect(new Set(retiredRecords.map((v:any)=>v.key)).size).toBe(21);
    for(const source of ['tob-2023','tob3','toh']) expect(retiredRecords.filter((v:any)=>v.source===source).map((v:any)=>v.key)).toEqual(translationSources.sources[source].excludeRecords);
    expect(retiredRecords.every((v:any)=>v.reason&&['monsters','items','spells'].includes(v.kind))).toBe(true);
  });
  it('quita solo las fichas listadas y sus alias, aunque otra se llame igual',()=>{
    const catalog=data();retireRecords(catalog,list);
    expect([...catalog.monsters.keys()]).toEqual(['a_goblin']);expect([...catalog.items.keys()]).toEqual(['srd-2024_musket']);
    expect(catalog.spells).toEqual([{slug:'x_luz'}]);expect(catalog.options).toHaveLength(1);
    expect(catalog.monsterAliases).toEqual({goblin:'a_goblin'});expect(catalog.itemAliases).toEqual({});
  });
  it('se detiene si una ficha falta o si algo la sigue nombrando',()=>{
    expect(()=>retireRecords(data(),[{kind:'monsters',key:'a_otro'}])).toThrow('a_otro');
    const parent=data();parent.options[0].parentKey='a_rey';expect(()=>retireRecords(parent,list)).toThrow('parentKey');
    const reference=data();reference.monsters.get('a_goblin').references=[{key:'rey-viejo'}];expect(()=>retireRecords(reference,list)).toThrow('rey-viejo');
  });
});

it('las fuentes en espera se pueden preparar, pero no publicar',()=>{
  const record=(key:string,slug='x')=>({slug,catalogSource:{key}});
  const held=Object.keys(translationSources.sources).filter(key=>translationSources.sources[key].status==='translate-hold-publication');
  expect(held.sort()).toEqual(['ccdx','deepm','tob','tob-2023','tob2','tob3','toh','vom']);
  for(const key of held) {expect(canPrepareTranslation(record(key)),key).toBe(true);expect(canTranslate(record(key)),key).toBe(false);}
  for(const {source,key} of retiredRecords) {expect(canPrepareTranslation(record(source,key)),key).toBe(false);expect(canTranslate(record(source,key)),key).toBe(false);}
  for(const key of ['deepmx','kp','wz','open5e','tdcs','book-phb','desconocida']) expect(canPrepareTranslation(record(key)),key).toBe(false);
  expect(canPrepareTranslation(record('srd-2024'))).toBe(true);
  // Aunque el libro quede listo, lo que falta cotejar no se publica.
  const vom=translationSources.sources.vom;vom.status='ready';
  try {expect(canTranslate(record('vom'))).toBe(true);expect(canTranslate(record('vom',vom.reviewRecords[0]))).toBe(false);} finally {vom.status='translate-hold-publication';}
  for(const key of held) expect(legalData.oglSection15.filter((v:any)=>v.source===key),key).toHaveLength(1);
});

describe('Lo guardado que apunta a una ficha retirada',()=>{
  const files=join(process.cwd(),'frontend/static');
  // El catálogo publicado, como queda después de quitarlas.
  beforeEach(async()=>{
    vi.resetModules();
    await (await import('../frontend/src/lib/i18n')).setLocale('es');
    vi.stubGlobal('fetch',vi.fn(async(path:string)=>{
      const body=JSON.parse(readFileSync(join(files,path),'utf8'));
      const gone=new Set(retiredRecords.map((v:any)=>v.key));
      if(path.includes('-index-')) {body.rows=body.rows.filter((v:any)=>!gone.has(v.key));for(const alias of Object.keys(body.aliases)) if(gone.has(body.aliases[alias])) delete body.aliases[alias];}
      return new Response(JSON.stringify(body),{status:200});
    }));
  });
  afterEach(()=>vi.unstubAllGlobals());

  it('por clave o por alias avisa que ya no está, sin cambiarla por otra',async()=>{
    const {catalogApi}=await import('../frontend/src/lib/api/catalog');
    const {CatalogMissing}=await import('../frontend/src/lib/rules/catalogMissing');
    for(const {kind,key} of retiredRecords) {
      const read:Promise<unknown>=kind==='monsters'?catalogApi.getMonster(key):kind==='spells'?catalogApi.getSpell(key):catalogApi.getItem(key,'weapons');
      await expect(read,key).rejects.toThrow('ya no está disponible');
      if(kind==='items') expect(await catalogApi.sourceForItem(key)).toBeNull();
    }
    for(const alias of ['akyishigal-tob1-2023','iaaffrat-tob1-2023','animal-lord-mammoth-queen']) await expect(catalogApi.getMonster(alias)).rejects.toBeInstanceOf(CatalogMissing);
    for(const alias of ['musket','pistol','blunderbuss']) await expect(catalogApi.getItem(alias,'weapons')).rejects.toBeInstanceOf(CatalogMissing);
    expect((await catalogApi.getItem('srd-2024_musket')).name).toBe('Musket');
  });
  it('un corte de conexión no se confunde con una ficha retirada',async()=>{
    const {catalogApi}=await import('../frontend/src/lib/api/catalog');
    const {CatalogMissing}=await import('../frontend/src/lib/rules/catalogMissing');
    vi.mocked(fetch).mockRejectedValue(new Error('offline'));
    await expect(catalogApi.getMonster('tob-2023_akyishigal')).rejects.not.toBeInstanceOf(CatalogMissing);
  });
  it('los favoritos la conservan con su nombre',()=>{
    const favorite={kind:'monsters',key:'tob-2023_akyishigal',name:'Akyishigal'};
    expect(libraryPreferences(JSON.stringify({favorites:[favorite]})).favorites).toEqual([favorite]);
  });
  it('la nota para el DM se suma a las suyas una sola vez y nunca las corta',async()=>{
    const {missingSheetNote}=await import('../frontend/src/lib/rules/catalogMissing');
    const once=missingSheetNote('Guarda la llave.');
    expect(once.startsWith('Guarda la llave.\n')).toBe(true);expect(missingSheetNote(once)).toBe(once);
    // Se escribe en el idioma del DM, pero no se repite si ya estaba en otro.
    await (await import('../frontend/src/lib/i18n')).setLocale('en');
    expect(missingSheetNote(once)).toBe(once);expect(missingSheetNote('')).toContain('no longer in the catalog');
    const full='x'.repeat(4000);expect(missingSheetNote(full)).toBe(full);
  });
});
