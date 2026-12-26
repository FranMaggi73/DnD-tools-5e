import type { Attack } from './attacks';
import type { LearnedSpell } from './characterBuilder';
import { castSource } from './spellcasting';
import type { ResourcePool } from './tablePlay';

// Las acciones que la persona deja a mano en la ficha de combate. Se guardan con la ficha, en `build.quick`: si falta,
// nadie las eligió todavía y vale la selección inicial; una lista vacía es que las sacó todas.

/** `name` sirve para encontrarla si cambió el `id`: al restaurar una copia, los objetos se crean de nuevo. */
export interface QuickAction { kind: 'attack' | 'spell' | 'pool'; id: string; name: string }
export const MAX_QUICK = 12;

export function readQuick(value: unknown): QuickAction[] {
  const text = (entry: unknown, max: number) => (typeof entry === 'string' ? entry.slice(0, max) : '');
  return (Array.isArray(value) ? value : [])
    .filter((entry) => ['attack', 'spell', 'pool'].includes(entry?.kind))
    .map((entry): QuickAction => ({ kind: entry.kind, id: text(entry.id, 200), name: text(entry.name, 100) }))
    .filter((entry) => entry.id || entry.name)
    .slice(0, MAX_QUICK);
}

export interface QuickSources { attacks: Attack[]; spells: LearnedSpell[]; pools: ResourcePool[] }
export type QuickTarget = { action: QuickAction } & ({ kind: 'attack'; attack: Attack } | { kind: 'spell'; spell: LearnedSpell } | { kind: 'pool'; pool: ResourcePool });

/** Todo lo que se puede elegir. Los espacios de conjuro no van sueltos: se gastan al lanzar, donde se confirma con cuál. */
export function quickTargets({ attacks, spells, pools }: QuickSources): QuickTarget[] {
  return [
    ...attacks.map((attack): QuickTarget => ({ kind: 'attack', attack, action: { kind: 'attack', id: attack.id, name: attack.name } })),
    ...spells.map((spell): QuickTarget => ({ kind: 'spell', spell, action: { kind: 'spell', id: spell.key, name: spell.name } })),
    ...pools.filter((pool) => !castSource(pool)).map((pool): QuickTarget => ({ kind: 'pool', pool, action: { kind: 'pool', id: pool.id, name: pool.name } }))
  ];
}
/** Las elegidas que todavía existen, en su orden. Lo que se borró de la ficha no aparece. */
export function resolveQuick(actions: QuickAction[], targets: QuickTarget[]): QuickTarget[] {
  const found: QuickTarget[] = [];
  for (const { kind, id, name } of actions) {
    const free = targets.filter((target) => target.kind === kind && !found.includes(target));
    const known = targets.some((target) => target.kind === kind && !!id && target.action.id === id);
    const target = known ? free.find((entry) => entry.action.id === id) : free.find((entry) => entry.action.name === name);
    if (target) found.push(target);
  }
  return found;
}
/** Un conjuro con nivel solo se usa si está preparado; los trucos, siempre. */
export const isReady = (target: QuickTarget) => target.kind !== 'spell' || !target.spell.level || target.spell.prepared;

/** Para empezar: las armas que lleva y sus trucos. Sin armas, el golpe sin armas. */
export function initialQuick(targets: QuickTarget[]): QuickAction[] {
  const attacks = targets.filter((target) => target.kind === 'attack');
  const weapons = attacks.filter((target) => target.action.id !== 'unarmed').slice(0, 3);
  const cantrips = targets.filter((target) => target.kind === 'spell' && !target.spell.level);
  return [...(weapons.length ? weapons : attacks), ...cantrips].slice(0, 6).map(({ action }) => action);
}
