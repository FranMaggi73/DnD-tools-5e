import { m } from '$lib/i18n';
import type { InventoryItem } from '$lib/api/inventory';
import type { AbilityKey, AbilityScores } from '$lib/types';
import { needsAttunement } from '$lib/utils/itemLabels';
import { classLevels, type Sheet } from './classes';

// La Clase de Armadura que dan las reglas según lo que el personaje lleva puesto.

export type Wearable = Pick<InventoryItem, 'id' | 'name' | 'type' | 'armorData' | 'weaponData' | 'equipped' | 'attuned' | 'isMagical' | 'requiresAttunement'>;
/** El catálogo trae los escudos como armaduras de CA 2. Una armadura de verdad arranca en 10 o más. */
export const isShield = (item: Pick<Wearable, 'type' | 'armorData'>) =>
  !!item.armorData && (item.type === 'shield' || /shield|escudo|盾/i.test(item.armorData.armorType) || item.armorData.baseAC < 10);
/** Un objeto que pide sintonización sirve igual sin ella, pero sin su magia. */
export const magicBonus = (item: Wearable, bonus = 0) => (needsAttunement(item) && !item.attuned ? 0 : bonus);

export function worn(items: Wearable[]) {
  const on = items.filter((item) => item.equipped && item.armorData);
  return { armor: on.find((item) => !isShield(item)) || null, shield: on.find(isShield) || null };
}

export interface ArmorClass { value: number; parts: { label: string; value: number }[]; notes: string[] }
interface Formula { label: string; base: number; abilities: AbilityKey[]; shield: boolean }
const named = (name: string, pattern: RegExp) => pattern.test(name);

/** Las formas de calcularla sin armadura. No se suman entre sí: se usa la que más da. */
function unarmored(sheet: Sheet): Formula[] {
  const text = m.rules.armor;
  return [
    { label: text.unarmored, base: 10, abilities: ['dexterity'], shield: true },
    ...classLevels(sheet).flatMap((entry): Formula[] => {
      const { name, key } = entry.subclass;
      if (entry.id === 'barbarian') return [{ label: text.unarmoredDefense, base: 10, abilities: ['dexterity', 'constitution'], shield: true }];
      if (entry.id === 'monk') return [{ label: text.unarmoredDefense, base: 10, abilities: ['dexterity', 'wisdom'], shield: false }];
      if (entry.id === 'bard' && entry.level >= 3 && named(name, /college of dance/i)) return [{ label: text.footwork, base: 10, abilities: ['dexterity', 'charisma'], shield: false }];
      if (entry.id === 'sorcerer' && named(name, /draconic/i)) {
        if (key === 'srd_draconic-bloodline' || /bloodline/i.test(name)) return [{ label: text.draconic, base: 13, abilities: ['dexterity'], shield: true }];
        if (entry.level >= 3) return [{ label: text.draconic, base: 10, abilities: ['dexterity', 'charisma'], shield: true }];
      }
      return [];
    })
  ];
}

/** `extra` es lo que la app no puede saber sola: un anillo, la especie, un conjuro que dura todo el día. */
export function armorClass(sheet: Sheet & { abilityScores: AbilityScores }, items: Wearable[], extra = 0): ArmorClass {
  const { armor, shield } = worn(items);
  const modifier = (ability: AbilityKey) => Math.floor((sheet.abilityScores[ability] - 10) / 2);
  const parts: ArmorClass['parts'] = [];
  const notes: string[] = [];
  if (armor?.armorData) {
    const { armorType, baseAC, magicBonus: bonus, strengthRequirement } = armor.armorData;
    const dexterity = /heavy|pesada|重型/i.test(armorType) ? 0 : /medium|media|média|中型/i.test(armorType) ? Math.min(2, modifier('dexterity')) : modifier('dexterity');
    parts.push({ label: armor.name, value: baseAC + magicBonus(armor, bonus) }, { label: m.rules.abilities.dexterity, value: dexterity });
    if (sheet.build?.feats.some((feat) => /^(defense|defensa|defesa|防御)$/i.test(feat.name.trim()))) parts.push({ label: m.rules.armor.defenseStyle, value: 1 });
    if (strengthRequirement && sheet.abilityScores.strength < strengthRequirement) notes.push(m.rules.armor.needsStrength(armor.name, strengthRequirement));
  } else {
    const best = unarmored(sheet).filter((formula) => formula.shield || !shield)
      .map((formula) => ({ formula, total: formula.base + formula.abilities.reduce((sum, ability) => sum + modifier(ability), 0) }))
      .reduce((top, option) => (option.total > top.total ? option : top)).formula;
    parts.push({ label: best.label, value: best.base }, ...best.abilities.map((ability) => ({ label: m.rules.abilities[ability], value: modifier(ability) })));
  }
  if (shield?.armorData) parts.push({ label: shield.name, value: (shield.armorData.baseAC || 2) + magicBonus(shield, shield.armorData.magicBonus) });
  if (extra) parts.push({ label: m.rules.armor.other, value: extra });
  for (const item of [armor, shield]) if (item?.armorData?.magicBonus && !magicBonus(item, item.armorData.magicBonus)) notes.push(m.rules.armor.needsAttunement(item.name));
  const shown = parts.filter((part, index) => !index || part.value);
  return { value: Math.min(99, Math.max(1, parts.reduce((sum, part) => sum + part.value, 0))), parts: shown, notes };
}
/** «16 Chain Mail + 2 Shield». */
export const armorClassText = ({ parts }: ArmorClass) =>
  parts.map(({ label, value }, index) => `${index ? (value < 0 ? '− ' : '+ ') : ''}${index ? Math.abs(value) : value} ${label}`).join(' ');
