// Quita del catálogo las fichas de retired-records.json y comprueba que nada las siga nombrando.
import {readFileSync} from 'node:fs';

export const retiredRecords=JSON.parse(readFileSync(new URL('./retired-records.json',import.meta.url),'utf8')).records;

/**
 * Va después de armar los alias: si se quitaran antes, las fichas de la versión 1 de Open5e volverían a crearlas.
 * `monsters` e `items` son Map; `options` y `spells`, listas. Modifica lo que recibe.
 */
export function retireRecords({monsters,items,options,spells,monsterAliases,itemAliases},records=retiredRecords) {
  const lists={options,spells},maps={monsters,items},aliases={monsters:monsterAliases,items:itemAliases};
  const gone=new Set();
  for(const {kind,key} of records) {
    const at=maps[kind]?(maps[kind].has(key)?0:-1):lists[kind].findIndex(v=>v.slug===key);
    if(at<0) throw new Error(`La ficha retirada ${key} no está en ${kind}. Revisá retired-records.json.`);
    if(maps[kind]) maps[kind].delete(key);else lists[kind].splice(at,1);
    gone.add(key);
    for(const [alias,target] of Object.entries(aliases[kind] || {})) if(target===key) {delete aliases[kind][alias];gone.add(alias);}
  }
  const visit=(value,path)=>{
    if(typeof value==='string') {if(gone.has(value)) throw new Error(`${path} todavía apunta a la ficha retirada ${value}`);}
    else if(value&&typeof value==='object') for(const [key,child] of Object.entries(value)) {
      if(gone.has(key)) throw new Error(`${path} todavía apunta a la ficha retirada ${key}`);
      visit(child,`${path}.${key}`);
    }
  };
  for(const [kind,values] of Object.entries({monsters:monsters.values(),items:items.values(),options,spells})) for(const record of values) visit(record,`${kind} ${record.slug}`);
  visit(monsterAliases,'alias de monstruos');visit(itemAliases,'alias de objetos');
  return [...gone];
}
