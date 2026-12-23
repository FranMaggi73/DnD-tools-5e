import type { InventoryItem } from '$lib/api/inventory';
import type { IconName } from '$lib/components/Icon.svelte';
import type { DamageType } from '$lib/rules/2024';
import { DAMAGE_LABELS } from './weaponForm';

export const ITEM_TYPES: Record<string, { one: string; many: string; icon: IconName }> = {
  weapon: { one: 'Arma', many: 'Armas', icon: 'swords' },
  armor: { one: 'Armadura', many: 'Armaduras', icon: 'shield' },
  shield: { one: 'Escudo', many: 'Escudos', icon: 'shield' },
  tool: { one: 'Herramienta', many: 'Herramientas', icon: 'tool' },
  consumable: { one: 'Consumible', many: 'Consumibles', icon: 'flask' },
  treasure: { one: 'Tesoro', many: 'Tesoros', icon: 'gem' },
  other: { one: 'Otro', many: 'Otros objetos', icon: 'bag' }
};
export const itemType = (type: string) => ITEM_TYPES[type] ?? ITEM_TYPES.other;

const RARITIES: Record<string, string> = {
  common: 'Común', uncommon: 'Poco común', rare: 'Raro', 'very rare': 'Muy raro',
  legendary: 'Legendario', artifact: 'Artefacto', varies: 'Rareza variable'
};
export const rarityLabel = (rarity = '') => RARITIES[rarity.toLowerCase()] ?? rarity;
export const damageLabel = (type = '') => DAMAGE_LABELS[type.toLowerCase() as DamageType] ?? type;

/** Traduce lo conocido («Martial Melee Weapons», «Light Armor»); lo que no reconoce queda como está. */
export function categoryLabel(category = '') {
  const words = [
    [/martial/i, 'Marcial'], [/simple/i, 'Simple'], [/light/i, 'Ligera'], [/medium/i, 'Media'],
    [/heavy/i, 'Pesada'], [/shield/i, 'Escudo'], [/melee/i, 'cuerpo a cuerpo'], [/ranged/i, 'a distancia']
  ] as const;
  return words.filter(([pattern]) => pattern.test(category)).map(([, label]) => label).join(' ') || category;
}

export const formatGold = (value: number) => value.toLocaleString('es-AR', { maximumFractionDigits: 2 });

type Magical = Pick<InventoryItem, 'isMagical' | 'requiresAttunement' | 'weaponData' | 'armorData'>;
export const isMagicalItem = (item: Magical) =>
  !!(item.isMagical || item.weaponData?.isMagical || item.armorData?.isMagical || item.weaponData?.magicBonus || item.armorData?.magicBonus);
export const needsAttunement = (item: Magical) =>
  !!(item.requiresAttunement || item.weaponData?.requiresAttunement || item.armorData?.requiresAttunement);

/** Un arma editada puede dejar de pedir sintonización: ahí la marca guardada ya no cuenta. */
export const isAttuned = (item: Magical & Pick<InventoryItem, 'attuned'>) => !!item.attuned && needsAttunement(item);
export const attunementText = (item: Magical & Pick<InventoryItem, 'attuned'>) => (!needsAttunement(item) ? '' : item.attuned ? 'sintonizado' : 'requiere sintonización');

const plus = (bonus?: number) => (bonus ? ` + ${bonus}` : '');
export const weaponDamage = (weapon: NonNullable<InventoryItem['weaponData']>, dice = weapon.damageDice) =>
  `${dice}${plus(weapon.magicBonus)} ${damageLabel(weapon.damageType).toLowerCase()}`;
export const armorValue = (armor: NonNullable<InventoryItem['armorData']>) =>
  armor.armorType === 'Shield' ? `+${(armor.baseAC || 2) + (armor.magicBonus || 0)}` : `${armor.baseAC + (armor.magicBonus || 0)}`;

/** Lo que importa del objeto en un renglón. */
export function itemSummary(item: InventoryItem) {
  return [
    item.unidentified && 'sin identificar',
    item.weaponData && weaponDamage(item.weaponData),
    item.weaponData?.properties?.versatile && `${item.weaponData.properties.versatile} a dos manos`,
    item.armorData && `CA ${armorValue(item.armorData)}`,
    item.rarity && !/^(common|none)$/i.test(item.rarity) && rarityLabel(item.rarity).toLowerCase(),
    isMagicalItem(item) && 'mágico',
    attunementText(item),
    item.value > 0 && `${formatGold(item.value * item.quantity)} po`
  ].filter(Boolean).join(', ');
}

export function armorDexterity(type: string) {
  if (/light/i.test(type)) return 'Se le suma la Destreza completa.';
  if (/medium/i.test(type)) return 'Se le suma la Destreza, hasta +2.';
  return /heavy/i.test(type) ? 'No se le suma la Destreza.' : '';
}
