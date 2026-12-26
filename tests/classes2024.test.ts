import { afterEach, describe, expect, test, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { applyClass, applyExtraClass, featuresAtLevel, featuresBetween, normalizeBuild, subclassCasting, tableAtLevel, type CharacterOption } from '../frontend/src/lib/rules/characterBuilder';
import { attunementLimit, attunementTotal, averageHitPoints, casters, classLevels, classTitle, hitDicePools, jackOfAllTrades, multiclassNeeds, sheetOptions, spellSlots, usesSpells } from '../frontend/src/lib/rules/classes';
import { followLevel, suggestedPools, toPool, type SuggestedPool } from '../frontend/src/lib/rules/classResources';
import { creationTasks } from '../frontend/src/lib/rules/creationChoices';
import { recoverPools, type ResourcePool } from '../frontend/src/lib/rules/tablePlay';
import { rest, normalizeRules } from '../frontend/src/lib/rules/2024';
import { LEVELS, REFERENCE, row } from './support/classReference2024';
import { createEmptyCharacterForm, getProficiencyBonus, type CharacterForm } from '../frontend/src/lib/types';

afterEach(() => vi.unstubAllGlobals());
async function catalog() {
  vi.stubGlobal('fetch', async (path: string) => {
    if (!path.startsWith('/catalog/')) throw new Error('External network disabled');
    return new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8'));
  });
  return (await import('../frontend/src/lib/api/catalog')).catalogApi;
}

const NAMES = Object.keys(REFERENCE);
const scores = { strength: 16, dexterity: 16, constitution: 14, intelligence: 16, wisdom: 16, charisma: 16 };
function sheet(level = 1): CharacterForm {
  return { ...createEmptyCharacterForm(), name: 'Prueba', level, abilityScores: { ...scores }, build: normalizeBuild() };
}
/** Suma otra clase del mismo modo que el formulario. */
function addClass(form: CharacterForm, option: CharacterOption, level: number) {
  form.build!.extraClasses.push({ class: { key: '', name: '' }, subclass: { key: '', name: '' }, level, hitDie: 8, castingAbility: 'none' });
  applyExtraClass(form.build!, form.build!.extraClasses.length - 1, option);
  form.level += level;
}
/** Deja los espacios como los completa el formulario al cambiar de nivel. */
const fillSlots = (form: CharacterForm) => Object.assign(form.build!, spellSlots(classLevels(form)));
const original = (pool: SuggestedPool) => pool.alias[0] || pool.name;

describe('las 13 clases de 2024, del nivel 1 al 20', () => {
  test.each(NAMES)('%s: el catálogo coincide con la tabla de la clase', async name => {
    const want = REFERENCE[name];
    const option = await (await catalog()).getOption(want.key);
    expect(option.hitDie).toBe(want.die);
    expect([...option.saves].sort()).toEqual(want.saves.split(' ').sort());
    for (const [feature, levels] of Object.entries(want.features)) {
      const found = option.features.filter(entry => entry.name === feature).flatMap(entry => entry.levels);
      expect([feature, [...new Set(found)].sort((a, b) => a - b)]).toEqual([feature, levels]);
    }
    // Los mismos rasgos tienen que verse en la ficha y en el aviso al subir de nivel.
    const shown = featuresAtLevel(option, 20).map(entry => entry.name), gained = featuresBetween(option, 0, 20).map(entry => entry.name);
    expect(Object.keys(want.features).filter(feature => !shown.includes(feature) || !gained.includes(feature))).toEqual([]);
    for (const level of LEVELS) {
      const cells = tableAtLevel(option, level);
      const cell = (pattern: RegExp) => Number(cells.find(entry => pattern.test(entry.name))?.value.replace(/\D/g, '') || 0);
      if (want.cantrips) expect([level, cell(/^Cantrips$/)]).toEqual([level, row(want.cantrips)[level - 1]]);
      if (want.prepared) expect([level, cell(/^Prepared Spells$/)]).toEqual([level, row(want.prepared)[level - 1]]);
      want.slots.forEach((values, index) => expect([level, index + 1, cell(new RegExp(`^${index + 1}(st|nd|rd|th)?$`))]).toEqual([level, index + 1, values[level - 1]]));
      if (want.pact) expect([cell(/^Spell Slots$/), cell(/^Slot Level$/)]).toEqual(want.pact.map(text => row(text)[level - 1]));
      for (const column of ['Rages', 'Second Wind', 'Focus Points', 'Sorcery Points', 'Channel Divinity', 'Wild Shape', 'Favored Enemy'])
        if (want.pools[column] && option.features.some(entry => entry.name === column && entry.table.length)) expect([column, level, cell(new RegExp(`^${column}$`))]).toEqual([column, level, row(want.pools[column])[level - 1]]);
    }
  });

  test.each(NAMES)('%s: la ficha calcula vida, espacios, usos y sintonización en cada nivel', async name => {
    const want = REFERENCE[name];
    const option = await (await catalog()).getOption(want.key);
    for (const level of LEVELS) {
      const form = sheet(level);
      applyClass(form, option);
      fillSlots(form);
      const levels = classLevels(form);
      expect(classTitle(levels)).toBe(name);
      expect(Object.entries(form.savingThrows).filter(([, on]) => on).map(([key]) => key).sort()).toEqual(want.saves.split(' ').sort());
      // Constitución 14: el dado entero más 2 y después el promedio más 2.
      expect(averageHitPoints(levels, 14)).toBe(want.die + 2 + (level - 1) * (want.die / 2 + 3));
      expect(form.build!.slots).toEqual(want.slots.map(values => values[level - 1]));
      expect([form.build!.pactSlots, form.build!.pactLevel]).toEqual(want.pact ? want.pact.map(text => row(text)[level - 1]) : [0, 0]);
      expect(attunementLimit(form).limit).toBe(row(want.attunement || '3x20')[level - 1]);
      const pools = Object.fromEntries(suggestedPools(form).filter(pool => pool.alias.length).map(pool => [original(pool), pool.max]));
      expect([level, pools]).toEqual([level, Object.fromEntries(Object.entries(want.pools).map(([key, text]) => [key, row(text)[level - 1]] as const).filter(([, max]) => max))]);
      expect(jackOfAllTrades(form)).toBe(name === 'Bard' && level >= 2);
      expect(getProficiencyBonus(level)).toBe(row('2x4 3x4 4x4 5x4 6x4')[level - 1]);
      const tasks = creationTasks(form, [option]);
      expect(tasks.some(task => task.label === 'Subclase')).toBe(level >= 3);
      if (want.cantrips) expect(tasks.find(task => task.id === 'cantrips')?.label).toBe(`Trucos (0/${row(want.cantrips)[level - 1]})`);
      if (want.prepared) expect(tasks.find(task => task.id === 'prepared')?.label).toBe(`Conjuros preparados (0/${row(want.prepared)[level - 1]})`);
    }
  });

  test.each(NAMES)('%s: los contadores siguen al personaje al subir de a un nivel', async name => {
    const option = await (await catalog()).getOption(REFERENCE[name].key);
    let id = 0;
    const next = () => `id${++id}`;
    let form = sheet(1);
    applyClass(form, option);
    fillSlots(form);
    let pools: ResourcePool[] = suggestedPools(form).map(entry => toPool(entry, next()));
    const own = { id: 'propio', name: 'Flechas', current: 7, max: 20, recovery: 'manual' as const };
    pools.push(own);
    for (const level of LEVELS.slice(1)) {
      const after = { ...form, level, build: normalizeBuild(form.build) };
      fillSlots(after);
      pools = followLevel(pools, suggestedPools(form), suggestedPools(after), next);
      form = after;
      if (pools.length === 1) continue; // El pícaro no tiene contadores hasta el nivel 20.
      expect([level, pools.filter(pool => pool.id !== 'propio').map(({ name, max, recovery, short }) => [name, max, recovery, short]).sort()])
        .toEqual([level, suggestedPools(form).map(({ name, max, recovery, short }) => [name, max, recovery, short]).sort()]);
      expect(pools.find(pool => pool.id === 'propio')).toEqual(own);
      expect(pools.every(pool => pool.id === 'propio' || pool.current === pool.max)).toBe(true);
    }
  });

  test('las 76 subclases de 2024 dan sus rasgos en los niveles de su clase', async () => {
    const api = await catalog();
    const levels: Record<string, number[]> = { Artificer: [3, 5, 9, 15], Barbarian: [3, 6, 10, 14], Bard: [3, 6, 14], Cleric: [3, 6, 17], Druid: [3, 6, 10, 14], Fighter: [3, 7, 10, 15, 18], Monk: [3, 6, 11, 17], Paladin: [3, 7, 15, 20], Ranger: [3, 7, 11, 15], Rogue: [3, 9, 13, 17], Sorcerer: [3, 6, 14, 18], Warlock: [3, 6, 10, 14], Wizard: [3, 6, 10, 14] };
    let count = 0;
    for (const name of NAMES) for (const { key } of await api.searchOptions('', 'subclass', '2024', REFERENCE[name].key)) {
      const option = await api.getOption(key);
      count++;
      for (const feature of option.features) expect([key, feature.name, feature.levels.length > 0 && feature.levels.every(level => levels[name].includes(level))]).toEqual([key, feature.name, true]);
      expect(featuresAtLevel(option, 2)).toEqual([]);
    }
    expect(count).toBe(76);
  });
});

describe('multiclase', () => {
  async function build(first: string, level: number, ...rest: [string, number][]) {
    const api = await catalog();
    const form = sheet(level);
    applyClass(form, await api.getOption(REFERENCE[first].key));
    for (const [name, amount] of rest) addClass(form, await api.getOption(REFERENCE[name].key), amount);
    fillSlots(form);
    return form;
  }

  test('el nivel de cada clase es propio y el total es la suma', async () => {
    const form = await build('Fighter', 5, ['Wizard', 3]);
    expect(form.level).toBe(8);
    expect(classLevels(form).map(({ name, level }) => [name, level])).toEqual([['Fighter', 5], ['Wizard', 3]]);
    expect(classTitle(classLevels(form))).toBe('Fighter 5 / Wizard 3');
    // Las salvaciones y las competencias completas son de la primera; la otra suma solo las de multiclase.
    expect(Object.entries(form.savingThrows).filter(([, on]) => on).map(([key]) => key)).toEqual(['strength', 'constitution']);
    const other = await build('Wizard', 3, ['Fighter', 5]);
    expect(other.build!.armor).toBe('light, medium, shield');
    expect(other.build!.weapons).toContain('martial');
    expect(Object.entries(other.savingThrows).filter(([, on]) => on).map(([key]) => key)).toEqual(['intelligence', 'wisdom']);
  });

  test('la vida usa el dado completo solo en el primer nivel del personaje', async () => {
    // Fighter 5: 12 + 4 × 8 = 44. Wizard 3: 3 × 6 = 18.
    expect(averageHitPoints(classLevels(await build('Fighter', 5, ['Wizard', 3])), 14)).toBe(62);
    // Wizard 3: 8 + 2 × 6 = 20. Fighter 5: 5 × 8 = 40.
    expect(averageHitPoints(classLevels(await build('Wizard', 3, ['Fighter', 5])), 14)).toBe(60);
  });

  test('los espacios se suman por nivel de lanzador, con la mitad hacia arriba en 2024', async () => {
    const slots = async (...args: Parameters<typeof build>) => (await build(...args)).build!.slots.join('');
    expect(await slots('Cleric', 5, ['Wizard', 3])).toBe('433200000');
    expect(await slots('Paladin', 5, ['Sorcerer', 3])).toBe('433000000'); // 3 + 3 = 6
    expect(await slots('Ranger', 1, ['Paladin', 1])).toBe('300000000'); // 1 + 1 = 2
    expect(await slots('Artificer', 3, ['Wizard', 1])).toBe('420000000'); // 2 + 1 = 3
    expect(await slots('Wizard', 17, ['Cleric', 3])).toBe('433332211');
    // Si solo una lanza conjuros, manda su propia tabla con su propio nivel.
    expect(await slots('Fighter', 5, ['Wizard', 3])).toBe('420000000');
    expect(await slots('Paladin', 5, ['Fighter', 5])).toBe('420000000');
  });

  test('la magia de pacto va aparte', async () => {
    const form = await build('Warlock', 5, ['Sorcerer', 4]);
    expect([form.build!.slots.join(''), form.build!.pactSlots, form.build!.pactLevel]).toEqual(['430000000', 2, 3]);
  });

  test('el caballero y el embaucador arcanos cuentan un tercio, y solos usan su tabla', async () => {
    const form = await build('Fighter', 2);
    form.build!.subclass = { key: 'ref-xphb_subclass-eldritch-knight-srd-2024-fighter', name: 'Eldritch Knight' };
    form.build!.castingAbility = subclassCasting('Eldritch Knight', form.build!.castingAbility);
    expect(form.build!.castingAbility).toBe('intelligence');
    const own = LEVELS.map(level => spellSlots(classLevels({ ...form, level }))!.slots.slice(0, 4).join(''));
    expect(own).toEqual(['0000', '0000', '2000', '3000', '3000', '3000', '4200', '4200', '4200', '4300', '4300', '4300', '4320', '4320', '4320', '4330', '4330', '4330', '4331', '4331']);
    form.level = 8;
    addClass(form, await (await catalog()).getOption('srd-2024_wizard'), 3);
    expect(spellSlots(classLevels(form))!.slots.join('')).toBe('432000000'); // 8 ÷ 3 = 2, más 3 = 5
  });

  test('en 2014 la mitad va hacia abajo, salvo el artificiero, y el paladín empieza en el nivel 2', () => {
    const entry = (name: string, key: string, level: number, extra?: [string, string, number]) => classLevels({ class: name, level: level + (extra?.[2] || 0), build: normalizeBuild({ edition: '2014', class: { key, name }, extraClasses: extra ? [{ class: { name: extra[0], key: extra[1] }, level: extra[2] }] : [] }) });
    expect(spellSlots(entry('Paladin', 'srd_paladin', 1))!.slots[0]).toBe(0);
    expect(spellSlots(entry('Paladin', 'srd_paladin', 5))!.slots.join('')).toBe('420000000');
    expect(spellSlots(entry('Paladin', 'srd_paladin', 5, ['Wizard', 'srd_wizard', 1]))!.slots.join('')).toBe('420000000'); // 2 + 1 = 3
    expect(spellSlots(entry('Artificer', 'ref-tce_class-artificer', 5, ['Wizard', 'srd_wizard', 1]))!.slots.join('')).toBe('430000000'); // 3 + 1 = 4
  });

  test('los rasgos, los usos y las revisiones miran el nivel en la clase y no el total', async () => {
    const api = await catalog();
    const form = await build('Fighter', 2, ['Barbarian', 2]);
    const options = await Promise.all(sheetOptions(form).map(({ key }) => api.getOption(key)));
    expect(sheetOptions(form).map(({ level }) => level)).toEqual([2, 2]);
    // Nivel 4 en total, pero ninguna llegó a su subclase ni a su mejora de característica.
    const labels = creationTasks(form, options).map(task => task.label);
    expect(labels.some(label => /Subclase|Ability Score Improvement/.test(label))).toBe(false);
    expect(labels).toContain('Competencias por sumar Barbarian');
    expect(Object.fromEntries(suggestedPools(form).map(pool => [original(pool), pool.max]))).toEqual({ 'Second Wind': 2, 'Action Surge': 1, Rages: 2 });
    expect(featuresBetween(options[1], 0, 2).map(({ name }) => name)).toEqual(expect.arrayContaining(['Rage', 'Reckless Attack']));
  });

  test('en 2024 cada clase tiene su propio Canalizar divinidad; en 2014 se comparte', async () => {
    const channel = (form: CharacterForm) => suggestedPools(form).filter(pool => pool.name.includes('Channel Divinity')).map(pool => [pool.name, pool.max]);
    expect(channel(await build('Cleric', 6, ['Paladin', 3]))).toEqual([['Canalizar divinidad (Channel Divinity), Cleric', 3], ['Canalizar divinidad (Channel Divinity), Paladin', 2]]);
    const old = { ...sheet(9), build: normalizeBuild({ edition: '2014', class: { key: 'srd_cleric', name: 'Cleric' }, extraClasses: [{ class: { key: 'srd_paladin', name: 'Paladin' }, level: 3 }] }) };
    expect(channel(old)).toEqual([['Canalizar divinidad (Channel Divinity)', 2]]);
  });

  test('avisa qué característica falta para combinar, también por la clase con la que empezó', async () => {
    const form = await build('Monk', 1, ['Fighter', 1]);
    form.abilityScores = { ...scores, strength: 8, dexterity: 14, wisdom: 12 };
    expect(multiclassNeeds(classLevels(form), form.abilityScores)).toEqual([
      { name: 'Monk', needs: 'Destreza y Sabiduría', met: false }, { name: 'Fighter', needs: 'Fuerza o Destreza', met: true }
    ]);
    expect(multiclassNeeds(classLevels(sheet(5)), form.abilityScores)).toEqual([]);
  });

  test('los dados de golpe se juntan por tamaño y se gastan por separado', async () => {
    const character = async (spent: number, detail: number[], ...args: Parameters<typeof build>) => {
      const form = await build(...args);
      return { ...form, build: { ...form.build!, hitDiceSpent: detail }, rules: { hitDiceSpent: spent } };
    };
    expect(hitDicePools(await character(0, [], 'Fighter', 5, ['Paladin', 5]))).toEqual([{ size: 10, max: 10, left: 10 }]);
    expect(hitDicePools(await character(3, [0, 1, 2, 0], 'Cleric', 5, ['Paladin', 5]))).toEqual([{ size: 10, max: 5, left: 3 }, { size: 8, max: 5, left: 4 }]);
    // Si el detalle no cierra con el total gastado, manda el total.
    expect(hitDicePools(await character(6, [], 'Cleric', 5, ['Paladin', 5]))).toEqual([{ size: 10, max: 5, left: 0 }, { size: 8, max: 5, left: 4 }]);
    const state = { maxHp: 50, currentHp: 10, temporaryHp: 0, deathSaves: { successes: 0, failures: 0 }, conditions: [], rules: normalizeRules({ currentHp: 10, class: 'Wizard', rules: { hitDieSize: 6 } }) };
    expect(rest(state, 8, 14, 'short', [9, 4], [10, 6]).currentHp).toBe(27);
    expect(() => rest(state, 8, 14, 'short', [9], [6])).toThrow('inválido');
  });

  test('el nombre entra siempre en lo que admite la ficha pública', () => {
    const many = ['Barbarian', 'Artificer', 'Sorcerer', 'Warlock', 'Paladin'];
    const form = { class: '', level: 20, build: normalizeBuild({ class: { name: many[0] }, extraClasses: many.slice(1).map(name => ({ class: { name }, level: 4 })) }) };
    expect(classTitle(classLevels(form)).length).toBeLessThanOrEqual(50);
    expect(classTitle(classLevels(form))).toContain('4');
  });

  test('un dato roto no deja niveles imposibles', () => {
    const broken = normalizeBuild({ class: { name: 'Fighter' }, extraClasses: [{ class: { name: 'Wizard' }, level: 15 }, { class: { name: 'Bard' }, level: 15 }, { level: -3 }, null], hitDiceSpent: [-1, 99, 'x'], attunementExtra: 500, hpPerLevel: -2 });
    expect(broken.extraClasses.map(entry => entry.level)).toEqual([15, 4]);
    expect(classLevels({ class: 'Fighter', level: 20, build: broken }).map(entry => entry.level)).toEqual([1, 15, 4]);
    expect([broken.hitDiceSpent, broken.attunementExtra, broken.hpPerLevel]).toEqual([[0, 0, 0, 0], 0, 0]);
    expect(casters({ class: 'Mago', level: 3, build: normalizeBuild() }).map(entry => entry.id)).toEqual(['wizard']);
  });
});

describe('quién tiene conjuros en la ficha', () => {
  const build = (value: object = {}) => normalizeBuild(value);
  test('alcanza con el nombre de la clase, aunque no haya nada más cargado', () => {
    for (const name of ['Wizard', 'Mago', '法师']) expect(usesSpells({ class: name, level: 1, build: build() })).toBe(true);
    expect(usesSpells({ class: 'Mago', level: 1 })).toBe(true);
  });
  test('quien no lanza solo los tiene si cargó alguno', () => {
    const fighter = { class: 'Fighter', level: 5 };
    expect(usesSpells({ ...fighter, build: build() })).toBe(false);
    expect(usesSpells({ ...fighter, build: build({ spells: [{ key: '', name: 'Luz', level: 0 }] }) })).toBe(true);
  });
  test('en una multiclase alcanza con que lance una', () => {
    const extraClasses = [{ class: { key: 'srd-2024_cleric', name: 'Cleric' }, level: 1 }];
    expect(usesSpells({ class: 'Fighter 4 / Cleric 1', level: 5, build: build({ class: { key: 'srd-2024_fighter', name: 'Fighter' }, extraClasses }) })).toBe(true);
  });
});

describe('sintonización', () => {
  const limit = (level: number, value: object) => attunementLimit({ class: '', level, build: normalizeBuild(value) }).limit;
  test('el artificiero cuenta sus propios niveles, no los del personaje', () => {
    const artificer = { class: { key: 'ref-efa_class-artificer', name: 'Artificer' } };
    expect([1, 9, 10, 13, 14, 17, 18, 20].map(level => limit(level, artificer))).toEqual([3, 3, 4, 4, 5, 5, 6, 6]);
    const mixed = (level: number, wizard: number) => limit(level + wizard, { ...artificer, extraClasses: [{ class: { key: 'srd-2024_wizard', name: 'Wizard' }, level: wizard }] });
    expect([mixed(9, 11), mixed(10, 10), mixed(14, 6)]).toEqual([3, 4, 5]);
    expect(limit(14, { edition: '2014', class: { key: 'ref-tce_class-artificer', name: 'Artificer' } })).toBe(5);
    expect(limit(10, { class: { name: 'Artificiero' } })).toBe(4);
  });
  test('el ladrón llega a cuatro en el nivel 13, solo en 2024, y no se suma al artificiero', () => {
    const thief = { class: { key: 'srd-2024_rogue', name: 'Rogue' }, subclass: { key: 'srd-2024_thief', name: 'Thief' } };
    expect([limit(12, thief), limit(13, thief)]).toEqual([3, 4]);
    expect(limit(13, { ...thief, subclass: { key: 'x', name: 'Assassin' } })).toBe(3);
    expect(limit(20, { edition: '2014', class: { key: 'srd_rogue', name: 'Rogue' }, subclass: { key: 'srd_thief', name: 'Thief' } })).toBe(3);
    expect(limit(20, { ...thief, extraClasses: [{ class: { key: 'ref-efa_class-artificer', name: 'Artificer' }, level: 7 }] })).toBe(4);
  });
  test('la mesa puede ajustar el límite y nunca queda por debajo de cero', () => {
    const total = (attunementExtra: number) => attunementTotal({ class: 'Fighter', level: 5, build: normalizeBuild({ attunementExtra }) });
    expect([total(0), total(2), total(-1), total(-9)]).toEqual([3, 5, 2, 0]);
  });
});

test('el monje no tiene nada que contar en el nivel 1 y recibe sus puntos al subir al 2', () => {
  const at = (level: number) => ({ ...sheet(level), build: normalizeBuild({ class: { key: 'srd-2024_monk', name: 'Monk' } }) });
  expect(suggestedPools(at(1))).toEqual([]);
  expect(followLevel([], suggestedPools(at(1)), suggestedPools(at(2)), () => 'nuevo').map(({ max }) => max)).toEqual([2, 1]);
  // Si después los quita todos, no vuelven solos.
  expect(followLevel([], suggestedPools(at(2)), suggestedPools(at(3)), () => 'nuevo')).toEqual([]);
});

test('los espacios de conjuro nuevos quedan junto a los anteriores y en orden', () => {
  const at = (level: number) => { const form = { ...sheet(level), build: normalizeBuild({ class: { key: 'srd-2024_cleric', name: 'Cleric' } }) }; fillSlots(form); return suggestedPools(form); };
  let id = 0;
  const pools = [...at(2).map(entry => toPool(entry, `p${++id}`)), { id: 'propio', name: 'Flechas', current: 7, max: 20, recovery: 'manual' as const }];
  expect(followLevel(pools, at(2), at(5), () => `p${++id}`).map(({ name }) => name)).toEqual(['Espacios nivel 1', 'Espacios nivel 2', 'Espacios nivel 3', 'Canalizar divinidad (Channel Divinity)', 'Flechas']);
});

test('un descanso corto devuelve uno de los usos que se recuperan de a uno', () => {
  const pool = (current: number): ResourcePool => ({ id: 'rage', name: 'Furia', current, max: 3, recovery: 'long', short: 1 });
  expect([recoverPools([pool(0)], 'short')[0].current, recoverPools([pool(3)], 'short')[0].current, recoverPools([pool(0)], 'long')[0].current]).toEqual([1, 3, 3]);
});

test('subir de nivel no toca los contadores que la persona ajustó ni repone los que quitó', () => {
  const at = (level: number) => ({ ...sheet(level), build: normalizeBuild({ class: { key: 'srd-2024_fighter', name: 'Fighter' } }) });
  const pools: ResourcePool[] = [
    { id: 'a', name: 'Second Wind', current: 0, max: 2, recovery: 'manual' }, // Guardado antes de este cambio, con el nombre del catálogo.
    { id: 'b', name: 'Acción súbita (Action Surge)', current: 5, max: 5, recovery: 'short' }
  ];
  const next = followLevel(pools, suggestedPools(at(3)), suggestedPools(at(9)), () => 'nuevo');
  expect(next).toEqual([{ id: 'a', name: 'Second Wind', current: 1, max: 3, recovery: 'manual' }, pools[1], { id: 'nuevo', key: 'fighter:indomitable', name: 'Indomable (Indomitable)', current: 1, max: 1, recovery: 'long' }]);
  expect(followLevel([pools[1]].map(pool => ({ ...pool, name: 'Otra cosa' })), suggestedPools(at(3)), suggestedPools(at(9)), () => 'nuevo')).toHaveLength(1);
});
