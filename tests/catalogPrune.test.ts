import {afterEach,beforeEach,expect,it} from 'vitest';
import {mkdir,mkdtemp,readdir,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pruneSupersededVersions} from '../scripts/catalog/prune.mjs';

const current='aaaaaaaaaaaaaaaa',old='0123456789abcdef',older='bbbbbbbbbbbbbbbb';
let root:string,output:string;
const folder=async(...path:string[])=>{const target=join(...path);await mkdir(target,{recursive:true});await writeFile(join(target,'datos.json'),'{}');};
const manifest=(version:string)=>writeFile(join(output,'manifest.json'),JSON.stringify({version}));
beforeEach(async()=>{
  root=await mkdtemp(join(tmpdir(),'catalogo-'));output=join(root,'catalog');
  for(const name of [current,old,older]) await folder(output,name);
  await manifest(current);
});
afterEach(()=>rm(root,{recursive:true,force:true}));

it('borra solo las versiones reemplazadas',async()=>{
  const others=['borrador','0123456789abcde','0123456789abcdef0','0123456789abcdeg',`${old}-copia`];
  for(const name of others) await folder(output,name);
  await folder(output,'borrador',old);
  await folder(root,old);
  await writeFile(join(output,'cccccccccccccccc'),'archivo');
  await folder(root,'afuera');
  await symlink(join(root,'afuera'),join(output,'dddddddddddddddd'),'junction');

  expect(await pruneSupersededVersions(output,current)).toEqual([old,older]);
  expect((await readdir(output)).sort()).toEqual([...others,current,'cccccccccccccccc','dddddddddddddddd','manifest.json'].sort());
  expect(await readdir(join(output,current))).toEqual(['datos.json']);
  expect(await readdir(join(output,'borrador'))).toContain(old);
  expect(await readdir(root)).toContain(old);
  expect(await readdir(join(root,'afuera'))).toEqual(['datos.json']);
  expect(await pruneSupersededVersions(output,current)).toEqual([]);
});

it('no borra nada si la versión nueva no quedó publicada',async()=>{
  const before=await readdir(output);
  await expect(pruneSupersededVersions(output,'../catalog')).rejects.toThrow('inválida');
  await manifest(old);
  await expect(pruneSupersededVersions(output,current)).rejects.toThrow('No se borró');
  await manifest('eeeeeeeeeeeeeeee');
  await expect(pruneSupersededVersions(output,'eeeeeeeeeeeeeeee')).rejects.toThrow('Falta la carpeta');
  await rm(join(output,'manifest.json'));
  await expect(pruneSupersededVersions(output,current)).rejects.toThrow();
  expect((await readdir(output)).sort()).toEqual(before.filter(v=>v!=='manifest.json').sort());
});
