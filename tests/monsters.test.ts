import { expect, test } from 'vitest';
import { monsterDefenses, monsterInitiative } from '../frontend/src/lib/rules/monsters';

test('initiative uses the 2024 value when it is more than Dexterity', () => {
  expect(monsterInitiative({ slug: 'srd-2024_adult-red-dragon', dexterity: 10 })).toBe(12);
  expect(monsterInitiative({ slug: 'srd-2014_adult-red-dragon', dexterity: 10 })).toBe(0);
  expect(monsterInitiative({ slug: 'srd-2024_goblin-minion', dexterity: 15 })).toBe(2);
  expect(monsterInitiative({ slug: 'homebrew', dexterity: 8, initiative_bonus: 5 })).toBe(5);
});
test('defenses that always apply are read from the sheet, and the ones that depend on the attack are left to the DM', () => {
  expect(monsterDefenses({ damage_immunities: 'fire' })).toEqual({ resistances: [], vulnerabilities: [], immunities: ['fire'] });
  expect(monsterDefenses({ damage_resistances: 'cold, fire, lightning; bludgeoning, piercing, and slashing from nonmagical attacks', damage_immunities: 'poison,poisoned' }))
    .toEqual({ resistances: ['cold', 'fire', 'lightning'], vulnerabilities: [], immunities: ['poison'] });
  expect(monsterDefenses({ damage_resistances: 'bludgeoning, piercing, slashing', damage_vulnerabilities: 'thunder' }).resistances).toEqual(['bludgeoning', 'piercing', 'slashing']);
  expect(monsterDefenses({ damage_resistances: "bludgeoning, piercing, and slashing from nonmagical attacks that aren't cold iron" }).resistances).toEqual([]);
  expect(monsterDefenses({ damage_resistances: 'fire while in dim light' }).resistances).toEqual([]);
});
