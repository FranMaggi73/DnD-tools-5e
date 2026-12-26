import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
vi.mock('$lib/firebase', () => ({ db: null, auth: { currentUser: null } }));
import { catalogApi } from '../frontend/src/lib/api/catalog';
import { open5eInventoryApi, type InventoryItem } from '../frontend/src/lib/api/inventory';
import { armorClass, armorClassText, isShield } from '../frontend/src/lib/rules/armorClass';
import { attacksOf, damageRoll, damageText, isTrained } from '../frontend/src/lib/rules/attacks';
import { applyClass, applyExtraClass, normalizeBuild } from '../frontend/src/lib/rules/characterBuilder';
import { normalizeRules } from '../frontend/src/lib/rules/2024';
import { castSources, missingSlots, slotCounts, sourceLabel } from '../frontend/src/lib/rules/spellcasting';
import type { ResourcePool } from '../frontend/src/lib/rules/tablePlay';
import { createEmptyCharacterForm, type AbilityScores, type Character } from '../frontend/src/lib/types';

beforeAll(() => vi.stubGlobal('fetch', async (path: string) => new Response(await readFile(resolve('frontend/static', `.${path}`), 'utf8'))));
afterAll(() => vi.unstubAllGlobals());
const option = catalogApi.getOption;
const scores = (patch: Partial<AbilityScores> = {}): AbilityScores => ({ strength: 16, dexterity: 14, constitution: 14, intelligence: 10, wisdom: 12, charisma: 8, ...patch });
function hero(level: number, abilityScores = scores(), weapons = 'simple, martial'): Character {
  const form = { ...createEmptyCharacterForm(), name: 'Prueba', level, abilityScores, build: { ...normalizeBuild(), weapons } };
  return { ...form, id: 'pc', rules: normalizeRules({ currentHp: 10, maxHp: 10 } as any) } as unknown as Character;
}
type Properties = NonNullable<InventoryItem['weaponData']>['properties'];
const weapon = (name: string, damageDice: string, properties: Properties = {}, extra: Partial<InventoryItem> = {}, weaponType = 'Martial Melee Weapons'): InventoryItem =>
  ({ id: name, name, type: 'weapon', quantity: 1, value: 0, weaponData: { weaponType, damageDice, damageType: 'Slashing', properties }, ...extra }) as InventoryItem;
const armor = (name: string, armorType: string, baseAC: number, extra: Partial<InventoryItem> = {}, magic = 0): InventoryItem =>
  ({ id: name, name, type: armorType === 'Shield' ? 'shield' : 'armor', quantity: 1, value: 0, equipped: true, armorData: { armorType, baseAC, magicBonus: magic }, ...extra }) as InventoryItem;
const only = (character: Character, item: InventoryItem, ...others: InventoryItem[]) => attacksOf(character, [item, ...others]).find((attack) => attack.id === item.id)!;

describe('Ataques con las armas del inventario', () => {
  test('strength, finesse and ranged weapons use the right ability', () => {
    expect(only(hero(1), weapon('Longsword', '1d8', { versatile: '1d10' }))).toMatchObject({ toHit: 5, ability: 'strength', damage: { dice: '1d8', bonus: 3 }, twoHanded: { dice: '1d10', bonus: 3 } });
    expect(only(hero(1, scores({ dexterity: 18 })), weapon('Rapier', '1d8', { finesse: true }))).toMatchObject({ toHit: 6, ability: 'dexterity' });
    expect(only(hero(1), weapon('Rapier', '1d8', { finesse: true }))).toMatchObject({ toHit: 5, ability: 'strength' });
    expect(only(hero(1), weapon('Longbow', '1d8', { ammunition: true, range: { normal: 150, max: 600 } }))).toMatchObject({ toHit: 4, ability: 'dexterity', ranged: true });
    // Un arma arrojadiza sigue siendo de cuerpo a cuerpo: se tira con Fuerza.
    expect(only(hero(1), weapon('Javelin', '1d6', { thrown: true, range: { normal: 30, max: 120 } }))).toMatchObject({ toHit: 5, ability: 'strength', thrown: true, ranged: false });
    expect(only(hero(1), weapon('Handaxe', '1d6', { light: true, range: { normal: 20, max: 60 } }))).toMatchObject({ ability: 'strength', ranged: false, thrown: true });
    expect(only(hero(1), weapon('Crossbow, heavy', '1d10'))).toMatchObject({ ability: 'dexterity', ranged: true });
    expect(only(hero(1), weapon('Dart', '1d4', { thrown: true, finesse: true, range: { normal: 20, max: 60 } }))).toMatchObject({ ability: 'strength', ranged: true });
  });
  test('proficiency comes from the sheet and grows with level', () => {
    const wizard = (level: number) => hero(level, scores(), 'dagger, dart, sling, quarterstaff, light crossbow');
    expect(only(wizard(1), weapon('Longsword', '1d8'))).toMatchObject({ toHit: 3, trained: false });
    expect(only(wizard(17), weapon('Quarterstaff', '1d6', {}, {}, 'Simple Melee Weapons'))).toMatchObject({ toHit: 9, trained: true });
    expect(only(wizard(1), weapon('Crossbow, light', '1d8', { ammunition: true }, {}, 'Simple Ranged Weapons')).trained).toBe(true);
    // Sin la lista en la ficha no se castiga a nadie: se cuenta como competente y la app no afirma nada.
    expect(only(hero(1, scores(), ''), weapon('Longsword', '1d8'))).toMatchObject({ toHit: 5, trained: null });
    expect(only(wizard(1), weapon('Longsword', '1d8', {}, { attack: { trained: true, ability: 'intelligence' } }))).toMatchObject({ toHit: 2, ability: 'intelligence' });
  });
  test('the 2024 training by property is understood', () => {
    const rogue = 'simple, Martial weapons that have the Finesse or Light property';
    const monk = 'simple, Martial weapons that have the Light property';
    const trained = (list: string, name: string, properties: Properties) => isTrained(weapon(name, '1d6', properties) as any, list);
    expect(trained(rogue, 'Rapier', { finesse: true })).toBe(true);
    expect(trained(rogue, 'Longsword', {})).toBe(false);
    expect(trained(monk, 'Rapier', { finesse: true })).toBe(false);
    expect(trained(monk, 'Scimitar', { finesse: true, light: true })).toBe(true);
    expect(trained('hand crossbow, longsword, rapier, shortsword', 'Crossbow, hand', {})).toBe(true);
    expect(trained('longswords and rapiers', 'Longsword', {})).toBe(true);
    expect(trained('shortsword', 'Longsword', {})).toBe(false);
  });
  test('magic only counts once attuned, and a style adds what it says', () => {
    const blade = (attuned?: boolean) => { const item = weapon('Espada solar', '1d8', {}, { attuned }); Object.assign(item.weaponData!, { magicBonus: 2, isMagical: true, requiresAttunement: true }); return item; };
    expect(only(hero(1), blade())).toMatchObject({ toHit: 5, damage: { bonus: 3 } });
    expect(only(hero(1), blade(true))).toMatchObject({ toHit: 7, damage: { bonus: 5 } });
    const archer = hero(1); archer.build!.feats = [{ key: 'srd-2024_archery', name: 'Archery' }] as any;
    expect(only(archer, weapon('Shortbow', '1d6', { ammunition: true })).toHit).toBe(6);
    expect(only(archer, weapon('Longsword', '1d8')).toHit).toBe(5);
  });
  test('exhaustion lowers the attack but not the damage', () => {
    const tired = hero(1); tired.rules.exhaustion = 2;
    expect(only(tired, weapon('Longsword', '1d8'))).toMatchObject({ toHit: 1, damage: { bonus: 3 } });
  });
  test('everyone can throw a punch, and it follows the class that improves it', async () => {
    const punch = (character: Character, ...items: InventoryItem[]) => attacksOf(character, items).at(-1)!;
    expect(punch(hero(1))).toMatchObject({ name: 'Ataque sin armas', toHit: 5, damage: { dice: '', bonus: 4 } });
    expect(punch(hero(1, scores({ strength: 6 }))).damage.bonus).toBe(0);
    const monk = async (level: number) => { const form = hero(level, scores({ strength: 10, dexterity: 18 }), ''); applyClass(form as any, await option('srd-2024_monk')); return form; };
    for (const [level, die] of [[1, '1d6'], [4, '1d6'], [5, '1d8'], [11, '1d10'], [17, '1d12']] as const) expect(punch(await monk(level)).damage).toEqual({ dice: die, bonus: 4 });
    // Con armadura o escudo pierde las artes marciales.
    expect(punch(await monk(5), armor('Shield', 'Shield', 2)).damage).toEqual({ dice: '', bonus: 1 });
    const staff = weapon('Quarterstaff', '1d6', { versatile: '1d8' }, {}, 'Simple Melee Weapons');
    expect(only(await monk(11), staff)).toMatchObject({ ability: 'dexterity', damage: { dice: '1d10', bonus: 4 }, twoHanded: { dice: '1d10' }, trained: true });
    expect(only(await monk(1), staff)).toMatchObject({ damage: { dice: '1d6' }, twoHanded: { dice: '1d8' } });
    expect(only(await monk(11), weapon('Greatsword', '2d6', { twoHanded: true, heavy: true }))).toMatchObject({ ability: 'strength', damage: { dice: '2d6' } });
  });
  test('damage adds what the hit brings, and a critical doubles only the dice', () => {
    const sword = { dice: '1d8', bonus: 3 };
    expect(damageRoll(sword)).toEqual({ formula: '1d8+3', flat: 0 });
    expect(damageRoll(sword, '2')).toEqual({ formula: '1d8+3+2', flat: 0 });
    expect(damageRoll(sword, ' + 3d6 ', true)).toEqual({ formula: '2d8+3+6d6', flat: 0 });
    expect(damageRoll({ dice: '2d6', bonus: -1 }, 'd4', true).formula).toBe('4d6-1+2d4');
    expect(damageRoll({ dice: '', bonus: 4 })).toEqual({ formula: '', flat: 4 });
    expect(damageRoll({ dice: '', bonus: 4 }, '2')).toEqual({ formula: '', flat: 6 });
    expect(damageRoll({ dice: '', bonus: 4 }, '1d6')).toEqual({ formula: '4+1d6', flat: 0 });
    for (const wrong of ['fuego', '1d', '2+', '1d6++2']) expect(() => damageRoll(sword, wrong)).toThrow('1d6+2');
    expect([damageText(sword), damageText({ dice: '1d6', bonus: -1 }), damageText({ dice: '1d6', bonus: 0 }), damageText({ dice: '', bonus: 4 })]).toEqual(['1d8 + 3', '1d6 − 1', '1d6', '4']);
  });
  test('every weapon in the catalogue gives an attack that can be rolled', async () => {
    const manifest = await catalogApi.manifest();
    const { rows } = await (await fetch(manifest.items.index)).json();
    const weapons: InventoryItem[] = [];
    for (const row of rows.filter((entry: any) => entry.type === 'weapon' || entry.source === 'weapons')) {
      const item = open5eInventoryApi.convertToInventoryItem(await catalogApi.getItem(row.key, row.source));
      if (item.type === 'weapon' && item.weaponData) weapons.push({ ...item, id: row.key } as InventoryItem);
    }
    expect(weapons.length).toBeGreaterThan(50);
    for (const attack of attacksOf(hero(5), weapons)) {
      if (/\bnet\b/i.test(attack.name)) { expect(damageRoll(attack.damage), attack.name).toEqual({ formula: '', flat: 0 }); continue; }
      const { formula, flat } = damageRoll(attack.damage, '1d6', true);
      expect(formula, attack.name).toMatch(/d/); expect(flat).toBe(0);
      expect(attack.toHit, attack.name).toBeGreaterThanOrEqual(5);
      if (/bow|sling|blowgun|musket|pistol/i.test(attack.name)) expect(attack.ranged, attack.name).toBe(true);
      if (/sword|axe|hammer|mace|spear|javelin/i.test(attack.name) && !/bow/i.test(attack.name)) expect(attack.ranged, attack.name).toBe(false);
    }
  });
});

describe('Clase de armadura según lo que lleva puesto', () => {
  const value = (character: Character, ...items: InventoryItem[]) => armorClass(character, items).value;
  test('each kind of armor takes its share of dexterity', () => {
    const agile = hero(1, scores({ dexterity: 18 }));
    expect(value(agile)).toBe(14);
    expect(value(agile, armor('Leather', 'Light Armor', 11))).toBe(15);
    expect(value(agile, armor('Breastplate', 'Medium Armor', 14))).toBe(16);
    expect(value(agile, armor('Chain Mail', 'Heavy Armor', 16))).toBe(16);
    expect(value(agile, armor('Chain Mail', 'Heavy Armor', 16), armor('Shield', 'Shield', 2))).toBe(18);
    // Con poca Destreza, la media y la ligera restan; la pesada no.
    const clumsy = hero(1, scores({ dexterity: 6 }));
    expect([value(clumsy, armor('Breastplate', 'Medium Armor', 14)), value(clumsy, armor('Plate', 'Heavy Armor', 18))]).toEqual([12, 18]);
    expect(value(agile, armor('Plate', 'Heavy Armor', 18, { equipped: false }))).toBe(14);
  });
  test('a shield is never taken for armor, whatever the catalogue calls it', () => {
    expect(isShield({ type: 'armor', armorData: { armorType: 'Shield', baseAC: 2 } as any })).toBe(true);
    expect(isShield({ type: 'armor', armorData: { armorType: 'Light Armor', baseAC: 11 } as any })).toBe(false);
  });
  test('magic, the defense style and other bonuses add up, and the text says from where', () => {
    const knight = hero(1); knight.build!.feats = [{ key: 'srd-2024_defense', name: 'Defense' }] as any;
    const plate = armor('Plate', 'Heavy Armor', 18, { requiresAttunement: true, isMagical: true }, 1);
    const result = armorClass(knight, [plate, armor('Shield +1', 'Shield', 2, { isMagical: true }, 1)], 1);
    expect(result.value).toBe(23);
    expect(result.notes.join()).toContain('Plate no suma su magia');
    expect(armorClassText(result)).toBe('18 Plate + 1 Estilo de defensa + 3 Shield +1 + 1 Otros');
    expect(value(knight, { ...plate, attuned: true })).toBe(20);
    expect(value(knight)).toBe(12);
  });
  test('the ways of fighting without armor are not added together', async () => {
    const make = async (level: number, key: string, abilityScores: AbilityScores, subclass?: { key: string; name: string }) => {
      const form = hero(level, abilityScores); applyClass(form as any, await option(key));
      if (subclass) form.build!.subclass = subclass; return form;
    };
    const barbarian = await make(1, 'srd-2024_barbarian', scores({ constitution: 18 }));
    expect(value(barbarian)).toBe(16); expect(value(barbarian, armor('Shield', 'Shield', 2))).toBe(18);
    const monk = await make(1, 'srd-2024_monk', scores({ wisdom: 16 }));
    expect(value(monk)).toBe(15); expect(value(monk, armor('Shield', 'Shield', 2))).toBe(14);
    const both = await make(2, 'srd-2024_monk', scores({ wisdom: 16, constitution: 18 }));
    both.build!.extraClasses.push({ class: { key: '', name: '' }, subclass: { key: '', name: '' }, level: 1, hitDie: 8, castingAbility: 'none' });
    applyExtraClass(both.build!, 0, await option('srd-2024_barbarian'));
    expect(value(both)).toBe(16); expect(value(both, armor('Shield', 'Shield', 2))).toBe(18);
    const charming = scores({ charisma: 18 });
    const dragon = { key: 'srd-2024_draconic-sorcery', name: 'Draconic Sorcery' };
    expect(value(await make(2, 'srd-2024_sorcerer', charming, dragon))).toBe(12);
    expect(value(await make(3, 'srd-2024_sorcerer', charming, dragon))).toBe(16);
    expect(value(await make(1, 'srd_sorcerer', charming, { key: 'srd_draconic-bloodline', name: 'Draconic Bloodline' }))).toBe(15);
    const dancer = await make(3, 'srd-2024_bard', charming, { key: 'ref-xphb_subclass-college-of-dance-srd-2024-bard', name: 'College of Dance' });
    expect(value(dancer)).toBe(16); expect(value(dancer, armor('Shield', 'Shield', 2))).toBe(14);
    expect(attacksOf(dancer, []).at(-1)).toMatchObject({ damage: { dice: '1d6', bonus: 2 } });
  });
});

describe('Con qué espacio se lanza un hechizo', () => {
  const pool = (id: string, name: string, current = 1, max = 1): ResourcePool => ({ id, name, current, max, recovery: 'long' });
  const pools = [pool('a', 'Espacios nivel 1', 0, 4), pool('b', 'Espacios nivel 3', 2, 2), pool('c', 'Pacto · nivel 3', 1, 2), pool('d', 'Mystic Arcanum 6'), pool('e', 'Rages', 3, 3), pool('f', 'Espacios nivel 2', 3, 3)];
  test('only slots high enough are offered, the cheapest first', () => {
    expect(castSources(2, pools).map((source) => source.id)).toEqual(['f', 'c', 'b']);
    expect(castSources(1, pools).map((source) => [source.id, source.left])).toEqual([['a', 0], ['f', 3], ['c', 1], ['b', 2]]);
    expect(castSources(6, pools).map((source) => source.id)).toEqual(['d']);
    expect(castSources(7, pools)).toEqual([]); expect(castSources(0, pools)).toEqual([]);
    expect(castSources(3, pools).map(sourceLabel)).toEqual(['Espacio de pacto, nivel 3', 'Espacio de nivel 3']);
  });
  test('the sheet lists every slot, and admits when nobody keeps count', () => {
    const sheet = hero(5);
    sheet.build = normalizeBuild({ slots: [4, 3, 2] });
    const kept = [pool('b', 'Espacios nivel 2', 1, 3), pool('a', 'Espacios nivel 1', 0, 4), pool('c', 'Pacto · nivel 1', 1, 2), pool('e', 'Rages', 3, 3)];
    expect(slotCounts(sheet, kept).map(({ kind, level, left, max }) => [kind, level, left, max])).toEqual([['slot', 1, 0, 4], ['slot', 2, 1, 3], ['slot', 3, null, 2], ['pact', 1, 1, 2]]);
    expect(missingSlots(sheet, kept).map(({ key }) => key)).toEqual(['slot3']);
    expect(slotCounts({ ...sheet, build: normalizeBuild() }, [])).toEqual([]);
  });
});
