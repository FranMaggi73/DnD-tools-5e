// Mechanical checks between an English string and its translation. No language model, no network: only patterns.
import {diceInText,parseDice} from '../../../frontend/src/lib/rules/dice.ts';

/** 5etools references that Open5e left half cleaned: «Cover|XPHB|Total Cover» means «Total Cover». Translations drop them. */
const BOOK='(?:XPHB|PHB|XDMG|DMG|XMM|MM)';
const AREA=new RegExp(` ?\\[[^\\]|]*\\]\\|${BOOK}\\|\\w+`,'g');
const LINK=new RegExp(`[A-Z][\\w'’-]*(?: [A-Z][\\w'’-]*)*\\|${BOOK}\\|`,'g');
export const cleanReferences=text=>text.replace(AREA,'').replace(LINK,'');

// Misprints of the source with a stray space or period in a distance. Each one is a literal sentence of one record, never a pattern: a new one has to be added by hand.
const MISPRINTS=[
  ['The dragon exhales paralyzing gas in a 90- foot cone.','The dragon exhales paralyzing gas in a 90-foot cone.'], // srd_ancient-silver-dragon
  ['Each creature of its choice in a 10 -foot radius must make','Each creature of its choice in a 10-foot radius must make'], // srd_solar
  ['_Melee Weapon Attack:_+7 to hit, reach 5. ft., one target.','_Melee Weapon Attack:_+7 to hit, reach 5 ft., one target.'], // bfrd_archdruid
  ['_Melee Weapon Attack:_ +6 to hit, reach 5. ft., one target.','_Melee Weapon Attack:_ +6 to hit, reach 5 ft., one target.'] // bfrd_bard
];
const fixMisprints=text=>MISPRINTS.reduce((fixed,[wrong,right])=>fixed.replace(wrong,right),text);

// The pattern the interface needs so attacks can also be rolled from Portuguese and Chinese text.
const ROLLS=/((?:Attack Roll:|Ataque(?: [a-záàâãéêíóôõúñ]+){0,6}:|(?:攻击检定：|命中))\s*)?([+−-]\d+)(?=(\s+(?:to hit|para impactar|a impactar|para acertar|para golpear|al ataque))?)|\b(\d+d\d+(?:\s*[+−-]\s*\d+(?!d))?)\b/g;
export function rollsIn(text) {
  const rolls=[];
  for(const [,before,bonus,after,dice] of text.matchAll(ROLLS)) {
    if(bonus&&!before&&!after) continue;
    const formula=bonus?`1d20${bonus.replace('−','-')}`:dice.replace(/\s+/g,'').replace('−','-');
    try {parseDice(formula);} catch {continue;}
    rolls.push(`${bonus?'attack':'dice'} ${formula}`);
  }
  return rolls;
}
export const rollsToday=text=>diceInText(text).filter(part=>part.formula).map(part=>`${part.kind} ${part.formula}`);

const all=(text,pattern)=>[...text.matchAll(pattern)].map(match=>match.slice(1).filter(value=>value!==undefined).join('/'));
// «1,000» and «1.000» are the same number; «0.5» and «0,5» too.
const plain=text=>text.replace(/(\d)[.,\u00a0](?=\d{3}(?!\d))/g,'$1').replace(/(\d),(?=\d)/g,'$1.');
const DISTANCE={
  en:/(\d+(?:\.\d+)?(?:\/\d+)?)\+?[- ]?(?:cubic |square )?(?:feet|foot|ft\b)/gi,
  es:/(\d+(?:\.\d+)?(?:\/\d+)?) ?(?:pies?)\b/gi,
  'pt-BR':/(\d+(?:\.\d+)?(?:\/\d+)?) ?(?:pés?)(?![a-záéíóúãõ])/gi,
  'zh-Hans':/(\d+(?:\.\d+)?(?:\/\d+)?) ?(?:立方|平方)?尺/g
};
const MILES={en:/(\d+(?:\.\d+)?)[- ]?miles?\b/gi,es:/(\d+(?:\.\d+)?) ?millas?\b/gi,'pt-BR':/(\d+(?:\.\d+)?) ?milhas?\b/gi,'zh-Hans':/(\d+(?:\.\d+)?) ?(?:英里|里)/g};
const POUNDS={en:/(\d+(?:\.\d+)?)[- ]?(?:pounds?|lbs?\b)/gi,es:/(\d+(?:\.\d+)?) ?libras?\b/gi,'pt-BR':/(\d+(?:\.\d+)?) ?libras?\b/gi,'zh-Hans':/(\d+(?:\.\d+)?) ?磅/g};
const DC={en:/\bDC (\d+)/g,es:/\bCD (\d+)/g,'pt-BR':/\bCD (\d+)/g,'zh-Hans':/DC ?(\d+)/g};
const CHECKS=[
  // The source has a few broken escapes («Væ00e6ttir», «collæ00e1is»): their digits are not numbers.
  ['numbers',text=>all(plain(text).replace(/æ00[0-9a-f]{2}/g,'æ'),/(\d+(?:\.\d+)?)/g)],
  ['dice',text=>all(text.toLowerCase(),/(\d*d\d+)/g)],
  ['DC',(text,lang)=>all(lang==='en'?text:text.replace(/\bCD de [^()\d]{1,60} (\d+)/g,'CD $1'),DC[lang])],
  ['distance',(text,lang)=>all(plain(text),DISTANCE[lang])],
  ['miles',(text,lang)=>all(plain(text),MILES[lang])],
  ['pounds',(text,lang)=>all(plain(text),POUNDS[lang])],
  ['rolls',text=>rollsIn(text)],
  ['markup',text=>[...all(text,/(\*\*|\*|<[^>]*>|\{[^}]*\}|https?:\/\/[^\s)]+|\]\(|\|)/g),...all(text,/(?:^|\n)(#{1,6} |[-*] |\d+\. )/g).map(mark=>`line ${mark}`),...all(text,/(\n+)/g).map(gap=>`break ${gap.length}`)]]
];
const tally=values=>[...values].sort().join(' · ');
const HAN=/[\u4e00-\u9fff]/;
const ENGLISH=/\b(?:the|and|with|you|your|of|is|are|takes?|damage|creature|target|each|within)\b/gi;

/** Problems that would change a rule, a roll or the layout. An empty list means the translation may be published. */
export function checkText(source,translation,lang,field='') {
  const errors=[];
  if(typeof translation!=='string'||!translation.trim()) return ['missing: empty translation'];
  const english=fixMisprints(cleanReferences(source));
  for(const [name,read] of CHECKS) {
    const expected=tally(read(english,'en'));const found=tally(read(translation,lang));
    if(expected!==found) errors.push(`${name}: expected [${expected}], found [${found}]`);
  }
  if(field.endsWith('components')) {
    const letters=text=>text.replace(/[（(][\s\S]*$/,'').replace(/[^VSM]/g,'');
    if(letters(source)!==letters(translation)) errors.push(`components: expected ${letters(source)}, found ${letters(translation)}`);
  }
  if(new RegExp(`\\|${BOOK}\\|`).test(translation)) errors.push('reference: 5etools residue copied into the translation');
  if(/\uFFFD|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(translation)) errors.push('encoding: broken characters');
  if(/[A-Za-z]{3}/.test(source)&&lang==='zh-Hans'&&!HAN.test(translation)) errors.push('language: no Chinese text');
  if(lang!=='zh-Hans'&&HAN.test(translation)) errors.push('language: Chinese characters in another language');
  if(source.split(/\s+/).length>4&&translation===source) errors.push('language: left in English');
  return errors;
}
// Numbers written as words. «One» is left out: in the other languages it is also an article.
const SPELLED={
  two:[/\btwo\b/gi,/\b(?:dos|ambos|ambas)\b/i,/\b(?:dois|duas|ambos|ambas)\b/i,/[两二2]|双/],three:[/\bthree\b/gi,/\btres\b/i,/\btr[êe]s\b/i,/三/],four:[/\bfour\b/gi,/\bcuatro\b/i,/\bquatro\b/i,/四/],
  five:[/\bfive\b/gi,/\bcinco\b/i,/\bcinco\b/i,/五/],six:[/\bsix\b/gi,/\bseis\b/i,/\bseis\b/i,/六/],seven:[/\bseven\b/gi,/\bsiete\b/i,/\bsete\b/i,/七/],eight:[/\beight\b/gi,/\bocho\b/i,/\boito\b/i,/八/],
  nine:[/\bnine\b/gi,/\bnueve\b/i,/\bnove\b/i,/九/],ten:[/\bten\b/gi,/\bdiez\b/i,/\bdez\b/i,/十/],twenty:[/\btwenty\b/gi,/\bveinte\b/i,/\bvinte\b/i,/二十/],hundred:[/\bhundreds?\b/gi,/\bcien/i,/\bce(?:m|nt)/i,/百/],
  half:[/\bhalf\b/gi,/\b(?:mitad|medi[oa]|semi)/i,/\b(?:metade|mei[oa])/i,/半/],twice:[/\btwice\b/gi,/\b(?:dos veces|doble)\b/i,/\b(?:duas vezes|dobro)\b/i,/两次|两倍|双倍/],once:[/\bonce\b/gi,/\bvez\b|\buna sola\b/i,/\bvez\b|\bquando\b/i,/一次|仅一|一旦|1次/]
};
const spelled=(source,translation,lang)=>Object.entries(SPELLED).filter(([,patterns])=>source.search(patterns[0])>=0&&!patterns[1+['es','pt-BR','zh-Hans'].indexOf(lang)].test(translation)).map(([word])=>`spelled number: «${word}» not found`);
const bare=name=>name.replace(/ [(（].*$/,'').replace(/（.*$/,'');
/** Names quoted in a text («uses Dominate Mind», «casts Fear») must be the ones the reader sees. names: [[english, translation]] */
export function quotedNames(source,translation,names) {
  const text=translation.toLowerCase();
  return names.filter(([en,own])=>own&&bare(en).length>2&&new RegExp(`(?<![\\w-]|[A-Z][a-z]+ )${bare(en).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\w-]| [A-Z])`).test(source.replace(/^[A-Z][a-z]+ Saving Throw/,''))&&!text.includes(bare(own).toLowerCase())).map(([en,own])=>`name: «${en}» is «${own}» elsewhere`);
}
/** Things a person should look at; they do not block publishing. */
export function reviewText(source,translation,lang,glossary) {
  const notes=spelled(source,translation,lang);
  const leftovers=[...translation.matchAll(ENGLISH)].map(match=>match[0]);
  if(leftovers.length>1) notes.push(`English words: ${[...new Set(leftovers)].join(', ')}`);
  const ratio=translation.length/source.length;const [low,high]=lang==='zh-Hans'?[0.15,0.9]:[0.6,1.8];
  if(source.length>80&&(ratio<low||ratio>high)) notes.push(`length ratio ${ratio.toFixed(2)}`);
  const fold=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const text=fold(translation);
  for(const group of ['abilities','damage']) for(const term of glossary[group]) {
    const used=group==='abilities'?new RegExp(`\\b${term.en}\\b`).test(source):new RegExp(`\\b${term.en}(?:,| or| and)?[^.]{0,20} damage\\b`,'i').test(source);
    // Inflected languages: compare the stem, not the full word.
    const stem=fold(term[lang]);if(used&&!text.includes(lang==='zh-Hans'?stem:stem.slice(0,Math.max(4,stem.length-2)))) notes.push(`glossary: ${term.en} should be ${term[lang]}`);
  }
  return notes;
}
