import type { ResourcePool } from './tablePlay';

// De dónde puede salir la energía de un hechizo, según los contadores que lleva la ficha.

export interface CastSource { id: string; kind: 'slot' | 'pact' | 'arcanum'; level: number; left: number; max: number }
export function castSource(pool: ResourcePool): CastSource | null {
  const read = (kind: CastSource['kind'], pattern: RegExp) => {
    const level = Number(pattern.exec(pool.name)?.[1]);
    return level >= 1 && level <= 9 ? { id: pool.id, kind, level, left: pool.current, max: pool.max } : null;
  };
  return read('slot', /^espacios? (?:de )?nivel (\d)$/i) || read('pact', /^pacto\s*·?\s*nivel (\d)$/i) || read('arcanum', /(?:mystic arcanum|arcanum místico, nivel) (\d)/i);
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
export const sourceLabel = ({ kind, level }: Pick<CastSource, 'kind' | 'level'>) =>
  kind === 'pact' ? `Espacio de pacto, nivel ${level}` : kind === 'arcanum' ? `Arcanum místico, nivel ${level}` : `Espacio de nivel ${level}`;
