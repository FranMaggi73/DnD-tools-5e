import { describe, expect, it } from 'vitest';
import type { InventoryItem } from '../frontend/src/lib/api/inventory';
import { armorDexterity, categoryLabel, formatGold, itemSummary, itemType, rarityLabel } from '../frontend/src/lib/utils/itemLabels';

const item = (extra: Partial<InventoryItem>) => ({ name: 'Objeto', type: 'other', quantity: 1, value: 0, ...extra }) as InventoryItem;

describe('textos de los objetos', () => {
  it('resume un arma mágica en un renglón, con el valor de todas las unidades', () => {
    const staff = item({
      type: 'weapon', quantity: 2, value: 600, rarity: 'rare', requiresAttunement: true,
      weaponData: { damageDice: '1d6', damageType: 'bludgeoning', magicBonus: 1, weaponType: 'Simple', properties: { versatile: '1d8' } } as InventoryItem['weaponData']
    });
    expect(itemSummary(staff)).toBe('1d6 + 1 contundente, 1d8 a dos manos, raro, mágico, requiere sintonización, 1.200 po');
  });

  it('no menciona la rareza común ni un valor de cero', () => {
    expect(itemSummary(item({ rarity: 'common' }))).toBe('');
  });

  it('traduce lo que conoce y deja igual lo que no', () => {
    expect(categoryLabel('Martial Melee Weapons')).toBe('Marcial cuerpo a cuerpo');
    expect(categoryLabel('Adventuring Gear')).toBe('Adventuring Gear');
    expect(rarityLabel('Very Rare')).toBe('Muy raro');
    expect(rarityLabel('very-rare')).toBe('Muy raro');
    expect(itemType('desconocido').one).toBe('Otro');
  });

  it('aclara cuánta Destreza suma cada armadura', () => {
    expect(armorDexterity('Light')).toContain('completa');
    expect(armorDexterity('Medium')).toContain('+2');
    expect(armorDexterity('Heavy')).toContain('No se le suma');
    expect(armorDexterity('Shield')).toBe('');
  });

  it('escribe los importes a la manera local', () => {
    expect(formatGold(2013.724)).toBe('2.013,72');
  });
});
