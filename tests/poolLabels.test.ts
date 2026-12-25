import { afterEach, describe, expect, test } from 'vitest';
import { LOCALES, setLocale, type Locale } from '../frontend/src/lib/i18n';
import english from '../frontend/src/lib/i18n/locales/en/features';
import spanish from '../frontend/src/lib/i18n/locales/es/features';
import { normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { followLevel, poolFor, poolLabel, renamedPool, suggestedPools, SUBCLASS_RULES, SUBCLASS_RULES_2014, type SuggestedPool } from '../frontend/src/lib/rules/classResources';
import { CLASS_INFO, type ClassId } from '../frontend/src/lib/rules/classes';
import { castSource, editedPool } from '../frontend/src/lib/rules/spellcasting';
import { encodePools, recoverPools, resourcePools, type ResourcePool } from '../frontend/src/lib/rules/tablePlay';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';

const CODES = Object.keys(LOCALES) as Locale[];
afterEach(async () => { await setLocale('es'); });

const title = (id: string) => id[0].toUpperCase() + id.slice(1);
const sheet = (id: ClassId, edition: '2014' | '2024', subclass = '', level = 20, extra = {}) => {
  const key = edition === '2024' ? 'srd-2024' : 'srd';
  return { ...createEmptyCharacterForm(), class: title(id), level, build: normalizeBuild({ class: { key: `${key}_${id}`, name: title(id) }, subclass: { key: subclass ? `${key}_${subclass}` : '', name: subclass }, slots: [4, 3, 3, 3, 3, 2, 2, 1, 1], pactSlots: 4, pactLevel: 5, ...extra }) };
};
/** Todos los contadores que la app puede sugerir. */
function every(): SuggestedPool[] {
  return ([['2024', SUBCLASS_RULES], ['2014', SUBCLASS_RULES_2014]] as const).flatMap(([edition, table]) =>
    (Object.keys(CLASS_INFO) as ClassId[]).flatMap((id) => ['', ...Object.keys(table[id] || {})].flatMap((subclass) => suggestedPools(sheet(id, edition, subclass)))));
}
/** Lo que se guarda y lo que se lee en español, cuando no son la misma palabra. Los guardados no se cambian nunca. */
const RENAMED: Record<string, [saved: string, label: string]> = {
  Rages: ['Furia', 'Furias'],
  'Divine Intervention': ['Intervención divina', 'Intercesión divina'],
  'Second Wind': ['Segundo aliento', 'Tomar aliento'],
  Indomitable: ['Indomable', 'Indómito'],
  'Lay On Hands': ['Imposición de manos', 'Imponer las manos'],
  Tireless: ['Incansable', 'Infatigable'],
  'Wholeness of Body': ['Integridad corporal', 'Plenitud de cuerpo'],
  'Holy Nimbus': ['Nimbo sagrado', 'Halo sagrado'],
  "Dark One's Own Luck": ['Suerte del oscuro', 'La suerte del oscuro'],
  'Hurl Through Hell': ['Arrojar al infierno', 'Arrastrar por el infierno'],
  'Chemical Mastery: Greater Restoration': ['Maestría química: Greater Restoration', 'Maestría química: Restablecimiento mayor'],
  'Chemical Mastery: Heal': ['Maestría química: Heal', 'Maestría química: Curar']
};
const pools = [...new Map(every().map((pool) => [pool.name, pool])).values()];

describe('el nombre de un contador', () => {
  test('la prueba los recorre a todos, y cada uno tiene su traducción', () => {
    const originals = new Set(pools.flatMap(({ alias }) => alias.slice(0, 1)));
    expect([...originals].sort()).toEqual(Object.keys(english).sort());
    for (const [original, name] of Object.entries(english)) expect(name).toBe(original);
    for (const { alias: [original, name] } of pools.filter(({ alias }) => alias.length)) {
      const label = spanish[original as keyof typeof spanish];
      expect([name, label]).toEqual(RENAMED[original] || [name, name]);
    }
    expect(Object.keys(RENAMED).filter((original) => !originals.has(original))).toEqual([]);
  });
  test('es la etiqueta del idioma elegido, también en español', async () => {
    for (const pool of pools) {
      const [original] = pool.alias;
      expect(poolLabel(pool)).toBe(RENAMED[original] ? `${RENAMED[original][1]} (${original})` : pool.name);
    }
    await setLocale('en');
    for (const pool of pools.filter(({ alias }) => alias.length)) expect(poolLabel(pool)).toBe(pool.alias[0]);
    for (const code of ['en', 'pt-BR', 'zh-Hans'] as const) {
      await setLocale(code);
      for (const pool of pools) expect(poolLabel(pool), code).not.toBe(pool.name);
    }
    const some = ['slot3', 'pact', 'fighter:secondwind', 'warlock:arcanum6'].map((key) => pools.find((pool) => pool.key === key)!);
    const seen: Record<string, string[]> = {};
    for (const code of CODES) { await setLocale(code); seen[code] = some.map(poolLabel); }
    expect(seen).toEqual({
      en: ['Level 3 spell slots', 'Pact slots · level 5', 'Second Wind', 'Mystic Arcanum 6'],
      es: ['Espacios nivel 3', 'Pacto · nivel 5', 'Tomar aliento (Second Wind)', 'Arcanum místico, nivel 6 (Mystic Arcanum 6)'],
      'pt-BR': ['Espaços de nível 3', 'Pacto · nível 5', 'Retomar o Fôlego (Second Wind)', 'Arcana Mística, nível 6 (Mystic Arcanum 6)'],
      'zh-Hans': ['3 环法术位', '契约法术位 · 5 环', '回气（Second Wind）', '6 环玄奥秘法（Mystic Arcanum 6）']
    });
  });
  test('el guardado sigue en español con cualquier idioma: lo reconoce una versión anterior', async () => {
    const names = every().map(({ name }) => name);
    for (const code of CODES) { await setLocale(code); expect(every().map(({ name }) => name)).toEqual(names); }
    expect(castSource({ id: 'a', name: 'Espacios nivel 3', max: 1, current: 1, recovery: 'long' })).toMatchObject({ kind: 'slot', level: 3 });
  });
  test('dos clases con el mismo contador dicen de cuál es cada uno', async () => {
    const both = suggestedPools(sheet('cleric', '2024', '', 10, { extraClasses: [{ class: { key: 'srd-2024_paladin', name: 'Paladin' }, level: 5 }] })).filter(({ key }) => key.endsWith(':channel'));
    expect(both.map(({ name }) => name)).toEqual(['Canalizar divinidad (Channel Divinity), Cleric', 'Canalizar divinidad (Channel Divinity), Paladin']);
    await setLocale('zh-Hans');
    expect(both.map(poolLabel)).toEqual(['引导神力（Channel Divinity），Cleric', '引导神力（Channel Divinity），Paladin']);
  });
  test('lo que escribió la persona no se toca', async () => {
    const own = [{ name: 'Flechas' }, { name: 'Espacios nivel 1' }, { key: 'slot1', name: 'Mis espacios' }, { key: 'slot1', name: 'Espacios nivel 2' }, { key: 'pact', name: 'Pacto con Asmodeo' }, { key: 'barbarian:rage', name: 'Furia' },
      { key: 'cleric:channel', name: 'Canalizar divinidad (Channel Divinity), la de siempre' }, { key: 'monk:focus', name: 'Furia (Rages)' }, { key: 'nada:nada', name: 'Furia (Rages)' },
      { name: 'Furia' }, { name: 'Second Wind' }, { name: 'Segundo aliento' }, { name: 'Segundo aliento (Second Wind) de Bruna' }, { name: 'Segundo aliento (Second Wind)', custom: true }, { key: 'fighter:secondwind', name: 'Segundo aliento (Second Wind)', custom: true }];
    for (const code of CODES) { await setLocale(code); expect(own.map(poolLabel)).toEqual(own.map(({ name }) => name)); }
  });
  test('uno guardado sin clave por una versión anterior se lee igual que uno nuevo', async () => {
    for (const code of CODES) {
      await setLocale(code);
      for (const { key, name } of pools.filter(({ alias }) => alias.length)) expect(poolLabel({ name }), code).toBe(poolLabel({ key, name }));
      expect(poolLabel({ name: 'Canalizar divinidad (Channel Divinity), Cleric' })).toBe(poolLabel({ key: 'cleric:channel', name: 'Canalizar divinidad (Channel Divinity), Cleric' }));
    }
    // Furia es del bárbaro.
    expect(poolLabel({ name: 'Furia (Rages), Cleric' })).toBe('Furia (Rages), Cleric');
  });
});

describe('editar un contador', () => {
  const wind: ResourcePool = { id: 'a', key: 'fighter:secondwind', name: 'Segundo aliento (Second Wind)', max: 2, current: 1, recovery: 'long', short: 1 };
  const { key, ...old } = wind;
  const stored = (pool: ResourcePool) => resourcePools(encodePools([editedPool(pool)]))[0];

  test('sin tocar el nombre, el guardado no cambia en ningún idioma', async () => {
    for (const code of CODES) {
      await setLocale(code);
      for (const pool of [wind, old]) expect(stored({ ...renamedPool(pool, ` ${poolLabel(pool)} `), max: 3 })).toEqual({ ...pool, max: 3 });
    }
  });
  test('un nombre propio se lee como se escribió, aunque sea el que la app guarda', async () => {
    for (const pool of [wind, old, { ...old, name: '' }]) for (const name of ['Segundo aliento', 'Segundo aliento (Second Wind)', 'Aire', 'Forma salvaje (Wild Shape)']) {
      const saved = stored(renamedPool(pool, name));
      expect(saved.name).toBe(name);
      for (const code of CODES) { await setLocale(code); expect(poolLabel(saved), `${code} ${name}`).toBe(name); }
      await setLocale('es');
      // Volver a guardarlo sin cambios no lo toca, y con otro nombre la marca se va.
      expect(stored(renamedPool(saved, name))).toEqual(saved);
      expect(stored(renamedPool(saved, 'Otro'))).not.toHaveProperty('custom');
    }
  });
  test('con la etiqueta nueva, la vieja o un nombre propio, sigue siendo el mismo al descansar y al subir de nivel', () => {
    const [before, after] = [suggestedPools(sheet('fighter', '2024', '', 3)), suggestedPools(sheet('fighter', '2024', '', 4))];
    const suggestion = before.find((entry) => entry.key === key)!;
    for (const pool of [wind, old, stored(renamedPool(wind, 'Aire')), stored(renamedPool(wind, wind.name)), stored(renamedPool(old, old.name))]) {
      expect(poolFor(suggestion, [pool])).toBe(pool);
      const [grown, ...rest] = followLevel([pool], before, after, () => 'nuevo');
      expect(grown).toEqual({ ...pool, max: 3, current: 2 });
      expect(rest.filter((entry) => entry.key === key)).toEqual([]);
      expect(recoverPools([{ ...grown, current: 0 }], 'short')).toEqual([{ ...grown, current: 1 }]);
      expect(recoverPools([{ ...grown, current: 0 }], 'long')).toEqual([{ ...grown, current: 3 }]);
    }
  });
});
