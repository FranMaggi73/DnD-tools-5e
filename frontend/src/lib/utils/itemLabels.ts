import { m } from '$lib/i18n';
import { live } from '$lib/i18n/live';
import { formatNumber } from '$lib/i18n/format';
import type { InventoryItem } from '$lib/api/inventory';
import type { IconName } from '$lib/components/Icon.svelte';
import type { DamageType } from '$lib/rules/2024';
import { DAMAGE_LABELS } from './weaponForm';

const ICONS: Record<string, IconName> = { weapon: 'swords', armor: 'shield', shield: 'shield', tool: 'tool', consumable: 'flask', treasure: 'gem', other: 'bag' };
export const ITEM_TYPES: Record<string, { one: string; many: string; icon: IconName }> = live(() =>
  Object.fromEntries(Object.entries(m.rules.items.types).map(([type, names]) => [type, { ...names, icon: ICONS[type] }])));
export const itemType = (type: string) => ITEM_TYPES[type] ?? ITEM_TYPES.other;

const RARITIES: Record<string, string> = live(() => m.rules.items.rarities);
/** El catálogo escribe «very rare» y también «very-rare». */
export const rarityLabel = (rarity = '') => RARITIES[rarity.toLowerCase().replace('-', ' ')] ?? rarity;
export const damageLabel = (type = '') => DAMAGE_LABELS[type.toLowerCase() as DamageType] ?? type;

/** Traduce lo conocido («Martial Melee Weapons», «Light Armor»); lo que no reconoce queda como está. */
export function categoryLabel(category = '') {
  const words = m.rules.items.categories;
  return (Object.keys(words) as (keyof typeof words)[]).filter((word) => new RegExp(word, 'i').test(category)).map((word) => words[word]).join(' ') || category;
}

export const formatGold = (value: number) => formatNumber(value, { maximumFractionDigits: 2 });

type Magical = Pick<InventoryItem, 'isMagical' | 'requiresAttunement' | 'weaponData' | 'armorData'>;
export const isMagicalItem = (item: Magical) =>
  !!(item.isMagical || item.weaponData?.isMagical || item.armorData?.isMagical || item.weaponData?.magicBonus || item.armorData?.magicBonus);
export const needsAttunement = (item: Magical) =>
  !!(item.requiresAttunement || item.weaponData?.requiresAttunement || item.armorData?.requiresAttunement);

/** Un arma editada puede dejar de pedir sintonización: ahí la marca guardada ya no cuenta. */
export const isAttuned = (item: Magical & Pick<InventoryItem, 'attuned'>) => !!item.attuned && needsAttunement(item);
export const attunementText = (item: Magical & Pick<InventoryItem, 'attuned'>) => (!needsAttunement(item) ? '' : item.attuned ? m.rules.items.attuned : m.rules.items.needsAttunement);

const plus = (bonus?: number) => (bonus ? ` + ${bonus}` : '');
export const weaponDamage = (weapon: NonNullable<InventoryItem['weaponData']>, dice = weapon.damageDice) =>
  `${dice}${plus(weapon.magicBonus)} ${damageLabel(weapon.damageType).toLowerCase()}`;
export const armorValue = (armor: NonNullable<InventoryItem['armorData']>) =>
  armor.armorType === 'Shield' ? `+${(armor.baseAC || 2) + (armor.magicBonus || 0)}` : `${armor.baseAC + (armor.magicBonus || 0)}`;

/** Lo que importa del objeto en un renglón. */
export function itemSummary(item: InventoryItem) {
  const text = m.rules.items;
  return [
    item.unidentified && text.unidentified,
    item.weaponData && weaponDamage(item.weaponData),
    item.weaponData?.properties?.versatile && text.twoHanded(item.weaponData.properties.versatile),
    item.armorData && text.armorClass(armorValue(item.armorData)),
    item.rarity && !/^(common|none)$/i.test(item.rarity) && rarityLabel(item.rarity).toLowerCase(),
    isMagicalItem(item) && text.magical,
    attunementText(item),
    item.value > 0 && text.gold(formatGold(item.value * item.quantity))
  ].filter(Boolean).join(text.separator);
}

export function armorDexterity(type: string) {
  if (/light/i.test(type)) return m.rules.armor.dexterityFull;
  if (/medium/i.test(type)) return m.rules.armor.dexterityMedium;
  return /heavy/i.test(type) ? m.rules.armor.dexterityNone : '';
}
