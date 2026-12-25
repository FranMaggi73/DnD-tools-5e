// Shared wording for people who translate different packages at the same time.
// Usage: node scripts/catalog/i18n/phrases.mjs --batch <id> [--lang <language>]   the fixed sentences that come up in a batch
//        node scripts/catalog/i18n/phrases.mjs --find "<pattern>" [--lang <language>] [--max 20]   how a term or sentence is already translated
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {LANGS,loadCatalog} from './fields.mjs';
import {catalogUnits,loadGlossary,loadMemory,option} from './memory.mjs';
import {findBatch,planBatches} from './plan.mjs';
/** [{en,es,'pt-BR','zh-Hans'}] from phrases.txt. */
export async function loadPhrases() {
  const rows=(await readFile(new URL('./phrases.txt',import.meta.url),'utf8')).replace(/\r\n/g,'\n').trim().split('\n');
  return rows.map((row,at)=>{const cells=row.split('|');if(cells.length!==4||cells.some(cell=>!cell.trim())) throw new Error(`phrases.txt line ${at+1}: expected four cells`);return {en:cells[0],es:cells[1],'pt-BR':cells[2],'zh-Hans':cells[3]};});
}
const PARTS={'$':'[+-]?\\d[\\dd/]*(?: \\+ \\d+)?','%':'\\w+ damage','&':'\\w+'};
/** An English phrase as a pattern: $1 a number or dice, %1 a damage, &1 a size, ~ a saving throw, @ a creature. */
export function phrasePattern(en) {
  const creature="[\\w’' -]{2,40}?";
  const body=en.replace(/[.*+?^()|[\]\\{}]/g,'\\$&').replace(/'/g,"['’]").replace(/([$%&])\d/g,(_,sign)=>PARTS[sign]).replace(/~/g,'\\w+ Saving Throw').replace(/@dN/g,`${creature}(?:['’]s?)`).replace(/@\\?\^?N/g,creature);
  return new RegExp(`(?<![\\w])${body}`,'gi');
}
if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const lang=option('lang');const langs=lang?[lang]:LANGS;if(!langs.every(item=>LANGS.includes(item))) throw new Error(`Use --lang ${LANGS.join('|')}`);
  const show=(head,row)=>{console.log(`\n${head}`);for(const item of langs) if(row[item]!==undefined) console.log(`  ${item}: ${row[item]}`);};
  const {kinds}=await loadCatalog();
  if(option('batch')) {
    const texts=findBatch(planBatches(kinds),option('batch')).units.map(unit=>unit.en);
    const found=(await loadPhrases()).map(row=>{const pattern=phrasePattern(row.en);return {row,uses:texts.reduce((sum,text)=>sum+[...text.matchAll(pattern)].length,0)};}).filter(({uses})=>uses).sort((a,b)=>b.uses-a.uses);
    for(const {row,uses} of found) show(`${uses}x ${row.en}`,row);
    console.log(`\n${found.length} phrases, ${found.reduce((sum,{uses})=>sum+uses,0)} uses in ${texts.length} strings.`);
  } else if(option('find')) {
    const pattern=new RegExp(option('find'),'i');const max=Number(option('max')??20);
    for(const [group,rows] of Object.entries(await loadGlossary())) if(Array.isArray(rows)) for(const row of rows) if(pattern.test(row.en)) show(`glossary (${group}): ${row.en}`,row);
    for(const row of await loadPhrases()) if(pattern.test(row.en)) show(`phrase: ${row.en}`,row);
    const {langs:memory}=await loadMemory();const seen=new Set();let shown=0;
    const units=[...catalogUnits(kinds)].filter(({id,text})=>pattern.test(text)&&langs.some(item=>memory[item][id]!==undefined)&&!seen.has(id)&&seen.add(id)).sort((a,b)=>a.text.length-b.text.length);
    for(const {id,kind,record,path,text} of units) if(shown++<max) show(`${kind} ${record.slug} [${path}]: ${text}`,Object.fromEntries(langs.map(item=>[item,memory[item][id]])));
    if(units.length>max) console.log(`\n${units.length-max} more; use --max.`);
  } else console.log('Use --batch <id> or --find "<pattern>".');
}
