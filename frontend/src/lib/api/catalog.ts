import {m} from '$lib/i18n';
import {matchesLibraryFilters,type LibrarySearch} from '$lib/rules/library';
import {CatalogMissing} from '$lib/rules/catalogMissing';
import {compareText} from '$lib/i18n/format';
import {json,manifest,type CatalogKind,type CatalogManifest} from './catalogFiles';
import {loadNames,rememberPack} from './catalogText';
import {challengeNumber} from '$lib/rules/forms';
import type {CharacterOption,CatalogSpell} from '$lib/rules/characterBuilder';
import type { CatalogSource, Monster, MonsterSummary, MonsterSearchResult } from '$lib/types';
import type { Open5eItem, Open5eSearchResult } from './inventory';

interface CatalogRow {magical?:boolean;attunement?:boolean;weaponType?:string;damageType?:string;weaponProperties?:string[];hands?:string;armorType?:string;stealthDisadvantage?:boolean;concentration?:boolean;ritual?:boolean;castingTime?:string;key:string;name:string;type:string;sourceKey:string;source:string;cr?:string;rarity?:string;desc:string;pack:number;parentKey?:string;level?:number;classes?:string[];school?:string;edition?:string;status?:string;contentMode?:string;aliases?:string[];sourceLabel?:string;published?:string}
interface CatalogIndex {rows:CatalogRow[];packs:string[];aliases:Record<string,string>}
export type {CatalogManifest};
export interface CatalogCredits {
  origin:string;modifications:string;openGameContent?:string;srd2024Attribution:string;referenceRevision?:string;
  sources:Array<{key:string;name:string;display_name?:string;author?:string;copyright?:string;attribution?:string;permalink?:string;status?:string;published?:string;contentMode?:string;gamesystem?:{name:string};licenses:Array<{key:string;name:string}>}>;
  licenses:Array<{key:string;name:string;desc:string}>;
  legacyCopyrightNotices:Array<{title:string;copyright:string;license:string;url:string}>;
}
const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const indexes=new Map<string,Promise<CatalogIndex>>();
const packs=new Map<string,Promise<Record<string,Monster|Open5eItem|CharacterOption|CatalogSpell>>>();
async function index(kind:CatalogKind) {
  const config=await manifest(); const path=config[kind].index;
  if(!indexes.has(path)) indexes.set(path,json<CatalogIndex>(path).catch(error=>{indexes.delete(path);throw error;}));
  return {config,data:await indexes.get(path)!};
}
/** El nombre que se muestra de cada fila. Sin traducciones, o si no se pudieron descargar, el inglés. */
type Shown=(row:CatalogRow)=>string;
async function shownNames(kind:CatalogKind):Promise<Shown> {
  const names=await loadNames(kind);
  return row=>names?.[row.key]?.[0]??row.name;
}
/** El catálogo viene por fuente y por nombre en inglés. Traducido, dentro de cada fuente va por el nombre que se ve. */
function ordered(rows:CatalogRow[],shown:Shown) {
  if(rows.every(row=>shown(row)===row.name)) return rows;
  const group=(row:CatalogRow)=>row.key.split('_')[0];
  return [...rows].sort((a,b)=>group(a).localeCompare(group(b))||compareText(shown(a),shown(b)));
}
/** Encuentra por el nombre en inglés y por el traducido. */
function rank(rows:CatalogRow[],query:string,labels:Record<string,CatalogSource>,shown:Shown,type?:string) {
  const q=fold(query.trim()); if(!q) return [];
  const terms=q.split(/\s+/);
  return rows.filter(row=>(!type || type==='other' || row.type===type)&&terms.every(term=>fold(`${row.name} ${shown(row)} ${row.type} ${(row.aliases||[]).join(' ')}`).includes(term)))
    .sort((a,b)=>{
      const score=(row:CatalogRow)=>{const names=[fold(row.name),fold(shown(row))];return Number(names.includes(q))*100+Number(names.some(name=>name.startsWith(q)))*20+Number(labels[row.sourceKey]?.edition==='5th Edition 2024')*5;};
      return score(b)-score(a)||shown(a).length-shown(b).length||a.key.localeCompare(b.key);
    });
}
async function entry<T>(kind:CatalogKind,key:string,category='magicitems'):Promise<T> {
  const {data,config}=await index(kind);
  const canonical=data.rows.some(row=>row.key===key)?key:data.aliases[kind==='monsters'?key:`${category}:${key}`];
  const row=data.rows.find(row=>row.key===canonical);
  if(!row) throw new CatalogMissing();
  const path=data.packs[row.pack];
  if(!packs.has(path)) {
    if(packs.size>=8) packs.delete(packs.keys().next().value!);
    packs.set(path,json<Record<string,Monster|Open5eItem|CharacterOption|CatalogSpell>>(path).catch(error=>{packs.delete(path);throw error;}));
  }
  rememberPack(kind,row.key,row.pack);
  const record=(await packs.get(path)!)[row.key];
  if(!record) throw new Error(m.catalog.incomplete);
  const copy=JSON.parse(JSON.stringify(record));
  copy.catalogSource={...config.sourceLabels[copy.catalogSource.key],...copy.catalogSource};
  return copy as T;
}
export const catalogApi={
  manifest,
  async libraryFacets(kind:'items'|'spells') {
    const {data}=await index(kind);
    const unique=(values:string[])=>[...new Map(values.filter(Boolean).map(value=>[value.trim().toLowerCase(),value.trim()])).values()].sort((a,b)=>a.localeCompare(b));
    const classRows=kind==='spells'?(await index('options')).data.rows.filter(row=>row.type==='class'):[];
    const used=new Set(data.rows.flatMap(row=>row.classes||[]));
    return {schools:unique(data.rows.map(row=>row.school||'')),classes:unique(classRows.filter(row=>used.has(row.key)).map(row=>row.name)),rarities:unique(data.rows.map(row=>row.rarity||''))};
  },
  async librarySearch(search:LibrarySearch){
    const [{config,data},shown]=await Promise.all([index(search.kind),shownNames(search.kind)]);
    const rows=search.query.trim()?rank(data.rows,search.query,config.sourceLabels,shown):ordered(data.rows,shown);
    const classNames=new Map(search.kind==='spells'&&search.filters?.spellClass?(await index('options')).data.rows.filter(row=>row.type==='class').map(row=>[row.key,row.name] as const):[]);
    return rows.filter(row=>(!search.source||row.sourceKey===search.source)&&(!search.type||row.type===search.type)&&(search.edition==='all'||config.sourceLabels[row.sourceKey]?.edition.includes(search.edition))&&(search.scope==='all'||config.sourceLabels[row.sourceKey]?.status===search.scope)&&matchesLibraryFilters(row,search.filters,classNames)).slice(0,60).map(row=>decorate(row,config));
  },
  async credits() {const config=await manifest();return json<CatalogCredits>(config.sources);},
  async searchInventoryItems(search:Omit<LibrarySearch,'kind'>):Promise<Open5eSearchResult> {
    const [rows,config]=await Promise.all([catalogApi.librarySearch({...search,kind:'items'}),manifest()]);
    return {count:rows.length,next:null,previous:null,results:rows.map(row=>({
      slug:row.key,name:row.name,type:row.type,desc:row.desc,rarity:row.rarity,source:row.source,
      catalogSource:config.sourceLabels[row.sourceKey]
    }))};
  },
  async sourceForItem(key:string):Promise<CatalogSource|null> {
    const {config,data}=await index('items');
    const row=data.rows.find(v=>v.key===key || ['magicitems','weapons','armor','gear'].some(category=>data.aliases[`${category}:${key}`]===v.key));
    return row?config.sourceLabels[row.sourceKey]:null;
  },
  async searchMonsters(query:string):Promise<MonsterSearchResult> {
    const [{config,data},shown]=await Promise.all([index('monsters'),shownNames('monsters')]); const rows=rank(data.rows,query,config.sourceLabels,shown);
    const results:MonsterSummary[]=rows.slice(0,30).map(row=>({slug:row.key,name:row.name,type:row.type,challenge_rating:row.cr || '—',
      document__slug:row.sourceKey,document__title:config.sourceLabels[row.sourceKey]?.name,catalogSource:config.sourceLabels[row.sourceKey]}));
    return {count:rows.length,next:null,previous:null,results};
  },
  /** Bestias de hasta ese desafío. Sin texto, sugiere las del reglamento de 2024, de la más fuerte a la más débil. */
  async searchBeasts(query:string,max:number):Promise<MonsterSummary[]> {
    const [{config,data},shown]=await Promise.all([index('monsters'),shownNames('monsters')]);
    const beasts=data.rows.filter(row=>row.type==='Beast'&&!!row.cr&&challengeNumber(row.cr)<=max);
    const rows=query.trim()?rank(beasts,query,config.sourceLabels,shown):beasts.filter(row=>row.sourceKey==='srd-2024').sort((a,b)=>challengeNumber(b.cr)-challengeNumber(a.cr)||compareText(shown(a),shown(b)));
    return rows.slice(0,query.trim()?30:12).map(row=>({slug:row.key,name:row.name,type:row.type,challenge_rating:row.cr!,document__slug:row.sourceKey,document__title:config.sourceLabels[row.sourceKey]?.name,catalogSource:config.sourceLabels[row.sourceKey]}));
  },
  async searchOptions(query:string,type:string,edition='2024',parentKey='',scope='official') {
    const [{config,data},shown]=await Promise.all([index('options'),shownNames('options')]);
    return filterOptionRows(query.trim()?rank(data.rows,query,config.sourceLabels,shown):data.rows,config,shown,type,edition,parentKey,scope);
  },
  getOption:(key:string)=>entry<CharacterOption>('options',key),
  async searchSpells(query:string,edition='2024',level=-1,classKey='',scope='official') {
    const [{config,data},shown]=await Promise.all([index('spells'),shownNames('spells')]);
    const rows=query.trim()?rank(data.rows,query,config.sourceLabels,shown):ordered(data.rows,shown);
    return rows.filter(row=>(edition==='all'||row.edition?.includes(edition))&&(level<0||row.level===level)&&(!classKey||row.classes?.includes(classKey))&&(scope==='all'||config.sourceLabels[row.sourceKey]?.status===scope)).slice(0,40).map(row=>decorate(row,config));
  },
  getSpell:(key:string)=>entry<CatalogSpell>('spells',key),
  getMonster:(key:string)=>entry<Monster>('monsters',key),
  async searchItems(query:string,type?:string):Promise<Open5eSearchResult> {
    const [{config,data},shown]=await Promise.all([index('items'),shownNames('items')]); const rows=rank(data.rows,query,config.sourceLabels,shown,type);
    const results:Open5eItem[]=rows.slice(0,30).map(row=>({slug:row.key,name:row.name,type:row.type,desc:row.desc,rarity:row.rarity,
      source:row.source,catalogSource:config.sourceLabels[row.sourceKey]}));
    return {count:rows.length,next:null,previous:null,results};
  },
  getItem:(key:string,category='magicitems')=>entry<Open5eItem>('items',key,category)
};

function filterOptionRows(rows:CatalogRow[],config:CatalogManifest,shown:Shown,type:string,edition:string,parentKey:string,scope:string) {
 return rows.filter(row=>row.type===type&&(edition==='all'||config.sourceLabels[row.sourceKey]?.edition.includes(edition))&&(!parentKey||row.parentKey===parentKey||row.parentKey===parentKey.replace('srd-2014_','srd_'))&&(scope==='all'||config.sourceLabels[row.sourceKey]?.status===scope)).sort((a,b)=>compareText(shown(a),shown(b))||a.key.localeCompare(b.key)).slice(0,60).map(row=>decorate(row,config));
}

function decorate(row:CatalogRow,config:CatalogManifest) {const label=config.sourceLabels[row.sourceKey];return {...row,sourceLabel:label?.name||row.sourceKey,status:label?.status,published:label?.published,edition:label?.edition};}
