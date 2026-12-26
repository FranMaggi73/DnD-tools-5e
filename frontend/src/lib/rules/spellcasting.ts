import { m } from '$lib/i18n';
import type { AbilityScores } from '$lib/types';
import { matchesPool, suggestedPools, toPool } from './classResources';
import type { Sheet } from './classes';
import type { ResourcePool } from './tablePlay';

// De dónde puede salir la energía de un hechizo, según los contadores que lleva la ficha.

export interface CastSource { id: string; kind: 'slot' | 'pact' | 'arcanum'; level: number; left: number; max: number }
const LEVEL = /^(?:slot|warlock:arcanum)([1-9])$/;
/**
 * Primero manda la clave, que no depende del idioma ni del nombre que le hayan puesto. Los contadores guardados antes
 * no la tienen y se reconocen por su nombre, en español o como figuraba en el catálogo.
 */
export function castSource(pool: ResourcePool): CastSource | null {
  const source = (kind: CastSource['kind'], level: number) => (level >= 1 && level <= 9 ? { id: pool.id, kind, level, left: pool.current, max: pool.max } : null);
  const level = Number(LEVEL.exec(pool.key || '')?.[1]);
  if (level) return source(pool.key!.startsWith('slot') ? 'slot' : 'arcanum', level);
  if (pool.key === 'pact' && pool.level) return source('pact', pool.level);
  const read = (kind: CastSource['kind'], pattern: RegExp) => source(kind, Number(pattern.exec(pool.name)?.[1]));
  return read('slot', /^espacios? (?:de )?nivel (\d)$/i) || read('pact', /^pacto\s*·?\s*nivel (\d)$/i) || read('arcanum', /(?:mystic arcanum|arcanum místico, nivel) (\d)/i);
}
/**
 * El contador después de editarlo a mano. Si el nombre nuevo es el de otro espacio («Espacios nivel 2»), vale lo que
 * escribió la persona y se quita la clave, que diría otra cosa.
 */
export function editedPool(pool: ResourcePool): ResourcePool {
  const { key, level, ...plain } = pool;
  const [written, kept] = [castSource(plain), castSource(pool)];
  return written && (written.kind !== kept?.kind || written.level !== kept.level) ? plain : pool;
}
/**
 * Los espacios que sirven para un hechizo, del más bajo al más alto. El de pacto va primero ante un empate, porque
 * vuelve en un descanso corto. El arcanum místico no se puede usar para otro nivel que el suyo.
 */
export function castSources(spellLevel: number, pools: ResourcePool[]): CastSource[] {
  if (spellLevel < 1) return [];
  const order = { pact: 0, slot: 1, arcanum: 2 };
  return pools.map(castSource).filter((source): source is CastSource => !!source && source.max > 0 && (source.kind === 'arcanum' ? source.level === spellLevel : source.level >= spellLevel))
    .sort((a, b) => a.level - b.level || order[a.kind] - order[b.kind]);
}
export const sourceLabel = ({ kind, level }: Pick<CastSource, 'kind' | 'level'>) => m.rules.spellSlots[kind](level);

type Slotted = Sheet & { abilityScores: AbilityScores };
/** Los contadores de espacios que le corresponden a la ficha y todavía no lleva. */
export const missingSlots = (sheet: Slotted, pools: ResourcePool[]): ResourcePool[] =>
  suggestedPools(sheet).filter((entry) => !pools.some((pool) => matchesPool(pool, entry))).map((entry) => toPool(entry, '')).filter(castSource);
/** Todos los espacios de la ficha, por nivel. `left` es `null` si nadie lleva la cuenta: solo se sabe el máximo. */
export function slotCounts(sheet: Slotted, pools: ResourcePool[]): (Omit<CastSource, 'id' | 'left'> & { left: number | null })[] {
  const read = (list: ResourcePool[], known: boolean) => list.map(castSource).filter((source): source is CastSource => !!source && source.max > 0)
    .map(({ kind, level, left, max }) => ({ kind, level, max, left: known ? left : null }));
  const order = { slot: 0, pact: 1, arcanum: 2 };
  return [...read(pools, true), ...read(missingSlots(sheet, pools), false)].sort((a, b) => order[a.kind] - order[b.kind] || a.level - b.level);
}
