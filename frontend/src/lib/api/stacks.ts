import type { InventoryItem } from './inventory';

/** Dos objetos con la misma identidad son iguales y van en el mismo montón. */
export function stackIdentity(data: Partial<InventoryItem>): string {
  const stable = (value: any): any => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, stable(entry)])) : value;
  return JSON.stringify(stable({ name: data.name?.trim(), type: data.type, description: data.description || '', value: data.value,
    open5eSlug: data.open5eSlug || '', rarity: data.rarity || 'common', weaponData: data.weaponData || null, armorData: data.armorData || null,
    ...(data.unidentified ? { unidentified: true } : {}) }));
}
