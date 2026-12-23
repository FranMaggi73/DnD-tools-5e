import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

vi.mock('$lib/firebase', () => ({ db: null, auth: { currentUser: null } }));
import { armorClass, armorClassText, isShield } from '../frontend/src/lib/rules/armorClass';
import { normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { followLevel, SUBCLASS_RULES, SUBCLASS_RULES_2014, suggestedPools, toPool } from '../frontend/src/lib/rules/classResources';
import { createEmptyCharacterForm } from '../frontend/src/lib/types';

const PARENT: Record<string, string> = { artificer: 'ref-efa_class-artificer' };
const NAMES: Record<string, string> = { artificer: 'Artificer', barbarian: 'Barbarian', bard: 'Bard', cleric: 'Cleric', druid: 'Druid', fighter: 'Fighter', monk: 'Monk', paladin: 'Paladin', ranger: 'Ranger', rogue: 'Rogue', sorcerer: 'Sorcerer', warlock: 'Warlock', wizard: 'Wizard' };
const parent = (id: string, edition: string) => (id === 'artificer' && edition === '2014' ? 'ref-tce_class-artificer' : PARENT[id]) || `${edition === '2024' ? 'srd-2024' : 'srd'}_${id}`;
function hero(id: string, subclass: string, level: number, edition: '2024' | '2014' = '2024', score = 16) {
  const form = createEmptyCharacterForm();
  for (const key of Object.keys(form.abilityScores) as (keyof typeof form.abilityScores)[]) form.abilityScores[key] = score;
  return { ...form, level, build: normalizeBuild({ edition, class: { key: parent(id, edition), name: NAMES[id] }, subclass: { key: 'x', name: subclass } }) };
}
/** Solo lo que agrega la subclase: nombre original, máximo, con qué descanso vuelve y cuántos en el corto. */
function own(id: string, subclass: string, level: number, edition: '2024' | '2014' = '2024', score = 16) {
  const base = suggestedPools(hero(id, '', level, edition, score)).map((pool) => pool.key);
  return suggestedPools(hero(id, subclass, level, edition, score)).filter((pool) => !base.includes(pool.key)).map((pool) => [pool.alias[0], pool.max, pool.recovery, ...(pool.short ? [pool.short] : [])]);
}
beforeAll(() => {
  vi.stubGlobal('fetch', async (path: string) => {
    if (!path.startsWith('/catalog/')) throw new Error('External network disabled');
    return new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8'));
  });
});
afterAll(() => vi.unstubAllGlobals());

describe('Los usos de cada subclase', () => {
  test('every subclass is in the catalogue and each counter appears at the level of its feature', async () => {
    const { catalogApi } = await import('../frontend/src/lib/api/catalog');
    const problems: string[] = [];
    let checked = 0;
    let named = 0;
    const plain = (text: string) => text.toLowerCase().replace(/[’']/g, '');
    for (const [edition, table] of [['2024', SUBCLASS_RULES], ['2014', SUBCLASS_RULES_2014]] as const) {
      for (const [id, subclasses] of Object.entries(table)) {
        const options = await catalogApi.searchOptions('', 'subclass', edition, parent(id, edition));
        for (const [name, rules] of Object.entries(subclasses!)) {
          const row = options.find((option: any) => option.name.toLowerCase() === name);
          if (!row) { problems.push(`${edition} ${id}: ${name}`); continue; }
          const { features } = await catalogApi.getOption(row.key);
          for (const rule of rules) {
            const from = Array.from({ length: 20 }, (_, index) => index + 1).find((level) => rule.max(level, () => 3, edition, 2) > 0);
            const same = features.filter((feature: any) => plain(feature.name) === plain(rule.original));
            // El catálogo junta los rasgos de un mismo nivel bajo un solo nombre, casi siempre el de la subclase.
            const levels = (same.length ? same : features).flatMap((feature: any) => feature.levels);
            checked++;
            if (same.length) named++;
            if (!levels.includes(from)) problems.push(`${edition} ${name}: ${rule.original} desde ${from}, catálogo ${levels}`);
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(220);
    expect(named).toBeGreaterThan(130);
    expect(problems).toEqual([]);
  });
  test('they follow the level and the ability', () => {
    expect(own('fighter', 'Battle Master', 2)).toEqual([]);
    expect(own('fighter', 'Battle Master', 3)).toEqual([['Superiority Dice', 4, 'short']]);
    expect(own('fighter', 'Battle Master', 15)).toEqual([['Superiority Dice', 6, 'short'], ['Know Your Enemy', 1, 'long']]);
    expect(own('rogue', 'Soulknife', 9)).toEqual([['Psionic Energy Dice', 8, 'long', 1]]);
    expect(own('cleric', 'Light Domain', 3)).toEqual([['Warding Flare', 3, 'long']]);
    expect(own('cleric', 'Light Domain', 6)).toEqual([['Warding Flare', 3, 'short']]);
    expect(own('cleric', 'War Domain', 3, '2024', 8)).toEqual([['War Priest', 1, 'short']]);
    expect(own('wizard', 'Abjurer', 5)).toEqual([['Arcane Ward', 13, 'long']]);
    expect(own('warlock', 'Celestial Patron', 10)).toEqual([['Healing Light', 11, 'long']]);
    expect(own('artificer', 'Alchemist', 9)).toEqual([['Experimental Elixir', 4, 'long'], ['Restorative Reagents', 3, 'long']]);
    expect(own('fighter', 'Champion', 20)).toEqual([]); expect(own('fighter', 'Algo casero', 20)).toEqual([]);
  });
  test('2014 keeps its own', () => {
    expect(own('warlock', 'The Fiend', 14, '2014')).toEqual([["Dark One's Own Luck", 1, 'short'], ['Hurl Through Hell', 1, 'long']]);
    expect(own('druid', 'Circle of the Land', 2, '2014')).toEqual([['Natural Recovery', 1, 'long']]);
    expect(own('fighter', 'Battle Master', 10, '2014')).toEqual([['Superiority Dice', 5, 'short']]);
    expect(own('fighter', 'Samurai', 3, '2014')).toEqual([['Fighting Spirit', 3, 'long']]);
    expect(own('fighter', 'Rune Knight', 15, '2014')).toEqual([['Rune Carver', 10, 'short'], ["Giant's Might", 5, 'long'], ['Runic Shield', 5, 'long']]);
    expect(own('fighter', 'Psi Warrior', 9, '2014').slice(0, 2)).toEqual([['Psionic Energy Dice', 8, 'long'], ['Psionic Energy: Recovery', 1, 'short']]);
    expect(own('warlock', 'The Genie', 14, '2014').at(-1)).toEqual(['Limited Wish', 1, 'manual']);
    expect(own('rogue', 'Phantom', 3, '2014', 18)).toEqual([['Wails from the Grave', 2, 'long']]);
    expect(own('rogue', 'Phantom', 3, '2024', 18)).toEqual([['Wails from the Grave', 4, 'long']]);
    // Lo que va con la competencia mira el nivel total: 3 de guerrero y 6 de mago dan +4.
    const mixed = hero('fighter', 'Rune Knight', 9, '2014');
    mixed.build.extraClasses = [{ class: { key: 'srd_wizard', name: 'Wizard' }, subclass: { key: '', name: '' }, level: 6, hitDie: 6, castingAbility: 'intelligence' }];
    expect(suggestedPools(mixed).find((pool) => pool.key === 'fighter:might')!.max).toBe(4);
  });
  test('they appear when the subclass is chosen and two classes with the same dice keep them apart', () => {
    const before = suggestedPools(hero('fighter', '', 2)); const after = suggestedPools(hero('fighter', 'Psi Warrior', 3));
    let id = 0; const pools = followLevel(before.map((entry) => toPool(entry, String(id++))), before, after, () => String(id++));
    expect(pools.find((pool) => pool.name.includes('Psionic'))).toMatchObject({ current: 4, max: 4, short: 1 });
    const both = hero('fighter', 'Psi Warrior', 6); both.build.extraClasses = [{ class: { key: 'srd-2024_rogue', name: 'Rogue' }, subclass: { key: 'x', name: 'Soulknife' }, level: 3, hitDie: 8, castingAbility: 'none' }];
    expect(suggestedPools(both).filter((pool) => pool.name.includes('Psionic')).map((pool) => [pool.name.split(', ')[1], pool.max])).toEqual([['Fighter', 4], ['Rogue', 4]]);
  });
});

describe('La CA según lo que lleva puesto', () => {
  const armor = (name: string, armorType: string, baseAC: number, extra = {}) => ({ id: name, name, type: 'armor', equipped: true, armorData: { armorType, baseAC, ...extra } });
  const shield = { ...armor('Shield', 'Shield', 2), type: 'shield' };
  const sheet = (scores: Record<string, number> = {}, build = {}) => ({ ...createEmptyCharacterForm(), level: 3, abilityScores: { ...createEmptyCharacterForm().abilityScores, ...scores }, build: normalizeBuild({ edition: '2024', ...build }) });
  const ac = (...args: Parameters<typeof armorClass>) => armorClass(...args).value;
  test('each kind of armor uses its part of Dexterity', () => {
    const agile = sheet({ dexterity: 18, strength: 16 });
    expect(ac(agile, [])).toBe(14); expect(ac(agile, [shield])).toBe(16);
    expect(ac(agile, [armor('Studded Leather', 'Light Armor', 12)])).toBe(16); expect(ac(agile, [armor('Half Plate', 'Medium Armor', 15)])).toBe(17);
    expect(ac(agile, [armor('Plate', 'Heavy Armor', 18), shield])).toBe(20); expect(ac(sheet({ dexterity: 6 }), [armor('Plate', 'Heavy Armor', 18)])).toBe(18);
    expect(ac(sheet({ dexterity: 6 }), [armor('Hide', 'Medium Armor', 12)])).toBe(10); expect(ac(agile, [{ ...shield, equipped: false }])).toBe(14);
  });
  test('magic waits for the attunement and other bonuses are named', () => {
    const plus = armor('Chain Mail', 'Heavy Armor', 16, { magicBonus: 1, isMagical: true, requiresAttunement: true, strengthRequirement: 13 });
    const weak = armorClass(sheet(), [plus], 1);
    expect(weak.value).toBe(17); expect(weak.notes).toHaveLength(2); expect(armorClassText(weak)).toBe('16 Chain Mail + 1 Otros');
    expect(ac(sheet({ strength: 15 }), [{ ...plus, attuned: true }])).toBe(17);
    expect(ac(sheet({}, { feats: [{ key: '', name: 'Defense' }] }), [armor('Chain Mail', 'Heavy Armor', 16)])).toBe(17);
  });
  test('without armor each class uses its best formula', () => {
    const scores = { dexterity: 16, constitution: 16, wisdom: 14, charisma: 18 }; const of = (name: string, subclass = '') => sheet(scores, { class: { key: `srd-2024_${name.toLowerCase()}`, name }, subclass: { key: '', name: subclass } });
    expect(ac(of('Barbarian'), [shield])).toBe(18); expect(ac(of('Monk'), [])).toBe(15); expect(ac(of('Monk'), [shield])).toBe(15);
    expect(ac(of('Bard', 'College of Dance'), [])).toBe(17); expect(ac(of('Sorcerer', 'Draconic Sorcery'), [])).toBe(17); expect(ac(of('Wizard'), [])).toBe(13);
  });
  test('every armor of the catalogue gives a sensible value', async () => {
    const { catalogApi } = await import('../frontend/src/lib/api/catalog'); const { open5eInventoryApi } = await import('../frontend/src/lib/api/inventory');
    const { results } = await catalogApi.searchInventoryItems({ query: '', type: 'armor', edition: '2024', scope: 'official', source: '', filters: {} as any });
    expect(results.length).toBeGreaterThan(10);
    for (const row of results) {
      const item: any = open5eInventoryApi.convertToInventoryItem(await catalogApi.getItem(row.slug, (row as any).source || 'armor')); if (!item.armorData) continue;
      const value = ac(sheet({ dexterity: 14, strength: 18 }), [{ ...item, id: 'x', equipped: true, attuned: true }]);
      expect(value, item.name).toBeGreaterThanOrEqual(isShield(item) ? 14 : 12); expect(value, item.name).toBeLessThanOrEqual(24);
    }
  });
});
