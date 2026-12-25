// Writes the documents a person reviews: the sample and the pilot side by side, and the glossary. Usage: node scripts/catalog/i18n/review.mjs <folder>
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {FIELDS,KINDS,LANGS,loadCatalog,readFields,unitId} from './fields.mjs';
import {loadGlossary,loadMemory} from './memory.mjs';
import {findBatch,planBatches} from './plan.mjs';
import {checkText} from './checks.mjs';
const out=process.argv[2];if(!out) throw new Error('Say the output folder.');
const [{kinds,manifest},memory,glossary]=await Promise.all([loadCatalog(),loadMemory(),loadGlossary()]);
const cell=text=>text.replace(/\|/g,'\\|').replace(/\*/g,'\\*').replace(/\n/g,'<br>');
const KIND={monsters:'Monstruos',items:'Objetos',options:'Opciones',spells:'Conjuros'};
const FIELD={name:'Nombre',subtype:'Subtipo',alignment:'Alineamiento',armor_desc:'Armadura',languages:'Idiomas',senses:'Sentidos',damage_vulnerabilities:'Vulnerabilidades',damage_resistances:'Resistencias',damage_immunities:'Inmunidades al daño',condition_immunities:'Inmunidades a estados',
  desc:'Texto',attunement_detail:'Sintonización',prerequisite:'Requisito',higherLevel:'A niveles superiores',components:'Componentes',castingTime:'Lanzamiento',range:'Alcance',duration:'Duración',
  special_abilities:'Atributo',actions:'Acción',bonus_actions:'Acción adicional',reactions:'Reacción',legendary_actions:'Acción legendaria',features:'Rasgo'};
const label=path=>{const [list,number,part]=path.split('.');return part?`${FIELD[list]} ${Number(number)+1}, ${part==='name'?'nombre':'texto'}`:FIELD[path];};
const head=['| Campo | English | Español | Português (BR) | 简体中文 |','|---|---|---|---|---|'];
// The hardest records of the pilot batch, not all of them: a person has to be able to read the file.
const PILOT=['aboleth','adult-gold-dragon','archmage','bearded-devil','behir','black-pudding','chain-devil','clay-golem','cloaker','darkmantle'].map(name=>`srd-2024_${name}`);
// The sample stays the same twenty records however much is translated later.
const SAMPLE=new Set(['srd_goblin','srd-2024_gelatinous-cube','srd-2024_ghoul','srd-2024_owlbear','srd-2024_unicorn','srd_bless','srd-2024_cure-wounds','srd-2024_fireball','srd-2024_magic-missile','srd-2024_shield','srd-2024_bag-of-holding','srd-2024_chain-mail','srd-2024_longsword','srd-2024_potion-of-healing','srd-2024_wand-of-magic-missiles','srd-2024_acolyte','srd-2024_alert','srd-2024_champion','srd-2024_dwarf','srd-2024_grappler']);
const inPilot=new Set(findBatch(planBatches(kinds),'srd-2024-monsters-01').units.map(unit=>unit.slug));
function sideBySide(accept) {
const body=[];let records=0,strings=0,errors=0;
for(const kind of ['monsters','spells','items','options']) {
  const from=body.length;
  for(const record of Object.values(kinds[kind].records)) {
    if(!['srd-2014','srd-2024'].includes(record.catalogSource.key)||!accept(record,kind)) continue;
    // Each name next to its own text, in the order of the record.
    const place=path=>{const [list,number,part]=path.split('.');return part?`${list}.${number.padStart(3,'0')}`:list;};
    const read=[...readFields(record,FIELDS[kind])];const order=[...new Set(read.map(([path])=>place(path).split('.')[0]))];
    const rows=read.sort(([a],[b])=>order.indexOf(a.split('.')[0])-order.indexOf(b.split('.')[0])||place(a).localeCompare(place(b)));
    if(!rows.every(([path,en])=>LANGS.every(lang=>memory.langs[lang][unitId(kind,path,en)]!==undefined))) continue;
    records++;body.push(`### ${record.name}`,'',`\`${record.slug}\`, ${record.catalogSource.name}`,'',...head);
    for(const [path,en] of rows) {
      const texts=LANGS.map(lang=>memory.langs[lang][unitId(kind,path,en)]);strings++;
      errors+=LANGS.reduce((sum,lang,at)=>sum+checkText(en,texts[at],lang,path).length,0);
      body.push(`| ${label(path)} | ${[en,...texts].map(cell).join(' | ')} |`);
    }
    body.push('');
  }
  if(body.length>from) body.splice(from,0,`## ${KIND[kind]}`,'');
}
return {body,records,strings,errors};
}
const ATTRIBUTION=['## Atribución','',
  '> This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.','>',
  '> This work includes material from the System Reference Document 5.2 (“SRD 5.2”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.','>',
  '> Esta obra incluye material procedente del documento de referencia del sistema 5.2.1 («SRD 5.2.1») de Wizards of the Coast LLC, disponible en https://www.dndbeyond.com/srd. La licencia sobre el SRD 5.2.1 se concede de acuerdo con la licencia internacional de atribución/reconocimiento 4.0 de Creative Commons, disponible en https://creativecommons.org/licenses/by/4.0/legalcode.','',
  'Los textos fueron traducidos y adaptados. La terminología y parte de la redacción en español siguen las ediciones oficiales en español del SRD 5.1 y del SRD 5.2.1.',''];
const sample=sideBySide(record=>SAMPLE.has(record.slug));const pilot=sideBySide((record,kind)=>kind==='monsters'&&PILOT.includes(record.slug));
await writeFile(join(out,'muestra.md'),['# Muestra de traducción para revisar','',
  `${sample.records} fichas del SRD, ${sample.strings} textos por idioma, catálogo \`${manifest.version}\`. El validador encontró ${sample.errors} errores. Este archivo se genera con \`node scripts/catalog/i18n/review.mjs docs/i18n\`: las correcciones van en \`scripts/catalog/i18n/memory/\`.`,'',
  'Qué mirar: si los nombres son los que usás en la mesa, si el tono sirve (el español usa «tú») y si las reglas se entienden igual que en inglés. Las distancias quedaron en pies y libras, como en el resto de la app.','',
  ...ATTRIBUTION,...sample.body].join('\n'));
const doubts=await readFile(join(out,'dudas-piloto.md'),'utf8');
await writeFile(join(out,'piloto.md'),['# Piloto: diez fichas para revisar','',
  `Las diez más difíciles de las ${inPilot.size} fichas del lote \`srd-2024-monsters-01\`: ${pilot.strings} textos por idioma, catálogo \`${manifest.version}\`, ${pilot.errors} errores del validador. Las correcciones van en \`scripts/catalog/i18n/memory/\`; este archivo se rehace con \`node scripts/catalog/i18n/review.mjs docs/i18n\`.`,'',
  doubts.replace(/\r/g,'').trim(),'',...ATTRIBUTION,...pilot.body].join('\n'));
const GROUP={abilities:'Características',skills:'Habilidades',conditions:'Estados',damage:'Tipos de daño',schools:'Escuelas de magia',classes:'Clases',sizes:'Tamaños',creatureTypes:'Tipos de criatura',rarities:'Rarezas',phrases:'Frases y reglas frecuentes',spells:'Conjuros',alignments:'Alineamientos',languages:'Idiomas',weapons:'Armas'};
const unsure=(term,lang)=>`${term[lang]}${term.source[lang]==='sin verificar'?' ⚠':''}`;
const terms=Object.values(glossary).flat();
await writeFile(join(out,'glosario.md'),['# Glosario','',
  `${terms.length} términos. ⚠ marca los que no pude confirmar en la fuente: ${LANGS.map(lang=>`${terms.filter(term=>term.source[lang]==='sin verificar').length} en ${lang}`).join(', ')}. Los datos están en \`scripts/catalog/i18n/glossary.json\`.`,'',
  '## De dónde salen','',
  '- **Español:** SRD 5.1 y SRD 5.2.1 oficiales en español, de Wizards of the Coast, con licencia CC-BY-4.0: [5.1](https://media.dndbeyond.com/compendium-images/srd/5.1/SRD_CC_v5.1_ES.pdf) y [5.2.1](https://media.dndbeyond.com/compendium-images/srd/5.2/SP_SRD_CC_v5.2.1.pdf). Comprobé que cada término aparece en esos textos; la correspondencia con el inglés la revisé a mano.',
  '- **Portugués:** módulo de la comunidad [foundryvtt-dnd5e-lang-ptBR](https://github.com/eduardopato41/foundryvtt-dnd5e-lang-ptBR), con licencia MIT. No es una fuente oficial: la página del SRD no ofrece una edición en portugués. No pude cotejarlo con el libro publicado en Brasil. Dos términos salen del [glosario oficial de Wizards en portugués](https://media.wizards.com/2022/dnd/downloads/DnD_glossary_printable_PT-BR.pdf): fuente `WOTC-PT`.',
  '- **Chino simplificado:** módulo de la comunidad [fvtt-cn/5e_chn](https://github.com/fvtt-cn/5e_chn), que no declara licencia. Lo usé solo para confirmar términos sueltos; no copié textos. La página del SRD tampoco ofrece una edición en chino. Para algunas reglas de 2024 comprobé además la palabra en [5echm_web](https://github.com/DND5eChm/5echm_web), la referencia comunitaria en chino: en `glossary.json` figuran con la fuente `5ECHM`.','',
  ...Object.entries(glossary).flatMap(([group,rows])=>[`## ${GROUP[group]}`,'','| English | Español | Português (BR) | 简体中文 | Nota |','|---|---|---|---|---|',...rows.map(term=>`| ${term.en} | ${LANGS.map(lang=>unsure(term,lang)).join(' | ')} | ${term.note||''} |`),''])].join('\n'));
for(const {records,strings,errors} of [sample,pilot]) console.log(`${records} records, ${strings} strings per language, ${errors} errors.`);
