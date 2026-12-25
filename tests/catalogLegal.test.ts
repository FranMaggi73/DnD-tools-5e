import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {applySourceNotices,canTranslate,completeOgl,legalData,legalNotices,removeEditorialText,translationSources} from '../scripts/catalog/legal.mjs';

const publicFolder=join(process.cwd(),'frontend/static');
const read=(path:string)=>JSON.parse(readFileSync(join(publicFolder,path),'utf8'));
const published=read(read('catalog/manifest.json').sources);
const ogl={key:'ogl-10a',name:'OGL',desc:'14. Reformation.\n\n15. COPYRIGHT NOTICE Open Game License v 1.0a\n\nEND OF LICENSE'};
const licenses=[{key:'cc-by-40',name:'CC BY 4.0',desc:'Texto CC'},ogl];
const notices=()=>{
  const sources=new Map<string,any>(published.sources.map((v:any)=>[v.key,structuredClone(v)]));
  applySourceNotices(sources,licenses);
  const v1Documents=[{slug:'wotc-srd',v2_related_key:'srd-2014',title:'5e Core Rules',copyright:'SRD con autores',license:'OGL',url:''},{slug:'tob2',v2_related_key:'tob2',title:'Tome of Beasts 2',copyright:'ToB2',license:'OGL',url:''}];
  return {sources,...legalNotices({sources:[...sources.values()],licenses,v1Documents})};
};

it('todas las fuentes publicadas tienen una decisión',()=>{
  for(const source of published.sources) expect(translationSources.sources[source.key],source.key).toBeDefined();
  expect(()=>legalNotices({sources:[{key:'nueva',name:'Nueva',licenses:[]}],licenses,v1Documents:[]})).toThrow('nueva');
});

it('solo deja traducir las fuentes listas y nunca los registros apartados',()=>{
  const record=(key:string,slug='x')=>({slug,catalogSource:{key}});
  expect(canTranslate(record('srd-2024'))).toBe(true);
  for(const key of ['tob3','tdcs','book-phb','desconocida']) expect(canTranslate(record(key)),key).toBe(false);
  const held=translationSources.sources['a5e-mm'].excludeRecords[0];
  expect(canTranslate(record('a5e-mm',held))).toBe(false);
  for(const [key,value] of Object.entries<any>(translationSources.sources)) if(value.status==='ready') expect(legalData.attributions[key]?.licenses,key).toContain(value.license);
});

it('publica las atribuciones exactas y ninguna otra a Wizards',()=>{
  const {sources,notice}=notices();
  expect(notice).toContain('“SRD 5.1”');expect(notice).toContain('“SRD 5.2”');expect(notice).toContain('KibblesTasty Homebrew LLC');expect(notice).toContain('“BFRD 1.2”');
  expect(sources.get('srd-2014').author).toBe('');
  expect(sources.get('srd-2014').licenses).toEqual([{key:'cc-by-40',name:'CC BY 4.0'}]);
  let own=notice.slice(0,notice.indexOf('LICENCIAS COMPLETAS'));
  for(const key of ['srd-2014','srd-2024']) for(const text of legalData.attributions[key].text) own=own.replaceAll(text,'');
  expect(own).not.toMatch(/Wizards|Mearls/);
});

it('completa la sección 15 y conserva el resto de la licencia',()=>{
  const {desc}=completeOgl(licenses)[1];
  expect(desc.startsWith('14. Reformation.')).toBe(true);expect(desc.endsWith('END OF LICENSE')).toBe(true);
  for(const {text} of legalData.oglSection15) expect(desc).toContain(text);
  // Su aviso no nombra una obra: la lista completa de Kobold Press es la que acompañaba esos conjuros.
  const generic=['deepmx','kp','wz'];
  for(const source of published.sources) if(translationSources.sources[source.key].license==='ogl-10a'&&!generic.includes(source.key)) expect(legalData.oglSection15.some((v:any)=>v.source===source.key),source.key).toBe(true);
  expect(()=>completeOgl([{...ogl,desc:'otro texto'}])).toThrow('sección 15');
});

it('separa el contenido abierto de la Product Identity y avisa los cambios',()=>{
  const {fields,notice}=notices();
  expect(fields.openGameContent).toContain('Tome of Beasts 2');
  expect(fields.openGameContent).toContain('all text related to Archdevils');
  expect(fields.openGameContent).not.toContain('Black Flag');
  expect(fields.legacyCopyrightNotices.map((v:any)=>v.title)).toEqual(['Tome of Beasts 2']);
  expect(fields.legacyCopyrightNotices[0].copyright).toContain('Tome of Beasts 2. Copyright 2020 Open Design LLC; Authors');
  expect(notice).toContain('fueron traducidos y adaptados del inglés');expect(notice).toContain('were translated and adapted from English');
});

it('saca las frases de los libros sin tocar los datos',()=>{
  const options=[{mechanics:{ability:[{choose:{from:['str'],amount:1,entry:'Texto del libro.'}},{dex:1}]}},{mechanics:undefined}];
  removeEditorialText(options);
  expect(options[0]).toEqual({mechanics:{ability:[{choose:{from:['str'],amount:1}},{dex:1}]}});
});
