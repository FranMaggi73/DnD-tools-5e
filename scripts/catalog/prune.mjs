import {readFile,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';

const versionFormat=/^[a-f0-9]{16}$/;
/**
 * Borra las versiones reemplazadas del catálogo. Llamarla solo con el manifiesto nuevo ya escrito.
 * Toca únicamente carpetas directas de `output` con nombre de versión; ignora archivos y enlaces.
 */
export async function pruneSupersededVersions(output,current) {
  if(!versionFormat.test(current)) throw new Error(`Versión de catálogo inválida: ${current}`);
  const manifest=JSON.parse(await readFile(join(output,'manifest.json'),'utf8'));
  if(manifest.version!==current) throw new Error(`El manifiesto apunta a ${manifest.version}, no a ${current}. No se borró ninguna versión.`);
  const entries=await readdir(output,{withFileTypes:true});
  if(!entries.some(v=>v.isDirectory()&&v.name===current)) throw new Error(`Falta la carpeta de la versión ${current}. No se borró ninguna versión.`);
  const old=entries.filter(v=>v.isDirectory()&&versionFormat.test(v.name)&&v.name!==current).map(v=>v.name).sort();
  for(const name of old) await rm(join(output,name),{recursive:true});
  return old;
}
