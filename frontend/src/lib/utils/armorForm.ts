import { m } from '$lib/i18n';
import type { ArmorData } from '$lib/api/inventory';

export interface ArmorForm {
  baseAC: number;
  magicBonus: number;
  isMagical: boolean;
  requiresAttunement: boolean;
}
export function armorFormFromData(data?: ArmorData, type = 'armor'): ArmorForm {
  return {
    baseAC: data?.baseAC ?? (type === 'shield' ? 2 : 10),
    magicBonus: data?.magicBonus ?? 0,
    isMagical: data?.isMagical ?? ((data?.magicBonus ?? 0) > 0 || data?.requiresAttunement === true),
    requiresAttunement: data?.requiresAttunement ?? false
  };
}
export function validateArmorForm(form: ArmorForm): string {
  if (!Number.isInteger(form.baseAC) || form.baseAC < 0 || form.baseAC > 99) return m.rules.armor.baseRange;
  if (!Number.isInteger(form.magicBonus) || form.magicBonus < 0 || form.magicBonus > 3) return m.rules.armor.bonusRange;
  if (!form.isMagical && form.magicBonus !== 0) return m.rules.armor.nonmagicalBonus;
  if (!form.isMagical && form.requiresAttunement) return m.rules.armor.attunementNeedsMagic;
  return '';
}
export function armorDataFromForm(form: ArmorForm, original?: ArmorData, type = 'armor'): ArmorData {
  const error = validateArmorForm(form);
  if (error) throw new Error(error);
  return { ...original, armorType: type === 'shield' ? 'Shield' : original?.armorType || 'Light Armor', ...form };
}
