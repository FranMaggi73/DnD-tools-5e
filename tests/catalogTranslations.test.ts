import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { translationFiles } from '../scripts/catalog/i18n/build.mjs';
import { checkTranslations } from '../scripts/catalog/i18n/published.mjs';
import { cleanReferences } from '../scripts/catalog/i18n/checks.mjs';
import { FIELDS, KINDS, LANGS, loadCatalog, readFields } from '../scripts/catalog/i18n/fields.mjs';
import { translationSources } from '../scripts/catalog/legal.mjs';
import spanish from '../frontend/src/lib/i18n/locales/es/features';
import { diceInText } from '../frontend/src/lib/rules/dice';

// `inventory.ts` arrastra Firebase, que acá no hace falta.
vi.mock('$lib/firebase', () => ({ db: null, auth: { currentUser: null } }));

const files = resolve('frontend/static');
const read = async (path: string) => JSON.parse(await readFile(join(files, path), 'utf8'));
const hash = (body: string) => createHash('sha256').update(body).digest('hex').slice(0, 16);

describe('lo publicado', () => {
  test('está al día y sale solo de fuentes que se pueden publicar', async () => {
    const counts = await checkTranslations();
    for (const lang of LANGS) expect(counts[lang], lang).toBeGreaterThan(5000);
    // Sin pasar por el control: ninguna ficha retenida, ni siquiera su nombre.
    const { kinds } = await loadCatalog();
    const manifest = await read('catalog/i18n-manifest.json');
    const held = new Set(Object.entries<any>(translationSources.sources).filter(([, { status }]) => status !== 'ready').map(([key]) => key));
    expect(held).toContain('tob');
    for (const lang of LANGS) for (const kind of KINDS) {
      const { names, packs } = await read(manifest.languages[lang][kind]);
      const slugs = [...Object.keys(names), ...(await Promise.all(Object.values<string>(packs).map(read))).flatMap(Object.keys)];
      const sources = new Set(slugs.map((slug) => kinds[kind].records[slug].catalogSource.key));
      expect([...sources].filter((key) => held.has(key)), `${lang} ${kind}`).toEqual([]);
    }
  });

  test('los contadores de clase se llaman en español como su rasgo en el catálogo', async () => {
    const { kinds } = await loadCatalog();
    const { packs } = await read((await read('catalog/i18n-manifest.json')).languages.es.options);
    const plain = (name: string) => name.replace(/^(?:Level|Nivel) \d+: /, '');
    const names: Record<string, Set<string>> = {};
    for (const [pack, path] of Object.entries<string>(packs)) for (const [slug, fields] of Object.entries<any>(await read(path)))
      kinds.options.packs[pack][slug].features?.forEach(({ name }: { name: string }, index: number) => {
        const translated = fields[`features.${index}.name`];
        if (translated) (names[plain(name)] ??= new Set()).add(plain(translated));
      });
    const compared = Object.entries(spanish).flatMap(([original, label]) => {
      const catalog = names[original] || names[original.replace(/s$/, '')];
      return catalog ? [{ original, label, catalog: [...catalog] }] : [];
    });
    expect(compared.length).toBeGreaterThan(20);
    expect(compared.filter(({ label, catalog }) => !catalog.includes(label))).toEqual([]);
  });

  test('es lo que arma la memoria de traducción de hoy', async () => {
    const { files: expected } = await translationFiles();
    for (const [path, body] of expected) expect(await readFile(join(files, 'catalog', path), 'utf8') === body, path).toBe(true);
  });

  describe('el control', () => {
    let root = '';
    beforeEach(async () => {
      root = await mkdtemp(join(tmpdir(), 'traducciones-'));
      await cp(join(files, 'catalog/i18n'), join(root, 'catalog/i18n'), { recursive: true });
      await cp(join(files, 'catalog/i18n-manifest.json'), join(root, 'catalog/i18n-manifest.json'));
    });
    afterEach(() => rm(root, { recursive: true }));
    const change = async (edit: (manifest: any) => unknown) => {
      const path = join(root, 'catalog/i18n-manifest.json');
      const manifest = JSON.parse(await readFile(path, 'utf8'));
      await edit(manifest);
      await writeFile(path, JSON.stringify(manifest));
    };
    /** Reescribe un índice con un nombre de más, con el nombre de archivo que le toca. */
    const publish = (slug: string, row: string[]) => change(async (manifest) => {
      const old = join(root, manifest.languages.es.monsters);
      const index = JSON.parse(await readFile(old, 'utf8'));
      index.names[slug] = row;
      const body = JSON.stringify(index);
      await rm(old);
      manifest.languages.es.monsters = `/catalog/i18n/es/monsters-index-${hash(body)}.json`;
      await writeFile(join(root, manifest.languages.es.monsters), body);
    });

    test('falla si se publica una fuente retenida, aunque sea solo un nombre', async () => {
      await expect(checkTranslations(root)).resolves.toBeTruthy();
      const { kinds } = await loadCatalog();
      const held = Object.values<any>(kinds.monsters.records).find((record) => record.catalogSource.key === 'tob');
      await publish(held.slug, ['Nombre traducido', held.name]);
      await expect(checkTranslations(root)).rejects.toThrow(`fuente sin permiso para publicarse: es ${held.slug}`);
    });
    test('falla con otra versión, traducciones viejas, archivos sueltos o cambiados', async () => {
      await expect(checkTranslations(root, 'otra memoria')).rejects.toThrow('no están al día');
      await writeFile(join(root, 'catalog/i18n/es/monsters-1-0000000000000000.json'), '{}');
      await expect(checkTranslations(root)).rejects.toThrow('nadie usa');
      await rm(join(root, 'catalog/i18n/es/monsters-1-0000000000000000.json'));
      await change((manifest) => writeFile(join(root, manifest.languages.es.items), '{}'));
      await expect(checkTranslations(root)).rejects.toThrow('Hash');
      await change((manifest) => { manifest.catalogVersion = '0'; });
      await expect(checkTranslations(root)).rejects.toThrow('otra versión');
    });
  });

  test('cada texto traducido tiene los mismos botones de tirada que el inglés', async () => {
    const { kinds } = await loadCatalog();
    const manifest = await read('catalog/i18n-manifest.json');
    const rolls = (text: string) => diceInText(text).filter((part) => part.formula).map(({ kind, formula }) => `${kind} ${formula}`).sort();
    let buttons = 0;
    for (const lang of LANGS) for (const kind of KINDS) for (const path of Object.values<string>((await read(manifest.languages[lang][kind])).packs))
      for (const [slug, texts] of Object.entries<Record<string, string>>(await read(path))) {
        const english = new Map(readFields(kinds[kind].records[slug], FIELDS[kind]) as Iterable<[string, string]>);
        for (const [field, text] of Object.entries(texts)) {
          const found = rolls(text);
          expect(found, `${lang} ${slug} ${field}`).toEqual(rolls(cleanReferences(english.get(field)!)));
          buttons += found.length;
        }
      }
    expect(buttons).toBeGreaterThan(1000);
  });
});

describe('en la aplicación', () => {
  const requested: string[] = [];
  let fail = (_: string) => false;
  let edit = (_: string, body: string) => body;
  const load = async (language: 'en' | 'es' | 'pt-BR' | 'zh-Hans' = 'es') => {
    const i18n = await import('../frontend/src/lib/i18n');
    await i18n.setLocale(language);
    return { ...i18n, ...(await import('../frontend/src/lib/api/catalog')), ...(await import('../frontend/src/lib/api/catalogText')) };
  };
  /** Espera a que terminen las descargas en curso, sin depender de cuánto tarde la máquina. */
  let running = 0;
  const settle = async () => { for (let calm = 0; calm < 3; calm = running ? 0 : calm + 1) await new Promise((done) => setTimeout(done, 10)); };
  const translations = () => requested.filter((path) => path.includes('i18n'));
  beforeEach(() => {
    vi.resetModules();
    requested.length = 0;
    fail = () => false;
    edit = (_, body) => body;
    vi.stubGlobal('fetch', vi.fn(async (path: string) => {
      requested.push(path);
      if (fail(path)) throw new Error('sin conexión');
      running++;
      try { return new Response(edit(path, await readFile(join(files, path), 'utf8')), { status: 200 }); } finally { running--; }
    }));
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  test('en inglés no se descarga ninguna traducción', async () => {
    const { catalogApi, catalogName, translated } = await load('en');
    await catalogApi.searchMonsters('wolf');
    const wolf = await catalogApi.getMonster('srd-2024_wolf');
    expect(translated('monsters', wolf)).toBe(wolf);
    expect(catalogName('items', 'Longsword', 'srd-2024_longsword')).toBe('Longsword');
    await settle();
    expect(translations()).toEqual([]);
  });

  test('se baja solo lo del idioma y lo que se abre, y nada dos veces', async () => {
    const { catalogApi, translated } = await load('pt-BR');
    const aboleth = await catalogApi.getMonster('srd-2024_aboleth');
    for (let i = 0; i < 3; i++) { translated('monsters', aboleth); await settle(); }
    expect(translations().map((path) => path.replace(/-[a-f0-9]{16}|\d+/g, ''))).toEqual(['/catalog/in-manifest.json', '/catalog/in/pt-BR/monsters-index.json', '/catalog/in/pt-BR/monsters-.json']);
  });

  test('una ficha sin traducir se ve en inglés y lo dice; una traducida, una propia o una sin descargar, no', async () => {
    const { catalogApi, englishOnly, translated, setLocale } = await load();
    const [kobold, wolf] = [await catalogApi.getMonster('tob-2023_nihileth'), await catalogApi.getMonster('srd-2024_wolf')];
    expect(englishOnly('monsters', kobold.slug)).toBe(false);
    await settle();
    expect(translated('monsters', kobold)).toBe(kobold);
    for (const code of ['es', 'pt-BR', 'zh-Hans'] as const) {
      await setLocale(code);
      englishOnly('monsters', kobold.slug);
      await settle();
      expect(['tob-2023_nihileth', 'srd-2024_wolf', 'own_abc'].map((key) => englishOnly('monsters', key)), code).toEqual([true, false, false]);
    }
    await setLocale('en');
    expect([kobold, wolf].map(({ slug }) => englishOnly('monsters', slug))).toEqual([false, false]);
  });

  test('traduce una copia, campo por campo, y la ficha en inglés queda igual', async () => {
    const { catalogApi, translated, setLocale } = await load();
    const english = await catalogApi.getMonster('srd-2024_aboleth');
    const before = JSON.stringify(english);
    // Falta una descripción: se ve la del catálogo.
    edit = (path, body) => (/i18n\/es\/monsters-\d/.test(path) ? JSON.stringify(JSON.parse(body), (field, value) => (field === 'actions.0.desc' ? undefined : value)) : body);
    translated('monsters', english); await settle(); translated('monsters', english); await settle();
    const spanish = translated('monsters', english);
    expect(spanish.actions![1].desc).not.toBe(english.actions![1].desc);
    expect(spanish.actions![0].desc).toBe(english.actions![0].desc);
    expect(spanish.actions![0].name).not.toBe(english.actions![0].name);
    expect(spanish.strength).toBe(english.strength);
    expect(JSON.stringify(english)).toBe(before);
    // Con la ficha abierta, cambiar de idioma la muestra en el nuevo.
    await setLocale('zh-Hans');
    translated('monsters', english); await settle(); translated('monsters', english); await settle();
    expect(translated('monsters', english).actions![0].desc).toMatch(/[\u4e00-\u9fff]/);
    await setLocale('en');
    expect(translated('monsters', english)).toBe(english);
  });

  test('una fuente retenida se ve entera en inglés', async () => {
    const { catalogApi, translated } = await load();
    const { results } = await catalogApi.searchMonsters('aboleth');
    const held = results.find((row) => row.slug.startsWith('tob'))!;
    const record = await catalogApi.getMonster(held.slug);
    translated('monsters', record); await settle();
    expect(translated('monsters', record)).toBe(record);
  });

  test('con otra versión del catálogo ignora las traducciones', async () => {
    edit = (path, body) => (path.endsWith('i18n-manifest.json') ? body.replace(/"catalogVersion":"\w+"/, '"catalogVersion":"otra"') : body);
    const { catalogApi, catalogName } = await load();
    expect((await catalogApi.searchMonsters('wolf')).results.length).toBeGreaterThan(0);
    expect((await catalogApi.searchMonsters('lobo')).results).toEqual([]);
    expect(catalogName('monsters', 'Wolf', 'srd-2024_wolf')).toBe('Wolf');
    expect(translations()).toEqual(['/catalog/i18n-manifest.json']);
  });

  test('si no se pueden descargar, todo sigue en inglés y más tarde se reintenta', async () => {
    fail = (path) => path.includes('i18n');
    const { catalogApi, catalogName } = await load();
    expect((await catalogApi.searchMonsters('wolf')).results[0].name).toBe('Wolf');
    expect((await catalogApi.searchSpells('fireball')).length).toBeGreaterThan(0);
    const tries = translations().length;
    for (let i = 0; i < 5; i++) catalogName('monsters', 'Wolf', 'srd-2024_wolf');
    await settle();
    expect(translations().length).toBe(tries);
    fail = () => false;
    vi.useFakeTimers({ now: Date.now() + 31_000, toFake: ['Date'] });
    catalogName('monsters', 'Wolf', 'srd-2024_wolf'); await settle();
    expect(catalogName('monsters', 'Wolf', 'srd-2024_wolf')).toBe('Lobo');
  });

  test('busca por el nombre traducido y por el inglés, y devuelve siempre el inglés', async () => {
    const cases = { es: ['lobo', 'bola de fuego', 'espada larga', 'enano'], 'pt-BR': ['lobo', 'bola de fogo', 'espada longa', 'anão'], 'zh-Hans': ['狼', '火球', '长剑', '矮人'] } as const;
    for (const [language, [wolf, fireball, sword, dwarf]] of Object.entries(cases)) {
      const { catalogApi } = await load(language as keyof typeof cases);
      const all = { edition: '2024', scope: 'official', source: '', type: '' } as const;
      expect((await catalogApi.searchMonsters(wolf)).results[0].name, language).toBe('Wolf');
      expect((await catalogApi.searchMonsters('wolf')).results[0].name, language).toBe('Wolf');
      expect((await catalogApi.searchBeasts(wolf, 1)).map((row) => row.name), language).toContain('Wolf');
      expect((await catalogApi.searchSpells(fireball)).map((row) => row.name), language).toContain('Fireball');
      expect((await catalogApi.searchInventoryItems({ ...all, query: sword })).results.map((row) => row.name), language).toContain('Longsword');
      expect((await catalogApi.searchOptions(dwarf, 'species')).map((row) => row.name), language).toContain('Dwarf');
      expect((await catalogApi.librarySearch({ ...all, kind: 'spells', query: fireball })).map((row) => row.name), language).toContain('Fireball');
    }
  });

  test('las listas van en el orden de los nombres que se leen', async () => {
    const { catalogApi, catalogName } = await load();
    const names = (await catalogApi.searchOptions('', 'class')).map((row) => catalogName('options', row.name, row.key));
    expect(names).toContain('Bárbaro');
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'es')));
  });

  test('un nombre guardado se traduce solo si sigue siendo el del catálogo', async () => {
    const { catalogApi, catalogName, creatureName, fighterName, itemName, classText } = await load();
    await Promise.all([catalogApi.searchMonsters('wolf'), catalogApi.searchItems('rope'), catalogApi.searchSpells('fireball'), catalogApi.searchOptions('', 'class')]);
    itemName({ name: 'Rope', open5eSlug: 'srd-2024_rope' }); await settle();
    expect(itemName({ name: 'Rope', open5eSlug: 'srd-2024_rope' })).toBe('Cuerda');
    expect(itemName({ name: 'Longsword', open5eSlug: 'longsword' })).toBe('Espada larga');
    expect(itemName({ name: 'La soga de Tito', open5eSlug: 'srd-2024_rope' })).toBe('La soga de Tito');
    expect(itemName({ name: 'Rope' })).toBe('Rope');
    expect(creatureName('Wolf 12')).toBe('Lobo 12');
    expect(fighterName({ name: 'Wolf 2', monsterSlug: 'srd-2024_wolf' })).toBe('Lobo 2');
    expect(fighterName({ name: 'Wolf', characterId: 'abc' })).toBe('Wolf');
    expect(fighterName({ name: 'Wolf', monsterSlug: 'own_abc' })).toBe('Wolf');
    expect(catalogName('spells', 'Fireball')).toBe('Bola de fuego');
    expect(classText('Fighter 5 / Wizard 3')).toBe('Guerrero 5 / Mago 3');
    expect(classText('Alquimista')).toBe('Alquimista');
  });

  test('la descripción de un objeto copiado se traduce si nadie la tocó', async () => {
    const { catalogApi, itemDescription, translated } = await load();
    const { open5eInventoryApi } = await import('../frontend/src/lib/api/inventory');
    const bag = await catalogApi.getItem('srd-2024_bag-of-holding');
    translated('items', bag); await settle(); translated('items', bag); await settle();
    const spanish = translated('items', bag).desc;
    expect(spanish).not.toBe(bag.desc);
    // Así lo guarda «Agregar objeto».
    const saved = open5eInventoryApi.cleanDescription(open5eInventoryApi.convertToInventoryItem(bag).description || bag.desc, 500);
    expect(itemDescription(saved, bag)).toBe(spanish);
    expect(itemDescription(bag.desc, bag)).toBe(spanish);
    for (const own of [`${saved} Es de Tito.`, saved.slice(0, 40), 'Una bolsa.', '']) expect(itemDescription(own, bag)).toBe(own);
  });

  test('las reglas leen el inglés: los identificadores de las elecciones no cambian con el idioma', async () => {
    const { catalogApi, catalogName, classText, featureName, setLocale } = await load();
    const { creationTasks } = await import('../frontend/src/lib/rules/creationChoices');
    const { normalizeBuild } = await import('../frontend/src/lib/rules/characterBuilder');
    const { defaultCharacterForm } = await import('../frontend/src/lib/types') as any;
    const fighter = await catalogApi.getOption('srd-2024_fighter');
    const form = { ...(defaultCharacterForm?.() ?? {}), class: 'Fighter', level: 5, skills: [], abilityScores: { strength: 16, dexterity: 12, constitution: 12, intelligence: 10, wisdom: 10, charisma: 10 }, build: normalizeBuild({ class: { key: fighter.slug, name: fighter.name } }) } as any;
    const tasks = () => creationTasks(form, [fighter], { className: classText, feature: featureName, option: ({ name, slug }) => catalogName('options', name, slug) });
    const ids: string[] = [];
    for (const language of ['en', 'es', 'zh-Hans'] as const) { await setLocale(language); tasks(); await settle(); ids.push(tasks().map((task) => task.id).join()); }
    expect(new Set(ids).size).toBe(1);
    expect(tasks().map((task) => task.detail).join()).toContain('战士');
  });

  test('la bitácora guarda en inglés y se lee en el idioma de cada uno', async () => {
    const { setLocale } = await load();
    const { activityFields, activityText } = await import('../frontend/src/lib/rules/activity');
    const cast = activityFields({ kind: 'cast', params: { name: 'Wolf', spell: 'Fireball' } });
    expect(cast.message).toContain('Fireball');
    expect(cast.paramsJson).toContain('Fireball');
    activityText(cast); await settle();
    // Quien lanza puede ser un personaje: su nombre no se toca.
    expect(activityText(cast)).toMatch(/Wolf.*Bola de fuego/);
    const roll = { kind: 'roll', message: '', paramsJson: JSON.stringify({ author: 'Ana', what: { kind: 'attack', key: 'Longsword' }, total: 15, detail: '1d20 (12) + 3', natural: 12 }) };
    activityText(roll); await settle();
    expect(activityText(roll)).toContain('Espada larga');
    await setLocale('en');
    expect(activityText(cast)).toContain('Fireball');
  });
});
